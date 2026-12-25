'use strict';
/* Der Gastgeber: Runden, Geld, Laden, Computergegner.
   Sagt alles, was passiert, als Ereignis an onEvent(ev). */

const BIOME_IDS = ['wiese', 'abend', 'nacht', 'frost', 'duene', 'glut'];
const worldWidth = n => [1560, 1560, 1560, 1680, 1860, 2060, 2240, 2400, 2560][clamp(n, 0, 8)];
const UNTERZAHL = [1.8, 6, 0.5];   // Ausgleich fürs kleinere Team: Leben = Verhältnis hoch 1,8 (höchstens sechsfach), Ladezeit = Verhältnis hoch -0,5
const START_KIT = { drilling: 4, hopser: 2, brummer: 2, kuppel: 1, flicken: 1 };

/* Was am Ende für die Spaßpreise zählt, über die ganze Partie */
const STAT0 = { schuss: 0, treffer: 0, selbst: 0, weit: 0, nass: 0, kisten: 0, spuk: 0, mate: 0, huhn: 0, tanz: 0, ufo: 0 };
const REGEL_IDS = Object.keys(REGELN);
/* Zeitplan der Wiederholung. flug: Spielsekunden vom Abschuss bis zum Einschlag.
   Je Abschnitt: von, bis (Spielzeit ab Abschuss), Tempo. Rund um den Einschlag wird es langsam. */
const regie = flug => [[-0.4, flug - 0.3, clamp((flug + 0.1) / 2.6, 0.6, 2.4)], [flug - 0.3, flug + 0.35, 0.25], [flug + 0.35, flug + 1.4, 0.75]];
const regieDauer = flug => regie(flug).reduce((s, [a, b, v]) => s + Math.max(0, b - a) / v, 0);

class Match {
  constructor(cfg, onEvent) {
    this.cfg = { rounds: 5, cpu: 3, level: 1, biome: 'zufall', hp: LEBEN0, start: 600, multi: false, attract: false, teams: 0, wirbel: 1, geschichte: 0, kapitel: 1, welt: 0, ...cfg }; if (this.cfg.geschichte || this.cfg.attract) this.cfg.welt = 0;   // welt: 0 normal, 1 bis 3 Größe im Advanced Mode
    this.onEvent = onEvent; this.players = []; this.phase = 'lobby'; this.round = 0;
    this.sim = null; this.acc = 0; this.scale = 1; this.slowT = 0; this.timer = 0; this.paused = false;
    this.roundEv = null; this.lastBiome = ''; this.rate = 1; this.spukT = 0; this.best = null;
    this.krone = this.narr = -1; this.punkte = [0, 0, 0]; this.regeln = []; this.brav = 0; this.L = null;   // L: Stand des Abenteuers, siehe geschichte.js
  }
  emit(...ev) { this.onEvent(ev); }
  /* wie schnell die Schlacht gerade läuft: Zeitlupe mal Zeitraffer */
  get tempo() { return this.scale * this.rate; }

