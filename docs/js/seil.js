'use strict';
/* Alles, was es nur in den Riesenwelten gibt: laufen und hüpfen zwischen Boden und Inseln, das Ninja-Seil, Rückstoß
   und die Waffen mit eigener Lunte (Super-Banane, Heilige Granate, Dynamit, Schaf).
   Gehört zur Schlacht (Sim). Bestimmend ist der Gastgeber, für den eigenen Turm rechnet jedes Gerät schon voraus (vorlauf.js). */

const SEIL = { max: 980, min: 62, v: 3400, einholen: 420, kraft: 640, zug: 1.65, dampf: 12, absprung: 1.08 };   // Reichweite, kürzestes Seil, Tempo des Hakens, Einholen je Sekunde, Schwung, Schwere am Seil, Dampf je Schuss, Tempo beim Loslassen
const RUMPF = 44 + LEGLIFT, UMFANG = 30;   // Schwerpunkt über den Füßen und Radius, mit dem ein Turm anstößt
const BANINI = { n: 6, r: 80, d: 36, warte: 4.5 }, LUNTE = { banane: 5.5, granate: 7, dynamit: 4, schaf: 9 };
const ZUENDBAR = new Set(['banane', 'banini', 'schaf']);   // darauf wartet der zweite Druck auf Feuer
const VORGABE = { banane: 1, dynamit: 2, schaf: 2, portal: 1 };   // gibt es zum Start obendrauf

