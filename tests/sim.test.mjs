// Lädt die Spiel-Skripte ohne Browser und spielt ganze Partien durch: node tests/sim.test.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../docs/js/', import.meta.url));
const ctx = vm.createContext({ console, performance, btoa, atob, Math, setTimeout });
const load = f => vm.runInContext(fs.readFileSync(dir + f, 'utf8'), ctx, { filename: f });
['util', 'items', 'terrain', 'welt', 'sim', 'wirbel', 'ai', 'seil', 'match', 'geschichte'].forEach(f => load(f + '.js'));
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

// 7. Geister: nur Menschen, sie schweben, werfen kleine Bomben, drehen den Wind, bekommen Taler, aber keine Sterne
const spuk = run(`(() => {
  const evs = [], m = new Match({ cpu: 1 }, ev => evs.push(ev)); m.addPlayer({ name: 'A' }); m.addPlayer({ name: 'B' }); m.start(); m.calm = 1e9; for (let i = 0; i < 260; i++) m.tick(1 / 60);
  const s = m.sim, [a, b] = m.players.filter(p => p.ai < 0).map(p => s.tower(p.id)), c = s.tower(m.players.find(p => p.ai >= 0).id), A = m.player(a.id), lauf = n => { for (let i = 0; i < n; i++) m.tick(1 / 60); }, soll = (ok, t) => { if (!ok) throw new Error('Geist: ' + t); };
  s.hurt(a, 9999, b.id, 'kugel'); soll(a.geist && !a.alive && a.rx, 'steht nicht auf'); lauf(120); soll(a.y < s.terrain.at(a.x) - 150, 'schwebt nicht'); soll(!s.over, 'Runde zu früh vorbei');
  const x = a.x; for (let i = 0; i < 60; i++) { m.input(a.id, { move: x < s.W / 2 ? 0.5 : -0.5 }); m.tick(1 / 60); } soll(Math.abs(a.x - x) > 60 && Math.abs(a.x - x) < 200, 'fliegt falsch: ' + (a.x - x));
  m.input(a.id, { move: 0 }); s.crates.length = 0; s.crateT = 1e9; s.wind = s.windGoal = 0; s.windT = 1e9; a.vx = 0; a.x = b.x; b.legs = false; const hp = b.hp, geld = A.money, sterne = A.stars, dmg = A.dmg; lauf(30); a.vx = 0; a.x = b.x;
  soll(m.cmd(a.id, 'fire', 'brummer', 90, 100) === undefined && s.shots.filter(q => q.k === 'spuk').length === 1, 'wirft nicht'); m.cmd(a.id, 'fire', 'kugel', 90, 100); soll(s.shots.length === 1, 'wirft ohne Pause'); lauf(120);
  const weg = hp - b.hp; soll(weg > 0 && weg <= SPUK.d, 'Schaden ' + weg); soll(A.money > geld && A.dmg === dmg && A.stat.spuk === weg, 'Abrechnung');
  b.hp = 1; b.lastHit = -1; a.cool = 0; m.cmd(a.id, 'fire'); lauf(120); soll(!b.alive && b.geist, 'B ist nicht raus'); soll(A.stars === sterne && A.kills === 0, 'Geist bekommt Sterne'); soll(s.over && s.winner === c.id && !c.geist, 'Sieger');
  soll(!s.spuk(a) && !s.drehe(a), 'spukt nach dem Ende');
  const n = new Match({ cpu: 1 }, ev => evs.push(ev)); n.addPlayer({ name: 'A' }); n.addPlayer({ name: 'B' }); n.start(); n.calm = 1e9; for (let i = 0; i < 260; i++) n.tick(1 / 60);
  const g = n.sim.towers.find(t => n.player(t.id).ai < 0); n.sim.hurt(g, 9999, -1, 'kugel'); n.sim.windGoal = 20; n.cmd(g.id, 'use', 'wind'); soll(n.sim.windGoal === 20, 'dreht sofort'); g.steam = 100; n.cmd(g.id, 'use', 'wind'); soll(n.sim.windGoal < -30 && g.steam === 0, 'dreht nicht');
  const cp = n.sim.towers.find(t => n.player(t.id).ai >= 0); n.sim.hurt(cp, 9999, -1, 'kugel'); soll(!cp.geist, 'Computer spukt'); return { schaden: weg };
})()`);
console.log('ok  Geister', JSON.stringify(spuk));

// 8. Schuss der Runde und Spaßpreise
const schau = run(`(() => {
  const res = { gezeigt: 0, runden: 0, dumm: 0, dauer: [], preise: {} };
  for (let g = 0; g < 10; g++) {
    const fires = new Set(); const m = new Match({ cpu: 4, level: g % 3, rounds: 3 }, ev => {
      if (ev[0] === 'round') fires.clear(); if (ev[0] === 'fire') fires.add(ev[7]); if (ev[0] === 'spuk' || ev[0] === 'huhn') fires.add(ev[4]); if (ev[0] === 'end') res.runden++;
      if (ev[0] === 'schuss') { const b = ev[1]; res.gezeigt++; if (b.dumm) res.dumm++; if (!fires.has(b.nr) || !m.player(b.o) || !(b.dmg || b.selbst) || b.flug < 0) throw new Error('Schuss ' + JSON.stringify(b)); }
      if (ev[0] === 'phase' && ev[1] === 'schuss') { res.dauer.push(ev[2]); if (ev[2] < 3 || ev[2] > 10) throw new Error('Wiederholung dauert ' + ev[2]); }
      if (ev[0] === 'final') { if (!ev[2].length) throw new Error('keine Preise'); for (const [k, id, w] of ev[2]) { res.preise[k] = (res.preise[k] || 0) + 1; if (!m.player(id) || !(w > 0)) throw new Error('Preis ' + k); } }
    });
    m.start(); let k = 0; while (m.phase !== 'final' && k++ < 1e6) m.tick(1 / 60);
  }
  const d = res.dauer.sort((a, b) => a - b); res.dauer = [d[0], d[d.length >> 1], d.at(-1)].map(x => +x.toFixed(1)); return res;
})()`);
assert.ok(schau.gezeigt >= schau.runden * 0.8, JSON.stringify(schau));
run(`(() => {   // überspringen: erst wenn alle Menschen wollen; alte Spielstände ohne Statistik laufen weiter
  const m = new Match({ cpu: 0, multi: true, rounds: 2 }, () => {}); const p = m.addPlayer({ name: 'A' }), q = m.addPlayer({ name: 'B' }); m.start(); for (let i = 0; i < 260; i++) m.tick(1 / 60);
  const a = m.sim.tower(p.id), b = m.sim.tower(q.id); a.ang = a.x < b.x ? 55 : 125; m.sim._salve(a, 'brummer'); m.sim.hurt(b, 9999, a.id, 'brummer'); for (let i = 0; i < 400 && m.phase === 'battle'; i++) m.tick(1 / 60);
  if (m.phase !== 'schuss' || m.best.o !== p.id || m.best.tot !== 1) throw new Error('keine Wiederholung: ' + m.phase); m.cmd(p.id, 'ready', 1); m.tick(1 / 60); if (m.phase !== 'schuss') throw new Error('zu früh weiter'); m.cmd(q.id, 'ready', 1); m.tick(1 / 60); if (m.phase !== 'shop') throw new Error('nicht weiter'); if (p.ready) throw new Error('im Laden schon bereit');
  const s = JSON.parse(JSON.stringify(m.save())); for (const r of s.players) { delete r.stat; delete r.rSpuk; } const n = Match.load(s, () => {}); n.resumeShop(); n.preise(); n.players[0].stat.kisten++; if (n.players[1].stat.kisten) throw new Error('Statistik geteilt');
})()`);
console.log('ok  Schuss der Runde und Spaßpreise', JSON.stringify(schau));

