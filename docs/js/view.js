'use strict';
/* Die Bühne. Bekommt Ereignisse (handle) und je Bild den Zustand (frame). Weiß nicht,
   ob der Zustand aus der eigenen Simulation oder übers Netz kommt. */

const FONT = '"Alegreya Sans","Gill Sans","Trebuchet MS",sans-serif';
const FIRE = ['#fffbe2', '#ffe06a', '#ffab35', '#ee5a2a', '#a53040', '#5a3148', '#43304a'];
const GEIST = ['#ffffff', '#e2fbf4', '#b4ece0', '#84c6cf', '#6f8fb5', '#5f6f9a'];
const TREE_H = { laub: 150, birke: 150, busch: 40, tanne: 150, schneetanne: 150, kaktus: 92, palme: 120, pilz: 66, kahl: 130 };

class View {
  constructor(canvas, audio) {
    this.cv = canvas; this.c = canvas.getContext('2d', { alpha: false }); this.audio = audio;
    this.cam = { x: 875, y: 600, s: 0.5 }; this.shake = 0; this.t = 0; this.q = 1; this.slowFrames = 0;
    this.biome = 'wiese'; this.B = BIOMES.wiese; this.W = 1750; this.terrain = null;
    this.parts = []; this.vs = new Map(); this.trails = new Map(); this.ghosts = new Map(); this.roster = new Map();
    this.weather = []; this.quakes = []; this.beams = []; this.planes = []; this.portals = []; this.holes = new Map(); this.discos = []; this.blitze = []; this.regel = ''; this.krone = this.narr = -1; this.g = G; this.sicht = null;
    this.flash = 0; this.hurt = 0; this.focus = null; this.inset = 0; this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect(); this.vw = Math.max(200, r.width); this.vh = Math.max(200, r.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2) * this.q;
    this.cv.width = Math.round(this.vw * this.dpr); this.cv.height = Math.round(this.vh * this.dpr);
    this.portrait = this.vh > this.vw * 1.05;
    this._fit(); if (this.terrain) this._backdrop();
  }
  _fit() {
    let s = this.vw / this.W; const min = this.vh < 560 ? 830 : 790; if (this.vh / s < min) s = this.vh / min;   // so viel Himmel muss über den Hügeln Platz haben
    if (this.vw / this.vh < 1.15) s = Math.max(s, this.vw / Math.min(this.W, 1050));
    if (this.welt) s = Math.max(this.vw / 2300, Math.min(this.vh / 1150, this.vw / 1050));   // Riesenwelt: Ausschnitt um den eigenen Turm, Rest per Zoom
    this.base = s; const res = clamp(Math.ceil(s * this.dpr * 1.35 * 2) / 2, 1, 4);
    if (res !== this.res) { this.res = res; for (const k of Art.cache.keys()) if (k[0] === 't') Art.cache.delete(k); }
  }

  /* ------------------------------------------------ Rundenbeginn --- */
  newRound(ev, packed) {
    const [, , seed, biome, style, W, n, regel, krone, narr, gross] = ev; this.welt = gross > 0; this.vm = VMAX * (this.welt ? WEITER : 1); this.regel = regel || ''; this.g = G * schwere(this.regel); this.krone = krone ?? -1; this.narr = narr ?? -1; this.discos = []; this.blitze = []; this.sicht = null; this.blitzT = 5;
    this.seed = seed; this.biome = biome; this.B = BIOMES[biome]; this.W = W;
    if (this.welt) this._weltRunde(ev, packed); else this._hoehenRunde(ev, packed); this._backdrop();
    this.parts.length = 0; this.vs.clear(); this.trails.clear(); this.ghosts.clear(); this.holes.clear();
    this.quakes = []; this.beams = []; this.planes = []; this.portals = []; this.focus = this.regie = null; this.flash = 0; this.water = WATER; this.shake = 0;
    this._fit(); this.cam.s = this.base * 1.08; this.cam.x = W / 2; this.cam.init = true; this._weather();
    this.noise = this.c.createPattern(this._noiseTile(), 'repeat');
  }
  _hoehenRunde([, , seed, , style, W, n], packed) {
    const T = this.terrain = Terrain.generate(seed, W, n, style); this.kacheln = this.ueber = null;
    this.h0 = Float32Array.from(T.h); this.cov = new Float32Array(T.n).fill(1); this.burn = new Float32Array(T.n);
    this.gTop = new Float32Array(T.n); this.gBot = new Float32Array(T.n); this.off = new Float32Array(T.n); this.vel = new Float32Array(T.n); this.act = new Uint8Array(T.n); this.falling = 0;
    if (packed) { const p = Terrain.unpack(W, packed); for (let i = 0; i < T.n; i++) { if (p.h[i] > T.h[i] + 3) { this.cov[i] = 0; } T.h[i] = p.h[i]; } }
    this.ver = 0; this.paths = null;
    T.onCut = (i, top, c, nt) => this._onCut(i, top, c, nt);
    this.wob = [0, 1, 2].map(k => { const a = new Float32Array(T.n); for (let i = 0; i < T.n; i++) a[i] = [34, 108, 220][k] + (fbm1((i * STEP) / (90 + k * 60), seed % 999 + k * 13, 3) - 0.5) * (40 + k * 46); return a; });
    this.jag = new Float32Array(T.n); for (let i = 0; i < T.n; i++) this.jag[i] = Math.abs(Math.sin(i * 0.23 + noise1(i * 0.04, 3) * 5)) * 5 + noise1(i * 0.15, 8) * 5;
    this._decor(seed, T); this._buried(seed, T);
  }
  /* alles Bewegte sofort zur Ruhe bringen: nach dem stillen Vorspulen */
  ruhe(water) { if (!this.welt) this.act.fill(0); this.falling = 0; this.water = water; this._killTrees(); this.parts.length = 0; this.paths = null; }
  _noiseTile() {
    return Art.get('noise' + this.biome, () => {
      const k = makeCanvas(256, 256), c = k.getContext('2d'), rng = makeRng(9);
      for (let i = 0; i < 260; i++) {
        const x = rng() * 256, y = rng() * 256, l = 4 + rng() * 16; c.strokeStyle = rng() < 0.5 ? 'rgba(20,8,30,.12)' : 'rgba(255,236,200,.09)'; c.lineWidth = 1.5 + rng() * 2; c.lineCap = 'round';
        for (const ox of [-256, 0, 256]) { c.beginPath(); c.moveTo(x + ox, y); c.quadraticCurveTo(x + ox + l / 2, y + rng() * 4 - 2, x + ox + l, y + rng() * 3 - 1.5); c.stroke(); }
      }
      return k;
    });
  }
  _decor(seed, T) {
    const rng = makeRng(seed ^ 0x77), B = this.B; this.trees = []; this.flowers = [];
    let x = 30;
    while (x < this.W - 20) {
      const dense = fbm1(x / 260, seed % 777, 2); x += 26 + rng() * (dense > 0.55 ? 46 : 190);
      if (T.spawns.some(s => Math.abs(s - x) < 74)) continue; const y = T.at(x); if (y > WATER - 14 || Math.abs(T.slope(x)) > 1.3) continue;
      const kind = B.trees[(rng() * B.trees.length) | 0]; this.trees.push({ x, kind, v: (rng() * 6) | 0, s: (0.5 + rng() * 0.42) * (kind === 'busch' ? 1.05 : 1), sway: 0, sv: 0, ph: rng() * 6, flip: rng() < 0.5 ? -1 : 1, alive: true, char: 0 });
    }
    if (B.flora.length) for (let i = 0; i < this.W / 26; i++) { const fx = rng() * this.W; if (T.at(fx) < WATER - 8 && noise1(fx / 90, 4) > 0.42) this.flowers.push({ x: fx, c: B.flora[(rng() * B.flora.length) | 0], h: 7 + rng() * 9, ph: rng() * 6 }); }
  }
  _buried(seed, T) {
    const rng = makeRng(seed ^ 0x3131); this.items = []; this.itemAt = new Map();
    for (let i = 0; i < this.W / 28; i++) {
      const x = 20 + rng() * (this.W - 40), col = Math.round(x / STEP), d = 26 + rng() * rng() * 420, y = T.h[col] + d; if (y > 1060 || this.itemAt.has(col)) continue;
      const r = rng(), type = r < 0.86 ? 'stein' : ['knochen', 'schaedel', 'ammonit', 'krug', 'stiefel', 'truhe', 'saurier'][(rng() * 7) | 0], it = { x, y, type, r: type === 'stein' ? 5 + rng() * 14 : type === 'saurier' ? 34 : 15, rot: rng() * 6, v: (rng() * 5) | 0, on: true };
      this.items.push(it); this.itemAt.set(col, it);
    }
  }
  _backdrop() {
    const w = Math.min(1700, Math.round(this.vw * this.dpr * 1.08)), h = Math.round((w * this.vh) / (this.vw * 1.08)), key = this.biome + this.regel + this.seed + w + 'x' + h; if (this.bgKey === key) return; this.bgKey = key;
    const B = this.B, k = this.sky = makeCanvas(Math.min(900, w), Math.min(900, w) * (this.vh / this.vw)), c = k.getContext('2d'), W = k.width, H = k.height, g = c.createLinearGradient(0, 0, 0, H * 0.82);
    B.sky.forEach((s, i) => g.addColorStop(i / (B.sky.length - 1), s)); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const sx = B.sun[0] * W, sy = B.sun[1] * H, R = Math.max(W, H);
    if (B.stars) { const rng = makeRng(5); for (let i = 0; i < 150; i++) { const y = rng() * H * 0.6; c.globalAlpha = (0.3 + rng() * 0.7) * (1 - y / (H * 0.7)); c.fillStyle = rng() < 0.2 ? '#ffe6b0' : '#e6f4ff'; const s = 0.6 + rng() * 1.3; c.beginPath(); c.arc(rng() * W, y, s, 0, TAU); c.fill(); } c.globalAlpha = 1; }
    c.globalAlpha = B.moon ? 0.5 : 0.85; c.drawImage(Art.glow(B.glow), sx - R * 0.5, sy - R * 0.5, R, R); c.globalAlpha = 1;
    if (!B.moon && B.sunR) { c.save(); c.translate(sx, sy); c.globalAlpha = 0.1; c.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { c.rotate(TAU / 16); c.beginPath(); c.moveTo(0, 0); c.lineTo(R, -R * 0.045); c.lineTo(R, R * 0.045); c.fill(); } c.restore(); }
    if (B.sunR) {
      const r = (B.sunR * H) / 620; c.fillStyle = B.sunC; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill();
      if (B.moon) { c.fillStyle = 'rgba(150,170,180,.32)'; for (const [x, y, q] of [[-0.35, -0.2, 0.24], [0.25, 0.3, 0.3], [0.3, -0.4, 0.15], [-0.3, 0.45, 0.13]]) { c.beginPath(); c.arc(sx + x * r, sy + y * r, q * r, 0, TAU); c.fill(); } }
    }
    this._regelHimmel(c, W, H);
    this.ridge = Art.ridges(this.biome, this.seed, w, h); this.rw = w; this.rh = h;
    const rng = makeRng(this.seed ^ 0xc10d); this.clouds = []; for (let i = 0; i < 8; i++) this.clouds.push({ x: rng(), y: 0.02 + rng() * 0.36, s: 0.4 + rng() * 0.6, v: (rng() * 6) | 0, d: rng() < 0.5 ? 0 : 1 });
    this.birds = []; if (B.birds) for (let i = 0; i < 5; i++) this.birds.push({ x: rng(), y: 0.14 + rng() * 0.22, p: rng() * 6 });
    this.millX = B.sun[0] < 0.5 ? 0.86 : 0.13;
  }
  _weather() {
    const n = Math.round({ pollen: 34, laub: 26, gluehwurm: 34, schnee: 110, sand: 34, asche: 60 }[this.B.weather] * (this.vw < 900 ? 0.7 : 1)); this.weather = [];
    for (let i = 0; i < n; i++) this.weather.push({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.6, p: Math.random() * 6.3, c: (Math.random() * 3) | 0 });
  }

  /* ------------------------------------------------ Gelände-Anzeige - */
  _onCut(i, top, c, nt) {
    if (c === -1) { this.cov[i] = 0; this.burn[i] = 0; return; }
    if (c > top + 1) {
      if (!this.act[i]) { this.act[i] = 1; this.falling++; }
      this.gTop[i] = c; this.gBot[i] = c + (nt - top); this.off[i] = 0; this.vel[i] = 0; this.h0[i] += nt - top;
      const it = this.itemAt.get(i); if (it) { if (it.y < c) it.y += nt - top; else if (it.y - it.r * 0.5 < this.gBot[i]) this._dig(it); }
    } else {
      this.cov[i] = 0; this.burn[i] = 1; const it = this.itemAt.get(i); if (it && it.y - it.r * 0.6 < nt) this._dig(it);
    }
  }
  _dig(it) { if (!it.on) return; it.on = false; const n = it.type === 'stein' ? 3 : 1; for (let k = 0; k < n; k++) this._p({ k: it.type === 'stein' ? 'clod' : 'relic', type: it.type, x: it.x, y: it.y - 10, vx: rand(-150, 150), vy: rand(-380, -160), s: it.type === 'stein' ? it.r * 0.7 : 1, c: this.B.stone, life: 2.6, rot: 0, vr: rand(-6, 6) }); }
  colAt(x) { return clamp(Math.round(x / STEP), 0, this.terrain.n - 1); }
  surf(i) {
    let y = this.act[i] ? this.gBot[i] : this.terrain.h[i];
    for (const q of this.quakes) { const d = Math.abs(i * STEP - q.x) - q.r; if (d > -80 && d < 80) y -= 20 * Math.cos((d / 80) * 1.5708) * q.a; }
    return y;
  }
  /* sichtbare Oberkante (mit noch fallender Erde) */
  topAt(x, y = -1e6) { if (this.welt) return this.terrain.boden(clamp(x, 0, this.W), y - 30); const i = this.colAt(x); return this.act[i] ? this.terrain.h[i] - (this.gBot[i] - this.gTop[i]) + this.off[i] : this.surf(i); }
  _stepFalls(dt) {
    if (!this.falling) return; let n = 0, landed = 0, lx = 0;
    for (let i = 0; i < this.terrain.n; i++) if (this.act[i]) {
      this.vel[i] += 1150 * dt; this.off[i] += this.vel[i] * dt; const gap = this.gBot[i] - this.gTop[i];
      if (this.off[i] >= gap) { this.act[i] = 0; if (this.vel[i] > 120) { landed++; lx = i * STEP; if (Math.random() < 0.1) this._p({ k: 'puff', x: lx, y: this.terrain.h[i] + rand(0, 10), vx: rand(-40, 40), vy: rand(-50, -10), r0: 6, r1: rand(18, 34), life: rand(0.5, 1), cols: [this.B.soil[0]], a: 0.55, drag: 2 }); } } else n++;
    }
    if (landed > 14) { this.audio.play('rumble', { x: lx / this.W }); this.shake = Math.max(this.shake, 0.22); }
    this.falling = n; this.paths = null;
  }

