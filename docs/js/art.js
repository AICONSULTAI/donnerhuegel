'use strict';
/* Alles Gezeichnete: Türme, Geschosse, Symbole, Pflanzen, Wolken, Berge.
   Eine Lichtrichtung (links oben), jede Form: Grundton, Schattenfläche, Lichtkante. */

const INK = '#2a2036';
const Art = {
  cache: new Map(),
  get(key, make) { let v = this.cache.get(key); if (!v) this.cache.set(key, (v = make())); return v; },

  /* Form füllen, Schatten rechts, Licht links; Pfad als Path2D */
  solid(c, p, base, { sh = 0.3, hi = 0.35, x0, x1, y0, y1, line = 1.6, ink = INK, split = 0.6 } = {}) {
    c.fillStyle = base; c.fill(p);
    c.save(); c.clip(p);
    const w = x1 - x0, h = y1 - y0;
    c.fillStyle = rgba(mix(base, '#2a1440', 0.62), sh * 1.5);
    c.beginPath(); c.moveTo(x0 + w * (split + 0.06), y0); c.quadraticCurveTo(x0 + w * (split - 0.07), y0 + h / 2, x0 + w * (split + 0.03), y1); c.lineTo(x1 + 4, y1 + 4); c.lineTo(x1 + 4, y0 - 4); c.fill();
    c.fillStyle = rgba(mix(base, '#fff6d8', 0.75), hi);
    c.fillRect(x0, y0, w * 0.13, h);
    c.restore();
    if (line) { c.lineWidth = line; c.strokeStyle = mix(base, ink, 0.78); c.lineJoin = 'round'; c.stroke(p); }
  },

  glow(color) {
    return this.get('glow' + color, () => {
      const k = makeCanvas(128, 128), c = k.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, rgba(color, 1)); g.addColorStop(0.25, rgba(color, 0.55)); g.addColorStop(0.6, rgba(color, 0.14)); g.addColorStop(1, rgba(color, 0));
      c.fillStyle = g; c.fillRect(0, 0, 128, 128); return k;
    });
  },
  /* Rauch- und Feuerballen mit klarer Schattenkante */
  puff(color, v = 0) {
    return this.get('puff' + color + v, () => {
      const k = makeCanvas(96, 96), c = k.getContext('2d'); c.translate(48, 48);
      const p = new Path2D(), rng = makeRng(77 + v * 31);
      p.arc(0, 0, 30, 0, TAU);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + rng() * 0.5, r = 22 + rng() * 5; const q = new Path2D(); q.arc(Math.cos(a) * r, Math.sin(a) * r, 13 + rng() * 7, 0, TAU); p.addPath(q); }
      c.fillStyle = color; c.fill(p, 'nonzero');
      c.save(); c.globalCompositeOperation = 'source-atop';
      c.fillStyle = rgba(mix(color, '#2a1030', 0.5), 0.5); c.beginPath(); c.arc(-13, -15, 46, 0, TAU); c.rect(60, -60, -120, 120); c.fill('evenodd');
      c.fillStyle = rgba(mix(color, '#ffffff', 0.7), 0.6); c.beginPath(); c.arc(-14, -16, 15, 0, TAU); c.fill();
      c.restore(); return k;
    });
  },

  /* ---------------- Türme ---------------- */
  BODY: {
    0: { top: -84, w: 27 }, 1: { top: -78, w: 24 }, 2: { top: -80, w: 25 }, 3: { top: -88, w: 23 }, 4: { top: -76, w: 28 }, 5: { top: -74, w: 26 },
  },
  tower(design, color, stage, biome, res) {
    return this.get(`t${design}|${color}|${stage}|${biome}|${res}`, () => {
      const k = makeCanvas(150 * res, 190 * res), c = k.getContext('2d');
      c.scale(res, res); c.translate(75, 172);
      this._towerBody(c, design, COLORS[color].c, stage, BIOMES[biome] || BIOMES.wiese);
      return k;
    });
  },
  _towerBody(c, d, col, stage, B) {
    const tint = h => mix(h, B.amb, B.ambK), main = tint(col), wallC = tint(['#e8dcc6', '#cfc3d6', '#f7efe0', '#fbf6ec', '#d8dde6', '#c58f5c'][d]);
    const dark = mix(main, '#241338', 0.35), S = (p, base, o) => this.solid(c, p, base, o);
    const P = s => new Path2D(s);
    const rng = makeRng(d * 91 + 5);
    // Sockel
    S(P('M-34 2 L-31 -13 L31 -13 L34 2 Z'), tint(mix(['#a99c88', '#8d82a0', '#b9a98f', '#9aa6b5', '#8f98aa', '#8a7a70'][d], '#ffffff', 0.05)), { x0: -34, x1: 34, y0: -13, y1: 2 });
    let body;
    if (d === 0) {               // Bergfried
      body = P('M-27 -10 L-25 -76 L25 -76 L27 -10 Z'); S(body, wallC, { x0: -27, x1: 27, y0: -76, y1: -10 });
      this._bricks(c, body, wallC, rng, -76, -10);
      let z = 'M-32 -76 L-32 -98 L-20 -98 L-20 -89 L-7 -89 L-7 -98 L7 -98 L7 -89 L20 -89 L20 -98 L32 -98 L32 -76 L27 -70 L-27 -70 Z';
      if (stage === 2) z = 'M-32 -76 L-32 -98 L-20 -98 L-20 -89 L-10 -89 L-6 -83 L4 -86 L9 -80 L20 -84 L23 -78 L30 -80 L32 -74 L27 -70 L-27 -70 Z';
      S(P(z), main, { x0: -32, x1: 32, y0: -98, y1: -70 });
    } else if (d === 1) {        // Hexenturm: schief und spitz
      body = P('M-24 -10 C-19 -36 -20 -58 -25 -74 L25 -74 C20 -58 19 -36 24 -10 Z'); S(body, wallC, { x0: -25, x1: 25, y0: -74, y1: -10 });
      this._bricks(c, body, wallC, rng, -74, -10);
      const roof = stage === 2 ? P('M-37 -70 C-20 -84 -12 -104 -6 -118 L4 -108 L10 -114 C16 -96 24 -80 37 -70 C20 -64 -20 -64 -37 -70 Z') : P('M-37 -70 C-18 -86 -8 -118 9 -152 C10 -120 20 -84 37 -70 C20 -64 -20 -64 -37 -70 Z');
      S(roof, main, { x0: -37, x1: 37, y0: -152, y1: -64, split: 0.56 });
      c.save(); c.clip(roof); c.strokeStyle = rgba(dark, 0.55); c.lineWidth = 1.6;
      for (let y = -76; y > -140; y -= 11) { c.beginPath(); for (let x = -40; x <= 40; x += 8) { c.moveTo(x + 4, y); c.arc(x, y, 4, 0, Math.PI); } c.stroke(); } c.restore();
    } else if (d === 2) {        // Zwiebelturm
      body = P('M-25 -10 L-25 -72 L25 -72 L25 -10 Z'); S(body, wallC, { x0: -25, x1: 25, y0: -72, y1: -10 });
      S(P('M-30 -68 L-30 -77 L30 -77 L30 -68 Z'), tint('#d6a24a'), { x0: -30, x1: 30, y0: -77, y1: -68 });
      const roof = stage === 2 ? P('M-20 -76 C-44 -92 -36 -112 -14 -116 L-4 -106 L6 -114 C36 -110 44 -92 20 -76 Z') : P('M-20 -76 C-46 -92 -36 -114 -12 -120 C-4 -122 -2 -130 0 -142 C2 -130 4 -122 12 -120 C36 -114 46 -92 20 -76 Z');
      S(roof, main, { x0: -36, x1: 36, y0: -142, y1: -76 });
      c.save(); c.clip(roof); c.strokeStyle = rgba(mix(main, '#ffffff', 0.4), 0.55); c.lineWidth = 2;
      for (const o of [-20, -7, 7, 20]) { c.beginPath(); c.moveTo(o * 0.7, -74); c.quadraticCurveTo(o * 1.9, -98, 0, -140); c.stroke(); } c.restore();
    } else if (d === 3) {        // Leuchtturm
      body = P('M-26 -10 L-19 -80 L19 -80 L26 -10 Z'); S(body, wallC, { x0: -26, x1: 26, y0: -80, y1: -10 });
      c.save(); c.clip(body); c.fillStyle = main; c.beginPath(); c.moveTo(-30, -14); c.lineTo(30, -22); c.lineTo(30, -7); c.lineTo(-30, 1); c.fill(); c.beginPath(); c.moveTo(-30, -62); c.lineTo(30, -72); c.lineTo(30, -54); c.lineTo(-30, -46); c.fill();
      c.fillStyle = rgba('#2a1440', 0.24); c.beginPath(); c.moveTo(8, -82); c.lineTo(8, -8); c.lineTo(30, -8); c.lineTo(30, -82); c.fill(); c.restore();
      S(P('M-26 -80 L-26 -86 L26 -86 L26 -80 Z'), tint('#3d4358'), { x0: -26, x1: 26, y0: -86, y1: -80 });
      if (stage < 2) { S(P('M-13 -86 L-13 -106 L13 -106 L13 -86 Z'), '#ffe38a', { x0: -13, x1: 13, y0: -106, y1: -86, sh: 0.15 }); c.strokeStyle = '#3d4358'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -86); c.lineTo(0, -106); c.stroke(); }
      S(P(stage === 2 ? 'M-19 -87 C-16 -99 -6 -101 1 -95 C8 -101 15 -99 19 -87 Z' : 'M-19 -105 C-16 -122 -6 -127 0 -132 C6 -127 16 -122 19 -105 Z'), main, { x0: -19, x1: 19, y0: -132, y1: -87 });
    } else if (d === 4) {        // Sternwarte
      body = P('M-28 -10 L-26 -70 L26 -70 L28 -10 Z'); S(body, wallC, { x0: -28, x1: 28, y0: -70, y1: -10 });
      S(P('M-32 -66 L-32 -74 L32 -74 L32 -66 Z'), tint('#c99a4a'), { x0: -32, x1: 32, y0: -74, y1: -66 });
      const dome = P('M-29 -74 A29 31 0 0 1 29 -74 Z'); S(dome, main, { x0: -29, x1: 29, y0: -106, y1: -74 });
      c.save(); c.clip(dome); c.strokeStyle = rgba(dark, 0.6); c.lineWidth = 1.6; for (const o of [-22, -9, 9, 22]) { c.beginPath(); c.moveTo(o, -72); c.quadraticCurveTo(o, -92, 0, -106); c.stroke(); }
      c.fillStyle = '#1c2244'; c.beginPath(); c.moveTo(4, -74); c.lineTo(15, -74); c.quadraticCurveTo(14, -92, 5, -106); c.lineTo(1, -106); c.fill(); c.restore();
      if (stage < 2) { c.save(); c.translate(8, -88); c.rotate(-0.75); S(P('M-4 -5 L30 -7 L30 7 L-4 5 Z'), tint('#d6a24a'), { x0: -4, x1: 30, y0: -7, y1: 7 }); c.restore(); }
    } else {                     // Wasserturm
      c.strokeStyle = tint('#6b4630'); c.lineWidth = 5; c.beginPath(); c.moveTo(-24, -10); c.lineTo(-20, -42); c.moveTo(24, -10); c.lineTo(20, -42); c.stroke();
      body = P('M-28 -10 C-31 -30 -31 -52 -27 -72 L27 -72 C31 -52 31 -30 28 -10 Z'); S(body, wallC, { x0: -30, x1: 30, y0: -72, y1: -10 });
      c.save(); c.clip(body); c.strokeStyle = rgba('#5a321d', 0.5); c.lineWidth = 1.5; for (let x = -22; x < 28; x += 9) { c.beginPath(); c.moveTo(x, -74); c.quadraticCurveTo(x * 1.12, -40, x, -8); c.stroke(); } c.restore();
      for (const y of [-19, -66]) S(P(`M-30 ${y} L30 ${y} L30 ${y + 5} L-30 ${y + 5} Z`), tint('#4c5266'), { x0: -30, x1: 30, y0: y, y1: y + 5, line: 1 });
      S(P(stage === 2 ? 'M-35 -70 L-16 -88 L-6 -80 L6 -92 L16 -84 L35 -70 Z' : 'M-35 -70 L0 -104 L35 -70 Z'), main, { x0: -35, x1: 35, y0: -104, y1: -70, split: 0.5 });
    }
    // Tür
    if (d !== 5) { const door = P('M-8 -10 L-8 -17 A8 8 0 0 1 8 -17 L8 -10 Z'); c.fillStyle = tint('#5a3826'); c.fill(door); c.strokeStyle = rgba(INK, 0.6); c.lineWidth = 1.4; c.stroke(door); }
    // Moos und Gras am Sockel
    c.fillStyle = B.turfLo; for (let i = 0; i < 7; i++) { const x = -33 + i * 11 + rng() * 3; c.beginPath(); c.ellipse(x, 2, 7, 4 + rng() * 3, 0, 0, TAU); c.fill(); }
    if (B.weather === 'schnee') { c.save(); c.globalCompositeOperation = 'source-atop'; c.restore(); }
    // Risse, Ruß, Flicken
    if (stage > 0) {
      c.save(); if (body) c.clip(body);
      c.strokeStyle = rgba('#2a1830', 0.75); c.lineWidth = 1.8; c.lineJoin = 'round';
      const crack = (x, y, s) => { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5 * s, y + 8); c.lineTo(x - 1 * s, y + 14); c.lineTo(x + 6 * s, y + 24); c.moveTo(x + 5 * s, y + 8); c.lineTo(x + 12 * s, y + 11); c.stroke(); };
      crack(-22, -58, 1); crack(20, -36, -1);
      if (stage > 1) { crack(-4, -74, 1); crack(-18, -30, 1); c.fillStyle = rgba('#241528', 0.35); for (const [x, y, r] of [[16, -62, 13], [-20, -22, 11], [4, -70, 9]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } }
      c.restore();
      if (stage > 1) { c.save(); c.translate(17, -24); c.rotate(0.3); c.fillStyle = tint('#c08b52'); c.fillRect(-11, -4, 22, 8); c.strokeStyle = rgba(INK, 0.6); c.lineWidth = 1.2; c.strokeRect(-11, -4, 22, 8); c.rotate(-1); c.fillRect(-11, -4, 22, 8); c.strokeRect(-11, -4, 22, 8); c.restore(); }
    }
    if (B.weather === 'schnee') {   // Schneehaube
      const caps = { 0: 'M-33 -96 q6 -7 13 0 M-8 -96 q8 -7 16 0 M19 -96 q7 -7 14 0', 1: 'M-37 -70 q8 -10 16 -10 q6 6 12 1 q8 7 14 0 q10 2 16 -1 q8 2 14 10', 2: 'M-31 -100 q8 -16 24 -19 q12 4 20 1 q14 6 18 18', 3: 'M-18 -108 q8 -12 18 -18 q12 6 18 18', 4: 'M-27 -84 q8 -20 28 -22 q18 2 26 20', 5: 'M-33 -73 q14 -16 33 -30 q18 14 33 30' };
      if (stage < 2) { c.strokeStyle = '#ffffff'; c.lineCap = 'round'; c.lineWidth = 6; c.stroke(P(caps[d])); c.lineCap = 'butt'; }
    }
  },
  _bricks(c, body, col, rng, y0, y1) {
    c.save(); c.clip(body); c.strokeStyle = rgba(mix(col, INK, 0.6), 0.4); c.lineWidth = 1.3;
    for (let i = 0; i < 9; i++) { const x = -24 + rng() * 40, y = y0 + 6 + rng() * (y1 - y0 - 12), w = 6 + rng() * 5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + 4.5); c.stroke(); }
    c.restore();
  },
  /* Fahnenmast-Spitze je Bauart */
  flagTop: [[24, -98], [9, -150], [0, -140], [0, -130], [-20, -98], [0, -103]],

  /* ---------------- Kugeln & Symbole ---------------- */
  /* Mittelpunkt 0,0 · Größe ungefähr ±12 */
  thing(c, id, t = 0) {
    const ball = (r, col) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.fillStyle = rgba('#150a20', 0.35); c.beginPath(); c.arc(0, 0, r, -0.5, 2.2); c.arc(-r * 0.35, -r * 0.35, r * 1.05, 1.75, -0.05, true); c.fill(); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(-r * 0.38, -r * 0.42, r * 0.28, r * 0.18, -0.7, 0, TAU); c.fill(); };
    const L = (w, col) => { c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; };
    const poly = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); };
    switch (id) {
      case 'kugel': ball(8, '#4b4f63'); break;
      case 'drilling': c.save(); for (const [x, y] of [[-6, 4], [6, 4], [0, -6]]) { c.save(); c.translate(x, y); ball(5.6, '#5a6076'); c.restore(); } c.restore(); break;
      case 'brummer': ball(12, '#33364a'); c.fillStyle = '#d9412f'; c.beginPath(); c.arc(0, 0, 12, 0.5, 2.6); c.arc(0, -4, 12.6, 2.2, 0.95, true); c.fill(); L(2.4, '#c9a06a'); c.beginPath(); c.moveTo(5, -10); c.quadraticCurveTo(9, -17, 13, -13); c.stroke(); c.fillStyle = '#ffcf4a'; c.beginPath(); c.arc(13, -13, 2.6, 0, TAU); c.fill(); break;
      case 'hopser': ball(9.5, '#ef6f9d'); L(2.6, '#ffe1ea'); c.beginPath(); c.arc(0, -12, 13, 0.7, 2.44); c.stroke(); c.beginPath(); c.arc(0, 12, 13, -2.44, -0.7); c.stroke(); break;
      case 'fass': poly([[-8, -10], [8, -10], [11, 0], [8, 10], [-8, 10], [-11, 0]], '#b06a35'); c.fillStyle = 'rgba(40,15,30,.28)'; c.fillRect(3, -10, 7, 20); L(2.6, '#4c5266'); c.beginPath(); c.moveTo(-9.5, -5.5); c.lineTo(9.5, -5.5); c.moveTo(-9.5, 5.5); c.lineTo(9.5, 5.5); c.stroke(); c.fillStyle = '#ffd34d'; c.beginPath(); c.moveTo(0, -5); c.quadraticCurveTo(5, 1, 0, 4); c.quadraticCurveTo(-5, 1, 0, -5); c.fill(); break;
      case 'maulwurf': poly([[-9, -7], [3, -7], [14, 0], [3, 7], [-9, 7]], '#8a93a8'); L(2, '#4a5168'); c.beginPath(); for (const x of [-4, 1, 6]) { c.moveTo(x, -6 + Math.max(0, x - 1) * 0.6); c.lineTo(x + 3, 6 - Math.max(0, x - 1) * 0.6); } c.stroke(); poly([[-9, -7], [-14, -4], [-14, 4], [-9, 7]], '#e2a03a'); break;
      case 'frost': L(2.8, '#8fd8ff'); for (let i = 0; i < 6; i++) { c.save(); c.rotate((i * TAU) / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -12); c.moveTo(-3.5, -9.5); c.lineTo(0, -6.5); c.lineTo(3.5, -9.5); c.stroke(); c.restore(); } c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, 3.4, 0, TAU); c.fill(); break;
      case 'feuer': c.fillStyle = '#e8472b'; c.beginPath(); c.moveTo(1, -14); c.bezierCurveTo(13, -4, 11, 11, 0, 11); c.bezierCurveTo(-12, 11, -11, -1, -5, -6); c.bezierCurveTo(-4, -2, -1, -3, 1, -14); c.fill(); c.fillStyle = '#ffc53d'; c.beginPath(); c.moveTo(1, -3); c.bezierCurveTo(7, 3, 5, 10, 0, 10); c.bezierCurveTo(-6, 10, -5, 3, 1, -3); c.fill(); break;
      case 'regen': for (let i = -2; i <= 2; i++) { c.save(); c.translate(i * 5.5, Math.abs(i) * 2.6 - 6); ball(3.4, '#6a55b8'); c.restore(); } L(1.8, '#a996e8'); c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(i * 5.5, Math.abs(i) * 2.6); c.lineTo(i * 6.4, 9 + Math.abs(i)); } c.stroke(); break;
      case 'tropfen': case 'paket': ball(6.5, id === 'paket' ? '#c98a48' : '#6a55b8'); if (id === 'paket') { L(1.8, '#f3e2bd'); c.beginPath(); c.moveTo(-6, 0); c.lineTo(6, 0); c.moveTo(0, -6); c.lineTo(0, 6); c.stroke(); } break;
      case 'beben': c.fillStyle = '#d99b3d'; c.beginPath(); c.ellipse(0, -5, 12, 4.5, 0, 0, TAU); c.fill(); poly([[-12, -5], [12, -5], [9, 8], [-9, 8]], '#c0432f'); c.fillStyle = '#f6e7c4'; c.beginPath(); c.ellipse(0, -5, 10, 3.3, 0, 0, TAU); c.fill(); L(1.8, '#f6d58a'); c.beginPath(); c.moveTo(-10, -2); c.lineTo(-5, 7); c.lineTo(0, -1); c.lineTo(5, 7); c.lineTo(10, -2); c.stroke(); break;
      case 'lanze': L(6, '#35d0c8'); c.beginPath(); c.moveTo(-11, 9); c.lineTo(11, -9); c.stroke(); L(2.4, '#f2fffb'); c.beginPath(); c.moveTo(-11, 9); c.lineTo(11, -9); c.stroke(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(11, -9, 4, 0, TAU); c.fill(); break;
      case 'nase': poly([[-10, -5], [5, -5], [14, 0], [5, 5], [-10, 5]], '#f1ece0'); poly([[5, -5], [14, 0], [5, 5]], '#e2412f'); poly([[-10, -5], [-15, -10], [-5, -5]], '#e2412f'); poly([[-10, 5], [-15, 10], [-5, 5]], '#e2412f'); c.fillStyle = '#26304e'; c.beginPath(); c.arc(1, 0, 2.6, 0, TAU); c.fill(); break;
      case 'luftpost': poly([[-13, -2], [8, -5], [14, 0], [8, 4], [-11, 3]], '#e8b23a'); L(3.2, '#c0432f'); c.beginPath(); c.moveTo(-3, -9); c.lineTo(7, -9); c.moveTo(-3, 6); c.lineTo(7, 6); c.stroke(); L(1.4, '#5a3a2a'); c.beginPath(); c.moveTo(-1, -9); c.lineTo(-1, 6); c.moveTo(5, -9); c.lineTo(5, 6); c.stroke(); poly([[-13, -2], [-15, -9], [-8, -3]], '#c0432f'); break;
      case 'strudel': c.fillStyle = '#1b1030'; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill(); L(2.4, '#b06cf0'); c.save(); c.rotate(t * 4); for (let k = 0; k < 3; k++) { c.rotate(TAU / 3); c.beginPath(); c.arc(4, 0, 8, 0.4, 2.6); c.stroke(); } c.restore(); c.fillStyle = '#000'; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill(); break;
      case 'sonne': for (let i = 0; i < 10; i++) { c.save(); c.rotate((i / 10) * TAU + t); poly([[-3, -10], [3, -10], [0, -16]], '#ff9a2e'); c.restore(); } ball(10, '#ffc832'); break;
      case 'tuer': break;
      case 'spuk': ball(8.5, '#c9efe6'); c.fillStyle = '#2f3f56'; c.beginPath(); c.ellipse(-3, -1, 1.9, 2.6, 0, 0, TAU); c.ellipse(3, -1, 1.9, 2.6, 0, 0, TAU); c.ellipse(0, 4, 1.6, 1.2, 0, 0, TAU); c.fill(); L(2, '#7fb9c9'); c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(1, -13, 5, -13); c.stroke(); break;
      case 'boe': L(3, '#fff3dc'); c.beginPath(); c.moveTo(-13, -4); c.lineTo(3, -4); c.arc(3, -8.5, 4.5, 1.57, -2.3, true); c.moveTo(-10, 2.5); c.lineTo(8, 2.5); c.arc(8, 7, 4.5, -1.57, 2.4); c.moveTo(-13, 9); c.lineTo(-1, 9); c.stroke(); break;
      case 'beine': poly([[-9, -13], [9, -13], [7, -5], [-7, -5]], '#cfc6b4'); L(3.4, '#5a6078'); c.beginPath(); c.moveTo(-5, -5); c.lineTo(-10, 2); c.lineTo(-5, 9); c.moveTo(5, -5); c.lineTo(11, 0); c.lineTo(7, 8); c.stroke(); poly([[-9, 8], [-3, 8], [0, 13], [-9, 13]], '#b5552f'); poly([[4, 7], [9, 7], [14, 12], [4, 12]], '#b5552f'); break;
      case 'feder': L(3, '#8a93a8'); c.beginPath(); c.moveTo(-7, 11); for (let i = 0; i < 4; i++) { c.lineTo(7, 7.5 - i * 5); c.lineTo(-7, 5 - i * 5); } c.stroke(); poly([[-10, -13], [10, -13], [10, -9], [-10, -9]], '#e2412f'); break;
      case 'portal': L(3.6, '#ff8a2e'); c.beginPath(); c.ellipse(0, 0, 8, 12, 0, 0, TAU); c.stroke(); c.fillStyle = '#2a1746'; c.beginPath(); c.ellipse(0, 0, 6.2, 10.2, 0, 0, TAU); c.fill(); L(1.8, '#ffd98a'); c.beginPath(); c.arc(0, 0, 4, t * 5, t * 5 + 3.6); c.stroke(); break;
      case 'wall': c.fillStyle = '#7a4a2c'; c.beginPath(); c.moveTo(-14, 10); c.quadraticCurveTo(-6, -12, 0, -11); c.quadraticCurveTo(7, -12, 14, 10); c.fill(); c.fillStyle = '#5fae3c'; c.beginPath(); c.moveTo(-9, -1); c.quadraticCurveTo(-4, -12, 0, -12); c.quadraticCurveTo(5, -12, 9, -1); c.quadraticCurveTo(5, -6, 2, -3); c.quadraticCurveTo(-3, -6, -9, -1); c.fill(); break;
      case 'kuppel': c.fillStyle = 'rgba(70,190,230,.35)'; c.beginPath(); c.arc(0, 7, 13, Math.PI, 0); c.fill(); L(2.6, '#48c4ee'); c.beginPath(); c.arc(0, 7, 13, Math.PI, 0); c.stroke(); poly([[-5, 8], [-5, -1], [5, -1], [5, 8]], '#cfc6b4'); poly([[-7, -1], [0, -7], [7, -1]], '#e2412f'); break;
      case 'flicken': c.save(); c.rotate(-0.6); poly([[-3, -3], [3, -3], [3, 13], [-3, 13]], '#b06a35'); poly([[-10, -12], [10, -12], [10, -3], [-10, -3]], '#8a93a8'); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-10, -12, 20, 3); c.restore(); break;
      case 'rohr': c.save(); c.rotate(-0.55); poly([[-13, -3], [-3, -4], [-3, 4], [-13, 3]], '#b98a3c'); poly([[-3, -5.5], [7, -6], [7, 6], [-3, 5.5]], '#e2b04c'); poly([[7, -7.5], [13, -7.5], [13, 7.5], [7, 7.5]], '#8a5f2a'); c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(-13, -3, 24, 2); c.restore(); break;
      case 'schirm': c.fillStyle = '#e2412f'; c.beginPath(); c.arc(0, -2, 12, Math.PI, 0); c.fill(); c.fillStyle = '#fff3dc'; c.beginPath(); c.moveTo(-4, -2); c.quadraticCurveTo(-4, -11, 0, -14); c.quadraticCurveTo(4, -11, 4, -2); c.fill(); L(1.3, '#4a4058'); c.beginPath(); for (const x of [-12, -4, 4, 12]) { c.moveTo(x, -2); c.lineTo(0, 11); } c.stroke(); poly([[-3, 9], [3, 9], [3, 14], [-3, 14]], '#8a7a70'); break;
      case 'mauer': c.fillStyle = '#c9bda6'; c.fillRect(-13, -9, 26, 19); c.fillStyle = 'rgba(42,20,60,.22)'; c.fillRect(4, -9, 9, 19); L(1.8, '#7a6d5e'); c.beginPath(); for (const y of [-3, 3.5]) { c.moveTo(-13, y); c.lineTo(13, y); } for (const [x, a, b] of [[-4, -9, -3], [6, -9, -3], [-9, -3, 3.5], [1, -3, 3.5], [10, -3, 3.5], [-4, 3.5, 10], [6, 3.5, 10]]) { c.moveTo(x, a); c.lineTo(x, b); } c.stroke(); break;
      case 'lader': for (const x of [-6, 5]) { c.save(); c.translate(x, 2); poly([[-4, 9], [-4, -4], [0, -12], [4, -4], [4, 9]], '#e2b04c'); poly([[-4, -4], [0, -12], [4, -4]], '#c0432f'); c.fillStyle = 'rgba(60,20,30,.25)'; c.fillRect(1, -4, 3, 13); c.restore(); } break;
      case 'taler': ball(10, '#f2b632'); L(1.8, '#b67a1a'); c.beginPath(); c.arc(0, 0, 6.6, 0, TAU); c.stroke(); break;
      default: if (this.mehr?.[id]) this.mehr[id](c, t, { ball, L, poly }); else ball(7, '#555');
    }
  },
  /* Symbol als Bild für die Oberfläche */
  icon(id, px = 44) {
    const r = Math.min(3, Math.max(2, window.devicePixelRatio || 1)), k = makeCanvas(px * r, px * r), c = k.getContext('2d');
    c.scale((px * r) / 36, (px * r) / 36); c.translate(18, 18.5); this.thing(c, id, 0.4); k.style.width = k.style.height = px + 'px'; k.setAttribute('aria-hidden', 'true');
    return k;
  },
  /* Turmporträt für Lobby und Rangliste */
  portrait(design, color, px = 96, stage = 0, fig = '') {
    const r = Math.min(3, Math.max(2, window.devicePixelRatio || 1)), h = px, w = px * 0.86, k = makeCanvas(w * r, h * r), c = k.getContext('2d'), s = (h * r) / 172;
    c.setTransform(s, 0, 0, s, (w * r) / 2, h * r - 6 * s);
    c.drawImage(this.tower(design, color, stage, 'wiese', 3), -75, -172, 150, 190);
    this.face(c, { look: 0.5, lookY: -0.2, lid: 0, brow: 0.2, night: 0 }, COLORS[color].c); if (fig) this.kostuem(c, fig, design);
    k.style.width = w + 'px'; k.style.height = h + 'px'; k.setAttribute('aria-hidden', 'true');
    return k;
  },

  /* Fensteraugen: geben jedem Turm ein Gesicht */
  face(c, f, col) {
    const y = -37, ex = 10.5;
    for (const s of [-1, 1]) {
      c.save(); c.translate(s * ex, y);
      c.beginPath(); c.moveTo(-7.5, 8.5); c.lineTo(-7.5, -2); c.arc(0, -2, 7.5, Math.PI, 0); c.lineTo(7.5, 8.5); c.closePath();
      c.fillStyle = f.night ? '#ffe28a' : '#fffaf0'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#3a2a40'; c.stroke();
      c.clip();
      if (f.dead) { c.lineWidth = 2.6; c.beginPath(); c.moveTo(-4, -4); c.lineTo(4, 4); c.moveTo(4, -4); c.lineTo(-4, 4); c.stroke(); }
      else {
        c.fillStyle = '#2a1c38'; c.beginPath(); c.arc(f.look * 3.4, 0.6 + f.lookY * 3.2, f.scared ? 2.4 : 4, 0, TAU); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(f.look * 3.4 - 1.3, -0.8 + f.lookY * 3.2, 1.2, 0, TAU); c.fill();
        if (f.lid > 0.02) { c.fillStyle = mix(col, INK, 0.25); c.fillRect(-9, -11, 18, 20 * f.lid); }
      }
      c.restore();
      if (!f.dead) { c.save(); c.translate(s * ex, y - 11.5); c.rotate(s * f.brow * 0.55); c.fillStyle = mix(col, INK, 0.35); c.beginPath(); c.roundRect(-9, -2.4, 18, 4.8, 2.4); c.fill(); c.restore(); }
    }
  },

  cannon(c, ang, col, B, recoil, dir) {
    const metal = mix('#59607a', B.amb, B.ambK), brass = mix('#e0ab45', B.amb, B.ambK);
    c.save(); c.translate(0, -PIVOT); c.rotate(-rad(ang));
    const r = -recoil * 13;
    c.fillStyle = metal; c.strokeStyle = mix(metal, INK, 0.75); c.lineWidth = 1.7; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-12 + r, -9.5); c.lineTo(42 + r, -7); c.lineTo(42 + r, 7); c.lineTo(-12 + r, 9.5); c.arc(-12 + r, 0, 9.5, Math.PI / 2, -Math.PI / 2); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-12 + r, dir > 0 ? -7 : 3.6, 54, 3.4);
    c.fillStyle = brass; for (const [x, w, h] of [[8, 5, 9], [40, 10, 10]]) { c.beginPath(); c.roundRect(x + r, -h, w, h * 2, 2); c.fill(); c.stroke(); }
    c.fillStyle = '#1c1428'; c.beginPath(); c.ellipse(50 + r, 0, 1.8, 6, 0, 0, TAU); c.fill();
    c.restore();
    c.fillStyle = mix(col, INK, 0.12); c.strokeStyle = mix(col, INK, 0.75); c.lineWidth = 1.8; c.beginPath(); c.arc(0, -PIVOT, 13, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = brass; c.beginPath(); c.arc(0, -PIVOT, 5, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.arc(-4, -PIVOT - 5, 3, 0, TAU); c.fill();
  },

  flag(c, x, y, col, t, wind) {
    c.strokeStyle = '#5a4a58'; c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y + 6); c.lineTo(x, y - 22); c.stroke();
    const dir = wind < 0 ? -1 : 1, k = clamp(Math.abs(wind) / 40, 0.12, 1), L = 25;
    c.fillStyle = col; c.beginPath(); c.moveTo(x, y - 22);
    const pt = (u, base) => [x + dir * L * u * (0.45 + 0.55 * k), y - 22 + base + (1 - k) * u * u * 14 + Math.sin(t * (4 + 6 * k) - u * 5) * 2.6 * u];
    for (let i = 1; i <= 5; i++) { const p = pt(i / 5, (i / 5) * 5); c.lineTo(p[0], p[1]); }
    for (let i = 4; i >= 0; i--) { const p = pt(i / 5, 13 - (i / 5) * 5); c.lineTo(p[0], p[1]); }
    c.closePath(); c.fill(); c.strokeStyle = mix(col, INK, 0.7); c.lineWidth = 1.3; c.stroke();
    c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(x, y - 23, 2.6, 0, TAU); c.fill();
  },

  /* ---------------- Pflanzen ---------------- */
  tree(kind, v, biome) {
    return this.get(`b${kind}|${v}|${biome}`, () => {
      const R = 2.6, k = makeCanvas(150 * R, 190 * R), c = k.getContext('2d'), B = BIOMES[biome], rng = makeRng(v * 733 + 11); c.scale(R, R); c.translate(75, 182);
      const leaf = B.leaf[v % B.leaf.length], bark = mix('#6b4632', B.amb, B.ambK), S = (p, b, o) => this.solid(c, p, b, { line: 1.3, ...o }), P = s => new Path2D(s);
      const blob = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
      const crown = (list, col) => {
        const p = new Path2D(); for (const [x, y, r] of list) p.addPath(blob(x, y, r));
        c.strokeStyle = mix(col, INK, 0.62); c.lineWidth = 2.6; c.stroke(p); c.fillStyle = col; c.fill(p);
        for (const [x, y, r] of list) { c.save(); c.clip(blob(x, y, r)); c.fillStyle = rgba(mix(col, '#1c1238', 0.55), 0.34); c.beginPath(); c.rect(x - r * 1.5, y - r * 1.5, r * 3, r * 3); c.arc(x - r * 0.3, y - r * 0.34, r * 1.02, 0, TAU, true); c.fill('evenodd'); c.fillStyle = rgba(mix(col, '#fff3b8', 0.65), 0.6); c.beginPath(); c.ellipse(x - r * 0.36, y - r * 0.42, r * 0.4, r * 0.28, -0.6, 0, TAU); c.fill(); c.restore(); }
      };
      if (kind === 'laub') {
        S(P('M-6 4 C-4 -20 -5 -40 -9 -62 L9 -62 C5 -40 5 -20 7 4 Z'), bark, { x0: -9, x1: 9, y0: -62, y1: 4 });
        crown([[-26, -74, 23], [25, -72, 22], [0, -66, 22], [-14, -100, 25], [15, -102, 24], [0, -122, 21]].map(([x, y, r]) => [x + rng() * 6 - 3, y + rng() * 8 - 4, r + rng() * 4 - 2]), leaf);
      } else if (kind === 'birke') {
        S(P('M-4 4 C-2 -30 -4 -60 -3 -96 L3 -96 C3 -60 3 -30 5 4 Z'), mix('#f3ede0', B.amb, B.ambK), { x0: -5, x1: 5, y0: -96, y1: 4 });
        c.fillStyle = '#3a3040'; for (const y of [-14, -30, -47, -63]) c.fillRect(-4 + rng() * 4, y, 4.5, 2.2);
        crown([[-13, -76, 15], [14, -84, 16], [-10, -104, 17], [10, -114, 15], [0, -132, 13]].map(([x, y, r]) => [x + rng() * 4, y + rng() * 6, r]), mix(leaf, '#f6f08a', 0.25));
      } else if (kind === 'busch') crown([[-19, -11, 14], [18, -12, 15], [0, -21, 18]], mix(leaf, INK, 0.08));
      else if (kind === 'tanne' || kind === 'schneetanne') {
        S(P('M-5 4 L-4 -24 L4 -24 L5 4 Z'), bark, { x0: -5, x1: 5, y0: -24, y1: 4 });
        const n = 4; for (let i = 0; i < n; i++) {
          const y = -14 - i * 30, w = 38 - i * 7.5, h = 48 - i * 3, p = P(`M${-w} ${y} Q${-w * 0.35} ${y - h * 0.45} 0 ${y - h} Q${w * 0.35} ${y - h * 0.45} ${w} ${y} Q${w * 0.6} ${y + 7} ${w * 0.3} ${y + 1} Q0 ${y + 9} ${-w * 0.3} ${y + 1} Q${-w * 0.6} ${y + 7} ${-w} ${y} Z`);
          S(p, leaf, { x0: -w, x1: w, y0: y - h, y1: y + 8, split: 0.5 });
          if (kind === 'schneetanne') { c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(-w * 0.72, y - h * 0.2); c.quadraticCurveTo(-w * 0.3, y - h * 0.52, 0, y - h); c.quadraticCurveTo(w * 0.22, y - h * 0.55, w * 0.42, y - h * 0.4); c.quadraticCurveTo(w * 0.1, y - h * 0.36, -w * 0.05, y - h * 0.24); c.quadraticCurveTo(-w * 0.3, y - h * 0.34, -w * 0.72, y - h * 0.2); c.fill(); }
        }
      } else if (kind === 'kaktus') {
        const col = mix(leaf, B.amb, 0.06), arm = P('M-9 4 L-9 -78 A9 9 0 0 1 9 -78 L9 4 Z M-9 -30 L-26 -30 A8 8 0 0 1 -34 -38 L-34 -56 A6 6 0 0 1 -21 -56 L-21 -43 L-9 -43 Z M9 -42 L20 -42 L20 -62 A6 6 0 0 1 33 -62 L33 -40 A10 10 0 0 1 23 -30 L9 -30 Z');
        S(arm, col, { x0: -34, x1: 33, y0: -87, y1: 4, split: 0.52 }); c.strokeStyle = rgba('#103a24', 0.4); c.lineWidth = 1.4; c.beginPath(); for (const x of [-3, 3]) { c.moveTo(x, 0); c.lineTo(x, -80); } c.stroke();
        c.fillStyle = '#f0567a'; c.beginPath(); c.arc(0, -88, 4.6, 0, TAU); c.arc(-28, -63, 3.4, 0, TAU); c.fill();
      } else if (kind === 'palme') {
        const lean = v % 2 ? 1 : -1; S(P(`M-6 4 Q${lean * 4} -50 ${lean * 20 - 4} -104 L${lean * 20 + 4} -104 Q${lean * 14 + 4} -50 7 4 Z`), mix('#a9743f', B.amb, B.ambK), { x0: -10, x1: 26, y0: -104, y1: 4 });
        for (let i = 0; i < 7; i++) { const a = -0.25 + (i / 6) * (Math.PI + 0.5), L = 48 + rng() * 8, x = lean * 20, y = -104, ex = x + Math.cos(a) * L, ey = y - Math.sin(a) * L * 0.55 + 16; const p = P(`M${x} ${y} Q${(x + ex) / 2} ${Math.min(y, ey) - 20} ${ex} ${ey} Q${(x + ex) / 2} ${Math.min(y, ey) - 3} ${x} ${y} Z`); S(p, B.leaf[i % 3], { x0: Math.min(x, ex), x1: Math.max(x, ex), y0: y - 40, y1: ey, sh: 0.15 }); }
        c.fillStyle = '#7a4a28'; for (const o of [-5, 4]) { c.beginPath(); c.arc(lean * 20 + o, -99, 5, 0, TAU); c.fill(); }
      } else if (kind === 'pilz') {
        S(P('M-6 4 Q-3 -20 -7 -34 L7 -34 Q4 -20 7 4 Z'), mix('#d9c3b0', B.amb, 0.3), { x0: -7, x1: 7, y0: -34, y1: 4 }); S(P('M-30 -32 Q-26 -62 0 -64 Q26 -62 30 -32 Q0 -22 -30 -32 Z'), leaf, { x0: -30, x1: 30, y0: -64, y1: -24 }); c.fillStyle = '#ffcf5a'; for (const [x, y, r] of [[-14, -46, 5], [6, -53, 6], [17, -40, 4]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      } else {
        c.strokeStyle = mix('#4a3644', B.amb, 0.15); c.lineCap = 'round';
        const br = (x, y, a, l, w) => { if (w < 1) return; const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke(); br(ex, ey, a - 0.25 - rng() * 0.35, l * 0.74, w * 0.66); br(ex, ey, a + 0.2 + rng() * 0.4, l * 0.7, w * 0.62); };
        br(0, 4, -Math.PI / 2, 40, 8);
      }
      return k;
    });
  },

  cloud(v, colors) {
    return this.get('w' + v + colors.join(), () => {
      const k = makeCanvas(420, 170), c = k.getContext('2d'), rng = makeRng(v * 97 + 3); const pts = [];
      const n = 6 + (v % 3); for (let i = 0; i < n; i++) { const u = i / (n - 1), r = (30 + Math.sin(u * Math.PI) ** 0.8 * 32) * (0.86 + rng() * 0.28); pts.push([62 + u * 296, 130 - r * (0.5 + 0.3 * Math.sin(u * Math.PI)), r]); }
      const p = new Path2D(); for (const [x, y, r] of pts) { const q = new Path2D(); q.arc(x, y, r, 0, TAU); p.addPath(q); } p.rect(62, 96, 296, 34);
      c.save(); c.beginPath(); c.rect(0, 0, 420, 134); c.clip(); c.fillStyle = colors[1]; c.fill(p);
      c.clip(p); c.fillStyle = colors[0]; for (const [x, y, r] of pts) { c.beginPath(); c.arc(x - r * 0.12, y - r * 0.24, r * 0.92, 0, TAU); c.fill(); }
      c.restore(); return k;
    });
  },

  /* Fernsicht: vier Bergketten, jede als eigenes Bild (für Parallaxe) */
  ridges(biome, seed, w, h) {
    const B = BIOMES[biome], out = [], s = hash32(seed) % 9999;
    for (let L = 0; L < 4; L++) {
      const k = makeCanvas(w, h), c = k.getContext('2d'), col = B.ridge[L], base = h * (0.44 + L * 0.115), amp = h * (0.34 - L * 0.05);
      const f = x => { const u = x / w; let v = fbm1(u * (3 + L * 1.6) + L * 9, s + L * 31, 4); if (L < 2 && !B.mesa) { const r = 1 - Math.abs(2 * noise1(u * (4 + L * 2), s + L) - 1); v = v * 0.55 + r * 0.5; } if (B.mesa && L < 2) { const q = v * 5, g = q - Math.floor(q); v = (Math.floor(q) + (g < 0.7 ? 0 : (g - 0.7) / 0.3)) / 5; } return base + amp * 0.45 - v * amp; };
      const g = c.createLinearGradient(0, base - amp * 0.6, 0, h); g.addColorStop(0, col); g.addColorStop(0.75, mix(col, B.haze, 0.55 - L * 0.1)); g.addColorStop(1, mix(col, B.haze, 0.6 - L * 0.1));
      const path = new Path2D(); path.moveTo(0, h); for (let x = 0; x <= w; x += 2) path.lineTo(x, f(x)); path.lineTo(w, h); path.closePath();
      c.fillStyle = g; c.fill(path);
      c.save(); c.clip(path);
      if (L < 2) {   // Lichtseiten und Schneefelder
        c.globalAlpha = 0.5; c.fillStyle = mix(col, B.glow, 0.45); c.beginPath(); c.moveTo(0, 0);
        for (let x = 0; x <= w; x += 6) { const sl = f(x + 6) - f(x - 6); c.lineTo(x, f(x) + (sl * (B.sun[0] < 0.5 ? -1 : 1) > 0 ? 6 + Math.abs(sl) * 3.4 * (0.6 + 0.8 * hash01(x + s)) : 0)); } c.lineTo(w, 0); c.fill(); c.globalAlpha = 1;
      }
      c.restore();
      if (B.volcano && L === 1) {
        const vx = w * 0.68, vy = h * 0.17, vb = h; { const vg = c.createLinearGradient(0, vy, 0, h * 0.72); vg.addColorStop(0, mix(col, '#1c1020', 0.4)); vg.addColorStop(1, mix(col, B.haze, 0.3)); c.fillStyle = vg; } c.beginPath(); c.moveTo(vx - w * 0.36, vb); c.quadraticCurveTo(vx - w * 0.055, vy + h * 0.13, vx - w * 0.026, vy); c.lineTo(vx + w * 0.028, vy + h * 0.008); c.quadraticCurveTo(vx + w * 0.06, vy + h * 0.13, vx + w * 0.38, vb); c.fill();
        c.fillStyle = '#ff7a2a'; c.beginPath(); c.ellipse(vx, vy + 2, w * 0.026, h * 0.011, 0, 0, TAU); c.fill(); c.strokeStyle = '#ff9a3a'; c.lineCap = 'round';
        for (const [o, e, l] of [[-0.008, -0.05, 0.27], [0.006, 0.03, 0.36], [0.016, 0.075, 0.2]]) { c.lineWidth = w * 0.0042; c.beginPath(); c.moveTo(vx + o * w, vy); c.bezierCurveTo(vx + o * w * 2, vy + h * 0.1, vx + e * w * 0.5, vy + h * 0.14, vx + e * w, vy + h * l); c.stroke(); }
      }
      // Bewuchs auf den vorderen Ketten
      if (L >= 2 && !B.mesa) {
        c.fillStyle = mix(col, INK, 0.13); const rng = makeRng(s + L);
        for (let i = 0; i < w / (L === 2 ? 7 : 11); i++) { const x = rng() * w, y = f(x) + 3, t = (L === 2 ? 9 : 16) * (0.6 + rng() * 0.8) * (h / 520); if (fbm1(x / 90, s + 7, 2) < 0.47) continue; c.beginPath(); if (B.trees[0] === 'laub') { c.arc(x, y - t * 0.6, t * 0.55, 0, TAU); } else { c.moveTo(x - t * 0.42, y); c.lineTo(x, y - t * 1.6); c.lineTo(x + t * 0.42, y); } c.fill(); }
      }
      if (L === 2 && !B.volcano) {  // Dörfchen mit Lichtern
        const rng = makeRng(s + 77); for (let g2 = 0; g2 < 2; g2++) { const cx = w * (0.15 + rng() * 0.7); for (let i = 0; i < 5; i++) { const x = cx + (i - 2) * h * 0.032 * (0.8 + rng() * 0.4), y = f(x) + 2, u = h * 0.02 * (0.8 + rng() * 0.6); c.fillStyle = mix(col, '#fff3d8', 0.4); c.fillRect(x - u * 0.6, y - u, u * 1.2, u * 1.3); c.fillStyle = mix(col, '#b8432f', 0.5); c.beginPath(); if (i === 2) { c.rect(x - u * 0.25, y - u * 2.4, u * 0.5, u * 1.6); c.moveTo(x - u * 0.4, y - u * 2.3); c.lineTo(x, y - u * 3.7); c.lineTo(x + u * 0.4, y - u * 2.3); } c.moveTo(x - u * 0.85, y - u * 0.9); c.lineTo(x, y - u * 1.75); c.lineTo(x + u * 0.85, y - u * 0.9); c.fill(); if (B.night || biome === 'abend') { c.fillStyle = '#ffe08a'; c.fillRect(x - u * 0.2, y - u * 0.55, u * 0.4, u * 0.45); } } }
      }
      k.f = f; out.push(k);
    }
    return out;
  },
};
