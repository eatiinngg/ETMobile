// 31 點：每人三張牌，比同一花色的點數總和。純函式，不碰畫面與網路。
// 每人三枚籌碼，一直打到只剩一個人還有籌碼。
// 階段：turn 輪到的人選抽牌、拿棄牌或敲桌 → drop 四張丟一張 → 換人 … → show 攤牌看誰扣籌碼 → 下一局或 over。
(function (root) {
  const { num, mix } = root.Cards, suit = root.BigTwo.suit;
  const LIVES = 3, MAX = 31, TRIO = 30.5;
  const TIME = { turn: 40000, drop: 30000, show: 20000, watch: 5000 }; // watch：這局沒有真人要按「下一局」時，攤牌停多久

  const points = c => (num(c) === 1 ? 11 : Math.min(num(c), 10));
  // 手牌的點數，cards 是算進去的那幾張。trio：三張同點數算不算 30.5。
  function rate(hand, trio) {
    if (trio && hand.length === 3 && hand.every(c => num(c) === num(hand[0]))) return { n: TRIO, suit: null, cards: [...hand] };
    let best = { n: 0, suit: null, cards: [] };
    for (let s = 0; s < 4; s++) {
      const cards = hand.filter(c => suit(c) === s), n = cards.reduce((t, c) => t + points(c), 0);
      if (n > best.n) best = { n, suit: s, cards };
    }
    return best;
  }
  const score = (g, i) => rate(g.hands[i], g.opts.trio).n;
  const living = g => g.chips.flatMap((c, i) => (c > 0 ? [i] : []));
  const after = (g, i) => { const n = g.chips.length; do i = (i + 1) % n; while (!g.chips[i]); return i; };
  const options = o => ({ trio: o?.trio !== false, ride: o?.ride === true, swap: o?.swap === true });
  const tidy = hand => hand.sort((a, b) => suit(b) - suit(a) || points(b) - points(a) || b - a);

  function fresh(g, random) {
    const n = g.chips.length, live = living(g);
    do {
      g.deck = mix(random);
      g.hands = Array.from({ length: n }, (_, i) => (live.includes(i) ? tidy(g.deck.splice(0, 3)) : []));
      g.spare = g.opts.swap ? tidy(g.deck.splice(0, 3)) : null;
    } while (g.spare && rate(g.spare, g.opts.trio).n >= TRIO); // 桌上三張不能一開始就是最大的牌
    g.pile = [g.deck.pop()];
    Object.assign(g, { phase: 'turn', turn: after(g, g.dealer), knock: -1, turns: 0, got: null, by: null, last: null, acts: Array(n).fill(null), result: null, ready: g.bots.map((b, i) => b || !live.includes(i)) });
    // 發牌就有人 31 點，直接攤牌。
    if (live.some(i => score(g, i) === MAX)) settle(g);
  }
  function settle(g) {
    const live = living(g), scores = g.hands.map((_, i) => score(g, i)), won = live.filter(i => scores[i] === MAX), low = Math.min(...live.map(i => scores[i]));
    let loss = scores.map((s, i) => (!live.includes(i) ? 0 : won.length ? +(s !== MAX) : s === low ? (i === g.knock ? 2 : 1) : 0));
    // 剩下的人會一起歸零，就沒有人能贏，所以這局不扣，重打。
    const redo = live.every(i => loss[i] >= g.chips[i]);
    if (redo) loss = loss.map(() => 0);
    g.chips = g.chips.map((c, i) => Math.max(0, c - loss[i]));
    live.forEach(i => { if (!g.chips[i]) g.out[i] = g.hand; });
    Object.assign(g, { phase: 'show', turn: -1, got: null, result: { blitz: won, scores, loss, low, redo, early: !g.turns } });
  }
  function next(g, random) {
    const live = living(g);
    if (live.length === 1) { g.phase = 'over'; g.winner = live[0]; return; }
    g.hand++; g.dealer = after(g, g.dealer);
    fresh(g, random);
  }
  // 這個人的回合結束：31 點馬上攤牌；輪回敲桌的人也攤牌。
  function pass(g) {
    const me = g.turn;
    tidy(g.hands[me]); g.got = null; g.turns++;
    if (score(g, me) === MAX) return settle(g);
    const to = after(g, me);
    if (to === g.knock) return settle(g);
    g.turn = to; g.phase = 'turn';
  }

  function act(g, seat, m, random) {
    if (g.phase === 'over') return '這場已經結束';
    if (m.type === 'skip') {
      if (!alone(g)) return '還有真人在玩';
      for (let k = 0; g.phase !== 'over'; k++) {
        if (k > 20000) return '電腦打不完，請等他們打'; // 不會發生，只是保險
        if (g.phase === 'show') next(g, random); else move(g, g.turn, bot(view(g, g.turn), random), random);
      }
      g.step++;
      return null;
    }
    if (g.phase === 'show') {
      if (m.type !== 'ready') return '這局結束了';
      g.ready[seat] = true;
      if (g.ready.every(Boolean)) { next(g, random); g.step++; }
      return null;
    }
    if (g.turn !== seat) return '還沒輪到你';
    const why = move(g, seat, m, random);
    if (!why) g.step++;
    return why;
  }
  function move(g, seat, m, random) {
    const hand = g.hands[seat], did = a => { g.acts[seat] = a; g.last = { seat, id: g.step }; };
    if (g.phase === 'drop') {
      if (m.type !== 'drop') return '先丟一張牌';
      if (!hand.includes(m.card)) return '你沒有這張牌';
      if (m.card === banned(g.got)) return '剛從棄牌堆拿的牌不能馬上丟回去';
      hand.splice(hand.indexOf(m.card), 1); g.pile.push(m.card); g.by = seat;
      did({ ...g.acts[seat], drop: m.card });
      pass(g);
      return null;
    }
    if (m.type === 'draw' || m.type === 'take') {
      const from = m.type === 'draw' ? 'deck' : 'pile', card = g[from].pop();
      hand.push(card); g.got = { card, from }; g.phase = 'drop';
      if (from === 'pile') g.by = null;
      // 牌堆抽完：留下最上面那張棄牌，其他的洗回去。
      if (!g.deck.length) { const top = g.pile.pop(), rest = new Set(g.pile); g.deck = mix(random).filter(c => rest.has(c)); g.pile = [top]; }
      did(from === 'pile' ? { t: 'take', card } : { t: 'draw' });
      return null;
    }
    if (m.type === 'knock') {
      if (g.knock >= 0) return '已經有人敲桌了';
      g.knock = seat;
    } else if (m.type === 'ride') {
      if (!g.opts.ride) return '這場沒有開放跳過';
    } else if (m.type === 'swap') {
      if (!g.spare) return '這場沒有開放換整副';
      [g.hands[seat], g.spare] = [g.spare, tidy(hand)];
    } else return '看不懂這個動作';
    did({ t: m.type });
    pass(g);
    return null;
  }
  const banned = got => (got?.from === 'pile' ? got.card : null);
  // 還有籌碼的都是電腦，真人可以直接看結果。
  const alone = g => living(g).every(i => g.bots[i]);
  // 時間到：替他換完這一次牌，不替他敲桌。
  function expire(g, random) {
    if (g.phase === 'show') next(g, random);
    else if (g.phase === 'turn' || g.phase === 'drop') {
      const seat = g.turn;
      do move(g, seat, bot(view(g, seat), random), random); while (g.phase === 'drop');
    } else return;
    g.step++;
  }

  // 四張丟一張，留下點數最高的；一樣高就留點數大的散牌。ban 是不能丟的牌。
  function keep(hand, ban, trio) {
    return hand.filter(c => c !== ban).map(c => {
      const rest = hand.filter(x => x !== c), pair = trio && rest.some((x, i) => rest.some((y, j) => j > i && num(x) === num(y)));
      return { card: c, n: rate(rest, trio).n, more: rest.reduce((t, x) => t + points(x), 0) + (pair ? 4 : 0) };
    }).sort((a, b) => b.n - a.n || b.more - a.more)[0];
  }
  // 電腦敢敲桌的點數：越晚大家的牌越好，要高一點。用電腦互打挑的，23 附近差不多。
  // 大家可能卡在同一花色的同分，誰都不會再進步，所以拖太久就一定敲。
  const PATIENCE = 12, nerve = lap => (lap >= PATIENCE ? 0 : Math.min(29, 23 + lap * 2));
  // 電腦只用自己看得到的牌：算抽牌堆平均能到幾點，和拿棄牌、換整副比。
  function bot(v, random) {
    if (v.phase === 'show') return { type: 'ready' };
    if (v.phase === 'drop') return { type: 'drop', card: keep(v.hand, banned(v.got), v.opts.trio).card };
    const { trio } = v.opts, now = rate(v.hand, trio).n, live = v.chips.filter(Boolean).length;
    // 真人離線或逾時不替他敲桌。
    if (v.bot && v.knock < 0 && now >= nerve(Math.floor(v.turns / live)) + random(3) - 1) return { type: 'knock' };
    const seen = new Set([...v.hand, v.top, ...(v.spare || [])]), left = Array.from({ length: 52 }, (_, c) => c).filter(c => !seen.has(c));
    const draw = left.reduce((t, c) => t + keep([...v.hand, c], null, trio).n, 0) / left.length;
    const take = keep([...v.hand, v.top], v.top, trio).n, swap = v.spare ? rate(v.spare, trio).n : 0;
    if (swap > take && swap > draw + 1) return { type: 'swap' };
    return { type: take >= draw ? 'take' : 'draw' };
  }

  // 別人的手牌攤牌後才看得到；從牌堆抽到什麼只有自己知道。
  function view(g, seat) {
    const open = g.phase === 'show' || g.phase === 'over', mine = g.turn === seat;
    return {
      step: g.step, phase: g.phase, hand: g.hands[seat] || [], hands: open ? g.hands : null, counts: g.hands.map(h => h.length), round: g.hand, turn: g.turn, turns: g.turns, winner: g.winner,
      chips: g.chips, out: g.out, dealer: g.dealer, knock: g.knock, deck: g.deck.length, pile: g.pile.length, top: g.pile[g.pile.length - 1] ?? null, by: g.by, spare: g.spare, opts: g.opts, bot: !!g.bots[seat],
      got: mine ? g.got : null, acts: g.acts, last: g.last, result: g.result, ready: g.ready, skip: alone(g), time: time(g)
    };
  }
  const time = g => (g.phase === 'show' ? (g.ready.every(Boolean) ? TIME.watch : TIME.show) : g.bots[g.turn] ? 0 : TIME[g.phase] || 0);

  (root.Games ||= {}).thirtyone = {
    id: 'thirtyone', name: '31 點', poker: true, min: 2, max: 6, LIVES, MAX, TRIO, points, rate, keep, options, act, expire, view, bot, window: time,
    deal(n, random, players, opts) {
      const fill = x => Array(n).fill(x);
      const g = { step: 0, hand: 1, opts: options(opts), bots: Array.from({ length: n }, (_, i) => !!players?.[i]?.bot), chips: fill(LIVES), out: fill(0), dealer: random(n), winner: null };
      fresh(g, random);
      return g;
    },
    waiting: g => (g.phase === 'show' ? g.ready.flatMap((x, i) => (x ? [] : [i])) : g.phase === 'over' ? [] : [g.turn]),
    over: g => g.phase === 'over', gain: g => g.chips.map((_, i) => +(i === g.winner))
  };
})(globalThis);
