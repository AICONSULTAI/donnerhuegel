'use strict';
/* Das Abenteuer „Der geklaute Donner“: fünf Kapitel für zwei bis vier Helden. Ist nur ein Mensch da, hilft Krümel, ein Computerturm.
   Hier stehen Drehbuch, Aufgaben und alles, was in der Schlacht anders läuft: Wiederaufbau, Doppelwumms, Nachschub, Endgegner.
   Läuft beim Gastgeber (Match, Sim); Texte und Figuren kennt jedes Gerät, übers Netz gehen nur Nummern. */

/* c: Lieblingsfarbe, falls kein Held sie trägt · d: Bauart */
const FIGUR = {
  oma:   { n: 'Oma Kanone',     c: 6, d: 0 },
  bumm:  { n: 'Baron Bumm',     c: 4, d: 4 },
  zack:  { n: 'Graf Zack',      c: 3, d: 1 },
  franz: { n: 'Schiefer Franz', c: 2, d: 3 },
  knurr: { n: 'Knurrfried',     c: 7, d: 5 },
  trutz: { n: 'Tante Trutz',    c: 5, d: 2 },
  ali1:  { n: 'Normaler Turm',  c: 3, d: 4 },
  ali2:  { n: 'Auch ein Turm',  c: 5, d: 2 },
};
const HELFER = ['Krümel', 'Brösel'];
const HELDEN = 4;   // so viele passen hinein; unter zweien füllt der Computer auf
/* Je mehr Helden, desto zäher die Truppe. lp: Leben, lad: Ladezeit, oma: Omas Leben; für 2, 3 und 4 Helden */
const MEUTE = [{ lp: 1, lad: 1, oma: 1 }, { lp: 1.6, lad: 0.8, oma: 1 }, { lp: 2.3, lad: 0.68, oma: 1.1 }];
const GRAD = [[0, 'Gemütlich'], [1, 'Normal'], [2, 'Knackig']];
/* lp: Leben und lad: Ladezeit der Schurken je Schwierigkeit */
const GRADE = [{ lp: 0.75, lad: 1.35 }, { lp: 1, lad: 1.1 }, { lp: 1.3, lad: 0.95 }];
/* bau: Sekunden, bis ein umgepusteter Held wieder steht · nah/schnell: Hilft ein anderer daneben mit, geht es schneller
   treffer: so viel spart ein Treffer der Geisterbombe · frist: so kurz nacheinander müssen zwei treffen · pause: bis zum nächsten */
const TEAMWERK = { bau: 20, nah: 150, schnell: 2.5, treffer: 3, frist: 2.8, pause: 9, d: 34, r: 62 };

/* reihe: Startplätze von links nach rechts, h Held, o Oma, g Schurke (in der Reihenfolge der Truppe), - Schurke, der erst später kommt; drei oder vier Helden rücken bei hh dazu, oder es gibt für sie eine eigene Reihe
   ziel: weg (alle abräumen) | huhn | zeit (Oma beschützen) | ufo | boss · soll: so viele, für 2, 3 und 4 Helden · rueck: Sekunden, bis Schurken wiederkommen
   bonus: dritter Stern. zeit: höchstens so viele Sekunden · oma: so viel Leben übrig · wumms: so viele Doppelwumms */
