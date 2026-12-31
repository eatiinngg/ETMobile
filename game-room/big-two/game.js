// 把大老二規則接上房間。房間只認得這些函式，見 game-room/README.md。
(function (root) {
  const R = root.BigTwo;
  (root.Games ||= {}).bigtwo = {
    id: 'bigtwo', name: '大老二', poker: true, min: 2, max: 4,
    deal: (n, random) => ({ ...R.deal(n, random), step: 0 }),
    act(g, seat, m) {
      const cards = m.cards;
      if (cards !== null && !(Array.isArray(cards) && cards.length <= 5)) return '看不懂這個動作';
      const why = R.act(g, seat, cards);
      if (!why) g.step++;
      return why;
    },
    view: (g, seat) => ({
      step: g.step, hand: g.hands[seat] || [], table: g.table, by: g.by, turn: g.turn, must: g.turn === seat ? g.must : null, winner: g.winner,
      players: g.hands.map((h, i) => ({ left: h.length, place: (g.ranks || []).indexOf(i) + 1, act: g.acts[i], hand: g.winner != null ? h : null }))
    }),
    waiting: g => (g.winner == null ? [g.turn] : []),
    bot: (v, random, seat) => ({ cards: R.botPlay(v.hand, v.table, v.must, Math.min(...v.players.filter((p, i) => i !== seat && p.left).map(p => p.left))) }),
    over: g => g.winner != null,
    gain: R.settle
  };
})(globalThis);
