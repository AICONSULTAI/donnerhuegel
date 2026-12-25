'use strict';
/* Die Riesenwelten im Advanced Mode: ein durchgehender Boden wie in den normalen Welten, darüber eine Kette schwebender Inseln.
   Jede Spalte ist eine Liste von Schollen [oben, unten, Narbe, oben, unten, Narbe, …] von oben nach unten; die letzte ist der Boden.
   Der Boden rutscht nach wie immer, es entstehen also keine Höhlen. Inseln bleiben hängen, wo sie sind, auch wenn sie Löcher haben.
   Gebaut wird nur mit + - * / und sqrt, damit jedes Gerät bitgleich dieselbe Welt bekommt; übertragen werden darum nur die Änderungen. */

const WELTEN = [null, { n: 'Groß', W: 5200 }, { n: 'Riesig', W: 8800 }, { n: 'Gigantisch', W: 14000 }];
const HIMMEL = -1000, GRUND = 1240, DUENN = 5;   // oberer Rand der Welt, Meeresboden, dünnere Reste fallen weg
const NARBE = { kahl: 0, gras: 1 };
const WELTSTILE = ['sanft', 'zacken', 'tafel', 'inseln'];   // dieselben Böden wie in den normalen Welten, nur viel länger

class Welt extends Terrain {
  constructor(W) { super(W); this.h = null; this.s = new Array(this.n); this.welt = true; this.ops = []; }

  static generate(seed, W, count, style) {
    const key = [seed, W, count, style].join(); if (Welt.neu?.key === key) return Welt.neu.T.kopie();   // Schlacht, Bild und Wiederholung brauchen dieselbe Welt
    const T = Welt._baue(seed, W, count, style); Welt.neu = { key, T }; return T.kopie();
  }
  kopie() { const T = new Welt(this.W); for (let i = 0; i < this.n; i++) T.s[i] = this.s[i].slice(); T.spawns = this.spawns; T.spawnY = this.spawnY; T.land = this.land; return T; }