  _buildPaths() {
    const T = this.terrain, st = this.cam.s * this.dpr < 0.75 ? 2 : 1, n = T.n, P = {}, B = this.B;
    const lay = [-1, 0, 1, 2]; P.soil = lay.map(() => new Path2D());
    const surf = new Float32Array(n); for (let i = 0; i < n; i++) surf[i] = this.surf(i); this.sf = surf;
    lay.forEach((k, j) => {
      const p = P.soil[j], y = i => (k < 0 ? surf[i] : Math.max(surf[i], this.h0[i] + this.wob[k][i]));
      p.moveTo(-600, 1600); p.lineTo(-600, y(0)); for (let i = 0; i < n; i += st) p.lineTo(i * STEP, y(i)); p.lineTo(this.W, y(n - 1)); p.lineTo(this.W + 600, y(n - 1)); p.lineTo(this.W + 600, 1600); p.closePath();
    });
    // Grasnarbe in Abschnitten, Brandrand dort, wo sie fehlt
    P.lo = new Path2D(); P.turf = new Path2D(); P.hi = new Path2D(); P.scar = new Path2D();
    const sun = B.sun[0] < 0.5 ? 1 : -1, cov = this.cov, jag = this.jag;
    const run = (path, i0, i1, a, b) => { path.moveTo(i0 * STEP, a(i0)); for (let i = i0; i <= i1; i += st) path.lineTo(i * STEP, a(i)); path.lineTo(i1 * STEP, a(i1)); for (let i = i1; i >= i0; i -= st) path.lineTo(i * STEP, b(i)); path.lineTo(i0 * STEP, b(i0)); path.closePath(); };
    const thick = B.weather === 'schnee' ? 1.7 : 1;
    let i = 0; while (i < n) {
      const g = cov[i] > 0.4 && !this.act[i]; let j = i; while (j + 1 < n && (cov[j + 1] > 0.4 && !this.act[j + 1]) === g) j++;
      if (g && j > i) {
        const edge = k => Math.min(1, (k - i) / 7, (j - k) / 7) || 0;
        const a = i === 0 ? 0 : i, z = j;
        run(P.lo, a, z, k => surf[k] - 1, k => surf[k] + (10 + jag[k] * 1.5) * thick * edge(k));
        run(P.turf, a, z, k => surf[k] - 2.5, k => surf[k] + (6 + jag[k]) * thick * edge(k));
        run(P.hi, a, z, k => surf[k] - 2.8, k => surf[k] + clamp(1.8 + (surf[Math.min(n - 1, k + 6)] - surf[Math.max(0, k - 6)]) * -0.22 * sun, 0.6, 7) * thick * edge(k));
        if (i === 0) { P.turf.rect(-600, surf[0] - 2.5, 601, 10); P.lo.rect(-600, surf[0], 601, 14); } if (j === n - 1) { P.turf.rect(this.W - 1, surf[j] - 2.5, 601, 10); P.lo.rect(this.W - 1, surf[j], 601, 14); }
      } else if (j > i) run(P.scar, i, j, k => surf[k] - 0.5, k => surf[k] + 4 + jag[k] * 0.5);
      i = j + 1;
    }
    // stürzende Schollen
    P.chunk = null; if (this.falling) {
      P.chunk = new Path2D(); P.chunkTurf = new Path2D(); i = 0;
      while (i < n) { if (!this.act[i]) { i++; continue; } let j = i; while (j + 1 < n && this.act[j + 1]) j++; if (j > i) { const top = k => T.h[k] - (this.gBot[k] - this.gTop[k]) + this.off[k]; run(P.chunk, i, j, top, k => Math.max(top(k), this.gTop[k] + this.off[k])); run(P.chunkTurf, i, j, k => top(k) - 2, k => top(k) + (cov[k] > 0.4 ? 6 + jag[k] : 0)); } i = j + 1; }
    }
    this.paths = P;
  }