// 9. Teams: Seiten, Sieg für alle, Schonung der eigenen Leute, Ausgleich bei Unterzahl
const teams = run(`(() => {
  const soll = (a, t) => { if (!a) throw new Error('Teams: ' + t); }, ev = [], warte = (m, f, n = 4e5) => { while (!f() && n-- > 0) m.tick(1 / 60); soll(f(), 'hängt: ' + m.phase); }, res = { siege: [0, 0, 0] };
  const neu = (cfg, leute) => { const m = new Match({ multi: true, wirbel: 0, rounds: 3, level: 1, ...cfg }, e => ev.push(e)); for (let i = 0; i < leute; i++) m.addPlayer({ uid: 'u' + i, name: 'M' + i }); m.fillBots(); return m; }, seite = (m, t) => m.players.filter(p => p.team === t);
  let m = neu({ teams: 1, cpu: 3 }, 1); soll(seite(m, 1).length === 2 && seite(m, 2).length === 2, 'zwei gegen zwei'); const A = m.players[0], vor = A.team; m.cmd(A.id, 'team'); soll(A.team === 3 - vor && Math.abs(seite(m, 1).length - seite(m, 2).length) <= 1, 'Seite wechseln');
  m.addPlayer({ uid: 'spät', name: 'Spät' }); soll(m.players.every(p => p.team === 1 || p.team === 2), 'Nachzügler ohne Team'); m.setCfg({ teams: 2 }); soll(m.players.every(p => p.team === (p.ai >= 0 ? 2 : 1)), 'Menschen gegen Computer'); m.setCfg({ teams: 0 }); soll(m.players.every(p => !p.team), 'ohne Teams');
  m = neu({ teams: 1, cpu: 0 }, 2); m.cmd(m.players[1].id, 'team'); m.start(); soll(seite(m, 1).length === 1 && seite(m, 2).length === 1, 'eine Seite ist leer');
  m = neu({ teams: 1, cpu: 0, hp: 300 }, 5); for (const p of m.players) p.team = 1; m.players[4].team = 2; m.start(); const L = m.players[4], T = m.sim.tower(L.id); soll(T.maxHp > m.sim.tower(0).maxHp * 3 && T.tempo < 0.6, 'Ausgleich ' + T.maxHp); warte(m, () => m.sim.live); m.calm = 1e9;
  const a = m.sim.tower(0), b = m.sim.tower(1), h = b.hp, st = m.players[0].stars, g = m.players[0].money; m.sim.hurt(b, 40, 0, 'kugel'); soll(Math.abs(h - b.hp - 10) < 1.1, 'eigene Leute nehmen ein Viertel: ' + (h - b.hp)); m.sim.hurt(b, 99999, 0, 'kugel'); soll(!b.alive && m.players[0].stars === st && m.players[0].money === g && m.players[0].stat.mate > 0, 'Belohnung für Eigentreffer');
  soll(!m.sim.over, 'zu früh vorbei'); m.sim.hurt(T, 99999, 0, 'kugel'); warte(m, () => m.ending); soll(m.punkte[1] === 1 && m.punkte[2] === 0, 'Punkte ' + m.punkte); soll(m.players.slice(0, 4).every(p => p.stars === (p.id === 0 ? 3 : 2) && p.wins === 1), 'alle im Team gewinnen: ' + m.players.map(p => p.stars)); const e = ev.findLast(q => q[0] === 'end'); soll(e[3] === 1 && e[4][1] === 1, 'Ereignis');
  for (let i = 0; i < 6; i++) { const n = new Match({ teams: 1 + (i % 2), cpu: 4, level: 2, rounds: 3, wirbel: 2, multi: false }, () => {}); if (i % 2) n.addPlayer({ uid: 'x', name: 'X', ai: 2 }); n.start(); if (i % 2) for (const p of n.players) if (p.ai < 0) p.bot = new Bot(2); warte(n, () => n.phase === 'final' || n.phase === 'shop' && ((n.timer = 0), false), 3e6); const s = n.siegteam(); soll(n.punkte[1] + n.punkte[2] <= 3 && (s === 1 || s === 2), 'Endstand'); res.siege[s]++; }
  const s = JSON.parse(JSON.stringify(m.save())), n = Match.load(s, () => {}); soll(n.punkte[1] === 1 && n.players[4].team === 2, 'Spielstand'); return res;
})()`);
console.log('ok  Teams', JSON.stringify(teams));

