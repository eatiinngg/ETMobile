// node game-room/quest/test.js：檢查劇情連結，並讓 1 到 4 人各跑很多次整篇冒險。
require('./story.js'); require('./rules.js');
const assert = require('assert'), Q = globalThis.Games.quest, { SCENES, first } = globalThis.QuestStory;
let seed = 7; const random = n => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return Math.floor(seed / 0x80000000 * n); };
// 劇情：每個去處都存在、每個場景都走得到、線索都拿得到、每個場景至少有一個不需要線索的選項
const sets = new Set(['edge']), reach = new Set([first]), todo = [first];
for (const s of Object.values(SCENES)) [s.win, ...(s.opts || []).flatMap(o => [o.ok, o.no])].forEach(r => r?.set && sets.add(r.set));
while (todo.length) {
  const s = SCENES[todo.pop()]; assert(s.title && s.text && s.art);
  if (s.end) continue;
  if (!s.fight) assert(s.opts.some(o => !o.need), s.title);
  for (const o of s.opts || []) { assert(o.ok && !o.dc === !o.no, o.t); if (o.need) assert(sets.has(o.need), o.need); }
  for (const r of s.fight ? [s.win] : s.opts.flatMap(o => [o.ok, o.no].filter(Boolean))) { assert(SCENES[r.to], r.to); if (!reach.has(r.to)) { reach.add(r.to); todo.push(r.to); } }
}
assert.equal(reach.size, Object.keys(SCENES).length);
const total = {}, ROLES = Object.keys(Q.ROLES);
for (let n = 1; n <= 4; n++) {
  const c = total[n] = { runs: 600, retry: 0, clean: 0, fights: 0, rounds: 0, scenes: 0, biggest: 0, ends: {}, lost: {} };
  for (let k = 0; k < c.runs; k++) {
    const names = ['甲', '乙', '丙', '丁'].slice(0, n).map(name => ({ name })); let g = Q.deal(n, random, names), guard = 0, scene = null;
    for (let i = 0; i < n; i++) assert.equal(Q.act(g, i, { type: 'role', role: ROLES[(i + k) % 4] }, random), null);
    while (!Q.over(g)) {
      assert(guard++ < 1500, 'stuck ' + g.phase + g.scene);
      c.biggest = Math.max(c.biggest, Buffer.byteLength(JSON.stringify(Q.view(g, 0))));
      if (g.scene !== scene) { scene = g.scene; c.scenes++; if (SCENES[scene].fight) c.fights++; }
      // 亂按不能改到牌局
      if (guard % 9 === 0) { const before = JSON.stringify(g); for (const m of [null, {}, { type: 'attack', t: 99 }, { type: '__proto__' }, { type: 'propose', i: -1 }, { type: 'pill', t: 'x' }]) if (Q.act(g, 0, m, random)) assert.equal(JSON.stringify(g), before); }
      if (k % 5 === 0 && guard % 23 === 0) { const back = Q.load(Q.view(g, 0), n, random, [...names].reverse()); assert(back && back.phase !== 'pick' && back.scene === g.scene, 'load'); if (back.phase !== 'done') g = back; }
      if (g.phase === 'defeat') { c.retry++; c.lost[g.scene] = (c.lost[g.scene] || 0) + 1; assert.equal(Q.act(g, 0, { type: 'retry' }, random), null); continue; }
      if (g.phase === 'scene' && !g.ask && !SCENES[g.scene].end) {
        const by = random(n), hurt = [...Array(n).keys()].find(i => Q.hero(g, i).hp <= Q.hero(g, i).max * 0.5);
        if (g.pills && hurt !== undefined) { assert.equal(Q.act(g, by, { type: 'pill', t: hurt }, random), null); continue; }
        const list = SCENES[g.scene].opts.flatMap((o, i) => (Q.usable(g, o) ? [i] : [])), h = Q.hero(g, by);
        assert.equal(Q.act(g, by, { type: 'propose', i: list[random(list.length)], luck: h.luck > 0 && random(2) === 0 }, random), null); continue;
      }
      const w = Q.waiting(g); assert(w.length, 'nobody ' + g.phase); const seat = w[random(w.length)];
      if (g.phase === 'fight' && g.acted.length === 0) c.rounds++;
      assert.equal(Q.act(g, seat, Q.bot(Q.view(g, seat), random, seat), random), null);
      Object.values(g.heroes).forEach(h => assert(h.hp >= 0 && h.hp <= h.max && h.luck >= 0 && h.power >= 0)); assert(g.pills >= 0);
    }
    if (!g.retry) c.clean++; const e = SCENES[g.scene].end; c.ends[e] = (c.ends[e] || 0) + 1;
  }
  console.log(n + ' 人', JSON.stringify({ ...c, retry: +(c.retry / c.runs).toFixed(2), clean: +(c.clean / c.runs).toFixed(2), roundsPerFight: +(c.rounds / c.fights).toFixed(1), fights: +(c.fights / c.runs).toFixed(1), scenes: +(c.scenes / c.runs).toFixed(1) }));
}
// 換人續玩：兩人存檔，一人或三人讀
let g = Q.deal(2, random, [{ name: 'A' }, { name: 'B' }]); Q.act(g, 0, { type: 'role', role: 'body' }, random); Q.act(g, 1, { type: 'role', role: 'pill' }, random);
let b = Q.load(g, 1, random, [{ name: 'B' }]); assert.equal(Q.hero(b, 0).role, 'pill'); assert.equal(b.phase, 'scene');
b = Q.load(g, 3, random, [{ name: 'B' }, { name: 'C' }, { name: 'X', bot: true }]); assert.equal(b.phase, 'pick'); assert.equal(Q.act(b, 1, { type: 'role', role: 'mage' }, random), null); assert.equal(b.phase, 'scene'); assert.equal(Q.hero(b, 2).role, 'body');
assert.equal(Q.load({ story: 'x' }, 1, random), null);
console.log('ok');