Object.assign(Sim.prototype, {
  _rumpf(t) { return (RUMPF - (t.legs ? 0 : LEGLIFT)) * WUCHS[t.gr][0]; },
  /* irgendein trockener Platz zum Stehen, oben: möglichst auf einer Insel */
  _irgendwo(luft = 120, oben) {
    const T = this.terrain; for (let v = 0; v < 60; v++) { const i = Math.round((160 + this.rng() * (this.W - 320)) / STEP), k = ((this.rng() * T.s[i].length) / 3) | 0; if (oben && k * 3 === T.s[i].length - 3 && v < 40) continue; const p = T.platz(i, k * 3, luft); if (p && p.rau < 60 && !this.towers.some(t => Math.abs(t.x - p.x) < 95 && Math.abs(t.y - p.y) < 160)) return p; } return null;
  },
  _schaetze(n) { for (let i = 0; i < n; i++) { const p = this._irgendwo(120, i % 3 > 0); if (p) this.crates.push({ id: this.nid++, x: p.x, y: p.y, air: false, art: this.rng() < 0.2 ? 1 + ((this.rng() * 2) | 0) : 0 }); } },
  /* freie Stelle für einen Turm nahe (x,y); y sind die Füße */
  _freieStelle(x, y) { const T = this.terrain; for (const [a, b] of [[0, 0], [0, -34], [40, -10], [-40, -10], [0, -70], [70, -30], [-70, -30], [0, 60], [0, -120], [0, 110]]) { const nx = clamp(x + a, 40, this.W - 40); if (!T.normale(nx, y + b - RUMPF, UMFANG + 2) && !T.fest(nx, y + b - RUMPF)) return [nx, y + b]; } return [clamp(x, 40, this.W - 40), T.boden(x, y)]; },

  /* --- Laufen, Hüpfen, Fliegen -------------------------------------- */
  _bewege(t, dt) {
    const frei = this.live && t.frozen <= 0 && !(t.tanz > 0), mv = frei ? t.move : 0, ho = frei ? t.hoch : 0;
    if (t.seil?.st === 0) this._hakenFliegt(t, dt);
    if (t.air) this._fliegt(t, dt, mv, ho); else this._geht(t, dt, mv, ho);
    if (!t.alive) return; t.steam = Math.min(100, t.steam + (t.air ? (t.seil ? 7 : 11) : 24) * dt);
    if (t.y > this.water + 30 + LEGLIFT) this.drip(t, this.hp * 0.2, dt, -1, 'wasser');
  },
  _geht(t, dt, mv, ho) {
    const T = this.terrain, g = T.fuss(t.x, 22, t.y); if (g - t.y > 7) { Object.assign(t, { air: true, vy: 0, vx: t.lauf || 0, fallFrom: t.y }); return; } if (g > t.y - 44) t.y = g; t.lauf = 0;
    if (ho < 0 && this.t > (t.huepfT || 0)) { t.huepfT = this.t + 0.5; Object.assign(t, { air: true, jump: false, vy: -300, vx: mv * 175, y: t.y - 3, fallFrom: t.y }); this.emit('hops', t.id, Math.round(t.x), Math.round(t.y)); return; }
    if (!mv) return; const sl = (T.fuss(t.x + mv * 14, 10, t.y) - t.y) / 14, sp = 150 * clamp(1 + sl * 0.42, 0.3, 1.25) * WUCHS[t.gr][3], nx = clamp(t.x + mv * sp * dt, 34, this.W - 34);
    if (sl < -2.8 || T.fest(nx + mv * 27, t.y - 62) || T.fest(nx + mv * 22, t.y - 104)) return;
    if (this.towers.some(o => o !== t && o.alive && Math.abs(o.x - nx) < 60 && Math.abs(o.x - nx) < Math.abs(o.x - t.x) && Math.abs(o.y - t.y) < 100)) return;
    t.x = nx; t.lauf = mv * sp; const h = T.fuss(nx, 22, t.y); if (h - t.y < 7) t.y = h; t.walking = true;
  },
  _fliegt(t, dt, mv, ho) {
    const T = this.terrain, S = t.seil?.st === 1 ? t.seil : null, hb = this._rumpf(t), nass = t.y - 40 > this.water;
    t.vy += this.g * dt * (nass ? 0.35 : S ? SEIL.zug : 1);   // am Seil zieht es stärker, sonst schwingt man wie in Honig
    t.vx += this.wind * (S ? 0.12 : 0.25) * dt;
    if (S) {
      if (!T.normale(S.p[0][0], S.p[0][1], 9)) { this._seilLos(t); return; }   // der Halt wurde weggesprengt
      const P = S.p.at(-1), dx = t.x - P[0], dy = t.y - hb - P[1], d = Math.sqrt(dx * dx + dy * dy) || 1, k = mv * SEIL.kraft * this._schub(t, mv, dx, dy, d) * dt; if (S.auf && (ho || S.L <= S.auf + 1)) S.auf = 0; if (S.auf) ho = -1;   // frisch angehängt: von selbst hochziehen, bis der Schwung frei über den Boden geht
      t.vx += (dy / d) * k; t.vy -= (dx / d) * k;
      S.L = clamp(S.L + ho * SEIL.einholen * dt, SEIL.min + S.fix, SEIL.max); const z = 1 - (mv ? 0.1 : 0.34) * dt; t.vx *= z; t.vy *= z;
    } else {
      if (t.chute && !t.jump) t.vy = Math.min(t.vy, 95); if (mv && Math.abs(t.vx + mv * 7) < Math.max(230, Math.abs(t.vx))) t.vx += mv * 420 * dt;
      if (!t.jump) t.vx *= 1 - 0.12 * dt;
    }
    if (nass) { const z = 1 - 2.2 * dt; t.vx *= z; t.vy *= z; }
    const v = Math.sqrt(t.vx * t.vx + t.vy * t.vy); if (v > 1300) { t.vx *= 1300 / v; t.vy *= 1300 / v; }
    const n = Math.max(1, Math.ceil((v * dt) / 7)), h = dt / n;
    for (let i = 0; i < n; i++) {
      t.x += t.vx * h; t.y += t.vy * h; if (S) this._halten(t, S, hb, ho);
      if (t.x < 34) { t.x = 34; t.vx = Math.abs(t.vx) * 0.4; } if (t.x > this.W - 34) { t.x = this.W - 34; t.vx = -Math.abs(t.vx) * 0.4; }
      this._anstossen(t, hb, S ? 0.5 : 0.22); if (S) this._umwickeln(t, S, hb); t.fallFrom = Math.min(t.fallFrom, t.y);
      if (t.vy <= 0 && !S) continue; const g = T.fuss(t.x, 22, t.y); if (t.y < g || g < t.y - 40) continue;
      if (S) { t.y = g; if (t.vy > 0) t.vy *= -0.2; t.vx *= 1 - 5 * h; continue; }
      this._landet(t, g); return;
    }
    if (S) { const g = T.fuss(t.x, 22, t.y); S.steht = Math.abs(g - t.y) < 9 && Math.abs(t.vx) + Math.abs(t.vy) < 130 && ho >= 0 ? (S.steht || 0) + dt : 0; if (S.steht > 0.35) { t.y = g; this._seilLos(t); Object.assign(t, { air: false, vx: 0, vy: 0 }); return; } }   // wer wieder steht, braucht kein Seil mehr
    if (S) { const P = S.p.at(-1), d = Math.hypot(t.x - P[0], t.y - hb - P[1]); if (d > S.L - S.fix + 5) S.L = Math.min(SEIL.max, S.fix + d); }   // klemmt der Turm, gibt das Seil nach
  },
  _landet(t, g) {
    const v = t.vy, fall = (v * v) / (2 * this.g); Object.assign(t, { y: g, air: false, vx: 0, vy: 0 });
    if (t.jump) { this._stampft(t); return; } if (v < 190) return; this.emit('land', t.id, Math.round(Math.min(fall, 200)));
    if (fall > 460 && !t.chute) { const k = t.lastHit >= 0 && this.t - t.lastHitT < 6; this.nr = k ? t.lastNr : 0; this.hurt(t, Math.min(25, (fall - 460) * 0.07), k ? t.lastHit : -1, 'sturz'); this.nr = 0; }
  },
  /* der Rumpf stößt an Wände und Decken */
  _anstossen(t, hb, federn) {
    const T = this.terrain, R = UMFANG * WUCHS[t.gr][0]; let a = null; for (let k = 0; k < 8; k++) { const n = T.normale(t.x, t.y - hb, R); if (!n) break; if (n[2] > 14) { t.y -= 9; a = [0, -1]; continue; } t.x += n[0] * 2.5; t.y += n[1] * 2.5; a = n; }
    if (!a) return; const w = t.vx * a[0] + t.vy * a[1]; if (w >= 0) return; t.vx -= (1 + federn) * w * a[0]; t.vy -= (1 + federn) * w * a[1]; if (w < -230) this.emit('rums', t.id, Math.round(t.x), Math.round(t.y - hb), Math.round(-w));
  },
  /* Eine Explosion schubst jeden, der danebensteht. An der Kante ist das gefährlicher als der Schaden. */
  _wucht(t, x, y, r, k) {
    if (t.ufo || t.shield > 0 || t.frozen > 0) return; const dx = t.x - x, dy = t.y - 60 - y, d = Math.sqrt(dx * dx + dy * dy) || 1, v = 330 * Math.min(1, k * 1.2) * Math.min(1.7, Math.sqrt(r / 60)) / Math.sqrt(WUCHS[t.gr][0]);
    if (!t.air) { t.air = true; t.y -= 2; t.vx = t.vy = 0; t.fallFrom = t.y; } t.jump = false; t.vx += (dx / d) * v; t.vy += (dy / d) * v * 0.8 - v * 0.45;
  },

  /* --- Ninja-Seil ---------------------------------------------------
     t.seil: st 0 Haken fliegt (x, y, vx, vy), 1 hängt. p: Knickpunkte vom Haken bis zum letzten [x, y, Drehsinn], L: Länge, fix: davon hinter dem letzten Knick, auf: bis hierher zieht es von selbst.
     art: 0 im Wechsel an und los, 1 ebenso mit Zielhilfe, 2 nur loslassen, 3 nur werfen (mit Zielhilfe) */
  seil(t, ang = t.ang, art = 0) {
    if (!this.welt || !t.alive || !this.live || t.frozen > 0 || t.ufo) return false; if (t.seil) { this._seilLos(t); if (art < 3) return true; t.seilT = 0; } else if (art === 2) return false;
    if (t.steam < SEIL.dampf || this.t < (t.seilT || 0)) return false; t.steam -= SEIL.dampf; t.seilT = this.t + 0.1; if (art) ang = this._halt(t, ang); const a = rad(ang), c = Math.cos(a), s = -Math.sin(a);
    t.seil = { st: 0, x: t.x + c * 20, y: t.y - this._rumpf(t) + s * 20, vx: c * SEIL.v, vy: s * SEIL.v, p: [], L: 0, fix: 0 }; this.emit('seil', t.id, 1, Math.round(t.x), Math.round(t.y - 80)); return true;
  },
  /* Zielhilfe: Ist in dieser Richtung nichts zum Festhalten, nimmt der Haken die nächstliegende, in der etwas ist */
  _halt(t, ang) { return seilHalt(this.terrain, t.x, t.y - this._rumpf(t), ang) ?? ang; },
  _seilLos(t) { if (!t.seil) return; const hing = t.seil.st === 1; t.seil = null; t.seilT = this.t + 0.05; t.fallFrom = t.y; if (hing) { t.vx *= SEIL.absprung; t.vy *= t.vy < 0 ? SEIL.absprung : 1; if (Math.abs(t.vx) > 150) t.vy -= 45; } if (hing) this.emit('seil', t.id, 0, Math.round(t.x), Math.round(t.y - 80)); },
  _hakenFliegt(t, dt) {
    const S = t.seil, T = this.terrain, hb = this._rumpf(t), n = 10, x = t.x, y = t.y - hb; for (let i = 0; i < n; i++) {
      S.x += (S.vx * dt) / n; S.y += (S.vy * dt) / n; const dx = S.x - x, dy = S.y - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > SEIL.max || S.x < 0 || S.x > this.W || S.y > this.water) { t.seil = null; t.seilT = this.t + 0.12; this.emit('seil', t.id, 3, Math.round(S.x), Math.round(S.y)); return; }
      if (!T.fest(S.x, S.y)) continue;
      S.x -= S.vx * 0.0016; S.y -= S.vy * 0.0016; Object.assign(S, { st: 1, p: [[S.x, S.y, 0]], L: Math.max(SEIL.min, d * 0.97), fix: 0 }); S.auf = this._freiSchwung(t, S, hb); if (S.L < S.auf) { S.L = S.auf; S.auf = 0; }   // sehr nah am Halt: etwas Leine geben, an 80 Punkten Seil schwingt nichts
     
      if (!t.air) Object.assign(t, { air: true, vx: t.lauf || 0, vy: -40, y: t.y - 2 }); t.jump = false; t.fallFrom = t.y; this.emit('seil', t.id, 2, Math.round(S.x), Math.round(S.y)); return;
    }
  },
  /* Pfeil halten holt Schwung wie auf der Schaukel: kräftig schieben, solange es in diese Richtung geht, beim Zurückschwingen fast nur laufen lassen,
     und ganz vorn aufhören. Sonst klebt man schräg unter der Insel, statt zu schwingen. */
  _schub(t, mv, dx, dy, d) { const v = (t.vx * dy - t.vy * dx) / d, vorn = (dx * mv) / d; return dy < 0 ? 0.35 : v * mv < (vorn > 0.12 ? 45 : -30) ? 0.12 : clamp((0.93 - vorn) * 4, 0, 1); },
  /* So kurz muss das Seil sein, damit man unter dem Haken durchschwingt, ohne am Boden zu schleifen */
  _freiSchwung(t, S, hb) { const T = this.terrain, [px, py] = S.p[0], r = px < t.x ? -1 : 1; let g = this.water; for (let d = -120; d <= 280; d += 40) { const b = T.boden(clamp(px + d * r, 0, this.W), Math.max(py + 60, t.y - 40)); if (b > py + 160) g = Math.min(g, b); } return Math.max(150, Math.min(g - py - hb - 36, S.L * 0.86)); },
  /* Länge einhalten: Das Seil zieht, schiebt aber nicht */
  _halten(t, S, hb, ho) {
    const P = S.p.at(-1), l = S.L - S.fix, dx = t.x - P[0], dy = t.y - hb - P[1], d = Math.sqrt(dx * dx + dy * dy) || 1; if (d <= l) return; const a = dx / d, b = dy / d;
    t.x = P[0] + a * l; t.y = P[1] + b * l + hb; let r = t.vx * a + t.vy * b; const zug = ho < 0 ? -SEIL.einholen : 0, m = Math.min(1.02, d / l); t.vx = (t.vx - r * a) * m; t.vy = (t.vy - r * b) * m; r = Math.min(r, zug); t.vx += r * a; t.vy += r * b;
  },
  /* um Kanten legt sich das Seil herum und löst sich beim Zurückschwingen wieder */
  _umwickeln(t, S, hb) {
    const T = this.terrain, cx = t.x, cy = t.y - hb;
    while (S.p.length > 1) {
      const B = S.p.at(-1), A = S.p.at(-2), k = (B[0] - A[0]) * (cy - A[1]) - (B[1] - A[1]) * (cx - A[0]), l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (k * B[2] > -l && T.normale(B[0], B[1], 12)) break; S.p.pop(); S.fix -= l;
    }
    const P = S.p.at(-1), dx = cx - P[0], dy = cy - P[1], d = Math.sqrt(dx * dx + dy * dy); if (d < 40 || S.p.length > 9) return; const ux = dx / d, uy = dy / d; let a = -1, b = -1;
    for (let q = 14; q < d - 26; q += 5) { if (T.fest(P[0] + ux * q, P[1] + uy * q)) { if (a < 0) a = q; b = q; } else if (a >= 0) break; } if (a < 0) return;
    const s = Math.sign(dx * t.vy - dy * t.vx) || 1, m = (a + b) / 2; let x = P[0] + ux * m, y = P[1] + uy * m; for (let q = 0; q < 26 && T.fest(x, y); q++) { x += uy * s * 2; y -= ux * s * 2; }   // zurück auf die Seite, von der das Seil kam
    const l = Math.hypot(x - P[0], y - P[1]); if (l < 12 || S.L - S.fix - l < 30) return; S.p.push([x, y, s]); S.fix += l;
  },

  /* --- Geschosse mit Lunte ------------------------------------------- */
  _wirf(t, id, mx, my, cx, cy, v) {
    if (id === 'dynamit') this._shot(id, t.id, t.x + cx * 34, t.y - this._rumpf(t) + cy * 20, t.vx + cx * v * 0.16, t.vy + cy * v * 0.16);   // fällt vor die Füße, auch vom Seil herab
    else if (id === 'schaf') this._shot(id, t.id, mx, my, cx * v * 0.5, cy * v * 0.5, { dir: cx < 0 ? -1 : 1, rt: 0 });
    else this._shot(id, t.id, mx, my, cx * v, cy * v);
  },
  /* Feuer noch einmal gedrückt: Banane platzt, kleine Bananen knallen, Schaf knallt */
  zuend(t) {
    if (!t.alive || !this.live) return false; const m = this.shots.filter(s => s.o === t.id && !s.dead && ZUENDBAR.has(s.k)), gross = m.filter(s => s.k !== 'banini' && s.age > 0.18); if (gross.length) { for (const s of gross) { this.nr = s.nr; if (s.k === 'banane') this._platzt(s); else this._knallt(s); } this.nr = 0; return true; }
    const klein = m.filter(s => s.age > 0.3 && s.zt === undefined); klein.forEach((s, i) => { s.zt = i * 0.1; }); return klein.length > 0;
  },
  _platzt(s) {
    s.dead = true; const x = Math.round(s.x), y = Math.round(s.y); this.emit('platz', x, y); this.explode(x, y, 46, 18, 'banane', s.o);
    for (let i = 0; i < BANINI.n; i++) { const a = Math.PI * (0.12 + (0.76 * i) / (BANINI.n - 1)), v = 300 + this.rng() * 150; this._shot('banini', s.o, s.x, s.y - 14, Math.cos(a) * v + s.vx * 0.25, -Math.sin(a) * v + Math.min(0, s.vy * 0.2)); }
  },
  _knallt(s) { s.dead = true; const it = s.k === 'banini' ? BANINI : ITEMS[s.k]; this.explode(s.x, s.y, it.r, it.d, s.k, s.o); },
  _stepLunte(s, dt) {
    const T = this.terrain, R = s.k === 'banini' ? 8 : 11; if (s.zt !== undefined && (s.zt -= dt) <= 0) { this._knallt(s); return; }
    if (s.k === 'banini' ? s.age > BANINI.warte : s.age > LUNTE[s.k]) { if (s.k === 'banane') this._platzt(s); else this._knallt(s); return; }
    if (s.y > this.water + 8) { s.dead = true; this.emit('splash', Math.round(s.x), Math.round(this.water)); return; } if (s.x < -300 || s.x > this.W + 300) { s.dead = true; return; }
    if (s.k === 'schaf' && s.mode === 1) { this._schafLauf(s, dt); return; }
    s.vy += this.g * dt; s.vx += this.wind * 0.4 * dt; const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy), n = Math.max(1, Math.ceil((v * dt) / 6)), h = dt / n;
    for (let i = 0; i < n; i++) {
      s.x += s.vx * h; s.y += s.vy * h; const a = T.normale(s.x, s.y, R); if (!a) continue; for (let k = 0; k < 6; k++) { s.x += a[0] * 2; s.y += a[1] * 2; if (!T.normale(s.x, s.y, R)) break; }
      const w = s.vx * a[0] + s.vy * a[1]; if (w >= 0) continue; if (s.k === 'schaf' && a[1] < -0.35) { s.mode = 1; s.vx = s.vy = 0; s.sprung = 0; return; }
      const e = { banane: 0.62, banini: 0.55, granate: 0.42, dynamit: 0.12 }[s.k] || 0.3; if (w < -110) this.emit(s.k === 'granate' ? 'bounce' : 'hopp', Math.round(s.x), Math.round(s.y)); s.vx -= (1 + e) * w * a[0]; s.vy -= (1 + e) * w * a[1]; const z = s.k === 'dynamit' ? 0.6 : 0.88; s.vx *= z; s.vy *= z; s.n++;
      // Die Granate wartet, bis sie liegt, dann singt sie kurz
      if (s.k === 'granate' && !s.sang && (s.n > 5 || w > -60)) { s.sang = true; s.zt = 1.5; this.emit('singt', Math.round(s.x), Math.round(s.y)); }
    }
  },
  /* Das Schaf läuft los, hüpft über alles, was im Weg steht, und dreht um, wenn es nicht weitergeht */
  _schafLauf(s, dt) {
    const T = this.terrain, g = T.boden(s.x, s.y - 14) - 11; s.rt += dt; if (g - s.y > 12) { s.mode = 0; s.vx = s.dir * 150; s.vy = 0; return; } s.y = g;
    const vor = T.boden(s.x + s.dir * 13, s.y - 12) - 11; s.vx = s.dir * 170; s.vy = 0;
    if (s.y - vor > 17 || T.fest(s.x + s.dir * 14, s.y - 12)) { if (s.rx !== undefined && Math.abs(s.rx - s.x) < 24 && ++s.sprung > 1) { s.dir = -s.dir; s.sprung = 0; } s.rx = s.x; s.mode = 0; s.vx = s.dir * 130; s.vy = -330; s.y -= 6; this.emit('maeh', Math.round(s.x), Math.round(s.y)); return; }
    s.x += s.dir * 170 * dt; if (s.rt > 1.6) { s.rt = 0; if (this.rng() < 0.5) this.emit('maeh', Math.round(s.x), Math.round(s.y)); }
  },
});

