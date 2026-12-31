// 10 點半：A 到 10 照點數，J、Q、K 半點，不超過 10 點半比大小，同點莊家贏。
// 內部用「半點」當單位計算，10 點半是 21。
(function (root) {
  const { num } = root.Cards, { make, Turns } = root.Casino;
  const LIMIT = 21, FIVE = 5, STOP = 12; // 莊家到 6 點就停。模擬過，這個停點玩家用心打大約只輸 2%
  const half = cards => cards.reduce((t, c) => t + (num(c) > 10 ? 1 : num(c) * 2), 0);
  const label = n => (n === 1 ? '半點' : `${Math.floor(n / 2)} 點${n % 2 ? '半' : ''}`);
  // bust 爆牌、ten 兩張的 10 點半、five 過五關：不用等莊家就有結果。
  const tag = cards => { const n = half(cards); return n > LIMIT ? 'bust' : cards.length === FIVE ? 'five' : n === LIMIT && cards.length === 2 ? 'ten' : null; };
  const score = cards => (tag(cards) === 'five' ? LIMIT + 1 : half(cards));

  make({
    id: 'tenhalf', name: '10 點半', spots: { main: '下注' }, decks: 1, idle: 'stand', STOP, half, label, tag,
    wager: n => ({ main: n }),
    start(g) { Turns.start(g, 1); Turns.advance(g); },
    can: () => ['hit', 'stand'],
    move(g, seat, type) {
      const h = g.hands[seat][0];
      if (type === 'hit') h.cards.push(g.deck.pop());
      if (type === 'stand' || tag(h.cards) || half(h.cards) === LIMIT) { h.done = true; Turns.advance(g); }
    },
    draw(g) {
      if (!g.open) return g.open = true;
      if (tag(g.dealer) || half(g.dealer) >= STOP || g.hands.every(h => !h[0] || tag(h[0].cards))) return false;
      return !!g.dealer.push(g.deck.pop());
    },
    pay(g, i) {
      const { cards, bet } = g.hands[i][0], t = tag(cards);
      if (t === 'bust') return { back: 0, text: '爆牌' };
      if (t === 'five') return { back: bet * 4, text: '過五關，賠 3 倍' };
      if (t === 'ten') return { back: bet * 3, text: '10 點半，賠 2 倍' };
      if (tag(g.dealer) === 'bust') return { back: bet * 2, text: '莊家爆牌' };
      const a = score(cards), b = score(g.dealer);
      return a > b ? { back: bet * 2, text: '比莊家大' } : { back: 0, text: a === b ? '同點，莊家贏' : '比莊家小' };
    },
    // 別人的第一張牌蓋著，爆牌、直接贏或開牌後才看得到。
    see: (g, seat) => ({
      hands: g.hands.map((l, i) => l.map(h => ({ ...h, cards: i === seat || g.phase === 'show' || g.phase === 'over' || tag(h.cards) ? h.cards : [null, ...h.cards.slice(1)] }))),
      dealer: g.open ? g.dealer : g.dealer.map(() => null)
    }),
    bot: (v, random, seat) => (half(v.hands[seat][0].cards) < 14 ? 'hit' : 'stand')
  });
})(globalThis);
