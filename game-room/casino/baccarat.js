// 百家樂：八副牌，大家押閒、莊、和或對子，補牌照固定規則，沒有人要做選擇。
(function (root) {
  const { num } = root.Cards, { make } = root.Casino;
  const PAY = { player: 1, banker: 0.95, tie: 8, pp: 11, bp: 11 };
  const point = cards => cards.reduce((t, c) => t + (num(c) >= 10 ? 0 : num(c)), 0) % 10;
  // 閒家補第三張後，莊家在 3 到 6 點時要看閒家那張牌的點數才決定補不補。
  const BANKER = { 3: [0, 1, 2, 3, 4, 5, 6, 7, 9], 4: [2, 3, 4, 5, 6, 7], 5: [4, 5, 6, 7], 6: [6, 7] };
  // 下一張牌發給誰，null 代表發完了。
  function next(p, b) {
    if (p.length + b.length < 4) return p.length > b.length ? 'banker' : 'player';
    if (b.length === 3) return null;
    if (p.length === 2) {
      if (point(p) >= 8 || point(b) >= 8) return null;
      return point(p) <= 5 ? 'player' : point(b) <= 5 ? 'banker' : null;
    }
    const n = point(b);
    return n <= 2 || BANKER[n]?.includes(point([p[2]])) ? 'banker' : null;
  }
  const result = (p, b) => (point(p) > point(b) ? 'player' : point(p) < point(b) ? 'banker' : 'tie');
  const pair = cards => num(cards[0]) === num(cards[1]);

  const G = make({
    id: 'baccarat', name: '百家樂', decks: 8, spots: { pp: '閒對', tie: '和', bp: '莊對', player: '閒', banker: '莊' }, PAY, point, next, win: result, pair,
    wager: (n, random) => { const on = random(2) ? 'player' : 'banker'; return n > 40 && !random(4) ? { [on]: n - 20, tie: 20 } : { [on]: n }; },
    start(g) { g.player = []; g.banker = []; g.phase = 'draw'; },
    can: () => [], move() {}, bot: () => null, // 沒有 play 階段
    draw(g) { const to = next(g.player, g.banker); return !!to && !!g[to].push(g.deck.pop()); },
    pay(g, i) {
      const won = result(g.player, g.banker), hit = { [won]: true, pp: pair(g.player), bp: pair(g.banker) };
      let back = 0;
      for (const [k, x] of Object.entries(g.bets[i])) back += hit[k] ? x + Math.round(x * PAY[k]) : won === 'tie' && (k === 'player' || k === 'banker') ? x : 0;
      const got = Object.keys(g.bets[i]).filter(k => hit[k]).map(k => G.spots[k]);
      return { back, text: got.length ? `押中${got.join('、')}` : back ? '和局，退回' : '沒押中' };
    },
    mark: g => ({ win: result(g.player, g.banker), pp: pair(g.player), bp: pair(g.banker) }),
    see: g => (g.phase === 'bet' ? { player: [], banker: [] } : { player: g.player || [], banker: g.banker || [] })
  });
})(globalThis);
