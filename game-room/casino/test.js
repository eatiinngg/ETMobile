// 執行：node game-room/casino/test.js [模擬手數]。會列出照電腦打法的長期輸贏，用來檢查賠率合不合理。
const assert = require('assert');
globalThis.BigTwo = require('../big-two/rules.js'); require('../cards.js'); require('./table.js'); require('./tenhalf.js'); require('./blackjack.js'); require('./baccarat.js');
const { tenhalf: T, blackjack: J, baccarat: B } = Games, R = BigTwo, S = { c: 0, d: 1, h: 2, s: 3 };
const cards = t => t.split(' ').filter(Boolean).map(x => R.RANKS.indexOf(x.slice(0, -1)) * 4 + S[x.slice(-1)]);
const random = n => Math.floor(Math.random() * n), human = n => Array(n).fill({ bot: false });

// 照指定順序發牌，走完一局，回傳結果。moves 是第一位玩家的動作。
function play(G, deck, bets, moves = []) {
  const g = G.deal(1, random, human(1), { hands: 5 });
  // 開局會重新洗牌，所以把洗好的牌換成指定的順序。
  const mix = n => n - 1; // 每次都跟自己換，等於不洗
  Object.defineProperty(g, 'deck', { set(d) { this._d = [...d, ...cards(deck).reverse()]; }, get() { return this._d; }, configurable: true });
  assert.equal(G.act(g, 0, { type: 'bet', bets }, mix), null);
  moves = [...moves];
  for (let i = 0; g.phase !== 'show'; i++) {
    assert(i < 50);
    if (g.phase === 'play') assert.equal(G.act(g, 0, { type: moves.shift() || 'stand' }, random), null); else G.expire(g, random);
  }
  assert.equal(moves.length, 0, '動作沒有用完');
  return { ...g.result[0], g, chips: g.chips[0] };
}
const main = { main: 100 };
// 10 點半。發牌順序：玩家、莊家，再來玩家補牌、莊家補牌。
assert.equal(T.half(cards('A 10c K'.replace('A', 'Ac').replace('K', 'Kc'))), 23); assert.equal(T.label(21), '10 點半'); assert.equal(T.label(1), '半點'); assert.equal(T.label(14), '7 點');
assert.equal(play(T, '10c 9d Kh', main, ['hit']).net, 200);              // 兩張 10 點半賠 2 倍
assert.equal(play(T, 'Ac 9d Ad 2c 2d 3c', main, ['hit', 'hit', 'hit', 'hit']).net, 300); // 過五關
assert.equal(play(T, '9c 9d', main).net, -100);                           // 同點莊家贏
assert.equal(play(T, '9c 8d', main).net, 100);
assert.equal(play(T, '9c 8d 5c', main, ['hit']).net, -100);               // 爆牌
assert.equal(play(T, 'Ac 5d 6h', main).net, 100);                         // 莊家 5 點要補，爆牌
assert.equal(play(T, '9c 6d Kh', main).net, 100);                         // 莊家 6 點就停
assert.equal(play(T, '5c 9c 5d Kh', main, ['hit', 'hit']).net, 100);      // 三張湊到 10 點半自動停，賠 1 倍
// 21 點。發牌順序：玩家、莊家、玩家、莊家（蓋著）。
assert.deepEqual(J.count(cards('Ac Kd')), { n: 21, soft: true }); assert.deepEqual(J.count(cards('Ac Ad 9c')), { n: 21, soft: true }); assert.deepEqual(J.count(cards('Ac 6d 9c')), { n: 16, soft: false });
assert.equal(play(J, 'Ac 9d Kh 8c', main).net, 150);                      // Blackjack
assert.equal(play(J, 'Ac Ad Kh Kc', main).net, 0);                        // 都是 Blackjack 退回
assert.equal(play(J, '10c Ad 10h Kc', main).net, -100);
assert.equal(play(J, '10c 9d 9h 10d', main).net, 0);
assert.equal(play(J, '5c 9d 6h 8c 10d', main, ['double']).net, 200);
assert.equal(play(J, '10c 6d 6h 10d 10s', main, ['hit']).net, -100);      // 爆牌，莊家不補
assert.equal(play(J, '10c 6d 6h 10d 10s', main).net, 100);                // 莊家 16 點要補，爆牌
{
  const r = play(J, '8c 7d 8h 10d 10s 3c 10c', main, ['split', 'stand', 'double']); // 18 贏 17；11 加倍到 21
  assert.equal(r.net, 300); assert.equal(r.g.hands[0].length, 2);
  const a = play(J, 'Ac 7d Ah 10d Ks Kc', main, ['split']); assert.equal(a.net, 200); // A 分牌各補一張，21 點不算 Blackjack
}
// 百家樂
const n = (p, b) => B.next(cards(p), cards(b));
assert.equal(n('9c Kc', '2c 3c'), null); assert.equal(n('2c 3c', 'Kc 8c'), null); assert.equal(n('2c 3c', 'Kc 7c'), 'player');
assert.equal(n('Kc 6c', '2c 3c'), 'banker'); assert.equal(n('Kc 6c', 'Kd 6d'), null);
const third = { 0: '0123456789', 1: '0123456789', 2: '0123456789', 3: '012345679', 4: '234567', 5: '4567', 6: '67', 7: '' };
const two = ['Kc Qc', 'Kc Ac', 'Kc 2c', 'Kc 3c', 'Kc 4c', 'Kc 5c', 'Kc 6c', 'Kc 7c'], face = ['K', 'A', '2', '3', '4', '5', '6', '7', '8', '9'];
for (const [b, list] of Object.entries(third)) face.forEach((f, x) => assert.equal(n(`Kh 2h ${f}s`, two[b]), list.includes(x) ? 'banker' : null, `莊 ${b} 閒第三張 ${x}`));
assert.equal(play(B, '9c 2d Kc 5d', { player: 100, banker: 100, tie: 100 }).net, -100);
assert.equal(play(B, '2c 9d Kc Kd', { banker: 20 }).net, 19);
assert.equal(play(B, '9c 9d Kc Kd', { player: 100, tie: 20 }).net, 160);  // 和局退回閒家的注
assert.equal(play(B, '4c 9d 4d Kd', { pp: 100, bp: 100 }).net, 1000);

