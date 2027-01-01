// 31 點的畫面。
(function (root) {
  const G = root.Games.thirtyone, { html, name, clock, drawn } = root.Cards, SUITS = ['梅花', '方塊', '紅心', '黑桃'];
  // picked：準備丟掉的牌。sureAt：敲桌要按兩次，免得手滑。
  let picked = null, sureAt = 0, step = null, stepAt = 0;
  const btn = (act, text, ok, cls = '') => `<button class="${cls}" data-do="${act}" ${ok ? '' : 'disabled'}>${text}</button>`;
  const label = r => (r.suit == null ? `三條 ${G.TRIO} 點` : `${SUITS[r.suit]} ${r.n} 點`);
  const coins = (n, lost = 0) => `<span class="to-coins" role="img" aria-label="剩 ${n} 枚籌碼">${Array.from({ length: G.LIVES }, (_, k) => `<i class="${k < n ? '' : k < n + lost ? 'lost' : 'none'}"></i>`).join('')}</span>`;
  const ban = g => (g.got?.from === 'pile' ? g.got.card : null);
  const VARIANTS = [['trio', '三條算 30.5 點', '三張同點數，只輸給 31 點'], ['ride', '可以跳過', '輪到自己時可以不換牌，不扣籌碼'], ['swap', '可以換整副', '桌上多放三張明牌，可以用手上三張一次換走']];

  function table(v, { esc, status, leave }) {
    const g = v.g, me = v.seat, n = v.players.length, id = `${v.code}${v.round}:${g.round}`, mine = g.turn === me, free = mine && !v.busy, trio = g.opts.trio;
    const who = i => (i === me ? '你' : ` ${esc(v.players[i].name)} `), names = l => l.map(i => who(i).trim()).join('、');
    const r = g.result, turn = g.phase === 'turn', drop = g.phase === 'drop', out = i => !g.counts[i], rated = i => G.rate(g.hands[i], trio);
    const did = i => {
      const a = g.acts[i];
      return !a ? '' : { draw: '抽一張', take: `拿${name(a.card ?? 0)}`, knock: '敲桌', ride: '跳過', swap: '換了三張' }[a.t];
    };
    const tag = i => `<span class="cz-pt${r.blitz.includes(i) ? ' good' : r.loss[i] ? ' bust' : ''}">${label(rated(i))}</span>`;
    const state = i => {
      if (out(i)) return g.out[i] ? `第 ${g.out[i]} 局淘汰` : '淘汰';
      if (r) return r.loss[i] ? `<b class="down">扣 ${r.loss[i]} 枚</b>` : '沒扣';
      if (!v.players[i].on) return '離線';
      if (g.knock === i) return '<b>敲桌了</b>';
      return g.turn === i ? (drop ? '選牌丟' : '考慮中') : did(i) || '&nbsp;';
    };
    const foe = i => `<div class="foe${g.turn === i ? ' turn' : ''}${out(i) ? ' out' : ''}${g.knock === i ? ' knock' : ''}" data-seat="${i}"><strong>${esc(v.players[i].name)}</strong>${coins(g.chips[i], r?.loss[i])}
      <div class="to-hand">${Array.from({ length: g.counts[i] }, (_, k) => html(g.hands ? g.hands[i][k] : null, { key: `${id}:${i}-${k}${g.hands ? 'o' : ''}`, cls: g.hands && !rated(i).cards.includes(g.hands[i][k]) ? 'dim' : '' })).join('')}</div>
      ${r && !out(i) ? tag(i) : ''}<div class="st">${state(i)}</div></div>`;

    const now = r ? (r.blitz.length ? `${names(r.blitz)} 31 點！` : `${names([g.knock])}敲桌，攤牌`) : g.knock >= 0 ? (mine ? '輪到你，最後一次換牌' : `${names([g.knock])}敲桌了，等${who(g.turn)}換牌`) : mine ? (drop ? '選一張丟掉' : '輪到你') : `輪到${who(g.turn)}`;

    // 中間：牌堆、棄牌堆，攤牌時換成這局的結果。
    const pickable = act => (free && turn ? `data-do="${act}"` : '');
    const lost = r ? r.loss.flatMap((x, i) => (x ? [i] : [])) : [];
    const said = g.last && !r ? (a => `${who(g.last.seat)}${did(g.last.seat)}${a?.drop != null ? `，丟${name(a.drop)}` : ''}`.trim())(g.acts[g.last.seat]) : '每人三張，翻開一張棄牌';
    const middle = r
      ? `<div class="to-end"><p data-k="${id}:r" data-pop>${r.redo ? '剩下的人會一起淘汰，這局不扣' : r.blitz.length ? `${r.early ? '發牌就 31 點，' : ''}${names(lost)}各扣 1 枚` : `最低 ${r.low} 點，${lost.map(i => `${names([i])}扣 ${r.loss[i]} 枚`).join('、')}`}</p>${r.loss[g.knock] === 2 ? '<small>敲桌的人最低，多扣 1 枚</small>' : ''}</div>`
      : `<div class="to-piles"><div class="to-pile">${html(null, { cls: free && turn ? 'can' : '', button: pickable('draw') })}<small>牌堆 ${g.deck} 張</small></div>
        <div class="to-pile" aria-label="棄牌堆">${g.top == null ? '<span class="to-none"></span>' : html(g.top, { key: `${id}:p${g.top}:${g.pile}`, from: g.by, cls: free && turn ? 'can' : '', button: pickable('take') })}<small>棄牌</small></div>
        ${g.spare ? `<div class="to-pile to-spare" aria-label="可以換的三張"><div class="to-hand">${g.spare.map(c => html(c, { key: `${id}:s${c}` })).join('')}</div><small>整副換 ${label(G.rate(g.spare, trio))}</small></div>` : ''}</div>
        <p class="to-said">${said}</p>`;

    return `<div id="table" class="to cz pk"><div class="bag"></div>
      <div class="bar"><span>第 ${g.round} 局，你剩 <b>${g.chips[me]}</b> 枚籌碼</span>${leave}</div>
      <div class="pk-now${mine ? ' mine' : ''}" role="status">${now}</div>${clock(g.time, stepAt)}
      <div class="to-foes n${n - 1}">${Array.from({ length: n - 1 }, (_, k) => foe((me + 1 + k) % n)).join('')}</div>
      <div class="to-mid">${middle}</div>${own(v, { id, status, free, turn, drop: drop && mine, out: out(me), r, names, coins: coins(g.chips[me], r?.loss[me]) })}</div>`;
  }

  function own(v, { id, status, free, turn, drop, out, r, names, coins }) {
    const g = v.g, me = v.seat, trio = g.opts.trio, rest = drop && picked != null ? g.hand.filter(c => c !== picked) : null;
    const box = (tip, body) => `<section class="me${g.turn === me ? ' turn' : ''}" data-seat="${me}" aria-label="你的牌"><div class="tip" role="status">${status || (v.busy ? '送出中…' : tip)}</div>${body}</section>`;
    const skip = g.skip ? btn('skip', '直接看結果', !v.busy) : '';
    if (out) return box(`你在第 ${g.out[me]} 局淘汰，看其他人打完`, skip ? `<div class="acts">${skip}</div>` : '');

    // 四張牌時，先照「丟掉最差的一張」標出算分的牌。
    const best = drop ? g.hand.filter(c => c !== G.keep(g.hand, ban(g), trio).card) : g.hand, rated = G.rate(rest || best, trio);
    const hand = `<div class="to-own">${g.hand.map(c => html(c, { key: `${id}:m${c}`, cls: `${c === picked ? 'on' : ''}${rated.cards.includes(c) ? ' in' : ''}${c === ban(g) ? ' stuck' : ''}`.trim(), button: `data-do="card" data-c="${c}" aria-pressed="${c === picked}" ${free && drop ? '' : 'disabled'}` })).join('')}
      <div class="to-side"><b>${r && r.loss[me] ? `<span class="down">扣 ${r.loss[me]} 枚</span>` : drop && !rest ? '四張' : label(rated)}</b>${coins}</div></div>`;
    if (r) {
      const wait = g.ready.flatMap((x, i) => (x || i === me ? [] : [i])), live = g.chips.filter(Boolean).length;
      return box(!g.chips[me] ? '你的籌碼用完，淘汰了' : g.ready[me] && wait.length ? `等 ${names(wait)}` : `你是${label(rated)}`, `${hand}<div class="acts">${skip}${btn('ready', live === 1 ? '看結算' : g.chips[me] ? '下一局' : '繼續看', !v.busy && !g.ready[me], 'go')}</div>`);
    }
    const tip = drop ? (rest ? `丟掉${name(picked)}，剩${label(rated)}` : `點一張要丟的牌${ban(g) != null ? '，剛拿的不能丟' : ''}`) : turn && g.turn === me ? (g.knock >= 0 ? '換完這次就攤牌' : '從牌堆抽，或拿棄牌，再丟一張') : g.knock === me ? '你敲桌了，等大家換完最後一次' : g.acts[me] && g.knock >= 0 ? '等其他人換完就攤牌' : '等其他人換牌';
    const go = free && turn;
    // 丟牌和換牌用同一排按鈕的位置，畫面才不會跳動。
    const row = drop ? btn('drop', picked == null ? '丟掉' : `丟掉${name(picked)}`, free && picked != null, 'go')
      : `${btn('draw', '抽牌', go, 'ok')}${btn('take', g.top == null ? '拿棄牌' : `拿${name(g.top)}`, go && g.top != null, 'ok')}${g.spare ? btn('swap', '換三張', go) : ''}${g.opts.ride ? btn('ride', '跳過', go) : ''}${btn('knock', sureAt ? '確定？' : '敲桌', go && g.knock < 0, 'red')}`;
    return box(tip, `${hand}<div class="acts">${row}</div>`);
  }

  G.ui = {
    hint: '你的手機負責發牌，玩的時候請讓畫面開著。人不夠可以加電腦。', drawn, table,
    lobby(v) {
      const o = G.options(v.opts);
      return v.isHost ? VARIANTS.map(([k, t, more]) => `<button data-do="rule" data-c="${k}" role="checkbox" aria-checked="${o[k]}" class="kc-check"><i>${o[k] ? '✓' : ''}</i><span>${t}<small>${more}</small></span></button>`).join('')
        : `<p class="soft">這場的玩法：${VARIANTS.filter(([k]) => o[k]).map(x => x[1]).join('、') || '基本規則'}。</p>`;
    },
    update(v) {
      if (v.phase !== 'play') { step = picked = null; sureAt = 0; return; }
      if (v.step !== step) { step = v.step; stepAt = Date.now(); sureAt = 0; picked = null; }
    },
    detail: (v, i) => `<span class="soft">${v.g.chips[i] ? `剩 ${v.g.chips[i]} 枚籌碼` : `第 ${v.g.out[i]} 局淘汰`}</span>`,
    actions: {
      rule(ctx, b) { const k = b.dataset.c; ctx.set({ [k]: !G.options(ctx.view.opts)[k] }); },
      card(ctx, b) {
        const c = +b.dataset.c;
        if (c === ban(ctx.view.g)) return ctx.say('剛從棄牌堆拿的牌不能馬上丟回去');
        picked = picked === c ? null : c; ctx.clear();
      },
      draw(ctx) { ctx.send({ type: 'draw' }); },
      take(ctx) { ctx.send({ type: 'take' }); },
      swap(ctx) { ctx.send({ type: 'swap' }); },
      ride(ctx) { ctx.send({ type: 'ride' }); },
      drop(ctx) { if (picked != null) ctx.send({ type: 'drop', card: picked }); },
      knock(ctx) {
        if (sureAt) { sureAt = 0; ctx.send({ type: 'knock' }); return; }
        const at = sureAt = Date.now();
        ctx.say('再按一次就敲桌，最低分要扣 2 枚', 3500);
        setTimeout(() => { if (sureAt === at) { sureAt = 0; ctx.draw(); } }, 3500);
      },
      ready(ctx) { ctx.send({ type: 'ready' }); },
      skip(ctx) { ctx.send({ type: 'skip' }); }
    },
    rules: ['2 到 6 人，52 張牌，每人三張、三枚籌碼。手上同一花色的點數加起來，越接近 31 越好。',
      'A 是 11 點，J、Q、K 是 10 點，其他照數字。只算總和最高的那個花色。',
      '輪到你時，從牌堆抽一張，或拿棄牌堆最上面那張，再丟掉一張。剛從棄牌堆拿的那張不能馬上丟回去。',
      '覺得點數夠了，可以不換牌直接敲桌。其他人各換最後一次牌，然後攤牌。',
      '攤牌時點數最低的人扣 1 枚，同分最低的都扣。敲桌的人最低或並列最低，扣 2 枚。',
      '拿到 31 點馬上攤牌，其他人各扣 1 枚，發牌時就拿到也算。',
      '籌碼歸零就淘汰，留到最後的人贏，得 1 分。剩下的人會一起歸零時，這局不扣，重打。',
      '開始前房主可以選：三條算 30.5 點（預設開啟）、可以跳過不換牌、桌上多放三張明牌可以整副換走。']
  };
})(globalThis);
