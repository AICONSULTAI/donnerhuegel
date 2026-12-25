'use strict';
/* Zeichnet alles Verrückte: Hühner, UFO, Pilze, Hüte, Disco, dazu Himmel, Nebel und Orkan der Sonderregeln. */

const REGELLICHT = { mond: 'rgba(22,18,74,.42)', meteor: 'rgba(140,36,12,.24)', orkan: 'rgba(34,44,66,.5)' };   // färbt Himmel und Berge
const DISCOLICHT = ['#ff4f9a', '#ffd23a', '#4fe08a', '#4fb8ff', '#b46cff'];
/* wo der Hut je Bauart sitzt [x, y, Größe, Drehung] und wie viel höher der Name dann steht */
const HUTPLATZ = [[0, -96, 1, 0], [5, -118, 0.82, 0.1], [0, -119, 0.86, 0], [0, -121, 0.86, 0], [0, -102, 1, 0], [0, -93, 1, 0]], HUTHOCH = [20, 0, 6, 16, 22, 14];

Object.assign(Art, {
  /* Huhn, Füße bei 0,0, schaut nach rechts. flug: gackert durch die Luft */
  huhn(c, { v = 0, lauf = 0, pick = 0, flug = false, t = 0 } = {}) {
    const [leib, dunkel] = [['#fff8ea', '#dccfbe'], ['#d08443', '#9c5a2c'], ['#fff8ea', '#dccfbe'], ['#5a5470', '#3d3850']][v % 4], ink = '#3a2a40'; c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = '#e8962a'; c.lineWidth = 2.2; c.beginPath(); for (const s of [0, 1]) { const w = flug ? Math.sin(t * 30 + s * 2) * 5 : Math.sin(lauf + s * Math.PI) * 5; c.moveTo(-3 + s * 6, -9); c.lineTo(-3 + s * 6 + w, -1); c.lineTo(1 + s * 6 + w, -1); } c.stroke();
    c.fillStyle = leib; c.strokeStyle = ink; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-19, -29); c.quadraticCurveTo(-11, -21, -2, -22); c.quadraticCurveTo(5, -24, 6, -30); c.lineTo(15, -24); c.quadraticCurveTo(15, -6, 0, -6); c.quadraticCurveTo(-14, -7, -19, -29); c.fill(); c.stroke();
    c.save(); c.translate(10, -30); c.rotate(pick * 1.35); c.translate(0, pick * 6);
    c.fillStyle = '#e2412f'; for (const [x, y] of [[-3, -7.5], [1, -9], [5, -7.5]]) { c.beginPath(); c.arc(x, y, 3, 0, TAU); c.fill(); } c.beginPath(); c.ellipse(5.5, 6.5, 2.2, 3.6, 0, 0, TAU); c.fill();
    c.fillStyle = leib; c.beginPath(); c.arc(1, 0, 7, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#f2a32e'; c.beginPath(); if (flug) { c.moveTo(7, -3); c.lineTo(16, -5); c.lineTo(8, 0); c.lineTo(15, 5); c.lineTo(6.5, 4); } else { c.moveTo(7, -2.5); c.lineTo(15, 1); c.lineTo(7, 4); } c.closePath(); c.fill(); c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(3, -1.5, flug ? 3.6 : 2.6, 0, TAU); c.fill(); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(3.8, -1.5, 1.3, 0, TAU); c.fill(); c.restore();
    c.save(); c.translate(-3, -19); c.rotate(flug ? Math.sin(t * 34) * 1.1 - 0.7 : Math.sin(lauf) * 0.08); c.fillStyle = dunkel; c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.moveTo(6, 0); c.quadraticCurveTo(-1, 10, -12, 4); c.quadraticCurveTo(-7, -3, 6, 0); c.fill(); c.stroke(); c.restore();
  },
  /* fliegende Untertasse, Mitte 0,0, etwa 130 breit */
  ufo(c, t, wut) {
    const P = s => new Path2D(s), dom = P('M-27 -8 A27 27 0 0 1 27 -8 Z'); c.fillStyle = 'rgba(180,240,255,.5)'; c.fill(dom);
    c.save(); c.clip(dom); c.fillStyle = '#7fd46a'; c.beginPath(); c.ellipse(0, -13, 11, 12, 0, 0, TAU); c.fill(); c.fillStyle = '#1f2b1c'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 4.6, -15, 3.1, wut ? 4.6 : 3.8, s * 0.4, 0, TAU); c.fill(); } c.strokeStyle = '#1f2b1c'; c.lineWidth = 1.4; c.beginPath(); if (wut) c.ellipse(0, -7.5, 2.2, 2.6, 0, 0, TAU); else c.arc(0, -9, 3, 0.3, Math.PI - 0.3); c.stroke(); c.restore();
    c.lineWidth = 2; c.strokeStyle = '#3a4a60'; c.stroke(dom); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-13, -21, 5, 2.6, -0.7, 0, TAU); c.fill();
    this.solid(c, P('M-66 2 C-50 -13 50 -13 66 2 C50 21 -50 21 -66 2 Z'), '#a9b6c9', { x0: -66, x1: 66, y0: -10, y1: 16, line: 2.2 }); c.fillStyle = 'rgba(42,32,54,.35)'; c.beginPath(); c.ellipse(0, 11, 22, 5, 0, 0, TAU); c.fill();
    for (let i = 0; i < 7; i++) { const x = -48 + i * 16, an = ((t * 6) | 0) % 7 === i || ((t * 6 + 3) | 0) % 7 === i; c.fillStyle = an ? '#fff6b0' : '#e2412f'; c.beginPath(); c.arc(x, 2 + 4 * (1 - (x / 56) ** 2), 3.6, 0, TAU); c.fill(); }
  },
  /* Riesenpilz rot mit Punkten, Zwergenpilz blau. Steht auf 0,0 */
  pilz(c, art, t = 0) {
    const rot = art === 1, col = rot ? '#e2412f' : '#3f8fe0', P = s => new Path2D(s); c.save(); const w = Math.sin(t * 3) * 0.04; c.scale(1 + w, 1 - w);
    this.solid(c, P('M-7 0 C-9 -8 -7 -14 -6 -18 L6 -18 C7 -14 9 -8 7 0 Z'), '#fff1d6', { x0: -8, x1: 8, y0: -18, y1: 0 }); this.solid(c, P('M-20 -15 C-20 -34 -9 -40 0 -40 C9 -40 20 -34 20 -15 C10 -11 -10 -11 -20 -15 Z'), col, { x0: -20, x1: 20, y0: -40, y1: -12 });
    c.fillStyle = '#fff8ea'; for (const [x, y, r] of [[-10, -24, 4], [2, -32, 4.4], [11, -21, 3.4], [-1, -18, 2.6]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } c.fillStyle = '#3a2a40'; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 2.8, -9, 1.5, 0, TAU); c.fill(); } c.restore();
  },
  /* Krone oder Narrenkappe auf der Turmspitze */
  hut(c, art, design, t) {
    const [x, y, s, r] = HUTPLATZ[design], P = q => new Path2D(q); c.save(); c.translate(x, y); c.rotate(r + (art === 'narr' ? Math.sin(t * 2.2) * 0.04 : 0)); c.scale(s, s);
    if (art === 'krone') {
      this.solid(c, P('M-21 4 L-25 -19 L-12 -8 L0 -26 L12 -8 L25 -19 L21 4 Z'), '#ffcb3a', { x0: -25, x1: 25, y0: -26, y1: 4, line: 2.2 }); c.fillStyle = '#c98a1a'; c.fillRect(-20, -1, 40, 3);
      for (const [px, py, col] of [[-25, -20, '#e2412f'], [0, -27, '#4fb8ff'], [25, -20, '#e2412f']]) { c.fillStyle = col; c.strokeStyle = '#6a4210'; c.lineWidth = 1.3; c.beginPath(); c.arc(px, py, 3.6, 0, TAU); c.fill(); c.stroke(); } const g = Math.max(0, Math.sin(t * 1.7)) ** 12; if (g > 0.02) { c.fillStyle = rgba('#ffffff', g); c.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? 2 : 10; c.lineTo(-11 + Math.cos((i * TAU) / 8) * q, -7 + Math.sin((i * TAU) / 8) * q); } c.fill(); }
    } else {
      const zipf = (k, col, d) => { const w = Math.sin(t * 5 + d) * 3; this.solid(c, P(`M${-14 * k} 4 C${-20 * k} -16 ${(-26 * k)} ${-30 + w} ${-38 * k} ${-10 + w} C${-30 * k} ${-18 + w} ${-16 * k} -8 ${10 * k} 4 Z`), col, { x0: k > 0 ? -38 : -10, x1: k > 0 ? 10 : 38, y0: -30, y1: 4, line: 2 }); c.fillStyle = '#ffcb3a'; c.strokeStyle = '#6a4210'; c.lineWidth = 1.3; c.beginPath(); c.arc(-38 * k, -8 + w, 4.2, 0, TAU); c.fill(); c.stroke(); };
      zipf(1, '#8e55cf', 0); zipf(-1, '#43a047', 1.4); const w = Math.sin(t * 5 + 2.6) * 3; this.solid(c, P(`M-13 4 C-10 -14 -4 -22 ${w} -34 C8 -20 11 -14 13 4 Z`), '#f4b41f', { x0: -13, x1: 13, y0: -34, y1: 4, line: 2 }); c.fillStyle = '#e2412f'; c.strokeStyle = '#6a4210'; c.lineWidth = 1.3; c.beginPath(); c.arc(w, -36, 4.2, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#fff3dc'; c.strokeStyle = '#6a4210'; c.beginPath(); c.roundRect(-21, 0, 42, 7, 3.5); c.fill(); c.stroke();
    } c.restore();
  },
  /* Teamzeichen: Wolke und Blitz, bei Menschen gegen Computer Herz und Zahnrad, im Abenteuer Blitz und Mond */
  teamMarke(c, art, team, r) {
    c.save(); c.scale(r / 10, r / 10); c.fillStyle = TEAMS[team].c; c.strokeStyle = INK; c.lineWidth = 2.4; c.lineJoin = 'round'; c.beginPath();
    if (art === 3 && team === 2) { c.arc(0, 0, 9.5, -1.15, 3.35); c.arc(4.4, -3.4, 7.4, 2.75, -0.75, true); }
    else if (art === 3) { c.moveTo(3, -11); c.lineTo(-7, 2); c.lineTo(-1, 2); c.lineTo(-3.5, 11); c.lineTo(7.5, -3); c.lineTo(1, -3); }
    else if (art === 2 && team === 1) { c.moveTo(0, 9); c.bezierCurveTo(-13, 0, -11, -10, -4.5, -9); c.bezierCurveTo(-1.5, -8.6, 0, -6, 0, -4.5); c.bezierCurveTo(0, -6, 1.5, -8.6, 4.5, -9); c.bezierCurveTo(11, -10, 13, 0, 0, 9); }
    else if (art === 2) { for (let i = 0; i < 16; i++) { const q = i % 4 < 2 ? 10 : 7, a = ((i + 0.5) / 16) * TAU; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } }
    else if (team === 1) { c.moveTo(-8, 6); c.arc(-6.5, 1, 5, 2, 4.6); c.arc(0, -3.5, 6, 3.6, 6); c.arc(7, 1.2, 4.8, 5, 7.9); }
    else { c.moveTo(3, -11); c.lineTo(-7, 2); c.lineTo(-1, 2); c.lineTo(-3.5, 11); c.lineTo(7.5, -3); c.lineTo(1, -3); }
    c.closePath(); c.stroke(); c.fill(); if (art === 2 && team === 2) { c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 2.8, 0, TAU); c.fill(); } c.restore();
  },
  mehr: {
    disco(c, t) { const n = 5; c.save(); c.fillStyle = '#c9d3e6'; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill(); c.clip(); for (let y = -n; y < n; y++) for (let x = -n; x < n; x++) { const k = ((x * 7 + y * 13 + ((t * 7) | 0)) % 5 + 5) % 5; c.fillStyle = k < 2 ? DISCOLICHT[(x + y + 20) % 5] : k === 2 ? '#ffffff' : '#8e9ab4'; c.fillRect(x * 4.4 + 0.4, y * 4.4 + 0.4, 3.6, 3.6); } c.restore(); c.strokeStyle = '#4a4058'; c.lineWidth = 1.8; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.stroke(); },
    meteor(c, t, { poly }) { c.globalCompositeOperation = 'lighter'; c.globalAlpha *= 0.8; c.drawImage(Art.glow('#ff7a2a'), -46, -46, 92, 92); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; poly([[-13, -4], [-6, -13], [6, -11], [13, -2], [9, 10], [-3, 13], [-12, 7]], '#5a4350'); poly([[-9, -3], [-4, -9], [3, -7], [0, 0]], '#8a6a70'); c.fillStyle = '#ffb347'; for (const [x, y, r] of [[5, 4, 2.6], [-4, 6, 2], [7, -5, 1.8]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } },
    huhn(c) { c.save(); c.translate(-1, 15); c.scale(0.76, 0.76); Art.huhn(c, {}); c.restore(); },
    ufo(c) { c.save(); c.translate(0, 2); c.scale(0.25, 0.25); Art.ufo(c, 0); c.restore(); },
    riese(c) { c.save(); c.translate(0, 14); c.scale(0.72, 0.72); Art.pilz(c, 1); c.restore(); },
    krone(c) { c.save(); c.translate(0, 64); c.scale(0.55, 0.55); Art.hut(c, 'krone', 4, 0); c.restore(); },
  },
});

