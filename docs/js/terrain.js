'use strict';
/* Gelände als Höhenprofil (y zeigt nach unten). Jede Änderung ist eine kleine Operation,
   die auf allen Geräten in derselben Reihenfolge läuft und dasselbe Ergebnis liefert. */

const STEP = 2;          // Weltmaß je Spalte
const WATER = 905;       // Wasserspiegel zu Rundenbeginn
const FLOOR = 1090;      // tiefer lässt sich nicht graben
const MAXSTEP = 6.5;     // steilere Kanten rutschen nach
const q4 = v => Math.round(v * 4) / 4;

const STYLES = ['sanft', 'zacken', 'tafel', 'inseln', 'kessel'];

class Terrain {
  constructor(W) {
    this.W = W;
    this.n = Math.floor(W / STEP) + 1;
    this.h = new Float32Array(this.n);
    this.onCut = null;    // (i, oben, schnitt, neuOben) – nur für die Darstellung
    this.onChange = null; // (i0, i1)
  }

  static generate(seed, W, count, style) {
    const T = new Terrain(W), h = T.h, rng = makeRng(seed);
    const s = hash32(seed) % 100000;
    for (let i = 0; i < T.n; i++) {
      const x = i * STEP;
      const big = fbm1(x / 430, s, 2), mid = fbm1(x / 170, s + 50, 3), fine = fbm1(x / 46, s + 90, 2);
      let y;
      if (style === 'zacken') {
        const r = 1 - Math.abs(2 * noise1(x / 260, s) - 1);
        y = 870 - r * r * 400 - mid * 130 - fine * 26;
      } else if (style === 'tafel') {
        const v = big * 4.2, f = v - Math.floor(v), e = f < 0.62 ? 0 : (f - 0.62) / 0.38;
        y = 960 - (Math.floor(v) + e * e * (3 - 2 * e)) * 128 - mid * 60 - fine * 12;
      } else if (style === 'inseln') {
        const r = noise1(x / 300, s);
        y = 1010 - r * 430 - mid * 90 - fine * 18;
      } else if (style === 'kessel') {
        const u = (2 * x) / W - 1;
        y = 905 - u * u * 330 - big * 170 - mid * 80 - fine * 16;
      } else {
        y = 930 - big * 430 - mid * 90 - fine * 12;
      }
      h[i] = clamp(1010 - (1010 - y) * 0.82, 505, 1010);
    }
    // Startplätze: gleichmäßig verteilt, leicht verwackelt, eingeebnet und trocken
    const margin = 135, gap = (W - 2 * margin) / Math.max(1, count - 1);
    T.spawns = [];
    for (let k = 0; k < count; k++) {
      const x = Math.round(clamp(margin + k * gap + (rng() - 0.5) * gap * 0.34, margin, W - margin));
      const c = Math.round(x / STEP);
      let sum = 0, m = 0;
      for (let i = c - 22; i <= c + 22; i++) { sum += h[clamp(i, 0, T.n - 1)]; m++; }
      const y = clamp(sum / m, 545, WATER - 75);
      const R = 90;
      for (let i = Math.max(0, c - R); i <= Math.min(T.n - 1, c + R); i++) {
        const d = Math.abs(i - c), u = d < 20 ? 0 : (d - 20) / (R - 20);
        h[i] = lerp(y, h[i], u * u * (3 - 2 * u));
      }
      T.spawns.push(x);
    }
    for (let i = 0; i < T.n; i++) h[i] = q4(h[i]);
    T.relax(0, T.n - 1);
    return T;
  }

  at(x) {
    const f = clamp(x / STEP, 0, this.n - 1.001), i = f | 0;
    return this.h[i] + (this.h[i + 1] - this.h[i]) * (f - i);
  }
  /* mittlere Höhe unter einer Standfläche */
  foot(x, half) {
    return (this.at(x - half) + this.at(x - half * 0.5) + this.at(x) + this.at(x + half * 0.5) + this.at(x + half)) / 5;
  }
  slope(x) { return (this.at(x + 8) - this.at(x - 8)) / 16; }
  /* Dieselben Fragen mit Höhenangabe. Hier egal, in den Riesenwelten (welt.js) gibt es mehrere Böden übereinander. */
  boden(x) { return this.at(x); }
  fuss(x, half) { return this.foot(x, half); }
  hang(x) { return this.slope(x); }
  fest(x, y) { return y >= this.at(x); }