// 10. Verrücktes: jede Sonderregel, Hühner, UFO, Pilze, Discokugel, Krone und Narrenkappe
const irre = run(`(() => {
  const soll = (a, t) => { if (!a) throw new Error('Verrückt: ' + t); }, res = {};
  const auf = (regel, cfg = {}) => { const ev = [], m = new Match({ cpu: 4, level: 1, rounds: 3, hp: 300, regel, wirbel: 1, ...cfg }, e => ev.push(e)); m.start(); m.calm = 1e9; while (!m.sim.live) m.tick(1 / 60); m.sim.huehner = regel === 'huehner' ? m.sim.huehner : []; m.sim.ufoT = 1e9; m.sim.floodAt = 1e9; return [m, m.sim, ev, n => { for (let i = 0; i < n; i++) m.tick(1 / 60); }]; };
  { const [, s] = auf('mond'), [, t] = auf(''); soll(s.g === t.g / 2, 'Schwerkraft'); }
  { const [m, s, ev, lauf] = auf('meteor'); lauf(900); const n = ev.filter(e => e[0] === 'boom' && e[4] === 'meteor').length; soll(n >= 5, 'Meteoriten: ' + n); res.meteor = n; }
  { const [m, s, , lauf] = auf('orkan'); let w = 0, dreh = 0, alt = s.wind; for (let i = 0; i < 60; i++) { lauf(60); w = Math.max(w, Math.abs(s.wind)); if (Math.sign(s.wind) !== Math.sign(alt)) dreh++; alt = s.wind; } soll(w > 60 && dreh > 1, 'Orkan ' + w + ' dreht ' + dreh); }
  { const [m, s, ev, lauf] = auf('flummi'); for (const t of s.towers) { t.ang = t.x < s.W / 2 ? 70 : 110; t.pow = 40; t.cool = 0; m.cmd(t.id, 'fire', 'kugel', t.ang, t.pow); s.fire(t, 'kugel'); } lauf(600); const b = ev.filter(e => e[0] === 'boing').length; soll(b >= 3, 'Flummi: ' + b); }
  { const [m, s, ev, lauf] = auf('huehner'); soll(s.huehner.length >= 12, 'Hühnerhof ' + s.huehner.length); const h = s.huehner[0], n0 = m.players[0].stat.huhn; s.explode(h.x + 30, h.y, 40, 10, 'kugel', 0); soll(h.st === 2 && m.players[0].stat.huhn > n0, 'Huhn erschrickt nicht'); lauf(400); soll(ev.some(e => (e[0] === 'boom' && e[4] === 'huhn') || e[0] === 'splash'), 'Huhn platzt nicht'); lauf(1500); soll(s.huehner.length >= 6, 'Nachschub ' + s.huehner.length); }
  // UFO: holt einen Turm, setzt ihn woanders ab; ein Abschuss bringt Taler
  { let ab = 0, da = 0; for (let g = 0; g < 6; g++) { const [m, s, ev, lauf] = auf(''); s.ufoT = 0; const x = s.towers.map(t => t.x); for (let i = 0; i < 2400 && !(s.ufo === null && ev.some(e => e[0] === 'ufo')); i++) lauf(1); soll(s.ufo === null, 'UFO bleibt hängen'); da++; const p = ev.find(e => e[0] === 'plumps'); if (p) { ab++; lauf(200); soll(Math.abs(s.tower(p[1]).x - x[p[1]]) > 60, 'nicht versetzt'); soll(!s.tower(p[1]).ufo, 'hängt noch'); } } soll(ab >= 4, 'abgesetzt: ' + ab); }
  { const [m, s, ev, lauf] = auf(''); s.ufoT = 0; lauf(60); while (s.ufo && s.ufo.st < 2) lauf(1); const p = m.players[0], g = p.money; s._ufoAu(999, 0); soll(p.money === g + UFO.taler, 'Prämie'); lauf(500); soll(ev.some(e => e[0] === 'ufoweg'), 'UFO meldet sich nicht ab'); soll(!s.ufo && s.towers.every(t => !t.ufo), 'Absturz'); }
  { const [m, s, , lauf] = auf(''), t = s.tower(1), o = s.tower(0); s.pilz(t, 1); let h = t.hp; s.hurt(t, 50, 0, 'kugel'); soll(Math.abs(h - t.hp - 30) < 1.1, 'Riese steckt ein: ' + (h - t.hp)); h = o.hp; s.hurt(o, 50, 1, 'kugel'); soll(Math.abs(h - o.hp - 70) < 1.1, 'Riese teilt aus: ' + (h - o.hp)); s.pilz(t, 2); soll(s.muzzle(t)[1] > s.muzzle({ ...t, gr: 0 })[1], 'Zwerg ist kleiner'); lauf(PILZ.dauer * 60 + 30); soll(t.gr === 0, 'Pilz hört nicht auf'); }
  { const [m, s, ev, lauf] = auf(''), t = s.tower(2); s._disco(t.x, t.y - 40, 0); soll(t.tanz > 0 && m.players[0].stat.tanz === 1, 'tanzt nicht'); lauf(DISCO.dauer * 60 + 20); soll(!(t.tanz > 0), 'tanzt ewig'); }
  { const [m, s, ev] = auf('', { cpu: 5 }), P = m.players; P[1].stars = 5; P[2].stars = 1; P[3].stars = 1; P[4].stars = 1; m.round = 1; m.nextRound(); soll(m.krone === 1 && m.narr === 0, 'Hüte: ' + m.krone + ' ' + m.narr); const n = P[0].stars, g = P[0].money; m.sim.live = true; m.sim.hurt(m.sim.tower(1), 99999, 0, 'kugel'); soll(P[0].stars === n + 2 && P[0].money >= g + 250 + KOPFGELD && m.krone === 0 && m.narr === -1 && m.roundEv[8] === 0, 'Kopfgeld'); soll(ev.some(e => e[0] === 'hut' && e[1] === 0), 'Krone wandert nicht'); }
  // Wie oft: brav nie, ab und zu jede dritte bis zweite, volle Kanne jede Runde; erst alle durch, dann von vorn
  const plan = w => { const m = new Match({ cpu: 1, wirbel: w }, () => {}); return Array.from({ length: 24 }, () => { m.round++; return m._regel(); }); }, v = plan(2), z = plan(1); soll(plan(0).every(r => !r) && v.every(r => REGELN[r]) && new Set(v.slice(0, 6)).size === 6 && v.every((r, i) => !i || r !== v[i - 1]), 'Reihenfolge ' + v); soll(z[0] === '' && z.filter(Boolean).length >= 8 && !/,,,,/.test(z.join()), 'ab und zu: ' + z); return res;
})()`);
console.log('ok  Verrücktes', JSON.stringify(irre));

