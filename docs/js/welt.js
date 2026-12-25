'use strict';
/* Die Riesenwelten im Advanced Mode: echtes Gelände in zwei Richtungen, mit Höhlen, Überhängen und schwebenden Inseln.
   Jede Spalte ist eine Liste von Schollen [oben, unten, Narbe, oben, unten, Narbe, …] von oben nach unten.
   Es rutscht nichts nach: Was in der Luft hängt, bleibt hängen. Gebaut wird wie beim Höhenprofil nur mit + - * / und sqrt,
   damit jedes Gerät bitgleich dieselbe Welt bekommt; übertragen werden darum nur die Änderungen. */

const WELTEN = [null, { n: 'Groß', W: 5200 }, { n: 'Riesig', W: 8800 }, { n: 'Gigantisch', W: 14000 }];
const HIMMEL = -1500, RASTER = 16, GRUND = 1240, DUENN = 5;   // oberer Rand der Welt, Maschenweite beim Bauen, Meeresboden, dünnere Reste fallen weg
const NARBE = { kahl: 0, gras: 1, moos: 3 };
const WELTSTILE = ['berge', 'hoehlen', 'inseln', 'schlucht'];

function noise2(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), o = s * 104729;
  const h = (a, b) => hash01(a * 7919 + b * 15731 + o), p = h(i, j), q = h(i + 1, j), r = h(i, j + 1), t = h(i + 1, j + 1);
  return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v;
}

class Welt extends Terrain {
  constructor(W) { super(W); this.h = null; this.s = new Array(this.n); this.welt = true; this.ops = []; }

  static generate(seed, W, count, style) {
    const key = [seed, W, count, style].join(); if (Welt.neu?.key === key) return Welt.neu.T.kopie();   // Schlacht, Bild und Wiederholung brauchen dieselbe Welt
    const T = Welt._baue(seed, W, count, style); Welt.neu = { key, T }; return T.kopie();
  }
  kopie() { const T = new Welt(this.W); for (let i = 0; i < this.n; i++) T.s[i] = this.s[i].slice(); T.spawns = this.spawns; T.spawnY = this.spawnY; T.h0 = this.h0; return T; }

