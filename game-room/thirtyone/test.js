// 執行：node game-room/thirtyone/test.js [模擬場數]
const assert = require('assert');
globalThis.BigTwo = require('../big-two/rules.js'); require('../cards.js'); require('./rules.js');
const G = Games.thirtyone, R = BigTwo, S = { c: 0, d: 1, h: 2, s: 3 };
const cards = t => t.split(' ').map(x => R.RANKS.indexOf(x.slice(0, -1)) * 4 + S[x.slice(-1)]), card = t => cards(t)[0];
const random = n => Math.floor(Math.random() * n), human = n => Array(n).fill({ bot: false }), sum = a => a.reduce((x, y) => x + y, 0);
const rate = (t, trio = true) => G.rate(cards(t), trio).n;

// 算分
for (const [t, n] of [['Ah Kh Qh', 31], ['10h Kh As', 20], ['7c 7d 7h', 30.5], ['Ac Ad Ah', 30.5], ['2c 3d 4h', 4], ['Js Qs 9s', 29], ['5d 6d Ac', 11], ['Ac Ad 2c', 13]]) assert.equal(rate(t), n, t);
assert.equal(rate('7c 7d 7h', false), 7); assert.equal(rate('Kc Kd Kh', false), 10);
assert.equal(G.rate(cards('10h Kh As'), true).suit, 2); assert.deepEqual(G.rate(cards('10h Kh As'), true).cards, cards('10h Kh'));
assert.deepEqual([undefined, {}, { trio: 'x', ride: 1, swap: 'y' }, { trio: false, ride: true, swap: true }].map(o => Object.values(G.options(o))), [[true, false, false], [true, false, false], [true, false, false], [false, true, true]]);

// 指定局面：hands 是每人的手牌，top 是棄牌，deck 由先抽到後。0 號先。
function deal(hands, { top = '2c', deck = '', opts, chips, spare } = {}) {
  const g = G.deal(hands.length, random, human(hands.length), opts);
  g.hands = hands.map(cards); g.pile = [card(top)]; g.spare = spare ? cards(spare) : null;
  const used = new Set([...g.hands.flat(), ...g.pile, ...(g.spare || [])]), first = deck ? cards(deck) : [];
  g.deck = [...Array.from({ length: 52 }, (_, c) => c).filter(c => !used.has(c) && !first.includes(c)), ...first.reverse()];
  Object.assign(g, { phase: 'turn', turn: 0, dealer: hands.length - 1, result: null, turns: 0, ready: hands.map(() => false) });
  if (chips) g.chips = chips;
  return g;
}
const ok = (g, seat, type, c) => assert.equal(G.act(g, seat, { type, card: c && card(c) }, random), null, `${seat} ${type} ${c || ''}`);
const no = (g, seat, m) => { const b = JSON.stringify(g); assert(G.act(g, seat, m, random), JSON.stringify(m)); assert.equal(JSON.stringify(g), b); };
const A = '9h 5h 2s', B = '10c 9c 3d', C = '8d 7d 4s'; // 14、19、15 點