// 11. Abenteuer: Kapitel, zwei bis vier Helden, Wiederaufbau, Doppelwumms, Niederlage, Nachzügler, ganzer Durchlauf
const buch = run(`(() => {
  const soll = (a, t) => { if (!a) throw new Error('Abenteuer: ' + t); }, res = { sterne: [], versuche: 0 };
  const neu = (cfg = {}, zwei) => { const ev = [], m = new Match({ geschichte: 1, kapitel: 1, level: 1, multi: false, ...cfg }, e => ev.push(e)), a = m.addPlayer({ uid: 'a', name: 'A', color: 3 }); for (let i = 1; i < (zwei === true ? 2 : zwei || 1); i++) m.addPlayer({ uid: 'b' + i, name: 'B' + i, color: 5 }); m.start(); return [m, ev, a]; };
  const fertig = m => { const war = m.phase + m.L.art; for (const p of m.helden()) if (p.ai < 0) m.cmd(p.id, 'ready', 1); for (let i = 0; i < 90 && m.phase + m.L.art === war; i++) m.tick(1 / 60); };
  const kampf = (k, cfg, zahl) => { const [m, ev, a] = neu({ kapitel: k, ...cfg }, zahl); if (m.phase === 'shop') fertig(m); soll(m.phase === 'szene' && m.L.art === 'vor', 'erst die Szene, nicht ' + m.phase); fertig(m); soll(m.phase === 'battle', 'dann die Schlacht'); while (!m.sim.live) m.tick(1 / 60); for (const p of m.players) { p.bot = null; } return [m, m.sim, ev, n => { for (let i = 0; i < n; i++) m.tick(1 / 60); }, a]; };
  // Aufstellung: zwei bis vier Helden, jede Figur einmal, alle trocken, auch auf dreihundert Hügeln
  for (const zahl of [2, 3, 4]) for (let k = 1; k <= KAPITEL_N; k++) for (let i = 0; i < 20; i++) {
    const [m] = neu({ kapitel: k }, zahl > 2 ? zahl : 1), K = KAPITEL[k], [reihe, n] = plaetze(K, zahl); if (k > 1) fertig(m); const s = m.sim, H = s.towers.filter(t => t.held); soll(H.length === zahl && H.every(t => t.alive && t.legs), zahl + ' Helden mit Beinen in ' + k); soll(s.terrain.spawns.length === n && s.W === worldWidth(n), 'Breite für ' + n);
    soll(s.towers.length === zahl + K.truppe.length && m.players.filter(p => p.fig).map(p => p.fig).join() === K.truppe.map(g => g.f).join(), 'Truppe ' + k); soll(new Set(m.players.map(p => p.color)).size === m.players.length, 'Farben doppelt'); soll(s.towers.every(t => (t.x < -100 ? !t.alive : t.y < s.water)), 'im Wasser');
    const da = [...reihe].filter(z => z !== '-').length; soll(s.towers.filter(t => t.alive).length === da && new Set(s.towers.filter(t => t.alive).map(t => Math.round(t.x))).size === da, 'Plätze ' + k); soll(m.narr === -1 && m.krone === -1 && s.floodAt > 9e4, 'Hüte und Flut haben hier nichts verloren'); const B = s.towers.find(t => t.team === 2), R = new Sim({ seed: 1, W: s.W, style: 'sanft', players: m.players, bank: m, hp: m.cfg.hp }).towers.find(t => t.id === B.id); soll(R.maxHp === B.maxHp, 'Leben'); (res.zaeh ||= {})[zahl + '/' + k] = B.maxHp;
  }
  // Aufbau: allein 20 Sekunden, mit Hilfe viel schneller, Geisterbomben sparen Zeit
  { const [m, s, ev, lauf] = kampf(1), [a, b] = s.towers.filter(t => t.held), g = s.towers.find(t => t.team === 2); g.hp = g.maxHp = 1e6; s.hurt(a, 1e5, g.id, 'kugel'); soll(!a.alive && a.bau > 19 && a.geist, 'liegt am Boden und spukt'); b.x = a.rx + 500; lauf(60); const v = a.bau; soll(!a.hilfe, 'Hilfe aus der Ferne'); s.hurt(g, 9, a.id, 'spuk'); lauf(1); soll(v - a.bau > 2.9 && v - a.bau < 3.2, 'Geisterbombe spart ' + (v - a.bau)); b.x = a.rx + 90; for (let i = 0; i < 90 && !a.hilfe; i++) lauf(1); lauf(20); const w = a.bau; lauf(60); soll(a.hilfe && Math.abs(w - a.bau - 2.5) < 0.1, 'Hilfe zählt ' + (w - a.bau)); lauf(600); soll(a.alive && !a.geist && !a.air && a.hp === Math.round(a.maxHp * 0.6) && ev.some(e => e[0] === 'auf' && e[1] === a.id), 'steht nicht wieder: ' + a.alive + ' ' + a.hp + '/' + a.maxHp); soll(m.L.fiel === 1 && !s.over, 'zählt nicht mit'); }
  // Doppelwumms: beide, kurz nacheinander, derselbe Schurke, danach Pause
  { const [m, s, ev, lauf] = kampf(1), [a, b] = s.towers.filter(t => t.held), [g, h] = s.towers.filter(t => t.team === 2), n = () => ev.filter(e => e[0] === 'wumms').length; for (const t of [g, h]) t.hp = t.maxHp = 1e5; const tr = (t, von) => { s.hurt(t, 10, von.id, 'kugel'); lauf(2); };
    tr(g, a); tr(g, a); soll(n() === 0, 'allein geht es nicht'); tr(h, b); soll(n() === 0, 'verschiedene Ziele'); const hp = g.hp; tr(g, b); soll(n() === 1 && hp - g.hp > 30, 'zu zweit: ' + n() + ' ' + (hp - g.hp)); tr(g, a); tr(g, b); soll(n() === 1, 'Pause'); lauf(9.2 * 60); tr(g, a); lauf(3 * 60); tr(g, b); soll(n() === 1, 'zu spät'); tr(g, a); soll(n() === 2 && m.L.wumms === 2, 'wieder bereit'); const f = b.hp; tr(b, a); soll(b.hp === f || n() === 2, 'nicht auf Helden'); }
  // Beide am Boden: verloren. Waffen kommen wieder, Geld bleibt, beim nächsten Mal hält man mehr aus und muss nicht noch einmal zuhören.
  { const [m, s, ev, lauf, a] = kampf(2), H = s.towers.filter(t => t.held), inv = JSON.stringify(m.L.vorrat.find(v => v[0] === a.id)[1]), geld = a.money; a.inv.drilling = 0; for (const t of H) s.hurt(t, 1e5, 9, 'kugel'); lauf(2); soll(s.over && s.siegteam === 2 && m.L.versuch === 1, 'verloren'); lauf(600); soll(m.phase === 'szene' && m.L.art === 'nieder', 'Szene nach der Niederlage: ' + m.phase); fertig(m); soll(m.phase === 'shop' && m._cfg().wieder === 1 && m._cfg().kapitel === 2 && a.money > geld && JSON.stringify(a.inv) === inv, 'Laden vor dem zweiten Versuch'); const alt = H[0].maxHp; fertig(m); soll(m.phase === 'battle' && m.sim.towers.find(t => t.held).maxHp > alt * 1.1, 'zweiter Versuch'); }
  // Ziele
  { const [m, s, ev, lauf] = kampf(1); for (const t of s.towers) if (t.team === 2) s.hurt(t, 1e5, 0, 'kugel'); lauf(1); soll(s.over && s.siegteam === 1 && m.L.sterne.join('') === '111', 'alle abgeräumt ' + m.L.sterne); lauf(900); if (m.phase === 'schuss') { m.timer = 0; lauf(1); } soll(m.phase === 'szene' && m.L.art === 'nach' && s.towers.every(t => t.alive && !t.air) && !s.shots.length, 'nach dem Sieg steht jeder wieder'); fertig(m); soll(m.phase === 'shop' && m.L.k === 2 && m._cfg().wieder === 0 && m.players.length === 2, 'weiter zu Kapitel 2'); }
  { const [m, s, , lauf] = kampf(2), a = s.towers.find(t => t.held); for (let i = 0; i < 4000 && !s.over; i++) { const h = s.huehner.find(q => q.st < 2); if (h) s._scheuche(h, 1, 1, a.id); lauf(4); for (const t of s.towers) t.hp = t.maxHp; } soll(s.over && s.siegteam === 1 && m.L.n >= jeHelden(KAPITEL[2].soll, 2), 'Hühner: ' + m.L.n); const g = s.towers.find(t => t.team === 2); soll(s.ziel.join() === '25,25', 'Stand ' + s.ziel); }
  { const [m, s, , lauf] = kampf(3), o = s.tower(m.L.oma); lauf(60 * 60); soll(!s.over, 'Tee zu früh'); lauf(16 * 60); soll(s.over && s.siegteam === 1 && s.winner === o.id, 'Tee fertig'); const [n, z, , l2] = kampf(3); z.hurt(z.tower(n.L.oma), 1e5, 3, 'kugel'); l2(1); soll(z.over && z.siegteam === 2 && n.L.ursache === 'oma', 'ohne Oma kein Tee'); }
  { const [m, s, , lauf] = kampf(3), g = s.towers.find(t => t.team === 2 && t.alive); s.hurt(g, 1e5, 0, 'kugel'); lauf(60 * 7); soll(!g.alive, 'zu früh zurück'); lauf(60 * 6); soll(g.alive && g.hp > g.maxHp * 0.5, 'Schurken kommen wieder'); }
  { const [m, s, ev, lauf] = kampf(4), a = s.towers.find(t => t.held); let ab = 0; for (let i = 0; i < 9000 && !s.over; i++) { lauf(1); for (const t of s.towers) t.hp = t.maxHp; if (s.ufo && s.ufo.st < 3) { soll(s.ufo.ziel < 0 || s.tower(s.ufo.ziel).held, 'UFO holt nur Helden'); s._ufoAu(999, a.id); ab++; } } soll(s.over && s.siegteam === 1 && ab === 3, 'UFOs: ' + ab); }
  { const [m, s, ev, lauf] = kampf(5), b = s.tower(m.L.boss), rest = s.towers.filter(t => t.team === 2 && t !== b); soll(b.gr === 1 && rest.every(t => !t.alive && t.x < 0), 'Baron allein und riesig'); s.pilz(b, 2); lauf(PILZ.dauer * 60 + 60); soll(b.gr === 1, 'nach dem Pilz wieder Riese'); b.hp = b.maxHp * 0.6; lauf(60 * 9); soll(rest.every(t => t.alive && t.x > 0 && !t.air) && ev.filter(e => e[0] === 'sag' && (e[2] === 'jawohl' || e[2] === 'auch')).map(e => e[2]).join() === 'jawohl,auch', 'Verstärkung'); b.hp = b.maxHp * 0.3; lauf(2); soll(s.regel === 'meteor' && m.roundEv[7] === 'meteor' && ev.some(e => e[0] === 'wetter'), 'Steinregen'); for (const t of s.towers) t.hp = t.maxHp; s.hurt(b, 1e6, 0, 'kugel'); lauf(1); soll(s.over && s.siegteam === 1, 'Baron um'); lauf(900); if (m.phase === 'schuss') { m.timer = 0; lauf(1); } soll(m.phase === 'szene' && b.alive && b.gr === 0, 'Baron steht wieder, aber klein'); fertig(m); const e = ev.findLast(q => q[0] === 'final'); soll(m.phase === 'final' && e[3] === 1 && e[5][5] >= 1 && e[1].length === 2, 'Abspann'); m.reset(); soll(m.phase === 'lobby' && !m.L && m.players.length === 2 && m.players.every(p => p.team === 1 && !p.fig), 'zurück in den Raum'); }
  for (let k = 1; k <= KAPITEL_N; k++) soll(res.zaeh['2/' + k] < res.zaeh['3/' + k] && res.zaeh['3/' + k] < res.zaeh['4/' + k], 'mehr Helden, zähere Schurken: ' + JSON.stringify(res.zaeh)); delete res.zaeh;
  // Zu viert: zwei beliebige lösen den Doppelwumms aus, verloren ist erst, wenn alle vier liegen, die Ziele wachsen mit
  { const [m, s, ev, lauf] = kampf(1, {}, 4), H = s.towers.filter(t => t.held), g = s.towers.find(t => t.team === 2), n = () => ev.filter(e => e[0] === 'wumms').length; for (const t of s.towers) if (t.team === 2) t.hp = t.maxHp = 1e5; s.hurt(g, 10, H[2].id, 'kugel'); lauf(2); s.hurt(g, 10, H[3].id, 'kugel'); lauf(2); soll(n() === 1, 'Dritter und Vierter: ' + n()); for (const h of H.slice(0, 3)) s.hurt(h, 1e5, g.id, 'kugel'); lauf(2); soll(!s.over, 'einer steht noch'); s.hurt(H[3], 1e5, g.id, 'kugel'); lauf(2); soll(s.over && s.siegteam === 2, 'alle vier liegen'); }
  for (const [k, l] of [[2, [25, 30, 35]], [4, [3, 4, 5]]]) l.forEach((v, i) => { const [m, s] = kampf(k, {}, i + 2); soll(s.ziel.join() === '0,' + v, 'Ziel ' + k + ' mit ' + (i + 2) + ': ' + s.ziel); soll(mitZahl(KAPITEL[k].auftrag, k, i + 2).includes(k === 2 ? v : ZAHLWORT[v]), 'Text'); });
  // Nachzügler: mitten im Gefecht schwebt der Dritte ein, in der Szene steht er gleich da, der Fünfte schaut zu
  { const [m, s, ev, lauf] = kampf(3, { multi: true }, 2); const p = m._springtEin('c', 'C', 'x', 2, 1); soll(p && p.team === 1 && p.inv.drilling > 0 && s.towers.length === 7 && !s.tower(p.id).alive, 'dritter Held'); lauf(60 * 6); const t = s.tower(p.id); soll(t.alive && t.held && t.legs && t.hp === t.maxHp && t.x > 0 && ev.some(e => e[0] === 'sag' && e[1] === p.id && e[2] === 'neu'), 'schwebt nicht ein: ' + t.alive + ' ' + t.x); for (const q of s.towers) if (q.held) q.hp = q.maxHp; s.hurt(t, 1e5, 9, 'kugel'); lauf(2); soll(t.bau > 0 && !s.over, 'wird aufgebaut wie die anderen'); const q = m._springtEin('d', 'D', 'y'); soll(q && !m._springtEin('e', 'E', 'z') && new Set(m.players.map(o => o.color)).size === 8 && new Set(m.players.map(o => o.id)).size === 8, 'der Vierte ja, der Fünfte nicht'); }
  { const [m] = neu({ multi: true }, 2); soll(m.phase === 'szene', 'Szene'); const p = m._springtEin('c', 'C', 'x', 2, 1), t = m.sim.tower(p.id); soll(t.alive && !t.air && Math.abs(t.y - m.sim.terrain.foot(t.x, 22)) < 1, 'steht nicht auf dem Hügel'); fertig(m); fertig(m); soll(m.phase === 'battle', 'zu dritt los'); }
  { const [m] = neu({ kapitel: 2, multi: true }, 2); m.players[0].money = 5000; soll(m.phase === 'shop' && m._springtEin('c', 'C', 'x').money === 5000, 'Taler wie die anderen'); fertig(m); soll(m.sim.towers.filter(t => t.held).length === 3, 'drei auf dem Hügel'); }
  // Der zweite Mensch übernimmt den Helfer, dritter und vierter ziehen mit; im Raum hin und her zwischen Schlacht und Abenteuer
  { const m = new Match({ geschichte: 1, multi: true, teams: 3 }, () => {}); m.addPlayer({ uid: 'a', name: 'A' }); m.fillBots(); soll(m.players.length === 2 && m.players[1].name === HELFER[0], 'Helfer'); const p = m._springtEin('b', 'B', 'x'); soll(p && p.ai === -1 && p.uid === 'b' && m.players.length === 2, 'übernimmt'); soll(m._springtEin('c', 'C', 'y') && m._springtEin('d', 'D', 'z') && !m._springtEin('e', 'E', 'w') && m.players.length === 4, 'bis zu vier'); m.removePlayer(m.players[3].id); m.removePlayer(m.players[2].id); m.setCfg({ geschichte: 0, teams: 0, cpu: 2 }); soll(m.players.length === 4 && m.players.every(q => q.team === 0), 'zurück zur Schlacht'); m.setCfg({ geschichte: 1, teams: 3 }); soll(m.players.length === 2 && m.players.every(q => q.team === 1), 'und wieder ins Abenteuer'); }
  // Ganze Geschichte mit Computerhelden, Niederlagen inklusive
  for (let i = 0; i < 6; i++) { const [m, ev] = neu({ level: i % 3 }, 2 + (i % 3)); let g = 0, zuletzt = ''; while (m.phase !== 'final' && g++ < 60 * 3600) { for (const p of m.helden()) { p.bot ||= new Bot(2); if (m.phase === 'shop' && !p.ready) Bot.shop(p, id => m._buy(p, id)); } if (m.phase !== 'battle') fertig(m); else m.tick(1 / 60); const z = m.phase + m.L?.k; if (z !== zuletzt) zuletzt = z; } soll(m.phase === 'final', 'hängt in ' + zuletzt + ' nach ' + (g / 60 | 0) + ' s'); const e = ev.findLast(q => q[0] === 'final'); soll(Object.keys(e[5]).length === KAPITEL_N, 'Kapitel im Abspann'); res.sterne.push(Object.values(e[5]).join('')); res.versuche += ev.filter(q => q[0] === 'szene' && q[1][0] === 'nieder').length; soll(ev.filter(q => q[0] === 'szene' && q[1][0] === 'vor').length === KAPITEL_N, 'jede Vorrede genau einmal'); } return res;
})()`);
console.log('ok  Abenteuer', JSON.stringify(buch));