Object.assign(View.prototype, {
  _wirbelEv(ev, px) {
    const A = this.audio, mir = id => this.meIds && this.meIds.includes(id);
    switch (ev[0]) {
      case 'huhn': A.play('huhn', { x: px(ev[2]), pitch: ev[1] }); this._federn(ev[2], ev[3] - 14, 7); break;
      case 'boing': A.play('boing', { x: px(ev[1]) }); this._p({ k: 'ring', x: ev[1], y: ev[2] - 4, r0: 4, r1: 40, life: 0.3, c: '#ffd1e2', w: 5, flat: true }); break;
      case 'ufo': A.play('ufo', {}); break;
      case 'strahl': A.play('strahl', { x: this._v(ev[1]).last ? px(this._v(ev[1]).last.x) : 0.5 }); break;
      case 'plumps': { const t = this._v(ev[1]).last; if (t) this.text(t.x, t.y - 130, 'Plumps!', '#d6ffb0', 26, 1.5); break; }
      case 'ufoau': A.play('clank', { x: px(ev[1]) }); this._p({ k: 'ring', x: ev[1], y: ev[2], r0: 30, r1: 90, life: 0.3, c: '#d6ffb0', w: 6 }); this.ufoAu = 0.5; break;
      case 'ufoweg': A.play('ufoweg', { x: px(ev[2]) }); this._boom(ev[2], ev[3], 34, 'ufo'); break;
      case 'disco': A.play('disco', { x: px(ev[1]) }); this.discos.push({ x: ev[1], y: ev[2], t: 0 }); break;
      case 'gross': {
        const v = this._v(ev[1]), t = v.last; A.play(ev[2] === 1 ? 'riese' : ev[2] === 2 ? 'zwerg' : 'normal', { x: t ? px(t.x) : 0.5 }); if (!t) break; if (ev[2]) this.text(t.x, t.y - 165, ev[2] === 1 ? 'RIESIG!' : 'winzig!', ev[2] === 1 ? '#ff9a7a' : '#9fd2ff', ev[2] === 1 ? 38 : 19, 1.8);
        for (let i = 0; i < 14; i++) { const a = rand(TAU); this._p({ k: 'star', x: t.x + Math.cos(a) * 30, y: t.y - 50 + Math.sin(a) * 40, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, s: rand(4, 8), life: rand(0.4, 0.9), c: pick(['#ffffff', ev[2] === 1 ? '#ff8a6a' : '#8fc8ff']) }); } if (ev[2] === 1) this.shake = Math.max(this.shake, 0.3); break;
      }
      case 'hut': {
        const alt = this.krone; this.krone = ev[1]; this.narr = ev[2]; if (alt === ev[1] || ev[1] < 0) break; const t = this._v(ev[1]).last; A.play('krone', { x: t ? px(t.x) : 0.5 });
        if (t) { this.text(t.x, t.y - 175, mir(ev[1]) ? 'Deine Krone!' : 'Neue Krone!', '#ffe27a', 24, 2); for (let i = 0; i < 16; i++) this._p({ k: 'star', x: t.x + rand(-30, 30), y: t.y - rand(90, 130), vx: rand(-90, 90), vy: rand(-160, -40), s: rand(4, 8), life: rand(0.6, 1.2), c: pick(['#ffe27a', '#ffffff']), g: 220 }); } break;
      }
    }
  },
  _federn(x, y, n) { for (let i = 0; i < n * (this.q < 1 ? 0.6 : 1); i++) { const a = rand(TAU), v = rand(60, 260); this._p({ k: 'feder', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, s: rand(6, 12), rot: rand(6), vr: rand(-3, 3), life: rand(1.2, 2.6), c: pick(['#ffffff', '#fff4dc', '#e8c9a0']), drag: 2.6, g: 150, vorn: true }); } },
  _drawMehr(c, p, u) {
    c.save(); c.translate(p.x, p.y); c.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
    if (p.k === 'feder') { c.rotate(p.rot + Math.sin(p.t * 4) * 0.6); c.fillStyle = p.c; c.strokeStyle = 'rgba(58,42,64,.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-p.s, 0); c.quadraticCurveTo(0, -p.s * 0.5, p.s, 0); c.quadraticCurveTo(0, p.s * 0.5, -p.s, 0); c.fill(); c.stroke(); }
    else if (p.k === 'note') { c.rotate(p.rot + Math.sin(p.t * 6) * 0.2); c.fillStyle = c.strokeStyle = p.c; c.lineWidth = p.s * 0.2; c.beginPath(); c.ellipse(-p.s * 0.3, p.s * 0.5, p.s * 0.42, p.s * 0.3, -0.4, 0, TAU); c.fill(); c.beginPath(); c.moveTo(p.s * 0.05, p.s * 0.45); c.lineTo(p.s * 0.05, -p.s * 0.8); c.quadraticCurveTo(p.s * 0.2, -p.s * 0.35, p.s * 0.65, -p.s * 0.3); c.stroke(); }
    c.restore(); c.globalAlpha = 1;
  },

  _drawHuhn(c, h, dt) {
    if (h.x < this.vl - 40 || h.x > this.vr + 40) return; const flug = h.st === 2; c.save(); c.translate(h.x, h.y);
    if (flug) { const a = this.ft * 11 + h.id; c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5; c.drawImage(Art.glow('#ff9a3a'), -48, -62, 96, 96); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.translate(0, -16); c.rotate(a * h.dir); c.translate(0, 16); if (Math.random() < dt * 14) this._federn(h.x, h.y - 14, 1); if (Math.random() < dt * 16) this._p({ k: 'puff', x: h.x, y: h.y - 12, vx: 0, vy: -20, r0: 4, r1: 10, life: 0.45, cols: ['#fff3c8', '#ffb35a', '#8a7a80'], a: 0.7, drag: 1 }); }
    const boden = this.topAt(h.x, h.y), luft = !flug && h.y < boden - 8; c.scale(h.dir * 1.12, 1.12); Art.huhn(c, { v: h.id, lauf: h.st === 0 ? this.ft * 11 + h.id : 0, pick: h.st === 1 && !luft ? sat(Math.sin(this.ft * 9 + h.id) * 1.4) : 0, flug: flug || luft, t: this.ft }); c.restore();
  },
  _drawStrahl(c, u) {
    if (u.st < 1 || u.st > 3) return; const g = this.topAt(clamp(u.x, 0, this.W), u.y) + 6, q = c.createLinearGradient(0, u.y, 0, g), f = 0.75 + 0.25 * Math.sin(this.ft * 14); q.addColorStop(0, rgba('#d9ffb0', 0.75 * f)); q.addColorStop(1, rgba('#9dff6a', 0.12)); c.globalCompositeOperation = 'lighter'; c.fillStyle = q; c.beginPath(); c.moveTo(u.x - 20, u.y + 10); c.lineTo(u.x + 20, u.y + 10); c.lineTo(u.x + 66, g); c.lineTo(u.x - 66, g); c.fill();
    c.strokeStyle = rgba('#eaffd0', 0.6); c.lineWidth = 3; for (let i = 0; i < 4; i++) { const k = 1 - ((this.ft * 0.9 + i / 4) % 1), y = lerp(u.y + 14, g, k), w = 20 + 44 * k; c.globalAlpha = 0.7 * Math.sin(k * Math.PI); c.beginPath(); c.ellipse(u.x, y, w, w * 0.2, 0, 0, TAU); c.stroke(); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  },
  _drawUfo(c, u, dt) {
    this.ufoAu = Math.max(0, (this.ufoAu || 0) - dt); const ab = u.st === 6; c.save(); c.translate(u.x + (this.ufoAu > 0 ? Math.sin(this.t * 80) * 4 : 0), u.y + (ab ? 0 : Math.sin(this.ft * 3) * 6)); c.rotate(ab ? this.ft * 5 : Math.sin(this.ft * 2.1) * 0.08); Art.ufo(c, this.ft, ab || this.ufoAu > 0 || u.st === 5); c.restore();
    if (ab && Math.random() < dt * 40) this._p({ k: 'puff', x: u.x + rand(-30, 30), y: u.y, vx: 0, vy: -50, r0: 9, r1: rand(20, 36), life: rand(0.6, 1.2), cols: ['#ffd06a', '#e0602a', '#4a3a48'], a: 0.8, drag: 1 });
  },
  _drawDiscos(c, dt) {
    for (const d of this.discos) {
      d.t += dt; const k = Math.min(sat(d.t / 0.5), sat((DISCO.dauer + 0.3 - d.t) / 0.5)), y = d.y - 265 * easeOut(sat(d.t / 0.5)); if (k <= 0) continue; c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + Math.sin(d.t * 1.7 + i * 1.05) * 1.1, L = 390; c.globalAlpha = 0.24 * k; c.fillStyle = DISCOLICHT[i % 5]; c.beginPath(); c.moveTo(d.x, y); c.lineTo(d.x + Math.cos(a - 0.09) * L, y + Math.sin(a - 0.09) * L); c.lineTo(d.x + Math.cos(a + 0.09) * L, y + Math.sin(a + 0.09) * L); c.fill(); }
      c.globalAlpha = 0.6 * k; c.drawImage(Art.glow(DISCOLICHT[((d.t * 4) | 0) % 5]), d.x - 90, y - 90, 180, 180); c.globalAlpha = k; c.globalCompositeOperation = 'source-over'; c.strokeStyle = '#4a4058'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(d.x, y - 24); c.lineTo(d.x, y - 700); c.stroke(); c.save(); c.translate(d.x, y); c.scale(2.3, 2.3); Art.mehr.disco(c, d.t); c.restore(); c.globalAlpha = 1;
    }
    if (this.discos.length) this.discos = this.discos.filter(d => d.t < DISCO.dauer + 0.3);
  },

  /* --- Sonderregeln --------------------------------------------------- */
  _regelHimmel(c, W, H) {
    if (this.regel === 'mond') {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(10,10,44,.92)'); g.addColorStop(0.7, 'rgba(38,26,92,.72)'); g.addColorStop(1, 'rgba(60,34,110,.4)'); c.fillStyle = g; c.fillRect(0, 0, W, H); const r = makeRng(this.seed ^ 0x51);
      for (let i = 0; i < 170; i++) { c.globalAlpha = 0.3 + r() * 0.7; c.fillStyle = r() < 0.25 ? '#ffe6b0' : '#e6f4ff'; c.beginPath(); c.arc(r() * W, r() * H * 0.72, 0.5 + r() * 1.3, 0, TAU); c.fill(); } c.globalAlpha = 1;
      const x = W * (this.B.sun[0] < 0.5 ? 0.74 : 0.24), y = H * 0.27, R = H * 0.17; c.globalAlpha = 0.6; c.drawImage(Art.glow('#9fc8ff'), x - R * 2.6, y - R * 2.6, R * 5.2, R * 5.2); c.globalAlpha = 1; c.fillStyle = '#3f7fd0'; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); c.save(); c.clip();   // von hier aus geht die Erde auf
      c.fillStyle = '#5fb878'; for (const [a, b, q, w] of [[-0.45, -0.3, 0.42, 0.3], [0.3, 0.1, 0.34, 0.46], [-0.2, 0.62, 0.4, 0.2], [0.62, -0.62, 0.22, 0.18]]) { c.beginPath(); c.ellipse(x + a * R, y + b * R, q * R, w * R, 0.5, 0, TAU); c.fill(); } c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = R * 0.09; c.lineCap = 'round'; for (const [a, b, l] of [[-0.7, 0.12, 0.7], [0.05, -0.45, 0.6], [-0.1, 0.38, 0.8]]) { c.beginPath(); c.moveTo(x + a * R, y + b * R); c.quadraticCurveTo(x + (a + l / 2) * R, y + (b - 0.12) * R, x + (a + l) * R, y + b * R); c.stroke(); }
      c.fillStyle = 'rgba(12,10,50,.5)'; c.beginPath(); c.arc(x, y, R, -1, 2.2); c.arc(x - R * 0.4, y - R * 0.35, R * 1.05, 1.8, -0.4, true); c.fill(); c.restore();
    } else if (this.regel === 'orkan') { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(24,30,48,.85)'); g.addColorStop(1, 'rgba(70,84,104,.55)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    else if (this.regel === 'meteor') { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(58,10,24,.8)'); g.addColorStop(1, 'rgba(240,110,40,.35)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  },
  _drawRegel(c, S, ui, dt) {
    const vw = this.vw, vh = this.vh; this.sicht = null;
    if (this.regel === 'nebel') this._nebel(c, S, ui);
    else if (this.regel === 'orkan') {
      const W = this.wind || 0, n = Math.round((vw * vh) / 9000), schr = clamp(W / 90, -1.5, 1.5), t = this.ft; c.strokeStyle = '#cfe0f0'; c.lineWidth = 1.5; c.globalAlpha = 0.4; c.beginPath();
      for (let i = 0; i < n; i++) { const z = 0.6 + hash01(i * 7) * 0.7, y = ((hash01(i * 13 + 1) + t * 1.25 * z) % 1.1) * vh, x = (((hash01(i * 29 + 3) * 1.4 + (y / vh) * schr * 0.35 + (this.regenX = (this.regenX || 0) + (W * dt) / (n * 900))) % 1.3) + 1.3) % 1.3 * vw - vw * 0.15, l = 17 * z; c.moveTo(x, y); c.lineTo(x - l * schr, y - l); } c.stroke(); c.globalAlpha = 1;
      if ((this.blitzT -= dt) < 0) { this.blitzT = rand(6, 13); if (this.S.phase === 'battle' && !ui.plain) { this.audio.play('donner', {}); if (!this.reduced) this.flash = Math.max(this.flash, 0.45); } }
    }
  },
  /* Dichter Nebel mit Löchern: um den eigenen Turm und die der eigenen Leute, um Schüsse und Explosionen */
  _nebel(c, S, ui) {
    const s = this.cam.s, loch = [], mein = ui.meIds.map(id => this.roster.get(id)?.team).filter(Boolean), alle = ui.plain || !ui.meIds.length;
    for (const t of S.towers) { const ich = ui.meIds.includes(t.id); if (alle ? t.alive : ich || (t.alive && mein.includes(this.roster.get(t.id)?.team))) loch.push([t.x, t.y - 50, ich ? 250 : 170]); }
    for (const q of S.shots) loch.push([q.x, q.y, q.k === 'flamme' ? 80 : 95]); for (const h of S.huehner) if (h.st === 2) loch.push([h.x, h.y, 90]); if (S.ufo) loch.push([S.ufo.x, S.ufo.y, 120]); if (S.ufo && S.ufo.st > 0 && S.ufo.st < 4) loch.push([S.ufo.x, S.ufo.y + 150, 120]);
    for (const p of this.parts) if (p.k === 'glow' && p.r > 60) loch.push([p.x, p.y, p.r * 1.25 * (1 - p.t / p.life) + 40]); for (const d of this.discos) loch.push([d.x, d.y - 90, 210]);
    const f = 6, w = Math.ceil(this.vw / f), h = Math.ceil(this.vh / f); if (!this.nebelK || this.nebelK.width !== w || this.nebelK.height !== h) this.nebelK = makeCanvas(w, h);
    const q = this.nebelK.getContext('2d'), col = mix(this.B.haze, '#dfe6ee', 0.55), y0 = (this.oy + 150 * s) / f; q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, w, h); const g = q.createLinearGradient(0, y0, 0, y0 + (260 * s) / f); g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, 0.92)); q.fillStyle = g; q.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { const x = (((i / 9 + this.ft * 0.006 * (1 + (i % 3))) % 1.3) - 0.15) * w, y = (0.3 + 0.07 * i) * h, r = h * (0.28 + 0.05 * (i % 4)); q.globalAlpha = 0.5; q.drawImage(Art.glow(i % 2 ? '#ffffff' : col), x - r * 1.6, y - r * 0.6, r * 3.2, r * 1.2); }
    q.globalAlpha = 1; q.globalCompositeOperation = 'destination-out'; const pinsel = Art.get('loch', () => { const k = makeCanvas(64, 64), b = k.getContext('2d'), z = b.createRadialGradient(32, 32, 0, 32, 32, 32); z.addColorStop(0, '#000'); z.addColorStop(0.55, 'rgba(0,0,0,.92)'); z.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = z; b.fillRect(0, 0, 64, 64); return k; });
    for (const [x, y, r] of loch) { const R = (r * s) / f, X = (this.ox + x * s) / f, Y = (this.oy + y * s) / f; if (X > -R && X < w + R) q.drawImage(pinsel, X - R, Y - R, R * 2, R * 2); }
    const frei = this.S.phase !== 'battle' || this.party >= 0 && this.focus ? 0.4 : 1; c.globalAlpha = frei * (ui.plain ? 0.6 : 1); c.imageSmoothingEnabled = true; c.drawImage(this.nebelK, 0, 0, this.vw, this.vh); c.globalAlpha = 1; if (frei === 1 && !ui.plain) this.sicht = loch;
  },
  _sieht(x, y) { return this.sicht.some(([a, b, r]) => (a - x) ** 2 + (b - y) ** 2 < (r * 0.8) ** 2); },
});
