// 執行：node game-room/kittens/test.js
const assert = require('assert'), K = require('./rules.js');
const random = n => Math.floor(Math.random() * n), first = () => 0;
const total = Object.values(K.CARDS).reduce((a, c) => a + c.count, 0);
assert.equal(total, 56);

// 固定牌局：draw[0] 是最上面。
const game = (hands, draw = ['skip', 'skip', 'skip', 'skip']) => ({
  ...K.deal(hands.length, random), hands: hands.map(h => (h ? h.split(' ') : [])), draw: [...draw], turn: 0
});
const ok = (g, seat, m) => assert.equal(K.act(g, seat, m, first), null);
const no = (g, seat, m) => { const was = JSON.stringify(g); assert(K.act(g, seat, m, first)); assert.equal(JSON.stringify(g), was); };
const letGo = g => { while (g.phase === 'nope') ok(g, K.waiting(g)[0], { type: 'ok' }); };
const play = (g, seat, cards, more) => ok(g, seat, { type: 'play', cards: cards.split(' '), ...more });
const run = (...a) => { play(...a); letGo(a[0]); };

// 發牌
for (let n = 2; n <= 5; n++) {
  const g = K.deal(n, random), num = (a, t) => a.filter(c => c === t).length;
  g.hands.forEach(h => { assert.equal(h.length, 8); assert.equal(num(h, 'defuse'), 1); assert(!h.includes('kitten')); });
  assert.equal(num(g.draw, 'kitten'), n - 1); assert.equal(num(g.draw, 'defuse'), n <= 3 ? 2 : 6 - n);
  assert.equal(g.draw.length, 46 - 7 * n + (n - 1) + (n <= 3 ? 2 : 6 - n));
}

// 抽牌、跳過、攻擊
let g = game(['skip', 'cat1', 'cat1']);
no(g, 1, { type: 'draw' }); ok(g, 0, { type: 'draw' }); assert.equal(g.turn, 1); assert.equal(g.hands[0].length, 2);
g = game(['attack', 'attack', 'attack', 'skip']);
run(g, 0, 'attack'); assert.deepEqual([g.turn, g.turns], [1, 2]);
run(g, 1, 'attack'); assert.deepEqual([g.turn, g.turns], [2, 4]);
run(g, 2, 'attack'); assert.deepEqual([g.turn, g.turns], [3, 6]);
run(g, 3, 'skip'); assert.deepEqual([g.turn, g.turns], [3, 5]);
g = game(['attack', 'attack', 'cat1']);
run(g, 0, 'attack'); ok(g, 1, { type: 'draw' }); assert.deepEqual([g.turn, g.turns], [1, 1]);
run(g, 1, 'attack'); assert.deepEqual([g.turn, g.turns], [2, 3]); // 剩 1 回合再加 2

// 拆除與出局
g = game(['defuse', 'cat1', 'cat1'], ['kitten', 'skip', 'shuffle']);
ok(g, 0, { type: 'draw' }); assert.equal(g.phase, 'insert'); assert.deepEqual(g.discard, ['defuse']);
no(g, 0, { type: 'insert', pos: 3 }); no(g, 0, { type: 'insert', pos: '0' }); no(g, 0, { type: 'draw' });
ok(g, 0, { type: 'insert', pos: 2 }); assert.deepEqual(g.draw, ['skip', 'shuffle', 'kitten']); assert.equal(g.turn, 1);
g = game(['attack', 'cat1 cat2', 'cat1'], ['kitten', 'skip']);
run(g, 0, 'attack'); ok(g, 1, { type: 'draw' });
assert(!g.alive[1]); assert.deepEqual([g.turn, g.turns], [2, 1]); assert.deepEqual(g.discard, ['attack', 'cat1', 'cat2']);
no(g, 1, { type: 'draw' });
g = game(['cat1', 'cat1'], ['kitten']);
ok(g, 0, { type: 'draw' }); assert(K.over(g)); assert.deepEqual(K.gain(g), [0, 1]); no(g, 1, { type: 'draw' });

// 拒絕：單數取消、雙數生效；出過的牌都不退回
g = game(['skip nope', 'nope', 'nope cat1']);
play(g, 0, 'skip'); no(g, 0, { type: 'nope' }); no(g, 0, { type: 'draw' });
ok(g, 1, { type: 'ok' }); no(g, 1, { type: 'ok' });
ok(g, 1, { type: 'nope' }); letGo(g); assert.equal(g.turn, 0); assert.equal(g.phase, 'turn'); assert.deepEqual(g.discard, ['skip', 'nope']);
g = game(['skip nope', 'nope', 'cat1']);
play(g, 0, 'skip'); ok(g, 1, { type: 'nope' }); ok(g, 0, { type: 'nope' }); letGo(g); assert.equal(g.turn, 1);
g = game(['skip', 'cat1', 'cat1']);
play(g, 0, 'skip'); assert(K.window(g) > 0); K.expire(g, first); assert.equal(g.turn, 1); assert.equal(K.window(g), 0);
no(g, 2, { type: 'nope' });

// 不倒數：不會到期，大家都回應完才結算
assert.deepEqual([undefined, {}, { timer: 'x' }, { timer: false }].map(o => K.options(o).timer), [true, true, true, false]);
g = { ...game(['skip', 'nope', 'cat1']), timer: false };
play(g, 0, 'skip'); assert.equal(K.window(g), 0); assert.equal(K.view(g, 1).timer, false);
ok(g, 2, { type: 'ok' }); assert.equal(g.phase, 'nope'); ok(g, 1, { type: 'ok' }); assert.equal(g.turn, 1);
assert.equal(K.deal(3, random, [], { timer: false }).timer, false); assert.equal(K.deal(3, random).timer, true);

