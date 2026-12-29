// 3D 骰子：自己寫的小型 WebGL 與物理，沒有外部函式庫。支援 d4 d6 d8 d10 d12 d20。
// 點數由房主先決定，這裡只負責「演」出來：先一口氣算完整段滾動，看停下時哪一面朝上，
// 再把骰子原地轉到指定點數朝上的對稱位置，所以滾動是真的物理，結果也一定正確。
// 同一個 seed 滾法相同。只有滾動的那幾秒會畫，停下後不再耗電。
(function (root) {
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(x => x / l); };
  const mean = l => l.reduce((s, v) => add(s, v, 1 / l.length), [0, 0, 0]);
  // 四元數 [x, y, z, w]
  const qmul = (a, b) => [...add(add(cross(a, b), b, a[3]), a, b[3]), a[3] * b[3] - dot(a, b)];
  const spin = (q, v) => { const t = cross(q, v).map(x => x * 2); return add(add(v, t, q[3]), cross(q, t)); };
  const conj = q => [-q[0], -q[1], -q[2], q[3]];
  const mix = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return norm4(a.map((x, i) => x * (1 - t) + s * b[i] * t)); };
  const norm4 = q => { const l = Math.hypot(...q); return q.map(x => x / l); };
  const between = (a, b) => { const d = dot(a, b); if (d < -0.99999) return [...unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), 0]; return norm4([...cross(a, b), 1 + d]); };
  // 把 (n1, t1) 這組方向轉到 (n2, t2)
  const align = (n1, t1, n2, t2) => { const q = between(n1, n2), t = spin(q, t1), a = Math.atan2(dot(n2, cross(t, t2)), dot(t, t2)); return norm4(qmul([...n2.map(x => x * Math.sin(a / 2)), Math.cos(a / 2)], q)); };
  const rng = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  const signs = (...v) => v.flatMap(p => [0, 1, 2, 3, 4, 5, 6, 7].map(m => p.map((x, i) => m >> i & 1 ? -x : x))).filter((p, i, all) => all.findIndex(q => len(add(p, q, -1)) < 1e-6) === i);
  const PHI = (1 + Math.sqrt(5)) / 2, turn3 = (a, b, c) => [[a, b, c], [b, c, a], [c, a, b]];
  const SHAPES = {
    4: () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
    6: () => signs([1, 1, 1]),
    8: () => signs([1, 0, 0], [0, 1, 0], [0, 0, 1]),
    10: () => { const h = (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5)); return [[0, 1, 0], [0, -1, 0], ...Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5), i % 2 ? h : -h, Math.sin(i * Math.PI / 5)])]; },
    12: () => signs([1, 1, 1], ...turn3(0, 1 / PHI, PHI)),
    20: () => signs(...turn3(0, 1, PHI))
  };
  const SIZE = { 4: 1.15, 6: 1.05, 8: 1.05, 10: 1.08, 12: 1.05, 20: 1.1 };

  const cache = {};
  function solid(n) {
    if (cache[n]) return cache[n];
    let V = SHAPES[n](); const k = SIZE[n] / Math.max(...V.map(len)); V = V.map(v => v.map(x => x * k));
    const faces = [];
    for (let a = 0; a < V.length; a++) for (let b = a + 1; b < V.length; b++) for (let c = b + 1; c < V.length; c++) {
      let m = cross(add(V[b], V[a], -1), add(V[c], V[a], -1));
      if (len(m) < 1e-6) continue;
      m = unit(m); if (dot(m, V[a]) < 0) m = m.map(x => -x);
      const d = dot(m, V[a]);
      if (V.some(v => dot(m, v) > d + 1e-5) || faces.some(f => dot(f.n, m) > 0.9999)) continue;
      const at = V.flatMap((v, i) => dot(m, v) > d - 1e-5 ? [i] : []), mid = mean(at.map(i => V[i])), x = unit(add(V[at[0]], mid, -1)), y = cross(m, x);
      const ang = i => { const r = add(V[i], mid, -1); return Math.atan2(dot(r, y), dot(r, x)); };
      faces.push({ n: m, d, mid, at: at.sort((i, j) => ang(i) - ang(j)) });
    }
    // 對面兩數相加等於 n + 1。d4 沒有對面，數字寫在角上，讀朝上的那個角。
    const num = Array(faces.length).fill(0);
    if (n === 4) faces.forEach((f, i) => { num[i] = 1 + V.findIndex((_, j) => !f.at.includes(j)); });
    else { let c = 0; faces.forEach((f, i) => { if (num[i]) return; const o = faces.findIndex(g => dot(g.n, f.n) < -0.9999), v = c % 2 ? n - c : c + 1; num[i] = v; num[o] = n + 1 - v; c++; }); }
    return cache[n] = { n, V, faces, num, r: faces[0].d };
  }
  // 停下時決定點數的面：一般看朝上，d4 看貼地。
  const resting = (S, q) => { const s = S.n === 4 ? -1 : 1; let best = 0, top = -2; S.faces.forEach((f, i) => { const y = s * spin(q, f.n)[1]; if (y > top) { top = y; best = i; } }); return best; };
  // 找一個把 from 面轉到 to 面、而且轉完外形完全重合的旋轉。
  function symmetry(S, from, to) {
    const a = S.faces[from], b = S.faces[to], t1 = unit(add(S.V[a.at[0]], a.mid, -1));
    for (const i of b.at) {
      const q = align(a.n, t1, b.n, unit(add(S.V[i], b.mid, -1)));
      if (S.V.every(v => { const w = spin(q, v); return S.V.some(u => len(add(u, w, -1)) < 1e-3); })) return q;
    }
    throw Error('no symmetry');
  }

  const STEP = 1 / 240, KEEP = 4, HALF_X = 2.5, HALF_Z = 2.1;
  // 桌面與四面牆的碰撞以頂點計算；骰子互撞用球近似，夠像而且便宜。
  function simulate(list, seed, half = HALF_X) {
    const r = rng(seed), B = list.map((d, i) => {
      const S = solid(d.sides), side = i % 2 ? 1 : -1;
      return { S, p: [(i - (list.length - 1) / 2) * 1.5 / Math.max(1, list.length / 3), 2.4 + i * 0.5, HALF_Z - 0.4 - r() * 0.5], v: [(r() - 0.5) * 5 - side, -1 - r() * 2, -7 - r() * 4],
        w: [-9 - r() * 9, (r() - 0.5) * 12, (r() - 0.5) * 16], q: norm4([r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5]), f: [], calm: 0 };
    });
    const planes = [[[0, 1, 0], 0], [[1, 0, 0], -half], [[-1, 0, 0], -half], [[0, 0, 1], -HALF_Z], [[0, 0, -1], -HALF_Z]];
    for (let s = 0; s < 240 * 5; s++) {
      if (s % KEEP === 0) B.forEach(b => b.f.push([b.p, b.q]));
      for (const b of B) {
        b.v = add(b.v, [0, -26, 0], STEP); b.p = add(b.p, b.v, STEP);
        const wl = len(b.w); if (wl > 1e-6) b.q = norm4(qmul([...b.w.map(x => x / wl * Math.sin(wl * STEP / 2)), Math.cos(wl * STEP / 2)], b.q));
        const I = 0.4 * b.S.r * b.S.r * 1.3, arms = b.S.V.map(v => spin(b.q, v)); let touch = false;
        for (const [n, d] of planes) {
          let deep = 0;
          for (const a of arms) {
            const gap = dot(n, add(b.p, a)) - d; if (gap > 0) continue;
            touch = true; deep = Math.max(deep, -gap);
            const u = add(b.v, cross(b.w, a)), vn = dot(u, n); if (vn >= 0) continue;
            const an = cross(a, n), j = -(1 + (vn < -1.2 ? 0.42 : 0)) * vn / (1 + dot(an, an) / I);
            let P = n.map(x => x * j); const slide = add(u, n, -vn), sl = len(slide);
            if (sl > 1e-5) { const t = slide.map(x => x / sl), at = cross(a, t); P = add(P, t, -Math.min(0.45 * j, sl / (1 + dot(at, at) / I))); }
            b.v = add(b.v, P); b.w = add(b.w, cross(a, P), 1 / I);
          }
          if (deep > 0.002) b.p = add(b.p, n, (deep - 0.002) * 0.3);
        }
        if (touch) { b.v = b.v.map(x => x * 0.9965); b.w = b.w.map(x => x * 0.9925); }
      }
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
        const a = B[i], b = B[j], gap = add(b.p, a.p, -1), l = len(gap), R = Math.max(a.S.r, 0.8) + Math.max(b.S.r, 0.8); if (l >= R) continue;
        const n = l > 1e-6 ? gap.map(x => x / l) : [1, 0, 0], push = (R - l) * 0.25; a.p = add(a.p, n, -push); b.p = add(b.p, n, push);
        const vn = dot(add(b.v, a.v, -1), n); if (vn < 0) { a.v = add(a.v, n, vn * 0.7); b.v = add(b.v, n, -vn * 0.7); }
      }
      let done = true;
      for (const b of B) {
        const f = b.S.faces[resting(b.S, b.q)], flat = Math.abs(spin(b.q, f.n)[1]) > 0.995 && b.p[1] < b.S.r + 0.03;
        // 已經平貼桌面又很慢時加強阻尼，否則逐點碰撞會一直微微抖動。
        const slow = flat && len(b.v) < 1 && len(b.w) < 2; if (slow) { b.v = b.v.map(x => x * 0.93); b.w = b.w.map(x => x * 0.93); }
        b.calm = slow ? b.calm + 1 : 0; if (b.calm < 14) done = false;
      }
      if (done) return finish(B);
    }
    return null;
  }
  // 最後幾格把殘餘的一點點傾斜補平。
  function finish(B) {
    const n = B[0].f.length, tail = 10;
    for (const b of B) {
      const f = b.S.faces[resting(b.S, b.q)], y = spin(b.q, f.n), flat = norm4(qmul(between(y, [0, Math.sign(y[1]), 0]), b.q)), at = [b.p[0], b.S.r, b.p[2]];
      for (let i = 1; i <= tail; i++) { const t = i / tail; b.f.push([add(b.p, add(at, b.p, -1), t), mix(b.q, flat, t)]); }
      b.end = flat;
    }
    return { B, frames: n + tail };
  }
  // 整段滾動：每顆骰子每 1/60 秒的位置與方向，結尾一定是指定點數。
  function plan(list, seed, half) {
    for (let k = 0; k < 40; k++) {
      const run = simulate(list, seed + k * 7919, half); if (!run) continue;
      const tracks = run.B.map((b, i) => {
        const fix = symmetry(b.S, b.S.num.indexOf(list[i].value), resting(b.S, b.end));
        return b.f.map(([p, q]) => [p, norm4(qmul(q, fix))]);
      });
      return { tracks, frames: run.frames, tries: k + 1 };
    }
    return null;
  }
  // 從最後的姿勢讀回點數，測試用。
  const read = (sides, q) => { const S = solid(sides); return S.num[resting(S, q)]; };

  const VS = 'attribute vec3 p,n;attribute vec3 u;uniform mat4 c;uniform vec4 q;uniform vec3 o;uniform mediump float s;varying vec3 N,W,U;vec3 r(vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}void main(){W=r(p)+o;N=r(n);U=u;if(s>.5){W.xz+=W.y*vec2(.42,-.3);W.y=.002;}gl_Position=c*vec4(W,1.);}';
  const FS = 'precision mediump float;uniform float s;uniform vec3 k,g,e;uniform sampler2D t;varying vec3 N,W,U;void main(){if(s>.5){gl_FragColor=vec4(0.,0.,0.,.34);return;}vec3 L=normalize(vec3(-.42,1.,.3)),n=normalize(N),V=normalize(e-W);float d=.42+.62*max(dot(n,L),0.),h=pow(max(dot(n,normalize(L+V)),0.),36.);if(s<-.5){gl_FragColor=vec4(g*(d+.15),1.)*texture2D(t,U.xy).a;return;}vec3 b=k*d+.3*h+mix(vec3(.16),vec3(0.),smoothstep(0.,.07,U.z));gl_FragColor=vec4(b,1.);}';

  // 建立一張骰子桌。瀏覽器不支援 WebGL 時回傳 null，呼叫的人改用文字顯示點數。
  function create(canvas, { maxDpr = 2 } = {}) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, stencil: true, powerPreference: 'low-power' });
    if (!gl) return null;
    let at, un, meshes, now = [], raf = 0, active = null, cam, eye;
    const stats = { drawn: 0, drawMs: 0, planMs: 0, seconds: 0, fps: 0 };

    function init() {
      const pr = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const sh = gl.createShader(t); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh); }
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false; gl.useProgram(pr);
      at = ['p', 'n', 'u'].map(k => gl.getAttribLocation(pr, k)); at.forEach(i => gl.enableVertexAttribArray(i));
      un = Object.fromEntries([...'cqoskget'].map(k => [k, gl.getUniformLocation(pr, k)]));
      meshes = {};
      // 1 到 20 的數字貼圖，8 欄 4 列。
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let i = 1; i <= 20; i++) { const X = i % 8 * 128 + 64, Y = (i >> 3) * 128 + 66; x.font = `700 ${i > 9 ? 88 : 104}px Georgia,serif`; x.fillText(i, X, Y); if (i === 6 || i === 9) x.fillRect(X - 24, Y + 44, 48, 8); }
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      return true;
    }
    function mesh(n) {
      if (meshes[n]) return meshes[n];
      const S = solid(n), body = [], marks = [], put = (l, p, nn, u) => l.push(...p, ...nn, ...u);
      S.faces.forEach((f, i) => {
        f.at.forEach((a, k) => { put(body, f.mid, f.n, [0, 0, 1]); put(body, S.V[a], f.n, [0, 0, 0]); put(body, S.V[f.at[(k + 1) % f.at.length]], f.n, [0, 0, 0]); });
        const inner = Math.min(...f.at.map((a, k) => len(add(mean([S.V[a], S.V[f.at[(k + 1) % f.at.length]]]), f.mid, -1))));
        const spots = n === 4 ? f.at.map(a => [a + 1, S.V[a], 0.52, inner * 0.52]) : [[S.num[i], S.V[n === 10 ? f.at.find(a => len(S.V[a]) > 0.99 * SIZE[10] && Math.abs(S.V[a][1]) > 0.9) : f.at[0]], 0, inner * (n === 6 ? 0.72 : n === 12 ? 0.72 : n === 10 ? 0.85 : 0.78)]];
        for (const [v, tip, out, h] of spots) {
          const up = unit(add(n === 6 ? mean([tip, S.V[f.at[1]]]) : tip, f.mid, -1)), rt = cross(up, f.n), m = add(add(f.mid, add(tip, f.mid, -1), out), f.n, 0.004);
          const cs = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
          for (const [a, b] of cs) put(marks, add(add(m, rt, a * h), up, b * h), f.n, [(v % 8 + (a + 1) / 2) / 8, ((v >> 3) + (1 - b) / 2) / 4, 1]);
        }
      });
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...body, ...marks]), gl.STATIC_DRAW);
      return meshes[n] = { buf, body: body.length / 9, marks: marks.length / 9 };
    }
    function fit() {
      const d = Math.min(root.devicePixelRatio || 1, maxDpr), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      // 由上往下斜看，距離照畫面比例調整，讓整張桌面都看得到。
      const asp = w / h || 1, f = 1 / Math.tan(0.3), dist = Math.max(10.2, 9.8 * 1.28 / asp), dir = unit([0, 1, 0.3]);
      eye = dir.map(x => x * dist);
      const z = dir, x = [1, 0, 0], y = cross(z, x), a = f / asp, N = 1, F = 40, A = (F + N) / (N - F), B = 2 * F * N / (N - F);
      cam = new Float32Array([a * x[0], f * y[0], A * z[0], -z[0], a * x[1], f * y[1], A * z[1], -z[1], a * x[2], f * y[2], A * z[2], -z[2], 0, 0, -A * dist + B, dist]);
    }
    const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    function draw() {
      if (gl.isContextLost()) return;
      const t0 = performance.now(); fit();
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.uniformMatrix4fv(un.c, false, cam); gl.uniform3fv(un.e, eye);
      const pass = (s, from) => { gl.uniform1f(un.s, s); for (const d of now) { const m = mesh(d.sides); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); at.forEach((a, i) => gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 36, i * 12)); gl.uniform3fv(un.o, d.p); gl.uniform4fv(un.q, d.q); gl.uniform3fv(un.k, hex(d.color || '#b3202c')); gl.uniform3fv(un.g, hex(d.ink || '#ffffff')); gl.drawArrays(gl.TRIANGLES, from ? m.body : 0, from ? m.marks : m.body); } };
      gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false); pass(1, 0);
      gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.depthMask(true); pass(0, 0);
      gl.enable(gl.BLEND); pass(-1, 1);
      stats.drawn++; stats.drawMs += performance.now() - t0;
    }
    // list: [{ sides, value, color, ink }]。回傳停下時完成的 Promise。
    function roll(list, seed = Math.random() * 1e9 | 0) {
      if (active) { cancelAnimationFrame(raf); active(); active = null; }
      const t0 = performance.now(), asp = canvas.clientWidth / canvas.clientHeight || 1, run = plan(list, seed, Math.min(3.4, HALF_X * Math.max(1, asp / 1.28)));
      if (!run) return Promise.reject(Error('no plan'));
      Object.assign(stats, { drawn: 0, drawMs: 0, planMs: performance.now() - t0, seconds: run.frames / 60, fps: 0 });
      return new Promise(done => {
        active = done; let start = null; const still = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const show = f => { const i = Math.min(run.frames - 1, Math.floor(f)), j = Math.min(run.frames - 1, i + 1), t = f - Math.floor(f); now = list.map((d, k) => { const [p, q] = run.tracks[k][i], [p2, q2] = run.tracks[k][j]; return { ...d, p: add(p, add(p2, p, -1), t), q: mix(q, q2, t) }; }); draw(); };
        const frame = time => {
          start ??= time; const f = still ? run.frames - 1 : Math.min(run.frames - 1, (time - start) * 0.06); show(f);
          if (f < run.frames - 1) raf = requestAnimationFrame(frame);
          else { raf = 0; active = null; stats.fps = time > start ? (stats.drawn - 1) / (time - start) * 1000 : 0; done(); }
        };
        raf = requestAnimationFrame(frame);
      });
    }
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { init(); draw(); });
    if (!init()) return null;
    return { roll, stats, redraw() { if (!raf && now.length) draw(); }, get running() { return !!raf; } };
  }

  root.Dice = { create, plan, read, SIDES: [4, 6, 8, 10, 12, 20] };
})(globalThis);
