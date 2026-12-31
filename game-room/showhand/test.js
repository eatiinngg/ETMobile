// 執行：node game-room/showhand/test.js [模擬桌數]
const assert = require('assert');
globalThis.BigTwo = require('../big-two/rules.js'); require('../cards.js'); require('../casino/table.js'); require('./rules.js');
const G = Games.showhand, R = BigTwo, S = { c: 0, d: 1, h: 2, s: 3 };
const cards = t => t.split(' ').map(x => R.RANKS.indexOf(x.slice(0, -1)) * 4 + S[x.slice(-1)]);
const random = n => Math.floor(Math.random() * n), human = n => Array(n).fill({ bot: false });
const val = t => G.rate(cards(t)).value, sum = a => a.reduce((x, y) => x + y, 0);

// 由大到小，每一個都要贏過後面全部。
const order = ['As Ks Qs Js 10s', '10c Jc Qc Kc Ac', '8s 9s 10s Js Qs', '8c 8d 8h 8s 9c', 'Ac Ad Ah 8s 8c', 'Kc Kd Kh As Ac', 'As Ks Qs Js 9s', 'Ah Kh Qh Jh 9h', 'As Ks Qs Js 8s',
  'As Kd Qs Js 10s', 'Ac Kd Qs Js 10s', 'Kc Qd Js 10s 9s', 'Ac Ad Ah 8c 9c', 'Kc Kd Kh As Qc', 'As Ac 9c 9d 8d', 'Ah Ad 9h 9s 8s', 'Kc Kd Qs Qd As', 'As Ac Ks 9d 8d', 'Ah Ad Kh 9h 8h', 'Ah Ad Qs Js 10s', 'As Kd Qs Js 9s', 'Ah Ks Qd Jd 9d', 'Ac As Kc Qd 8d'.replace('As', '9h')];
for (let i = 1; i < order.length; i++) assert(val(order[i - 1]) > val(order[i]), `${order[i - 1]} > ${order[i]}`);
assert.deepEqual([...new Set(order.map(t => G.rate(cards(t)).type))], [8, 7, 6, 5, 4, 3, 2, 1, 0]);
assert.equal(G.rate(cards('Ac 8d 9d 10d Jd')).type, 0); // A 不能當最小
assert(val('8c 8d') > val('As Kd')); assert(val('As') > val('Ah')); assert(val('Ac Kd') > val('As Qs'));
assert.equal(G.label(cards('Ac Ad 9c 9d 8d')), '兩對 A、9'); assert.equal(G.label(cards('9c Kd')), '散牌 K');
{ // 所有牌都不會同分
  const seen = new Set(); let n = 0;
  for (let a = 20; a < 48; a++) for (let b = a + 1; b < 48; b++) for (let c = b + 1; c < 48; c++) for (let d = c + 1; d < 48; d++) for (let e = d + 1; e < 48; e++) { n++; seen.add(G.rate([a, b, c, d, e]).value); }
  assert.equal(n, 98280);
}

// 指定發牌：hands 是每人五張（第一張是底牌）。
function deal(hands, chips) {
  const g = G.deal(hands.length, random, human(hands.length), { hands: 5 }), h = hands.map(cards);
  const deck = []; for (let k = 2; k < 5; k++) h.forEach(l => deck.push(l[k]));
  g.cards = h.map(l => l.slice(0, 2)); g.deck = deck.reverse();
  if (chips) g.chips = chips.map(c => c);
  g.turn = g.cards.map((l, i) => [G.rate(l.slice(1)).value, i]).sort((a, b) => b[0] - a[0])[0][1];
  return g;
}
const ok = (g, seat, type, n) => assert.equal(G.act(g, seat, { type, n }, random), null, `${seat} ${type}`);
const no = (g, seat, m) => { const b = JSON.stringify(g); assert(G.act(g, seat, m, random), JSON.stringify(m)); assert.equal(JSON.stringify(g), b); };
const finish = g => { for (let i = 0; g.phase !== 'show'; i++) { assert(i < 40); assert(G.window(g) > 0); G.expire(g, random); } };

