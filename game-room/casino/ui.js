// 電腦當莊的三款遊戲的畫面。三款共用下注、玩家列和結算，只有中間的牌和說明不同。
(function (root) {
  const { html, clock, drawn } = root.Cards, { sum } = root.Casino, { tenhalf: T, blackjack: J, baccarat: B } = root.Games;
  const CHIPS = [20, 100, 500];
  // draft：還沒送出的下注。
  let draft = {}, chip = 100, key = '', step = null, stepAt = 0;
  const signed = n => `${n > 0 ? '+' : ''}${n}`, tone = n => (n > 0 ? 'up' : n < 0 ? 'down' : '');
  const btn = (act, text, ok, cls = '', c = '') => `<button class="${cls}" data-do="${act}" ${c && `data-c="${c}"`} ${ok ? '' : 'disabled'}>${text}</button>`;
  const MOVES = { hit: '要牌', stand: '停牌', double: '加倍', split: '分牌' };
  const pill = (t, cls = '') => `<span class="cz-pt ${cls}">${t}</span>`;

  // 房間裡選打幾局、打完後的結算表。梭哈也用（見 ../showhand/ui.js）。
  const lobby = (G, intro) => v => `<div class="cz-opt" role="group" aria-label="一桌打幾局"><span>打幾局</span>${G.HANDS.map(n => `<button data-do="hands" data-c="${n}" aria-pressed="${v.opts?.hands === n}" ${v.isHost ? '' : 'disabled'}>${n}</button>`).join('')}</div>
        <p class="soft">${intro}每人 ${G.START} 籌碼開始，只是計分用，不涉及真錢。</p>`;
  const over = G => (v, esc) => {
    const g = v.g, list = v.players.map((p, i) => ({ ...p, i, net: g.net[i] })).sort((a, b) => b.net - a.net), my = g.net[v.seat];
    return `<h1>${my > 0 ? `你贏了 ${my}` : my < 0 ? `你輸了 ${-my}` : '你沒輸沒贏'}</h1>
        <table><thead><tr><th>${G.name}，共 ${g.total} 局</th><th>這桌</th><th>累計</th></tr></thead><tbody>${list.map(p => `<tr><td>${p.i === v.seat ? '你' : esc(p.name)}${g.loans[p.i] ? `<br><small class="soft">借過 ${g.loans[p.i]} 次</small>` : ''}</td><td>${signed(p.net)}</td><td><strong>${signed(p.score)}</strong></td></tr>`).join('')}</tbody></table>`;
  };
  Object.assign(root.Casino, { lobby, over });

  // 一手牌的點數。有蓋著的牌就先不寫。
  const points = {
    tenhalf(cards) { const t = T.tag(cards); return t === 'bust' ? pill('爆牌', 'bust') : t === 'five' ? pill('過五關', 'good') : t === 'ten' ? pill('10 點半', 'good') : pill(T.label(T.half(cards))); },
    blackjack(cards, split) { const { n, soft } = J.count(cards); return n > 21 ? pill('爆牌', 'bust') : !split && J.natural(cards) ? pill('Blackjack', 'good') : pill(`${soft && n < 21 ? `${n - 10} 或 ` : ''}${n} 點`); },
    baccarat: cards => pill(`${B.point(cards)} 點`)
  };
  const score = (G, cards, split) => (!cards.length || cards.includes(null) ? '' : points[G.id](cards, split));

  function make(G, { rules, tip }) {
    const cardsOf = (v, cards, id) => `<div class="cz-hand">${cards.map((c, i) => html(c, { key: `${v.code}${v.round}:${v.g.hand}:${id}${i}${c == null ? 'x' : ''}` })).join('')}</div>`;
    const bets = b => (!sum(b) ? '這局不玩' : G === B ? Object.entries(b).map(([k, x]) => `${G.spots[k]} ${x}`).join('、') : `下注 ${sum(b)}`);
    const outcome = r => (r ? `<span class="${tone(r.net)}">${signed(r.net)}</span>` : '沒下注');

    function middle(v) {
      const g = v.g;
      if (G !== B) return `<div class="cz-who">莊家（電腦）${g.dealer.length ? score(G, g.dealer) : ''}</div>${g.dealer.length ? cardsOf(v, g.dealer, 'd') : `<div class="cz-none say">${g.phase === 'bet' ? '下好離手就發牌' : '這局沒有人下注'}</div>`}`;
      const won = g.phase === 'show' && g.player.length ? B.win(g.player, g.banker) : null;
      const side = k => `<div class="cz-side${won === k || won === 'tie' ? ' won' : ''}"><div class="cz-who">${G.spots[k]}${score(G, g[k])}</div>${cardsOf(v, g[k], k)}</div>`;
      return `<div class="cz-sides">${side('player')}${side('banker')}</div><div class="cz-road" aria-label="開過的結果">${g.history.slice(-12).map(h => `<i class="${h.win}">${G.spots[h.win]}</i>`).join('') || '<span class="say">開過的結果會排在這裡</span>'}</div>`;
    }
    function foe(v, i, esc) {
      const p = v.players[i], g = v.g, l = g.hands?.[i] || [], r = g.result?.[i];
      const st = g.phase === 'bet' ? (!p.on ? '離線' : g.bets[i] ? bets(g.bets[i]) : '下注中') : g.phase === 'show' ? outcome(r) : !p.on ? '離線' : l.length ? `下注 ${l.reduce((t, h) => t + h.bet, 0)}` : bets(g.bets[i]);
      return `<div class="foe${g.turn === i ? ' turn' : ''}" data-seat="${i}"><strong>${esc(p.name)}</strong><div class="st"><small>籌碼 ${g.chips[i]}</small></div>${l.length ? `<div class="two">${l.map((h, k) => cardsOf(v, h.cards, `${i}-${k}-`)).join('')}</div>${l.map(h => score(G, h.cards, l.length > 1)).join('')}` : ''}<div class="st">${st}</div></div>`;
    }
    // 下注：先選籌碼面額，再點要押的位置。
    function betting(v) {
      const g = v.g, me = v.seat, total = sum(draft), free = !v.busy, spots = Object.entries(G.spots), odds = { player: '1 賠 1', banker: '1 賠 0.95', tie: '1 賠 8', pp: '1 賠 11', bp: '1 賠 11' };
      if (g.bets[me]) return { tip: sum(g.bets[me]) ? `已經下注：${bets(g.bets[me])}` : '這局不玩', html: '<div class="cz-res"><small>等其他人下注</small></div>' };
      return {
        tip: '選籌碼，再點要押的位置',
        html: `<div class="cz-spots${spots.length > 1 ? ' five' : ''}">${spots.map(([k, n]) => `<button class="${k}" data-do="spot" data-c="${k}" ${free ? '' : 'disabled'}>${n}${draft[k] ? ` <b>${draft[k]}</b>` : ''}<small>${odds[k] || '點這裡加注'}</small></button>`).join('')}</div>
        <div class="cz-chips" role="group" aria-label="籌碼面額">${CHIPS.map(c => `<button class="c${c}" data-do="chip" data-c="${c}" aria-pressed="${c === chip}">${c}</button>`).join('')}${btn('wipe', '清除', total, 'link')}</div>
        <div class="acts">${btn('skip', '這局不玩', free)}${btn('same', '照上次', free && g.last && sum(g.last) <= g.chips[me])}${btn('bet', total ? `下注 ${total}` : '下注', free && total, 'go')}</div>`
      };
    }
    function mine(v, who) {
      const g = v.g, me = v.seat, l = g.hands?.[me] || [], r = g.result?.[me], free = !v.busy;
      if (g.phase === 'bet') return betting(v);
      const own = l.length ? `<div class="cz-mine${l.length > 1 ? " split" : ""}">${l.map((h, k) => `<div class="${l.length > 1 && g.turn === me && g.at === k ? 'at' : ''}">${score(G, h.cards, l.length > 1)}${cardsOf(v, h.cards, `${me}-${k}-`)}</div>`).join('')}</div>` : '';
      if (g.phase === 'show') {
        const wait = g.ready.flatMap((x, i) => (x || i === me ? [] : [who(i).trim()]));
        return {
          tip: g.ready[me] && wait.length ? `等${wait.join('、')}` : '', html: `${own}<div class="cz-res"><span data-k="${v.code}${v.round}:${g.hand}:r" data-pop style="display:inline-block" class="${tone(r?.net)}">${r ? (r.net > 0 ? `贏 ${r.net}` : r.net < 0 ? `輸 ${-r.net}` : '沒輸沒贏') : '這局沒下注'}</span><small>${r ? r.text : '&nbsp;'}</small></div>
          <div class="acts">${btn('ready', g.hand >= g.total ? '看結算' : '下一局', free && !g.ready[me], 'go')}</div>`
        };
      }
      if (g.turn === me) return { tip: tip(v), html: `${own}<div class="acts">${Object.keys(MOVES).filter(k => k === 'hit' || k === 'stand' || g.can.includes(k)).map(k => btn('move', MOVES[k], free && g.can.includes(k), k === 'hit' ? 'go' : '', k)).join('')}</div>` };
      return { tip: sum(g.bets[me]) ? bets(l.length ? { main: l.reduce((t, h) => t + h.bet, 0) } : g.bets[me]) : '這局不玩，等下一局', html: own };
    }

    G.ui = {
      again: true, hint: '你的手機負責發牌，玩的時候請讓畫面開著。一個人也能玩。', drawn,
      lobby: lobby(G, '電腦當莊。'),
      update(v) {
        if (v.phase !== 'play') { key = ''; step = null; return; }
        const k = v.code + v.round + ':' + v.g.hand;
        if (k !== key) { key = k; draft = {}; }
        if (v.step !== step) { step = v.step; stepAt = Date.now(); }
      },
      table(v, { esc, status, leave }) {
        const g = v.g, me = v.seat, n = v.players.length, who = i => (i === me ? '你' : ` ${esc(v.players[i].name)} `), m = mine(v, who);
        const on = g.turn === me || (g.phase === 'bet' && !g.bets[me]);
        const now = g.phase === 'bet' ? (on ? '請下注' : '等其他人下注') : g.phase === 'play' ? (on ? '輪到你' : `輪到${who(g.turn)}`) : g.phase === 'draw' ? (G === B ? '開牌中' : '莊家開牌') : G === B && g.player.length ? { player: '閒贏', banker: '莊贏', tie: '和局' }[B.win(g.player, g.banker)] : '這局結果';
        const foes = Array.from({ length: n - 1 }, (_, k) => foe(v, (me + 1 + k) % n, esc)).join('');
        return `<div id="table" class="cz pk"><div class="bag"></div>
        <div class="bar"><span>第 ${g.hand}／${g.total} 局，籌碼 <b>${g.chips[me]}</b>${g.loans[me] ? `（借過 ${g.loans[me]} 次）` : ''}</span>${leave}</div>
        <div class="pk-now${on ? ' mine' : ''}" role="status">${now}</div>${clock(g.time, stepAt)}
        <div class="cz-mid">${middle(v)}</div>
        ${foes ? `<div class="cz-foes${n > 4 ? " many" : ""}">${foes}</div>` : ''}
        <section class="me${on ? ' turn' : ''}" data-seat="${me}" aria-label="你的牌和下注"><div class="tip" role="status">${status || (v.busy ? '送出中…' : m.tip)}</div>${m.html}</section></div>`;
      },
      over: over(G),
      actions: {
        hands(ctx, b) { ctx.set({ hands: +b.dataset.c }); },
        chip(ctx, b) { chip = +b.dataset.c; ctx.draw(); },
        spot(ctx, b) {
          const left = ctx.view.g.chips[ctx.view.seat] - sum(draft), add = Math.min(chip, left - left % G.UNIT), k = b.dataset.c;
          if (add <= 0) return ctx.say('籌碼不夠了');
          draft[k] = (draft[k] || 0) + add; ctx.clear();
        },
        wipe(ctx) { draft = {}; ctx.clear(); },
        same(ctx) { draft = { ...ctx.view.g.last }; ctx.clear(); },
        skip(ctx) { ctx.send({ type: 'bet', bets: {} }); },
        bet(ctx) { ctx.send({ type: 'bet', bets: draft }); },
        move(ctx, b) { ctx.send({ type: b.dataset.c }); },
        ready(ctx) { ctx.send({ type: 'ready' }); }
      },
      rules: [...rules, `電腦當莊，1 到 6 人，一桌打 5、10 或 20 局。每人 ${G.START} 籌碼，下注是 ${G.UNIT} 的倍數。籌碼用完自動再借 ${G.START}，結算時扣回。籌碼只是計分，不涉及真錢。`]
    };
  }

  make(T, {
    tip: v => `現在 ${T.label(T.half(v.g.hands[v.seat][0].cards))}，要再補一張嗎？`,
    rules: ['A 到 10 照點數算，J、Q、K 算半點。盡量接近 10 點半，超過就爆牌，直接輸。',
      '先下注，每人發一張，別人的第一張看不到。輪到你時可以一直要牌，或停牌。',
      `大家都停了換莊家。莊家不到 ${T.label(T.STOP)}一定要補，到 ${T.label(T.STOP)}就停。比莊家大賠 1 倍，同點算莊家贏。`,
      '前兩張剛好 10 點半（10 加 J、Q 或 K）馬上贏，賠 2 倍。拿到五張還沒爆是過五關，馬上贏，賠 3 倍。',
      '莊家爆牌時，還沒爆的人都賠 1 倍。莊家過五關時，除了已經直接贏的人，其他人都輸。']
  });
  make(J, {
    tip: v => { const l = v.g.hands[v.seat]; return `${l.length > 1 ? `第 ${v.g.at + 1} 手，` : ''}下注 ${l[v.g.at].bet}，要再補一張嗎？`; },
    rules: ['2 到 10 照點數算，J、Q、K 算 10 點，A 算 1 或 11 點。盡量接近 21 點，超過就爆牌，直接輸。',
      '每人發兩張，莊家一張亮著、一張蓋著。莊家不到 17 點一定要補，17 點以上就停。',
      '比莊家大賠 1 倍，同點退回。前兩張是 A 加 10 點牌叫 Blackjack，賠 1.5 倍；莊家也是的話退回。',
      '加倍：只有兩張牌時，下注加一倍，再補剛好一張。分牌：兩張點數一樣時，拆成兩手分開打，只能分一次；A 分牌後各補一張就停。',
      '莊家開局就是 Blackjack 時直接開牌。沒有保險，也沒有過五關。']
  });
  make(B, {
    tip: () => '',
    rules: ['押閒、莊、和局或對子，不用自己拿牌。閒和莊各發兩張，加起來只看個位數，A 是 1 點，10、J、Q、K 是 0 點，9 點最大。',
      '任一邊前兩張就有 8 或 9 點，直接比大小。否則閒家 5 點以下補一張，6、7 點不補。',
      '閒家沒補時，莊家 5 點以下補牌。閒家補了時，莊家 0 到 2 點一定補；3 點，閒家第三張不是 8 就補；4 點是 2 到 7 才補；5 點是 4 到 7 才補；6 點是 6、7 才補；7 點不補。',
      '押閒賠 1 倍，押莊賠 0.95 倍，和局賠 8 倍，閒對或莊對（前兩張同點數）賠 11 倍。開和局時，押閒和押莊的退回。']
  });
})(globalThis);
