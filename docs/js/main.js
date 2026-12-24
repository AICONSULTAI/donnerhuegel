'use strict';
/* Hält alles zusammen: Quelle (Gastgeber oder Mitspieler) → Ereignisse → Model, View, UI. */

class HostSource {
  constructor(match) { this.match = match; this.q = []; this.speed = 1; match.onEvent = ev => { this.q.push(ev); this.net && this.net.event(ev); }; }
  attach(link) { this.net = new HostNet(link, this.match); }
  update(dt) { for (let i = 0; i < this.speed; i++) this.match.tick(dt); this.net && this.net.tick(dt); }
  take() { const q = this.q; this.q = []; return q; }
  state() { const s = this.match.sim; return s && { towers: s.towers, shots: s.shots, crates: s.crates, wind: s.wind, water: s.water, ts: this.match.paused ? 0 : this.match.scale * this.speed, phase: this.match.phase }; }
  input(pid, i) { this.match.input(pid, i); }
  cmd(pid, ...a) { this.match.cmd(pid, ...a); }
  close() { this.net && this.net.close(); }
}
class ClientSource {
  constructor(link, me) { this.q = []; this.net = new ClientNet(link, me, ev => this.q.push(ev)); }
  update(dt) { this.net.tick(dt); }
  take() { const q = this.q; this.q = []; return q; }
  state() { return this.net.state(); }
  input(pid, i) { this.net.setInput(i); }
  cmd(pid, ...a) { this.net.cmd(...a); }
  close() { this.net.close(); }
}

const HUMAN_NAMES = ['Burgfried', 'Pulverfass', 'Zündschnur', 'Kanonenfutter', 'Rumpelstein', 'Donnerkeil', 'Böllerbert', 'Schießgunde'];

