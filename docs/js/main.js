'use strict';
/* Hält alles zusammen: Quelle (Gastgeber oder Mitspieler) → Ereignisse → Model, View, UI. */

class HostSource {
  constructor(match) { this.match = match; this.q = []; this.speed = 1; match.onEvent = ev => { this.q.push(ev); this.net && this.net.event(ev); }; }
  attach(link) { this.net = new HostNet(link, this.match); }
  update(dt) { for (let i = 0; i < this.speed; i++) this.match.tick(dt); this.net && this.net.tick(dt); }
  take() { const q = this.q; this.q = []; return q; }
  /* Gerechnet wird 60-mal je Sekunde, gezeichnet so oft, wie der Bildschirm kann: dazwischen wird gemittelt, sonst ruckelt es auf 90 und 120 Hz */
  state() { const s = this.match.sim, k = clamp(this.match.acc / TICK, 0, 1), sanft = o => (o.px === undefined || Math.abs(o.x - o.px) + Math.abs(o.y - o.py) > 80 ? o : { ...o, x: lerp(o.px, o.x, k), y: lerp(o.py, o.y, k) }); return s && { towers: s.towers.map(sanft), shots: s.shots.map(sanft), crates: s.crates, huehner: s.huehner, ufo: s.ufo, ziel: s.ziel, wind: s.wind, water: s.water, ts: this.match.paused ? 0 : this.match.tempo * this.speed, phase: this.match.phase }; }
  input(pid, i) { this.match.input(pid, i); }
  cmd(pid, ...a) { this.match.cmd(pid, ...a); }
  close() { this.net && this.net.close(); }
}
class ClientSource {
  constructor(link, me) { this.q = []; this.net = new ClientNet(link, me, ev => this.q.push(ev)); this.vorlauf = new Vorlauf(); }
  update(dt) { this.net.tick(dt); }
  take() { const q = this.q; this.q = []; return q; }
  state() { return this.net.state(); }
  input(pid, i) { this.vorlauf.eingabe(performance.now(), i.move, i.hoch || 0); this.net.setInput(i); }
  cmd(pid, ...a) { if (a[0] === 'seil') this.vorlauf.seil(performance.now(), a[1], a[2]); this.net.cmd(...a); }
  close() { this.net.close(); }
}

/* Feuer halten lädt die Kraft. Die Reichweite wächst dabei gleichmäßig: doppelt so lang halten, doppelt so weit. */
const LADEZEIT = [3.2, 2.3, 1.6];   // Sekunden bis voll: langsam, normal, schnell
const kraft = c => 100 * Math.sqrt(clamp(c, 0.0064, 1)), ladung = pow => clamp((pow / 100) ** 2, 0, 1);

const HUMAN_NAMES = ['Burgfried', 'Pulverfass', 'Zündschnur', 'Kanonenfutter', 'Rumpelstein', 'Donnerkeil', 'Böllerbert', 'Schießgunde'];

class App {
  constructor() {
    this.audio = new Sound(); this.view = new View($('#buehne'), this.audio); this.model = new Model(); this.film = new Film();
    this.me = { name: pick(HUMAN_NAMES), color: (Math.random() * COLORS.length) | 0, design: (Math.random() * DESIGNS.length) | 0, ...Store.get('ich', {}) };
    this.opts = { cpu: 3, level: 0, hp: LEBEN0, rounds: 5, biome: 'zufall', teams: 0, wirbel: 1, ...Store.get('opts', {}) }; this.opts.raum = { cpu: 1, level: 1, hp: LEBEN0, rounds: 5, biome: 'zufall', teams: 0, wirbel: 1, ...this.opts.raum }; this.opts.buch = { k: 1, level: 1, ...this.opts.buch }; this.opts.welt = { welt: 2, cpu: 4, level: 1, hp: LEBEN0, rounds: 3, biome: 'zufall', teams: 0, wirbel: 0, ...this.opts.welt };
    this.me.uid = this._uid(); this.uids = [this.me.uid]; this.seats = []; this.dead = new Set(); this.keys = new Set(); this.zielT = 0; this.wahl = { tempo: 1, links: false, vib: true, ...Store.get('wahl', {}) }; this.watch = false; this.code = ''; this.shareUrl = ''; this.shareHint = '';
    this.ui = new UI(this); this.view.onHurt = n => this.buzz(clamp(n * 3, 20, 120));
    this._input(); this.demo(); this.ui.show('titel');
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    document.addEventListener('visibilitychange', () => this._hidden());
    addEventListener('pagehide', () => this.src?.close());
    addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
    if (inArtifact()) window.claude.use('room').catch(() => {});   // schon einmal verbinden, das kann dauern
    addEventListener('hashchange', () => this._hash()); this._hash();
    this.last = performance.now(); const loop = t => { requestAnimationFrame(loop); this.frame(t); }; requestAnimationFrame(loop);
  }

