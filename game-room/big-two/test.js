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
assert.equal(R.penalty(cards('3c 4c')), 2); assert.equal(R.penalty(cards('3c 2c 2d')), 12);
assert.equal(R.penalty(cards('3c 4c 5c 6d 7d 8d 9h 10h Js Qs')), 20);

const random = n => Math.floor(Math.random() * n);
for (const n of [2, 3, 4]) for (let i = 0; i < 150; i++) {
  const g = R.deal(n, random), all = g.hands.flat();
  assert.equal(all.length, n === 2 ? 26 : 52); assert.equal(new Set(all).size, all.length);
  assert.equal(g.must, Math.min(...all)); assert(g.hands[g.turn].includes(g.must));
  assert(R.act(g, (g.turn + 1) % n, null)); assert(R.act(g, g.turn, null));
  let steps = 0;
  while (g.winner == null) {
    assert(++steps < 1000);
    const h = g.hands[g.turn], play = R.botPlay(h, g.table, g.must, Math.min(...g.hands.map(x => x.length)));
    assert.equal(R.act(g, g.turn, play), null);
  }
  const s = R.settle(g);
  assert.equal(s.reduce((a, b) => a + b), 0); assert(s[g.winner] > 0);
}
console.log('規則測試通過（含 2、3、4 人各 150 局模擬）');
