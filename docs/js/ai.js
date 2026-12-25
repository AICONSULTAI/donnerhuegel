'use strict';
/* Computergegner: zielen wie Menschen. Erster Schuss daneben, dann einpendeln. */

class Bot {
  constructor(level) {
    this.L = LEVELS[level] || LEVELS[1];
    this.think = 0.8 + Math.random() * 1.4; this.plan = null; this.target = -1; this.err = 1.3; this.dodge = 0; this.lastWind = 0; this.blind = 0;
  }

  update(sim, me, inv, dt, act) {
    if (!me.alive || !sim.live) return;
    this._dodge(sim, me, dt);
    if (sim.welt) {   // seil.js: ranlaufen, ranschwingen, zünden
      this._reise(sim, me, dt, act); this._zuenden(sim, me, act); if (me.air) { this.plan = null; this.think = Math.max(this.think, 0.3); return; }
      if (this.plan && Math.abs(me.x - this.px) + Math.abs(me.y - this.py) > 45) this.plan = null;
    }
    if (me.hp < me.maxHp * 0.45 && inv.flicken > 0 && Math.random() < dt * 0.8) act.use('flicken');
    if (this.wantShield) { this.wantShield = false; act.use('kuppel'); }
    if ((this.think -= dt) > 0) { this._turn(me, dt); return; }
    if (!this.plan) {
      this.plan = this._plan(sim, me, inv);
      if (!this.plan) { this.think = 0.5; return; } this.px = me.x; this.py = me.y;
    }
    this._turn(me, dt);
    const p = this.plan;
    if (Math.abs(me.ang - p.ang) < 0.4 && Math.abs(me.pow - p.pow) < 0.6 && me.cool <= 0 && me.frozen <= 0 && !me.air) {
      me.weapon = p.id;
      if (act.fire(p.id)) this.err = Math.max(this.L.ruhe, this.err * this.L.learn);
      this.plan = null; this.think = this.L.react * (0.5 + Math.random()) * Math.min(1, me.tempo * 1.2);
    }
  }
  _turn(me, dt) {
    const p = this.plan; if (!p) return;
    me.ang += clamp(p.ang - me.ang, -72 * dt, 72 * dt);
    me.pow += clamp(p.pow - me.pow, -60 * dt, 60 * dt);
  }

  _dodge(sim, me, dt) {
    if ((this.dodge -= dt) > 0) return;
    this.dodge = 0.15; me.move = 0;
    let danger = 0;
    for (const s of sim.shots) {
      if (s.o === me.id && s.age < 1) continue;
      if (s.k === 'flamme') { if (Math.abs(s.x - me.x) < 90 && Math.abs(s.y - me.y) < 80) danger += s.x > me.x ? -1 : 1; continue; }
      let hx = null, ht = 0;
      tracePath(s.x, s.y, s.vx, s.vy, sim.wind, 0.05, 2.2, (x, y, t) => { if (sim.terrain.fest(clamp(x, 0, sim.W), y)) { if (sim.welt && Math.abs(y - me.y) > 200) return true; hx = x; ht = t; return true; } return false; }, sim.g);
      if (hx !== null && ht < 1.9 && Math.abs(hx - me.x) < 115) danger += hx > me.x ? -1 : 1;
    }
    for (const h of sim.huehner) if (h.st === 2 && Math.abs(h.x + h.vx * 0.6 - me.x) < 80) danger += h.x + h.vx * 0.6 > me.x ? -1 : 1;
    if (me.y > sim.water - 26 && !sim.welt) {  // bloß weg vom Wasser
      danger += sim.terrain.at(clamp(me.x + 120, 0, sim.W)) < sim.terrain.at(clamp(me.x - 120, 0, sim.W)) ? 2 : -2;
    }
    if (danger && Math.random() < this.L.dodge) { me.move = Math.sign(danger); this.dodge = 0.35; }
  }

