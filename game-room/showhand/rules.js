// 梭哈（港式五張）：8 到 A 共 28 張，一張底牌、四張明牌，每發一張明牌就下注一輪，玩家互相對賭。
// 一桌打好幾局，籌碼帶著走，用完自動再借，規則和電腦當莊的桌子一樣（見 ../casino/table.js）。
// 階段：bet 輪流下注 → draw 沒有人能再下注時，把剩下的牌一張一張發完 → open 一個一個開底牌 → show 看輸贏 → 下一局或 over。
(function (root) {
  const R = root.BigTwo, { START, UNIT, HANDS } = root.Casino;
  const ANTE = 20, MAX_RAISE = 200, MAX_RAISES = 4; // 每人底注、每次最多加多少、每輪最多加幾次（梭哈不受後兩項限制）
  const TIME = { bet: 40000, draw: 1500, open: 1500, show: 20000 };
  const NAMES = ['散牌', '一對', '兩對', '三條', '順子', '同花', '葫蘆', '鐵支', '同花順'];
  const LOW = 20, DECK = 28; // 牌的編號 20 到 47 剛好是 8 到 A，花色梅花、方塊、紅心、黑桃由小到大

  // 1 到 5 張牌的大小，數字越大牌越大。先比牌型，再比點數，都一樣就比主要那組牌的花色，所以不會平手。
  function rate(cards) {
    const by = {};
    for (const c of cards) (by[R.rank(c)] ||= []).push(c);
    const sets = Object.values(by).sort((a, b) => b.length - a.length || b[0] - a[0]), ranks = sets.map(s => R.rank(s[0])), size = sets.map(s => s.length);
    const five = sets.length === 5, flush = five && cards.every(c => R.suit(c) === R.suit(cards[0])), straight = five && ranks[0] - ranks[4] === 4;
    const type = straight && flush ? 8 : size[0] === 4 ? 7 : size[0] === 3 && size[1] === 2 ? 6 : flush ? 5 : straight ? 4 : size[0] === 3 ? 3 : size[1] === 2 ? 2 : size[0] === 2 ? 1 : 0;
    let value = type;
    for (let i = 0; i < 5; i++) value = value * 13 + (ranks[i] ?? 0);
    return { type, ranks, value: value * 4 + Math.max(...sets[0].map(R.suit)) };
  }
  function label(cards) {
    const { type, ranks } = rate(cards), r = i => R.RANKS[ranks[i]];
    return NAMES[type] + (type === 2 ? ` ${r(0)}、${r(1)}` : type === 6 ? '' : ` ${r(0)}`);
  }

  const net = (g, i) => g.chips[i] - START * (1 + g.loans[i]);
  const live = g => g.cards.flatMap((_, i) => (g.folded[i] ? [] : [i]));
  const owe = (g, i) => Math.min(g.top - g.bet[i], g.chips[i]);
  const top = (list, cards) => list.reduce((a, b) => (rate(cards(b)).value > rate(cards(a)).value ? b : a));
  function pay(g, i, n) { g.chips[i] -= n; g.bet[i] += n; g.put[i] += n; }

  function fresh(g, random) {
    const n = g.chips.length, fill = x => Array(n).fill(x);
    const deck = Array.from({ length: DECK }, (_, i) => LOW + i);
    for (let i = DECK - 1; i > 0; i--) { const j = random(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    g.chips.forEach((c, i) => { if (c < UNIT) { g.chips[i] += START; g.loans[i]++; } });
    Object.assign(g, { deck, cards: Array.from({ length: n }, () => []), folded: fill(false), put: fill(0), bet: fill(0), opened: fill(false), acts: fill(null), last: null, result: null, ready: [...g.bots] });
    g.chips.forEach((_, i) => { g.cards[i].push(g.deck.pop()); pay(g, i, ANTE); });
    street(g);
  }
  // 每人發一張明牌，牌面最大的人先說話。只剩一個人還有籌碼時沒得下注，直接發下去。
  function street(g) {
    live(g).forEach(i => g.cards[i].push(g.deck.pop()));
    const can = live(g).filter(i => g.chips[i] > 0);
    Object.assign(g, { top: 0, raises: 0, turn: -1 });
    g.bet.fill(0); g.acted = g.bet.map(() => false); g.acts = g.acts.map((a, i) => (g.folded[i] || (a?.t === 'all' && !g.chips[i]) ? a : null));
    if (can.length > 1) { g.phase = 'bet'; g.turn = top(can, i => g.cards[i].slice(1)); } else afterStreet(g);
  }
  function afterStreet(g) {
    g.turn = -1;
    g.phase = g.cards[live(g)[0]].length < 5 ? 'draw' : 'open';
  }
  function advance(g) {
    const n = g.chips.length;
    if (live(g).length === 1) return settle(g);
    for (let k = 1; k <= n; k++) {
      const i = (g.turn + k) % n;
      if (!g.folded[i] && g.chips[i] > 0 && (!g.acted[i] || g.bet[i] < g.top)) { g.turn = i; return; }
    }
    if (g.cards[live(g)[0]].length < 5) street(g); else afterStreet(g);
  }
  // 籌碼不夠的人只能贏到每個人和他一樣多的部分，所以照押的多寡分層，一層一層找贏家。沒有人跟的部分會回到自己手上。
  function settle(g) {
    const alive = live(g), back = g.put.map(() => 0);
    let low = 0;
    for (const lv of [...new Set(alive.map(i => g.put[i]))].sort((a, b) => a - b)) {
      const pot = g.put.reduce((t, x) => t + Math.max(0, Math.min(x, lv) - low), 0), who = alive.filter(i => g.put[i] >= lv);
      back[who.length > 1 ? top(who, i => g.cards[i]) : who[0]] += pot;
      low = lv;
    }
    back.forEach((b, i) => { g.chips[i] += b; });
    const shown = alive.length > 1, won = shown ? top(alive, i => g.cards[i]) : alive[0];
    Object.assign(g, { phase: 'show', turn: -1, result: { won, shown, pot: g.put.reduce((a, b) => a + b), net: back.map((b, i) => b - g.put[i]) } });
  }
  function next(g, random) {
    if (g.hand >= g.total) { g.phase = 'over'; g.winner = g.chips.map((_, i) => net(g, i)).reduce((b, x, i, a) => (x > a[b] ? i : b), 0); return; }
    g.hand++; fresh(g, random);
  }

  // 現在能加的上限。最後一張發完才能梭哈。其他人都全押了就不能再加，加了也沒有人能跟。
  const alone = (g, i) => !live(g).some(k => k !== i && g.chips[k] > 0);
  const room = (g, i) => (g.raises >= MAX_RAISES || alone(g, i) ? 0 : Math.max(0, Math.min(MAX_RAISE, g.chips[i] - (g.top - g.bet[i]))));
  const allIn = (g, i) => g.cards[i].length === 5 && !alone(g, i) && g.chips[i] > g.top - g.bet[i];

  function act(g, seat, m, random) {
    if (g.phase === 'show') {
      if (m.type !== 'ready') return '這局結束了';
      g.ready[seat] = true;
      if (g.ready.every(Boolean)) { next(g, random); g.step++; }
      return null;
    }
    if (g.phase !== 'bet') return g.phase === 'over' ? '這桌已經結束' : '等一下，正在開牌';
    if (g.turn !== seat) return '還沒輪到你';
    const due = owe(g, seat);
    let a;
    if (m.type === 'fold') {
      if (!due) return '不用跟注，可以直接過';
      g.folded[seat] = true; a = { t: 'fold', n: 0 };
    } else if (m.type === 'call') {
      pay(g, seat, due); a = { t: !due ? 'check' : g.chips[seat] ? 'call' : 'all', n: due };
    } else if (m.type === 'raise' || m.type === 'all') {
      if (m.type === 'all' && !allIn(g, seat)) return g.cards[seat].length < 5 ? '最後一張發完才能梭哈' : alone(g, seat) ? '其他人都全押了' : '籌碼不夠加注';
      if (m.type === 'raise') {
        if (!Number.isInteger(m.n) || m.n < UNIT || m.n % UNIT) return `加注要是 ${UNIT} 的倍數`;
        if (m.n > room(g, seat)) return alone(g, seat) ? '其他人都全押了' : g.raises >= MAX_RAISES ? '這輪不能再加注了' : g.chips[seat] < due + m.n ? '籌碼不夠' : `一次最多加 ${MAX_RAISE}`;
      }
      const n = m.type === 'all' ? g.chips[seat] : due + m.n;
      pay(g, seat, n); g.top = g.bet[seat]; g.raises++; g.acted.fill(false);
      a = { t: g.chips[seat] ? 'raise' : 'all', n, up: n - due };
    } else return '看不懂這個動作';
    g.acted[seat] = true; g.acts[seat] = a; g.last = { ...a, seat, id: g.step };
    advance(g); g.step++;
    return null;
  }
  function expire(g, random) {
    if (g.phase === 'bet') return void act(g, g.turn, { type: owe(g, g.turn) ? 'fold' : 'call' }, random);
    if (g.phase === 'draw') street(g);
    else if (g.phase === 'open') {
      const i = live(g).find(k => !g.opened[k]);
      if (i === undefined) settle(g); else g.opened[i] = true;
    } else if (g.phase === 'show') next(g, random);
    else return;
    g.step++;
  }

  // 電腦：把看不到的牌隨機補滿很多次，估自己贏的機率，再和要付的籌碼比。只用自己看得到的牌。
  function chance(v, random, seat, times = 120) {
    const foes = v.cards.flatMap((_, i) => (i === seat || v.folded[i] ? [] : [i])), seen = new Set(v.cards.flat().filter(c => c != null));
    const rest = Array.from({ length: DECK }, (_, i) => LOW + i).filter(c => !seen.has(c));
    let won = 0;
    for (let t = 0; t < times; t++) {
      let k = 0;
      const draw = () => { const j = k + random(rest.length - k); [rest[k], rest[j]] = [rest[j], rest[k]]; return rest[k++]; };
      const full = i => { const c = v.cards[i].map(x => x ?? draw()); while (c.length < 5) c.push(draw()); return rate(c).value; };
      const mine = full(seat);
      if (foes.every(i => full(i) < mine)) won++;
    }
    return won / times;
  }
  function bot(v, random, seat) {
    if (v.phase === 'show') return { type: 'ready' };
    // 真人離線或逾時不替他加錢：不用付就過，要付就蓋牌。
    if (!v.bot) return { type: v.due ? 'fold' : 'call' };
    const p = chance(v, random, seat), n = v.folded.filter(x => !x).length, luck = random(100), odds = v.due / (v.pot + v.due);
    const strong = p > 1 / n + 0.22, sure = p > 0.82;
    if (v.all && ((sure && luck < 45) || (!v.due && luck < 3))) return { type: 'all' };
    if (v.room && ((strong && luck < 65) || luck < 6)) {
      const want = Math.round(v.pot * (sure ? 0.7 : 0.4) / UNIT) * UNIT;
      return { type: 'raise', n: Math.min(v.room, Math.max(UNIT, want)) };
    }
    // 對手肯加大注通常是真的有牌，所以要付越多，要求的勝算越高。
    const fear = Math.min(0.12, v.due / START * 0.4);
    return { type: !v.due || p > odds + fear ? 'call' : 'fold' };
  }

  const time = g => (g.phase === 'bet' && g.bots[g.turn] ? 0 : TIME[g.phase] || 0);
  (root.Games ||= {}).showhand = {
    id: 'showhand', name: '梭哈', poker: true, min: 2, max: 5, START, UNIT, HANDS, ANTE, MAX_RAISE, MAX_RAISES, NAMES, rate, label, act, expire, bot, window: time,
    options: o => ({ hands: HANDS.includes(o?.hands) ? o.hands : 10 }),
    deal(n, random, players, opts) {
      const g = { step: 0, hand: 1, total: opts?.hands || 10, bots: Array.from({ length: n }, (_, i) => !!players?.[i]?.bot), chips: Array(n).fill(START), loans: Array(n).fill(0), winner: null };
      fresh(g, random);
      return g;
    },
    // 別人的底牌要開牌後才看得到；其他人都蓋牌時，贏家也不用亮底牌。
    view(g, seat) {
      const mine = g.phase === 'bet' && g.turn === seat;
      return {
        step: g.step, phase: g.phase, hand: g.hand, total: g.total, turn: g.turn, winner: g.winner, time: g.phase === 'bet' || g.phase === 'show' ? time(g) : 0,
        cards: g.cards.map((l, i) => (i === seat || g.opened[i] ? l : [null, ...l.slice(1)])), opened: g.opened, folded: g.folded, bot: !!g.bots[seat],
        chips: g.chips, loans: g.loans, net: g.chips.map((_, i) => net(g, i)), bet: g.bet, put: g.put, pot: g.put.reduce((a, b) => a + b, 0), acts: g.acts, last: g.last, result: g.result, ready: g.ready,
        due: mine ? owe(g, seat) : 0, room: mine ? room(g, seat) : 0, all: mine && allIn(g, seat)
      };
    },
    waiting: g => (g.phase === 'bet' ? [g.turn] : g.phase === 'show' ? g.ready.flatMap((x, i) => (x ? [] : [i])) : []),
    over: g => g.phase === 'over', gain: g => g.chips.map((_, i) => net(g, i))
  };
})(globalThis);
