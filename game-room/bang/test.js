// 執行：node game-room/bang/test.js [每種人數的模擬局數]
const assert = require('assert'), B = require('./rules.js');
const random = n => Math.floor(Math.random() * n), first = () => 0;
// 測試用短代號：'bang' 會換成牌庫裡第一張砰！，'bang-2D' 指定牌。
const card = s => (s.includes('-') ? s : `${s}-${B.CARDS[s].cards[0]}`), cards = s => (s ? s.split(' ').map(card) : []);
// 固定牌局：座位 0 是警長且先手。角色沒指定時用沒有被動影響的席德（需要時另外指定）。
const game = (roles, hands, more = {}) => {
  const r = roles.split(' '), n = r.length, chars = r.map((_, i) => more.chars?.[i] || 'sid'), max = r.map((x, i) => B.CHARS[chars[i]].hp + (x === 'sheriff'));
  return Object.assign(B.deal(n, random, [], {}), {
    phase: 'turn', stage: 'play', look: null, ask: null, hits: [], log: [], used: false, roles: r, max, hp: [...max], turn: 0,
    hands: r.map((_, i) => cards(hands[i])), gear: r.map((_, i) => cards(more.gear?.[i])), discard: cards(more.discard), alive: r.map((_, i) => more.alive?.[i] ?? true)
  }, more.hp && { hp: more.hp }, { chars, draw: [...cards(more.draw), ...Array(30).fill('scope-14S')] });
};
const ok = (g, seat, m) => assert.equal(B.act(g, seat, m, first), null);
const no = (g, seat, m) => { const was = JSON.stringify(g); assert(B.act(g, seat, m, first)); assert.equal(JSON.stringify(g), was); };
const play = (c, target, from) => ({ type: 'play', card: card(c), ...(target !== undefined && { target }), ...(from && { from: from === 'hand' ? from : card(from) }) });
const yes = { type: 'answer', play: true }, skip = { type: 'answer', play: false }, end = (...d) => ({ type: 'end', discard: d.map(card) });
const heal = (...c) => ({ type: 'heal', cards: c.map(card) });
const R4 = 'sheriff outlaw outlaw renegade', R5 = 'sheriff deputy outlaw outlaw renegade';
let g;

// 牌庫：80 張，花色和點數符合原版
assert.equal(B.DECK.length, 80); assert.equal(B.KINDS.filter(k => !B.CARDS[k].gear).reduce((n, k) => n + B.CARDS[k].cards.length, 0), 63);
assert.equal(Object.keys(B.CHARS).length, 16);

// 發牌：警長多 1 點生命並先手，起始手牌等於生命
for (let n = 4; n <= 7; n++) for (let k = 0; k < 50; k++) {
  g = B.deal(n, random, [], { timer: true });
  const s = g.turn; assert.equal(g.roles[s], 'sheriff'); assert.equal(g.max[s], B.CHARS[g.chars[s]].hp + 1); assert.equal(new Set(g.chars).size, n);
  g.hands.forEach((h, i) => { if (i !== s) assert.equal(h.length, g.max[i]); });
}
assert.deepEqual(B.options({ seats: 99, timer: 'x' }, 0), { seats: 7, timer: false }); assert.deepEqual(B.options(undefined, 5), { seats: 5, timer: false });

// 距離：野馬、瞄準鏡和對應角色可疊加，最小 1；武器不改距離
g = game('sheriff outlaw outlaw outlaw deputy renegade', [], { gear: { 0: 'scope', 3: 'mustang' }, chars: { 3: 'paul' } });
assert.equal(B.distance(g, 0, 3), 4); assert.equal(B.distance(g, 3, 0), 3); assert.equal(B.distance(g, 0, 1), 1); assert.equal(B.distance(g, 1, 3), 4);
g.alive[1] = false; assert.equal(B.distance(g, 0, 2), 1);
g = game(R4, [], { chars: ['rose'], gear: ['scope'] }); assert.equal(B.distance(g, 0, 2), 1);