  /* Jeder Tab ist ein eigener Spieler, nach dem Neuladen aber wieder derselbe. */
  _uid() {
    const fresh = () => Array.from({ length: 8 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[(Math.random() * 32) | 0]).join(''); let id = '';
    try { id = sessionStorage.getItem('dh.uid') || ''; } catch { /* gesperrt */ }
    if (!id) { const old = Store.get('lebt', null); id = old && Date.now() - old.t > 4000 ? old.id : fresh(); }
    try { sessionStorage.setItem('dh.uid', id); } catch { /* gesperrt */ }
    const beat = () => Store.set('lebt', { id, t: Date.now() }); beat(); setInterval(beat, 1500); return id;
  }
  saveMe() {
    const { name, color, design } = this.me; Store.set('ich', { name, color, design });
    if (this.isHost && this.multi && !this.watch) { const p = this.model.players.find(q => q.uid === this.me.uid); if (p) this.src.match.setProfile(p.id, name, color, design); }
  }
  buzz(ms) { try { navigator.vibrate && TOUCH && this.wahl.vib && navigator.vibrate(ms); } catch { /* egal */ } }
  resize() { this.view.resize(); this.ui.resize(); }
  fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); }
  awake() { try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* egal */ } }

  /* ----------------------------------------------- Spiel beginnen --- */
  demo() { const m = new Match({ cpu: 4, level: 1, attract: true, biome: pick(['wiese', 'abend', 'duene', 'frost']) }); this.bg = new HostSource(m); m.start(); }
  _begin(src, multi, isHost, uids) {
    this.src?.close(); this.src = src; this.multi = multi; this.isHost = isHost; this.uids = uids; this.model = new Model(); this.film = new Film(); this.view.regie = null; this.seats = []; this.dead.clear(); this.phase = ''; this.audio.unlock();
    if (TOUCH && !inArtifact() && !document.fullscreenElement) this.fullscreen(); this.awake();
  }
  startSolo() {
    Store.del('save'); const m = new Match({ ...this.opts, raum: undefined, welt: 0 }), src = new HostSource(m); if (this.ui.tipStep < 2) m.calm = 14; this._begin(src, false, true, [this.me.uid]); m.addPlayer(this.me); m.start();
  }
  startDuo() {
    Store.del('save'); const o = this.opts, m = new Match({ ...o, raum: undefined, welt: 0, duo: true, cpu: Math.min(o.cpu, 4) }), src = new HostSource(m), b = this.me.uid + 'b'; this._begin(src, false, true, [this.me.uid, b]);
    m.addPlayer({ ...this.me }); m.addPlayer({ uid: b, name: 'Gegenüber', design: (this.me.design + 2) % DESIGNS.length }); m.start();
  }
  /* Advanced: Riesenwelt mit Seil. Allein gegen Computer oder über openRoom('welt') mit anderen. */
  startWelt() { Store.del('save'); const m = new Match({ ...this.opts.welt }), src = new HostSource(m); if (!Store.get('seiltipps', 0)) m.calm = 20; this._begin(src, false, true, [this.me.uid]); m.addPlayer(this.me); m.start(); }
  /* Das Abenteuer: allein mit Computerhelfer, zu zweit an einer Tastatur oder im Raum mit bis zu vier Helden */
  _buchCfg(multi) { const b = this.opts.buch; return { geschichte: 1, kapitel: b.k, level: b.level, teams: 3, wirbel: 0, cpu: 0, hp: LEBEN0, rounds: KAPITEL_N, multi }; }
  startStory(duo) {
    const m = new Match(this._buchCfg(false)), src = new HostSource(m), b = this.me.uid + 'b'; this._begin(src, false, true, duo ? [this.me.uid, b] : [this.me.uid]); m.addPlayer({ ...this.me }); if (duo) m.addPlayer({ uid: b, name: HELFER[0], design: (this.me.design + 2) % DESIGNS.length }); m.start();
  }
  setBuch(k, v) { this.opts.buch[k] = v; Store.set('opts', this.opts); if (this.multi && this.isHost && this.phase === 'lobby') this.src.match.setCfg({ [k === 'k' ? 'kapitel' : k]: v }); }
  /* im Raum wechseln: 0 Schlacht, 1 Abenteuer, 2 Advanced */
  setModus(art) { const on = art === 1; const m = this.src.match, n = m.players.filter(p => p.ai < 0).length; if (on && n > HELDEN) { this.ui.toast(n === HELDEN + 1 && !this.watch ? 'Das Abenteuer ist für höchstens vier. Stell dieses Gerät auf „zeigt nur das Bild“, dann spielen die anderen.' : 'Das Abenteuer ist für höchstens vier. Im Raum sind schon mehr.', 6000); return; } m.setCfg(on ? { ...this._buchCfg(true), welt: 0 } : { welt: 0, ...(art ? this.opts.welt : this.opts.raum), geschichte: 0 }); }
  resume() {
    const s = Store.get('save', null); if (!s) return; const uids = [this.me.uid, this.me.uid + 'b']; let i = 0; for (const p of s.players) if (p.ai < 0) p.uid = uids[i++];
    const m = Match.load(s), src = new HostSource(m); this._begin(src, false, true, uids.slice(0, i)); src.fresh = true; this.view.handle(['roster', m.rosterRows()]); m.resumeShop();
  }
  again() { if (this.multi) this.src.match.reset(); else if (this.model.cfg.geschichte) { this.home(); this.ui.buch(); } else if (this.uids.length > 1) this.startDuo(); else if (this.model.cfg.welt) this.startWelt(); else this.startSolo(); }
  pause(on) { if (this.src?.match && !this.multi) this.src.match.paused = on; }
  _hidden() {
    const h = document.hidden; if (this.src?.match) { if (h) { this.src.match.paused = true; this.src.net?.flush(); } else { this.src.match.paused = !this.multi && this.ui.blocked; this.src.net?.flush(); } }
    if (!h) { this.last = performance.now(); if (this.phase === 'battle') this.awake(); } this.letGo();
  }
  setWahl(k, v) { this.wahl[k] = v; Store.set('wahl', this.wahl); this.resize(); }
  /* alles loslassen, ohne zu schießen */
  letGo() { this.keys.clear(); for (const s of this.seats) { this.release(s, true); s.walk = s.hub = s.seilAn = 0; } }
  home() { this.ui.close(); this.src?.close(); this.src = null; this.multi = false; this.isHost = false; this.phase = ''; this.seats = []; this.watch = false; this.code = ''; this.model = new Model(); this.film = new Film(); this.view.regie = null; if (location.hash) history.replaceState(null, '', location.pathname + location.search); this.demo(); this.ui.show('titel'); this.resize(); }

  /* ----------------------------------------------------- Mit Freunden --- */
  async openRoom(art) {   // nichts, 'buch' oder 'welt'
    if (this.busy) return; const buch = art === 'buch'; this.busy = true; this.audio.unlock(); let code = newCode(); const b = $(buch ? '#btnStory' : art ? '#btnWelt' : '#btnRaum'), old = b.textContent; b.textContent = 'Raum wird geöffnet …'; b.disabled = true;
    try {
      let link; try { link = await openLink(code, true); } catch (e) { if (!e.taken) throw e; link = await openLink(code = newCode(), true); }
      const m = new Match(buch ? this._buchCfg(true) : { ...(art ? this.opts.welt : this.opts.raum), multi: true }), src = new HostSource(m); this._begin(src, true, true, [this.me.uid]); this.code = code; await this._share(); m.addPlayer(this.me); m.fillBots(); src.attach(link); link.onDown = t => this.lost(t);
      this.phase = 'lobby'; m.emit('cfg', m._cfg()); this.ui.lobby(); this._whoami();
    } catch (e) { this.ui.toast(e.message, 7000); } finally { this.busy = false; b.textContent = old; b.disabled = false; }
  }
  async join(raw) {
    const code = cleanCode(raw); if (code.length !== 4) { this.ui.toast('Der Code hat vier Buchstaben.'); return; } if (this.busy) return; this.busy = true; this.audio.unlock(); this.ui.toast('Betrete Raum ' + code + ' …', 2500);
    try { const link = await openLink(code, false), src = new ClientSource(link, this.me); this._begin(src, true, false, [this.me.uid]); this.code = code; history.replaceState(null, '', '#spiel-' + code.toLowerCase()); await this._share(); $('#meldung').classList.remove('da'); link.onDown = t => this.lost(t); this.phase = 'lobby'; this.ui.lobby(); this._whoami(); }
    catch (e) { this.ui.toast(e.message, 7000); } finally { this.busy = false; }
  }
  _whoami() { if (!Store.get('ich', null)) this.ui.profile([], true); }   // wer zum ersten Mal mitspielt, stellt sich kurz vor
  async share() {
    const url = this.shareUrl; if (!url) return;
    if (TOUCH && navigator.share) { try { await navigator.share({ title: 'Donnerhügel', text: `Komm auf den Hügel! Raumcode ${this.code}`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); this.ui.toast('Link kopiert. Schick ihn deinen Leuten.'); } catch { this.ui.toast(url, 9000); }
  }
  async _share() {
    const tag = '#spiel-' + this.code.toLowerCase(), pub = document.querySelector('meta[name="dh-artefakt"]')?.content || '';
    if (inArtifact()) { this.shareUrl = pub ? pub + tag : ''; this.shareHint = pub ? 'Scannen oder Seite öffnen und den Code eintippen. Alle brauchen Zugriff auf dieses Artefakt.' : 'Die anderen öffnen dieselbe Seite und tippen den Code ein.'; return; }
    let base = location.origin + location.pathname; this.shareHint = 'Mit Handy oder Laptop scannen, oder dieselbe Seite öffnen und den Code eintippen.';
    if (/^(localhost|127\.)/.test(location.hostname) && (await hasServer())?.lan) { base = ''; try { const a = await (await fetch('/adresse')).json(); if (a[0]) { base = a[0]; this.shareHint = `Im selben WLAN scannen oder ${a[0].replace('http://', '').replace(/\/$/, '')} öffnen und den Code eintippen.`; } } catch { /* anderer Server */ } }
    this.shareUrl = base ? base + tag : '';
  }
  _hash() { const m = location.hash.match(/^#spiel-([a-z]{4})$/i); if (m && cleanCode(m[1]) !== this.code) { $('#code').value = cleanCode(m[1]); this.join(m[1]); } }
  setRoom(k, v) { (this.src.match.cfg.welt ? this.opts.welt : this.opts.raum)[k] = v; Store.set('opts', this.opts); this.src.match.setCfg({ [k]: v }); }
  setWatch(on) { this.watch = on; const m = this.src.match, p = m.players.find(q => q.uid === this.me.uid); if (m.cfg.geschichte && !on && !p) { const h = m._springtEin(this.me.uid, this.me.name, '', this.me.color, this.me.design); if (!h) { this.watch = true; this.ui.toast('Vier Helden sind schon dabei.'); return; } m.setProfile(h.id, this.me.name, this.me.color, this.me.design); m._inv(h); return; } if (on && p) m.removePlayer(p.id); else if (!on && !p) { if (m.players.length >= 6) m.players.splice(m.players.findLastIndex(q => q.ai >= 0), 1); m.addPlayer(this.me); } m.fillBots(); }
  startRoom() { if (this.src.match.players.length > 1) this.src.match.start(); }
  lost(text) { if (this.gone) return; this.gone = true; const t = text; this.home(); this.ui.stop(t); this.gone = false; }

  /* ----------------------------------------------------- Plätze --- */
  _seats() {
    if (this.watch) { this.seats = []; return; }
    this.seats = this.uids.map((u, i) => { const p = this.model.players.find(q => q.uid === u); if (!p) return null; const old = this.seats.find(s => s.pid === p.id); return old || { pid: p.id, i, ang: 60, pow: 55, c: 0, mark: 0.3, weapon: 'kugel', walk: 0, move: 0, held: false, down: 0, shot: null, lock: 0, init: true, shots: 0, aimed: 0, picks: 0, hold: 0, rand: 0, gedreht: 0, ziel: null, halt: false, wurf: 0, spuke: 0, hub: 0, hoch: 0, zielY: null, haken: null, hakenT: 0, seilAn: 0, seilN: 0, seilFest: false, zuend: '', seile: 0 }; }).filter(Boolean);
  }
  arms(s) { const inv = this.model.invs[s.pid]; return FIREABLE.filter(id => id === 'kugel' || inv?.inv[id] > 0); }
  choose(s, id, swiped) { if (!s || s.weapon === id) return; s.weapon = id; s.picks++; this.audio.play('pick'); this.buzz(8); this.ui.pickArm(s, swiped); if (!this.ui.duo) this.ui.armInfo(id, 2600); }
  cycle(s, d) { const a = this.arms(s), i = a.indexOf(s.weapon); this.choose(s, a[(i + d + a.length) % a.length]); }
  use(s, id) { if (s && this.model.invs[s.pid]?.inv[id] > 0) this.src.cmd(s.pid, 'use', id); }
  say(i) { if (this.seats[0]) this.src.cmd(this.seats[0].pid, 'say', i); }
  /* Feuer drücken lädt, loslassen schießt. Laden geht auch, während die Kanone noch nachlädt: der Schuss wartet dann. */
  press(s, t = performance.now()) { if (!s) return; if (this.dead.has(s.pid)) { s.halt = true; s.wurf = performance.now() + 1500; return; } if (s.held) return; if (s.zuend) { this.src.cmd(s.pid, 'zuend'); this.buzz(30); s.knall = performance.now(); return; } s.held = true; s.full = false; s.down = t; s.c = 0; s.shot = null; }
  release(s, cancel, t = performance.now()) {   // t: Zeitpunkt des Fingers, nicht der Verarbeitung, sonst zählt ein Tipp auf langsamen Handys als Halten
    if (s) { s.halt = false; s.rand = 0; } if (!s?.held) return; s.held = false; this.audio.laden(null); if (cancel) { s.c = s.mark; s.pow = kraft(s.mark); return; }
    if (t - s.down < 140) { s.c = s.mark; s.pow = kraft(s.mark); this.ui.toast('Gedrückt halten lädt die Kraft, loslassen schießt.', 1900); return; }
    this.shoot(s, s.pow);
  }
  /* Ninja-Seil: hängt keines, fliegt der Haken los, sonst lässt der Turm los. Am Laptop zur Maus hin; am Handy im Laufen und im Flug schräg nach vorn. */
  _seilZiel(s, t, now) {
    const T = this.view.terrain, y = t.y - RUMPF * WUCHS[t.gr || 0][0], r = !TOUCH ? 0 : s.walk || (t.air && now > this.zielT + 900 && Math.abs(t.vx || 0) > 90 ? Math.sign(t.vx) : 0), w = r ? seilVoraus(T, t.x, y, r, this.view.water) : seilHalt(T, t.x, y, s.ang); if (w === null) return null;
    const a = rad(w), l = T.strahl(t.x, y, Math.cos(a), -Math.sin(a), SEIL.max, 8); return { w, x: t.x + Math.cos(a) * l, y: y - Math.sin(a) * l, da: l > 0 };
  }
  /* Kurz tippen: anhängen, noch mal tippen: loslassen. Halten: hängt nur so lange, wie der Finger drückt, und greift zu, sobald etwas in Reichweite kommt. */
  seil(s = this.seats[0]) {
    const t = s && this.towers?.find(q => q.id === s.pid), now = performance.now(); if (!t?.alive || !this.model.welt || !this.model.live) return; this.buzz(12);
    if (t.seil) { s.seilAn = 0; this.src.cmd(s.pid, 'seil', 0, 2); return; } s.seilAn = now; s.seilFest = false; this._werfen(s, t, now, true);
  }
  _werfen(s, t, now, immer) { const z = this._seilZiel(s, t, now); if (!z && !immer) return; this.src.cmd(s.pid, 'seil', Math.round((z ? z.w : s.ang) * 10) / 10, 3); s.seile++; s.seilN = now + 350; }
  seilAus(s = this.seats[0]) { const an = s?.seilAn; if (!an) return; s.seilAn = 0; if (performance.now() - an > 320 && this.model.live) this.src.cmd(s.pid, 'seil', 0, 2); }
  shoot(s, pow) { s.pow = pow; s.shot = { pow, until: performance.now() + 7000 }; }
  _seatFrame(s, S, dt, now) {
    const t = S.towers.find(q => q.id === s.pid); if (!t) return; if (s.init) { s.init = false; s.ziel = null; s.wurf = s.spuke = 0; s.ang = t.ang; s.pow = t.pow; s.mark = s.c = ladung(t.pow); s.walk = 0; s.shot = null; this.release(s, true); if (!this.arms(s).includes(s.weapon)) s.weapon = 'kugel'; }
    const map = Keys.map[this.uids.length > 1 ? (s.i ? 'duoB' : 'duoA') : 'solo'], k = n => !!map[n]?.some(c => this.keys.has(c)), dx = k('left') - k('right') || s.rand, fine = k('fine');
    if (dx) { s.hold += dt; const v = fine ? 5 : clamp(14 + s.hold * 85, 14, 105); s.ang = clamp(s.ang + dx * v * dt, -30, 210); s.aimed += 60 * dt; s.show = now + 700; } else s.hold = 0;
    if (!t.alive) { this._spukFrame(s, t, now, clamp(s.walk + Math.max(k('walkR'), k('right')) - Math.max(k('walkL'), k('left')), -1, 1)); return; }
    s.move = t.legs ? clamp(s.walk + k('walkR') - k('walkL'), -1, 1) : 0; s.hoch = this.model.welt ? clamp(s.hub + k('runter') - k('hoch'), -1, 1) : 0; if (!this.model.welt || t.seil) s.haken = null; else if (now > s.hakenT) { s.hakenT = now + 45; s.haken = this._seilZiel(s, t, now); }
    if (s.seilAn && t.seil?.st === 1) s.seilFest = true; else if (s.seilAn && !t.seil && !s.seilFest && now > s.seilN && this.model.live) this._werfen(s, t, now, false);
    s.zuend = (this.model.welt && now > s.lock - 500 && S.shots.find(q => q.o === s.pid && ZUENDBAR.has(q.k))?.k) || ''; if (s.zuend && s.held) this.release(s, true); if (!this.model.live) { s.c = 0; s.down = now; return; }
    if (s.held) { s.c = Math.min(1, s.c + (dt / LADEZEIT[this.wahl.tempo]) * (fine ? 0.35 : 1)); s.pow = kraft(s.c); if (s.c >= 1 && !s.full) { s.full = true; this.buzz(25); } this.audio.laden(s.c); }
    this.src.input(s.pid, { ang: s.ang, pow: s.pow, weapon: s.weapon, move: s.move, hoch: s.hoch });
    if (t.cool > 0.05 && !this.model.welt) s.lock = 0;
    if (s.shot && now > s.shot.until) s.shot = null;
    if (s.shot && t.cool <= 0 && !t.frozen && now > s.lock) { const { pow } = s.shot; s.shot = null; s.mark = ladung(pow); s.lock = now + 900; s.shots++; this.audio.play('fuse'); this.buzz(18); this.src.cmd(s.pid, 'fire', s.weapon, Math.round(s.ang * 10) / 10, Math.round(pow * 10) / 10); }
  }

  /* Als Geist: Tasten und Pfeile schieben, sonst schwebt er dorthin, wo Maus oder Finger zuletzt waren. Feuer halten wirft weiter. */
  _spukFrame(s, t, now, dir) { s.zuend = ''; s.haken = null;
    if (s.held) this.release(s, true); s.shot = null; if (!t.geist || !this.model.live) { s.move = 0; return; }
    if (dir) s.ziel = null; const d = s.ziel === null ? 0 : s.ziel - t.x; s.move = Math.round((dir || (Math.abs(d) < 7 ? 0 : clamp(d / 95, -1, 1))) * 50) / 50;
    if (this.model.welt) { const k = n => Keys.map.solo[n].some(c => this.keys.has(c)), h = clamp(s.hub + k('runter') - k('hoch'), -1, 1), e = s.ziel === null ? 0 : s.zielY - t.y; s.hoch = Math.round((h || (Math.abs(e) < 7 ? 0 : clamp(e / 95, -1, 1))) * 50) / 50; if (h) s.ziel = null; }
    this.src.input(s.pid, { ang: s.ang, pow: s.pow, weapon: s.weapon, move: s.move, hoch: s.hoch });
    if ((s.halt || now < s.wurf) && t.cool <= 0 && now > s.lock) { s.wurf = 0; s.lock = now + 700; s.spuke++; this.buzz(12); this.src.cmd(s.pid, 'fire', 'kugel', 0, 0); }
  }
  geist(s = this.seats[0]) { const t = s && this.towers?.find(q => q.id === s.pid); return t && !t.alive && t.geist && this.model.live ? t : null; }
  drehWind(s) { const t = this.geist(s); if (t && t.steam >= 99.5) this.src.cmd(s.pid, 'use', 'wind'); }

  /* ----------------------------------------------------- Eingaben --- */
  _input() {
    const cv = $('#buehne'); let id = null, zug = null, zwei = false, sx = 0, sy = 0, far = false, wheel = 0, wheelT = 0; const duo = () => this.uids.length > 1, mouse = e => e.pointerType === 'mouse', finger = new Map(), busy = () => this.phase !== 'battle' || this.ui.blocked;
    cv.addEventListener('pointerdown', e => {
      this.audio.unlock(); $('#rufe').hidden = true; if (busy()) return; const s = this.seats[0], W = !!this.model.welt;
      if (W && mouse(e) && e.button) { if (e.button === 1) { cv.setPointerCapture(e.pointerId); zug = [e.pointerId, e.clientX, e.clientY]; } return; }
      if (W && !mouse(e)) { finger.set(e.pointerId, [e.clientX, e.clientY]); if (finger.size > 1 || !s) { id = this.finger = null; zwei = finger.size > 1; cv.setPointerCapture(e.pointerId); return; } zwei = false; }
      if (!s || duo() || id !== null || e.button) return;
      id = e.pointerId; cv.setPointerCapture(id); sx = e.clientX; sy = e.clientY; far = false; if (mouse(e)) { this.aimAt(s, sx, sy); this.press(s, e.timeStamp); } else if (this.dead.has(s.pid)) { far = true; this.finger = [sx, sy]; this.aimAt(s, sx, sy); }
    });
    // rechte Maustaste: Seil. Als mousedown, denn bei gedrückter linker Taste gibt es für die zweite kein pointerdown
    cv.addEventListener('mousedown', e => { const s = this.seats[0]; if (!this.model.welt || busy() || !e.button) return; e.preventDefault(); if (e.button === 2 && s && !this.dead.has(s.pid)) { this.aimAt(s, e.clientX, e.clientY); this.seil(s); } });
    cv.addEventListener('pointermove', e => {
      if (zug?.[0] === e.pointerId) { this.view.schwenke(e.clientX - zug[1], e.clientY - zug[2]); zug = [e.pointerId, e.clientX, e.clientY]; }
      const f = finger.get(e.pointerId); if (f) {   // zwei Finger: schieben und zoomen; wer nur zuschaut, schiebt mit einem
        const [x, y] = f, B = [...finger.entries()].find(([k]) => k !== e.pointerId)?.[1]; finger.set(e.pointerId, [e.clientX, e.clientY]);
        if (B && finger.size === 2) { const a = Math.hypot(x - B[0], y - B[1]), b = Math.hypot(e.clientX - B[0], e.clientY - B[1]); if (a > 20 && b > 20) this.view.zoome(b / a); this.view.schwenke((e.clientX - x) / 2, (e.clientY - y) / 2); return; } if (zwei) return; if (!this.seats[0] && !busy()) { this.view.schwenke(e.clientX - x, e.clientY - y, 9000); return; }
      }
      const s = this.seats[0]; if (!s || busy() || duo()) return;
      if (mouse(e)) { this.aimAt(s, e.clientX, e.clientY); return; }
      if (e.pointerId !== id) return; if (!far && Math.hypot(e.clientX - sx, e.clientY - sy) < 7) return; far = true; this.finger = [e.clientX, e.clientY]; this.aimAt(s, ...this.finger);
    });
    const end = cancel => e => { if (finger.delete(e.pointerId) && !finger.size) zwei = false; if (zug?.[0] === e.pointerId) zug = null; if (e.pointerId !== id) return; id = this.finger = null; if (mouse(e)) this.release(this.seats[0], cancel, e.timeStamp); }; cv.addEventListener('pointerup', end(false)); cv.addEventListener('pointercancel', end(true));
    // Mausrad blättert durch die Waffen; Trackpads schicken viele kleine Schritte, darum sammeln
    $('#hud').addEventListener('wheel', e => this._wheel(e), { passive: false }); cv.addEventListener('wheel', e => this._wheel(e), { passive: false });
    this._wheel = e => { const s = this.seats[0], now = performance.now(); if (this.model.welt && !busy() && !e.target.closest?.('#lade')) { e.preventDefault(); this.view.zoome(Math.exp(-clamp((e.deltaY || 0) * (e.deltaMode ? 33 : 1), -160, 160) * (e.ctrlKey ? 0.009 : 0.0017))); return; } if (!s || busy() || duo() || this.dead.has(s.pid)) return; e.preventDefault(); if (now - wheelT > 300) wheel = 0; wheelT = now; wheel += (e.deltaY || e.deltaX) * (e.deltaMode ? 33 : 1); if (Math.abs(wheel) >= 45 && now > (this.wheelN || 0)) { this.cycle(s, Math.sign(wheel)); wheel = 0; this.wheelN = now + 90; } };
    for (const n of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(n, e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
    addEventListener('pointerdown', () => this.audio.unlock(), true);
    const maps = () => (duo() ? [Keys.map.duoA, Keys.map.duoB] : [Keys.map.solo]);
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || busy() || e.ctrlKey || e.metaKey || e.altKey) return; this.audio.unlock();
      if (e.code === 'Escape') { e.preventDefault(); this.ui.menu(); return; } let hit = false;
      maps().forEach((m, i) => { for (const [act, codes] of Object.entries(m)) if (codes.includes(e.code)) { hit = true; const s = this.seats[i]; if (!s || e.repeat) continue; if (act === 'fire') this.press(s, e.timeStamp); else if (act === 'karte') this.view.karte(); else if (act === 'seil') this.seil(s); else if (['nah', 'weit', 'hoch', 'runter'].includes(act)) continue; else if (this.dead.has(s.pid)) { if (['prev', 'next', 'kuppel', 'flicken'].includes(act)) this.drehWind(s); } else if (act === 'prev') this.cycle(s, -1); else if (act === 'next') this.cycle(s, 1); else if (act === 'kuppel' || act === 'flicken') this.use(s, act); } });
      if (!hit && !duo() && /^Digit[1-9]$/.test(e.code) && this.seats[0] && !this.dead.has(this.seats[0].pid)) { hit = true; const a = this.arms(this.seats[0])[+e.code[5] - 1]; if (a) this.choose(this.seats[0], a); }
      if (hit) { e.preventDefault(); this.keys.add(e.code); }
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); maps().forEach((m, i) => { if (m.fire.includes(e.code)) this.release(this.seats[i], false, e.timeStamp); if (m.seil?.includes(e.code)) this.seilAus(this.seats[i]); }); });
    addEventListener('mouseup', e => { if (e.button === 2) this.seilAus(); });
    addEventListener('blur', () => this.letGo());
  }
  /* Das Rohr zeigt dorthin, wo Maus oder Finger sind */
  aimAt(s, x, y) {
    const t = this.towers?.find(q => q.id === s.pid); if (!t) return; const v = this.view; if (!t.alive) { s.ziel = clamp((x - v.ox) / v.cam.s, 0, v.W); s.zielY = (y - v.oy) / v.cam.s; return; } const [a, b] = v.toScreen(t.x, v.rohr(t)), dx = x - a, dy = b - y; if (dx * dx + dy * dy < 400) return;
    let w = (Math.atan2(dy, dx) * 180) / Math.PI; if (w < -90) w += 360; w = clamp(w, -30, 210); s.aimed += Math.abs(w - s.ang); s.ang = w; this.zielT = performance.now() + 500; s.show = this.zielT + 300;
  }
  /* Wischen auf dem Feuerknopf: dreht das Rohr um g Grad, nach links ist positiv */
  dreh(s, g) { if (this.dead.has(s.pid)) return; s.ang = clamp(s.ang + g, -30, 210); s.aimed += Math.abs(g); s.gedreht += Math.abs(g); s.show = performance.now() + 700; }
  /* Ausgeschieden und allein: vorspulen */
  skip(n) { if (!this.multi && this.model.live && this.src.speed) this.src.speed = n || (this.src.speed > 1 ? 1 : 4); }

  /* ------------------------------------------------- Ereignisse --- */
  handle(ev) {
    const m = this.model, ui = this.ui; m.apply(ev);
    const isMine = id => this.seats.some(s => s.pid === id);
    switch (ev[0]) {
      case 'sync': this.dead = new Set((ev[1].x || []).map(x => x[0])); this._seats(); for (const s of this.seats) s.init = true; if (ev[1].ro) this.film.start(ev[1].ro, ev[1].h, ev[1].x); this.enter(m.phase); if (ev[1].fl && ev[1].live) ui.floodT = performance.now() + ev[1].fl * 1000; break;
      case 'roster': this._seats(); if (this.phase === 'lobby') ui.lobby(); else if (this.phase === 'battle') ui.chips(); else if (this.phase === 'shop') { ui.stand(); ui.shopPaint(); } else if (this.phase === 'szene') ui.szeneWarten(); break;
      case 'cfg': if (this.phase === 'lobby') ui.lobby(); break;
      case 'gel': this.film.gelaende(ev[1]); break;
      case 'szene': this._merke(); break;
      case 'inv': if (this.phase === 'battle' && isMine(ev[1])) ui.arms(); else if (this.phase === 'shop' && isMine(ev[1])) { ui.shopPaint(); this._save(); } break;
      case 'amm': { const s = this.seats.find(q => q.pid === ev[1]); if (s) { if (ev[3] <= 0 && s.weapon === ev[2]) s.weapon = 'kugel'; ui.arms(); } break; }
      case 'auf': this.dead.delete(ev[1]); if (this.phase !== 'battle') break; ui.chips(); for (const s of this.seats) if (s.pid === ev[1]) { s.init = true; ui.say('Wieder da!', '', 1100, true); this.buzz(60); } break;
      case 'wumms': this.buzz(120); ui.wummsKennt = true; break;
      case 'round': this.film.start(ev); this.dead.clear(); if (this.src.speed) this.src.speed = 1; for (const s of this.seats) s.init = true; break;
      case 'phase': this.enter(ev[1]); break;
      case 'go': ui.say('Feuer frei!', '', 900); ui.goT = performance.now(); this.audio.play(m.regel === 'huehner' ? 'hahn' : 'go'); ui.floodT = performance.now() + ev[1] * 1000; { const k = m.player(m.krone); if (k) ui.toast(isMine(k.id) ? `Du trägst die Krone. Wer dich abschießt, kriegt ${KOPFGELD} Taler Kopfgeld.` : `Kopfgeld: ${KOPFGELD} Taler und ein Extrastern für den Abschuss von ${k.name}.`, 4200); } break;
      case 'hut': if (isMine(ev[1])) ui.toast('Du hast dir die Krone geholt! Jetzt wollen alle dein Kopfgeld.', 3200); break;
      case 'ufo': ui.say('Ein UFO!', m.cfg.geschichte ? 'Schießt es ab!' : `Hol es runter: ${UFO.taler} Taler.`, 1900, true); break;
      case 'strahl': if (isMine(ev[1])) { ui.say('Entführt!', 'Festhalten.', 1600, true); this.buzz(90); } break;
      case 'ufoweg': { const p = m.player(ev[1]); if (p) ui.toast(isMine(p.id) ? `UFO abgeschossen! +${UFO.taler} Taler` : `${p.name} holt das UFO vom Himmel.`, 2600); break; }
      case 'gross': if (isMine(ev[1]) && ev[2]) ui.toast(ev[2] === 1 ? 'Riesenpilz! Du steckst mehr ein und haust härter zu.' : 'Zwergenpilz! Du bist flink und kaum zu treffen.', 2800); break;
      case 'flood': ui.floodT = 0; $('#uhr').textContent = 'Die Flut steigt'; $('#uhr').classList.add('flut'); ui.say('Die Flut steigt!', 'Ab nach oben.', 1800, true); break;
      case 'die': { this.dead.add(ev[1]); ui.chips(); const k = m.player(ev[2]), d = m.player(ev[1]), eigen = k && d && k !== d && k.team > 0 && k.team === d.team; if (m.cfg.geschichte && d && !d.fig && (!isMine(ev[1]) || this.seats.length > 1)) { ui.say(`${d.name} liegt am Boden!`, 'Stell dich daneben, dann geht der Aufbau schneller.', 2400, true); this.buzz(60); } else if (isMine(ev[2]) && ev[1] !== ev[2] && !isMine(ev[1])) { if (eigen) ui.say('Ups!', `${d.name} war in deinem Team.`, 1900, true); else ui.say('Volltreffer!', `${d?.name || 'Gegner'} ist Schutt.`, 1500, true); this.buzz(60); } else if (isMine(ev[1])) ui.say('Autsch!', `${ev[3] === 'wasser' ? 'Dein Turm ist baden gegangen.' : ev[3] === 'huhn' ? `${k && k.id !== ev[1] ? k.name + ' hat dich mit einem Huhn' : 'Ein Huhn hat dich'} erwischt.` : ev[3] === 'meteor' ? 'Ein Meteorit hat dich erwischt.' : eigen ? `${k.name} aus deinem Team war’s.` : k && k.id !== ev[1] ? `${ev[3] === 'spuk' ? 'Der Geist von ' : ''}${k.name} hat dich erwischt.` : k ? 'Das warst du selbst.' : 'Das war Pech.'} ${m.cfg.geschichte ? 'Gleich stehst du wieder.' : 'Jetzt spukst du!'}`, 2600, true); break; }
      case 'end': { const w = m.player(ev[1]), T = m.last.team, mine = T ? this.seats.some(s => m.player(s.pid)?.team === T) : w && isMine(w.id); m.lastRows = Object.fromEntries(ev[2].map(r => [r[0], r])); const r = this.seats.length === 1 && m.lastRows[this.seats[0].pid]; if (this.src.speed) this.src.speed = 1; ui.floodT = 0; $('#uhr').textContent = ''; setTimeout(() => { if (this.phase === 'battle' && m.last && m.cfg.geschichte) { ui.shout(T === 1 ? 'Geschafft!' : 'Oh nein!', this.seats.length ? `+${taler(ev[2][0]?.[3] || 0)} Taler für jeden` : '', true); this.audio.play(T === 1 ? 'win' : 'lose'); } else if (this.phase === 'battle' && m.last) { const stand = m.cfg.teams ? `${teamName(m.cfg.teams, 1)} ${m.punkte[1]} : ${m.punkte[2]} ${teamName(m.cfg.teams, 2)}` : ''; ui.shout(T ? `Team ${teamName(m.cfg.teams, T)} gewinnt!` : !w ? 'Alle Schutt!' : mine && this.seats.length === 1 ? 'Runde gewonnen!' : `${w.name} gewinnt!`, [stand, r ? `+${taler(r[3])} Taler für dich` : ''].filter(Boolean).join(' · '), true); this.audio.play(mine || !this.seats.length ? 'win' : 'lose'); } }, 1100); break; }
    }
  }
  enter(phase) {
    this.phase = phase; const ui = this.ui; if (phase !== 'schuss') { this.film.ende(this.view); this.view.regie = null; }
    if (phase === 'lobby') ui.lobby(); else if (phase === 'battle') { if (this.multi) ui.close(); this.bg = null; ui.battle(); } else if (phase === 'schuss') { if (this.multi) ui.close(); ui.schuss(this.model.schuss, !this.bg && this.film.los(this.view, this.model.schuss)); } else if (phase === 'szene') { if (this.multi) ui.close(); if (this.model.szene) { this._merke(); ui.szene(this.model.szene); } } else if (phase === 'shop') { ui.shop(); this._save(); } else if (phase === 'final') { if (!this.multi && !this.model.cfg.geschichte) Store.del('save'); if (this.model.final) ui.final(); }
    if (phase === 'lobby' && !this.bg) this.demo(); this.resize();
  }
  /* geschaffte Kapitel merkt sich jedes Gerät, das mitgespielt hat */
  _merke() { const z = this.model.szene; if (z?.[0] === 'nach' && this.seats.length) Lesezeichen.merke(z[1], z[2]); }
  _save() { if (this.src?.match && !this.multi && !this.model.cfg.geschichte && this.phase === 'shop') Store.set('save', this.src.match.save()); }

  frame(t) {
    const dt = clamp((t - this.last) / 1000, 0.001, 0.1), now = performance.now(); this.last = t; let S = null; this.audio.quiet = !!this.bg;
    if (this.src) {
      const src = this.src; src.update(dt); if (this.phase === 'battle') { if (t - this.lastT > 700) this.film.luecke(); this.film.uhr(src.match?.sim?.t, dt * (this.ts ?? 1)); } this.lastT = t;
      for (const ev of src.take()) { if (this.src !== src) break; if (!this.bg || ev[0] === 'round' || ev[0] === 'sync') { if (this.bg && (ev[0] === 'round' || ev[1].ro)) this.bg = null; if (!this.bg) { if (ev[0] === 'round') this.view.handle(['roster', src.match ? src.match.rosterRows() : this._rows]); if (!(src.vorlauf?.t && EIGENES.has(ev[0]) && ev[1] === src.net.pid)) this.view.handle(ev); { const v = ev[0] === 'die' && this.view._v(ev[1]); this.film.ereignis(ev, v && v.rx, v && v.ry); } } } if (ev[0] === 'roster') this._rows = ev[1]; else if (ev[0] === 'sync') this._rows = ev[1].r; this.handle(ev); if (ev[0] === 'final') this.enter('final'); }
      const bad = this.src === src && src.net?.status?.(); if (bad) { this.lost(bad); return; }
      if (this.src && !this.bg) S = this.film.lauf ? this.film.vor(this.view, this.src.match?.paused ? 0 : dt) : src.state(); if (S && this.phase === 'battle') { this.ts = S.ts ?? 1; this.film.bild(S); if (this.src.vorlauf && this.model.welt && !this.film.lauf && this.seats[0]) { const V = this.src.vorlauf; S = V.bild(S, this.src.net, this.seats[0].pid, { terrain: this.view.terrain, live: this.model.live, regel: this.model.regel || '' }, dt, t); for (const ev of V.nimm()) this.view.handle(ev); } }
    }
    if (this.bg) { this.bg.update(dt); for (const ev of this.bg.take()) this.view.handle(ev); S = this.bg.state(); }
    if (!S || !S.towers) return; const battle = this.phase === 'battle' && !this.bg, aim = {}; let show = false; if (battle && this.model.live && this.ui.floodT) this.ui.floodT -= dt * 1000 * ((S.ts ?? 1) - 1);   // Pause, Zeitlupe und Zeitraffer gelten auch für die Uhr
    this.towers = battle ? S.towers : null; if (this.finger && this.seats[0] && !this.ui.blocked) this.aimAt(this.seats[0], ...this.finger);   // auch wenn sich Bild oder Turm bewegen
    if (battle && this.model.welt && !this.ui.blocked) { const M = Keys.map.solo, z = M.nah.some(c => this.keys.has(c)) - M.weit.some(c => this.keys.has(c)); if (z) this.view.zoome(Math.exp(z * dt * 1.6)); }
    if (battle) for (const s of this.seats) { this._seatFrame(s, S, dt, now); if (this.model.live || this.model.phaseEnd) aim[s.pid] = s; if (s.held || s.show > now) show = true; }
    this.view.frame(this.src?.match?.paused ? 0.0001 : dt, S, { meIds: battle ? this.seats.map(s => s.pid) : [], aim: battle && !this.model.last ? aim : null, dragging: show, still: now < this.zielT, art: this.bg ? 0 : this.model.cfg.teams || 0, plain: !!this.bg || this.phase === 'final' || this.phase === 'shop' || this.phase === 'szene', redet: this.ui.redet() });
    if (battle) this.ui.frame(S); else if (this.phase === 'szene' && !this.bg) this.ui.szeneFrame(S, dt); else if (this.phase === 'shop') this.ui.shopFrame();
  }
}

document.fonts.load('40px Shrikhand').catch(() => {}); Promise.race([Promise.all([500, 700, 800].map(w => document.fonts.load(`${w} 16px "Alegreya Sans"`))), new Promise(r => setTimeout(r, 1500))]).catch(() => {}).then(() => { window.app = new App(); });
