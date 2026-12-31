// 梭哈的畫面。
(function (root) {
  const G = root.Games.showhand, { html, clock, drawn } = root.Cards, { lobby, over } = root.Casino;
  const RAISES = [20, 60, 100, 200], CONFIRM = '再按一次就梭哈';
  let up = 100, step = null, stepAt = 0, sureAt = 0;
  const btn = (act, text, ok, cls = '', c = '') => `<button class="${cls}" data-do="${act}" ${c && `data-c="${c}"`} ${ok ? '' : 'disabled'}>${text}</button>`;
  const signed = n => `${n > 0 ? '+' : ''}${n}`, tone = n => (n > 0 ? 'up' : n < 0 ? 'down' : '');
  const said = a => ({ check: '過', call: `跟 ${a.n}`, raise: `加 ${a.up}`, all: a.up ? '梭哈！' : `全押 ${a.n}`, fold: '蓋牌' }[a.t]);
  // 一次加多少：選的數字超過現在的上限時，用上限。
  const amount = g => Math.min(up, g.room);

  function table(v, { esc, status, leave }) {
    const g = v.g, me = v.seat, n = v.players.length, id = `${v.code}${v.round}:${g.hand}`, mine = g.turn === me, free = mine && !v.busy;
    const who = i => (i === me ? '你' : esc(v.players[i].name)), r = g.phase === 'show' ? g.result : null, last = g.last;
    const hand = i => `<div class="sh-hand">${g.cards[i].map((c, k) => html(c, { key: `${id}:${i}-${k}${k || c != null ? '' : 'x'}`, cls: !k && i === me ? 'hole' : '' })).join('')}</div>`;
    // 底牌開了就寫整副牌型，還蓋著就寫明牌目前是什麼。
    const rank = i => { const open = g.cards[i].filter(c => c != null); return `<span class="cz-pt${r?.won === i ? ' good' : ''}">${open.length < g.cards[i].length ? '<small>明牌</small> ' : ''}${G.label(open)}</span>`; };
    const state = i => {
      if (r) return `<span class="${tone(r.net[i])}">${signed(r.net[i])}</span>`;
      if (g.folded[i]) return '蓋牌';
      if (g.turn === i) return v.players[i].on ? '考慮中' : '離線';
      return g.acts[i] ? said(g.acts[i]) : !g.chips[i] ? '全押了' : v.players[i].on ? '&nbsp;' : '離線';
    };
    const foe = i => `<div class="foe${g.turn === i ? ' turn' : ''}${g.folded[i] ? ' out' : ''}${r?.won === i ? ' won' : ''}" data-seat="${i}"><strong>${esc(v.players[i].name)}</strong><small class="sh-chips">籌碼 ${g.chips[i]}</small>${hand(i)}${g.folded[i] ? '' : rank(i)}<div class="st">${state(i)}</div></div>`;

    const now = g.phase === 'bet' ? (mine ? '輪到你' : `輪到 ${who(g.turn)}`) : g.phase === 'draw' ? '不用再下注，把牌發完' : g.phase === 'open' ? '開底牌' : r ? `${who(r.won)}贏了這局` : '這局結果';
    // 中間：底池，和剛剛那個人說了什麼。籌碼從那個人的位置飛進底池。
    const act = last && !r ? `<div class="sh-act ${last.t}${last.up ? ' up' : ''}"><span data-k="${id}:a${last.id}" data-from="${last.seat}">${who(last.seat)} ${said(last)}</span></div>` : r ? `<div class="sh-act win"><span data-k="${id}:w" data-pop>${r.shown ? G.label(g.cards[r.won]) : '其他人都蓋牌'}</span></div>` : `<div class="sh-act"><span>每人底注 ${G.ANTE}</span></div>`;
    const wait = r ? g.ready.flatMap((x, i) => (x || i === me ? [] : [who(i)])) : [];
    const tip = status || (v.busy ? '送出中…' : r ? (g.ready[me] && wait.length ? `等 ${wait.join('、')}` : g.folded[me] ? '你這局蓋牌了' : '&nbsp;') : g.folded[me] ? '你蓋牌了，等這局結束' : `你現在是${G.label(g.cards[me])}${mine ? (g.due ? `，要跟 ${g.due}` : '，可以直接過') : ''}`);
    const add = amount(g), five = g.cards[me].length === 5;
    const buttons = r ? `<div class="acts">${btn('ready', g.hand >= g.total ? '看結算' : '下一局', !v.busy && !g.ready[me], 'go')}</div>`
      : `<div class="cz-chips sh-raise" role="group" aria-label="加注多少">${RAISES.map(c => `<button class="c${c}" data-do="up" data-c="${c}" aria-pressed="${c === up}" ${free && g.room >= c ? '' : 'disabled'}>${c}</button>`).join('')}</div>
        <div class="acts">${btn('fold', '蓋牌', free && g.due)}${btn('call', g.due ? (g.due === g.chips[me] ? `全押 ${g.due}` : `跟 ${g.due}`) : '過', free, 'ok')}${btn('raise', add ? `加 ${add}` : '加注', free && add)}${five ? btn('all', sureAt ? '確定？' : '梭哈', free && g.all, 'red') : ''}</div>`;
    return `<div id="table" class="sh cz pk"><div class="bag"></div>
      <div class="bar"><span>第 ${g.hand}／${g.total} 局，籌碼 <b>${g.chips[me]}</b>${g.loans[me] ? `（借過 ${g.loans[me]} 次）` : ''}</span>${leave}</div>
      <div class="pk-now${mine ? ' mine' : ''}" role="status">${now}</div>${clock(g.time, stepAt)}
      <div class="sh-foes n${n - 1}">${Array.from({ length: n - 1 }, (_, k) => foe((me + 1 + k) % n)).join('')}</div>
      <div class="sh-mid"><div class="sh-pot">底池 <b>${g.pot}</b></div>${act}</div>
      <section class="me${mine ? ' turn' : ''}${g.folded[me] ? ' out' : ''}" data-seat="${me}" aria-label="你的牌和下注"><div class="tip" role="status">${tip}</div>
      <div class="sh-own">${hand(me)}<div class="sh-put">${r ? `<b class="${tone(r.net[me])}">${signed(r.net[me])}</b>` : `<small>這局已下</small><b>${g.put[me]}</b>`}</div></div>${buttons}</section></div>`;
  }

  G.ui = {
    again: true, hint: '你的手機負責發牌，玩的時候請讓畫面開著。人不夠可以加電腦。', drawn, table,
    lobby: lobby(G, `每局底注 ${G.ANTE}，玩家互相對賭。`), over: over(G),
    update(v) {
      if (v.phase !== 'play') { step = null; sureAt = 0; return; }
      if (v.step !== step) { step = v.step; stepAt = Date.now(); sureAt = 0; }
    },
    actions: {
      hands(ctx, b) { ctx.set({ hands: +b.dataset.c }); },
      up(ctx, b) { up = +b.dataset.c; ctx.clear(); },
      fold(ctx) { ctx.send({ type: 'fold' }); },
      call(ctx) { ctx.send({ type: 'call' }); },
      raise(ctx) { ctx.send({ type: 'raise', n: amount(ctx.view.g) }); },
      // 梭哈要按兩次，免得手滑。
      all(ctx) {
        if (sureAt) { sureAt = 0; ctx.send({ type: 'all' }); return; }
        const at = sureAt = Date.now();
        ctx.say(`${CONFIRM}，押上全部 ${ctx.view.g.chips[ctx.view.seat]}`, 3500);
        setTimeout(() => { if (sureAt === at) { sureAt = 0; ctx.draw(); } }, 3500);
      },
      ready(ctx) { ctx.send({ type: 'ready' }); }
    },
    rules: ['用 8 到 A 共 28 張牌，2 到 5 人。每人先付底注 20，拿一張只有自己看得到的底牌和一張明牌，之後每輪多發一張明牌，總共五張。',
      '每發一張明牌就下注一輪，明牌最大的人先說話。可以過、跟注、加注或蓋牌，蓋牌就放棄已經下的籌碼。',
      `一次最多加 ${G.MAX_RAISE}，每輪最多加 ${G.MAX_RAISES} 次。第五張發完後可以梭哈，押上全部籌碼。`,
      '最後沒蓋牌的人開底牌比大小，最大的拿走底池。其他人都蓋牌時，剩下的人直接贏，不用亮底牌。',
      '牌型由大到小：同花順、鐵支、葫蘆、同花、順子、三條、兩對、一對、散牌。A 最大，順子不能把 A 當最小。',
      '牌型一樣先比點數，再比花色：黑桃、紅心、方塊、梅花由大到小，所以不會平手。',
      '籌碼不夠跟時可以全押，只能贏到每個人和你一樣多的部分，多的由其他人繼續比。',
      `一桌打 5、10 或 20 局，每人 ${G.START} 籌碼，用完自動再借 ${G.START}，結算時扣回。籌碼只是計分，不涉及真錢。`]
  };
})(globalThis);