// 砰！：射程、每回合一張、失手、連發槍、比利小子
g = game(R4, ['bang bang-2D schofield', 'missed']);
no(g, 1, play('bang', 0)); no(g, 0, play('bang', 2)); no(g, 0, play('bang', 0)); no(g, 0, play('bang'));
ok(g, 0, play('schofield')); assert(B.targets(B.view(g, 0), card('bang')).includes(2));
ok(g, 0, play('bang', 1)); assert.deepEqual(B.waiting(g), [1]); no(g, 0, end()); no(g, 2, yes); no(g, 1, { type: 'answer', play: 1 });
ok(g, 1, yes); assert.equal(g.hp[1], 4); no(g, 0, play('bang-2D', 1));
ok(g, 0, end()); assert.equal(g.turn, 1); assert.equal(g.hands[1].length, 2);
g = game(R4, ['bang bang-2D volcanic']); ok(g, 0, play('bang', 1)); ok(g, 1, skip); no(g, 0, play('bang-2D', 1)); ok(g, 0, play('volcanic')); ok(g, 0, play('bang-2D', 1)); ok(g, 1, skip); assert.equal(g.hp[1], 2);
g = game(R4, ['bang bang-2D'], { chars: ['willy'] }); ok(g, 0, play('bang', 1)); ok(g, 1, skip); ok(g, 0, play('bang-2D', 1));
// 換武器，舊的棄掉；同名裝備不能重複
g = game(R4, ['schofield winchester mustang mustang-9H']); ok(g, 0, play('schofield')); ok(g, 0, play('winchester')); assert.deepEqual(g.gear[0], [card('winchester')]); assert.deepEqual(g.discard, [card('schofield')]);
ok(g, 0, play('mustang')); no(g, 0, play('mustang-9H'));

// 啤酒桶、喬多內、史萊布
g = game(R4, ['bang'], { gear: ['', 'barrel'], draw: 'beer' }); ok(g, 0, play('bang', 1)); assert.equal(g.phase, 'turn'); assert.equal(g.hp[1], 4); assert(g.discard.includes(card('beer')));
g = game(R4, ['bang'], { gear: ['', 'barrel'], draw: 'missed', chars: ['sid', 'jourdonnais'] }); g.draw[1] = card('beer'); ok(g, 0, play('bang', 1)); assert.equal(g.phase, 'turn'); assert.equal(g.log.filter(e => e.t === 'judge').length, 2);
g = game(R4, ['bang'], { gear: ['', 'barrel'] }); ok(g, 0, play('bang', 1)); ok(g, 1, skip); assert.equal(g.hp[1], 3);
g = game(R4, ['bang gatling', 'missed', '', 'missed-3S missed-4S'], { chars: ['slab'] }); ok(g, 0, play('bang', 1)); no(g, 1, yes); ok(g, 1, skip); assert.equal(g.hp[1], 3);
ok(g, 0, play('gatling')); ok(g, 1, yes); ok(g, 2, skip); ok(g, 3, yes); assert.equal(g.hands[3].length, 1); // 格林機關槍只要 1 張
g = game(R4, ['bang', '', '', 'missed-3S missed-4S'], { chars: ['slab'] }); ok(g, 0, play('bang', 3)); ok(g, 3, yes); assert.equal(g.hands[3].length, 0);
g = game(R4, ['bang', 'missed'], { chars: ['slab'], gear: ['', 'barrel'], draw: 'beer' }); ok(g, 0, play('bang', 1)); assert.equal(g.phase, 'react'); ok(g, 1, yes); assert.equal(g.hp[1], 4); // 酒桶抵 1 張

// 賈奈特：互換，仍受每回合一張限制；決鬥、印地安人也能換
g = game(R4, ['missed bang', 'bang-2D missed-3S'], { chars: ['janet', 'janet'] }); ok(g, 0, play('missed', 1)); ok(g, 1, { ...yes, first: 'bang' }); assert.deepEqual(g.hands[1], ['missed-3S']); no(g, 0, play('bang', 1));
g = game(R4, ['indians', 'missed'], { chars: ['sid', 'janet'] }); ok(g, 0, play('indians')); ok(g, 1, yes); ok(g, 2, skip); ok(g, 3, skip); assert.deepEqual(g.hp, [5, 4, 3, 3]);
g = game(R4, ['indians', 'missed', '', ''], { gear: ['', 'barrel'] }); ok(g, 0, play('indians')); no(g, 1, yes); // 酒桶和失手擋不了印地安人

