'use strict';
/* Jedes Gerät filmt die laufende Runde mit: zwanzigmal je Sekunde den Zustand, dazu alle sichtbaren Ereignisse.
   Nach der Runde nennt der Gastgeber nur die Nummer des besten Schusses. Die Wiederholung entsteht hier, ohne neue Daten.
   Wer mittendrin dazukam und den Schuss nicht gesehen hat, bekommt nur den Text. */

const STUMM = new Set(['', 'roster', 'inv', 'amm', 'phase', 'cfg', 'end', 'go', 'sync', 'round', 'flood', 'final', 'schuss', 'crate', 'szene', 'gel']);
const TURMFELDER = ['id', 'x', 'y', 'ang', 'pow', 'hp', 'maxHp', 'shield', 'cool', 'coolMax', 'alive', 'geist', 'air', 'jump', 'legs', 'chute', 'walking', 'frozen', 'steam', 'vx', 'gr', 'tanz', 'ufo', 'bau', 'hilfe', 'seil'];

class Film {
  constructor() { this.start(null); }
  start(rund, packed, tote) { this.rund = rund; this.packed = packed; this.tote = (tote || []).map(([id, x, y]) => [-1, id, x, y]); this.bilder = []; this.evs = []; this.luecken = []; this.t = 0; this.lauf = null; }
  /* Riesenwelt nach einem Beitritt mitten in der Runde: die Krater kommen in Stücken nach */
  gelaende(s) { if (!Array.isArray(this.packed)) this.packed = []; this.packed.push(s); }
  /* t: Uhr der Simulation, falls vorhanden; sonst wird mitgezählt */
  uhr(t, dt) { if (this.lauf) return; this.t = t ?? this.t + dt; }
  luecke() { if (!this.lauf) this.luecken.push(this.t); }
  ereignis(ev, rx, ry) { if (!this.rund || this.lauf || STUMM.has(ev[0])) return; this.evs.push([this.t, ev]); if (ev[0] === 'die' && rx) this.tote.push([this.t, ev[1], rx, ry]); else if (ev[0] === 'auf') this.tote.push([this.t, ev[1], 0]); }
  bild(S) {
    if (!this.rund || this.lauf) return; const l = this.bilder.at(-1); if (l && this.t - l.t < 0.05) return;
    this.bilder.push({ t: this.t, w: S.wind, n: S.water, T: S.towers.map(t => { const o = {}; for (const f of TURMFELDER) o[f] = t[f]; if (t.seil) o.seil = { st: t.seil.st, x: t.seil.x, y: t.seil.y, p: t.seil.p.map(p => [p[0], p[1]]) }; return o; }), G: S.shots.map(s => [s.id, s.k, s.o, s.x, s.y, s.vx, s.vy]), K: S.crates.map(k => ({ id: k.id, x: k.x, y: k.y, air: k.air, art: k.art })), H: S.huehner.map(h => ({ id: h.id, x: h.x, y: h.y, st: h.st, dir: h.dir })), U: S.ufo && { x: S.ufo.x, y: S.ufo.y, st: S.ufo.st, ziel: S.ufo.ziel } });
  }

  /* Wiederholung einlegen. Liefert false, wenn der Schuss nicht auf dem Film ist. */
  los(view, b) {
    const e = b && this.rund && this.evs.find(([, ev]) => (ev[0] === 'fire' && ev[7] === b.nr) || (['spuk', 'huhn', 'wumms'].includes(ev[0]) && ev[4] === b.nr)); if (!e || this.bilder.length < 3) return false;
    const t0 = e[0], von = Math.max(t0 - 0.4, this.bilder[0].t); if (this.luecken.some(t => t > von && t < t0 + b.flug + 1)) return false;
    this.lauf = { b, huhn: e[1][0] === 'huhn' ? e[1][1] : -1, t0, t: von, i: 0, plan: regie(b.flug), mein: new Set(), alt: new Set(this._zustand(von).shots.map(s => s.id)) };
    view.newRound(this.rund, this.packed); this._spulen(view, von); view.regie = { x: b.x, y: b.y, z: 1 }; this._kamera(view, this._zustand(von)); return true;
  }
  /* Gelände und Ruinen still bis zum Zeitpunkt nachziehen */
  _spulen(view, bis) {
    const L = this.lauf; for (; L.i < this.evs.length && this.evs[L.i][0] < bis; L.i++) { const ev = this.evs[L.i][1]; if (ev[0] === 'op') view.terrain.apply(ev.slice(1)); else if (ev[0] === 'hut') { view.krone = ev[1]; view.narr = ev[2]; } else if (ev[0] === 'wetter') view.wetter(ev[1]); }
    for (const [t, id, x, y] of this.tote) if (t < bis) { const v = view._v(id); v.dead = !!x; v.rx = x; v.ry = y; } view.ruhe(this._zustand(Math.min(bis, this.bilder.at(-1).t)).water);
  }
  vor(view, dt) {
    const L = this.lauf, u = L.t - L.t0, v = (L.plan.find(p => u < p[1]) || L.plan.at(-1))[2]; L.t = Math.min(L.t + dt * v, this.bilder.at(-1).t);
    for (; L.i < this.evs.length && this.evs[L.i][0] <= L.t; L.i++) view.handle(this.evs[L.i][1]);
    const S = this._zustand(L.t); S.ts = v; this._kamera(view, S); return S;
  }
  ende(view) { if (!this.lauf) return; this._spulen(view, Infinity); view.regie = null; this.lauf = null; this.rund = null; }

