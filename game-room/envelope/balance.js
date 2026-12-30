// 電腦對戰測平衡。執行：node game-room/envelope/balance.js 人數 局數 [plain]
// 角色強弱：這個角色的勝率，減去同人數、同身份的平均勝率。
const E = require('./rules.js'), random = n => Math.floor(Math.random() * n);
const n = +process.argv[2], N = +process.argv[3], plain = process.argv[4] === 'plain';
if (!plain) E.CHARS.none = {}; // 沒有能力的人，當作比較基準
const side = {}, role = {}, rows = [], len = [];
for (let i = 0; i < N; i++) {
  const g = E.deal(n, random, [], { chars: !plain });
  let turns = 0, steps = 0;
  while (!E.over(g) && ++steps < 20000) { const s = E.waiting(g)[0], m = E.bot(E.view(g, s), random); if (m.type === 'end') turns++; const why = E.act(g, s, m, random); if (why) throw Error(why); }
  len.push(turns); side[g.winner] = (side[g.winner] || 0) + 1;
  const gain = E.gain(g);
  g.roles.forEach((r, k) => { const o = role[r] ||= [0, 0]; o[0] += gain[k]; o[1]++; if (!plain) rows.push([g.chars[k], r, gain[k], +g.alive[k]]); });
}
len.sort((a, b) => a - b);
const out = { n, side, median: len[N >> 1], p95: len[Math.floor(N * .95)], max: len[N - 1], over200: len.filter(x => x > 200).length, char: {} };
for (const c in plain ? {} : E.CHARS) {
  const mine = rows.filter(r => r[0] === c), d = f => { const a = mine.filter(f); return +(100 * a.reduce((t, r) => t + r[2] - role[r[1]][0] / role[r[1]][1], 0) / a.length).toFixed(1); };
  out.char[c] = { all: d(() => 1), lord: d(r => r[1] === 'lord'), other: d(r => r[1] !== 'lord'), alive: Math.round(100 * mine.reduce((t, r) => t + r[3], 0) / mine.length), games: mine.length };
}
console.log(JSON.stringify(out));
