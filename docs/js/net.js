'use strict';
/* Mehrspieler. Drei Wege, eine Schnittstelle:
   - im Claude-Artefakt über die Fähigkeit "room"
   - mit eigenem Server über WebSocket (server/worker.js oder server/local.mjs)
   - auf einer rein statischen Seite (GitHub Pages) direkt von Browser zu Browser (WebRTC);
     nur zum Finden nutzt PeerJS dabei einen öffentlichen Vermittlungsserver
   Jeder schickt nur seinen aktuellen Stand; was ankommen MUSS, bleibt so lange darin,
   bis es quittiert ist. Verlorene Pakete schaden deshalb nicht. */

const PROTO = 9;
const CODE_CHARS = 'BCDFGHJKLMNPRSTVWXZ';
const newCode = () => Array.from({ length: 4 }, () => CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]).join('');
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const bytes = o => new TextEncoder().encode(JSON.stringify(o)).length;

const inArtifact = () => typeof window.claude?.use === 'function';

class RoomLink {   // Claude-Artefakt
  /* Regeln der Plattform: höchstens 4 KiB, Schlüssel sind Bezeichner, höchstens 8 Ebenen tief.
     Darum liegen die Felder flach in der Anwesenheit, und Listen mit Kennungen sind Arrays. */
  static async open(code) {
    const room = await Promise.race([window.claude.use('room'), new Promise(r => setTimeout(() => r(null), 15000))]);
    if (!room) throw new Error('Mehrspieler geht hier nur, wenn du bei Claude angemeldet bist und Zugriff auf dieses Spiel hast.');
    let r; try { r = await room.join('dh-' + code.toLowerCase()); } catch (e) { throw new Error(e?.code === 'limit_reached' ? 'Der Raumdienst ist gerade voll. Versuch es gleich noch einmal.' : 'Der Raum lässt sich gerade nicht öffnen.'); }
    const L = new RoomLink(); L.r = r; L.kind = 'room'; L.limit = 3900; L.delay = 170; L.onState = L.onLeave = L.onDown = () => {};
    const dead = () => { if (!L.closed) L.onDown('Die Verbindung zum Raum ist weg.'); };
    L.off = r.onPeers(ch => {
      for (const p of [...ch.joined, ...ch.updated]) { if (p.sameTab) { L.id = p.peer; continue; } if (p.kind === 'viewer' && p.presence && p.presence.v) L.onState(p.peer, p.presence); }
      for (const p of ch.left) L.onLeave(p.peer);
    }, dead);
    return L;
  }
  send(o) { const p = JSON.parse(JSON.stringify(o)); for (const k of this.keys || []) if (!(k in p)) p[k] = null; this.keys = Object.keys(o); this.r.presence(p).catch(e => { if (e?.code === 'invalid_argument') console.error('Raum lehnt Paket ab', e.message); }); }
  close() { this.closed = true; try { this.off(); this.r.leave().catch(() => {}); } catch { /* schon zu */ } }
}