// 12. Advanced: Riesenwelten überall gleich, Pakete verlustfrei, Ninja-Seil, Super-Banane und Freunde, ganze Partien mit Computern
const adv = run(`(() => {
  const soll = (b, t) => { if (!b) throw new Error('Advanced: ' + t); }, bau = [];
  // Welt: gleicher Samen, gleiche Welt; Startplätze trocken, im Freien und mit Platz zum Stehen; Kopien hängen nicht zusammen
  for (const st of WELTSTILE) for (const g of [1, 2, 3]) { const seed = 77 * g + st.length, W = WELTEN[g].W, t0 = performance.now(), T = Welt.generate(seed, W, 6, st); bau.push(performance.now() - t0); const a = T.checksum(); Welt.neu = null; const U = Welt.generate(seed, W, 6, st); soll(U.checksum() === a, 'Samen ' + st); T.carve(T.spawns[0], T.spawnY[0] + 40, 90); soll(U.checksum() === a && T.checksum() !== a, 'Kopie ' + st);
    U.spawns.forEach((x, i) => { const y = U.spawnY[i]; soll(y < WATER - 20 && !U.fest(x, y - 30) && !U.fest(x, y - 100) && Math.abs(U.boden(x, y - 40) - y) < 30, 'Startplatz ' + st + ' ' + x + ' ' + y); }); soll(U.spawns.length >= 6, 'zu wenig Plätze');
    let luft = 0; for (const s of U.s) { let v = -1e9; soll(s[s.length - 2] === GRUND && s[s.length - 3] < FLOOR, 'Boden fehlt'); soll(s.length === 3 || s[s.length - 3] - s[s.length - 5] > 180, 'Insel zu tief: ' + st); for (let k = 0; k < s.length; k += 3) { soll(s[k] < s[k + 1] && s[k] >= v, 'Schollen verdreht'); v = s[k + 1]; } if (s.length > 3) luft++; } soll(luft > U.n * 0.2 && luft < U.n * 0.75, 'Inseln: ' + st + ' ' + luft / U.n); soll(U.land.length >= W / 750, 'zu wenig Inseln');
    let halt = 0, orte = 0; for (let x = 150; x < W - 150; x += 90) for (const dir of [-1, 1]) { orte++; const s = U.s[Math.round(x / STEP)]; if (seilWahl(U, x, s[s.length - 3] - 70, dir, 90, true) !== null) halt++; } soll(halt > orte * 0.93, 'vom Boden aus zu wenig Halt: ' + st + ' ' + halt / orte);
    // von jeder Insel erreicht man die Nachbarinsel mit einem Wurf
    let weiter = 0; const kette = U.land.slice().sort((p, q) => p.x - q.x); for (const [a, b] of kette.map((l, i) => [l, kette[i + 1]]).filter(q => q[1])) { const d = Math.hypot(Math.max(0, b.x - b.a - a.x), a.y - b.y); if (d < SEIL.max) weiter++; } soll(weiter >= U.land.length * 0.8, 'Inseln zu weit auseinander: ' + st + ' ' + weiter + ' von ' + U.land.length); }
  // Krater packen und nachbauen
  { const T = Welt.generate(5, 5200, 4, 'zacken'), U = Welt.generate(5, 5200, 4, 'zacken'); for (let i = 0; i < 160; i++) { const x = 100 + (i * 397) % 5000, y = 100 + (i * 211) % 900; if (i % 9 === 0) T.apply(['m', x, 60, 80, y]); else T.apply(['c', x, y, 30 + (i % 7) * 20]); } const p = T.pack(2300); soll(p.every(q => q.length <= 2300), 'Stück zu lang'); for (const q of p) U.entpacke(q); soll(U.checksum() === T.checksum(), 'nachgebaut'); }
  // Seil: Decke in Reichweite suchen, anhängen, einholen, schwingen, loslassen
  const spiel = (cfg = {}) => { const ev = [], m = new Match({ cpu: 1, level: 0, rounds: 2, wirbel: 0, welt: 1, biome: 'wiese', ...cfg }, e => ev.push(e)); m.addPlayer({ uid: 'a', name: 'A' }); m.start(); while (!m.sim.live) m.tick(1 / 60); m.calm = 999; const s = m.sim, t = s.tower(m.players.find(p => p.uid === 'a').id); s.wind = 0; for (const o of s.towers) o.hp = o.maxHp = 9999; return { m, s, t, ev, lauf: n => { for (let i = 0; i < n * 60; i++) { t.hp = 9999; m.tick(1 / 60); } }, n: a => ev.filter(e => e[0] === a).length }; };
  let gehangen = 0, schnell = 0; for (let r = 0; r < 8; r++) { const { m, s, t, ev, lauf } = spiel({ welt: 1 + (r % 3) }), T = s.terrain; let ort = null; for (let i = 200; i < T.n - 200 && !ort; i += 11) { const q = T.s[i]; for (let k = 3; k < q.length; k += 3) if (q[k] - q[k - 2] > 230 && q[k] - q[k - 2] < 800 && q[k] < WATER - 80 && Math.abs(T.hang(i * STEP, q[k] - 4)) < 0.5) ort = [i * STEP, q[k]]; } if (!ort) continue;
    t.x = ort[0]; t.y = ort[1]; t.air = false; t.steam = 100; lauf(0.2); m.cmd(t.id, 'seil', 0, 2); soll(!t.seil && t.steam === 100, 'loslassen darf nicht werfen'); m.cmd(t.id, 'seil', 90, 1); soll(t.seil && t.seil.st === 0, 'Haken fliegt nicht'); lauf(0.7); if (!t.seil) continue; soll(t.seil.st === 1 && ev.some(e => e[0] === 'seil' && e[2] === 2), 'hängt nicht'); gehangen++; const L = t.seil.L; m.input(t.id, { ang: 90, pow: 50, move: 0, hoch: -1 }); lauf(0.35); soll(t.seil && (t.seil.L < L - 60 || t.seil.L < 170), 'holt nicht ein: ' + L + ' ' + t.seil?.L); let v = 0, drin = 0;
    for (let i = 0; i < 300 && t.seil; i++) { m.input(t.id, { ang: 90, pow: 50, move: Math.sign(t.vx) || 1, hoch: 0 }); lauf(1 / 60); if (!t.seil) break; const P = t.seil.p.at(-1), l = t.seil.L - t.seil.fix, d = Math.hypot(t.x - P[0], t.y - s._rumpf(t) - P[1]); soll(d < l + 45, 'Seil dehnt sich: ' + d + ' ' + l); drin = T.fest(t.x, t.y - s._rumpf(t)) ? drin + 1 : 0; soll(drin < 4, 'steckt im Berg'); v = Math.max(v, Math.abs(t.vx)); } if (v > 250) schnell++; if (t.seil) { m.cmd(t.id, 'seil', 0); soll(!t.seil && t.air, 'lässt nicht los'); } lauf(3); }
  soll(gehangen >= 6, 'zu selten gehangen: ' + gehangen);
  // Ein Mensch, der nur rechts hält, wirft und vorn loslässt: So muss man vorankommen, ohne am Boden zu schleifen
  const tempo = []; for (let r = 0; r < 9; r++) { const { m, s, t } = spiel({ welt: 2 }); for (const o of s.towers) if (o !== t) o.x = 60; t.x = 400; t.y = s.terrain.at(400); t.air = false; let f = 0, h = 0; for (; f < 1500 && t.x < s.W - 500; f++) { t.steam = Math.max(t.steam, 20); m.input(t.id, { ang: 45, pow: 50, move: 1, hoch: 0 }); if (!t.seil) { h = 0; if (f % 6 === 0 && (!t.air || t.vy > -20)) { const w = seilVoraus(s.terrain, t.x, t.y - 80, 1, s.water); if (w !== null) m.cmd(t.id, 'seil', w, 3); } } else if (t.seil.st === 1 && (++h > 300 || (t.x - t.seil.p.at(-1)[0] > 0.55 * (t.seil.L - t.seil.fix) && t.vx > 40))) m.cmd(t.id, 'seil', 0, 2); m.tick(1 / 60); } tempo.push(Math.round((t.x - 400) / (f / 60))); } tempo.sort((a, b) => a - b); soll(tempo[4] > 300 && tempo[0] > 60, 'kommt am Seil nicht voran: ' + tempo); soll(schnell >= gehangen / 2, 'schwingt nicht: ' + schnell + ' von ' + gehangen);
  { const { m, s, t, lauf, n } = spiel(); t.y -= 600; t.air = true; m.cmd(t.id, 'seil', 90, 0); lauf(0.8); soll(!t.seil || t.seil.st === 1, 'Haken fliegt ewig'); m.cmd(1 - t.id, 'zuend'); }
  // Super-Banane: platzt auf Zuruf in sechs, die knallen auf den nächsten; ohne Zuruf von allein
  const wurf = (id, ang = 60, pow = 40) => { const k = spiel(), { m, s, t } = k; m.player(t.id).inv[id] = 5; t.cool = 0; m.cmd(t.id, 'fire', id, ang, pow); soll(s.shots.some(q => q.k === id), id + ' fliegt nicht'); return k; };
  { const { m, s, t, lauf, n } = wurf('banane'); lauf(0.6); m.cmd(t.id, 'zuend'); lauf(1 / 60); soll(n('platz') >= 1 && s.shots.filter(q => q.k === 'banini' && q.o === t.id).length === 6, 'platzt nicht in sechs: ' + JSON.stringify(s.shots.map(q => [q.k, q.o, q.age]))); const b = n('boom'); lauf(0.6); m.cmd(t.id, 'zuend'); lauf(0.8); soll(n('boom') + n('splash') >= b + 5 && !s.shots.some(q => q.k === 'banini' && q.o === t.id), 'kleine knallen nicht'); }
  { const { s, lauf, n } = wurf('banane'); lauf(12); soll(n('platz') + n('splash') >= 1 && !s.shots.some(q => (q.k === 'banane' || q.k === 'banini') && q.age > 6), 'bleibt ewig liegen'); }
  { let laut = 0; for (let i = 0; i < 5; i++) { const { lauf, n } = wurf('schaf', 50, 30); lauf(11); laut += n('hopp') + n('maeh'); soll(n('boom') + n('splash') > 0, 'Schaf verschwindet'); } soll(laut > 3, 'Schaf hüpft nicht'); } { const { lauf, n } = wurf('schaf'); lauf(1); soll(n('boom') === 0, 'Schaf zu früh'); }
  { let sang = 0, nass = 0; for (let i = 0; i < 7; i++) { const { lauf, n } = wurf('granate', 75, 20); lauf(9); if (n('singt')) sang++; else if (n('splash')) nass++; } soll(sang >= 2 && sang + nass >= 6, 'singt nicht: ' + sang + ' von 7, im Wasser ' + nass); } { const { lauf, n, s } = wurf('dynamit'); lauf(2.5); soll(s.shots.length, 'Lunte zu kurz'); lauf(3); soll(n('boom') + n('splash') > 0, 'Dynamit'); }
  // Laden: neue Waffen nur hier, Beine nur sonst; Startpaket; Wechsel im Raum; Abenteuer bleibt klein
  { const a = spiel().m, b = new Match({ cpu: 1 }, () => {}); b.addPlayer({ uid: 'a', name: 'A' }); b.start(); for (const m of [a, b]) { m.phase = 'shop'; for (const p of m.players) p.money = 9999; } const pa = a.players[0], pb = b.players[0]; soll(pa.inv.banane >= 1 && !pb.inv.banane, 'Startpaket'); soll(a._buy(pa, 'banane') && !a._buy(pa, 'beine'), 'Laden groß'); soll(!b._buy(pb, 'banane') && !b._buy(pb, 'schaf'), 'Laden klein'); }
  { const m = new Match({ cpu: 1, multi: true, welt: 2 }, () => {}); m.addPlayer({ uid: 'a', name: 'A' }); m.fillBots(); soll(m._cfg().welt === 2, 'cfg'); m.setCfg({ welt: 0, geschichte: 0 }); soll(!m._cfg().welt, 'cfg zurück'); soll(new Match({ geschichte: 1, welt: 2 }, () => {}).cfg.welt === 0, 'Abenteuer bleibt klein'); }
  // Ganze Partien, dazu ein Spiegel, der nur Ereignisse sieht
  const dauer = [], tod = {}; for (const g of [1, 2, 3]) { let S = null; const m = new Match({ cpu: 4, level: g - 1, rounds: 2, wirbel: 1, welt: g }, e => { if (e[0] === 'round') S = Welt.generate(e[2], e[5], e[6], e[4]); else if (e[0] === 'op') S.apply(e.slice(1)); else if (e[0] === 'die') tod[e[3]] = (tod[e[3]] || 0) + 1; else if (e[0] === 'end') { dauer.push(Math.round(m.sim.t)); soll(S.checksum() === m.sim.terrain.checksum(), 'Spiegel weicht ab'); } }); m.start(); let n = 0; while (m.phase !== 'final' && n++ < 60 * 1500) { m.tick(1 / 60); if (n % 30 === 0 && m.sim) for (const t of m.sim.towers) soll(Number.isFinite(t.x + t.y + t.vx + t.vy + t.hp), 'NaN'); } soll(m.phase === 'final', 'hängt bei Größe ' + g); }
  soll(Math.max(...dauer) < 460, 'Die Flut beendet jede Runde: ' + dauer);
  return { bauzeit: Math.round(Math.max(...bau)), gehangen, schnell, tempo: tempo[4], dauer, tod };
})()`);
console.log('ok  Advanced', JSON.stringify(adv));
