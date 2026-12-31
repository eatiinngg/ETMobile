// 胡鬧咖啡廳的規則。訂單、原料、杯子都是公開的，只有牌庫的順序看不到。
// BOARD 照英文規則書的圖。DRINKS 標「擬」的配方和所有張數是自己排的，規則書沒有完整清單；要換成實體版的只改這裡。
(function (root) {
  const ITEMS = { bean: '咖啡豆', milk: '牛奶', steam: '蒸氣', ice: '冰塊', tea: '茶葉', choco: '巧克力', caramel: '焦糖', water: '水' };
  // 4×4，由左到右、由上到下。前四種各 3 格，後四種（稀有原料）各 1 格。
  const BOARD = [
    'ice', 'caramel', 'steam', 'bean',
    'bean', 'milk', 'ice', 'water',
    'tea', 'steam', 'milk', 'bean',
    'milk', 'ice', 'choco', 'steam'
  ];
  const RARE = ['tea', 'choco', 'caramel', 'water'], CORNERS = [0, 3, 12, 15];
  // n：張數，共 80 張。sp：特殊訂單，完成拿 1 個加速標記。
  const DRINKS = {
    ristretto: { name: '短萃濃縮', n: 2, need: ['bean', 'steam'] },
    espresso: { name: '濃縮咖啡', n: 2, need: ['bean', 'steam'] },
    doppio: { name: '雙份濃縮', n: 4, need: ['bean', 'bean', 'steam'] },
    americano: { name: '美式咖啡', n: 5, need: ['bean', 'water', 'steam'] },
    coldbrew: { name: '冷萃咖啡', n: 5, need: ['bean', 'water', 'ice'] },
    latte: { name: '拿鐵', n: 5, need: ['bean', 'milk', 'steam'] },
    einspanner: { name: '維也納咖啡', n: 4, need: ['bean', 'milk', 'steam'] },
    macchiato: { name: '拿鐵瑪奇朵', n: 4, need: ['bean', 'milk', 'steam'] },
    icelatte: { name: '冰拿鐵', n: 6, need: ['bean', 'milk', 'ice'] }, // 擬
    milktea: { name: '熱奶茶', n: 5, need: ['tea', 'milk', 'steam'] },
    icemilktea: { name: '冰奶茶', n: 5, need: ['tea', 'milk', 'ice'] }, // 擬
    cocoa: { name: '熱可可', n: 5, need: ['choco', 'milk', 'steam'] }, // 擬
    icecocoa: { name: '冰可可', n: 5, need: ['choco', 'milk', 'ice'] },
    icegreen: { name: '冰綠茶', n: 3, sp: 1, need: ['tea', 'water', 'ice'] },
    iceblack: { name: '冰紅茶', n: 3, sp: 1, need: ['tea', 'water', 'ice'] },
    mocha: { name: '摩卡', n: 3, sp: 1, need: ['bean', 'choco', 'milk', 'steam'] }, // 擬
    icemocha: { name: '冰摩卡', n: 4, sp: 1, need: ['bean', 'choco', 'milk', 'ice'] },
    caramellatte: { name: '焦糖拿鐵', n: 4, sp: 1, need: ['bean', 'caramel', 'milk', 'steam'] },
    icecaramel: { name: '冰焦糖拿鐵', n: 3, sp: 1, need: ['bean', 'caramel', 'milk', 'ice'] }, // 擬
    chococaramel: { name: '焦糖可可', n: 3, sp: 1, need: ['caramel', 'choco', 'milk', 'steam'] } // 擬
  };
  const UPS = {
    pair: { name: '擠一擠', text: '走進有其他米寶的格子，原料拿 2 份' },
    diag: { name: '斜著走', text: '移動時可以走斜的' },
    corner: { name: '角落加倍', text: '走進四個角落的格子，原料拿 2 份' },
    rare: { name: '稀有加倍', text: '焦糖、巧克力、水、茶葉都拿 2 份' }
  };
  // 開局訂單：FIRST 是起始玩家、OTHERS 是其他人，依序放進 1 號格、2 號格的張數。
  const FIRST = [2, 1], OTHERS = [1, 2];
  const CUPS = 3, CUP_MAX = 4, STEPS = 3, LAST = 4, BAD_END = 5, UP_COST = 3, STEP_MS = 330;

  const kind = c => c.split('-')[0], drink = c => DRINKS[kind(c)];
  const makeDeck = () => Object.entries(DRINKS).flatMap(([k, d]) => Array.from({ length: d.n }, (_, i) => `${k}-${i}`));
  const same = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
  const note = (g, e) => { g.log.push(e); g.logged++; if (g.log.length > 40) g.log.shift(); };
  const occupied = (g, cell, me) => g.meeples.some((m, i) => i !== me && m.cell === cell);
  const near = (a, b, diag) => { const x = Math.abs(a % 4 - b % 4), y = Math.abs((a >> 2) - (b >> 2)); return diag ? Math.max(x, y) === 1 : x + y === 1; };
  // 走進一格拿到幾份。加倍效果可以疊，例如角落又有別的米寶就是 4 份。
  const amount = (g, seat, me, cell) => {
    const up = g.ups[seat], x2 = [up.includes('pair') && occupied(g, cell, me), up.includes('corner') && CORNERS.includes(cell), up.includes('rare') && RARE.includes(BOARD[cell])];
    return 2 ** x2.filter(Boolean).length;
  };
  const gain = (g, seat, me, path) => path.flatMap(c => Array(amount(g, seat, me, c)).fill(BOARD[c]));
  // 路線合不合規則，合規回傳 null。partial：還在選路線，先不檢查終點。
  function checkPath(g, seat, me, path, partial) {
    if (!Array.isArray(path) || !path.length) return '至少要走 1 格';
    const m = g.meeples[me];
    if (!Number.isInteger(me) || !m || m.by !== seat) return '這不是你的米寶';
    if (path.length > STEPS + g.rush[seat]) return g.rush[seat] ? '加速標記不夠' : `最多走 ${STEPS} 格`;
    let at = m.cell;
    for (const c of path) {
      if (!Number.isInteger(c) || c < 0 || c > 15 || !near(at, c, g.ups[seat].includes('diag'))) return '只能走到隔壁的格子';
      at = c;
    }
    return !partial && occupied(g, at, me) ? '不能停在有其他米寶的格子' : null;
  }
  // 倒掉、倒入之後三個杯子的樣子。不合規則時回傳原因。
  function pour(g, seat, to, dump) {
    if (!Array.isArray(to) || to.length !== g.tokens.length || !Array.isArray(dump)) return '每一份原料都要決定放哪裡';
    if (dump.some(i => !Number.isInteger(i) || i < 0 || i >= CUPS)) return '沒有這個杯子';
    const cups = g.cups[seat].map((c, i) => (dump.includes(i) ? [] : [...c]));
    for (let k = 0; k < to.length; k++) {
      if (to[k] === -1) continue;
      if (!Number.isInteger(to[k]) || !cups[to[k]]) return '沒有這個杯子';
      if (cups[to[k]].push(g.tokens[k]) > CUP_MAX) return `一杯最多放 ${CUP_MAX} 份`;
    }
    return cups;
  }
  // 這幾杯各自能完成哪張訂單：同樣的飲料先出最急的。skip 是玩家說先不出的杯子。
  function matches(orders, cups, skip = []) {
    const left = [...orders].sort((a, b) => b.at - a.at);
    return cups.map((cup, i) => {
      const k = cup.length && !skip.includes(i) ? left.findIndex(o => same(drink(o.c).need, cup)) : -1;
      return k < 0 ? null : left.splice(k, 1)[0];
    });
  }

  const others = (g, seat) => { const n = g.orders.length; return n === 2 ? [(seat + 1) % 2] : [(seat + 1) % n, (seat + 2) % n]; };
  function close(g, why, by) { if (!g.closed) { g.closed = why; note(g, { t: 'closed', why, by }); } }
  function draw(g, seat, n, at = 1) {
    const got = g.deck.splice(0, n);
    g.orders[seat].push(...got.map(c => ({ c, at })));
    return got.length;
  }
  function nextTurn(g, seat) { g.turn = seat; g.phase = 'move'; g.upped = false; g.turns++; }
  function endTurn(g, seat, made) {
    if (made) {
      const got = others(g, seat).map(i => [i, draw(g, i, made)]).filter(x => x[1]);
      if (got.length) note(g, { t: 'orders', by: seat, got });
    }
    const late = g.orders[seat].filter(o => o.at === LAST).length;
    g.orders[seat] = g.orders[seat].filter(o => o.at < LAST).map(o => ({ c: o.c, at: o.at + 1 }));
    if (late) { g.bad[seat] += late; g.rush[seat] += late; note(g, { t: 'bad', by: seat, n: late }); }
    // 兩人局比較鬆，原作規定自己回合結束要再接 1 張。
    if (g.orders.length === 2 && draw(g, seat, 1)) note(g, { t: 'extra', by: seat });
    if (!g.deck.length) close(g, 'deck');
    if (g.bad[seat] >= BAD_END) close(g, 'bad', seat);
    const next = (seat + 1) % g.orders.length;
    if (g.closed && next === g.start) return finish(g);
    nextTurn(g, next);
  }
  const score = (g, i) => g.done[i] + 2 * g.ups[i].length - g.bad[i];
  function finish(g) {
    // 同分先比完成的訂單，再比加速標記，還是一樣就一起贏。
    const rank = i => score(g, i) * 1e6 + g.done[i] * 1e3 + g.rush[i], all = g.orders.map((_, i) => i), best = Math.max(...all.map(rank));
    g.phase = 'end'; g.winners = all.filter(i => rank(i) === best); g.winner = g.winners[0];
  }

  function deal(n, random) {
    const deck = makeDeck();
    for (let i = deck.length - 1; i > 0; i--) { const j = random(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const each = f => Array.from({ length: n }, f), start = random(n);
    const g = {
      step: 0, phase: 'place', start, turn: start, deck, meeples: [], tokens: [], upped: false, closed: null, winner: null, winners: null, turns: 0, log: [], logged: 0, mark: 0,
      orders: each(() => []), cups: each(() => Array.from({ length: CUPS }, () => [])), done: each(() => 0), bad: each(() => 0), rush: each(() => 0), ups: each(() => []), made: each(() => 0)
    };
    for (let k = 0; k < n; k++) { const i = (start + k) % n; (k ? OTHERS : FIRST).forEach((c, at) => draw(g, i, c, at + 1)); }
    // 兩人局每人兩個米寶，由後手先放，輪流放完。
    g.queue = n === 2 ? [1 - start, start, 1 - start, start] : each((_, k) => (start + k) % n);
    g.turn = g.queue[0];
    return g;
  }
  function placed(g) {
    g.queue.shift();
    if (g.queue.length) { g.turn = g.queue[0]; g.phase = 'place'; } else nextTurn(g, g.start);
  }

  const DO = {
    place(g, seat, m) {
      if (g.phase !== 'place') return '現在不用放米寶';
      if (!Number.isInteger(m.cell) || m.cell < 0 || m.cell > 15) return '沒有這一格';
      if (occupied(g, m.cell)) return '這格已經有米寶了';
      return () => {
        g.meeples.push({ by: seat, cell: m.cell });
        note(g, { t: 'place', by: seat, cell: m.cell });
        // 杯子都是空的時候，放哪一杯都一樣。
        if (g.cups[seat].every(c => !c.length)) { g.cups[seat][0].push(BOARD[m.cell]); placed(g); } else { g.tokens = [BOARD[m.cell]]; g.phase = 'pour'; }
      };
    },
    up(g, seat, m) {
      if (g.phase !== 'move') return '要在移動之前升級';
      if (g.upped) return '一個回合只能升級一次';
      if (typeof m.k !== 'string' || !Object.hasOwn(UPS, m.k)) return '沒有這個升級';
      if (g.ups[seat].includes(m.k)) return '這個升級已經啟動了';
      if (g.done[seat] < UP_COST) return `要有 ${UP_COST} 張完成的訂單`;
      return () => { g.done[seat] -= UP_COST; g.ups[seat].push(m.k); g.upped = true; note(g, { t: 'up', by: seat, k: m.k }); };
    },
    move(g, seat, m) {
      if (g.phase !== 'move') return '現在不能移動';
      const why = checkPath(g, seat, m.me, m.path);
      if (why) return why;
      return () => {
        const who = g.meeples[m.me], from = who.cell, path = [...m.path], used = Math.max(0, path.length - STEPS);
        g.tokens = gain(g, seat, m.me, path); g.rush[seat] -= used; who.cell = path.at(-1); g.phase = 'pour';
        note(g, { t: 'walk', by: seat, me: m.me, from, path, n: g.tokens.length, used, wait: path.length * STEP_MS });
      };
    },
    pour(g, seat, m) {
      if (g.phase !== 'pour') return '現在沒有原料要放';
      const cups = pour(g, seat, m.to, m.dump), setup = g.queue.length > 0;
      if (typeof cups === 'string') return cups;
      if (!Array.isArray(m.hold)) return '看不懂這個動作';
      return () => {
        g.tokens = [];
        if (setup) { g.cups[seat] = cups; return placed(g); }
        const got = matches(g.orders[seat], cups, m.hold).map((o, i) => o && (cups[i] = [], o)).filter(Boolean);
        g.cups[seat] = cups;
        g.orders[seat] = g.orders[seat].filter(o => !got.includes(o));
        for (const o of got) {
          g.done[seat]++; g.made[seat]++;
          if (drink(o.c).sp) g.rush[seat]++;
          note(g, { t: 'serve', by: seat, c: kind(o.c) });
        }
        endTurn(g, seat, got.length);
      };
    }
  };
  function act(g, seat, m) {
    if (g.phase === 'end') return '這局已經結束';
    if (seat !== g.turn) return '還沒輪到你';
    const run = m && typeof m === 'object' && typeof m.type === 'string' && Object.hasOwn(DO, m.type) ? DO[m.type](g, seat, m) : '看不懂這個動作';
    if (typeof run === 'string') return run;
    g.mark = g.logged; run(); g.step++;
    return null;
  }

  // ── 電腦：把每條路線拿到的原料，試著分給三個杯子，挑最有進度的。
  function plan(g, seat, tokens) {
    const seen = new Set(), list = [...g.orders[seat]].sort((a, b) => b.at - a.at || drink(a.c).need.length - drink(b.c).need.length)
      .filter(o => { const k = kind(o.c) + o.at; return !seen.has(k) && seen.add(k); }).slice(0, 6);
    const take = (pool, need) => { const rest = [...pool], miss = []; for (const x of need) { const i = rest.indexOf(x); if (i < 0) miss.push(x); else rest.splice(i, 1); } return [rest, miss]; };
    let best = { score: -1 };
    (function next(i, pool, used, score, jobs) {
      if (i === CUPS) { if (score > best.score) best = { score, jobs, left: pool }; return; }
      next(i + 1, pool, used, score, [...jobs, null]);
      const cup = g.cups[seat][i];
      list.forEach((o, k) => {
        if (used & 1 << k) return;
        const need = drink(o.c).need, [miss, extra] = take(need, cup), wrong = extra.length > 0;
        const [rest, lack] = take(pool, wrong ? need : miss), full = !lack.length;
        // 最後一格的訂單這回合沒做完就會變負評，做一半沒有用。
        const value = full ? 10 + o.at * 1.5 + (drink(o.c).sp ? 1.5 : 0) : o.at === LAST ? 0 : 4 * (need.length - lack.length) / need.length * (0.6 + o.at * 0.15);
        if (value) next(i + 1, rest, used | 1 << k, score + value - (wrong ? cup.length * 0.4 : 0), [...jobs, { need, wrong }]);
      });
    })(0, tokens, 0, 0, []);
    return best;
  }
  function botMove(g, seat) {
    const cache = new Map(), diag = g.ups[seat].includes('diag'), far = STEPS + Math.min(g.rush[seat], diag ? 1 : 2);
    let best = null;
    g.meeples.forEach((m, me) => {
      if (m.by !== seat) return;
      let layer = [{ at: m.cell, path: [], got: [] }];
      for (let d = 1; d <= far; d++) {
        const next = new Map();
        for (const s of layer) for (let c = 0; c < 16; c++) {
          if (!near(s.at, c, diag)) continue;
          const got = [...s.got, ...gain(g, seat, me, [c])].sort(), key = got.join();
          if (next.has(c + key)) continue;
          next.set(c + key, { at: c, path: [...s.path, c], got });
          if (occupied(g, c, me)) continue;
          if (!cache.has(key)) cache.set(key, plan(g, seat, got).score);
          const score = cache.get(key) - Math.max(0, d - STEPS) * 2;
          if (!best || score > best.score) best = { score, move: { type: 'move', me, path: [...s.path, c] } };
        }
        layer = [...next.values()];
      }
    });
    return best.move;
  }
  function bot(g, random, seat = g.seat) {
    if (g.phase === 'place') {
      const free = BOARD.map((_, c) => c).filter(c => !occupied(g, c)), want = g.orders[seat].flatMap(o => drink(o.c).need), worth = c => want.filter(x => x === BOARD[c]).length;
      const top = Math.max(...free.map(worth)), good = free.filter(c => worth(c) === top);
      return { type: 'place', cell: good[random(good.length)] };
    }
    if (g.phase === 'move') {
      const up = ['rare', 'pair', 'corner', 'diag'].find(k => !g.ups[seat].includes(k));
      if (!g.upped && up && g.done[seat] >= UP_COST && g.ups[seat].length < 2 && g.deckLeft > 30) return { type: 'up', k: up };
      return botMove(g, seat);
    }
    const { jobs } = plan(g, seat, g.tokens), to = g.tokens.map(() => -1), dump = [], cups = g.cups[seat].map(c => [...c]);
    jobs.forEach((j, i) => {
      if (!j) return;
      if (j.wrong) { dump.push(i); cups[i] = []; }
      const need = [...j.need];
      for (const x of cups[i]) need.splice(need.indexOf(x), 1);
      g.tokens.forEach((x, k) => { const at = need.indexOf(x); if (to[k] < 0 && at >= 0) { to[k] = i; need.splice(at, 1); } });
    });
    return { type: 'pour', to, dump, hold: [] };
  }

  (root.Games ||= {}).cafe = {
    id: 'cafe', name: '胡鬧咖啡廳', min: 2, max: 4, paced: true, deal, act, bot,
    view(g, seat) { const { deck, ...open } = g; return { ...open, seat, deckLeft: deck.length }; },
    waiting: g => (g.phase === 'end' ? [] : [g.turn]),
    over: g => g.phase === 'end',
    gain: g => g.orders.map((_, i) => (g.winners.includes(i) ? 1 : 0)),
    ITEMS, BOARD, RARE, CORNERS, DRINKS, UPS, FIRST, OTHERS, CUPS, STEPS, LAST, BAD_END, UP_COST, STEP_MS, CUP_MAX,
    kind, drink, same, near, occupied, amount, tokensOf: gain, checkPath, pour, matches, score, makeDeck, plan
  };
  if (typeof module !== 'undefined') module.exports = root.Games.cafe;
})(globalThis);