class App {
  constructor() {
    this.audio = new Sound(); this.view = new View($('#buehne'), this.audio); this.model = new Model();
    this.me = { name: pick(HUMAN_NAMES), color: (Math.random() * COLORS.length) | 0, design: (Math.random() * DESIGNS.length) | 0, ...Store.get('ich', {}) };
    this.opts = { cpu: 3, level: 0, rounds: 5, biome: 'zufall', ...Store.get('opts', {}) }; this.opts.raum = { cpu: 1, level: 1, rounds: 5, biome: 'zufall', ...this.opts.raum };
    this.me.uid = this._uid(); this.uids = [this.me.uid]; this.seats = []; this.dead = new Set(); this.keys = new Set(); this.dragging = false; this.watch = false; this.code = ''; this.shareUrl = ''; this.shareHint = '';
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
  buzz(ms) { try { navigator.vibrate && TOUCH && navigator.vibrate(ms); } catch { /* egal */ } }
  resize() { this.view.resize(); this.ui.resize(); }
  fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); }
  awake() { try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* egal */ } }

  /* ----------------------------------------------- Spiel beginnen --- */
  demo() { const m = new Match({ cpu: 4, level: 1, attract: true, biome: pick(['wiese', 'abend', 'duene', 'frost']) }); this.bg = new HostSource(m); m.start(); }
  _begin(src, multi, isHost, uids) {
    this.src?.close(); this.src = src; this.multi = multi; this.isHost = isHost; this.uids = uids; this.model = new Model(); this.seats = []; this.dead.clear(); this.phase = ''; this.audio.unlock();
    if (TOUCH && !inArtifact() && !document.fullscreenElement) this.fullscreen(); this.awake();
  }
  startSolo() {
    Store.del('save'); const m = new Match({ ...this.opts, raum: undefined }), src = new HostSource(m); if (this.ui.tipStep < 2) m.calm = 14; this._begin(src, false, true, [this.me.uid]); m.addPlayer(this.me); m.start();
  }
  startDuo() {
    Store.del('save'); const o = this.opts, m = new Match({ ...o, raum: undefined, duo: true, cpu: Math.min(o.cpu, 4) }), src = new HostSource(m), b = this.me.uid + 'b'; this._begin(src, false, true, [this.me.uid, b]);
    m.addPlayer({ ...this.me }); m.addPlayer({ uid: b, name: 'Gegenüber', design: (this.me.design + 2) % DESIGNS.length }); m.start();
  }
  resume() {
    const s = Store.get('save', null); if (!s) return; const uids = [this.me.uid, this.me.uid + 'b']; let i = 0; for (const p of s.players) if (p.ai < 0) p.uid = uids[i++];
    const m = Match.load(s), src = new HostSource(m); this._begin(src, false, true, uids.slice(0, i)); src.fresh = true; this.view.handle(['roster', m.rosterRows()]); m.resumeShop();
  }
  again() { if (this.multi) this.src.match.reset(); else if (this.uids.length > 1) this.startDuo(); else this.startSolo(); }
  pause(on) { if (this.src?.match && !this.multi) this.src.match.paused = on; }
  _hidden() {
    const h = document.hidden; if (this.src?.match) { if (h) { this.src.match.paused = true; this.src.net?.flush(); } else { this.src.match.paused = !this.multi && this.ui.blocked; this.src.net?.flush(); } }
    if (!h) { this.last = performance.now(); if (this.phase === 'battle') this.awake(); } this.keys.clear(); for (const s of this.seats) { s.held = false; s.walk = 0; }
  }
  home() { this.ui.close(); this.src?.close(); this.src = null; this.multi = false; this.isHost = false; this.phase = ''; this.seats = []; this.watch = false; this.code = ''; this.model = new Model(); if (location.hash) history.replaceState(null, '', location.pathname + location.search); this.demo(); this.ui.show('titel'); this.resize(); }

  /* ----------------------------------------------------- Mit Freunden --- */
  async openRoom() {
    if (this.busy) return; this.busy = true; this.audio.unlock(); let code = newCode(); const b = $('#btnRaum'), old = b.textContent; b.textContent = 'Raum wird geöffnet …'; b.disabled = true;
    try {
      let link; try { link = await openLink(code, true); } catch (e) { if (!e.taken) throw e; link = await openLink(code = newCode(), true); }
      const m = new Match({ ...this.opts.raum, multi: true }), src = new HostSource(m); this._begin(src, true, true, [this.me.uid]); this.code = code; await this._share(); m.addPlayer(this.me); m.fillBots(); src.attach(link); link.onDown = t => this.lost(t);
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
  setRoom(k, v) { this.opts.raum[k] = v; Store.set('opts', this.opts); this.src.match.setCfg({ [k]: v }); }
  setWatch(on) { this.watch = on; const m = this.src.match, p = m.players.find(q => q.uid === this.me.uid); if (on && p) m.removePlayer(p.id); else if (!on && !p) { if (m.players.length >= 6) m.players.splice(m.players.findLastIndex(q => q.ai >= 0), 1); m.addPlayer(this.me); } m.fillBots(); }
  startRoom() { if (this.src.match.players.length > 1) this.src.match.start(); }
  lost(text) { if (this.gone) return; this.gone = true; const t = text; this.home(); this.ui.stop(t); this.gone = false; }

  /* ----------------------------------------------------- Plätze --- */
  _seats() {
    if (this.watch) { this.seats = []; return; }
    this.seats = this.uids.map((u, i) => { const p = this.model.players.find(q => q.uid === u); if (!p) return null; const old = this.seats.find(s => s.pid === p.id); return old || { pid: p.id, i, ang: 60, pow: 55, weapon: 'kugel', walk: 0, move: 0, held: false, want: 0, lock: 0, init: true, shots: 0, aimed: false, hold: 0 }; }).filter(Boolean);
  }
  arms(s) { const inv = this.model.invs[s.pid]; return FIREABLE.filter(id => id === 'kugel' || inv?.inv[id] > 0); }
  choose(s, id) { if (!s) return; s.weapon = id; this.audio.play('pick'); this.ui.pickArm(s); if (!this.ui.duo) this.ui.armInfo(id, 2600); }
  cycle(s, d) { const a = this.arms(s), i = a.indexOf(s.weapon); this.choose(s, a[(i + d + a.length) % a.length]); }
  use(s, id) { if (s && this.model.invs[s.pid]?.inv[id] > 0) this.src.cmd(s.pid, 'use', id); }
  say(i) { if (this.seats[0]) this.src.cmd(this.seats[0].pid, 'say', i); }
  press(s) { if (!s) return; s.held = true; s.want = performance.now() + 450; }
  _seatFrame(s, S, dt, now) {
    const t = S.towers.find(q => q.id === s.pid); if (!t) return; if (s.init) { s.init = false; s.ang = t.ang; s.pow = t.pow; s.walk = 0; s.held = false; if (!this.arms(s).includes(s.weapon)) s.weapon = 'kugel'; }
    const map = RIM[this.seats.length > 1 || this.uids.length > 1 ? (s.i ? 'duoB' : 'duoA') : 'solo'], k = n => map[n].some(c => this.keys.has(c)), dx = k('left') - k('right'), dy = k('up') - k('down'), fine = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    if (dx || dy) { s.hold += dt; const v = fine ? 5 : clamp(14 + s.hold * 85, 14, 105); s.ang = clamp(s.ang + dx * v * dt, -30, 210); s.pow = clamp(s.pow + dy * v * 0.8 * dt, 5, 100); s.aimed = true; s.show = now + 700; } else s.hold = 0;
    s.move = t.legs ? clamp(s.walk + k('walkR') - k('walkL'), -1, 1) : 0; if (!t.alive || !this.model.live) return;
    this.src.input(s.pid, { ang: s.ang, pow: s.pow, weapon: s.weapon, move: s.move });
    if (t.cool > 0.05) s.lock = 0;
    if ((s.held || s.want > now) && t.cool <= 0 && !t.frozen && now > s.lock) { s.want = 0; s.lock = now + 900; s.shots++; this.audio.play('fuse'); this.buzz(12); this.src.cmd(s.pid, 'fire', s.weapon, Math.round(s.ang * 10) / 10, Math.round(s.pow * 10) / 10); }
  }

  /* ----------------------------------------------------- Eingaben --- */
  _input() {
    const cv = $('#buehne'); let id = null, vx = 0, vy = 0, lx = 0, ly = 0, moved = 0;
    const seat = () => (this.uids.length > 1 ? this.seats[this.seats.findIndex(s => !this.dead.has(s.pid))] : this.seats[0]);
    cv.addEventListener('pointerdown', e => {
      this.audio.unlock(); $('#rufe').hidden = true; if (this.phase !== 'battle') return; const s = seat(); moved = 0;
      if (s && this.dead.has(s.pid) && !this.multi && this.model.live) { this.src.speed = this.src.speed > 1 ? 1 : 4; return; }
      if (!s || id !== null) return; id = e.pointerId; cv.setPointerCapture(id); const a = rad(s.ang), k = this._reach(); vx = Math.cos(a) * s.pow * k; vy = -Math.sin(a) * s.pow * k; lx = e.clientX; ly = e.clientY; this.dragging = true; this.dragSeat = s;
    });
    cv.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return; const s = this.dragSeat, k = this._reach(), dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (moved < 4) return;
      vx += dx; vy += dy; let len = Math.hypot(vx, vy); const lo = 5 * k, hi = 100 * k; if (len > hi || len < lo) { const f = len ? clamp(len, lo, hi) / len : 0; if (f) { vx *= f; vy *= f; } else vx = lo; len = clamp(len, lo, hi); }
      let a = (Math.atan2(-vy, vx) * 180) / Math.PI; if (a < -90) a += 360; s.ang = clamp(a, -30, 210); s.pow = clamp(len / k, 5, 100); if (moved > 24) s.aimed = true;
    });
    const end = e => { if (e.pointerId === id) { id = null; this.dragging = false; } }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', e => { const s = seat(); if (s && this.phase === 'battle') { e.preventDefault(); s.pow = clamp(s.pow - Math.sign(e.deltaY) * (e.shiftKey ? 0.5 : 2), 5, 100); s.show = performance.now() + 700; } }, { passive: false });
    for (const n of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(n, e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
    addEventListener('pointerdown', () => this.audio.unlock(), true);
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || this.ui.blocked || this.phase !== 'battle' || e.ctrlKey || e.metaKey || e.altKey) return; this.audio.unlock();
      const duo = this.uids.length > 1, maps = duo ? [RIM.duoA, RIM.duoB] : [RIM.solo]; let hit = false;
      if (e.code === 'Escape') { e.preventDefault(); this.ui.menu(); return; }
      maps.forEach((m, i) => { for (const [act, codes] of Object.entries(m)) if (codes.includes(e.code)) { hit = true; const s = this.seats[i]; if (!s || e.repeat) continue; if (act === 'fire') { this.press(s); if (this.dead.has(s.pid) && !this.multi && this.seats.every(q => this.dead.has(q.pid))) this.src.speed = 4; } else if (act === 'prev') this.cycle(s, -1); else if (act === 'next') this.cycle(s, 1); else if (act === 'kuppel' || act === 'flicken') this.use(s, act); } });
      if (!duo && /^Digit[1-9]$/.test(e.code) && this.seats[0]) { hit = true; const a = this.arms(this.seats[0])[+e.code[5] - 1]; if (a) this.choose(this.seats[0], a); }
      if (hit || e.key === 'Shift') { e.preventDefault(); this.keys.add(e.code); }
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); (this.uids.length > 1 ? [RIM.duoA, RIM.duoB] : [RIM.solo]).forEach((m, i) => { if (m.fire.includes(e.code) && this.seats[i]) this.seats[i].held = false; }); });
    addEventListener('blur', () => { this.keys.clear(); for (const s of this.seats) s.held = false; });
  }
  _reach() { return clamp(Math.min(innerWidth, innerHeight) * 0.0045, 1.55, 3); }   // Pixel je Prozent Kraft

  /* ------------------------------------------------- Ereignisse --- */
  handle(ev) {
    const m = this.model, ui = this.ui; m.apply(ev);
    const isMine = id => this.seats.some(s => s.pid === id);
    switch (ev[0]) {
      case 'sync': this.dead = new Set((ev[1].x || []).map(x => x[0])); this._seats(); for (const s of this.seats) s.init = true; this.enter(m.phase); break;
      case 'roster': this._seats(); if (this.phase === 'lobby') ui.lobby(); else if (this.phase === 'battle') ui.chips(); else if (this.phase === 'shop') { ui.stand(); ui.shopPaint(); } break;
      case 'cfg': if (this.phase === 'lobby') ui.lobby(); break;
      case 'inv': if (this.phase === 'battle' && isMine(ev[1])) ui.arms(); else if (this.phase === 'shop' && isMine(ev[1])) { ui.shopPaint(); this._save(); } break;
      case 'amm': { const s = this.seats.find(q => q.pid === ev[1]); if (s) { if (ev[3] <= 0 && s.weapon === ev[2]) s.weapon = 'kugel'; ui.arms(); } break; }
      case 'round': this.dead.clear(); if (this.src.speed) this.src.speed = 1; for (const s of this.seats) s.init = true; this.audio.panic = false; break;
      case 'phase': this.enter(ev[1]); break;
      case 'go': ui.say('Feuer frei!', '', 900); this.audio.play('go'); ui.floodT = performance.now() + (62 + m.players.length * 4) * 1000; break;
      case 'flood': ui.floodT = 0; $('#uhr').textContent = 'Die Flut steigt'; $('#uhr').classList.add('flut'); ui.say('Die Flut steigt!', 'Ab nach oben.', 1800, true); this.audio.panic = true; break;
      case 'die': { this.dead.add(ev[1]); ui.chips(); const k = m.player(ev[2]); if (isMine(ev[2]) && ev[1] !== ev[2]) { ui.say('Volltreffer!', `${m.player(ev[1])?.name || 'Gegner'} ist Schutt.`, 1500, true); this.buzz(60); } else if (isMine(ev[1])) ui.say('Autsch!', ev[3] === 'wasser' ? 'Dein Turm ist baden gegangen.' : k && k.id !== ev[1] ? `${k.name} hat dich erwischt.` : 'Das warst du selbst.', 2200, true); break; }
      case 'end': { const w = m.player(ev[1]), mine = w && isMine(w.id); m.lastRows = Object.fromEntries(ev[2].map(r => [r[0], r])); const r = this.seats.length === 1 && m.lastRows[this.seats[0].pid]; if (this.src.speed) this.src.speed = 1; ui.floodT = 0; $('#uhr').textContent = ''; setTimeout(() => { if (this.phase === 'battle' && m.last) { ui.shout(!w ? 'Alle Schutt!' : mine && this.seats.length === 1 ? 'Runde gewonnen!' : `${w.name} gewinnt!`, r ? `+${taler(r[3])} Taler für dich` : '', true); this.audio.play(mine || !this.seats.length ? 'win' : 'lose'); } }, 1100); break; }
    }
  }
  enter(phase) {
    this.phase = phase; const ui = this.ui; this.audio.mode = phase === 'battle' ? 'battle' : 'title'; this.audio.panic = false;
    if (phase === 'lobby') ui.lobby(); else if (phase === 'battle') { if (this.multi) ui.close(); this.bg = null; this.audio.song = this.view.B.song || 0; ui.battle(); } else if (phase === 'shop') { ui.shop(); this._save(); } else if (phase === 'final') { if (!this.multi) Store.del('save'); if (this.model.final) ui.final(); }
    if (phase === 'lobby' && !this.bg) this.demo(); this.resize();
  }
  _save() { if (this.src?.match && !this.multi && this.phase === 'shop') Store.set('save', this.src.match.save()); }

  frame(t) {
    const dt = clamp((t - this.last) / 1000, 0.001, 0.1), now = performance.now(); this.last = t; let S = null; this.audio.quiet = !!this.bg;
    if (this.src) {
      const src = this.src; src.update(dt);
      for (const ev of src.take()) { if (this.src !== src) break; if (!this.bg || ev[0] === 'round' || ev[0] === 'sync') { if (this.bg && (ev[0] === 'round' || ev[1].ro)) this.bg = null; if (!this.bg) { if (ev[0] === 'round') this.view.handle(['roster', src.match ? src.match.rosterRows() : this._rows]); this.view.handle(ev); } } if (ev[0] === 'roster') this._rows = ev[1]; else if (ev[0] === 'sync') this._rows = ev[1].r; this.handle(ev); if (ev[0] === 'final') this.enter('final'); }
      const bad = this.src === src && src.net?.status?.(); if (bad) { this.lost(bad); return; }
      if (this.src && !this.bg) S = src.state();
    }
    if (this.bg) { this.bg.update(dt); for (const ev of this.bg.take()) this.view.handle(ev); S = this.bg.state(); }
    if (!S || !S.towers) return; const battle = this.phase === 'battle' && !this.bg, aim = {}; let show = this.dragging && battle;
    if (battle) for (const s of this.seats) { this._seatFrame(s, S, dt, now); if (this.model.live || this.model.phaseEnd) aim[s.pid] = s; if (s.show > now) show = true; }
    this.view.frame(this.src?.match?.paused ? 0.0001 : dt, S, { meIds: battle ? this.seats.map(s => s.pid) : [], aim: battle && !this.model.last ? aim : null, dragging: show, plain: !!this.bg || this.phase === 'final' || this.phase === 'shop' });
    if (battle) this.ui.frame(S); else if (this.phase === 'shop') this.ui.shopFrame();
  }
}

document.fonts.load('40px Shrikhand').catch(() => {}); Promise.race([Promise.all([500, 700, 800].map(w => document.fonts.load(`${w} 16px "Alegreya Sans"`))), new Promise(r => setTimeout(r, 1500))]).catch(() => {}).then(() => { window.app = new App(); });
