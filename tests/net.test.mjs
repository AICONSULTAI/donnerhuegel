/* Netz im Härtetest: virtuelle Uhr, Verluste, Verzögerung, späte Beitritte, Funklöcher.
   Geprüft wird, dass am Ende alle dasselbe Gelände haben und kein Paket die Grenze sprengt. */
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const dir = new URL('../docs/js/', import.meta.url); let clock = 1000;
const ctx = vm.createContext({ console, TextEncoder, performance: { now: () => clock }, document: { hidden: false }, window: {}, location: { protocol: 'file:', hostname: '' }, setTimeout: () => 0, structuredClone, btoa, atob });
vm.runInContext(['util', 'items', 'terrain', 'sim', 'wirbel', 'ai', 'match', 'net'].map(f => fs.readFileSync(new URL(f + '.js', dir), 'utf8').replace("'use strict';", '')).join('\n') + '\nObject.assign(globalThis,{Match,Model,Terrain,HostNet,ClientNet,bytes,ITEM_IDS,FIREABLE});', ctx);
const { Match, Model, Terrain, HostNet, ClientNet, ITEM_IDS, FIREABLE } = ctx;

function run({ limit, loss, humans, rounds, seconds, teams = 0 }) {
  const gesehen = {}; let partien = 0;
  const nodes = new Map(), wire = []; let biggest = 0, resyncs = 0;
  const depth = v => (v && typeof v === 'object' ? 1 + Math.max(0, ...Object.values(v).map(depth)) : 0);
  const link = id => { const L = { id, limit, delay: 150, onState() {}, onLeave() {}, close() {}, send(o) { const s = JSON.stringify(o), n = Buffer.byteLength(s); biggest = Math.max(biggest, n); assert.ok(n <= limit + 40, `Paket ${n} > ${limit}`); if (limit < 5000) assert.ok(depth(JSON.parse(s)) <= 8, 'zu tief geschachtelt'); for (const k of nodes.keys()) if (k !== id && Math.random() > loss && !nodes.get(k).off && !L.off) wire.push([clock + 20 + Math.random() * 90, k, id, s]); } }; nodes.set(id, L); return L; };
  const m = new Match({ cpu: 6 - humans, level: 2, rounds, hp: 100, multi: true, teams, wirbel: 2 }, ev => { if (ev[0] === 'final') partien++; net.event(ev); }); const net = new HostNet(link('gastgeberkennung'), m); m.addPlayer({ uid: 'host0000', name: 'Gastgeber', color: 0, design: 0 }); m.fillBots();
  const cs = Array.from({ length: humans - 1 }, (_, i) => ({ at: i < 2 ? 0.2 : 6 + i * 7, i })); let started = false, checks = 0, hostT = null, same = 0;
  const apply = (c, ev) => { c.model.apply(ev); if (ev[0] === 'round') c.T = Terrain.generate(ev[2], ev[5], ev[6], ev[4]); else if (ev[0] === 'op') c.T.apply(ev.slice(1)); else if (ev[0] === 'sync') { c.syncs = (c.syncs || 0) + 1; if (ev[1].ro) { const r = ev[1].ro, p = Terrain.unpack(r[5], ev[1].h); c.T = Terrain.generate(r[2], r[5], r[6], r[4]); c.T.h.set ? c.T.h.set(p.h) : p.h.forEach((v, k) => { c.T.h[k] = v; }); } } };
  for (let f = 0; f < seconds * 60; f++) {
    clock += 1000 / 60; const t = f / 60;
    for (let i = wire.length - 1; i >= 0; i--) if (wire[i][0] <= clock) { const [, to, from, s] = wire.splice(i, 1)[0]; if (!nodes.get(to).off) nodes.get(to).onState(from, JSON.parse(s)); }
    for (const c of cs) { if (!c.net && t >= c.at) { c.model = new Model(); c.uid = 'uid0000' + c.i; c.model.uid = c.uid; c.net = new ClientNet(link('teilnehmerkennung' + c.i), { uid: c.uid, name: 'Spielerin Nr ' + c.i, color: c.i + 1, design: 1 }, ev => apply(c, ev)); } if (!c.net) continue; if (c.i === 0) { const off = t % 40 > 25 && t % 40 < 32; if (off !== !!c.net.link.off) { c.net.link.off = off; } } c.net.tick(1 / 60); const S = c.net.state(); if (S?.towers) { const G = (k, a) => { if (a) gesehen[k] = (gesehen[k] || 0) + 1; }; G('huehner', S.huehner.length); G('fliegt', S.huehner.some(h => h.st === 2)); G('ufo', S.ufo); G('gross', S.towers.some(t => t.gr)); G('pilz', S.crates.some(k => k.art)); G('meteor', S.shots.some(s => s.k === 'meteor')); for (const q of [...S.huehner, ...(S.ufo ? [S.ufo] : [])]) assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y)); }
      const me = c.model.me; if (me && f % 20 === c.i) { if (c.model.phase === 'battle') { const i = { ang: 40 + Math.random() * 100, pow: 40 + Math.random() * 50, weapon: FIREABLE[(Math.random() * FIREABLE.length) | 0], move: 0 }; c.net.setInput(i); c.net.cmd('fire', i.weapon, i.ang, i.pow); } else if (c.model.phase === 'shop' && Math.random() < 0.7) c.net.cmd('buy', ITEM_IDS[(Math.random() * ITEM_IDS.length) | 0]); else c.net.cmd('ready', 1); } }
    if (!started && t > 1.5) { started = true; m.start(); } if (m.phase === 'shop') m.cmd(0, 'ready', 1); if (m.phase === 'final') { m.reset(); m.start(); }
    // Verrücktes nicht dem Zufall überlassen: alle acht Sekunden ein Riese, ein Pilz am Fallschirm, ein aufgescheuchtes Huhn und das UFO
    if (started && f % 480 === 0 && m.phase === 'battle' && m.sim.live && !m.sim.over) { const s = m.sim, a = s.towers.filter(q => q.alive); s.pilz(a[f % a.length], 1 + ((f / 480) % 2)); s.crates.push({ id: s.nid++, x: 300 + (f % 700), y: 40, air: true, art: 1 + ((f / 480) % 2) }); s._huhn(400, 100); s._scheuche(s.huehner[0], 1, 1, a[0].id); if (!s.ufo) s.ufoT = 0; }
    // alle 9 s kurz anhalten und vergleichen
    if (started && t % 9 > 7) m.paused = true; else m.paused = false; m.tick(1 / 60); net.tick(1 / 60);
    if (started && t % 9 > 8.9 && m.phase === 'battle' && !hostT) { hostT = m.sim.terrain.checksum(); for (const c of cs) if (c.net && c.T && !c.net.link.off && c.net.ack !== -1 && t - c.at > 6 && !(c.i === 0 && t % 40 > 24 && t % 40 < 38)) { checks++; if (c.T.checksum() === hostT) same++; else console.log('  Abweichung', c.i, 't', t.toFixed(1), 'ack', c.net.ack, 'seq', net.seq); } } else if (t % 9 < 1) hostT = null;
  }
  for (const c of cs) resyncs += (c.syncs || 0) - 1; assert.ok(cs.every(c => c.model?.me), 'nicht alle sitzen im Turm'); assert.ok(checks > 5); assert.equal(same, checks, 'Gelände weicht ab'); for (const k of ['huehner', 'fliegt', 'ufo', 'gross', 'pilz']) assert.ok(gesehen[k] > 0, k + ' kommt nicht an'); for (const c of cs) { assert.equal(c.model.regel, m.roundEv?.[7] ?? c.model.regel, 'Sonderregel'); assert.ok(!teams || c.model.players.every(p => p.team === m.player(p.id)?.team), 'Teams'); assert.deepEqual([...c.model.punkte], [...m.punkte], 'Punktestand'); } return { größtesPaket: biggest, Grenze: limit, Vergleiche: checks, Nachgleiche: resyncs };
}
for (const [n, o] of [['Claude-Raum, 5 % Verlust', { limit: 3900, loss: 0.05, humans: 6, rounds: 3, seconds: 200, teams: 1 }], ['WLAN', { limit: 60000, loss: 0, humans: 4, rounds: 3, seconds: 160, teams: 2 }], ['schlechter Empfang, 25 % Verlust', { limit: 3900, loss: 0.25, humans: 5, rounds: 5, seconds: 160 }]]) console.log('ok ', n, JSON.stringify(run(o)));

/* Beim Schließen feuert der Browser in derselben Millisekunde erst „Seite geht zu“ und dann „unsichtbar“.
   Der Abschied muss das letzte Paket bleiben, sonst halten die anderen den Gastgeber 90 s lang für pausiert. */
{
  const sent = [], m = new Match({ cpu: 1, rounds: 3, multi: true }, ev => net.event(ev)), net = new HostNet({ id: 'gastgeber', limit: 3900, delay: 150, send: o => sent.push(o), close() {} }, m);
  m.addPlayer({ uid: 'host0000', name: 'Gastgeber', color: 0, design: 0 }); m.fillBots(); m.start(); for (let i = 0; i < 60; i++) { clock += 16; m.tick(1 / 60); net.tick(1 / 60); }
  assert.ok(sent.length > 3 && !sent.at(-1).bye); net.close(); m.paused = true; net.flush(); for (let i = 0; i < 60; i++) { clock += 16; net.tick(1 / 60); } net.close();
  assert.equal(sent.filter(o => o.bye).length, 1); assert.equal(sent.at(-1).bye, 1, 'nach dem Abschied kam noch ein Paket'); console.log('ok  Abschied bleibt das letzte Paket');
}