const KAPITEL = [null,
  {
    n: 'Die große Stille', biome: 'wiese', style: 'sanft', reihe: 'hhgg', ziel: 'weg', bonus: { zeit: 80 },
    truppe: [{ f: 'zack', lp: 1.2, lv: 1, inv: { drilling: 3, hopser: 2 } }, { f: 'franz', lp: 1.1, lv: 1, inv: { fass: 3, brummer: 1 } }],
    auftrag: 'Räumt Graf Zack und Schiefer Franz ab.', kurz: 'Räumt die zwei ab',
    vor: [
      ['oma', 'Guten Morgen, {alle}. Hört ihr das?'], ['h1', 'Nö. Ich höre gar nichts.'],
      ['oma', 'Eben! Auf dem Donnerhügel donnert es nicht mehr. Jemand hat unseren Donner geklaut!'],
      ['zack', 'Wir waren’s nicht. Und der Sack da hinten brummt schon immer so.'], ['franz', 'Zack! Klappe!'], ['oma', 'Aha. Pustet mir die zwei vom Hügel!'],
    ],
    nach: [['zack', 'Autsch! Ist ja gut, der Baron war’s. Baron Bumm hat den Donner!'], ['oma', 'Der Bumm! Dem hab ich das Schießen beigebracht. War wohl ein Fehler.']],
    nieder: [['franz', 'Umgepustet! Und jetzt Ruhe, wir haben Mittagspause.'], ['oma', 'Schießt auf denselben! Treffen zwei von euch kurz nacheinander, macht es Doppelwumms.']],
    funk: [[7, 'franz', 'zielen'], [24, 'zack', 'reden']],
  },
  {
    n: 'Gackernder Donner', biome: 'abend', style: 'sanft', regel: 'huehner', huehner: 14, reihe: 'hhgg', ziel: 'huhn', soll: [25, 30, 35], rueck: 10, bonus: { zeit: 75 },
    truppe: [{ f: 'knurr', lp: 1.2, lv: 1, inv: { hopser: 3, brummer: 3 } }, { f: 'zack', lp: 1, lv: 1, inv: { drilling: 3 } }],
    auftrag: 'Scheucht {n} Hühner auf. Ein Knall daneben reicht.', kurz: 'Hühner',
    vor: [
      ['oma', 'Der Sack vom Baron hat ein Loch. Und Knurrfrieds Hühner haben die Donnerkörner aufgefressen.'], ['h2', 'Deshalb rülpsen die so laut!'],
      ['oma', 'Scheucht sie auf, dann kommt der Donner wieder raus. Oben oder unten, fragt nicht.'], ['knurr', 'Finger weg von meinen Mädels! Die legen gerade so schöne Kracher!'],
    ],
    nach: [['knurr', 'Meine armen Hühner! Berta redet nicht mehr mit mir.'], ['oma', 'Immerhin ein halber Eimer Donner. Den Rest hat der Baron. Ab in die Berge!']],
    nieder: [['knurr', 'Berta, Hilde, Gisela: Applaus, bitte!'], ['oma', 'Auf die Hühner, Kinder, nicht auf den Knurrfried! Und fliegt eins los, geht in Deckung.']],
    funk: [[8, 'knurr', 'berta'], [32, 'knurr', 'lege']],
  },
  {
    n: 'Oma macht Tee', biome: 'frost', style: 'tafel', reihe: ['ghohgg', 'ghohhgg', 'ghhohhgg'], ziel: 'zeit', soll: [75, 75, 75], rueck: 8, bonus: { oma: 0.5 },
    truppe: [{ f: 'oma', lp: 1.6, lv: 1, inv: { drilling: 3 } }, { f: 'trutz', lp: 1, lv: 1, inv: { brummer: 4, beben: 1 } }, { f: 'franz', lp: 0.8, lv: 1, inv: { fass: 4 } }, { f: 'zack', lp: 0.8, lv: 1, inv: { drilling: 4 } }],
    auftrag: 'Beschützt Oma, bis der Tee fertig ist.', kurz: 'Tee fertig in',
    vor: [
      ['oma', 'Puh, meine Knie. Ich bleib hier stehen und koche uns einen Tee.'], ['trutz', 'Da ist ja die alte Kanone! Der Baron zahlt einen Taler für jeden Ziegel.'],
      ['h1', 'Oma, hinter dir!'], ['oma', 'Vor mir auch, Schätzchen. Haltet sie mir vom Leib, bis das Wasser kocht.'],
    ],
    nach: [['oma', 'So. Pfefferminz. Wer will?'], ['trutz', 'Ich geb auf. Krieg ich auch eine Tasse?']],
    nieder: [['trutz', 'Feierabend, Oma!'], ['oma', 'Ich bin nicht umgefallen. Ich hab mich hingelegt. Räumt zuerst ab, wer mir am nächsten steht!']],
    funk: [[9, 'oma', 'wasser'], [30, 'trutz', 'ziegel'], [52, 'oma', 'ziehen']],
  },
  {
    n: 'Ganz normale Türme', biome: 'nacht', style: 'kessel', regel: 'mond', reihe: 'hhgg', ziel: 'ufo', soll: [3, 4, 5], rueck: 15, bonus: { zeit: 110 },
    truppe: [{ f: 'ali1', lp: 1.2, lv: 1, inv: { frost: 2, lanze: 2 } }, { f: 'ali2', lp: 1.1, lv: 1, inv: { disco: 2, brummer: 2 } }],
    auftrag: 'Schießt {n} UFOs ab.', kurz: 'UFOs',
    vor: [
      ['ali1', 'Guten Abend, Mitmenschen. Ich bin ein normaler Turm aus Stein und Fleisch.'], ['ali2', 'Ich auch. Wir mögen Wetter und Kartoffeln.'], ['h2', 'Die haben Antennen.'],
      ['oma', 'Und {n} fliegende Untertassen! Die wollen unseren Donner als Klingelton. Holt sie runter!'], ['oma', 'Aber sachte: Hier oben fliegt alles doppelt so weit.'],
    ],
    nach: [['ali1', 'Dieser Planet bekommt von uns einen Stern. Einen.'], ['oma', 'Da, am Vulkan brennt noch Licht. Das ist der Baron!']],
    nieder: [['ali2', 'Wir nehmen euch mit. Als Vasen.'], ['oma', 'Wenn das UFO jemanden hochzieht, steht es still. Dann drauf!']],
    funk: [[7, 'ali1', 'piep'], [26, 'ali2', 'lachen']],
  },
  {
    n: 'Baron Bumm', biome: 'glut', style: 'sanft', reihe: 'hhg--', platz: 2, ziel: 'boss', rueck: 24, bonus: { wumms: 5 },
    truppe: [{ f: 'bumm', lp: 6.5, lv: 1, lad: 0.8, riese: true, inv: { brummer: 9, hopser: 9, beben: 3, regen: 3 } }, { f: 'zack', lp: 0.8, lv: 1, inv: { drilling: 4 } }, { f: 'franz', lp: 0.8, lv: 1, inv: { fass: 4 } }],
    auftrag: 'Pustet Baron Bumm um. Am besten mit Doppelwumms.', kurz: 'Baron Bumm',
    vor: [
      ['bumm', 'Wer hämmert da? Es ist erst halb zwölf!'], ['h1', 'Gib den Donner zurück!'], ['bumm', 'Niemals! Zum ersten Mal seit vierzig Jahren schlafe ich durch!'],
      ['oma', 'Kinder, der ist groß geworden. Immer schön zu zweit drauf!'],
    ],
    nach: [
      ['bumm', 'Ist ja gut, ist ja gut! Ich wollte doch nur mal ausschlafen.'], ['oma', 'Dann kauf dir Ohrstöpsel, Junge.'], ['bumm', '… Die gibt es?'],
      ['h2', 'Psst! Hört ihr das?', 'donner'], ['oma', 'Da ist er wieder. Herrlich. Und jetzt: Tee.'],
    ],
    nieder: [['bumm', 'Gute Nacht.'], ['oma', 'Ruft er Zack und Franz, räumt erst die zwei ab. Und bleibt nicht auf einem Fleck stehen!']],
    funk: [[8, 'bumm', 'psst'], [30, 'bumm', 'wecker']],
  },
];
const KAPITEL_N = KAPITEL.length - 1;
const jeHelden = (l, n) => l[clamp(n, 2, HELDEN) - 2];
const ZAHLWORT = { 3: 'drei', 4: 'vier', 5: 'fünf' };
/* Texte mit der passenden Zahl: {n} hängt davon ab, wie viele Helden losziehen */
const mitZahl = (t, k, n) => { const s = KAPITEL[k].soll && jeHelden(KAPITEL[k].soll, n); return t.replace('{n}', ZAHLWORT[s] || s); };
/* Startplätze eines Kapitels: die Reihe und auf wie viele Plätze sie sich verteilt */
const plaetze = (K, n) => { const r = Array.isArray(K.reihe) ? jeHelden(K.reihe, n) : K.reihe.replace('hh', 'h'.repeat(n)); return [r, K.platz ? n + K.platz : r.length]; };
/* Was in der Schlacht gerufen wird */
const SPRUCH = {
  zielen: 'Hilfe, die zielen ja!', reden: 'Können wir reden?', berta: 'Berta, lauf!', lege: 'Das sind Legehennen!', wasser: 'Das Wasser summt schon.', ziegel: 'Meins! Alles meins!', ziehen: 'Muss nur noch ziehen.',
  kratzer: 'Nur ein Kratzer!', piep: 'Piep. Ich meine: Hallo.', lachen: 'Haha. Ich lache wie ein Turm.', psst: 'Pssst!', wecker: 'Ich will meinen Wecker verklagen!', rufen: 'Zack! Franz! Rausschmeißen!', donner: 'Dann eben Donnerwetter!',
  da: 'Da bin ich wieder!', neu: 'Hab ich was verpasst?', wieder: 'Ich bin noch nicht fertig!', jawohl: 'Komme schon, Chef!', auch: 'Ich auch!',
};
/* Lieblingsfarbe, oder die nächste, die noch keiner trägt */
const figFarbe = (id, belegt) => { for (let i = 0; i < COLORS.length; i++) { const c = (FIGUR[id].c + i * 3) % COLORS.length; if (!belegt.includes(c)) return c; } return FIGUR[id].c; };
const kapitelTaler = k => (k > 1 ? 700 + (k - 1) * 900 : 0);   // Startgeld für alle, die nicht vorn anfangen

