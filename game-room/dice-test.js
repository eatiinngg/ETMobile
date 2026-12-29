// node game-room/dice-test.js：每種骰子的每個點數都要停在正確的面，而且夠快。
require('./dice.js');
const assert = require('assert'), D = globalThis.Dice;
let n = 0, worst = 0, longest = 0, total = 0, tries = 0;
const check = (list, seed) => {
  const t = performance.now(), run = D.plan(list, seed), ms = performance.now() - t;
  assert(run, 'no plan ' + JSON.stringify(list) + seed);
  list.forEach((d, i) => { const [p, q] = run.tracks[i].at(-1); assert.equal(D.read(d.sides, q), d.value, `d${d.sides}`); assert(Math.abs(p[0]) < 3 && Math.abs(p[2]) < 2.6 && p[1] > 0); });
  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) { const a = run.tracks[i].at(-1)[0], b = run.tracks[j].at(-1)[0]; assert(Math.hypot(a[0] - b[0], a[2] - b[2]) > 1.2, 'overlap'); }
  if (n++ > 20) worst = Math.max(worst, ms); longest = Math.max(longest, run.frames / 60); total += run.frames / 60; tries = Math.max(tries, run.tries);
};
for (const s of D.SIDES) for (let v = 1; v <= s; v++) for (let k = 0; k < 5; k++) check([{ sides: s, value: v }], v * 101 + k * 977 + s);
for (let k = 0; k < 60; k++) check([{ sides: 20, value: 1 + k % 20 }, { sides: 20, value: 1 + k * 7 % 20 }], k * 31);
for (let k = 0; k < 40; k++) check([4, 6, 8, 12].map(s => ({ sides: s, value: 1 + k % s })), k * 53);
const a = D.plan([{ sides: 20, value: 20 }], 5), b = D.plan([{ sides: 20, value: 20 }], 5);
assert.deepEqual(a, b);
console.log(`ok ${n} rolls, avg ${(total / n).toFixed(2)}s, longest ${longest.toFixed(2)}s, worst plan ${worst.toFixed(1)}ms, max tries ${tries}`);