  _cut(i, a, b) {
    const top = this.h[i];
    if (b <= top) return;
    const c = a > top ? a : top;
    const nt = q4(Math.min(FLOOR, top + (b - c)));
    if (nt <= top) return;
    if (this.onCut) this.onCut(i, top, c, nt);
    this.h[i] = nt;
  }
  carve(x, y, r) {
    const i0 = Math.max(0, Math.ceil((x - r) / STEP)), i1 = Math.min(this.n - 1, Math.floor((x + r) / STEP));
    for (let i = i0; i <= i1; i++) {
      const dx = i * STEP - x, half = Math.sqrt(Math.max(0, r * r - dx * dx));
      this._cut(i, y - half, y + half);
    }
    this.relax(i0 - 30, i1 + 30);
  }
  /* gerader Schnitt (Lichtlanze) */
  slit(x0, y0, x1, y1, w) {
    const l = Math.min(x0, x1), r = Math.max(x0, x1);
    const m = (y1 - y0) / (Math.abs(x1 - x0) < 1 ? 1 : x1 - x0);
    const half = Math.min(70, w * Math.sqrt(1 + m * m));
    const i0 = Math.max(0, Math.ceil(l / STEP)), i1 = Math.min(this.n - 1, Math.floor(r / STEP));
    for (let i = i0; i <= i1; i++) { const yc = y0 + (i * STEP - x0) * m; this._cut(i, yc - half, yc + half); }
    this.relax(i0 - 30, i1 + 30);
  }
  mound(x, height, w) {
    const i0 = Math.max(0, Math.ceil((x - w) / STEP)), i1 = Math.min(this.n - 1, Math.floor((x + w) / STEP));
    for (let i = i0; i <= i1; i++) {
      const u = (i * STEP - x) / w, k = 1 - u * u;
      const nt = q4(Math.max(330, this.h[i] - height * k * k));
      if (this.onCut) this.onCut(i, this.h[i], -1, nt);
      this.h[i] = nt;
    }
    this.relax(i0 - 30, i1 + 30);
  }
  flatten(x, w) {
    const i0 = Math.max(4, Math.ceil((x - w) / STEP)), i1 = Math.min(this.n - 5, Math.floor((x + w) / STEP));
    const src = this.h.slice(Math.max(0, i0 - 4), i1 + 5), o = Math.max(0, i0 - 4);
    for (let i = i0; i <= i1; i++) {
      let s = 0;
      for (let k = -4; k <= 4; k++) s += src[i + k - o];
      this.h[i] = q4(s / 9);
    }
    if (this.onChange) this.onChange(i0, i1);
  }
  relax(i0, i1) {
    const h = this.h;
    i0 = Math.max(0, i0); i1 = Math.min(this.n - 1, i1);
    for (let k = 0; k < 10; k++) {
      let any = false;
      for (let i = i0; i < i1; i++) {
        const d = h[i + 1] - h[i];
        if (d > MAXSTEP) { const m = (d - MAXSTEP) * 0.5; h[i] = q4(h[i] + m); h[i + 1] = q4(h[i + 1] - m); any = true; }
        else if (d < -MAXSTEP) { const m = (-d - MAXSTEP) * 0.5; h[i] = q4(h[i] - m); h[i + 1] = q4(h[i + 1] + m); any = true; }
      }
      if (!any) break;
    }
    if (this.onChange) this.onChange(i0, i1);
  }
  /* Operation aus dem Ereignisstrom anwenden */
  apply(op) {
    switch (op[0]) {
      case 'c': this.carve(op[1], op[2], op[3]); break;
      case 's': this.slit(op[1], op[2], op[3], op[4], op[5]); break;
      case 'm': this.mound(op[1], op[2], op[3]); break;
      case 'f': this.flatten(op[1], op[2]); break;
    }
  }
  checksum() {
    let c = 0;
    for (let i = 0; i < this.n; i++) c = hash32(c ^ (this.h[i] * 4 + i * 31));
    return c;
  }
  /* verlustfrei gepackt: Differenzen als Varint, dann Base64 */
  pack() {
    const out = []; let prev = 0;
    for (let i = 0; i < this.n; i++) {
      const v = Math.round(this.h[i] * 4), d = v - prev; prev = v;
      let z = d >= 0 ? d * 2 : -d * 2 - 1;
      while (z > 127) { out.push((z & 127) | 128); z >>>= 7; }
      out.push(z);
    }
    let s = '';
    for (const b of out) s += String.fromCharCode(b);
    return btoa(s);
  }
  static unpack(W, str) {
    const T = new Terrain(W), s = atob(str);
    let i = 0, prev = 0, z = 0, sh = 0;
    for (let k = 0; k < s.length && i < T.n; k++) {
      const b = s.charCodeAt(k);
      z |= (b & 127) << sh;
      if (b & 128) { sh += 7; continue; }
      prev += z & 1 ? -((z + 1) >> 1) : z >> 1;
      T.h[i++] = prev / 4; z = 0; sh = 0;
    }
    return T;
  }
}