  _pickTarget(sim, me) {
    const foes = sim.foes(me);
    if (!foes.length) return null;
    const gemeinsam = me.held && foes.find(t => t.id === sim.fokus); if (gemeinsam && Math.random() < 0.7) return gemeinsam;   // Doppelwumms geht nur zu zweit
    // nicht alle auf einen: wen schon andere aufs Korn nehmen, der ist weniger interessant
    const crowd = t => sim.towers.filter(o => o.alive && o !== me && o.goal === t.id).length;
    const cur = foes.find(t => t.id === this.target);
    if (cur && Math.random() < (crowd(cur) ? 0.4 : 0.72)) return cur;
    const w = foes.map(t => (1 + (me.lastHit === t.id ? 1.6 : 0) + (1 - t.hp / t.maxHp) * 0.6 + (sim.welt ? 2600 / (300 + Math.hypot(t.x - me.x, t.y - me.y)) : 500 / (200 + Math.abs(t.x - me.x)))) / (1 + 2 * crowd(t)));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < foes.length; i++) if ((r -= w[i]) < 0) return foes[i];
    return foes[0];
  }

  _plan(sim, me, inv) {
    const t = this._pickTarget(sim, me); if (!t) return null;
    const beute = sim.beute(me); if (beute) {   // ein UFO, das muss man versuchen
      const s = this._solve(sim, me, beute.x, beute.y, 1); if (s && s.miss < 60) return { id: 'kugel', ang: clamp(s.ang + (Math.random() - 0.5) * this.L.err, -30, 210), pow: clamp(s.pow + (Math.random() - 0.5) * this.L.perr, 14, 100) };
    }
    if (t.id !== this.target || Math.abs(sim.wind - this.lastWind) > 14) this.err = Math.max(this.err, t.id !== this.target ? 1.1 : 0.7);
    this.target = me.goal = t.id; this.lastWind = sim.wind;
    const has = id => (inv[id] || 0) > 0;
    // Notausgang: steht im Nassen oder ist fast hin
    if ((me.y > sim.water - 30 || (me.hp < me.maxHp * 0.25 && Math.random() < 0.3)) && (has('portal') || has('feder'))) {
      const id = has('portal') ? 'portal' : 'feder';
      let bx = me.x, by = 1e9;
      for (let x = sim.welt ? Math.max(80, me.x - 900) : 80; x < (sim.welt ? Math.min(sim.W - 80, me.x + 900) : sim.W - 80); x += 40) {
        const near = Math.min(...sim.towers.filter(o => o.alive && o !== me).map(o => Math.abs(o.x - x)));
        const y = sim.terrain.at(x) + (near < 200 ? 200 : 0) + Math.abs(x - me.x) * 0.12;
        if (y < by) { by = y; bx = x; }
      }
      const s = this._solve(sim, me, bx, sim.terrain.at(bx), id === 'feder' ? 0.72 : 1);
      if (s) return { id, ang: s.ang, pow: s.pow };
    }
    if (!me.shield && has('kuppel') && me.hp < me.maxHp * 0.7 && Math.random() < 0.35) this.wantShield = true;

    // direkte Linie für die Lanze?
    if (has('lanze') && Math.random() < 0.6) {
      const dy = sim.pivotY(me) - (t.y - 46), ang = (Math.atan2(dy, t.x - me.x) * 180) / Math.PI;
      if (!this._mates(sim, me).some(o => Math.sign(o.x - me.x) === Math.sign(t.x - me.x)) && (!sim.welt || this._frei(sim, me, t))) return { id: 'lanze', ang: clamp(ang + (Math.random() - 0.5) * this.err * this.L.err * 0.7, -30, 210), pow: 100 };
    }
    const eng = this._mates(sim, me).some(o => Math.abs(o.x - t.x) < 190);   // steht einer der Unseren daneben, bleibt es bei der Kugel
    const pool = ['kugel', 'drilling', 'hopser', 'fass', 'maulwurf', 'brummer', 'frost', 'disco', 'feuer', 'regen', 'beben', 'nase', 'luftpost', 'strudel', 'sonne', ...(sim.welt ? ['banane', 'granate', 'schaf'] : [])].filter(id => id === 'kugel' || (has(id) && !eng));
    // teure Sachen erst, wenn man sich eingeschossen hat
    const good = this.err < 0.7;
    const id = good && pool.length > 1 && Math.random() < 0.85 ? pick(pool.slice(1)) : pool.length > 1 && Math.random() < 0.3 ? pick(pool.slice(1, 5)) : 'kugel';
    let tx = t.x + t.vx * 0.5; if (t.walking) tx += t.move * 90;
    const s0 = this._solve(sim, me, tx, t.y - 30, 1); if (sim.welt) { if (!s0 || s0.miss > 130) { this.blind++; this.target = -1; if (!s0 || this.reise?.an || this.blind < 3 || Math.random() < 0.5) return null; this.err = 0.4; } else this.blind = 0; }
    const s = s0 || { ang: t.x > me.x ? 60 : 120, pow: 60 };
    const e = this.err * (sim.regel === 'nebel' ? 1.25 : 1);   // im Nebel sehen auch Computer schlecht
    return {
      id,
      ang: clamp(s.ang + (Math.random() * 2 - 1) * this.L.err * e, -30, 210),
      pow: clamp(s.pow + (Math.random() * 2 - 1) * this.L.perr * e, 14, 100),
    };
  }

  _mates(sim, me) { return me.team ? sim.towers.filter(o => o.alive && o !== me && o.team === me.team) : []; }
  /* Winkel durchprobieren, je Winkel die Kraft einschachteln */
  _solve(sim, me, tx, ty, vk) {
    const right = tx > me.x, mates = this._mates(sim, me); let best = null, bs = 1e9;
    for (const base of sim.welt ? [22, 36, 48, 60, 72, 82] : [38, 47, 55, 63, 71, 79]) {
      const ang = right ? base : 180 - base, a = rad(ang), cx = Math.cos(a), cy = -Math.sin(a);
      const [mx, my] = sim.muzzle(me, ang);
      let lo = 12, hi = 100, miss = 1e9, pow = 60, time = 0, weg = false;
      for (let k = 0; k < 9; k++) {
        pow = (lo + hi) / 2; const v = ((sim.vm * pow) / 100) * vk;
        let ex = mx, et = 0, near = 1e9; weg = false;
        tracePath(mx, my, cx * v, cy * v, sim.wind, sim.welt ? 0.03 : 0.04, 8, (x, y, tt) => {
          ex = x; et = tt;
          const d = Math.hypot(x - tx, y - ty); if (d < near) near = d;
          if (mates.some(o => Math.abs(x - o.x) < 34 && y > o.y - 96 && y < o.y)) { weg = true; return true; }   // da steht einer von uns im Weg
          if (x < 0 || x > sim.W) return y > ty;
          return sim.terrain.fest(x, y);
        }, sim.g);
        miss = near; time = et;
        if (near < 14) break;
        if ((ex < tx) === right) lo = pow; else hi = pow;
      }
      const score = miss * 3 + time * 14 + (weg ? 900 : 0);
      if (score < bs) { bs = score; best = { ang, pow, miss }; }
    }
    return best;
  }

  /* Einkaufstour */
  static shop(p, buy, gross) {
    const like = { beine: 5, schirm: 1, rohr: 0.2, mauer: 3, lader: 3, kuppel: 2.5, flicken: 2.5, feder: 1, portal: 1.2, wall: 0.3 };
    let guard = 14;
    while (guard-- > 0) {
      const can = ITEM_IDS.filter(id => { const it = ITEMS[id]; return imLaden(id, gross) && it.price <= p.money && !(it.runde && p.equip[id]) && (p.inv[id] || 0) < 5; });
      if (!can.length || (p.money < 300 && Math.random() < 0.5)) break;
      const w = can.map(id => like[id] ?? 1.5 + ITEMS[id].price / 500);
      let r = Math.random() * w.reduce((a, b) => a + b, 0), c = can[0];
      for (let i = 0; i < can.length; i++) if ((r -= w[i]) < 0) { c = can[i]; break; }
      buy(c);
    }
  }
}
