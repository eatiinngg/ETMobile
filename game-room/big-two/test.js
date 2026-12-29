// 執行：node game-room/big-two/test.js
const assert = require('assert'), R = require('./rules.js');
const S = { c: 0, d: 1, h: 2, s: 3 };
const cards = t => t.split(' ').map(x => R.RANKS.indexOf(x.slice(0, -1)) * 4 + S[x.slice(-1)]);
const k = t => R.classify(cards(t)), beats = (a, b) => R.beats(k(a), k(b));

assert.equal(k('3c').type, 'single'); assert.equal(k('3c 3d').type, 'pair');
assert.equal(k('3c 4d'), null); assert.equal(k('3c 3d 3h'), null);
assert.equal(k('3c 3d 3h 9s 9c').type, 'full'); assert.equal(k('3c 3d 3h 3s 9c').type, 'quad');
assert.equal(k('10c Jd Qh Ks Ac').type, 'straight'); assert.equal(k('Jc Qd Kh As 2c'), null);
assert.equal(k('Qc Kd Ah 2s 3c'), null); assert.equal(k('3c 5c 7c 9c Jc'), null);
assert.equal(k('4h 5h 6h 7h 8h').type, 'sf');
assert(beats('2s', '2h') && beats('2c', 'As') && beats('3s', '3h') && beats('3h', '3d') && beats('3d', '3c'));
assert(beats('9s 9c', '9h 9d') && !beats('9h 9d', '9s 9c'));
assert(beats('2c 3d 4h 5s 6c', '10c Jd Qh Ks As') && beats('3c 4d 5h 6s 7c', 'Ac 2d 3h 4s 5s'));
assert(beats('10c Jd Qh Kc As', '10s Js Qs Kd Ah'));
assert(!beats('3c 3d 3h 9s 9c', '10c Jd Qh Ks As') && !beats('10c Jd Qh Ks As', '4c 4d 4h 9s 9c'));
assert(beats('3c 3d 3h 3s 9c', '2s') && beats('3c 3d 3h 3s 9c', '2s 2h') && beats('4h 5h 6h 7h 8h', '2c 2d 2h 2s 9c'));
assert(!beats('2s', '3c 3d 3h 3s 9c'));

// 指定手牌開一局，座位 0 先出。
const game = (...hands) => ({ hands: hands.map(cards), turn: 0, must: null, table: null, by: null, acts: hands.map(() => null), ranks: [], winner: null });
const ok = (g, seat, t) => assert.equal(R.act(g, seat, t && cards(t)), null);
const no = (g, seat, t) => assert(R.act(g, seat, t && cards(t)));

// pass 之後這輪都跳過，直到其他三個人都 pass 才能再出。
let g = game('3c 9c Kc', '4c Ac As', '5c Jc Qc', '6c 7c 8c');
ok(g, 0, '3c'); ok(g, 1, null); ok(g, 2, '5c'); ok(g, 3, '6c'); ok(g, 0, '9c');
no(g, 1, 'Ac'); assert.equal(g.turn, 2);
ok(g, 2, 'Jc'); ok(g, 3, null); ok(g, 0, 'Kc');
assert.deepEqual(g.ranks, [0]); assert.equal(g.winner, null); assert.equal(g.turn, 2);
// 第一名出完後其他人都 pass，由他的下一位領出，先前 pass 的人恢復出牌。
ok(g, 2, null); assert.equal(g.turn, 1); assert.equal(g.table, null);
no(g, 1, null); ok(g, 1, '4c'); ok(g, 2, 'Qc'); ok(g, 3, null); ok(g, 1, 'Ac');
assert.equal(g.turn, 1); assert.equal(g.table, null); ok(g, 1, 'As');
// 只剩兩人時，第三名出完才結束。
assert.deepEqual(g.ranks, [0, 2, 1, 3]); assert.equal(g.winner, 0); no(g, 3, '7c');
assert.deepEqual(R.settle(g), [3, -1, 1, -3]);
// 出完的那手牌可以被壓，壓過的人取得領出權。
g = game('9c', '3c 4c', '2c 5c');
ok(g, 0, '9c'); ok(g, 1, null); ok(g, 2, '2c'); assert.equal(g.turn, 2); assert.equal(g.table, null);
ok(g, 2, '5c'); assert.deepEqual(g.ranks, [0, 2, 1]); assert.deepEqual(R.settle(g), [2, -2, 0]);
g = game('9c', '3c'); ok(g, 0, '9c'); assert.deepEqual(R.settle(g), [1, -1]);

const random = n => Math.floor(Math.random() * n);
for (const n of [2, 3, 4]) for (let i = 0; i < 150; i++) {
  const g = R.deal(n, random), passed = new Set(), all = g.hands.flat();
  assert.equal(all.length, n === 2 ? 26 : 52); assert.equal(new Set(all).size, all.length);
  assert.equal(g.must, Math.min(...all)); assert(g.hands[g.turn].includes(g.must));
  assert(R.act(g, (g.turn + 1) % n, null)); assert(R.act(g, g.turn, null));
  let steps = 0;
  while (g.winner == null) {
    assert(++steps < 1000);
    if (!g.table) passed.clear();
    const seat = g.turn, h = g.hands[seat], play = R.botPlay(h, g.table, g.must, Math.min(...g.hands.filter((x, i) => i !== seat && x.length).map(x => x.length)));
    assert(h.length); assert(!passed.has(seat));
    if (!play) passed.add(seat);
    assert.equal(R.act(g, seat, play), null);
  }
  const s = R.settle(g);
  assert.equal(s.reduce((a, b) => a + b), 0); assert.equal(s[g.winner], n - 1);
  assert.deepEqual([...g.ranks].sort(), [...Array(n).keys()]); assert.equal(g.hands.filter(x => x.length).length, 1);
}
console.log('規則測試通過（含 2、3、4 人各 150 局模擬）');
