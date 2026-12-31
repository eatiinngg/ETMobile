// 執行：node game-room/cafe/test.js [每種人數模擬幾局]
const assert = require('assert'), C = require('./rules.js');
globalThis.Stage = { now: t => t, logs: l => l.join() }; require('./ui.js');
const random = n => Math.floor(Math.random() * n);
const ok = (g, seat, m) => assert.equal(C.act(g, seat, m, random), null, JSON.stringify(m));
const no = (g, seat, m) => { const b = JSON.stringify(g); assert(C.act(g, seat, m, random), JSON.stringify(m)); assert.equal(JSON.stringify(g), b); };
const order = (k, at) => ({ c: k + '-0', at }), pour = (to, dump = [], hold = []) => ({ type: 'pour', to, dump, hold });
const cell = (k, i = 0) => C.BOARD.flatMap((x, c) => (x === k ? [c] : []))[i];

// 資料：80 張、16 格、配方不重複、每種都做得出來
assert.equal(C.makeDeck().length, 80); assert.equal(new Set(C.makeDeck()).size, 80);
assert.deepEqual(Object.keys(C.ITEMS).map(k => C.BOARD.filter(x => x === k).length), [3, 3, 3, 3, 1, 1, 1, 1]);
const recipes = Object.values(C.DRINKS).map(d => [...d.need].sort().join());
assert.equal(new Set(recipes).size, recipes.length);
for (const d of Object.values(C.DRINKS)) { assert(d.need.every(x => C.ITEMS[x])); assert(d.need.length <= C.CUP_MAX); assert.equal(!!d.sp, d.need.length === 4); }

