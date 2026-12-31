// 房間：房主的手機是裁判，保管整副牌並把各人看得到的部分送出去；玩家只送動作。
// 這裡不懂任何遊戲規則，全部透過 Games[遊戲代號] 的函式進行，介面見 README.md。
(function (root) {
  const random = n => { const max = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= max); return a[0] % n; };
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const newCode = () => Array.from({ length: 6 }, () => LETTERS[random(LETTERS.length)]).join('');
  const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 10) || '玩家';
  const OFFLINE = 14000, TAKEOVER = root.ROOM_TAKEOVER || 45000, BOT_DELAY = root.ROOM_BOT_DELAY || 1100, PING = 4000;

  class Host {
    constructor(me, name, onView, saved) {
      this.me = me; this.onView = onView; this.seen = {};
      this.away = new Set(); // 離線太久、已由電腦接手的人，之後不用每一步都再等一次
      this.s = saved || { code: newCode(), v: 1, phase: 'lobby', game: 'bigtwo', round: 0, players: [{ id: me.id, name: cleanName(name), scores: {} }], g: null, gain: null };
      this.chan = new root.Net.Channel(me, 'host', (id, pub, d) => this.receive(id, pub, d), up => { this.up = up; this.show(); });
      this.chan.start(this.s.code);
      this.now = Date.now();
      this.s.players.forEach(p => { this.seen[p.id] = this.now; });
      this.timer = setInterval(() => this.tick(), 1000);
      this.changed(true);
    }
    get code() { return this.s.code; }
    get game() { return root.Games[this.s.game]; }
    // 遊戲可以有房間設定（options）；設定裡有 seats 就是剛好要這麼多人才能開始。
    get opts() { return this.game.options?.(this.s.opts?.[this.s.game], this.s.players.length); }
    get cap() { return this.opts?.seats || this.game.max; }
    get need() { return this.opts?.seats || this.game.min; }
    // 動作要附上它是針對哪個局面，局面變了就作廢。
    get step() { return this.s.g ? this.s.round + ':' + this.s.g.step : null; }
    online(p) { return p.bot || p.id === this.me.id || (!p.left && Date.now() - this.seen[p.id] < OFFLINE); }
    view(id) {
      const { s } = this, seat = s.players.findIndex(p => p.id === id), p = s.players[seat];
      return {
        code: s.code, v: s.v, phase: s.phase, game: s.game, round: s.round, opts: this.opts, cap: this.cap, need: this.need, seat, step: this.step, ack: p?.ack, why: p?.why,
        players: s.players.map((p, i) => ({ name: p.name, bot: !!p.bot, on: this.online(p), score: p.scores[s.game] || 0, gain: s.gain ? s.gain[i] : null })),
        g: s.g ? this.game.view(s.g, seat) : null
      };
    }
    show() { this.onView({ ...this.view(this.me.id), linked: !!this.up, isHost: true }); }
    push() { this.s.players.forEach(p => this.sendTo(p)); }
    sendTo(p) { if (p.pub && !p.left) this.chan.send(p.id, p.pub, { view: this.view(p.id) }).catch(() => {}); }
    changed(quiet) {
      if (!quiet) this.s.v++;
      this.turnAt = Date.now();
      root.Store.set('host', this.s);
      this.show(); this.push(); this.schedule();
    }
    // 安排電腦玩家出手，以及限時等待（例如爆炸貓的「拒絕」）的到期結算。
    // 限時等待時，離線的人直接由電腦回應，免得每張牌都要等到時間到。
    schedule() {
      const { s, game } = this, playing = s.phase === 'play', ms = playing && game.window ? game.window(s.g) : 0;
      clearTimeout(this.bot);
      const pace = playing && game.paced ? root.Stage.pace(s.g) : 0;
      const seat = playing ? game.waiting(s.g).find(i => s.players[i].bot || s.players[i].left || (!this.online(s.players[i]) && (ms || this.away.has(s.players[i].id)))) : undefined;
      if (seat !== undefined) this.bot = setTimeout(() => this.autoPlay(seat), pace ? BOT_DELAY * pace : ms ? BOT_DELAY / 3 : BOT_DELAY);
      // 同一個等待期間只計時一次，有人放行不會讓時間重算。
      const key = ms ? this.step : null;
      if (key === this.windowKey) return;
      clearTimeout(this.window); this.windowKey = key;
      if (ms) this.window = setTimeout(() => { game.expire(s.g, random); this.settle(); }, ms);
    }
    autoPlay(seat) { const { g } = this.s; this.apply(seat, this.game.bot(this.game.view(g, seat), random, seat)); }
    tick() {
      const now = Date.now();
      // 房主手機剛從背景醒來：大家的「最後出現時間」都過期了，重新起算，免得誤判離線。
      if (now - this.now > 5000) { for (const id in this.seen) this.seen[id] = now; this.turnAt = now; }
      this.now = now;
      const mask = this.s.players.map(p => this.online(p)).join();
      if (mask !== this.mask) { this.mask = mask; this.show(); this.push(); }
      if (this.s.phase !== 'play' || this.windowKey) return;
      const seat = this.game.waiting(this.s.g).find(i => {
        const p = this.s.players[i];
        return !this.online(p) && !p.left && now - Math.max(this.turnAt, this.seen[p.id]) > TAKEOVER;
      });
      if (seat !== undefined) { this.away.add(this.s.players[seat].id); this.autoPlay(seat); }
    }
    receive(id, pub, d) {
      const { s } = this;
      let p = s.players.find(x => x.id === id);
      if (p && p.pub !== pub) return;
      if (!d) return this.chan.send(id, pub, { hello: true });
      if (d.bye) {
        if (!p) return;
        if (s.phase === 'play') p.left = true; else s.players.splice(s.players.indexOf(p), 1), s.phase === 'over' && this.toLobby();
        return this.changed();
      }
      if (!p) {
        if (s.phase !== 'lobby') return this.chan.send(id, pub, { error: '這間房已經開打了，等這局結束、房主回到房間再加入。' });
        if (s.players.length >= this.cap) return this.chan.send(id, pub, { error: `${this.game.name}這間房設定 ${this.cap} 人，已經滿了。` });
        p = { id, pub, name: cleanName(d.name), scores: {} };
        s.players.push(p); this.seen[id] = Date.now();
        return this.changed();
      }
      this.seen[id] = Date.now(); this.away.delete(id);
      if (p.left) { p.left = false; return this.changed(); }
      // 玩家會重送同一個動作直到收到 ack，所以每個動作只處理一次。
      const a = d.act;
      if (a && Number.isFinite(a.n) && a.n !== p.ack) {
        p.ack = a.n; p.why = null;
        if (s.phase === 'play' && a.step === this.step && a.move && typeof a.move === 'object') {
          const why = this.apply(s.players.indexOf(p), a.move);
          if (!why) return;
          p.why = why;
        }
      }
      this.sendTo(p);
    }
    apply(seat, move) {
      const { s } = this;
      if (s.phase !== 'play') return '這局已經結束';
      const why = this.game.act(s.g, seat, move, random);
      if (why) return why;
      this.settle();
      return null;
    }
    settle() {
      const { s, game } = this;
      if (game.over(s.g)) {
        s.phase = 'over'; s.gain = game.gain(s.g);
        s.players.forEach((p, i) => { p.scores[s.game] = (p.scores[s.game] || 0) + s.gain[i]; });
      }
      this.changed();
    }
    play(move) { return this.apply(0, move); }
    // 換遊戲。成功回傳 null，失敗回傳原因。
    pick(id) {
      const { s } = this, game = Object.hasOwn(root.Games, id) && root.Games[id];
      if (!game || s.phase !== 'lobby') return '現在不能換遊戲';
      if (s.players.length > game.max) return `${game.name}最多 ${game.max} 人`;
      s.game = id; this.changed();
      return null;
    }
    // 改房間設定，交給遊戲的 options 檢查。
    set(patch) {
      const { s } = this;
      if (s.phase !== 'lobby' || !this.game.options) return;
      (s.opts ||= {})[s.game] = this.game.options({ ...this.opts, ...patch }, s.players.length);
      this.changed();
    }
    addBot() {
      const { s } = this;
      if (s.phase !== 'lobby' || s.players.length >= this.cap) return;
      const name = ['阿土', '小美', '老王', '阿珠', '阿宏', '小芳'].find(n => !s.players.some(p => p.name === n));
      s.players.push({ id: 'bot' + random(1e9), bot: true, name, scores: {} });
      this.changed();
    }
    remove(i) {
      const p = this.s.players[i];
      if (i < 1 || !p || this.s.phase !== 'lobby') return;
      if (p.pub) this.chan.send(p.id, p.pub, { error: '房主把你移出這間房了。' });
      this.s.players.splice(i, 1);
      this.changed();
    }
    // saved：有存檔的遊戲可以從存檔接著玩。成功回傳 null，失敗回傳原因。
    deal(saved) {
      const { s } = this;
      if (s.phase === 'play') return '已經開始了';
      s.players = s.players.filter(p => !p.left);
      if (s.players.length < this.need) return this.toLobby(), this.changed(), '人數不夠';
      const who = s.players.map(p => ({ name: p.name, bot: !!p.bot }));
      const g = saved ? this.game.load(saved, s.players.length, random, who) : this.game.deal(s.players.length, random, who, this.opts);
      if (!g) return '這個存檔讀不出來';
      s.round++; s.g = g; s.phase = 'play'; s.gain = null;
      this.changed();
      return null;
    }
    toLobby() { Object.assign(this.s, { phase: 'lobby', g: null, gain: null }); this.s.players = this.s.players.filter(p => !p.left); }
    lobby() { this.toLobby(); this.changed(); }
    wake() { this.chan.check(); }
    leave() {
      clearInterval(this.timer); clearTimeout(this.bot); clearTimeout(this.window);
      this.s.players.forEach(p => p.pub && this.chan.send(p.id, p.pub, { error: '房主把這間房收掉了。' }));
      root.Store.set('host', null);
      setTimeout(() => this.chan.close(), 500);
    }
  }

  class Guest {
    // onWhy：房主退回動作時，把原因交給畫面。
    constructor(me, name, code, onView, onEnd, onWhy) {
      Object.assign(this, { me, code, name: cleanName(name), onView, onEnd, onWhy, started: Date.now(), heard: 0 });
      this.chan = new root.Net.Channel(me, 'guest', (id, pub, d) => this.receive(pub, d), up => { this.up = up; if (up) this.ping(); this.show(); });
      this.chan.start(code);
      root.Store.set('guest', { code });
      this.timer = setInterval(() => { this.ping(); this.show(); }, PING);
    }
    ping() {
      const d = { name: this.name };
      if (this.act) d.act = this.act;
      this.chan.send(null, this.host || null, d).catch(() => {});
    }
    receive(pub, d) {
      if (!d || this.done) return;
      if (this.host && this.host !== pub) return;
      this.host = pub; this.heard = Date.now();
      if (d.hello) return this.ping();
      if (d.error) { this.stop(); return this.onEnd(d.error); }
      if (!d.view) return;
      this.last = d.view;
      const mine = this.act && this.act.n === d.view.ack;
      if (mine || (this.act && this.act.step !== d.view.step)) this.act = null;
      this.show();
      if (mine && d.view.why) this.onWhy(d.view.why);
    }
    show() {
      if (this.done) return;
      const quiet = Date.now() - (this.heard || this.started);
      this.onView({ ...(this.last || { code: this.code, phase: 'joining' }), linked: !!this.up, isHost: false, hostAway: quiet > OFFLINE, busy: !!this.act });
    }
    play(move) {
      this.act = { n: Date.now(), step: this.last.step, move }; this.ping(); this.show();
      return null;
    }
    wake() { this.chan.check(); this.ping(); }
    stop() { this.done = true; clearInterval(this.timer); root.Store.set('guest', null); setTimeout(() => this.chan.close(), 500); }
    leave() { if (this.host) this.chan.send(null, this.host, { bye: true }).catch(() => {}); this.stop(); }
  }

  root.Room = { Host, Guest, cleanName };
})(globalThis);