{ // 抽牌、拿棄牌、丟牌，敲桌後其他人各一次
  const g = deal([A, B, C], { top: 'Kh', deck: '4c Qd' });
  for (const m of [{}, { type: 'drop', card: card('9h') }, { type: 'ride' }, { type: 'swap' }, { type: 'ready' }, { type: 'skip' }]) no(g, 0, m);
  no(g, 1, { type: 'draw' });
  ok(g, 0, 'take'); assert.equal(g.pile.length, 0); assert.equal(G.view(g, 1).got, null); assert.equal(G.view(g, 0).got.from, 'pile');
  no(g, 0, { type: 'drop', card: card('Kh') }); no(g, 0, { type: 'drop', card: card('3d') }); no(g, 0, { type: 'drop', card: '9' }); no(g, 0, { type: 'knock' });
  ok(g, 0, 'drop', '2s'); assert.equal(G.view(g, 1).top, card('2s')); assert.equal(g.by, 0);
  ok(g, 1, 'draw'); assert.deepEqual(G.view(g, 0).acts[1], { t: 'draw' }); ok(g, 1, 'drop', '4c'); // 抽到的可以直接丟
  ok(g, 2, 'knock'); assert.equal(g.turn, 0); no(g, 0, { type: 'knock' });
  ok(g, 0, 'draw'); ok(g, 0, 'drop', 'Qd'); ok(g, 1, 'draw'); assert.equal(g.phase, 'drop'); ok(g, 1, 'drop', '3d');
  assert.equal(g.phase, 'show'); assert.deepEqual(g.result.loss, [0, 0, 2]); assert.deepEqual(g.chips, [3, 3, 1]); // 敲桌的人最低，扣 2
  assert.equal(g.dealer, 2); [0, 1, 2].forEach(i => ok(g, i, 'ready')); assert.equal(g.hand, 2); assert.equal(g.dealer, 0); if (g.phase === 'turn') assert.equal(g.turn, 1);
}
const final = (hands, o = {}) => { const g = deal(hands, { deck: '3c 2d 4d 2h', ...o }); ok(g, 0, 'knock'); while (g.phase !== 'show') { ok(g, g.turn, 'draw'); assert.equal(G.act(g, g.turn, { type: 'drop', card: g.got.card }, random), null); } return g; };
assert.deepEqual(final([B, A, C]).result.loss, [0, 1, 0]);
assert.deepEqual(final(['9h 5h 2s', '9d 5d 3s', B]).result.loss, [2, 1, 0]); // 並列最低，敲桌的扣 2
assert.deepEqual(final(['Kc Jc 3d', '9d 5d 3s', '9h 5h 4s']).result.loss, [0, 1, 1]); // 其他人同分最低，都扣
assert.deepEqual(final(['Kc Jc 9c', '7d 7h 7s', 'Kh Jh 9s']).result.loss, [0, 0, 1]); // 三條 30.5 贏 29
assert.deepEqual(final(['Kc Jc 9c', '7d 7h 7s', 'Kh Jh 9s'], { opts: { trio: false } }).result.loss, [0, 1, 0]);
{ // 31 點：馬上攤牌，敲桌的人也只扣 1
  const g = deal([B, 'Ah Kh 2s', C], { top: 'Qh' }); ok(g, 0, 'knock'); ok(g, 1, 'take'); ok(g, 1, 'drop', '2s');
  assert.equal(g.phase, 'show'); assert.deepEqual(g.result.blitz, [1]); assert.deepEqual(g.chips, [2, 3, 2]);
}
{ // 淘汰、跳過淘汰的人、最後一個人贏
  const g = final([B, A, C], { chips: [1, 1, 2] }); assert.deepEqual(g.chips, [1, 0, 2]); assert.equal(g.out[1], 1); [0, 1, 2].forEach(i => ok(g, i, 'ready'));
  assert.deepEqual(g.hands.map(h => h.length), [3, 0, 3]); assert(g.ready[1]); assert(!G.waiting(g).includes(1)); assert.equal(G.view(g, 1).hand.length, 0); no(g, 1, { type: 'draw' });
  const h = final([B, A], { chips: [2, 1] }); [0, 1].forEach(i => ok(h, i, 'ready')); assert(G.over(h)); assert.equal(h.winner, 0); assert.deepEqual(G.gain(h), [1, 0]);
}
{ // 會一起歸零時不扣
  const g = final(['9h 5h 2s', '9d 5d 3s'], { chips: [2, 1] }); assert(g.result.redo); assert.deepEqual(g.chips, [2, 1]);
}
{ // 變體：跳過、換整副
  const g = deal([A, B, C], { opts: { ride: true, swap: true }, spare: 'Kh Jh 9s' });
  ok(g, 0, 'ride'); assert.equal(g.turn, 1); ok(g, 1, 'swap'); assert.deepEqual([...g.spare].sort(), cards(B).sort()); assert.deepEqual([...g.hands[1]].sort(), cards('Kh Jh 9s').sort());
  for (let i = 0; i < 300; i++) { const f = G.deal(6, random, human(6), { swap: true }); assert(G.rate(f.spare, true).n < 30.5); }
}
{ // 牌堆抽完會把棄牌洗回去；時間到替他換牌但不敲桌
  const g = deal(['Ah Kh 9h', B, C]); assert(G.window(g) > 0);
  for (let i = 0; i < 400 && g.phase === 'turn'; i++) { const s = g.turn; ok(g, s, 'draw'); assert(g.deck.length); assert.equal(new Set([...g.deck, ...g.pile, ...g.hands.flat()]).size, 52); assert.equal(G.act(g, s, { type: 'drop', card: g.got.card }, random), null); }
  const s = g.turn; G.expire(g, random); assert.notEqual(g.turn, s); assert.equal(g.knock, -1);
}
{ // 發牌就 31 點
  let n = 0; for (let i = 0; i < 4000; i++) { const g = G.deal(6, random, human(6)); if (g.phase === 'show') { n++; assert(g.result.early); assert(g.result.blitz.length); assert(g.result.blitz.every(k => g.chips[k] === 3)); } } assert(n);
}
{ // 卡在同一花色 27 點，電腦最後還是會敲桌
  const g = deal(['Js 9s 8s', 'Qs 10s 7s', 'As Ks 6s']); g.bots.fill(true); let k = 0;
  while (g.phase !== 'show') { assert(++k < 200); assert.equal(G.act(g, g.turn, G.bot(G.view(g, g.turn), random), random), null); }
}

