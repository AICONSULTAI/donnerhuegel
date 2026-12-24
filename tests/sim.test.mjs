// Lädt die Spiel-Skripte ohne Browser und spielt ganze Partien durch: node tests/sim.test.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../docs/js/', import.meta.url));
const ctx = vm.createContext({ console, performance, btoa, atob, Math, setTimeout });
const load = f => vm.runInContext(fs.readFileSync(dir + f, 'utf8'), ctx, { filename: f });
['util', 'items', 'terrain', 'sim', 'ai', 'match'].forEach(f => load(f + '.js'));
const run = code => vm.runInContext(code, ctx);

// 1. Gelände: gleicher Samen -> gleiches Profil, Packen verlustfrei, Startplätze trocken
run(`
  for (const st of STYLES) for (let s = 1; s < 40; s++) {
    const n = 2 + s % 5, W = worldWidth(n), a = Terrain.generate(s * 977, W, n, st), b = Terrain.generate(s * 977, W, n, st);
    if (a.checksum() !== b.checksum()) throw new Error('nicht deterministisch');
    const p = a.pack(); if (p.length > 2600) throw new Error('Paket zu groß: ' + p.length);
    if (Terrain.unpack(W, p).checksum() !== a.checksum()) throw new Error('Packen verlustbehaftet');
    for (const x of a.spawns) if (a.foot(x, 22) > WATER - 40) throw new Error('Startplatz nass: ' + st + ' ' + s);
    a.carve(400, a.at(400) + 40, 90); a.mound(700, 160, 100); a.slit(0, 300, W, 800, 13); a.flatten(500, 300);
    const q = a.pack(); if (Terrain.unpack(W, q).checksum() !== a.checksum()) throw new Error('nach Operationen verlustbehaftet');
    for (let i = 0; i < a.n; i++) if (!Number.isFinite(a.h[i]) || a.h[i] > FLOOR + 1) throw new Error('kaputte Höhe');
  }`);
console.log('ok  Gelände');

// 2. Ein Spiegel-Gelände, das nur Ereignisse sieht, bleibt identisch
const stats = run(`(() => {
  const res = { rounds: 0, time: [], shots: {}, causes: {}, maxShots: 0, maxEv: 0, draws: 0 };
  for (let g = 0; g < 14; g++) {
    let mirror = null, W = 0;
    const m = new Match({ cpu: 2 + g % 5, level: g % 3, rounds: 4 }, ev => {
      res.maxEv = Math.max(res.maxEv, JSON.stringify(ev).length);
      if (ev[0] === 'round') { W = ev[5]; mirror = Terrain.generate(ev[2], W, ev[6], ev[4]); }
      if (ev[0] === 'op') mirror.apply(ev.slice(1));
      if (ev[0] === 'fire') res.shots[ev[2]] = (res.shots[ev[2]] || 0) + 1;
      if (ev[0] === 'die') res.causes[ev[3]] = (res.causes[ev[3]] || 0) + 1;
      if (ev[0] === 'end') { res.rounds++; res.time.push(Math.round(m.sim.t)); if (ev[1] < 0) res.draws++; }
    });
    m.start(); let guard = 0;
    while (m.phase !== 'final' && guard++ < 60 * 60 * 40) {
      m.tick(1 / 60);
      if (m.sim) res.maxShots = Math.max(res.maxShots, m.sim.shots.length);
      if (guard % 120 === 0 && m.phase === 'battle') {
        if (mirror.checksum() !== m.sim.terrain.checksum()) throw new Error('Gelände läuft auseinander');
        for (const t of m.sim.towers) if (![t.x, t.y, t.hp, t.ang, t.pow].every(Number.isFinite)) throw new Error('NaN im Turm');
      }
    }
    if (m.phase !== 'final') throw new Error('Partie endet nicht');
  }
  return res;
})()`);
stats.time.sort((a, b) => a - b);
console.log('ok  Partien', JSON.stringify({ ...stats, time: undefined, median: stats.time[stats.time.length >> 1], min: stats.time[0], max: stats.time.at(-1) }));

// 3. Jede Waffe einmal abfeuern
run(`
  for (const id of FIREABLE) {
    const evs = [];
    const m = new Match({ cpu: 0 }, ev => evs.push(ev));
    m.addPlayer({ name: 'A' }); m.addPlayer({ name: 'B' });
    m.nextRound(); for (let i = 0; i < 260; i++) m.tick(1 / 60);
    const t = m.sim.towers[0]; m.players[0].inv[id] = 1; t.cool = 0;
    m.cmd(t.id, 'fire', id, t.x < m.sim.W / 2 ? 50 : 130, 60); m.tick(1 / 60);
    if (!evs.some(e => e[0] === 'fire' && e[2] === id)) throw new Error('feuert nicht: ' + id);
    for (let i = 0; i < 60 * 9; i++) m.tick(1 / 60);
    if (id !== 'kugel' && m.players[0].inv[id] !== 0) throw new Error('Munition nicht verbraucht: ' + id);
  }`);
