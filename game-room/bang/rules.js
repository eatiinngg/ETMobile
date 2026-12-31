// BANG! 基本版規則引擎。純函式，不碰畫面與網路，瀏覽器和 Node 測試共用。
// 牌是「種類-點數花色」的字串，例如 'bang-12H' 是紅心 Q 的砰！。11 到 14 是 J、Q、K、A。
// 完全相同的牌（兩張黑桃 9 驛馬車）等價。g.draw[0] 是牌庫最上面，g.discard 最後一張是棄牌堆最上面。
//
// 流程（g.phase）：
//   draw   傑西・瓊斯、佩德羅決定第 1 張牌從哪裡拿
//   look   基特・卡森從 g.look 的三張選一張放回牌庫頂
//   turn   輪到 g.turn 出牌或結束回合
//   react  g.ask.left 的人要回應砰！、格林機關槍、印地安人！、決鬥
//   store  g.ask.left[0] 從 g.ask.cards 挑一張
//   save   g.ask.save 的生命歸零，還有辦法救自己
//   over   分出勝負，g.winner 是獲勝陣營
(function (root) {
  const run = (a, b, s) => Array.from({ length: b - a + 1 }, (_, i) => a + i + s);
  // cards：每張的點數和花色（S 黑桃、H 紅心、D 方塊、C 梅花）。
  const CARDS = {
    bang: { name: '砰！', tag: '1 傷害', target: true, cards: ['14S', ...run(12, 14, 'H'), ...run(2, 14, 'D'), ...run(2, 9, 'C')] },
    missed: { name: '失手！', tag: '閃躲', cards: [...run(2, 8, 'S'), ...run(10, 14, 'C')] },
    beer: { name: '啤酒', tag: '回 1 血', cards: run(6, 11, 'H') },
    panic: { name: '驚慌！', tag: '拿 1 張', target: true, cards: ['11H', '12H', '14H', '8D'] },
    cat: { name: '凱特・巴洛', tag: '棄 1 張', target: true, cards: ['13H', '9D', '10D', '11D'] },
    duel: { name: '決鬥', tag: '輪流砰', target: true, cards: ['12D', '11S', '8C'] },
    coach: { name: '驛馬車', tag: '抽 2 張', cards: ['9S', '9S'] },
    store: { name: '雜貨店', tag: '各挑 1 張', cards: ['9C', '12S'] },
    indians: { name: '印地安人！', tag: '全體出砰', cards: ['13D', '14D'] },
    gatling: { name: '格林機關槍', tag: '射所有人', cards: ['10H'] },
    saloon: { name: '酒館', tag: '全體回 1', cards: ['5H'] },
    wells: { name: '威爾斯・法歌', tag: '抽 3 張', cards: ['3H'] },
    volcanic: { name: '連發槍', tag: '射程 1', gear: true, range: 1, cards: ['10S', '10C'] },
    schofield: { name: '史考菲爾德', tag: '射程 2', gear: true, range: 2, cards: ['11C', '12C', '13S'] },
    remington: { name: '雷明頓', tag: '射程 3', gear: true, range: 3, cards: ['13C'] },
    carabine: { name: '卡賓槍', tag: '射程 4', gear: true, range: 4, cards: ['14C'] },
    winchester: { name: '溫徹斯特', tag: '射程 5', gear: true, range: 5, cards: ['8S'] },
    mustang: { name: '野馬', tag: '別人 +1', gear: true, cards: ['8H', '9H'] },
    scope: { name: '瞄準鏡', tag: '自己 -1', gear: true, cards: ['14S'] },
    barrel: { name: '啤酒桶', tag: '紅心閃躲', gear: true, cards: ['12S', '13S'] },
    jail: { name: '監獄', tag: '關 1 回合', gear: true, target: true, cards: ['10S', '11S', '4H'] },
    dynamite: { name: '炸藥', tag: '3 傷害', gear: true, cards: ['2H'] }
  };
  const KINDS = Object.keys(CARDS), DECK = KINDS.flatMap(k => CARDS[k].cards.map(c => `${k}-${c}`));
  const kind = c => c.split('-')[0], suit = c => c.slice(-1), rank = c => parseInt(c.split('-')[1], 10);
  const ROLES = { sheriff: { name: '警長', side: 'law' }, deputy: { name: '副警長', side: 'law' }, outlaw: { name: '歹徒', side: 'outlaw' }, renegade: { name: '叛徒', side: 'renegade' } };
  const SETUP = { 4: { sheriff: 1, renegade: 1, outlaw: 2 }, 5: { sheriff: 1, renegade: 1, outlaw: 2, deputy: 1 }, 6: { sheriff: 1, renegade: 1, outlaw: 3, deputy: 1 }, 7: { sheriff: 1, renegade: 1, outlaw: 3, deputy: 2 } };
  // 角色能力寫在用到的地方，用 is(v, 座位, 代號) 判斷。
  const CHARS = {
    bart: { name: '布屈・卡西迪', en: 'Bart Cassidy', hp: 4, skill: '每失去 1 點生命，抽 1 張牌' },
    jack: { name: '黑傑克', en: 'Black Jack', hp: 4, skill: '抽牌時亮出第 2 張，是紅心或方塊就多抽 1 張' },
    janet: { name: '兇神・賈奈特', en: 'Calamity Janet', hp: 4, skill: '「砰！」和「失手！」可以互換使用' },
    gringo: { name: '艾爾・格陵', en: 'El Gringo', hp: 3, skill: '每被別人的牌扣 1 點生命，就從對方手牌抽 1 張' },
    jesse: { name: '傑西・瓊斯', en: 'Jesse Jones', hp: 4, skill: '抽牌時，第 1 張可以改從別人的手牌抽' },
    jourdonnais: { name: '喬多內', en: 'Jourdonnais', hp: 4, skill: '隨時都有一個「啤酒桶」，能和真的啤酒桶一起用' },
    kit: { name: '基特・卡森', en: 'Kit Carlson', hp: 4, skill: '抽牌時看牌庫頂 3 張，拿 2 張，放回 1 張' },
    lucky: { name: '幸運的路克', en: 'Lucky Duke', hp: 4, skill: '判定時翻 2 張，用比較好的那張' },
    paul: { name: '保羅・列維爾', en: 'Paul Regret', hp: 3, skill: '別人看你的距離 +1，能和野馬疊加' },
    pedro: { name: '佩德羅・拉米雷斯', en: 'Pedro Ramirez', hp: 4, skill: '抽牌時，第 1 張可以改拿棄牌堆最上面那張' },
    rose: { name: '蘿絲・杜蘭', en: 'Rose Doolan', hp: 4, skill: '你看別人的距離 -1，能和瞄準鏡疊加' },
    sid: { name: '席德・凱徹姆', en: 'Sid Ketchum', hp: 4, skill: '隨時可以棄 2 張手牌，回 1 點生命' },
    slab: { name: '殺手史萊布', en: 'Slab the Killer', hp: 4, skill: '別人要 2 張「失手！」才能躲掉你的「砰！」' },
    suzy: { name: '蘇西・拉法葉', en: 'Suzy Lafayette', hp: 4, skill: '手牌用完時，立刻抽 1 張' },
    sam: { name: '禿鷹山姆', en: 'Vulture Sam', hp: 4, skill: '有人出局時，拿走那個人所有的牌' },
    willy: { name: '比利小子', en: 'Willy the Kid', hp: 4, skill: '「砰！」每回合不限張數' }
  };
  const MIN = 4, MAX = 7, TIMER_MS = 15000;
  const is = (v, seat, c) => v.chars[seat] === c;

  function mix(a, random) {
    for (let i = a.length - 1; i > 0; i--) { const j = random(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const take = (a, x) => a.splice(a.indexOf(x), 1)[0];
  const holds = (hand, cards) => { const h = [...hand]; return cards.every(c => h.includes(c) && take(h, c)); };
  const has = (cards, k) => cards.some(c => kind(c) === k);
  const living = v => v.alive.filter(Boolean).length;

  // 房間設定。raw 可能是舊資料或空的，回傳一定合法；人數不會少於已經在房間裡的人。
  function options(raw, players) {
    const seats = Number.isInteger(raw?.seats) ? raw.seats : MIN;
    return { seats: Math.min(MAX, Math.max(MIN, seats, players || 0)), timer: raw?.timer === true };
  }

  function deal(n, random, who, opts) {
    const roles = mix(Object.entries(SETUP[n]).flatMap(([r, k]) => Array(k).fill(r)), random);
    const chars = mix(Object.keys(CHARS), random).slice(0, n);
    const max = roles.map((r, i) => CHARS[chars[i]].hp + (r === 'sheriff')), draw = mix([...DECK], random);
    const g = {
      phase: 'turn', step: 0, timer: !!opts?.timer, roles, chars, max, hp: [...max], alive: max.map(() => true), turn: roles.indexOf('sheriff'),
      hands: max.map(k => draw.splice(0, k)), gear: max.map(() => []), draw, discard: [],
      stage: 'play',        // start：回合開始的判定還沒做完；play：已經進到抽牌或出牌
      used: false,          // 這回合出過砰！了沒
      look: null, ask: null,
      hits: [],             // 還沒結算的傷害 {seat, n, by}，by 是 null 代表沒有人要負責
      heat: max.map(() => 0), // 大家都看得到的表現：正數是跟警長作對，負數是幫警長。給電腦玩家判斷用
      log: [], winner: null,
      logged: 0, mark: 0, turns: 0 // 紀錄總數、這個動作之前的紀錄數、第幾個回合，給畫面演出用
    };
    startTurn(g, random);
    return g;
  }
  function log(g, event, see) { g.logged = (g.logged || 0) + 1; g.log.push(see ? { ...event, see } : event); if (g.log.length > 24) g.log.shift(); }

  function flip(g, random) {
    if (!g.draw.length) g.draw = mix(g.discard.splice(0), random);
    return g.draw.shift();
  }
  function drawCards(g, seat, n, random) {
    while (n--) { const c = flip(g, random); if (!c) return; g.hands[seat].push(c); }
  }
  // 判定：翻牌庫頂一張看花色。幸運的路克翻兩張，自動用比較好的。
  const GOOD = { barrel: c => suit(c) === 'H', jail: c => suit(c) === 'H', dynamite: c => !(suit(c) === 'S' && rank(c) <= 9) };
  function judge(g, seat, why, random) {
    const cards = [];
    for (let k = is(g, seat, 'lucky') ? 2 : 1; k--;) { const c = flip(g, random); if (c) cards.push(c); }
    const ok = cards.length ? cards.some(GOOD[why]) : why === 'dynamite';
    g.discard.push(...cards);
    log(g, { t: 'judge', by: seat, why, cards, ok });
    return ok;
  }
  const next = (g, i) => { do i = (i + 1) % g.alive.length; while (!g.alive[i]); return i; };
  const drop = (g, from, c) => g.discard.push(take(from, c));

  // 回合開始：先判定炸藥，再判定監獄，然後抽牌。
  function startTurn(g, random) {
    const seat = g.turn, gear = g.gear[seat], bomb = gear.find(c => kind(c) === 'dynamite');
    Object.assign(g, { used: false, stage: 'start', phase: 'turn', ask: null }); g.turns = (g.turns || 0) + 1;
    if (bomb) {
      if (judge(g, seat, 'dynamite', random)) g.gear[next(g, seat)].push(take(gear, bomb));
      else { drop(g, gear, bomb); g.hits = [{ seat, n: 3, by: null, card: 'dynamite' }]; return settle(g, random); }
    }
    jailCheck(g, random);
  }
  function jailCheck(g, random) {
    const seat = g.turn, jail = g.gear[seat].find(c => kind(c) === 'jail');
    if (jail) {
      const free = judge(g, seat, 'jail', random);
      drop(g, g.gear[seat], jail);
      if (!free) return nextTurn(g, random);
    }
    drawPhase(g, random);
  }
  function drawPhase(g, random) {
    const seat = g.turn, hand = g.hands[seat];
    g.stage = 'play'; g.phase = 'turn'; g.ask = null;
    if (is(g, seat, 'jesse') && g.hands.some((h, i) => i !== seat && g.alive[i] && h.length)) { g.phase = 'draw'; return; }
    if (is(g, seat, 'pedro') && g.discard.length) { g.phase = 'draw'; return; }
    if (is(g, seat, 'kit')) {
      const at = hand.length;
      drawCards(g, seat, 3, random);
      if (hand.length - at === 3) { g.look = hand.splice(at); g.phase = 'look'; }
      return;
    }
    const had = hand.length;
    drawCards(g, seat, 2, random);
    if (is(g, seat, 'jack') && hand.length === had + 2) {
      const card = hand.at(-1), more = 'HD'.includes(suit(card));
      log(g, { t: 'jack', by: seat, card, more });
      if (more) drawCards(g, seat, 1, random);
    }
  }
  function nextTurn(g, random) { g.turn = next(g, g.turn); startTurn(g, random); }

  // 圓桌距離：跳過出局的人取較短的一邊，再算上馬、瞄準鏡和角色，最小 1。
  function distance(v, a, b) {
    const ring = v.alive.flatMap((x, i) => (x ? [i] : [])), d = Math.abs(ring.indexOf(a) - ring.indexOf(b));
    return Math.max(1, Math.min(d, ring.length - d) - has(v.gear[a], 'scope') - is(v, a, 'rose') + has(v.gear[b], 'mustang') + is(v, b, 'paul'));
  }
  const reach = (v, seat) => Math.max(1, ...v.gear[seat].map(c => CARDS[kind(c)].range || 1));
  const freely = v => is(v, v.seat, 'willy') || has(v.gear[v.seat], 'volcanic');

  // 這張牌在自己的回合當什麼出：賈奈特的「失手！」可以當「砰！」。
  const kindOf = (v, c) => (kind(c) === 'missed' && is(v, v.seat, 'janet') ? 'bang' : kind(c));
  // 要用哪幾張牌回應；湊不出來回傳 null。first 是賈奈特想先用的種類。
  const wants = ask => (ask.kind === 'duel' || ask.kind === 'indians' ? 'bang' : 'missed');
  function cover(v, hand, seat, first) {
    const need = wants(v.ask), kinds = is(v, seat, 'janet') ? [first || need, 'bang', 'missed'] : [need], count = v.ask.need?.[seat] || 1;
    const ok = [...new Set(kinds)].flatMap(k => hand.filter(c => kind(c) === k));
    return ok.length >= count ? ok.slice(0, count) : null;
  }

  // 以下幾個畫面也會用。v 要有 seat、alive、chars、roles、gear、counts、hand、hp、max、used。
  function targets(v, card) {
    const k = kindOf(v, card);
    return v.alive.flatMap((a, i) => {
      if (!a || i === v.seat) return [];
      if (k === 'jail') return v.roles[i] === 'sheriff' || has(v.gear[i], 'jail') ? [] : [i];
      if ((k === 'panic' || k === 'cat') && !v.counts[i] && !v.gear[i].length) return [];
      const limit = k === 'bang' ? reach(v, v.seat) : k === 'panic' ? 1 : Infinity;
      return distance(v, v.seat, i) <= limit ? [i] : [];
    });
  }
  // 這張牌現在能不能出（還沒看對象）。可以就回傳 null。
  function playable(v, card) {
    if (!v.hand.includes(card)) return '你沒有這張牌';
    const k = kindOf(v, card), c = CARDS[k];
    if (k === 'missed') return '被攻擊時才能用';
    if (k === 'bang' && v.used && !freely(v)) return '每回合只能出 1 張砰！';
    if (c.gear && !c.target && has(v.gear[v.seat], k)) return '你面前已經有一張了';
    if (c.target && !targets(v, card).length) return k === 'cat' ? '其他人都沒有牌' : k === 'jail' ? '沒有可以關的人' : '距離內沒有可以選的人';
    return null;
  }
  // 能出但沒有用的牌，提醒一下。
  function useless(v, card) {
    const k = kindOf(v, card), full = i => !v.alive[i] || v.hp[i] >= v.max[i];
    if (k === 'beer') return living(v) === 2 ? '只剩 2 人，喝了沒有效果' : full(v.seat) ? '生命已滿，喝了沒有效果' : null;
    return k === 'saloon' && v.alive.every((_, i) => full(i)) ? '大家的生命都是滿的' : null;
  }

  function hostile(g, by, to) {
    if (g.roles[by] === 'sheriff') return;
    if (g.roles[to] === 'sheriff') g.heat[by] += 2;
    else if (g.heat[to] > 0) g.heat[by]--;
    else if (g.heat[to] < 0) g.heat[by]++;
  }

  // 生命歸零時最多能補回幾點：啤酒（剩 2 人時無效）加上席德每 2 張手牌。
  function rescue(g, seat) {
    const hand = g.hands[seat], beers = living(g) > 2 ? hand.filter(c => kind(c) === 'beer').length : 0;
    return beers + (is(g, seat, 'sid') ? Math.floor((hand.length - beers) / 2) : 0);
  }
  // 依序結算傷害。有人歸零又能救自己時先停下來問，回答後再接著算。
  function settle(g, random) {
    g.step++;
    while (g.hits.length) {
      const h = g.hits[0], { seat } = h;
      if (!h.done) { h.done = true; g.hp[seat] -= h.n; log(g, { t: 'hurt', by: seat, n: h.n, card: h.card }); }
      if (g.hp[seat] <= 0) {
        if (rescue(g, seat) + g.hp[seat] > 0) { g.phase = 'save'; g.ask = { kind: 'save', save: seat, by: h.by }; return; }
        g.hits.shift(); die(g, seat, h.by, random);
        if (g.winner) return;
        continue;
      }
      g.hits.shift(); wounded(g, h, random);
    }
    g.phase = 'turn'; g.ask = null;
    if (!g.alive[g.turn]) nextTurn(g, random);
    else if (g.stage === 'start') jailCheck(g, random);
  }
  // 受傷又還活著時的能力。
  function wounded(g, { seat, n, by }, random) {
    if (is(g, seat, 'bart')) { drawCards(g, seat, n, random); log(g, { t: 'bart', by: seat, n }); }
    if (is(g, seat, 'gringo') && by != null) while (n-- && g.hands[by].length) steal(g, seat, by, 'hand', random);
  }
  function steal(g, seat, target, from, random) {
    const pile = from === 'hand' ? g.hands[target] : g.gear[target], card = take(pile, from === 'hand' ? pile[random(pile.length)] : from);
    g.hands[seat].push(card);
    log(g, { t: 'steal', by: seat, to: target, card }, from === 'hand' ? [seat, target] : null);
  }
  function die(g, seat, by, random) {
    const role = g.roles[seat], sam = g.chars.findIndex((c, i) => c === 'sam' && i !== seat && g.alive[i]), all = [...g.hands[seat].splice(0), ...g.gear[seat].splice(0)];
    g.alive[seat] = false; g.hp[seat] = 0;
    log(g, { t: 'out', by: seat, role });
    if (sam >= 0) { g.hands[sam].push(...all); if (all.length) log(g, { t: 'sam', by: sam, to: seat, n: all.length }); } else g.discard.push(...all);
    const left = g.alive.flatMap((a, i) => (a ? [g.roles[i]] : []));
    if (role === 'sheriff') g.winner = left.length === 1 && left[0] === 'renegade' ? 'renegade' : 'outlaw';
    else if (left.every(r => ROLES[r].side === 'law')) g.winner = 'law';
    if (g.winner) { g.phase = 'over'; g.ask = null; g.hits = []; return; }
    if (by == null) return;
    if (role === 'outlaw') { drawCards(g, by, 3, random); log(g, { t: 'reward', by }); }
    if (role === 'deputy' && g.roles[by] === 'sheriff') {
      g.discard.push(...g.hands[by].splice(0), ...g.gear[by].splice(0));
      log(g, { t: 'penalty', by });
    }
  }

  // 對一群人開火。先自動判定啤酒桶，還需要「失手！」的人才要回應。
  function shoot(g, by, k, list, random) {
    const need = {}, left = [];
    for (const i of list) {
      need[i] = k === 'bang' && is(g, by, 'slab') ? 2 : 1;
      if (k !== 'indians') for (let b = has(g.gear[i], 'barrel') + is(g, i, 'jourdonnais'); b-- && need[i];) if (judge(g, i, 'barrel', random)) need[i]--;
      if (need[i]) left.push(i);
    }
    g.phase = 'react'; g.ask = { kind: k, by, need, left };
    if (!left.length) settle(g, random);
  }
  function answer(g, seat, play, first, random) {
    const { ask } = g, { by } = ask;
    if (play) for (const c of cover(g, g.hands[seat], seat, first)) { drop(g, g.hands[seat], c); log(g, { t: 'block', by: seat, card: c }); }
    if (ask.kind === 'duel') {
      if (play) { ask.left = [ask.duel.find(i => i !== seat)]; g.step++; return; }
      // 發起決鬥的人輸了，不算任何人造成的傷害。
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
  function choose(g, card, random) {
    const seat = g.ask.left.shift();
    g.hands[seat].push(take(g.ask.cards, card)); log(g, { t: 'choose', by: seat, card }); g.step++;
    if (g.ask.left.length === 1 && g.ask.cards.length) return choose(g, g.ask.cards[0], random);
    if (!g.ask.left.length || !g.ask.cards.length) { g.phase = 'turn'; g.ask = null; }
  }
  // 救自己：補 1 點，夠了就接著結算。
  function revive(g, seat, random) { g.hp[seat]++; log(g, { t: 'saved', by: seat }); settle(g, random); }
  function giveUp(g, seat, random) { const { by } = g.hits.shift(); die(g, seat, by, random); if (g.winner) g.step++; else settle(g, random); }

  function firstCard(g, from, random) {
    const seat = g.turn;
    if (from === 'discard') { const card = g.discard.pop(); g.hands[seat].push(card); log(g, { t: 'pedro', by: seat, card }); } else if (from === 'deck') drawCards(g, seat, 1, random);
    else steal(g, seat, from, 'hand', random);
    drawCards(g, seat, 1, random); g.phase = 'turn'; g.step++;
  }
  function keep(g, back) { g.draw.unshift(take(g.look, back)); g.hands[g.turn].push(...g.look); g.look = null; g.phase = 'turn'; g.step++; }

  // 蘇西手牌用完就補 1 張。自己的回合要等牌結算完，決鬥要等決鬥結束。
  function refill(g, random) {
    const i = g.chars.indexOf('suzy');
    if (i < 0 || !g.alive[i] || g.hands[i].length || g.phase === 'over') return;
    const busy = g.phase !== 'turn' && (g.turn === i || g.ask?.save === i || g.ask?.duel?.includes(i) || g.ask?.left?.includes(i));
    if (!busy) { drawCards(g, i, 1, random); log(g, { t: 'suzy', by: i }); }
  }
  // 倒數到了：沒回應就中彈；快出局又能救自己就自動救；其他選擇由電腦代選。
  function expire(g, random) {
    if (g.phase === 'react') {
      g.mark = g.logged || 0; log(g, { t: 'late' });
      if (g.ask.kind === 'duel') answer(g, g.ask.left[0], false, null, random); else for (const i of [...g.ask.left]) answer(g, i, false, null, random);
      return refill(g, random);
    }
    const seat = waiting(g)[0];
    if (seat != null) act(g, seat, bot(view(g, seat), random), random);
  }

  // 檢查並套用一個動作，成功回傳 null，失敗回傳原因。m 來自網路，不能信任。
  //   {type:'play', card, target?, from?}     from：'hand' 隨機抽手牌，或面前的牌
  //   {type:'end', discard:[...]}             手牌比生命多時，discard 剛好是多出來的張數
  //   {type:'answer', play, first?}           回應攻擊；save 時 play 代表喝啤酒
  //   {type:'heal', cards:[2 張]}             席德的能力，隨時可用
  //   {type:'draw', from:'deck'|'discard'|座位} {type:'keep', back} {type:'choose', card}
  function act(g, seat, m, random) { const at = g.logged || 0, why = apply(g, seat, m, random); if (!why) { g.mark = at; refill(g, random); } return why; }
  function apply(g, seat, m, random) {
    if (g.phase === 'over') return '這局已經結束';
    if (!m || !g.alive[seat]) return '你已經出局了';
    const hand = g.hands[seat], saving = g.phase === 'save' && g.ask.save === seat;

    if (m.type === 'heal') {
      if (!is(g, seat, 'sid')) return '你的角色不能這樣做';
      if (g.hp[seat] >= g.max[seat]) return '你的生命已經滿了';
      if (!Array.isArray(m.cards) || m.cards.length !== 2 || !holds(hand, m.cards)) return '要選 2 張手牌';
      m.cards.forEach(c => drop(g, hand, c));
      log(g, { t: 'heal', by: seat });
      if (saving) return revive(g, seat, random), null;
      g.hp[seat]++;
      // 別人正在回應時不換局面，免得大家送出的動作作廢。
      if (g.phase === 'turn') g.step++;
      return null;
    }
    if (m.type === 'answer') {
      if (typeof m.play !== 'boolean' || (m.first != null && m.first !== 'bang' && m.first !== 'missed')) return '看不懂這個動作';
      if (saving) {
        if (!m.play) return giveUp(g, seat, random), null;
        const beer = hand.find(c => kind(c) === 'beer');
        if (!beer || living(g) === 2) return '你沒有能用的啤酒';
        drop(g, hand, beer); log(g, { t: 'block', by: seat, card: beer });
        return revive(g, seat, random), null;
      }
      if (g.phase !== 'react' || !g.ask.left.includes(seat)) return '現在不用回應';
      if (m.play && !cover(g, hand, seat, m.first)) return `你的「${CARDS[wants(g.ask)].name}」不夠`;
      return answer(g, seat, m.play, m.first, random), null;
    }
    if (g.phase === 'store') {
      if (m.type !== 'choose' || g.ask.left[0] !== seat) return '還沒輪到你挑';
      return g.ask.cards.includes(m.card) ? (choose(g, m.card, random), null) : '這張牌已經被拿走了';
    }
    if (g.turn !== seat) return '還沒輪到你';
    if (g.phase === 'look') return m.type === 'keep' && g.look.includes(m.back) ? (keep(g, m.back), null) : '要選一張放回牌庫';
    if (g.phase === 'draw') {
      if (m.type !== 'draw') return '先決定第 1 張牌從哪裡拿';
      const ok = m.from === 'deck' || (is(g, seat, 'pedro') ? m.from === 'discard' : Number.isInteger(m.from) && m.from !== seat && g.alive[m.from] && g.hands[m.from].length);
      return ok ? (firstCard(g, m.from, random), null) : '不能從那裡拿牌';
    }
    if (g.phase !== 'turn') return '等其他人回應';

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
    const k = kindOf(v, card), info = CARDS[k], pick = k === 'panic' || k === 'cat';
    if (info.target && !targets(v, card).includes(target)) return '不能選這位玩家';
    if (pick && !(m.from === 'hand' ? v.counts[target] : g.gear[target].includes(m.from))) return '對方沒有這張牌';

    take(hand, card); g.step++;
    if (info.gear) {
      const at = k === 'jail' ? target : seat, old = info.range && g.gear[at].find(c => CARDS[kind(c)].range);
      if (old) drop(g, g.gear[at], old);
      g.gear[at].push(card);
      if (k === 'jail') hostile(g, seat, target);
      log(g, { t: k === 'jail' ? 'play' : 'gear', by: seat, card, k, ...(k === 'jail' && { to: target }) });
      return null;
    }
    g.discard.push(card);
    log(g, { t: 'play', by: seat, card, k, ...(info.target && { to: target }) });
    const others = []; for (let i = next(g, seat); i !== seat; i = next(g, i)) others.push(i);
    if (k === 'bang') { g.used = true; hostile(g, seat, target); shoot(g, seat, k, [target], random); }
    if (k === 'gatling' || k === 'indians') shoot(g, seat, k, others, random);
    if (k === 'duel') { hostile(g, seat, target); g.phase = 'react'; g.ask = { kind: k, by: seat, duel: [seat, target], left: [target] }; }
    if (k === 'beer' && living(g) > 2 && g.hp[seat] < g.max[seat]) g.hp[seat]++;
    if (k === 'saloon') g.alive.forEach((a, i) => { if (a && g.hp[i] < g.max[i]) g.hp[i]++; });
    if (k === 'coach') drawCards(g, seat, 2, random);
    if (k === 'wells') drawCards(g, seat, 3, random);
    if (k === 'store') {
      const cards = []; for (let n = living(g); n--;) { const c = flip(g, random); if (c) cards.push(c); }
      if (cards.length) { g.phase = 'store'; g.ask = { kind: k, by: seat, cards, left: [seat, ...others].slice(0, cards.length) }; }
    }
    if (pick) {
      if (m.from === 'hand' || !['jail', 'dynamite'].includes(kind(m.from))) hostile(g, seat, target);
      if (k === 'panic') steal(g, seat, target, m.from, random);
      else { const from = m.from === 'hand' ? g.hands[target] : g.gear[target], lost = m.from === 'hand' ? from[random(from.length)] : m.from; drop(g, from, lost); log(g, { t: 'lose', by: target, card: lost }); }
    }
    return null;
  }

  // 某個座位看得到的部分。別人的手牌、身分和牌庫順序都不能放進來。
  function view(g, seat) {
    const done = g.phase === 'over', { ask } = g;
    return {
      seat, phase: g.phase, step: g.step, timer: g.timer, turn: g.turn, turns: g.turns, logged: g.logged, used: g.used, winner: g.winner,
      hand: g.hands[seat] ? [...g.hands[seat]] : [], counts: g.hands.map(h => h.length), gear: g.gear.map(a => [...a]), chars: [...g.chars],
      hp: g.hp.map(h => Math.max(0, h)), short: ask?.save === seat ? 1 - g.hp[seat] : 0, max: [...g.max], alive: [...g.alive], heat: [...g.heat],
      deck: g.draw.length, last: g.discard.at(-1) || null, look: g.look && seat === g.turn ? [...g.look] : null,
      roles: g.roles.map((r, i) => (done || i === seat || r === 'sheriff' || !g.alive[i] ? r : null)),
      ask: ask && structuredClone(ask),
      log: g.log.slice(-14).map(({ see, card, ...e }) => (card && (!see || see.includes(seat)) ? { ...e, card } : e))
    };
  }
  function waiting(g) {
    if (g.phase === 'over') return [];
    return g.phase === 'react' ? [...g.ask.left] : g.phase === 'store' ? [g.ask.left[0]] : g.phase === 'save' ? [g.ask.save] : [g.turn];
  }

  // 電腦與離線代打。只用 view，所以不會偷看。
  // 這張牌現在對自己多有用。same 是已經留著幾張同類的牌，越多越不值。
  const BASE = { beer: 10, missed: 8, bang: 6.5, wells: 9, coach: 8.5, barrel: 8, mustang: 7, scope: 6.5, panic: 6, cat: 5.5, gatling: 6.5, indians: 5.5, duel: 5.5, jail: 5, store: 4.5, saloon: 4, dynamite: 2 };
  function worth(v, card, same) {
    const k = kind(card), c = CARDS[k], mine = v.gear[v.seat];
    if (c.gear && !c.target && has(mine, k)) return 0.2;
    if (k === 'volcanic') return is(v, v.seat, 'willy') ? 0.3 : v.hand.filter(x => kindOf(v, x) === 'bang').length > 2 ? 7 : 3;
    if (c.range) return c.range > reach(v, v.seat) && !same ? 5 + c.range / 2 : 0.5;
    if (k === 'beer' && living(v) === 2) return 0.1;
    if (k === 'bang' && freely(v)) return 7.5 - same * 0.3;
    if ((k === 'bang' || k === 'missed') && is(v, v.seat, 'janet')) return 8 - same * 1.2;
    return BASE[k] - same * (k === 'bang' || k === 'missed' ? 2 : 1);
  }
  // 由最不想留到最想留。
  function ranked(v, cards) {
    const n = {}, group = c => (CARDS[kind(c)].range ? 'gun' : kind(c));
    return cards.map(c => { const k = group(c), w = worth(v, c, n[k] || 0); n[k] = (n[k] || 0) + 1; return [w, c]; }).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  // 想對付這個人的程度，0 以下代表不動手。
  function grudge(v, i, random) {
    const me = v.roles[v.seat], chief = v.roles[i] === 'sheriff', heat = v.heat[i], unsure = random(3) === 0 ? 1 : 0;
    if (me === 'outlaw') return chief ? 10 : heat < 0 ? 5 : heat > 0 ? 0 : unsure;
    if (me === 'renegade') return chief ? (living(v) === 2 ? 10 : 0) : heat > 0 ? 6 : 3;
    return chief ? 0 : heat > 0 ? 5 + heat : heat < 0 ? 0 : unsure;
  }
  function bot(v, random) {
    const { hand, seat } = v, hp = v.hp[seat], all = v.alive.flatMap((a, i) => (a && i !== seat ? [i] : []));
    const best = list => list.map(i => [grudge(v, i, random), -v.hp[i], i]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0]?.[2];
    if (v.phase === 'react') return { type: 'answer', play: !!cover(v, hand, seat) };
    if (v.phase === 'save') return living(v) > 2 && has(hand, 'beer') ? { type: 'answer', play: true } : { type: 'heal', cards: ranked(v, hand).slice(0, 2) };
    if (v.phase === 'store') return { type: 'choose', card: ranked(v, [...hand, ...v.ask.cards]).filter(c => v.ask.cards.includes(c)).at(-1) };
    if (v.phase === 'look') return { type: 'keep', back: ranked(v, [...hand, ...v.look]).find(c => v.look.includes(c)) };
    if (v.phase === 'draw') {
      if (is(v, seat, 'pedro')) return { type: 'draw', from: worth(v, v.last, hand.filter(c => kind(c) === kind(v.last)).length) >= 6 ? 'discard' : 'deck' };
      return { type: 'draw', from: best(all.filter(i => v.counts[i])) ?? 'deck' };
    }
    const find = k => hand.find(c => kindOf(v, c) === k && !playable(v, c)), play = (card, target, from) => ({ type: 'play', card, ...(target != null && { target }), ...(from && { from }) });
    const hurt = v.max[seat] - hp, me = v.roles[seat], chief = v.hp[v.roles.indexOf('sheriff')];
    for (const k of ['wells', 'coach', 'store']) if (find(k)) return play(find(k));
    if (find('beer') && hurt > 0 && living(v) > 2) return play(find('beer'));
    if (find('saloon') && hurt > 0 && (hp <= 2 || hand.length > hp)) return play(find('saloon'));
    for (const k of ['winchester', 'carabine', 'remington', 'schofield']) if (find(k) && CARDS[k].range > reach(v, seat) && !has(v.gear[seat], 'volcanic')) return play(find(k));
    if (find('volcanic') && !is(v, seat, 'willy') && hand.filter(c => kindOf(v, c) === 'bang').length > 2) return play(find('volcanic'));
    for (const k of ['barrel', 'mustang', 'scope']) if (find(k)) return play(find(k));
    if (find('dynamite') && hp > 3 && me !== 'sheriff') return play(find('dynamite'));
    if (find('jail')) { const t = best(targets(v, find('jail'))); if (t != null) return play(find('jail'), t); }
    for (const k of ['panic', 'cat']) {
      const c = find(k), t = c && best(targets(v, c));
      if (t == null) continue;
      const loot = v.gear[t].filter(x => !['jail', 'dynamite'].includes(kind(x))).sort((a, b) => (BASE[kind(b)] || 5) - (BASE[kind(a)] || 5))[0];
      if (loot && (!v.counts[t] || random(3))) return play(c, t, loot);
      if (v.counts[t]) return play(c, t, 'hand');
    }
    const safe = me === 'outlaw' || me === 'sheriff' || chief > 1;
    for (const k of ['gatling', 'indians']) if (find(k) && safe) return play(find(k));
    const guns = hand.filter(c => kindOf(v, c) === 'bang').length;
    if (find('duel') && (guns > 1 || hp > 2)) { const t = best(all); if (t != null && (guns > 1 || v.counts[t] < 2)) return play(find('duel'), t); }
    // 賈奈特留一張防守，多的「失手！」拿去打。
    const shot = hand.find(c => kind(c) === 'bang' && !playable(v, c)) || (guns > 1 && find('bang')), t = shot ? best(targets(v, shot)) : undefined;
    if (t != null) return play(shot, t);
    const extra = Math.max(0, hand.length - hp), low = ranked(v, hand);
    if (is(v, seat, 'sid') && hurt > 0 && extra > 1) return { type: 'heal', cards: low.slice(0, 2) };
    return { type: 'end', discard: low.slice(0, extra) };
  }

  const api = {
    id: 'bang', name: 'BANG!', min: MIN, max: MAX, CARDS, KINDS, DECK, ROLES, CHARS, SETUP, TIMER_MS,
    kind, suit, rank, kindOf, wants, cover, distance, reach, targets, playable, useless, living, options, deal, act, view, waiting, bot, expire,
    paced: true, // 電腦等出牌演完才出下一步，見 stage.js
    window: g => (!g.timer || g.phase === 'turn' || g.phase === 'over' ? 0 : TIMER_MS),
    over: g => g.phase === 'over', gain: g => g.roles.map(r => +(ROLES[r].side === g.winner))
  };
  if (typeof module !== 'undefined') module.exports = api; else (root.Games ||= {}).bang = api;
})(globalThis);