// 決鬥：對方先出；發起人輸掉沒有人負責
g = game(R4, ['duel bang', 'bang-2D', '', '']); ok(g, 0, play('duel', 1)); assert.deepEqual(B.waiting(g), [1]); no(g, 0, yes); ok(g, 1, yes); ok(g, 0, yes); no(g, 1, yes); ok(g, 1, skip); assert.equal(g.hp[1], 3); assert.equal(g.used, false);
g = game(R4, ['', 'duel', 'bang'], { hp: [5, 1, 4, 4] }); g.turn = 1; ok(g, 1, play('duel', 2)); ok(g, 2, yes); ok(g, 1, skip); assert(!g.alive[1]); assert.equal(g.turn, 2); assert.equal(g.hands[2].length, 2); // 只有自己抽牌，沒有獎勵
g = game(R4, ['bang', 'duel'], { chars: ['sid', 'gringo'] }); g.turn = 1; ok(g, 1, play('duel', 0)); ok(g, 0, yes); ok(g, 1, skip); assert.equal(g.hands[1].length, 0);

// 啤酒、酒館、驛馬車、威爾斯
g = game(R4, ['beer beer-7H saloon coach wells'], { hp: [3, 2, 4, 1] }); ok(g, 0, play('beer')); assert.equal(g.hp[0], 4); ok(g, 0, play('saloon')); assert.deepEqual(g.hp, [5, 3, 4, 2]);
assert(B.useless(B.view(g, 0), 'beer-7H')); ok(g, 0, play('beer-7H')); assert.equal(g.hp[0], 5); ok(g, 0, play('coach')); assert.equal(g.hands[0].length, 3); ok(g, 0, play('wells')); assert.equal(g.hands[0].length, 5);
g = game(R4, ['beer saloon'], { hp: [2, 1, 0, 0], alive: [true, true, false, false] }); ok(g, 0, play('beer')); assert.equal(g.hp[0], 2); ok(g, 0, play('saloon')); assert.deepEqual(g.hp, [3, 2, 0, 0]);

// 驚慌、凱特：距離、手牌隨機、面前的牌
g = game(R4, ['panic panic-12H cat', 'missed'], { gear: ['winchester', '', 'mustang dynamite'] });
no(g, 0, play('panic', 2, 'mustang')); no(g, 0, play('panic', 3, 'hand')); no(g, 0, play('panic', 1, 'mustang')); no(g, 0, play('panic', 1)); no(g, 0, play('cat', 0, 'winchester'));
ok(g, 0, play('panic', 1, 'hand')); assert(g.hands[0].includes(card('missed'))); assert(B.view(g, 1).log.at(-1).card); assert(!B.view(g, 2).log.at(-1).card);
ok(g, 0, play('cat', 2, 'dynamite')); assert.deepEqual(g.gear[2], [card('mustang')]);

// 雜貨店：從出牌的人開始依序挑，最後一張自動拿
g = game(R4, ['store'], { draw: 'bang beer jail missed' }); ok(g, 0, play('store')); assert.deepEqual(B.waiting(g), [0]); no(g, 1, { type: 'choose', card: card('bang') }); no(g, 0, { type: 'choose', card: card('duel') });
ok(g, 0, { type: 'choose', card: card('beer') }); ok(g, 1, { type: 'choose', card: card('bang') }); ok(g, 2, { type: 'choose', card: card('jail') }); assert.deepEqual(g.hands[3], cards('missed')); assert.equal(g.phase, 'turn');

