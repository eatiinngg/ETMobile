// BANG! 的畫面。牌面只有文字和花色，沒有卡圖。
(function (root) {
  const B = root.Games.bang, { CARDS, KINDS, ROLES, CHARS, SETUP } = B, { kind, suit, rank } = B;
  const INFO = {
    bang: '打射程內的一個人，沒閃掉就扣 1 點生命。每回合限 1 張', missed: '被「砰！」或格林機關槍打時，用來閃掉',
    beer: '回 1 點生命，快出局時也能救自己。只剩 2 人時無效', panic: '拿走距離 1 的人一張牌，手牌隨機，面前的牌可以選',
    cat: '讓任何一個人棄掉一張牌，手牌隨機，面前的牌可以選', duel: '和任何一個人輪流出「砰！」，對方先出，先出不來的人扣 1 點生命',
    coach: '抽 2 張牌', store: '翻開和人數一樣多的牌，從你開始每人挑 1 張', indians: '其他人都要出 1 張「砰！」，否則扣 1 點生命',
    gatling: '射所有其他人，不限距離，也不算這回合的「砰！」', saloon: '所有人回 1 點生命', wells: '抽 3 張牌',
    volcanic: '武器：射程 1，「砰！」不限張數', schofield: '武器：射程 2', remington: '武器：射程 3', carabine: '武器：射程 4', winchester: '武器：射程 5',
    mustang: '別人看你的距離 +1', scope: '你看別人的距離 -1', barrel: '被射時自動判定，翻到紅心就閃掉',
    jail: '放到警長以外的人面前。他的回合開始時判定，翻到紅心才能出來，否則跳過那回合', dynamite: '放在自己面前，下次輪到你時判定，翻到黑桃 2 到 9 就爆炸扣 3 點，沒爆就傳給下一位'
  };
  const GOAL = { sheriff: '淘汰所有歹徒和叛徒', deputy: '保護警長，淘汰歹徒和叛徒', outlaw: '讓警長出局', renegade: '活到最後，並由你淘汰警長' };
  const SIDE = { law: '警長陣營', outlaw: '歹徒', renegade: '叛徒' }, WHY = { barrel: '啤酒桶', jail: '監獄', dynamite: '炸藥' };
  const RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }, SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };

  const pip = c => `<b class="pip${'HD'.includes(suit(c)) ? ' red' : ''}">${RANK[rank(c)] || rank(c)}${SUIT[suit(c)]}&#xFE0E;</b>`;
  const face = c => { const k = CARDS[kind(c)]; return `${pip(c)}<span>${k.name.length > 4 ? k.name.replace(/^(.+?・|..)/, '$1<br>') : k.name}</span><small>${k.tag}</small>`; };
  const tone = c => (CARDS[kind(c)].gear ? ' blue' : '');
  const btn = (id, text, on = true, cls = '', extra = '') => `<button data-do="${id}" ${extra} class="${cls}" ${on ? '' : 'disabled'}>${text}</button>`;
  const life = (hp, max) => `<span class="life" role="img" aria-label="生命 ${hp}，上限 ${max}">${Array.from({ length: max }, (_, i) => `<i${i < hp ? '' : ' class="no"'}></i>`).join('')}</span>`;
  const ordered = g => [...g.hand].sort((a, b) => KINDS.indexOf(kind(a)) - KINDS.indexOf(kind(b)) || rank(a) - rank(b));
  const chips = list => list.map(c => { const k = kind(c), r = CARDS[k].range; return `<span class="${k === 'jail' || k === 'dynamite' ? 'bad' : ''}">${CARDS[k].name}${r ? ` ${r}` : ''}</span>`; }).join('');

  // picked：選到的手牌位置（排序後）。mode：drop 棄牌、heal 席德棄 2 張、from 選拿哪張。about：正在看誰的角色。
  let picked = [], mode = null, target = null, peek = false, logOpen = false, about = null, peekTimer, step = null, stepAt = 0, handKey = '', left = 0;
  const reset = () => { picked = []; mode = null; target = null; about = null; };
  const extra = g => Math.max(0, g.hand.length - g.hp[g.seat]);
  const quota = g => (mode === 'heal' ? 2 : extra(g));
  const myTurn = g => g.phase === 'turn' && g.turn === g.seat;
  const saving = g => g.phase === 'save' && g.ask.save === g.seat;
  const asked = g => (g.phase === 'react' && g.ask.left.includes(g.seat)) || saving(g);
  const picking = g => g.phase === 'store' && g.ask.left[0] === g.seat;
  const drawing = g => g.phase === 'draw' && g.turn === g.seat;
  const chosen = g => (mode === 'drop' || mode === 'heal' ? null : ordered(g)[picked[0]] || null);
  const aims = g => {
    if (drawing(g)) return g.chars[g.seat] === 'jesse' ? g.alive.flatMap((a, i) => (a && i !== g.seat && g.counts[i] ? [i] : [])) : null;
    const c = chosen(g);
    return myTurn(g) && c && CARDS[B.kindOf(g, c)].target && !B.playable(g, c) ? B.targets(g, c) : null;
  };
  const canHeal = g => g.alive[g.seat] && g.phase !== 'over' && g.chars[g.seat] === 'sid' && g.hand.length > 1 && g.hp[g.seat] < g.max[g.seat];

  // 牌的說明。角色能力會改變用法的牌，說明也跟著改。
  function info(g, c) {
    const k = kind(c), me = g.chars[g.seat];
    if (k === 'missed' && me === 'janet') return '可以當「砰！」打人，也可以用來閃';
    if (k === 'bang' && me === 'janet') return INFO.bang + '。也能當「失手！」';
    if (k === 'bang' && (me === 'willy' || g.gear[g.seat].some(x => kind(x) === 'volcanic'))) return INFO.bang.replace('每回合限 1 張', '你不限張數');
    return INFO[k];
  }

  function sentence(e, who) {
    const a = e.by != null ? who(e.by) : '', b = e.to != null ? who(e.to) : '', c = e.card ? `【${CARDS[kind(e.card)].name}】` : '一張手牌', as = e.k && e.card && e.k !== kind(e.card) ? `當【${CARDS[e.k].name}】` : '';
    return {
      play: () => (b ? `${a}對${b}用${c}${as}` : `${a}用了${c}`), gear: () => `${a}裝備了${c}`, block: () => `${a}出${c}`,
      judge: () => `${a}${WHY[e.why]}判定 ${e.cards.map(pip).join(' ')}，${{ barrel: ['沒擋住', '閃掉了'], jail: ['跳過這回合', '出獄了'], dynamite: ['爆炸！', '沒爆，傳給下一位'] }[e.why][+e.ok]}`,
      hurt: () => `${a}${e.card === 'dynamite' ? '被炸藥炸到，' : ''}扣 ${e.n} 點生命`, saved: () => `${a}撐住了`, heal: () => `${a}棄 2 張牌，回 1 點生命`, late: () => '時間到',
      out: () => `${a}出局，身分是${ROLES[e.role]?.name}`, reward: () => `${a}淘汰歹徒，抽 3 張牌`, penalty: () => `${a}誤殺副警長，棄掉所有牌`,
      steal: () => `${a}從${b}那裡拿走${c}`, lose: () => `${a}被棄掉${c}`, drop: () => `${a}棄掉 ${e.n} 張牌`, choose: () => `${a}挑了${c}`,
      sam: () => `${a}拿走${b}的 ${e.n} 張牌`, bart: () => `${a}受傷，抽 ${e.n} 張牌`, suzy: () => `${a}手牌用完，補 1 張`,
      jack: () => `${a}亮出 ${pip(e.card)}${e.more ? '，多抽 1 張' : ''}`, pedro: () => `${a}從棄牌堆拿走${c}`
    }[e.t]();
  }
  // 演出時的大圖。
  const art = e => {
    const card = c => `<div class="b-card${tone(c)}">${face(c)}</div>`;
    if (e.t === 'judge') return e.cards.map(card).join('');
    if (e.t === 'out') return `<b class="st-n">${ROLES[e.role].name}</b>`;
    if (e.t === 'hurt') return `<b class="st-n">−${e.n} 生命</b>`;
    if (e.t === 'heal' || e.t === 'saved') return '<b class="st-n">+1 生命</b>';
    if (e.card) return card(e.card);
    if (e.t === 'steal') return '<div class="b-card back"><span>手牌</span></div>';
    return `<b class="st-n">${e.t === 'penalty' ? '手牌全丟' : `+${e.n || (e.t === 'suzy' ? 1 : 3)} 張牌`}</b>`;
  };
  const namer = (v, esc) => i => (i === v.g.seat ? '你' : ` ${esc(v.players[i].name)} `);

  // 現在輪到誰，寫成一句話。
  const turnLine = (v, who) => {
    const g = v.g, me = g.seat;
    if (g.ask) {
      const list = g.phase === 'save' ? [g.ask.save] : g.phase === 'store' ? [g.ask.left[0]] : g.ask.left, does = g.phase === 'store' ? '挑牌' : '回應';
      return list.includes(me) ? `輪到你${does}` : `等${list.map(i => who(i).trim()).join('、')}${does}`;
    }
    return g.turn === me ? '輪到你出牌' : `輪到${who(g.turn)}出牌`;
  };

  function foe(v, i, list, esc) {
    const p = v.players[i], g = v.g, out = !g.alive[i], can = list?.includes(i), role = g.roles[i], ask = g.ask;
    const acting = !out && (g.phase === 'react' || g.phase === 'store' ? ask.left[g.phase === 'store' ? 0 : ask.left.indexOf(i)] === i : g.phase === 'save' ? ask.save === i : g.turn === i);
    const st = out ? '' : !p.on ? '離線' : can ? '點我' : acting && ask ? (g.phase === 'store' ? '挑牌中' : '回應中') : g.alive[g.seat] ? `距離 ${B.distance(g, g.seat, i)}` : '';
    const inner = `<strong>${esc(p.name)}</strong><div class="who${role ? ' known ' + role : ''}">${role ? ROLES[role].name : '身分未公開'}</div><div class="chr">${CHARS[g.chars[i]].name}</div>${out ? '<div class="st">已出局</div>' : `${life(g.hp[i], g.max[i])}<div class="st">${g.counts[i]} 張牌${st ? '・' + st : ''}</div><div class="chips">${chips(g.gear[i])}</div>`}`;
    const cls = `foe${acting ? ' turn' : ''}${!out && g.turn === i ? ' now-on' : ''}${out ? ' out' : ''}${can ? ' can' : list ? ' cannot' : ''}`;
    return `<button class="${cls}" data-seat="${i}" data-do="${can ? 'target' : 'about'}" data-c="${i}" ${can ? '' : `aria-pressed="${about === i}"`}>${inner}</button>`;
  }

  // 輪到自己回應時跳出來的選單。
  function sheet(v, esc) {
    const g = v.g, free = !v.busy, ask = g.ask;
    if (!asked(g) || mode === 'heal') return '';
    const hp = `<p>你的生命 ${life(g.hp[g.seat], g.max[g.seat])}</p>`, box = (title, body) => `<div class="b-ask" role="dialog" aria-modal="true" aria-label="${title}"><div class="box">${g.timer ? '<div class="timer"><i></i></div>' : ''}<h2>${title}</h2>${body}</div></div>`;
    if (saving(g)) {
      const beer = B.living(g) > 2 && g.hand.some(c => kind(c) === 'beer'), sid = canHeal(g);
      return box('你的生命歸零了！', `<p>${g.short > 1 ? `要補回 ${g.short} 點才能活下來。` : '補回 1 點就能活下來。'}</p>${beer ? btn('yes', '喝啤酒', free, 'go') : ''}${sid ? btn('heal', '棄 2 張牌補 1 點', free, beer ? '' : 'go') : ''}${btn('no', '放棄，出局', free)}`);
    }
    const from = namer(v, esc)(ask.duel ? ask.duel.find(i => i !== g.seat) : ask.by).trim(), need = B.wants(ask), count = ask.need?.[g.seat] || 1, use = B.cover(g, g.hand, g.seat), both = use && g.chars[g.seat] === 'janet' && ['bang', 'missed'].every(k => g.hand.some(c => kind(c) === k));
    const title = { bang: `${from}對你開槍！`, gatling: `${from}用格林機關槍掃射！`, indians: `${from}引來印地安人！`, duel: ask.by === g.seat ? `${from}接招了，換你出！` : `${from}找你決鬥！` }[ask.kind];
    const tries = ask.kind === 'bang' || ask.kind === 'gatling' ? g.log.slice(g.log.findLastIndex(e => e.t === 'play')).filter(e => e.t === 'judge' && e.by === g.seat) : [];
    const names = use && [...new Set(use.map(kind))].map(k => { const n = use.filter(c => kind(c) === k).length; return CARDS[k].name + (n > 1 ? ' × 2' : ''); }).join('和');
    const slab = g.chars[ask.by] === 'slab' && ask.kind === 'bang';
    return box(title, `${tries.length ? `<p>啤酒桶判定 ${tries.flatMap(e => e.cards).map(pip).join(' ')}，${tries.some(e => e.ok) ? '抵掉 1 張' : '沒擋住'}</p>` : ''}
      ${slab ? `<p>${CHARS.slab.name}的「砰！」${count > 1 ? '要 2 張「失手！」才能躲' : '還要 1 張「失手！」'}</p>` : ''}
      <p>${use ? `出「${names}」就沒事。你有 ${g.hand.filter(c => kind(c) === need || (g.chars[g.seat] === 'janet' && ['bang', 'missed'].includes(kind(c)))).length} 張能用。` : `你的「${CARDS[need].name}」${count > 1 ? '不夠' : '沒了'}。`}</p>${hp}
      ${both && count === 1 ? btn('yes', `出${CARDS[need].name}`, free, 'go', `data-c="${need}"`) + btn('yes', `改出${CARDS[need === 'bang' ? 'missed' : 'bang'].name}`, free, 'go', `data-c="${need === 'bang' ? 'missed' : 'bang'}"`) : use ? btn('yes', `出${names}`, free, 'go') : ''}
      ${btn('no', '扣 1 點生命', free, use ? '' : 'go')}`);
  }

  const kc = (c, i, cls = '', act = 'card') => `<button class="b-card${tone(c)}${cls}" data-do="${act}" data-c="${act === 'card' ? i : c}" ${act === 'card' ? `aria-pressed="${picked.includes(i)}"` : ''}>${face(c)}</button>`;
  function mine(v, esc) {
    const g = v.g, who = namer(v, esc), free = !v.busy, list = ordered(g), c = chosen(g), multi = mode === 'drop' || mode === 'heal';
    const hand = `<div class="b-hand">${list.map((t, i) => kc(t, i, (picked.includes(i) ? ' on' : '') + (myTurn(g) && !multi && B.playable(g, t) ? ' dim' : ''))).join('') || '<p class="say">沒有手牌</p>'}</div>`;
    const healer = canHeal(g) ? btn('heal', '棄 2 補 1', free) : '';
    if (!g.alive[g.seat]) return { tip: '你出局了，可以繼續看', html: '' };
    if (multi) {
      const n = quota(g);
      return { tip: `${mode === 'heal' ? '選 2 張棄掉，回 1 點生命' : `手牌不能比生命多，選 ${n} 張棄掉`}（已選 ${picked.length}）`, html: hand + `<div class="acts">${btn('cancel', '取消')}${btn('drop', mode === 'heal' ? '棄牌回血' : '棄牌並結束', free && picked.length === n, 'go')}</div>` };
    }
    const acts = `<div class="acts">${healer}${(() => { const why = c && B.playable(g, c), aim = c && CARDS[B.kindOf(g, c)].target; return btn('play', aim && !why ? '選一個人' : c && CARDS[kind(c)].gear ? '裝備' : '出牌', free && c && !why && !aim, 'go'); })()}${btn('end', '結束回合', free, c ? '' : 'go')}</div>`;
    if (about != null && !c) {
      const k = CHARS[g.chars[about]];
      return { tip: `${about === g.seat ? '你是' : esc(v.players[about].name) + '：'}${k.name}。${k.skill}`, html: hand + (myTurn(g) ? acts : healer && `<div class="acts">${healer}</div>`) };
    }
    if (picking(g)) return { tip: `雜貨店：挑一張。你手上有${[...new Set(list.map(kind))].map(k => CARDS[k].name).join('、') || ' 0 張牌'}`, html: `<div class="b-hand">${g.ask.cards.map(x => kc(x, 0, free ? '' : ' dim', 'choose')).join('')}</div>` };
    if (g.look) return { tip: `選 1 張放回牌庫，另外 2 張留著。你手上有${[...new Set(list.map(kind))].map(k => CARDS[k].name).join('、') || ' 0 張牌'}`, html: `<div class="b-hand">${g.look.map(x => kc(x, 0, '', 'keep')).join('')}</div>` };
    if (drawing(g)) {
      const jesse = g.chars[g.seat] === 'jesse';
      return { tip: jesse ? '第 1 張牌要從哪裡抽？點上面的人就抽他的手牌' : `第 1 張牌要從哪裡拿？棄牌堆最上面是【${CARDS[kind(g.last)].name}】`, html: hand + `<div class="acts">${jesse ? '' : btn('take', `拿${CARDS[kind(g.last)].name}`, free, 'go')}${btn('deck', '從牌庫抽', free, 'go')}</div>` };
    }
    if (!myTurn(g)) return { tip: c ? info(g, c) : g.phase === 'store' ? turnLine(v, who) : '點一張手牌可以先看說明', html: hand + (healer && `<div class="acts">${healer}</div>`) };
    if (mode === 'from') return {
      tip: `${kind(c) === 'cat' ? '要棄掉' : '要拿'}${who(target).trim()}的哪一張？`,
      html: `<div class="b-hand">${g.counts[target] ? `<button class="b-card back" data-do="from" data-c="hand"><span>隨機手牌</span><small>共 ${g.counts[target]} 張</small></button>` : ''}${g.gear[target].map(x => kc(x, 0, '', 'from')).join('')}</div><div class="acts">${btn('cancel', '取消')}</div>`
    };
    const why = c && B.playable(g, c), aim = c && CARDS[B.kindOf(g, c)].target, note = c && !why && B.useless(g, c);
    return { tip: !c ? '輪到你，點一張牌看說明或出牌' : why ? `${info(g, c)}（${why}）` : note ? `${info(g, c)}（${note}）` : aim ? `${info(g, c)}。點上面亮起來的人` : info(g, c), html: hand + acts };
  }

  function send(ctx, move) { if (ctx.send(move)) { reset(); ctx.draw(); } }
  const setup = n => Object.entries(SETUP[n]).map(([r, k]) => `${ROLES[r].name} ${k}`).join('、');

  B.ui = {
    again: true, quiet: true, hint: '你的手機負責發牌，玩的時候請讓畫面開著。人不夠可以加電腦。',
    lobby(v) {
      const o = v.opts, n = v.players.length;
      if (!o) return '';
      const short = o.seats - n;
      return `${v.isHost ? `<div class="games" role="group" aria-label="設定人數">${[4, 5, 6, 7].map(k => `<button class="b-num" data-do="seats" data-c="${k}" aria-pressed="${k === o.seats}" ${k < n ? 'disabled' : ''}>${k} 人</button>`).join('')}</div>
        <button data-do="timer" role="checkbox" aria-checked="${o.timer}" class="b-check"><i>${o.timer ? '✓' : ''}</i><span>回應倒數 ${B.TIMER_MS / 1000} 秒<small>時間到沒回應就中彈</small></span></button>`
        : `<p>${o.seats} 人局，${o.timer ? `回應倒數 ${B.TIMER_MS / 1000} 秒` : '不倒數'}</p>`}
        <p class="soft">${setup(o.seats)}${short > 0 ? `。還差 ${short} 人` : ''}</p>
        <details><summary>16 個角色，每人隨機 1 個</summary><ul class="b-list">${Object.values(CHARS).map(k => `<li><strong>${k.name}</strong>（${k.en}，${k.hp} 點生命）<br>${k.skill}</li>`).join('')}</ul></details>
        <details><summary>80 張牌</summary><ul class="b-list">${KINDS.map(k => `<li><strong>${CARDS[k].name} × ${CARDS[k].cards.length}</strong><br>${INFO[k]}</li>`).join('')}</ul></details>`;
    },
    update(v, fresh, context) {
      const { esc } = context(), over = v.phase === 'over';
      Stage.update(v.phase === 'play' || over ? v : {}, { cls: 'bng', art, say: e => sentence(e, namer(v, esc)).trim(), busy: !over && !!v.g && asked(v.g) });
      if (v.phase !== 'play') { reset(); step = null; peek = false; logOpen = false; return; }
      const g = v.g, key = g.hand.join() + g.phase + g.turn;
      if (key !== handKey) { handKey = key; reset(); }
      if (target != null && !aims(g)?.includes(target)) { mode = null; target = null; }
      if (v.step === step) return;
      step = v.step; stepAt = Date.now();
    },
    // 倒數條用動畫跑，畫面換新時接著原本的進度；手牌也留在原本捲到的位置。
    drawn(el) {
      const bar = el.querySelector('.bng .timer i'), hand = el.querySelector('.b-hand');
      if (bar) bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: B.TIMER_MS, fill: 'forwards' }).currentTime = Date.now() - stepAt;
      if (hand) { hand.scrollLeft = left; hand.onscroll = () => { left = hand.scrollLeft; }; }
    },
    table(v, ctx) {
      const { esc, status, leave } = ctx, g = v.g, n = v.players.length, m = mine(v, esc), who = namer(v, esc), list = aims(g), role = g.roles[g.seat], me = g.seat;
      const open = peek || role === 'sheriff' || !g.alive[me], on = myTurn(g) || asked(g) || picking(g) || drawing(g) || !!g.look, store = g.phase === 'store' && !picking(g);
      const foes = Array.from({ length: n - 1 }, (_, k) => foe(v, (me + 1 + k) % n, list, esc)).join('');
      return `<div id="table" class="bng stages">
      <div class="bar"><span>第 ${v.round} 局，你 ${v.players[me].score} 分</span>${leave}</div>
      <button class="b-role" data-do="peek" aria-expanded="${open}"><b>${open ? '★' : '?'}</b><span>${open ? `你是${ROLES[role].name}<small>${GOAL[role]}</small>` : '你的身分<small>點一下翻開，別讓旁邊的人看到</small>'}</span></button>
      <div class="b-foes f${n - 1}">${foes}</div>
      <div class="b-mid">${store ? `<div class="b-store">${g.ask.cards.map(c => `<div class="b-card sm${tone(c)}">${face(c)}</div>`).join('')}</div>` : `<div class="b-deck">牌庫<br><strong>${g.deck}</strong> 張</div>${g.last ? `<div class="b-card sm${tone(g.last)}">${face(g.last)}</div>` : '<div class="b-card sm none"></div>'}
        <div class="b-now">${Stage.now(turnLine(v, who), on)}${Stage.logs(g.log.map(e => sentence(e, who).trim()), logOpen)}</div>`}</div>
      <section class="me st-floor${on ? ' turn' : ''}" aria-label="你的手牌">
        <div class="own" data-seat="${me}"><button class="mychr" data-do="about" data-c="${me}" aria-pressed="${about === me}">${CHARS[g.chars[me]].name}</button>${life(g.hp[me], g.max[me])}<div class="chips">${chips(g.gear[me])}</div></div>
        <div class="tip" role="status">${status || m.tip}</div>${m.html}</section>${sheet(v, esc)}</div>`;
    },
    over(v, esc) {
      const g = v.g, won = v.players[g.seat]?.gain > 0, rows = v.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.gain - a.gain || b.score - a.score), last = g.log.filter(e => e.t === 'out').at(-1);
      return `<h1>${won ? '你贏了' : SIDE[g.winner] + '贏了'}</h1><p>${won ? `${SIDE[g.winner]}獲勝。` : ''}${last ? sentence(last, namer(v, esc)).trim() + '。' : ''}</p>
      <table class="b-end"><thead><tr><th>身分</th><th>這局</th><th>總分</th></tr></thead><tbody>${rows.map(p => `<tr><td>${p.i === g.seat ? '你' : esc(p.name)}<small>${ROLES[g.roles[p.i]].name}・${CHARS[g.chars[p.i]].name}${g.alive[p.i] ? '' : '，出局'}</small></td><td>${p.gain ? '+' + p.gain : 0}</td><td><strong>${p.score}</strong></td></tr>`).join('')}</tbody></table>`;
    },
    actions: {
      seats(ctx, b) { ctx.set({ seats: +b.dataset.c }); },
      timer(ctx) { ctx.set({ timer: !ctx.view.opts.timer }); },
      log(ctx) { logOpen = !logOpen; ctx.draw(); },
      peek(ctx) {
        clearTimeout(peekTimer); peek = !peek; ctx.draw();
        if (peek) peekTimer = setTimeout(() => { peek = false; ctx.draw(); }, 4000);
      },
      about(ctx, b) { const i = +b.dataset.c, now = about; if (mode === 'drop' || mode === 'heal') return; reset(); about = now === i ? null : i; ctx.clear(); },
      card(ctx, b) {
        about = null;
        const i = +b.dataset.c, at = picked.indexOf(i);
        if (mode === 'drop' || mode === 'heal') { if (at >= 0) picked.splice(at, 1); else if (picked.length < quota(ctx.view.g)) picked.push(i); } else { mode = null; picked = at >= 0 ? [] : [i]; }
        ctx.clear();
      },
      play(ctx) { send(ctx, { type: 'play', card: chosen(ctx.view.g) }); },
      target(ctx, b) {
        const g = ctx.view.g, card = chosen(g), i = +b.dataset.c;
        if (drawing(g)) return send(ctx, { type: 'draw', from: i });
        if (!['panic', 'cat'].includes(kind(card))) return send(ctx, { type: 'play', card, target: i });
        if (!g.gear[i].length) return send(ctx, { type: 'play', card, target: i, from: 'hand' });
        target = i; mode = 'from'; ctx.clear();
      },
      from(ctx, b) { send(ctx, { type: 'play', card: chosen(ctx.view.g), target, from: b.dataset.c }); },
      take(ctx) { send(ctx, { type: 'draw', from: 'discard' }); }, deck(ctx) { send(ctx, { type: 'draw', from: 'deck' }); },
      keep(ctx, b) { send(ctx, { type: 'keep', back: b.dataset.c }); }, choose(ctx, b) { send(ctx, { type: 'choose', card: b.dataset.c }); },
      heal(ctx) { reset(); mode = 'heal'; ctx.clear(); },
      cancel(ctx) { reset(); ctx.clear(); },
      end(ctx) { if (!extra(ctx.view.g)) return send(ctx, { type: 'end' }); reset(); mode = 'drop'; ctx.clear(); },
      drop(ctx) { const list = ordered(ctx.view.g), cards = picked.map(i => list[i]); send(ctx, mode === 'heal' ? { type: 'heal', cards } : { type: 'end', discard: cards }); },
      yes(ctx, b) { ctx.send({ type: 'answer', play: true, ...(b.dataset.c && { first: b.dataset.c }) }); }, no(ctx) { ctx.send({ type: 'answer', play: false }); }
    },
    rules: ['4 到 7 人。警長公開身分並先出牌，其他人的身分保密，出局時才公開。角色隨機發，公開給大家看。',
      ...Object.keys(ROLES).map(r => `${ROLES[r].name}：${GOAL[r]}。`),
      '警長出局時，只剩叛徒一人活著才算叛徒贏，其他情況都算歹徒贏。贏的陣營每人得 1 分，出局的隊友也算。',
      '生命看角色，警長多 1 點。起始手牌和生命一樣多。輪到你時抽 2 張，可以出很多張牌，但「砰！」限 1 張，結束時手牌不能比生命多。',
      '畫面上方的玩家照出牌順序排，從左到右、從上到下。距離是圓桌上較近的那一邊，跳過出局的人，再算上馬、瞄準鏡和角色，最小是 1。沒有武器時射程是 1，武器只影響「砰！」。',
      '藍色的牌放在面前一直有效，同名的不能放兩張，武器只能留一把。',
      '判定是翻牌庫頂的一張牌看花色。面前同時有炸藥和監獄時，先判定炸藥。',
      ...KINDS.map(k => `${CARDS[k].name}：${INFO[k]}。`),
      ...Object.values(CHARS).map(k => `${k.name}（${k.en}，${k.hp} 點生命）：${k.skill}。`),
      '淘汰歹徒的人抽 3 張牌。警長誤殺副警長，要棄掉所有手牌和面前的牌。被炸藥炸死，或自己發起決鬥卻輸掉而出局，沒有人領獎或受罰。',
      '為了讓連線順一點：啤酒桶會自動判定，幸運的路克自動用比較好的那張，格林機關槍和印地安人由大家同時回應。',
      '這是朋友間自己玩的非官方版本，和原版出版社無關。']
  };
})(globalThis);