  /* erst der Schütze, dann der Schuss, dann der Einschlag */
  _kamera(view, S) {
    const L = this.lauf, b = L.b, u = L.t - L.t0, F = view.regie, t = S.towers.find(q => q.id === b.o), mit = S.shots.filter(s => s.o === b.o && s.k !== 'flamme' && !L.alt.has(s.id) && (L.mein.has(s.id) || (u < 0.25 && L.mein.add(s.id)) || (s.k === 'tropfen' && b.id === 'regen') || (s.k === 'paket' && b.id === 'luftpost'))); let x = b.x, y = b.y, z = 1.15;
    const h = L.huhn >= 0 && S.huehner.find(q => q.id === L.huhn);
    if (h && u < b.flug - 0.02) { x = h.x; y = h.y - 20; z = 1.1; } else if (u < 0.12 && t) { x = t.x; y = t.y - 60; z = 1; } else if (u < b.flug - 0.02) { z = 1; if (mit.length) { x = mit.reduce((n, s) => n + s.x, 0) / mit.length; y = mit.reduce((n, s) => n + s.y, 0) / mit.length; const k = sat(1 - (b.flug - u) / 0.5) * 0.6; x = lerp(x, b.x, k); y = lerp(y, b.y, k); } }
    F.x = x; F.y = y; F.z = z;
  }
  _zustand(t) {
    const B = this.bilder; let i = this.lauf?.j || 0; if (!B[i] || B[i].t > t) i = 0; while (i + 1 < B.length && B[i + 1].t <= t) i++; if (this.lauf) this.lauf.j = i;
    const a = B[i], b = B[i + 1] || a, k = b === a ? 0 : sat((t - a.t) / (b.t - a.t)), d = t - a.t;
    const towers = a.T.map(p => { const q = b.T.find(o => o.id === p.id) || p; if (Math.abs(q.x - p.x) > 90) return { ...p }; return { ...p, x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), ang: lerp(p.ang, q.ang, k), cool: q.cool > p.cool ? p.cool : lerp(p.cool, q.cool, k) }; });
    const spaet = new Map(b.G.map(s => [s[0], s])), shots = [], leg = (s, x, y) => shots.push({ id: s[0], k: s[1], o: s[2], x, y, vx: s[5], vy: s[6] });
    for (const s of a.G) { const n = spaet.get(s[0]); spaet.delete(s[0]); if (n) leg(n, lerp(s[3], n[3], k), lerp(s[4], n[4], k)); else if (k < 0.7) leg(s, s[3] + s[5] * d, s[4] + s[6] * d); }
    if (b !== a) for (const s of spaet.values()) if (k > 0.3) leg(s, s[3] - s[5] * (b.t - t), s[4] - s[6] * (b.t - t));
    const huehner = a.H.map(h => { const q = b.H.find(o => o.id === h.id); return q ? { ...h, x: lerp(h.x, q.x, k), y: lerp(h.y, q.y, k) } : h; }), ufo = a.U && b.U ? { ...a.U, x: lerp(a.U.x, b.U.x, k), y: lerp(a.U.y, b.U.y, k) } : a.U;
    return { towers, shots, crates: a.K, huehner, ufo, wind: lerp(a.w, b.w, k), water: lerp(a.n, b.n, k), ts: 1, phase: 'schuss' };
  }
}