  static _baue(seed, W, count, style) {
    const T = new Welt(W), rng = makeRng(seed ^ 0x2f6e2b1), s = hash32(seed) % 50000, zug = style === 'zacken' ? 2 : 1.35, G = Terrain.generate(seed, Math.ceil(W / zug) + 8, 0, style).h, R = new Terrain(W), h = R.h, n = T.n;
    // lange Wellen dazu, damit es auf der großen Fläche Berge und Täler gibt; außer im Inselreich bleibt alles trocken und zu Fuß begehbar
    for (let i = 0; i < n; i++) { const w = noise1((i * STEP) / 1250, s + 9), g = i / zug, a = Math.floor(g), y = G[a] + (G[a + 1] - G[a]) * (g - a) - (w * w * (3 - 2 * w) - 0.3) * 330, t = style === 'inseln' ? 0.75 : 0.26; h[i] = q4(Math.max(330, y > 800 ? 800 + (y - 800) * t : y)); } R.relax(0, n - 1);
    // Inselkette: von jeder kommt man mit dem Seil zur nächsten und vom Boden hinauf; darüber vereinzelt eine zweite Etage
    const land = []; let x = 180 + rng() * 260, vor = null; const boden = (m, a) => { let y = 1e9; for (let i = Math.max(0, Math.round((m - a) / STEP)); i <= Math.min(n - 1, (m + a) / STEP); i += 8) y = Math.min(y, h[i]); return y; };
    while (x < W - 330) {
      const a = 105 + rng() * 135, m = x + a, dick = 46 + rng() * 34 + a * 0.24; if (m + a > W - 150) break; let y = boden(m, a) - dick * 1.3 - 300 - rng() * 180; if (vor) y = clamp(y, vor.y - 190, vor.y + 210); y = Math.max(-460, Math.min(y, boden(m, a) - dick * 1.3 - 285));
      const l = { x: m, y, a, b: dick, k: (rng() * 900) | 0 }; land.push(l); if (vor && rng() < 0.42) { const o = { x: (vor.x + m) / 2 + (rng() - 0.5) * 160, a: 80 + rng() * 80, k: (rng() * 900) | 0 }; o.b = 40 + rng() * 26 + o.a * 0.24; o.y = Math.max(-640, Math.min(vor.y, y) - 250 - rng() * 130); land.push(o); }
      vor = l; x = m + a + 270 + rng() * 270;
    }
    T.land = land; for (let i = 0; i < n; i++) T.s[i] = [h[i], GRUND, NARBE.gras];
    for (const l of land.sort((p, q) => q.y - p.y)) for (let i = Math.max(0, Math.ceil((l.x - l.a) / STEP)); i <= Math.min(n - 1, (l.x + l.a) / STEP); i++) {
      const x = i * STEP, u = (x - l.x) / l.a, u2 = u * u, oben = l.y + (noise1(x / 150, s + l.k) - 0.5) * 44 + u2 * u2 * 30, unten = l.y + l.b * (1 - u2) * (0.6 + 0.75 * noise1(x / 74, s + l.k + 5)) + u2 * 14; if (unten - oben >= 12) T.s[i].unshift(q4(oben), q4(unten), NARBE.gras);
    }
    T._startplaetze(rng, count); return T;
  }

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
        for (let k = 0; k < this.s[i].length; k += 3) { const p = this.platz(i, k, 300); if (!p) continue; const w = d * 0.35 + p.rau * 4 + (k === this.s[i].length - 3 ? 0 : 260) + rng() * 160;   // lieber unten auf dem Boden
          if (w < bs) { bs = w; best = p; } }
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
  /* rutsch: so viel sackt der Boden höchstens nach */
  _schneide(i, a, b, rutsch = 1e9) {
    a = q4(a); b = q4(Math.min(b, FLOOR)); if (b <= a) return; const s = this.s[i], out = []; let neu = false;
    for (let k = 0; k < s.length; k += 3) {
      const p = s[k], q = s[k + 1]; if (q <= a || p >= b) { out.push(p, q, s[k + 2]); continue; } neu = true;
      if (k === s.length - 3) { out.push(q4(Math.min(FLOOR, p + Math.min(rutsch, b - Math.max(a, p)))), q, a - p > 12 ? s[k + 2] : NARBE.kahl); continue; }   // der Boden rutscht nach
      if (a - p >= DUENN) out.push(p, a, s[k + 2]); if (q - b >= DUENN) out.push(b, q, NARBE.kahl);
    }
    if (neu) this.s[i] = out;
  }
  _fuelle(i, a, b, narbe) {
    a = q4(a); b = q4(b); const s = this.s[i], out = []; let da = false;
    for (let k = 0; k < s.length; k += 3) { let p = s[k], q = s[k + 1], g = s[k + 2]; if (q < a - 1 || p > b + 1) { if (!da && p > b) { out.push(a, b, narbe); da = true; } out.push(p, q, g); continue; } if (a < p) g = narbe; a = Math.min(a, p); b = Math.max(b, q); narbe = g; }
    if (!da) { let k = 0; while (k < out.length && out[k] < a) k += 3; out.splice(k, 0, a, b, narbe); } this.s[i] = out;
  }
  /* zu steile Kanten im Boden rutschen nach, wie Terrain.relax */
  _rutsche(i0, i1) {
    i0 = Math.max(0, i0); i1 = Math.min(this.n - 1, i1); const S = this.s, n = i1 - i0 + 1; if (n < 2) return; const h = new Float64Array(n); for (let i = 0; i < n; i++) h[i] = S[i0 + i][S[i0 + i].length - 3]; let lo = n, hi = -1;
    for (let k = 0; k < 10; k++) { let any = false; for (let i = 0; i < n - 1; i++) { const d = h[i + 1] - h[i], m = (Math.abs(d) - MAXSTEP) * 0.5; if (m <= 0) continue; h[i] = q4(d > 0 ? h[i] + m : h[i] - m); h[i + 1] = q4(d > 0 ? h[i + 1] - m : h[i + 1] + m); if (i < lo) lo = i; if (i + 1 > hi) hi = i + 1; any = true; } if (!any) break; }
    for (let i = lo; i <= hi; i++) { const s = S[i0 + i], k = s.length - 3; if (s[k] === h[i]) continue; const t = s.slice(); t[k] = k && h[i] < s[k - 2] + 2 ? s[k - 2] + 2 : h[i]; S[i0 + i] = t; }
  }
  _fertig(x0, y0, x1, y1) { this._rutsche(Math.floor(x0 / STEP) - 30, Math.ceil(x1 / STEP) + 30); if (this.onChange) this.onChange(x0 - 60, y0, x1 + 60, Math.max(y1, y0 + 2 * (y1 - y0))); }
  carve(x, y, r) {
    const i0 = Math.max(0, Math.ceil((x - r) / STEP)), i1 = Math.min(this.n - 1, Math.floor((x + r) / STEP));
    for (let i = i0; i <= i1; i++) { const dx = i * STEP - x, half = Math.sqrt(Math.max(0, r * r - dx * dx)); this._schneide(i, y - half, y + half); } this._fertig(x - r, y - r, x + r, y + r);
  }
  slit(x0, y0, x1, y1, w) {
    const l = Math.min(x0, x1), r = Math.max(x0, x1), m = (y1 - y0) / (Math.abs(x1 - x0) < 1 ? 1 : x1 - x0), half = Math.min(300, w * Math.sqrt(1 + m * m)), oben = Math.min(y0, y1) - w, unten = Math.max(y0, y1) + w;
    const i0 = Math.max(0, Math.ceil((l - w) / STEP)), i1 = Math.min(this.n - 1, Math.floor((r + w) / STEP)); for (let i = i0; i <= i1; i++) { const c = y0 + (i * STEP - x0) * m; this._schneide(i, Math.max(oben, c - half), Math.min(unten, c + half), 70); } this._fertig(l - w, oben, r + w, unten);
  }
  /* Erdwall: wächst aus dem Boden nahe y */
  mound(x, height, w, y) {
    const i0 = Math.max(0, Math.ceil((x - w) / STEP)), i1 = Math.min(this.n - 1, Math.floor((x + w) / STEP));
    for (let i = i0; i <= i1; i++) { const u = (i * STEP - x) / w, k = 1 - u * u, t = this._top(i, y - 50); if (Math.abs(t - y) > 130) continue; this._fuelle(i, t - height * k * k, t + 8, NARBE.kahl); } this._fertig(x - w, y - height - 140, x + w, y + 140);
  }
  flatten() { /* Beben rütteln hier nur, sie glätten nichts */ }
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
