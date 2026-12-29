// 修仙冒險的畫面。圖都是自己畫的 SVG。
(function (root) {
  const Q = root.Games.quest, { SCENES, name: STORY } = root.QuestStory, { ROLES, FOES, ABILITY, hero, usable, optMod, alive, resultOf } = Q;
  const LEVEL = ['', '煉氣期', '築基期'];
  const COLORS = { 0: ['#b3202c', '#ffffff'], 1: ['#1f5fae', '#ffffff'], 2: ['#7a3fa8', '#ffffff'], 3: ['#a85a12', '#ffffff'], 7: ['#1c7d4d', '#ffffff'], 8: ['#efe3cc', '#2a1a10'], 9: ['#23262e', '#ff9d8a'] };

  // ---- 圖 ----
  const p = (d, c, x = '') => `<path d="${d}" fill="${c}" ${x}/>`, ln = (d, c, w = 4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, o = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const sky = (id, a, b) => `<defs><linearGradient id="q${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><path d="M0 0h390v240H0z" fill="url(#q${id})"/>`;
  const house = (x, y, w, h, c, roof) => p(`M${x} ${y}h${w}v${h}h-${w}z`, c) + p(`M${x - 8} ${y}l${w / 2 + 8}-${w * .6} ${w / 2 + 8} ${w * .6}z`, roof) + p(`M${x + w * .3} ${y + h * .3}h${w * .2}v${h * .28}h-${w * .2}z`, '#ffc861');
  const spikes = (y, c) => p(`M0 0h390v${y}l-26-${y * .5}-22 ${y * .9}-30-${y * .8}-34 ${y * .5}-28-${y * .5}-40 ${y}-26-${y * .8}-44 ${y * .4}-30-${y * .5}-36 ${y * .8}-30-${y * .7}-44 ${y * .5}z`, c);
  const pillar = (x, w, c, e) => p(`M${x} 20h${w}v200h-${w}z`, c) + p(`M${x} 20h${w * .28}v200h-${w * .28}z`, e) + p(`M${x - 7} 14h${w + 14}v14h-${w + 14}zM${x - 7} 206h${w + 14}v14h-${w + 14}z`, e);
  const ART = {
    town: () => sky('t', '#31465f', '#8b8fa0') + p('M0 130l70-70 60 50 80-90 90 95 90-55v180H0z', '#4c5b73') + house(24, 128, 66, 70, '#4a3a35', '#2c2226') + house(124, 112, 96, 88, '#5b463c', '#332529') + house(262, 132, 74, 66, '#4a3a35', '#2c2226') + p('M0 190q90-16 190-4t200-6v60H0z', '#2b3340') + p('M0 168q100 22 200 6t190 8v18q-100-14-200 0T0 192z', '#c9cfdb', 'opacity=".28"') + ln('M234 200v-58h20', '#1d1a20', 4) + o(254, 150, 7, '#ffc861'),
    mine: () => sky('m', '#3d2f2c', '#17131a') + spikes(54, '#231b20') + p('M120 240V120q75-76 150 0v120z', '#0e0b10') + ln('M116 240V112h158v128M108 112h174', '#7b5532', 12) + ln('M150 240l24-92M240 240l-24-92M160 212h70M168 184h54M174 162h42', '#6a625c', 4) + p('M0 240v-60l40-24 40 40 26 44zM390 240v-70l-46-20-34 44-20 46z', '#2c2226') + p('M326 176l8-18 9 16zM344 182l6-13 8 14z', '#6fd0c8') + o(76, 122, 26, '#ffb347" opacity=".18') + o(76, 122, 8, '#ffc861') + ln('M76 104v-20', '#7b5532', 3),
    gorge: () => sky('g', '#5a7386', '#c2c6c2') + p('M0 90l60-40 50 60 70-70 60 80 70-60 80 50v130H0z', '#7b8d98') + p('M0 60l70 30 34 60 10 90H0zM390 50l-80 36-28 66-6 88h114z', '#3c4a4c') + p('M0 60l70 30 34 60-60-22zM390 50l-80 36-28 66 62-30z', '#56686a') + ln('M96 128q100 46 200 0M98 142q98 48 196 0', '#4a3524', 4) + ln('M120 138v14M146 147v14M172 152v13M244 148v14M270 139v14', '#4a3524', 7) + p('M0 214q100-22 200-6t190-8v40H0z', '#e2e5e2', 'opacity=".45"'),
    temple: () => sky('e', '#223149', '#101624') + p('M130 240V96q65-74 130 0v144z', '#8fd0d6', 'opacity=".22"') + p('M150 240V108q45-54 90 0v132z', '#c8f1ee', 'opacity=".35"') + pillar(26, 40, '#3b4a63', '#5d7090') + pillar(92, 26, '#2f3c53', '#4b5c7a') + pillar(272, 26, '#2f3c53', '#4b5c7a') + pillar(324, 40, '#3b4a63', '#5d7090') + p('M0 216h390v24H0z', '#1b2436') + p('M150 240l20-24h50l20 24z', '#8fd0d6', 'opacity=".35"'),
    cave: () => sky('c', '#4a1f1c', '#1c0f14') + spikes(48, '#2a1216') + p('M0 240q60-60 150-52t240-20v72z', '#d9a22e') + p('M0 240q90-36 190-24t200-22v46z', '#f3c64c') + p('M84 190q10-66 86-70 40-44 84-20 20-22 44-8l24 20-10 18-34 4q34 50-20 62-80 24-174-6z', '#b3301f') + p('M150 126q-8-50 40-66 4 34 38 44-34 2-50 26z', '#7c1d17') + p('M84 190q-44 6-50 34 24-18 60-18z', '#b3301f') + ln('M286 104q7 5 14 0', '#2a0c0c', 3) + p('M296 92l10-18 2 20z', '#f2d9a8') + o(336, 120, 5, '#ff9d3c') + o(350, 108, 3, '#ffc861') + ln('M150 178q50 14 104-6', '#7c1d17', 4),
    bell: () => sky('b', '#2a2140', '#120d1e') + o(195, 104, 92, '#8f7be0" opacity=".22') + ln('M20 34h350', '#5a4334', 16) + ln('M195 34v22', '#c9ccd8', 8) + p('M195 48q50 4 54 70 2 40 22 58H119q20-18 22-58 4-66 54-70z', '#b9bfce') + p('M195 48q-50 4-54 70-2 40-22 58h34q12-20 12-58 2-60 30-70z', '#dfe4ee') + p('M112 172h166v14H112z', '#8d94a8') + o(195, 194, 12, '#6b7186') + ln('M224 176l-10-26 12-18-9-26', '#2a2140', 5) + p('M0 222h390v18H0z', '#0c0815') + ln('M150 224l-20 16M196 222l10 18M250 224l30 16', '#8f7be0', 3)
  };
  const FACE = {
    goblin: p('M4 26l16 4v12zM60 26l-16 4v12z', '#5d9440') + p('M16 30q0-18 16-18t16 18q0 22-16 26-16-4-16-26z', '#78b04f') + o(25, 31, 5, '#ffe45c') + o(39, 31, 5, '#ffe45c') + o(26, 32, 2, '#1a1a1a') + o(38, 32, 2, '#1a1a1a') + ln('M24 44q8 5 16 0', '#2c4a1c', 3) + p('M27 44l2 6 2-5z', '#fff'),
    wolf: p('M10 6l14 14h16L54 6l2 26-14 24q-10 8-20 0L8 32z', '#78818f') + p('M22 34h20l-4 20q-6 6-12 0z', '#c3c9d2') + p('M18 28l10 3-8 5zM46 28l-10 3 8 5z', '#ffd23f') + p('M27 46h10l-5 6z', '#22252c') + ln('M26 57l3 3M38 57l-3 3', '#fff', 3),
    bones: p('M12 28Q12 6 32 6t20 22q0 12-7 15v11H19V43q-7-3-7-15z', '#ece6d6') + o(24, 29, 6, '#23262e') + o(40, 29, 6, '#23262e') + o(24, 29, 2, '#7fe0d6') + o(40, 29, 2, '#7fe0d6') + p('M32 35l3 7h-6z', '#23262e') + ln('M26 47v7M32 47v7M38 47v7', '#23262e', 2),
    mimic: p('M6 26q0-18 26-18t26 18l-4 8H10z', '#8a5a2e') + p('M8 38h48v20H8z', '#8a5a2e') + p('M8 32h48v8H8z', '#5c0f1c') + p('M8 32l5 7 5-7 5 7 5-7 5 7 5-7 5 7 5-7 5 7 3-7z', '#fff') + ln('M34 40q4 12-4 20', '#e0526c', 7) + ln('M20 10v20M44 10v20M20 42v16M46 42v16', '#e6b84a', 4) + o(26, 20, 4, '#ffe45c') + o(38, 20, 4, '#ffe45c'),
    eater: p('M6 58Q0 30 14 16 30 0 48 14q16 16 10 44l-9-7-8 9-9-8-9 8-8-9z', '#3b2b5c') + [[22, 24, 6], [42, 22, 5], [32, 38, 7], [16, 42, 4], [48, 40, 4]].map(([x, y, r]) => o(x, y, r, '#cdbdf0') + o(x - r * .35, y - r * .1, r * .2, '#1a1028') + o(x + r * .35, y - r * .1, r * .2, '#1a1028') + `<ellipse cx="${x}" cy="${y + r * .5}" rx="${r * .22}" ry="${r * .34}" fill="#1a1028"/>`).join('')
  };
  const ICON = {
    body: p('M14 26q0-8 8-8h20q9 0 9 9v12q0 14-15 14H27q-13 0-13-13z', '#f2c9a0') + ln('M24 18v12M33 18v12M42 18v12', '#a8744a', 3) + p('M18 50h28v9H18z', '#b3202c'),
    sword: p('M50 6l6 6-30 34-8-8z', '#dfe6ef') + p('M50 6l6 6-30 34-4-4z', '#a9b6c6') + ln('M14 34l16 16', '#e6b84a', 6) + ln('M20 44L8 56', '#7b4a2a', 7),
    mage: p('M34 4q4 14 14 22 10 20-4 30-12 8-24 0-14-12-3-30 2 6 6 8 0-18 11-30z', '#f2711c') + p('M33 28q10 12 6 22-7 8-14 0-3-9 8-22z', '#ffd23f'),
    pill: p('M26 8h12v8H26z', '#7b4a2a') + o(32, 24, 10, '#4fa06a') + o(32, 44, 16, '#3b8a57') + ln('M22 34h20', '#e6b84a', 4) + p('M30 39h4v4h4v4h-4v4h-4v-4h-4v-4h4z', '#fff')
  };
  const svg = (s, cls = '') => `<svg viewBox="0 0 64 64" class="${cls}" aria-hidden="true">${s}</svg>`;

  // ---- 骰子與播放：擲骰一筆一筆演完，演完前畫面停在演之前的狀態 ----
  let canvas = null, dice, gid = null, shown = null, latest = null, last = 0, queue = [], cur = null, timer = 0, ctxOf = null;
  let aim = null, luck = false, mode = null, savedStep = null, readKey = '', readAt = 0;
  function reset() { clearTimeout(timer); gid = shown = latest = cur = null; queue = []; aim = mode = null; luck = false; savedStep = null; }
  function tray() {
    if (canvas) return; canvas = document.createElement('canvas'); canvas.className = 'qdice'; canvas.setAttribute('aria-hidden', 'true');
  }
  const redraw = () => ctxOf && ctxOf().draw();
  function next() {
    clearTimeout(timer); cur = queue.shift() || null;
    if (!cur) { shown = latest; return; }
    const me = cur, finish = () => { if (cur !== me || me.done) return; me.done = true; redraw(); timer = setTimeout(skip, 1800 + (me.each || me.hits || [1]).length * 500); };
    if (!me.dice.length) { setTimeout(finish, 0); return; }
    // 等畫面放好骰子桌再滾
    setTimeout(() => {
      if (cur !== me) return;
      if (dice === undefined) dice = root.Dice.create(canvas);
      if (!dice || !canvas.isConnected) return finish();
      // 頁面切到背景時動畫會停，所以另外設一個時限，免得卡住。
      timer = setTimeout(finish, 7000);
      dice.roll(me.dice.map(([sides, value, c]) => ({ sides, value, color: COLORS[c][0], ink: COLORS[c][1] })), gid.length * 7 + me.id * 131).then(() => { clearTimeout(timer); finish(); }, finish);
    }, 0);
  }
  function skip() { if (cur && cur.done) { next(); redraw(); } }

  // ---- 存檔：每支手機都留一份 ----
  const saves = () => (Array.isArray(root.Store.get('quest')) ? root.Store.get('quest') : []).filter(s => s && s.g && Object.hasOwn(SCENES, s.g.scene));
  function save(g, done) {
    const rest = saves().filter(s => s.id !== g.id), { rolls, seat, turn, foes, ...keep } = g;
    const list = [{ id: g.id, at: Date.now(), done, g: keep }, ...rest];
    root.Store.set('quest', [...list.filter(s => !s.done).slice(0, 5), ...list.filter(s => s.done).slice(0, 10)]);
    if (savedStep === null) root.navigator?.storage?.persist?.().catch(() => {});
    savedStep = g.step;
  }

  // ---- 文字 ----
  const para = t => t.split('\n\n').map(x => `<p>${x}</p>`).join('');
  const sign = n => (n < 0 ? '−' + -n : '+' + n);
  function caption(r, g, who) {
    const foe = x => FOES[x.k].name, big = (t, s, c = '') => `<strong class="${c}">${t}</strong><span>${s}</span>`;
    if (!r.done) return big({ check: `${who(r.seat)}的${ABILITY[r.a]}判定`, group: `全隊${ABILITY[r.a]}判定`, init: '誰先出手？', foes: '敵人的回合', hit: `${who(r.seat)}：${r.hits?.[0].label}`, burn: `${who(r.seat)}：${ROLES.mage.power}`, heal: r.by, wake: `${who(r.seat)}努力醒來` }[r.k] || '', r.dc ? `要 ${r.dc} 以上` : '擲骰中…');
    if (r.k === 'check') return big(r.ok ? '成功' : '失敗', `${r.v.length > 1 ? `${r.v.join('、')} 取 ${r.best}` : r.best} ${sign(r.m)} = ${r.best + r.m}，要 ${r.dc} 以上`, r.ok ? 'good' : 'bad');
    if (r.k === 'group') return big(r.ok ? '成功' : '失敗', `${r.each.map(x => `${who(x.s)} ${x.v + x.m}${x.ok ? '✓' : '✗'}`).join('，')}（要 ${r.dc}，過半就成功）`, r.ok ? 'good' : 'bad');
    if (r.k === 'init') return big(r.ok ? '我方先出手' : '敵人先出手', `我方 ${r.a + r.m}，敵人 ${r.b + r.fm}`, r.ok ? 'good' : 'bad');
    if (r.k === 'edge') return big('搶到先機', '我方先出手', 'good');
    if (r.k === 'guard') return big('防守', `${who(r.seat)}這一輪更難被打中`);
    if (r.k === 'heal') return big(`恢復 ${r.n}`, `${who(r.seat)}對${who(r.t)}用了${r.by}`, 'good');
    if (r.k === 'wake') return big(r.up ? '醒來了' : r.ok ? '撐住了' : '還是動不了', `擲出 ${r.v}${r.up ? '' : r.ok ? '，再一次就能醒來' : '，要 10 以上'}`, r.ok ? 'good' : 'bad');
    if (r.k === 'burn') return big(`烈焰 ${r.sum}`, r.each.map(x => `${foe(x)} −${x.dmg}${x.dead ? ' 倒下' : ''}`).join('，'), 'good');
    if (r.k === 'hit') { const sum = r.hits.reduce((s, x) => s + x.dmg, 0); return big(sum ? `${r.hits.some(x => x.crit) ? '會心一擊 ' : ''}${sum} 傷害` : '沒打中', r.hits.map(x => `${foe(x)}：${x.best} ${sign(x.m)} = ${x.best + x.m}，要 ${x.ac}${x.dead ? '，倒下' : ''}`).join('<br>'), sum ? 'good' : 'bad'); }
    if (r.k === 'foes') { const sum = r.each.reduce((s, x) => s + x.dmg, 0); return big(sum ? `受到 ${sum} 傷害` : '全部躲開', r.each.map(x => `${foe(x)}打${who(x.t)}：${x.ok ? `−${x.dmg}` : '沒中'}`).join('，'), sum ? 'bad' : 'good'); }
    return '';
  }
  function journal(g, esc) {
    return `<ol class="qlog">${g.log.filter(([s]) => Object.hasOwn(SCENES, s)).map(([s, c, ok, by]) => {
      const S = SCENES[s], op = c >= 0 && S.opts?.[c];
      return `<li><b>${S.title}</b>${c < 0 ? '打贏了' : op ? `${esc(by)}：${op.t}${op.dc ? `<em class="${ok ? 'good' : 'bad'}">${ok ? '成功' : '失敗'}</em>` : ''}` : ''}</li>`;
    }).join('') || '<li>冒險才剛開始。</li>'}</ol>`;
  }

  // ---- 畫面 ----
  const btn = (id, text, { on = true, go = false, extra = '', cls = '' } = {}) => `<button data-do="${id}" ${extra} class="${go ? 'go ' : ''}${cls}" ${on ? '' : 'disabled'}>${text}</button>`;
  const acts = h => `<div class="acts">${h}</div>`;
  function member(g, i, esc, players, pick) {
    const h = hero(g, i), pl = players[i]; if (!h) return `<div class="qm"><b>${esc(pl.name)}</b><small>選角色中</small></div>`;
    const done = g.phase === 'fight' && g.acted.includes(i), st = h.hp <= 0 ? '倒下了' : !pl.on ? '離線' : done ? '行動完了' : ROLES[h.role].name;
    const tag = pick ? 'button' : 'div';
    return `<${tag} class="qm${h.hp <= 0 ? ' down' : ''}${pick ? ' pick' : ''}${done ? ' did' : ''}" ${pick ? `data-do="ally" data-c="${i}"` : ''}>${svg(ICON[h.role])}<b>${esc(pl.name)}</b><span class="hp"><i style="width:${h.hp / h.max * 100}%"></i></span><small>${h.hp}/${h.max}　${st}</small></${tag}>`;
  }
  function stage(g, playing) {
    const S = SCENES[g.scene], fight = g.phase === 'fight' || g.phase === 'defeat', t = alive(g).includes(aim) ? aim : alive(g)[0];
    const foes = fight ? `<div class="qf">${g.foes.map((f, i) => `<button data-do="aim" data-c="${i}" class="${f.hp <= 0 ? 'dead' : ''}${i === t && f.hp > 0 && g.phase === 'fight' ? ' on' : ''}" ${f.hp <= 0 ? 'disabled' : ''} aria-label="${FOES[f.k].name}，生命 ${f.hp}">${svg(FACE[f.k])}<span class="hp"><i style="width:${f.hp / f.max * 100}%"></i></span><small>${FOES[f.k].name} ${f.hp}</small></button>`).join('')}</div>` : '';
    return `<div class="qs${playing ? ' play' : ''}"><svg class="bg" viewBox="0 0 390 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[S.art]()}</svg>${foes}${playing ? '<div class="qtray"></div>' : ''}</div>`;
  }
  function chooseRole(g, v, esc) {
    const mine = hero(g, g.seat), who = r => { const h = g.heroes[r]; return h && h.seat !== null ? v.players[h.seat].name : ''; };
    return `<h2>${g.resume ? '選一個角色接著玩' : '選你的修仙者'}</h2><p>${mine ? '選好了，等其他人。想換可以再點。' : '每個人選一個，不能重複。'}</p><div class="qr">${Object.entries(ROLES).map(([k, r]) => {
      const taken = who(k), own = mine?.role === k;
      return `<button data-do="role" data-c="${k}" class="${own ? 'on' : ''}" ${taken && !own ? 'disabled' : ''}>${svg(ICON[k])}<span><b>${r.name}</b>${taken ? ` <em>${esc(taken)}</em>` : g.heroes[k] ? ' <em>上次的角色</em>' : ''}<small>${r.about}</small><small>${Object.entries(r.mods).filter(x => x[1]).map(([a, m]) => `${ABILITY[a]} ${m}`).join('　')}</small></span></button>`;
    }).join('')}</div>`;
  }
  const chance = (g, seat, op) => Math.round(Math.min(95, Math.max(5, (21 - op.dc + optMod(g, seat, op.a)) * 5)));
  function bottom(g, v, esc) {
    const S = SCENES[g.scene], me = hero(g, g.seat), free = !v.busy, solo = g.n === 1, name = i => (i === g.seat ? '你' : esc(v.players[i].name));
    const left = Array.from({ length: g.n }, (_, i) => i).filter(i => !g.ready.includes(i));
    const okBtn = text => (g.ready.includes(g.seat) ? `<p class="wait">等 ${left.map(name).join('、')} 看完</p>` : acts(btn('ok', text, { on: free, go: true })));
    if (g.phase === 'pick') return chooseRole(g, v, esc);
    if (mode === 'log') return `<h2>冒險日誌</h2>${journal(g, esc)}${acts(btn('log', '關上日誌'))}`;
    if (g.phase === 'defeat') return `<h2>全隊倒下了</h2><p>眼前一黑之前，你想起師父說過：打不過就重來。至少在夢裡可以。</p>${acts(btn('retry', '重打這一場', { on: free, go: true }))}`;
    if (g.phase === 'result') {
      const r = resultOf(g.result), gain = [r.pill && `療傷藥 +${r.pill}`, r.hurt && `${esc(g.result.by)}的生命 −${r.hurt}`, r.hurtAll && `全隊生命 −${r.hurtAll}`, r.spend && '每人機緣 −1', r.set && r.set !== 'edge' && '得到線索'].filter(Boolean);
      return `<h2>${S.title}</h2>${para(r.text)}${gain.length ? `<p class="gain">${gain.join('　')}</p>` : ''}${okBtn('繼續')}`;
    }
    if (g.phase === 'scene' && S.end) return `<h2>${S.title}</h2>${para(S.text)}${okBtn('結束冒險')}`;
    if (mode === 'pill' || mode === 'cure') return `<h2>要給誰？</h2><p>點上面的隊友。</p>${acts(btn('cancel', '取消'))}`;
    if (g.phase === 'scene') {
      const can = seatHurt(g), extras = [g.pills > 0 && can && btn('pill', `療傷藥 ×${g.pills}`), me.role === 'pill' && me.power > 0 && can && btn('cure', `回春術 ×${me.power}`)].filter(Boolean).join('');
      if (g.ask) {
        const op = S.opts[g.ask.i], by = g.ask.by, voted = g.ask.yes.includes(g.seat), h = op.dc && !op.group ? `${name(by)}來擲${ABILITY[op.a]}，成功率約 ${g.ask.luck.length ? Math.round(100 - (100 - chance(g, by, op)) ** 2 / 100) : chance(g, by, op)}%` : op.group ? '全隊一起擲骰，過半成功就過關' : op.tip || '';
        return `<h2>${name(by)}想：${op.t}</h2><p>${h}${g.ask.luck.length ? '（用了機緣，擲兩顆取高）' : ''}</p>${voted ? `<p class="wait">等 ${Array.from({ length: g.n }, (_, i) => i).filter(i => !g.ask.yes.includes(i)).map(name).join('、')} 回應</p>${acts(btn('no', '收回', { on: free }))}`
          : acts(btn('no', '再想想', { on: free }) + (op.dc && !op.group && !g.ask.luck.length && me.luck ? btn('help', '用機緣幫忙', { on: free }) : '') + btn('yes', '同意', { on: free, go: true }))}`;
      }
      return `<h2>${S.title}</h2>${para(S.text)}<div class="qo">${S.opts.map((op, i) => (usable(g, op) ? `<button data-do="propose" data-c="${i}" ${free ? '' : 'disabled'}><b>${op.t}</b><small>${op.dc ? (op.group ? `全隊${ABILITY[op.a]}，要 ${op.dc}` : `${ABILITY[op.a]} ${sign(optMod(g, g.seat, op.a))}，約 ${chance(g, g.seat, op)}%`) : op.tip || (op.need ? '線索，一定成功' : '')}</small></button>` : '')).join('')}</div>
        ${S.opts.some(x => x.dc && !x.group) ? luckBox(me) : ''}${extras ? acts(extras) : ''}${solo ? '' : '<p class="wait">誰點選項，就由誰出手，其他人同意後才擲骰。</p>'}`;
    }
    if (g.phase === 'fight') {
      const R = ROLES[me.role], head = `<h2>第 ${g.round} 輪</h2>`;
      if (g.acted.includes(g.seat)) return `${head}<p class="wait">等 ${Array.from({ length: g.n }, (_, i) => i).filter(i => !g.acted.includes(i)).map(name).join('、')} 行動</p>`;
      if (me.hp <= 0) return `${head}<p>你倒下了。擲出 10 以上兩次就能醒來，擲出 20 立刻醒來。</p>${acts(btn('wake', '努力醒來', { on: free, go: true }))}`;
      const t = alive(g).includes(aim) ? aim : alive(g)[0], cure = me.role === 'pill', all = me.role === 'mage';
      return `${head}<p>${g.round === 1 ? S.text : ''}目標：${FOES[g.foes[t].k].name}，點上面的敵人可以換。</p><div class="qa">${btn('attack', `${R.hit}<small>${R.dice.map(x => '1d' + x).join('')} ${sign(R.plus + g.level - 1)}</small>`, { on: free, go: true })}${btn(cure ? 'cure' : 'power', `${R.power}<small>${cure ? '療傷' : all ? '打全部' : '威力更強'}，剩 ${me.power}</small>`, { on: free && me.power > 0 && (!cure || seatHurt(g)) })}${btn('guard', '防守<small>更難被打中</small>', { on: free })}${btn('pill', `療傷藥<small>剩 ${g.pills}</small>`, { on: free && g.pills > 0 && seatHurt(g) })}</div>${luckBox(me)}`;
    }
    return '';
  }
  const seatHurt = g => Object.values(g.heroes).some(h => h.seat !== null && h.hp < h.max);
  const luckBox = me => `<button class="qluck${luck && me.luck ? ' on' : ''}" data-do="luck" aria-pressed="${!!(luck && me.luck)}" ${me.luck ? '' : 'disabled'}>用機緣（擲兩顆取高），剩 ${me.luck}</button>`;

  const send = (ctx, m) => { if (ctx.send(m)) { mode = null; luck = false; ctx.draw(); } };
  const when = at => { const x = new Date(at); return `${x.getMonth() + 1}/${x.getDate()} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
  const names = (g, esc) => Object.values(g.heroes).map(h => `${esc(h.who)}（${ROLES[h.role].name}）`).join('、');

  Q.ui = {
    start: '出發', hint: '你的手機負責主持，玩的時候請讓畫面開著。',
    update(v, fresh, context) {
      ctxOf = context;
      if (v.phase !== 'play') { if (v.phase === 'over' && v.g && savedStep !== v.g.step) save(v.g, true); if (v.phase !== 'over' || gid) { const s = savedStep; reset(); savedStep = v.phase === 'over' ? s : null; } return; }
      const g = v.g; tray();
      if (g.id !== gid) { reset(); gid = g.id; shown = g; last = g.rid; }
      latest = g;
      const add = g.rolls.filter(r => r.id > last); last = g.rid;
      // 離開太久回來時，只播最後幾筆。
      queue.push(...add.map(r => ({ ...r }))); if (queue.length > 5) queue = queue.slice(-5);
      if (fresh) { mode = mode === 'log' ? 'log' : null; if (savedStep !== g.step) save(g, false); }
      if (!cur) { if (queue.length) next(); else shown = g; }
    },
    drawn(el) {
      // 重畫時保留閱讀位置，換場景才回到最上面。
      const box = el.querySelector('.qb'), g = shown, key = [g?.scene, g?.phase, g?.round, !!g?.ask, mode, !!cur].join();
      if (box) { if (key === readKey) box.scrollTop = readAt; else { readKey = key; readAt = 0; } box.onscroll = () => { readAt = box.scrollTop; }; }
      const t = el.querySelector('.qtray'); if (t && canvas) { t.append(canvas); dice?.redraw(); }
    },
    table(v, { esc, status, leave }) {
      const g = { ...(shown || v.g), seat: v.g.seat }, live = !cur, ally = live && (mode === 'pill' || mode === 'cure'), who = i => (i === g.seat ? '你' : ` ${esc(v.players[i]?.name || '')} `);
      return `<div id="table" class="quest"><div class="bar"><span>${STORY}　${LEVEL[g.level]}</span><span>${g.phase === 'pick' ? '' : '<button class="link" data-do="log">日誌</button>'}${leave}</span></div>
      ${stage(g, !!cur)}
      <div class="qp">${v.players.map((_, i) => member(g, i, esc, v.players, ally && hero(g, i) && hero(g, i).hp < hero(g, i).max)).join('')}</div>
      <section class="qb">${status ? `<p class="note" role="status">${status}</p>` : ''}${cur ? `<div class="cap" role="status">${caption(cur, g, who)}</div>${cur.done ? acts(btn('skip', '繼續', { go: true })) : ''}` : bottom(g, v, esc)}</section></div>`;
    },
    over(v, esc) {
      const g = v.g, S = SCENES[g.scene];
      return `<h1>${S.title}</h1><p class="soft">${names(g, esc)}${g.retry ? `，重打 ${g.retry} 次` : '，一次都沒有全滅'}</p><h2>冒險日誌</h2>${journal(g, esc)}`;
    },
    // 房間裡的存檔清單。只有房主能讀檔，因為進度由房主的手機主持。
    lobby(v, esc) {
      const list = saves(), open = list.filter(s => !s.done), past = list.filter(s => s.done);
      return `${open.length ? `<h2>接著玩</h2>${open.map(s => `<div class="qv"><span><b>${SCENES[s.g.scene].title}</b><small>${when(s.at)}　${names(s.g, esc) || '還沒選角色'}</small></span>${v.isHost ? `<button data-do="resume" data-c="${s.id}">繼續</button>` : ''}</div>`).join('')}${v.isHost ? '' : '<p class="soft">這是這支手機上的存檔，要由房主讀檔。</p>'}` : ''}
        ${past.length ? `<h2>走過的冒險</h2>${past.map(s => `<details><summary>${when(s.at)}　${SCENES[s.g.scene].title}</summary>${journal(s.g, esc)}</details>`).join('')}` : ''}`;
    },
    actions: {
      role(ctx, b) { send(ctx, { type: 'role', role: b.dataset.c }); },
      propose(ctx, b) { const op = SCENES[ctx.view.g.scene].opts[+b.dataset.c]; send(ctx, { type: 'propose', i: +b.dataset.c, luck: luck && !!op.dc && !op.group && hero(ctx.view.g, ctx.view.g.seat).luck > 0 }); },
      yes(ctx) { send(ctx, { type: 'yes' }); }, help(ctx) { send(ctx, { type: 'yes', luck: true }); }, no(ctx) { send(ctx, { type: 'no' }); },
      ok(ctx) { send(ctx, { type: 'ok' }); }, retry(ctx) { send(ctx, { type: 'retry' }); }, wake(ctx) { send(ctx, { type: 'wake' }); }, guard(ctx) { send(ctx, { type: 'guard' }); },
      luck(ctx) { luck = !luck; ctx.draw(); }, log(ctx) { mode = mode === 'log' ? null : 'log'; ctx.draw(); }, skip,
      aim(ctx, b) { aim = +b.dataset.c; ctx.draw(); },
      attack(ctx) { send(ctx, { type: 'attack', t: target(ctx), luck: luck && hero(ctx.view.g, ctx.view.g.seat).luck > 0 }); }, power(ctx) { send(ctx, { type: 'power', t: target(ctx) }); },
      pill(ctx) { ask(ctx, 'pill'); }, cure(ctx) { ask(ctx, 'cure'); }, cancel(ctx) { mode = null; ctx.draw(); },
      ally(ctx, b) { const fight = ctx.view.g.phase === 'fight'; send(ctx, { type: mode === 'cure' && fight ? 'power' : mode, t: +b.dataset.c }); },
      resume(ctx, b) { const s = saves().find(x => x.id === b.dataset.c), why = s && ctx.start(s.g); if (why) ctx.say(why); }
    },
    rules: ['1 到 4 人合作，遊戲自動當主持人。你們是掉進西方奇幻世界的修仙者，每人選一個角色。',
      '看劇情選行動。誰點選項就由誰出手，其他人同意後擲一顆 20 面骰，加上能力，達到難度就成功。失敗故事也會繼續，只是要付出代價。',
      '機緣：擲兩顆取高。可以自己用，也可以用在隊友身上。每人 2 點，突破時恢復。',
      '戰鬥時每個人每輪行動一次，順序不限，然後換敵人。擲出 20 是會心一擊，傷害骰加倍。',
      '倒下後擲出 10 以上兩次就醒來。全隊倒下可以重打那一場。',
      '進度自動存在每個人的手機裡，下次由有存檔的人開房，按「繼續」就能接著玩，換人或增減人數也可以。']
  };
  function target(ctx) { const g = ctx.view.g, a = alive(g); return a.includes(aim) ? aim : a[0]; }
  function ask(ctx, kind) { const g = ctx.view.g, hurt = Object.values(g.heroes).filter(h => h.seat !== null && h.hp < h.max); if (hurt.length === 1) { mode = kind; return Q.ui.actions.ally(ctx, { dataset: { c: hurt[0].seat } }); } mode = kind; ctx.draw(); }
})(globalThis);