  /* ------------------------------------------------ Teilchen ------- */
  _p(p) { if (this.parts.length > (this.q < 1 ? 420 : 800)) { if (p.k !== 'text' && Math.random() < 0.8) return; this.parts.shift(); } p.t = 0; p.v = p.v ?? ((Math.random() * 3) | 0); this.parts.push(p); return p; }
  text(x, y, s, c = '#fff', size = 22, life = 1.3) { if (!this.plain) this._p({ k: 'text', x, y, vx: rand(-14, 14), vy: -70, s, c, size, life }); }
  _boom(x, y, r, kind) {
    const B = this.B, k = r / 50, q = this.q < 1 ? 0.6 : 1, spuk = kind === 'spuk', frost = kind === 'frost';
    if (kind === 'sonne') { this.flash = 1; this.focus = null; }
    this._p({ k: 'glow', x, y, r: r * (kind === 'sonne' ? 5.5 : 3.8), life: 0.4 + k * 0.1, c: frost ? '#8fdcff' : spuk ? '#8ff0dc' : '#ffb14a' });
    this._p({ k: 'disc', x, y, r: r * 0.95, life: 0.13, c: '#ffffff' });
    this._p({ k: 'ring', x, y, r0: r * 0.6, r1: r * 2.3, life: 0.45, c: frost ? '#d8f4ff' : spuk ? '#d9fff5' : '#fff0c8', w: 7 * Math.sqrt(k) });
    if (frost) {
      for (let i = 0; i < 34 * q; i++) { const a = rand(TAU), v = rand(60, 330); this._p({ k: 'flake', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, s: rand(4, 10), life: rand(0.8, 1.7), rot: rand(6), vr: rand(-4, 4), drag: 2.2, g: 160 }); }
      for (let i = 0; i < 10 * q; i++) this._p({ k: 'puff', x: x + rand(-r, r) * 0.6, y: y + rand(-r, r) * 0.4, vx: rand(-60, 60), vy: rand(-60, 0), r0: r * 0.2, r1: r * rand(0.4, 0.7), life: rand(0.6, 1.2), cols: ['#f4fcff', '#c9ecfb', '#9fd3ee'], a: 0.8, drag: 2 });
      return;
    }
    const n = Math.min(26, 9 + 6 * k) * q;
    for (let i = 0; i < n; i++) { const a = rand(TAU), d = rand(r * 0.55), v = rand(30, 150) * Math.sqrt(k); this._p({ k: 'puff', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 46 * Math.sqrt(k), r0: r * rand(0.22, 0.42), r1: r * rand(0.4, 0.72), life: rand(0.55, 1.35) * (0.8 + k * 0.2), cols: spuk ? GEIST : FIRE, drag: 3, up: 60, rot: rand(6), vr: rand(-1.5, 1.5) }); }
    for (let i = 0; i < 12 * k ** 0.6 * q; i++) { const a = rand(-Math.PI, 0), v = rand(240, 640) * k ** 0.3; this._p({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.3, 0.85), c: pick(spuk ? ['#ffffff', '#b4ece0', '#8ff0dc'] : ['#fff3b0', '#ffc24a', '#ff8a35']) }); }
    const dirt = y > this.terrain.boden(clamp(x, 0, this.W), y) - r;
    if (dirt) for (let i = 0; i < Math.min(34, 13 * k) * q; i++) { const a = rand(-2.6, -0.54), v = rand(150, 520) * k ** 0.3; this._p({ k: 'clod', x: x + rand(-r, r) * 0.5, y: y + rand(-6, 6), vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: rand(2.5, 9), c: pick([B.soil[0], B.soil[1], B.soil[0], B.turf]), life: rand(1.2, 2.6), rot: rand(6), vr: rand(-9, 9) }); }
    if (kind === 'sonne') for (let i = 0; i < 26; i++) { const u = i / 26; this._p({ k: 'puff', x: x + rand(-26, 26) * (1 + u), y: y - u * 330, vx: rand(-24, 24), vy: -150 - u * 60, r0: 34, r1: u > 0.7 ? rand(90, 150) : rand(46, 72), life: rand(1.8, 3.2), cols: FIRE, drag: 1, delay: u * 0.6, up: 30 }); }
    if (kind === 'strudel') for (let i = 0; i < 30; i++) { const a = rand(TAU), v = rand(200, 600); this._p({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 1), c: pick(['#d8a6ff', '#8f5af0', '#ffffff']) }); }
    // Bäume im Wind der Explosion
    for (const t of this.trees) if (t.alive) { const d = t.x - x, ad = Math.abs(d); if (ad < r * 5) t.sv += Math.sign(d || 1) * (1 - ad / (r * 5)) * 7 * Math.min(2, k); }
  }
  _killTrees() {
    if (this.welt) { const T = this.terrain; for (const t of this.trees) if (t.alive && (Math.abs(T.boden(t.x, t.y - 20) - t.y) > 9 || t.y > this.water + 10)) { t.alive = false; if (t.y < this.water) this._p({ k: 'tree', tree: t, x: t.x, y: t.y - 20, vx: rand(-160, 160), vy: rand(-420, -220), life: 2.4, rot: 0, vr: rand(-5, 5), s: t.s }); } return; }
    for (const t of this.trees) if (t.alive) {
      const i = this.colAt(t.x); if (this.cov[i] > 0.4 && this.terrain.h[i] < this.water + 10) continue;
      t.alive = false; if (this.burn[i] > 0.5) this._p({ k: 'tree', tree: t, x: t.x, y: this.terrain.h[i] - 20, vx: rand(-160, 160), vy: rand(-420, -220), life: 2.4, rot: 0, vr: rand(-5, 5), s: t.s });
    }
  }

  /* ------------------------------------------------ Ereignisse ----- */
  /* In der Riesenwelt klingt und wackelt es nach Entfernung vom Bild */
  handle(ev) {
    if (!this.welt || !this.terrain) { this._handle(ev); return; } const n = this._naehe(ev), w = this.shake; this.audio.laut = n; this._handle(ev); this.audio.laut = 1; if (n < 1) this.shake = lerp(w, this.shake, n * n * 0.6);
  }
  _handle(ev) {
    const A = this.audio, px = x => (this.welt && this.vr ? clamp((x - this.vl) / (this.vr - this.vl), 0, 1) : clamp(x / this.W, 0, 1));
    switch (ev[0]) {
      case 'roster': for (const r of ev[1]) this.roster.set(r[0], { name: r[2], color: r[3], design: r[4], ai: r[5], conn: r[6], team: r[12] || 0, fig: r[13] || '' }); break;
      case 'round': this.newRound(ev); break;
      case 'sync': { const s = ev[1]; this.handle(['roster', s.r]); if (s.ro) { this.newRound(s.ro, s.h); for (const [id, x, y] of s.x) { const v = this._v(id); v.dead = true; v.rx = x; v.ry = y; } } break; }
      case 'gel': if (this.welt) { this.terrain.entpacke(ev[1]); this._killTrees(); this.parts.length = 0; } break;
      case 'seil': case 'hops': case 'rums': case 'platz': case 'hopp': case 'singt': case 'maeh': this._weltEv(ev, px); break;
      case 'op': if (this.terrain) { this.terrain.apply(ev.slice(1)); this.paths = null; this._killTrees(); } break;
      case 'fire': {
        const [, id, w, x, y, ang] = ev, v = this._v(id); v.recoil = 1; v.lid = 0.55; const a = rad(ang), dx = Math.cos(a), dy = -Math.sin(a);
        if (w === 'feder') { A.play('spring', { x: px(x) }); for (let i = 0; i < 12; i++) this._p({ k: 'puff', x: x + rand(-30, 30), y: y + 90, vx: rand(-120, 120), vy: rand(-30, 0), r0: 6, r1: rand(16, 28), life: rand(0.4, 0.8), cols: ['#efe6d6', '#cbbfae'], drag: 3, a: 0.8 }); break; }
        A.play(w === 'lanze' ? 'beam' : w === 'portal' ? 'whoosh' : 'fire', { x: px(x), size: { brummer: 1.4, sonne: 1.8, drilling: 0.9, strudel: 1.3 }[w] || 1 });
        this._p({ k: 'glow', x, y, r: 110, life: 0.16, c: '#ffd070' });
        for (let i = 0; i < 7; i++) this._p({ k: 'puff', x: x + dx * i * 5, y: y + dy * i * 5, vx: dx * rand(40, 210) + rand(-26, 26), vy: dy * rand(40, 210) + rand(-26, 26), r0: 5, r1: rand(12, 24), life: rand(0.35, 0.8), cols: ['#fff6cf', '#f4e3c4', '#d8cbbf', '#b9b0b4'], drag: 4, a: 0.85 });
        for (let i = 0; i < 6; i++) { const s = rand(260, 560), b = a + rand(-0.3, 0.3); this._p({ k: 'spark', x, y, vx: Math.cos(b) * s, vy: -Math.sin(b) * s, life: rand(0.1, 0.28), c: '#ffdf80' }); }
        this.shake = Math.max(this.shake, 0.12); if (this.meIds && this.meIds.includes(id)) this.ghosts.delete(id); break;
      }
      case 'boom': {
        const [, x, y, r, kind] = ev; this._boom(x, y, r, kind); A.play(kind === 'frost' ? 'freeze' : 'boom', { x: px(x), size: r / 50 }); if (kind === 'huhn') this._federn(x, y, 14);
        if (kind !== 'frost') this.shake = Math.min(1, Math.max(this.shake, 0.16 + r / 260)); break;
      }
      case 'split': A.play('split', { x: px(ev[1]) }); this._p({ k: 'ring', x: ev[1], y: ev[2], r0: 5, r1: 70, life: 0.3, c: '#d9c8ff', w: 5 }); for (let i = 0; i < 12; i++) { const a = rand(TAU), v = rand(80, 300); this._p({ k: 'spark', x: ev[1], y: ev[2], vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, c: '#d9c8ff' }); } break;
      case 'bounce': A.play('clank', { x: px(ev[1]) }); break;
      case 'dig': A.play('drill', { x: px(ev[1]) }); for (let i = 0; i < 12; i++) this._p({ k: 'clod', x: ev[1], y: ev[2], vx: rand(-140, 140), vy: rand(-330, -90), s: rand(2, 6), c: this.B.soil[0], life: 1.4, rot: 0, vr: rand(-8, 8) }); break;
      case 'mound': A.play('rumble', { x: px(ev[1]) }); for (let i = 0; i < 22; i++) this._p({ k: 'puff', x: ev[1] + rand(-90, 90), y: ev[2] - rand(0, 60), vx: rand(-50, 50), vy: rand(-90, -10), r0: 8, r1: rand(22, 44), life: rand(0.5, 1.2), cols: [this.B.soil[0]], drag: 2, a: 0.6 }); this.shake = Math.max(this.shake, 0.25); break;
      case 'dmg': {
        const [, id, n, src] = ev, v = this._v(id), t = v.last; v.hurtT = 0.5; v.pain = 0.8; if (!t) break;
        this.text(t.x + rand(-16, 16), t.y - 118, '−' + n, this.meIds && this.meIds.includes(id) ? '#ff6a5a' : '#ffffff', clamp(17 + n * 0.45, 18, 40)); if (n > 5) A.play('hit', { x: px(t.x) });
        if (this.meIds && this.meIds.includes(id) && n > 4) { this.hurt = Math.min(1, 0.4 + n / 50); this.onHurt && this.onHurt(n); } break;
      }
      case 'die': {
        const [, id] = ev, v = this._v(id), t = v.last, R = this.roster.get(id); v.dead = true; v.gt = 0; if (!t) break; if (!v.rx) { v.rx = t.x; v.ry = t.y; } A.play('die', { x: px(t.x) });
        const main = COLORS[R ? R.color : 0].c; for (let i = 0; i < 20; i++) this._p({ k: 'clod', x: t.x + rand(-26, 26), y: t.y - rand(10, 100), vx: rand(-280, 280), vy: rand(-560, -140), s: rand(6, 15), c: pick(['#e8dcc6', '#cfc3b0', main, main]), life: rand(2, 3.4), rot: rand(6), vr: rand(-9, 9), sq: true });
        for (let i = 0; i < 9; i++) this._p({ k: 'puff', x: t.x + rand(-20, 20), y: t.y - rand(20, 90), vx: rand(-26, 26), vy: rand(-90, -40), r0: 16, r1: rand(36, 62), life: rand(1.2, 2.4), cols: ['#6b5a6a', '#4c3f52', '#3a3044'], drag: 1, up: 30, a: 0.8 }); break;
      }
      case 'heal': { const t = this._v(ev[1]).last; if (t) { this.text(t.x, t.y - 118, '+' + ev[2], '#8ef0a0', 26); for (let i = 0; i < 10; i++) this._p({ k: 'star', x: t.x + rand(-34, 34), y: t.y - rand(0, 90), vx: 0, vy: rand(-70, -20), s: rand(3, 6), life: rand(0.5, 1), c: '#b6f7b0' }); A.play('heal', { x: px(t.x) }); } break; }
      case 'shield': { const v = this._v(ev[1]); v.sh = ev[2] === 2 ? 1 : v.sh || 0; if (ev[2] === 1) { v.sh = 1; A.play('shield', {}); } if (ev[2] === 2) A.play('ding', {}); if (ev[2] === 0 && v.last) { this._p({ k: 'ring', x: v.last.x, y: v.last.y - 46, r0: 70, r1: 120, life: 0.35, c: '#a8ecff', w: 6 }); A.play('unshield', {}); } break; }
      case 'freeze': { const v = this._v(ev[1]); v.ice = 1; break; }
      case 'beam': this.beams.push({ x0: ev[2], y0: ev[3], x1: ev[4], y1: ev[5], t: 0 }); this.shake = Math.max(this.shake, 0.4); this.flash = Math.max(this.flash, 0.25); break;
      case 'quake': this.quakes.push({ x: ev[1], r: 0, a: 1 }); A.play('quake', { x: px(ev[1]) }); this.shake = Math.max(this.shake, 0.6); break;
      case 'plane': this.planes.push({ x: ev[1], dir: ev[2], y: ev[3], t: 0 }); A.play('plane', {}); this._p({ k: 'flare', x: ev[1], y: this.topAt(clamp(ev[1], 0, this.W)) - 8, life: 3 }); break;
      case 'hole': this.holes.set(ev[1], { x: ev[2], y: ev[3], t: 0 }); A.play('hole', { x: px(ev[2]) }); break;
      case 'portal': for (const [x, y] of [[ev[2], ev[3]], [ev[4], ev[5]]]) { this._p({ k: 'portal', x, y: y - 46, life: 0.9 }); this._p({ k: 'glow', x, y: y - 46, r: 190, life: 0.5, c: '#ff9a3a' }); } A.play('portal', { x: px(ev[4]) }); this._v(ev[1]).snap = true; break;
      case 'stomp': case 'land': {
        const v = this._v(ev[1]), t = v.last; v.squash = ev[0] === 'stomp' ? 1 : Math.min(1, ev[2] / 120); if (!t) break; const big = ev[0] === 'stomp', x = big ? ev[2] : t.x, y = big ? ev[3] : t.y;
        A.play(big ? 'stomp' : 'thud', { x: px(x) }); this.shake = Math.max(this.shake, big ? 0.55 : 0.2); for (let i = 0; i < (big ? 22 : 9); i++) { const s = Math.random() < 0.5 ? -1 : 1; this._p({ k: 'puff', x: x + s * rand(10, 30), y: y - 4, vx: s * rand(40, big ? 330 : 140), vy: rand(-50, -5), r0: 6, r1: rand(16, big ? 40 : 24), life: rand(0.4, 0.9), cols: [this.B.soil[0], mix(this.B.soil[0], '#ffffff', 0.25)], drag: 3, a: 0.7 }); }
        break;
      }
      case 'splash': this._splash(ev[1], 1); A.play('splash', { x: px(ev[1]) }); break;
      case 'hiss': this._p({ k: 'puff', x: ev[1], y: this.water, vx: 0, vy: -50, r0: 5, r1: 22, life: 0.8, cols: ['#ffffff'], a: 0.5, drag: 1 }); break;
      case 'loot': { const [, , id, what, x, y] = ev; for (let i = 0; i < 16; i++) { const a = rand(TAU), v = rand(60, 260); this._p({ k: 'star', x, y: y - 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, s: rand(3, 8), life: rand(0.5, 1.1), c: pick(['#ffe27a', '#ffffff', '#ffb03a']), g: 200 }); } if (id >= 0) { const R = this.roster.get(id); this.text(x, y - 40, what, R ? mix(COLORS[R.color].c, '#ffffff', 0.55) : '#fff', 24, 2.2); A.play('loot', { x: px(x) }); } break; }
      case 'crate': A.play('crate', {}); break;
      case 'huhn': case 'boing': case 'ufo': case 'strahl': case 'plumps': case 'ufoau': case 'ufoweg': case 'disco': case 'gross': case 'hut': this._wirbelEv(ev, px); break;
      case 'auf': case 'sag': case 'wumms': case 'wetter': this._buchEv(ev, px); break;
      case 'say': { const v = this._v(ev[1]); v.say = EMOTES[ev[2]] || ''; v.sayT = v.sayD = 2.4; A.play('voice', { x: v.last ? px(v.last.x) : 0.5, pitch: ev[1], hoch: [1, 0.55, 1.9][v.gr || 0] }); break; }
      case 'flood': A.play('horn', {}); break;
      case 'spuk': { const v = this._v(ev[1]); v.buh = 1; A.play('spuk', { x: px(ev[2]), pitch: ev[1] }); for (let i = 0; i < 7; i++) this._p({ k: 'puff', x: ev[2] + rand(-16, 16), y: ev[3] + rand(-4, 12), vx: rand(-60, 60), vy: rand(-20, 60), r0: 5, r1: rand(12, 22), life: rand(0.35, 0.7), cols: GEIST, a: 0.7, drag: 3 }); break; }
      case 'wind': {
        if (ev[2] === undefined) break; const v = this._v(ev[2]), d = Math.sign(ev[1]) || 1; v.buh = 1; A.play('boe', { x: v.last ? px(v.last.x) : 0.5 }); if (v.last) this.text(v.last.x, v.last.y - 150, d > 0 ? 'Wind →' : '← Wind', '#dffcf5', 25, 1.6);
        for (let i = 0; i < 26; i++) this._p({ k: 'boe', x: rand(this.vl ?? 0, this.vr ?? this.W), y: rand(this.vt ?? 200, 800), vx: d * rand(620, 1150), vy: 0, life: rand(0.5, 1), delay: rand(0, 0.45) }); break;
      }
      case 'end': { this.sieger = ev[3] || 0; const w = this._v(ev[1]).last; if (w && ev[1] >= 0) this.focus = { id: ev[1], t: 0 }; this.party = ev[1]; this.partyT = 0; break; }
    }
  }
  _splash(x, k) { for (let i = 0; i < 16 * k; i++) this._p({ k: 'drop', x: x + rand(-10, 10), y: this.water, vx: rand(-110, 110), vy: rand(-340, -90), s: rand(2, 5), life: 1.2, c: this.B.lava ? '#ffc24a' : this.B.foam }); this._p({ k: 'ring', x, y: this.water, r0: 4, r1: 60, life: 0.6, c: this.B.foam, w: 3, flat: true }); }
  _v(id) { let v = this.vs.get(id); if (!v) this.vs.set(id, (v = { recoil: 0, lid: 0, brow: 0, look: 0, lookY: 0, tilt: 0, lift: 0, squash: 0, hurtT: 0, pain: 0, blink: rand(1, 4), sayT: 0, sh: 0, ice: 0, hp: -1, feet: null, gait: 0, dead: false })); return v; }

  /* ------------------------------------------------ ein Bild -------- */
  frame(dt, S, ui) {
    if (!this.terrain) return; if (this.neuQ) { this.neuQ = false; this.resize(); } const t0 = performance.now(); this.meIds = ui.meIds; this.plain = ui.plain; const ts = S.ts ?? 1, fd = dt * ts; this.t += dt; this.ft = (this.ft || 0) + fd; this.S = S; this.water = S.water; this.wind = S.wind;
    this._stepFalls(fd); this._stepFx(fd, S); if (this.welt) this._weltKamera(dt, S, ui); else this._camera(dt, S, ui);
    if (!this.welt && (this.quakes.length || !this.paths)) this._buildPaths();
    const c = this.c, d = this.dpr; c.setTransform(d, 0, 0, d, 0, 0); this._drawSky(c, dt);
    const sh = this.reduced ? 0 : this.shake * this.shake * 16, ox = (noise1(this.t * 23, 1) - 0.5) * 2 * sh, oy = (noise1(this.t * 23, 2) - 0.5) * 2 * sh, s = this.cam.s;
    this.ox = this.vw / 2 - this.cam.x * s + ox; this.oy = this.vh / 2 - this.cam.y * s + oy; c.setTransform(s * d, 0, 0, s * d, this.ox * d, this.oy * d);
    this.vl = -this.ox / s; this.vr = this.vl + this.vw / s; this.vt = -this.oy / s; this.vb = this.vt + this.vh / s;
    this._drawTrees(c); for (const h of this.holes.values()) this._drawHole(c, h); this._drawDiscos(c, fd); if (S.ufo) this._drawStrahl(c, S.ufo);
    if (this.welt) this._drawSeile(c, S); for (const t of S.towers) this._drawTower(c, t, ui, fd);
    if (this.welt) this._drawWelt(c); else this._drawTerrain(c); for (const h of S.huehner || []) this._drawHuhn(c, h, fd); this._drawCrates(c, S); this._drawAim(c, S, ui); this._drawShots(c, S, fd); this._drawFx(c, false); this._drawWater(c); this._drawFx(c, true);
    for (const t of S.towers) this._drawOverTower(c, t, ui); for (const t of S.towers) if (t.geist && !t.alive) this._drawGeist(c, t, ui, fd); this._drawPlanes(c); if (S.ufo) this._drawUfo(c, S.ufo, fd); this._drawBlitze(c, dt);
    c.setTransform(d, 0, 0, d, 0, 0); this._drawWeather(c, fd); this._drawRegel(c, S, ui, fd); this._drawLabels(c, S, ui); if (this.welt) this._drawZuender(c, S); this._drawScreen(c);
    // bei Dauer-Ruckeln Auflösung senken
    const ms = performance.now() - t0; this.slowFrames = lerp(this.slowFrames, dt > 0.042 || ms > 17 ? 1 : 0, 0.02); if (this.slowFrames > 0.65 && this.dpr > 0.95 && this.t > 4) { this.q -= 0.2; this.slowFrames = 0; this.neuQ = true; }
  }

  _camera(dt, S, ui) {
    const cam = this.cam; let gs = this.base, gx, gy; const viewH = this.vh / gs; this.shake = Math.max(0, this.shake - dt * 1.5);
    const bottom = 1016 + (this.inset / gs) * 0.62; gx = this.W / 2; gy = bottom - viewH / 2;
    if (this.vw / gs < this.W - 60) {   // Hochformat: dem eigenen Turm und dem eigenen Schuss folgen
      const me = S.towers.find(t => ui.meIds.includes(t.id) && (t.alive || t.geist)) || S.towers.find(t => t.alive), shot = me && me.alive && S.shots.find(s => s.o === me.id && s.k !== 'flamme'), look = me && ui.still && this.look != null ? this.look : me && me.alive ? Math.cos(rad(ui.aim?.[me.id]?.ang ?? me.ang)) : 0; let fx = me ? me.x + look * (this.vw / gs) * 0.3 : this.W / 2; if (shot && !ui.still) fx = shot.x; this.look = look;   // beim Zielen bleibt das Bild beim eigenen Turm und schwenkt nicht mit, sonst liefe es vor dem Finger weg
      const half = this.vw / gs / 2; gx = clamp(fx, half - 30, this.W - half + 30);
    }
    if (this.focus) { this.focus.t += dt; const t = S.towers.find(q => q.id === this.focus.id); if (t) { const k = smooth(sat(this.focus.t / 0.8)) * (this.reduced ? 0.4 : 1); gs = lerp(gs, Math.max(gs * 1.7, 0.62), k); gx = lerp(gx, t.x, k); gy = lerp(gy, t.y - 90, k); } }
    const F = this.regie; if (F) {   // Wiederholung: nah dran, ohne über den Rand der Welt zu schauen
      gs = Math.max(this.base * 1.25, this.vw / 1000) * F.z; if (this.reduced) gs = this.base * 1.1; const hx = this.vw / gs / 2, hy = this.vh / gs / 2;
      gx = clamp(F.x, Math.min(this.W / 2, hx - 30), Math.max(this.W / 2, this.W - hx + 30)); gy = Math.min(F.y, 1030 - hy + (F.u || 0) / gs) + ((F.u || 0) - (F.o || 0)) / 2 / gs;   // o, u: Höhe der Kinobalken
    }
    if (cam.init) { if (F) cam.s = gs; cam.x = gx; cam.y = gy; cam.init = false; } const r = F ? 5 : this.focus ? 3 : 3.4; cam.s = damp(cam.s, gs, r, dt); cam.x = damp(cam.x, gx, r, dt); cam.y = damp(cam.y, gy, r, dt);
  }
  /* Höhe der Kanonenachse, mit Beinen und Pilzwuchs */
  rohr(t) { return t.y - (PIVOT + this._v(t.id).lift) * WUCHS[t.gr || 0][0]; }
  toScreen(x, y) { return [this.ox + x * this.cam.s, this.oy + y * this.cam.s]; }

  _drawSky(c, dt) {
    const B = this.B, vw = this.vw, vh = this.vh; c.drawImage(this.sky, 0, 0, vw, vh);
    const cx = (this.cam.x / this.W - 0.5) * (this.portrait ? 1 : 0.4), cy = this.welt ? clamp((250 - this.cam.y) * 0.05, -10, vh * 0.16) : (this.cam.s / this.base - 1) * 40;
    const cl = depth => { for (const k of this.clouds) if (k.d === depth) { k.x += (dt * ((this.wind || 0) * 0.6 + (this.wind < 0 ? -5 : 5)) * (0.5 + k.s)) / 1600; if (k.x > 1.25) k.x = -0.3; if (k.x < -0.35) k.x = 1.2; const s = k.s * clamp(vh / 760, 0.45, 1.3) * (depth ? 1 : 0.62); c.globalAlpha = (depth ? 0.92 : 0.6) * (this.regel === 'mond' ? 0.14 : B.night ? 0.5 : 1); c.drawImage(Art.cloud(k.v, B.clouds), k.x * vw - cx * 40, k.y * vh, 420 * s, 170 * s); } c.globalAlpha = 1; };
    cl(0); const bw = vw * 1.08;
    this.ridge.forEach((k, i) => {
      const x = -vw * 0.04 - cx * vw * 0.03 * (i + 1), y = cy * (i + 1) * 0.4; if (i === 2) cl(1); c.drawImage(k, x, y, bw, vh); if (this.welt && y > 0) { c.fillStyle = B.ridge[i]; c.fillRect(0, y + vh - 1, vw, vh); }
      if (i === 2 && B.mill) this._mill(c, x + this.millX * bw, y + (k.f(this.millX * this.rw) / this.rh) * vh, clamp(vh / 760, 0.5, 1.4), B.ridge[2]);
    });
    if (B.birds) { c.strokeStyle = rgba(mix(B.ridge[3], INK, 0.4), 0.7); c.lineWidth = 1.6; c.beginPath(); for (const b of this.birds) { b.x += dt * 0.012; if (b.x > 1.1) b.x = -0.1; const x = b.x * vw, y = b.y * vh + Math.sin(this.t + b.p) * 5, f = Math.sin(this.t * 7 + b.p) * 3.5; c.moveTo(x - 7, y - 2 - f); c.quadraticCurveTo(x - 3, y - 3, x, y); c.quadraticCurveTo(x + 3, y - 3, x + 7, y - 2 - f); } c.stroke(); }
    const F = REGELLICHT[this.regel]; if (F) { c.fillStyle = F; c.fillRect(0, 0, vw, vh); }
  }
  _mill(c, x, y, s, col) {
    this.millA = (this.millA || 0) + (this.wind || 0) * 0.0011; const B = this.B; c.save(); c.translate(x, y + 4 * s); c.scale(s, s); const w = mix(col, '#fff6e4', 0.62), d = mix(col, INK, 0.35);
    c.fillStyle = w; c.beginPath(); c.moveTo(-15, 4); c.lineTo(-9, -46); c.lineTo(9, -46); c.lineTo(15, 4); c.fill(); c.fillStyle = rgba(d, 0.4); c.beginPath(); c.moveTo(3, 4); c.lineTo(3, -46); c.lineTo(9, -46); c.lineTo(15, 4); c.fill();
    c.fillStyle = mix(col, '#b8432f', 0.62); c.beginPath(); c.moveTo(-12, -45); c.quadraticCurveTo(0, -66, 12, -45); c.fill(); c.fillStyle = B.night ? '#ffe08a' : d; c.fillRect(-3, -30, 6, 8); c.fillRect(-3.5, -8, 7, 12);
    c.translate(0, -48); c.rotate(this.millA); for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); c.fillStyle = d; c.fillRect(-1.2, -44, 2.4, 44); c.fillStyle = mix(w, '#ffffff', 0.3); c.fillRect(1.2, -43, 8.5, 32); c.fillStyle = rgba(d, 0.5); for (let k = 0; k < 4; k++) c.fillRect(1.2, -43 + k * 8, 8.5, 1); } c.restore();
  }

  _drawTrees(c) {
    const lean = (this.wind || 0) * 0.0011; for (const t of this.trees) {
      if (!t.alive || t.x < this.vl - 90 || t.x > this.vr + 90 || (this.welt && (t.y < this.vt - 10 || t.y > this.vb + 190))) continue; const y = (this.welt ? t.y : this.topAt(t.x)) + 5, im = Art.tree(t.kind, t.v, this.biome), s = t.s;
      const a = t.sway * 0.06 + lean * (1 + 0.5 * Math.sin(this.ft * 1.7 + t.ph)) + Math.sin(this.ft * 1.1 + t.ph) * 0.008; c.save(); c.translate(t.x, y); c.transform(t.flip, 0, Math.tan(-a) * 0.9, 1, 0, 0); c.drawImage(im, -75 * s, -182 * s, 150 * s, 190 * s); c.restore();
    }
  }
  _drawTerrain(c) {
    const P = this.paths, B = this.B; for (let i = 0; i < 4; i++) { c.fillStyle = B.soil[i]; c.fill(P.soil[i]); }
    c.fillStyle = this.noise; c.fill(P.soil[0]);
    for (const it of this.items) if (it.on && it.x > this.vl - 40 && it.x < this.vr + 40 && it.y - it.r > this.sf[this.colAt(it.x)] + 5) this._relic(c, it.type, it.x, it.y, it.r, it.rot, it.v);
    c.fillStyle = rgba(mix(B.soil[1], INK, 0.55), 0.8); c.fill(P.scar);
    c.fillStyle = B.turfLo; c.fill(P.lo); c.fillStyle = B.turf; c.fill(P.turf); c.fillStyle = B.turfHi; c.fill(P.hi);
    if (P.chunk) { c.fillStyle = B.soil[0]; c.fill(P.chunk); c.fillStyle = this.noise; c.fill(P.chunk); c.fillStyle = B.turf; c.fill(P.chunkTurf); }
    if (B.weather !== 'schnee') this._blades(c);
  }
  _blades(c) {
    const B = this.B, step = B.weather === 'sand' ? 46 : B.weather === 'asche' ? 30 : this.cam.s * this.dpr < 0.7 ? 11 : 7, lean = clamp((this.wind || 0) * 0.13, -6, 6), x0 = Math.max(4, Math.floor(this.vl / step) * step), x1 = Math.min(this.W - 4, this.vr);
    for (const pass of [0, 1]) {
      c.fillStyle = pass ? B.turfHi : B.turf; c.beginPath();
      for (let x = x0 + pass * step * 0.5; x < x1; x += step) { const i = this.colAt(x); if (this.cov[i] < 0.5 || this.act[i]) continue; const r = hash01(((x * 7) | 0) + pass), y = this.sf[i] + 2, h = (5 + r * 10) * (step > 20 ? 1.6 : 1), b = lean * (h / 12) + Math.sin(this.ft * 2.6 + x * 0.02) * 1.5 + (r - 0.5) * 5; c.moveTo(x - 2, y); c.quadraticCurveTo(x - 0.5, y - h * 0.6, x + b, y - h); c.quadraticCurveTo(x + 2, y - h * 0.5, x + 2.4, y); }
      c.fill();
    }
    for (const f of this.flowers) { const i = this.colAt(f.x); if (this.cov[i] < 0.5 || this.act[i] || f.x < this.vl || f.x > this.vr) continue; const y = this.sf[i], b = lean * 0.6 + Math.sin(this.ft * 2 + f.ph) * 1.4; c.strokeStyle = B.turfLo; c.lineWidth = 1.3; c.beginPath(); c.moveTo(f.x, y); c.quadraticCurveTo(f.x, y - f.h * 0.6, f.x + b, y - f.h); c.stroke(); c.fillStyle = f.c; c.beginPath(); c.arc(f.x + b, y - f.h, 2.9, 0, TAU); c.fill(); }
  }
  _relic(c, type, x, y, r, rot, v) {
    const im = Art.get(`r${type}${v}${this.biome}`, () => {
      const k = makeCanvas(100, 100), q = k.getContext('2d'); q.translate(50, 50); q.scale(type === 'saurier' ? 1.25 : 2.5, type === 'saurier' ? 1.25 : 2.5); const B = this.B, st = mix(B.soil[1], B.stone, 0.55), bone = mix(B.stone, '#fff6e0', 0.45), ln = mix(B.soil[2], INK, 0.3), P = s => new Path2D(s), S = (p, b, o) => Art.solid(q, p, b, { line: 1.2, ink: ln, ...o });
      if (type === 'stein') { const g = makeRng(v * 5 + 1); let s = ''; for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, d = 13 + g() * 5; s += (i ? 'L' : 'M') + Math.cos(a) * d + ' ' + Math.sin(a) * d * 0.8; } S(P(s + 'Z'), st, { x0: -17, x1: 17, y0: -14, y1: 14 }); }
      else if (type === 'knochen') { q.fillStyle = bone; q.beginPath(); q.roundRect(-10, -2.4, 20, 4.8, 2); for (const s of [-1, 1]) for (const o of [-1, 1]) { q.moveTo(s * 11 + 3.6, o * 3); q.arc(s * 11, o * 3, 3.6, 0, TAU); } q.fill(); }
      else if (type === 'schaedel') { S(P('M-10 -2 A10 9.5 0 1 1 10 -2 L7 5 L6 11 L-6 11 L-7 5 Z'), bone, { x0: -10, x1: 10, y0: -12, y1: 11 }); q.fillStyle = ln; q.beginPath(); q.arc(-4, -2, 2.8, 0, TAU); q.arc(4, -2, 2.8, 0, TAU); q.fill(); q.fillRect(-1, 3, 2, 3); }
      else if (type === 'ammonit') { q.strokeStyle = bone; q.lineWidth = 3.6; q.beginPath(); for (let a = 0; a < 15; a += 0.3) q.lineTo(Math.cos(a) * (1 + a * 0.82), Math.sin(a) * (1 + a * 0.82)); q.stroke(); }
      else if (type === 'krug') S(P('M-4 -13 L4 -13 L4 -8 C12 -4 10 8 4 13 L-4 13 C-10 8 -12 -4 -4 -8 Z'), mix('#c9693c', B.soil[1], 0.25), { x0: -10, x1: 10, y0: -13, y1: 13 });
      else if (type === 'stiefel') S(P('M-7 -13 L3 -13 L3 2 C8 3 13 5 13 11 L-7 11 Z'), mix('#7a5a4a', B.soil[2], 0.2), { x0: -7, x1: 13, y0: -13, y1: 11 });
      else if (type === 'truhe') { S(P('M-13 -3 A13 9 0 0 1 13 -3 L13 11 L-13 11 Z'), mix('#a8703a', B.soil[1], 0.2), { x0: -13, x1: 13, y0: -12, y1: 11 }); q.fillStyle = '#f2c14e'; q.fillRect(-13, -4, 26, 2.6); q.fillRect(-2.5, -5, 5, 6); }
      else { q.strokeStyle = bone; q.lineWidth = 3; q.lineCap = 'round'; q.beginPath(); q.moveTo(-34, 6); q.quadraticCurveTo(-8, -14, 16, -2); q.quadraticCurveTo(24, 4, 28, -4); for (let i = 0; i < 6; i++) { const bx = -20 + i * 6; q.moveTo(bx, -3 - Math.sin(i / 2) * 3); q.quadraticCurveTo(bx + 5, 8, bx - 1, 15); } q.stroke(); q.fillStyle = bone; q.beginPath(); q.moveTo(24, -12); q.lineTo(37, -9); q.lineTo(39, -4); q.lineTo(27, 0); q.closePath(); q.fill(); q.fillStyle = ln; q.beginPath(); q.arc(29, -7, 1.8, 0, TAU); q.fill(); }
      return k;
    });
    const z = type === 'saurier' ? 80 : type === 'stein' ? r * 2.8 : 42; c.save(); c.translate(x, y); c.rotate(type === 'stein' ? rot : Math.sin(rot) * 0.6); c.drawImage(im, -z / 2, -z / 2, z, z); c.restore();
  }
  _drawWater(c) {
    const B = this.B, y = this.water, t = this.ft, l = this.vl - 20, r = this.vr + 20, sw = this.welt ? Math.max(14, 7 / this.cam.s) : 14; if (y > this.vb) return; const w = (x, k) => Math.sin(x * 0.021 + t * 1.5 + k) * 2.6 + Math.sin(x * 0.05 - t * 2.1 + k * 2) * 1.5;
    const g = c.createLinearGradient(0, y, 0, y + 190); g.addColorStop(0, rgba(B.water[0], B.lava ? 0.96 : 0.66)); g.addColorStop(1, rgba(B.water[1], B.lava ? 1 : 0.94)); c.fillStyle = g; c.beginPath(); c.moveTo(l, this.vb + 20); for (let x = l; x <= r + sw; x += sw) c.lineTo(x, y + w(x, 0)); c.lineTo(r + sw, this.vb + 20); c.fill();
    c.strokeStyle = B.foam; c.lineWidth = 3.2; c.globalAlpha = 0.9; c.beginPath(); for (let x = l; x <= r + sw; x += sw) c.lineTo(x, y + w(x, 0)); c.stroke(); c.lineWidth = 1.7; c.globalAlpha = 0.34;
    for (let k = 1; k < 4; k++) { c.beginPath(); for (let x = l - ((t * 12 * k) % 90); x < r; x += 90) { const q = 26 + 18 * Math.sin(x * 0.7 + k), yy = y + 8 + k * 12 + w(x, k); c.moveTo(x, yy); c.quadraticCurveTo(x + q / 2, yy - 3, x + q, yy); } c.stroke(); } c.globalAlpha = 1;
    if (B.lava) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.32; c.drawImage(Art.glow('#ff6a1a'), l, y - 130, r - l, 260); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  }

  /* ------------------------------------------------ Türme ---------- */
  _drawTower(c, t, ui, dt) {
    const R = this.roster.get(t.id) || { color: 0, design: 0 }, v = this._v(t.id), col = COLORS[R.color].c, B = this.B, mine = ui.meIds.includes(t.id), aim = mine && ui.aim?.[t.id];
    const px = v.last ? v.last.x : t.x; v.last = { x: t.x, y: t.y }; if (v.hp < 0) v.hp = t.hp; v.hp = damp(v.hp, t.hp, 5, dt || 0.001);
    if (!t.alive) { if (!v.rx) { v.rx = t.x; v.ry = t.y; } this._ruin(c, v, col); if (t.bau > 0) this._drawBau(c, t, dt); if (Math.random() < dt * 3) this._p({ k: 'puff', x: v.rx + rand(-10, 10), y: this.topAt(v.rx, v.ry) - 14, vx: 0, vy: -36, r0: 6, r1: rand(16, 26), life: rand(1, 2), cols: ['#6b5a6a', '#544658'], drag: 0.6, a: 0.5 }); return; }
    const ang = aim ? aim.ang : t.ang; v.ang = v.ang === undefined ? ang : aim ? ang : damp(v.ang, ang, 18, dt); v.recoil = Math.max(0, v.recoil - dt * 3.6); v.squash = Math.max(0, v.squash - dt * 3); v.hurtT = Math.max(0, v.hurtT - dt); v.pain = Math.max(0, v.pain - dt); v.sayT = Math.max(0, v.sayT - dt); v.sh = Math.max(0, v.sh - dt * 2.4); v.ice = t.frozen ? 1 : Math.max(0, v.ice - dt * 3);
    const P = t.seil?.st === 1 && t.seil.p.at(-1), goal = P ? clamp(-Math.atan2(t.x - P[0], Math.max(20, t.y - 80 - P[1])) * 0.62, -0.75, 0.75) : t.air ? 0 : clamp(Math.atan2(this.terrain.boden(t.x + 20, t.y - 30) - this.terrain.boden(t.x - 20, t.y - 30), 40) * 0.55, -0.3, 0.3); v.tilt = damp(v.tilt, goal + (t.air ? clamp(t.vx || 0, -300, 300) * 0.0008 : 0), 9, dt); v.lift = damp(v.lift, t.legs ? LEGLIFT : 0, 7, dt);
    // Blick: auf anfliegende Kugeln, sonst in Zielrichtung
    let lx = Math.cos(rad(v.ang)), ly = -Math.sin(rad(v.ang)) * 0.8, scared = 0; for (const s of this.S.shots) { if (s.o === t.id && s.k !== 'hopser') continue; const dx = s.x - t.x, dy = s.y - (t.y - 50), d = Math.hypot(dx, dy); if (d < 420 && s.k !== 'flamme') { lx = dx / d; ly = dy / d; if (d < 240) scared = 1; } }
    v.look = damp(v.look, lx, 10, dt); v.lookY = damp(v.lookY, ly, 10, dt); v.blink -= dt; if (v.blink < 0) v.blink = rand(1.5, 5); const blink = v.blink < 0.11 ? 1 : 0; v.lid = damp(v.lid, Math.max(blink, v.pain > 0.3 ? 0.62 : 0, t.hp < t.maxHp * 0.3 ? 0.3 : 0), 26, dt); v.brow = damp(v.brow, scared || v.pain > 0 ? -0.75 : t.hp < t.maxHp * 0.35 ? 0.9 : 0.42, 9, dt);
    if (ui.redet === t.id) v.squash = Math.max(v.squash, 0.5 + 0.4 * Math.sin(this.t * 17)); const walking = Math.abs(t.x - px) > 0.05 && !t.air && t.legs; if (walking) v.gait += Math.abs(t.x - px) * 0.075; const bob = walking ? Math.abs(Math.sin(v.gait * 1.6)) * 5 : 0;
    // Pilze wirken mit Schwung: der Turm schießt übers Ziel hinaus und federt zurück
    v.gr = t.gr || 0; const zg = WUCHS[v.gr][0], h = Math.min(dt, 0.033); v.kv = (v.kv || 0) + ((zg - (v.k ?? 1)) * 170 - (v.kv || 0) * 10) * h; v.k = clamp((v.k ?? 1) + v.kv * h, 0.3, 2.2); if (this.regie && Math.abs(v.k - zg) > 0.6) v.k = zg;
    const takt = t.tanz > 0 && !t.frozen ? this.ft * (TAU / 0.96) + t.id : null;
    c.save(); c.translate(t.x, t.y + 3); c.scale(v.k * this.gross, v.k * this.gross);
    if (v.lift > 1) this._legs(c, t, v, walking, dt, col);
    c.translate(0, -v.lift - bob); c.rotate(v.tilt + (R.fig === 'franz' ? 0.13 : 0) + (walking ? Math.sin(v.gait * 1.6) * 0.05 : 0) + (takt !== null ? Math.sin(takt) * 0.2 : 0) + (t.ufo ? Math.sin(this.ft * 6) * 0.16 : 0)); const sq = Math.sin(v.squash * Math.PI) * 0.22 + v.recoil * v.recoil * 0.04 + (takt !== null ? Math.abs(Math.cos(takt)) * 0.13 : 0); c.scale(1 + sq * 0.7, 1 - sq); if (v.hurtT > 0) c.translate(Math.sin(this.t * 70) * 3.4 * v.hurtT, 0);
    if (t.air && t.chute && !t.jump && !t.ufo && !(t.tanz > 0)) this._chute(c, col);
    const f = Art.flagTop[R.design], stage = t.hp < t.maxHp * 0.34 ? 2 : t.hp < t.maxHp * 0.68 ? 1 : 0; const hut = this.krone === t.id ? 'krone' : this.narr === t.id ? 'narr' : ''; if (stage < 2 && !hut && !KOSTHOCH[R.fig]) Art.flag(c, f[0], f[1], R.team ? TEAMS[R.team].c : col, this.ft + t.id, this.wind || 0);
    c.drawImage(Art.tower(R.design, R.color, stage, this.biome, this.res), -75, -172, 150, 190);
    if (B.night) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.4 * B.night; c.drawImage(Art.glow('#ffcf6a'), -60, -97, 120, 120); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    Art.face(c, { look: v.look, lookY: v.lookY, lid: v.lid, brow: v.brow, scared: scared || t.ufo, night: B.night > 0.4 }, col); Art.cannon(c, takt !== null ? v.ang + Math.sin(takt * 2) * 15 : v.ang, col, B, v.recoil, Math.cos(rad(v.ang))); if (hut) Art.hut(c, hut, R.design, this.ft); else if (R.fig) Art.kostuem(c, R.fig, R.design, this.ft);
    if (takt !== null) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5; c.drawImage(Art.glow(DISCOLICHT[((this.ft * 4) | 0) % 5]), -80, -130, 160, 160); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; if (Math.random() < dt * 5) this._p({ k: 'note', x: t.x + rand(-30, 30), y: t.y - 100 * v.k, vx: rand(-20, 20), vy: rand(-90, -50), s: rand(8, 13), rot: rand(-0.3, 0.3), life: rand(0.9, 1.6), c: pick(DISCOLICHT), vorn: true }); }
    if (t.cool > 0.03) { c.strokeStyle = 'rgba(255,246,220,.9)'; c.lineWidth = 3.6; c.lineCap = 'round'; c.beginPath(); c.arc(0, -PIVOT, 19, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - t.cool / t.coolMax)); c.stroke(); }
    if (v.hurtT > 0.38) { c.globalAlpha = 0.55; c.globalCompositeOperation = 'lighter'; c.drawImage(Art.tower(R.design, R.color, stage, this.biome, this.res), -75, -172, 150, 190); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    if (v.ice > 0) { c.globalAlpha = 0.72 * v.ice; c.fillStyle = '#a5e2fb'; c.beginPath(); c.moveTo(-40, 6); c.lineTo(-44, -40); c.lineTo(-34, -88); c.lineTo(-8, -108); c.lineTo(22, -102); c.lineTo(42, -70); c.lineTo(44, -20); c.lineTo(38, 6); c.fill(); c.fillStyle = '#ffffff'; c.globalAlpha = 0.6 * v.ice; c.beginPath(); c.moveTo(-34, -84); c.lineTo(-10, -104); c.lineTo(-24, -40); c.lineTo(-38, -30); c.fill(); c.beginPath(); c.moveTo(20, -96); c.lineTo(28, -94); c.lineTo(10, -50); c.fill(); c.globalAlpha = 1; }
    c.restore();
    if (stage === 2 && Math.random() < dt * 5) this._p({ k: 'puff', x: t.x + rand(-14, 14), y: t.y - 88 - v.lift, vx: rand(-8, 8), vy: -46, r0: 5, r1: rand(14, 24), life: rand(0.8, 1.6), cols: ['#5a4a5a', '#463a4c'], drag: 0.6, a: 0.6 });
    if (walking && Math.random() < dt * 9) this._p({ k: 'puff', x: t.x - (t.x - px > 0 ? 1 : -1) * 16, y: t.y - 96 - v.lift, vx: 0, vy: -60, r0: 4, r1: rand(10, 18), life: 0.7, cols: ['#ffffff', '#e8e6ea'], drag: 1, a: 0.8 });
  }
  /* Wer raus ist: der Turm als Gespenst, mit Zinnen und in seiner Farbe */
  _drawGeist(c, t, ui, dt) {
    const R = this.roster.get(t.id) || { color: 0 }, v = this._v(t.id), col = COLORS[R.color].c, mine = ui.meIds.includes(t.id), T = this.ft + t.id * 2;
    v.gt = (v.gt || 0) + dt; v.sayT = Math.max(0, v.sayT - dt); v.buh = Math.max(0, (v.buh || 0) - dt * 1.6); v.neig = damp(v.neig || 0, clamp((t.vx || 0) / 270, -1, 1), 7, dt); v.blink -= dt; if (v.blink < 0) v.blink = rand(1.5, 5); const auf = sat(v.gt / 0.8), n = v.neig, w = i => Math.sin(T * 5 + i * 1.9) * 3.2;
    if (mine && !ui.plain && t.cool <= 0.05 && this.S.phase === 'battle') { const u = 1 / this.cam.s; let k = 0; c.fillStyle = 'rgba(223,252,245,.85)'; tracePath(t.x, t.y + 14, (t.vx || 0) * 0.8, 50, this.wind || 0, 0.02, 2.4, (x, y) => { if (this.terrain.fest(clamp(x, 0, this.W), y)) return true; if (++k % 5 === 0) { c.beginPath(); c.arc(x, y, 1.9 * u, 0, TAU); c.fill(); } return false; }, this.g); }
    c.save(); c.translate(t.x, t.y + Math.sin(T * 2.4) * 5); c.rotate(n * 0.2); const g = easeBack(auf); c.scale(g, g); c.globalAlpha = 0.5 * auf; c.globalCompositeOperation = 'lighter'; c.drawImage(Art.glow('#8fe6d8'), -70, -110, 140, 140); c.globalCompositeOperation = 'source-over';
    if (t.cool <= 0.05) { c.globalAlpha = auf; c.save(); c.translate(-n * 5, 13); Art.thing(c, 'spuk', this.t); c.restore(); }
    c.globalAlpha = auf * (mine ? 0.95 : 0.82); const f = c.createLinearGradient(0, -80, 0, 4); f.addColorStop(0, '#fbfffd'); f.addColorStop(0.55, mix(col, '#ffffff', 0.62)); f.addColorStop(1, rgba(mix(col, '#ffffff', 0.4), 0.3)); c.fillStyle = f; const s = -n * 12;
    c.beginPath(); c.moveTo(-23, -58); c.lineTo(-24, -80); c.lineTo(-12.5, -80); c.lineTo(-12.5, -72); c.lineTo(-6, -72); c.lineTo(-6, -80); c.lineTo(6, -80); c.lineTo(6, -72); c.lineTo(12.5, -72); c.lineTo(12.5, -80); c.lineTo(24, -80); c.lineTo(23, -58); c.quadraticCurveTo(27, -28, 30 + s, -2 + w(0));
    for (let i = 0; i < 3; i++) { const x = 30 - i * 20; c.quadraticCurveTo(x - 5 + s, 8 + w(i), x - 10 + s, -5 + w(i + 1)); c.quadraticCurveTo(x - 15 + s, -13 + w(i), x - 20 + s, -2 + w(i + 2)); } c.quadraticCurveTo(-27, -28, -23, -58); c.closePath(); c.fill(); c.lineWidth = 2; c.lineJoin = 'round'; c.strokeStyle = rgba(mix(col, INK, 0.62), 0.75); c.stroke();
    c.translate(0, -8); Art.face(c, { look: n, lookY: v.buh > 0.2 ? 0.8 : 0.35, lid: v.blink < 0.11 ? 1 : 0, brow: -0.6, scared: 0, night: 0 }, col); c.fillStyle = c.strokeStyle = '#3a2a40'; c.beginPath(); if (v.buh > 0.15) { c.ellipse(0, -19, 4 + v.buh * 2, 2 + v.buh * 6, 0, 0, TAU); c.fill(); } else { c.lineWidth = 2.6; c.lineCap = 'round'; c.arc(0, -26, 8, 0.45, Math.PI - 0.45); c.stroke(); } c.restore(); c.globalAlpha = 1;
    if (Math.random() < dt * 7) this._p({ k: 'puff', x: t.x + rand(-18, 18), y: t.y - rand(0, 14), vx: -(t.vx || 0) * 0.1, vy: rand(8, 26), r0: 5, r1: 1, life: rand(0.5, 1), cols: ['#ffffff', mix(col, '#ffffff', 0.7)], a: 0.5, drag: 1 });
  }
  /* zwei Stahlbeine mit Stiefeln; die Füße bleiben am Boden kleben und treten nach */
  _legs(c, t, v, walking, dt, col) {
    const B = this.B, K = v.k || 1, dir = v.fdir || 1; if (!v.feet || Math.abs(v.feet[0].x - t.x) > 90 || Math.abs(v.feet[1].x - t.x) > 90) v.feet = [-1, 1].map(s => ({ x: t.x + s * 22 * K, y: 0, k: 1, fx: 0 }));
    if (walking) v.fdir = t.x > (v.px ?? t.x) ? 1 : -1; v.px = t.x;
    v.feet.forEach((f, i) => {
      const s = i ? 1 : -1, home = t.x + (s * 22 + (walking ? dir * 26 : 0)) * K, other = v.feet[1 - i]; if (f.k >= 1 && Math.abs(f.x - home) > (walking ? 30 : 7) && (other.k >= 1 || other.k > 0.75)) { f.fx = f.x; f.k = 0; }
      if (f.k < 1) { f.k = Math.min(1, f.k + dt * (walking ? 5.6 : 4)); f.x = lerp(f.fx, home, smooth(f.k)); if (f.k >= 1) { this.audio.play('step', { x: t.x / this.W }); this._p({ k: 'puff', x: f.x, y: this.topAt(f.x, t.y), vx: rand(-20, 20), vy: -12, r0: 3, r1: 11, life: 0.4, cols: [B.soil[0]], a: 0.6, drag: 2 }); } }
      const gy = t.air ? 14 : clamp((this.topAt(f.x, t.y) - t.y - 3) / K, -40, 44), fy = gy - Math.sin(sat(f.k) * Math.PI) * 17, fx = t.air ? s * 20 : (f.x - t.x) / K, hx = s * 15, hy = -v.lift - 4, dx = fx - hx, dy = fy - 7 - hy, d = Math.min(52, Math.hypot(dx, dy)), h = Math.sqrt(Math.max(0, 27 * 27 - (d * d) / 4)), kx = (hx + fx) / 2 + s * h * 1.05 * (Math.abs(dy) / (d || 1)), ky = (hy + fy - 7) / 2 - h * 0.35;
      const metal = mix('#6b7390', B.amb, B.ambK), dark = mix(metal, INK, 0.7); c.lineCap = 'round'; c.lineJoin = 'round'; for (const [w, k] of [[10, dark], [6.4, metal]]) { c.strokeStyle = k; c.lineWidth = w; c.beginPath(); c.moveTo(hx, hy); c.lineTo(kx, ky); c.lineTo(fx, fy - 7); c.stroke(); }
      c.fillStyle = mix('#e0ab45', B.amb, B.ambK); c.strokeStyle = dark; c.lineWidth = 1.5; c.beginPath(); c.arc(kx, ky, 4.6, 0, TAU); c.fill(); c.stroke(); const fd = walking ? dir : s; c.fillStyle = mix(col, INK, 0.2); c.beginPath(); c.moveTo(fx - fd * 7, fy + 2); c.lineTo(fx - fd * 7, fy - 9); c.lineTo(fx + fd * 4, fy - 9); c.quadraticCurveTo(fx + fd * 15, fy - 7, fx + fd * 15, fy + 2); c.closePath(); c.fill(); c.stroke();
    });
  }
  _chute(c, col) { c.strokeStyle = '#4a4058'; c.lineWidth = 1.6; c.beginPath(); for (const x of [-54, -18, 18, 54]) { c.moveTo(x, -168); c.lineTo(x * 0.35, -88); } c.stroke(); for (let i = 0; i < 3; i++) { c.fillStyle = i % 2 ? '#fff3dc' : col; const a = -56 + i * 37.3; c.beginPath(); c.moveTo(a, -166); c.quadraticCurveTo((a + 18.6) * 0.75, -238, 0, -224); c.quadraticCurveTo((a + 18.6) * 1.05, -224, a + 37.3, -166); c.quadraticCurveTo(a + 18.6, -178, a, -166); c.fill(); } }
  _ruin(c, v, col) { const x = v.rx, y = this.topAt(x, v.ry) + 4; c.save(); c.translate(x, y); const st = mix('#cfc3b0', this.B.amb, this.B.ambK + 0.1), D = mix(st, INK, 0.6); c.strokeStyle = D; c.lineWidth = 1.5; for (const [a, b, w, h, r] of [[-22, 0, 22, 13, 0.1], [4, 0, 24, 15, -0.12], [-12, -12, 22, 12, 0.24], [9, -13, 14, 10, 0.5]]) { c.save(); c.translate(a, b); c.rotate(r); c.fillStyle = st; c.fillRect(-w / 2, -h, w, h); c.fillStyle = rgba(INK, 0.24); c.fillRect(w * 0.1, -h, w * 0.4, h); c.strokeRect(-w / 2, -h, w, h); c.restore(); } c.rotate(0.35); Art.flag(c, -4, -26, col, this.ft, (this.wind || 0) * 0.4); c.restore(); }
  _drawOverTower(c, t) { if (!t.alive || !(t.shield > 0)) return; const v = this._v(t.id), K = v.k || 1, y = t.y - (46 + v.lift) * K, k = 0.5 + 0.5 * v.sh, R = SHIELD_R * K * (1 + Math.sin(this.t * 5) * 0.012); const g = c.createRadialGradient(t.x - 20, y - 30, 10, t.x, y, R); g.addColorStop(0, 'rgba(180,240,255,.04)'); g.addColorStop(0.75, `rgba(90,200,240,${0.12 + 0.2 * v.sh})`); g.addColorStop(1, `rgba(150,235,255,${0.32 + 0.35 * v.sh})`); c.fillStyle = g; c.beginPath(); c.arc(t.x, y, R, 0, TAU); c.fill(); c.strokeStyle = `rgba(214,250,255,${k})`; c.lineWidth = 2.6 + v.sh * 3; c.stroke(); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(t.x, y, R - 9, 3.7, 4.35); c.stroke(); }

  /* ------------------------------------------------ Geschosse ------ */
  _drawAim(c, S, ui) {
    for (const id of ui.meIds) {
      const t = S.towers.find(q => q.id === id), a = ui.aim?.[id]; if (!t || !t.alive || !a || S.phase !== 'battle') continue;
      const g = this.ghosts.get(id); if (g && g.length > 3) { c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 2 / this.cam.s ** 0.5; c.setLineDash([3, 11]); c.beginPath(); for (const p of g) c.lineTo(p[0], p[1]); c.stroke(); c.setLineDash([]); }
      const an = rad(a.ang), cx = Math.cos(an), cy = -Math.sin(an), lauf = BARREL * WUCHS[t.gr || 0][0], v = ((this.vm * Math.max(8, a.pow)) / 100) * ({ feder: 0.72, schaf: 0.5, dynamit: 0.16 }[a.weapon] || 1), mx = t.x + cx * lauf, my = this.rohr(t) + cy * lauf, full = t.scope, max = full ? 9 : 0.62, col = COLORS[this.roster.get(id)?.color ?? 0].c, u = 1 / this.cam.s; if (this.welt && a.haken != null && !t.seil && !a.held) this._drawHalt(c, t, a.haken);
      if (a.weapon === 'lanze') { c.strokeStyle = 'rgba(190,255,248,.8)'; c.lineWidth = 2 * u; c.setLineDash([10 * u, 8 * u]); const L = full ? this.W : 420; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + cx * L, my + cy * L); c.stroke(); c.setLineDash([]); continue; }
      let n = 0, last = null; tracePath(mx, my, cx * v, cy * v, this.wind || 0, 0.02, max, (x, y, tt) => {
        last = [x, y]; if (x > 0 && x < this.W && this.terrain.fest(x, y)) return true; if (n++ % 4 === 0) { const k = 1 - (tt / max) * (full ? 0.5 : 0.85), r = (2.1 * k + 0.9) * u; c.fillStyle = 'rgba(30,16,40,.45)'; c.beginPath(); c.arc(x, y + 0.8 * u, r + 0.8 * u, 0, TAU); c.fill(); c.fillStyle = '#fff8e6'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } return false;
      }, this.g);
      if (full && last) { c.strokeStyle = '#fff8e6'; c.lineWidth = 2 * u; c.beginPath(); c.arc(last[0], last[1], 9 * u, 0, TAU); c.moveTo(last[0] - 14 * u, last[1]); c.lineTo(last[0] + 14 * u, last[1]); c.moveTo(last[0], last[1] - 14 * u); c.lineTo(last[0], last[1] + 14 * u); c.stroke(); }
      if (a.held) this._gauge(c, mx, my, cx, cy, a, u);
    }
  }
  /* Druckkegel an der Mündung: wächst, solange Feuer gehalten wird. Der helle Strich zeigt die Kraft vom letzten Schuss. */
  _gauge(c, x, y, cx, cy, a, u) {
    const N = 13, L = 150 * u, at = i => 10 * u + (L * i) / (N - 1), R = i => (3.2 + i * 0.72) * u, n = Math.max(1, Math.round(a.c * N)), full = a.c >= 1, shake = full && !this.reduced ? Math.sin(this.t * 60) * 1.2 * u : 0; x -= cy * shake; y += cx * shake;
    c.fillStyle = 'rgba(30,16,40,.34)'; c.beginPath(); const e = L + 16 * u, p = 6.5 * u, q = 16 * u; c.moveTo(x - cy * p, y + cx * p); c.lineTo(x + cx * e - cy * q, y + cy * e + cx * q); c.lineTo(x + cx * e + cy * q, y + cy * e - cx * q); c.lineTo(x + cy * p, y - cx * p); c.fill();
    c.fillStyle = INK; for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x + cx * at(i), y + cy * at(i), R(i) + 2 * u, 0, TAU); c.fill(); }
    for (let i = 0; i < n; i++) { c.fillStyle = i / (N - 1) < 0.5 ? mix('#fff3dc', '#f4b41f', (i / (N - 1)) * 2) : mix('#f4b41f', '#e2412f', (i / (N - 1)) * 2 - 1); c.beginPath(); c.arc(x + cx * at(i), y + cy * at(i), R(i), 0, TAU); c.fill(); }
    const m = 10 * u + L * a.mark, w = 15 * u; c.lineCap = 'round'; for (const [col, lw] of [[INK, 6], ['#fff3dc', 2.6]]) { c.strokeStyle = col; c.lineWidth = lw * u; c.beginPath(); c.moveTo(x + cx * m - cy * w, y + cy * m + cx * w); c.lineTo(x + cx * m + cy * w, y + cy * m - cx * w); c.stroke(); }
  }
  _drawShots(c, S, dt) {
    const live = new Set(), big = clamp(0.62 / this.cam.s, 1.05, this.welt ? 3.4 : 1.7);
    for (const s of S.shots) {
      live.add(s.id); let T = this.trails.get(s.id); if (!T) this.trails.set(s.id, (T = { o: s.o, k: s.k, pts: [], acc: 0, rot: 0 })); const px = T.x ?? s.x, py = T.y ?? s.y; T.x = s.x; T.y = s.y;
      if (s.k === 'flamme') { this._flame(c, s); continue; }
      T.pts.push([s.x, s.y]); if (T.pts.length > 400) T.pts.shift(); const v = Math.hypot(s.x - px, s.y - py); T.acc += v; T.alter = (T.alter || 0) + dt; const buried = s.k === 'maulwurf' && s.y > this.terrain.boden(clamp(s.x, 0, this.W), s.y) + 6;
      const hot = s.k === 'nase' || s.k === 'sonne' || s.k === 'luftpost' || s.k === 'meteor', gap = hot ? 11 : 24; while (T.acc > gap && v > 0) { T.acc -= gap; const u = Math.random(); if (buried) this._p({ k: 'puff', x: s.x + rand(-10, 10), y: this.terrain.boden(clamp(s.x, 0, this.W), s.y), vx: rand(-30, 30), vy: rand(-70, -20), r0: 4, r1: 16, life: 0.6, cols: [this.B.soil[0]], a: 0.7, drag: 2 }); else this._p({ k: 'puff', x: lerp(px, s.x, u), y: lerp(py, s.y, u), vx: rand(-8, 8), vy: rand(-8, 8), r0: hot ? 7 : 3.5, r1: hot ? rand(12, 20) : 9, life: hot ? 0.9 : 0.5, cols: hot ? (s.k === 'luftpost' ? ['#ff8a7a', '#f05a5a', '#b83a4a'] : FIRE) : ['#ffffff', '#e4dde2'], a: hot ? 0.9 : 0.5, drag: 1 }); }
      if (buried) continue;
      if (s.k === 'sonne' || s.k === 'strudel') { c.globalCompositeOperation = 'lighter'; const q = s.k === 'sonne' ? 210 : 110; c.globalAlpha = 0.8; c.drawImage(Art.glow(s.k === 'sonne' ? '#ffb02e' : '#8f4af0'), s.x - q / 2, s.y - q / 2, q, q); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
      c.save(); c.translate(s.x, s.y); c.scale(big, big); if (['nase', 'maulwurf', 'luftpost'].includes(s.k)) c.rotate(Math.atan2(s.vy, s.vx)); else if (s.k === 'schaf') c.scale(s.vx < 0 ? -1 : 1, 1); else if (s.k !== 'beben' && s.k !== 'wall') { T.rot += (s.vx * dt) / (s.k === 'fass' ? 10 : 34); c.rotate(T.rot); } if (s.k === 'drilling') c.scale(0.62, 0.62); if (s.k === 'sonne') c.scale(1.5, 1.5); Art.thing(c, s.k === 'drilling' ? 'kugel' : s.k === 'regen' ? 'tropfen' : s.k, this.t); c.restore();
    }
    for (const [id, T] of this.trails) if (!live.has(id)) { if (this.meIds.includes(T.o) && T.k !== 'flamme' && T.k !== 'tropfen' && T.k !== 'paket' && T.pts.length > 6) this.ghosts.set(T.o, T.pts.filter((_, i) => i % 3 === 0)); this.trails.delete(id); }
  }
  _flame(c, s) { const k = 0.8 + 0.3 * Math.sin(this.t * 17 + s.id * 2), h = 34 * k; c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.4; c.drawImage(Art.glow('#ff7a2a'), s.x - 42, s.y - 56, 84, 84); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; const w = Math.sin(this.t * 11 + s.id) * 5 + (this.wind || 0) * 0.12; for (const [col, q] of [['#e8472b', 1], ['#ff9a2e', 0.7], ['#fff0a0', 0.38]]) { c.fillStyle = col; c.beginPath(); c.moveTo(s.x - 11 * q, s.y + 2); c.quadraticCurveTo(s.x - 13 * q, s.y - h * q * 0.5, s.x + w * q, s.y - h * q); c.quadraticCurveTo(s.x + 13 * q, s.y - h * q * 0.4, s.x + 11 * q, s.y + 2); c.fill(); } if (Math.random() < 0.05) this._p({ k: 'puff', x: s.x, y: s.y - 30, vx: 0, vy: -60, r0: 5, r1: 18, life: 1, cols: ['#5a4a5a'], a: 0.4, drag: 0.6 }); }
  _drawHole(c, h) { const k = Math.min(1, h.t * 2) * (h.t > 2.7 ? Math.max(0, 1 - (h.t - 2.7) * 3) : 1), R = (70 + h.t * 20) * k; c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.8; c.drawImage(Art.glow('#7a3cf0'), h.x - R * 2.6, h.y - R * 2.6, R * 5.2, R * 5.2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.save(); c.translate(h.x, h.y); for (let i = 0; i < 5; i++) { c.save(); c.rotate(this.ft * (6 - i) + i); c.strokeStyle = ['#ffffff', '#e0b8ff', '#b06cf0', '#7a3cf0', '#4a1fa8'][i]; c.globalAlpha = 0.85 - i * 0.12; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, R * (0.5 + i * 0.17), 0, 1.9); c.stroke(); c.beginPath(); c.arc(0, 0, R * (0.5 + i * 0.17), 3.1, 5); c.stroke(); c.restore(); } c.globalAlpha = 1; c.fillStyle = '#0b0418'; c.beginPath(); c.arc(0, 0, R * 0.46, 0, TAU); c.fill(); c.restore(); }
  _drawPlanes(c) { for (const p of this.planes) { const x = p.x + p.dir * (p.t - 2.1) * 520, y = p.y + Math.sin(p.t * 3) * 6; c.save(); c.translate(x, y); c.scale(p.dir * 4.2, 4.2); Art.thing(c, 'luftpost'); c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(15, 0, 1.4, 9 * Math.abs(Math.sin(this.t * 40)) + 2, 0, 0, TAU); c.fill(); c.restore(); } }
  _drawCrates(c, S) { for (const k of S.crates) { c.save(); c.translate(k.x, k.y); const pilz = k.art; if (k.air) { c.rotate(Math.sin(this.ft * 2 + k.id) * 0.12); c.strokeStyle = '#4a4058'; c.lineWidth = 1.4; c.beginPath(); for (const x of [-30, -10, 10, 30]) { c.moveTo(x, -66); c.lineTo(x * 0.4, -26); } c.stroke(); for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#fff3dc' : '#e2412f'; const a = -32 + i * 16; c.beginPath(); c.moveTo(a, -64); c.quadraticCurveTo((a + 8) * 0.9, -104, 0, -98); c.quadraticCurveTo((a + 8) * 1.1, -100, a + 16, -64); c.fill(); } } const b = Math.sin(this.t * 4) * 0.5 + 0.5; c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.2 + 0.25 * b; c.drawImage(Art.glow(pilz ? (pilz === 1 ? '#ff6a5a' : '#6ab8ff') : '#ffd34d'), -44, -58, 88, 88); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; if (pilz) { Art.pilz(c, pilz, this.ft + k.id); c.restore(); continue; } const p = Art.get('cratepath', () => new Path2D('M-15 -28 L15 -28 L15 0 L-15 0 Z')); Art.solid(c, p, '#d39a4d', { x0: -15, x1: 15, y0: -28, y1: 0 }); c.strokeStyle = '#7a4a2a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-14, -20); c.lineTo(14, -20); c.moveTo(-14, -8); c.lineTo(14, -8); c.stroke(); c.fillStyle = '#e2412f'; c.fillRect(-4, -28, 8, 28); c.fillStyle = '#fff3dc'; c.beginPath(); c.arc(0, -14, 5.5, 0, TAU); c.fill(); c.restore(); } }

  /* ------------------------------------------------ Effekte -------- */
  _stepFx(dt, S) {
    for (const q of this.quakes) { q.r += 640 * dt; q.a = Math.max(0, 1 - q.r / 640); for (const s of [-1, 1]) if (Math.random() < 0.7) { const x = q.x + s * q.r; if (x > 0 && x < this.W) this._p({ k: 'puff', x, y: this.topAt(x, q.y) - 4, vx: rand(-20, 20), vy: rand(-120, -40), r0: 6, r1: rand(16, 32), life: 0.7, cols: [this.B.soil[0]], a: 0.6, drag: 2 }); } }
    if (this.quakes.length) { this.quakes = this.quakes.filter(q => q.a > 0); this.paths = null; }
    for (const b of this.beams) b.t += dt; this.beams = this.beams.filter(b => b.t < 0.6); for (const p of this.planes) p.t += dt; this.planes = this.planes.filter(p => p.t < 7);
    for (const [id, h] of this.holes) { h.t += dt; if (h.t > 3.05) this.holes.delete(id); else for (let i = 0; i < 2; i++) { const a = rand(TAU), d = rand(140, 330); this._p({ k: 'suck', x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d, hx: h.x, hy: h.y, life: 0.6, s: rand(2, 5), c: pick([this.B.soil[0], '#d8a6ff', this.B.turf]) }); } }
    for (const t of this.trees) if (t.alive) { t.sv += -t.sway * 60 * dt; t.sv *= 1 - 3.2 * dt; t.sway += t.sv * dt; }
    if (this.party >= 0 && this.focus) { this.partyT += dt; const alle = this.sieger ? S.towers.filter(t => this.roster.get(t.id)?.team === this.sieger) : S.towers.filter(t => t.id === this.party), w = pick(alle); if (w && Math.random() < 0.6) for (let i = 0; i < 3; i++) this._p({ k: 'conf', x: w.x + rand(-160, 160), y: w.y - 330, vx: rand(-60, 60), vy: rand(20, 120), s: rand(4, 8), life: 3, rot: rand(6), vr: rand(-8, 8), c: pick(COLORS).c }); }
    const T = this.terrain, W = this.wind || 0, a = this.parts; let n = 0;
    for (let i = 0; i < a.length; i++) {
      const p = a[i]; if (p.delay > 0) { p.delay -= dt; a[n++] = p; continue; } p.t += dt; if (p.t >= p.life) continue;
      if (p.k === 'suck') { const u = p.t / p.life; p.x = lerp(p.x, p.hx, u * 0.25); p.y = lerp(p.y, p.hy, u * 0.25); }
      else if (p.vx !== undefined) {
        const heavy = p.k === 'clod' || p.k === 'relic' || p.k === 'tree' || p.k === 'spark' || p.k === 'drop'; p.vy += (heavy ? (p.k === 'spark' ? 320 : 760) : p.g || 0) * dt; if (p.up) p.vy -= p.up * dt; if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; } if (p.k === 'puff' || p.k === 'conf' || p.k === 'flake') p.vx += W * 0.9 * dt; if (p.k === 'conf') { p.vy = Math.min(p.vy + 90 * dt, 110); p.x += Math.sin(p.t * 6 + p.v) * 30 * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt; if (p.vr) p.rot += p.vr * dt;
        if ((p.k === 'clod' || p.k === 'relic' || p.k === 'tree') && p.vy > 0 && p.x > 0 && p.x < this.W) { const g = T.boden(p.x, p.y - 14); if (p.y > g) { if (p.vy > 130) { p.vy *= -0.3; p.vx *= 0.5; p.vr *= 0.4; p.y = g; } else { p.y = g; p.vx = p.vy = p.vr = 0; p.life = Math.min(p.life, p.t + 0.7); } } if (p.y > this.water && !p.wet) { p.wet = 1; if (Math.random() < 0.4) this._p({ k: 'ring', x: p.x, y: this.water, r0: 2, r1: 26, life: 0.5, c: this.B.foam, w: 2, flat: true }); p.life = Math.min(p.life, p.t + 0.3); } }
      }
      a[n++] = p;
    }
    a.length = n; this.flash = Math.max(0, this.flash - dt * 2.2); this.hurt = Math.max(0, this.hurt - dt * 1.6);
  }
  _drawFx(c, front) {
    if (front) for (const b of this.beams) { const k = 1 - b.t / 0.6; c.globalCompositeOperation = 'lighter'; for (const [w, col, a] of [[70, '#18b8c8', 0.25], [30, '#5af0e8', 0.5], [11, '#ffffff', 1]]) { c.strokeStyle = rgba(col, a * k); c.lineWidth = w * k; c.lineCap = 'round'; c.beginPath(); c.moveTo(b.x0, b.y0); c.lineTo(b.x1, b.y1); c.stroke(); } c.globalCompositeOperation = 'source-over'; }
    for (const p of this.parts) {
      if (p.delay > 0) continue; const isF = p.k === 'glow' || p.k === 'spark' || p.k === 'ring' || p.k === 'text' || p.k === 'star' || p.k === 'conf' || p.k === 'drop' || p.k === 'portal' || p.k === 'disc' || p.k === 'flare' || p.k === 'boe' || p.vorn === true; if (isF !== front) continue; const u = p.t / p.life;
      switch (p.k) {
        case 'puff': { const r = lerp(p.r0, p.r1, easeOut(u)), col = p.cols[Math.min(p.cols.length - 1, (u * p.cols.length) | 0)], a = (p.a ?? 1) * (u > 0.6 ? (1 - u) / 0.4 : 1), s = r * 2.6 * (p.cols === FIRE && u > 0.7 ? 1 - (u - 0.7) * 0.9 : 1); c.globalAlpha = a; c.save(); c.translate(p.x, p.y); if (p.rot) c.rotate(Math.sin(p.rot) * 0.4); c.drawImage(Art.puff(col, p.v), -s / 2, -s / 2, s, s); c.restore(); c.globalAlpha = 1; break; }
        case 'glow': c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - u) * 0.9; c.drawImage(Art.glow(p.c), p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; break;
        case 'disc': c.fillStyle = p.c; c.globalAlpha = 1 - u * u; c.beginPath(); c.arc(p.x, p.y, p.r * (0.55 + 0.45 * easeOut(u)), 0, TAU); c.fill(); c.globalAlpha = 1; break;
        case 'spark': c.strokeStyle = p.c; c.globalAlpha = 1 - u; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); c.stroke(); c.globalAlpha = 1; break;
        case 'boe': { const l = p.vx * 0.13; c.strokeStyle = '#ffffff'; c.globalAlpha = Math.sin(u * Math.PI) * 0.6; c.lineWidth = 2.2 / this.cam.s ** 0.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x - l, p.y); c.quadraticCurveTo(p.x - l * 0.5, p.y - 7, p.x, p.y); c.stroke(); c.globalAlpha = 1; break; }
        case 'ring': c.strokeStyle = p.c; c.globalAlpha = (1 - u) * 0.85; c.lineWidth = p.w * (1 - u) + 0.6; c.beginPath(); { const r = lerp(p.r0, p.r1, easeOut(u)); c.ellipse(p.x, p.y, r, p.flat ? r * 0.22 : r, 0, 0, TAU); } c.stroke(); c.globalAlpha = 1; break;
        case 'clod': c.save(); c.translate(p.x, p.y - p.s * 0.4); c.rotate(p.rot); c.globalAlpha = u > 0.8 ? (1 - u) * 5 : 1; c.fillStyle = p.c; c.beginPath(); if (p.sq) c.rect(-p.s / 2, -p.s * 0.38, p.s, p.s * 0.76); else { c.moveTo(-p.s * 0.6, -p.s * 0.2); c.lineTo(-p.s * 0.1, -p.s * 0.6); c.lineTo(p.s * 0.6, -p.s * 0.25); c.lineTo(p.s * 0.45, p.s * 0.45); c.lineTo(-p.s * 0.4, p.s * 0.5); } c.fill(); c.fillStyle = 'rgba(30,10,40,.28)'; c.fillRect(-p.s * 0.1, 0, p.s * 0.6, p.s * 0.4); c.globalAlpha = 1; c.restore(); break;
        case 'relic': c.globalAlpha = u > 0.8 ? (1 - u) * 5 : 1; this._relic(c, p.type, p.x, p.y - 14, 15, p.rot * 1.0, 0); c.globalAlpha = 1; break;
        case 'tree': c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.globalAlpha = u > 0.75 ? (1 - u) * 4 : 1; c.drawImage(Art.tree(p.tree.kind, p.tree.v, this.biome), -75 * p.s, -110 * p.s, 150 * p.s, 190 * p.s); c.globalAlpha = 1; c.restore(); break;
        case 'suck': c.fillStyle = p.c; c.globalAlpha = 1 - u * 0.5; c.beginPath(); c.arc(p.x, p.y, p.s * (1 - u * 0.6), 0, TAU); c.fill(); c.globalAlpha = 1; break;
        case 'drop': c.fillStyle = p.c; c.globalAlpha = 1 - u; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); c.globalAlpha = 1; break;
        case 'star': c.save(); c.translate(p.x, p.y); c.rotate(p.t * 4); c.globalAlpha = 1 - u; c.fillStyle = p.c; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? p.s * 0.35 : p.s; c.lineTo(Math.cos((i * TAU) / 8) * r, Math.sin((i * TAU) / 8) * r); } c.fill(); c.restore(); break;
        case 'flake': c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.globalAlpha = 1 - u; c.fillStyle = '#e8f8ff'; c.beginPath(); c.moveTo(0, -p.s); c.lineTo(p.s * 0.45, 0); c.lineTo(0, p.s); c.lineTo(-p.s * 0.45, 0); c.fill(); c.restore(); break;
        case 'conf': c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.t * 9 + p.v)); c.fillStyle = p.c; c.globalAlpha = u > 0.8 ? (1 - u) * 5 : 1; c.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66); c.restore(); break;
        case 'portal': c.save(); c.translate(p.x, p.y); { const k = Math.sin(Math.min(1, u * 1.1) * Math.PI); c.scale(k, 1); c.lineWidth = 9; c.strokeStyle = '#ff8a2e'; c.beginPath(); c.ellipse(0, 0, 46, 74, 0, 0, TAU); c.stroke(); c.lineWidth = 4; c.strokeStyle = '#ffe2a0'; c.stroke(); c.globalAlpha = 0.6; c.fillStyle = '#2a1746'; c.fill(); } c.restore(); break;
        case 'flare': c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - u) * (0.7 + 0.3 * Math.sin(this.t * 30)); c.drawImage(Art.glow('#ff4a4a'), p.x - 90, p.y - 90, 180, 180); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; if (Math.random() < 0.5) this._p({ k: 'puff', x: p.x, y: p.y, vx: rand(-10, 10), vy: rand(-130, -80), r0: 5, r1: 20, life: 1.2, cols: ['#ff9a8a', '#f05a5a', '#b04a5a'], a: 0.7, drag: 0.8 }); break;
        case 'text': { const s = p.size / Math.max(this.cam.s, 0.42) ** 0.62, k = u < 0.16 ? easeBack(u / 0.16) : 1; c.save(); c.translate(p.x, p.y); c.scale(k, k); c.globalAlpha = u > 0.65 ? (1 - u) / 0.35 : 1; c.font = `800 ${s}px ${FONT}`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = s * 0.24; c.strokeStyle = INK; c.strokeText(p.s, 0, 0); c.fillStyle = p.c; c.fillText(p.s, 0, 0); c.restore(); c.globalAlpha = 1; p.vy *= 0.97; break; }
        default: this._drawMehr(c, p, u);
      }
    }
  }
  _drawWeather(c, dt) {
    const kind = this.B.weather, W = this.wind || 0, vw = this.vw, vh = this.vh, t = this.ft;
    for (const p of this.weather) {
      if (kind === 'schnee') { p.y += dt * 0.09 * p.z; p.x += dt * (W * 0.0028 * p.z + Math.sin(t + p.p) * 0.008); c.fillStyle = '#ffffff'; c.globalAlpha = 0.5 + 0.5 * p.z; c.beginPath(); c.arc(p.x * vw, p.y * vh, 1 + p.z * 1.7, 0, TAU); c.fill(); }
      else if (kind === 'laub') { p.y += dt * 0.055 * p.z; p.x += dt * (W * 0.0035 + 0.01) * p.z; c.save(); c.translate(p.x * vw + Math.sin(t * 1.5 + p.p) * 16, p.y * vh); c.rotate(t * 1.4 + p.p); c.scale(1, Math.cos(t * 2.4 + p.p)); c.fillStyle = this.B.leaf[p.c]; c.beginPath(); c.ellipse(0, 0, 5.5 * p.z, 2.8 * p.z, 0, 0, TAU); c.fill(); c.restore(); }
      else if (kind === 'pollen') { p.y += dt * 0.012 * Math.sin(t * 0.7 + p.p); p.x += dt * (W * 0.0018 + 0.006) * p.z; c.fillStyle = '#fffbe0'; c.globalAlpha = 0.35 + 0.35 * Math.sin(t + p.p); c.beginPath(); c.arc(p.x * vw, p.y * vh, 1.2 + p.z, 0, TAU); c.fill(); }
      else if (kind === 'gluehwurm') { const x = (p.x + Math.sin(t * 0.3 + p.p) * 0.03) * vw, y = (0.45 + p.y * 0.42 + Math.sin(t * 0.5 + p.p * 2) * 0.02) * vh, a = Math.max(0, Math.sin(t * 1.4 + p.p * 3)); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a * 0.9; c.drawImage(Art.glow('#e8ff8a'), x - 9 * p.z, y - 9 * p.z, 18 * p.z, 18 * p.z); c.globalCompositeOperation = 'source-over'; }
      else if (kind === 'sand') { p.x += dt * (W * 0.008 + (W < 0 ? -0.05 : 0.05)) * p.z; c.strokeStyle = '#fff0c4'; c.globalAlpha = 0.3 * p.z; c.lineWidth = 1.4; const x = p.x * vw, y = p.y * vh + Math.sin(t + p.p) * 6, l = 10 + Math.abs(W) * 0.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x - (W < 0 ? -l : l), y); c.stroke(); }
      else { p.y -= dt * 0.05 * p.z; p.x += dt * (W * 0.002 + Math.sin(t + p.p) * 0.012); const hot = p.c === 0; c.fillStyle = hot ? '#ffb04a' : '#8f8494'; c.globalAlpha = hot ? 0.5 + 0.5 * Math.sin(t * 5 + p.p) : 0.5; c.beginPath(); c.arc(p.x * vw, p.y * vh, 0.8 + p.z * 1.4, 0, TAU); c.fill(); }
      if (p.y > 1.03) p.y = -0.03; if (p.y < -0.04) p.y = 1.02; if (p.x > 1.03) p.x = -0.03; if (p.x < -0.04) p.x = 1.02; c.globalAlpha = 1;
    }
  }
  /* Namen, Lebensbalken, Sprechblasen in Bildschirmgröße */
  _drawLabels(c, S, ui) {
    if (ui.plain) return; this.pfeile = []; if (this.welt) this._pfeilwahl(S, ui.meIds); const s = this.cam.s * this.gross; c.textAlign = 'center'; c.lineJoin = 'round';
    for (const t of S.towers) {
      const geist = !t.alive; if (geist && t.bau > 0) this._bauSchild(c, t); if (geist && !t.geist) continue; if (this.sicht && !this._sieht(t.x, t.y - 46)) continue; const v = this._v(t.id), R = this.roster.get(t.id); if (!R) continue; const mine = ui.meIds.includes(t.id), [x, y0] = this.toScreen(t.x, t.y), hut = !geist && (this.krone === t.id || this.narr === t.id), top = y0 - (geist ? 92 : ([104, 152, 142, 132, 108, 108][R.design] + 16 + v.lift + (hut ? HUTHOCH[R.design] : geist ? 0 : KOSTHOCH[R.fig] || 0)) * (v.k || 1)) * s, w = clamp(66 * s, 40, 78), h = clamp(9 * s, 5, 9), y = Math.max(top - h, 34);
      if (geist && (x < 4 || x > this.vw - 4)) continue;
      if (this.welt && !mine && this._randpfeil(c, t, R)) continue;
      if (x < 4 || x > this.vw - 4) { const e = x < 4; c.fillStyle = COLORS[R.color].c; c.strokeStyle = INK; c.lineWidth = 2; const ey = clamp(y0 - 40, 90, this.vh - 150), ex = e ? 8 : this.vw - 8, d = e ? 1 : -1; c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex + d * 14, ey - 10); c.lineTo(ex + d * 14, ey + 10); c.closePath(); c.fill(); c.stroke(); continue; }
      if (!geist) { c.fillStyle = R.team ? TEAMS[R.team].c : rgba(INK, 0.82); c.beginPath(); c.roundRect(x - w / 2 - 2, y - 2, w + 4, h + 4, (h + 4) / 2); c.fill(); const k = sat(v.hp / t.maxHp), k2 = sat(t.hp / t.maxHp); c.fillStyle = '#fff1d6'; c.beginPath(); c.roundRect(x - w / 2, y, Math.max(h, w * k), h, h / 2); c.fill(); c.fillStyle = k2 > 0.34 ? COLORS[R.color].c : Math.sin(this.t * 10) > 0 ? '#ff5a43' : '#ffb03a'; c.beginPath(); c.roundRect(x - w / 2, y, Math.max(h, w * k2), h, h / 2); c.fill();
      c.fillStyle = rgba(INK, 0.55); const kerbe = t.maxHp > 700 ? 300 : 100; for (let q = kerbe; q < t.maxHp; q += kerbe) c.fillRect(x - w / 2 + (w * q) / t.maxHp - 0.6, y, 1.2, h); }   // Kerbe je 100 Lebenspunkte
      const fs = clamp(15 * s + 5, 11, 15); c.font = `${mine ? 800 : 700} ${fs}px ${FONT}`; c.lineWidth = 3.4; c.strokeStyle = rgba(INK, 0.75); c.strokeText(R.name, x, y - 6); c.fillStyle = mine ? '#ffe9a8' : R.team ? mix(TEAMS[R.team].c, '#ffffff', 0.62) : '#ffffff'; c.fillText(R.name, x, y - 6);
      if (R.team) { c.save(); c.translate(x - c.measureText(R.name).width / 2 - fs * 0.85, y - 6 - fs * 0.33); Art.teamMarke(c, ui.art, R.team, fs * 0.6); c.restore(); }
      if (mine) { const b = Math.sin(this.t * 4) * 2.5, yy = y - 11 - fs; c.fillStyle = COLORS[R.color].c; c.strokeStyle = '#fff6e0'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(x - 7, yy - 9 + b); c.lineTo(x + 7, yy - 9 + b); c.lineTo(x, yy + b); c.closePath(); c.fill(); c.stroke(); }
      if (v.sayT > 0) { const a = Math.min(1, v.sayT * 4, ((v.sayD || 2.4) - v.sayT) * 8), f = clamp(16 * s + 6, 13, 18); c.font = `800 ${f}px ${FONT}`; const tw = c.measureText(v.say).width + 20, bx = clamp(x, tw / 2 + 6, this.vw - tw / 2 - 6), by = Math.max(54, y - fs - 34); c.save(); c.translate(bx, by); c.scale(a, a); c.fillStyle = '#fffaf0'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.roundRect(-tw / 2, -f, tw, f * 1.75, 9); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-6, f * 0.74); c.lineTo(clamp(x - bx, -tw / 3, tw / 3), f * 1.35); c.lineTo(7, f * 0.74); c.fill(); c.fillStyle = INK; c.fillText(v.say, 0, f * 0.24); c.restore(); }
    }
    for (const q of S.shots) if (q.k !== 'flamme') { const [x, y] = this.toScreen(q.x, q.y); if (y < -4 && x > -30 && x < this.vw + 30) { const k = clamp(1 + y / 900, 0.45, 1), xx = clamp(x, 14, this.vw - 14), R = this.roster.get(q.o), yy = 60; c.fillStyle = R ? COLORS[R.color].c : '#fff'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(xx, yy - 11 * k); c.lineTo(xx + 9 * k, yy + 6 * k); c.lineTo(xx - 9 * k, yy + 6 * k); c.closePath(); c.fill(); c.stroke(); } }
    if (ui.dragging) for (const id of ui.meIds) {   // Winkel neben dem Turm, beim Laden die Kraft an der Spitze des Kegels
      const t = S.towers.find(q => q.id === id), a = ui.aim?.[id]; if (!t || !t.alive || !a) continue; const w = rad(a.ang), right = Math.cos(w) > 0, [x, y] = this.toScreen(t.x, this.rohr(t)), r = a.held ? BARREL * this.cam.s + 196 : 0, side = right ? (x < 110 ? 1 : -1) : x > this.vw - 110 ? -1 : 1;
      const malen = (s1, tx, ty, f, col) => { c.font = `800 ${f}px ${FONT}`; c.lineWidth = 6; c.strokeStyle = INK; c.strokeText(s1, tx, ty + f * 0.32); c.fillStyle = col; c.fillText(s1, tx, ty + f * 0.32); };
      if (!a.held || a.show > performance.now()) malen(`${Math.round(right ? a.ang : 180 - a.ang)}°`, x + side * 74, y, 21, '#ffe9a8');
      if (a.held) malen(String(Math.round(a.c * 100)), clamp(x + Math.cos(w) * r, 40, this.vw - 40), clamp(y - Math.sin(w) * r, 74, this.vh - 150), 30, a.c >= 1 ? '#ff8f6b' : '#ffe9a8');
    }
  }
  _drawScreen(c) {
    if (this.hurt > 0) { const g = this.c.createRadialGradient(this.vw / 2, this.vh / 2, Math.min(this.vw, this.vh) * 0.35, this.vw / 2, this.vh / 2, Math.max(this.vw, this.vh) * 0.62); g.addColorStop(0, 'rgba(226,40,40,0)'); g.addColorStop(1, `rgba(226,30,40,${0.55 * this.hurt})`); c.fillStyle = g; c.fillRect(0, 0, this.vw, this.vh); }
    if (this.flash > 0 && !this.reduced) { c.fillStyle = `rgba(255,250,230,${this.flash * 0.75})`; c.fillRect(0, 0, this.vw, this.vh); }
  }
}