  /* --- Mitspieler --------------------------------------------------- */
  addPlayer({ uid = '', name, color, design, ai = -1, peer = '' }) {
    if (this.cfg.geschichte ? this.helden().length >= HELDEN : this.players.length >= 6) return null;
    const used = this.players.map(p => p.id); let id = 0; while (used.includes(id)) id++;
    const free = COLORS.map((_, i) => i).filter(i => !this.players.some(p => p.color === i));
    if (color === undefined || !free.includes(color)) color = ai >= 0 ? pick(free) : free[0];
    if (design === undefined) design = (Math.random() * DESIGNS.length) | 0;
    const p = {
      id, uid, name: this._free(String(name || 'Turm').slice(0, 14), null), color, design, team: 0, ai, peer, conn: true, ready: false,
      money: this.cfg.start, inv: this._kit(), equip: {}, receipts: [],
      stars: 0, kills: 0, dmg: 0, wins: 0, rDmg: 0, rKills: 0, rSpuk: 0, rExtra: 0, stat: { ...STAT0 }, bot: ai >= 0 ? new Bot(ai) : null,
    };
    this.players.push(p); this._teile(); this._roster(); this._inv(p);
    return p;
  }
  _kit() { return this.cfg.welt && this.round ? { ...START_KIT, ...VORGABE } : { ...START_KIT }; }
  fillBots() {
    if (this.cfg.geschichte) { this._helden(); return; }
    const bots = this.players.filter(p => p.ai >= 0), humans = this.players.length - bots.length;
    const want = clamp(this.cfg.cpu, 0, 6 - humans);
    while (this.players.filter(p => p.ai >= 0).length > want) this.players.splice(this.players.findLastIndex(p => p.ai >= 0), 1);
    while (this.players.filter(p => p.ai >= 0).length < want) {
      const names = BOT_NAMES.filter(n => !this.players.some(p => p.name === n));
      this.addPlayer({ name: pick(names), ai: this.cfg.level });
    }
    for (const p of this.players) if (p.ai >= 0) { p.ai = this.cfg.level; p.bot = new Bot(p.ai); }
    this._teile(); this._roster();
  }
  /* Seiten verteilen. In der Lobby wird aufgefüllt, danach bleibt jeder, wo er ist; nur Neue kommen ins kleinere Team. */
  _teile() {
    if (this.cfg.geschichte) { for (const p of this.players) if (!p.team) p.team = 1; return; }
    const art = this.cfg.teams, L = this.phase === 'lobby', n = t => this.players.filter(p => p.team === t).length;
    if (!art) { for (const p of this.players) p.team = 0; return; }
    if (art === 2) { for (const p of this.players) if (L || !p.team) p.team = p.ai >= 0 ? 2 : 1; return; }
    if (L) for (const p of this.players) if (p.ai >= 0) p.team = 0;
    const klein = () => { const d = n(1) - n(2); if (d) return d < 0 ? 1 : 2; const m = t => this.players.filter(p => p.team === t && p.ai < 0).length; return m(1) < m(2) || !n(1) ? 1 : 2; };
    for (const p of [...this.players].sort((a, b) => (a.ai >= 0) - (b.ai >= 0))) if (!p.team) p.team = klein();
  }
  /* Ohne Gegner keine Schlacht: Ist eine Seite leer, wechselt einer hinüber */
  _gegner() {
    if (!this.cfg.teams || this.players.length < 2) return;
    for (const t of [1, 2]) if (!this.players.some(p => p.team === t)) (this.players.findLast(p => p.ai >= 0) || this.players.at(-1)).team = t;
  }
  /* Unterzahl wird mit Leben und schnellerem Laden ausgeglichen; Menschen gegen Computer brauchen davon weniger */
  _plus(p) { const n = t => this.players.filter(q => q.team === t).length, v = p.team ? Math.max(1, n(3 - p.team) / n(p.team)) : 1, lang = this.cfg.teams === 2 && p.team === 1; p.plus = Math.min(v ** (lang ? 1.5 : UNTERZAHL[0]), lang ? 8 : UNTERZAHL[1]); p.flink = v ** -UNTERZAHL[2]; }
  mates(a, b) { return a !== b && a?.team > 0 && a.team === b?.team; }
  /* gleiche Namen bekommen eine Nummer */
  _free(name, self) { let n = name, i = 2; while (this.players.some(p => p !== self && p.name === n)) n = `${name} ${i++}`; return n; }
  player(id) { return this.players.find(p => p.id === id); }
  removePlayer(id) { this.players = this.players.filter(p => p.id !== id); this._teile(); this._roster(); }
  setConn(id, on) {
    const p = this.player(id); if (!p || p.conn === on) return;
    p.conn = on; p.bot = on ? null : new Bot(1);
    if (!on && this.phase === 'lobby') { this.removePlayer(id); this.fillBots(); return; }
    if (!on) p.ready = true; else this.spuke(p);
    this._roster(); this._checkReady();
  }
  /* Menschen spuken weiter, Computer bleiben Schutt */
  geist(pid) { const p = this.player(pid); return !!p && p.ai < 0 && p.conn; }
  spuke(p) { const t = this.phase === 'battle' && this.sim?.tower(p.id); if (t && !t.alive && this.geist(p.id)) this.sim.erwecke(t); }
  setProfile(id, name, color, design) {
    const p = this.player(id); if (!p) return;
    p.name = this._free(String(name || 'Turm').slice(0, 14), p);
    if (COLORS[color] && !this.players.some(o => o !== p && o.color === color)) p.color = color;
    if (DESIGNS[design]) p.design = design;
    this._roster();
  }
  setCfg(c) { Object.assign(this.cfg, c); this.emit('cfg', this._cfg()); this.fillBots(); }
  _cfg() { const { rounds, cpu, level, biome, hp, multi, teams, wirbel, geschichte, kapitel, welt } = this.cfg, c = { rounds, cpu, level, biome, hp, multi, teams, wirbel }; if (welt && !geschichte) c.welt = welt; return geschichte ? { ...c, geschichte, kapitel: this.L?.k || kapitel, wieder: this.L?.wieder ? 1 : 0 } : c; }
  rosterRows() { return this.players.map(p => [p.id, p.uid, p.name, p.color, p.design, p.ai, p.conn ? 1 : 0, p.ready ? 1 : 0, p.stars, p.kills, p.dmg, p.wins, p.team, p.fig || '']); }
  _roster() { this.emit('roster', this.rosterRows()); }
  _inv(p) { if (p.ai < 0) this.emit('inv', p.id, p.money, { ...p.inv }, { ...p.equip }); }

