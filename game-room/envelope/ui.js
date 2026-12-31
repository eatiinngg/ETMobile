// 過年紅包保衛戰的畫面。圖在 img/：牌、身份、牌背、角色（c- 開頭）是 288px，s- 開頭是裝備、身份、角色的小圖示。
(function (root) {
  const E = root.Games.envelope, { CARDS, TYPES, ROLES, CHARS, SETUP } = E, { kind, suit, rank } = E;
  const INFO = {
    luck: '指定距離內的人，對方沒出「太客氣了」就扣 1 紅包。每回合限 1 張', polite: '被恭喜發財時打出，就不會扣紅包',
    sneak: '自己補 1 紅包，紅包歸零時也能保命', borrow: '搶走距離 1 的人一張手牌，或面前的牌', age: '讓任何一個人棄掉一張手牌，或面前的牌',
    group: '其他人都要打出「恭喜發財」，否則扣 1 紅包', dinner: '所有人都補 1 紅包', far: '別人看你的距離 +1',
    near: '你看別人的距離 -1', horn: '恭喜發財可以打到距離 2', phone: '恭喜發財可以打到距離 3',
    video: '恭喜發財可以打到距離 4', live: '恭喜發財可以打到距離 5', sticker: '恭喜發財不限張數，但只打得到距離 1',
    drink: '和任何一個人輪流打出「恭喜發財」，對方先出，先出不來的人扣 1 紅包', visit: '其他人都要打出「太客氣了」，否則扣 1 紅包。不限距離，也不算這回合的恭喜發財',
    lottery: '抽 2 張牌', bonus: '抽 3 張牌', swap: '翻開和人數一樣多的牌，從你開始每人挑 1 張',
    hide: '被恭喜發財或拜年時自動判定，翻到紅心就不用給', traffic: '放到金主以外的人面前。他的回合開始時判定，翻到紅心才到得了，否則跳過那回合',
    cracker: '放在自己面前。下次輪到你時判定，翻到黑桃 2 到 9 就爆炸，扣 3 紅包；沒爆就傳給下一位'
  };
  const GOAL = { lord: '淘汰所有討債集團和內鬼', heir: '幫金主淘汰討債集團和內鬼', debt: '讓金主出局', cousin: '活到最後，只剩你一個人' };
  const SIDE = { lord: '金主陣營', debt: '討債集團', cousin: '內鬼' };

  const WHY = { hide: '假裝不在家', traffic: '返鄉塞車', cracker: '大龍炮' }, RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }, SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  // 牌的外觀：藍底藍粗框可以裝備，橘底金細框用完就丟。
  const look = c => CARDS[kind(c)].gear ? ' equip' : ' once', label = k => CARDS[k].gear ? '可裝備' : '用完就丟';
  const SMALL = TYPES.filter(t => CARDS[t].gear);

  const img = f => `<img src="envelope/img/${f}.webp" alt="" decoding="sync" draggable="false">`;
  const icon = t => img('s-' + t);
  const FOLK = Object.keys(CHARS).map(c => 'c-' + c);
  // 進房間就先把圖抓好並留著，畫面重畫時才不會閃。
  let kept;
  const preload = () => { kept ||= [...TYPES, ...Object.keys(ROLES), 'back', ...FOLK, ...[...SMALL, ...Object.keys(ROLES), ...FOLK].map(t => 's-' + t)].map(f => Object.assign(new Image(), { src: `envelope/img/${f}.webp` })); };
  const pip = c => `<b class="pip${'HD'.includes(suit(c)) ? ' red' : ''}">${RANK[rank(c)] || rank(c)}${SUIT[suit(c)]}&#xFE0E;</b>`;
  const face = c => { const { name } = CARDS[kind(c)]; return `${img(kind(c))}${pip(c)}<span${name.length > 5 ? ' class="long"' : ''}>${name}</span>`; };
  // 面前的牌。放不下名字時只留小圖示。
  const front = (list, named) => `<div class="gear${list.length > 4 ? ' many' : ''}">${list.map(c => `<span title="${CARDS[kind(c)].name}">${icon(kind(c))}${named && list.length < 3 ? CARDS[kind(c)].name : ''}</span>`).join('')}</div>`;
  const btn = (id, text, on = true, cls = '', extra = '') => `<button data-do="${id}" ${extra} class="${cls}" ${on ? '' : 'disabled'}>${text}</button>`;
  const money = (hp, max) => `<span class="money" role="img" aria-label="紅包 ${hp} 個，上限 ${max}">${Array.from({ length: max }, (_, i) => `<i${i < hp ? '' : ' class="no"'}></i>`).join('')}</span>`;
  const ordered = g => [...g.hand].sort((a, b) => TYPES.indexOf(kind(a)) - TYPES.indexOf(kind(b)) || rank(a) - rank(b));

  // picked：選到的手牌位置（排序後）。mode：要棄牌（drop）或選拿哪張（from）。
  let picked = [], mode = null, target = null, peek = false, logOpen = false, about = null, peekTimer, step = null, stepAt = 0, handKey = '', phase = '', left = 0;
  const reset = () => { picked = []; mode = null; target = null; about = null; };
  const extra = g => Math.max(0, g.hand.length - g.hp[g.seat]);
  const myTurn = g => g.phase === 'turn' && g.turn === g.seat;
  const asked = g => (g.phase === 'react' && g.ask.left.includes(g.seat)) || (g.phase === 'save' && g.ask.save === g.seat);
  const picking = g => g.phase === 'swap' && g.ask.left[0] === g.seat;
  const drawing = g => g.phase === 'draw' && g.turn === g.seat;
  const chosen = g => (mode === 'drop' ? null : ordered(g)[picked[0]] || null);
  const aims = g => {
    if (drawing(g)) return g.chars[g.seat] === 'loan' ? g.alive.flatMap((a, i) => (a && i !== g.seat && g.counts[i] ? [i] : [])) : null;
    const c = chosen(g);
    return myTurn(g) && c && CARDS[E.kindOf(g, c)].target && !E.playable(g, c) ? E.targets(g, c) : null;
  };

  // 牌的說明。角色能力會改變用法的牌，說明也跟著改。
  const info = (g, c) => {
    const k = E.kindOf(g, c), me = g.chars[g.seat];
    let s = INFO[k];
    if (k === 'luck' && (me === 'toast' || g.gear[g.seat].some(x => kind(x) === 'sticker'))) s = s.replace('每回合限 1 張', '每回合不限張數');
    if (k === 'luck' && me === 'proud') s = s.replace('沒出「太客氣了」', '沒出 2 張「太客氣了」');
    s = `【${label(kind(c))}】${s}`;
    return k !== kind(c) ? s.replace('】', `】當「${CARDS[k].name}」用：`) : k === 'luck' && me === 'sales' ? s + '。也能當「太客氣了」' : s;
  };
  const healing = g => g.chars[g.seat] === 'granny' && myTurn(g) && chosen(g) && !g.healed && g.hp[g.seat] < g.max[g.seat] && g.alive.filter(Boolean).length > 2;

  function sentence(e, who) {
    const a = e.by != null ? who(e.by) : '', b = e.to != null ? who(e.to) : '', c = e.card ? `【${CARDS[kind(e.card)].name}】` : '一張手牌', as = e.k && e.card && e.k !== kind(e.card) ? `當【${CARDS[e.k].name}】` : '';
    return {
      play: () => (b ? `${a}對${b}打出${c}${as}！` : `${a}打出${c}`), gear: () => `${a}裝備了${c}`, block: () => `${a}出了${c}`,
      judge: () => `${a}${WHY[e.why]}判定 ${e.cards.map(pip).join(' ')}，${{ hide: ['沒躲掉', '躲掉了'], traffic: ['跳過這回合', '順利到家'], cracker: ['爆炸！', '沒爆，傳給下一位'] }[e.why][+e.ok]}`,
      heal: () => `${a}棄 1 張牌，補 1 紅包`, otaku: () => `${a}越挫越勇，抽 ${e.n} 張牌`, choose: () => `${a}挑了${c}`, pack: () => `${a}打包了${b}的 ${e.n} 張牌`,
      scratch: () => `${a}亮出 ${pip(e.card)}${e.more ? '，多抽 1 張' : ''}`, bargain: () => `${a}從棄牌堆撿走${c}`,
      hurt: () => `${a}${e.card ? '被大龍炮炸到，' : ''}扣了 ${e.n} 紅包`, saved: () => `${a}用了【偷塞紅包】`, late: () => '時間到',
      out: () => `${a}出局，身份是${ROLES[e.role]?.name}`, reward: () => `${a}淘汰討債集團，抽 3 張牌`, penalty: () => `${a}誤傷帳房，棄掉所有牌`,
      steal: () => `${a}從${b}那裡拿走${c}`, lose: () => `${a}被棄掉${c}`, drop: () => `${a}棄掉 ${e.n} 張牌`
    }[e.t]();
  }
  // 演出時的大圖。
  const art = e => {
    const card = c => `<div class="kc${look(c)}">${face(c)}</div>`;
    if (e.t === 'judge') return e.cards.map(card).join('');
    if (e.t === 'out') return img(e.role);
    if (e.t === 'saved') return img('sneak');
    if (e.t === 'hurt') return `${e.card ? img(e.card) : ''}<b class="st-n">−${e.n} 紅包</b>`;
    if (e.t === 'heal') return '<b class="st-n">+1 紅包</b>';
    if (e.card) return card(e.card);
    if (e.t === 'steal') return img('back');
    return `<b class="st-n">${e.t === 'penalty' ? '手牌全丟' : `+${e.n || 3} 張牌`}</b>`;
  };
  const namer = (v, esc) => i => (i === v.g.seat ? '你' : ` ${esc(v.players[i].name)} `);

  // 其他人照座位順時針圍一圈：左下、左上、右上、右下。數字是 [列, 欄]。
  const RING = { 3: [[2, 1], [1, 2], [2, 3]], 4: [[2, 1], [1, 1], [1, 3], [2, 3]], 5: [[2, 1], [1, 1], [1, 2], [1, 3], [2, 3]], 6: [[3, 1], [2, 1], [1, 1], [1, 3], [2, 3], [3, 3]] };
  // 現在輪到誰，寫成一句話。
  const turnLine = (v, who) => {
    const g = v.g, me = g.seat;
    if (g.ask) {
      const list = g.phase === 'save' ? [g.ask.save] : g.phase === 'swap' ? [g.ask.left[0]] : g.ask.left, does = g.phase === 'swap' ? '挑禮物' : '回應';
      return list.includes(me) ? `輪到你${does}` : `等${list.map(i => who(i).trim()).join('、')}${does}`;
    }
    return g.turn === me ? '輪到你出牌' : `輪到${who(g.turn)}出牌`;
  };

  function foe(v, i, spot, list, esc) {
    const p = v.players[i], g = v.g, out = !g.alive[i], can = list?.includes(i);
    const acting = !out && (g.phase === 'react' ? g.ask.left.includes(i) : g.phase === 'swap' ? g.ask.left[0] === i : g.phase === 'save' ? g.ask.save === i : g.turn === i);
    const role = g.roles[i], st = !p.on ? '離線' : can ? '點我' : acting && g.ask ? (g.phase === 'swap' ? '挑禮物' : '回應中') : g.alive[g.seat] ? `距離 ${E.distance(g, g.seat, i)}` : '';
    const gear = front(g.gear[i]);
    // 有角色時：沒公開身份只寫角色，金主兩個都寫，出局的只寫身份。
    const c = g.chars[i], tag = role ? (c && !out ? `${ROLES[role].name}・${CHARS[c].name}` : icon(role) + ROLES[role].name) : c ? CHARS[c].name : '身份未公開';
    const inner = `<strong>${esc(p.name)}</strong><div class="who${role ? ' known' : c ? ' chr' : ''}">${tag}</div><div class="chp">${c ? icon('c-' + c) : ''}${money(g.hp[i], g.max[i])}</div><div class="st">${out ? '已出局' : g.counts[i] + ' 張牌'}${st && !out ? '・' + st : ''}</div>${gear}`;
    const cls = `foe${acting ? ' turn' : ''}${!out && g.turn === i ? ' now-on' : ''}${out ? ' out' : ''}${can ? ' can' : list ? ' cannot' : ''}`, at = `data-seat="${i}" style="grid-area:${spot.join('/')}"`;
    return can ? `<button class="${cls}" ${at} data-do="target" data-c="${i}">${inner}</button>` : c ? `<button class="${cls}" ${at} data-do="about" data-c="${i}" aria-pressed="${about === i}">${inner}</button>` : `<div class="${cls}" ${at}>${inner}</div>`;
  }

  function sheet(v, esc) {
    const g = v.g, free = !v.busy, who = namer(v, esc), { ask } = g;
    if (!asked(g)) return '';
    const saving = g.phase === 'save', need = saving ? 'sneak' : E.wants(ask), count = saving ? 1 : ask.need?.[g.seat] || 1, use = saving ? g.hand.filter(c => kind(c) === 'sneak').slice(0, 1) : E.cover(g, g.hand, g.seat);
    const names = use && [...new Set(use.map(kind))].map(k => `「${CARDS[k].name}」${use.filter(c => kind(c) === k).length > 1 ? ' × 2' : ''}`).join('和');
    const from = saving ? '' : who(ask.duel ? ask.duel.find(i => i !== g.seat) : ask.by).trim(), art = saving ? 'sneak' : ask.kind;
    const title = saving ? '你的紅包歸零了！' : { luck: `${from}對你說【恭喜發財】！`, group: `${from}在家族群組討紅包！`, visit: `${from}挨家挨戶來拜年！`, drink: ask.by === g.seat ? `${from}接招了，換你出！` : `${from}找你划拳拼酒！` }[ask.kind];
    const proud = !saving && ask.kind === 'luck' && g.chars[ask.by] === 'proud';
    const tries = !saving && (ask.kind === 'luck' || ask.kind === 'visit') ? g.log.slice(g.log.findLastIndex(e => e.t === 'play')).filter(e => e.t === 'judge' && e.by === g.seat) : [];
    const text = saving ? (g.short > 1 ? `要連續打出 ${g.short} 張「偷塞紅包」才能保命。` : '要打出「偷塞紅包」保命嗎？不打就出局。')
      : `${tries.length ? `假裝不在家判定 ${tries.flatMap(e => e.cards).map(pip).join(' ')}，${tries.some(e => e.ok) ? '抵掉 1 張。' : '沒躲掉。'}` : ''}${proud ? `${from}是姑丈，${count > 1 ? '要 2 張' : '還要 1 張'}「太客氣了」才能擋。` : ''}${use ? `打出${names}就不會扣紅包。` : `你的「${CARDS[need].name}」${count > 1 ? '不夠' : '沒了'}，只能給了。`}`;
    return `<div class="ask" role="dialog" aria-modal="true" aria-label="${title}"><div class="box">
      ${g.timer ? '<div class="timer"><i></i></div>' : ''}<div class="art">${img(art)}</div>
      <h2>${title}</h2><p>${text}</p><p>你現在有 ${money(g.hp[g.seat], g.max[g.seat])}</p>
      ${use ? btn('yes', `打出${names.replace(/[「」]/g, '')}`, free, 'go') : ''}${btn('no', saving ? '不打，出局' : '扣 1 紅包', free, use ? '' : 'go')}</div></div>`;
  }

  function mine(v, esc) {
    const g = v.g, who = namer(v, esc), free = !v.busy, cards = ordered(g), c = chosen(g);
    const hand = `<div class="eh">${cards.map((t, i) => `<button class="kc${look(t)}${picked.includes(i) ? ' on' : ''}${myTurn(g) && mode !== 'drop' && E.playable(g, t) ? ' dim' : ''}" data-do="card" data-c="${i}" aria-pressed="${picked.includes(i)}">${face(t)}</button>`).join('') || '<p class="say">沒有手牌</p>'}</div>`;
    const wait = turnLine(v, who);
    const why = c && E.playable(g, c), aim = c && CARDS[E.kindOf(g, c)].target;
    const acts = `<div class="acts">${healing(g) ? btn('heal', '棄牌補 1', free) : ''}${btn('play', aim && !why ? '選一個人' : c && CARDS[kind(c)].gear ? '裝備' : '出牌', free && c && !why && !aim, 'go')}${btn('end', '結束回合', free, c ? '' : 'go')}</div>`;
    if (!g.alive[g.seat]) return { tip: '你出局了，可以繼續看', html: '' };
    if (about != null && !c) {
      const k = CHARS[g.chars[about]];
      return { tip: `${about === g.seat ? '你' : esc(v.players[about].name)}是${k.name}（${k.trait}）：${k.skill}`, html: hand + (myTurn(g) ? acts : '') };
    }
    const own = [...new Set(cards.map(kind))].map(t => CARDS[t].name + (cards.filter(x => kind(x) === t).length > 1 ? `×${cards.filter(x => kind(x) === t).length}` : '')).join('、') || '0 張牌';
    const row = (list, act, on) => `<div class="eh pick">${list.map(t => `<button class="kc${look(t)}" data-do="${act}" data-c="${t}" ${on ? '' : 'disabled'}>${face(t)}</button>`).join('')}</div>`;
    if (g.look) return { tip: `選 1 張放回牌堆，其他 2 張留著。你手上有${own}`, html: row(g.look, 'keep', free) };
    if (g.phase === 'swap') return { tip: picking(g) ? `交換禮物，挑 1 張。你手上有${own}` : `交換禮物，${wait}`, html: row(g.ask.cards, 'choose', free && picking(g)) };
    if (drawing(g)) {
      const loan = g.chars[g.seat] === 'loan';
      return { tip: loan ? '第 1 張牌要從哪裡抽？點上面的人就抽他的手牌' : `第 1 張牌要從哪裡拿？棄牌堆最上面是【${CARDS[kind(g.last)].name}】`, html: hand + `<div class="acts">${loan ? '' : btn('take', `撿${CARDS[kind(g.last)].name}`, free, 'go')}${btn('deck', '從牌堆抽', free, 'go')}</div>` };
    }
    if (!myTurn(g)) return { tip: c ? info(g, c) : '點一張手牌可以先看說明', html: hand };
    if (mode === 'drop') {
      const n = extra(g);
      return { tip: `手牌不能比紅包多，選 ${n} 張棄掉（已選 ${picked.length}）`, html: hand + `<div class="acts">${btn('cancel', '取消')}${btn('drop', '棄牌並結束', free && picked.length === n, 'go')}</div>` };
    }
    if (mode === 'from') return {
      tip: `${kind(c) === 'age' ? '要棄掉' : '要拿'}${who(target).trim()}的哪一張？`,
      html: `<div class="eh pick">${g.counts[target] ? `<button class="kc back" data-do="from" data-c="hand" ${free ? '' : 'disabled'}>${img('back')}<span>隨機手牌</span></button>` : ''}${g.gear[target].map(t => `<button class="kc${look(t)}" data-do="from" data-c="${t}" ${free ? '' : 'disabled'}>${face(t)}</button>`).join('')}</div><div class="acts">${btn('cancel', '取消')}</div>`
    };
    const tip = !c ? '輪到你，點一張牌看說明或出牌' : why ? `${info(g, c)}（${why}）` : aim ? `${info(g, c)}。點上面亮起來的人` : info(g, c);
    return { tip, html: hand + acts };
  }

  // 開局選角色。身份先看得到，才知道要選哪個。
  function choose(v, esc) {
    const g = v.g, mine = g.chars[g.seat], left = v.players.filter((p, i) => !g.ready[i]);
    const cards = g.offer.map(c => `<div class="pc${mine === c ? ' on' : mine ? ' off' : ''}">${img('c-' + c)}<h2>${CHARS[c].name}</h2><small>${CHARS[c].trait}${CHARS[c].less ? '・紅包上限少 1' : ''}</small><p>${CHARS[c].skill}</p>${mine ? (mine === c ? '<b>已選</b>' : '') : btn('char', '選這個', !v.busy, 'go', `data-c="${c}"`)}</div>`).join('');
    return `<section class="choose">${g.timer && !mine ? '<div class="timer"><i></i></div>' : ''}<h1>選一個角色</h1><p>角色和身份無關，選完會公開給大家看。</p><div class="pcs">${cards}</div>
      <p class="tip" role="status">${mine ? `等${left.map(p => ` ${esc(p.name)} `).join('、').trim()}選角色` : `金主是${who1(v, esc)}`}</p></section>`;
  }
  const who1 = (v, esc) => namer(v, esc)(v.g.roles.indexOf('lord')).trim();

  function send(ctx, move) { if (ctx.send(move)) { reset(); ctx.draw(); } }
  const setup = n => Object.entries(SETUP[n]).filter(x => x[1]).map(([r, k]) => `${ROLES[r].name} ${k}`).join('、');

  E.ui = {
    again: true, quiet: true, hint: '你的手機負責發牌，玩的時候請讓畫面開著。人不夠可以加電腦。',
    lobby(v) {
      const o = v.opts, n = v.players.length;
      if (!o) return '';
      const short = o.seats - n, deck = [...TYPES.filter(t => !CARDS[t].gear), ...SMALL].map(t => `<li>${img(t).replace('<img', `<img class="${look(t).trim()}"`)}<span>${CARDS[t].name} × ${CARDS[t].count[o.seats - E.min]}<small><b class="tag${look(t)}">${label(t)}</b>${INFO[t]}</small></span></li>`).join('');
      return `${v.isHost ? `<div class="games" role="group" aria-label="設定人數">${[4, 5, 6, 7].map(k => `<button class="num" data-do="seats" data-c="${k}" aria-pressed="${k === o.seats}" ${k < n ? 'disabled' : ''}>${k} 人</button>`).join('')}</div>
        <button data-do="timer" role="checkbox" aria-checked="${o.timer}" class="check"><i>${o.timer ? '✓' : ''}</i><span>回應倒數 ${E.TIMER_MS / 1000} 秒<small>時間到沒回應就扣 1 紅包</small></span></button>`
        : `<p>${o.seats} 人局，${o.timer ? `回應倒數 ${E.TIMER_MS / 1000} 秒` : '不倒數'}</p>`}
        <p class="soft">${setup(o.seats)}${short > 0 ? `。還差 ${short} 人` : ''}</p>
        <details><summary>${o.seats} 人局的牌，共 ${E.deck(o.seats).length} 張</summary><ul class="deck">${deck}</ul></details>
        <details><summary>${Object.keys(CHARS).length} 個角色，每人發 2 個選 1 個</summary><ul class="deck">${Object.entries(CHARS).map(([c, k]) => `<li>${img('c-' + c)}<span>${k.name}<small>${k.skill}${k.less ? '。紅包上限少 1' : ''}</small></span></li>`).join('')}</ul></details>`;
    },
    update(v, fresh, context) {
      preload();
      const { esc } = context(), over = v.phase === 'over';
      Stage.update(v.phase === 'play' || over ? v : {}, { cls: 'env', art, say: e => sentence(e, namer(v, esc)).trim(), busy: !over && !!v.g && asked(v.g) });
      if (v.phase !== 'play') { reset(); step = null; peek = false; logOpen = false; return; }
      const g = v.g, key = g.hand.join() + g.phase + g.turn;
      if (key !== handKey) { handKey = key; reset(); }
      if (target != null && (!aims(g)?.includes(target))) { mode = null; target = null; }
      if (v.step === step) return;
      phase = g.phase; step = v.step; stepAt = Date.now();
    },
    // 倒數條用動畫跑，畫面換新時接著原本的進度；手牌也留在原本捲到的位置。
    drawn(el) {
      const bar = el.querySelector('.timer i'), hand = el.querySelector('.eh');
      if (bar) bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: E.window({ timer: true, phase }), fill: 'forwards' }).currentTime = Date.now() - stepAt;
      if (hand) { hand.scrollLeft = left; hand.onscroll = () => { left = hand.scrollLeft; }; }
    },
    table(v, ctx) {
      const { esc, status, leave } = ctx, g = v.g, n = v.players.length, pick = g.phase === 'pick', m = pick ? null : mine(v, esc), who = namer(v, esc), list = aims(g), role = g.roles[g.seat];
      const open = peek || role === 'lord' || !g.alive[g.seat], on = myTurn(g) || asked(g) || picking(g) || drawing(g) || !!g.look, char = g.chars[g.seat];
      const foes = pick ? '' : Array.from({ length: n - 1 }, (_, k) => foe(v, (g.seat + 1 + k) % n, RING[n - 1][k], list, esc)).join('');
      return `<div id="table" class="env stages"><div class="bag"></div>
      <div class="bar"><span>第 ${v.round} 局，你 ${v.players[g.seat].score} 分</span>${leave}</div>
      <button class="role" data-do="peek" aria-expanded="${open}">${open ? icon(role) : '<b>?</b>'}<span>${open ? `你是${ROLES[role].name}<small>${GOAL[role]}</small>` : '你的身份<small>點一下翻開，別讓旁邊的人看到</small>'}</span></button>${pick ? choose(v, esc) + (status ? `<div class="tip">${status}</div>` : '') + '</div>' : `
      <div class="ring r${n - 1}">${foes}<div class="hub"><div class="pile">${img('back')}<span>牌堆<br>${g.deck} 張</span></div>${g.last ? `<div class="kc sm${look(g.last)}">${face(g.last)}</div>` : '<div class="kc sm none"></div>'}</div></div>
      ${Stage.logs(g.log.map(e => sentence(e, who).trim()), logOpen)}${Stage.now(turnLine(v, who), on, 'st-floor')}
      <section class="me${on ? ' turn' : ''}" aria-label="你的手牌">
        <div class="own" data-seat="${g.seat}">${char ? `<button class="mychr" data-do="about" data-c="${g.seat}">${icon('c-' + char)}${CHARS[char].name}</button>` : ''}${money(g.hp[g.seat], g.max[g.seat])}${front(g.gear[g.seat], true)}</div>
        <div class="tip" role="status">${status || m.tip}</div>${m.html}</section>${sheet(v, esc)}</div>`}`;
    },
    over(v, esc) {
      const g = v.g, won = v.players[g.seat]?.gain > 0;
      const rows = v.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.gain - a.gain || b.score - a.score);
      return `<h1>${won ? '你贏了' : SIDE[g.winner] + '贏了'}</h1><p>${won ? `${SIDE[g.winner]}獲勝。` : ''}${sentence(g.log.filter(e => e.t === 'out').at(-1), namer(v, esc)).trim()}。</p>
      <table class="roles"><thead><tr><th>身份</th><th>這局</th><th>總分</th></tr></thead><tbody>${rows.map(p => `<tr><td><div>${icon(g.roles[p.i])}<span>${p.i === g.seat ? '你' : esc(p.name)}<small>${ROLES[g.roles[p.i]].name}${g.chars[p.i] ? '・' + CHARS[g.chars[p.i]].name : ''}${g.alive[p.i] ? '' : '，出局'}</small></span></div></td><td>${p.gain ? '+' + p.gain : 0}</td><td><strong>${p.score}</strong></td></tr>`).join('')}</tbody></table>`;
    },
    actions: {
      seats(ctx, b) { ctx.set({ seats: +b.dataset.c }); },
      timer(ctx) { ctx.set({ timer: !ctx.view.opts.timer }); },
      log(ctx) { logOpen = !logOpen; ctx.draw(); },
      peek(ctx) {
        clearTimeout(peekTimer); peek = !peek; ctx.draw();
        if (peek) peekTimer = setTimeout(() => { peek = false; ctx.draw(); }, 4000);
      },
      char(ctx, b) { ctx.send({ type: 'pick', char: b.dataset.c }); },
      choose(ctx, b) { ctx.send({ type: 'choose', card: b.dataset.c }); },
      take(ctx) { send(ctx, { type: 'draw', from: 'discard' }); }, deck(ctx) { send(ctx, { type: 'draw', from: 'deck' }); },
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
        if (drawing(g)) return send(ctx, { type: 'draw', from: i });
        if (!['borrow', 'age'].includes(kind(card))) return send(ctx, { type: 'play', card, target: i });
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
      '金主出局時，只剩內鬼一人活著才算內鬼贏，其他情況都算討債集團贏。贏的陣營每人得 1 分，出局的隊友也算。',
      '開局先選角色，角色公開，和身份無關。每人發 2 個選 1 個。只剩 2 人時不能主動補紅包，紅包歸零時仍可用「偷塞紅包」保命。',
      ...Object.values(CHARS).map(k => `${k.name}：${k.skill}${k.less ? '。紅包上限少 1' : ''}。`),
      '起始手牌和紅包一樣多。輪到你時自動抽 2 張，可以出很多張牌，結束時手牌不能比紅包多。',
      '牌分兩類：藍底、藍色粗框的可以裝備，放在面前一直有效；橘底、金色細框的用完就丟。返鄉塞車和大龍炮也是藍底，會放在人面前，等那個人的回合開始時判定。',
      ...TYPES.map(t => `${CARDS[t].name}（${label(t)}）：${INFO[t]}。`),
      '距離是圓桌上較近的那一邊，跳過出局的人，再算上雙方的裝備，最小是 1。沒有裝備時，恭喜發財只能打到距離 1。',
      '裝備沒有總數上限，但同名的牌不能重複。貼圖連發、大聲公、智慧型手機、視訊通話、開直播只能留一張，裝新的就換掉舊的。',
      '判定是翻牌堆最上面的一張牌看花色。面前同時有大龍炮和返鄉塞車時，先判定大龍炮。',
      '淘汰討債集團的人抽 3 張牌。金主淘汰帳房，要棄掉所有手牌和面前的牌。被大龍炮炸出局，或自己找人拼酒卻輸到出局，沒有人領獎或受罰。',
      '房主可以開倒數：15 秒內沒回應就扣 1 紅包；紅包歸零時沒回應，會自動用「偷塞紅包」保命。']
  };
})(globalThis);
