// 過年紅包保衛戰規則引擎。純函式，不碰畫面與網路，瀏覽器和 Node 測試共用。
// 同名的牌完全等價，所以牌直接用代號字串表示；g.draw[0] 是牌堆最上面。
//
// 流程（g.phase）：
//   turn   輪到 g.turn 出牌或結束回合
//   react  g.ask.left 的人要回應「恭喜發財」或「家族群組討紅包」，全部回應完才扣紅包
//   save   g.ask.save 的紅包歸零，手上有「偷塞紅包」，決定要不要保命
//   over   分出勝負，g.winner 是獲勝陣營
(function (root) {
  // count：4、5、6、7 人局各放幾張。要調整牌量改這裡，改完跑 test.js 看各陣營勝率。
  const CARDS = {
    luck: { name: '恭喜發財', count: [17, 20, 25, 29], target: true },
    polite: { name: '太客氣了', count: [8, 10, 12, 14] },
    sneak: { name: '偷塞紅包', count: [4, 5, 7, 8] },
    borrow: { name: '借我保管', count: [4, 4, 5, 6], target: true },
    age: { name: '歲數不小囉', count: [4, 5, 5, 6], target: true },
    group: { name: '家族群組討紅包', count: [3, 3, 4, 4] },
    dinner: { name: '吃年夜飯', count: [1, 1, 2, 2] },
    far: { name: '坐遠一點', count: [2, 2, 2, 3], gear: true },
    near: { name: '坐主桌旁', count: [2, 2, 3, 3], gear: true },
    horn: { name: '大聲公', count: [2, 3, 4, 5], gear: true, range: 2 },
    phone: { name: '智慧型手機', count: [1, 2, 3, 4], gear: true, range: 3 }
  };
  const TYPES = Object.keys(CARDS);
  const ROLES = { lord: { name: '金主', side: 'lord' }, heir: { name: '乖孫', side: 'lord' }, debt: { name: '討債親戚', side: 'debt' }, cousin: { name: '黑心堂哥', side: 'cousin' } };
  const SETUP = { 4: { lord: 1, heir: 0, debt: 2, cousin: 1 }, 5: { lord: 1, heir: 1, debt: 2, cousin: 1 }, 6: { lord: 1, heir: 1, debt: 3, cousin: 1 }, 7: { lord: 1, heir: 2, debt: 3, cousin: 1 } };
  const MIN = 4, MAX = 7, TIMER_MS = 15000;

  function mix(a, random) {
    for (let i = a.length - 1; i > 0; i--) { const j = random(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const take = (a, x) => a.splice(a.indexOf(x), 1)[0];
  const holds = (hand, cards) => { const h = [...hand]; return cards.every(c => h.includes(c) && take(h, c)); };
  const deck = n => TYPES.flatMap(t => Array(CARDS[t].count[n - MIN]).fill(t));
  const num = (a, x) => a.filter(c => c === x).length;

  // 房間設定。raw 可能是舊資料或空的，回傳一定合法；人數不會少於已經在房間裡的人。
  function options(raw, players) {
    const seats = Number.isInteger(raw?.seats) ? raw.seats : MIN;
    return { seats: Math.min(MAX, Math.max(MIN, seats, players || 0)), timer: raw?.timer === true };
  }

  function deal(n, random, who, opts) {
    const roles = mix(Object.entries(SETUP[n]).flatMap(([r, k]) => Array(k).fill(r)), random);
    const max = roles.map(r => (r === 'lord' ? 5 : 4)), draw = mix(deck(n), random);
    const g = {
      phase: 'turn', step: 0, timer: !!opts?.timer, roles, max, hp: [...max], alive: max.map(() => true), turn: roles.indexOf('lord'),
      hands: max.map(k => draw.splice(0, k)), gear: max.map(() => []), draw, discard: [],
      used: false,          // 這回合出過「恭喜發財」了沒
      ask: null,
      heat: max.map(() => 0), // 大家都看得到的表現：正數是跟金主作對，負數是幫金主。給電腦玩家判斷用
      log: [], winner: null
    };
    drawCards(g, g.turn, 2, random);
    return g;
  }
  function drawCards(g, seat, k, random) {
    while (k--) {
      if (!g.draw.length) g.draw = mix(g.discard.splice(0), random);
      if (!g.draw.length) return;
      g.hands[seat].push(g.draw.shift());
    }
  }

  // 圓桌距離：跳過出局的人取較短的一邊，減自己的「坐主桌旁」，加對方的「坐遠一點」，最小 1。
  function distance({ alive, gear }, a, b) {
    const ring = alive.flatMap((x, i) => (x ? [i] : [])), d = Math.abs(ring.indexOf(a) - ring.indexOf(b));
    return Math.max(1, Math.min(d, ring.length - d) - num(gear[a], 'near') + num(gear[b], 'far'));
  }
  const reach = (v, seat) => Math.max(1, ...v.gear[seat].map(c => CARDS[c].range || 1));

  // 以下兩個畫面也會用。v 要有 seat、alive、gear、counts、hand、hp、max、used。
  function targets(v, card) {
    return v.alive.flatMap((a, i) => {
      if (!a || i === v.seat) return [];
      if (card !== 'luck' && !v.counts[i] && !v.gear[i].length) return [];
      const limit = card === 'luck' ? reach(v, v.seat) : card === 'borrow' ? 1 : Infinity;
      return distance(v, v.seat, i) <= limit ? [i] : [];
    });
  }
  // 這張牌現在能不能出（還沒看對象）。可以就回傳 null。
  function playable(v, card) {
    if (!TYPES.includes(card) || !v.hand.includes(card)) return '你沒有這張牌';
    if (card === 'polite') return '太客氣了要在被恭喜發財時才能用';
    if (card === 'luck' && v.used) return '每回合只能出 1 張恭喜發財';
    if (card === 'sneak' && v.hp[v.seat] >= v.max[v.seat]) return '你的紅包已經滿了';
    if (card === 'dinner' && v.alive.every((a, i) => !a || v.hp[i] >= v.max[i])) return '大家的紅包都是滿的';
    if (CARDS[card].target && !targets(v, card).length) return card === 'age' ? '其他人都沒有牌' : '距離內沒有可以選的人';
    return null;
  }

  function log(g, event, see) { g.log.push(see ? { ...event, see } : event); if (g.log.length > 20) g.log.shift(); }

  function hostile(g, by, to) {
    if (g.roles[by] === 'lord') return;
    if (g.roles[to] === 'lord') g.heat[by] += 2;
    else if (g.heat[to] > 0) g.heat[by]--;
    else if (g.heat[to] < 0) g.heat[by]++;
  }

  function die(g, seat, random) {
    const by = g.turn, role = g.roles[seat];
    g.alive[seat] = false; g.hp[seat] = 0;
    log(g, { t: 'out', by: seat, role });
    g.discard.push(...g.hands[seat].splice(0), ...g.gear[seat].splice(0));
    const left = g.alive.flatMap((a, i) => (a ? [g.roles[i]] : []));
    if (role === 'lord') g.winner = left.length === 1 && left[0] === 'cousin' ? 'cousin' : 'debt';
    else if (left.every(r => ROLES[r].side === 'lord')) g.winner = 'lord';
    if (g.winner) { g.phase = 'over'; g.ask = null; return; }
    if (role === 'debt') { drawCards(g, by, 3, random); log(g, { t: 'reward', by }); }
    if (role === 'heir' && g.roles[by] === 'lord') {
      g.discard.push(...g.hands[by].splice(0), ...g.gear[by].splice(0));
      log(g, { t: 'penalty', by });
    }
  }
  // 依序扣紅包。有人歸零又能保命時先停下來問，回答後再接著扣。
  function hurt(g, random) {
    const { ask } = g;
    while (ask.hit.length) {
      const seat = ask.hit.shift();
      g.hp[seat]--;
      log(g, { t: 'hurt', by: seat });
      if (g.hp[seat] > 0) continue;
      if (g.hands[seat].includes('sneak')) { g.phase = 'save'; ask.save = seat; g.step++; return; }
      die(g, seat, random);
      if (g.phase === 'over') { g.step++; return; }
    }
    g.phase = 'turn'; g.ask = null; g.step++;
  }
  function answer(g, seat, play, random) {
    const { ask } = g;
    take(ask.left, seat);
    if (play) { g.discard.push(take(g.hands[seat], ask.need)); log(g, { t: 'block', by: seat, card: ask.need }); } else ask.hit.push(seat);
    if (!ask.left.length) hurt(g, random);
  }
  function save(g, play, random) {
    const seat = g.ask.save;
    delete g.ask.save;
    if (play) { g.discard.push(take(g.hands[seat], 'sneak')); g.hp[seat] = 1; log(g, { t: 'saved', by: seat }); } else die(g, seat, random);
    if (g.phase === 'over') g.step++; else hurt(g, random);
  }
  // 倒數到了：沒回應就扣 1 紅包；快出局又有「偷塞紅包」就自動用掉。
  function expire(g, random) {
    if (g.phase === 'save') return save(g, true, random);
    if (g.phase === 'react') { log(g, { t: 'late' }); for (const i of [...g.ask.left]) answer(g, i, false, random); }
  }

  // 檢查並套用一個動作，成功回傳 null，失敗回傳原因。m 來自網路，不能信任。
  //   {type:'play', card, target?, from?}  from：'hand' 隨機抽手牌，或場上裝備的代號
  //   {type:'end', discard:[...]}          手牌比紅包多時，discard 剛好是多出來的張數
  //   {type:'answer', play:true|false}     回應、保命時，打出對應的牌或不打
  function act(g, seat, m, random) {
    if (g.phase === 'over') return '這局已經結束';
    if (!m || !g.alive[seat]) return '你已經出局了';
    const hand = g.hands[seat];
    if (m.type === 'answer') {
      const saving = g.phase === 'save' && g.ask.save === seat;
      if (!saving && !(g.phase === 'react' && g.ask.left.includes(seat))) return '現在不用回應';
      if (typeof m.play !== 'boolean') return '看不懂這個動作';
      if (saving) return save(g, m.play, random), null;
      if (m.play && !hand.includes(g.ask.need)) return `你沒有「${CARDS[g.ask.need].name}」`;
      return answer(g, seat, m.play, random), null;
    }
    if (g.turn !== seat) return '還沒輪到你';
    if (g.phase !== 'turn') return '等其他人回應';

    if (m.type === 'end') {
      const drop = m.discard ?? [], extra = Math.max(0, hand.length - g.hp[seat]);
      if (!Array.isArray(drop) || drop.length !== extra) return extra ? `要棄掉 ${extra} 張牌` : '不用棄牌';
      if (!holds(hand, drop)) return '你沒有這些牌';
      drop.forEach(c => g.discard.push(take(hand, c)));
      if (extra) log(g, { t: 'drop', by: seat, n: extra });
      do g.turn = (g.turn + 1) % g.alive.length; while (!g.alive[g.turn]);
      g.used = false; g.step++;
      drawCards(g, g.turn, 2, random);
      return null;
    }
    if (m.type !== 'play') return '看不懂這個動作';
    const { card, target } = m, v = { seat, ...g, hand, counts: g.hands.map(h => h.length) };
    const why = playable(v, card);
    if (why) return why;
    if (CARDS[card].target && !targets(v, card).includes(target)) return '不能選這位玩家';
    const pick = card === 'borrow' || card === 'age';
    if (pick && !(m.from === 'hand' ? v.counts[target] : g.gear[target].includes(m.from))) return '對方沒有這張牌';

    take(hand, card); g.step++;
    if (CARDS[card].gear) {
      const old = CARDS[card].range && g.gear[seat].find(c => CARDS[c].range);
      if (old) g.discard.push(take(g.gear[seat], old));
      g.gear[seat].push(card);
      log(g, { t: 'gear', by: seat, card });
      return null;
    }
    g.discard.push(card);
    log(g, { t: 'play', by: seat, card, ...(CARDS[card].target && { to: target }) });
    if (card === 'sneak') g.hp[seat]++;
    if (card === 'dinner') g.alive.forEach((a, i) => { if (a && g.hp[i] < g.max[i]) g.hp[i]++; });
    if (pick) {
      const from = m.from === 'hand' ? g.hands[target] : g.gear[target], got = take(from, m.from === 'hand' ? from[random(from.length)] : m.from);
      hostile(g, seat, target);
      if (card === 'age') { g.discard.push(got); log(g, { t: 'lose', by: target, card: got }); } else {
        hand.push(got);
        log(g, { t: 'steal', by: seat, to: target, card: got }, m.from === 'hand' ? [seat, target] : null);
      }
    }
    if (card === 'luck') { g.used = true; hostile(g, seat, target); g.phase = 'react'; g.ask = { card, need: 'polite', left: [target], hit: [] }; }
    if (card === 'group') {
      const left = [];
      for (let k = 1; k < g.alive.length; k++) { const i = (seat + k) % g.alive.length; if (g.alive[i]) left.push(i); }
      g.phase = 'react'; g.ask = { card, need: 'luck', left, hit: [] };
    }
    return null;
  }

  // 某個座位看得到的部分。別人的手牌、身份和牌堆順序都不能放進來。
  function view(g, seat) {
    const done = g.phase === 'over';
    return {
      seat, phase: g.phase, step: g.step, timer: g.timer, turn: g.turn, used: g.used, winner: g.winner,
      hand: g.hands[seat] ? [...g.hands[seat]] : [], counts: g.hands.map(h => h.length), gear: g.gear.map(a => [...a]),
      hp: [...g.hp], max: [...g.max], alive: [...g.alive], heat: [...g.heat], deck: g.draw.length, last: g.discard[g.discard.length - 1] || null,
      roles: g.roles.map((r, i) => (done || i === seat || r === 'lord' || !g.alive[i] ? r : null)),
      ask: g.ask && { card: g.ask.card, need: g.ask.need, left: [...g.ask.left], save: g.ask.save ?? null },
      log: g.log.slice(-12).map(({ see, card, ...e }) => (card && (!see || see.includes(seat)) ? { ...e, card } : e))
    };
  }
  const waiting = g => ({ turn: [g.turn], react: g.ask?.left, save: [g.ask?.save], over: [] })[g.phase].slice();

  // 電腦與離線代打。只用 view，所以不會偷看。
  const WORTH = ['near', 'group', 'age', 'horn', 'borrow', 'dinner', 'far', 'phone', 'luck', 'polite', 'sneak']; // 越後面越想留
  // 想對付這個人的程度，0 以下代表不動手。
  function grudge(v, i, random) {
    const me = v.roles[v.seat], lord = v.roles[i] === 'lord', heat = v.heat[i], unsure = random(3) === 0 ? 1 : 0;
    if (me === 'debt') return lord ? 10 : heat < 0 ? 5 : heat > 0 ? 0 : unsure;
    if (me === 'cousin') return lord ? (v.alive.filter(Boolean).length === 2 ? 10 : 0) : heat > 0 ? 6 : 3;
    return lord ? 0 : heat > 0 ? 5 + heat : heat < 0 ? 0 : unsure;
  }
  function bot(v, random) {
    const { hand, seat } = v, has = c => hand.includes(c), can = c => has(c) && !playable(v, c), hp = v.hp[seat];
    if (v.phase === 'react') return { type: 'answer', play: has(v.ask.need) };
    if (v.phase === 'save') return { type: 'answer', play: true };
    if (can('sneak')) return { type: 'play', card: 'sneak' };
    if (can('dinner') && hp <= 2) return { type: 'play', card: 'dinner' };
    for (const c of ['phone', 'horn', 'far', 'near']) if (can(c) && !(CARDS[c].range <= reach(v, seat))) return { type: 'play', card: c };
    const aim = c => targets(v, c).map(i => [grudge(v, i, random), -v.hp[i], i]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0]?.[2];
    for (const c of ['borrow', 'age']) {
      const t = can(c) ? aim(c) : undefined;
      if (t !== undefined) return { type: 'play', card: c, target: t, from: v.gear[t][0] && (!v.counts[t] || random(2)) ? v.gear[t][0] : 'hand' };
    }
    const lordHp = v.hp[v.roles.indexOf('lord')], me = v.roles[seat];
    if (can('group') && (me === 'debt' || me === 'lord' || lordHp > 1)) return { type: 'play', card: 'group' };
    const t = can('luck') ? aim('luck') : undefined;
    if (t !== undefined) return { type: 'play', card: 'luck', target: t };
    const sorted = [...hand].sort((a, b) => WORTH.indexOf(a) - WORTH.indexOf(b));
    return { type: 'end', discard: sorted.slice(0, Math.max(0, hand.length - hp)) };
  }

  const api = {
    id: 'envelope', name: '過年紅包保衛戰', min: MIN, max: MAX, CARDS, TYPES, ROLES, SETUP, TIMER_MS,
    deck, distance, reach, targets, playable, options, deal, act, view, waiting, bot, expire,
    window: g => (g.timer && (g.phase === 'react' || g.phase === 'save') ? TIMER_MS : 0),
    over: g => g.phase === 'over', gain: g => g.roles.map(r => +(ROLES[r].side === g.winner))
  };
  if (typeof module !== 'undefined') module.exports = api; else (root.Games ||= {}).envelope = api;
})(globalThis);