/* Halt möglichst genau in Richtung ang, sonst der nächste daneben, sonst der beste auf dieser Seite */
const seilHalt = (T, x, y, ang) => { for (const d of [0, 5, -5, 10, -10, 16, -16, 23, -23, 31, -31]) { const a = rad(ang + d), l = T.strahl(x, y, Math.cos(a), -Math.sin(a), SEIL.max - 20, 9); if (l > 70) return ang + d; } return seilWahl(T, x, y, Math.cos(rad(ang)) < 0 ? -1 : 1, ang, true); };
/* Der beste Halt vom Punkt (x,y) aus, als Winkel; null: nichts in Reichweite. dir −1/1: schräg voraus in diese Richtung (rundum: notfalls auch zurück), 0: möglichst nah am Winkel ang.
   Am Handy zielt damit der Seilknopf von selbst. */
const seilWahl = (T, x, y, dir, ang = 90, rundum = false) => {
  let best = null, bs = 1e9; for (let w = 16; w <= 164; w += 4) { const a = rad(w), l = T.strahl(x, y, Math.cos(a), -Math.sin(a), SEIL.max - 24, 12); if (l < 110 || l * Math.sin(a) < 80) continue; const vorn = dir > 0 ? w : 180 - w; if (dir && vorn > 100 && !rundum) continue; const s = (dir ? Math.abs(vorn - 52) * 3 + (vorn > 96 ? 260 : 0) : Math.abs(w - ang) * 4) + Math.abs(l - 400) * 0.35 + (l < 210 ? 140 : 0); if (s < bs) { bs = s; best = w; } }
  // von einer Insel aus liegt die nächste oft auf gleicher Höhe oder etwas tiefer: dann eben flach hinüber, aber nur über einen Abgrund hinweg
  if (best === null) for (const w of [12, 8, 4, 0, -4, -8, -12, -17, -22]) for (const q of dir ? [dir] : [1, -1]) { const c = q * Math.cos(rad(w)), s = -Math.sin(rad(w)), l = T.strahl(x, y, c, s, SEIL.max - 24, 12); if (l < 200) continue; let tief = false; for (let d = 60; d < l && !tief; d += 30) tief = T.boden(x + c * d, y + s * d) > y + 260; if (tief) return q > 0 ? w : 180 - w; }
  return best;
};

