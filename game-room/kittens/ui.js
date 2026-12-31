// 爆炸貓的畫面。圖都是自己畫的 SVG。
(function (root) {
  const K = root.Games.kittens, { CARDS, HOLDABLE } = K;
  const eyes = (y, c = '#15181f') => `<circle cx="25" cy="${y}" r="3" fill="${c}"/><circle cx="39" cy="${y}" r="3" fill="${c}"/><path d="M29 ${y + 6}q3 3 6 0" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;
  const head = (c, y = 0) => `<path d="M14 ${30 + y}V${10 + y}l11 8h14l11-8v${20}a18 17 0 0 1-36 0z" fill="${c}"/>`;
  const line = (d, c, w = 5) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ART = {
    kitten: head('#2b2f3a', 12) + eyes(42, '#ffd23f') + line('M32 28q0-12 10-14', '#a77b46', 3) + '<path d="M46 3l2 6 7-1-4 6 5 5-7 0-2 7-4-6-7 2 4-6-4-5 7 0z" fill="#f2711c"/>',
    defuse: line('M8 50q12-16 22-12', '#a77b46', 4) + line('M38 34q8-2 16-14', '#a77b46', 4) + line('M24 10 40 46M44 10 28 46', '#5b6b84') + '<circle cx="23" cy="52" r="7" fill="none" stroke="#1c8f55" stroke-width="5"/><circle cx="45" cy="52" r="7" fill="none" stroke="#1c8f55" stroke-width="5"/>',
    nope: '<circle cx="32" cy="32" r="24" fill="#d8232f"/>' + line('M22 22 42 42M42 22 22 42', '#fff', 7),
    attack: '<path d="M36 4 12 36h16l-6 24 28-34H33z" fill="#f2711c"/>',
    skip: line('M8 44q18-34 40-12', '#2357b8', 6) + '<path d="M56 40 38 37 52 23z" fill="#2357b8"/><circle cx="30" cy="50" r="5" fill="#8fa3c4"/>',
    favor: '<path d="M10 28h44v28H10z" fill="#c9427e"/><path d="M6 20h52v11H6z" fill="#e05f98"/><path d="M28 20h8v36h-8z" fill="#ffd23f"/>' + line('M32 19q-16-2-12-10t12 10q16-2 12-10t-12 10', '#d9a800', 4),
    shuffle: line('M8 20h10q8 0 14 12t14 12h6', '#7a45b0') + line('M8 44h10q8 0 14-12t14-12h6', '#1c8f55') + '<path d="M50 12l10 8-10 8zM50 36l10 8-10 8z" fill="#15181f"/>',
    future: '<path d="M16 58l5-10h22l5 10z" fill="#a77b46"/><circle cx="32" cy="28" r="22" fill="#8f7be0"/><path d="M16 29q16-18 32 0-16 16-32 0z" fill="#fff"/><circle cx="32" cy="28" r="6" fill="#2b2f3a"/>',
    cat1: '<rect x="8" y="34" width="48" height="24" rx="12" fill="#ece6d6" stroke="#c9bfa6" stroke-width="2"/><path d="M8 36V14l12 8h24l12-8v22q-24 8-48 0z" fill="#f47c4c"/>' + line('M22 24l-3 11M34 23l-3 12M46 24l-3 11', '#ffc2a6', 3) + eyes(45),
    cat2: head('#8b93a3', -4) + eyes(24) + '<path d="M8 36h48v22H8z" fill="#c79457"/><path d="M8 36l-5 9h22l7-9zM56 36l5 9H39l-7-9z" fill="#dfb27a"/>',
    cat3: '<path d="M12 24V6l12 8zM52 24V6l-12 8z" fill="#2a9d9d"/><circle cx="32" cy="34" r="23" fill="#38b6b6"/>' + line('M14 24q18-14 36 0M11 48q20 12 42-2', '#1f7f7f', 3) + line('M50 50q10 2 10 9', '#38b6b6', 3) + eyes(34),
    cat4: '<path d="M6 26V6l14 12h24L58 6v20a26 28 0 0 1-52 0z" fill="#1c8f55"/><path d="M12 26h40a20 22 0 0 1-40 0z" fill="#ef4a57"/>' + eyes(33) + '<path d="M18 30v4M46 30v4M32 45v3" stroke="#15181f" stroke-width="2"/>',
    cat5: '<circle cx="32" cy="32" r="28" fill="#c3d3f2"/><circle cx="32" cy="32" r="23" fill="#0b2656"/><path d="M18 34V16l9 7h10l9-7v18a14 13 0 0 1-28 0z" fill="#ffd23f"/>' + eyes(33) + '<path d="M50 8l8-4" stroke="#d8232f" stroke-width="4"/>'
  };
  const INFO = {
    defuse: '抽到爆炸貓時會自動用掉', nope: '別人出牌後，可以取消那張牌', attack: '不用抽牌，下一位要連走 2 回合', skip: '不用抽牌，結束這個回合',
    favor: '指定一個人，對方要選一張牌給你', shuffle: '把抽牌堆重新洗過', future: '偷看牌堆最上面 3 張'
  };
  const KIND = { pair: '兩張相同', triple: '三張相同', five: '五張不同' };
  const COMBO = { pair: '指定一個人，隨機抽對方一張牌', triple: '指定一個人，指名要一種牌', five: '從棄牌堆拿回一張牌' };
  const kindName = k => KIND[k] || CARDS[k].name;

  const svg = t => `<svg viewBox="0 0 64 64" aria-hidden="true">${ART[t]}</svg>`;
  const face = t => svg(t) + `<span>${CARDS[t].name}</span>`;
  const card = (t, cls = '') => `<div class="kc ${cls}">${face(t)}</div>`;

  // picked：每種牌選了幾張。mode：出牌前還要選對象（target）或指名（want）。
  let picked = {}, mode = null, target = null, pos = 0, step = null, stepAt = 0;
  const cards = () => HOLDABLE.flatMap(t => Array(picked[t] || 0).fill(t));
  const reset = () => { picked = {}; mode = null; target = null; };
  const count = (hand, t) => hand.filter(c => c === t).length;
  const targets = g => g.alive.flatMap((a, i) => (a && i !== g.seat && g.counts[i] ? [i] : []));
  // 對象和指名還沒選時，先用能選的代入，只檢查牌本身能不能出。
  const reason = g => {
    const c = cards();
    return K.needsTarget(K.classify(c)) && !targets(g).length ? '其他人都沒有手牌' : K.check(g, c, targets(g)[0], 'defuse');
  };
  const canAnswer = g => g.phase === 'nope' && g.alive[g.seat] && g.pending.last !== g.seat && !g.pending.ok.includes(g.seat);

  function sentence(e, who) {
    const a = who(e.by), b = e.to != null ? who(e.to) : '', c = e.card ? `「${CARDS[e.card].name}」` : '一張牌';
    return {
      play: () => `${a}${b ? `對${b}` : ''}出了${kindName(e.kind)}${e.want ? `，指名「${CARDS[e.want].name}」` : ''}`,
      nope: () => `${a}喊了拒絕`, cancelled: () => `${a}的${kindName(e.kind)}被取消了`,
      draw: () => `${a}抽了${c}`, defuse: () => `${a}抽到爆炸貓，拆除了`, boom: () => `${a}爆炸出局`,
      steal: () => `${a}從${b}那裡抽走${c}`, give: () => `${a}給了${b}${c}`, named: () => `${a}從${b}那裡拿到${c}`,
      missed: () => `${b}沒有${c}`, empty: () => `${b}已經沒有手牌`, pick: () => `${a}從棄牌堆拿回${c}`
    }[e.t]();
  }

  function foe(v, i, esc) {
    const p = v.players[i], g = v.g, choose = mode === 'target' && targets(g).includes(i), out = !g.alive[i];
    const acting = g.phase === 'give' ? g.ask.from === i : g.turn === i;
    const st = out ? '出局' : !p.on ? '離線' : choose ? '點這裡' : g.turn === i ? (g.turns > 1 ? `還有 ${g.turns} 回合` : '進行中') : '';
    const inner = `<strong>${esc(p.name)}</strong><div class="n">${out ? '0' : g.counts[i]}<small> 張</small></div><div class="st">${st}</div>`;
    const cls = `foe${acting && !out ? ' turn' : ''}${out ? ' out' : ''}`;
    return choose ? `<button class="${cls}" data-do="target" data-c="${i}">${inner}</button>` : `<div class="${cls}">${inner}</div>`;
  }
  function hand(g, live) {
    return `<div class="kh">${HOLDABLE.filter(t => g.hand.includes(t)).map(t => {
      const n = count(g.hand, t), k = picked[t] || 0;
      return `<button class="kc${k ? ' on' : ''}" data-do="card" data-c="${t}" ${live ? '' : 'disabled style="opacity:1"'} aria-label="${CARDS[t].name}，有 ${n} 張，選了 ${k} 張">${face(t)}${n > 1 || k ? `<b class="x">${k ? `${k}/${n}` : '×' + n}</b>` : ''}</button>`;
    }).join('') || '<p class="say">沒有手牌</p>'}</div>`;
  }
  const btn = (id, text, on = true, go = false, extra = '') => `<button data-do="${id}" ${extra} ${go ? 'class="go"' : ''} ${on ? '' : 'disabled'}>${text}</button>`;
  const acts = html => `<div class="acts">${html}</div>`;

  // 下半部：依現在該我做什麼，決定提示、內容與按鈕。
  function mine(v, esc) {
    const g = v.g, name = i => esc(v.players[i].name), free = !v.busy, me = g.turn === g.seat;
    if (!g.alive[g.seat]) return { tip: '你爆炸出局了，看其他人分勝負', body: '' };
    if (g.phase === 'nope') {
      const p = g.pending, timer = g.timer ? '<div class="timer"><i></i></div>' : '';
      const what = `${p.by === g.seat ? '你' : name(p.by)}的${kindName(p.kind)}`, state = p.nopes % 2 ? '目前被拒絕' : p.nopes ? '目前仍然有效' : '要拒絕嗎？';
      if (!canAnswer(g)) return { tip: '等其他人回應', body: timer + hand(g, false) };
      if (!g.hand.includes('nope')) return { tip: `${what}${p.nopes ? '，' + state : ''}。你沒有拒絕，自動放行`, body: timer + hand(g, false) };
      return { on: true, tip: `${what}，${state}`, body: timer + hand(g, false) + acts(btn('ok', '放行', free) + btn('nope', '拒絕！', free, true)) };
    }
    if (g.phase === 'give' && g.ask.from === g.seat) {
      const c = cards();
      return { on: true, tip: `選一張牌給 ${name(g.turn)}`, body: hand(g, true) + acts(btn('give', '給這張', free && c.length === 1, true)) };
    }
    if (!me) {
      const doing = { insert: '正在藏爆炸貓', pick: '正在挑棄牌堆', give: `在等 ${g.ask ? name(g.ask.from) : ''} 給牌` }[g.phase];
      return { tip: `${name(g.turn)} ${doing || '的回合'}`, body: hand(g, false) };
    }
    if (g.phase === 'give') return { tip: `等 ${name(g.ask.from)} 選牌給你`, body: hand(g, false) };
    if (g.phase === 'insert') {
      const at = Math.min(pos, g.deck), label = at === 0 ? '最上面' : at === g.deck ? '最下面' : `第 ${at + 1} 張`;
      return { on: true, tip: '拆除成功！把爆炸貓藏回牌堆，只有你知道位置', body: `<div class="step">${btn('up', '−', at > 0, false, 'aria-label="往上一張"')}<b>${label}</b>${btn('down', '+', at < g.deck, false, 'aria-label="往下一張"')}</div>`
        + acts(btn('top', '最上面') + btn('any', '隨機') + btn('bottom', '最下面')) + acts(btn('insert', '藏在這裡', free, true)) };
    }
    if (g.phase === 'pick') return { on: true, tip: '選一張棄牌拿回手上', body: `<div class="opts">${HOLDABLE.filter(t => g.discard.includes(t)).map(t => `<button class="kc" data-do="pickup" data-c="${t}" ${free ? '' : 'disabled'}>${face(t)}</button>`).join('')}</div>` };
    if (mode === 'want') return { on: true, tip: `要跟 ${name(target)} 拿哪一種牌？`, body: `<div class="opts">${HOLDABLE.map(t => `<button class="kc" data-do="want" data-c="${t}">${face(t)}</button>`).join('')}</div>` + acts(btn('cancel', '取消')) };
    if (mode === 'target') return { on: true, tip: '點上面的玩家，選擇對象', body: hand(g, false) + acts(btn('cancel', '取消')) };
    const c = cards(), kind = K.classify(c), why = c.length ? reason(g) : null;
    const tip = !c.length ? (g.turns > 1 ? `輪到你，還有 ${g.turns} 回合。出牌或抽牌` : '輪到你，可以出牌，最後要抽一張') : why || `${kindName(kind)}：${COMBO[kind] || INFO[kind]}`;
    return { on: true, tip, body: hand(g, true) + acts(btn('play', '出牌', free && c.length && !why, !!c.length) + btn('draw', '抽牌', free, !c.length)) };
  }

  function send(ctx, move) { if (ctx.send(move)) { reset(); ctx.draw(); } }
  function commit(ctx, want) { send(ctx, { type: 'play', cards: cards(), ...(target != null && { target }), ...(want && { want }) }); }
  function aim(ctx, i) {
    target = i;
    if (K.classify(cards()) === 'triple') { mode = 'want'; ctx.clear(); } else commit(ctx);
  }

  K.ui = {
    update(v, fresh, context) {
      const g = v.g;
      if (v.phase !== 'play') { reset(); step = null; return; }
      for (const t in picked) picked[t] = Math.min(picked[t], count(g.hand, t));
      if (g.turn !== g.seat || g.phase !== 'turn') { mode = null; target = null; if (g.phase !== 'give') picked = {}; }
      if (target != null && !targets(g).includes(target)) { mode = null; target = null; }
      if (v.step === step) return;
      step = v.step; stepAt = Date.now();
      if (g.phase === 'insert') pos = 0;
      // 沒有「拒絕」的人自動放行。時間隨機，才不會讓人從反應快慢猜出你有沒有。
      if (canAnswer(g) && !g.hand.includes('nope')) {
        const at = v.step;
        setTimeout(() => { const c = context(); if (c.view?.phase === 'play' && c.view.step === at && canAnswer(c.view.g)) c.send({ type: 'ok' }); }, 1000 + Math.random() * 2000);
      }
    },
    lobby(v) {
      const on = v.opts?.timer !== false, sec = K.NOPE_MS / 1000;
      return v.isHost ? `<button data-do="timer" role="checkbox" aria-checked="${on}" class="kc-check"><i>${on ? '✓' : ''}</i><span>拒絕倒數 ${sec} 秒<small>${on ? '時間到沒拒絕，就當作放行' : '不倒數，等有「拒絕」的人決定'}</small></span></button>`
        : `<p>${on ? `拒絕倒數 ${sec} 秒` : '拒絕不倒數'}</p>`;
    },
    // 倒數條用動畫跑，畫面換新時接著原本的進度。
    drawn(el) {
      const bar = el.querySelector('.timer i');
      if (bar) bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: K.NOPE_MS, fill: 'forwards' }).currentTime = Date.now() - stepAt;
    },
    table(v, { esc, status, leave }) {
      const g = v.g, n = v.players.length, m = mine(v, esc), who = i => (i === g.seat ? '你' : ` ${esc(v.players[i].name)} `);
      const foes = Array.from({ length: n - 1 }, (_, k) => (Math.max(g.seat, 0) + 1 + k) % n), top = g.discard[g.discard.length - 1];
      return `<div id="table" class="boom"><div class="bag"></div>
      <div class="bar"><span>第 ${v.round} 局，你 ${v.players[v.seat].score} 分</span>${leave}</div>
      <div class="foes">${foes.map(i => foe(v, i, esc)).join('')}</div>
      <div class="mid">
        <div class="piles"><div><div class="kc back">${svg('kitten')}<span>${g.deck} 張</span></div>裡面有 ${g.kittens} 隻爆炸貓</div><div>${top ? card(top) : '<div class="slot"></div>'}棄牌堆</div></div>
        ${g.known.length ? `<div class="seen">接下來${g.known.map(t => card(t, 'sm')).join('')}</div>` : ''}
        <ul class="klog">${g.log.slice(-3).map(e => `<li>${sentence(e, who).trim()}</li>`).join('')}</ul>
      </div>
      <section class="me${m.on ? ' turn' : ''}" aria-label="你的手牌"><div class="tip" role="status">${status || m.tip}</div>${m.body}</section></div>`;
    },
    actions: {
      card(ctx, b) {
        const t = b.dataset.c, g = ctx.view.g;
        if (g.phase === 'give') picked = picked[t] ? {} : { [t]: 1 };
        else picked[t] = ((picked[t] || 0) + 1) % (Math.min(3, count(g.hand, t)) + 1);
        ctx.clear();
      },
      play(ctx) {
        const g = ctx.view.g, why = reason(g), list = targets(g);
        if (why) return ctx.say(why);
        if (!K.needsTarget(K.classify(cards()))) return commit(ctx);
        if (list.length === 1) return aim(ctx, list[0]);
        mode = 'target'; ctx.clear();
      },
      target(ctx, b) { aim(ctx, +b.dataset.c); },
      want(ctx, b) { commit(ctx, b.dataset.c); },
      cancel(ctx) { mode = null; target = null; ctx.clear(); },
      draw(ctx) { send(ctx, { type: 'draw' }); },
      timer(ctx) { ctx.set({ timer: !ctx.view.opts.timer }); },
      ok(ctx) { ctx.send({ type: 'ok' }); }, nope(ctx) { ctx.send({ type: 'nope' }); },
      give(ctx) { send(ctx, { type: 'give', card: cards()[0] }); },
      pickup(ctx, b) { send(ctx, { type: 'pick', card: b.dataset.c }); },
      up(ctx) { pos = Math.max(0, Math.min(pos, ctx.view.g.deck) - 1); ctx.draw(); }, down(ctx) { pos = Math.min(ctx.view.g.deck, pos + 1); ctx.draw(); },
      top(ctx) { pos = 0; ctx.draw(); }, bottom(ctx) { pos = ctx.view.g.deck; ctx.draw(); },
      any(ctx) { pos = Math.floor(Math.random() * (ctx.view.g.deck + 1)); ctx.draw(); },
      insert(ctx) { send(ctx, { type: 'insert', pos: Math.min(pos, ctx.view.g.deck) }); }
    },
    rules: ['輪流抽牌，抽到爆炸貓又沒有「拆除」就出局，最後留下的人贏，得 1 分。',
      '輪到你時可以出任意張牌，最後抽一張結束回合。每人起手 8 張，其中一張是「拆除」。',
      '抽到爆炸貓會自動用掉「拆除」，再由你把它藏回牌堆任意位置。',
      ...['nope', 'attack', 'skip', 'favor', 'shuffle', 'future'].map(t => `${CARDS[t].name}：${INFO[t]}。`),
      '被攻擊時再出攻擊，下一位要走你剩下的回合再加 2。跳過只抵銷 1 個回合。',
      '組合技任何同名的牌都能湊。兩張相同：隨機抽對方一張。三張相同：指名要一種牌。五張都不同：從棄牌堆拿回一張。',
      '每次出牌後，別人可以拒絕，拒絕也能被拒絕。沒有「拒絕」的人會自動放行。',
      '開局前房主可以選要不要倒數。有倒數時要在 6 秒內決定；不倒數就等大家都決定完。']
  };
})(globalThis);