// 開局
{
  const g = C.deal(4, random), s = g.start, at = i => [1, 2].map(k => g.orders[i].filter(o => o.at === k).length);
  assert.deepEqual(at(s), [2, 1]); assert.deepEqual(at((s + 1) % 4), [1, 2]); assert.equal(g.deck.length, 68);
  no(g, (s + 1) % 4, { type: 'place', cell: 0 }); no(g, s, { type: 'move', me: 0, path: [1] }); for (const c of [-1, 16, 1.5, '0', null]) no(g, s, { type: 'place', cell: c });
  ok(g, s, { type: 'place', cell: 0 }); assert.deepEqual(g.cups[s][0], ['bean']); assert.equal(g.turn, (s + 1) % 4); no(g, g.turn, { type: 'place', cell: 0 });
  for (const c of [1, 2, 3]) ok(g, g.turn, { type: 'place', cell: c });
  assert.equal(g.turn, s); assert.equal(g.phase, 'move');
}
{ // 兩人：各兩個米寶，後手先放；第二份原料可以自己選杯子
  const g = C.deal(2, random), a = 1 - g.start, b = g.start;
  ok(g, a, { type: 'place', cell: 0 }); ok(g, b, { type: 'place', cell: 1 }); ok(g, a, { type: 'place', cell: 2 });
  assert.equal(g.phase, 'pour'); ok(g, a, pour([0])); assert.deepEqual(g.cups[a][0], ['bean', 'tea']);
  ok(g, b, { type: 'place', cell: 3 }); ok(g, b, pour([1])); assert.equal(g.turn, b); assert.deepEqual(g.meeples.map(m => m.by), [a, b, a, b]);
}
// 固定局面：n 人、0 號先手，米寶在 cells，訂單自訂
function game(n, cells, orders = []) {
  const g = C.deal(n, random);
  Object.assign(g, { start: 0, turn: 0, phase: 'move', queue: [], meeples: cells.map((c, i) => ({ by: i % n, cell: c })), tokens: [], cups: g.cups.map(() => [[], [], []]), log: [], logged: 0 });
  g.orders = g.orders.map((_, i) => orders[i] || []);
  return g;
}
{ // 移動：1 到 3 步、不能斜走、可以經過不能停、加速標記
  let g = game(4, [5, 6, 15, 12]);
  for (const path of [[], [6], [10], [5], [4, 8, 9, 10], [15], ['4'], null, [4, 20]]) no(g, 0, { type: 'move', me: 0, path });
  no(g, 0, { type: 'move', me: 1, path: [7] }); no(g, 0, { type: 'move', me: 9, path: [4] }); no(g, 1, { type: 'move', me: 1, path: [7] });
  ok(g, 0, { type: 'move', me: 0, path: [6, 7, 11] }); assert.deepEqual(g.tokens, ['bean', 'milk', 'water']); assert.equal(g.meeples[0].cell, 11);
  g = game(4, [5, 6, 15, 12]); g.rush[0] = 2; no(g, 0, { type: 'move', me: 0, path: [4, 8, 9, 5, 1, 0] }); ok(g, 0, { type: 'move', me: 0, path: [4, 5, 4, 8, 9] }); assert.equal(g.rush[0], 0); assert.equal(g.tokens.length, 5);
  // 升級：斜走、三種加倍和疊加
  g = game(4, [5, 0, 15, 12]); g.ups[0] = ['diag', 'corner', 'pair', 'rare']; ok(g, 0, { type: 'move', me: 0, path: [0, 4, 1] }); assert.deepEqual(g.tokens, ['bean', 'bean', 'bean', 'bean', 'choco', 'choco', 'steam']);
  g = game(2, [5, 9, 6, 15]); g.ups[0] = ['pair']; ok(g, 0, { type: 'move', me: 0, path: [6, 7] }); assert.equal(g.tokens.length, 3); // 兩人局自己的另一個米寶也算
}
{ // 升級：3 張訂單換 1 個，移動前，一回合一次
  const g = game(3, [5, 6, 15]); g.done[0] = 7;
  no(g, 0, { type: 'up', k: 'x' }); no(g, 0, { type: 'up', k: '__proto__' }); ok(g, 0, { type: 'up', k: 'rare' }); assert.equal(g.done[0], 4); assert.equal(C.score(g, 0), 6);
  no(g, 0, { type: 'up', k: 'diag' }); g.upped = false; no(g, 0, { type: 'up', k: 'rare' }); g.done[0] = 2; no(g, 0, { type: 'up', k: 'diag' });
  ok(g, 0, { type: 'move', me: 0, path: [4] }); g.done[0] = 3; no(g, 0, { type: 'up', k: 'diag' });
}
{ // 倒進杯子、完成訂單、派單、滑落、負評
  const g = game(4, [5, 0, 15, 12], [[order('latte', 4), order('mocha', 3), order('hotmilk', 4), order('cocoa', 1)]]);
  g.cups[0] = [['bean', 'milk'], ['ice'], []]; g.phase = 'pour'; g.tokens = ['steam', 'milk', 'tea'];
  for (const m of [pour([0, 1]), pour([0, 1, 3]), pour([0, 1, -2]), pour([0, 1, '2']), pour([0, 1, 2], [3]), pour([0, 1, 2], null), { type: 'pour', to: [0, 1, 2], dump: [] }, { type: 'move', me: 0, path: [4] }]) no(g, 0, m);
  ok(g, 0, pour([0, 1, -1], [1]));
  assert.deepEqual(g.cups[0], [[], ['milk'], []]); assert.equal(g.done[0], 1); assert.equal(g.bad[0], 1); assert.equal(g.rush[0], 1);
  assert.deepEqual(g.orders[0].map(o => [C.kind(o.c), o.at]), [['mocha', 4], ['cocoa', 2]]); assert.deepEqual(g.orders.slice(1).map(o => o.length), [1, 1, 0]);
  assert.deepEqual(g.log.map(e => e.t), ['serve', 'orders', 'bad']); assert.equal(g.turn, 1); assert(g.orders[1].every(o => o.at === 1));
}
{ // 特殊訂單給加速標記；同樣的飲料先出最急的；可以先不出；一杯最多 4 份
  let g = game(3, [5, 0, 15], [[order('mocha', 1), { c: 'latte-1', at: 1 }, { c: 'latte-2', at: 3 }]]);
  g.cups[0] = [['bean', 'choco', 'milk', 'ice'], ['bean', 'milk', 'steam'], ['bean', 'choco', 'milk']]; g.phase = 'pour'; g.tokens = ['steam'];
  no(g, 0, pour([0])); ok(g, 0, pour([2])); assert.equal(g.rush[0], 1); assert.equal(g.done[0], 2); assert.deepEqual(g.orders[0], [{ c: 'latte-1', at: 2 }]); assert.equal(g.orders[1].length, 2); assert.equal(g.orders[2].length, 2);
  g = game(3, [5, 0, 15], [[order('hotmilk', 1)]]); g.cups[0][0] = ['milk']; g.phase = 'pour'; g.tokens = ['steam']; ok(g, 0, pour([0], [], [0])); assert.equal(g.done[0], 0); assert.equal(g.cups[0][0].length, 2);
}
{ // 兩人局：對手只收一次，自己回合結束再接 1 張
  const g = game(2, [5, 0, 15, 12], [[order('hotmilk', 1)]]); g.phase = 'pour'; g.tokens = ['milk', 'steam']; ok(g, 0, pour([0, 0]));
  assert.equal(g.orders[1].length, 1); assert.deepEqual(g.orders[0].map(o => o.at), [1]);
}
{ // 結束：第 5 張負評或牌庫抽空後，玩到起始玩家的上一位；同分比訂單、再比加速標記
  const stop = (g, seat) => { g.turn = seat; g.phase = 'pour'; g.tokens = []; ok(g, seat, pour([])); };
  let g = game(3, [5, 0, 15], [[order('latte', 4)]]); g.bad[0] = 4; stop(g, 0); assert.equal(g.closed, 'bad'); assert.equal(g.phase, 'move'); stop(g, 1); stop(g, 2); assert(C.over(g)); assert.deepEqual(g.winners, [1, 2]); assert.deepEqual(C.gain(g), [0, 1, 1]);
  no(g, 0, { type: 'up', k: 'diag' });
  g = game(3, [5, 0, 15]); g.bad[2] = 4; g.orders[2] = [order('latte', 4)]; stop(g, 2); assert(C.over(g));
  g = game(3, [5, 0, 15], [[order('hotmilk', 1)]]); g.deck = ['latte-0']; g.phase = 'pour'; g.tokens = ['milk', 'steam']; ok(g, 0, pour([0, 0])); assert.equal(g.closed, 'deck'); assert.deepEqual(g.orders.map(o => o.length), [0, 1, 0]);
  g = game(3, [5, 0, 15]); g.done = [4, 6, 6]; g.ups = [['diag'], [], []]; g.rush = [9, 0, 1]; g.closed = 'deck'; stop(g, 2); assert.deepEqual(g.winners, [2]);
}
// 亂送的資料不能弄壞牌局
{ const g = game(3, [5, 0, 15]); for (const m of [null, 1, 'x', {}, { type: 'constructor' }, { type: ['move'] }, { type: 'move', me: '0', path: [4] }, { type: 'move', me: -1, path: [4] }, { type: 'move', me: 0, path: { length: 1 } }]) no(g, 0, m); }

