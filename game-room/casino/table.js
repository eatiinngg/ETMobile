// 電腦當莊的桌子：10 點半、21 點、百家樂共用下注、籌碼、換局和計時，各遊戲只寫發牌和比牌。
// 一桌打好幾局，籌碼帶著走，是遊戲用的點數，不涉及真錢。
// 階段：bet 大家同時下注 → play 輪流動作（百家樂沒有）→ draw 莊家一張一張補牌 → show 看輸贏 → 下一局或 over。
(function (root) {
  const { mix } = root.Cards;
  const START = 1000, UNIT = 20, HANDS = [5, 10, 20]; // 下注是 20 的倍數，百家樂抽 5% 才不會有小數
  const TIME = { bet: 40000, play: 40000, draw: 1100, show: 15000 };
  const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);

  // def 的欄位：
  //   spots {代號: 名稱} 下注的位置；decks 幾副牌
  //   start(g) 下好離手後發牌，並設定 phase 和 turn
  //   can(g, seat) 輪到的人能做的動作；move(g, seat, 動作) 套用動作；idle 時間到時代做的動作
  //   draw(g) 莊家的下一步，做完了回傳 false
  //   pay(g, seat) 回傳 { back 拿回的籌碼（含本金）, text }；mark(g) 選用，這局的紀錄
  //   see(g, seat) 看得到的牌；bot(v, random) 電腦的動作
  function make(def) {
    const net = (g, i) => g.chips[i] - START * (1 + g.loans[i]);
    function fresh(g) {
      const n = g.chips.length;
      Object.assign(g, { phase: 'bet', turn: -1, at: 0, bets: Array(n).fill(null), hands: Array.from({ length: n }, () => []), dealer: [], open: false, result: null, ready: [...g.bots] });
      // 籌碼輸光就再借一份，結算時扣回來，這樣沒有人要在旁邊乾等。
      g.chips.forEach((c, i) => { if (c < UNIT) { g.chips[i] += START; g.loans[i]++; } });
    }
    function begin(g, random) {
      g.deck = mix(random, def.decks);
      g.bets.forEach((b, i) => { if (sum(b)) g.last[i] = b; });
      if (g.bets.some(sum)) def.start(g); else settle(g);
    }
    function settle(g) {
      g.phase = 'show'; g.turn = -1; g.open = true;
      g.result = g.bets.map((b, i) => {
        if (!sum(b)) return null;
        const { back, text } = def.pay(g, i), staked = g.hands[i].length ? g.hands[i].reduce((t, h) => t + h.bet, 0) : sum(b);
        g.chips[i] += back;
        return { net: back - staked, text };
      });
      if (def.mark && g.bets.some(sum)) g.history.push(def.mark(g));
    }
    function next(g) {
      if (g.hand >= g.total) { g.phase = 'over'; g.winner = g.chips.map((_, i) => net(g, i)).reduce((b, x, i, a) => (x > a[b] ? i : b), 0); return; }
      g.hand++; fresh(g);
    }
    function act(g, seat, m, random) {
      if (g.phase === 'bet') {
        if (g.bets[seat]) return '你已經下注了';
        const b = m.type === 'bet' && m.bets;
        if (!b || typeof b !== 'object' || Array.isArray(b)) return '現在要先下注';
        const clean = {};
        for (const [k, x] of Object.entries(b)) {
          if (!Object.hasOwn(def.spots, k) || !Number.isInteger(x) || x < 0 || x % UNIT) return `下注要是 ${UNIT} 的倍數`;
          if (x) clean[k] = x;
        }
        if (sum(clean) > g.chips[seat]) return '籌碼不夠';
        g.bets[seat] = clean; g.chips[seat] -= sum(clean);
        // 還有人沒下注時不算換局面，不然別人正要送出的下注會作廢、倒數也會重來。
        if (g.bets.every(Boolean)) { begin(g, random); g.step++; }
        return null;
      }
      if (g.phase === 'show') {
        if (m.type !== 'ready') return '這局結束了';
        g.ready[seat] = true;
        if (g.ready.every(Boolean)) { next(g); g.step++; }
        return null;
      }
      if (g.phase !== 'play') return g.phase === 'over' ? '這桌已經結束' : '等一下，正在發牌';
      if (g.turn !== seat) return '還沒輪到你';
      if (!def.can(g, seat).includes(m.type)) return '現在不能這樣做';
      def.move(g, seat, m.type); g.step++;
      return null;
    }
    function expire(g, random) {
      if (g.phase === 'bet') { g.bets = g.bets.map(b => b || {}); begin(g, random); }
      else if (g.phase === 'play') def.move(g, g.turn, def.idle);
      else if (g.phase === 'draw') { if (!def.draw(g)) settle(g); }
      else if (g.phase === 'show') next(g);
      else return;
      g.step++;
    }
    const time = g => (g.phase === 'play' && g.bots[g.turn] ? 0 : TIME[g.phase] || 0);
    const view = (g, seat) => ({
      step: g.step, phase: g.phase, hand: g.hand, total: g.total, turn: g.turn, at: g.at, winner: g.winner, time: g.phase === 'draw' ? 0 : time(g),
      chips: [...g.chips], loans: [...g.loans], net: g.chips.map((_, i) => net(g, i)), bets: g.bets, last: g.last[seat] || null, bot: !!g.bots[seat],
      ...def.see(g, seat), can: g.phase === 'play' && g.turn === seat ? def.can(g, seat) : [], result: g.result, ready: [...g.ready], history: g.history
    });
    return (root.Games ||= {})[def.id] = {
      ...def, poker: true, min: 1, max: 6, START, UNIT, HANDS, act, expire, view, window: time,
      options: o => ({ hands: HANDS.includes(o?.hands) ? o.hands : 10 }),
      deal(n, random, players, opts) {
        const g = { step: 0, hand: 1, total: opts?.hands || 10, bots: Array.from({ length: n }, (_, i) => !!players?.[i]?.bot), chips: Array(n).fill(START), loans: Array(n).fill(0), last: Array(n).fill(null), history: [], winner: null };
        fresh(g);
        return g;
      },
      waiting: g => (g.phase === 'bet' ? g.bets : g.phase === 'show' ? g.ready : []).flatMap((x, i) => (x ? [] : [i])).concat(g.phase === 'play' ? [g.turn] : []),
      // 離線的人也由這裡代打：真人離線時不替他下注，已經下的注照打完。
      bot(v, random, seat) {
        if (v.phase === 'show') return { type: 'ready' };
        if (v.phase !== 'bet') return { type: def.bot(v, random, seat) };
        return { type: 'bet', bets: v.bot ? def.wager((1 + random(Math.min(10, Math.floor(v.chips[seat] / UNIT)))) * UNIT, random) : {} };
      },
      over: g => g.phase === 'over', gain: g => g.chips.map((_, i) => net(g, i))
    };
  }

  // 輪流動作的遊戲共用：把牌給有下注的人，換下一手還沒停的牌，全部停了就輪到莊家。
  const Turns = {
    start(g, cards) {
      for (let k = 0; k < cards; k++) { g.bets.forEach((b, i) => { if (b.main) (g.hands[i][0] ||= { cards: [], bet: b.main, done: false }).cards.push(g.deck.pop()); }); g.dealer.push(g.deck.pop()); }
    },
    advance(g) {
      for (let i = Math.max(0, g.turn); i < g.hands.length; i++) {
        const at = g.hands[i].findIndex(h => !h.done);
        if (at >= 0) { Object.assign(g, { phase: 'play', turn: i, at }); return; }
      }
      Object.assign(g, { phase: 'draw', turn: -1, at: 0 });
    }
  };
  root.Casino = { make, Turns, sum, START, UNIT, HANDS };
})(globalThis);