  static _baue(seed, W, count, style) {
    const T = new Welt(W), rng = makeRng(seed ^ 0x2f6e2b1), s = hash32(seed) % 50000, nx = Math.ceil(W / RASTER) + 2, ny = Math.ceil((GRUND - HIMMEL) / RASTER) + 1;
    const berge = style === 'berge', hoehlen = style === 'hoehlen', inseln = style === 'inseln', schlucht = style === 'schlucht';
    // Oberfläche: hohe Berge, Hochebenen oder flache Inseln; an beiden Enden läuft das Land ins Meer aus
    const flaeche = x => {
      const a = noise1(x / 1150, s), m = fbm1(x / 480, s + 9, 3), f = fbm1(x / 130, s + 40, 2); let y;
      if (berge) { const r = 1 - Math.abs(2 * a - 1); y = 1190 - r * r * 1230 - m * 440 - f * 70; }
      else if (hoehlen) y = 420 - a * 520 - m * 260 - f * 40;
      else if (inseln) y = 1230 - a * 470 - m * 480 - f * 50;
      else { const v = a * 3.2 + m * 0.5, k = Math.floor(v), e = v - k < 0.7 ? 0 : (v - k - 0.7) / 0.3; y = 1080 - (k + e * e * (3 - 2 * e)) * 400 - m * 150 - f * 40; }
      const r = clamp(Math.min(x, W - x) / 620, 0, 1); return clamp(1040 + (y - 1040) * r * r * (3 - 2 * r), -760, 1040);
    };
    const S = new Float64Array(nx); for (let i = 0; i < nx; i++) S[i] = flaeche(i * RASTER);
    // große Hallen im Berg und Inseln darüber
    const hallen = [], land = []; const nh = Math.round(W / (hoehlen ? 620 : 1000)), ni = Math.round(W / (inseln ? 430 : 820));
    for (let i = 0; i < nh; i++) { const x = 300 + rng() * (W - 600), o = S[Math.round(x / RASTER)], y = o + 230 + rng() * Math.max(60, 640 - o); hallen.push({ x, y: Math.min(y, 690), a: 210 + rng() * 260, b: 105 + rng() * 85 }); }
    for (let i = 0; i < ni * 3 && land.length < ni; i++) {
      const x = 260 + rng() * (W - 520), a = 130 + rng() * 270, o = Math.min(S[Math.round(x / RASTER)], S[clamp(Math.round((x - a) / RASTER), 0, nx - 1)], S[clamp(Math.round((x + a) / RASTER), 0, nx - 1)]), y = o - 330 - rng() * (inseln ? 620 : 460);
      if (y < HIMMEL + 420 || land.some(l => Math.abs(l.x - x) < l.a + a + 90 && Math.abs(l.y - y) < 330)) continue; land.push({ x, y, a, b: 60 + rng() * 60 + a * 0.32, k: (rng() * 900) | 0 });
    }
    // Dichte auf dem Raster: über null ist Erde
    const D = new Float32Array(nx * ny), weite = hoehlen ? 0.155 : schlucht ? 0.125 : 0.13;
    for (let i = 0; i < nx; i++) {
      const x = i * RASTER, o = S[i], nah = land.filter(l => Math.abs(l.x - x) < l.a);
      for (let j = 0; j < ny; j++) {
        const y = HIMMEL + j * RASTER, tief = y - o; let d = tief / 60;
        if (d > 0) {
          if (d > 1.5) d = 1.5; if (y < 860) {
            const k = clamp((noise1(x / 430, s + 74) - 0.5) * 7, 0, 1), rein = clamp((tief - 95 + 150 * k) / 90, 0, 1) * clamp((800 - y + 120 * noise1(x / 300, s + 76)) / 170, 0, 1), w = weite * (0.5 + noise2(x / 1300, y / 900, s + 73)) * rein;   // k: hier darf ein Gang ins Freie führen
            const g = noise2(x / 980, y / 620, s + 71) * 0.86 + noise2(x / 240, y / 200, s + 72) * 0.14; d = Math.min(d, (Math.abs(2 * g - 1) - w) * 7);
            if (hoehlen || berge) { const g2 = noise2(x / 760, y / 900, s + 77) * 0.88 + noise2(x / 230, y / 190, s + 78) * 0.12; d = Math.min(d, (Math.abs(2 * g2 - 1) - w * 0.72) * 7); }
            for (const q of hallen) { const u = (x - q.x) / q.a, v = (y - q.y) / q.b, e = u * u + v * v; if (e < 1.8) d = Math.min(d, (e - 1 + (noise2(x / 120, y / 90, s + 75) - 0.5) * 0.7) * 1.4 + (1 - rein) * 3); }
          }
        }
        for (const l of nah) { const u = (x - l.x) / l.a, oben = l.y + (noise1(x / 150, s + l.k) - 0.5) * 70 + u * u * 34, unten = l.y + l.b * (1 - u * u) * (0.55 + 0.75 * noise1(x / 74, s + l.k + 5)) - u * u * 20; d = Math.max(d, Math.min((y - oben) / 60, (unten - y) / 60)); }
        if (y > 1060) d = 1; D[i * ny + j] = d;
      }
    }
    // Raster in Spalten übersetzen
    T.h0 = new Float32Array(T.n);
    for (let i = 0; i < T.n; i++) {
      const g = (i * STEP) / RASTER, a = Math.min(nx - 2, Math.floor(g)), t = g - a, A = a * ny, B = A + ny, sp = [], o = S[a] + (S[a + 1] - S[a]) * t; T.h0[i] = o; let da = D[A] + (D[B] - D[A]) * t, an = da > 0, top = HIMMEL;
      for (let j = 1; j < ny; j++) {
        const d = D[A + j] + (D[B + j] - D[A + j]) * t; if (d > 0 === an) { da = d; continue; }
        const y = q4(HIMMEL + (j - 1 + da / (da - d)) * RASTER); if (d > 0) top = y; else Welt._scholle(sp, top, y, o); an = d > 0; da = d;
      }
      Welt._scholle(sp, top, GRUND, o); T.s[i] = sp;
    }
    T._startplaetze(rng, count); return T;
  }
  /* dünne Schollen und schmale Spalte fallen schon beim Bauen weg */
  static _scholle(sp, a, b, o) { const n = sp.length; if (n && a - sp[n - 2] < 34) { sp[n - 2] = b; return; } if (b - a < 14) return; sp.push(a, b, !n || Math.abs(a - o) < 26 ? NARBE.gras : NARBE.moos); }

