// 過年紅包保衛戰的畫面。圖在 img/：牌、身份、牌背、角色（c- 開頭）是 288px，s- 開頭是裝備、身份、角色的小圖示。
(function (root) {
  const E = root.Games.envelope, { CARDS, TYPES, ROLES, CHARS, SETUP } = E;
  const INFO = {
    luck: '指定距離內的人，對方沒出「太客氣了」就扣 1 紅包。每回合限 1 張', polite: '被恭喜發財時打出，就不會扣紅包',
    sneak: '自己補 1 紅包，紅包歸零時也能保命', borrow: '搶走距離 1 的人一張手牌或裝備', age: '讓任何一個人棄掉一張手牌或裝備',
    group: '其他人都要打出「恭喜發財」，否則扣 1 紅包', dinner: '所有人都補 1 紅包', far: '裝備：別人看你的距離 +1',
    near: '裝備：你看別人的距離 -1', horn: '裝備：恭喜發財可以打到距離 2', phone: '裝備：恭喜發財可以打到距離 3'
  };
  const GOAL = { lord: '淘汰所有討債親戚和黑心堂哥', heir: '幫金主淘汰討債親戚和黑心堂哥', debt: '讓金主出局', cousin: '活到最後，只剩你一個人' };
  const SIDE = { lord: '金主陣營', debt: '討債親戚', cousin: '黑心堂哥' };

  const img = f => `<img src="envelope/img/${f}.webp" alt="" decoding="sync" draggable="false">`;
  const icon = t => img('s-' + t);
  const FOLK = Object.keys(CHARS).map(c => 'c-' + c);
  // 進房間就先把圖抓好並留著，畫面重畫時才不會閃。
  let kept;
  const preload = () => { kept ||= [...TYPES, ...Object.keys(ROLES), 'back', ...FOLK, ...['far', 'near', 'horn', 'phone', ...Object.keys(ROLES), ...FOLK].map(t => 's-' + t)].map(f => Object.assign(new Image(), { src: `envelope/img/${f}.webp` })); };
  const face = t => `${img(t)}<span${CARDS[t].name.length > 6 ? ' class="long"' : ""}>${CARDS[t].name}</span>`;
  const btn = (id, text, on = true, cls = '', extra = '') => `<button data-do="${id}" ${extra} class="${cls}" ${on ? '' : 'disabled'}>${text}</button>`;
  const money = (hp, max) => `<span class="money" role="img" aria-label="紅包 ${hp} 個，上限 ${max}">${Array.from({ length: max }, (_, i) => `<i${i < hp ? '' : ' class="no"'}></i>`).join('')}</span>`;
  const ordered = g => TYPES.flatMap(t => g.hand.filter(c => c === t));

  // picked：選到的手牌位置（排序後）。mode：要棄牌（drop）或選拿哪張（from）。
  let picked = [], mode = null, target = null, peek = false, about = null, peekTimer, step = null, stepAt = 0, handKey = '', phase = '', left = 0;
  const reset = () => { picked = []; mode = null; target = null; about = null; };
  const extra = g => Math.max(0, g.hand.length - g.hp[g.seat]);
  const myTurn = g => g.phase === 'turn' && g.turn === g.seat;
  const asked = g => (g.phase === 'react' && g.ask.left.includes(g.seat)) || (g.phase === 'save' && g.ask.save === g.seat);
  const chosen = g => (mode === 'drop' ? null : ordered(g)[picked[0]] || null);
  const aims = g => { const c = chosen(g); return myTurn(g) && c && CARDS[E.kindOf(g, c)].target && !E.playable(g, c) ? E.targets(g, c) : null; };

  // 牌的說明。角色能力會改變用法的牌，說明也跟著改。
  const info = (g, c) => {
    const k = E.kindOf(g, c), me = g.chars?.[g.seat];
    let s = INFO[k];
    if (k === 'luck' && me === 'toast') s = s.replace('每回合限 1 張', '每回合不限張數');
    if (k === 'luck' && me === 'proud') s = s.replace('沒出「太客氣了」', '沒出 2 張「太客氣了」');
    return k !== c ? `當「${CARDS[k].name}」用：${s}` : c === 'luck' && me === 'sales' ? s + '。也能當「太客氣了」' : s;
  };
  const healing = g => g.chars?.[g.seat] === 'granny' && myTurn(g) && chosen(g) && !g.healed && g.hp[g.seat] < g.max[g.seat] && g.alive.filter(Boolean).length > 2;

  function sentence(e, who) {
    const a = e.by != null ? who(e.by) : '', b = e.to != null ? who(e.to) : '', c = e.card ? `【${CARDS[e.card].name}】` : '一張手牌';
    return {
      play: () => (b ? `${a}對${b}打出${c}！` : `${a}打出${c}`), gear: () => `${a}裝備了${c}`, block: () => `${a}用${c}擋掉了`,
      heal: () => `${a}棄 1 張牌，補 1 紅包`, otaku: () => `${a}越挫越勇，抽 1 張牌`,
      hurt: () => `${a}扣了 1 紅包`, saved: () => `${a}用【偷塞紅包】保住了`, late: () => '時間到',
      out: () => `${a}出局，身份是${ROLES[e.role]?.name}`, reward: () => `${a}淘汰討債親戚，抽 3 張牌`, penalty: () => `${a}誤傷乖孫，棄掉所有牌`,
      steal: () => `${a}從${b}那裡拿走${c}`, lose: () => `${a}被棄掉${c}`, drop: () => `${a}棄掉 ${e.n} 張牌`
    }[e.t]();
  }
  const namer = (v, esc) => i => (i === v.g.seat ? '你' : ` ${esc(v.players[i].name)} `);

  // 其他人照座位順時針圍一圈：左下、左上、右上、右下。數字是 [列, 欄]。
  const RING = { 3: [[2, 1], [1, 2], [2, 3]], 4: [[2, 1], [1, 1], [1, 3], [2, 3]], 5: [[2, 1], [1, 1], [1, 2], [1, 3], [2, 3]], 6: [[3, 1], [2, 1], [1, 1], [1, 3], [2, 3], [3, 3]] };
  function foe(v, i, spot, list, esc) {
    const p = v.players[i], g = v.g, out = !g.alive[i], can = list?.includes(i);
    const acting = !out && (g.phase === 'react' ? g.ask.left.includes(i) : g.phase === 'save' ? g.ask.save === i : g.turn === i);
    const role = g.roles[i], st = !p.on ? '離線' : can ? '點我' : acting && g.ask ? '回應中' : g.alive[g.seat] ? `距離 ${E.distance(g, g.seat, i)}` : '';
    const gear = g.gear[i].map(c => `<span title="${CARDS[c].name}">${icon(c)}</span>`).join('');
    // 有角色時：沒公開身份只寫角色，金主兩個都寫，出局的只寫身份。
    const c = g.chars?.[i], tag = role ? (c && !out ? `${ROLES[role].name}・${CHARS[c].name}` : icon(role) + ROLES[role].name) : c ? CHARS[c].name : '身份未公開';
    const inner = `<strong>${esc(p.name)}</strong><div class="who${role ? ' known' : c ? ' chr' : ''}">${tag}</div><div class="chp">${c ? icon('c-' + c) : ''}${money(g.hp[i], g.max[i])}</div><div class="st">${out ? '已出局' : g.counts[i] + ' 張牌'}${st && !out ? '・' + st : ''}</div><div class="gear">${gear}</div>`;
    const cls = `foe${acting ? ' turn' : ''}${out ? ' out' : ''}${can ? ' can' : list ? ' cannot' : ''}`, at = `style="grid-area:${spot.join('/')}"`;
    return can ? `<button class="${cls}" ${at} data-do="target" data-c="${i}">${inner}</button>` : c ? `<button class="${cls}" ${at} data-do="about" data-c="${i}" aria-pressed="${about === i}">${inner}</button>` : `<div class="${cls}" ${at}>${inner}</div>`;
  }

  function sheet(v, esc) {
    const g = v.g, free = !v.busy, who = namer(v, esc);
    if (!asked(g)) return '';
    const saving = g.phase === 'save', use = saving ? (g.hand.includes('sneak') ? ['sneak'] : null) : E.cover(g, g.hand, g.seat), has = !!use, two = !saving && g.ask.count > 1, from = who(g.turn).trim();
    const names = has ? [...new Set(use)].map(c => `「${CARDS[c].name}」${use.filter(x => x === c).length > 1 ? ' × 2' : ''}`).join('和') : '';
    const title = saving ? '你的紅包歸零了！' : g.ask.card === 'luck' ? `${from}對你說【恭喜發財】！` : `${from}在家族群組討紅包！`;
    const text = saving ? '要打出「偷塞紅包」保命嗎？不打就出局。' : `${two ? `${from}是姑丈，要 2 張「太客氣了」才能擋。` : ''}${has ? `打出${names}就不會扣紅包。` : `你的「${CARDS[g.ask.need].name}」${two ? '不夠' : '沒了'}，只能給了。`}`;
    return `<div class="ask" role="dialog" aria-modal="true" aria-label="${title}"><div class="box">
      ${g.timer ? '<div class="timer"><i></i></div>' : ''}<div class="art">${img(saving ? 'sneak' : g.ask.card)}</div>
      <h2>${title}</h2><p>${text}</p><p>你現在有 ${money(g.hp[g.seat], g.max[g.seat])}</p>
      ${has ? btn('yes', `打出${names.replace(/[「」]/g, '')}`, free, 'go') : ''}${btn('no', saving ? '不打，出局' : '扣 1 紅包', free, has ? '' : 'go')}</div></div>`;
  }

  function mine(v, esc) {
    const g = v.g, who = namer(v, esc), free = !v.busy, cards = ordered(g), c = chosen(g);
    const hand = `<div class="eh">${cards.map((t, i) => `<button class="kc${picked.includes(i) ? ' on' : ''}${myTurn(g) && mode !== 'drop' && E.playable(g, t) ? ' dim' : ''}" data-do="card" data-c="${i}" aria-pressed="${picked.includes(i)}">${face(t)}</button>`).join('') || '<p class="say">沒有手牌</p>'}</div>`;
    const wait = !g.ask ? `${who(g.turn).trim()}的回合` : `等${(g.phase === 'save' ? [g.ask.save] : g.ask.left).map(who).join('、').replace(/\s+/g, ' ')}回應`;
    const why = c && E.playable(g, c), aim = c && CARDS[E.kindOf(g, c)].target;
    const acts = `<div class="acts">${healing(g) ? btn('heal', '棄牌補 1', free) : ''}${btn('play', aim && !why ? '選一個人' : CARDS[c]?.gear ? '裝備' : '出牌', free && c && !why && !aim, 'go')}${btn('end', '結束回合', free, c ? '' : 'go')}</div>`;
    if (!g.alive[g.seat]) return { tip: `你出局了。${wait}`, html: '' };
    if (about != null && g.chars && !c) {
      const k = CHARS[g.chars[about]];
      return { tip: `${about === g.seat ? '你' : esc(v.players[about].name)}是${k.name}（${k.trait}）：${k.skill}`, html: hand + (myTurn(g) ? acts : '') };
    }
    if (g.look) return {
      tip: `選 1 張放回牌堆，其他 2 張留著。${cards.length ? `手上有${[...new Set(cards)].map(t => CARDS[t].name + (cards.filter(x => x === t).length > 1 ? `×${cards.filter(x => x === t).length}` : '')).join('、')}` : ''}`,
      html: `<div class="eh pick">${g.look.map(t => `<button class="kc" data-do="keep" data-c="${t}" ${free ? '' : 'disabled'}>${face(t)}</button>`).join('')}</div>`
    };
    if (!myTurn(g)) return { tip: c ? info(g, c) : wait, html: hand };
    if (mode === 'drop') {
      const n = extra(g);
      return { tip: `手牌不能比紅包多，選 ${n} 張棄掉（已選 ${picked.length}）`, html: hand + `<div class="acts">${btn('cancel', '取消')}${btn('drop', '棄牌並結束', free && picked.length === n, 'go')}</div>` };
    }
    if (mode === 'from') return {
      tip: `${c === 'age' ? '要棄掉' : '要拿'}${who(target).trim()}的哪一張？`,
      html: `<div class="eh pick">${g.counts[target] ? `<button class="kc back" data-do="from" data-c="hand" ${free ? '' : 'disabled'}>${img('back')}<span>隨機手牌</span></button>` : ''}${[...new Set(g.gear[target])].map(t => `<button class="kc" data-do="from" data-c="${t}" ${free ? '' : 'disabled'}>${face(t)}</button>`).join('')}</div><div class="acts">${btn('cancel', '取消')}</div>`
    };
    const tip = !c ? '輪到你，點一張牌看說明或出牌' : why ? `${info(g, c)}（${why}）` : aim ? `${info(g, c)}。點上面亮起來的人` : info(g, c);
    return { tip, html: hand + acts };
  }

  // 開局選角色。身份先看得到，才知道要選哪個。
  function choose(v, esc) {
    const g = v.g, mine = g.chars[g.seat], one = g.offer.length === 1, left = v.players.filter((p, i) => !g.ready[i]);
    const cards = g.offer.map(c => `<div class="pc${mine === c ? ' on' : mine ? ' off' : ''}">${img('c-' + c)}<h2>${CHARS[c].name}</h2><small>${CHARS[c].trait}${CHARS[c].less ? '・紅包上限少 1' : ''}</small><p>${CHARS[c].skill}</p>${mine ? (mine === c ? '<b>已選</b>' : '') : btn('char', one ? '開始' : '選這個', !v.busy, 'go', `data-c="${c}"`)}</div>`).join('');
    return `<section class="choose">${g.timer && !mine ? '<div class="timer"><i></i></div>' : ''}<h1>${one ? '你的角色' : '選一個角色'}</h1><p>角色和身份無關，選完會公開給大家看。</p><div class="pcs">${cards}</div>
      <p class="tip" role="status">${mine ? `等${left.map(p => ` ${esc(p.name)} `).join('、').trim()}選角色` : `金主是${who1(v, esc)}`}</p></section>`;
  }
  const who1 = (v, esc) => namer(v, esc)(v.g.roles.indexOf('lord')).trim();

  function send(ctx, move) { if (ctx.send(move)) { reset(); ctx.draw(); } }
  const setup = n => Object.entries(SETUP[n]).filter(x => x[1]).map(([r, k]) => `${ROLES[r].name} ${k}`).join('、');

  E.ui = {
    again: true, hint: '你的手機負責發牌，玩的時候請讓畫面開著。人不夠可以加電腦。',
    lobby(v) {
      const o = v.opts, n = v.players.length;
      if (!o) return '';
      const short = o.seats - n, deck = TYPES.map((t, i) => `<li>${img(t)}<span>${CARDS[t].name} × ${CARDS[t].count[o.seats - E.min]}<small>${INFO[t]}</small></span></li>`).join('');
      return `${v.isHost ? `<div class="games" role="group" aria-label="設定人數">${[4, 5, 6, 7].map(k => `<button class="num" data-do="seats" data-c="${k}" aria-pressed="${k === o.seats}" ${k < n ? 'disabled' : ''}>${k} 人</button>`).join('')}</div>
        <button data-do="timer" role="checkbox" aria-checked="${o.timer}" class="check"><i>${o.timer ? '✓' : ''}</i><span>回應倒數 ${E.TIMER_MS / 1000} 秒<small>時間到沒回應就扣 1 紅包</small></span></button>`
        : `<p>${o.seats} 人局，${o.timer ? `回應倒數 ${E.TIMER_MS / 1000} 秒` : '不倒數'}</p>`}
        <p class="soft">${setup(o.seats)}${short > 0 ? `。還差 ${short} 人` : ''}</p>
        <details><summary>${o.seats} 人局的牌，共 ${E.deck(o.seats).length} 張</summary><ul class="deck">${deck}</ul></details>
        <details><summary>${Object.keys(CHARS).length} 個角色，${o.seats * 2 > Object.keys(CHARS).length ? '每人隨機發 1 個' : '每人發 2 個選 1 個'}</summary><ul class="deck">${Object.entries(CHARS).map(([c, k]) => `<li>${img('c-' + c)}<span>${k.name}<small>${k.skill}${k.less ? '。紅包上限少 1' : ''}</small></span></li>`).join('')}</ul></details>`;
    },
    update(v, fresh, context) {
      preload();
      if (v.phase !== 'play') { reset(); step = null; peek = false; return; }
      const g = v.g, key = g.hand.join() + g.phase + g.turn;
      if (key !== handKey) { handKey = key; reset(); }
      if (target != null && (!aims(g)?.includes(target))) { mode = null; target = null; }
      if (v.step === step) return;
      phase = g.phase; step = v.step; stepAt = Date.now();
      if (asked(g) && navigator.userActivation?.hasBeenActive) navigator.vibrate?.([60, 60, 60]);
    },
    // 倒數條用動畫跑，畫面換新時接著原本的進度；手牌也留在原本捲到的位置。
    drawn(el) {
      const bar = el.querySelector('.timer i'), hand = el.querySelector('.eh');
      if (bar) bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: E.window({ timer: true, phase }), fill: 'forwards' }).currentTime = Date.now() - stepAt;
      if (hand) { hand.scrollLeft = left; hand.onscroll = () => { left = hand.scrollLeft; }; }
    },
    table(v, ctx) {
      const { esc, status, leave } = ctx, g = v.g, n = v.players.length, pick = g.phase === 'pick', m = pick ? null : mine(v, esc), who = namer(v, esc), list = aims(g), role = g.roles[g.seat];
      const open = peek || role === 'lord' || !g.alive[g.seat], on = myTurn(g) || asked(g) || !!g.look, char = g.chars?.[g.seat];
      const foes = pick ? '' : Array.from({ length: n - 1 }, (_, k) => foe(v, (g.seat + 1 + k) % n, RING[n - 1][k], list, esc)).join('');
      return `<div id="table" class="env"><div class="bag"></div>
      <div class="bar"><span>第 ${v.round} 局，你 ${v.players[g.seat].score} 分</span>${leave}</div>
      <button class="role" data-do="peek" aria-expanded="${open}">${open ? icon(role) : '<b>?</b>'}<span>${open ? `你是${ROLES[role].name}<small>${GOAL[role]}</small>` : '你的身份<small>點一下翻開，別讓旁邊的人看到</small>'}</span></button>${pick ? choose(v, esc) + (status ? `<div class="tip">${status}</div>` : '') + '</div>' : `
      <div class="ring r${n - 1}">${foes}<div class="hub"><div class="pile">${img('back')}<span>牌堆<br>${g.deck} 張</span></div>${g.last ? `<div class="kc sm">${face(g.last)}</div>` : '<div class="kc sm none"></div>'}</div></div>
      <ul class="klog" aria-label="戰況">${g.log.slice(-3).map(e => `<li>${sentence(e, who).trim()}</li>`).join('')}</ul>
      <section class="me${on ? ' turn' : ''}" aria-label="你的手牌">
        <div class="own">${char ? `<button class="mychr" data-do="about" data-c="${g.seat}">${icon('c-' + char)}${CHARS[char].name}</button>` : ''}${money(g.hp[g.seat], g.max[g.seat])}<div class="gear">${g.gear[g.seat].map(c => `<span>${icon(c)}${CARDS[c].name}</span>`).join('')}</div></div>
        <div class="tip" role="status">${status || m.tip}</div>${m.html}</section>${sheet(v, esc)}</div>`}`;
    },
    over(v, esc) {
      const g = v.g, won = v.players[g.seat]?.gain > 0;
      const rows = v.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.gain - a.gain || b.score - a.score);
      return `<h1>${won ? '你贏了' : SIDE[g.winner] + '贏了'}</h1><p>${won ? `${SIDE[g.winner]}獲勝。` : ''}${sentence(g.log.filter(e => e.t === 'out').at(-1), namer(v, esc)).trim()}。</p>
      <table class="roles"><thead><tr><th>身份</th><th>這局</th><th>總分</th></tr></thead><tbody>${rows.map(p => `<tr><td><div>${icon(g.roles[p.i])}<span>${p.i === g.seat ? '你' : esc(p.name)}<small>${ROLES[g.roles[p.i]].name}${g.chars ? '・' + CHARS[g.chars[p.i]].name : ''}${g.alive[p.i] ? '' : '，出局'}</small></span></div></td><td>${p.gain ? '+' + p.gain : 0}</td><td><strong>${p.score}</strong></td></tr>`).join('')}</tbody></table>`;
    },
    actions: {
      seats(ctx, b) { ctx.set({ seats: +b.dataset.c }); },
      timer(ctx) { ctx.set({ timer: !ctx.view.opts.timer }); },
      peek(ctx) {
        clearTimeout(peekTimer); peek = !peek; ctx.draw();
        if (peek) peekTimer = setTimeout(() => { peek = false; ctx.draw(); }, 4000);
      },
      char(ctx, b) { ctx.send({ type: 'pick', char: b.dataset.c }); },
      keep(ctx, b) { ctx.send({ type: 'keep', back: b.dataset.c }); },
      heal(ctx) { send(ctx, { type: 'heal', cards: [chosen(ctx.view.g)] }); },
      about(ctx, b) { const i = +b.dataset.c, now = about; if (mode !== 'drop') reset(); about = now === i ? null : i; ctx.clear(); },
      card(ctx, b) {
        about = null;
        const i = +b.dataset.c, at = picked.indexOf(i);
        if (mode === 'drop') { if (at >= 0) picked.splice(at, 1); else if (picked.length < extra(ctx.view.g)) picked.push(i); } else { mode = null; picked = at >= 0 ? [] : [i]; }
        ctx.clear();
      },
      play(ctx) { send(ctx, { type: 'play', card: chosen(ctx.view.g) }); },
      target(ctx, b) {
        const g = ctx.view.g, card = chosen(g), i = +b.dataset.c;
        if (E.kindOf(g, card) === 'luck') return send(ctx, { type: 'play', card, target: i });
        if (!g.gear[i].length) return send(ctx, { type: 'play', card, target: i, from: 'hand' });
        target = i; mode = 'from'; ctx.clear();
      },
      from(ctx, b) { send(ctx, { type: 'play', card: chosen(ctx.view.g), target, from: b.dataset.c }); },
      cancel(ctx) { reset(); ctx.clear(); },
      end(ctx) { if (!extra(ctx.view.g)) return send(ctx, { type: 'end' }); picked = []; mode = 'drop'; ctx.clear(); },
      drop(ctx) { const cards = ordered(ctx.view.g); send(ctx, { type: 'end', discard: picked.map(i => cards[i]) }); },
      yes(ctx) { ctx.send({ type: 'answer', play: true }); }, no(ctx) { ctx.send({ type: 'answer', play: false }); }
    },
    rules: ['4 到 7 人。金主公開身份並先出牌，其他人的身份保密，出局時才公開。金主 5 個紅包，其他人 4 個，歸零就出局。',
      ...Object.keys(ROLES).map(r => `${ROLES[r].name}：${GOAL[r]}。`),
      '金主出局時，只剩黑心堂哥一人活著才算堂哥贏，其他情況都算討債親戚贏。贏的陣營每人得 1 分，出局的隊友也算。',
      '開局先選角色，角色公開，和身份無關。4、5 人局每人發 2 個選 1 個，6、7 人局每人隨機發 1 個。只剩 2 人時不能主動補紅包，紅包歸零時仍可用「偷塞紅包」保命。',
      ...Object.values(CHARS).map(k => `${k.name}：${k.skill}${k.less ? '。紅包上限少 1' : ''}。`),
      '起始手牌和紅包一樣多。輪到你時自動抽 2 張，可以出很多張牌，結束時手牌不能比紅包多。',
      ...TYPES.map(t => `${CARDS[t].name}：${INFO[t]}。`),
      '距離是圓桌上較近的那一邊，跳過出局的人，再算上雙方的裝備，最小是 1。大聲公和智慧型手機只能留一個，另外兩種裝備可以疊加。',
      '淘汰討債親戚的人抽 3 張牌。金主淘汰乖孫，要棄掉所有手牌和裝備。',
      '房主可以開倒數：15 秒內沒回應就扣 1 紅包；紅包歸零時沒回應，會自動用「偷塞紅包」保命。']
  };
})(globalThis);
