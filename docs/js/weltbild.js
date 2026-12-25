'use strict';
/* Zeichnet den Advanced Mode: Riesenwelten aus Kacheln, freie Kamera mit Zoom, Karte, Ninja-Seil und die neuen Waffen.
   Das Gelände wird je Zoomstufe in Kacheln vorgemalt; nach einem Treffer wird nur der betroffene Fleck neu gemalt. */

const KACHEL = 512, STUFEN = [0.25, 0.5, 1, 2], UEBER = 0.125, HOCHAUS = GRUND - HIMMEL;

Object.assign(View.prototype, {
  /* --- Rundenbeginn --------------------------------------------------- */
  _weltRunde(ev, packed) {
    const [, , seed, , style, W, n] = ev, T = (this.terrain = Welt.generate(seed, W, n, style)); this.s0 = T.s.map(s => s.slice());
    this.wob = [0, 1, 2].map(k => { const a = new Float32Array(T.n); for (let i = 0; i < T.n; i++) a[i] = [30, 92, 190][k] + (fbm1((i * STEP) / (90 + k * 60), (seed % 999) + k * 13, 3) - 0.5) * (36 + k * 42); return a; });
    this.jag = new Float32Array(T.n); for (let i = 0; i < T.n; i++) this.jag[i] = Math.abs(Math.sin(i * 0.23 + noise1(i * 0.04, 3) * 5)) * 5 + noise1(i * 0.15, 8) * 5;
    this.noise = this.c.createPattern(this._noiseTile(), 'repeat'); this._weltDekor(seed, T);
    this.falling = 0; this.kacheln = new Map(); this.stufe = -1; this.sofort = 3; this.frei ||= { z: 1 }; Object.assign(this.frei, { karte: false, blick: null });
    for (const s of Array.isArray(packed) ? packed : []) T.entpacke(s); for (const it of this.items) if (it.on && !T.fest(it.x, it.y)) it.on = false; this._killTrees(); this.parts.length = 0;
    const w = Math.ceil(W * UEBER), h = Math.ceil(HOCHAUS * UEBER); this.ueber = makeCanvas(w, h); this.uc = this.ueber.getContext('2d'); this._rueckwand(w, h); this._flicke(this.uc, UEBER, 0, HIMMEL, [0, HIMMEL, W, GRUND], 4);
    T.onChange = (x0, y0, x1, y1) => this._schmutz(x0 - 26, y0 - 26, x1 + 26, y1 + 26);
  },
  /* die Höhlenwand hinter allem: unscharf und dunkel, ändert sich nie */
  _rueckwand(w, h) {
    const k = (this.wand = makeCanvas(w, h)), c = k.getContext('2d'), B = this.B, T = this.terrain, S = this.seed % 5000, X = i => (i / T.n) * w, top = i => (T.h0[i] + 62 + (noise1(i / 60, S) - 0.5) * 70 - HIMMEL) * UEBER;
    const g = c.createLinearGradient(0, h * 0.35, 0, h); g.addColorStop(0, mix(B.soil[1], INK, 0.46)); g.addColorStop(1, mix(B.soil[3], INK, 0.66)); c.fillStyle = g; c.beginPath(); c.moveTo(0, h); for (let i = 0; i < T.n; i += 6) c.lineTo(X(i), top(i)); c.lineTo(w, h); c.fill();
    c.globalCompositeOperation = 'source-atop'; const rng = makeRng(this.seed ^ 0x55); for (let i = 0; i < w / 2.4; i++) { const x = rng() * w, y = h * (0.25 + rng() * 0.75), r = 3 + rng() * 15; c.globalAlpha = 0.05 + rng() * 0.08; c.fillStyle = rng() < 0.45 ? mix(B.soil[0], '#fff2dc', 0.2) : '#0d0614'; c.beginPath(); c.ellipse(x, y, r * 1.7, r * 0.7, rng() * 0.6 - 0.3, 0, TAU); c.fill(); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  },
  _weltDekor(seed, T) {
    const rng = makeRng(seed ^ 0x77), B = this.B; this.trees = []; this.items = []; this.flowers = []; this.itemAt = new Map();
    for (let x = 60; x < this.W - 60;) {
      const dicht = fbm1(x / 260, seed % 777, 2); x += 24 + rng() * (dicht > 0.5 ? 50 : 170); if (x > this.W - 60) break; const i = Math.round(x / STEP), s = T.s[i];
      for (let k = 0; k < s.length; k += 3) {
        const y = s[k], luft = k ? y - s[k - 2] : 999, offen = y < T.h0[i] + 40; if (!offen && rng() < 0.55) continue; if (T.spawns.some((q, j) => Math.abs(q - x) < 74 && Math.abs(T.spawnY[j] - y) < 90) || Math.abs(T.hang(x, y - 4)) > 1.1 || y > WATER - 14 || luft < (offen ? 230 : 110)) continue;
        const kind = offen ? B.trees[(rng() * B.trees.length) | 0] : 'pilz'; this.trees.push({ x, y, kind, v: (rng() * 6) | 0, s: offen ? (0.5 + rng() * 0.42) * (kind === 'busch' ? 1.05 : 1) : 0.35 + rng() * 0.5, sway: 0, sv: 0, ph: rng() * 6, flip: rng() < 0.5 ? -1 : 1, alive: true, char: 0, tief: !offen });
      }
    }
    for (let i = 0; i < this.W / 7; i++) {
      const x = 20 + rng() * (this.W - 40), y = T.h0[Math.round(x / STEP)] - 700 + rng() * 1500, r = rng(), type = r < 0.9 ? 'stein' : ['knochen', 'schaedel', 'ammonit', 'krug', 'stiefel', 'truhe', 'saurier'][(rng() * 7) | 0], q = type === 'stein' ? 5 + rng() * 15 : type === 'saurier' ? 34 : 15; if (y > 1060 || T.normale(x, y, q + 7)?.[2] !== 16) continue;
      this.items.push({ x, y, type, r: q, rot: rng() * 6, v: (rng() * 5) | 0, on: true });
    }
  },

  /* --- Gelände malen --------------------------------------------------- */
  /* Schollen benachbarter Spalten zu Umrissen verketten; wo sie sich teilen oder treffen, beginnt eine neue Kette */
  _ketten(S, i0, i1, st) {
    const fertig = []; let offen = []; const start = () => ({ i: [], a: [], b: [], g: [], n: 0, nach: [] }), dazu = (k, i, a, b, g) => { k.i.push(i); k.a.push(a); k.b.push(b); k.g.push(g); };
    for (let i = i0; i <= i1; i += st) {
      const s = S[i], neu = []; for (let k = 0; k < s.length; k += 3) neu.push({ a: s[k], b: s[k + 1], g: s[k + 2], von: [] }); for (const o of offen) { o.ea = o.a.at(-1); o.eb = o.b.at(-1); o.nach.length = 0; for (const n of neu) if (o.eb > n.a && o.ea < n.b) { n.von.push(o); o.nach.push(n); } }
      const weiter = [];
      for (const o of offen) { if (o.nach.length === 1 && o.nach[0].von.length === 1) continue; if (!o.nach.length) { if (o.eb - o.ea < 40) dazu(o, i, (o.ea + o.eb) / 2, (o.ea + o.eb) / 2, o.g.at(-1)); } else if (o.nach.length === 1) { const n = o.nach[0], j = n.von.indexOf(o); dazu(o, i, j ? (n.von[j - 1].eb + o.ea) / 2 : n.a, j < n.von.length - 1 ? (o.eb + n.von[j + 1].ea) / 2 : n.b, n.g); } fertig.push(o); }
      for (const n of neu) { const o = n.von[0]; if (n.von.length === 1 && o.nach.length === 1) { dazu(o, i, n.a, n.b, n.g); weiter.push(o); continue; } const k = start(); if (n.von.length === 1) { const j = o.nach.indexOf(n); dazu(k, i - st, j ? (o.nach[j - 1].b + n.a) / 2 : o.ea, j < o.nach.length - 1 ? (n.b + o.nach[j + 1].a) / 2 : o.eb, n.g); } else if (!n.von.length && i > i0 && n.b - n.a < 40) dazu(k, i - st, (n.a + n.b) / 2, (n.a + n.b) / 2, n.g); dazu(k, i, n.a, n.b, n.g); weiter.push(k); }
      offen = weiter;
    }
    return fertig.concat(offen).filter(k => k.i.length > 1);
  },
  _umriss(K, oben) { const p = new Path2D(); for (const k of K) { const n = k.i.length; for (let j = 0; j < n; j++) { const y = oben ? Math.min(k.b[j], oben(k, j)) : k.a[j]; if (j) p.lineTo(k.i[j] * STEP, y); else p.moveTo(k.i[j] * STEP, y); } for (let j = n - 1; j >= 0; j--) p.lineTo(k.i[j] * STEP, k.b[j]); p.closePath(); } return p; },
  /* Fleck r = [x0, y0, x1, y1] auf eine Leinwand malen, deren linke obere Ecke bei (X, Y) liegt und die f Pixel je Einheit hat */
  _flicke(c, f, X, Y, r, st) {
    const B = this.B, T = this.terrain, [x0, y0, x1, y1] = r; c.setTransform(f, 0, 0, f, -X * f, -Y * f); c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip(); c.clearRect(x0, y0, x1 - x0, y1 - y0);
    const i0 = Math.max(0, Math.floor((x0 - 40) / STEP / st) * st), i1 = Math.min(T.n - 1, Math.ceil((x1 + 40) / STEP / st) * st), K = this._ketten(T.s, i0, i1, st), fein = f >= 0.5, dick = B.weather === 'schnee' ? 1.7 : 1;
    c.fillStyle = B.soil[0]; c.fill(this._umriss(K)); c.globalCompositeOperation = 'source-atop'; const K0 = this._ketten(this.s0, i0, i1, st); for (let k = 0; k < 3; k++) { c.fillStyle = B.soil[k + 1]; c.fill(this._umriss(K0, (q, j) => q.a[j] + this.wob[k][Math.max(0, q.i[j])])); }
    c.fillStyle = this.noise; c.fillRect(x0, y0, x1 - x0, y1 - y0); if (fein) for (const it of this.items) if (it.on && it.x > x0 - 40 && it.x < x1 + 40 && it.y > y0 - 40 && it.y < y1 + 40) this._relic(c, it.type, it.x, it.y, it.r, it.rot, it.v);
    // Schatten unter Decken und an Bruchkanten
    const u = new Path2D(), kahl = new Path2D(); for (const k of K) { let an = false; for (let j = 0; j < k.i.length; j++) { const x = k.i[j] * STEP; if (k.b[j] < GRUND - 2) { if (j && k.b[j - 1] < GRUND - 2) u.lineTo(x, k.b[j]); else u.moveTo(x, k.b[j]); } if (!k.g[j]) { if (an) kahl.lineTo(x, k.a[j]); else kahl.moveTo(x, k.a[j]); an = true; } else an = false; } }
    c.lineJoin = 'round'; c.strokeStyle = rgba(INK, 0.3); c.lineWidth = 26; c.stroke(u); c.strokeStyle = rgba(mix(B.soil[2], INK, 0.6), 0.85); c.lineWidth = 9; c.stroke(u); c.strokeStyle = rgba(mix(B.soil[1], INK, 0.55), 0.85); c.lineWidth = 10; c.stroke(kahl); c.globalCompositeOperation = 'source-over';
    // Tropfsteine, solange die Decke unversehrt ist
    if (fein) { c.fillStyle = mix(B.soil[2], INK, 0.35); c.beginPath(); for (let i = Math.max(i0, 1); i <= i1; i++) { if (hash01(i * 37 + this.seed % 997) > 0.045) continue; const s = T.s[i], o = this.s0[i]; for (let k = 1; k < s.length - 2; k += 3) { let ganz = false; for (let q = 1; q < o.length; q += 3) if (o[q] === s[k]) ganz = true; if (!ganz) continue; const x = i * STEP, y = s[k] - 5, h = hash01(i * 91 + k), w = 4 + h * 6; if (s[k + 2] - y < 90) continue; c.moveTo(x - w, y); c.quadraticCurveTo(x - 1, y + 8, x + (h - 0.5) * 4, y + 12 + h * 30); c.quadraticCurveTo(x + 1, y + 8, x + w, y); } } c.fill(); }
    // Gras oben, Moos in den Höhlen
    const sonne = B.sun[0] < 0.5 ? 1 : -1, jag = this.jag, farben = [[1, B.turfLo, B.turf, B.turfHi, dick], [3, mix(B.turfLo, INK, 0.45), mix(B.turf, mix(B.soil[2], INK, 0.4), 0.5), mix(B.turfHi, B.soil[2], 0.5), 0.75]];
    for (const [art, lo, mi, hi, d] of farben) {
      const P = [new Path2D(), new Path2D(), new Path2D()]; for (const k of K) {
        const n = k.i.length; for (let j = 0; j < n;) {
          if (k.g[j] !== art) { j++; continue; } let e = j; while (e + 1 < n && k.g[e + 1] === art) e++; if (e > j) {
            const rand7 = q => (j === 0 && k.i[0] <= i0 ? 1 : Math.min(1, ((q - j) * st) / 7)) * (e === n - 1 && k.i[n - 1] >= i1 ? 1 : Math.min(1, ((e - q) * st) / 7)), I = q => clamp(k.i[q], 0, T.n - 1), tief = [q => (10 + jag[I(q)] * 1.5) * d, q => (6 + jag[I(q)]) * d, q => clamp(1.8 + (k.a[Math.min(e, q + 2)] - k.a[Math.max(j, q - 2)]) * -0.22 * sonne, 0.6, 7) * d], hoch = [1, 2.5, 2.8];
            for (let z = 0; z < 3; z++) { P[z].moveTo(k.i[j] * STEP, k.a[j] - hoch[z]); for (let q = j + 1; q <= e; q++) P[z].lineTo(k.i[q] * STEP, k.a[q] - hoch[z]); for (let q = e; q >= j; q--) P[z].lineTo(k.i[q] * STEP, k.a[q] + tief[z](q) * rand7(q)); P[z].closePath(); }
          } j = e + 1;
        }
      }
      [lo, mi, hi].forEach((col, z) => { c.fillStyle = col; c.fill(P[z]); });
    }
    if (fein && B.weather !== 'schnee') for (const pass of [0, 1]) {   // Halme
      c.fillStyle = pass ? B.turfHi : B.turf; c.beginPath(); for (let i = i0 + (i0 % 2 ? 1 : 0) + pass; i <= i1; i += B.weather === 'sand' ? 18 : 4) { const s = T.s[i]; if (!s) continue; for (let k = 0; k < s.length; k += 3) { if (s[k + 2] !== 1) continue; const x = i * STEP, r = hash01(i * 7 + pass), y = s[k] + 2, h = 5 + r * 10, b = (r - 0.5) * 7; c.moveTo(x - 2, y); c.quadraticCurveTo(x - 0.5, y - h * 0.6, x + b, y - h); c.quadraticCurveTo(x + 2, y - h * 0.5, x + 2.4, y); } } c.fill();
    }
    if (fein && B.flora.length) for (let i = i0; i <= i1; i++) { const h = hash01(i * 53 + 11); if (h > 0.035 || noise1(i / 45, 4) < 0.42) continue; const s = T.s[i]; for (let k = 0; k < s.length; k += 3) if (s[k + 2] === 1) { const x = i * STEP, y = s[k], z = 7 + h * 260; c.strokeStyle = B.turfLo; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 1, y - z); c.stroke(); c.fillStyle = B.flora[i % B.flora.length]; c.beginPath(); c.arc(x + 1, y - z, 2.9, 0, TAU); c.fill(); } }
    c.restore();
  },
  _schmutz(x0, y0, x1, y1) {
    for (const k of this.kacheln.values()) if (k.X < x1 && k.X + k.g > x0 && k.Y < y1 && k.Y + k.g > y0) k.d = k.d ? [Math.min(k.d[0], x0), Math.min(k.d[1], y0), Math.max(k.d[2], x1), Math.max(k.d[3], y1)] : [x0, y0, x1, y1];
    this.ud = this.ud ? [Math.min(this.ud[0], x0), Math.min(this.ud[1], y0), Math.max(this.ud[2], x1), Math.max(this.ud[3], y1)] : [x0, y0, x1, y1];
    const T = this.terrain; for (const it of this.items) if (it.on && it.x > x0 && it.x < x1 && it.y > y0 && it.y < y1 && !T.fest(it.x, it.y)) this._dig(it);
  },
  _kachel(L, a, b, malen) {
    const f = STUFEN[L], g = KACHEL / f, X = a * g, Y = HIMMEL + b * g, id = L * 1e6 + a * 1000 + b; let k = this.kacheln.get(id); if (!k) { if (!malen) return null; k = { id, L, X, Y, g, cv: makeCanvas(KACHEL, KACHEL), d: [X, Y, X + g, Y + g] }; k.c = k.cv.getContext('2d'); this.kacheln.set(id, k); }
    k.t = this.t; if (k.d) { const d = [Math.max(k.d[0], X), Math.max(k.d[1], Y), Math.min(k.d[2], X + g), Math.min(k.d[3], Y + g)]; k.d = null; if (d[2] > d[0] && d[3] > d[1]) this._flicke(k.c, f, X, Y, d, L ? 1 : 2); } return k;
  },
  /* Kacheln des Ausschnitts; was noch nicht gemalt ist, kommt so lange aus einer gröberen Stufe */
  _drawWelt(c) {
    if (this.ud) { const [a, b, x, y] = this.ud; this.ud = null; this._flicke(this.uc, UEBER, 0, HIMMEL, [Math.max(0, Math.floor(a / 8) * 8), Math.max(HIMMEL, Math.floor((b - HIMMEL) / 8) * 8 + HIMMEL), Math.min(this.W, x), Math.min(GRUND, y)], 4); }
    const d = this.dpr, s = this.cam.s, p = s * d, sx = x => Math.round((x * s + this.ox) * d), sy = y => Math.round((y * s + this.oy) * d); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingQuality = 'low';   // die Zoomstufen liegen eng genug, feinere Filter kosten nur Zeit
    let L = this.stufe; if (L < 0 || p > STUFEN[L] * 1.3 || p < STUFEN[L] * 0.48) { L = STUFEN.findIndex(f => f >= p * 0.85); if (L < 0) L = STUFEN.length - 1; this.stufe = L; }
    const f = STUFEN[L], g = KACHEL / f, nx = Math.ceil(this.W / g), ny = Math.ceil(HOCHAUS / g), a0 = Math.max(0, Math.floor(this.vl / g)), a1 = Math.min(nx - 1, Math.floor(this.vr / g)), b0 = Math.max(0, Math.floor((this.vt - HIMMEL) / g)), b1 = Math.min(ny - 1, Math.floor((this.vb - HIMMEL) / g)), t0 = performance.now(); let zeit = this.sofort > 0 ? 400 : 7; if (this.sofort > 0) this.sofort--;
    if (p < 0.13) { c.drawImage(this.ueber, sx(0), sy(HIMMEL), sx(this.W) - sx(0), sy(GRUND) - sy(HIMMEL)); } else {
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
        const da = this.kacheln.has(L * 1e6 + a * 1000 + b), k = this._kachel(L, a, b, da || performance.now() - t0 < zeit), X = a * g, Y = HIMMEL + b * g, x = sx(X), y = sy(Y), w = sx(X + g) - x, h = sy(Y + g) - y; if (k) { c.drawImage(k.cv, x, y, w, h); continue; }
        let gut = false; for (let l = L - 1; l >= 0 && !gut; l--) { const G = KACHEL / STUFEN[l], A = Math.floor(X / G), Q = Math.floor((Y - HIMMEL) / G), e = this.kacheln.get(l * 1e6 + A * 1000 + Q); if (!e) continue; const z = STUFEN[l]; c.drawImage(e.cv, (X - e.X) * z, (Y - e.Y) * z, g * z, g * z, x, y, w, h); gut = true; }
        if (!gut) c.drawImage(this.ueber, X * UEBER, (Y - HIMMEL) * UEBER, g * UEBER, g * UEBER, x, y, w, h);
      }
      // übrige Zeit: Nachbarn und die gröbste Stufe vorausmalen, alte Kacheln wegwerfen
      zeit = Math.min(zeit, 5); const vor = (l, a, b, n, m) => { if (a < 0 || b < 0 || a >= n || b >= m) return; const da = this.kacheln.get(l * 1e6 + a * 1000 + b); if (da) da.t = this.t; else if (performance.now() - t0 < zeit) this._kachel(l, a, b, true); }; for (let a = a0 - 1; a <= a1 + 1; a++) { vor(L, a, b0 - 1, nx, ny); vor(L, a, b1 + 1, nx, ny); } for (let b = b0; b <= b1; b++) { vor(L, a0 - 1, b, nx, ny); vor(L, a1 + 1, b, nx, ny); }
      const G = KACHEL / STUFEN[0]; for (let a = 0; a < this.W / G; a++) for (let b = 0; b < HOCHAUS / G; b++) vor(0, a, b, 99, 9); const viel = Math.max(70, (a1 - a0 + 3) * (b1 - b0 + 3) * 1.6); if (this.kacheln.size > viel) { const alt = [...this.kacheln.values()].filter(k => k.L && k.t < this.t - 0.4).sort((u, v) => u.t - v.t); for (const k of alt.slice(0, this.kacheln.size - viel)) { k.cv.width = 0; this.kacheln.delete(k.id); } }
    }
    c.setTransform(p, 0, 0, p, this.ox * d, this.oy * d);
  },
  _drawWand(c) { c.imageSmoothingEnabled = true; c.drawImage(this.wand, 0, HIMMEL, this.W, HOCHAUS); },

  /* --- Kamera ----------------------------------------------------------- */
  zoome(k) { const F = this.frei; if (!this.welt) return; if (F.karte) { F.karte = false; F.z = Math.max(F.z, (this.kleinst * 1.6) / this.base); } F.z = clamp(F.z * k, this.kleinst / this.base, 1.9 / this.base); },
  /* Bild von Hand verschieben, in Bildschirmpunkten; nach kurzer Zeit geht es zurück zum eigenen Turm */
  schwenke(dx, dy, dauer = 3500) { if (!this.welt) return; const F = this.frei, s = this.cam.s; F.blick = { x: clamp(this.cam.x - dx / s, 0, this.W), y: clamp(this.cam.y - dy / s, HIMMEL + 100, 1000), bis: performance.now() + dauer }; F.karte = false; this.cam.x = F.blick.x; this.cam.y = F.blick.y; },
  /* Karte: Weltpunkt unter dem Finger, dorthin schauen */
  kartenPunkt(cv, px, py) { const r = cv.getBoundingClientRect(), y0 = -1420, y1 = 1120, k = Math.min(r.width / this.W, r.height / (y1 - y0)); return [(px - r.left - (r.width - this.W * k) / 2) / k, (py - r.top - (r.height - (y1 - y0) * k) / 2) / k + y0]; },
  schau(x, y) { if (this.welt) { this.frei.karte = false; this.frei.blick = { x: clamp(x, 0, this.W), y: clamp(y, HIMMEL + 100, 1000), bis: performance.now() + 3500 }; } },
  karte(an = !this.frei?.karte) { if (this.welt) { this.frei.karte = an; this.frei.blick = null; } },
  _weltKamera(dt, S, ui) {
    const cam = this.cam, F = this.frei, vw = this.vw, vh = this.vh, unten = this.inset || 0; this.shake = Math.max(0, this.shake - dt * 1.5); let gs = this.base * F.z, gx, gy, r = 3.6;
    const me = S.towers.find(t => ui.meIds.includes(t.id) && (t.alive || t.geist)) || (ui.meIds.length ? null : false), alle = S.towers.filter(t => t.alive), los = me && (me.move || me.air);
    if (F.blick && (performance.now() > F.blick.bis || (los && performance.now() > F.blick.bis - 3000))) F.blick = null;
    if (me) {
      const a = rad(ui.aim?.[me.id]?.ang ?? me.ang), blick = me.alive && !ui.still ? 0.2 : 0; if (!ui.still) this.look = [Math.cos(a), Math.sin(a)]; const l = this.look || [0, 0]; gx = me.x + l[0] * (vw / gs) * 0.2 * (me.alive ? 1 : 0); gy = me.y - 70 - l[1] * (vh / gs) * 0.14 * (me.alive ? 1 : 0); void blick;
      if (me.air) { gx = me.x + clamp((me.vx || 0) * 0.4, -0.25 * (vw / gs), 0.25 * (vw / gs)); gy = me.y - 90; r = 5.5; } if (me.seil?.st === 1) { const P = me.seil.p[0]; gx = lerp(gx, (me.x + P[0]) / 2, 0.45); gy = lerp(gy, (me.y + P[1]) / 2, 0.45); }
      const mein = !me.air && !ui.still && S.shots.filter(s => s.o === me.id && s.k !== 'flamme' && s.k !== 'tropfen'); if (mein && mein.length) {   // eigener Schuss: Turm und Kugel gemeinsam im Bild
        let x0 = me.x, x1 = me.x, y0 = me.y - 90, y1 = me.y; for (const s of mein) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); } const f = Math.min(vw / (x1 - x0 + 420), (vh - unten) / (y1 - y0 + 380)); gs = Math.min(gs, Math.max(f, this.base * 0.42, this.kleinst)); gx = (x0 + x1) / 2; gy = (y0 + y1) / 2; r = 4.4;
      }
    } else if (alle.length) { const x0 = Math.min(...alle.map(t => t.x)), x1 = Math.max(...alle.map(t => t.x)), y0 = Math.min(...alle.map(t => t.y)), y1 = Math.max(...alle.map(t => t.y)); gs = Math.min(gs, Math.max(this.kleinst, Math.min(vw / (x1 - x0 + 700), vh / (y1 - y0 + 700)))); gx = (x0 + x1) / 2; gy = (y0 + y1) / 2 - 60; r = 2.4; } else { gx = this.W / 2; gy = 300; }
    if (F.blick) { gx = F.blick.x; gy = F.blick.y; } if (F.karte) { gs = this.kleinst; gx = this.W / 2; gy = -120; r = 5; }
    if (this.focus) { this.focus.t += dt; const t = S.towers.find(q => q.id === this.focus.id); if (t) { const k = smooth(sat(this.focus.t / 0.8)) * (this.reduced ? 0.4 : 1); gs = lerp(gs, Math.max(this.base * 1.5, 0.62), k); gx = lerp(gx, t.x, k); gy = lerp(gy, t.y - 90, k); } }
    const R = this.regie; if (R) { gs = Math.max(this.base * 1.15, vw / 1150) * R.z; if (this.reduced) gs = this.base; gx = R.x; gy = R.y + ((R.u || 0) - (R.o || 0)) / 2 / gs; r = 5; } else if (!F.karte && !F.blick) gy += ((unten - 40) / 2 / gs) * 0.8;
    const hx = vw / gs / 2, hy = vh / gs / 2, w = this.W; gx = hx * 2 > w + 400 ? w / 2 : clamp(gx, hx - 200, w - hx + 200); gy = hy * 2 > 2900 ? gy : clamp(gy, HIMMEL - 250 + hy, 1090 + (unten / gs) * 0.8 - hy);
    if (cam.init) { cam.s = R ? gs : gs * 0.75; cam.x = gx; cam.y = gy; cam.init = false; this.sofort = 3; } cam.s *= Math.exp(Math.log(gs / cam.s) * (1 - Math.exp(-r * dt))); cam.x = damp(cam.x, gx, r, dt); cam.y = damp(cam.y, gy, r, dt);
  },
  /* --- Übersichtskarte --------------------------------------------------- */
  malKarte(cv, S, meIds) {
    if (!this.welt || !this.ueber) return; const r = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const c = cv.getContext('2d'), y0 = -1420, y1 = 1120, k = Math.min(w / this.W, h / (y1 - y0)), ox = (w - this.W * k) / 2, oy = (h - (y1 - y0) * k) / 2 - y0 * k; c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h); c.save(); c.translate(ox, oy); c.scale(k, k); c.beginPath(); c.rect(-ox / k, y0 - 200, w / k, y1 - y0 + 400); c.clip();
    c.drawImage(this.wand, 0, HIMMEL, this.W, HOCHAUS); c.drawImage(this.ueber, 0, HIMMEL, this.W, HOCHAUS); c.fillStyle = rgba(this.B.water[0], 0.75); c.fillRect(-ox / k, this.water, w / k, 1500); const u = 1 / k;
    for (const q of S.crates || []) { c.fillStyle = q.art ? '#ff8fa0' : '#ffe27a'; c.fillRect(q.x - 1.4 * u, q.y - 2.8 * u, 2.8 * u, 2.8 * u); } c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.3 * u; c.strokeRect(this.vl, this.vt, this.vr - this.vl, this.vb - this.vt);
    if (this.regel !== 'nebel') for (const s of S.shots) if (s.k !== 'flamme') { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(s.x, s.y, 1.6 * u, 0, TAU); c.fill(); }
    for (const mein of [false, true]) for (const t of S.towers) { if (!t.alive || meIds.includes(t.id) !== mein || (this.sicht && !mein && !this._sieht(t.x, t.y - 46))) continue; const R = this.roster.get(t.id); if (!R) continue; c.fillStyle = COLORS[R.color].c; c.strokeStyle = mein ? '#ffffff' : R.team ? TEAMS[R.team].c : INK; c.lineWidth = (mein ? 1.8 : 1.4) * u; c.beginPath(); c.arc(t.x, t.y - 3 * u, (mein ? 4.6 : 3.8) * u, 0, TAU); c.fill(); c.stroke(); } c.restore();
  },

  /* --- Seil, Zünder, Pfeile zum Bildrand ---------------------------------- */
  _hand(t) { return t.y - RUMPF * WUCHS[t.gr || 0][0] * this.gross; },
  _drawSeile(c, S) {
    for (const t of S.towers) {
      if (!t.alive || !t.seil) continue; const Q = t.seil, fliegt = !Q.st, P = fliegt ? [[Q.x, Q.y]] : Q.p, hx = t.x, hy = this._hand(t), g = this.gross; c.lineCap = c.lineJoin = 'round'; const weg = () => { c.beginPath(); c.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) c.lineTo(P[i][0], P[i][1]); if (fliegt) { const dx = hx - P[0][0], dy = hy - P[0][1], l = Math.hypot(dx, dy) || 1; for (let i = 1; i <= 14; i++) { const u = i / 14, w = Math.sin(u * 16 - this.ft * 30) * 9 * Math.sin(u * Math.PI); c.lineTo(P[0][0] + dx * u - (dy / l) * w, P[0][1] + dy * u + (dx / l) * w); } } else c.lineTo(hx, hy); };
      for (const [w, col, dash] of [[6.5, INK, []], [3.8, '#e9c98f', []], [3.8, '#b5874b', [5, 7]]]) { c.setLineDash(dash.map(q => q * g)); c.strokeStyle = col; c.lineWidth = w * g; weg(); c.stroke(); } c.setLineDash([]);
      const n = P[1] || [hx, hy], a = Math.atan2(P[0][1] - n[1], P[0][0] - n[0]); c.save(); c.translate(P[0][0], P[0][1]); c.rotate(a); c.scale(g, g); Art.haken(c); c.restore();
    }
  },
  /* Wo würde der Haken fassen? */
  _drawHalt(c, t, a) {
    const T = this.terrain, y = t.y - RUMPF * WUCHS[t.gr || 0][0], w = rad(a), dx = Math.cos(w), dy = -Math.sin(w), l = T.strahl(t.x, y, dx, dy, SEIL.max, 8); if (l < 70 || t.steam < SEIL.dampf) return; const u = 1 / this.cam.s, x = t.x + dx * l, q = y + dy * l; c.strokeStyle = 'rgba(233,201,143,.5)'; c.lineWidth = 1.6 * u; c.setLineDash([2 * u, 9 * u]); c.beginPath(); c.moveTo(t.x + dx * 60, y + dy * 60); c.lineTo(x, q); c.stroke(); c.setLineDash([]);
    for (const [b, col] of [[4.5, INK], [2, '#e9c98f']]) { c.strokeStyle = col; c.lineWidth = b * u; c.beginPath(); c.arc(x, q, 8 * u, 0, TAU); c.moveTo(x - 3 * u, q); c.lineTo(x + 3 * u, q); c.moveTo(x, q - 3 * u); c.lineTo(x, q + 3 * u); c.stroke(); }
  },
  _drawZuender(c, S) {
    for (const s of S.shots) { const l = LUNTE[s.k], T = this.trails.get(s.id); if (!l || !T) continue; const rest = l - (T.alter || 0); if (rest > 3.2 && s.k !== 'dynamit') continue; const [x, y] = this.toScreen(s.x, s.y), f = clamp(20 * this.cam.s + 12, 15, 26), z = String(Math.max(0, Math.ceil(rest))); c.font = `800 ${f}px ${FONT}`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = INK; c.strokeText(z, x, y - 24 * this.cam.s - 12); c.fillStyle = rest < 1.5 ? '#ff7a5a' : '#fff3dc'; c.fillText(z, x, y - 24 * this.cam.s - 12); }
  },
  /* Türme außerhalb des Bildes: Pfeil am Rand, mit Entfernung */
  _pfeilwahl(S, meIds) {
    if (--this.tabuT > 0) return; this.tabuT = 30; const r = document.querySelector('#seil')?.getBoundingClientRect(), eng = Math.min(this.vw, this.vh) < 480; this.tabu = r?.width ? r : null;
    const weg = t => Math.hypot(t.x - this.cam.x, t.y - this.cam.y); this.nah = eng ? new Set(S.towers.filter(t => t.alive && !meIds.includes(t.id) && (t.x < this.vl || t.x > this.vr || t.y < this.vt || t.y > this.vb)).sort((a, b) => weg(a) - weg(b)).slice(0, 3).map(t => t.id)) : null;   // am Handy nur die drei nächsten, den Rest zeigt die Karte
  },
  _randpfeil(c, t, R) {
    const m = 16, o = 74, [x, y] = this.toScreen(t.x, t.y - 50); let X = clamp(x, m, this.vw - m); const eck = X < 220 || X > this.vw - 160, u = this.portrait ? (this.inset || 0) + 20 : eck ? 184 : 120, Y = clamp(y, o + (X > this.vw - 300 ? 100 : 0), this.vh - u), a = Math.atan2(y - Y || 0, x - X || 0); if (X === x && Y === y) return false; if (this.nah && !this.nah.has(t.id)) return true; let seite = X < 40 ? -1 : X > this.vw - 40 ? 1 : 0;
    const B = this.tabu; if (B && X > B.left - 14 && X < B.right + 14 && Y > B.top - 14) { seite = B.left > this.vw / 2 ? 1 : -1; X = seite > 0 ? B.left - 18 : B.right + 18; }   // nicht hinter den Seilknopf
    let Z = Y; for (let i = 0; i < 6 && this.pfeile.some(q => Math.abs(q[0] - X) < 46 && Math.abs(q[1] - Z) < 21); i++) Z += Y > this.vh / 2 ? -22 : 22; this.pfeile.push([X, Z]);   // nicht übereinander
    c.save(); c.translate(X, Z); c.save(); c.rotate(a); c.fillStyle = COLORS[R.color].c; c.strokeStyle = R.team ? TEAMS[R.team].c : INK; c.lineWidth = 2; c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -9); c.lineTo(-2, 0); c.lineTo(-6, 9); c.closePath(); c.stroke(); c.fill(); c.restore(); const d = Math.round(Math.hypot(t.x - this.cam.x, t.y - this.cam.y) / 10); c.font = `700 11px ${FONT}`; c.textAlign = seite < 0 ? 'left' : seite ? 'right' : 'center'; c.lineWidth = 3; c.strokeStyle = rgba(INK, 0.7); const tx = seite * -12, ty = y < Y ? 22 : Math.abs(tx) ? 4 : -14; c.strokeText(d + ' m', tx, ty); c.fillStyle = '#fff6e0'; c.fillText(d + ' m', tx, ty); c.restore(); return true;
  },

  /* --- Ereignisse --------------------------------------------------------- */
  /* Wie nah ist das Geschehen am Bild? 1 im Bild, fällt außerhalb ab. Danach richten sich Lautstärke und Wackeln. */
  _naehe(ev) {
    let x, y; switch (ev[0]) { case 'fire': [x, y] = [ev[3], ev[4]]; break; case 'seil': [x, y] = [ev[3], ev[4]]; break; case 'hops': case 'rums': [x, y] = [ev[2], ev[3]]; break; case 'huhn': case 'hole': case 'spuk': [x, y] = [ev[2], ev[3]]; break; case 'dmg': case 'die': case 'land': case 'stomp': case 'heal': case 'say': case 'gross': { const l = this.vs.get(ev[1])?.last; if (!l) return 1; x = l.x; y = l.y; break; } case 'boom': case 'split': case 'bounce': case 'dig': case 'mound': case 'boing': case 'disco': case 'platz': case 'hopp': case 'maeh': case 'singt': case 'quake': case 'plane': [x, y] = [ev[1], ev[2]]; break; case 'splash': [x, y] = [ev[1], this.water]; break; default: return 1; }
    if (!Number.isFinite(x) || this.vl === undefined) return 1; const dx = Math.max(0, this.vl - x, x - this.vr), dy = Number.isFinite(y) ? Math.max(0, this.vt - y, y - this.vb) : 0; return clamp(1 - Math.hypot(dx, dy) / 2600, 0.12, 1);
  },
  _weltEv(ev, px) {
    const A = this.audio; switch (ev[0]) {
      case 'seil': { const [, id, art, x, y] = ev; A.play(['seillos', 'seil', 'haken', 'seillos'][art], { x: px(x) }); if (art === 2) { for (let i = 0; i < 8; i++) this._p({ k: 'clod', x, y, vx: rand(-130, 130), vy: rand(-160, 40), s: rand(2, 5), c: this.B.soil[0], life: 0.9, rot: 0, vr: rand(-8, 8) }); this._v(id).squash = 0.4; } break; }
      case 'hops': A.play('hops', { x: px(ev[2]) }); this._v(ev[1]).squash = 0.7; for (let i = 0; i < 6; i++) this._p({ k: 'puff', x: ev[2] + rand(-24, 24), y: ev[3], vx: rand(-70, 70), vy: rand(-20, 0), r0: 4, r1: rand(12, 20), life: 0.5, cols: ['#f4efe6', '#d8cfc2'], a: 0.7, drag: 3 }); break;
      case 'rums': { const [, id, x, y, v] = ev; A.play('thud', { x: px(x) }); this._v(id).squash = Math.min(1, v / 500); if (this.meIds?.includes(id)) this.shake = Math.max(this.shake, Math.min(0.45, v / 1500)); for (let i = 0; i < 7; i++) this._p({ k: 'puff', x: x + rand(-20, 20), y: y + rand(-24, 24), vx: rand(-80, 80), vy: rand(-80, 40), r0: 4, r1: rand(12, 22), life: 0.5, cols: [this.B.soil[0]], a: 0.6, drag: 3 }); break; }
      case 'platz': A.play('split', { x: px(ev[1]) }); this.text(ev[1], ev[2] - 60, 'Banane!', '#ffe04a', 28, 1); for (let i = 0; i < 16; i++) { const a = rand(TAU), v = rand(120, 420); this._p({ k: 'spark', x: ev[1], y: ev[2], vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, c: pick(['#ffe04a', '#fff6b0', '#ffffff']) }); } break;
      case 'hopp': A.play('hopp', { x: px(ev[1]) }); break;
      case 'singt': A.play('halleluja', { x: px(ev[1]) }); this.text(ev[1], ev[2] - 46, 'Halleluja!', '#ffe9a8', 30, 1.7); this._p({ k: 'glow', x: ev[1], y: ev[2], r: 170, life: 1.6, c: '#fff0a0' }); break;
      case 'maeh': A.play('maeh', { x: px(ev[1]), pitch: Math.round(ev[1]) }); if (Math.random() < 0.6) this.text(ev[1], ev[2] - 30, 'Mäh!', '#ffffff', 19, 0.8); break;
    }
  },
});

