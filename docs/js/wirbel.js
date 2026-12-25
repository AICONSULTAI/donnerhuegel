'use strict';
/* Alles Verrückte auf dem Hügel: Meteoriten, explosive Hühner, das UFO, Pilze und der Tanzzwang.
   Gehört zur Schlacht (Sim), läuft also nur beim Gastgeber und meldet alles Sichtbare als Ereignis. */

const UFO_HOCH = 255, seil = t => 62 + 108 * WUCHS[t.gr][0];   // Flughöhe über dem Boden, Abstand vom UFO bis zu den Füßen des Entführten

Object.assign(Sim.prototype, {
  _wirbelStart(n, ufo) {
    this.huehner = []; this.ufo = null; this.ufoT = ufo ? 14 + this.rng() * 18 : Infinity; this.meteorT = 1.5; this.huhnSoll = this.regel === 'huehner' ? n : 0; this.huhnT = 4;
    if (this.welt) { for (let i = 0; i < n * 3; i++) { const p = this._irgendwo(80); if (p) this._huhn(p.x, p.y); } return; }
    for (let i = 0; i < n; i++) for (let k = 0; k < 12; k++) {
      const x = 60 + this.rng() * (this.W - 120); if (this.terrain.at(x) > this.water - 30 || this.towers.some(t => Math.abs(t.x - x) < 95)) continue;
      this._huhn(x, this.terrain.at(x)); break;
    }
  },
  _stepWirbel(dt) {
    if (this.live && !this.over) {
      if (this.regel === 'meteor' && (this.meteorT -= dt) < 0) this._meteor();
      if (this.huhnSoll && (this.huhnT -= dt) < 0) { this.huhnT = 3.5; if (this.huehner.length < this.huhnSoll) { const x = 60 + this.rng() * (this.W - 120); this._huhn(x, this.welt ? this.terrain.at(x) - 500 : -40); } }   // Nachschub flattert vom Himmel
      if ((this.ufoT -= dt) < 0) this._ufoKommt();
    }
    for (const h of this.huehner) if (!h.dead) this._stepHuhn(h, dt);
    if (this.huehner.some(h => h.dead)) this.huehner = this.huehner.filter(h => !h.dead);
    if (this.ufo) this._stepUfo(this.ufo, dt);
  },
  /* jede Explosion scheucht Hühner auf und kann das UFO treffen */
  _wirbelBoom(x, y, r, d, src) {
    for (const h of this.huehner) if (!h.dead && h.st < 2) {
      const dx = h.x - x, q = Math.hypot(dx, h.y - 10 - y); if (q < r * 1.3 + 45) this._scheuche(h, Math.sign(dx) || 1, 1.25 - q / (r * 2.4 + 90), src);
    }
    const u = this.ufo; if (u && Math.hypot(Math.max(0, Math.abs(u.x - x) - 55), u.y - y) < r * 0.9 + 14) this._ufoAu(d, src);
  },

  /* --- Meteoriten --------------------------------------------------- */
  _meteor() {
    this.meteorT = 0.9 + this.rng() * 1.1; const a = this.alive(), t = this.rng() < 0.4 && a.length ? a[(this.rng() * a.length) | 0] : null;
    const x = t ? t.x + (this.rng() * 2 - 1) * 170 : 40 + this.rng() * (this.W - 80), v = (this.rng() * 2 - 1) * 200; this._shot('meteor', -1, x - v * 1.5, this.welt ? this.terrain.at(clamp(x, 0, this.W)) - 1000 : -280, v, 330);
  },

  /* --- Hühner --------------------------------------------------------
     st: 0 läuft, 1 pickt, 2 fliegt gackernd und platzt bei der Landung */
  _huhn(x, y) { this.huehner.push({ id: this.nid++, x, y, vx: 0, vy: 0, st: 0, dir: this.rng() < 0.5 ? 1 : -1, t: this.rng() * 3, o: -1, nr: 0, age: 0 }); },
  _scheuche(h, dir, kraft, src) {
    const k = clamp(kraft, 0.35, 1); if (src >= 0 && this.bank.huhn) this.bank.huhn(src);
    Object.assign(h, { st: 2, age: 0, o: src, nr: this.nr, dir, vx: dir * (110 + this.rng() * 260) * k, vy: -(300 + this.rng() * 260) * k, y: h.y - 4 }); this.emit('huhn', h.id, Math.round(h.x), Math.round(h.y), this.nr);
  },
  _stepHuhn(h, dt) {
    const T = this.terrain;
    if (h.st === 2) {
      h.age += dt; h.vy += this.g * dt; h.vx += this.wind * 0.6 * dt;
      for (let i = 0; i < 2; i++) {
        h.x += (h.vx * dt) / 2; h.y += (h.vy * dt) / 2; if (h.x < 6 || h.x > this.W - 6) { h.x = clamp(h.x, 6, this.W - 6); h.vx *= -0.6; }
        if (h.y > this.water + 12) { h.dead = true; this.emit('splash', Math.round(h.x), Math.round(this.water)); return; }
        if (h.y >= T.boden(h.x, h.y) || (h.age > 0.12 && this._hitTower(h, h.x, h.y))) { h.dead = true; this.nr = h.nr; this.explode(h.x, h.y - 6, HUHN.r, HUHN.d, 'huhn', h.o); this.nr = 0; return; }
      }
      return;
    }
    const g = T.boden(h.x, h.y - 18);
    if (h.y < g - 4) { h.vy = Math.min(h.vy + 260 * dt, 95); h.y = Math.min(g, h.y + h.vy * dt); return; }
    h.y = g; h.vy = 0; if (h.y > this.water + 4) { h.dead = true; this.emit('splash', Math.round(h.x), Math.round(this.water)); return; }
    if ((h.t -= dt) < 0) { h.st = h.st ? 0 : 1; h.t = h.st ? 0.7 + this.rng() * 1.2 : 1.2 + this.rng() * 3; if (!h.st && this.rng() < 0.45) h.dir = -h.dir; }
    if (h.st === 0) { const x = h.x + h.dir * 27 * dt, v = T.boden(clamp(h.x + h.dir * 16, 0, this.W), h.y - 30); if (x < 24 || x > this.W - 24 || v > this.water - 12 || Math.abs(v - g) > 34) h.dir = -h.dir; else h.x = x; }
    // wer mit Beinen hineinläuft, kickt es weg
    for (const t of this.towers) if (t.alive && t.walking && Math.abs(t.x - h.x) < 34 * WUCHS[t.gr][0] && Math.abs(t.y - h.y) < 40 && (h.x - t.x) * t.move > -6) { this._salve(t, 'huhn'); this._scheuche(h, t.move, 1, t.id); h.vx = t.move * (230 + this.rng() * 170); this.nr = 0; return; }
    for (const s of this.shots) if (s.k === 'flamme' && Math.abs(s.x - h.x) < 22 && Math.abs(s.y - h.y) < 26) { this.nr = s.nr; this._scheuche(h, this.rng() < 0.5 ? 1 : -1, 0.8, s.o); this.nr = 0; return; }
  },

  /* --- UFO -----------------------------------------------------------
     st: 0 kommt, 1 Strahl an, 2 trägt jemanden, 3 setzt ab, 5 haut ab, 6 stürzt ab */
  _ufoKommt() {
    const a = this.story ? this.alive().filter(t => t.held) : this.alive().filter(t => !this.welt || this.terrain.at(t.x) > t.y - 90); if (this.welt && !a.length) { this.ufoT = 6; return; } this.ufoT = Infinity; if (a.length < (this.story || this.welt ? 1 : 2)) return;
    const t = this.rng() < 0.5 ? a.sort((p, q) => q.hp - p.hp)[0] : a[(this.rng() * a.length) | 0], dir = this.rng() < 0.5 ? 1 : -1;
    this.ufo = { x: this.welt ? t.x - dir * 1700 : dir > 0 ? -200 : this.W + 200, y: this._ufoHoehe(t.x), vx: 0, vy: 0, st: 0, t: 0, ziel: t.id, hx: 0, lp: UFO.lp, src: -1 }; this.emit('ufo', t.id);
  },
  _ufoHoehe(x, h = UFO_HOCH) { let g = this.water; for (let d = -60; d <= 60; d += 30) g = Math.min(g, this.terrain.at(clamp(x + d, 0, this.W))); return this.welt ? g - h : Math.max(70, g - h); },
  _stepUfo(u, dt) {
    u.t += dt; const t = this.tower(u.ziel), zu = (x, y, v) => { const dx = x - u.x; u.vx += (clamp(dx * 2.6, -v, v) - u.vx) * Math.min(1, dt * 5); u.x += u.vx * dt; u.y += (y - u.y) * Math.min(1, dt * 2.6); return Math.abs(dx); };
    if (u.st < 4 && (!t || !t.alive)) { u.st = 5; u.t = 0; }
    if (u.st === 0) {
      if (this.over) u.st = 5; else if (zu(t.x, this._ufoHoehe(t.x), 430) < 14) { u.st = 1; u.t = 0; this.emit('strahl', t.id); }
    } else if (u.st === 1) {   // Weglaufen hilft, wenn man Beine hat
      const d = zu(t.x, this._ufoHoehe(t.x), 95); if (this.over || d > 70) { u.st = 5; u.t = 0; }
      else if (u.t > 1.3) { u.st = 2; u.t = 0; u.hx = this._ablage(t); t.ufo = true; t.seil = null; t.air = true; t.jump = false; t.vx = t.vy = 0; }
    } else if (u.st === 2) {
      const d = u.t < 0.9 ? (u.vx *= 1 - 4 * dt, 1e9) : zu(u.hx, Math.min(this._ufoHoehe(u.x + Math.sign(u.hx - u.x) * 70), this._ufoHoehe(u.x)), 330); this._haengt(t, u, dt); if (d < 12) { u.st = 3; u.t = 0; }
    } else if (u.st === 3) {
      zu(u.hx, this._ufoHoehe(u.hx, seil(t) + 88), 60); this._haengt(t, u, dt); if (u.t > 1.1) { this._loslassen(t); u.st = 5; u.t = 0; this.emit('plumps', t.id); }
    } else if (u.st === 5) { u.vx += (u.x < this.W / 2 ? -1 : 1) * 300 * dt; u.x += u.vx * dt; u.y -= (60 + 260 * u.t) * dt; if (this.welt ? u.t > 3.6 : u.y < -260) this.ufo = null; }
    else {
      u.vy += G * dt; u.x = clamp(u.x + u.vx * dt, 30, this.W - 30); u.y += u.vy * dt; const g = Math.min(this.terrain.boden(u.x, u.y), this.water);
      if (u.y > g - 8) {
        this.ufo = null; this.nr = u.nr; this.explode(u.x, g, 88, 30, 'ufo', u.src); this.nr = 0;
        for (const s of [-1, 1]) { const c = { id: this.nid++, x: clamp(u.x + s * 46, 40, this.W - 40), y: g - 120, air: true, art: 0 }; this.crates.push(c); this.emit('crate', c.id); }
      }
    }
  },
  /* Der Entführte baumelt im Strahl. Schießen darf er dabei. */
  _haengt(t, u, dt) { t.x += (u.x - t.x) * Math.min(1, dt * 9); t.y += (u.y + seil(t) - t.y) * Math.min(1, dt * (u.st === 2 && u.t < 0.9 ? 3 : 7)); t.vx = u.vx; t.vy = 0; t.air = true; t.fallFrom = t.y; },
  _loslassen(t) { t.ufo = false; t.vx = clamp(t.vx, -80, 80); t.vy = 0; t.fallFrom = t.y; },
  /* ein trockener, freier Platz ein gutes Stück weiter */
  _ablage(t) {
    let best = t.x, bs = -1e9; for (let i = 0; i < 24; i++) { const x = this.welt ? clamp(t.x + (this.rng() * 2 - 1) * 1600, 80, this.W - 80) : 80 + this.rng() * (this.W - 160), d = Math.abs(x - t.x), nah = Math.min(...this.towers.filter(o => o !== t && o.alive).map(o => Math.abs(o.x - x))); const s = (d < 130 ? -700 : d < 260 ? d - 400 : 0) + (nah < 110 ? -500 : 0) + (this.terrain.at(x) > this.water - 50 ? -900 : 0) + this.rng() * 200; if (s > bs) { bs = s; best = x; } } return best;
  },
  _amUfo(s) { const u = this.ufo; return u.st < 6 && s.k !== 'meteor' && ((s.x - u.x) / 66) ** 2 + ((s.y - u.y) / 27) ** 2 < 1; },
  _ufoAu(d, src) {
    const u = this.ufo; if (!u || u.st > 5 || d < 5) return; u.lp -= d; if (src >= 0) u.src = src; this.emit('ufoau', Math.round(u.x), Math.round(u.y)); if (u.lp > 0) return;
    const t = this.tower(u.ziel); if (t?.ufo) this._loslassen(t); Object.assign(u, { st: 6, t: 0, vy: -90, nr: this.nr }); this.emit('ufoweg', src, Math.round(u.x), Math.round(u.y)); if (src >= 0 && this.bank.ufo) this.bank.ufo(src);
  },

  /* --- Pilze und Tanz ------------------------------------------------ */
  pilz(t, art) { t.gr = art; t.grT = PILZ.dauer; this.emit('gross', t.id, art); if (this.bank.pilz) this.bank.pilz(t.id, art); return PILZ.n[art] + '!'; },
  _disco(x, y, o) {
    this.explode(x, y, ITEMS.disco.r, ITEMS.disco.d, 'disco', o); this.emit('disco', Math.round(x), Math.round(y));
    for (const t of this.towers) if (t.alive && t.shield <= 0 && this._dist(t, x, y) < DISCO.r) {
      t.tanz = DISCO.dauer; t.takt = 0; t.schritt = this.rng() < 0.5 ? 1 : -1; if (t.id !== o) { if (o >= 0 && !this.mates(o, t)) { t.lastHit = o; t.lastHitT = this.t; } if (this.bank.tanz) this.bank.tanz(o, t.id); }
    }
  },
  /* im Takt links, rechts, links: wer an der Kante tanzt, tanzt hinunter */
  _tanzen(t, dt) {
    t.tanz -= dt; t.takt -= dt; if (t.takt > 0 || t.air || t.frozen > 0 || t.ufo) return;
    t.takt = 0.48; t.schritt = -t.schritt; Object.assign(t, { air: true, jump: false, vy: -112, vx: t.schritt * (70 + this.rng() * 40), fallFrom: t.y, y: t.y - 2 });
  },
});
