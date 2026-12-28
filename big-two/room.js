// 房間：房主的手機是裁判，保管整副牌並把各人看得到的部分送出去；玩家只送動作。
(function (root) {
  const R = root.Rules;
  const random = n => { const max = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= max); return a[0] % n; };
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const newCode = () => Array.from({ length: 6 }, () => LETTERS[random(LETTERS.length)]).join('');
  const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 10) || '玩家';
  const OFFLINE = 14000, TAKEOVER = root.BIGTWO_TAKEOVER || 45000, BOT_DELAY = root.BIGTWO_BOT_DELAY || 1100, PING = 4000;

  class Host {
    constructor(me, name, onView, saved) {
      this.me = me; this.onView = onView; this.seen = {};
      this.s = saved || { code: newCode(), v: 1, phase: 'lobby', round: 0, players: [{ id: me.id, name: cleanName(name), score: 0 }], g: null, gain: null };
      this.chan = new root.Net.Channel(me, 'host', (id, pub, d) => this.receive(id, pub, d), up => { this.up = up; this.show(); });
      this.chan.start(this.s.code);
      this.now = Date.now();
      this.s.players.forEach(p => { this.seen[p.id] = this.now; });
      this.timer = setInterval(() => this.tick(), 1000);
      this.changed(true);
    }
    get code() { return this.s.code; }
    online(p) { return p.bot || p.id === this.me.id || (!p.left && Date.now() - this.seen[p.id] < OFFLINE); }
    view(id) {
      const { s } = this, g = s.g, seat = s.players.findIndex(p => p.id === id);
      return {
        code: s.code, v: s.v, phase: s.phase, round: s.round, seat, host: 0,
        players: s.players.map((p, i) => ({
          name: p.name, bot: !!p.bot, on: this.online(p), score: p.score, left: g ? g.hands[i].length : 0, act: g ? g.acts[i] : null,
          gain: s.gain ? s.gain[i] : null, hand: s.phase === 'over' ? g.hands[i] : null
        })),
        hand: g && seat >= 0 ? g.hands[seat] : [], table: g ? g.table : null, by: g ? g.by : null, turn: g ? g.turn : null,
        must: g && g.turn === seat ? g.must : null, winner: g ? g.winner : null
      };
    }
    show() { this.onView({ ...this.view(this.me.id), linked: !!this.up, isHost: true }); }
    push() { this.s.players.forEach(p => this.sendTo(p)); }
    sendTo(p) { if (p.pub && !p.left) this.chan.send(p.id, p.pub, { view: this.view(p.id) }).catch(() => {}); }
    changed(quiet) {
      if (!quiet) this.s.v++;
      this.turnAt = Date.now();
      root.Store.set('host', this.s);
      this.show(); this.push();
      clearTimeout(this.bot);
      const g = this.s.g, p = g && this.s.phase === 'play' && this.s.players[g.turn];
      if (p && (p.bot || p.left)) this.bot = setTimeout(() => this.autoPlay(), BOT_DELAY);
    }
    autoPlay() {
      const g = this.s.g, seat = g.turn, others = g.hands.filter((_, i) => i !== seat).map(h => h.length);
      this.apply(seat, R.botPlay(g.hands[seat], g.table, g.must, Math.min(...others)));
    }
    tick() {
      const now = Date.now();
      // 房主手機剛從背景醒來：大家的「最後出現時間」都過期了，重新起算，免得誤判離線。
      if (now - this.now > 5000) { for (const id in this.seen) this.seen[id] = now; this.turnAt = now; }
      this.now = now;
      const mask = this.s.players.map(p => this.online(p)).join();
      if (mask !== this.mask) { this.mask = mask; this.show(); this.push(); }
      if (this.s.phase !== 'play') return;
      const p = this.s.players[this.s.g.turn];
      if (!this.online(p) && !p.left && now - Math.max(this.turnAt, this.seen[p.id]) > TAKEOVER) this.autoPlay();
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
        if (s.phase !== 'lobby') return this.chan.send(id, pub, { error: '這桌已經開打了，等這局結束、房主回到房間再加入。' });
        if (s.players.length >= 4) return this.chan.send(id, pub, { error: '這桌已經滿 4 個人了。' });
        p = { id, pub, name: cleanName(d.name), score: 0 };
        s.players.push(p); this.seen[id] = Date.now();
        return this.changed();
      }
      this.seen[id] = Date.now();
      if (p.left) { p.left = false; return this.changed(); }
      if (d.act && d.act.v === s.v && s.phase === 'play') {
        const cards = d.act.cards;
        if ((cards === null || (Array.isArray(cards) && cards.length <= 5)) && !this.apply(s.players.indexOf(p), cards)) return;
      }
      this.sendTo(p);
    }
    apply(seat, cards) {
      const { s } = this, why = R.act(s.g, seat, cards);
      if (why) return why;
      if (s.g.winner != null) {
        s.phase = 'over'; s.gain = R.settle(s.g);
        s.players.forEach((p, i) => { p.score += s.gain[i]; });
      }
      this.changed();
      return null;
    }
    play(cards) { return this.apply(0, cards); }
    addBot() {
      const { s } = this;
      if (s.phase !== 'lobby' || s.players.length >= 4) return;
      const name = ['阿土', '小美', '老王'].find(n => !s.players.some(p => p.name === n));
      s.players.push({ id: 'bot' + random(1e9), bot: true, name, score: 0 });
      this.changed();
    }
    remove(i) {
      const p = this.s.players[i];
      if (i < 1 || !p || this.s.phase !== 'lobby') return;
      if (p.pub) this.chan.send(p.id, p.pub, { error: '房主把你移出這桌了。' });
      this.s.players.splice(i, 1);
      this.changed();
    }
    deal() {
      const { s } = this;
      s.players = s.players.filter(p => !p.left);
      if (s.phase === 'play') return;
      if (s.players.length < 2) return this.toLobby(), this.changed();
      s.g = R.deal(s.players.length, random); s.phase = 'play'; s.gain = null; s.round++;
      this.changed();
    }
    toLobby() { Object.assign(this.s, { phase: 'lobby', g: null, gain: null }); this.s.players = this.s.players.filter(p => !p.left); }
    lobby() { this.toLobby(); this.changed(); }
    wake() { this.chan.check(); }
    leave() {
      clearInterval(this.timer); clearTimeout(this.bot);
      this.s.players.forEach(p => p.pub && this.chan.send(p.id, p.pub, { error: '房主把這桌收掉了。' }));
      root.Store.set('host', null);
      setTimeout(() => this.chan.close(), 500);
    }
  }

  class Guest {
    constructor(me, name, code, onView, onEnd) {
      Object.assign(this, { me, code, name: cleanName(name), onView, onEnd, started: Date.now(), heard: 0 });
      this.chan = new root.Net.Channel(me, 'guest', (id, pub, d) => this.receive(pub, d), up => { this.up = up; if (up) this.ping(); this.show(); });
      this.chan.start(code);
      root.Store.set('guest', { code });
      this.timer = setInterval(() => { this.ping(); this.show(); }, PING);
    }
    ping() {
      const d = { name: this.name };
      if (this.act && this.last && this.act.v === this.last.v) d.act = this.act;
      this.chan.send(null, this.host || null, d).catch(() => {});
    }
    receive(pub, d) {
      if (!d || this.done) return;
      if (this.host && this.host !== pub) return;
      this.host = pub; this.heard = Date.now();
      if (d.hello) return this.ping();
      if (d.error) { this.stop(); return this.onEnd(d.error); }
      if (d.view) { this.last = d.view; if (this.act && this.act.v !== d.view.v) this.act = null; this.show(); }
    }
    show() {
      if (this.done) return;
      const quiet = Date.now() - (this.heard || this.started);
      this.onView({ ...(this.last || { code: this.code, phase: 'joining' }), linked: !!this.up, isHost: false, hostAway: quiet > OFFLINE, busy: !!this.act });
    }
    play(cards) {
      const why = cards && R.check(cards, this.last.table, this.last.must);
      if (why) return why;
      this.act = { v: this.last.v, cards }; this.ping(); this.show();
      return null;
    }
    wake() { this.chan.check(); this.ping(); }
    stop() { this.done = true; clearInterval(this.timer); root.Store.set('guest', null); setTimeout(() => this.chan.close(), 500); }
    leave() { if (this.host) this.chan.send(null, this.host, { bye: true }).catch(() => {}); this.stop(); }
  }

  root.Room = { Host, Guest, cleanName };
})(globalThis);
