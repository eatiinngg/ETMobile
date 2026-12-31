// 出牌演出：把牌局紀錄（g.log）裡新發生的事一件一件放大演出來，紅包保衛戰、BANG! 和胡鬧咖啡廳共用。
// 牌局要有 logged（紀錄總數）、mark（這個動作之前的紀錄數）、turns（第幾個回合）。
// 演出不擋操作，點一下畫面就跳過目前這一段。
(function (root) {
  const MS = { play: 1500, gear: 1200, judge: 1500, out: 2000, steal: 1300, lose: 1300, hurt: 1100, block: 1000, saved: 1100, mine: 1300, choose: 900, drop: 0, late: 0,
    serve: 1300, up: 1300, orders: 1100, bad: 1500, closed: 1600, place: 0, walk: 0, extra: 0 };
  const ms = e => MS[e.t] ?? 1000;
  // 電腦下一步要等這個動作演完，大家才跟得上。e.wait 是遊戲自己在桌面上演的時間。回傳正常等待時間的倍數。
  const pace = g => {
    const n = Math.min(g.log.length, (g.logged || 0) - (g.mark || 0));
    return Math.max(1, (n > 0 ? g.log.slice(-n) : []).reduce((t, e) => t + ms(e) + (e.wait || 0), 0) / 1100 + 0.2);
  };

  let queue = [], node = null, veil = null, marks = [], timer = 0, round = null, seen = 0, turns = 0, o = null;
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const spot = i => document.querySelector(`#app [data-seat="${i}"]`)?.getBoundingClientRect();
  const wipe = () => { clearTimeout(timer); timer = 0; node?.remove(); node = null; marks.forEach(m => m.remove()); marks = []; };
  const clear = () => { queue = []; wipe(); veil?.remove(); veil = null; };
  // 在某個人的位置疊一個框，畫面重畫也不會被蓋掉。
  function mark(i, cls, text = '') {
    const r = spot(i);
    if (!r) return;
    const m = document.createElement('div');
    m.className = 'st-mark ' + cls; m.textContent = text; m.setAttribute('aria-hidden', 'true');
    m.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;font-size:${Math.min(40, r.height * 0.7)}px`;
    document.body.append(m); marks.push(m);
    if (cls === 'hit' && !still()) m.animate([0, -7, 7, -5, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), 350);
  }
  function run() {
    wipe();
    const e = queue.shift();
    // 離開房間後就不演了。
    if (!e || !(veil || document.querySelector('#app .stages'))) return clear();
    const time = ms(e) * (queue.length > 3 ? 0.5 : 1), floor = document.querySelector('#app .st-floor')?.getBoundingClientRect().top;
    node = document.createElement('div');
    node.className = `stage ${o.cls} t-${e.t}`; node.setAttribute('aria-hidden', 'true');
    node.innerHTML = `<div class="st-art">${e.t === 'mine' ? '<b class="st-n">輪到你了</b>' : o.art(e)}</div><p>${e.t === 'mine' ? o.mine || '現在換你出牌' : o.say(e)}</p>`;
    document.body.append(node);
    // 說明的底邊貼著手牌區，盡量不擋到其他玩家。
    node.style.top = (floor ? Math.max(8, floor - 6 - node.offsetHeight) : (innerHeight - node.offsetHeight) / 2) + 'px';
    const art = node.firstElementChild, a = art.getBoundingClientRect(), x = a.left + a.width / 2, y = a.top + a.height / 2, go = (i, near) => { const r = spot(i); return r ? `translate(${r.left + r.width / 2 - x}px,${r.top + r.height / 2 - y}px) scale(${near})` : 'scale(.6)'; };
    if (e.t === 'hurt') mark(e.by, 'hit', `−${e.n}`);
    else if (e.t !== 'mine') { if (e.by != null) mark(e.by, 'by'); if (e.to != null) mark(e.to, 'to'); }
    if (!still()) {
      node.lastElementChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, delay: 150, fill: 'backwards' });
      const from = e.t === 'mine' || e.by == null ? 'scale(.4)' : go(e.t === 'steal' ? e.to : e.by, 0.25);
      art.animate([{ transform: from, opacity: 0.3 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.8 }, { transform: 'none' }], { duration: Math.min(380, time / 2), easing: 'ease-out' });
      const end = e.t === 'steal' ? e.by : e.t === 'gear' ? e.by : e.to;
      art.animate([{ transform: 'none', opacity: 1 }, { transform: end != null ? go(end, 0.25) : 'scale(.9)', opacity: 0 }], { duration: 260, delay: time - 260, easing: 'ease-in', fill: 'forwards' });
    }
    timer = setTimeout(run, time);
  }
  // 每次收到新畫面時呼叫。opts：cls 樣式範圍、art(e) 大圖、say(e) 說明、busy 正要自己回應（有自己的選單，不用演）、mine 輪到自己時的說明。
  function update(v, opts) {
    const g = v.g, key = v.code + v.round;
    if (!g || !g.log) { clear(); round = null; return; }
    o = opts;
    const total = g.logged || 0;
    // 中途才進來或重新整理：不補演之前的事。
    if (key !== round) { clear(); const early = total <= 1 && v.phase === 'play'; round = key; seen = early ? 0 : total; turns = early ? 0 : g.turns; }
    const fresh = Math.min(g.log.length, total - seen), mine = g.turns !== turns && g.turn === g.seat && g.phase !== 'pick' && v.phase === 'play';
    seen = total;
    if (g.phase !== 'pick') turns = g.turns;
    if (opts.busy || document.hidden) return clear();
    const add = fresh > 0 ? g.log.slice(-fresh).filter(ms) : [];
    // 分出勝負的最後幾步，先在黑底上演完，再露出結算。
    if (v.phase === 'over' && add.length) {
      clear(); add.splice(0, add.length - 4);
      veil = document.createElement('div'); veil.className = 'st-veil'; document.body.append(veil);
    }
    if (mine) add.push({ t: 'mine' });
    if (!add.length) return;
    queue = [...queue, ...add].slice(-8);
    // 等新畫面畫好，才知道每個人在哪裡。
    if (!timer) timer = setTimeout(run, 30);
  }
  document.addEventListener('pointerdown', () => { if (veil) clear(); else if (node) run(); });

  // 輪到誰的橫條，和一行紀錄（點開看之前的）。
  const now = (text, mine, cls = '') => `<div class="now ${cls}${mine ? ' mine' : ''}" role="status">${text}</div>`;
  const logs = (list, open, none = '還沒有人出牌') => `<button class="log1" data-do="log" aria-expanded="${open}">${list.at(-1) || none}</button>${open ? `<div class="logs"><ul aria-label="戰況">${list.map(s => `<li>${s}</li>`).join('')}</ul><button data-do="log">關閉</button></div>` : ''}`;

  root.Stage = { update, clear, pace, now, logs };
})(globalThis);
