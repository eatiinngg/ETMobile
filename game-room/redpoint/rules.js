// 撿紅點的規則。純函式，不碰畫面與網路。
// 一個回合：出一張牌（took）→ 翻一張牌堆的牌（flip）→ 兩張以上能吃時自己選（pick）→ 結果（done）→ 換人。
// took、flip、done 只是停一下讓大家看清楚，時間到由 expire 往下走。
(function (root) {
  const { num, isRed, mix } = root.Cards;
  const HAND = { 2: 12, 3: 8, 4: 6 }, TOTAL = 240, SPADE_A = 47;
  const SHOW = { took: 1400, flip: 900, done: 1500 };
  // 紅 A 20 分，紅 2 到 8 照點數，紅 9 到 K 都是 10 分，黑桃 A 30 分，其他黑牌 0 分。
  const points = c => (c === SPADE_A ? 30 : !isRed(c) ? 0 : num(c) === 1 ? 20 : num(c) >= 9 ? 10 : num(c));
  const total = cards => cards.reduce((t, c) => t + points(c), 0);

  const twin = c => num(c) === 5 || num(c) >= 10; // 跟同點數配對的牌
  // 桌上哪些牌能被 c 吃：A 到 9 湊 10，10、J、Q、K 吃同點數。
  const matches = (layout, c) => layout.filter(x => num(x) === (num(c) >= 10 ? num(c) : 10 - num(c)));
  // 開局桌上就有三張同點數時，第四張一次全吃，不然會有牌永遠吃不掉。
  const choices = (layout, c) => { const m = matches(layout, c); return twin(c) && m.length === 3 ? [m] : m.map(x => [x]); };

  function deal(n, random) {
    let d;
    do d = mix(random); while (new Set(d.slice(0, 4).map(num)).size === 1); // 桌上四張同點數就重發
    const layout = d.splice(0, 4), hands = Array.from({ length: n }, () => d.splice(0, HAND[n]).sort((a, b) => num(a) - num(b) || a - b));
    return { step: 0, phase: 'play', hands, layout, deck: d, taken: hands.map(() => []), turn: random(n), show: null, winner: null };
  }
  // 把 c 放到桌上，吃得到就吃。回傳錯誤原因或 null。
  function put(g, c, target, from) {
    const list = choices(g.layout, c), took = list.length > 1 ? list.find(m => m[0] === target) : list[0];
    if (list.length && !took) return '選一張要吃的牌';
    g.show = { seat: g.turn, card: c, took: took || [], from };
    if (!took) { g.layout.push(c); return null; }
    g.layout = g.layout.filter(x => !took.includes(x));
    g.taken[g.turn].push(c, ...took);
    return null;
  }
  function act(g, seat, m) {
    if (g.phase === 'over') return '這局已經結束';
    if (g.turn !== seat) return '還沒輪到你';
    let why;
    if (g.phase === 'play') {
      if (!g.hands[seat].includes(m.card)) return '你沒有這張牌';
      why = put(g, m.card, m.take, 'hand');
      if (why) return why;
      g.hands[seat] = g.hands[seat].filter(c => c !== m.card);
      g.phase = 'took';
    } else if (g.phase === 'pick') {
      why = put(g, g.show.card, m.take, 'deck');
      if (why) return why;
      g.phase = 'done';
    } else return '等一下，正在翻牌';
    g.step++;
    return null;
  }
  function expire(g) {
    if (g.phase === 'took') { g.show = { seat: g.turn, card: g.deck.pop(), took: null, from: 'deck' }; g.phase = 'flip'; }
    else if (g.phase === 'flip') {
      if (choices(g.layout, g.show.card).length > 1) g.phase = 'pick';
      else { put(g, g.show.card, null, 'deck'); g.phase = 'done'; }
    } else if (g.phase === 'done') {
      g.turn = (g.turn + 1) % g.hands.length; g.phase = 'play';
      if (!g.hands[g.turn].length) {
        const s = g.taken.map(total);
        g.phase = 'over'; g.winner = s.indexOf(Math.max(...s));
      }
    } else return;
    g.step++;
  }
  const view = (g, seat) => ({
    step: g.step, phase: g.phase, turn: g.turn, winner: g.winner, hand: g.hands[seat] || [], layout: g.layout, deck: g.deck.length, show: g.show,
    counts: g.hands.map(h => h.length), points: g.taken.map(total), taken: g.taken.map(t => t.filter(points))
  });
  // 電腦：能吃就吃分數最高的；不能吃就丟最不可惜、也最不容易讓別人撿到好牌的。
  function bot(v) {
    const best = (c, plus) => choices(v.layout, c).map(m => ({ card: c, take: m[0], worth: total(m) + plus + 0.1 })).sort((a, b) => b.worth - a.worth)[0];
    if (v.phase === 'pick') return best(v.show.card, 0);
    const eat = v.hand.map(c => best(c, points(c))).filter(Boolean).sort((a, b) => b.worth - a.worth)[0];
    if (eat) return { card: eat.card, take: eat.take };
    const mates = c => v.hand.filter(x => x !== c && matches([x], c).length).length;
    return { card: [...v.hand].sort((a, b) => points(a) - points(b) || mates(b) - mates(a))[0] };
  }

  (root.Games ||= {}).redpoint = {
    id: 'redpoint', name: '撿紅點', poker: true, min: 2, max: 4, HAND, TOTAL, points, total, matches, choices,
    deal, act, expire, view, bot,
    waiting: g => (g.phase === 'play' || g.phase === 'pick' ? [g.turn] : []),
    window: g => SHOW[g.phase] || 0,
    over: g => g.phase === 'over',
    gain: g => g.taken.map(t => total(t) - TOTAL / g.hands.length)
  };
})(globalThis);
