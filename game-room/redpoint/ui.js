// 撿紅點的畫面。
(function (root) {
  const G = root.Games.redpoint, { num, name, html, drawn } = root.Cards;
  let picked = null;
  const goal = v => G.TOTAL / v.players.length;
  const canAct = v => v.g.turn === v.seat && !v.busy;

  // 剛剛發生什麼事：誰出了或翻了哪張，吃到什麼。
  function show(v, who) {
    const { show: s, phase } = v.g;
    if (!s) return '<p>每次出一張，再翻一張</p>';
    const did = `${who(s.seat)}${s.from === 'hand' ? '出' : '翻到'}${name(s.card)}`, key = `${v.round}:${s.from}${s.card}`;
    // 吃到的牌這時已經不在桌上，排在一起讓大家看清楚。
    if (!s.took || s.took.length) {
      const pts = s.took ? G.total([s.card, ...s.took]) : 0;
      return `${html(s.card, { key, from: s.from === 'hand' ? s.seat : null })}${(s.took || []).map(c => html(c, { cls: 'hit' })).join('')}
        <p>${did}${s.took ? `<span class="big">${pts ? `吃到 ${pts} 分` : '吃到，沒有分數'}</span>` : phase === 'pick' ? '<span class="big">選一張來吃</span>' : ''}</p>`;
    }
    return `<p>${did}<span class="big">沒得吃，留在桌上</span></p>`;
  }
  function hand(v, mine) {
    const { hand, layout } = v.g, wide = innerWidth, w = wide >= 760 ? 68 : innerHeight <= 620 ? 46 : Math.min(66, Math.max(48, wide * 0.145));
    const per = hand.length > 7 ? Math.ceil(hand.length / 2) : hand.length, lap = Math.min(6, (Math.min(wide, 1100) - 24 - w) / Math.max(1, per - 1) - w);
    const row = part => `<div>${part.map(c => html(c, { cls: `${c === picked ? 'on' : ''}${mine && G.matches(layout, c).length ? ' can' : ''}`.trim(), button: `data-do="card" data-c="${c}" aria-pressed="${c === picked}"` })).join('')}</div>`;
    const top = hand.slice(0, hand.length - per), low = hand.slice(hand.length - per);
    return `<div class="hand" style="--lap:${lap.toFixed(1)}px">${top.length ? row(top) : ''}${row(low)}</div>`;
  }

  G.ui = {
    drawn,
    update(v) { if (v.phase !== 'play' || !v.g.hand.includes(picked)) picked = null; },
    table(v, { esc, status, leave }) {
      const g = v.g, n = v.players.length, me = v.seat, mine = g.turn === me, play = mine && g.phase === 'play', pick = mine && g.phase === 'pick';
      const who = i => (i === me ? '你' : ` ${esc(v.players[i].name)} `), target = pick ? g.show.card : picked;
      const list = target != null ? G.choices(g.layout, target) : [], hits = list.flat(), choose = canAct(v) && list.length > 1;
      const now = play ? '輪到你，出一張牌' : pick ? '輪到你，選一張來吃' : `${mine ? '你' : who(g.turn).trim()}的回合`;
      const foes = Array.from({ length: n - 1 }, (_, k) => (me + 1 + k) % n).map(i => {
        const p = v.players[i];
        return `<div class="foe${g.turn === i ? ' turn' : ''}" data-seat="${i}"><strong>${esc(p.name)}</strong><div class="n">${g.points[i]}<small> 分</small></div><div class="st">${p.on ? `剩 ${g.counts[i]} 張` : '離線'}</div></div>`;
      }).join('');
      const fresh = g.show && g.show.took && !g.show.took.length ? g.show : null;
      const table = g.layout.map(c => html(c, {
        key: `${v.round}:${c === fresh?.card ? fresh.from : 'table'}${c}`, from: c === fresh?.card && fresh.from === 'hand' ? fresh.seat : null, cls: hits.includes(c) ? 'hit' : c === fresh?.card ? 'new' : '',
        button: choose && hits.includes(c) ? `data-do="take" data-c="${c}"` : ''
      })).join('');
      const tip = status || (v.busy ? '送出中…' : pick ? '點桌上發亮的牌' : picked == null ? (play ? '上面有金線的牌吃得到' : `你 ${g.points[me]} 分，過 ${goal(v)} 分就贏`) :
        !list.length ? `${name(picked)}沒得吃，出了會留在桌上` : list.length > 1 ? '點桌上發亮的牌，選一張來吃' : `可以吃${list[0].map(name).join('、')}，共 ${G.total([picked, ...list[0]])} 分`);
      return `<div id="table" class="rp pk"><div class="bag"></div>
      <div class="bar"><span>第 ${v.round} 局，累計 ${v.players[me].score} 分</span>${leave}</div>
      <div class="pk-now${play || pick ? ' mine' : ''}" role="status">${now}</div><div class="clock"></div>
      <div class="foes">${foes}</div>
      <div class="rp-mid"><div class="rp-act"><div class="rp-deck">${g.deck ? html(null) : ''}<span>剩 ${g.deck} 張</span></div><div class="rp-show">${show(v, who)}</div></div>
      <div class="rp-table${g.layout.length > 14 ? " lots" : g.layout.length > 8 ? " some" : ""}" aria-label="桌上的牌">${table || '<p class="say">桌上沒有牌</p>'}</div></div>
      <section class="me${mine ? ' turn' : ''}" data-seat="${me}" aria-label="你的手牌"><div class="tip" role="status">${tip}</div>${hand(v, play)}
      <div class="acts"><button data-do="hint" ${play && !v.busy ? '' : 'disabled'}>提示</button><button class="go" data-do="put" ${play && !v.busy && picked != null && list.length < 2 ? '' : 'disabled'}>${list.length ? '吃' : '出牌'}</button></div></section></div>`;
    },
    detail: (v, i) => `<span class="soft">吃到 ${v.g.points[i]} 分，標準 ${goal(v)} 分</span><div class="minis">${v.g.taken[i].map(c => html(c)).join('')}</div>`,
    actions: {
      card(ctx, b) { const c = +b.dataset.c; picked = picked === c ? null : c; ctx.clear(); },
      hint(ctx) { picked = G.bot(ctx.view.g).card; ctx.clear(); },
      put(ctx) { if (picked != null) ctx.send({ card: picked, take: G.choices(ctx.view.g.layout, picked)[0]?.[0] }); },
      take(ctx, b) { ctx.send({ card: picked, take: +b.dataset.c }); }
    },
    rules: ['2 人各發 12 張，3 人各 8 張，4 人各 6 張，桌上翻開 4 張，剩下的當牌堆。先出的人隨機決定。',
      '輪到你時先出一張手牌，再翻一張牌堆的牌。兩張都是吃得到就吃，吃不到就留在桌上。',
      'A 到 9 湊 10 才能吃：A 配 9、2 配 8、3 配 7、4 配 6、5 配 5。10、J、Q、K 吃同點數。花色不限。',
      '一次吃一張，有兩張以上能吃時自己選。開局桌上就有三張同點數（5、10、J、Q、K）時，第四張一次全吃。',
      '紅 A 20 分，紅 2 到紅 8 照點數，紅 9、10、J、Q、K 各 10 分，黑桃 A 30 分，其他黑牌 0 分，全部共 240 分。',
      '牌出完後，分數減掉標準分就是這局的輸贏：2 人標準 120 分，3 人 80 分，4 人 60 分。']
  };
})(globalThis);