// 監獄：不能關警長，紅心才能出來
g = game(R4, ['', 'jail jail-11S'], { draw: 'bang' }); g.turn = 1; no(g, 1, play('jail', 0)); ok(g, 1, play('jail', 2)); no(g, 1, play('jail-11S', 2)); ok(g, 1, end()); assert.equal(g.turn, 3); assert.deepEqual(g.gear[2], []); assert.equal(g.hands[2].length, 0);
g = game(R4, ['jail'], { draw: 'beer' }); ok(g, 0, play('jail', 1)); ok(g, 0, end()); assert.equal(g.turn, 1); assert.equal(g.hands[1].length, 2);
// 炸藥：傳給下一位；黑桃 2 到 9 爆炸；先判定炸藥再判定監獄；沒有人領獎
g = game(R4, [''], { gear: ['', 'dynamite jail'], draw: 'beer beer' }); ok(g, 0, end()); assert.deepEqual(g.gear[2], [card('dynamite')]); assert.equal(g.turn, 1); assert.deepEqual(g.log.filter(e => e.t === 'judge').map(e => e.why), ['dynamite', 'jail']);
g = game(R4, [''], { gear: ['', 'dynamite'], draw: 'missed' }); ok(g, 0, end()); assert.equal(g.hp[1], 1); assert.equal(g.turn, 1); assert.equal(g.hands[1].length, 2); assert(g.discard.includes(card('dynamite')));
g = game(R4, [''], { gear: ['', 'dynamite'], draw: 'missed', hp: [5, 2, 4, 4] }); ok(g, 0, end()); assert(!g.alive[1]); assert.equal(g.turn, 2); assert.equal(g.hands[0].length, 0);
g = game(R4, ['', 'beer beer-7H'], { gear: ['', 'dynamite jail'], draw: 'missed scope scope scope beer', hp: [5, 2, 4, 4], chars: ['sid', 'bart'] }); ok(g, 0, end()); assert.equal(g.phase, 'save'); assert.equal(B.view(g, 1).short, 2); ok(g, 1, yes); assert.equal(g.phase, 'save'); ok(g, 1, yes); assert.equal(g.hp[1], 1); assert.equal(g.hands[1].length, 5); assert.equal(g.turn, 1); // 兩張啤酒救回，巴特抽 3，出獄再抽 2
g = game(R4, ['', 'beer'], { gear: ['', 'dynamite'], draw: 'missed', hp: [5, 2, 4, 4], chars: ['sid', 'bart'] }); ok(g, 0, end()); assert(!g.alive[1]); // 一張不夠就直接出局
g = game(R4, [''], { gear: ['', 'dynamite'], draw: 'missed beer', chars: ['sid', 'lucky'] }); ok(g, 0, end()); assert.equal(g.hp[1], 4); assert.deepEqual(g.gear[2], [card('dynamite')]);

// 出局：獎勵、誤殺副警長、禿鷹山姆
g = game(R4, ['bang', 'missed']); g.hp[1] = 1; assert.equal(B.view(g, 2).roles[1], null); ok(g, 0, play('bang', 1)); ok(g, 1, skip); assert(!g.alive[1]); assert.equal(g.hands[0].length, 3); assert.equal(B.view(g, 2).roles[1], 'outlaw'); no(g, 1, end()); ok(g, 0, end()); assert.equal(g.turn, 2);
g = game(R5, ['bang bang-2D barrel']); ok(g, 0, play('barrel')); g.hp[1] = 1; ok(g, 0, play('bang', 1)); ok(g, 1, skip); assert.deepEqual([g.hands[0], g.gear[0]], [[], []]);
g = game(R4, ['bang', 'missed'], { gear: ['', 'barrel jail'], chars: { 3: 'sam' }, draw: 'bang' }); g.hp[1] = 1; ok(g, 0, play('bang', 1)); ok(g, 1, skip); assert.deepEqual(g.hands[3].sort(), cards('missed barrel jail').sort());
g = game(R5, ['bang', 'missed'], { chars: ['sam'] }); g.hp[1] = 1; ok(g, 0, play('bang', 1)); ok(g, 1, skip); assert.equal(g.hands[0].length, 0);
// 剩 2 人時啤酒不能保命，席德的能力可以
g = game(R4, ['bang', 'beer'], { hp: [1, 1, 0, 0], alive: [true, true, false, false], chars: ['bart', 'bart'] }); g.roles[1] = 'renegade'; ok(g, 0, play('bang', 1)); ok(g, 1, skip); assert.equal(g.winner, 'law');
g = game(R4, ['bang', 'missed-2S scope'], { hp: [1, 1, 0, 0], alive: [true, true, false, false] }); ok(g, 0, play('bang', 1)); ok(g, 1, skip); assert.equal(g.phase, 'save'); no(g, 1, yes); no(g, 1, heal('missed')); ok(g, 1, heal('missed', 'scope')); assert.equal(g.hp[1], 1); assert.equal(g.phase, 'turn');
// 格林機關槍一次倒兩人，中間有人保命
g = game(R5, ['gatling', '', 'beer', '', ''], { hp: [5, 4, 1, 1, 4] }); ok(g, 0, play('gatling')); const at = g.step; for (const i of [4, 3, 2]) ok(g, i, skip); assert.equal(g.step, at); ok(g, 1, skip);
assert.equal(g.ask.save, 2); ok(g, 2, yes); assert.deepEqual(g.hp, [5, 3, 1, 0, 3]); assert.equal(g.phase, 'turn');

