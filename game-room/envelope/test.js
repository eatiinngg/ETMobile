// 執行：node game-room/envelope/test.js
const assert = require('assert'), E = require('./rules.js');
const random = n => Math.floor(Math.random() * n), first = () => 0;
// 測試裡的牌可以只寫種類，花色一律當梅花 2（所有判定都不算好也不會爆）。
const full = c => (typeof c === 'string' && E.TYPES.includes(c) ? c + '-2C' : c), cards = list => list.map(full);
// 固定牌局：座位 0 是金主且先手。
const game = (roles, hands, more) => {
  const g = E.deal(roles.split(' ').length, random, [], { chars: false }), r = roles.split(' ');
  return Object.assign(g, {
    roles: r, max: r.map(x => (x === 'lord' ? 5 : 4)), hp: r.map(x => (x === 'lord' ? 5 : 4)), turn: 0,
    hands: r.map((_, i) => (hands[i] ? cards(hands[i].split(' ')) : [])), gear: r.map(() => []), draw: Array(20).fill('near-2C'), discard: []
  }, more);
};
const ok = (g, seat, m) => assert.equal(E.act(g, seat, m, first), null);
const no = (g, seat, m) => { const was = JSON.stringify(g); assert(E.act(g, seat, m, first)); assert.equal(JSON.stringify(g), was); };
const play = (card, target, from) => ({ type: 'play', card: full(card), ...(target !== undefined && { target }), ...(from && { from: full(from) }) });
const yes = { type: 'answer', play: true }, skip = { type: 'answer', play: false }, end = (...discard) => ({ type: 'end', discard: cards(discard) });
const R4 = 'lord debt debt cousin', R5 = 'lord heir debt debt cousin';

// 發牌
for (let n = 4; n <= 7; n++) {
  const g = E.deal(n, random, [], { timer: true, chars: false }), size = E.deck(n).length;
  assert.equal(g.roles[g.turn], 'lord'); assert.equal(g.roles.length, n);
  g.hands.forEach((h, i) => assert.equal(h.length, g.max[i] + (i === g.turn ? 2 : 0)));
  assert.equal(g.hands.flat().length + g.draw.length, size);
}
assert.deepEqual(E.options({ seats: 99, timer: 'x' }, 0), { seats: 7, timer: false });
assert.deepEqual(E.options(undefined, 5), { seats: 5, timer: false });

// 距離
const none = Array.from({ length: 6 }, () => []), all = Array(6).fill(true), nobody = [];
assert.equal(E.distance({ alive: all, gear: none, chars: nobody }, 0, 3), 3); assert.equal(E.distance({ alive: all, gear: none, chars: nobody }, 0, 5), 1);
assert.equal(E.distance({ alive: [true, false, true, true, true, true], gear: none, chars: nobody }, 0, 2), 1);
const gear = none.map(() => []); gear[0] = cards(['near']); gear[3] = cards(['far']);
assert.equal(E.distance({ alive: all, gear, chars: nobody }, 0, 3), 3); assert.equal(E.distance({ alive: all, gear, chars: nobody }, 3, 0), 3); assert.equal(E.distance({ alive: all, gear, chars: nobody }, 0, 1), 1);

// 裝備：同名不能重複，射程類只留一張，沒有總數上限
{ const g = game(R4, ['far far near near hide horn horn phone']); for (const k of ['far', 'near', 'hide', 'horn']) { ok(g, 0, play(k)); if (k !== 'hide') no(g, 0, play(k)); } ok(g, 0, play('phone')); assert.deepEqual(g.gear[0], cards(['far', 'near', 'hide', 'phone'])); }

