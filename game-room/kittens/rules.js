// 爆炸貓規則引擎。純函式，不碰畫面與網路，瀏覽器和 Node 測試共用。
// 同名的牌完全等價，所以牌直接用名稱字串表示；g.draw[0] 是抽牌堆最上面。
//
// 流程（g.phase）：
//   turn   輪到 g.turn 出牌或抽牌
//   nope   有人剛出牌，等其他人出「拒絕」或放行；全部放行或時間到（有倒數時）才結算
//   insert g.turn 剛拆除爆炸貓，要決定插回哪裡
//   give   被索取的 g.ask.from 要選一張給 g.turn
//   pick   g.turn 用五張不同牌，從棄牌堆選一張
//   over   只剩一人
(function (root) {
  const CARDS = {
    kitten: { name: '爆炸貓', count: 4 }, defuse: { name: '拆除', count: 6 }, nope: { name: '拒絕', count: 5 },
    attack: { name: '攻擊', count: 4 }, skip: { name: '跳過', count: 4 }, favor: { name: '索取', count: 4 },
    shuffle: { name: '洗牌', count: 4 }, future: { name: '預知未來', count: 5 },
    cat1: { name: '壽司貓', count: 4 }, cat2: { name: '紙箱貓', count: 4 }, cat3: { name: '毛線貓', count: 4 },
    cat4: { name: '西瓜貓', count: 4 }, cat5: { name: '太空貓', count: 4 }
  };
  const TYPES = Object.keys(CARDS), HOLDABLE = TYPES.filter(t => t !== 'kitten');
  const ACTIONS = ['attack', 'skip', 'favor', 'shuffle', 'future'];
  const NOPE_MS = 6000;

  function mix(a, random) {
    for (let i = a.length - 1; i > 0; i--) { const j = random(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const take = (hand, card) => hand.splice(hand.indexOf(card), 1)[0];
  // hand 裡有沒有 cards 全部（含重複張數）。
  const holds = (hand, cards) => { const h = [...hand]; return cards.every(c => h.includes(c) && take(h, c)); };

  // 房間設定：timer 是「拒絕」要不要倒數。關掉時，等到所有人都放行或拒絕才結算。
  const options = raw => ({ timer: raw?.timer !== false });

  function deal(n, random, who, opts) {
    const rest = mix(HOLDABLE.filter(t => t !== 'defuse').flatMap(t => Array(CARDS[t].count).fill(t)), random);
    const hands = Array.from({ length: n }, () => [...rest.splice(0, 7), 'defuse']);
    const spare = n <= 3 ? 2 : CARDS.defuse.count - n;
    return {
      phase: 'turn', step: 0, timer: options(opts).timer, hands, alive: hands.map(() => true), turn: random(n),
      turns: 1,          // 目前玩家還要進行幾個回合（含這一回合）
      attacked: false,   // 這些回合是不是被攻擊來的，決定再攻擊時要不要疊加
      draw: mix([...rest, ...Array(spare).fill('defuse'), ...Array(n - 1).fill('kitten')], random),
      discard: [], pending: null, ask: null,
      known: hands.map(() => []), // 各人確定知道的牌堆頂端，洗牌或別人插牌後就作廢
      log: [], winner: null
    };
  }

  const others = (g, seat) => g.alive.flatMap((a, i) => (a && i !== seat ? [i] : []));
  function nextSeat(g) { let i = g.turn; do i = (i + 1) % g.hands.length; while (!g.alive[i]); return i; }
  // see 是看得到 card 內容的座位；沒給 see 就是公開。
  function log(g, event, see) { g.log.push(see ? { ...event, see } : event); if (g.log.length > 30) g.log.shift(); }
  function pass(g, turns) { g.turn = nextSeat(g); g.turns = turns; g.attacked = turns > 1; }
  function endTurn(g) { if (g.turns > 1) g.turns--; else pass(g, 1); g.phase = 'turn'; }

  // 這幾張可以當什麼出；不能出就回傳 null。
  function classify(cards) {
    const kinds = new Set(cards).size;
    if (cards.length === 1) return ACTIONS.includes(cards[0]) ? cards[0] : null;
    if (cards.length === 2 && kinds === 1) return 'pair';
    if (cards.length === 3 && kinds === 1) return 'triple';
    if (cards.length === 5 && kinds === 5) return 'five';
    return null;
  }
  const needsTarget = kind => ['favor', 'pair', 'triple'].includes(kind);

  // 出牌前的檢查，畫面也能用。v 只需要 seat、alive、counts、hand。
  function check(v, cards, target, want) {
    if (!Array.isArray(cards) || !cards.length || cards.length > 5 || !cards.every(c => HOLDABLE.includes(c)) || !holds(v.hand, cards)) return '你沒有這些牌';
    const kind = classify(cards);
    if (!kind) return cards.length > 1 ? '組合技要 2 張相同、3 張相同或 5 張都不同' : cards[0] === 'nope' ? '拒絕要在別人出牌後才能用' : cards[0] === 'defuse' ? '拆除會在抽到爆炸貓時自動使用' : '貓咪牌要湊組合技才能出';
    if (needsTarget(kind)) {
      if (!Number.isInteger(target) || target === v.seat || !v.alive[target]) return '要指定一位還在場的玩家';
      if (!v.counts[target]) return '那位玩家沒有手牌';
    }
    if (kind === 'triple' && !HOLDABLE.includes(want)) return '要指名一種牌';
    return null;
  }

  function resolve(g, random) {
    const p = g.pending, { by, target } = p;
    g.pending = null; g.phase = 'turn'; g.step++;
    if (p.nopes % 2) return log(g, { t: 'cancelled', by, kind: p.kind });
    const hand = g.hands[by];
    if (p.kind === 'skip') return endTurn(g);
    // 還沒走完的回合全部轉給下一位，再加 2。
    if (p.kind === 'attack') return pass(g, (g.attacked ? g.turns : 0) + 2);
    if (p.kind === 'shuffle') { mix(g.draw, random); g.known = g.known.map(() => []); return; }
    if (p.kind === 'future') { g.known[by] = g.draw.slice(0, 3); return; }
    if (p.kind === 'five') { g.phase = 'pick'; return; }
    // 對方可能在等待期間把最後一張「拒絕」用掉了。
    const from = g.hands[target];
    if (!from.length) return log(g, { t: 'empty', by, to: target });
    if (p.kind === 'favor') { g.phase = 'give'; g.ask = { from: target }; return; }
    if (p.kind === 'pair') {
      const card = take(from, from[random(from.length)]);
      hand.push(card);
      return log(g, { t: 'steal', by, to: target, card }, [by, target]);
    }
    const hit = from.includes(p.want);
    if (hit) hand.push(take(from, p.want));
    log(g, { t: hit ? 'named' : 'missed', by, to: target, card: p.want });
  }

  // 檢查並套用一個動作，成功回傳 null，失敗回傳原因。m 來自網路，不能信任。
  //   {type:'play', cards, target?, want?}  {type:'draw'}  {type:'nope'}  {type:'ok'}
  //   {type:'insert', pos}（0 是最上面）    {type:'give', card}  {type:'pick', card}
  function act(g, seat, m, random) {
    if (g.phase === 'over') return '這局已經結束';
    if (!m || !g.alive[seat]) return '你已經出局了';
    const hand = g.hands[seat];

    if (m.type === 'nope' || m.type === 'ok') {
      const p = g.pending;
      if (!p) return '現在沒有可以拒絕的牌';
      if (p.last === seat) return '不能回應自己剛出的牌';
      if (m.type === 'ok') {
        if (p.ok.includes(seat)) return '你已經放行了';
        p.ok.push(seat);
        if (others(g, p.last).every(i => p.ok.includes(i))) resolve(g, random);
        return null;
      }
      if (!hand.includes('nope')) return '你沒有「拒絕」';
      g.discard.push(take(hand, 'nope'));
      p.nopes++; p.last = seat; p.ok = []; g.step++;
      log(g, { t: 'nope', by: seat });
      return null;
    }

    if (g.phase === 'give') {
      if (seat !== g.ask.from) return '等對方選牌';
      if (m.type !== 'give' || !hand.includes(m.card)) return '要選一張手牌給對方';
      g.hands[g.turn].push(take(hand, m.card));
      log(g, { t: 'give', by: seat, to: g.turn, card: m.card }, [seat, g.turn]);
      g.ask = null; g.phase = 'turn'; g.step++;
      return null;
    }
    if (g.turn !== seat) return '還沒輪到你';
    if (g.phase === 'nope') return '等其他人回應';
    if (g.phase === 'pick') {
      if (m.type !== 'pick' || !g.discard.includes(m.card)) return '要從棄牌堆選一張';
      hand.push(take(g.discard, m.card));
      log(g, { t: 'pick', by: seat, card: m.card });
      g.phase = 'turn'; g.step++;
      return null;
    }
    if (g.phase === 'insert') {
      if (m.type !== 'insert' || !Number.isInteger(m.pos) || m.pos < 0 || m.pos > g.draw.length) return '要選擇爆炸貓放回的位置';
      g.draw.splice(m.pos, 0, 'kitten');
      g.known = g.known.map((k, i) => {
        if (i !== seat) return [];
        return m.pos <= k.length ? [...k.slice(0, m.pos), 'kitten', ...k.slice(m.pos)] : k;
      });
      endTurn(g); g.step++;
      return null;
    }

    if (m.type === 'draw') {
      const card = g.draw.shift();
      g.known.forEach(k => k.shift());
      g.step++;
      if (card !== 'kitten') { hand.push(card); log(g, { t: 'draw', by: seat, card }, [seat]); endTurn(g); return null; }
      if (hand.includes('defuse')) {
        g.discard.push(take(hand, 'defuse'));
        log(g, { t: 'defuse', by: seat });
        g.phase = 'insert';
        return null;
      }
      // 炸掉的爆炸貓離開遊戲，手牌進棄牌堆；沒走完的回合不會留給下一位。
      log(g, { t: 'boom', by: seat });
      g.discard.push(...hand.splice(0));
      g.alive[seat] = false; g.known[seat] = [];
      const left = others(g, -1);
      if (left.length === 1) { g.phase = 'over'; g.winner = left[0]; } else pass(g, 1);
      return null;
    }
    if (m.type !== 'play') return '看不懂這個動作';
    const why = check({ seat, alive: g.alive, counts: g.hands.map(h => h.length), hand }, m.cards, m.target, m.want);
    if (why) return why;
    const kind = classify(m.cards), p = { kind, by: seat, last: seat, nopes: 0, ok: [] };
    if (needsTarget(kind)) p.target = m.target;
    if (kind === 'triple') p.want = m.want;
    m.cards.forEach(c => g.discard.push(take(hand, c)));
    g.pending = p; g.phase = 'nope'; g.step++;
    log(g, { t: 'play', by: seat, kind, cards: [...m.cards], to: p.target, want: p.want });
    return null;
  }

  // 某個座位看得到的部分。別人的手牌、牌堆順序、別人偷看的結果都不能放進來。
  function view(g, seat) {
    return {
      seat, phase: g.phase, step: g.step, timer: g.timer !== false, hand: g.hands[seat] ? [...g.hands[seat]] : [], counts: g.hands.map(h => h.length), alive: [...g.alive],
      turn: g.turn, turns: g.turns, attacked: g.attacked, deck: g.draw.length,
      kittens: others(g, -1).length - (g.phase === 'insert' ? 2 : 1), // 牌堆裡的爆炸貓永遠比存活人數少一張
      discard: [...g.discard], pending: g.pending && { ...g.pending, ok: [...g.pending.ok] }, ask: g.ask && { ...g.ask },
      known: [...(g.known[seat] || [])], winner: g.winner,
      log: g.log.map(({ see, card, ...e }) => (card && (!see || see.includes(seat)) ? { ...e, card } : e))
    };
  }

  function waiting(g) {
    if (g.phase === 'over') return [];
    if (g.phase === 'nope') return others(g, g.pending.last).filter(i => !g.pending.ok.includes(i));
    return [g.phase === 'give' ? g.ask.from : g.turn];
  }

  // 電腦與離線代打。只用 view，所以不會偷看。
  const KEEP = ['defuse', 'nope', 'attack', 'skip', 'future', 'shuffle', 'favor']; // 由珍貴到普通，貓咪牌最不值錢
  const worth = c => (KEEP.includes(c) ? KEEP.length - KEEP.indexOf(c) : 0);
  const best = cards => cards.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  const worst = cards => cards.reduce((a, b) => (worth(b) < worth(a) ? b : a));
  function bot(v, random) {
    const { hand, seat } = v, has = c => hand.includes(c), play = (cards, more) => ({ type: 'play', cards, ...more });
    if (v.phase === 'nope') {
      const p = v.pending, active = p.nopes % 2 === 0;
      let i = v.turn; do i = (i + 1) % v.alive.length; while (!v.alive[i]);
      const hurtsMe = p.by !== seat && (p.target === seat || (p.kind === 'attack' && i === seat));
      return { type: has('nope') && (active ? hurtsMe : p.by === seat) ? 'nope' : 'ok' };
    }
    if (v.phase === 'give') return { type: 'give', card: worst(hand) };
    if (v.phase === 'pick') return { type: 'pick', card: best(v.discard) };
    // 自己還有回合要走就別放在上面。
    if (v.phase === 'insert') return { type: 'insert', pos: v.turns > 1 ? Math.min(v.deck, v.turns + random(v.deck + 1)) : random(2) ? 0 : random(v.deck + 1) };

    const risk = v.known.length ? +(v.known[0] === 'kitten') : v.kittens / v.deck;
    const targets = v.alive.flatMap((a, i) => (a && i !== seat && v.counts[i] ? [i] : []));
    const target = targets.length ? targets.reduce((a, b) => (v.counts[b] > v.counts[a] ? b : a)) : null;
    const count = c => hand.filter(x => x === c).length;
    if (target != null) {
      const triple = HOLDABLE.find(c => worth(c) === 0 && count(c) >= 3);
      if (triple && !has('defuse')) return play([triple, triple, triple], { target, want: 'defuse' });
      const pair = HOLDABLE.find(c => worth(c) === 0 && count(c) >= 2);
      if (pair) return play([pair, pair], { target });
    }
    if (risk === 0 || (risk < 0.2 && has('defuse'))) return { type: 'draw' };
    if (!v.known.length && has('future')) return play(['future']);
    if (risk === 1 || !has('defuse')) {
      for (const c of ['attack', 'skip']) if (has(c)) return play([c]);
      if (risk === 1 && has('shuffle')) return play(['shuffle']);
      if (!has('defuse') && target != null && has('favor')) return play(['favor'], { target });
    }
    return { type: 'draw' };
  }

  const api = {
    id: 'kittens', name: '爆炸貓', min: 2, max: 5, CARDS, HOLDABLE, NOPE_MS, classify, check, needsTarget,
    options, deal, act, view, waiting, bot,
    window: g => (g.phase === 'nope' && g.timer !== false ? NOPE_MS : 0), expire: resolve,
    over: g => g.phase === 'over', gain: g => g.hands.map((_, i) => +(i === g.winner))
  };
  if (typeof module !== 'undefined') module.exports = api; else (root.Games ||= {}).kittens = api;
})(globalThis);
