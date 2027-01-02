// 胡鬧咖啡廳的畫面。圖都是自己畫的 SVG。
(function (root) {
  const C = root.Games.cafe, { ITEMS, BOARD, DRINKS, UPS, CUPS, STEPS, LAST, UP_COST, STEP_MS, CUP_MAX, kind, drink } = C;
  const line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ART = {
    bean: '<ellipse cx="32" cy="32" rx="19" ry="26" transform="rotate(35 32 32)" fill="#6b3d1e"/>' + line('M45 14q-9 10-13 18T19 50', '#f0d9bf', 5),
    milk: '<path d="M20 22 26 8h12l6 14v32a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4z" fill="#fff" stroke="#5b83c4" stroke-width="4" stroke-linejoin="round"/><path d="M20 34h24v13H20z" fill="#5b83c4"/>',
    steam: line('M16 54q-8-11 0-22t0-22M33 54q-8-11 0-22t0-22M50 54q-8-11 0-22t0-22', '#77818f', 7),
    ice: '<path d="M32 6 55 18v28L32 58 9 46V18z" fill="#8fdcf5" stroke="#1f93bd" stroke-width="4" stroke-linejoin="round"/>' + line('M9 18l23 13 23-13M32 31v27', '#1f93bd', 4),
    tea: '<path d="M10 54Q6 14 54 9 56 56 18 50z" fill="#3f9a45"/>' + line('M10 57Q22 34 42 22', '#d9f2c4', 5),
    choco: '<rect x="12" y="6" width="40" height="52" rx="5" fill="#4a2410"/>' + line('M32 8v48M14 23h36M14 41h36', '#a8693e', 4),
    caramel: '<path d="M12 46q0-10 10-12-4-9 8-12 7-2 6-14 16 7 10 21 9 2 7 12 5 15-21 15T12 46z" fill="#f2a019"/>' + line('M22 47q12 5 22-3', '#fff0c2', 5),
    water: '<path d="M32 5q20 25 20 36a20 18 0 0 1-40 0q0-11 20-36z" fill="#2f74e0"/>' + line('M22 42q1 8 9 9', '#cfe1ff', 5),
    rush: '<path d="M37 4 13 36h16l-5 24 27-35H34z" fill="#ffd23f" stroke="#7a5600" stroke-width="3" stroke-linejoin="round"/>'
  };
  // 杯子裡每一層的顏色。
  const TINT = { bean: '#7b4a28', milk: '#f7f3ea', steam: '#d5dae1', ice: '#bdeafa', tea: '#a9cf7a', choco: '#6a3a1e', caramel: '#f6b84a', water: '#a9c8f7' };
  const TEAM = ['#e5484d', '#4b8df8', '#2fae63', '#f7b500'];
  const svg = (k, cls = '') => `<svg class="ci ${cls}" viewBox="0 0 64 64" aria-hidden="true">${ART[k]}</svg>`;
  const meeple = i => `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4a11 11 0 0 1 10 16q18 3 18 11 0 5-14 4l10 25H38l-6-12-6 12H8l10-25Q4 36 4 31q0-8 18-11A11 11 0 0 1 32 4z" fill="${TEAM[i]}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>`;
  const names = list => list.map(k => ITEMS[k]).join('、');
  const cup = (list, cls = '') => `<span class="cup ${cls}" role="img" aria-label="${list.length ? names(list) : '空杯'}"><i>${list.map(k => `<b style="background:${TINT[k]}">${svg(k)}</b>`).join('')}</i></span>`;
  const btn = (act, text, on = true, cls = '', c = '') => `<button class="${cls}" data-do="${act}" ${c !== '' ? `data-c="${c}"` : ''} ${on ? '' : 'disabled'}>${text}</button>`;
  const namer = (v, esc) => i => (i === v.seat ? '你' : ` ${esc(v.players[i].name)} `);

  // path：選到的路線。to、dump、hold：每份原料放哪杯、哪幾杯倒掉、哪幾杯先不出。sheet：打開的視窗。
  // past：倒原料時每一步之前的樣子，給「退一步」用。
  let path = [], me = null, to = [], dump = [], hold = [], pick = 0, past = [], sheet = null, logOpen = false, step = null, walk = null, top = 0;
  const reset = g => { path = []; me = null; to = g ? g.tokens.map(() => null) : []; dump = []; hold = []; pick = 0; past = []; };
  const save = () => { past.push({ to: [...to], dump: [...dump], hold: [...hold], pick }); };
  const mine = g => g.turn === g.seat && g.phase !== 'end';
  const who = g => me ?? g.meeples.findIndex(m => m.by === g.seat);
  // 目前暫放的結果。
  const cupsNow = g => {
    if (!mine(g) || g.phase !== 'pour') return g.cups[g.seat];
    return g.cups[g.seat].map((c, i) => [...(dump.includes(i) ? [] : c), ...g.tokens.filter((_, k) => to[k] === i)]);
  };
  const setting = g => g.queue.length > 0;
  // 這杯再加一份，還做得出手上的某張訂單嗎。
  const fits = (g, list) => g.orders[g.seat].some(o => { const need = [...drink(o.c).need]; return list.every(x => { const i = need.indexOf(x); return i >= 0 && need.splice(i, 1); }); });
  const canStep = (g, c) => g.phase === 'place' ? !C.occupied(g, c) : g.phase === 'move' && !C.checkPath(g, g.seat, who(g), [...path, c], true);
  const stop = (g, p = path) => (g.phase === 'place' ? (p.length ? null : '選一格') : C.checkPath(g, g.seat, who(g), p));

  function sentence(e, name) {
    const a = e.by == null ? '' : name(e.by);
    return {
      place: () => `${a}從${ITEMS[BOARD[e.cell]]}開始`, up: () => `${a}升級【${UPS[e.k].name}】`, walk: () => `${a}走 ${e.path.length} 格，拿到 ${e.n} 份原料${e.used ? `，用掉 ${e.used} 個加速` : ''}`,
      serve: () => `${a}完成【${DRINKS[e.c].name}】${DRINKS[e.c].sp ? '，拿到加速標記' : ''}`, orders: () => e.got.map(([i, n]) => `${name(i)}接到 ${n} 張新訂單`).join('，'),
      extra: () => `${a}接到 1 張新訂單`, bad: () => `${a}有 ${e.n} 張訂單滑掉，變成負評`, closed: () => (e.why === 'deck' ? '牌庫空了，這輪結束就打烊' : `${a}拿到 ${C.BAD_END} 張負評，這輪結束就打烊`)
    }[e.t]();
  }
  const art = e => ({
    serve: () => cup(DRINKS[e.c].need, 'big'), up: () => `<b class="st-n">${UPS[e.k].name}</b>`, orders: () => `<b class="st-n">新訂單 +${e.got.reduce((s, x) => s + x[1], 0)}</b>`,
    bad: () => `<b class="st-n bad">負評 +${e.n}</b>`, closed: () => '<b class="st-n bad">準備打烊</b>'
  }[e.t] || (() => ''))();

  const slip = (o, cls = '') => { const d = drink(o.c); return `<div class="slip${d.sp ? ' sp' : ''}${o.at === LAST ? ' hot' : ''} ${cls}" data-o="${o.c}"><strong>${d.name}</strong><span>${d.need.map(k => svg(k)).join('')}${d.sp ? svg('rush', 'z') : ''}</span></div>`; };
  const rail = (list, ready = []) => `<div class="rail">${[1, 2, 3, 4].map(at => {
    const here = list.filter(o => o.at === at), n = here.length > 2 ? `・${here.length} 張` : '';
    return `<div class="lane${at === LAST ? ' last' : ''}"><small>${at === LAST && !n ? '4 快滑掉' : at + n}</small>${here.map(o => slip(o, ready.includes(o) ? 'ok' : '')).join('')}</div>`;
  }).join('')}</div>`;
  const stats = (g, i) => `<b>${C.score(g, i)} 分</b><span>訂單 ${g.done[i]}</span><span class="${g.bad[i] > 2 ? 'warn' : ''}">負評 ${g.bad[i]}</span><span class="rs">${svg('rush')}${g.rush[i]}</span>`;

  function foe(v, i, esc) {
    const g = v.g, p = v.players[i], on = g.turn === i;
    return `<button class="foe${on ? ' now-on' : ''}" data-seat="${i}" data-do="peek" data-c="${i}" aria-label="看 ${esc(p.name)} 的訂單和杯子"><strong><i class="who-m">${meeple(i)}</i>${esc(p.name)}${p.on ? '' : '（離線）'}</strong>
      <span class="cf-st">${stats(g, i)}</span><span class="mini" aria-hidden="true">${[1, 2, 3, 4].map(at => { const n = g.orders[i].filter(o => o.at === at).length; return `<i class="${n ? 'on' : ''}">${n || ''}</i>`; }).join('')}</span></button>`;
  }

  function board(v, live) {
    const g = v.g, seat = g.seat, m = mine(g), at = m && g.phase === 'move' ? who(g) : -1;
    const cells = BOARD.map((k, c) => {
      const can = live && canStep(g, c) && !(g.phase === 'place' && path[0] === c), n = path.flatMap((x, i) => (x === c ? [i + 1] : [])), many = C.amount(g, seat, at, c);
      const x2 = many > 1 && (g.phase !== 'place') ? `<em>×${many}</em>` : '';
      return `<button class="cell k-${k}${C.occupied(g, c) ? ' occ' : ''}${can ? ' can' : ''}${n.length ? ' on' : ''}" data-do="cell" data-c="${c}" ${can ? '' : 'disabled'} aria-label="${ITEMS[k]}${n.length ? `，第 ${n.join('、')} 步` : ''}">${svg(k)}<span>${ITEMS[k]}</span>${x2}${n.length && g.phase === 'move' ? `<b>${n.join('·')}</b>` : ''}</button>`;
    }).join('');
    const people = g.meeples.map((x, i) => `<i class="mp${i === at ? ' sel' : ''}${x.by === seat ? ' mine' : ''}" data-mp="${i}" style="left:${x.cell % 4 * 25}%;top:${(x.cell >> 2) * 25}%">${meeple(x.by)}</i>`).join('');
    return `<div class="board" role="group" aria-label="原料格">${cells}${people}</div>`;
  }

  // 三個杯子，右邊是「倒掉」和「先不出」。
  function bar(g, live) {
    const now = cupsNow(g), pouring = live && g.phase === 'pour', ready = setting(g) ? [] : C.matches(g.orders[g.seat], now), next = pouring ? g.tokens[pick] : null;
    return `<div class="cups">${now.map((c, i) => {
      const o = ready[i], fit = pouring && next && to[pick] == null && c.length < CUP_MAX && fits(g, [...c, next]);
      return `<div class="cupline${o && !hold.includes(i) ? ' done' : ''}"><button class="cupb${fit ? ' fit' : ''}" data-do="cup" data-c="${i}" ${pouring && next && to[pick] == null ? '' : 'disabled'} aria-label="第 ${i + 1} 杯">${cup(c)}</button>
        <div>${o ? `<span class="nm">${drink(o.c).name}</span>` : ''}${pouring && o ? btn('hold', hold.includes(i) ? '出杯' : '留著', true, 'sm', i) : ''}${pouring && c.length ? btn('dump', '倒掉', true, 'sm', i) : ''}</div></div>`;
    }).join('')}</div>`;
  }

  // 上面那條：輪到誰、現在要做什麼。
  function headline(v, esc) {
    const g = v.g, name = namer(v, esc)(g.turn).trim(), icons = g.tokens.map(k => svg(k)).join('');
    if (!mine(g)) return g.phase === 'place' ? `等${name}放米寶` : g.phase === 'pour' ? `${name}拿到 ${icons} 正在倒` : `輪到${name}移動`;
    if (v.busy) return '送出中…';
    if (g.phase === 'place') return path.length ? `從${ITEMS[BOARD[path[0]]]}開始？` : '輪到你，選一格放米寶';
    if (g.phase === 'move') {
      const most = STEPS + g.rush[g.seat], n = path.length;
      if (!n) return `輪到你，走 1 到 ${STEPS} 格${g.rush[g.seat] ? `，加速可到 ${most}` : ''}`;
      if (n > STEPS) return `走 ${n} 格，用 ${n - STEPS} 個加速標記`;
      return stop(g) || `走 ${n} 格${n < STEPS ? `，還能走 ${STEPS - n} 格` : g.rush[g.seat] ? '，再走要用加速標記' : ''}`;
    }
    if (g.tokens.length && to[pick] == null) return `點杯子，把${ITEMS[g.tokens[pick]]}放進去`;
    const out = setting(g) ? 0 : C.matches(g.orders[g.seat], cupsNow(g), hold).filter(Boolean).length;
    return out ? `可以完成 ${out} 張訂單` : '都放好了，點原料可以收回';
  }

  function controls(v) {
    const g = v.g, free = !v.busy;
    if (g.phase === 'place') return { tray: '', acts: btn('put', '放這裡', free && path.length, 'go') };
    if (g.phase === 'move') {
      const got = path.length ? C.tokensOf(g, g.seat, who(g), path) : [], two = g.meeples.filter(m => m.by === g.seat).length > 1;
      const bot = `${btn('ups', `升級${g.done[g.seat] >= UP_COST && !g.upped ? ' !' : ''}`, true, g.done[g.seat] >= UP_COST && !g.upped ? 'hey' : '')}${path.length ? btn('back', '退一步', free) : two ? btn('swap', '換米寶', free) : ''}${btn('go', '走這條', free && path.length && !stop(g), 'go')}`;
      return { tray: got.length ? `<small>會拿到</small>${got.map(k => `<span class="tk">${svg(k)}</span>`).join('')}` : `<small>點亮起來的格子，走過就拿原料</small>`, acts: bot };
    }
    const all = to.every(x => x != null);
    return {
      tray: g.tokens.map((k, i) => `<button class="tk${i === pick && to[i] == null ? ' sel' : ''}${to[i] != null ? ' used' : ''}" data-do="token" data-c="${i}" ${free ? '' : 'disabled'} aria-label="${ITEMS[k]}${to[i] == null ? '' : `，${to[i] < 0 ? '不要了' : `在第 ${to[i] + 1} 杯`}，點一下收回`}">${svg(k)}${to[i] === -1 ? '<b>✕</b>' : ''}</button>`).join(''),
      acts: `${btn('undo', '退一步', free && past.length)}${btn('toss', '這份不要', free && !all)}${btn('pour', setting(g) ? '放好了' : C.matches(g.orders[g.seat], cupsNow(g), hold).some(Boolean) ? '出杯' : '結束回合', free && all, 'go')}`
    };
  }

  function dialog(v, esc) {
    const g = v.g;
    if (sheet == null) return '';
    let title, body;
    if (sheet === 'ups') {
      const can = mine(g) && g.phase === 'move' && !path.length && !g.upped && g.done[g.seat] >= UP_COST && !v.busy, mineUps = g.ups[g.seat];
      title = '升級';
      body = `<p>${g.upped ? '這回合已經升級過了。' : `用掉 ${UP_COST} 張完成的訂單，啟動一種效果。你有 ${g.done[g.seat]} 張。`}${path.length ? '要在移動之前升級，先退回起點。' : ''}</p><p class="fine">少 ${UP_COST} 分、多 2 分，之後每回合都有效。</p>
        ${Object.entries(UPS).map(([k, u]) => `<div class="up"><span><strong>${u.name}</strong>${u.text}</span>${mineUps.includes(k) ? '<em>已啟動</em>' : btn('up', '啟動', can, 'go', k)}</div>`).join('')}`;
    } else {
      const i = sheet;
      title = `${esc(v.players[i].name)}`;
      body = `<p class="cf-st">${stats(g, i)}</p><div class="peek">${g.cups[i].map(c => cup(c)).join('')}</div>${rail(g.orders[i])}<p class="fine">${g.ups[i].length ? `升級：${g.ups[i].map(k => UPS[k].name).join('、')}` : '還沒升級'}</p>`;
    }
    return `<div class="cf-ask" role="dialog" aria-modal="true" aria-label="${title}"><div class="box"><h2>${title}</h2>${body}${btn('shut', '關閉')}</div></div>`;
  }

  function table(v, { esc, status, leave }) {
    const g = v.g, n = v.players.length, m = mine(g) && v.phase === 'play', live = m && !v.busy, c = m ? controls(v) : null, name = namer(v, esc);
    const ready = setting(g) ? [] : C.matches(g.orders[g.seat], cupsNow(g), hold).filter(Boolean);
    return `<div id="table" class="cafe stages"><div class="bag"></div>
      <div class="bar"><span class="cf-st"><i class="who-m">${meeple(g.seat)}</i>${stats(g, g.seat)}</span><span class="left${g.deckLeft < 10 ? ' warn' : ''}">${g.closed ? '最後一輪' : `牌庫 ${g.deckLeft}`}</span>${leave}</div>
      <div class="foes">${Array.from({ length: n - 1 }, (_, k) => foe(v, (g.seat + 1 + k) % n, esc)).join('')}</div>
      ${root.Stage.now(status || headline(v, esc), m)}
      <div class="shop">${board(v, live)}${bar(g, live)}</div>
      ${root.Stage.logs(g.log.map(e => sentence(e, name).trim()), logOpen, '準備開店')}
      <section class="me st-floor${m ? ' turn' : ''}" data-seat="${g.seat}" aria-label="你的訂單">${rail(g.orders[g.seat], ready)}
      ${m ? `<div class="tray">${c.tray}</div><div class="acts">${c.acts}</div>` : ''}</section>${dialog(v, esc)}</div>`;
  }

  // 訂單往下滑：記住每張訂單上次的位置，換了位置就從原本的地方滑過去。
  let spots = new Map(), slides = new Map();
  function slide(el, now) {
    const next = new Map();
    el.querySelectorAll('.me .slip').forEach(x => {
      const k = x.dataset.o, p = { x: x.offsetLeft, y: x.offsetTop }, old = spots.get(k);
      next.set(k, p);
      if (spots.size && (!old || Math.abs(old.x - p.x) + Math.abs(old.y - p.y) > 4)) slides.set(k, old ? { x: old.x - p.x, y: old.y - p.y, at: now } : { x: 0, y: -70, fresh: true, at: now });
      const s = slides.get(k);
      if (!s || now - s.at > 420) return;
      x.animate([{ transform: `translate(${s.x}px,${s.y}px)`, opacity: s.fresh ? 0 : 1 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.3,1.3,.6,1)' }).currentTime = now - s.at;
    });
    spots = next;
  }
  // 米寶沿著路線一格一格走，走進的每一格飛出拿到的原料。
  function stroll(el, now) {
    if (!walk) return;
    const { e, at, seat } = walk, t = now - at, all = e.path.length * STEP_MS, x = el.querySelector(`[data-mp="${e.me}"]`), box = el.querySelector('.board');
    if (t > all + 700 || !x) { walk = null; return; }
    const w = x.offsetWidth, h = x.offsetHeight, end = e.path.at(-1), off = c => `translate(${(c % 4 - end % 4) * w}px,${((c >> 2) - (end >> 2)) * h}px)`;
    if (t < all) {
      x.classList.add('walk');
      x.animate([e.from, ...e.path].flatMap((c, i, a) => (i ? [{ transform: off(c) }, ...(i < a.length - 1 ? [{ transform: off(c) }] : [])] : [{ transform: off(c) }])).map((f, i, a) => ({ ...f, offset: a.length < 2 ? 0 : i === 0 ? 0 : Math.min(1, (Math.ceil(i / 2) - (i % 2 ? 0.25 : 0)) / e.path.length) })), { duration: all, easing: 'linear' }).currentTime = t;
    }
    const goal = el.querySelector(e.by === seat ? '.cups' : `[data-seat="${e.by}"]`)?.getBoundingClientRect(), b = box.getBoundingClientRect();
    e.path.forEach((c, i) => {
      const s = document.createElement('i'), left = (c % 4 + 0.5) * b.width / 4, y = ((c >> 2) + 0.5) * b.height / 4;
      s.className = 'fly'; s.innerHTML = svg(BOARD[c]); s.style.cssText = `left:${left}px;top:${y}px`;
      box.append(s);
      const run = s.animate([{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-90%) scale(1.5)', opacity: 1, offset: 0.35 }, { transform: goal ? `translate(${goal.left + goal.width / 2 - b.left - left}px,${goal.top + goal.height / 2 - b.top - y}px) scale(.7)` : 'translate(-50%,-150%)', opacity: 0 }], { duration: 700, delay: (i + 0.75) * STEP_MS, fill: 'both', easing: 'ease-in-out' });
      run.currentTime = t; run.onfinish = () => s.remove();
    });
  }

  C.ui = {
    again: true, quiet: true, hint: '你的手機負責發訂單，玩的時候請讓畫面開著。人不夠可以加電腦。', start: '開店', table,
    update(v, fresh, context) {
      const { esc } = context(), g = v.g, over = v.phase === 'over';
      root.Stage.update(v.phase === 'play' || over ? v : {}, { cls: 'cafe', art, say: e => sentence(e, namer(v, esc)).trim(), mine: '選路線，拿原料' });
      if (v.phase !== 'play') { reset(); step = null; sheet = null; logOpen = false; walk = null; spots = new Map(); slides = new Map(); return; }
      if (v.step === step) return;
      const first = step == null, e = g.log.at(-1);
      step = v.step; reset(g);
      if (mine(g) || sheet === 'ups') sheet = null;
      walk = !first && g.mark < g.logged && e?.t === 'walk' ? { e, at: Date.now(), seat: g.seat } : null;
    },
    drawn(el) {
      const list = el.querySelector('.me .rail');
      if (list) { list.scrollTop = top; list.onscroll = () => { top = list.scrollTop; }; }
      if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      const now = Date.now(); slide(el, now); stroll(el, now);
    },
    over(v, esc) {
      const g = v.g, rows = v.players.map((p, i) => ({ ...p, i })).sort((a, b) => g.winners.includes(b.i) - g.winners.includes(a.i) || C.score(g, b.i) - C.score(g, a.i) || g.done[b.i] - g.done[a.i]);
      const won = g.winners.includes(v.seat), team = g.winners.map(i => (i === v.seat ? '你' : esc(v.players[i].name))).join('、');
      return `<h1>${won && g.winners.length === 1 ? '你贏了' : `${team} 贏了`}</h1><p>${g.closed === 'deck' ? '訂單全部發完，打烊。' : `有人拿到 ${C.BAD_END} 張負評，打烊。`}</p>
        <table class="cf-end"><thead><tr><th>第 ${v.round} 局</th><th>訂單</th><th>升級</th><th>負評</th><th>得分</th><th>贏</th></tr></thead><tbody>${rows.map(p => `<tr><td>${p.i === v.seat ? '你' : esc(p.name)}</td><td>${g.done[p.i]}</td><td>${g.ups[p.i].length ? '+' + g.ups[p.i].length * 2 : 0}</td><td>${g.bad[p.i] ? '−' + g.bad[p.i] : 0}</td><td><strong>${C.score(g, p.i)}</strong></td><td>${p.score}</td></tr>`).join('')}</tbody></table>
        <p class="soft">同分時先比完成的訂單，再比加速標記。「贏」是累計贏了幾局。</p>`;
    },
    actions: {
      cell(ctx, b) { const g = ctx.view.g, c = +b.dataset.c; if (!mine(g) || !canStep(g, c)) return; path = g.phase === 'place' ? [c] : [...path, c]; ctx.clear(); },
      back(ctx) { path = path.slice(0, -1); ctx.clear(); },
      swap(ctx) { const g = ctx.view.g, own = g.meeples.flatMap((m, i) => (m.by === g.seat ? [i] : [])); me = own.find(i => i !== who(g)); path = []; ctx.clear(); },
      put(ctx) { ctx.send({ type: 'place', cell: path[0] }); },
      go(ctx) { ctx.send({ type: 'move', me: who(ctx.view.g), path }); },
      // 點還沒放的是選它，點放過的是只收回這一份。
      token(ctx, b) {
        pick = +b.dataset.c;
        if (to[pick] !== null) { save(); const i = to[pick]; to[pick] = null; hold = hold.filter(x => x !== i); }
        ctx.clear();
      },
      cup(ctx, b) {
        const g = ctx.view.g, i = +b.dataset.c;
        if (to[pick] !== null) return;
        if (cupsNow(g)[i].length >= CUP_MAX) return ctx.say(`一杯最多放 ${CUP_MAX} 份，先倒掉`);
        save(); to[pick] = i; hold = hold.filter(x => x !== i); advance(); ctx.clear();
      },
      toss(ctx) { save(); to[pick] = -1; advance(); ctx.clear(); },
      dump(ctx, b) {
        const i = +b.dataset.c;
        save();
        if (ctx.view.g.cups[ctx.view.seat][i].length && !dump.includes(i)) dump.push(i);
        to = to.map(x => (x === i ? null : x)); hold = hold.filter(x => x !== i); advance(); ctx.clear();
      },
      hold(ctx, b) { const i = +b.dataset.c; save(); hold = hold.includes(i) ? hold.filter(x => x !== i) : [...hold, i]; ctx.clear(); },
      undo(ctx) { if (past.length) ({ to, dump, hold, pick } = past.pop()); ctx.clear(); },
      pour(ctx) { ctx.send({ type: 'pour', to, dump, hold }); },
      ups(ctx) { sheet = 'ups'; ctx.draw(); },
      up(ctx, b) { sheet = null; ctx.send({ type: 'up', k: b.dataset.c }); ctx.draw(); },
      peek(ctx, b) { sheet = +b.dataset.c; ctx.draw(); },
      shut(ctx) { sheet = null; ctx.draw(); },
      log(ctx) { logOpen = !logOpen; ctx.draw(); }
    },
    rules: ['2 到 4 人各開一間飲料店，移動米寶拿原料、調飲料出單，再把新訂單丟給別人。分數最高的人贏。',
      `輪到你時走 1 到 ${STEPS} 格，每走進一格就拿那格的原料。只能走上下左右，可以經過別的米寶，但不能停在同一格。`,
      `把拿到的原料放進 ${CUPS} 個杯子，也可以不要，或把整杯倒掉。按下完成之後，杯子裡的就不能再調整。`,
      '杯子裡的原料和訂單完全一樣就能出單，那一杯會清空。',
      '你完成幾張，下兩位玩家就各接幾張新訂單。',
      '回合結束時，你沒完成的訂單都往下滑一格。從第 4 格滑出去就變成負評，並拿 1 個加速標記。',
      '有閃電的是特殊訂單，完成拿 1 個加速標記。移動時用 1 個可以多走 1 格，不限個數。',
      `移動之前可以用 ${UP_COST} 張完成的訂單換一種升級：${Object.values(UPS).map(u => `${u.name}（${u.text}）`).join('、')}。加倍可以疊。`,
      `牌庫抽空，或有人拿到 ${C.BAD_END} 張負評，就玩到起始玩家的上一位為止。`,
      '計分：完成的訂單每張 1 分，升級每種 2 分，負評每張扣 1 分。同分先比完成的訂單，再比加速標記。',
      '兩人玩時每人有兩個米寶，每回合選一個移動。新訂單只丟給對方，自己回合結束也會再接 1 張。']
  };
  function advance() { if (to[pick] !== null) pick = Math.max(0, to.indexOf(null)); }
})(globalThis);