  /* Plätze zum Stehen: genug Luft darüber, trocken, halbwegs eben */
  platz(i, k, luft = 230) {
    const s = this.s[i], y = s[k]; if (y > WATER - 70 || (k && y - s[k - 2] < luft)) return null; let lo = y, hi = y;
    for (let d = -18; d <= 18; d += 6) { const q = this._top(clamp(i + d, 0, this.n - 1), y - 60); if (Math.abs(q - y) > 60) return null; lo = Math.min(lo, q); hi = Math.max(hi, q); } return { x: i * STEP, y, rau: hi - lo, oben: !k };
  }
  _startplaetze(rng, count) {
    const W = this.W, rand = 420, frei = W - 2 * rand, weit = Math.min(frei, 1750 * Math.max(1, count - 1)), x0 = rand + rng() * (frei - weit), gap = weit / Math.max(1, count - 1); this.spawns = []; this.spawnY = [];
    for (let n = 0; n < count; n++) {
      const soll = count === 1 ? W / 2 : x0 + n * gap; let best = null, bs = 1e9;
      for (let d = 0; d < 1100; d += 14) for (const v of d ? [-1, 1] : [1]) {
        const x = soll + v * d; if (x < 160 || x > W - 160 || this.spawns.some(q => Math.abs(q - x) < 260)) continue; const i = Math.round(x / STEP);
        for (let k = 0; k < this.s[i].length; k += 3) { const p = this.platz(i, k, 300); if (!p) continue; const w = d * 0.35 + p.rau * 4 + (p.oben ? (p.y < this.h0[i] - 60 ? 110 : 0) : 150) + rng() * 160; if (w < bs) { bs = w; best = p; } }
      }
      if (!best) { const x = clamp(soll, 200, W - 200), i = Math.round(x / STEP); best = { x: i * STEP, y: Math.min(this.s[i][0], WATER - 160) }; }
      const c = Math.round(best.x / STEP), y = q4(best.y); this.spawns.push(c * STEP); this.spawnY.push(y);
      for (let d = -34; d <= 34; d++) {   // einebnen, zu den Rändern hin weich
        const i = c + d; if (i < 0 || i >= this.n) continue; const u = Math.max(0, Math.abs(d) - 18) / 16, alt = this._top(i, y - 60), neu = q4(y + (clamp(alt, y - 70, y + 70) - y) * u * u); this._schneide(i, y - 190, neu); this._fuelle(i, neu, neu + 60, NARBE.gras);
      }
    }
  }