/* Object.assign würde Getter sofort auswerten, darum einzeln */
Object.defineProperties(View.prototype, {
  /* kleinster Zoom: die ganze Welt */
  kleinst: { get() { return Math.max(0.045, Math.min(this.vw / (this.W + 240), (this.vh - 40) / 2500)); } },
  /* so viel größer werden Türme gemalt, wenn weit herausgezoomt ist */
  gross: { get() { return this.welt ? clamp(0.27 / this.cam.s, 1, 2.6) : 1; } },
});

/* --- Zeichnungen ----------------------------------------------------------- */
Object.assign(Art, {
  /* Wurfhaken, Spitze nach rechts, Öse bei 0,0 */
  haken(c) { c.lineCap = c.lineJoin = 'round'; for (const [w, col] of [[7, INK], [3.4, '#c9d3e6']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-7, 0); c.lineTo(9, 0); for (const s of [-1, 1]) { c.moveTo(9, 0); c.bezierCurveTo(13, s * 7, 6, s * 14, -3, s * 10); c.lineTo(1.5, s * 7.5); } c.moveTo(-6.5, 0); c.arc(-9.5, 0, 3, 0, TAU); c.stroke(); } },
  banane(c) { this.solid(c, new Path2D('M-14 -7 C-11 6 4 12 14 1 L16 -3 L12 -5 C6 1 -4 0 -9 -9 Z'), '#ffd92e', { x0: -14, x1: 16, y0: -9, y1: 9, line: 1.8 }); c.fillStyle = '#6a4a1a'; c.beginPath(); c.arc(-11.5, -8, 2.4, 0, TAU); c.arc(14.4, -3.6, 2, 0, TAU); c.fill(); c.strokeStyle = 'rgba(160,110,10,.55)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-9, -3); c.quadraticCurveTo(0, 6, 11, 0); c.stroke(); },
  /* Schaf, Füße bei 0,11, schaut nach rechts */
  schaf(c, t) {
    const l = Math.sin(t * 22) * 4; c.strokeStyle = '#3a2a40'; c.lineCap = 'round'; c.lineWidth = 2.6; c.beginPath(); for (const [x, s] of [[-7, 1], [-3, -1], [4, 1], [8, -1]]) { c.moveTo(x, 3); c.lineTo(x + l * s * 0.6, 11); } c.stroke(); c.fillStyle = '#fffaf0'; c.lineWidth = 1.8; c.beginPath(); for (const [x, y, r] of [[-8, -2, 6], [-3, -7, 6.4], [4, -7, 6], [8, -1, 5.6], [2, 2, 6], [-4, 2, 6]]) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); } c.stroke(); c.fill();
    c.fillStyle = '#4a3a52'; c.beginPath(); c.ellipse(13.5, -6, 4.4, 5.4, -0.3, 0, TAU); c.fill(); c.beginPath(); c.ellipse(9.6, -9.5, 3.2, 1.6, 0.5, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(14.6, -7.6, 1.8, 0, TAU); c.fill(); c.fillStyle = '#1a1020'; c.beginPath(); c.arc(15.1, -7.5, 0.9, 0, TAU); c.fill(); c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(10.8, -11.4, 2.8, 0, TAU); c.fill();
  },
});
Object.assign(Art.mehr, {
  banane(c) { Art.banane(c); }, banini(c) { c.save(); c.scale(0.66, 0.66); Art.banane(c); c.restore(); }, schaf(c, t) { Art.schaf(c, t); },
  granate(c, t, { ball, poly }) { ball(9.5, '#f0b92e'); c.fillStyle = '#8a5a12'; c.fillRect(-9, -2, 18, 2.4); poly([[-1.6, -18], [1.6, -18], [1.6, -9], [-1.6, -9]], '#ffe27a'); poly([[-5, -15.6], [5, -15.6], [5, -12.8], [-5, -12.8]], '#ffe27a'); },
  dynamit(c, t, { poly, L }) { for (const x of [-6, 0, 6]) { poly([[x - 3, -8], [x + 3, -8], [x + 3, 10], [x - 3, 10]], '#d8402c'); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x - 2, -8, 1.6, 18); } c.fillStyle = '#4a2a30'; c.fillRect(-9.5, -1, 19, 3.6); L(1.8, '#4a4058'); c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(3, -14, 8, -14); c.stroke(); c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(8, -14, 2.6 + Math.sin(t * 40) * 1.2, 0, TAU); c.fill(); },
  seil(c) { c.lineCap = 'round'; for (const [w, col] of [[6.4, INK], [3.6, '#d9a860']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-3, 3); c.bezierCurveTo(-10, 12, 8, 16, 3, 8); c.bezierCurveTo(-2, 1, -18, 4, -15, 12); c.quadraticCurveTo(-13, 17, -7, 15); c.stroke(); } c.save(); c.translate(4, -5); c.rotate(-0.8); Art.haken(c); c.restore(); },
});