// 恭喜發財：距離、每回合一張、閃避、扣紅包
let g = game(R4, ['luck luck horn', 'polite']);
no(g, 1, play('luck', 0)); no(g, 0, play('luck', 2)); no(g, 0, play('luck', 0)); no(g, 0, play('luck'));
ok(g, 0, play('horn')); assert(E.targets({ ...E.view(g, 0) }, 'luck-2C').includes(2));
ok(g, 0, play('luck', 1)); assert.deepEqual(E.waiting(g), [1]); no(g, 0, end()); no(g, 2, yes); no(g, 1, { type: 'answer', play: 1 });
ok(g, 1, yes); assert.equal(g.hp[1], 4); assert.equal(g.phase, 'turn'); no(g, 0, play('luck', 1));
ok(g, 0, end()); assert.equal(g.turn, 1); assert.equal(g.hands[1].length, 2);
g = game(R4, ['luck']); ok(g, 0, play('luck', 3)); no(g, 3, yes); ok(g, 3, skip); assert.equal(g.hp[3], 3);
// 換武器，舊的進棄牌堆
g = game(R4, ['horn phone']); ok(g, 0, play('horn')); ok(g, 0, play('phone')); assert.deepEqual(g.gear[0], cards(['phone'])); assert.deepEqual(g.discard, cards(['horn']));

// 補紅包
g = game(R4, ['sneak dinner']); no(g, 0, play('sneak')); no(g, 0, play('dinner'));
g.hp = [3, 2, 4, 1]; ok(g, 0, play('sneak')); ok(g, 0, play('dinner')); assert.deepEqual(g.hp, [5, 3, 4, 2]);

// 借我保管、歲數不小囉
g = game(R4, ['borrow borrow age', 'polite', 'luck', '']); g.gear[2] = cards(['far', 'horn']);
no(g, 0, play('borrow', 2, 'hand')); no(g, 0, play('borrow', 3, 'hand')); no(g, 0, play('borrow', 1, 'horn')); no(g, 0, play('borrow', 1));
ok(g, 0, play('borrow', 1, 'hand')); assert(g.hands[0].includes('polite-2C'));
assert(E.view(g, 1).log.at(-1).card); assert(!E.view(g, 2).log.at(-1).card);
ok(g, 0, play('age', 2, 'horn')); assert.deepEqual(g.gear[2], cards(['far'])); assert(g.discard.includes('horn-2C'));

// 群組：同時回應，全部回應完才扣
g = game(R4, ['group', 'luck', '', '']); ok(g, 0, play('group')); assert.deepEqual(E.waiting(g), [1, 2, 3]);
const at = g.step; ok(g, 3, skip); no(g, 3, skip); assert.equal(g.hp[3], 4); ok(g, 1, yes); assert.equal(g.step, at); ok(g, 2, skip);
assert.deepEqual(g.hp, [5, 4, 3, 3]); assert.equal(g.phase, 'turn');

// 保命、出局、獎勵
g = game(R4, ['luck', 'sneak luck']); g.hp[1] = 1; ok(g, 0, play('luck', 1)); ok(g, 1, skip); assert.equal(g.phase, 'save'); assert.deepEqual(E.waiting(g), [1]);
ok(g, 1, yes); assert.equal(g.hp[1], 1); assert(g.alive[1]); assert.deepEqual(g.hands[1], cards(['luck']));
g = game(R4, ['luck', 'sneak luck']); g.hp[1] = 1; ok(g, 0, play('luck', 1)); assert.equal(E.view(g, 2).roles[1], null); ok(g, 1, skip); ok(g, 1, skip);
assert(!g.alive[1]); assert.equal(g.hands[0].length, 3); assert.equal(E.view(g, 2).roles[1], 'debt'); no(g, 1, end());
ok(g, 0, end()); assert.equal(g.turn, 2);
// 金主誤傷帳房
g = game(R5, ['luck luck far', '']); ok(g, 0, play('far')); g.hp[1] = 1; ok(g, 0, play('luck', 1)); ok(g, 1, skip); assert.deepEqual([g.hands[0], g.gear[0]], [[], []]);
// 群組一次倒兩人，中間有人保命
g = game(R5, ['group', '', 'sneak', '', '']); g.hp = [5, 4, 1, 1, 4]; ok(g, 0, play('group')); for (const i of [1, 2, 3, 4]) ok(g, i, skip);
assert.equal(g.ask.save, 2); ok(g, 2, yes); assert.deepEqual(g.hp, [5, 3, 1, 0, 3]); assert.equal(g.phase, 'turn');