  /* --- Fragen ans Gelände ------------------------------------------- */
  _top(i, y) { const s = this.s[i]; for (let k = 1; k < s.length; k += 3) if (s[k] > y) return s[k - 1]; return s[s.length - 3]; }
  /* nächste Oberkante unter (x,y); mitten in der Erde die Oberkante dieser Scholle */
  boden(x, y) { const f = clamp(x / STEP, 0, this.n - 1.001), i = f | 0, a = this._top(i, y), b = this._top(i + 1, y), d = b - a; return d < 26 && d > -26 ? a + d * (f - i) : f - i < 0.5 ? a : b; }
  fest(x, y) { if (x < 0 || x > this.W) return y > 1040; const s = this.s[Math.round(x / STEP)]; for (let k = 0; k < s.length; k += 3) { if (y < s[k]) return false; if (y <= s[k + 1]) return true; } return true; }
  decke(x, y) { const s = this.s[clamp(Math.round(x / STEP), 0, this.n - 1)]; let d = -1e5; for (let k = 1; k < s.length; k += 3) if (s[k] <= y) d = s[k]; return d; }
  at(x) { return this.boden(x, -1e6); }
  /* Standhöhe: eine Mauer daneben hebt niemanden hoch, ein Abgrund daneben zieht niemanden hinunter. y: wo die Füße gerade sind */
  fuss(x, half, y) {
    const r = y - 26, q = d => this.boden(clamp(x + d, 0, this.W), r), a = q(-8), b = q(0), c = q(8), m = Math.min(a, b, c), k = v => clamp(v, m - 12, m + 16);
    return (k(q(-half)) + k(a) + k(b) + k(c) + k(q(half))) / 5;
  }
  foot(x, half) { const i = this.spawns.indexOf(x); return this.fuss(x, half, i >= 0 ? this.spawnY[i] : this.at(x)); }
  hang(x, y) { const m = this.boden(x, y), a = clamp(this.boden(x - 8, y - 12), m - 40, m + 40), b = clamp(this.boden(x + 8, y - 12), m - 40, m + 40); return (b - a) / 16; }
  slope(x) { return this.hang(x, this.at(x)); }
  /* zeigt aus der Erde hinaus; null, wenn rundum nichts ist */
  normale(x, y, r = 11) {
    let a = 0, b = 0, n = 0; for (const [dx, dy] of RUND) if (this.fest(x + dx * r, y + dy * r)) { a -= dx; b -= dy; n++; } if (!n) return null;
    const l = Math.sqrt(a * a + b * b); return l < 0.3 ? [0, -1, n] : [a / l, b / l, n];
  }
  /* wie weit ist es von (x,y) in Richtung (dx,dy) bis zur Erde? -1: weiter als max */
  strahl(x, y, dx, dy, max, schritt = 6) { for (let d = 0; d < max; d += schritt) { const px = x + dx * d, py = y + dy * d; if (px < 0 || px > this.W || py < HIMMEL) return -1; if (this.fest(px, py)) return d; } return -1; }

