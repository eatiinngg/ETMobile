// 大老二的畫面。有 ui 的遊戲才會在房間裡開放選擇。
(function (root) {
  const R = root.BigTwo;
  const PATHS = [
    'M50 6a21 21 0 0 0-19 30A21 21 0 1 0 45 66c0 12-3 20-10 28h30c-7-8-10-16-10-28a21 21 0 1 0 14-30A21 21 0 0 0 50 6z',
    'M50 3 84 50 50 97 16 50z',
    'M50 94C18 66 5 50 5 32a23 23 0 0 1 45-8 23 23 0 0 1 45 8c0 18-13 34-45 62z',
    'M50 4c30 28 43 40 43 57a20 20 0 0 1-37 11c1 9 4 16 9 22H35c5-6 8-13 9-22A20 20 0 0 1 7 61C7 44 20 32 50 4z'];
  const pip = s => `<svg class="suit" viewBox="0 0 100 100" aria-hidden="true"><path d="${PATHS[s]}"/></svg>`;
  const face = c => `<b>${R.RANKS[R.rank(c)]}</b><i>${pip(R.suit(c))}</i><em>${pip(R.suit(c))}</em>`;
  const red = c => (R.suit(c) === 1 || R.suit(c) === 2 ? ' r' : '');
  const card = c => `<span class="card${red(c)}" role="img" aria-label="${R.cardName(c)}">${face(c)}</span>`;

  let picked = new Set(), bySuit = false, hint = -1;
  // 把房間資料和牌局資料併在一起，畫的時候比較好寫。
  const flat = v => ({ ...v, ...v.g, players: v.players.map((p, i) => ({ ...p, ...v.g.players[i] })) });

  function foe(v, i, { esc }) {
    const p = v.players[i], st = p.place ? '出完了' : !p.on ? '離線' : p.act === 'pass' ? 'Pass' : v.turn === i ? '思考中' : v.by === i ? '最後出牌' : '';
    return `<div class="foe${v.turn === i ? ' turn' : ''}${!p.place && p.left <= 3 ? ' few' : ''}"><strong>${esc(p.name)}</strong><div class="n">${p.place ? `<small>第 </small>${p.place}<small> 名</small>` : `${p.left}<small> 張</small>`}</div><div class="st">${st}</div></div>`;
  }
  function rows(v) {
    const hand = [...v.hand].sort(bySuit ? (a, b) => (a & 3) - (b & 3) || a - b : (a, b) => a - b);
    const wide = innerWidth, w = wide >= 760 ? 68 : innerHeight <= 620 ? 46 : Math.min(66, Math.max(48, wide * .145));
    const per = hand.length > 7 && (wide < 760 || innerHeight > 620) && hand.length * 44 > wide - 40 ? Math.ceil(hand.length / 2) : hand.length;
    const lap = Math.min(4, (Math.min(wide, 1100) - 24 - w) / Math.max(1, per - 1) - w);
    const line = part => `<div>${part.map(c => `<button class="card${red(c)}${picked.has(c) ? ' on' : ''}" data-do="card" data-c="${c}" aria-pressed="${picked.has(c)}" aria-label="${R.cardName(c)}">${face(c)}</button>`).join('')}</div>`;
    const top = hand.slice(0, hand.length - per), low = hand.slice(hand.length - per);
    return `<div class="hand" style="--lap:${lap.toFixed(1)}px">${top.length ? line(top) : ''}${line(low)}</div>`;
  }

  root.Games.bigtwo.ui = {
    // 每次收到新資料、畫之前呼叫；fresh 表示局面有變。
    update(v, fresh) {
      if (fresh) hint = -1;
      if (v.phase !== 'play') picked.clear();
      else for (const c of picked) if (!v.g.hand.includes(c)) picked.delete(c);
    },
    table(room, ctx) {
      const { esc, status, leave } = ctx, v = flat(room);
      const n = v.players.length, foes = Array.from({ length: n - 1 }, (_, k) => (v.seat + 1 + k) % n), mine = v.turn === v.seat, me = v.players[v.seat];
      const sel = [...picked], why = sel.length ? R.check(sel, v.table, mine ? v.must : null) : '', combo = sel.length ? R.classify(sel) : null;
      const tip = status || (v.busy ? '送出中…' : !mine ? `${me.place ? `你第 ${me.place} 名，` : me.act === 'pass' ? '你這輪已 pass，' : ''}等 ${esc(v.players[v.turn].name)} 出牌` :
        sel.length ? why || R.NAMES[combo.type] : v.must != null ? `你先出，要包含${R.cardName(v.must)}` : v.table ? '輪到你了' : '你領出，想出什麼都可以');
      const pile = v.table ? `<div class="pile">${v.table.map(card).join('')}</div><p class="say">${v.by === v.seat ? '你' : esc(v.players[v.by].name)}出的${R.NAMES[R.classify(v.table).type]}</p>` : `<p class="say">桌上沒有牌</p>`;
      const can = mine && !v.busy;
      return `<div id="table"><div class="bag"></div>
      <div class="bar"><span>第 ${v.round} 局，你 ${v.players[v.seat].score} 分</span>${leave}</div>
      <div class="foes">${foes.map(i => foe(v, i, ctx)).join('')}</div>
      <div class="mid">${pile}</div>
      <section class="me${mine ? ' turn' : ''}" aria-label="你的手牌"><div class="tip" role="status">${tip}</div>${rows(v)}
      <div class="acts"><button data-do="sort">${bySuit ? '照點數' : '照花色'}</button><button data-do="hint" ${can ? '' : 'disabled'}>提示</button><button data-do="pass" ${can && v.table ? '' : 'disabled'}>Pass</button><button class="go" data-do="play" ${can && sel.length && !why ? '' : 'disabled'}>出牌</button></div></section></div>`;
    },
    // 結算表裡每位玩家下面的補充：名次，和最後一名剩下的牌。
    detail(v, i) { const { hand, place } = v.g.players[i]; return `<span class="soft">第 ${place} 名</span>${hand && hand.length ? `<div class="minis">${hand.map(card).join('')}</div>` : ''}`; },
    actions: {
      card(ctx, b) { const c = +b.dataset.c; picked.has(c) ? picked.delete(c) : picked.add(c); hint = -1; ctx.clear(); },
      sort(ctx) { bySuit = !bySuit; ctx.draw(); },
      hint(ctx) {
        const { hand, table, must } = ctx.view.g, plays = R.legalPlays(hand, table, must);
        if (!plays.length) return ctx.say('沒有能出的牌，只能 pass');
        hint = (hint + 1) % plays.length; picked = new Set(plays[hint].cards); ctx.clear();
      },
      pass(ctx) { if (ctx.view.g.turn === ctx.view.seat && ctx.send({ cards: null })) { picked.clear(); ctx.draw(); } },
      play(ctx) {
        const { table, must } = ctx.view.g, why = R.check([...picked], table, must);
        if (why) ctx.say(why); else ctx.send({ cards: [...picked] });
      }
    },
    face, red, // 牌面，其他撲克牌遊戲也用，見 ../cards.js
    fan: () => [[0, -34], [21, -17], [38, 0], [45, 17], [51, 34]].map(([c, a]) => card(c).replace('class', `style="--a:${a}deg" class`)).join(''),
    rules: ['點數 2 最大、3 最小；花色黑桃、紅心、方塊、梅花由大到小。',
      '可以出單張、對子、順子、葫蘆、鐵支、同花順。三條和一般同花不能出。',
      '順子 23456 最大，接著 10JQKA，最小是 A2345。JQKA2 不算。',
      '鐵支可以壓任何非鐵支的牌，同花順可以壓鐵支。',
      '拿到最小牌（通常是梅花 3）的人先出，第一手要包含那張牌。',
      'pass 之後，這輪就不能再出，要等其他人都 pass、新的一輪開始。新的一輪由最後出牌的人領出；他如果已經出完，由他的下一位領出。',
      '有人出完後，其他人繼續打，直到只剩一個人手上有牌，排出全部名次。',
      '2 人各 13 張；3 人各 17 張，多的 1 張給拿到最小牌的人；4 人各 13 張。',
      '依名次給分：4 人是 +3、+1、-1、-3；3 人是 +2、0、-2；2 人是 +1、-1。']
  };
})(globalThis);