/* Halt schräg voraus. Zurück nur, wenn unten Wasser ist: Sonst reißt es einen aus dem Flug nach hinten, sobald man an einer Insel vorbei ist. */
const seilVoraus = (T, x, y, dir, water) => seilWahl(T, x, y, dir, 90, T.boden(x, y) > water - 30);

/* --- Computergegner in der Riesenwelt ---------------------------------
   Kommt niemand in Reichweite, geht es los: laufen, hüpfen und am Seil Richtung Gegner. */
Object.assign(Bot.prototype, {
  _reise(sim, me, dt, act) {
    const T = sim.terrain, R = this.reise ||= { an: false, t: 0, dir: 1, hang: 0, pause: 0, steht: 0, x: me.x, x0: me.x, satt: 0 }; me.hoch = 0; if (me.frozen > 0 || me.ufo) return;
    const nass = me.y > sim.water - 50, z = sim.foes(me).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0]; if (!z) return;
    const dir = Math.sign(z.x - me.x) || 1, S = me.seil; R.pause -= dt; R.satt -= dt;
    if (S?.st === 1) {   // mitschwingen, etwas einholen, loslassen, wenn der Flug im Trockenen endet
      R.hang += dt; const P = S.p.at(-1), l = S.L - S.fix, vorn = (me.x - P[0]) * R.dir; me.move = R.dir; me.hoch = R.hang < 0.5 || me.y > sim.water - 200 || l > 380 ? -1 : 0; if (R.hang < 0.4) return;
      const L = this._flug(sim, me), gut = L && (L.x - me.x) * R.dir > -40; if ((gut && vorn > l * 0.3 && me.vx * R.dir > 60) || (R.hang > 2.6 && L) || R.hang > 7) { act.seil(me.ang); R.hang = 0; R.pause = 0.15; } else if (R.hang > 3.4) { me.move = me.vx > 0 ? 1 : -1; me.hoch = -1; } return;   // sonst Schwung holen
    }
    R.hang = 0; if (S) return;
    if (me.air) { me.move = R.dir; if (R.pause < 0 && me.steam > SEIL.dampf && me.vy > 20 && !this._flug(sim, me)) { R.pause = 0.2; if (!this._wurf(sim, me, R.dir, act)) this._wurf(sim, me, -R.dir, act); } return; }
    if (nass) { R.dir = this._trocken(sim, me); me.move = R.dir; if (R.pause < 0) { R.pause = 0.4; if (!this._wurf(sim, me, R.dir, act) && !this._wurf(sim, me, -R.dir, act)) me.hoch = -1; } return; }
    const weit = Math.abs(z.x - me.x) > 2700; if (!R.an) { if ((weit || this.blind > 1) && R.satt < 0) Object.assign(R, { an: true, t: 5, dir, x0: me.x, x: me.x, steht: 0 }); else { R.dir = dir; return; } }
    // unterwegs: zu Fuß, über Hindernisse und Abgründe am Seil, aber nicht blind aufs Meer hinaus
    if ((R.t -= dt) < 0 || Math.abs(me.x - R.x0) > (weit ? 1500 : 420)) { R.an = false; R.satt = 2.5; this.blind = 0; return; }
    const tief = T.boden(clamp(me.x + R.dir * 70, 0, sim.W), me.y - 40), kante = tief > sim.water - 30 || tief - me.y > 260; me.move = kante ? 0 : R.dir; if ((R.steht += dt) > 0.5) { R.fest = Math.abs(me.x - R.x) < 40; R.x = me.x; R.steht = 0; }
    if (R.pause < 0 && me.steam > 45 && (kante || R.fest)) { R.pause = 0.5; let meer = 0; for (let d = 120; d < 900; d += 60) if (T.boden(clamp(me.x + R.dir * d, 0, sim.W), me.y - 300) > sim.water - 40) meer++; if (meer > 6 || !this._wurf(sim, me, R.dir, act)) { if (R.fest) { me.hoch = -1; R.fest = false; } if (kante) { R.dir = -R.dir; R.t -= 1.5; } } }
  },
  /* Wohin geht der Flug ohne Seil? null: ins Wasser */
  _flug(sim, me) { const T = sim.terrain; let x = me.x, y = me.y, vy = me.vy; for (let i = 0; i < 70; i++) { vy += sim.g * 0.06; x = clamp(x + me.vx * 0.06, 34, sim.W - 34); y += vy * 0.06; if (y > sim.water - 35) return null; if (vy > 0 && T.fest(x, y)) return { x, y }; } return null; },
  _frei(sim, me, t) { const y = sim.pivotY(me), dx = t.x - me.x, dy = t.y - 46 - y, d = Math.hypot(dx, dy); return sim.terrain.strahl(me.x + (dx / d) * 60, y + (dy / d) * 60, dx / d, dy / d, d - 100, 12) < 0; },
  _trocken(sim, me) { let b = 1, bs = 1e9; for (const d of [-1, 1]) for (let q = 80; q < 700; q += 60) { const x = clamp(me.x + d * q, 0, sim.W), s = q + (sim.terrain.boden(x, me.y - 200) > sim.water - 60 ? 900 : 0); if (s < bs) { bs = s; b = d; } } return b; },
  /* Wohin mit dem Haken? Schräg nach oben Richtung Ziel, irgendwo muss Erde sein. */
  _wurf(sim, me, dir, act) {
    const T = sim.terrain, x = me.x, y = me.y - sim._rumpf(me); let best = null, bs = 1e9;
    for (const w of [38, 46, 54, 62, 70, 80, 90]) { const a = rad(dir > 0 ? w : 180 - w), d = T.strahl(x, y, Math.cos(a), -Math.sin(a), SEIL.max - 30, 12); if (d < 110) continue; const s = Math.abs(w - 52) * 4 + Math.abs(d - 430) * 0.5 + Math.random() * 60; if (s < bs) { bs = s; best = dir > 0 ? w : 180 - w; } }
    if (best === null || !act.seil(best)) return false; this.reise.dir = dir; return true;
  },
  /* Banane und Schaf im richtigen Augenblick zünden */
  _zuenden(sim, me, act) {
    const m = sim.shots.filter(s => s.o === me.id && ZUENDBAR.has(s.k) && s.zt === undefined); if (!m.length) return; const nah = (s, r) => sim.foes(me).some(f => Math.hypot(f.x - s.x, f.y - 50 - s.y) < r) && Math.hypot(me.x - s.x, me.y - 50 - s.y) > 150;
    if (m.some(s => (s.k === 'banane' && s.age > 0.8 && nah(s, 170)) || (s.k === 'schaf' && s.age > 0.6 && nah(s, 80)) || (s.k === 'banini' && s.age > 0.7 && nah(s, 85)))) act.zuend();
  },
});