// 勝負
const finish = (roles, alive, by, to) => { const g = game(roles, [], { alive, chars: roles.split(' ').map(() => 'willy') }); g.turn = by; g.hands[by] = cards('bang'); g.hp[to] = 1; ok(g, by, play('bang', to)); ok(g, to, skip); return g; };
g = finish(R4, [true, false, false, true], 3, 0); assert.equal(g.winner, 'renegade'); assert.deepEqual(B.gain(g), [0, 0, 0, 1]);
g = finish(R4, [true, true, false, true], 3, 0); assert.equal(g.winner, 'outlaw'); assert.deepEqual(B.gain(g), [0, 1, 1, 0]);
g = finish(R5, [true, false, false, false, true], 0, 4); assert.equal(g.winner, 'law'); assert.deepEqual(B.gain(g), [1, 1, 0, 0, 0]);
g = finish(R5, [true, true, false, false, true], 4, 0); assert.equal(g.winner, 'outlaw'); // 副警長和叛徒活著也算歹徒贏
assert(B.over(g)); no(g, 1, end()); assert(B.view(g, 2).roles.every(Boolean));

// 抽牌能力
const begin = (c, more = {}) => { const g = game(R4, more.hands || [], { ...more, chars: ['sid', c, 'willy', 'willy'] }); ok(g, 0, end()); return g; };
g = begin('jack', { draw: 'bang beer' }); assert.equal(g.hands[1].length, 3); g = begin('jack', { draw: 'beer bang' }); assert.equal(g.hands[1].length, 2);
g = begin('kit', { draw: 'bang beer jail' }); assert.equal(g.phase, 'look'); assert.equal(B.view(g, 0).look, null); no(g, 1, end()); no(g, 1, { type: 'keep', back: card('duel') }); ok(g, 1, { type: 'keep', back: card('beer') }); assert.deepEqual(g.hands[1], cards('bang jail')); assert.equal(g.draw[0], card('beer'));
g = begin('jesse', { hands: ['bang'] }); assert.equal(g.phase, 'draw'); no(g, 1, { type: 'draw', from: 2 }); no(g, 1, { type: 'draw', from: 'discard' }); no(g, 1, { type: 'draw', from: '0' }); ok(g, 1, { type: 'draw', from: 0 }); assert.equal(g.hands[0].length, 0); assert.equal(g.hands[1].length, 2);
g = begin('jesse'); assert.equal(g.phase, 'turn');
g = begin('pedro', { discard: 'duel wells' }); no(g, 1, { type: 'draw', from: 0 }); ok(g, 1, { type: 'draw', from: 'discard' }); assert.equal(g.hands[1][0], card('wells')); assert.equal(g.hands[1].length, 2);
// 受傷能力
g = game(R4, ['bang mustang', ''], { chars: ['sid', 'gringo'] }); ok(g, 0, play('bang', 1)); ok(g, 1, skip); assert.deepEqual(g.hands[1], cards('mustang')); assert.equal(g.hands[0].length, 0);
g = game(R4, ['bang', 'beer missed-3S'], { chars: ['sid', 'bart'], hp: [5, 1, 4, 4] }); ok(g, 0, play('bang', 1)); ok(g, 1, skip); ok(g, 1, yes); assert.equal(g.hp[1], 1); assert.equal(g.hands[1].length, 2);
// 席德：隨時可用，不影響別人正在回應的局面
g = game(R4, ['bang', '', 'scope missed'], { hp: [5, 4, 2, 4] }); ok(g, 0, play('bang', 1)); const was = g.step; ok(g, 2, heal('scope', 'missed')); assert.equal(g.hp[2], 3); assert.equal(g.step, was); assert.equal(g.phase, 'react'); no(g, 1, heal('scope', 'missed'));
// 蘇西：打完最後一張等結算完才抽，決鬥等結束
g = game(R4, ['bang'], { chars: ['suzy'] }); ok(g, 0, play('bang', 1)); assert.equal(g.hands[0].length, 0); ok(g, 1, skip); assert.equal(g.hands[0].length, 1);
g = game(R4, ['coach'], { chars: ['suzy'] }); ok(g, 0, play('coach')); assert.equal(g.hands[0].length, 2);
g = game(R4, ['bang', 'missed'], { chars: ['sid', 'suzy'] }); ok(g, 0, play('bang', 1)); ok(g, 1, yes); assert.equal(g.hands[1].length, 1);
g = game(R4, ['duel bang', 'bang-2D'], { chars: ['sid', 'suzy'] }); ok(g, 0, play('duel', 1)); ok(g, 1, yes); assert.equal(g.hands[1].length, 0); ok(g, 0, yes); ok(g, 1, skip); assert.equal(g.hands[1].length, 1);