// 亂來的動作不能被接受，也不能改到牌局。
for (const G of [T, J, B]) {
  const g = G.deal(2, random, human(2), { hands: 5 }), k = Object.keys(G.spots)[0], before = JSON.stringify(g);
  for (const m of [{}, { type: 'bet' }, { type: 'bet', bets: [20] }, { type: 'bet', bets: { [k]: 30 } }, { type: 'bet', bets: { [k]: -20 } }, { type: 'bet', bets: { [k]: '20' } }, { type: 'bet', bets: { x: 20 } }, { type: 'bet', bets: { [k]: 1020 } }, { type: 'hit' }, { type: 'ready' }])
    assert(G.act(g, 0, m, random), JSON.stringify(m));
  assert.equal(JSON.stringify(g), before);
  const step = g.step; assert.equal(G.act(g, 0, { type: 'bet', bets: {} }, random), null); assert.equal(g.step, step); assert(G.act(g, 0, { type: 'bet', bets: {} }, random));
  G.expire(g, random); assert.equal(g.phase, 'show'); assert.deepEqual(g.chips, [1000, 1000]); // 沒有人下注
}

const HANDS = +process.argv[2] || 4000;
for (const G of [T, J, B]) {
  let staked = 0, won = 0;
  for (let i = 0; i < HANDS / 20; i++) {
    const seats = 1 + i % 6, off = i % 3 === 0; // off：一位真人，偶爾離線或逾時
    const g = G.deal(seats, random, Array.from({ length: seats }, (_, k) => ({ bot: !(off && k === 0) })), { hands: 20 });
    let last = -1, guard = 0;
    while (!G.over(g)) {
      assert(++guard < 5000);
      const wait = G.waiting(g), before = g.phase;
      if (!wait.length || (off && wait[0] === 0 && !random(3))) { assert(G.window(g) > 0); G.expire(g, random); assert(g.step > last); last = g.step; }
      else {
        const s = wait[random(wait.length)], v = JSON.parse(JSON.stringify(G.view(g, s)));
        assert(!('deck' in v));
        if (before === 'play' && G !== B) {
          assert(v.dealer.includes(null)); if (G === T) v.hands.forEach((l, k) => l.forEach(h => assert(k === s || T.tag(h.cards) || h.cards[0] === null)));
        }
        assert.equal(G.act(g, s, G.bot(v, random, s), random), null);
      }
      g.chips.forEach(c => assert(Number.isInteger(c) && c >= 0));
      if (g.phase === 'show' && before !== 'show') g.result.forEach((r, k) => { if (r) { staked += Object.values(g.bets[k]).reduce((a, b) => a + b); won += r.net; } });
    }
    assert.deepEqual(G.gain(g), g.chips.map((c, k) => c - 1000 * (1 + g.loans[k]))); assert.equal(g.hand, 20);
  }
  console.log(`${G.name}：每下注 100，平均${won < 0 ? '輸' : '贏'} ${Math.abs(won / staked * 100).toFixed(1)}`);
}
console.log('電腦當莊的三款遊戲測試通過');