console.log('ok  alle Waffen');

// 4. Wanderbeine bewegen den Turm, ohne Beine bleibt er stehen; Laden und Rückgabe
run(`(() => {
  const m = new Match({ cpu: 0 }, () => {});
  m.addPlayer({ name: 'A' }); m.addPlayer({ name: 'B' }); m.nextRound();
  for (let i = 0; i < 260; i++) m.tick(1 / 60);
  const [a, b] = m.sim.towers; b.legs = false; const ax = a.x, bx = b.x;
  for (let i = 0; i < 90; i++) { m.input(a.id, { move: a.x < 900 ? 1 : -1 }); m.input(b.id, { move: 1 }); m.tick(1 / 60); }
  if (Math.abs(a.x - ax) < 40) throw new Error('läuft nicht: ' + (a.x - ax));
  if (Math.abs(b.x - bx) > 3) throw new Error('läuft ohne Beine');
  if (a.steam > 90) throw new Error('verbraucht keinen Dampf');
  m.phase = 'shop'; m.timer = 1e9; const p = m.players[0]; p.equip = {}; p.money = 1000;
  m.cmd(p.id, 'buy', 'beine'); if (!p.equip.beine || p.money !== 550) throw new Error('Kauf');
  m.cmd(p.id, 'buy', 'beine'); if (p.money !== 550) throw new Error('doppelt gekauft');
  m.cmd(p.id, 'back', 'beine'); if (p.equip.beine || p.money !== 1000) throw new Error('Rückgabe');
})()`);
console.log('ok  Bewegung und Laden');

// 5. Man hält genug aus: gewähltes Leben gilt, ein Turm kommt zu etlichen Schüssen und geht selten im Wasser unter
const zaeh = run(`(() => {
  for (const [hp] of LEBEN) { const m = new Match({ cpu: 2, hp }, () => {}); m.start(); if (m.sim.towers.some(t => t.maxHp !== hp)) throw new Error('Leben ' + hp); }
  const life = [], shots = []; let dead = 0, wet = 0;
  for (let g = 0; g < 14; g++) {
    let cnt = {}, tod = {}; const m = new Match({ cpu: 4, level: 1, rounds: 3 }, ev => {
      if (ev[0] === 'round') { cnt = {}; tod = {}; } if (ev[0] === 'fire') cnt[ev[1]] = (cnt[ev[1]] || 0) + 1;
      if (ev[0] === 'die') { tod[ev[1]] = m.sim.t; dead++; if (ev[3] === 'wasser') wet++; }
      if (ev[0] === 'end') for (const t of m.sim.towers) { life.push(tod[t.id] ?? m.sim.t); shots.push(cnt[t.id] || 0); }
    });
    m.start(); let k = 0; while (m.phase !== 'final' && k++ < 1e6) m.tick(1 / 60);
  }
  const mid = a => Math.round(a.sort((x, y) => x - y)[a.length >> 1]); return { lebt: mid(life), schuesse: mid(shots), frueh: +(life.filter(t => t < 25).length / life.length).toFixed(2), ertrunken: +(wet / dead).toFixed(2) };
})()`);
assert.ok(zaeh.lebt > 50 && zaeh.schuesse >= 15 && zaeh.frueh < 0.12 && zaeh.ertrunken < 0.25, JSON.stringify(zaeh));
console.log('ok  Lebensdauer', JSON.stringify(zaeh));

// 6. Online: sind nur noch Computer übrig, läuft der Rest schneller
run(`(() => {
  const m = new Match({ cpu: 2, multi: true }, () => {}); m.addPlayer({ name: 'A' }); m.addPlayer({ name: 'B' }); m.start(); for (let i = 0; i < 260; i++) m.tick(1 / 60);
  const span = () => { const t = m.sim.t; for (let i = 0; i < 60; i++) m.tick(1 / 60); return m.sim.t - t; };
  const [a, b] = m.players.filter(p => p.ai < 0).map(p => m.sim.tower(p.id)); m.sim.hurt(a, 9999, -1, 'kugel'); const one = span(); m.sim.hurt(b, 9999, -1, 'kugel'); const none = span();
  if (one > 1.1) throw new Error('zu früh schneller: ' + one); if (none < 2) throw new Error('nicht schneller: ' + none);
})()`);
console.log('ok  Zeitraffer, wenn nur Computer übrig sind');
