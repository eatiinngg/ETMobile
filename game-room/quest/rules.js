// 修仙冒險的規則：1 到 4 人合作，遊戲自動當主持人。
// 判定參考 System Reference Document 5.2.1（CC BY 4.0）的 d20 規則，做了大量簡化，職業、怪物、劇情都是原創。
// 流程 g.phase：pick 選角色、scene 看劇情選行動、result 看結果、fight 戰鬥、defeat 全滅、done 結束。
(function (root) {
  const STORY = root.QuestStory, { SCENES } = STORY, own = Object.hasOwn;
  const ABILITY = { str: '體魄', dex: '身法', int: '悟性', wis: '神識', cha: '心性' };
  const ROLES = {
    body: { name: '體修', main: 'str', mods: { str: 3, dex: 1, int: 0, wis: 1, cha: 1 }, hp: 14, ac: 15, hit: '重拳', dice: [8], plus: 3, power: '連環拳', about: '最耐打。連環拳一次打兩下。' },
    sword: { name: '劍修', main: 'dex', mods: { str: 1, dex: 3, int: 1, wis: 1, cha: 0 }, hp: 11, ac: 14, hit: '飛劍', dice: [6], plus: 3, power: '御劍突襲', about: '打已經受傷的敵人多一顆骰。御劍突襲更準更痛。' },
    mage: { name: '法修', main: 'int', mods: { str: 0, dex: 1, int: 3, wis: 1, cha: 1 }, hp: 9, ac: 13, hit: '火彈術', dice: [10], plus: 1, power: '烈焰符', about: '身體弱。烈焰符一次燒到所有敵人。' },
    pill: { name: '丹修', main: 'wis', mods: { str: 1, dex: 0, int: 1, wis: 3, cha: 3 }, hp: 11, ac: 14, hit: '藤鞭', dice: [8], plus: 1, power: '回春術', about: '會說話也會療傷。回春術能救起倒下的隊友。' }
  };
  const FOES = {
    goblin: { name: '哥布林', hp: 7, ac: 12, hit: 4, dmg: 3, dex: 2 },
    wolf: { name: '巨狼', hp: 12, ac: 12, hit: 4, dmg: 5, dex: 2 },
    bones: { name: '骷髏衛兵', hp: 13, ac: 12, hit: 4, dmg: 5, dex: 0 },
    mimic: { name: '寶箱怪', hp: 16, more: 13, ac: 11, hit: 4, dmg: 5, dex: 0, twice: true },
    eater: { name: '食名者', hp: 24, more: 16, ac: 13, hit: 5, dmg: 6, dex: 1, twice: true }
  };
  const LUCK = 2, POWER_DC = 13, KEEP_ROLLS = 8;
  const isSeat = (g, t) => Number.isInteger(t) && t >= 0 && t < g.n;
  const hero = (g, seat) => { const r = Object.keys(g.heroes).find(k => g.heroes[k].seat === seat); return r ? g.heroes[r] : null; };
  const seats = g => Array.from({ length: g.n }, (_, i) => i);
  const party = g => seats(g).map(i => hero(g, i)).filter(Boolean);
  // 一個人玩時生命和絕招多一點，不然沒有隊友能救。
  const charges = g => g.level + (g.n === 1 ? 1 : 0);
  const maxHp = (g, role) => ROLES[role].hp + (g.level - 1) * 7 + (g.n === 1 ? 6 : 0);
  const prof = g => 1 + g.level;
  const scene = g => SCENES[g.scene];
  const alive = g => g.foes.flatMap((f, i) => (f.hp > 0 ? [i] : []));
  const usable = (g, o) => !o.need || g.flags.includes(o.need);
  const optMod = (g, seat, a) => { const r = ROLES[hero(g, seat).role]; return r.mods[a] + (r.main === a ? prof(g) - 1 : 0); };

  function newHero(g, role, seat, who) { const hp = maxHp(g, role); return { role, seat, who, hp, max: hp, power: charges(g), luck: LUCK, down: 0 }; }
  const info = (players, i) => players?.[i] || {};
  function deal(n, random, players = []) {
    return { id: Date.now().toString(36) + random(1e6).toString(36), story: STORY.id, step: 0, n, phase: 'pick', scene: STORY.first, level: 1, heroes: {}, flags: [], pills: 2, log: [], rolls: [], rid: 0, retry: 0,
      names: seats({ n }).map(i => String(info(players, i).name || '')), bots: seats({ n }).map(i => !!info(players, i).bot), ask: null, result: null, ready: [], foes: [], acted: [], guard: [], check: null };
  }
  // 讀檔。人數和座位都可以跟上次不同：先照名字把角色還給原本的人，剩下的人再自己選。
  function load(saved, n, random, players = []) {
    const g = deal(n, random, players), s = JSON.parse(JSON.stringify(saved));
    if (s.story !== STORY.id || !own(SCENES, s.scene) || !s.heroes) return null;
    for (const k of ['id', 'scene', 'level', 'flags', 'pills', 'log', 'retry', 'check', 'result', 'rid']) if (k in s) g[k] = s[k];
    g.resume = s.phase === 'pick' ? 'scene' : s.phase === 'done' ? 'result' : s.phase;
    for (const role of Object.keys(ROLES)) { const h = s.heroes[role]; if (h) { const max = maxHp(g, role); g.heroes[role] = { ...h, role, seat: null, max, hp: Math.min(h.hp, max) }; } }
    for (const i of seats(g)) { const h = Object.values(g.heroes).find(x => x.seat === null && x.who === g.names[i]); if (h && !g.bots[i]) h.seat = i; }
    g.step = (s.step || 0) + 1;
    begin(g, random);
    return g;
  }
  // 真人都選好後，電腦玩家拿剩下的角色，然後開始或接回原本的場景。
  function begin(g, random) {
    if (seats(g).some(i => !g.bots[i] && !hero(g, i))) return;
    const free = () => Object.keys(ROLES).filter(r => !g.heroes[r]).concat(Object.keys(g.heroes).filter(r => g.heroes[r].seat === null));
    for (const i of seats(g)) if (!hero(g, i)) take(g, free().sort((a, b) => !!g.heroes[b] - !!g.heroes[a])[0], i);
    const back = g.resume; delete g.resume;
    if (scene(g).fight && (back === 'fight' || back === 'defeat')) { if (g.check) restore(g); return startFight(g, random); }
    g.phase = back === 'result' && g.result ? 'result' : 'scene'; g.ready = [];
  }
  function take(g, role, seat) {
    if (g.heroes[role]) Object.assign(g.heroes[role], { seat, who: g.names[seat] });
    else g.heroes[role] = newHero(g, role, seat, g.names[seat]);
  }

  const d = (random, s) => random(s) + 1;
  // 每次擲骰留一筆，畫面照順序播放。dice：[面數, 點數, 顏色代號]
  function note(g, r) { g.rolls.push({ id: ++g.rid, ...r }); if (g.rolls.length > KEEP_ROLLS) g.rolls.shift(); return r; }
  const heal = (h, n) => { h.hp = Math.min(h.max, Math.max(0, h.hp) + n); h.down = 0; };

  function moveTo(g, id, random) {
    g.scene = id; g.ask = null; g.result = null; g.ready = [];
    if (scene(g).fight) startFight(g, random, true); else g.phase = 'scene';
  }
  function outcome(g, res, extra, random, seat) {
    if (res.set && !g.flags.includes(res.set)) g.flags.push(res.set);
    if (res.pill) g.pills += res.pill;
    // 劇情裡的傷不會讓人倒下。
    if (res.hurt) { const h = hero(g, seat); h.hp = Math.max(1, h.hp - res.hurt); }
    if (res.hurtAll) party(g).forEach(h => { h.hp = Math.max(1, h.hp - res.hurtAll); });
    if (res.spend) party(g).forEach(h => { h.luck = Math.max(0, h.luck - 1); });
    if (res.rest) { g.level = 2; Object.values(g.heroes).forEach(h => { h.max = maxHp(g, h.role); h.hp = h.max; h.power = charges(g); h.luck = LUCK; h.down = 0; }); }
    g.result = extra; g.phase = 'result'; g.ready = []; g.ask = null;
    g.log.push([extra.s, extra.c, extra.ok ? 1 : 0, extra.by]);
  }
  const resultOf = r => { const s = SCENES[r.s]; return r.c < 0 ? s.win : s.opts[r.c][r.ok ? 'ok' : 'no']; };

  // 所有人都回應後，執行提議的行動。
  function resolve(g, random) {
    const { by, i, luck } = g.ask, o = scene(g).opts[i], who = hero(g, by).who;
    let ok = true;
    if (o.dc && o.group) {
      const each = seats(g).map(s => { const v = d(random, 20), m = optMod(g, s, o.a); return { s, v, m, ok: v + m >= o.dc }; });
      ok = each.filter(x => x.ok).length * 2 >= g.n;
      note(g, { k: 'group', a: o.a, dc: o.dc, ok, each, dice: each.map(x => [20, x.v, x.s]) });
    } else if (o.dc) {
      const v = [d(random, 20)]; if (luck.length) { v.push(d(random, 20)); hero(g, luck[0]).luck--; }
      const m = optMod(g, by, o.a), best = Math.max(...v); ok = best + m >= o.dc;
      note(g, { k: 'check', seat: by, a: o.a, dc: o.dc, m, best, ok, v, dice: v.map(x => [20, x, by]) });
    }
    outcome(g, o[ok ? 'ok' : 'no'], { s: g.scene, c: i, ok, by: who }, random, by);
  }

  // ---- 戰鬥 ----
  const snapshot = g => ({ pills: g.pills, heroes: Object.fromEntries(Object.entries(g.heroes).map(([r, h]) => [r, [h.hp, h.power, h.luck]])) });
  function restore(g) {
    g.pills = g.check.pills;
    for (const r in g.heroes) { const h = g.heroes[r], c = g.check.heroes[r]; if (c) [h.hp, h.power, h.luck] = c; h.down = 0; }
  }
  function startFight(g, random, fresh) {
    if (fresh || !g.check) g.check = snapshot(g);
    g.foes = scene(g).fight[g.n].map(k => { const hp = FOES[k].hp + (FOES[k].more || 0) * (g.n - 1); return { k, hp, max: hp }; });
    Object.assign(g, { phase: 'fight', acted: [], guard: [], round: 1, ask: null, result: null });
    const edge = g.flags.indexOf('edge');
    if (edge >= 0) { g.flags.splice(edge, 1); g.edge = true; }
    if (g.edge) { note(g, { k: 'edge', dice: [] }); return; }
    const a = d(random, 20), b = d(random, 20), m = Math.max(...party(g).map(h => ROLES[h.role].mods.dex)), fm = Math.max(...g.foes.map(f => FOES[f.k].dex)), first = a + m >= b + fm;
    note(g, { k: 'init', a, m, b, fm, ok: first, dice: [[20, a, 0], [20, b, 9]] });
    if (!first) foesTurn(g, random);
  }
  function foesTurn(g, random) {
    const each = [];
    alive(g).forEach(i => {
      const f = FOES[g.foes[i].k];
      for (let k = 0; k < (f.twice && g.n > 1 ? 2 : 1); k++) {
        const up = seats(g).filter(s => hero(g, s).hp > 0); if (!up.length) return;
        const t = up[random(up.length)], h = hero(g, t), v = d(random, 20), ac = ROLES[h.role].ac + g.level - 1 + (g.guard.includes(t) ? 4 : 0);
        const ok = v === 20 || (v > 1 && v + f.hit >= ac), dmg = ok ? Math.round((f.dmg + Math.max(0, g.n - 2)) * (v === 20 ? 1.5 : 1)) : 0;
        h.hp = Math.max(0, h.hp - dmg); each.push({ f: i, k: g.foes[i].k, t, v, m: f.hit, ac, ok, dmg });
      }
    });
    note(g, { k: 'foes', each, dice: each.map(x => [20, x.v, 9]) });
    g.acted = []; g.guard = []; g.round++;
    if (party(g).every(h => h.hp <= 0)) g.phase = 'defeat';
  }
  function afterTurn(g, seat, random) {
    if (!alive(g).length) {
      party(g).forEach(h => { if (h.hp <= 0) h.hp = 1; h.down = 0; });
      g.check = null; g.edge = false;
      return outcome(g, scene(g).win, { s: g.scene, c: -1, ok: true, by: '' }, random, seat);
    }
    g.acted.push(seat);
    if (g.acted.length === g.n) foesTurn(g, random);
  }
  const hurtFoe = (g, i, n) => { g.foes[i].hp = Math.max(0, g.foes[i].hp - n); };
  function strike(g, seat, t, random, { adv, extra = [], label }) {
    const h = hero(g, seat), R = ROLES[h.role], f = g.foes[t], F = FOES[f.k], m = R.mods[R.main] + prof(g);
    const v = [d(random, 20)]; if (adv) v.push(d(random, 20));
    const best = Math.max(...v), crit = best === 20, ok = crit || (best > 1 && best + m >= F.ac);
    let kinds = [...R.dice, ...extra, ...(h.role === 'sword' && f.hp < f.max ? [6] : [])]; if (crit) kinds = [...kinds, ...kinds];
    const dmg = ok ? kinds.map(s => [s, d(random, s)]) : [], sum = ok ? dmg.reduce((s, x) => s + x[1], 0) + R.plus + g.level - 1 : 0;
    hurtFoe(g, t, sum);
    return { t, k: f.k, v, best, m, ac: F.ac, ok, crit, dmg: sum, dead: f.hp <= 0, label, dice: [...v.map(x => [20, x, seat]), ...dmg.map(([s, x]) => [s, x, 8])] };
  }

  const FIGHT = {
    attack(g, seat, m, random) {
      const h = hero(g, seat); if (!alive(g).includes(m.t)) return '選一個敵人';
      if (m.luck) { if (h.luck < 1) return '機緣用完了'; h.luck--; }
      const hit = strike(g, seat, m.t, random, { adv: !!m.luck, label: ROLES[h.role].hit });
      note(g, { k: 'hit', seat, hits: [hit], dice: hit.dice });
    },
    power(g, seat, m, random) {
      const h = hero(g, seat), R = ROLES[h.role]; if (h.power < 1) return '絕招用完了';
      if (h.role === 'pill') return cure(g, seat, m, random);
      if (h.role === 'mage') {
        const dice = [6, 6, 6].map(s => [s, d(random, s), 8]), sum = dice.reduce((s, x) => s + x[1], 0) + g.level - 1;
        const each = alive(g).map(i => { const v = d(random, 20), k = g.foes[i].k, ok = v + FOES[k].dex < POWER_DC, dmg = ok ? sum : Math.floor(sum / 2); hurtFoe(g, i, dmg); return { t: i, k, v, ok, dmg, dead: g.foes[i].hp <= 0 }; });
        note(g, { k: 'burn', seat, sum, each, dice });
      } else {
        if (!alive(g).includes(m.t)) return '選一個敵人';
        const hits = [];
        if (h.role === 'sword') hits.push(strike(g, seat, m.t, random, { adv: true, extra: [6, 6], label: R.power }));
        else for (let i = 0; i < 2 && alive(g).length; i++) hits.push(strike(g, seat, g.foes[m.t].hp > 0 ? m.t : alive(g)[0], random, { label: R.power }));
        note(g, { k: 'hit', seat, hits, dice: hits.flatMap(x => x.dice) });
      }
      h.power--;
    },
    guard(g, seat) { g.guard.push(seat); note(g, { k: 'guard', seat, dice: [] }); },
    pill(g, seat, m, random) { return swallow(g, seat, m, random); },
    // 倒下的人輪到時擲 d20：累計兩次 10 以上就醒來，擲出 20 直接醒來。
    wake(g, seat, m, random) {
      const h = hero(g, seat), v = d(random, 20); if (v >= 10) h.down++;
      const up = v === 20 || h.down >= 2; if (up) heal(h, v === 20 ? 5 : 1);
      note(g, { k: 'wake', seat, v, ok: v >= 10, up, dice: [[20, v, seat]] });
    }
  };
  function cure(g, seat, m, random) {
    const h = hero(g, seat), to = isSeat(g, m.t) && hero(g, m.t); if (!to) return '選一個隊友';
    if (h.role !== 'pill' || h.power < 1) return '絕招用完了'; if (to.hp >= to.max) return '生命已經是滿的';
    const dice = [8, 8].map(s => [s, d(random, s), 7]), n = dice[0][1] + dice[1][1] + 3; heal(to, n); h.power--;
    note(g, { k: 'heal', seat, t: m.t, n, by: ROLES.pill.power, dice });
  }
  function swallow(g, seat, m, random) {
    const to = isSeat(g, m.t) && hero(g, m.t); if (!to) return '選一個隊友';
    if (g.pills < 1) return '沒有療傷藥了'; if (to.hp >= to.max) return '生命已經是滿的';
    const dice = [4, 4].map(s => [s, d(random, s), 7]), n = dice[0][1] + dice[1][1] + 3; heal(to, n); g.pills--;
    note(g, { k: 'heal', seat, t: m.t, n, by: '療傷藥', dice });
  }

  function move(g, seat, m, random) {
    if (!isSeat(g, seat)) return '你不在隊伍裡';
    if (g.phase === 'pick') {
      if (m.type !== 'role' || !own(ROLES, m.role)) return '先選一個角色';
      const h = g.heroes[m.role]; if (h && h.seat !== null && h.seat !== seat) return '這個角色有人選了';
      const mine = hero(g, seat);
      if (mine) { if (g.resume) mine.seat = null; else delete g.heroes[mine.role]; }
      take(g, m.role, seat); begin(g, random); return null;
    }
    const h = hero(g, seat);
    if (g.phase === 'scene') {
      const s = scene(g);
      if (s.end) { if (m.type !== 'ok') return '看不懂這個動作'; return ready(g, seat, () => { g.phase = 'done'; }); }
      if (!g.ask && (m.type === 'pill' || m.type === 'cure')) return (m.type === 'pill' ? swallow : cure)(g, seat, m, random) || null;
      if (m.type === 'propose') {
        const o = Number.isInteger(m.i) && s.opts[m.i];
        if (g.ask) return '已經有人提議了'; if (!o || !usable(g, o)) return '不能選這個';
        const luck = m.luck && o.dc && !o.group; if (luck && h.luck < 1) return '機緣用完了';
        g.ask = { by: seat, i: m.i, yes: [seat], luck: luck ? [seat] : [] };
      } else if (g.ask && m.type === 'no') { g.ask = null; return null; }
      else if (g.ask && m.type === 'yes') {
        if (g.ask.yes.includes(seat)) return '等其他人回應';
        const o = s.opts[g.ask.i];
        if (m.luck && !g.ask.luck.length && o.dc && !o.group) { if (h.luck < 1) return '機緣用完了'; g.ask.luck.push(seat); }
        g.ask.yes.push(seat);
      } else return '看不懂這個動作';
      if (g.ask.yes.length === g.n) resolve(g, random);
      return null;
    }
    if (g.phase === 'result') return m.type === 'ok' ? ready(g, seat, () => moveTo(g, resultOf(g.result).to, random)) : '先看完結果';
    if (g.phase === 'defeat') { if (m.type !== 'retry') return '全隊倒下了'; restore(g); g.retry++; startFight(g, random); return null; }
    if (g.phase === 'fight') {
      if (g.acted.includes(seat)) return '等其他人行動';
      if (!own(FIGHT, m.type)) return '看不懂這個動作';
      if ((m.type === 'wake') !== (h.hp <= 0)) return h.hp <= 0 ? '你倒下了，先試著醒來' : '你還站著';
      const why = FIGHT[m.type](g, seat, m, random); if (why) return why;
      afterTurn(g, seat, random); return null;
    }
    return '冒險已經結束';
  }
  function ready(g, seat, next) { if (g.ready.includes(seat)) return '等其他人看完'; g.ready.push(seat); if (g.ready.length === g.n) next(); return null; }

  function act(g, seat, m, random) {
    if (!m || typeof m !== 'object') return '看不懂這個動作';
    const why = move(g, seat, m, random); if (!why) g.step++;
    return why || null;
  }
  function waiting(g) {
    const all = seats(g);
    if (g.phase === 'pick') return all.filter(i => !g.bots[i] && !hero(g, i));
    if (g.phase === 'scene' && scene(g).end) return all.filter(i => !g.ready.includes(i));
    if (g.phase === 'scene') return g.ask ? all.filter(i => !g.ask.yes.includes(i)) : [];
    if (g.phase === 'result') return all.filter(i => !g.ready.includes(i));
    if (g.phase === 'fight') return all.filter(i => !g.acted.includes(i));
    return [];
  }
  function bot(g, random, seat) {
    if (g.phase === 'pick') { const r = Object.keys(ROLES).find(k => !g.heroes[k] || g.heroes[k].seat === null); return { type: 'role', role: r }; }
    if (g.phase === 'result' || (g.phase === 'scene' && scene(g).end)) return { type: 'ok' };
    if (g.phase === 'scene') return { type: 'yes' };
    const h = hero(g, seat); if (h.hp <= 0) return { type: 'wake' };
    const low = seats(g).filter(i => hero(g, i).hp <= hero(g, i).max * 0.3).sort((a, b) => hero(g, a).hp - hero(g, b).hp)[0];
    if (low !== undefined && h.role === 'pill' && h.power) return { type: 'power', t: low };
    if (low !== undefined && g.pills && (hero(g, low).hp <= 0 || low === seat)) return { type: 'pill', t: low };
    const foes = alive(g).sort((a, b) => g.foes[a].hp - g.foes[b].hp), t = foes[0];
    if (h.power && h.role === 'mage' && foes.length > 1) return { type: 'power' };
    if (h.power && (h.role === 'body' || h.role === 'sword') && g.foes[t].hp > 6) return { type: 'power', t };
    return { type: 'attack', t };
  }

  (root.Games ||= {}).quest = {
    id: 'quest', name: '修仙冒險', min: 1, max: 4, coop: true,
    deal, load, act, waiting, bot,
    // 大家合作，沒有祕密，所以每支手機都拿到完整進度，也都能存檔。
    view: (g, seat) => ({ ...JSON.parse(JSON.stringify(g)), seat, turn: waiting(g).includes(seat) ? seat : null }),
    over: g => g.phase === 'done', gain: g => seats(g).map(() => 0),
    ROLES, FOES, ABILITY, hero, usable, optMod, alive, resultOf
  };
})(globalThis);
