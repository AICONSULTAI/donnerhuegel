'use strict';
/* Ton ganz ohne Dateien: alles wird mit WebAudio gebaut. Musik ist eine kleine Blaskapelle. */

class Sound {
  constructor() { this.ctx = null; this.sfx = Store.get('sfx', true); this.music = Store.get('music', true); this.mode = 'title'; this.song = 0; this.step = 0; this.next = 0; this.last = {}; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const x = this.ctx = new AC(); const comp = x.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(x.destination);
      this.out = x.createGain(); this.out.gain.value = this.sfx ? 0.75 : 0; this.out.connect(comp); this.mus = x.createGain(); this.mus.gain.value = this.music ? 0.2 : 0; this.mus.connect(comp);
      const n = this.noise = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      setInterval(() => this._music(), 90);
    } catch { this.ctx = null; }
  }
  setSfx(on) { this.sfx = on; Store.set('sfx', on); if (this.ctx) this.out.gain.value = on ? 0.75 : 0; }
  setMusic(on) { this.music = on; Store.set('music', on); if (this.ctx) this.mus.gain.value = on ? 0.2 : 0; }

  /* Bausteine */
  _dst(pan, vol, t, dur) { const x = this.ctx, g = x.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); let o = g; if (x.createStereoPanner) { o = x.createStereoPanner(); o.pan.value = clamp(pan * 1.4 - 0.7, -0.8, 0.8); g.connect(o); } o.connect(this.out); return g; }
  tone(type, f0, f1, dur, vol, pan = 0.5, at = 0) { const x = this.ctx, t = x.currentTime + at, o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); o.connect(this._dst(pan, vol, t, dur)); o.start(t); o.stop(t + dur + 0.02); }
  hiss(type, f0, f1, dur, vol, pan = 0.5, at = 0, q = 0.8) { const x = this.ctx, t = x.currentTime + at, s = x.createBufferSource(), f = x.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); s.connect(f); f.connect(this._dst(pan, vol, t, dur)); s.start(t, Math.random()); s.stop(t + dur + 0.02); }

  play(name, { x = 0.5, size = 1, pitch = 0 } = {}) {
    if (!this.ctx || !this.sfx || this.ctx.state !== 'running' || this.quiet) return; const now = this.ctx.currentTime, gap = { step: 0.09, hit: 0.05, boom: 0.03, ding: 0.1, rumble: 0.2 }[name] || 0.02; if (now - (this.last[name] || -1) < gap) return; this.last[name] = now;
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
      case 'voice': { const b = [150, 210, 120, 180, 250, 135][pitch % 6]; for (let i = 0; i < 3; i++) { T('sawtooth', b * rand(0.95, 1.35), b * rand(0.75, 1.1), 0.1, 0.1, x, i * 0.11); T('sine', b * 3 * rand(0.9, 1.3), b * 2.4, 0.1, 0.1, x, i * 0.11); } break; }
      case 'horn': [0, 0.55].forEach(d => { T('sawtooth', 147, 147, 0.5, 0.16, 0.5, d); T('sawtooth', 220, 220, 0.5, 0.12, 0.5, d); }); break;
      case 'count': T('square', 330, 330, 0.12, 0.13); T('triangle', 660, 660, 0.16, 0.2); break;
      case 'go': [523, 659, 784].forEach(f => T('sawtooth', f, f, 0.45, 0.09)); N('highpass', 6000, 3000, 0.3, 0.15); break;
      case 'click': T('triangle', 700, 520, 0.05, 0.16); break;
      case 'pick': T('triangle', 520, 780, 0.06, 0.16); break;
      case 'buy': T('sine', 1320, 1320, 0.09, 0.18); T('sine', 1760, 1760, 0.28, 0.2, 0.5, 0.07); N('highpass', 7000, 5000, 0.08, 0.12, 0.5, 0.07); break;
      case 'no': T('square', 170, 120, 0.16, 0.13); break;
      case 'fuse': N('highpass', 5000, 7000, 0.12, 0.12, x); break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { T('sawtooth', f, f, i === 5 ? 0.7 : 0.16, 0.1, 0.5, i * 0.14); T('triangle', f / 2, f / 2, i === 5 ? 0.7 : 0.16, 0.18, 0.5, i * 0.14); }); break;
      case 'lose': [392, 370, 349, 330].forEach((f, i) => T('sawtooth', f, f * 0.97, i === 3 ? 0.8 : 0.26, 0.1, 0.5, i * 0.28)); break;
    }
  }

  /* Musik: Tuba, Nachschlag, Klarinette, kleine Trommel */
  _music() {
    const x = this.ctx; if (!x || !this.music || x.state !== 'running' || document.hidden) return; if (this.next < x.currentTime) this.next = x.currentTime + 0.08;
    const calm = this.mode !== 'battle', bpm = calm ? 92 : this.mode === 'battle' ? 118 + (this.panic ? 26 : 0) : 100, len = 30 / bpm;
    while (this.next < x.currentTime + 0.32) {
      const i = this.step % 128, bar = (i / 8) | 0, s = i % 8, ch = SONG.chords[bar], tr = [0, -2, -5][this.song] || 0, t = this.next, r = CHORDS[ch];
      if (s === 0 || s === 4) this._note('tri', r[0] - 24 + (s === 4 ? r[3] : 0) + tr, t, len * 1.5, 0.95);
      if (s === 2 || s === 6) for (const n of r.slice(1, 4)) this._note('pluck', r[0] - 12 + n + tr, t, len * 0.7, 0.2);
      const m = SONG.melody[i]; if (m !== null && m !== undefined && !(calm && this.step % 256 >= 128)) this._note(calm ? 'soft' : 'reed', m + tr, t, len * (SONG.melody[i + 1] === null ? 1.7 : 0.9), calm ? 0.42 : 0.36);
      if (!calm) { if (s % 2 === 0) this._drum(t, s === 2 || s === 6 ? 0.42 : 0.16); if (bar % 4 === 3 && s > 4) this._drum(t + len / 2, 0.24); if (s === 0 || s === 4) this._kick(t); }
      this.next += len; this.step++;
    }
  }
  _note(kind, semi, t, dur, vol) {
    const x = this.ctx, f = 440 * 2 ** (semi / 12), o = x.createOscillator(), g = x.createGain(), lp = x.createBiquadFilter(); lp.type = 'lowpass'; o.type = { tri: 'triangle', pluck: 'sawtooth', reed: 'square', soft: 'triangle' }[kind]; lp.frequency.value = { tri: 700, pluck: 1500, reed: 1750, soft: 2400 }[kind]; o.frequency.setValueAtTime(f, t);
    if (kind === 'reed') { const v = x.createOscillator(), vg = x.createGain(); v.frequency.value = 5.4; vg.gain.value = f * 0.006; v.connect(vg); vg.connect(o.frequency); v.start(t); v.stop(t + dur + 0.05); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(kind === 'pluck' ? 0.001 : vol * 0.5, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(lp); lp.connect(g); g.connect(this.mus); o.start(t); o.stop(t + dur + 0.03);
  }
  _drum(t, v) { const x = this.ctx, s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 3400; f.Q.value = 0.7; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); s.connect(f); f.connect(g); g.connect(this.mus); s.start(t, Math.random()); s.stop(t + 0.1); }
  _kick(t) { const x = this.ctx, o = x.createOscillator(), g = x.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(0.8, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + 0.18); }
}
/* Grundton (Halbtöne ab a'), Akkordtöne; Eintrag 3 ist auch der Wechselbass */
const CHORDS = { a: [0, 0, 3, 7], d: [5, 0, 3, 7], E: [7, 0, 4, -5], F: [8, 0, 4, -5], C: [3, 0, 4, 7], G: [10, 0, 4, -5] };
const _ = null;
const SONG = {
  chords: ['a', 'a', 'd', 'E', 'a', 'F', 'E', 'a', 'C', 'G', 'C', 'C', 'd', 'a', 'E', 'a'],
  melody: [
    0, _, 3, _, 7, _, 3, 0, 2, _, -1, _, 0, _, _, _, 5, _, 8, _, 12, _, 8, 5, 7, _, 5, _, 2, _, -1, _,
    0, 3, 7, _, 7, 5, 3, 2, 0, _, 3, _, 8, _, 7, 5, 7, 5, 3, 2, -1, _, 2, _, 0, _, _, _, -5, _, 0, _,
    10, _, 7, _, 3, _, 7, 10, 8, _, 5, _, 2, _, 5, _, 7, _, 10, _, 15, _, 10, _, 7, 5, 3, _, _, _, 3, 4,
    8, _, 12, _, 5, _, 8, _, 7, _, 12, _, 3, _, 7, _, 5, _, 2, _, -1, _, 7, _, 0, _, 7, _, 0, _, _, _,
  ],
};