  /* --- Ablauf ------------------------------------------------------- */
  start() { this.fillBots(); this.emit('cfg', this._cfg()); if (this.cfg.geschichte) this._abenteuer(); else this.nextRound(); }
  /* Welche Sonderregel gilt? Erst alle einmal, dann von vorn. Die erste Runde bleibt meist normal. */
  _regel() {
    const w = this.cfg.attract ? 0 : this.cfg.wirbel; if (this.cfg.regel !== undefined) return this.cfg.regel; if (!w || (w === 1 && (this.round === 1 || (this.brav < 2 && Math.random() < 0.5)))) { this.brav++; return ''; }
    this.brav = 0; let frei = REGEL_IDS.filter(r => !this.regeln.includes(r)); if (!frei.length) { frei = REGEL_IDS.filter(r => r !== this.regeln.at(-1)); this.regeln = []; } const r = pick(frei); this.regeln.push(r); return r;
  }
  /* Krone für die Spitze, Narrenkappe für den Letzten; ab Runde 2, wenn es einen Unterschied gibt */
  _huete() {
    const r = this.ranking(), a = r[0], z = r.at(-1); this.krone = this.narr = -1; if (this.round < 2 || this.cfg.attract || !a || a.stars <= z.stars) return;
    this.krone = a.id; if (r.length > 2) this.narr = z.id;
  }
  _hut(krone, narr, von = -1) { this.krone = krone; this.narr = narr; if (this.sim) this.sim.narr = narr; if (this.roundEv) { this.roundEv[8] = krone; this.roundEv[9] = narr; } this.emit('hut', krone, narr, von); }
  nextRound() {
    if (this.L) { this._weiter(); return; }
    this.round++; this.phase = 'battle'; this._gegner(); const regel = this._regel(), w = this.cfg.attract ? 1 : this.cfg.wirbel; this._huete();
    const gross = this.cfg.welt, W = gross ? WELTEN[gross].W : worldWidth(this.players.length), seed = (Math.random() * 2 ** 31) | 0;
    let biome = this.cfg.biome;
    if (!BIOME_IDS.includes(biome)) biome = pick(BIOME_IDS.filter(b => b !== this.lastBiome));
    this.lastBiome = biome;
    const style = pick(gross ? WELTSTILE : STYLES), floodAt = (62 + this.players.length * 4) * (0.35 + (this.cfg.hp / 100) * 0.6) * (gross ? 1.2 + gross * 0.2 : 1);   // mehr Leben, längere Runde: die Flut kommt entsprechend später
    // im ersten Gefecht darf jeder die Wanderbeine ausprobieren
    if (this.round === 1 && !this.cfg.attract) for (const p of this.players) { if (gross) for (const k in VORGABE) p.inv[k] = Math.max(p.inv[k] || 0, VORGABE[k]); else p.equip.beine = 1; }
    for (const p of this.players) { p.rDmg = p.rKills = p.rSpuk = p.rExtra = 0; p.ready = false; p.receipts = []; if (p.bot) p.bot = new Bot(p.ai >= 0 ? p.ai : 1); }
    for (const p of this.players) this._plus(p);
    this.sim = new Sim({ gross, seed, W, style, players: this.players, bank: this, regel, narr: this.narr, huehner: regel === 'huehner' ? (gross ? 22 : 14) : w === 2 || (w === 1 && Math.random() < 0.6) ? 4 : 0, ufo: !this.cfg.attract && (w === 2 || (w === 1 && Math.random() < 0.5)), hp: this.cfg.attract ? 100 : this.cfg.hp, floodAt: this.cfg.attract ? 999 : floodAt, wind0: Math.round(rand(-30, 30)) });
    this.scale = this.rate = 1; this.slowT = this.spukT = 0; this.timer = this.cfg.attract ? 0.6 : regel ? 5.8 : 3.4; this.ending = false; this.best = null;
    this.roundEv = ['round', this.round, seed, biome, style, W, this.players.length, regel, this.krone, this.narr, gross];
    for (const p of this.players) this._inv(p);
    this._roster();
    this.emit(...this.roundEv);
    this.emit('phase', 'battle', this.timer);
  }
  /* vom Sim benutzt */
  take(pid, id) {
    if (id === 'kugel' || this.cfg.attract) return true;
    const p = this.player(pid); if (!p || !(p.inv[id] > 0)) return false;
    p.inv[id]--; if (p.ai < 0) this.emit('amm', pid, id, p.inv[id]);
    return true;
  }
  damage(src, dst, n, cause) { if (this.L) this._treff(src, dst, cause); const p = this.player(src); if (p && this.mates(p, this.player(dst))) p.stat.mate += n; else if (p && cause === 'spuk') { p.rSpuk += n; p.stat.spuk += n; p.money += n * this.lohn; } else if (p) { p.dmg += n; p.rDmg += n; p.money += n * this.lohn; } }
  /* Taler je Schadenspunkt: ein voll abgeräumter Turm bringt bei jedem Leben ähnlich viel, bei längeren Runden etwas mehr */
  get lohn() { return this.cfg.hp <= 150 ? 4 : this.cfg.hp <= 300 ? 3 : 2; }
  kill(src, dst, cause) {
    const p = this.player(src), d = this.player(dst), fang = p && src !== dst && !this.mates(p, d) && !(this.sim.tower(src)?.geist && cause === 'spuk'); if (cause === 'wasser' && d) d.stat.nass++;
    if (fang) { p.kills++; p.rKills++; p.stars++; p.money += this.L && KAPITEL[this.L.k].rueck ? 80 : 250; } if (this.L) { this._gefallen(dst); return; }
    if (dst === this.krone) { if (fang) { p.stars++; p.money += KOPFGELD; p.rExtra += KOPFGELD; } this._hut(fang ? src : -1, src === this.narr ? -1 : this.narr, dst); }   // die Krone wandert
    else if (fang && src === this.narr) this._hut(this.krone, -1);
    else if (dst === this.narr) this._hut(this.krone, -1);
  }
  tanz(src) { const p = this.player(src); if (p) p.stat.tanz++; }
  huhn(src) { const p = this.player(src); if (p) p.stat.huhn++; if (this.L && p?.team === 1 && KAPITEL[this.L.k].ziel === 'huhn') this.L.n++; }
  pilz(pid) { const p = this.player(pid); if (p) p.stat.kisten++; }
  ufo(pid) { const p = this.player(pid); if (this.L && KAPITEL[this.L.k].ziel === 'ufo') this.L.n++; if (p) { p.stat.ufo++; p.money += UFO.taler; p.rExtra += UFO.taler; } }
  loot(pid) {
    const p = this.player(pid), r = Math.random(); let label; p.stat.kisten++;
    if (r < 0.28) { p.money += 250; label = '+250 Taler'; }
    else {
      const id = r < 0.42 ? pick(['flicken', 'kuppel']) : pick(['brummer', 'regen', 'nase', 'hopser', 'maulwurf', 'beben', 'lanze', 'frost', 'feuer', 'portal', 'feder', 'luftpost', 'strudel', ...(this.cfg.welt ? ['banane', 'banane', 'granate', 'granate', 'dynamit', 'dynamit', 'schaf', 'schaf'] : [])]);
      const n = Math.ceil(ITEMS[id].pack / 2); p.inv[id] = (p.inv[id] || 0) + n; label = `${n}× ${ITEMS[id].n}`;
    }
    this._inv(p); return label;
  }

