// Lädt die Spiel-Skripte ohne Browser und spielt ganze Partien durch: node tests/sim.test.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../docs/js/', import.meta.url));
const ctx = vm.createContext({ console, performance, btoa, atob, Math, setTimeout });
const load = f => vm.runInContext(fs.readFileSync(dir + f, 'utf8'), ctx, { filename: f });
['util', 'items', 'terrain', 'sim', 'wirbel', 'ai', 'match'].forEach(f => load(f + '.js'));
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