/* ---------------------------------------------------------------- Ablauf --- */
Object.assign(Match.prototype, {
  helden() { return this.players.filter(p => !p.fig); },
  /* Zwei bis vier Helden. Ist nur ein Mensch da, springt ein Computer ein */
  _helden() {
    this.players = this.players.filter(p => !p.fig); const da = this.players.filter(p => p.ai < 0).length; let bots = this.players.filter(p => p.ai >= 0);
    while (bots.length > Math.max(0, 2 - da)) { this.players = this.players.filter(p => p !== bots.at(-1)); bots.pop(); }
    while (bots.length < 2 - da) { bots.push(this.addPlayer({ name: HELFER.find(n => !this.players.some(p => p.name === n)), ai: 1 })); }
    for (const p of this.players) p.team = 1; this._roster();
  },
  /* Freunde, die später kommen, übernehmen den Computerhelden oder ziehen als dritter und vierter Held mit */
  _springtEin(uid, name, peer, color, design) {
    const p = this.players.find(q => q.ai >= 0 && !q.fig); if (!p) return this._dazu(uid, name, peer, color, design);
    p.ai = -1; p.bot = null; p.uid = uid; p.peer = peer; p.name = this._free(String(name || 'Turm').slice(0, 14), p); p.ready = false; return p;
  },
  _dazu(uid, name, peer, color, design) {
    if (this.phase === 'final' || this.helden().length >= HELDEN) return null; const reich = Math.max(0, ...this.helden().map(q => q.money)), p = this.addPlayer({ uid, name, peer, color, design }); if (!p) return null; if (this.phase === 'lobby') return p;
    p.money = Math.max(p.money, reich); Object.assign(p, { plus: 1, flink: 1 }); const s = this.sim; if (this.phase !== 'battle' && this.phase !== 'szene') return p;
    p.equip.beine = 1; const H = s.towers.filter(t => t.held && t.alive), x = Math.round(H.length ? H.reduce((a, t) => a + t.x, 0) / H.length : s.W / 2), t = s.dazu(p, x); if (this.phase === 'szene') { s.auf(t, x, 1); Object.assign(t, { y: s.terrain.foot(t.x, 22), air: false, chute: false, shield: 0, cool: 0 }); } return p;
  },
  _abenteuer() {
    const k = clamp(this.cfg.kapitel || 1, 1, KAPITEL_N); this.L = { k, versuch: 0, wieder: false, alle: {}, art: '', sterne: [0, 0, 0], t: 0 }; this.round = k;
    for (const p of this.helden()) p.money += kapitelTaler(k); if (k > 1) this._laden(); else this._szene('vor');
  },
  /* Neues Gelände, neue Truppe. Danach steht alles auf dem Hügel und wartet. */
  _aufstellen() {
    const L = this.L, K = KAPITEL[L.k], G = GRADE[this.cfg.level] || GRADE[1], zahl = this.helden().length, M = jeHelden(MEUTE, zahl); this.round = L.k; this.krone = this.narr = -1; this.players = this.players.filter(p => !p.fig);
    const belegt = this.players.map(p => p.color), ids = this.players.map(p => p.id);
    for (const g of K.truppe) {
      let id = 0; while (ids.includes(id)) id++; ids.push(id); const F = FIGUR[g.f], gut = g.f === 'oma', color = figFarbe(g.f, belegt), ai = gut ? 1 : clamp(g.lv + this.cfg.level - 1, 0, 2); belegt.push(color);
      this.players.push({ id, uid: '', name: F.n, color, design: F.d, team: gut ? 1 : 2, fig: g.f, ai, peer: '', conn: true, ready: true, money: 0, inv: { ...g.inv }, equip: {}, receipts: [], stars: 0, kills: 0, dmg: 0, wins: 0, rDmg: 0, rKills: 0, rSpuk: 0, rExtra: 0, stat: { ...STAT0 }, bot: new Bot(ai),
        plus: g.lp * (gut ? Math.max(1, G.lp) * M.oma : G.lp * M.lp), flink: gut ? 1.6 : G.lad * (g.lad || 1) * M.lad, riese: g.riese });
    }
    const H = this.helden(); for (const p of H) { Object.assign(p, { rDmg: 0, rKills: 0, rSpuk: 0, rExtra: 0, ready: false, receipts: [], plus: 1 + Math.min(0.6, L.versuch * 0.12), flink: 1 }); p.equip.beine = 1; if (p.bot) p.bot = new Bot(p.ai >= 0 ? p.ai : 1); }
    const [reihe, n] = plaetze(K, zahl), W = worldWidth(n), seed = (Math.random() * 2 ** 31) | 0, frei = { h: [], o: [], g: [] }; [...reihe].forEach((z, i) => z !== '-' && frei[z].push(z === 'g' && n > reihe.replaceAll('-', '').length ? n - 1 : i));
    const platz = this.players.map(p => frei[p.fig === 'oma' ? 'o' : p.fig ? 'g' : 'h'].shift() ?? -1);
    Object.assign(L, { t: 0, n: 0, soll: K.soll ? jeHelden(K.soll, zahl) : 0, fiel: 0, wumms: 0, wummsT: 0, treff: new Map(), stufe: 0, erster: 0, offen: null, funk: [...(K.funk || [])], vorrat: H.map(p => [p.id, { ...p.inv }]), oma: this.players.find(p => p.fig === 'oma')?.id ?? -1, boss: this.players.find(p => p.riese)?.id ?? -1, not: 0, ursache: '' });
    this.sim = new Sim({ seed, W, style: K.style, players: this.players, bank: this, regel: K.regel || '', huehner: (K.huehner || 0) + (K.huehner ? (zahl - 2) * 4 : 0), ufo: false, hp: this.cfg.hp, floodAt: 1e5, wind0: Math.round(rand(-18, 18)), story: { n, platz } });
    if (K.ziel === 'ufo') this.sim.ufoT = 7; this._ziel();
    this.scale = this.rate = 1; this.slowT = this.spukT = 0; this.ending = false; this.best = null; this.roundEv = ['round', L.k, seed, K.biome, K.style, W, n, K.regel || '', -1, -1];
    for (const p of this.players) this._inv(p); this._roster(); this.emit(...this.roundEv);
  },
  /* Zwischen den Gefechten wird geredet: vor dem Kapitel, nach dem Sieg, nach der Niederlage */
  _szene(art) {
    const L = this.L, neu = art === 'vor' ? this._aufstellen() : this._aufraeumen(art === 'nach'); L.art = art; this.phase = 'szene'; this.timer = this.cfg.multi ? 75 : 1e9;
    for (const p of this.players) p.ready = !p.conn || p.ai >= 0; this._roster(); this.emit('szene', this._szeneDaten()); this.emit('phase', 'szene', this.cfg.multi ? this.timer : 0); for (const t of neu || []) this.emit('auf', t.id, Math.round(t.x), Math.round(t.y)); this._checkReady();
  },
  /* Nach dem Gefecht fliegt nichts mehr. Nach einem Sieg krabbeln alle zerzaust aus den Trümmern, und der Baron ist wieder so groß wie die anderen. */
  _aufraeumen(gut) {
    const s = this.sim, neu = []; s.shots.length = 0; s.ufo = null;
    for (const t of s.towers) {
      if (!t.alive && gut && t.rx > 0) { Object.assign(t, { alive: true, geist: false, x: s._trocken(t.rx, t), rx: 0, bau: 0, hilfe: false, hp: Math.round(t.maxHp * 0.3) }); neu.push(t); }
      if (t.alive) { Object.assign(t, { y: Math.min(s.terrain.foot(t.x, 22), s.water), vx: 0, vy: 0, air: false, jump: false, chute: false, frozen: 0, tanz: 0, ufo: false, cool: 0 }); if (gut) t.gr = t.stamm = 0; }
    } return neu;
  },
  _szeneDaten() { const L = this.L; return [L.art, L.k, L.sterne, L.versuch, Math.round(L.t)]; },
  _szeneAus() {
    const L = this.L;
    if (L.art === 'vor') { this._gefecht(); return; }
    if (L.art === 'nach') { if (L.k >= KAPITEL_N) { this._schluss(); return; } L.k++; L.versuch = 0; L.wieder = false; } else L.wieder = true;
    this._laden();
  },
  _gefecht() { this.phase = 'battle'; this.timer = 4.2; this.emit('phase', 'battle', this.timer); },
  /* aus dem Zeughaus: beim zweiten Versuch ohne Vorrede */
  _weiter() { if (this.L.wieder) { this._aufstellen(); this._gefecht(); } else this._szene('vor'); },

  /* --- in der Schlacht ------------------------------------------------ */
  /* nach jedem Zeitschritt: Wer steht wieder auf, ist das Ziel erreicht? */
  lage(sim, dt) {
    const L = this.L, K = KAPITEL[L.k], H = sim.towers.filter(t => t.held), wach = H.filter(t => t.alive), boese = sim.towers.filter(t => t.team === 2); L.t += dt; L.wummsT -= dt;
    if (!wach.length) { this._aus(2, 'alle'); return; }
    if (L.oma >= 0) { const o = sim.tower(L.oma); if (!o.alive) { this._aus(2, 'oma'); return; } if (!L.not && o.hp < o.maxHp * 0.5) { L.not = 1; this._sag('oma', 'kratzer'); } }
    for (const t of sim.towers) if (!t.alive && t.bau > 0) {
      t.hilfe = t.held && wach.some(o => o !== t && !o.air && Math.abs(o.x - t.rx) < TEAMWERK.nah); t.bau = Math.max(0, t.bau - dt * (t.hilfe ? TEAMWERK.schnell : 1)); if (t.bau) continue;
      if (t.held) { sim.auf(t, t.geist ? t.x : t.rx, t.neu ? 1 : 0.6); this.emit('sag', t.id, t.neu ? 'neu' : 'da'); t.neu = false; } else { const p = this.player(t.id), g = K.truppe.find(q => q.f === p.fig), erst = t.x < -100; p.inv = { ...g.inv }; sim.auf(t, t.rx, 0.75, true); if (erst || Math.random() < 0.5) this.emit('sag', t.id, !erst ? 'wieder' : L.erster ? 'auch' : 'jawohl'); if (erst) L.erster = 1; }
    }
    if (L.offen) { const { t, von } = L.offen; L.offen = null; if (t.alive) { L.wumms++; L.wummsT = TEAMWERK.pause; sim.wumms(t, von); } }
    while (L.funk.length && L.t > L.funk[0][0]) { const [, wer, key] = L.funk.shift(); this._sag(wer, key); }
    if (K.ziel === 'ufo' && !sim.ufo && sim.ufoT === Infinity) sim.ufoT = 4.5;
    if (K.ziel === 'boss') this._boss(sim, sim.tower(L.boss));
    this._ziel(); const fertig = { weg: () => !boese.some(t => t.alive), huhn: () => L.n >= L.soll, zeit: () => L.t >= L.soll, ufo: () => L.n >= L.soll, boss: () => !sim.tower(L.boss).alive }[K.ziel]; if (fertig()) this._aus(1);
  },
  /* Fortschritt [Stand, Soll], geht mit jedem Schnappschuss mit */
  _ziel() {
    const L = this.L, K = KAPITEL[L.k], s = this.sim, b = K.ziel === 'boss' && s.tower(L.boss), boese = s.towers.filter(t => t.team === 2);
    s.ziel = K.ziel === 'weg' ? [boese.filter(t => !t.alive).length, boese.length] : K.ziel === 'zeit' ? [Math.min(L.soll, Math.floor(L.t)), L.soll] : b ? [Math.ceil((b.hp / b.maxHp) * 100), 100] : [Math.min(L.n, L.soll), L.soll];
  },
  _aus(team, ursache = '') {
    const s = this.sim, L = this.L, a = s.towers.filter(t => t.alive && (team === 1 ? t.held : t.team === 2)).sort((p, q) => q.hp - p.hp)[0]; s.over = true; s.siegteam = team; L.ursache = ursache;
    s.winner = team === 1 && L.oma >= 0 ? L.oma : a ? a.id : -1;
  },
  /* unter zwei Dritteln ruft er Hilfe, unter einem Drittel lässt er es Steine regnen */
  _boss(sim, b) {
    const L = this.L, k = b.hp / b.maxHp; if (!b.alive) return;
    if (L.stufe < 1 && k < 0.66) { L.stufe = 1; this._sag('bumm', 'rufen'); sim.towers.filter(t => t.team === 2 && t !== b).forEach((t, i) => { t.bau = 1.6 + i * 1.2; t.rx = Math.round(clamp(b.x + (i ? -330 : -170), 60, sim.W - 60)); }); }
    if (L.stufe < 2 && k < 0.33) { L.stufe = 2; this._sag('bumm', 'donner'); sim.regel = 'meteor'; sim.meteorT = 2; this.roundEv[7] = 'meteor'; this.emit('wetter', 'meteor'); }
  },
  _sag(fig, key) { const p = this.players.find(q => q.fig === fig); if (p && this.sim.tower(p.id)?.alive) this.emit('sag', p.id, key); },
  /* Treffen zwei Helden kurz nacheinander denselben Schurken, schlägt der Blitz ein */
  _treff(src, dst, cause) {
    const L = this.L, s = this.sim, a = s.tower(src), b = s.tower(dst); if (!a?.held || b?.team !== 2) return;
    if (cause === 'spuk') { if (a.bau > 0) a.bau = Math.max(0.1, a.bau - TEAMWERK.treffer); return; } if (!a.alive || cause === 'wumms') return;
    s.fokus = dst; const v = L.treff.get(dst); if (v && v.src !== src && L.t - v.t < TEAMWERK.frist && L.wummsT <= 0 && !L.offen) L.offen = { t: b, von: a }; L.treff.set(dst, { src, t: L.t });
  },
  _gefallen(dst) {
    const t = this.sim.tower(dst), K = KAPITEL[this.L.k]; if (!t) return;
    if (t.held) { this.L.fiel++; t.bau = TEAMWERK.bau; } else if (t.team === 2) t.bau = t.id === this.L.boss ? 0 : K.rueck || 0;
  },

  /* --- danach --------------------------------------------------------- */
  _abschluss() {
    const s = this.sim, L = this.L, K = KAPITEL[L.k], gut = s.siegteam === 1, B = K.bonus; this.ending = true; this.timer = gut ? 4.6 : 3.8; this.slowT = 1.5; this.scale = 0.28; L.sterne = [0, 0, 0];
    if (gut) { const oma = L.oma >= 0 && s.tower(L.oma); L.sterne = [1, L.fiel ? 0 : 1, (B.zeit ? L.t <= B.zeit : B.oma ? oma.hp >= oma.maxHp * B.oma : L.wumms >= B.wumms) ? 1 : 0]; L.alle[L.k] = L.sterne.reduce((a, b) => a + b); }
    else { L.versuch++; for (const [id, inv] of L.vorrat) { const p = this.player(id); if (p) for (const [k, n] of Object.entries(inv)) p.inv[k] = Math.max(p.inv[k] || 0, n); } }   // was verschossen wurde, liegt für den nächsten Versuch wieder da
    const lohn = gut ? 500 + 100 * L.alle[L.k] : 200, rows = this.helden().map(p => { p.money += lohn; p.equip = { beine: 1 }; if (gut) p.wins++; return [p.id, p.rDmg, p.rKills, lohn]; });
    this.emit('end', s.winner, rows, s.siegteam, [0, 0, 0]); this._roster();
  },
  _schluss() { this.phase = 'final'; this.players = this.helden(); this._roster(); this.emit('phase', 'final', 0); this.emit('final', this.rang(), this.preise(), 1, [0, 0, 0], this.L.alle); },
});