  _finishRound() {
    if (this.L) { this._abschluss(); return; }
    this.ending = true; this.timer = 5.2; this.slowT = 1.5; this.scale = 0.28;
    const w = this.player(this.sim.winner), T = this.sim.siegteam, sieger = T ? this.players.filter(p => p.team === T) : w ? [w] : []; if (T) this.punkte[T]++;
    for (const p of sieger) { p.stars += T ? 2 : 3; p.wins++; p.money += 400; }   // im Team gewinnen alle, auch wer schon spukt
    const rows = this.players.map(p => { p.money += 400; return [p.id, p.rDmg, p.rKills, 400 + (p.rDmg + p.rSpuk) * this.lohn + p.rKills * 250 + p.rExtra + (sieger.includes(p) ? 400 : 0)]; });
    for (const p of this.players) p.equip = {};
    this.emit('end', this.sim.winner, rows, T, this.punkte); this._roster();
  }
  /* Nach dem Jubel: Schüsse auswerten und den schönsten (oder dümmsten) noch einmal zeigen */
  _nachlese() {
    if (this.cfg.attract) { this._afterRound(); return; }
    let best = null, top = 25;
    for (const s of this.sim.salven) {
      const p = this.player(s.o), it = ITEMS[s.id]; if (!p) continue;   // Geisterbomben und gekickte Hühner stehen nicht im Laden
      if (it?.d > 0) { p.stat.schuss++; if (s.dmg) p.stat.treffer++; }
      if (s.selbst && it) p.stat.selbst++;
      if (s.dmg && it) p.stat.weit = Math.max(p.stat.weit, Math.round(s.weit));
      const stark = s.dmg ? s.dmg + s.tot * 70 + (s.opfer.length - 1) * 35 + Math.min(80, s.weit / 25) * Math.min(1, s.dmg / 12) : 0, dumm = Math.max(s.selbst * 1.6 + (s.hin ? 120 : 0), s.mate * 4), w = Math.max(stark, dumm);
      if (w > top && s.th < 9) { top = w; best = { nr: s.nr, o: s.o, id: s.id, flug: Math.round(s.th * 100) / 100, dmg: s.dmg, tot: s.tot, weit: Math.round(s.weit), selbst: s.selbst || s.mate, dumm: dumm > stark ? (s.hin ? 2 : s.selbst * 1.6 >= s.mate * 4 ? 1 : 3) : 0, x: s.x, y: s.y }; }
    }
    if (this.L && this.sim.siegteam !== 1) best = null;   // verloren: nicht auch noch zusehen müssen
    this.best = best; if (!best) { this._afterRound(); return; }
    this.phase = 'schuss'; this.timer = regieDauer(best.flug) + 0.5;
    for (const p of this.players) p.ready = !p.conn || p.ai >= 0;
    this._roster(); this.emit('schuss', best); this.emit('phase', 'schuss', this.timer); this._checkReady();
  }
  /* Spaßpreise: [Titel, Spieler, Wert]. Wer noch keinen hat, kommt eher dran. */
  preise() {
    const out = [], hat = new Set(), quote = p => p.stat.treffer / p.stat.schuss, viel = p => p.stat.schuss >= 6;
    const vergib = (key, wert, ab, zeig = wert) => {
      const l = this.helden().map(p => [p, wert(p)]).filter(q => q[1] >= ab).sort((a, b) => b[1] - a[1]); if (!l.length) return;
      const p = (l.find(q => q[1] >= l[0][1] * 0.999 && !hat.has(q[0].id)) || l[0])[0]; hat.add(p.id); out.push([key, p.id, zeig(p)]);
    };
    vergib('ufo', p => p.stat.ufo, 1); vergib('huhn', p => p.stat.huhn, 3); vergib('tanz', p => p.stat.tanz, 2); vergib('mate', p => p.stat.mate, 10);
    vergib('weit', p => p.stat.weit, 200); vergib('selbst', p => p.stat.selbst, 1); vergib('nass', p => p.stat.nass, 1); vergib('spuk', p => p.stat.spuk, 8);
    vergib('kisten', p => p.stat.kisten, 2); vergib('daneben', p => (viel(p) ? 1 - quote(p) : 0), 0.5, p => p.stat.schuss - p.stat.treffer); vergib('genau', p => (viel(p) ? quote(p) : 0), 0.3, p => Math.round(quote(p) * 100));
    const wievielter = (a, i) => out.slice(0, i).filter(b => b[1] === a[1]).length;   // erst für jeden einen, höchstens zwei
    return [...out.filter((a, i) => wievielter(a, i) === 0), ...out.filter((a, i) => wievielter(a, i) === 1)];
  }
  _afterRound() {
    if (this.cfg.attract) { this.round = 0; this.nextRound(); return; }
    if (this.L) { this._szene(this.sim.siegteam === 1 ? 'nach' : 'nieder'); return; }
    if (this.round >= this.cfg.rounds) {
      this.phase = 'final';
      this.emit('phase', 'final', 0); this.emit('final', this.rang(), this.preise(), this.siegteam(), this.punkte); return;
    }
    this._laden();
  }
  _laden() {
    if (this.L) { this.players = this.helden(); this.emit('cfg', this._cfg()); } this.phase = 'shop'; this.timer = this.cfg.multi ? 60 : 1e9;
    for (const p of this.players) {
      p.ready = !p.conn || p.ai >= 0; p.receipts = [];
      if (p.bot) Bot.shop(p, id => this._buy(p, id), this.cfg.welt);
      this._inv(p);
    }
    this._roster(); this.emit('phase', 'shop', this.cfg.multi ? this.timer : 0); this._checkReady();
  }
  /* mehr gewonnene Runden, dann mehr Sterne, dann mehr Schaden */
  siegteam() {
    if (!this.cfg.teams) return 0; const s = t => this.players.filter(p => p.team === t).reduce((a, p) => [a[0], a[1] + p.stars, a[2] + p.dmg], [this.punkte[t], 0, 0]), a = s(1), b = s(2);
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : 2; return 1;
  }
  rang() { return this.ranking().map(p => [p.id, p.stars, p.wins, p.kills, p.dmg]); }
  ranking() { return this.helden().sort((a, b) => b.stars - a.stars || b.dmg - a.dmg); }
  _buy(p, id) {
    const it = ITEMS[id];
    if (!it || !imLaden(id, this.cfg.welt) || p.money < it.price || (it.runde && p.equip[id])) return false;
    p.money -= it.price; p.receipts.push(id);
    if (it.runde) p.equip[id] = 1; else p.inv[id] = (p.inv[id] || 0) + it.pack;
    return true;
  }
  _refund(p, id) {
    const i = p.receipts.lastIndexOf(id); if (i < 0) return false;
    p.receipts.splice(i, 1); p.money += ITEMS[id].price;
    if (ITEMS[id].runde) delete p.equip[id]; else p.inv[id] -= ITEMS[id].pack;
    return true;
  }
  _checkReady() {
    if ((this.phase === 'schuss' || this.phase === 'szene') && this.players.every(p => p.ready || p.ai >= 0 || !p.conn) && this.players.some(p => p.ai < 0 && p.conn)) this.timer = 0;
    if (this.phase === 'shop' && this.players.every(p => p.ready || p.ai >= 0 || !p.conn)) this.timer = Math.min(this.timer, 0.4);
  }

