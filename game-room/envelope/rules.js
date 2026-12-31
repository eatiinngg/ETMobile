// 過年紅包保衛戰規則引擎。純函式，不碰畫面與網路，瀏覽器和 Node 測試共用。
// 牌是「種類-點數花色」的字串，例如 'luck-12H' 是紅心 Q 的恭喜發財。11 到 14 是 J、Q、K、A。
// 完全相同的牌等價。g.draw[0] 是牌堆最上面，g.discard 最後一張是棄牌堆最上面。
//
// 流程（g.phase）：
//   pick   開局每人從 g.offer 的角色選一個，全部選完才公開並開始
//   draw   小叔、舅媽決定第 1 張牌從哪裡拿
//   look   學霸表哥從 g.look 的三張選一張放回牌堆
//   turn   輪到 g.turn 出牌或結束回合
//   react  g.ask.left 的人要回應恭喜發財、挨家挨戶拜年、家族群組討紅包、划拳拼酒
//   swap   交換禮物，g.ask.left[0] 從 g.ask.cards 挑一張
//   save   g.ask.save 的紅包歸零，手上的「偷塞紅包」夠保命，決定要不要用
//   over   分出勝負，g.winner 是獲勝陣營
(function (root) {
  // gear：可以裝備（放在面前）；其他的用完就丟。畫面用邊框和底色區分這兩類。
  // count：4、5、6、7 人局各放幾張。要調整牌量改這裡，改完跑 test.js 看各陣營勝率。
  const CARDS = {
    luck: { name: '恭喜發財', count: [17, 20, 25, 28], target: true },
    polite: { name: '太客氣了', count: [8, 10, 12, 14] },
    sneak: { name: '偷塞紅包', count: [4, 5, 6, 7] },
    borrow: { name: '借我保管', count: [3, 4, 4, 5], target: true },
    age: { name: '歲數不小囉', count: [3, 4, 4, 5], target: true },
    drink: { name: '划拳拼酒', count: [2, 3, 3, 4], target: true },
    group: { name: '家族群組討紅包', count: [2, 2, 2, 3] },
    visit: { name: '挨家挨戶拜年', count: [1, 1, 1, 1] },
    lottery: { name: '發票中獎', count: [2, 2, 2, 3] },
    bonus: { name: '年終獎金', count: [1, 1, 1, 1] },
    swap: { name: '交換禮物', count: [1, 2, 2, 2] },
    dinner: { name: '吃年夜飯', count: [1, 1, 1, 1] },
    far: { name: '坐遠一點', count: [1, 2, 2, 2], gear: true },
    near: { name: '坐主桌旁', count: [1, 1, 1, 2], gear: true },
    sticker: { name: '貼圖連發', count: [1, 1, 2, 2], gear: true, range: 1 },
    horn: { name: '大聲公', count: [2, 2, 3, 3], gear: true, range: 2 },
    phone: { name: '智慧型手機', count: [1, 1, 1, 2], gear: true, range: 3 },
    video: { name: '視訊通話', count: [1, 1, 1, 1], gear: true, range: 4 },
    live: { name: '開直播', count: [1, 1, 1, 1], gear: true, range: 5 },
    hide: { name: '假裝不在家', count: [1, 2, 2, 2], gear: true },
    traffic: { name: '返鄉塞車', count: [2, 2, 3, 3], gear: true, target: true },
    cracker: { name: '大龍炮', count: [1, 1, 1, 1], gear: true }
  };
  const TYPES = Object.keys(CARDS);
  const ROLES = { lord: { name: '金主', side: 'lord' }, heir: { name: '帳房', side: 'lord' }, debt: { name: '討債集團', side: 'debt' }, cousin: { name: '內鬼', side: 'cousin' } };
  const SETUP = { 4: { lord: 1, heir: 0, debt: 2, cousin: 1 }, 5: { lord: 1, heir: 1, debt: 2, cousin: 1 }, 6: { lord: 1, heir: 1, debt: 3, cousin: 1 }, 7: { lord: 1, heir: 2, debt: 3, cousin: 1 } };
  // 角色和身份無關，公開給大家看。能力寫在用到的地方，用 is(v, seat, 代號) 判斷。less 是紅包上限少 1。
  const CHARS = {
    granny: { name: '阿嬤', sex: '女', trait: '疼孫', skill: '自己回合可以棄 1 張手牌補 1 紅包，每回合一次' },
    gossip: { name: '三姑', sex: '女', trait: '愛八卦', skill: '看別人的距離 -1' },
    grudge: { name: '二嬸', sex: '女', trait: '愛記仇', skill: '被人扣紅包時，抽對方 1 張手牌', less: 1 },
    sales: { name: '業務表姊', sex: '女', trait: '嘴甜', skill: '「恭喜發財」和「太客氣了」可以互換使用' },
    niece: { name: '小姪女', sex: '女', trait: '討喜', skill: '手牌用完時，補抽 1 張' },
    grandpa: { name: '阿公', sex: '男', trait: '重聽', skill: '別人看他的距離 +1' },
    toast: { name: '大伯', sex: '男', trait: '愛敬酒', skill: '「恭喜發財」每回合不限張數' },
    proud: { name: '姑丈', sex: '男', trait: '愛面子', skill: '他的「恭喜發財」要 2 張「太客氣了」才能擋' },
    otaku: { name: '宅男表弟', sex: '男', trait: '越挫越勇', skill: '每被扣 1 紅包，抽 1 張牌', less: 1 },
    scholar: { name: '學霸表哥', sex: '男', trait: '精打細算', skill: '回合開始看 3 張牌，留 2 張' },
    scratch: { name: '姨婆', sex: '女', trait: '愛刮刮樂', skill: '抽牌時亮出第 2 張，是紅心或方塊就多抽 1 張' },
    loan: { name: '小叔', sex: '男', trait: '手頭緊', skill: '抽牌時，第 1 張可以改從別人的手牌抽' },
    shy: { name: '表妹', sex: '女', trait: '怕見親戚', skill: '隨時都有一個「假裝不在家」，能和真的那張一起用' },
    seer: { name: '舅公', sex: '男', trait: '愛算命', skill: '判定時翻 2 張，用比較好的那張' },
    saver: { name: '舅媽', sex: '女', trait: '愛撿便宜', skill: '抽牌時，第 1 張可以改拿棄牌堆最上面那張' },
    packer: { name: '表叔', sex: '男', trait: '愛打包', skill: '有人出局時，拿走那個人所有的牌' }
  };
  const kind = c => c.split('-')[0], suit = c => c.slice(-1), rank = c => parseInt(c.split('-')[1], 10);
  const is = (v, seat, c) => v.chars?.[seat] === c;
  const MIN = 4, MAX = 7, TIMER_MS = 15000;

  function mix(a, random) {
    for (let i = a.length - 1; i > 0; i--) { const j = random(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const take = (a, x) => a.splice(a.indexOf(x), 1)[0];
  const holds = (hand, cards) => { const h = [...hand]; return cards.every(c => h.includes(c) && take(h, c)); };
  const num = (cards, k) => cards.filter(c => kind(c) === k).length;
  const living = v => v.alive.filter(Boolean).length;
  // 花色點數：照順序配一副撲克牌，每次跳 23 張，四種花色才會平均分到每種牌。
  const deck = n => TYPES.flatMap(t => Array(CARDS[t].count[n - MIN]).fill(t)).map((t, i) => { const p = i * 23 % 52; return `${t}-${2 + (p >> 2)}${'SHDC'[p % 4]}`; });

  // 房間設定。raw 可能是舊資料或空的，回傳一定合法；人數不會少於已經在房間裡的人。
  function options(raw, players) {
    const seats = Number.isInteger(raw?.seats) ? raw.seats : MIN;
    return { seats: Math.min(MAX, Math.max(MIN, seats, players || 0)), timer: raw?.timer === true };
  }

  function deal(n, random, who, opts) {
    const roles = mix(Object.entries(SETUP[n]).flatMap(([r, k]) => Array(k).fill(r)), random);
    const plain = opts?.chars === false, pool = mix(Object.keys(CHARS), random); // chars: false 只給測試比較用
    // 每人發 2 個不重複的角色選 1 個。
    const offer = roles.map((_, i) => pool.slice(i * 2, i * 2 + 2));
    const max = roles.map(r => (r === 'lord' ? 5 : 4)), draw = mix(deck(n), random);
    const g = {
      phase: plain ? 'turn' : 'pick', step: 0, offer: plain ? null : offer, chars: roles.map(() => null), timer: !!opts?.timer, roles, max, hp: [...max], alive: max.map(() => true), turn: roles.indexOf('lord'),
      hands: max.map(k => draw.splice(0, k)), gear: max.map(() => []), draw, discard: [],
      stage: 'play',        // start：回合開始的判定還沒做完；play：已經進到抽牌或出牌
      used: false,          // 這回合出過「恭喜發財」了沒
      healed: false,        // 這回合用過阿嬤的能力了沒
      look: null, ask: null,
      hits: [],             // 還沒結算的扣紅包 {seat, n, by}，by 是 null 代表沒有人要負責
      heat: max.map(() => 0), // 大家都看得到的表現：正數是跟金主作對，負數是幫金主。給電腦玩家判斷用
      log: [], winner: null,
      logged: 0, mark: 0, turns: 0 // 紀錄總數、這個動作之前的紀錄數、第幾個回合，給畫面演出用
    };
    if (plain) startTurn(g, random);
    return g;
  }
  function choose(g, seat, c, random) {
    g.chars[seat] = c;
    if (CHARS[c].less) { g.max[seat]--; g.hp[seat]--; }
    if (g.chars.includes(null)) return;
    g.offer = null; g.step++; startTurn(g, random);
  }
  function log(g, event, see) { g.logged = (g.logged || 0) + 1; g.log.push(see ? { ...event, see } : event); if (g.log.length > 24) g.log.shift(); }

  function flip(g, random) {
    if (!g.draw.length) g.draw = mix(g.discard.splice(0), random);
    return g.draw.shift();
  }
  function drawCards(g, seat, n, random) { while (n--) { const c = flip(g, random); if (!c) return; g.hands[seat].push(c); } }
  // 判定：翻牌堆最上面一張看花色。舅公翻兩張，自動用比較好的。
  const GOOD = { hide: c => suit(c) === 'H', traffic: c => suit(c) === 'H', cracker: c => !(suit(c) === 'S' && rank(c) <= 9) };
  function judge(g, seat, why, random) {
    const cards = [];
    for (let k = is(g, seat, 'seer') ? 2 : 1; k--;) { const c = flip(g, random); if (c) cards.push(c); }
    const ok = cards.length ? cards.some(GOOD[why]) : why === 'cracker';
    g.discard.push(...cards);
    log(g, { t: 'judge', by: seat, why, cards, ok });
    return ok;
  }
  const next = (g, i) => { do i = (i + 1) % g.alive.length; while (!g.alive[i]); return i; };
  const drop = (g, from, c) => g.discard.push(take(from, c));

  // 回合開始：先判定大龍炮，再判定返鄉塞車，然後抽牌。
  function startTurn(g, random) {
    const seat = g.turn, gear = g.gear[seat], bomb = gear.find(c => kind(c) === 'cracker');
    Object.assign(g, { used: false, healed: false, stage: 'start', phase: 'turn', ask: null }); g.turns = (g.turns || 0) + 1;
    if (bomb) {
      if (judge(g, seat, 'cracker', random)) g.gear[next(g, seat)].push(take(gear, bomb));
      else { drop(g, gear, bomb); g.hits = [{ seat, n: 3, by: null, card: 'cracker' }]; return settle(g, random); }
    }
    trafficCheck(g, random);
  }
  function trafficCheck(g, random) {
    const seat = g.turn, jam = g.gear[seat].find(c => kind(c) === 'traffic');
    if (jam) {
      const free = judge(g, seat, 'traffic', random);
      drop(g, g.gear[seat], jam);
      if (!free) return nextTurn(g, random);
    }
    drawPhase(g, random);
  }
  function drawPhase(g, random) {
    const seat = g.turn, hand = g.hands[seat], had = hand.length;
    g.stage = 'play'; g.phase = 'turn'; g.ask = null;
    if ((is(g, seat, 'loan') && g.hands.some((h, i) => i !== seat && g.alive[i] && h.length)) || (is(g, seat, 'saver') && g.discard.length)) { g.phase = 'draw'; return; }
    if (is(g, seat, 'scholar')) {
      drawCards(g, seat, 3, random);
      if (hand.length - had === 3) { g.look = hand.splice(had); g.phase = 'look'; }
      return;
    }
    drawCards(g, seat, 2, random);
    if (is(g, seat, 'scratch') && hand.length === had + 2) {
      const card = hand.at(-1), more = 'HD'.includes(suit(card));
      log(g, { t: 'scratch', by: seat, card, more });
      if (more) drawCards(g, seat, 1, random);
    }
  }
  function firstCard(g, from, random) {
    const seat = g.turn;
    if (from === 'discard') { const card = g.discard.pop(); g.hands[seat].push(card); log(g, { t: 'bargain', by: seat, card }); } else if (from === 'deck') drawCards(g, seat, 1, random);
    else steal(g, seat, from, 'hand', random);
    drawCards(g, seat, 1, random); g.phase = 'turn'; g.step++;
  }
  function keep(g, back) { g.draw.unshift(take(g.look, back)); g.hands[g.turn].push(...g.look); g.look = null; g.phase = 'turn'; g.step++; }
  function nextTurn(g, random) { g.turn = next(g, g.turn); startTurn(g, random); }

  // 小姪女手牌用完就補 1 張。自己的回合要等牌結算完，拼酒要等拼完。
  function refill(g, random) {
    const i = g.chars.indexOf('niece');
    if (i < 0 || !g.alive[i] || g.hands[i].length || g.phase === 'over') return;
    const busy = g.phase !== 'turn' && (g.turn === i || g.ask?.save === i || g.ask?.duel?.includes(i) || g.ask?.left?.includes(i));
    if (!busy) drawCards(g, i, 1, random);
  }

  // 圓桌距離：跳過出局的人取較短的一邊，減自己的「坐主桌旁」，加對方的「坐遠一點」，最小 1。
  function distance(v, a, b) {
    const { alive, gear } = v;
    const ring = alive.flatMap((x, i) => (x ? [i] : [])), d = Math.abs(ring.indexOf(a) - ring.indexOf(b));
    return Math.max(1, Math.min(d, ring.length - d) - num(gear[a], 'near') + num(gear[b], 'far') - is(v, a, 'gossip') + is(v, b, 'grandpa'));
  }
  const reach = (v, seat) => Math.max(1, ...v.gear[seat].map(c => CARDS[kind(c)].range || 1));
  // 「恭喜發財」不限張數：大伯，或裝備了「貼圖連發」。
  const freely = v => is(v, v.seat, 'toast') || num(v.gear[v.seat], 'sticker') > 0;

  // 這張牌在自己的回合當什麼出：業務表姊的「太客氣了」可以當「恭喜發財」。
  const kindOf = (v, c) => (kind(c) === 'polite' && is(v, v.seat, 'sales') ? 'luck' : kind(c));
  // 要用哪幾張牌回應；湊不出來回傳 null。
  const wants = ask => (ask.kind === 'drink' || ask.kind === 'group' ? 'luck' : 'polite');
  function cover(v, hand, seat) {
    const need = wants(v.ask), kinds = is(v, seat, 'sales') ? [need, need === 'luck' ? 'polite' : 'luck'] : [need], count = v.ask.need?.[seat] || 1;
    const ok = kinds.flatMap(k => hand.filter(c => kind(c) === k));
    return ok.length >= count ? ok.slice(0, count) : null;
  }

  // 以下兩個畫面也會用。v 要有 seat、alive、chars、roles、gear、counts、hand、hp、max、used。
  function targets(v, card) {
    const k = kindOf(v, card);
    return v.alive.flatMap((a, i) => {
      if (!a || i === v.seat) return [];
      if (k === 'traffic') return v.roles[i] === 'lord' || num(v.gear[i], 'traffic') ? [] : [i];
      if ((k === 'borrow' || k === 'age') && !v.counts[i] && !v.gear[i].length) return [];
      const limit = k === 'luck' ? reach(v, v.seat) : k === 'borrow' ? 1 : Infinity;
      return distance(v, v.seat, i) <= limit ? [i] : [];
    });
  }
  // 這張牌現在能不能出（還沒看對象）。可以就回傳 null。
  function playable(v, card) {
    if (!v.hand.includes(card)) return '你沒有這張牌';
    const k = kindOf(v, card), full = i => !v.alive[i] || v.hp[i] >= v.max[i];
    if (k === 'polite') return '太客氣了要在被恭喜發財時才能用';
    if (k === 'luck' && v.used && !freely(v)) return '每回合只能出 1 張恭喜發財';
    if (k === 'sneak' && living(v) === 2) return '只剩 2 人時不能補紅包';
    if (k === 'sneak' && full(v.seat)) return '你的紅包已經滿了';
    if (k === 'dinner' && v.alive.every((_, i) => full(i))) return '大家的紅包都是滿的';
    if (CARDS[k].gear && k !== 'traffic' && num(v.gear[v.seat], k)) return '你面前已經有一張同名的牌';
    if (CARDS[k].target && !targets(v, card).length) return k === 'age' ? '其他人都沒有牌' : k === 'traffic' ? '沒有可以放的人' : '距離內沒有可以選的人';
    return null;
  }

  function hostile(g, by, to) {
    if (g.roles[by] === 'lord') return;
    if (g.roles[to] === 'lord') g.heat[by] += 2;
    else if (g.heat[to] > 0) g.heat[by]--;
    else if (g.heat[to] < 0) g.heat[by]++;
  }

  // 依序扣紅包。有人歸零又能保命時先停下來問，回答後再接著扣。
  function settle(g, random) {
    g.step++;
    while (g.hits.length) {
      const h = g.hits[0], { seat } = h;
      if (!h.done) { h.done = true; g.hp[seat] -= h.n; log(g, { t: 'hurt', by: seat, n: h.n, card: h.card }); }
      if (g.hp[seat] <= 0) {
        if (num(g.hands[seat], 'sneak') + g.hp[seat] > 0) { g.phase = 'save'; g.ask = { kind: 'save', save: seat }; return; }
        g.hits.shift(); die(g, seat, h.by, random);
        if (g.winner) return;
        continue;
      }
      g.hits.shift(); revenge(g, h, random);
    }
    g.phase = 'turn'; g.ask = null;
    if (!g.alive[g.turn]) nextTurn(g, random);
    else if (g.stage === 'start') trafficCheck(g, random);
  }
  // 被扣紅包又還活著時的能力。
  function revenge(g, { seat, n, by }, random) {
    if (is(g, seat, 'otaku')) { drawCards(g, seat, n, random); log(g, { t: 'otaku', by: seat, n }); }
    if (is(g, seat, 'grudge') && by != null) while (n-- && g.hands[by].length) steal(g, seat, by, 'hand', random);
  }
  function steal(g, seat, target, from, random) {
    const pile = from === 'hand' ? g.hands[target] : g.gear[target], card = take(pile, from === 'hand' ? pile[random(pile.length)] : from);
    g.hands[seat].push(card);
    log(g, { t: 'steal', by: seat, to: target, card }, from === 'hand' ? [seat, target] : null);
  }
  function die(g, seat, by, random) {
    const role = g.roles[seat], heir = g.chars.findIndex((c, i) => c === 'packer' && i !== seat && g.alive[i]), all = [...g.hands[seat].splice(0), ...g.gear[seat].splice(0)];
    g.alive[seat] = false; g.hp[seat] = 0;
    log(g, { t: 'out', by: seat, role });
    if (heir >= 0) { g.hands[heir].push(...all); if (all.length) log(g, { t: 'pack', by: heir, to: seat, n: all.length }); } else g.discard.push(...all);
    const left = g.alive.flatMap((a, i) => (a ? [g.roles[i]] : []));
    if (role === 'lord') g.winner = left.length === 1 && left[0] === 'cousin' ? 'cousin' : 'debt';
    else if (left.every(r => ROLES[r].side === 'lord')) g.winner = 'lord';
    if (g.winner) { g.phase = 'over'; g.ask = null; g.hits = []; return; }
    if (by == null) return;
    if (role === 'debt') { drawCards(g, by, 3, random); log(g, { t: 'reward', by }); }
    if (role === 'heir' && g.roles[by] === 'lord') {
      g.discard.push(...g.hands[by].splice(0), ...g.gear[by].splice(0));
      log(g, { t: 'penalty', by });
    }
  }

  // 對一群人要紅包。先自動判定「假裝不在家」，還要出牌擋的人才要回應。
  function attack(g, by, k, list, random) {
    const need = {}, left = [];
    for (const i of list) {
      need[i] = k === 'luck' && is(g, by, 'proud') ? 2 : 1;
      if (k !== 'group') for (let b = num(g.gear[i], 'hide') + is(g, i, 'shy'); b-- && need[i];) if (judge(g, i, 'hide', random)) need[i]--;
      if (need[i]) left.push(i);
    }
    g.phase = 'react'; g.ask = { kind: k, by, need, left };
    if (!left.length) settle(g, random);
  }
  function answer(g, seat, play, random) {
    const { ask } = g, { by } = ask;
    if (play) for (const c of cover(g, g.hands[seat], seat)) { drop(g, g.hands[seat], c); log(g, { t: 'block', by: seat, card: c }); }
    if (ask.kind === 'drink') {
      if (play) { ask.left = [ask.duel.find(i => i !== seat)]; g.step++; return; }
      // 自己找人拼酒卻輸了，不算任何人造成的。
      g.hits = [{ seat, n: 1, by: seat === by ? null : by }];
      return settle(g, random);
    }
    take(ask.left, seat);
    if (!play) g.hits.push({ seat, n: 1, by });
    if (ask.left.length) return;
    const n = g.alive.length, order = h => (h.seat - by + n) % n;
    g.hits.sort((a, b) => order(a) - order(b));
    settle(g, random);
  }
  function choosePresent(g, card, random) {
    const seat = g.ask.left.shift();
    g.hands[seat].push(take(g.ask.cards, card)); log(g, { t: 'choose', by: seat, card }); g.step++;
    if (g.ask.left.length === 1) return choosePresent(g, g.ask.cards[0], random);
    if (!g.ask.left.length) { g.phase = 'turn'; g.ask = null; }
  }
  function save(g, play, random) {
    const seat = g.ask.save;
    if (play) { drop(g, g.hands[seat], g.hands[seat].find(c => kind(c) === 'sneak')); g.hp[seat]++; log(g, { t: 'saved', by: seat }); return settle(g, random); }
    const { by } = g.hits.shift();
    die(g, seat, by, random); if (g.winner) g.step++; else settle(g, random);
  }

  // 倒數到了：沒回應就扣 1 紅包，其他選擇由電腦代選（保命時會自動用「偷塞紅包」）。
  function expire(g, random) {
    if (g.phase === 'pick') { g.chars.forEach((c, i) => { if (!c) choose(g, i, g.offer[i][0], random); }); return; }
    if (g.phase === 'react') { g.mark = g.logged || 0; log(g, { t: 'late' }); for (const i of [...g.ask.left]) answer(g, i, false, random); return refill(g, random); }
    const seat = waiting(g)[0];
    if (seat != null) act(g, seat, bot(view(g, seat), random), random);
  }

  // 檢查並套用一個動作，成功回傳 null，失敗回傳原因。m 來自網路，不能信任。
  //   {type:'pick', char}                  開局選角色
  //   {type:'draw', from:'deck'|'discard'|座位} {type:'keep', back} {type:'choose', card}
  //   {type:'play', card, target?, from?}  from：'hand' 隨機抽手牌，或面前的牌
  //   {type:'heal', cards:[1 張]}          阿嬤的能力
  //   {type:'end', discard:[...]}          手牌比紅包多時，discard 剛好是多出來的張數
  //   {type:'answer', play:true|false}     回應、保命時，打出對應的牌或不打
  function act(g, seat, m, random) { const at = g.logged || 0, why = apply(g, seat, m, random); if (!why) { g.mark = at; refill(g, random); } return why; }
  function apply(g, seat, m, random) {
    if (g.phase === 'over') return '這局已經結束';
    if (!m || !g.alive[seat]) return '你已經出局了';
    const hand = g.hands[seat];
    if (g.phase === 'pick') {
      if (g.chars[seat]) return '等其他人選角色';
      if (m.type !== 'pick' || !g.offer[seat].includes(m.char)) return '要從發給你的角色選一個';
      return choose(g, seat, m.char, random), null;
    }
    if (m.type === 'answer') {
      const saving = g.phase === 'save' && g.ask.save === seat;
      if (!saving && !(g.phase === 'react' && g.ask.left.includes(seat))) return '現在不用回應';
      if (typeof m.play !== 'boolean') return '看不懂這個動作';
      if (saving) return save(g, m.play, random), null;
      if (m.play && !cover(g, hand, seat)) return `你的「${CARDS[wants(g.ask)].name}」不夠`;
      return answer(g, seat, m.play, random), null;
    }
    if (g.phase === 'swap') {
      if (m.type !== 'choose' || g.ask.left[0] !== seat) return '還沒輪到你挑';
      return g.ask.cards.includes(m.card) ? (choosePresent(g, m.card, random), null) : '這張牌已經被拿走了';
    }
    if (g.turn !== seat) return '還沒輪到你';
    if (g.phase === 'look') return m.type === 'keep' && g.look.includes(m.back) ? (keep(g, m.back), null) : '要選一張放回牌堆';
    if (g.phase === 'draw') {
      if (m.type !== 'draw') return '先決定第 1 張牌從哪裡拿';
      const ok = m.from === 'deck' || (is(g, seat, 'saver') ? m.from === 'discard' : Number.isInteger(m.from) && m.from !== seat && g.alive[m.from] && g.hands[m.from].length);
      return ok ? (firstCard(g, m.from, random), null) : '不能從那裡拿牌';
    }
    if (g.phase !== 'turn') return '等其他人回應';

    if (m.type === 'heal') {
      if (!is(g, seat, 'granny')) return '你的角色不能這樣做';
      if (living(g) === 2) return '只剩 2 人時不能補紅包';
      if (g.hp[seat] >= g.max[seat]) return '你的紅包已經滿了';
      if (g.healed) return '每回合只能用一次';
      if (!Array.isArray(m.cards) || m.cards.length !== 1 || !holds(hand, m.cards)) return '要選 1 張手牌';
      drop(g, hand, m.cards[0]);
      g.healed = true; g.hp[seat]++; g.step++; log(g, { t: 'heal', by: seat });
      return null;
    }
    if (m.type === 'end') {
      const out = m.discard ?? [], extra = Math.max(0, hand.length - g.hp[seat]);
      if (!Array.isArray(out) || out.length !== extra) return extra ? `要棄掉 ${extra} 張牌` : '不用棄牌';
      if (!holds(hand, out)) return '你沒有這些牌';
      out.forEach(c => drop(g, hand, c));
      if (extra) log(g, { t: 'drop', by: seat, n: extra });
      g.step++; nextTurn(g, random);
      return null;
    }
    if (m.type !== 'play') return '看不懂這個動作';
    const { card, target } = m, v = { ...g, seat, hand, counts: g.hands.map(h => h.length) };
    const why = playable(v, card);
    if (why) return why;
    const k = kindOf(v, card), info = CARDS[k], pick = k === 'borrow' || k === 'age';
    if (info.target && !targets(v, card).includes(target)) return '不能選這位玩家';
    if (pick && !(m.from === 'hand' ? v.counts[target] : g.gear[target].includes(m.from))) return '對方沒有這張牌';

    take(hand, card); g.step++;
    if (info.gear) {
      const at = k === 'traffic' ? target : seat, old = info.range && g.gear[at].find(c => CARDS[kind(c)].range);
      if (old) drop(g, g.gear[at], old);
      g.gear[at].push(card);
      if (k === 'traffic') hostile(g, seat, target);
      log(g, { t: k === 'traffic' ? 'play' : 'gear', by: seat, card, k, ...(k === 'traffic' && { to: target }) });
      return null;
    }
    g.discard.push(card);
    log(g, { t: 'play', by: seat, card, k, ...(info.target && { to: target }) });
    const others = []; for (let i = next(g, seat); i !== seat; i = next(g, i)) others.push(i);
    if (k === 'luck') { g.used = true; hostile(g, seat, target); attack(g, seat, k, [target], random); }
    if (k === 'visit' || k === 'group') attack(g, seat, k, others, random);
    if (k === 'drink') { hostile(g, seat, target); g.phase = 'react'; g.ask = { kind: k, by: seat, duel: [seat, target], left: [target] }; }
    if (k === 'sneak') g.hp[seat]++;
    if (k === 'dinner') g.alive.forEach((a, i) => { if (a && g.hp[i] < g.max[i]) g.hp[i]++; });
    if (k === 'lottery') drawCards(g, seat, 2, random);
    if (k === 'bonus') drawCards(g, seat, 3, random);
    if (k === 'swap') {
      const cards = []; for (let n = living(g); n--;) { const c = flip(g, random); if (c) cards.push(c); }
      if (cards.length) { g.phase = 'swap'; g.ask = { kind: k, by: seat, cards, left: [seat, ...others].slice(0, cards.length) }; }
    }
    if (pick) {
      if (m.from === 'hand' || !BAD.includes(kind(m.from))) hostile(g, seat, target);
      if (k === 'borrow') steal(g, seat, target, m.from, random);
      else { const from = m.from === 'hand' ? g.hands[target] : g.gear[target], lost = m.from === 'hand' ? from[random(from.length)] : m.from; drop(g, from, lost); log(g, { t: 'lose', by: target, card: lost }); }
    }
    return null;
  }

  // 某個座位看得到的部分。別人的手牌、身份和牌堆順序都不能放進來。
  function view(g, seat) {
    const done = g.phase === 'over', { ask } = g;
    return {
      seat, phase: g.phase, step: g.step, timer: g.timer, turn: g.turn, turns: g.turns, logged: g.logged, used: g.used, healed: g.healed, winner: g.winner,
      hand: g.hands[seat] ? [...g.hands[seat]] : [], counts: g.hands.map(h => h.length), gear: g.gear.map(a => [...a]),
      hp: g.hp.map(h => Math.max(0, h)), short: ask?.save === seat ? 1 - g.hp[seat] : 0, max: [...g.max], alive: [...g.alive], heat: [...g.heat], deck: g.draw.length, last: g.discard.at(-1) || null,
      chars: g.chars.map((c, i) => (g.phase !== 'pick' || i === seat ? c : null)),
      offer: g.offer && g.offer[seat] ? [...g.offer[seat]] : null, ready: g.phase === 'pick' ? g.chars.map(Boolean) : null, look: g.look && seat === g.turn ? [...g.look] : null,
      roles: g.roles.map((r, i) => (done || i === seat || r === 'lord' || !g.alive[i] ? r : null)),
      ask: ask && structuredClone(ask),
      log: g.log.slice(-14).map(({ see, card, ...e }) => (card && (!see || see.includes(seat)) ? { ...e, card } : e))
    };
  }
  function waiting(g) {
    if (g.phase === 'over') return [];
    if (g.phase === 'pick') return g.chars.flatMap((c, i) => (c ? [] : [i]));
    return g.phase === 'react' ? [...g.ask.left] : g.phase === 'swap' ? [g.ask.left[0]] : g.phase === 'save' ? [g.ask.save] : [g.turn];
  }

  // 電腦與離線代打。只用 view，所以不會偷看。
  // 這張牌現在對自己多有用。same 是已經留著幾張同類的牌，越多越不值。
  const BAD = ['traffic', 'cracker'];
  const BASE = { sneak: 10, polite: 8, luck: 6, bonus: 9, lottery: 8.5, hide: 8, borrow: 5.5, age: 5.5, visit: 6.5, group: 5.5, drink: 5.5, traffic: 5, near: 5, far: 6, swap: 4.5, dinner: 3, cracker: 2 };
  function worth(v, card, same) {
    const k = kind(card), { range } = CARDS[k];
    if (CARDS[k].gear && !BAD.includes(k) && (same || num(v.gear[v.seat], k))) return 0.2;
    if (k === 'sticker') return is(v, v.seat, 'toast') ? 0.3 : v.hand.filter(x => kindOf(v, x) === 'luck').length > 2 ? 7 : 3;
    if (range) return range > reach(v, v.seat) && !same ? 5 + range / 2 : 0.5;
    if (k === 'luck' && freely(v)) return 7.5 - same * 0.3;
    if ((k === 'luck' || k === 'polite') && is(v, v.seat, 'sales')) return 8 - same * 1.5;
    return BASE[k] - same * (k === 'luck' || k === 'polite' ? 2.5 : 1);
  }
  // 由最不想留到最想留。
  function ranked(v, cards) {
    const n = {}, group = c => (CARDS[kind(c)].range ? 'range' : kind(c));
    return cards.map(c => { const k = group(c), w = worth(v, c, n[k] || 0); n[k] = (n[k] || 0) + 1; return [w, c]; }).sort((a, b) => a[0] - b[0]);
  }
  // 想對付這個人的程度，0 以下代表不動手。
  function grudge(v, i, random) {
    const me = v.roles[v.seat], lord = v.roles[i] === 'lord', heat = v.heat[i], unsure = random(3) === 0 ? 1 : 0;
    if (me === 'debt') return lord ? 10 : heat < 0 ? 5 : heat > 0 ? 0 : unsure;
    if (me === 'cousin') return lord ? (living(v) === 2 ? 10 : 0) : heat > 0 ? 6 : 3;
    return lord ? 0 : heat > 0 ? 5 + heat : heat < 0 ? 0 : unsure;
  }
  function bot(v, random) {
    const { hand, seat } = v, hp = v.hp[seat], all = v.alive.flatMap((a, i) => (a && i !== seat ? [i] : []));
    const best = list => list.map(i => [grudge(v, i, random), -v.hp[i], i]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0]?.[2];
    if (v.phase === 'pick') return { type: 'pick', char: v.offer[random(v.offer.length)] };
    if (v.phase === 'react') return { type: 'answer', play: !!cover(v, hand, seat) };
    if (v.phase === 'save') return { type: 'answer', play: true };
    if (v.phase === 'swap') return { type: 'choose', card: ranked(v, [...hand, ...v.ask.cards]).map(x => x[1]).filter(c => v.ask.cards.includes(c)).at(-1) };
    if (v.phase === 'look') return { type: 'keep', back: ranked(v, [...hand, ...v.look]).map(x => x[1]).find(c => v.look.includes(c)) };
    if (v.phase === 'draw') return { type: 'draw', from: (is(v, seat, 'saver') ? worth(v, v.last, num(hand, kind(v.last))) >= 6 && 'discard' : best(all.filter(i => v.counts[i]))) || 'deck' };
    const find = k => hand.find(c => kindOf(v, c) === k && !playable(v, c)), play = (card, target, from) => ({ type: 'play', card, ...(target != null && { target }), ...(from && { from }) });
    const me = v.roles[seat], lordHp = v.hp[v.roles.indexOf('lord')], lucks = hand.filter(c => kindOf(v, c) === 'luck').length;
    for (const k of ['bonus', 'lottery', 'swap', 'sneak']) if (find(k)) return play(find(k));
    const order = ranked(v, hand), low = order.map(x => x[1]);
    if (is(v, seat, 'granny') && living(v) > 2 && hp < v.max[seat] && !v.healed && hand.length && (hand.length > hp || order[0][0] < (hp <= 2 ? 8 : 6))) return { type: 'heal', cards: low.slice(0, 1) };
    if (find('dinner') && hp <= 2) return play(find('dinner'));
    if (find('sticker') && !freely(v) && lucks > 2) return play(find('sticker'));
    for (const k of ['live', 'video', 'phone', 'horn']) if (find(k) && CARDS[k].range > reach(v, seat) && !(num(v.gear[seat], 'sticker') && lucks > 1)) return play(find(k));
    for (const k of ['hide', 'far', 'near']) if (find(k) && !num(v.gear[seat], k)) return play(find(k));
    if (find('cracker') && hp > 3 && me !== 'lord') return play(find('cracker'));
    if (find('traffic')) { const t = best(targets(v, find('traffic'))); if (t != null) return play(find('traffic'), t); }
    for (const k of ['borrow', 'age']) {
      const c = find(k), t = c && best(targets(v, c));
      if (t == null) continue;
      const loot = v.gear[t].filter(x => !BAD.includes(kind(x))).sort((a, b) => (BASE[kind(b)] || 5) - (BASE[kind(a)] || 5))[0];
      if (loot && (!v.counts[t] || random(2))) return play(c, t, loot);
      if (v.counts[t]) return play(c, t, 'hand');
    }
    const safe = me === 'debt' || me === 'lord' || lordHp > 1;
    for (const k of ['visit', 'group']) if (find(k) && safe) return play(find(k));
    if (find('drink') && (lucks > 1 || hp > 2)) { const t = best(all); if (t != null && (lucks > 1 || v.counts[t] < 2)) return play(find('drink'), t); }
    // 業務表姊留一張防守，多的「太客氣了」拿去出。
    const shot = hand.find(c => kind(c) === 'luck' && !playable(v, c)) || (lucks > 1 && find('luck')), t = shot ? best(targets(v, shot)) : undefined;
    if (t != null) return play(shot, t);
    return { type: 'end', discard: low.slice(0, Math.max(0, hand.length - hp)) };
  }

  const api = {
    id: 'envelope', name: '過年紅包保衛戰', min: MIN, max: MAX, CARDS, TYPES, ROLES, CHARS, SETUP, TIMER_MS,
    kind, suit, rank, deck, living, wants, cover, kindOf, distance, reach, targets, playable, options, deal, act, view, waiting, bot, expire,
    // 選角色要看說明，時間給兩倍。
    paced: true, // 電腦等出牌演完才出下一步，見 stage.js
    window: g => (!g.timer || g.phase === 'turn' || g.phase === 'over' ? 0 : g.phase === 'pick' ? TIMER_MS * 2 : TIMER_MS),
    over: g => g.phase === 'over', gain: g => g.roles.map(r => +(ROLES[r].side === g.winner))
  };
  if (typeof module !== 'undefined') module.exports = api; else (root.Games ||= {}).envelope = api;
})(globalThis);
