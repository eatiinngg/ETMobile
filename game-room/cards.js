// 撲克牌共用：洗牌、牌面、新牌飛進來的動畫。撿紅點、10 點半、21 點、百家樂都用這裡。
// 牌的編號和大老二一樣：花色 = c & 3，點數順序 3…K、A、2；num() 換成 1 到 13。
(function (root) {
  const R = root.BigTwo;
  const num = c => (c >> 2) + 3 - (c >= 44 ? 13 : 0);
  const isRed = c => R.suit(c) === 1 || R.suit(c) === 2;
  function mix(random, decks = 1) {
    const d = Array.from({ length: 52 * decks }, (_, i) => i % 52);
    for (let i = d.length - 1; i > 0; i--) { const j = random(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  // key：這張牌的身分，第一次出現時才播動畫。from：從哪個座位飛來，不給就從牌堆。c 是 null 代表蓋著。
  function html(c, { key, from, cls = '', button } = {}) {
    const { face, red } = root.Games.bigtwo.ui, name = c == null ? '蓋著的牌' : R.cardName(c);
    const data = (key != null ? ` data-k="${key}"` : '') + (from != null ? ` data-from="${from}"` : '');
    const kind = `card${c == null ? ' back' : red(c)}${cls && ' ' + cls}`, inner = c == null ? '' : face(c);
    return button ? `<button class="${kind}"${data} ${button} aria-label="${name}">${inner}</button>` : `<span class="${kind}"${data} role="img" aria-label="${name}">${inner}</span>`;
  }

  // 畫面換新後呼叫：沒看過的 data-k 播一次進場。重畫會換掉整個畫面，所以記住開始時間，接著原本的進度播。
  const born = new Map();
  function enter(el) {
    const now = Date.now(), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (born.size > 600) born.clear();
    let wait = 0;
    el.querySelectorAll('[data-k]').forEach(x => {
      const { k, from } = x.dataset;
      if (!born.has(k)) { born.set(k, now + wait); wait += 60; }
      const t = now - born.get(k);
      if (t > 380 || still) return;
      const seat = from != null && el.querySelector(`[data-seat="${from}"]`), a = x.getBoundingClientRect(), b = seat && seat.getBoundingClientRect();
      const start = b ? `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(.5)` : x.dataset.pop != null ? 'scale(.3)' : 'translateY(-70px) rotate(-14deg) scale(.7)';
      const run = x.animate([{ transform: start, opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'ease-out', fill: 'backwards' });
      run.currentTime = t;
    });
  }
  // 倒數條：重畫後接著原本的進度。
  const clock = (ms, at) => (ms ? `<div class="clock"><i style="animation-duration:${ms}ms" data-at="${at}"></i></div>` : '<div class="clock"></div>');
  const tick = el => { const i = el.querySelector('.clock i'); if (i) i.style.animationDelay = `${i.dataset.at - Date.now()}ms`; };

  root.Cards = { num, isRed, name: R.cardName, mix, html, clock, drawn(el) { enter(el); tick(el); } };
})(globalThis);
