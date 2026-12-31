// 執行：node game-room/redpoint/test.js
const assert = require('assert');
globalThis.BigTwo = require('../big-two/rules.js'); require('../cards.js'); require('./rules.js');
const G = Games.redpoint, R = BigTwo, S = { c: 0, d: 1, h: 2, s: 3 };
const cards = t => t.split(' ').filter(Boolean).map(x => R.RANKS.indexOf(x.slice(0, -1)) * 4 + S[x.slice(-1)]);
const random = n => Math.floor(Math.random() * n);

assert.equal(G.total(cards('Ah Ad As Ac 2h 8d 9h 10d Kh Ks 9c')), 20 + 20 + 30 + 0 + 2 + 8 + 10 + 10 + 10);
assert.equal(G.total([...Array(52).keys()]), G.TOTAL);
const eat = (layout, c) => G.choices(cards(layout), cards(c)[0]).map(m => m.map(R.cardName).join('、'));
assert.deepEqual(eat('9h 3c 7d Kc', 'As'), ['紅心9']); assert.deepEqual(eat('9h 5c 10s', '5d'), ['梅花5']);
assert.deepEqual(eat('10h Jc', '10s'), ['紅心10']); assert.deepEqual(eat('Qh Jc Ks', '2s'), []);
assert.equal(eat('7h 7c 7s', '3s').length, 3);
assert.deepEqual(eat('Kh Kc Ks 2c', 'Kd'), ['紅心K、梅花K、黑桃K']); // 桌上三張同點數一次全吃

// 指定牌局走一個回合：手牌有兩張能吃要選，翻牌有兩張能吃也要選。
let g = { step: 0, phase: 'play', hands: [cards('3h'), cards('4h')], layout: cards('7h 7c 9c 9d'), deck: cards('As'), taken: [[], []], turn: 0, show: null, winner: null };
const [h3] = cards('3h'), [h7] = cards('7h'), [d9] = cards('9d');
assert(G.act(g, 1, { card: h3 })); assert(G.act(g, 0, { card: h7 })); assert(G.act(g, 0, { card: h3 })); assert(G.act(g, 0, { card: h3, take: d9 })); assert.equal(g.step, 0);
assert.equal(G.act(g, 0, { card: h3, take: h7 }), null); assert.equal(g.phase, 'took'); assert(G.act(g, 0, { take: d9 }));
G.expire(g); assert.equal(g.phase, 'flip'); G.expire(g); assert.equal(g.phase, 'pick'); assert.deepEqual(G.waiting(g), [0]);
assert(G.act(g, 0, { take: h7 })); assert.equal(G.act(g, 0, { take: d9 }), null); G.expire(g);
assert.equal(g.turn, 1); assert.equal(g.phase, 'play'); assert.equal(G.total(g.taken[0]), 3 + 7 + 30 + 10);

const N = +process.argv[2] || 300;
for (const n of [2, 3, 4]) for (let i = 0; i < N; i++) {
  const g = G.deal(n, random), seen = () => [...g.hands.flat(), ...g.layout, ...g.deck, ...g.taken.flat(), ...(g.show && g.show.took === null ? [g.show.card] : [])];
  let last = -1, turns = 0;
  while (!G.over(g)) {
    assert(g.step > last); last = g.step;
    assert.equal(new Set(seen()).size, 52); assert.equal(seen().length, 52);
    if (G.window(g)) { assert.deepEqual(G.waiting(g), []); assert(G.act(g, g.turn, { card: g.hands[g.turn][0] })); G.expire(g); continue; }
    const seat = G.waiting(g)[0], v = JSON.parse(JSON.stringify(G.view(g, seat)));
    assert(!('hands' in v)); assert.equal(typeof v.deck, 'number');
    if (g.phase === 'play') turns++;
    // 一半照電腦的玩法，一半亂出，兩種都要能走完。
    let m = G.bot(v);
    if (g.phase === 'play' && i % 2) { const card = v.hand[random(v.hand.length)]; m = { card, take: G.choices(v.layout, card)[0]?.[0] }; }
    assert.equal(G.act(g, seat, m), null);
  }
  assert.equal(turns, 24); assert.equal(g.deck.length, 0); assert.equal(g.layout.length, 0, '所有牌都要被吃完');
  assert.equal(g.taken.flat().length, 52); assert.equal(G.gain(g).reduce((a, b) => a + b), 0);
}
console.log(`撿紅點測試通過（2、3、4 人各 ${N} 局）`);