// 索取
g = game(['favor favor', 'cat1 defuse', '']);
no(g, 0, { type: 'play', cards: ['favor'] }); no(g, 0, { type: 'play', cards: ['favor'], target: 0 }); no(g, 0, { type: 'play', cards: ['favor'], target: 2 });
run(g, 0, 'favor', { target: 1 }); assert.deepEqual(K.waiting(g), [1]); no(g, 1, { type: 'give', card: 'skip' });
ok(g, 1, { type: 'give', card: 'cat1' }); assert.deepEqual(g.hands[0], ['favor', 'cat1']); assert.equal(g.turn, 0);
// 對方等待期間用掉最後一張牌，就沒東西可拿
g = game(['favor nope', 'nope', 'cat1']);
play(g, 0, 'favor', { target: 1 }); ok(g, 1, { type: 'nope' }); ok(g, 0, { type: 'nope' }); letGo(g); assert.equal(g.phase, 'turn');

// 預知與洗牌
g = game(['future shuffle', 'cat1', 'cat1'], ['kitten', 'skip', 'nope', 'cat1']);
run(g, 0, 'future'); assert.deepEqual(K.view(g, 0).known, ['kitten', 'skip', 'nope']); assert.deepEqual(K.view(g, 1).known, []);
assert.deepEqual(g.draw, ['kitten', 'skip', 'nope', 'cat1']);
run(g, 0, 'shuffle'); assert.deepEqual(K.view(g, 0).known, []); assert.deepEqual([...g.draw].sort(), ['cat1', 'kitten', 'nope', 'skip']);

// 組合技
g = game(['cat1 cat1 skip skip skip', 'defuse nope', 'cat1']);
no(g, 0, { type: 'play', cards: ['cat1'] }); no(g, 0, { type: 'play', cards: ['cat1', 'skip'], target: 1 }); no(g, 0, { type: 'play', cards: ['cat1', 'cat1', 'cat1'], target: 1, want: 'defuse' });
run(g, 0, 'cat1 cat1', { target: 1 }); assert(g.hands[0].includes('defuse')); assert.equal(g.hands[1].length, 1);
no(g, 0, { type: 'play', cards: ['skip', 'skip', 'skip'], target: 1 }); no(g, 0, { type: 'play', cards: ['skip', 'skip', 'skip'], target: 1, want: 'kitten' });
run(g, 0, 'skip skip skip', { target: 1, want: 'nope' }); assert(g.hands[0].includes('nope'));
assert.equal(g.turn, 0); // 三張「跳過」當組合技，不會結束回合
g = game(['cat1 cat1 cat1', 'skip', 'cat1']);
run(g, 0, 'cat1 cat1 cat1', { target: 1, want: 'defuse' }); assert.deepEqual(g.hands, [[], ['skip'], ['cat1']]);
g = game(['cat1 cat2 cat3 cat4 nope', 'cat1', 'cat1']); g.discard = ['defuse'];
run(g, 0, 'cat1 cat2 cat3 cat4 nope'); no(g, 0, { type: 'pick', card: 'attack' }); ok(g, 0, { type: 'pick', card: 'defuse' });
assert.deepEqual(g.hands[0], ['defuse']); assert(!g.discard.includes('defuse'));

// 亂送的資料不能弄壞牌局
g = game(['skip cat1', 'cat1', 'cat1']);
for (const m of [null, 1, {}, { type: 'play' }, { type: 'play', cards: 'skip' }, { type: 'play', cards: [{}] }, { type: 'play', cards: ['__proto__'] }, { type: 'play', cards: [] }, { type: 'give', card: 'skip' }]) no(g, 0, m);

// 整局模擬：牌不會憑空增減、看不到不該看的、一定會結束
let turns = 0;
for (let n = 2; n <= 5; n++) for (let i = 0; i < 500; i++) {
  const g = K.deal(n, random);
  let steps = 0;
  while (!K.over(g)) {
    assert(++steps < 3000);
    const seats = K.waiting(g), seat = seats[random(seats.length)], v = K.view(g, seat);
    const alive = g.alive.filter(Boolean).length, held = g.phase === 'insert' ? 1 : 0;
    assert.equal(g.hands.flat().length + g.draw.length + g.discard.length + held, 56 - (4 - (n - 1)) - (n - alive) - (n <= 3 ? 4 - n : 0));
    assert.equal(g.draw.filter(c => c === 'kitten').length, v.kittens);
    assert(v.known.every((c, k) => g.draw[k] === c)); assert(!('hands' in v) && !('draw' in v));
    v.log.forEach((e, k) => { const see = g.log[k].see; if (see && !see.includes(seat)) assert(!('card' in e)); });
    if (g.phase === 'nope' && !random(8)) K.expire(g, random);
    else assert.equal(K.act(g, seat, K.bot(v, random), random), null);
  }
  turns += steps;
  assert.equal(g.alive.filter(Boolean).length, 1); assert(g.alive[g.winner]);
}
console.log(`爆炸貓規則測試通過（含 2 到 5 人各 500 局模擬，平均 ${Math.round(turns / 2000)} 個動作）`);