// 勝負
const finish = (roles, alive, by, to) => { const g = game(roles, []); g.alive = alive; g.turn = by; g.hands[by] = cards(['luck']); g.hp[to] = 1; ok(g, by, play('luck', to)); ok(g, to, skip); return g; };
g = finish(R4, [true, false, false, true], 3, 0); assert.equal(g.winner, 'cousin'); assert.deepEqual(E.gain(g), [0, 0, 0, 1]);
g = finish(R4, [true, true, false, true], 3, 0); assert.equal(g.winner, 'debt'); assert.deepEqual(E.gain(g), [0, 1, 1, 0]);
g = finish(R5, [true, false, false, false, true], 0, 4); assert.equal(g.winner, 'lord'); assert.deepEqual(E.gain(g), [1, 1, 0, 0, 0]);
g = finish(R5, [true, true, false, false, false], 1, 0); assert.equal(g.winner, 'debt');
assert(E.over(g)); no(g, 1, end()); assert(E.view(g, 2).roles.every(Boolean));

// 棄牌與牌堆重洗
g = game(R4, ['luck luck polite']); g.hp[0] = 2; no(g, 0, end()); no(g, 0, end('sneak')); no(g, 0, end('luck', 'luck')); ok(g, 0, end('luck'));
g = game(R4, ['luck'], { draw: cards(['far']), discard: cards(['horn', 'age']) }); ok(g, 0, end()); assert.equal(g.hands[1].length, 2); assert.equal(g.draw.length, 1); assert.equal(g.discard.length, 0);

// 角色
const chars = (g, ...c) => Object.assign(g, { chars: g.roles.map((_, i) => c[i] || null) });
g = E.deal(7, random, [], { chars: true }); assert.equal(g.phase, 'pick'); assert.equal(E.waiting(g).length, 7); assert.equal(E.view(g, 1).chars[0], null);
no(g, 0, { type: 'pick', char: 'nobody' }); no(g, 0, end());
for (let i = 0; i < 7; i++) { const o = E.view(g, i).offer; assert(o.length && new Set(o).size === o.length); ok(g, i, { type: 'pick', char: o[0] }); if (i < 6) no(g, i, { type: 'pick', char: o[0] }); }
assert.notEqual(g.phase, 'pick'); assert.equal(new Set(g.chars).size, 7); assert.deepEqual(E.view(g, 1).chars, g.chars); g.chars.forEach((c, i) => assert.equal(g.max[i], (g.roles[i] === 'lord' ? 5 : 4) - (E.CHARS[c].less || 0)));
const heal = (...list) => ({ type: 'heal', cards: cards(list) });
g = chars(game(R4, ['luck far near']), 'granny'); no(g, 0, heal('far')); g.hp[0] = 2; no(g, 0, heal('age')); no(g, 0, heal('far', 'near'));
ok(g, 0, heal('far')); assert.equal(g.hp[0], 3); no(g, 0, heal('near')); no(chars(game(R4, ['luck far'], { hp: [1, 1, 1, 1] }), 'toast'), 0, heal('far'));
// 只剩 2 人：不能主動補紅包，但歸零時仍能保命
g = chars(game(R4, ['sneak far luck', 'sneak'], { hp: [2, 1, 0, 0], alive: [true, true, false, false] }), 'granny'); no(g, 0, play('sneak')); no(g, 0, heal('far'));
assert.equal(E.deal(4, random, [], E.options({}, 4)).phase, 'pick');
ok(g, 0, play('luck', 1)); ok(g, 1, skip); ok(g, 1, yes); assert.equal(g.hp[1], 1);
assert.equal(E.distance({ alive: all, gear: none, chars: ['gossip'] }, 0, 3), 2); assert.equal(E.distance({ alive: all, gear: none, chars: ['gossip'] }, 3, 0), 3); assert.equal(E.distance({ alive: all, gear: none, chars: ['grandpa'] }, 1, 0), 2);
g = chars(game(R4, ['luck horn', '']), 0, 'grudge'); ok(g, 0, play('luck', 1)); ok(g, 1, skip); assert.deepEqual([g.hands[0], g.hands[1]], [[], cards(['horn'])]);
g = chars(game(R4, ['luck', '']), 0, 'otaku'); ok(g, 0, play('luck', 1)); ok(g, 1, skip); assert.equal(g.hands[1].length, 1);
g = chars(game(R4, ['polite luck', 'luck']), 'sales', 'sales'); ok(g, 0, play('polite', 1)); ok(g, 1, yes); assert.equal(g.hp[1], 4); no(g, 0, play('luck', 1)); assert.deepEqual(g.discard, cards(['polite', 'luck']));
g = chars(game(R4, ['luck', '']), 'niece'); ok(g, 0, play('luck', 1)); assert.equal(g.hands[0].length, 0); ok(g, 1, skip); assert.equal(g.hands[0].length, 1);
g = chars(game(R4, ['luck luck', '']), 'toast'); ok(g, 0, play('luck', 1)); ok(g, 1, skip); ok(g, 0, play('luck', 1)); ok(g, 1, skip); assert.equal(g.hp[1], 2);
g = chars(game(R4, ['luck group', 'polite', '', 'polite polite']), 'proud'); ok(g, 0, play('luck', 1)); no(g, 1, yes); ok(g, 1, skip);
g = chars(game(R4, ['luck', '', '', 'polite polite']), 'proud'); ok(g, 0, play('luck', 3)); ok(g, 3, yes); assert.equal(g.hands[3].length, 0);
g = chars(game(R4, ['', ''], { draw: cards(['luck', 'far', 'horn', 'age']) }), 0, 'scholar'); ok(g, 0, end()); assert.equal(g.phase, 'look'); assert.equal(E.view(g, 0).look, null); assert.equal(E.view(g, 1).look.length, 3);
no(g, 1, end()); no(g, 1, { type: 'keep', back: 'age-2C' }); ok(g, 1, { type: 'keep', back: 'far-2C' }); assert.deepEqual([g.hands[1], g.draw], [cards(['luck', 'horn']), cards(['far', 'age'])]);

