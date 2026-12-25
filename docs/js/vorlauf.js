'use strict';
/* Riesenwelt im Raum: Was der Gastgeber rechnet, kommt beim Mitspieler erst nach einer Viertelsekunde an. Für Kanonen reicht das,
   zum Schwingen am Seil nicht. Darum rechnet jedes Gerät den eigenen Turm selbst schon weiter, mit genau denselben Regeln (seil.js).
   Kommt ein neuer Stand vom Gastgeber, setzt der Turm dort auf, holt die Eingaben seither nach und gleitet in die richtige Stelle. */

const TAKT = TICK * 1000, EIGENES = new Set(['seil', 'hops', 'rums', 'land']);   // diese Geräusche macht der eigene Turm sofort, die vom Gastgeber kämen doppelt

class Vorlauf {
  constructor() {
    this.log = []; this.t = null; this.off = [0, 0]; this.zuletzt = null; this.stand = 0; this.aus = []; this.zeit = 0;
    const s = (this.sim = Object.create(Sim.prototype)); Object.assign(s, { welt: true, live: true, over: false, hp: 1, nr: 0, towers: [], emit: (...e) => { if (!this.stumm) this.aus.push(e); }, hurt() {}, drip() {}, _stampft() {} });
  }
  /* Eingaben mit Uhrzeit merken, sie werden bei jedem neuen Stand noch einmal gebraucht */
  eingabe(jetzt, move, hoch) { const l = this.lage; if (l && l.move === move && l.hoch === hoch) return; this.lage = { t: jetzt, move, hoch }; this.log.push(this.lage); }
  seil(jetzt, ang, art) { this.log.push({ t: jetzt, seil: [ang, art] }); }
  nimm() { const a = this.aus; this.aus = []; return a; }

  _schritt() {
    const t = this.t, s = this.sim; while (this.i < this.log.length && this.log[this.i].t <= this.zeit) { const e = this.log[this.i++]; if (e.seil) s.seil(t, ...e.seil); else { t.move = e.move; t.hoch = e.hoch; } }
    t.px = t.x; t.py = t.y; s.t = this.zeit / 1000; t.walking = false; s._bewege(t, TICK); this.zeit += TAKT;
  }
  _bis(jetzt) { for (let n = 0; this.zeit + TAKT <= jetzt && n < 60; n++) this._schritt(); if (this.zeit + TAKT <= jetzt) this.zeit = jetzt; }
  _ort(jetzt) { const t = this.t, k = clamp((jetzt - this.zeit) / TAKT, 0, 1); return [lerp(t.px ?? t.x, t.x, k), lerp(t.py ?? t.y, t.y, k)]; }
  /* auf dem Stand des Gastgebers aufsetzen: r ist die Zeile aus dem Schnappschuss, ab: der Augenblick, zu dem er bei uns gehört */
  _setze(r, ab) {
    const f = r[10], [vx, vy, L, auf, sinn, hx, hy] = r[15], q = r[14], p = []; if (q) for (let i = 1; i < q.length; i += 2) p.push([q[i], q[i + 1], p.length ? ((sinn >> p.length) & 1 ? 1 : -1) : 0]); let fix = 0; for (let i = 1; i < p.length; i++) fix += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    this.t = { id: r[0], x: r[1] / 10, y: r[2] / 10, vx: vx / 10, vy: vy / 10, alive: true, air: !!(f & 2), jump: false, legs: true, chute: !!(f & 32), gr: f & 512 ? 1 : f & 1024 ? 2 : 0, frozen: 0, tanz: 0, ufo: 0, steam: r[11], fallFrom: r[2] / 10, move: 0, hoch: 0, seil: !q ? null : q[0] ? { st: 1, x: p[0][0], y: p[0][1], p, L: L / 10, fix, auf } : { st: 0, x: p[0][0], y: p[0][1], vx: hx, vy: hy, p: [], L: 0, fix: 0 } };
    this.zeit = ab; this.i = 0; while (this.i < this.log.length && this.log[this.i].t <= ab) { const e = this.log[this.i++]; if (!e.seil) { this.t.move = e.move; this.t.hoch = e.hoch; } }
  }

  /* S: Bild vom Gastgeber (etwas alt). Der eigene Turm darin wird durch den vorausgerechneten ersetzt. */
  bild(S, net, pid, welt, dt, jetzt) {
    const alt = S.towers.find(t => t.id === pid); if (!alt) { this.t = null; return S; } while (this.log.length > 1 && this.log[1].t < jetzt - 2500) { this.log.shift(); if (this.i) this.i--; }
    const neu = net.snaps.at(-1), r = neu?.s[3].find(q => q[0] === pid), s = this.sim, geht = welt.live && r && r[15] && net.up !== undefined && !net.hostPause && !net.lagging() && Math.abs((S.ts ?? 1) - 1) < 0.01 && r[10] & 1 && !(r[10] & (4 | 128 | 2048 | 4096));   // nicht beim Federsprung, gefroren, tanzend oder am UFO
    let ort; if (geht) {
      Object.assign(s, { terrain: welt.terrain, W: welt.terrain.W, g: G * schwere(welt.regel), wind: S.wind, water: S.water }); s.towers = S.towers.filter(t => t !== alt); const ab = neu.t - net.up;
      if (this.t) { s.towers.push(this.t); this._bis(jetzt); s.towers.pop(); } if (this.stand !== neu.t && jetzt - ab < 900) { const vor = this.t ? this._ort(jetzt) : null; this.stand = neu.t; this.stumm = true; this._setze(r, Math.min(ab, jetzt)); s.towers.push(this.t); this._bis(jetzt); s.towers.pop(); this.stumm = false; if (vor) { const n = this._ort(jetzt); this.off[0] += vor[0] - n[0]; this.off[1] += vor[1] - n[1]; } else if (this.zuletzt) { const n = this._ort(jetzt); this.off = [this.zuletzt[0] - n[0], this.zuletzt[1] - n[1]]; } }
      if (this.t) ort = this._ort(jetzt);
    } else if (this.t) { this.t = null; this.off = this.zuletzt ? [this.zuletzt[0] - alt.x, this.zuletzt[1] - alt.y] : [0, 0]; }
    if (Math.hypot(...this.off) > 260) this.off = [0, 0]; const z = Math.exp(-dt * 9); this.off[0] *= z; this.off[1] *= z; const [x, y] = ort || [alt.x, alt.y]; this.zuletzt = [x + this.off[0], y + this.off[1]];
    const t = this.t && ort ? { ...alt, vx: this.t.vx, vy: this.t.vy, air: this.t.air, steam: this.t.steam, walking: this.t.walking, seil: this.t.seil } : { ...alt }; t.x = this.zuletzt[0]; t.y = this.zuletzt[1]; return { ...S, towers: S.towers.map(q => (q === alt ? t : q)) };
  }
}