  /* --- Eingaben (lokal oder übers Netz, immer mit pid) -------------- */
  input(pid, i) {
    const t = this.sim && this.sim.tower(pid); if (!t || this.phase !== 'battle' || this.paused) return;
    if (Number.isFinite(i.ang)) t.ang = clamp(i.ang, -30, 210);
    if (Number.isFinite(i.pow)) t.pow = clamp(i.pow, 5, 100);
    if (ITEMS[i.weapon]) t.weapon = i.weapon;
    if (t.geist) { t.move = Number.isFinite(i.move) ? clamp(i.move, -1, 1) : 0; t.hoch = Number.isFinite(i.hoch) ? clamp(i.hoch, -1, 1) : 0; if (Math.abs(t.move) + Math.abs(t.hoch) > 0.1) this.spukT = 7; return; }   // Geister gleiten stufenlos
    t.move = i.move > 0 ? 1 : i.move < 0 ? -1 : 0; t.hoch = i.hoch > 0 ? 1 : i.hoch < 0 ? -1 : 0;
  }
  cmd(pid, name, ...a) {
    const p = this.player(pid); if (!p || (this.paused && this.phase === 'battle')) return;
    const t = this.sim && this.sim.tower(pid);
    switch (name) {
      case 'fire':
        if (t?.geist && this.phase === 'battle') { this.spukT = 7; this.sim.spuk(t); }
        else if (t && this.phase === 'battle') { this.input(pid, { ang: a[1], pow: a[2], weapon: a[0], move: t.move, hoch: t.hoch }); this.sim.fire(t, a[0]); if (this.sim.live) this.calm = 0; }
        break;
      case 'use': if (t?.geist && this.phase === 'battle') { this.spukT = 7; this.sim.drehe(t); } else if (t && this.phase === 'battle') this.sim.use(t, a[0]); break;
      case 'seil': if (t && !t.geist && this.phase === 'battle' && Number.isFinite(a[0])) this.sim.seil(t, clamp(a[0], -180, 360), [1, 2, 3].includes(a[1]) ? a[1] : 0); break;
      case 'zuend': if (t && this.phase === 'battle' && this.sim.welt) this.sim.zuend(t); break;
      case 'buy': if (this.phase === 'shop' && this._buy(p, a[0])) this._inv(p); break;
      case 'back': if (this.phase === 'shop' && this._refund(p, a[0])) this._inv(p); break;
      case 'ready': if (['shop', 'schuss', 'szene'].includes(this.phase) && p.ready !== !!a[0]) { p.ready = !!a[0]; this._roster(); this._checkReady(); } break;
      case 'team': if (this.phase === 'lobby' && this.cfg.teams === 1) { p.team = p.team === 1 ? 2 : 1; this._teile(); this._roster(); } break;
      case 'say': if (EMOTES[a[0]] && this.phase === 'battle') this.emit('say', pid, a[0]); break;
    }
  }