// 棄牌與牌庫重洗
g = game(R4, ['bang bang-2D missed']); g.hp[0] = 2; no(g, 0, end()); no(g, 0, end('beer')); no(g, 0, end('bang', 'missed')); ok(g, 0, end('bang'));
g = game(R4, ['']); g.draw = cards('scope'); g.discard = cards('bang beer'); ok(g, 0, end()); assert.equal(g.hands[1].length, 2); assert.equal(g.draw.length, 1); assert.equal(g.discard.length, 0);

// 倒數
g = game(R4, ['bang', 'missed']); ok(g, 0, play('bang', 1)); assert.equal(B.window(g), 0); g.timer = true; assert.equal(B.window(g), 15000); B.expire(g, first); assert.equal(g.hp[1], 3); assert.equal(B.window(g), 0);
g = game(R4, ['bang', 'beer'], { hp: [5, 1, 4, 4] }); ok(g, 0, play('bang', 1)); B.expire(g, first); assert.equal(g.phase, 'save'); B.expire(g, first); assert.equal(g.hp[1], 1);

// 亂送的資料不能弄壞牌局
g = game(R4, ['bang panic', 'missed']);
for (const m of [null, 1, {}, { type: 'play' }, { type: 'play', card: '__proto__' }, { type: 'play', card: ['bang'] }, play('bang', '1'), play('bang', -1), play('bang', 1.5), { ...play('panic', 1), from: '__proto__' }, { ...play('panic', 1), from: ['hand'] }, { type: 'end', discard: 'x' }, { type: 'end', discard: cards('bang') }, yes, { type: 'heal', cards: cards('bang bang') }, { type: 'draw', from: 'deck' }, { type: 'choose', card: 'x' }, { type: 'answer', play: true, first: 'x' }]) no(g, 0, m);

// 整局模擬：80 張牌一張不多一張不少、看不到不該看的、一定會結束
const N = +process.argv[2] || 300, pct = x => String(Math.round(x / N * 100)).padStart(3) + '%', sorted = a => [...a].sort().join(), full = sorted(B.DECK);
for (let n = 4; n <= 7; n++) {
  const wins = { law: 0, outlaw: 0, renegade: 0 };
  let turns = 0, longest = 0;
  for (let i = 0; i < N; i++) {
    let g = B.deal(n, random, [], { timer: !!random(2) }), steps = 0, rounds = 0;
    while (!B.over(g)) {
      assert(++steps < 5000);
      const seats = B.waiting(g), seat = seats[random(seats.length)], v = B.view(g, seat);
      assert.equal(sorted([...g.hands.flat(), ...g.gear.flat(), ...g.draw, ...g.discard, ...(g.look || []), ...(g.phase === 'store' ? g.ask.cards : [])]), full);
      assert(seats.length && seats.every(s => g.alive[s])); assert(!('hands' in v) && !('draw' in v));
      v.roles.forEach((r, k) => assert.equal(!!r, k === seat || g.roles[k] === 'sheriff' || !g.alive[k]));
      assert(v.logged >= v.log.length && g.mark <= g.logged);
      v.log.forEach((e, k) => { const { see } = g.log[g.log.length - v.log.length + k]; if (see && !see.includes(seat)) assert(!('card' in e)); });
      g.hp.forEach((h, k) => { assert(g.alive[k] ? h > 0 || g.phase === 'save' : h === 0); assert(h <= g.max[k]); });
      g.gear.forEach(a => { const k = a.map(B.kind); assert.equal(new Set(k).size, k.length); assert(k.filter(x => B.CARDS[x].range).length <= 1); });
      if (!random(20)) g = JSON.parse(JSON.stringify(g)); // 房主重新整理後接回
      if (B.window(g) && !random(8)) { B.expire(g, random); continue; }
      const m = B.bot(v, random);
      if (m.type === 'end') rounds++;
      assert.equal(B.act(g, seat, m, random), null);
    }
    wins[g.winner]++; turns += rounds; longest = Math.max(longest, rounds);
  }
  console.log(`${n} 人局：警長陣營 ${pct(wins.law)}、歹徒 ${pct(wins.outlaw)}、叛徒 ${pct(wins.renegade)}，平均 ${Math.round(turns / N)} 個回合，最長 ${longest}`);
}
console.log(`BANG! 規則測試通過（含 4 到 7 人各 ${N} 局模擬）`);