  /* --- Änderungen --------------------------------------------------- */
  _schneide(i, a, b) {
    a = q4(a); b = q4(Math.min(b, FLOOR)); if (b <= a) return; const s = this.s[i], out = []; let neu = false;
    for (let k = 0; k < s.length; k += 3) { const p = s[k], q = s[k + 1]; if (q <= a || p >= b) { out.push(p, q, s[k + 2]); continue; } neu = true; if (a - p >= DUENN) out.push(p, a, s[k + 2]); if (q - b >= DUENN) out.push(b, q, NARBE.kahl); }
    if (neu) this.s[i] = out;
  }
  _fuelle(i, a, b, narbe) {
    a = q4(a); b = q4(b); const s = this.s[i], out = []; let da = false;
    for (let k = 0; k < s.length; k += 3) { let p = s[k], q = s[k + 1], g = s[k + 2]; if (q < a - 1 || p > b + 1) { if (!da && p > b) { out.push(a, b, narbe); da = true; } out.push(p, q, g); continue; } if (a < p) g = narbe; a = Math.min(a, p); b = Math.max(b, q); narbe = g; }
    if (!da) { let k = 0; while (k < out.length && out[k] < a) k += 3; out.splice(k, 0, a, b, narbe); } this.s[i] = out;
  }
  _fertig(x0, y0, x1, y1) { if (this.onChange) this.onChange(x0, y0, x1, y1); }
  carve(x, y, r) {
    const i0 = Math.max(0, Math.ceil((x - r) / STEP)), i1 = Math.min(this.n - 1, Math.floor((x + r) / STEP));
    for (let i = i0; i <= i1; i++) { const dx = i * STEP - x, half = Math.sqrt(Math.max(0, r * r - dx * dx)); this._schneide(i, y - half, y + half); } this._fertig(x - r, y - r, x + r, y + r);
  }
  slit(x0, y0, x1, y1, w) {
    const l = Math.min(x0, x1), r = Math.max(x0, x1), m = (y1 - y0) / (Math.abs(x1 - x0) < 1 ? 1 : x1 - x0), half = Math.min(300, w * Math.sqrt(1 + m * m)), oben = Math.min(y0, y1) - w, unten = Math.max(y0, y1) + w;
    const i0 = Math.max(0, Math.ceil((l - w) / STEP)), i1 = Math.min(this.n - 1, Math.floor((r + w) / STEP)); for (let i = i0; i <= i1; i++) { const c = y0 + (i * STEP - x0) * m; this._schneide(i, Math.max(oben, c - half), Math.min(unten, c + half)); } this._fertig(l - w, oben, r + w, unten);
  }
  /* Erdwall: wächst aus dem Boden nahe y */
  mound(x, height, w, y) {
    const i0 = Math.max(0, Math.ceil((x - w) / STEP)), i1 = Math.min(this.n - 1, Math.floor((x + w) / STEP));
    for (let i = i0; i <= i1; i++) { const u = (i * STEP - x) / w, k = 1 - u * u, t = this._top(i, y - 50); if (Math.abs(t - y) > 130) continue; this._fuelle(i, t - height * k * k, t + 8, NARBE.kahl); } this._fertig(x - w, y - height - 140, x + w, y + 140);
  }
  flatten() { /* hier wird nichts glatt gerüttelt */ }
  apply(op) { this.ops.push(op); if (op[0] === 'm') this.mound(op[1], op[2], op[3], op[4]); else super.apply(op); }
  checksum() { let c = 0; for (let i = 0; i < this.n; i++) { const s = this.s[i]; for (let k = 0; k < s.length; k += 3) c = hash32(c ^ (s[k] * 4 + s[k + 1] * 9 + i * 31)); } return c; }

  /* alle Änderungen seit Rundenbeginn, in Stücken, die in ein Raum-Paket passen */
  pack(max = 2300) {
    const teile = []; let s = '', px = 0, py = 0; const z = v => { let n = v >= 0 ? v * 2 : -v * 2 - 1, o = ''; while (n > 31) { o += B64[(n & 31) | 32]; n = Math.floor(n / 32); } return o + B64[n]; };
    for (const [a, ...z0] of this.ops) { if (a === 'f') continue; const n = z0.length; let t = a; for (let i = 0; i < n; i++) { const abs = i === 0 || (a === 'c' && i === 1); t += z(Math.round(abs ? z0[i] - (i ? py : px) : z0[i])); } px = z0[0]; if (a === 'c') py = z0[1]; if (s.length + t.length > max) { teile.push(s); s = ''; } s += t; } if (s) teile.push(s); return teile;
  }
  /* px, py wandern über die Stücke hinweg mit */
  entpacke(s) {
    const P = this.paket ||= { px: 0, py: 0 }, n = { c: 3, s: 5, m: 4 }; for (let i = 0; i < s.length;) {
      const a = s[i++], v = []; if (!n[a]) return; for (let k = 0; k < n[a]; k++) { let z = 0, m = 1, b; do { b = B64.indexOf(s[i++]); if (b < 0) return; z += (b & 31) * m; m *= 32; } while (b & 32); v.push(z % 2 ? -(z + 1) / 2 : z / 2); }
      v[0] += P.px; if (a === 'c') { v[1] += P.py; P.py = v[1]; } P.px = v[0]; this.apply([a, ...v]);
    }
  }
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/* Himmelsrichtungen ohne sin und cos: sechzehn Punkte auf dem Kreis */
const RUND = (() => { const a = 0.9238795325, b = 0.3826834324, c = 0.7071067812, v = [[1, 0], [a, b], [c, c], [b, a]], out = []; for (let k = 0; k < 4; k++) for (const [x, y] of v) out.push(k === 0 ? [x, y] : k === 1 ? [-y, x] : k === 2 ? [-x, -y] : [y, -x]); return out; })();