  /* --- Takt ----------------------------------------------------------- */
  tick(dt) {
    if (this.paused) return;
    dt = Math.min(dt, 0.25);
    if (this.phase === 'battle') {
      if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.scale = 1; }
      const sim = this.sim;
      if (!sim.live && !this.ending) { this.timer -= dt; if (this.timer <= 0) { sim.live = true; this.emit('go', Math.round((sim.floodAt - sim.t) * 10) / 10); } }
      // online nur noch Computer übrig und niemand spukt: zügig zu Ende, damit niemand lange zusehen muss
      if (this.spukT > 0) this.spukT -= dt;
      const rest = this.cfg.multi && !(this.spukT > 0) && sim.live && !this.ending && !this.players.some(p => p.ai < 0 && p.conn && sim.tower(p.id)?.alive);
      this.rate += ((rest ? 2.5 : 1) - this.rate) * Math.min(1, dt * 4);
      this.acc = Math.min(this.acc + dt * this.tempo, 0.2);
      if (this.calm > 0 && sim.live) this.calm -= dt;   // allererste Partie: die Computer warten auf deinen ersten Schuss
      while (this.acc >= TICK) {
        this.acc -= TICK;
        if (!(this.calm > 0)) for (const p of this.players) if (p.bot) {
          const t = sim.tower(p.id);
          if (t) p.bot.update(sim, t, this.cfg.attract ? ATTRACT_INV : p.inv, TICK, { fire: id => sim.fire(t, id), use: id => sim.use(t, id), seil: a => sim.seil(t, a), zuend: () => sim.zuend(t) });
        }
        sim.step();
        if (sim.out.length) { const o = sim.out; sim.out = []; for (const ev of o) this._relay(ev); }
      }
      if (sim.over && !this.ending) this._finishRound();
      if (this.ending) { this.timer -= dt; if (this.timer <= 0) this._nachlese(); }
    } else if (this.phase === 'schuss') {
      this.timer -= dt; if (this.timer <= 0) this._afterRound();
    } else if (this.phase === 'szene') {
      this.timer -= dt; if (this.timer <= 0) this._szeneAus();
    } else if (this.phase === 'shop') {
      this.timer -= dt; if (this.timer <= 0) this.nextRound();
    }
  }
  _relay(ev) {
    this.onEvent(ev);
    if (ev[0] === 'boom' && ev[4] === 'sonne') { this.scale = 0.35; this.slowT = 0.7; }
    // Computergegner reden auch
    if (ev[0] === 'dmg' && ev[2] > 24 && Math.random() < (this.L ? 0.15 : 0.3)) {
      const a = this.player(ev[3]), b = this.player(ev[1]);
      if (b && b.ai >= 0 && Math.random() < 0.5) this.emit('say', b.id, Math.random() < 0.5 ? 1 : 2);
      else if (a && a.ai >= 0 && a !== b) this.emit('say', a.id, Math.random() < 0.6 ? 4 : 3);
    }
  }

  /* Gleiche Leute, neue Partie */
  reset() {
    this.L = null; this.players = this.players.filter(p => !p.fig); this.phase = 'lobby'; this.round = 0; this.sim = null; this.roundEv = null; this.ending = false;
    for (const p of this.players) Object.assign(p, { money: this.cfg.start, inv: { ...START_KIT }, equip: {}, receipts: [], stars: 0, kills: 0, dmg: 0, wins: 0, stat: { ...STAT0 }, ready: false });
    this.players = this.players.filter(p => p.conn); this.krone = this.narr = -1; this.punkte = [0, 0, 0]; this.regeln = []; this.brav = 0;
    this.fillBots(); for (const p of this.players) this._inv(p); this.emit('phase', 'lobby', 0);
  }

  /* --- Speichern (nur Einzelspiel, zwischen den Runden) -------------- */
  save() {
    return { cfg: this.cfg, round: this.round, punkte: this.punkte, regeln: this.regeln, players: this.players.map(({ bot, receipts, ...p }) => p) };
  }
  static load(s, onEvent) {
    const m = new Match(s.cfg, onEvent); m.round = s.round; m.punkte = s.punkte || [0, 0, 0]; m.regeln = s.regeln || [];
    m.players = s.players.map(p => ({ ...p, team: p.team || 0, rSpuk: 0, rExtra: 0, stat: { ...STAT0, ...p.stat }, receipts: [], bot: p.ai >= 0 ? new Bot(p.ai) : null }));
    return m;
  }
  resumeShop() {
    this.emit('cfg', this._cfg()); this._roster(); this.phase = 'shop'; this.timer = 1e9;
    for (const p of this.players) { p.ready = p.ai >= 0; this._inv(p); }
    this.emit('phase', 'shop', 0);
  }
}
const ATTRACT_INV = { drilling: 9, hopser: 9, fass: 9, brummer: 9, regen: 9, nase: 9, luftpost: 1, feuer: 9, beben: 9, lanze: 9, maulwurf: 9, strudel: 1, frost: 9 };