// 整局模擬：牌不會憑空增減、看不到牌庫、一定會結束
const N = +process.argv[2] || 60;
for (let n = 2; n <= 4; n++) {
  let turns = 0, deckEnd = 0, slow = 0, first = 0; const sum = { 得分: 0, 完成: 0, 負評: 0, 升級: 0 };
  for (let k = 0; k < N; k++) {
    const g = C.deal(n, random); let steps = 0;
    while (!C.over(g)) {
      assert(++steps < 2000);
      const seat = C.waiting(g)[0], v = C.view(g, seat), at = Date.now(), m = C.bot(v, random, seat);
      slow = Math.max(slow, Date.now() - at);
      // 每個局面、每個座位的畫面都要畫得出來
      if (k < 8) for (let i = 0; i < n; i++) assert(!/undefined|NaN/.test(C.ui.table({ phase: 'play', seat: i, round: 1, g: C.view(g, i), players: g.orders.map((_, x) => ({ name: 'P' + x, on: true })) }, { esc: String, status: '', leave: '' })));
      assert(!('deck' in v)); assert.equal(C.act(g, seat, m, random), null, JSON.stringify(m));
      assert.equal(g.deck.length + g.orders.flat().length + g.done.reduce((a, b) => a + b) + g.bad.reduce((a, b) => a + b) + 3 * g.ups.flat().length, 80);
      assert(g.rush.every(x => x >= 0)); assert(g.mark <= g.logged); assert.equal(g.meeples.length + g.queue.length - (g.phase === 'pour' && g.queue.length ? 1 : 0), n === 2 ? 4 : n);
      assert.equal(new Set(g.meeples.map(x => x.cell)).size, g.meeples.length); assert(JSON.stringify(v).length < 9000);
    }
    turns += g.turns / n; deckEnd += g.closed === 'deck'; first += C.gain(g)[g.start] / g.winners.length;
    for (let i = 0; i < n; i++) { sum.得分 += C.score(g, i); sum.完成 += g.made[i]; sum.負評 += g.bad[i]; sum.升級 += g.ups[i].length; }
  }
  console.log(`${n} 人：平均每人 ${(turns / N).toFixed(1)} 回合，${Object.entries(sum).map(([k, x]) => `${k} ${(x / N / n).toFixed(1)}`).join('、')}，牌庫抽空結束 ${Math.round(deckEnd / N * 100)}%，先手勝率 ${Math.round(first / N * 100)}%，電腦最久想 ${slow} 毫秒`);
}
console.log('胡鬧咖啡廳規則測試通過');