// 判定、返鄉塞車、大龍炮、假裝不在家
assert.equal(new Set(E.deck(6).slice(0, 52).map(c => c.split('-')[1])).size, 52);
g = game(R4, ['traffic luck', '']); no(g, 0, play('traffic', 0)); ok(g, 0, play('traffic', 1)); assert.deepEqual(g.gear[1], cards(['traffic']));
g.draw.unshift('luck-5S'); g.hands[0] = []; ok(g, 0, end()); assert.equal(g.turn, 2); assert.equal(g.hands[1].length, 0); assert.deepEqual(g.gear[1], []);
g = game(R4, ['', 'traffic']); g.turn = 1; no(g, 1, play('traffic', 0)); g.turn = 0; g.gear[1] = cards(['traffic']); g.draw.unshift('luck-5H'); ok(g, 0, end()); assert.equal(g.turn, 1); assert.equal(g.hands[1].length, 3);
g = game(R4, ['', '']); g.gear[1] = cards(['cracker', 'traffic']); g.draw.unshift('luck-9S', 'luck-3H'); ok(g, 0, end()); assert.equal(g.hp[1], 1); assert.equal(g.turn, 1); assert.deepEqual(g.gear[1], []); assert.equal(g.hands[1].length, 2);
g = game(R4, ['', '']); g.gear[1] = cards(['cracker']); g.draw.unshift('luck-10S'); ok(g, 0, end()); assert.equal(g.hp[1], 4); assert.deepEqual(g.gear[2], cards(['cracker']));
g = game(R4, ['', 'sneak sneak'], { hp: [5, 2, 4, 4] }); g.gear[1] = cards(['cracker']); g.draw.unshift('luck-2S'); ok(g, 0, end()); assert.equal(g.phase, 'save'); assert.equal(E.view(g, 1).short, 2); assert.equal(E.view(g, 1).hp[1], 0); ok(g, 1, yes); assert.equal(g.phase, 'save'); ok(g, 1, yes); assert.equal(g.hp[1], 1); assert.equal(g.turn, 1); assert.equal(g.phase, 'turn');
g = game(R4, ['', 'sneak'], { hp: [5, 2, 4, 4] }); g.gear[1] = cards(['cracker']); g.draw.unshift('luck-2S'); ok(g, 0, end()); assert(!g.alive[1]); assert.equal(g.turn, 2);
g = game(R4, ['luck luck', '']); g.gear[1] = cards(['hide']); g.draw.unshift('far-9H', 'far-9D'); ok(g, 0, play('luck', 1)); assert.equal(g.phase, 'turn'); assert.equal(g.hp[1], 4); g.used = false; ok(g, 0, play('luck', 1)); ok(g, 1, skip); assert.equal(g.hp[1], 3);
g = game(R4, ['hide hide']); ok(g, 0, play('hide')); no(g, 0, play('hide'));
// 划拳拼酒：對方先出，輪流到有人出不來
g = game(R4, ['drink luck', '', 'luck luck']); ok(g, 0, play('drink', 2)); assert.deepEqual(E.waiting(g), [2]); ok(g, 2, yes); assert.deepEqual(E.waiting(g), [0]); ok(g, 0, yes); ok(g, 2, yes); no(g, 0, yes); ok(g, 0, skip); assert.equal(g.hp[0], 4); assert.equal(g.phase, 'turn'); assert(!g.used);
// 挨家挨戶拜年、抽牌、交換禮物
g = game(R4, ['visit', 'polite']); ok(g, 0, play('visit')); ok(g, 1, yes); ok(g, 2, skip); ok(g, 3, skip); assert.deepEqual(g.hp, [5, 4, 3, 3]);
g = game(R4, ['lottery bonus']); ok(g, 0, play('lottery')); ok(g, 0, play('bonus')); assert.equal(g.hands[0].length, 5);
g = game(R4, ['swap'], { draw: ['luck-3S', 'far-4S', 'sneak-5S', 'age-6S', 'near-7S'] }); ok(g, 0, play('swap')); no(g, 1, { type: 'choose', card: 'far-4S' }); no(g, 0, end());
ok(g, 0, { type: 'choose', card: 'sneak-5S' }); no(g, 1, { type: 'choose', card: 'sneak-5S' }); ok(g, 1, { type: 'choose', card: 'far-4S' }); ok(g, 2, { type: 'choose', card: 'luck-3S' }); assert.deepEqual(g.hands[3], ['age-6S']); assert.equal(g.phase, 'turn');
// 射程與貼圖連發
g = game(R5, ['luck luck luck live sticker']); assert.deepEqual(E.targets(E.view(g, 0), 'luck-2C'), [1, 4]); ok(g, 0, play('live')); assert.equal(E.targets(E.view(g, 0), 'luck-2C').length, 4); ok(g, 0, play('sticker')); assert.equal(g.gear[0].length, 1);
ok(g, 0, play('luck', 1)); ok(g, 1, skip); ok(g, 0, play('luck', 1)); ok(g, 1, skip); assert.equal(g.hp[1], 2);
// 新角色
g = chars(game(R4, []), 0, 'scratch'); g.draw = ['far-3S', 'far-3D', 'far-4S', 'far-5S']; ok(g, 0, end()); assert.equal(g.hands[1].length, 3);
g = chars(game(R4, ['luck far']), 0, 'loan'); g.hp[0] = 5; ok(g, 0, end()); assert.equal(g.phase, 'draw'); no(g, 1, end()); no(g, 1, { type: 'draw', from: 1 }); no(g, 1, { type: 'draw', from: 2 }); no(g, 1, { type: 'draw', from: 'discard' }); ok(g, 1, { type: 'draw', from: 0 }); assert.deepEqual([g.hands[0].length, g.hands[1].length], [1, 2]);
g = chars(game(R4, ['']), 0, 'saver'); g.discard = ['sneak-9H']; ok(g, 0, end()); no(g, 1, { type: 'draw', from: 0 }); ok(g, 1, { type: 'draw', from: 'discard' }); assert.equal(g.hands[1][0], 'sneak-9H'); assert.equal(g.hands[1].length, 2);
g = chars(game(R4, ['luck', '']), 0, 'shy'); g.draw.unshift('far-9H'); ok(g, 0, play('luck', 1)); assert.equal(g.phase, 'turn');
g = chars(game(R4, []), 0, 'seer'); g.gear[1] = cards(['traffic']); g.draw.unshift('far-9S', 'far-9H'); ok(g, 0, end()); assert.equal(g.turn, 1);
g = chars(game(R4, ['luck', 'far near'], { hp: [5, 1, 4, 4] }), 0, 0, 'packer'); g.gear[1] = cards(['horn']); ok(g, 0, play('luck', 1)); ok(g, 1, skip); assert.equal(g.hands[2].length, 3); assert.equal(g.hands[0].length, 3);
g = chars(game(R4, []), 0, 'otaku'); g.gear[1] = cards(['cracker']); g.draw.unshift('far-2S'); ok(g, 0, end()); assert.equal(g.hands[1].length, 5);

