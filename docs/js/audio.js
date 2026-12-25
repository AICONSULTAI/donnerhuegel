'use strict';
/* Ton ganz ohne Dateien: alles wird mit WebAudio gebaut. */
const LAUT = [0, 0.32, 0.75], LAUT_MUSIK = [0, 0.07, 0.2];   // Aus, Leise, Laut: Geräusche und Musik. Musik läuft durch und bleibt darum weit unter den Geräuschen

class Sound {
  constructor() { this.ctx = null; this.sfx = clamp(Store.get('laut', Store.get('sfx', true) ? 2 : 0) | 0, 0, 2); this.music = clamp(Store.get('musik', 0) | 0, 0, 2); this.next = 0; this.last = {}; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const x = this.ctx = new AC(); const comp = x.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(x.destination);
      this.out = x.createGain(); this.out.gain.value = LAUT[this.sfx]; this.out.connect(comp); this.mus = x.createGain(); this.mus.gain.value = LAUT_MUSIK[this.music]; this.mus.connect(comp);
      const n = this.noise = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      setInterval(() => this._music(), 500);
    } catch { this.ctx = null; }
  }
  setSfx(n) { this.sfx = n; Store.set('laut', n); if (this.ctx) this.out.gain.value = LAUT[n]; }
  setMusic(n) { this.music = n; Store.set('musik', n); if (this.ctx) { this.mus.gain.setTargetAtTime(LAUT_MUSIK[n], this.ctx.currentTime, 0.4); this._music(); } }

  /* Dampfdruck beim Laden: leises Zischen, das mit der Kraft heller wird. null = loslassen */
  laden(c) {
    const x = this.ctx, L = this.dampf; if (c === null || !x || !this.sfx) { if (L) { L.g.gain.setTargetAtTime(0.0001, x.currentTime, 0.03); L.s.stop(x.currentTime + 0.2); L.o.stop(x.currentTime + 0.2); this.dampf = null; } return; }
    if (!L) {
      const g = x.createGain(), f = x.createBiquadFilter(), s = x.createBufferSource(), o = x.createOscillator(), og = x.createGain(); g.gain.value = 0.0001; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.value = 500; s.buffer = this.noise; s.loop = true; o.type = 'triangle'; o.frequency.value = 80; og.gain.value = 0.5;
      s.connect(f); f.connect(g); o.connect(og); og.connect(g); g.connect(this.out); s.start(x.currentTime, Math.random()); o.start(); this.dampf = { g, f, s, o };
    }
    const D = this.dampf, t = x.currentTime; D.g.gain.setTargetAtTime(0.05 + c * 0.1, t, 0.04); D.f.frequency.setTargetAtTime(500 + c * 2600, t, 0.04); D.o.frequency.setTargetAtTime(80 + c * 150, t, 0.04);
  }

  /* Bausteine */
  _dst(pan, vol, t, dur) { const x = this.ctx, g = x.createGain(); g.gain.setValueAtTime(Math.max(0.0002, vol * (this.laut ?? 1)), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); let o = g; if (x.createStereoPanner) { o = x.createStereoPanner(); o.pan.value = clamp(pan * 1.4 - 0.7, -0.8, 0.8); g.connect(o); } o.connect(this.out); return g; }
  tone(type, f0, f1, dur, vol, pan = 0.5, at = 0) { const x = this.ctx, t = x.currentTime + at, o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); o.connect(this._dst(pan, vol, t, dur)); o.start(t); o.stop(t + dur + 0.02); }
  hiss(type, f0, f1, dur, vol, pan = 0.5, at = 0, q = 0.8) { const x = this.ctx, t = x.currentTime + at, s = x.createBufferSource(), f = x.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); s.connect(f); f.connect(this._dst(pan, vol, t, dur)); s.start(t, Math.random()); s.stop(t + dur + 0.02); }

  play(name, { x = 0.5, size = 1, pitch = 0, hoch = 1 } = {}) {
    if (!this.ctx || !this.sfx || this.ctx.state !== 'running' || this.quiet) return; const now = this.ctx.currentTime, gap = { step: 0.09, huhn: 0.12, boing: 0.06, hit: 0.05, boom: 0.03, ding: 0.1, rumble: 0.2 }[name] || 0.02; if (now - (this.last[name] || -1) < gap) return; this.last[name] = now;
    const T = (...a) => this.tone(...a), N = (...a) => this.hiss(...a), s = clamp(size, 0.4, 4.5), k = Math.sqrt(s);
    switch (name) {
      case 'fire': N('lowpass', 2600 / k, 160, 0.26 * k, 0.75, x); T('sine', 190 / k, 42, 0.3 * k, 0.8, x); T('square', 90, 40, 0.07, 0.2, x); break;
      case 'boom': N('lowpass', 1500 / k, 60, 0.75 * k, Math.min(1.1, 0.7 * k), x); T('sine', 120 / k, 26, 0.7 * k, Math.min(1.1, 0.85 * k), x); N('bandpass', 3200, 500, 0.16, 0.35, x); N('lowpass', 500, 60, 1.3 * k, 0.22 * k, x, 0.09); break;
      case 'hit': T('triangle', 240, 110, 0.12, 0.35, x); N('highpass', 1800, 900, 0.07, 0.2, x); break;
      case 'die': N('lowpass', 900, 50, 1.5, 0.7, x); for (let i = 0; i < 6; i++) T('triangle', rand(120, 260), rand(50, 90), 0.12, 0.3, x, 0.18 + i * 0.09 + rand(0.04)); T('sawtooth', 392, 98, 0.75, 0.12, x, 0.05); break;
      case 'rumble': N('lowpass', 260, 50, 0.8, 0.55, x); break;
      case 'split': for (let i = 0; i < 5; i++) T('square', 900 - i * 90, 500, 0.06, 0.09, x, i * 0.035); break;
      case 'clank': T('square', 420, 300, 0.08, 0.13, x); T('sine', 980, 700, 0.2, 0.14, x); break;
      case 'drill': for (let i = 0; i < 9; i++) N('bandpass', 700 + (i % 2) * 400, 300, 0.07, 0.4, x, i * 0.06, 3); break;
      case 'freeze': for (let i = 0; i < 9; i++) T('sine', 1400 + rand(1900), 1200 + rand(1200), 0.3, 0.075, x, i * 0.03); N('highpass', 5200, 2400, 0.5, 0.2, x); break;
      case 'beam': T('sawtooth', 1900, 110, 0.55, 0.22, x); T('sine', 2900, 200, 0.6, 0.25, x); N('bandpass', 4200, 600, 0.5, 0.25, x, 0, 2); break;
      case 'spring': for (let i = 0; i < 6; i++) T('sine', 210 + i * 70, 420 + i * 90, 0.09, 0.26, x, i * 0.045); break;
      case 'whoosh': N('bandpass', 500, 2400, 0.35, 0.4, x, 0, 1.4); T('sine', 260, 620, 0.32, 0.2, x); break;
      case 'portal': for (let i = 0; i < 7; i++) T('triangle', 330 * 1.122 ** (i * 2), 330 * 1.122 ** (i * 2 + 2), 0.2, 0.13, x, i * 0.05); break;
      case 'shield': T('sine', 300, 900, 0.35, 0.28); T('triangle', 450, 1350, 0.4, 0.14, 0.5, 0.05); break;
      case 'unshield': T('sine', 800, 180, 0.35, 0.22); break;
      case 'ding': T('sine', 1240, 1180, 0.3, 0.2, x); T('sine', 1860, 1800, 0.2, 0.1, x); break;
      case 'quake': N('lowpass', 190, 40, 1.8, 1, x); T('sine', 62, 30, 1.6, 0.8, x); break;
      case 'plane': T('sawtooth', 82, 104, 2.2, 0.13, 0.1); T('sawtooth', 104, 70, 2.6, 0.13, 0.9, 2); T('square', 41, 52, 2.2, 0.08, 0.1); break;
      case 'hole': T('sawtooth', 50, 130, 3, 0.18, x); T('sine', 90, 34, 3, 0.55, x); N('bandpass', 200, 1700, 3, 0.35, x, 0, 3); break;
      case 'stomp': T('sine', 130, 28, 0.45, 1, x); N('lowpass', 700, 80, 0.4, 0.7, x); break;
      case 'thud': T('sine', 110, 40, 0.2, 0.55, x); N('lowpass', 500, 90, 0.16, 0.3, x); break;
      case 'splash': N('bandpass', 900, 2600, 0.4, 0.35, x, 0, 0.7); T('sine', 400, 900, 0.14, 0.12, x, 0.05); break;
      case 'heal': [523, 659, 784].forEach((f, i) => T('triangle', f, f, 0.2, 0.2, x, i * 0.08)); break;
      case 'loot': [659, 784, 988, 1319].forEach((f, i) => T('triangle', f, f, 0.18, 0.2, x, i * 0.06)); break;
      case 'crate': T('sine', 880, 1100, 0.2, 0.12); T('sine', 1100, 1320, 0.25, 0.12, 0.5, 0.14); break;
      case 'step': T('triangle', 300, 170, 0.05, 0.16, x); N('highpass', 2600, 1500, 0.04, 0.09, x); break;
      case 'voice': { const b = [150, 210, 120, 180, 250, 135][pitch % 6] * hoch; for (let i = 0; i < 3; i++) { T('sawtooth', b * rand(0.95, 1.35), b * rand(0.75, 1.1), 0.1, 0.1, x, i * 0.11); T('sine', b * 3 * rand(0.9, 1.3), b * 2.4, 0.1, 0.1, x, i * 0.11); } break; }
      case 'seil': N('bandpass', 700, 3200, 0.2, 0.32, x, 0, 1.6); T('triangle', 260, 620, 0.12, 0.12, x); break;
      case 'seillos': T('triangle', 520, 240, 0.08, 0.14, x); N('highpass', 3000, 1500, 0.06, 0.1, x); break;
      case 'haken': T('square', 760, 520, 0.05, 0.1, x); T('sine', 1240, 900, 0.16, 0.16, x); N('lowpass', 900, 200, 0.1, 0.3, x); break;
      case 'hops': T('sine', 210, 430, 0.13, 0.24, x); break;
      case 'hopp': T('sine', 330, 190, 0.09, 0.2, x); T('triangle', 640, 380, 0.05, 0.08, x); break;
      case 'halleluja': [[392, 0, 0.36], [523, 0.34, 0.8], [523, 1.12, 0.16], [587, 1.28, 0.16], [659, 1.42, 0.7]].forEach(([f, at, d]) => { for (const [m, v] of [[1, 0.1], [1.26, 0.07], [1.5, 0.07], [2, 0.04]]) { T('triangle', f * m, f * m, d + 0.25, v, x, at); T('sine', f * m * 1.004, f * m, d + 0.25, v * 0.8, x, at); } }); break;
      case 'maeh': { const p = [1, 1.14, 0.9][Math.abs(pitch) % 3]; for (let i = 0; i < 9; i++) { const f = (430 - i * 9 + (i % 2) * 46) * p; T('sawtooth', f, f * 0.96, 0.06, 0.1, x, i * 0.048); T('square', f * 2, f * 1.9, 0.06, 0.03, x, i * 0.048); } break; }
      case 'horn': [0, 0.55].forEach(d => { T('sawtooth', 147, 147, 0.5, 0.16, 0.5, d); T('sawtooth', 220, 220, 0.5, 0.12, 0.5, d); }); break;
      case 'count': T('square', 330, 330, 0.12, 0.13); T('triangle', 660, 660, 0.16, 0.2); break;
      case 'go': [523, 659, 784].forEach(f => T('sawtooth', f, f, 0.45, 0.09)); N('highpass', 6000, 3000, 0.3, 0.15); break;
      case 'click': T('triangle', 700, 520, 0.05, 0.16); break;
      case 'pick': T('triangle', 520, 780, 0.06, 0.16); break;
      case 'buy': T('sine', 1320, 1320, 0.09, 0.18); T('sine', 1760, 1760, 0.28, 0.2, 0.5, 0.07); N('highpass', 7000, 5000, 0.08, 0.12, 0.5, 0.07); break;
      case 'no': T('square', 170, 120, 0.16, 0.13); break;
      case 'spuk': { const k = [1, 1.12, 0.9, 1.25, 0.8, 1.06][pitch % 6]; T('sine', 380 * k, 720 * k, 0.22, 0.16, x); T('sine', 720 * k, 300 * k, 0.45, 0.14, x, 0.2); break; }
      case 'boe': N('bandpass', 400, 1900, 0.9, 0.5, x, 0, 1.6); N('bandpass', 1500, 500, 0.8, 0.35, 1 - x, 0.35, 1.6); break;
      case 'huhn': { const p = [1, 1.15, 0.9, 1.25][pitch % 4]; for (let i = 0; i < 5; i++) { const f = (i === 4 ? 1050 : 560 + rand(160)) * p; T('sawtooth', f * 0.7, f, i === 4 ? 0.22 : 0.05, 0.13, x, i * 0.085); T('square', f * 1.4, f * 1.1, 0.05, 0.05, x, i * 0.085); } break; }
      case 'hahn': [[620, 700, 0.12, 0], [700, 760, 0.12, 0.16], [760, 1180, 0.3, 0.32], [1180, 620, 0.75, 0.62]].forEach(([a, b, d, at]) => { T('sawtooth', a, b, d, 0.14, 0.4, at); T('square', a * 1.5, b * 1.5, d, 0.04, 0.4, at); }); break;
      case 'boing': T('sine', 170, 560, 0.14, 0.35, x); T('sine', 560, 240, 0.2, 0.25, x, 0.13); T('triangle', 340, 900, 0.1, 0.12, x); break;
      case 'ufo': for (let i = 0; i < 10; i++) T('sine', i % 2 ? 690 : 560, i % 2 ? 560 : 690, 0.17, 0.13, 0.2 + i * 0.03, i * 0.16); break;
      case 'strahl': for (let i = 0; i < 14; i++) T('sine', 300 + i * 45, 360 + i * 60, 0.2, 0.12, x, i * 0.12); N('bandpass', 700, 2600, 1.7, 0.12, x, 0, 3); break;
      case 'ufoweg': T('sawtooth', 1200, 90, 1.3, 0.16, x); for (let i = 0; i < 9; i++) T('square', 900 - i * 80, 700 - i * 70, 0.08, 0.09, x, i * 0.12); break;
      case 'riese': [130, 164, 196, 262].forEach((f, i) => { T('sawtooth', f, f * 1.05, 0.22, 0.16, x, i * 0.09); T('square', f / 2, f / 2, 0.22, 0.12, x, i * 0.09); }); break;
      case 'zwerg': [1047, 1319, 1568, 2093].forEach((f, i) => T('triangle', f, f * 1.06, 0.1, 0.17, x, i * 0.06)); break;
      case 'normal': T('sine', 500, 330, 0.18, 0.16, x); break;
      case 'krone': [523, 523, 784, 1047].forEach((f, i) => { T('sawtooth', f, f, i === 3 ? 0.5 : 0.1, 0.11, x, i * 0.11); T('triangle', f * 1.5, f * 1.5, i === 3 ? 0.5 : 0.1, 0.1, x, i * 0.11); }); break;
      case 'regel': [294, 294, 415, 622].forEach((f, i) => { T('sawtooth', f, f, i === 3 ? 0.7 : 0.14, 0.12, 0.5, i * 0.13); T('square', f / 2, f / 2, i === 3 ? 0.7 : 0.14, 0.08, 0.5, i * 0.13); }); break;
      case 'donner': N('lowpass', 900, 50, 2.6, 0.7, rand(0.2, 0.8)); N('lowpass', 300, 40, 3.2, 0.5, 0.5, 0.3); N('highpass', 2500, 900, 0.16, 0.2, 0.5); break;
      case 'disco': {   // fünf Sekunden Tanzmusik: Bassdrum auf jeden Schlag, dazwischen Becken und Bass
        const B = [55, 55, 82.4, 65.4, 73.4, 73.4, 98, 82.4]; for (let i = 0; i < 20; i++) { const at = i * 0.24; if (i % 2 === 0) { T('sine', 150, 42, 0.16, 0.55, x, at); T('sawtooth', 440 * [1, 1.189, 1.335, 1.189, 1][(i / 4) | 0], 440 * [1, 1.189, 1.335, 1.189, 1][(i / 4) | 0], 0.07, 0.07, x, at); } else N('highpass', 7000, 5000, 0.06, 0.2, x, at); if (i % 4 === 2) N('bandpass', 1900, 1200, 0.12, 0.3, x, at); T('square', B[i % 8] * 2, B[i % 8] * 2, 0.13, 0.11, x, at); } break;
      }
      case 'wumms': N('highpass', 5200, 700, 0.3, 0.5, x); N('lowpass', 1700, 45, 1.9, 0.9, x, 0.04); T('sine', 130, 24, 1.3, 0.9, x, 0.04); [392, 523, 784].forEach((f, i) => T('sawtooth', f, f, 0.32, 0.1, x, 0.12 + i * 0.07)); break;
      case 'auf': for (let i = 0; i < 4; i++) { T('square', 520, 380, 0.05, 0.14, x, i * 0.09); N('highpass', 3000, 1600, 0.04, 0.16, x, i * 0.09); } [440, 554, 659, 880].forEach((f, i) => T('triangle', f, f, i === 3 ? 0.4 : 0.12, 0.2, x, 0.38 + i * 0.08)); break;
      case 'hammer': T('square', 640, 420, 0.05, 0.06, x); N('highpass', 3200, 1800, 0.04, 0.09, x); break;
      case 'stern': [0, 1].forEach(i => { T('triangle', [880, 1108, 1318][pitch % 3] * (i ? 2 : 1), [880, 1108, 1318][pitch % 3] * (i ? 2 : 1), 0.5, i ? 0.08 : 0.2, x); }); N('highpass', 7000, 5000, 0.12, 0.1, x); break;
      case 'fuse': N('highpass', 5000, 7000, 0.12, 0.12, x); break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { T('sawtooth', f, f, i === 5 ? 0.7 : 0.16, 0.1, 0.5, i * 0.14); T('triangle', f / 2, f / 2, i === 5 ? 0.7 : 0.16, 0.18, 0.5, i * 0.14); }); break;
      case 'lose': [392, 370, 349, 330].forEach((f, i) => T('sawtooth', f, f * 0.97, i === 3 ? 0.8 : 0.26, 0.1, 0.5, i * 0.28)); break;
    }
  }

  /* Musik: kein Lied, nur Stimmung. Lange weiche Klänge, die ineinander übergehen, dazu ab und zu ein Glöckchen.
     Die Reihenfolge wird gewürfelt, damit sich nichts hörbar wiederholt. Ab Werk ist sie aus. */
  _music() {
    const x = this.ctx; if (!x || !this.music || x.state !== 'running' || document.hidden) return; if (this.next < x.currentTime) this.next = x.currentTime + 0.1;
    while (this.next < x.currentTime + 1.5) {
      const ways = MOOD_NEXT[this.mood ?? 0], m = this.mood = pick(ways), t = this.next, len = rand(8, 11);
      for (const n of MOODS[m]) this._pad(n, t + rand(0.5), len + 3.5);
      for (let i = 0, k = 1 + ((Math.random() * 3) | 0); i < k; i++) this._bell(pick(BELLS), t + 1.5 + ((i + Math.random() * 0.8) / k) * (len - 2));
      this.next += len;
    }
  }
  _pad(semi, t, dur) {
    const x = this.ctx, g = x.createGain(), lp = x.createBiquadFilter(), f = 440 * 2 ** (semi / 12), v = 0.075 * (semi < -20 ? 1.5 : 1); lp.type = 'lowpass'; lp.frequency.setValueAtTime(320, t); lp.frequency.linearRampToValueAtTime(760, t + dur * 0.45); lp.frequency.linearRampToValueAtTime(300, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 3.2); g.gain.setValueAtTime(v, t + dur - 4); g.gain.linearRampToValueAtTime(0, t + dur); lp.connect(g); g.connect(this.mus);
    for (const d of [-4, 4]) { const o = x.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + dur + 0.05); }
  }
  _bell(semi, t) {
    const x = this.ctx, f = 440 * 2 ** (semi / 12); for (const [k, v, d] of [[1, 0.07, 2.8], [2.01, 0.018, 1.3]]) { const o = x.createOscillator(), g = x.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + d + 0.05); }
  }
}
/* Halbtöne ab a'. Vier Klänge ohne Spannung zueinander und welcher auf welchen folgen darf */
const MOODS = [[-28, -21, -12, -5, -2], [-24, -17, -9, -2, 3], [-33, -21, -14, -5, 2], [-26, -19, -10, -5, 0]];
const MOOD_NEXT = [[1, 2, 3], [0, 2], [0, 1, 3], [0, 1]], BELLS = [-5, -2, 0, 3, 5, 7, 10];