/* Was jedes Gerät über die Partie weiß. Wird nur aus Ereignissen gefüttert. */
class Model {
  constructor() { this.cfg = {}; this.players = []; this.invs = {}; this.phase = 'lobby'; this.phaseEnd = 0; this.round = 0; this.live = false; this.last = null; this.final = null; this.preise = []; this.schuss = null; this.uid = ''; this.regel = ''; this.krone = this.narr = -1; this.punkte = [0, 0, 0]; this.siegteam = 0; this.szene = null; this.alle = null; this.welt = 0; }
  get me() { return this.uid ? this.players.find(p => p.uid === this.uid) || null : null; }
  player(id) { return this.players.find(p => p.id === id); }
  apply(ev) {
    switch (ev[0]) {
      case 'cfg': this.cfg = ev[1]; break;
      case 'roster':
        this.players = ev[1].map(r => ({ id: r[0], uid: r[1], name: r[2], color: r[3], design: r[4], ai: r[5], conn: !!r[6], ready: !!r[7], stars: r[8], kills: r[9], dmg: r[10], wins: r[11], team: r[12] || 0, fig: r[13] || '' }));
        break;
      case 'inv': this.invs[ev[1]] = { money: ev[2], inv: { ...ev[3] }, equip: { ...ev[4] } }; break;
      case 'amm': if (this.invs[ev[1]]) this.invs[ev[1]].inv[ev[2]] = ev[3]; break;
      case 'round': this.round = ev[1]; this.live = false; this.last = null; this.welt = ev[10] || 0; this.regel = ev[7] || ''; this.krone = ev[8] ?? -1; this.narr = ev[9] ?? -1; break;
      case 'hut': this.krone = ev[1]; this.narr = ev[2]; break;
      case 'phase': this.phase = ev[1]; this.phaseEnd = ev[2] ? performance.now() + ev[2] * 1000 : 0; break;
      case 'go': this.live = true; break;
      case 'end': this.live = false; this.last = { winner: ev[1], rows: ev[2], team: ev[3] || 0 }; this.punkte = [...(ev[4] || [0, 0, 0])]; break;
      case 'final': this.final = ev[1]; this.preise = ev[2] || []; this.siegteam = ev[3] || 0; this.punkte = [...(ev[4] || [0, 0, 0])]; this.alle = ev[5] || null; break;
      case 'schuss': this.schuss = ev[1]; break;
      case 'szene': this.szene = ev[1]; break;
      case 'wetter': this.regel = ev[1]; break;
      case 'sync': {   // voller Abgleich nach Beitritt oder Funkloch
        const s = ev[1]; this.apply(['cfg', s.c]); this.apply(['roster', s.r]);
        this.round = s.n; this.live = !!s.live; this.last = null; this.punkte = s.tp || [0, 0, 0]; if (s.ro) { this.welt = s.ro[10] || 0; this.regel = s.ro[7] || ''; this.krone = s.ro[8] ?? -1; this.narr = s.ro[9] ?? -1; } if (s.f) { this.final = s.f; this.preise = s.fp || []; this.siegteam = s.ft || 0; this.alle = s.fs || null; } if (s.b) this.schuss = s.b; if (s.sz) this.szene = s.sz;
        this.phase = s.p; this.phaseEnd = s.pe ? performance.now() + s.pe : 0; break;
      }
    }
  }
}
