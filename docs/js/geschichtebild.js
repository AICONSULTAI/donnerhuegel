'use strict';
/* Zeichnet das Abenteuer: Kostüme der Figuren, Gerüst und Uhr über umgepusteten Helden, den Blitz beim Doppelwumms. */

const KOSTHOCH = { oma: 14, bumm: 26, knurr: 14, trutz: 8, ali1: 22, ali2: 22 };   // so viel höher steht der Name

Object.assign(Art, {
  /* Was eine Figur trägt. Nullpunkt wie beim Turm: Füße in der Mitte */
  kostuem(c, fig, design, t = 0) {
    const P = s => new Path2D(s), ink = '#3a2a40', oben = f => { const [x, y, s, r] = HUTPLATZ[design]; c.save(); c.translate(x, y); c.rotate(r); c.scale(s, s); f(); c.restore(); }; c.lineJoin = c.lineCap = 'round';
    switch (fig) {
      case 'bumm': oben(() => {   // Schlafmütze mit Bommel
        const w = Math.sin(t * 2.1) * 3; this.solid(c, P(`M-21 3 C-20 -20 -8 -36 9 -37 C27 -38 37 -24 ${39 + w} -6 C31 -17 24 -19 19 -13 C20 -6 21 0 21 3 Z`), '#5b7fd6', { x0: -21, x1: 39, y0: -37, y1: 3, line: 2.2 });
        c.save(); c.clip(P(`M-21 3 C-20 -20 -8 -36 9 -37 C27 -38 37 -24 ${39 + w} -6 C31 -17 24 -19 19 -13 C20 -6 21 0 21 3 Z`)); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 4.5; for (const a of [-16, 0, 16]) { c.beginPath(); c.moveTo(a - 14, 8); c.lineTo(a + 16, -44); c.stroke(); } c.restore();
        c.fillStyle = '#fff3dc'; c.strokeStyle = ink; c.lineWidth = 1.8; c.beginPath(); c.roundRect(-24, -2, 48, 9, 4.5); c.fill(); c.stroke(); c.beginPath(); c.arc(40 + w, -2, 6.4, 0, TAU); c.fill(); c.stroke();
      }); break;
      case 'oma': oben(() => {   // Dutt mit Stricknadeln
        c.strokeStyle = '#c9a24a'; c.lineWidth = 2.6; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(-s * 13, -7); c.lineTo(s * 15, -31); c.stroke(); c.fillStyle = '#e2412f'; c.beginPath(); c.arc(s * 15, -31, 2.8, 0, TAU); c.fill(); }
        this.solid(c, P('M-22 4 C-24 -12 -12 -17 0 -17 C12 -17 24 -12 22 4 Z'), '#d9d6df', { x0: -22, x1: 22, y0: -17, y1: 4, line: 2 }); this.solid(c, P('M-11 -15 C-13 -29 13 -29 11 -15 C8 -10 -8 -10 -11 -15 Z'), '#eceaf0', { x0: -12, x1: 12, y0: -27, y1: -11, line: 2 });
      }); c.strokeStyle = '#8a5a1c'; c.lineWidth = 2.6; for (const s of [-1, 1]) { c.fillStyle = 'rgba(210,240,255,.22)'; c.beginPath(); c.arc(s * 10.8, -37, 10.6, 0, TAU); c.fill(); c.stroke(); } c.beginPath(); c.moveTo(-21, -39); c.lineTo(-29, -42); c.moveTo(21, -39); c.lineTo(29, -42); c.stroke(); break;
      case 'zack': {   // Räubermaske
        const p = P('M-27 -47 C-16 -52 -6 -47 0 -43 C6 -47 16 -52 27 -47 C28 -33 20 -24 10 -25 C5 -25 2 -29 0 -31 C-2 -29 -5 -25 -10 -25 C-20 -24 -28 -33 -27 -47 Z'); for (const s of [-1, 1]) { p.moveTo(s * 10.5 + 7.6, -37.4); p.arc(s * 10.5, -37.4, 7.6, 0, TAU); }
        c.fillStyle = '#2a2036'; c.fill(p, 'evenodd'); break;
      }
      case 'franz': c.save(); c.translate(13, -57); c.rotate(-0.55); c.fillStyle = '#f2c79a'; c.strokeStyle = ink; c.lineWidth = 1.4; c.beginPath(); c.roundRect(-11, -4, 22, 8, 4); c.fill(); c.stroke(); c.fillStyle = '#e0a870'; c.fillRect(-4, -3.4, 8, 6.8); c.restore(); break;   // Pflaster
      case 'knurr': oben(() => {   // Strohhut mit Hühnerfeder
        c.save(); c.translate(15, -12); c.rotate(0.5 + Math.sin(t * 2.4) * 0.06); this.solid(c, P('M0 0 C-7 -10 -4 -24 3 -30 C9 -22 8 -9 0 0 Z'), '#fff8ea', { x0: -5, x1: 8, y0: -30, y1: 0, line: 1.6 }); c.restore();
        this.solid(c, P('M-17 -2 C-18 -22 -9 -25 0 -25 C9 -25 18 -22 17 -2 Z'), '#ecc65a', { x0: -17, x1: 17, y0: -25, y1: -2, line: 2 }); c.fillStyle = '#b5382c'; c.fillRect(-16.4, -9, 32.8, 6); this.solid(c, P('M-35 0 C-32 -8 32 -8 35 0 C30 8 -30 8 -35 0 Z'), '#e3b84a', { x0: -35, x1: 35, y0: -6, y1: 6, line: 2 });
      }); break;
      case 'trutz': oben(() => { for (const x of [-15, 0, 15]) { this.solid(c, P(`M${x - 6.5} 3 L${x - 6.5} -13 C${x - 6.5} -17 ${x + 6.5} -17 ${x + 6.5} -13 L${x + 6.5} 3 Z`), '#f27fae', { x0: x - 7, x1: x + 7, y0: -16, y1: 3, line: 1.8 }); c.strokeStyle = 'rgba(58,42,64,.45)'; c.lineWidth = 1.3; for (const y of [-9, -4]) { c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + 6, y); c.stroke(); } } }); break;   // Lockenwickler
      case 'ali1': case 'ali2': oben(() => { for (const s of [-1, 1]) { const w = Math.sin(t * 3 + s) * 3; c.strokeStyle = '#3f5a36'; c.lineWidth = 3; c.beginPath(); c.moveTo(s * 8, 0); c.quadraticCurveTo(s * 9, -16, s * 17 + w, -27); c.stroke(); c.globalCompositeOperation = 'lighter'; c.globalAlpha *= 0.7; c.drawImage(Art.glow('#8dff5a'), s * 17 + w - 15, -45, 30, 30); c.globalAlpha /= 0.7; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#a4f075'; c.strokeStyle = '#2f4a28'; c.lineWidth = 1.6; c.beginPath(); c.arc(s * 17 + w, -30, 5, 0, TAU); c.fill(); c.stroke(); } }); break;
    }
  },
});

Object.assign(View.prototype, {
  wetter(regel) { this.regel = regel; this._backdrop(); },
  _buchEv(ev, px) {
    const A = this.audio, v = this._v(ev[1]);
    switch (ev[0]) {
      case 'auf': {
        const [, , x, y] = ev; Object.assign(v, { dead: false, rx: 0, hp: 0, gt: 0, feet: null, squash: 1, ang: undefined, last: { x, y } }); A.play('auf', { x: px(x) }); const g = this.topAt(x); if (!this.regie && !this.roster.get(ev[1])?.fig) this.text(x, y - 120, 'Wieder da!', '#ffe27a', 26, 1.6);
        for (let i = 0; i < 16; i++) this._p({ k: 'star', x: x + rand(-34, 34), y: y - rand(0, 90), vx: rand(-110, 110), vy: rand(-120, 20), s: rand(4, 9), life: rand(0.5, 1.1), c: pick(['#ffe27a', '#ffffff', '#ffb02e']), g: 160 }); for (let i = 0; i < 6; i++) this._p({ k: 'puff', x: x + rand(-30, 30), y: g - rand(0, 14), vx: rand(-60, 60), vy: rand(-40, -10), r0: 6, r1: rand(18, 30), life: rand(0.5, 1), cols: ['#fff3dc', '#cfc3b0'], a: 0.6, drag: 2 }); break;
      }
      case 'sag': { v.say = SPRUCH[ev[2]] || ''; v.sayT = v.sayD = 3.4; const R = this.roster.get(ev[1]); A.play('voice', { x: v.last ? px(v.last.x) : 0.5, pitch: ev[1], hoch: STIMME[R?.fig] || 1 }); break; }
      case 'wumms': {
        const [, x, y] = ev; A.play('wumms', { x: px(x) }); this.text(x, y - 130, 'Doppelwumms!', '#ffe27a', 46, 1.9); this.shake = Math.max(this.shake, 0.75); if (!this.reduced) this.flash = Math.max(this.flash, 0.6);
        const pts = [[x + rand(-130, 130), y - 1000]]; for (let i = 1; i < 9; i++) pts.push([lerp(pts[0][0], x, i / 9) + rand(-46, 46), y - 1000 * (1 - i / 9)]); pts.push([x, y]); this.blitze.push({ t: 0, pts, a: rand(3, 6) | 0 });
        for (let i = 0; i < 18; i++) { const a = rand(TAU), w = rand(140, 420); this._p({ k: 'star', x, y, vx: Math.cos(a) * w, vy: Math.sin(a) * w, s: rand(5, 11), life: rand(0.3, 0.8), c: pick(['#ffffff', '#ffe27a', '#bfe6ff']) }); } break;
      }
      case 'wetter': this.wetter(ev[1]); A.play('donner', {}); if (!this.reduced) this.flash = Math.max(this.flash, 0.5); break;
    }
  },
  _drawBlitze(c, dt) {
    if (!this.blitze.length) return;
    for (const b of this.blitze) {
      b.t += dt; const u = b.t / 0.8; if (u > 1) continue; c.globalAlpha = (1 - u) * (Math.sin(b.t * 60) > -0.3 ? 1 : 0.45); c.lineJoin = c.lineCap = 'round'; const zug = (p, q = 1) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); for (const [w, col] of [[44, 'rgba(140,200,255,.35)'], [20, '#ffd23a'], [8, '#ffffff']]) { c.lineWidth = w * q; c.strokeStyle = col; c.stroke(); } };
      zug(b.pts); const [x, y] = b.pts[b.a]; zug([[x, y], [x + 60, y + 70], [x + 48, y + 120], [x + 104, y + 190]], 0.5);
    } c.globalAlpha = 1; this.blitze = this.blitze.filter(b => b.t < 0.8);
  },
  /* Ein Held wird wieder aufgebaut: Gerüst über der Ruine, am Boden die Zone, in der Helfen zählt */
  _drawBau(c, t, dt) {
    const v = this._v(t.id), R = this.roster.get(t.id); if (!(t.bau > 0) || !R || R.fig) return; const x = v.rx || t.x, y = this.topAt(x) + 2, u = 1 - t.bau / TEAMWERK.bau, h = 26 + 74 * u; c.save();
    c.fillStyle = t.hilfe ? '#ffe27a' : 'rgba(255,243,220,.7)'; for (let d = -TEAMWERK.nah; d <= TEAMWERK.nah; d += 20) { const q = clamp(x + d, 0, this.W); c.beginPath(); c.ellipse(q, this.topAt(q) - 3, 5, 2.4, 0, 0, TAU); c.fill(); }
    c.translate(x, y); c.lineCap = 'round'; for (const [w, col] of [[8, '#5a3a22'], [4.6, '#d49a55']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const s of [-1, 1]) { c.moveTo(s * 34, 0); c.lineTo(s * 34, -h - 12); } for (let k = 24; k < h; k += 30) { c.moveTo(-38, -k); c.lineTo(38, -k); } c.moveTo(-34, 0); c.lineTo(34, -Math.min(h, 54)); c.stroke(); }
    c.save(); c.beginPath(); c.rect(-75, -h, 150, h + 8); c.clip(); c.globalAlpha = 0.75; c.drawImage(Art.tower(R.design, R.color, 1, this.biome, this.res), -75, -172, 150, 190); c.restore(); c.restore();
    if (Math.random() < dt * (t.hilfe ? 16 : 5)) this._p({ k: 'star', x: x + rand(-34, 34), y: y - h + rand(-8, 8), vx: rand(-60, 60), vy: rand(-90, -20), s: rand(3, 6), life: rand(0.3, 0.6), c: pick(['#ffe27a', '#ffffff']), g: 300 }); if (Math.random() < dt * (t.hilfe ? 5 : 2)) this.audio.play('hammer', { x: x / this.W });
  },
  /* Uhr über der Ruine; bei Schurken nur eine kleine Warnung */
  _bauSchild(c, t) {
    const v = this._v(t.id), R = this.roster.get(t.id); if (!(t.bau > 0) || !R || t.x < -100) return; const [x, y0] = this.toScreen(v.rx || t.x, this.topAt(v.rx || t.x)), held = !R.fig, s = this.cam.s; if (x < 4 || x > this.vw - 4) return;
    const r = held ? clamp(34 * s, 17, 26) : 12, y = y0 - (held ? 152 : 58) * s, col = COLORS[R.color].c; c.fillStyle = rgba(INK, 0.85); c.beginPath(); c.arc(x, y, r + 4, 0, TAU); c.fill(); if (held) { c.strokeStyle = t.hilfe ? '#ffe27a' : col; c.lineWidth = 5; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - t.bau / TEAMWERK.bau)); c.stroke(); }
    c.fillStyle = held ? '#fff3dc' : mix(col, '#ffffff', 0.5); c.font = `800 ${held ? r * 1.05 : 14}px ${FONT}`; c.fillText(String(Math.ceil(t.bau)), x, y + (held ? r * 0.36 : 5)); if (!held) return; const fs = clamp(14 * s + 5, 11, 14); c.font = `800 ${fs}px ${FONT}`; c.lineWidth = 3.4; c.strokeStyle = rgba(INK, 0.8); const T = t.hilfe ? `${R.name}: gleich wieder da` : R.name; c.strokeText(T, x, y - r - 10); c.fillStyle = t.hilfe ? '#ffe27a' : '#ffffff'; c.fillText(T, x, y - r - 10);
  },
});
/* wie hoch oder tief eine Figur redet */
const STIMME = { oma: 1.5, bumm: 0.55, zack: 1.15, franz: 0.85, knurr: 0.7, trutz: 1.35, ali1: 2.1, ali2: 2.4 };