// 倒數
g = game(R4, ['luck', 'polite']); ok(g, 0, play('luck', 1)); assert.equal(E.window(g), 0); g.timer = true; assert.equal(E.window(g), 15000);
E.expire(g, first); assert.equal(g.hp[1], 3); assert.equal(E.window(g), 0);
g = game(R4, ['luck', 'sneak'], { timer: true }); g.hp[1] = 1; ok(g, 0, play('luck', 1)); E.expire(g, first); assert.equal(g.phase, 'save'); E.expire(g, first); assert.equal(g.hp[1], 1); assert(g.alive[1]);

// 亂送的資料不能弄壞牌局
g = game(R4, ['luck borrow', 'polite']);
for (const m of [null, 1, {}, { type: 'play' }, play('__proto__'), play('luck', '1'), play('luck', -1), play('luck', 1.5), play('borrow', 1, '__proto__'), play('borrow', 1, ['hand']), { type: 'end', discard: 'x' }, { type: 'end', discard: ['luck-2C'] }, yes, { type: 'choose', card: 'x' }, { type: 'draw', from: 1 }]) no(g, 0, m);

// 整局模擬：牌不會憑空增減、看不到不該看的、一定會結束
const N = +process.argv[2] || 300, pct = x => String(Math.round(x / N * 100)).padStart(3) + '%';
for (let n = 4; n <= 7; n++) {
  const wins = { lord: 0, debt: 0, cousin: 0 }, size = E.deck(n).length;
  let turns = 0, longest = 0;
  for (let i = 0; i < N; i++) {
    const g = E.deal(n, random, [], { timer: !!random(2), chars: !!random(2) });
    let steps = 0, rounds = 0;
    while (!E.over(g)) {
      assert(++steps < 5000);
      const seats = E.waiting(g), seat = seats[random(seats.length)], v = E.view(g, seat);
      assert.equal(g.hands.flat().length + g.gear.flat().length + g.draw.length + g.discard.length + (g.look?.length || 0) + (g.ask?.cards?.length || 0), size);
      assert(!('hands' in v) && !('draw' in v));
      v.roles.forEach((r, k) => assert.equal(!!r, k === seat || g.roles[k] === 'lord' || !g.alive[k]));
      assert(v.logged >= v.log.length && g.mark <= g.logged);
      v.log.forEach((e, k) => { const see = g.log[g.log.length - v.log.length + k].see; if (see && !see.includes(seat)) assert(!('card' in e)); });
      g.hp.forEach((h, k) => assert(g.alive[k] ? h > 0 || g.ask?.save === k : h === 0) || assert(h <= g.max[k]));
      if (E.window(g) && !random(8)) { E.expire(g, random); continue; }
      const m = E.bot(v, random);
      if (m.type === 'end') rounds++;
      assert.equal(E.act(g, seat, m, random), null);
    }
    wins[g.winner]++; turns += rounds; longest = Math.max(longest, rounds);
  }
  console.log(`${n} 人局 ${size} 張：金主 ${pct(wins.lord)}、討債集團 ${pct(wins.debt)}、內鬼 ${pct(wins.cousin)}，平均 ${Math.round(turns / N)} 個回合，最長 ${longest}`);
}
console.log(`過年紅包保衛戰規則測試通過（含 4 到 7 人各 ${N} 局模擬）`);