/* --------------------------------------------------------------- Schlacht --- */
Object.assign(Sim.prototype, {
  /* Ein neuer Held mitten im Gefecht: schwebt gleich am Fallschirm ein */
  dazu(p, x) { const t = this._turm(p, -600, false); t.rx = x; t.bau = 1.5; t.neu = true; this.towers.push(t); return t; },
  /* Ein Turm steht wieder: am Fallschirm, mit einem Teil seines Lebens. Schurken kommen von ganz oben. */
  auf(t, x, teil, vonOben) {
    x = this._trocken(x, t); const g = this.terrain.foot(x, 22), y = vonOben ? g - 430 : Math.min(t.geist ? t.y : g - 200, g - 90), neu = t.geist || t.held;
    Object.assign(t, { alive: true, geist: false, bau: 0, hilfe: false, hp: Math.round(t.maxHp * teil), x, y, vx: 0, vy: 0, air: true, jump: false, chute: true, fallFrom: y, move: 0, cool: 1, coolMax: 1, steam: 100, frozen: 0, acc: 0, lastHit: -1, gr: t.stamm, grT: t.stamm ? Infinity : 0, legs: t.beine, tanz: 0, ufo: false, rx: 0 });
    if (neu) { t.shield = 60; t.shieldT = 5; this.emit('shield', t.id, 1); } this.emit('auf', t.id, Math.round(x), Math.round(y));
  },
  /* der nächste trockene Platz, auf dem noch keiner steht */
  _trocken(x, t) {
    for (let d = 0; d < this.W; d += 24) for (const s of d ? [1, -1] : [1]) { const q = x + d * s; if (q > 50 && q < this.W - 50 && this.terrain.foot(q, 22) < this.water - 34 && !this.towers.some(o => o !== t && o.alive && Math.abs(o.x - q) < 84)) return q; } return clamp(x, 50, this.W - 50);
  },
  wumms(t, von) {
    const y = t.y - 46 * WUCHS[t.gr][0]; this._salve(von, 'wumms'); this.emit('wumms', Math.round(t.x), Math.round(y), t.id, this.nr);
    this.explode(t.x, y, TEAMWERK.r, TEAMWERK.d, 'wumms', von.id); this.nr = 0;
  },
  /* Worauf ein Computerturm gerade lieber schießt als auf Gegner */
  beute(me) {
    const u = this.ufo && this.ufo.st < 4 ? this.ufo : null; if (!this.story) return u && Math.random() < 0.2 ? { x: u.x + u.vx * 0.6, y: u.y } : null; if (!me.held) return null;
    if (u && Math.random() < 0.75) return { x: u.x + u.vx * 0.6, y: u.y };
    if (this.regel === 'huehner' && Math.random() < 0.6) { const h = this.huehner.filter(q => q.st < 2).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x)).filter(q => Math.abs(q.x - me.x) > 130)[0]; if (h) return { x: h.x, y: h.y }; } return null;
  },
});
