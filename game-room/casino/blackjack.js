// 21 點：六副牌，莊家 17 點停。Blackjack 賠 1.5 倍，可以加倍、分牌一次。
(function (root) {
  const { num } = root.Cards, { make, Turns } = root.Casino;
  const val = c => Math.min(10, num(c));
  function count(cards) {
    const n = cards.reduce((t, c) => t + val(c), 0), soft = cards.some(c => num(c) === 1) && n <= 11;
    return { n: soft ? n + 10 : n, soft };
  }
  const natural = cards => cards.length === 2 && count(cards).n === 21;
  const settle = h => { if (count(h.cards).n >= 21) h.done = true; };

  // 簡化的基本策略。up 是莊家亮出來的牌。
  function best(h, up, can) {
    const { n, soft } = count(h.cards), d = up === 1 ? 11 : up, pair = can.includes('split') && val(h.cards[0]);
    if (pair && (pair === 1 || pair === 8 || ([2, 3, 6, 7, 9].includes(pair) && d <= 6))) return 'split';
    if (can.includes('double') && !soft && (n === 11 || (n === 10 && d <= 9) || (n === 9 && d >= 3 && d <= 6))) return 'double';
    if (soft) return n <= 17 || (n === 18 && d >= 9) ? 'hit' : 'stand';
    return n <= 11 || (n === 12 && (d <= 3 || d >= 7)) || (n <= 16 && d >= 7) ? 'hit' : 'stand';
  }

  make({
    id: 'blackjack', name: '21 點', spots: { main: '下注' }, decks: 6, idle: 'stand', count, natural, best,
    wager: n => ({ main: n }),
    start(g) {
      Turns.start(g, 2);
      g.hands.flat().forEach(settle);
      // 莊家一開始就 21 點：直接開牌，沒有人會多賠加倍或分牌的錢。
      if (natural(g.dealer)) g.hands.flat().forEach(h => { h.done = true; });
      Turns.advance(g);
    },
    can(g, seat) {
      const l = g.hands[seat], h = l[g.at], two = h.cards.length === 2 && g.chips[seat] >= h.bet;
      return ['hit', 'stand', ...(two ? ['double'] : []), ...(two && l.length === 1 && val(h.cards[0]) === val(h.cards[1]) ? ['split'] : [])];
    },
    move(g, seat, type) {
      const l = g.hands[seat], h = l[g.at];
      if (type === 'split') {
        const aces = num(h.cards[0]) === 1;
        g.chips[seat] -= h.bet; g.hands[seat] = h.cards.map(c => ({ cards: [c, g.deck.pop()], bet: h.bet, done: aces }));
        g.hands[seat].forEach(settle);
      } else {
        if (type === 'double') { g.chips[seat] -= h.bet; h.bet *= 2; }
        if (type !== 'stand') h.cards.push(g.deck.pop());
        if (type !== 'hit') h.done = true;
        settle(h);
      }
      Turns.advance(g);
    },
    draw(g) {
      if (!g.open) return g.open = true;
      // 大家都爆牌，或只剩 Blackjack 等著領錢時，莊家不用補。
      const live = g.hands.some(l => l.some(h => count(h.cards).n <= 21 && !(l.length === 1 && natural(h.cards))));
      if (!live || count(g.dealer).n >= 17) return false;
      return !!g.dealer.push(g.deck.pop());
    },
    pay(g, i) {
      const l = g.hands[i], d = count(g.dealer).n, dn = natural(g.dealer);
      const one = h => {
        const n = count(h.cards).n, bj = l.length === 1 && natural(h.cards);
        if (n > 21) return [0, '爆牌'];
        if (bj && !dn) return [2.5, 'Blackjack，賠 1.5 倍'];
        if (dn && !bj) return [0, '莊家 Blackjack'];
        if (d > 21) return [2, '莊家爆牌'];
        return n > d ? [2, '比莊家大'] : n === d ? [1, '平手，退回'] : [0, '比莊家小'];
      };
      const all = l.map(h => [h.bet, ...one(h)]);
      return { back: all.reduce((t, [bet, x]) => t + bet * x, 0), text: all.map(x => x[2]).join('／') };
    },
    see: g => ({ hands: g.hands, dealer: g.open ? g.dealer : g.dealer.map((c, i) => (i ? null : c)) }),
    bot: (v, random, seat) => best(v.hands[seat][v.at], num(v.dealer[0]), v.can)
  });
})(globalThis);