{ // 一般流程：明牌大的先說話，跟注、加注、蓋牌
  const g = deal(['8c As Ac 9d 9h', '8d Ks Kd Kh 10c', '10d Js Qd 9c 8h']);
  assert.equal(g.turn, 0); assert.deepEqual(g.chips, [980, 980, 980]);
  no(g, 1, { type: 'call' }); no(g, 0, { type: 'fold' }); no(g, 0, { type: 'all' }); no(g, 0, { type: 'ready' }); no(g, 0, {});
  for (const n of [0, -20, 30, 220, '20', NaN, undefined, 1e9]) no(g, 0, { type: 'raise', n });
  ok(g, 0, 'raise', 100); no(g, 1, { type: 'raise', n: 210 }); ok(g, 1, 'raise', 40); assert.equal(g.chips[1], 840); ok(g, 2, 'fold'); g.deck = g.deck.filter(c => !cards('Qd 9c 8h').includes(c)); // 蓋牌的人不再拿牌
  assert.equal(g.turn, 0); ok(g, 0, 'call'); // 補 40，發第三張
  assert.equal(g.cards[0].length, 3); assert.equal(g.cards[2].length, 2); assert.equal(g.turn, 0); // 一對 A 先
  ok(g, 0, 'call'); ok(g, 1, 'call'); assert.equal(g.turn, 1); // 三條 K 先
  ok(g, 1, 'call'); ok(g, 0, 'call'); assert.equal(g.cards[0].length, 5); assert.equal(g.turn, 1);
  assert.equal(G.view(g, 1).all, true); ok(g, 1, 'all'); assert.equal(G.view(g, 0).due, 840); ok(g, 0, 'call');
  assert.equal(g.phase, 'open'); assert.equal(G.view(g, 0).cards[1][0], null); finish(g);
  assert.equal(g.result.won, 1); assert.deepEqual(g.result.net, [-1000, 1020, -20]); assert.deepEqual(g.chips, [0, 2020, 980]);
  assert.equal(G.view(g, 0).cards[2][0], null); // 蓋牌的人底牌不公開
  [0, 1, 2].forEach(i => ok(g, i, 'ready')); assert.deepEqual(g.chips, [980, 2000, 960]); assert.equal(g.loans[0], 1); assert.equal(g.hand, 2);
}
{ // 每輪最多加 4 次
  const g = deal(['8c As Ac 9d 9h', '8d Ks Kd Kh 10c']);
  for (let i = 0; i < 4; i++) ok(g, i % 2, 'raise', 20);
  no(g, 0, { type: 'raise', n: 20 }); ok(g, 0, 'call'); assert.equal(g.cards[0].length, 3);
}
{ // 對手全押後只能跟或蓋牌
  const g = deal(['8c As Ac 9d 9h', '8d Ks Kd Kh 10c'], [100, 980]); ok(g, 0, 'raise', 100);
  no(g, 1, { type: 'raise', n: 20 }); assert.equal(G.view(g, 1).room, 0); ok(g, 1, 'call'); assert.equal(g.phase, 'draw');
}
{ // 其他人都蓋牌：贏家不亮底牌
  const g = deal(['8c As Ac 9d 9h', '8d Ks Kd Kh 10c']); ok(g, 0, 'raise', 200); ok(g, 1, 'fold');
  assert.equal(g.phase, 'show'); assert.deepEqual(g.result.net, [20, -20]); assert.equal(G.view(g, 1).cards[0][0], null);
}
{ // 分層：籌碼少的人牌最大，只拿走和他一樣多的部分
  const g = deal(['Ah As Ac 9d 9h', '8d Ks Kd Kh 10c', '10d Js Qd 9c 8h'], [40, 300, 300]);
  ok(g, 0, 'raise', 40); assert.equal(g.chips[0], 0); assert.equal(g.acts[0].t, 'all'); ok(g, 1, 'raise', 200); ok(g, 2, 'call');
  // 0 沒籌碼了，由 1、2 繼續
  ok(g, 1, 'raise', 60); assert.equal(g.chips[1], 0); ok(g, 2, 'call'); assert.equal(g.phase, 'draw'); finish(g);
  assert.equal(g.result.won, 0); assert.equal(g.chips[0], 180); assert.equal(g.chips[1], 0); assert.equal(g.chips[2], 520); // 2 是順子，贏三條 K
}
{ // 沒人跟得起的部分退回；時間到：不用跟就過，要跟就蓋牌
  const g = deal(['Kh As 8c 9d 9h', '8d Ks Kd Kc 10c'], [980, 100]);
  ok(g, 0, 'raise', 200); ok(g, 1, 'call'); finish(g); assert.deepEqual(g.result.net, [-120, 120]); assert.equal(g.chips[0], 880);
  const h = deal(['8c As Ac 9d 9h', '8d Ks Kd Kh 10c']); G.expire(h, random); assert.equal(h.turn, 1); ok(h, 1, 'raise', 20); G.expire(h, random); assert(h.folded[0]);
}

// 整桌亂玩和電腦對打
const TABLES = +process.argv[2] || 60, count = {}, ends = { fold: 0, show: 0 }, start = Date.now();
for (let t = 0; t < TABLES; t++) {
  const n = 2 + t % 4, off = t % 3 === 0, g = G.deal(n, random, Array.from({ length: n }, (_, i) => ({ bot: !(off && !i) })), { hands: 10 }), total = () => sum(g.chips) + (g.phase === 'show' || g.phase === 'over' ? 0 : sum(g.put));
  let guard = 0;
  while (!G.over(g)) {
    assert(++guard < 5000);
    const wait = G.waiting(g), before = g.phase, step = g.step;
    if (!wait.length || (off && wait[0] === 0 && !random(4))) { assert(G.window(g) > 0); G.expire(g, random); assert(g.step > step); }
    else {
      const s = wait[random(wait.length)], v = JSON.parse(JSON.stringify(G.view(g, s)));
      assert(!('deck' in v)); v.cards.forEach((l, i) => assert(i === s || g.opened[i] || l[0] === null)); assert(!g.opened.some((x, i) => x && g.folded[i]));
      let m = G.bot(v, random, s);
      if (off && s === 0 && g.phase === 'bet') { const all = ['call', ...(v.due ? ['fold'] : []), ...(v.room ? ['raise'] : []), ...(v.all ? ['all'] : [])], type = all[random(all.length)]; m = { type, n: (1 + random(v.room / 20)) * 20 }; }
      if (g.phase === 'bet') count[m.type] = (count[m.type] || 0) + 1;
      assert.equal(G.act(g, s, m, random), null, JSON.stringify([m, v]));
    }
    assert.equal(total(), sum(g.loans.map(l => 1000 * (1 + l)))); g.chips.forEach(c => assert(Number.isInteger(c) && c >= 0 && c % 20 === 0));
    if (g.phase === 'show' && before !== 'show') { assert.equal(sum(g.result.net), 0); ends[g.result.shown ? 'show' : 'fold']++; }
  }
  assert.equal(sum(G.gain(g)), 0); assert.equal(g.hand, 10);
}
console.log('動作次數', count, '蓋牌結束／開牌結束', ends.fold, ends.show, `${Date.now() - start}ms`);
console.log('梭哈測試通過');
