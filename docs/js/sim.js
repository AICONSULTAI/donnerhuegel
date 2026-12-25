'use strict';
/* Die Schlacht in Echtzeit. Läuft nur beim Gastgeber, kennt keine Grafik und keinen Ton.
   Alles Sichtbare geht als Ereignis über emit() hinaus. */

const G = 430, VMAX = 1010, TICK = 1 / 60;
const BODY_W = 30, BODY_H = 92, PIVOT = 62, BARREL = 50, LEGLIFT = 36;
const SHIELD_R = 80;
const HOCH = 235, GEIST_V = 270;   // so hoch und so schnell schweben Geister
const WEITER = 1.2;   // in den Riesenwelten fliegt alles weiter
const HART = 0.6;   // wie stark der tiefe Boden mit dem Leben mithält
const rad = d => (d * Math.PI) / 180;

class Sim {
  /* bank: { take(pid,id):bool, damage(src,dst,n,cause), kill(src,dst,cause), loot(pid), geist(pid):bool, tanz(src,dst), huhn(pid), ufo(pid) }
     regel, huehner, ufo, narr: siehe wirbel.js. story: { n: Zahl der Startplätze, platz: [Platz je Spieler, -1 = kommt erst später] }, siehe geschichte.js. players[i].plus/flink: Faktor für Leben und Ladezeit im kleineren Team */
  constructor({ seed, W, style, players, bank, floodAt = 85, hp = LEBEN0, crates = true, wind0 = 0, regel = '', huehner = 0, ufo = false, narr = -1, story = null, gross = 0 }) {
    this.W = W; this.bank = bank; this.out = [];
    this.story = story; this.ziel = null; this.fokus = -1; this.welt = gross > 0; this.vm = VMAX * (this.welt ? WEITER : 1); this.terrain = (this.welt ? Welt : Terrain).generate(seed, W, story ? story.n : players.length, style);
    this.rng = makeRng(seed ^ 0x5bd1e995);
    this.t = 0; this.live = false; this.over = false; this.winner = -1;
    this.water = WATER; this.floodAt = floodAt; this.flooding = false;
    this.wind = wind0; this.windGoal = wind0; this.windT = 14;
    this.shots = []; this.holes = []; this.quakes = []; this.planes = []; this.crates = [];
    this.crateT = crates ? 11 : Infinity;
    this.nid = 1; this.hp = hp;
    this.regel = regel; this.g = G * schwere(regel); this.narr = narr; this.siegteam = 0;
    this.salven = []; this.nr = 0;   // jeder Schuss bekommt eine Nummer; was gerade passiert, zählt für die Nummer in nr
    const order = story ? story.platz : this._shuffle([...players.keys()]);
    this.towers = players.map((p, i) => this._turm(p, order[i] >= 0 ? this.terrain.spawns[order[i]] : -600, order[i] >= 0));
    this._wirbelStart(huehner, ufo); if (this.welt) this._schaetze(Math.round(W / 900));
  }
  /* da: steht schon auf dem Hügel, sonst kommt er erst später */
  _turm(p, x, da) {
    const e = p.equip || {}, gr = p.riese ? 1 : 0, hp = Math.round(this.hp * (1 + (e.mauer ? ITEMS.mauer.hp : 0)) * (p.plus || 1));
    return {
      id: p.id, team: p.team || 0, x, y: this.terrain.foot(x, 22), vx: 0, vy: 0, air: false, fallFrom: 0, jump: false,
      ang: x < this.W / 2 ? 55 : 125, pow: 55, move: 0, hp, maxHp: hp, acc: 0, accSrc: -1, accT: 0,
      shield: 0, shieldT: 0, cool: 0, coolMax: 1, frozen: 0, weapon: 'kugel',
      legs: !!e.beine || this.welt, scope: !!e.rohr, chute: !!e.schirm, tempo: (e.lader ? 0.66 : 1) * (p.flink || 1),
      steam: 100, walking: false, alive: da, geist: false, rx: da ? 0 : -600, lastHit: -1, lastHitT: -99, lastNr: 0,
      gr, grT: gr ? Infinity : 0, stamm: gr, tanz: 0, takt: 0, schritt: 1, ufo: false,
      held: !!this.story && p.team === 1 && !p.fig, bau: 0, hilfe: false, beine: !!e.beine,
      seil: null, hoch: 0,   // Ninja-Seil, siehe seil.js. hoch: -1 hüpfen oder einholen, 1 Seil auslassen
    };
  }
  _shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (this.rng() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  emit(...ev) { this.out.push(ev); }
  op(...o) { this.terrain.apply(o); this.emit('op', ...o); }
  /* Je mehr Leben, desto länger die Runde und desto mehr wird gegraben. Damit nicht alle im Meer landen,
     bevor ihnen das Leben ausgeht, wird der Boden zum Wasser hin hart. Oben bleiben die Krater, wie sie sind. */
  crater(x, y, r) {
    const hard = 1 + (this.hp / 100 - 1) * HART, over = clamp(y + r - (WATER - 90), 0, r); r = Math.round(r - over + over / hard);
    if (r > 5) this.op('c', x, y, r);
  }
  tower(id) { return this.towers.find(t => t.id === id); }
  alive() { return this.towers.filter(t => t.alive); }
  mates(src, t) { return t.team > 0 && src >= 0 && src !== t.id && this.tower(src)?.team === t.team; }
  /* alle, die t noch schlagen muss */
  foes(t) { return this.towers.filter(o => o.alive && o !== t && !(t.team && o.team === t.team)); }
  pivotY(t) { return t.y - (PIVOT + (t.legs ? LEGLIFT : 0)) * WUCHS[t.gr][0]; }
  muzzle(t, ang = t.ang) {
    const a = rad(ang), l = BARREL * WUCHS[t.gr][0];
    return [t.x + Math.cos(a) * l, this.pivotY(t) - Math.sin(a) * l];
  }

  /* --- Befehle ------------------------------------------------------ */
  fire(t, id) {
    const it = ITEMS[id];
    if (!it || !it.reload || !t.alive || !this.live || t.cool > 0 || t.frozen > 0) return false;
    if (id === 'feder' && t.air) return false;
    if (!this.bank.take(t.id, id)) return false;
    if (t.tanz > 0) t.ang = clamp(t.ang + (this.rng() * 2 - 1) * 17, -30, 210);   // beim Tanzen zielt keiner gerade
    t.cool = t.coolMax = it.reload * t.tempo;
    const a = rad(t.ang), cx = Math.cos(a), cy = -Math.sin(a), v = (this.vm * Math.max(8, t.pow)) / 100;
    const [mx, my] = this.muzzle(t); this._salve(t, id);
    this.emit('fire', t.id, id, Math.round(mx), Math.round(my), Math.round(t.ang * 10) / 10, Math.round(t.pow), this.nr);
    this._abschuss(t, id, mx, my, cx, cy, v); this.nr = 0;
    return true;
  }
  _abschuss(t, id, mx, my, cx, cy, v) {
    if (id === 'lanze') { this._beam(t, mx, my, cx, cy); return; }
    if (id === 'feder') {
      t.air = true; t.sprungNr = this.nr; t.jump = true; t.fallFrom = t.y; t.y -= 3;
      t.vx = cx * v * 0.72; t.vy = cy * v * 0.72;
      return;
    }
    if (id === 'drilling') {
      for (const off of [-3.2, 0, 3.2]) {
        const b = rad(t.ang + off);
        this._shot('drilling', t.id, mx, my, Math.cos(b) * v, -Math.sin(b) * v);
      }
      return;
    }
    if (this.welt) this._wirf(t, id, mx, my, cx, cy, v); else this._shot(id, t.id, mx, my, cx * v, cy * v);
  }
  /* Buch führen: was aus einem Schuss wird, entscheidet über den Schuss der Runde und die Spaßpreise */
  _salve(t, id) {
    this.nr = this.salven.length + 1;
    this.salven.push({ nr: this.nr, o: t.id, id, t0: this.t, x0: t.x, dmg: 0, selbst: 0, mate: 0, opfer: [], tot: 0, hin: false, weit: 0, top: 0, th: 0, x: 0, y: 0 });
  }
  _buche(t, amt) {
    const s = this.salven[this.nr - 1]; if (!s) return; const hin = t.hp <= 0;
    if (t.id === s.o) { s.selbst += amt; if (hin) s.hin = true; }
    else if (this.mates(s.o, t)) { s.mate += amt; if (!s.opfer.includes(t.id)) s.opfer.push(t.id); }
    else { s.dmg += amt; if (!s.opfer.includes(t.id)) s.opfer.push(t.id); if (hin) s.tot++; s.weit = Math.max(s.weit, Math.abs(t.x - s.x0)); }
    const k = amt + (hin ? 200 : 0); if (k > s.top) { s.top = k; s.th = this.t - s.t0; s.x = Math.round(t.x); s.y = Math.round(t.y - 46); }
  }

  /* --- Geister ------------------------------------------------------ */
  /* Ein ausgeschiedener Mitspieler schwebt über dem Hügel. Gewinnen kann er nicht mehr, ärgern schon. */
  erwecke(t) {
    if (t.alive || t.geist) return;
    Object.assign(t, { geist: true, vx: 0, move: 0, cool: 1.6, coolMax: 1.6, steam: 100 * (1 - SPUK.start / SPUK.wind) });
  }
  _stepGeist(t, dt) {
    if (this.live) { t.cool = Math.max(0, t.cool - dt); t.steam = Math.min(100, t.steam + (100 * dt) / SPUK.wind); }
    t.vx += (t.move * GEIST_V * (this.welt ? 2 : 1) - t.vx) * Math.min(1, dt * 7); t.x += t.vx * dt;
    if (t.x < 30 || t.x > this.W - 30) { t.x = clamp(t.x, 30, this.W - 30); t.vx = 0; }
    if (this.welt) { t.y = clamp(t.y + t.hoch * GEIST_V * 2 * dt, HIMMEL + 200, this.water - 90); return; }   // in der Riesenwelt schwebt er durch alles hindurch
    let g = this.water; for (let d = -80; d <= 80; d += 40) g = Math.min(g, this.terrain.at(clamp(t.x + d, 0, this.W)));
    t.y += (Math.max(290, g - HOCH) - t.y) * Math.min(1, dt * 2.4);
  }
  spuk(t) {
    if (!t.geist || !this.live || this.over || t.cool > 0) return false;
    t.cool = t.coolMax = SPUK.reload; this._salve(t, 'spuk');
    this.emit('spuk', t.id, Math.round(t.x), Math.round(t.y), this.nr);
    this._shot('spuk', t.id, t.x, t.y + 14, t.vx * 0.8, 50); this.nr = 0; return true;
  }
  /* dreht den Wind; danach müssen auch die anderen Geister wieder Luft holen */
  drehe(t) {
    if (!t.geist || !this.live || this.over || t.steam < 100) return false;
    this.windGoal = -(Math.sign(this.windGoal) || 1) * (34 + ((this.rng() * 13) | 0)); this.windT = 15;
    for (const o of this.towers) if (o.geist) o.steam = Math.min(o.steam, 60); t.steam = 0;
    this.emit('wind', this.windGoal, t.id); return true;
  }
  use(t, id) {
    if (!t.alive || !this.live) return false;
    if (id === 'kuppel') {
      if (t.shield > 20 || !this.bank.take(t.id, id)) return false;
      t.shield = ITEMS.kuppel.hp; t.shieldT = 9; this.emit('shield', t.id, 1); return true;
    }
    if (id === 'flicken') {
      if (t.hp >= t.maxHp || !this.bank.take(t.id, id)) return false;
      const n = Math.min(Math.round(this.hp * ITEMS.flicken.hp), t.maxHp - t.hp); t.hp += n; this.emit('heal', t.id, Math.round(n)); return true;
    }
    return false;
  }
  _shot(k, o, x, y, vx, vy, extra) {
    if (this.shots.length > 60) return null;
    const s = { id: this.nid++, k, o, x, y, vx, vy, age: 0, n: 0, mode: 0, nr: this.nr, ...extra };
    this.shots.push(s); return s;
  }

  /* --- Schaden ------------------------------------------------------ */
  hurt(t, amt, src, cause) {
    if (!t.alive || amt <= 0) return; const mate = this.mates(src, t);
    amt *= WUCHS[t.gr][1] * (mate ? MATE : src >= 0 && src !== t.id ? WUCHS[this.tower(src)?.gr || 0][2] : 1);
    if (t.shield > 0 && cause !== 'wasser') {
      const s = Math.min(t.shield, amt); t.shield -= s; amt -= s;
      this.emit('shield', t.id, t.shield > 0 ? 2 : 0);
      if (amt <= 0) return;
    }
    if (src >= 0 && src !== t.id && !mate && cause !== 'spuk') { t.lastHit = src; t.lastHitT = this.t; }
    if (this.nr) t.lastNr = this.nr;
    amt = Math.min(Math.round(amt), Math.ceil(t.hp));
    if (amt <= 0) return;
    t.hp -= amt; this._buche(t, amt);
    if (src >= 0 && src !== t.id) this.bank.damage(src, t.id, amt, cause);
    this.emit('dmg', t.id, amt, src);
    if (t.hp <= 0) this._die(t, src, cause);
  }
  /* Dauerschaden sammeln, damit nicht jeder Tick eine Zahl wirft */
  drip(t, dps, dt, src, cause) {
    t.acc += dps * dt; t.accSrc = src; t.accCause = cause; t.accNr = this.nr;
  }
  _die(t, src, cause) {
    Object.assign(t, { alive: false, hp: 0, shield: 0, shieldT: 0, frozen: 0, acc: 0, air: false, jump: false, legs: false, walking: false, gr: 0, tanz: 0, seil: null, hoch: 0, rx: Math.round(t.x), ry: Math.round(t.y) }); if (t.ufo) this._loslassen(t);
    // wer jemanden ins Wasser schubst, bekommt den Abschuss; Geister geben ihren an den letzten lebenden Schützen ab
    if ((src < 0 || src === t.id || cause === 'spuk' || this.mates(src, t)) && t.lastHit >= 0 && this.t - t.lastHitT < 9) src = t.lastHit;
    this.bank.kill(src, t.id, cause);
    this.emit('die', t.id, src, cause); if (this.bank.geist?.(t.id)) this.erwecke(t);
    const x = Math.round(t.x), y = Math.round(t.y - 26);
    this.emit('boom', x, y, 70, 'turm', -1);
    this.crater(x, y + 22, 52);
    for (const o of this.towers) if (o !== t && o.alive) {
      const d = this._dist(o, x, y); if (d < 90) this.hurt(o, 20 * (1 - d / 90), cause === 'spuk' && this.tower(src)?.geist ? -1 : src, 'turm');
    }
  }
  _dist(t, x, y) {
    const f = WUCHS[t.gr][0], top = t.y - (BODY_H + (t.legs ? LEGLIFT : 0)) * f;
    const dx = Math.max(0, Math.abs(x - t.x) - BODY_W * 0.7 * f);
    const dy = y < top ? top - y : y > t.y ? y - t.y : 0;
    return Math.sqrt(dx * dx + dy * dy);
  }
  explode(x, y, r, d, kind, src) {
    x = Math.round(x); y = Math.round(y); r = Math.round(r);
    this.emit('boom', x, y, r, kind, src);
    this.crater(x, y, r);
    const R = r * 1.35 + 16;
    for (const t of this.towers) {
      if (!t.alive) continue;
      const k = 1 - this._dist(t, x, y) / R;
      if (k > 0) { if (this.welt && kind !== 'flamme') this._wucht(t, x, y, r, k); this.hurt(t, d * Math.min(1, k * 1.35), src, kind); }
    }
    this._wirbelBoom(x, y, r, d, src);
    for (const c of this.crates) if (!c.dead && (c.x - x) ** 2 + (c.y - 14 - y) ** 2 < (r + 26) ** 2) this._loot(c, src);
  }
  _loot(c, pid) {
    c.dead = true;
    const t = this.tower(pid);
    if (t && t.alive) { const what = c.art ? this.pilz(t, c.art) : this.bank.loot(pid); this.emit('loot', c.id, pid, what, Math.round(c.x), Math.round(c.y)); }
    else this.emit('loot', c.id, -1, '', Math.round(c.x), Math.round(c.y));
  }

  /* --- Besondere Waffen -------------------------------------------- */
  _beam(t, x, y, cx, cy) {
    const L = this.welt ? 2600 : this.W + 900, x1 = Math.round(x + cx * L), y1 = Math.round(y + cy * L);
    x = Math.round(x); y = Math.round(y);
    this.emit('beam', t.id, x, y, x1, y1);
    this.op('s', x, y, x1, y1, ITEMS.lanze.r);
    for (const o of this.towers) {
      if (o === t || !o.alive) continue;
      const px = o.x - x, py = o.y - (45 + (o.legs ? LEGLIFT : 0)) * WUCHS[o.gr][0] - y, along = px * cx + py * cy;
      if (along < 0) continue;
      const off = Math.abs(px * cy - py * cx);
      if (off < 52) this.hurt(o, ITEMS.lanze.d * (off < 34 ? 1 : 0.6), t.id, 'lanze');
    }
    const u = this.ufo; if (u && Math.abs((u.x - x) * cy - (u.y - y) * cx) < 42 && (u.x - x) * cx + (u.y - y) * cy > 0) this._ufoAu(ITEMS.lanze.d, t.id);
  }
  _impact(s, hit) {
    const it = ITEMS[s.k], x = s.x, y = s.y;
    s.dead = true;
    switch (s.k) {
      case 'wall': this.emit('mound', Math.round(x), Math.round(y)); this.op('m', Math.round(x), 165, 105, ...(this.welt ? [Math.round(y)] : [])); this._liftOut(); break;
      case 'feuer': {
        this.explode(x, y, it.r, 14, 'feuer', s.o);
        for (let i = 0; i < 18; i++) {
          const a = this.rng() * Math.PI, v = 60 + this.rng() * 200;
          this._shot('flamme', s.o, x, y - 10, Math.cos(a) * v, -Math.sin(a) * v, { life: 3.6 + this.rng() * 1.8 });
        }
        break;
      }
      case 'frost':
        this.emit('boom', Math.round(x), Math.round(y), it.r, 'frost', s.o);
        for (const t of this.towers) if (t.alive && this._dist(t, x, y) < it.r + 14) {
          if (t.shield > 0) { t.shield = 0; t.shieldT = 0; this.emit('shield', t.id, 0); }
          t.frozen = Math.max(t.frozen, 4); this.emit('freeze', t.id); this.hurt(t, it.d, s.o, 'frost');
        }
        break;
      case 'beben': {
        this.explode(x, y, it.r, 16, 'beben', s.o);
        this.emit('quake', Math.round(x), Math.round(y));
        this.quakes.push({ x, y, o: s.o, r: 0, hit: new Set(), nr: s.nr });
        break;
      }
      case 'luftpost': {
        const dir = this.rng() < 0.5 ? 1 : -1; let hoch = y; if (this.welt) for (let d = -400; d <= 400; d += 40) hoch = Math.min(hoch, this.terrain.at(clamp(x + d, 0, this.W))); else hoch = Math.min(...this.alive().map(t => t.y), y);
        this.emit('plane', Math.round(x), dir, Math.round(hoch - 330)); this.planes.push({ x, dir, t: 0, n: 0, o: s.o, nr: s.nr, y: hoch - 330 });
        break;
      }
      case 'strudel':
        this.holes.push({ id: this.nid++, x, y: y - 40, t: 0, o: s.o, bite: 0, nr: s.nr });
        this.emit('hole', this.nid - 1, Math.round(x), Math.round(y - 40));
        break;
      case 'portal': {
        const t = this.tower(s.o);
        if (t && t.alive) {
          if (t.ufo) this._loslassen(t);
          const x0 = Math.round(t.x), y0 = Math.round(t.y);
          if (this.welt) { t.seil = null; [t.x, t.y] = this._freieStelle(x, y + 40); t.air = true; t.fallFrom = t.y; } else { t.x = clamp(x, 40, this.W - 40); t.y = this.terrain.foot(t.x, 22); t.air = false; } t.vy = t.vx = 0; t.jump = false;
          if (!this.welt) this._separate(t);
          this.emit('portal', t.id, x0, y0, Math.round(t.x), Math.round(t.y));
        }
        break;
      }
      case 'sonne': this.explode(x, y, it.r, it.d, 'sonne', s.o); break;
      case 'disco': this._disco(x, y, s.o); break;
      case 'meteor': this.explode(x, y, METEOR.r, METEOR.d, 'meteor', -1); break;
      case 'spuk': this.explode(x, y, SPUK.r, SPUK.d, 'spuk', s.o); break;
      case 'tropfen': this.explode(x, y, ITEMS.regen.r, ITEMS.regen.d, 'kugel', s.o); break;
      case 'paket': this.explode(x, y, ITEMS.luftpost.r, ITEMS.luftpost.d, 'kugel', s.o); break;
      default: this.explode(x, y, it.r, it.d, s.k, s.o);
    }
  }
  /* wer aufgeschüttet wird, steigt mit nach oben */
  _liftOut() {
    for (const t of this.towers) if (t.alive && !t.air) { const g = this.terrain.fuss(t.x, 22, this.welt ? t.y - 60 : t.y); if (g < t.y && (!this.welt || g > t.y - 200)) t.y = g; }
  }
  _separate(t) {
    for (let k = 0; k < 4; k++) for (const o of this.towers) {
      if (o === t || !o.alive) continue;
      const d = t.x - o.x; if (Math.abs(d) < 62 && Math.abs(t.y - o.y) < 110) t.x = clamp(o.x + (d >= 0 ? 62 : -62), 34, this.W - 34);
    }
  }

  /* --- ein Zeitschritt --------------------------------------------- */
  step() {
    const dt = TICK; this.t += dt; for (const t of this.towers) { t.px = t.x; t.py = t.y; } for (const s of this.shots) { s.px = s.x; s.py = s.y; }   // von wo es losgeht: dazwischen zeichnet HostSource die Zwischenbilder
    const orkan = this.regel === 'orkan';
    if ((this.windT -= dt) < 0) { this.windT = orkan ? 5 + this.rng() * 4 : 13 + this.rng() * 8; this.windGoal = orkan ? (this.rng() < 0.5 ? -1 : 1) * Math.round(70 + this.rng() * 55) : Math.round((this.rng() * 2 - 1) * 46); this.emit('wind', this.windGoal); }
    this.wind += (this.windGoal - this.wind) * Math.min(1, dt * (orkan ? 1.3 : 0.7));
    if (this.live && !this.over && this.t > this.floodAt) {
      if (!this.flooding) { this.flooding = true; this.emit('flood'); }
      this.water = this.welt ? Math.max(HIMMEL + 230, this.water - (this.water > 100 ? 15 : 26) * dt) : Math.max(380, this.water - 9.5 * dt);
    }
    for (const t of this.towers) this._stepTower(t, dt);
    const n = this.shots.length;
    for (let i = 0; i < n; i++) { this.nr = this.shots[i].nr; this._stepShot(this.shots[i], dt); }
    for (const h of this.holes) { this.nr = h.nr; this._stepHole(h, dt); }
    for (const q of this.quakes) { this.nr = q.nr; this._stepQuake(q, dt); }
    for (const p of this.planes) { this.nr = p.nr; this._stepPlane(p, dt); }
    this.nr = 0;
    this._stepCrates(dt); this._stepWirbel(dt);
    if (this.shots.some(s => s.dead)) this.shots = this.shots.filter(s => !s.dead);
    if (this.holes.some(s => s.dead)) this.holes = this.holes.filter(s => !s.dead);
    if (this.quakes.some(s => s.dead)) this.quakes = this.quakes.filter(s => !s.dead);
    if (this.planes.some(s => s.dead)) this.planes = this.planes.filter(s => !s.dead);
    if (this.live && !this.over && this.story) this.bank.lage(this, dt);
    else if (this.live && !this.over) {
      const a = this.alive(), seiten = new Set(a.map(t => t.team || -1 - t.id));
      if (seiten.size <= 1) { const b = a.sort((p, q) => q.hp - p.hp)[0]; this.over = true; this.winner = b ? b.id : -1; this.siegteam = b ? b.team : 0; }
    }
  }

  _stepTower(t, dt) {
    if (!t.alive) { if (t.geist) this._stepGeist(t, dt); return; }
    const T = this.terrain;
    if (this.live) t.cool = Math.max(0, t.cool - (t.frozen > 0 ? 0 : dt));
    t.frozen = Math.max(0, t.frozen - dt);
    if (t.shieldT > 0 && (t.shieldT -= dt) <= 0) { t.shield = 0; this.emit('shield', t.id, 0); }
    t.accT += dt;
    if (t.accT > 0.35) { t.accT = 0; if (t.acc >= 1) { const n = Math.floor(t.acc); t.acc -= n; this.nr = t.accNr || 0; this.hurt(t, n, t.accSrc, t.accCause); this.nr = 0; if (!t.alive) return; } }
    t.walking = false; if (t.gr && (t.grT -= dt) <= 0) { t.gr = t.stamm; if (t.gr) t.grT = Infinity; this.emit('gross', t.id, t.gr); }
    if (t.tanz > 0) this._tanzen(t, dt);
    if (t.ufo) { t.steam = Math.min(100, t.steam + 9 * dt); return; }   // hängt am UFO, das bewegt ihn
    if (this.welt) { this._bewege(t, dt); return; }
    if (t.air) {
      t.vy += this.g * dt;
      if (!t.jump && t.chute) t.vy = Math.min(t.vy, 95);
      t.vx += this.wind * 0.25 * dt;
      if (!t.jump) t.vx *= 1 - 0.8 * dt;
      t.x += t.vx * dt; t.y += t.vy * dt;
      if (t.x < 34) { t.x = 34; t.vx = Math.abs(t.vx) * 0.4; }
      if (t.x > this.W - 34) { t.x = this.W - 34; t.vx = -Math.abs(t.vx) * 0.4; }
      t.fallFrom = Math.min(t.fallFrom, t.y);
      const g = T.foot(t.x, 22);
      if (t.vy > 0 && t.y >= g) {
        t.y = g; t.air = false; const drop = g - t.fallFrom, v = t.vy; t.vx = t.vy = 0;
        if (t.jump) this._stampft(t);
        else if (drop > 16) {
          this.emit('land', t.id, Math.round(drop));
          if (drop > 62 && !t.chute) { const k = t.lastHit >= 0 && this.t - t.lastHitT < 6; this.nr = k ? t.lastNr : 0; this.hurt(t, Math.min(42, (drop - 62) * 0.24), k ? t.lastHit : -1, 'sturz'); this.nr = 0; }
        }
        if (v < 0) return;
      }
    } else {
      const g = T.foot(t.x, 22);
      if (g - t.y > 5) { t.air = true; t.vy = 0; t.vx = 0; t.fallFrom = t.y; } else t.y = g;
      if (t.legs && t.move && t.steam > 0 && t.frozen <= 0 && this.live) {
        const sl = (T.foot(t.x + t.move * 14, 10) - t.y) / 14;            // negativ = bergauf
        const sp = 108 * clamp(1 + sl * 0.42, 0.24, 1.25) * WUCHS[t.gr][3];
        const nx = clamp(t.x + t.move * sp * dt, 34, this.W - 34);
        const blocked = this.towers.some(o => o !== t && o.alive && Math.abs(o.x - nx) < 60 && Math.abs(o.x - nx) < Math.abs(o.x - t.x) && Math.abs(o.y - t.y) < 100);
        if (!blocked && sl > -2.7) { t.x = nx; t.y = Math.min(T.foot(nx, 22), t.y + 6); t.walking = true; t.steam = Math.max(0, t.steam - 21 * dt); }
      }
    }
    if (!t.walking) t.steam = Math.min(100, t.steam + 9 * dt);
    if (t.y > this.water + 30 + (t.legs ? LEGLIFT : 0)) this.drip(t, this.hp * 0.2, dt, -1, 'wasser');
  }

  /* Landung nach der Sprungfeder */
  _stampft(t) {
    t.jump = false; this.nr = t.sprungNr || 0; this.emit('stomp', t.id, Math.round(t.x), Math.round(t.y));
    this.crater(Math.round(t.x), Math.round(t.y - 6), 26);
    for (const o of this.towers) if (o !== t && o.alive && Math.abs(o.x - t.x) < 120 && Math.abs(o.y - t.y) < 110) this.hurt(o, ITEMS.feder.d * (Math.abs(o.x - t.x) < 66 ? 1.4 : 0.7), t.id, 'feder');
    this._separate(t); this.nr = 0;
  }

  _hitTower(s, x, y) {
    for (const t of this.towers) {
      if (!t.alive || (t.id === s.o && s.age < 0.3)) continue;
      const lift = t.legs ? LEGLIFT : 0, f = WUCHS[t.gr][0];
      if (t.shield > 0 && (t.id !== s.o || s.age > 0.5)) {
        const dx = x - t.x, dy = y - (t.y - (46 + lift) * f), R = SHIELD_R * f;
        if (dx * dx + dy * dy < R * R) return t;
      }
      if (Math.abs(x - t.x) < BODY_W * f && y > t.y - (BODY_H + lift) * f && y < t.y + 4) return t;
    }
    return null;
  }

  _stepShot(s, dt) {
    if (s.dead) return;
    s.age += dt;
    if (s.k === 'flamme') { this._stepFlame(s, dt); return; }
    if (this.welt && (LUNTE[s.k] || s.k === 'banini')) { this._stepLunte(s, dt); return; }
    const T = this.terrain;
    // Kräfte
    if (s.mode === 0) {
      s.vy += this.g * dt;
      s.vx += this.wind * (s.k === 'sonne' ? 0.5 : 1) * dt;
      for (const h of this.holes) {
        const dx = h.x - s.x, dy = h.y - s.y, d = Math.sqrt(dx * dx + dy * dy) + 1;
        if (d < 460 && s.k !== 'sonne') { const f = (1 - d / 460) * 2600 * dt; s.vx += (dx / d) * f; s.vy += (dy / d) * f; }
        if (d < 26) { s.dead = true; return; }
      }
      if (s.k === 'nase' && s.age > 0.7) this._seek(s, dt);
      if (s.k === 'regen' && s.vy > -10 && s.age > 0.35) {
        s.dead = true; this.emit('split', Math.round(s.x), Math.round(s.y));
        for (let i = 0; i < 7; i++) this._shot('tropfen', s.o, s.x, s.y, s.vx + (i - 3) * 46, s.vy - 90 + Math.abs(i - 3) * 22, { age: 0.4 });
        return;
      }
    }
    if (s.mode === 1) { this._roll(s, dt); return; }
    if (s.mode === 2) { this._dig(s, dt); return; }
    // Bewegung in kleinen Schritten, damit nichts durch dünne Grate fliegt
    const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy), steps = Math.max(1, Math.ceil((v * dt) / 7));
    for (let i = 0; i < steps; i++) {
      s.x += (s.vx * dt) / steps; s.y += (s.vy * dt) / steps;
      const t = this._hitTower(s, s.x, s.y);
      if (t) { if (s.k === 'portal' || s.k === 'wall') { s.x += s.x < t.x ? -34 : 34; } this._impact(s, t); return; }
      if (this.ufo && this._amUfo(s)) { this._impact(s, null); return; }
      if (s.x > -4 && s.x < this.W + 4 && s.y >= T.boden(s.x, s.y)) { this._ground(s); return; }
      if (s.y > this.water && s.y < this.water + 14 && !s.wet) { s.wet = true; this.emit('splash', Math.round(s.x), Math.round(this.water)); }
    }
    if (s.wet) { const k = Math.exp(-3.2 * dt); s.vx *= k; s.vy *= k; }
    if (s.x < -700 || s.x > this.W + 700 || s.y > FLOOR + 80 || s.age > 16) s.dead = true;
  }
  _ground(s) {
    const T = this.terrain, sl = T.hang(s.x, s.y), flummi = this.regel === 'flummi' && s.k !== 'hopser' && s.n < 2;
    if (flummi || (s.k === 'hopser' && s.n < 4)) {
      s.n++; const y = this.welt ? s.y : T.at(s.x), N = this.welt && (T.normale(s.x, s.y, 12) || [0, -1]);
      if (flummi) this.emit('boing', Math.round(s.x), Math.round(y)); else this.explode(s.x, y, 40 - s.n * 2, ITEMS.hopser.d, 'hopser', s.o);
      const l = Math.sqrt(1 + sl * sl), nx = N ? N[0] : sl / l, ny = N ? N[1] : -1 / l, dot = s.vx * nx + s.vy * ny;
      s.vx = (s.vx - 2 * dot * nx) * 0.72; s.vy = (s.vy - 2 * dot * ny) * 0.72;
      if (N) { s.x += nx * 9; s.y += ny * 9; if (ny < -0.5) s.vy = Math.min(s.vy, -190); } else { s.vy = Math.min(s.vy, -190); s.y = y - 8; } s.age = Math.max(s.age, 0.5);
      return;
    }
    if (s.k === 'fass') { s.mode = 1; s.y = T.boden(s.x, s.y) - 9; s.vx = clamp(s.vx * 0.55, -300, 300); s.age = Math.max(0.4, s.age); s.rt = 0; this.emit('bounce', Math.round(s.x), Math.round(s.y)); return; }
    if (s.k === 'maulwurf') {
      s.mode = 2; s.rt = 0; const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1;
      s.vx = (s.vx / v) * 250; s.vy = Math.max(0.35, s.vy / v) * 250; this.emit('dig', Math.round(s.x), Math.round(s.y)); return;
    }
    this._impact(s, null);
  }
  _roll(s, dt) {
    const T = this.terrain; s.rt += dt;
    s.vx += T.hang(s.x, s.y) * 520 * dt; s.vx *= 1 - 0.35 * dt; s.vx = clamp(s.vx, -420, 420);
    s.x += s.vx * dt; const g = T.boden(s.x, s.y - 16) - 9; if (this.welt && g - s.y > 20) { s.mode = 0; return; } if (this.welt && s.y - g > 26) { s.vx *= -0.5; s.x += s.vx * dt * 2; return; } s.y = g; s.vy = 0;
    if (s.x < 4 || s.x > this.W - 4) { s.dead = true; return; }
    const t = this._hitTower(s, s.x, s.y - 4);
    if (t || s.rt > 4.5 || (s.rt > 0.6 && Math.abs(s.vx) < 14)) this._impact(s, t);
  }
  _dig(s, dt) {
    s.rt += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 40 * dt;
    if (s.y < this.terrain.boden(s.x, s.y) - 6) { s.mode = 0; return; }
    if (s.rt > 0.62 || s.y > FLOOR - 30) this._impact(s, null);
  }
  _seek(s, dt) {
    let best = null, bd = 1e9;
    for (const t of this.towers) if (t.alive && t.id !== s.o && !this.mates(s.o, t)) { const d = Math.hypot(t.x - s.x, t.y - 46 - s.y); if (d < bd) { bd = d; best = t; } }
    if (!best) return;
    const v = 610, a = Math.atan2(s.vy, s.vx), g = Math.atan2(best.y - 50 - s.y, best.x - s.x);
    let d = g - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
    const na = a + clamp(d, -2.5 * dt, 2.5 * dt);
    s.vx = Math.cos(na) * v; s.vy = Math.sin(na) * v;
  }
  _stepFlame(s, dt) {
    const T = this.terrain;
    if (s.age > s.life || s.y > this.water + 4) { s.dead = true; if (s.y > this.water) this.emit('hiss', Math.round(s.x)); return; }
    if (s.mode === 0) {
      s.vy += this.g * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.x < 2 || s.x > this.W - 2) { s.dead = true; return; }
      const g = T.boden(s.x, s.y); if (s.y >= g && s.vy > 0) { s.mode = 1; s.y = g; s.vx *= 0.35; } else if (this.welt && s.y >= g) { s.y -= s.vy * dt; s.x -= s.vx * dt; s.vy = 40; s.vx *= -0.3; }
    } else {
      s.vx += T.hang(s.x, s.y) * 300 * dt; s.vx *= 1 - 2.4 * dt; s.x = clamp(s.x + s.vx * dt, 2, this.W - 2);
      const g = T.boden(s.x, s.y - 14); if (g - s.y > 14) { s.mode = 0; s.vy = 0; } else s.y = g;
    }
    for (const t of this.towers) if (t.alive && Math.abs(t.x - s.x) < 42 && s.y > t.y - 84 && s.y < t.y + 26) {
      const near = t._burn || 0; t._burn = near + 1; if (near < 3) this.drip(t, 5.2, dt, s.o, 'feuer');
    }
  }
  _stepHole(h, dt) {
    h.t += dt; h.bite -= dt;
    const k = Math.min(1, h.t / 0.5);
    for (const t of this.towers) {
      if (!t.alive) continue;
      const dx = h.x - t.x, d = Math.hypot(dx, h.y - (t.y - 40));
      if (this.welt && d < 420 && !t.ufo) { const z = ((1 - d / 420) * 1700 * dt * k) / (d + 1); t.vx += dx * z; t.vy += (h.y - t.y + 40) * z; if (!t.air) { t.air = true; t.y -= 2; } if (d < 130) this.drip(t, 13, dt, h.o, 'strudel'); }
      else if (d < 420) {
        t.x = clamp(t.x + Math.sign(dx) * Math.min(Math.abs(dx), (1 - d / 420) * 150 * dt * k), 34, this.W - 34);
        if (d < 130) this.drip(t, 13, dt, h.o, 'strudel');
      }
    }
    if (h.bite <= 0) { h.bite = 0.28; this.crater(Math.round(h.x), Math.round(h.y + 12), Math.round(30 + 26 * h.t)); }
    if (h.t > 3) { h.dead = true; this.explode(h.x, h.y, ITEMS.strudel.r, ITEMS.strudel.d, 'strudel', h.o); }
  }
  _stepQuake(q, dt) {
    q.r += 640 * dt;
    for (const t of this.towers) {
      if (!t.alive || q.hit.has(t.id) || t.id === q.o || t.ufo || this.mates(q.o, t) || (this.welt && Math.abs(t.y - q.y) > 520)) continue;
      const d = Math.abs(t.x - q.x);
      if (d < q.r) {
        q.hit.add(t.id); const f = 1 - d / 620; if (f <= 0 || t.air) continue;
        t.air = true; t.fallFrom = t.y; t.vy = -(170 + 260 * f); t.vx = Math.sign(t.x - q.x) * 60 * f; t.y -= 2;
        this.hurt(t, ITEMS.beben.d * (0.4 + 0.8 * f), q.o, 'beben');
      }
    }
    if (q.r > 620) { q.dead = true; if (!this.welt) this.op('f', Math.round(q.x), 430); }
  }
  _stepPlane(p, dt) {
    p.t += dt;
    const at = p.x + p.dir * (p.t - 2.1) * 520, drop = p.x + p.dir * ((p.n - 3) * 62 - 150);
    if (p.n < 7 && (at - drop) * p.dir >= 0) { p.n++; this._shot('paket', p.o, at, p.y + 14, p.dir * 160, 60, { age: 0.4 }); }
    if (p.t > 6) p.dead = true;
  }
  _stepCrates(dt) {
    if (this.live && !this.over && (this.crateT -= dt) < 0) {
      this.crateT = (15 + this.rng() * 9) * (this.welt ? 0.6 : 1);
      if (this.welt) { const a = this.alive(), t = a[(this.rng() * a.length) | 0]; if (t && this.crates.length < 13) { const x = clamp(t.x + (this.rng() * 2 - 1) * 900, 120, this.W - 120), c = { id: this.nid++, x, y: this.terrain.at(x) - 560, air: true, art: this.rng() < 0.35 ? 1 + ((this.rng() * 2) | 0) : 0 }; this.crates.push(c); this.emit('crate', c.id); } }
      else if (this.crates.length < 3) {
        const narr = this.rng() < 0.6 && this.tower(this.narr), x = narr?.alive ? clamp(narr.x + (this.rng() * 2 - 1) * 130, 60, this.W - 60) : 90 + this.rng() * (this.W - 180);   // wer die Narrenkappe trägt, hat Glück
        const c = { id: this.nid++, x, y: -160, air: true, art: this.rng() < 0.4 ? 1 + ((this.rng() * 2) | 0) : 0 };
        this.crates.push(c); this.emit('crate', c.id);
      }
    }
    for (const c of this.crates) {
      const g = this.terrain.boden(c.x, c.y - 8);
      if (c.air) { c.y += 88 * dt; c.x = clamp(c.x + this.wind * 0.35 * dt, 30, this.W - 30); if (c.y >= g) { c.y = g; c.air = false; } }
      else if (c.y < g - 6) c.air = true; else c.y = g;
      if (c.y > this.water + 20) { c.dead = true; this.emit('splash', Math.round(c.x), Math.round(this.water)); continue; }
      for (const t of this.towers) if (t.alive && !c.dead && Math.abs(t.x - c.x) < 48 && Math.abs(t.y - c.y) < 90) this._loot(c, t.id);
    }
    for (const t of this.towers) t._burn = 0;
    if (this.crates.some(c => c.dead)) this.crates = this.crates.filter(c => !c.dead);
  }
}

/* Flugbahn vorausrechnen (Vorschau und KI): ruft fn(x,y,t) je Schritt, Abbruch bei true */
const schwere = regel => (regel === 'mond' ? 0.5 : 1);
function tracePath(x, y, vx, vy, wind, dt, max, fn, g = G) {
  for (let t = 0; t < max; t += dt) {
    vy += g * dt; vx += wind * dt; x += vx * dt; y += vy * dt;
    if (fn(x, y, t)) return;
  }
}