class SocketLink {  // eigener Server
  static open(code) {
    return new Promise((ok, no) => {
      const L = new SocketLink(); L.kind = 'ws'; L.limit = 60000; L.delay = 110; L.code = code; L.onState = L.onLeave = L.onDown = () => {}; L.tries = 0;
      L._dial(() => ok(L), () => no(new Error('Kein Spielserver erreichbar. Mehrspieler braucht den Server aus dem Ordner „server“.')));
    });
  }
  _dial(ok, no) {
    let ws; try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${this.code}`); } catch { no && no(); return; }
    this.ws = ws; let hello = false;
    ws.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } if (d.id) { this.id = d.id; hello = true; this.tries = 0; if (ok) { ok(); ok = null; } if (this.lastMsg) ws.send(this.lastMsg); } else if (d.f && d.d) this.onState(d.f, d.d); else if (d.l) this.onLeave(d.l); };
    ws.onclose = () => { if (this.closed) return; if (!hello && no) { no(); no = null; if (!this.tries) return; } if (++this.tries > 8) { this.onDown('Die Verbindung zum Server ist weg.'); return; } setTimeout(() => this._dial(ok), Math.min(4000, 300 * 2 ** this.tries)); };
  }
  send(o) { this.lastMsg = JSON.stringify(o); if (this.ws.readyState === 1 && this.ws.bufferedAmount < 200000) this.ws.send(this.lastMsg); }
  close() { this.closed = true; this.ws.close(); }
}
/* Browser zu Browser. Der Gastgeber meldet sich unter dem Raumcode an, die anderen rufen ihn an. */
class PeerLink {
  static async open(code, host) {
    if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/extern/peerjs.min.js'; s.onload = ok; s.onerror = () => no(new Error('Der Mehrspieler-Baustein fehlt. Lade die Seite neu.')); document.head.append(s); });
    const L = new PeerLink(); L.kind = 'peer'; L.limit = 15000; L.delay = 120; L.host = host; L.goal = 'donnerhuegel-' + code.toLowerCase(); L.conns = new Map(); L.onState = L.onLeave = L.onDown = () => {};
    await new Promise((ok, no) => {
      const o = { debug: 0, ...window.DH_PEER }, p = L.p = host ? new Peer(L.goal, o) : new Peer(o), t = setTimeout(() => { p.destroy(); no(new Error('Der Vermittlungsserver antwortet nicht. Versuch es gleich noch einmal.')); }, 12000);
      p.on('open', id => { clearTimeout(t); L.id = id; ok(); });
      p.on('error', e => {
        if (e.type === 'peer-unavailable') return;                       // Raum (noch) nicht da: _dial versucht es weiter
        if (L.id) return; clearTimeout(t); p.destroy(); no(Object.assign(new Error(e.type === 'browser-incompatible' ? 'Dieser Browser kann keine Direktverbindung aufbauen.' : 'Der Vermittlungsserver ist gerade nicht erreichbar.'), { taken: e.type === 'unavailable-id' }));
      });
      p.on('disconnected', () => { if (!L.closed && !p.destroyed) setTimeout(() => { if (!L.closed && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
      p.on('connection', c => L._wire(c));
    });
    if (!host) { L._dial(); L.timer = setInterval(() => L._dial(), 4000); }
    return L;
  }
  _dial() { if (this.closed || this.conns.size || this.p.disconnected) return; if (this.trying) this.trying.close(); this._wire(this.trying = this.p.connect(this.goal, { reliable: true, serialization: 'json' })); }
  _wire(c) {
    if (this.host && this.conns.size >= 11) { c.on('open', () => c.close()); return; }
    c.on('open', () => { this.conns.set(c.peer, c); if (this.trying === c) this.trying = null; if (this.lastMsg) c.send(this.lastMsg); });
    c.on('data', d => { if (d && typeof d === 'object' && this.conns.get(c.peer) === c) this.onState(c.peer, d); });
    const end = () => { if (this.conns.get(c.peer) !== c) return; this.conns.delete(c.peer); if (!this.closed) this.onLeave(c.peer); }; c.on('close', end); c.on('error', end);
  }
  send(o) { this.lastMsg = o; for (const c of this.conns.values()) if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) c.send(o); }
  close() { this.closed = true; clearInterval(this.timer); this.p.destroy(); }
}

/* Läuft hinter der Seite unser eigener Server? Sonst direkt verbinden. */
let _server = null;
const hasServer = () => (_server ??= /^http/.test(location.protocol) && !location.hostname.endsWith('.github.io') ? fetch('/ws/da', { cache: 'no-store' }).then(r => r.ok && r.json()).then(j => j?.donnerhuegel === 1 && j).catch(() => false) : Promise.resolve(false));
const openLink = async (code, host) => (inArtifact() ? RoomLink.open(code) : (await hasServer()) ? SocketLink.open(code) : PeerLink.open(code, host));

const F = { alive: 1, air: 2, jump: 4, legs: 8, scope: 16, chute: 32, walking: 64, frozen: 128 };

/* ---------------- Gastgeber ---------------- */
class HostNet {
  constructor(link, match) {
    this.link = link; this.m = match; this.peers = new Map(); this.log = []; this.seq = 0; this.t0 = performance.now(); this.acc = 0; this.syncFor = 0;
    link.onState = (p, g) => this._state(p, g); link.onLeave = p => this._leave(p);
  }
  now() { return Math.round(performance.now() - this.t0); }
  event(ev) {
    // Spielerliste und Vorrat gelten immer ganz: überholte Fassungen brauchen keinen Platz mehr
    if (ev[0] === 'roster' || ev[0] === 'inv') for (let i = this.log.length - 1; i >= 0; i--) { const o = this.log[i][2]; if (o[0] === 'round' || o[0] === 'phase' || o[0] === 'sync' || o[0] === 'end') break; if (o[0] === ev[0] && (ev[0] === 'roster' || o[1] === ev[1])) this.log[i][2] = ['']; }
    this.log.push([++this.seq, this.now(), ev]);
  }
  _sync() {
    const m = this.m; let teile = [];
    const s = { c: m._cfg(), r: m.rosterRows(), tp: m.punkte, p: m.phase, pe: m.cfg.multi ? Math.round(Math.max(0, Math.min(m.timer, 999)) * 1000) : 0, n: m.round };
    if (m.phase === 'battle' || m.phase === 'szene') { s.ro = m.roundEv; const h = m.sim.terrain.pack(), gross = Array.isArray(h); s.h = gross ? h.length : h; if (gross) teile = h; s.live = m.sim.live && !m.sim.over ? 1 : 0; s.x = m.sim.towers.filter(t => !t.alive).map(t => (gross ? [t.id, t.rx, t.ry] : [t.id, t.rx])); if (!m.L) s.fl = Math.round(Math.max(0, m.sim.floodAt - m.sim.t)); }
    if (m.phase === 'szene') s.sz = m._szeneDaten();
    if (m.phase === 'schuss') s.b = m.best;
    if (m.phase === 'final') { s.f = m.rang(); s.fp = m.preise(); s.ft = m.L ? 1 : m.siegteam(); if (m.L) s.fs = m.L.alle; }
    this.event(['sync', s]); for (const t of teile) this.event(['gel', t]);   // Riesenwelt: die Krater kommen stückweise hinterher
    // Vorräte getrennt hinterher: volle Lager plus Gelände passen nicht in ein Raum-Paket
    for (const P of this.peers.values()) { const p = P.ack === -1 && m.player(P.pid); if (p) this.event(['inv', p.id, p.money, { ...p.inv }, { ...p.equip }]); }
  }
  _state(peer, g) {
    if (!g || g.h || g.v !== PROTO || typeof g.u !== 'string') return; let P = this.peers.get(peer);
    if (!P) { P = { uid: g.u, pid: -1, ack: -1, cmd: 0, seen: 0, name: g.n }; this.peers.set(peer, P); }
    P.seen = performance.now(); if (Number.isFinite(g.z)) { const o = this.now() - g.z; if (P.up === undefined || o < P.up || Math.abs(o - P.up) > 1500) P.up = o; else P.up += (o - P.up) * 0.02; }   // Uhr des Mitspielers samt Hinweg, für die Vorausberechnung (vorlauf.js)
    if (P.gone) { P.gone = false; if (P.pid >= 0) this.m.setConn(P.pid, true); }
    if (P.pid < 0) this._seat(peer, P, g);
    if (g.k === -1) { if (P.ack !== -1 || !P.sync || performance.now() - P.sync > 2000) { P.ack = -1; P.sync = P.prog = performance.now(); P.from = this.seq + 1; this._sync(); } }
    else if (Number.isInteger(g.k)) { if (g.k !== P.ack) P.prog = performance.now(); P.ack = g.k; P.sync = 0; }
    if (P.pid < 0) return;
    if (this.m.phase === 'lobby') { const p = this.m.player(P.pid); if (p && (g.n !== P.wn || (g.c !== p.color && g.c !== P.wc) || p.design !== g.d)) { P.wc = g.c; P.wn = g.n; this.m.setProfile(P.pid, g.n, g.c, g.d); } }
    if (Array.isArray(g.i)) this.m.input(P.pid, { ang: g.i[0], pow: g.i[1], weapon: FIREABLE[g.i[2]], move: g.i[3], hoch: g.i[4] });
    if (Array.isArray(g.q)) for (const q of g.q) if (Array.isArray(q) && q[0] > P.cmd) { P.cmd = q[0]; if (CLIENT_CMDS.includes(q[1])) this.m.cmd(P.pid, ...q.slice(1, 6)); }
  }
  _seat(peer, P, g) {
    const m = this.m, old = m.players.find(p => p.uid === P.uid && p.uid);
    if (old) { P.pid = old.id; old.peer = peer; for (const [k, o] of this.peers) if (o !== P && o.pid === old.id) this.peers.delete(k); m.setConn(old.id, true); return; }
    if (g.w) return;                       // Leinwand: schaut nur zu
    if (m.cfg.geschichte) { const p = m._springtEin(P.uid, g.n, peer, g.c, g.d); if (!p) return; P.pid = p.id; if (m.phase === 'lobby') { if (DESIGNS[g.d]) p.design = g.d; m.fillBots(); } else { m._roster(); m._inv(p); m.spuke(p); } return; }   // vier Helden, mehr nicht
    if (m.phase === 'lobby' || m.phase === 'shop') { if (m.players.length >= 6) { const b = m.players.findLastIndex(p => p.ai >= 0); if (b < 0) return; m.players.splice(b, 1); } const p = m.addPlayer({ uid: P.uid, name: g.n, color: g.c, design: g.d, peer }); if (p) { P.pid = p.id; if (m.phase === 'shop') { p.money = Math.max(...m.players.map(q => q.money), 600); m._inv(p); } else m.fillBots(); } return; }
    if (m.phase === 'battle') {            // mitten in der Schlacht: Computerturm übernehmen
      const p = m.players.find(q => q.ai >= 0 && m.sim.tower(q.id)?.alive) || m.players.find(q => q.ai >= 0); if (!p) return;
      p.ai = -1; p.bot = null; p.uid = P.uid; p.peer = peer; p.name = m._free(String(g.n || 'Turm').slice(0, 14), p); P.pid = p.id; m._roster(); m._inv(p); m.spuke(p);
    }
  }
  _leave(peer) { const P = this.peers.get(peer); if (!P) return; this.peers.delete(peer); if (P.pid >= 0 && ![...this.peers.values()].some(o => o.pid === P.pid)) this.m.setConn(P.pid, false); }

  snapshot() {
    const s = this.m.sim; if ((this.m.phase !== 'battle' && this.m.phase !== 'szene') || !s) return null; const I = Math.round, fern = t => s.welt && t.alive && this.m.player(t.id)?.peer && this.m.player(t.id).ai < 0;
    return [I(s.wind * 10), I(s.water * 10), I(this.m.tempo * 100),
      s.towers.map(t => [t.id, I(t.x * 10), I(t.y * 10), I(t.ang * 10), I(t.pow), Math.ceil(t.hp), t.maxHp, I(t.shield), I(t.cool * 100), I(t.coolMax * 100), (t.alive && 1) | (t.air && 2) | (t.jump && 4) | (t.legs && 8) | (t.scope && 16) | (t.chute && 32) | (t.walking && 64) | (t.frozen > 0 && 128) | (t.geist && 256) | (t.gr === 1 && 512) | (t.gr === 2 && 1024) | (t.tanz > 0 && 2048) | (t.ufo && 4096) | (t.hilfe && 8192), I(t.steam), I(t.vx), I(t.bau * 10), ...(t.seil ? [[t.seil.st, ...(t.seil.st ? t.seil.p.flatMap(p => [I(p[0]), I(p[1])]) : [I(t.seil.x), I(t.seil.y)])]] : fern(t) ? [0] : []), ...(fern(t) ? [[I(t.vx * 10), I(t.vy * 10), I((t.seil?.L || 0) * 10), I(t.seil?.auf || 0), t.seil ? t.seil.p.reduce((n, p, i) => n | (p[2] > 0 ? 1 << i : 0), 0) : 0, I(t.seil?.vx || 0), I(t.seil?.vy || 0)]] : [])]),
      s.shots.map(q => [q.id, KINDS.indexOf(q.k), q.o, I(q.x), I(q.y), I(q.vx), I(q.vy)]), s.crates.map(k => [k.id, I(k.x), I(k.y), (k.air ? 1 : 0) | (k.art << 1)]),
      s.huehner.map(h => [h.id, I(h.x), I(h.y), h.st | (h.dir < 0 ? 4 : 0)]), s.ufo ? [I(s.ufo.x), I(s.ufo.y), s.ufo.st, s.ufo.ziel] : 0, s.ziel || 0];
  }
  tick(dt) {
    const now = performance.now(); for (const [, P] of this.peers) if (!P.gone && now - P.seen > 9000) { P.gone = true; if (P.pid >= 0) this.m.setConn(P.pid, false); }
    this.acc += dt; if (this.acc < (this.m.phase === 'battle' ? 0.058 : 0.16)) return; this.acc = 0; this.flush();
  }
  flush() {
    if (this.over) return;   // nach dem Abschied nichts mehr senden: im Raum zählt nur der letzte Stand, eine Pause würde ihn überschreiben
    // Ab der ältesten noch nicht quittierten Nummer senden. Wer hängt, während andere vorankommen,
    // fliegt aus dem Fenster und holt sich später selbst einen vollen Abgleich.
    const now = this.now(), t = performance.now(), need = P => (P.ack === -1 ? P.from : P.ack + 1), first = this.log[0]?.[0] ?? this.seq + 1;
    let act = [...this.peers.values()].filter(P => !P.gone && t - P.seen < 2500 && need(P) >= first); const top = Math.max(0, ...act.map(need));
    for (const P of act) if (need(P) > this.seq) P.prog = t;
    act = act.filter(P => need(P) === top || t - P.prog < 1500); const from = Math.min(this.seq + 1, ...act.map(need));
    while (this.log.length && this.log[0][0] < from && now - this.log[0][1] > 400) this.log.shift();
    if (this.log.length > 900) this.log.splice(0, this.log.length - 900);
    const a = [...this.peers].map(([k, P]) => (P.up === undefined ? [k, P.pid, P.cmd] : [k, P.pid, P.cmd, Math.round(P.up)]));
    const o = { v: PROTO, h: 1, t: now, n: this.seq, s: this.snapshot(), a, e: [] }, lim = this.link.limit; if (this.m.paused) o.z = 1; let size = bytes(o); const todo = this.log.filter(l => l[0] >= from);
    if (todo.some(l => l[2][0] === 'sync') && size > 1200 && lim < 5000 && o.s) { o.s[4] = o.s[4].filter(q => KINDS[q[1]] !== 'flamme').slice(0, 8); size = bytes(o); }
    if (size > lim * 0.7 && o.s) { o.s[4] = o.s[4].slice(0, 30); size = bytes(o); }
    const full = todo.find(l => l[2][0] === 'sync'); if (full && o.s && size + bytes(full) > lim) { o.s = null; size = bytes(o); }
    for (const l of todo) { const b = bytes(l) + 1; if (size + b > lim) break; o.e.push(l); size += b; }
    this.maxSize = Math.max(this.maxSize || 0, size); this.link.send(o);
  }
  close() { if (this.over) return; this.over = true; this.link.send({ v: PROTO, h: 1, bye: 1, t: this.now(), e: [] }); setTimeout(() => this.link.close(), 250); }
}
const CLIENT_CMDS = ['fire', 'use', 'buy', 'back', 'ready', 'say', 'team', 'seil', 'zuend'];

/* ---------------- Mitspieler ---------------- */
/* Seil aus dem Schnappschuss: [st, x, y, …]. Nur der fliegende Haken bewegt sich. */
const seilAus = (b, a, k) => { if (!b) return null; const p = []; for (let i = 1; i < b.length; i += 2) p.push([b[i], b[i + 1]]); if (!b[0] && a && !a[0]) p[0] = [lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; return b[0] ? { st: 1, p } : { st: 0, x: p[0][0], y: p[0][1], p: [] }; };
class ClientNet {
  constructor(link, me, onEvent) {
    this.link = link; this.me = me; this.onEvent = onEvent; this.host = null; this.ack = -1; this.queue = []; this.cmds = []; this.cseq = 0; this.snaps = []; this.off = null; this.pid = -1; this.input = null; this.acc = 0; this.heard = performance.now(); this.lastSent = ''; this.behind = 0; this.joinT = performance.now();
    link.onState = (p, g) => this._state(p, g); link.onLeave = p => { if (p === this.host) { this.host = null; this.lostT = performance.now(); } };
    this._send(true);
  }
  _state(peer, g) {
    if (!g || !g.h) return; if (g.v !== PROTO) { this.fail = 'Der Gastgeber spielt eine andere Version. Ladet beide die Seite neu.'; return; }
    if (g.bye) { this.bye = true; return; } const now = performance.now(); this.host = peer; this.lostT = 0; this.heard = now; this.silent = 0; this.hostPause = !!g.z;
    // Uhrabgleich: schnellstes Paket gewinnt, langsam nachgeben
    const o = g.t - now; if (this.off === null || o > this.off || Math.abs(o - this.off) > 1500) this.off = o; else this.off += (o - this.off) * 0.004;
    if (g.s) { const last = this.snaps.at(-1); if (!last || g.t > last.t) { this.snaps.push({ t: g.t, s: g.s }); if (this.snaps.length > 30) this.snaps.shift(); } }
    const mine = g.a && g.a.find(x => x[0] === this.link.id); if (mine) { this.pid = mine[1]; if (mine[3] !== undefined) this.up = mine[3]; this.cmds = this.cmds.filter(c => c[0] > mine[2]); }
    for (const [seq, t, ev] of g.e || []) {
      if (this.ack === -1) { if (ev[0] !== 'sync') continue; this.ack = seq; this.queue = [[t, ev]]; this.gel = ev[1].ro?.[10] ? ev[1].h : 0; this.behind = 0; this.urgent = true; continue; }
      if (seq <= this.ack) continue; if (seq !== this.ack + 1) break;
      this.ack = seq; this.behind = 0; if (ev[0] === 'gel' && !(this.gel-- > 0)) continue; if (ev[0] && ev[0] !== 'sync') this.queue.push([t, ev]);
    }
    // es gibt Neues, aber es kommt nicht an: voller Abgleich
    if (this.ack === -1 || g.n <= this.ack) this.behind = 0; else if (!this.behind) this.behind = now; else if (now - this.behind > 1800) { this.behind = 0; this.ack = -1; this.queue = []; this.urgent = true; }
    if (document.hidden && now - (this.hidT || 0) > 700) { this.hidT = now; this._send(); }   // im Hintergrund weiter quittieren
  }
  _eilig() { if (this.acc > 0.02) { this.acc = 0; this.urgent = false; this._send(); } else this.urgent = true; }   // Lenken und Seil sofort schicken, nicht erst im nächsten Takt
  cmd(...a) { this.cmds.push([++this.cseq, ...a]); this._eilig(); }
  setInput(i) { const v = this.input; this.input = i; if (v && (i.move !== v.move || (i.hoch || 0) !== (v.hoch || 0))) this._eilig(); }
  _send(force) {
    const i = this.input, o = { v: PROTO, u: this.me.uid, n: this.me.name, c: this.me.color, d: this.me.design, k: this.ack }; if (this.me.watch) o.w = 1;
    if (i) o.i = [Math.round(i.ang * 10) / 10, Math.round(i.pow * 10) / 10, FIREABLE.indexOf(i.weapon), i.move, i.hoch || 0]; if (this.cmds.length) o.q = this.cmds.slice(0, 20);
    const s = JSON.stringify(o); if (force || s !== this.lastSent || this.idle > 1.2) { this.lastSent = s; this.idle = 0; o.z = Math.round(performance.now()); this.link.send(o); }
  }
  tick(dt) {
    // Funkstille in eigener Spielzeit messen: wer selbst im Hintergrund war, soll nicht sofort rausfliegen
    this.silent = (this.silent || 0) + Math.min(dt, 0.1); this.idle = (this.idle || 0) + dt; this.acc += dt; if (this.acc > 0.062 || (this.urgent && this.acc > 0.02)) { this.acc = 0; this.urgent = false; this._send(); }
    const rt = this.renderTime(); while (this.queue.length && this.queue[0][0] <= rt) this.onEvent(this.queue.shift()[1]);
  }
  renderTime() { return this.off === null ? -1 : performance.now() + this.off - this.link.delay; }
  status() { const now = performance.now(); if (this.fail) return this.fail; if (this.bye) return 'Der Gastgeber hat den Raum geschlossen.'; if (!this.host && this.off === null && now - this.joinT > 9000) return 'Unter diesem Code wartet gerade niemand. Stimmt er?'; if ((this.lostT && now - this.lostT > 12000) || (this.off !== null && this.silent > (this.hostPause ? 90 : 15))) return 'Der Gastgeber ist weg.'; return ''; }
  lagging() { return this.off !== null && performance.now() - this.heard > 1800; }

  /* Zustand zum Zeitpunkt rt aus zwei Schnappschüssen */
  state() {
    const rt = this.renderTime(), S = this.snaps; if (!S.length) return null; while (S.length > 2 && S[1].t <= rt) S.shift();
    const a = S[0], b = S[1] || a, u = b === a ? 0 : clamp((rt - a.t) / (b.t - a.t), 0, 1.25), A = a.s, B = b.s, over = clamp((rt - b.t) / 1000, 0, 0.15);
    const towers = B[3].map(r => { const p = A[3].find(q => q[0] === r[0]) || r, far = Math.abs(p[1] - r[1]) > 900, k = far ? 1 : Math.min(u, 1), f = r[10]; return { id: r[0], x: lerp(p[1], r[1], k) / 10, y: lerp(p[2], r[2], k) / 10, ang: lerp(p[3], r[3], k) / 10, pow: lerp(p[4], r[4], k), hp: u < 0.99 && r[5] < p[5] ? p[5] : r[5], maxHp: r[6], shield: r[7], cool: Math.max(0, lerp(p[8] < r[8] - 5 ? r[8] : p[8], r[8], k) / 100), coolMax: r[9] / 100 || 1, alive: u < 0.99 ? !!(p[10] & 1) : !!(f & 1), geist: !!(f & 256), air: !!(f & 2), jump: !!(f & 4), legs: !!(f & 8), scope: !!(f & 16), chute: !!(f & 32), walking: !!(f & 64), frozen: f & 128 ? 1 : 0, gr: f & 512 ? 1 : f & 1024 ? 2 : 0, tanz: f & 2048 ? 1 : 0, ufo: !!(f & 4096), hilfe: !!(f & 8192), steam: r[11], vx: r[12], bau: r[13] / 10, seil: seilAus(r[14], p[14], k) }; });
    const shots = [], later = new Map(B[4].map(r => [r[0], r]));
    for (const r of A[4]) { const n = later.get(r[0]); if (n) { shots.push({ id: r[0], k: KINDS[r[1]], o: r[2], x: lerp(r[3], n[3], u), y: lerp(r[4], n[4], u), vx: n[5], vy: n[6] }); later.delete(r[0]); } else { const d = Math.max(0, rt - a.t) / 1000; if (d < 0.06) shots.push({ id: r[0], k: KINDS[r[1]], o: r[2], x: r[3] + r[5] * d, y: r[4] + r[6] * d, vx: r[5], vy: r[6] }); } }
    if (b !== a) for (const r of later.values()) if (u > 0.5) { const d = (rt - b.t) / 1000; shots.push({ id: r[0], k: KINDS[r[1]], o: r[2], x: r[3] + r[5] * d, y: r[4] + r[6] * d, vx: r[5], vy: r[6] }); }
    void over; const crates = B[5].map(r => { const p = A[5].find(q => q[0] === r[0]) || r; return { id: r[0], x: lerp(p[1], r[1], u), y: lerp(p[2], r[2], u), air: !!(r[3] & 1), art: r[3] >> 1 }; });
    const huehner = B[6].map(r => { const p = A[6].find(q => q[0] === r[0]) || r; return { id: r[0], x: lerp(p[1], r[1], u), y: lerp(p[2], r[2], u), st: r[3] & 3, dir: r[3] & 4 ? -1 : 1 }; });
    const V = B[7], v0 = A[7] || V, ufo = V ? { x: lerp(v0[0], V[0], u), y: lerp(v0[1], V[1], u), st: V[2], ziel: V[3] } : null;
    return { towers, shots, crates, huehner, ufo, ziel: B[8] || null, wind: lerp(A[0], B[0], u) / 10, water: lerp(A[1], B[1], u) / 10, ts: B[2] / 100, phase: 'battle' };
  }
  close() { this.link.close(); }
}
