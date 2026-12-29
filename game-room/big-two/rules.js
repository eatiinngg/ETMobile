// 大老二規則與牌局引擎。純函式，不碰畫面與網路，瀏覽器和 Node 測試共用。
// 牌用 0–51 表示：點數 = c >> 2（0 是 3，12 是 2），花色 = c & 3（梅花 0、方塊 1、紅心 2、黑桃 3），數字越大牌越大。
(function (root) {
  const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
  const SUITS = ['梅花', '方塊', '紅心', '黑桃'];
  const NAMES = { single: '單張', pair: '對子', straight: '順子', full: '葫蘆', quad: '鐵支', sf: '同花順' };
  const rank = c => c >> 2, suit = c => c & 3;
  const cardName = c => SUITS[suit(c)] + RANKS[rank(c)];
  const byCard = (a, b) => a - b;

  // 順子由小到大：A2345、34567 … 10JQKA、23456。JQKA2 這類繞圈的不算。
  const STRAIGHTS = [[0, 1, 2, 11, 12]];
  for (let i = 0; i <= 7; i++) STRAIGHTS.push([i, i + 1, i + 2, i + 3, i + 4]);
  STRAIGHTS.push([0, 1, 2, 3, 12]);
  const straightOrder = new Map(STRAIGHTS.map((s, i) => [s.join(), i]));

  // 回傳 { type, key }，同牌型比 key；不是合法牌型就回傳 null。
  function classify(cards) {
    const c = [...cards].sort(byCard), n = c.length;
    if (new Set(c).size !== n) return null;
    if (n === 1) return { type: 'single', key: c[0] };
    if (n === 2) return rank(c[0]) === rank(c[1]) ? { type: 'pair', key: c[1] } : null;
    if (n !== 5) return null;
    const count = {};
    for (const x of c) count[rank(x)] = (count[rank(x)] || 0) + 1;
    const groups = Object.entries(count).sort((a, b) => b[1] - a[1]);
    if (groups[0][1] === 4) return { type: 'quad', key: +groups[0][0] };
    if (groups[0][1] === 3 && groups[1][1] === 2) return { type: 'full', key: +groups[0][0] };
    const order = straightOrder.get(c.map(rank).join());
    if (order === undefined) return null;
    // 同樣點數的順子比最大那張的花色；A2345 的最大張是 5。
    const top = order === 0 ? c[2] : c[4];
    return { type: c.every(x => suit(x) === suit(c[0])) ? 'sf' : 'straight', key: order * 4 + suit(top) };
  }

  const bomb = t => (t === 'sf' ? 2 : t === 'quad' ? 1 : 0);
  function beats(a, b) {
    if (!a) return false;
    if (!b) return true;
    if (bomb(a.type) !== bomb(b.type)) return bomb(a.type) > bomb(b.type);
    return a.type === b.type && a.key > b.key;
  }

  function choose5(cards, fn) {
    const n = cards.length;
    for (let a = 0; a < n - 4; a++) for (let b = a + 1; b < n - 3; b++) for (let c = b + 1; c < n - 2; c++)
      for (let d = c + 1; d < n - 1; d++) for (let e = d + 1; e < n; e++) fn([cards[a], cards[b], cards[c], cards[d], cards[e]]);
  }

  // 列出所有能出的牌，弱的在前。must 是首手必須包含的牌。
  function legalPlays(hand, table, must) {
    const h = [...hand].sort(byCard), out = [], prev = table ? classify(table) : null;
    const add = cards => {
      if (must != null && !cards.includes(must)) return;
      const combo = classify(cards);
      if (combo && beats(combo, prev)) out.push({ cards, combo });
    };
    h.forEach(c => add([c]));
    for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length && rank(h[j]) === rank(h[i]); j++) add([h[i], h[j]]);
    choose5(h, add);
    const kind = { single: 0, pair: 1, straight: 2, full: 3, quad: 4, sf: 5 };
    return out.sort((x, y) => kind[x.combo.type] - kind[y.combo.type] || x.combo.key - y.combo.key || sum(x.cards) - sum(y.cards));
  }
  const sum = a => a.reduce((x, y) => x + y, 0);

  // 電腦與離線代打用的簡單策略。回傳要出的牌，或 null 表示 pass。
  function botPlay(hand, table, must, fewestOpponentCards) {
    const plays = legalPlays(hand, table, must);
    if (!plays.length) return null;
    const win = plays.find(p => p.cards.length === hand.length);
    if (win) return win.cards;
    const urgent = fewestOpponentCards <= 3;
    const calm = plays.filter(p => !bomb(p.combo.type));
    if (table) {
      if (!calm.length) return urgent ? plays[0].cards : null;
      const uses2 = p => p.cards.some(c => rank(c) === 12);
      const splits = p => p.cards.length === 1 && hand.filter(c => rank(c) === rank(p.cards[0])).length > 1;
      const nice = calm.find(p => !uses2(p) && !splits(p)) || calm.find(p => !uses2(p));
      if (nice) return nice.cards;
      return urgent || hand.length <= 6 ? calm[calm.length - 1].cards : null;
    }
    // 領出：先出含最小牌的五張，再來對子、單張；對手快出完時單張改出大的。
    const low = must != null ? must : Math.min(...hand);
    const five = calm.find(p => p.cards.length === 5 && p.cards.includes(low));
    if (five) return five.cards;
    const pair = calm.find(p => p.cards.length === 2 && p.cards.includes(low));
    if (pair) return pair.cards;
    const singles = calm.filter(p => p.cards.length === 1);
    if (urgent && singles.length) return singles[singles.length - 1].cards;
    return (singles[0] || plays[0]).cards;
  }

  function shuffle(random) {
    const d = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = random(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  // 牌局狀態：acts 是這輪各人的動作，pass 的人要等下一輪；ranks 是出完牌的先後；全部名次排定後才有 winner（第一名）。
  // 發牌：4 人、2 人各 13 張；3 人各 17 張，剩下那張給拿到最小牌的人。最小牌的持有者先出，且首手要含那張牌。
  function deal(n, random) {
    const deck = shuffle(random), each = n === 3 ? 17 : 13;
    const hands = Array.from({ length: n }, (_, i) => deck.slice(i * each, (i + 1) * each));
    const lowestHolder = () => hands.reduce((best, h, i) => (Math.min(...h) < Math.min(...hands[best]) ? i : best), 0);
    if (n === 3) hands[lowestHolder()].push(deck[51]);
    hands.forEach(h => h.sort(byCard));
    const turn = lowestHolder();
    return { hands, turn, must: hands[turn][0], table: null, by: null, acts: hands.map(() => null), ranks: [], winner: null };
  }

  // 檢查並套用一個動作，成功回傳 null，失敗回傳原因。cards 為 null 代表 pass。
  function act(g, seat, cards) {
    if (g.winner != null) return '這局已經結束';
    if (g.turn !== seat) return '還沒輪到你';
    if (!cards) {
      if (!g.table) return '你是領出的人，不能 pass';
      g.acts[seat] = 'pass';
      next(g, seat);
      return null;
    }
    if (!Array.isArray(cards) || !cards.every(c => g.hands[seat].includes(c))) return '你沒有這些牌';
    const why = check(cards, g.table, g.must);
    if (why) return why;
    g.hands[seat] = g.hands[seat].filter(c => !cards.includes(c));
    g.table = [...cards].sort(byCard);
    g.by = seat; g.must = null; g.acts[seat] = 'play';
    if (!g.hands[seat].length) {
      g.ranks = [...(g.ranks || []), seat];
      const left = g.hands.flatMap((h, i) => (h.length ? [i] : []));
      if (left.length === 1) { g.ranks.push(left[0]); g.winner = g.ranks[0]; return null; }
    }
    next(g, seat);
    return null;
  }

  // 輪到下一位還有牌、這輪也還沒 pass 的人。除了最後出牌的人都 pass 了，這輪就結束，由他領出；
  // 他如果已經出完，改由他的下一位還有牌的人領出。
  function next(g, seat) {
    const n = g.hands.length, after = s => Array.from({ length: n }, (_, k) => (s + 1 + k) % n).filter(i => g.hands[i].length);
    const turn = after(seat).find(i => i !== g.by && g.acts[i] !== 'pass');
    if (turn !== undefined) { g.turn = turn; g.acts[turn] = null; return; }
    g.turn = g.hands[g.by].length ? g.by : after(g.by)[0];
    g.table = null; g.by = null; g.acts = g.hands.map(() => null);
  }

  // 這幾張能不能出；能就回傳 null，不能就回傳給玩家看的原因。
  function check(cards, table, must) {
    const combo = classify(cards);
    if (!combo) return '這不是能出的牌型';
    if (must != null && !cards.includes(must)) return '第一手要包含' + cardName(must);
    if (!beats(combo, table ? classify(table) : null)) {
      const prev = classify(table);
      return prev.type === combo.type ? '要比桌上的' + NAMES[prev.type] + '大' : '桌上是' + NAMES[prev.type] + '，牌型不合';
    }
    return null;
  }

  // 依名次給分，每差一名差 2 分，加起來是 0：4 人是 +3、+1、-1、-3，3 人是 +2、0、-2，2 人是 +1、-1。
  function settle(g) {
    const n = g.hands.length;
    return g.hands.map((_, i) => n - 1 - 2 * g.ranks.indexOf(i));
  }

  const api = { RANKS, SUITS, NAMES, rank, suit, cardName, classify, beats, legalPlays, botPlay, deal, act, check, settle };
  if (typeof module !== 'undefined') module.exports = api; else root.BigTwo = api;
})(globalThis);