// 電腦對打，夾雜亂玩的真人
const GAMES = +process.argv[2] || 60, stat = {}, start = Date.now();
for (let t = 0; t < GAMES; t++) {
  const n = 2 + t % 5, wild = t % 3 === 0, opts = { trio: t % 4 > 0, ride: t % 2 > 0, swap: t % 7 < 3 };
  const g = G.deal(n, random, Array.from({ length: n }, (_, i) => ({ bot: !(wild && !i) })), opts), q = stat[n] ||= { games: 0, hands: 0, turns: 0, blitz: 0, trio: 0 };
  let guard = 0, skipped = false;
  while (!G.over(g)) {
    assert(++guard < 20000);
    const all = [...g.deck, ...g.pile, ...g.hands.flat(), ...(g.spare || [])]; assert.equal(all.length, 52); assert.equal(new Set(all).size, 52);
    if (g.phase === 'show' && !g.seen) { g.seen = true; q.hands++; q.turns += g.turns; q.blitz += !!g.result.blitz.length; q.trio += g.result.scores.includes(30.5); assert(sum(g.result.loss) || g.result.redo); }
    const wait = G.waiting(g), step = g.step;
    if (!wait.length || (wild && wait[0] === 0 && !random(6))) { assert(G.window(g) > 0); G.expire(g, random); assert(g.step > step); }
    else {
      const s = wait[random(wait.length)], v = JSON.parse(JSON.stringify(G.view(g, s)));
      if (g.phase !== 'show') { assert.equal(v.hands, null); const hid = new Set([...g.deck, ...g.hands.flatMap((h, i) => (i === s ? [] : h))]); assert.equal(typeof v.deck, 'number'); assert(!hid.has(v.top)); assert(!v.hand.some(c => hid.has(c))); }
      let m = G.bot(v, random, s);
      if (wild && s === 0 && g.phase === 'turn') m = { type: ['draw', 'take', 'knock', 'ride', 'swap'][random(5)] };
      const why = G.act(g, s, m, random);
      if (!wild || s) assert.equal(why, null, why);
      if (wild && v.skip && !skipped) { skipped = true; if (!G.over(g)) assert.equal(G.act(g, 0, { type: 'skip' }, random), null); }
    }
    if (g.phase !== 'show') g.seen = false;
  }
  q.games++; assert.equal(g.chips.filter(Boolean).length, 1); assert(g.chips[g.winner] > 0); assert.equal(sum(G.gain(g)), 1);
}
for (const [n, q] of Object.entries(stat)) console.log(`${n} 人：平均 ${(q.hands / q.games).toFixed(1)} 局，每局 ${(q.turns / q.hands).toFixed(1)} 次換牌，31 點 ${Math.round(q.blitz / q.hands * 100)}%，有三條 ${Math.round(q.trio / q.hands * 100)}%`);
console.log(`31 點測試通過，${Date.now() - start}ms`);
