'use strict';
/* Kleine Helfer. Alles, was Gelände erzeugt, benutzt nur + - * / und sqrt,
   damit jedes Handy (egal welcher Browser) bitgleich dasselbe Gelände baut. */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const sat = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeOut = t => 1 - (1 - t) * (1 - t) * (1 - t);
const easeBack = t => { const c = 1.70158; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = arr => arr[(Math.random() * arr.length) | 0];
const damp = (cur, goal, rate, dt) => goal + (cur - goal) * Math.exp(-rate * dt);

function hash32(n) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return (n ^ (n >>> 16)) >>> 0;
}
const hash01 = n => hash32(n | 0) / 4294967296;

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise1(x, seed) {
  const i = Math.floor(x), f = x - i;
  const a = hash01(i * 7919 + seed * 104729), b = hash01((i + 1) * 7919 + seed * 104729);
  return a + (b - a) * f * f * (3 - 2 * f);
}
function fbm1(x, seed, oct) {
  let s = 0, amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    s += noise1(x, seed + o * 17) * amp; tot += amp;
    amp *= 0.5; x *= 2.03;
  }
  return s / tot;
}

/* Farben */
const _hex = new Map();
function hexRgb(h) {
  let c = _hex.get(h);
  if (!c) {
    const n = parseInt(h.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    _hex.set(h, c);
  }
  return c;
}
const toHex = (r, g, b) => '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
const _mix = new Map();
function mix(a, b, t) {
  t = Math.round(sat(t) * 64) / 64;
  const k = a + b + t;
  let r = _mix.get(k);
  if (!r) {
    const p = hexRgb(a), q = hexRgb(b);
    r = toHex(lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t));
    if (_mix.size > 6000) _mix.clear();
    _mix.set(k, r);
  }
  return r;
}
const rgba = (h, a) => { const c = hexRgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

/* localStorage darf fehlen (privater Modus, Sandbox) */
const Store = {
  get(k, d) { try { const v = localStorage.getItem('dh.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dh.' + k, JSON.stringify(v)); } catch { /* egal */ } },
  del(k) { try { localStorage.removeItem('dh.' + k); } catch { /* egal */ } },
};
