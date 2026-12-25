'use strict';
/* Oberfläche: alles, was HTML ist. Kennt keine Spielregeln, liest nur Model und Zustand
   und ruft App-Funktionen auf. Fremde Texte kommen nur über textContent hinein. */

const $ = s => document.querySelector(s);
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return e;
}
const taler = n => n.toLocaleString('de-DE');
const meter = u => Math.round(u / 4);   // ein Turm ist gut 20 Meter hoch
const mal = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

class UI {
  constructor(app) {
    this.app = app; this.screen = ''; this.tipStep = Store.get('tipps2', 0); this.shopSeat = 0; this.bought = {}; this.cards = new Map(); this.count = 0; this.floodT = 0;
    this._logo(); this._wire();
  }
  get model() { return this.app.model; }

  /* ---------------------------------------------------------- Titel --- */
  _logo() {
    const word = 'Donnerhügel', n = word.length;
    $('#logo').append(...[...word].map((ch, i) => { const u = (i / (n - 1)) * 2 - 1; return el('span', { 'aria-hidden': 'true', style: { '--i': i, '--y': `${(u * u * 0.26 - 0.02).toFixed(3)}em`, '--r': `${(u * 9).toFixed(1)}deg` } }, ch); }));
  }
  _wire() {
    const app = this.app, on = (s, f) => $(s).addEventListener('click', () => { app.audio.play('click'); f(); });
    on('#btnSolo', () => app.startSolo()); on('#btnDuo', () => app.startDuo()); on('#btnRaum', () => app.openRoom()); on('#btnWeiter', () => app.resume()); on('#btnWelt', () => this.weltwahl());
    on('#btnOptionen', () => this.options()); on('#btnHilfe', () => this.help()); on('#btnProfil', () => this.profile());
    on('#lobbyZu', () => app.home()); on('#lobbyStart', () => app.startRoom()); on('#btnNochmal', () => app.again()); on('#btnEnde', () => app.home()); on('#btnMenu', () => this.menu());
    on('#ladenFertig', () => this.shopDone()); on('#spulen', () => app.skip()); on('#schussWeiter', () => this.schussDone()); on('#btnTeilen', () => app.share()); on('#btnWahl', () => this.settings()); this._buchWire(); $('#hud').classList.toggle('tasten', !TOUCH); Keys.onChange = () => this.caps(); this.caps(); this._wheelBar();
    for (const b of [$('#regal'), $('#ladenInhalt')]) b.addEventListener('scroll', () => this.shopTab(), { passive: true });
    $('#beitreten').addEventListener('submit', e => { e.preventDefault(); $('#code').blur(); app.join($('#code').value); });
    $('#code').addEventListener('input', e => { const c = cleanCode(e.target.value); if (c !== e.target.value) e.target.value = c; });
    for (const b of document.querySelectorAll('.tonBtn')) b.addEventListener('click', () => { const k = b.dataset.ton; if (k === 'sfx') app.audio.setSfx(app.audio.sfx ? 0 : 2); else app.audio.setMusic(app.audio.music ? 0 : 1); app.audio.play('click'); this.tonLabels(); });
    on('#btnRuf', () => { $('#rufe').hidden = !$('#rufe').hidden; });
    $('#rufe').append(...EMOTES.map((t, i) => el('button', { onclick: () => { $('#rufe').hidden = true; app.say(i); } }, t)));
    $('#drehen button').addEventListener('click', () => { Store.set('drehen', 1); this.resize(); });

    // Feuerknopf: halten lädt, dabei nach links und rechts wischen dreht das Rohr, weit nach oben ziehen bricht ab
    const fire = $('#feuer'), off = e => { const r = fire.getBoundingClientRect(); return r.top + r.height / 2 - e.clientY > r.height * 1.25; }, up = (cancel, t) => { fire.classList.remove('an', 'weg'); app.release(app.seats[0], cancel, t); };
    let wx = 0, wt = 0, wischt = false, spur = [];
    // Langsam wischen dreht fein, schnell wischen grob. Am Bildschirmrand dreht es von selbst weiter, sonst wäre rechts nach einem Daumenbreit Schluss.
    const wische = e => {
      const s = app.seats[0]; if (!s?.held) return; let dx = e.clientX - wx; if (!wischt) { if (Math.abs(dx) < 9) return; wischt = true; dx -= Math.sign(dx) * 9; }
      const v = Math.abs(dx) / clamp(e.timeStamp - wt, 4, 60); wx = e.clientX; wt = e.timeStamp; spur.push([wt, wx - dx, s.ang]); if (spur.length > 40) spur.shift();
      app.dreh(s, -dx * (0.26 + Math.min(v, 1.6) * 0.5)); s.rand = wx > innerWidth - 20 ? -1 : wx < 20 ? 1 : 0;
    };
    // Beim Abheben rollt der Daumen ein paar Punkte weiter; dieses letzte Zittern zählt nicht
    const ruhig = e => { const s = app.seats[0], q = s?.held && !s.rand && spur.find(q => q[0] > e.timeStamp - 70); if (q && Math.abs(wx - q[1]) < 7) s.ang = q[2]; };
    fire.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); fire.setPointerCapture(e.pointerId); fire.classList.add('an'); wx = e.clientX; wt = e.timeStamp; wischt = false; spur = []; app.press(app.seats[0], e.timeStamp); });
    fire.addEventListener('pointermove', e => { if (!fire.classList.contains('an')) return; fire.classList.toggle('weg', off(e)); wische(e); });
    fire.addEventListener('pointerup', e => { ruhig(e); up(off(e), e.timeStamp); }); for (const n of ['pointercancel', 'lostpointercapture']) fire.addEventListener(n, () => up(true));
    // Laufpfeile: Der Daumen darf darauf hin und her rutschen. Rutscht er über den Rand, wandert die Mitte mit, so kehrt man mit einem kleinen Ruck um.
    const beine = $('#beine'), pfeile = [...beine.querySelectorAll('button')]; let daumen = null, bx = 0, by = 0, br = 60;
    const geh = (w, h) => { const s = app.seats[0]; if (s) { s.walk = w; s.hub = h; } for (const b of pfeile) b.classList.toggle('an', b.dataset.geh ? +b.dataset.geh === w : +b.dataset.hub === h); };
    const rutsch = e => {
      let dx = e.clientX - bx, dy = e.clientY - by; const r = Math.hypot(dx, dy); if (r > br) { bx += dx * (1 - br / r); by += dy * (1 - br / r); dx *= br / r; dy *= br / r; } if (!app.model.welt) { geh(Math.abs(dx) > 5 ? Math.sign(dx) : 0, 0); return; }
      const l = Math.min(r, br); if (l < br * 0.24) geh(0, 0); else geh(Math.abs(dx) > l * 0.4 ? Math.sign(dx) : 0, Math.abs(dy) > l * 0.58 ? Math.sign(dy) : 0);
    };
    beine.addEventListener('pointerdown', e => { if (e.button || daumen !== null) return; e.preventDefault(); const A = pfeile.filter(b => b.offsetWidth).map(b => b.getBoundingClientRect()); daumen = e.pointerId; beine.setPointerCapture(daumen); const x0 = Math.min(...A.map(r => r.left)), x1 = Math.max(...A.map(r => r.right)); bx = (x0 + x1) / 2; by = (Math.min(...A.map(r => r.top)) + Math.max(...A.map(r => r.bottom))) / 2; br = (x1 - x0) * 0.42; rutsch(e); });
    beine.addEventListener('pointermove', e => { if (e.pointerId === daumen) rutsch(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) beine.addEventListener(n, e => { if (e.pointerId === daumen) { daumen = null; geh(0, 0); } });
    const seil = $('#seil'); seil.append(Art.icon('seil', 52)); seil.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); seil.setPointerCapture(e.pointerId); app.seil(); }); for (const n of ['pointerup', 'pointercancel']) seil.addEventListener(n, () => app.seilAus());
    // Karte: antippen zeigt alles, ziehen schaut sich um
    const karte = $('#karte'); let zug = null; const hin = e => { const [x, y] = app.view.kartenPunkt(karte.firstChild, e.clientX, e.clientY); app.view.schau(x, y); };
    karte.addEventListener('pointerdown', e => { e.preventDefault(); karte.setPointerCapture(e.pointerId); zug = [e.clientX, e.clientY, false]; }); karte.addEventListener('pointermove', e => { if (!zug) return; if (!zug[2] && Math.hypot(e.clientX - zug[0], e.clientY - zug[1]) > 8) zug[2] = true; if (zug[2]) hin(e); });
    karte.addEventListener('pointerup', () => { if (zug && !zug[2]) { app.audio.play('click'); app.view.karte(); } zug = null; }); karte.addEventListener('pointercancel', () => { zug = null; });
    // nach Mausklicks soll die Leertaste schießen und nicht den letzten Knopf drücken
    $('#hud').addEventListener('click', () => document.activeElement?.blur?.());
    $('#dialog').addEventListener('cancel', e => { if (this.fang) e.preventDefault(); }); addEventListener('keydown', e => this._catch(e), true);
    $('#dialog').addEventListener('close', () => { const f = this.onClose; this.onClose = null; f && f(); });
    $('#dialog').addEventListener('click', e => { if (e.target === $('#dialog')) $('#dialog').close(); });
    this.tonLabels();
  }
  tonLabels() { const a = this.app.audio; for (const b of document.querySelectorAll('.tonBtn')) { const k = b.dataset.ton, on = !!(k === 'sfx' ? a.sfx : a.music); b.setAttribute('aria-label', k === 'sfx' ? 'Geräusche' : 'Musik'); b.title = `${k === 'sfx' ? 'Geräusche' : 'Musik'} ${on ? 'an' : 'aus'}`; b.setAttribute('aria-pressed', on); } }

  show(name) {
    this.screen = name; for (const s of ['titel', 'lobby', 'laden', 'finale', 'schuss', 'szene']) $('#' + s).hidden = s !== name; $('#hud').hidden = name !== 'hud';
    if (name !== 'hud') { this.say(''); $('#rufe').hidden = true; }
    if (name === 'titel') this.title(); this.resize();
  }
  title() {
    const me = this.app.me, s = Store.get('save', null), b = $('#btnWeiter');
    $('#btnProfil').replaceChildren(Art.portrait(me.design, me.color, 44), el('span', {}, me.name)); $('#btnProfil').setAttribute('aria-label', `Dein Turm: ${me.name}. Ändern`);
    b.hidden = !s; if (s) b.textContent = `Weiterspielen: Runde ${s.round + 1} von ${s.cfg.rounds}`;
  }

  /* -------------------------------------------------------- Dialoge --- */
  dialog(kids, onClose) { this.app.letGo(); const d = $('#dialog'); if (d.open) d.close(); const foot = kids.at(-1).className === 'reihe' ? kids.pop() : null; d.replaceChildren(el('div', { class: 'inhalt' }, kids), ...(foot ? [foot] : [])); d.showModal(); d.focus({ preventScroll: true }); d.firstChild.scrollTop = 0; this.onClose = onClose || null; d.classList.remove('breit'); return d; }
  close() { const d = $('#dialog'); if (d.open) d.close(); }
  get blocked() { return $('#dialog').open; }
  choice(label, opts, get, set) {
    const row = el('div', { class: 'wahl', role: 'group', 'aria-label': label }), paint = () => [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', opts[i][0] === get()));
    row.append(...opts.map(([v, t]) => el('button', { type: 'button', onclick: () => { this.app.audio.play('click'); set(v); paint(); } }, t))); paint();
    return el('div', { class: 'feld' }, el('label', {}, label), row);
  }
  fields(o, set, multi) {
    return [
      this.choice('Wer gegen wen', TEAMART.map(([v, n]) => [v, v === 2 && !multi ? 'Alle gegen dich' : n]), () => o.teams, v => set('teams', v)),
      this.choice(multi ? 'Computergegner dazu' : 'Gegner', (multi ? [0, 1, 2, 3, 4, 5] : [1, 2, 3, 4, 5]).map(n => [n, String(n)]), () => o.cpu, v => set('cpu', v)),
      this.choice('Können der Computer', LEVELS.map((l, i) => [i, l.n]), () => o.level, v => set('level', v)),
      this.choice('Leben der Türme', LEBEN, () => o.hp, v => set('hp', v)),
      this.choice('Runden', [3, 5, 8, 12].map(n => [n, String(n)]), () => o.rounds, v => set('rounds', v)),
      this.choice('Verrücktheit', WIRBEL, () => o.wirbel, v => set('wirbel', v)),
      this.choice('Landschaft', [['zufall', 'Wechselnd'], ...BIOME_IDS.map(b => [b, BIOMES[b].n])], () => o.biome, v => set('biome', v)),
    ];
  }
  options() {
    const o = this.app.opts; this.dialog([el('h2', {}, 'Partie einstellen'), el('div', { class: 'zweispaltig' }, ...this.fields(o, (k, v) => { o[k] = v; Store.set('opts', o); })),
      el('div', { class: 'reihe' }, el('button', { class: 'btn rot', onclick: () => { this.close(); this.app.startSolo(); } }, 'Losballern'), el('button', { class: 'btn', onclick: () => this.close() }, 'Fertig'))]);
  }
  /* Advanced: dieselben Schalter wie sonst, dazu die Weltgröße */
  weltFelder(o, set, multi) { return [this.choice('Größe der Welt', WELTEN.slice(1).map((w, i) => [i + 1, w.n]), () => o.welt, v => set('welt', v)), ...this.fields(o, set, multi)]; }
  weltwahl() {
    const app = this.app, o = app.opts.welt, los = f => () => { this.close(); f(); };
    this.dialog([el('h2', {}, 'Advanced'), el('ul', { class: 'hilfe kurz' }, [['seil', 'Jeder Turm hat ein Ninja-Seil: anhängen, schwingen, loslassen, fliegen.'], ['banane', 'Neu im Arsenal: Super-Banane, Heilige Granate, Dynamit und Schaf.'], ['portal', 'Weites Land mit schwebenden Inseln darüber. Zoom raus, sonst siehst du nur ein Eckchen.']].map(([id, t]) => el('li', {}, Art.icon(id, 40), el('span', {}, t)))),
      el('div', { class: 'zweispaltig' }, ...this.weltFelder(o, (k, v) => { o[k] = v; Store.set('opts', app.opts); })),
      el('div', { class: 'reihe' }, el('button', { class: 'btn rot', id: 'weltAllein', onclick: los(() => app.startWelt()) }, 'Losschwingen'), el('button', { class: 'btn senf', id: 'weltRaum', onclick: los(() => app.openRoom('welt')) }, 'Mit Freunden spielen'))]);
    $('#dialog').classList.add('breit');
  }
  profile(taken = [], first) {
    const me = this.app.me, box = el('div', { class: 'turm' }), name = el('input', { class: 'eingabe', id: 'pname', maxlength: 14, value: me.name, autocomplete: 'off', spellcheck: 'false' });
    const turn = d => { me.design = (me.design + d + DESIGNS.length) % DESIGNS.length; paint(); };
    const cols = el('div', { class: 'wahl farben', role: 'group', 'aria-label': 'Farbe' }, COLORS.map((c, i) => el('button', { type: 'button', style: { '--c': c.c }, 'aria-label': c.n, disabled: taken.includes(i) && i !== me.color, onclick: () => { me.color = i; paint(); } })));
    const paint = () => { box.replaceChildren(el('button', { type: 'button', 'aria-label': 'Anderer Turm', onclick: () => turn(-1) }, '◀'), Art.portrait(me.design, me.color, 128), el('button', { type: 'button', 'aria-label': 'Nächster Turm', onclick: () => turn(1) }, '▶'), el('small', {}, DESIGNS[me.design])); [...cols.children].forEach((b, i) => b.setAttribute('aria-pressed', i === me.color)); };
    paint(); name.addEventListener('keydown', e => { if (e.key === 'Enter') this.close(); });
    this.dialog([el('h2', {}, first ? 'Wer bist du?' : 'Dein Turm'), first ? el('p', {}, 'So sehen dich die anderen im Raum.') : null, el('div', { class: 'profil' }, box, el('div', {}, el('div', { class: 'feld' }, el('label', { for: 'pname' }, 'Name'), name), el('div', { class: 'feld' }, el('label', {}, 'Farbe'), cols))),
      el('div', { class: 'reihe' }, el('button', { class: 'btn gruen', onclick: () => this.close() }, first ? 'So passt’s' : 'Fertig'))].filter(Boolean), () => { me.name = name.value.trim().slice(0, 14) || me.name; this.app.saveMe(); if (this.screen === 'titel') this.title(); });
  }
  /* Ton, Bedienung, Tasten. Alles gilt sofort und bleibt gespeichert. */
  settings(back, prof = 'solo') {
    const app = this.app, au = app.audio, W = app.wahl, laut = [[0, 'Aus'], [1, 'Leise'], [2, 'Laut']], keys = !TOUCH || this.hasKeys, box = el('div', { id: 'belegung' }); this.fang = null;
    const tone = f => v => { f(v); this.tonLabels(); };
    this.dialog([el('h2', {}, 'Einstellungen'), el('div', { class: 'zweispaltig eng' },
      this.choice('Geräusche', laut, () => au.sfx, tone(v => { au.setSfx(v); setTimeout(() => au.play('ding'), 60); })), this.choice('Musik', laut, () => au.music, tone(v => au.setMusic(v))),
      this.choice('Kraft lädt', [[0, 'Langsam'], [1, 'Normal'], [2, 'Schnell']], () => W.tempo, v => app.setWahl('tempo', v)),
      TOUCH ? this.choice('Feuerknopf', [[false, 'Rechts'], [true, 'Links']], () => W.links, v => app.setWahl('links', v)) : null,
      TOUCH && navigator.vibrate ? this.choice('Vibration', [[true, 'An'], [false, 'Aus']], () => W.vib, v => { app.setWahl('vib', v); app.buzz(30); }) : null),
    keys ? box : null, el('div', { class: 'reihe' }, el('button', { class: 'btn gruen', onclick: () => this.close() }, 'Fertig'))].filter(Boolean), () => { this.fang = null; if (this.duo) this.duoBoard(); back && back(); });
    $('#dialog').classList.add('breit'); if (keys) this._keyTable(box, prof);
  }
  _keyTable(box, prof, note = 'Taste anklicken, dann die neue drücken.') {
    const paint = (p, n) => { this.fang = null; this._keyTable(box, p, n); }, tabs = [['solo', 'Allein und online'], ['duoA', 'Zu zweit: links'], ['duoB', 'Zu zweit: rechts']];
    const slot = (act, i) => { const code = Keys.map[prof][act][i], b = el('button', { type: 'button', class: `taste${code ? '' : ' leer'}`, 'data-akt': act, 'aria-label': `${ACTS.find(a => a[0] === act)[1]}: ${code ? Keys.name(code) : 'keine Taste'}. Ändern`, onclick: () => { if (this.fang) this.fang.b.replaceWith(slot(this.fang.act, this.fang.i)); b.classList.add('wartet'); b.textContent = 'Taste …'; this.fang = { b, prof, act, i, paint }; box.querySelector('.hinweis').textContent = code ? 'Neue Taste drücken. Entf löscht, Esc bricht ab.' : 'Neue Taste drücken. Esc bricht ab.'; } }, code ? Keys.name(code) : '+'); return b; };
    box.replaceChildren(el('h3', {}, 'Tasten'), el('div', { class: 'wahl' }, tabs.map(([p, n]) => el('button', { type: 'button', 'aria-pressed': String(p === prof), onclick: () => { this.app.audio.play('click'); paint(p); } }, n))), el('p', { class: 'hinweis', role: 'status' }, note),
      el('div', { class: 'zweispaltig tabelle' }, ACTS.filter(([act]) => KEYS0[prof][act]).map(([act, n]) => el('div', { class: 'zeile' }, el('span', {}, n), slot(act, 0), Keys.map[prof][act].length ? slot(act, 1) : null))),
      el('p', { class: 'fest' }, prof === 'solo' ? 'Fest belegt: Maus zielt und schießt, Mausrad und 1 bis 9 wählen die Waffe, Esc öffnet das Menü. Im Advanced Mode wirft die rechte Maustaste das Seil und das Mausrad zoomt.' : 'Fest belegt: Esc öffnet das Menü.'),
      el('button', { type: 'button', class: 'btn klein', onclick: () => { Keys.reset(prof); this.app.audio.play('click'); paint(prof, 'Alles wieder wie am Anfang.'); } }, 'Zurück auf Werkseinstellung'));
  }
  /* fängt die nächste Taste ab, solange eine neue Belegung gesucht wird */
  _catch(e) {
    this.hasKeys = true; const f = this.fang; if (!f) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; const say = t => { f.b.closest('#belegung').querySelector('.hinweis').textContent = t; };
    if (e.code === 'Escape') f.paint(f.prof); else if (e.code === 'Delete' || e.code === 'Backspace') { if (Keys.map[f.prof][f.act][f.i]) Keys.drop(f.prof, f.act, f.i); f.paint(f.prof); }
    else if (!e.code || /^(Control|Alt|Meta|OS|F\d|ContextMenu)/.test(e.code)) say('Diese Taste gehört dem Browser. Nimm eine andere.');
    else { const other = Keys.set(f.prof, f.act, f.i, e.code); this.app.audio.play('pick'); f.paint(f.prof, other ? `Getauscht mit „${other}“.` : `${ACTS.find(a => a[0] === f.act)[1]} liegt jetzt auf ${Keys.name(e.code)}.`); }
  }
  /* Tastenkappen auf den Knöpfen */
  caps() {
    const K = a => Keys.of('solo', a); $('#feuer').dataset.taste = K('fire'); document.querySelectorAll('#beine button').forEach((b, i) => { b.dataset.kappe = K(['walkL', 'walkR', 'hoch', 'runter'][i]); }); $('#seil').dataset.kappe = K('seil'); $('#karte').dataset.kappe = K('karte');
    for (const b of document.querySelectorAll('.jetzt')) b.dataset.taste = K(b.dataset.id); if (this.duo) this.duoBoard();
  }
  help(back) {
    const K = a => Keys.of('solo', a), li = (id, t) => el('li', {}, Art.icon(id, 44), el('span', {}, t)), key = (t, ...k) => el('div', {}, el('span', {}, t), el('span', {}, k.flatMap((x, i) => [i ? ' ' : '', el('kbd', {}, x)])));
    this.dialog([el('h2', {}, 'So geht’s'), el('ul', { class: 'hilfe' },
      li('kugel', TOUCH ? 'Alle schießen gleichzeitig. Zieh auf dem Bild: Das Rohr zeigt zu deinem Finger. Halte Feuer gedrückt: je länger, desto weiter. Loslassen schießt. Wischst du beim Halten nach links oder rechts, dreht sich das Rohr mit. Weit nach oben ziehen bricht ab.' : 'Alle schießen gleichzeitig. Das Rohr zeigt zur Maus. Halte die Maustaste oder Feuer gedrückt: je länger, desto weiter. Loslassen schießt.'),
      li('nase', TOUCH ? 'Waffe wechseln: über die Leiste unten wischen oder eine Waffe antippen. Was in der Mitte steht, wird verschossen.' : 'Waffe wechseln: Mausrad drehen, Zahl drücken oder in der Leiste anklicken.'),
      li('beine', 'Mit Wanderbeinen läuft dein Turm eine Runde lang. Solange Dampf im Kessel ist, weichst du Kugeln einfach aus.'),
      li('feder', 'Sprungfeder und Portalkugel sind Geschosse, die dich selbst versetzen. Wer auf jemandem landet, plättet ihn.'),
      li('kuppel', 'Schutzkuppel und Flickzeug wirken sofort, wenn du sie antippst.'),
      li('maulwurf', 'Wo gegraben wird, rutscht der Hügel nach. Wer ins Wasser fällt, ist raus. Dauert es zu lange, steigt die Flut.'),
      li('spuk', 'Wer raus ist, spukt weiter: Als Geist wirfst du kleine Bomben und drehst den Wind. Das bringt Taler, aber keine Sterne.'),
      li('disco', 'Ab und zu wird eine Runde verrückt: Mondschwere, Meteoriten, Nebel, Orkan, Flummis oder ein Hühnerhof. Was gilt, steht vor dem Start da.'),
      li('huhn', 'Hühner fliegen gackernd davon, wenn es neben ihnen knallt oder dein Turm sie anrempelt. Wo sie landen, knallt es noch mal.'),
      li('ufo', `Das UFO entführt Türme und lässt sie irgendwo fallen. Wer es abschießt, kriegt ${UFO.taler} Taler.`),
      li('riese', 'Rote Pilze machen dich zum Riesen: Du steckst mehr ein und haust härter zu. Blaue machen dich winzig und flink.'),
      li('krone', `Wer führt, trägt die Krone. Der Abschuss bringt ${KOPFGELD} Taler und einen Extrastern. Wer hinten liegt, trägt die Narrenkappe und bekommt die meisten Kisten.`),
      li('regen', 'Im Abenteuer zieht ihr zu zweit, zu dritt oder zu viert gegen Baron Bumm. Treffen zwei von euch kurz nacheinander denselben Schurken, macht es Doppelwumms. Wer umfällt, wird wieder aufgebaut, und schneller, wenn ein anderer danebensteht.'),
      li('seil', TOUCH ? 'Advanced: Der Seilknopf sucht sich selbst den besten Halt, der kleine Ring zeigt ihn. Halten heißt hängen, loslassen heißt fliegen. Kurz tippen hängt dich dauerhaft an, noch mal tippen lässt los. Die Daumenscheibe schwingt und ändert die Länge.' : `Advanced: Rechte Maustaste oder ${K('seil')} wirft das Ninja-Seil zur Maus. ${K('walkL')} und ${K('walkR')} schwingen, ${K('hoch')} und ${K('runter')} machen es kürzer und länger, noch mal lässt los. Wer gedrückt hält, hängt nur so lange.`),
      li('banane', 'Advanced: Super-Banane werfen, noch mal Feuer, und sie platzt in sechs kleine. Noch mal Feuer: Alle knallen. Auch das Schaf wartet auf dein Zeichen.'),
      li('portal', TOUCH ? 'Advanced: Mit zwei Fingern zoomst und schiebst du die Welt. Tipp auf die Karte oben zeigt alles.' : `Advanced: Mausrad zoomt, mittlere Maustaste schiebt, ${K('karte')} oder ein Klick auf die Karte zeigt die ganze Welt.`),
      li('brummer', 'Treffer bringen Taler. Zwischen den Runden rüstest du im Zeughaus auf. Abschuss: 1 Stern, Rundensieg: 3 Sterne, im Team 2 für jeden.')),
    TOUCH ? null : el('div', { class: 'tastenliste' }, key('Zielen', 'Maus', K('left'), K('right')), key('Feuer', 'Maustaste', K('fire')), key('Waffe', 'Mausrad', K('prev'), K('next')), key('Laufen', K('walkL'), K('walkR')), key('Fein zielen und laden', K('fine')), key('Schutzkuppel', K('kuppel')), key('Flickzeug', K('flicken')), key('Ninja-Seil', 'Rechtsklick', K('seil')), key('Springen, Seillänge', K('hoch'), K('runter')), key('Zoom, Karte', 'Mausrad', K('karte'))),
    IOS && !inArtifact() && !navigator.standalone ? el('p', { class: 'merk' }, 'Auf dem iPhone läuft das Spiel im Vollbild, wenn du es über „Teilen“ zum Home-Bildschirm hinzufügst.') : null,
    el('div', { class: 'reihe' }, el('button', { class: 'btn gruen', onclick: () => this.close() }, 'Alles klar'))].filter(Boolean), back);
  }
  menu() {
    const app = this.app; app.pause(true);
    const full = document.fullscreenEnabled ? el('button', { class: 'btn', onclick: () => { app.fullscreen(); this.close(); } }, document.fullscreenElement ? 'Vollbild verlassen' : 'Vollbild') : null;
    this.dialog([el('h2', {}, app.multi ? 'Menü' : 'Pause'), app.multi ? el('p', {}, 'Die anderen spielen weiter.') : null, el('div', { class: 'reihe' },
      el('button', { class: 'btn gruen', onclick: () => this.close() }, 'Weiterspielen'),
      el('button', { class: 'btn', onclick: () => { this.onClose = null; this.settings(() => app.pause(false)); } }, 'Einstellungen'),
      full, el('button', { class: 'btn', onclick: () => { this.onClose = null; this.help(() => app.pause(false)); } }, 'So geht’s'),
      el('button', { class: 'btn rot', onclick: () => { this.close(); app.home(); } }, 'Spiel verlassen'))].filter(Boolean), () => app.pause(false));
  }
  /* Teamzeichen als Bild, z. B. vor Namen */
  marke(team, px = 22) { const r = Math.min(3, Math.max(2, devicePixelRatio || 1)), k = makeCanvas(px * r, px * r), c = k.getContext('2d'); c.scale(r, r); c.translate(px / 2, px / 2); Art.teamMarke(c, this.model.cfg.teams, team, px * 0.4); k.style.width = k.style.height = px + 'px'; k.className = 'marke'; k.setAttribute('aria-hidden', 'true'); return k; }
  punktestand() { const m = this.model, n = t => el('span', { style: { '--t': TEAMS[t].c } }, this.marke(t), teamName(m.cfg.teams, t)); return el('div', { class: 'punkte', role: 'img', 'aria-label': `Team ${teamName(m.cfg.teams, 1)} ${m.punkte[1]}, Team ${teamName(m.cfg.teams, 2)} ${m.punkte[2]}` }, n(1), el('b', {}, `${m.punkte[1]} : ${m.punkte[2]}`), n(2)); }
  stop(text) { this.dialog([el('h2', {}, 'Verbindung zu Ende'), el('p', {}, text), el('div', { class: 'reihe' }, el('button', { class: 'btn rot', onclick: () => this.close() }, 'Zum Anfang'))]); }
  toast(t, ms = 3600) { const m = $('#meldung'); m.textContent = t; m.classList.add('da'); clearTimeout(this.toastT); this.toastT = setTimeout(() => m.classList.remove('da'), ms); }

  /* ---------------------------------------------------------- Lobby --- */
  lobby() {
    const app = this.app, m = this.model, host = app.isHost, G = m.cfg.geschichte ? 1 : 0, W = !G && m.cfg.welt ? 1 : 0; if (this.screen !== 'lobby') { this.show('lobby'); this.lobbyFor = null; }
    const key = app.code + host + app.shareUrl + (G && 'g') + (W && 'w') + (G && !host ? m.cfg.kapitel : W && !host ? m.cfg.welt : '');
    if (this.lobbyFor !== key) {
      this.lobbyFor = key; $('#codeGross').textContent = app.code; $('#lobbyTitel').textContent = G ? 'Abenteuer' : W ? 'Advanced' : host ? 'Dein Raum' : 'Raum ' + app.code; $('#lobbyStart').textContent = G ? 'Abenteuer starten' : 'Runde starten';
      const qr = app.shareUrl && QR.canvas(app.shareUrl, 150); $('#qr').replaceChildren(...(qr ? [qr] : []));
      $('#codeHilfe').textContent = app.shareHint; $('#btnTeilen').hidden = !app.shareUrl || inArtifact(); $('#btnTeilen').textContent = TOUCH && navigator.share ? 'Freunde einladen' : 'Link kopieren'; document.querySelector('claude-share').hidden = !inArtifact();
      const w = $('#lobbyWahl'); w.replaceChildren();
      if (host) { w.append(this.choice('Was spielt ihr', [[0, 'Schlacht'], [1, 'Abenteuer'], [2, 'Advanced']], () => (W ? 2 : G), v => app.setModus(v)), ...(G ? this.buchFelder() : W ? this.weltFelder(app.opts.welt, (k, v) => app.setRoom(k, v), true) : this.fields(app.opts.raum, (k, v) => app.setRoom(k, v), true)), this.choice('Dieses Gerät', [[false, 'spielt mit'], [true, 'zeigt nur das Bild']], () => app.watch, v => app.setWatch(v))); }
      else w.append(...(G ? [el('div', { class: 'feld' }, el('label', {}, `Kapitel ${m.cfg.kapitel}: ${KAPITEL[m.cfg.kapitel].n}`), mitZahl(KAPITEL[m.cfg.kapitel].auftrag, m.cfg.kapitel, this.helden().length))] : W ? [el('div', { class: 'feld' }, el('label', {}, `Welt: ${WELTEN[m.cfg.welt].n}`), TOUCH ? 'Riesenwelt mit Ninja-Seil. Seilknopf halten heißt hängen, loslassen heißt fliegen. Zwei Finger zoomen.' : `Riesenwelt mit Ninja-Seil. Rechte Maustaste oder ${Keys.of('solo', 'seil')} hängt dich an, noch mal lässt los. Das Mausrad zoomt.`)] : []), el('div', { class: 'feld' }, el('label', {}, 'Deine Steuerung'), TOUCH ? 'Zum Zielen auf dem Bild ziehen. Roten Knopf halten lädt, loslassen schießt. Über die Waffen wischen wechselt sie.' : `Das Rohr folgt der Maus. Maustaste oder ${Keys.of('solo', 'fire')} halten lädt, loslassen schießt. ${W ? `${Keys.of('solo', 'prev')} und ${Keys.of('solo', 'next')} wechseln` : 'Das Mausrad wechselt'} die Waffe, ${Keys.of('solo', 'walkL')} und ${Keys.of('solo', 'walkR')} laufen.`), el('button', { class: 'btn', onclick: () => this.settings() }, 'Steuerung einstellen'));
      $('#lobbyStart').hidden = !host;
    }
    const mine = app.uids, art = m.cfg.teams || 0, zeile = p => {
      const me = mine.includes(p.uid), wechsel = art === 1 && (me || (host && p.ai < 0)) ? el('button', { class: 'btn klein seite', title: 'Seite wechseln', 'aria-label': `${p.name}: Seite wechseln`, onclick: () => { app.audio.play('click'); app.src.cmd(p.id, 'team'); } }, '⇅') : null; return el('li', { style: p.team ? { '--t': TEAMS[p.team].c } : {}, class: p.team ? 'team' : null }, Art.portrait(p.design, p.color, 42), el('span', {}, p.name), me ? el('button', { class: 'btn klein', style: { 'margin-left': 'auto' }, onclick: () => this.profile(m.players.filter(q => q.uid !== p.uid && q.ai < 0).map(q => q.color)) }, 'Ändern') : el('small', {}, p.ai >= 0 ? (G ? 'springt ein' : `Computer, ${LEVELS[p.ai].n}`) : 'ist da'), wechsel);
    }, rows = art && !G ? [1, 2].flatMap(t => [el('li', { class: 'seitenkopf', style: { '--t': TEAMS[t].c } }, this.marke(t, 26), `Team ${teamName(art, t)}`), ...m.players.filter(p => p.team === t).map(zeile)]) : m.players.map(zeile);
    $('#spieler').replaceChildren(...rows, ...(m.players.length < 6 && host && !G ? [el('li', { class: 'frei' }, 'Hier ist noch Platz')] : []));
    const humans = m.players.filter(p => p.ai < 0).length; $('#lobbyStart').disabled = m.players.length < 2;
    $('#lobbyHinweis').textContent = G && m.players.length ? this.buchHinweis(humans, m.players.some(p => mine.includes(p.uid))) : host ? (m.players.length < 2 ? 'Es fehlt noch ein Gegner.' : humans < 2 ? 'Du kannst auch schon gegen die Computer anfangen. Wer später kommt, steigt ein.' : `${humans} Leute sind dabei.`) : app.src?.net?.host ? (m.players.length ? 'Gleich geht’s los. Der Gastgeber startet.' : 'Verbunden.') : 'Suche den Raum …';
  }

  /* ------------------------------------------------------- Gefecht --- */
  battle() { if (this.screen !== 'hud') this.show('hud'); this.count = 0; this.floodT = 0; this.duo = this.app.seats.length > 1; $('#uhr').classList.remove('flut'); $('#uhr').textContent = ''; $('#regel').textContent = this.model.cfg.geschichte ? '' : REGELN[this.model.regel]?.n || ''; $('#regel').className = this.zielV = ''; $('#duo').hidden = !this.duo; $('#hud').classList.toggle('welt', !!this.model.welt); $('#karte').hidden = !this.model.welt; $('#ansage').classList.remove('klein'); this.chips(); this.arms(); this.resize(); }
  resize() { const v = this.app.view, own = this.screen === 'hud' && this.app.seats.length; v.inset = this.screen === 'titel' ? (v.portrait ? (innerHeight - $('#menu').getBoundingClientRect().top + 14) / 0.62 : innerHeight < 560 ? 120 : 110) : !own ? 0 : v.portrait ? 330 : innerHeight < 560 ? 58 : 82; $('#drehen').hidden = !(this.screen === 'hud' && v.portrait && innerWidth < 700 && !Store.get('drehen', 0)); $('#hud').classList.toggle('dreh', !$('#drehen').hidden); $('#hud').classList.toggle('links', TOUCH && !!this.app.wahl?.links); if (own && !this.duo && $('#waffen').children.length) { this.arms(); const b = $('#waffen [aria-selected=true]'); if (b) { this.rollT = performance.now() + 400; $('#waffen').scrollLeft = this._mid(b); } } }
  chips() {
    // Köpfe statt Namen: die Namen stehen schon über den Türmen. Der Balken zeigt das Leben, auch von Türmen außerhalb des Bildes.
    const m = this.model, dead = this.app.dead, vorn = p => (p.fig === 'oma' ? 0.5 : p.team); this.bars = new Map();
    $('#chips').replaceChildren(...[...m.players].sort((a, b) => vorn(a) - vorn(b)).map((p, i, l) => { const bar = el('i'), kopf = el('div', { class: `kopf${p.team ? ' team' : ''}${i && l[i - 1].team !== p.team ? ' luecke' : ''}${dead.has(p.id) ? ' tot' : ''}${this.app.uids.includes(p.uid) ? ' ich' : ''}${p.conn ? '' : ' weg'}`, role: 'img', 'aria-label': `${p.name}${p.team ? `, Team ${teamName(m.cfg.teams, p.team)}` : ''}${dead.has(p.id) ? ', Schutt' : ''}${p.conn ? '' : ', gerade weg'}, ${p.stars} Sterne`, style: { '--c': COLORS[p.color].c, '--t': p.team ? TEAMS[p.team].c : '' } }, el('span', {}, Art.portrait(p.design, p.color, 58, 0, p.fig)), el('u', {}, bar), p.stars && !m.cfg.geschichte ? el('b', {}, String(p.stars)) : null); this.bars.set(p.id, { bar, kopf, v: -1 }); return kopf; })); this.boxT = 0;
  }
  /* Waffenleiste neu aufbauen (nur wenn sich der Vorrat ändert) */
  arms() {
    const app = this.app, s = app.seats[0], inv = s && this.model.invs[s.pid]; $('#lade').hidden = $('#sofort').hidden = !s || this.duo; if (!s || !inv) return;
    if (this.duo) { this.duoBoard(); return; }
    if (this.spukt) {   // als Geist bleibt nur der Wind
      $('#sofort').replaceChildren(el('button', { class: 'jetzt wind', 'data-taste': Keys.of('solo', 'kuppel'), title: 'Wind drehen', 'aria-label': 'Wind drehen', onclick: () => app.drehWind(s) }, Art.icon('boe', 40))); $('#hud').style.setProperty('--n', 1); this.puste = -1; return;
    }
    if (!app.arms(s).includes(s.weapon)) s.weapon = 'kugel';   // letzte verschossen
    $('#sofort').replaceChildren(...['kuppel', 'flicken'].filter(id => inv.inv[id] > 0).map(id => el('button', { class: 'jetzt', 'data-id': id, 'data-taste': Keys.of('solo', id), title: `${ITEMS[id].n}: ${ITEMS[id].txt}`, 'aria-label': `${ITEMS[id].n} einsetzen, ${inv.inv[id]} übrig`, onclick: () => app.use(s, id) }, Art.icon(id, 38), el('b', {}, String(inv.inv[id])))));
    $('#hud').style.setProperty('--n', $('#sofort').children.length);
    // Gleiche Waffen wie eben: nur die Zahlen ändern, damit ein laufender Wisch nicht abreißt
    const box = $('#waffen'), ids = app.arms(s), n = id => (id === 'kugel' ? '∞' : String(inv.inv[id])), rad = this._isWheel(ids.length), key = ids.join() + rad;
    if (key === this.armKey) for (const b of box.children) b.lastChild.textContent = n(b.dataset.id);
    else {
      this.armKey = key; this.rad = rad; this.onWheel = false; $('#hud').classList.toggle('rad', rad); this.rollT = performance.now() + 300;   // das Rad läuft im Kreis: drei gleiche Runden, die mittlere zählt
      box.replaceChildren(...(rad ? [0, 1, 2] : [1]).flatMap(k => ids.map((id, i) => el('button', { class: 'waffe', 'data-taste': i < 9 ? i + 1 : null, onpointerenter: e => e.pointerType === 'mouse' && this.armInfo(id), onpointerleave: e => e.pointerType === 'mouse' && this.armInfo(null), role: 'option', tabindex: k === 1 ? null : -1, 'aria-hidden': k === 1 ? null : 'true', 'data-id': id, 'aria-label': `${ITEMS[id].n}${id === 'kugel' ? '' : ', ' + inv.inv[id] + ' übrig'}`, onclick: e => { this.tapped = e.currentTarget; app.choose(s, id); this.tapped = null; } }, Art.icon(id, 44), el('b', {}, n(id))))));
      if (rad) { const b = box.children[ids.length + Math.max(0, ids.indexOf(s.weapon))]; box.scrollLeft = this._mid(b); }
    }
    this.pickArm(s);
  }
  /* kurz sagen, was die Waffe tut */
  armInfo(id, ms) {
    clearTimeout(this.infoT); const l = $('#lade'); if (!id) { l.classList.remove('info'); return; }
    $('#waffenInfo').textContent = ITEMS[id].txt; l.classList.add('info'); if (ms) this.infoT = setTimeout(() => l.classList.remove('info'), ms);
  }
  _isWheel(n) { const l = $('#lade'); return TOUCH && !this.duo && n * 66 + 14 > (l.clientWidth || innerWidth); }
  _mid(b) { const box = $('#waffen'); return b.offsetLeft + b.offsetWidth / 2 - box.clientWidth / 2; }
  _nearest(ok = () => true) { const box = $('#waffen'); let best = null, d = 1e9; for (const b of box.children) { const k = Math.abs(this._mid(b) - box.scrollLeft); if (k < d && ok(b)) { d = k; best = b; } } return best; }
  pickArm(s, swiped) {
    if (this.duo) { this.duoBoard(); return; } if (this.spukt) return; const box = $('#waffen'), inv = this.model.invs[s.pid]; $('#waffenName').replaceChildren(ITEMS[s.weapon].n, s.weapon === 'kugel' || !inv ? '' : el('i', {}, `×${inv.inv[s.weapon]}`));
    const cur = this.tapped || this._nearest(b => b.dataset.id === s.weapon); for (const b of box.children) b.setAttribute('aria-selected', b === cur); if (!cur || swiped) return;
    if (Math.abs(this._mid(cur) - box.scrollLeft) > 2) { this.rollT = performance.now() + 450; box.scrollTo({ left: this._mid(cur), behavior: this.app.view.reduced ? 'auto' : 'smooth' }); }
  }
  /* Handy: Passen alle Waffen aufs Brett, wählt der Finger im Darüberwischen. Sonst ist das Brett ein Rad, und was in der Mitte rastet, ist geladen. */
  _wheelBar() {
    const box = $('#waffen'), touch = () => { this.rollT = 0; }, later = () => { clearTimeout(this.stillT); this.stillT = setTimeout(() => this._recentre(), 160); }, seat = () => (this.duo ? null : this.app.seats[0]);
    box.addEventListener('pointerdown', touch); box.addEventListener('touchstart', () => { this.onWheel = true; }, { passive: true }); for (const n of ['touchend', 'touchcancel']) box.addEventListener(n, () => { this.onWheel = false; later(); }); box.addEventListener('touchmove', e => { touch(); const s = seat(), q = e.touches[0]; if (this.rad || !s) return; const b = document.elementFromPoint(q.clientX, box.getBoundingClientRect().top + 40)?.closest?.('.waffe'); if (b) { this.tapped = b; this.app.choose(s, b.dataset.id); this.tapped = null; } }, { passive: true });
    box.addEventListener('scroll', () => {
      const s = seat(); if (!this.rad || !s) return; later();
      if (performance.now() < (this.rollT || 0)) return; const b = this._nearest(); if (b && b.getAttribute('aria-selected') !== 'true') { if (b.dataset.id !== s.weapon) this.app.choose(s, b.dataset.id, true); this.pickMark(b); }
    }, { passive: true });
  }
  pickMark(cur) { for (const b of $('#waffen').children) b.setAttribute('aria-selected', b === cur); }
  /* Rad steht und kein Finger liegt darauf: unbemerkt in die mittlere Runde zurücksetzen */
  _recentre() {
    if (this.onWheel) return; const box = $('#waffen'), n = box.children.length / 3, b = this._nearest(), i = [...box.children].indexOf(b); if (!this.rad || !b || (i >= n && i < 2 * n)) return;
    const to = box.children[n + (i % n)]; this.rollT = performance.now() + 120; box.style.scrollSnapType = 'none'; box.scrollLeft += this._mid(to) - this._mid(b); box.style.scrollSnapType = ''; if (b.getAttribute('aria-selected') === 'true') this.pickMark(to);
  }
  duoBoard() {
    const K = (p, ...a) => a.map(x => Keys.of(p, x)).join(' '), keys = ['duoA', 'duoB'].map(p => [`${K(p, 'left', 'right')} zielen, ${K(p, 'fire')} halten: Feuer`, `${K(p, 'prev', 'next')} Waffe, ${K(p, 'walkL', 'walkR')} laufen, ${K(p, 'kuppel')} Kuppel, ${K(p, 'flicken')} Flicken`]);
    [...$('#duo').children].forEach((box, i) => { const s = this.app.seats[i], inv = s && this.model.invs[s.pid], p = s && this.model.player(s.pid); if (!p || !inv) return; box.style.setProperty('--c', COLORS[p.color].c); if (this.app.dead.has(s.pid)) { const P = i ? 'duoB' : 'duoA'; box.replaceChildren(Art.icon('spuk', 44), el('b', {}, 'Geisterbombe'), el('small', {}, `${K(P, 'left', 'right')} schweben, ${K(P, 'fire')}: Bombe`, el('br'), `${K(P, 'kuppel')} dreht den Wind`)); return; } box.replaceChildren(Art.icon(s.weapon, 44), el('b', {}, `${ITEMS[s.weapon].n}${s.weapon === 'kugel' ? '' : ` ×${inv.inv[s.weapon]}`}`), el('small', {}, keys[i][0], el('br'), keys[i][1])); });
  }
  shout(big, small, short) { const a = $('#ansage'); a.classList.toggle('klein', !!short); a.replaceChildren(...(big ? [el('span', {}, big)] : []), ...(small ? [el('small', {}, small)] : [])); clearTimeout(this.shoutT); }
  say(big, small, ms, short) { this.shout(big, small, short); if (ms) this.shoutT = setTimeout(() => this.shout(''), ms); }

  /* Leben in der Kopfleiste; steht ein Turm hinter Leiste oder Windanzeige, werden sie durchsichtig */
  heads(S, now) {
    for (const t of S.towers) { const b = this.bars?.get(t.id); if (b) { const weg = t.x < -100; if (b.weg !== weg) b.kopf.hidden = b.weg = weg; } const v = t.alive ? Math.ceil(clamp(t.hp / t.maxHp, 0, 1) * 20) * 5 : 0; if (b && b.v !== v) { b.v = v; b.bar.style.width = v + '%'; b.bar.classList.toggle('knapp', v <= 35); } }
    if (now < this.boxT) return; this.boxT = now + 150; const v = this.app.view, s = v.cam.s;
    for (const id of ['#chips', '#mitte']) { const e = $(id), r = e.getBoundingClientRect(), tag = id === '#mitte' && $('#regel').getBoundingClientRect(), unten = Math.max(r.bottom, tag ? tag.bottom : 0), hit = S.towers.some(t => { if (!t.alive) return false; const [x, y] = v.toScreen(t.x, t.y), w = Math.max(34, 42 * s); return x + w > r.left && x - w < r.right && y > r.top && y - 185 * s < unten + 4; }); e.classList.toggle('blass', hit); }
  }
  /* einmal je Bild */
  frame(S) {
    if (this.screen !== 'hud' || !S) return; const app = this.app, m = this.model, now = performance.now(); this.heads(S, now);
    // Einzählen
    if (!m.live && m.phaseEnd && !m.last && app.phase === 'battle') { const rest = (m.phaseEnd - now) / 1000 - 0.4, R = !m.cfg.geschichte && REGELN[m.regel], n = R && rest > 3 ? 4 : clamp(Math.ceil(rest), 1, 3); if (n !== this.count) { this.count = n; if (n > 3) this.shout(`${R.n}!`, R.txt, true); else this.shout(String(n), m.cfg.geschichte ? KAPITEL[m.round].auftrag : `Runde ${m.round} von ${m.cfg.rounds}: ${R ? R.n : app.view.B.n}`); app.audio.play(n > 3 ? 'regel' : 'count'); } }
    if (m.cfg.geschichte) this.auftrag(S);
    const w = Math.round(S.wind); if (w !== this.windV) { this.windV = w; $('#wind').style.setProperty('--w', clamp(w * 0.85, -50, 50)); $('#wind b').textContent = Math.abs(w) < 3 ? 'still' : w < 0 ? `← ${-w}` : `${w} →`; $('#wind').setAttribute('aria-label', `Wind ${Math.abs(w)} nach ${w < 0 ? 'links' : 'rechts'}`); }
    if (this.floodT && m.live) { const s = Math.ceil((this.floodT - now) / 1000), t = s > 0 && s <= 20 ? `Flut in ${s}` : ''; if (t !== this.clockV && s > 0) { this.clockV = t; $('#uhr').textContent = t; } }
    const s = app.seats[0], t = s && S.towers.find(q => q.id === s.pid), on = !!(t && t.alive && m.live), spukt = !!app.geist(s), raus = app.seats.length > 0 && app.seats.every(q => app.dead.has(q.pid)) && m.live;
    if (spukt !== this.spukt) { this.spukt = spukt; this.gaugeV = ''; $('#hud').classList.toggle('spukt', spukt); this.arms(); }
    $('#feuer').hidden = $('#sofort').hidden = !t || !(t.alive || spukt) || this.duo; $('#lade').hidden = !t || !t.alive || this.duo; $('#beine').hidden = !(t && (spukt || (t.alive && t.legs))) || this.duo;
    $('#seil').hidden = !m.welt || !t?.alive; if (m.welt) { if (now > (this.karteT || 0)) { this.karteT = now + 90; app.view.malKarte($('#karte').firstChild, S, app.seats.map(q => q.pid)); } const h = !!t?.seil; if (h !== this.haengt) { this.haengt = h; $('#seil').classList.toggle('haengt', h); } $('#seil').classList.toggle('leer', !!t && !t.seil && t.steam < SEIL.dampf); }
    $('#spulen').hidden = !raus || app.multi || !!m.cfg.geschichte; if (raus && !app.multi) { const x = app.src.speed > 1 ? 'Wieder normal' : 'Vorspulen'; if ($('#spulen').textContent !== x) $('#spulen').textContent = x; }
    if (t && !this.duo) {
      if (spukt) { const w = Math.round(t.steam / 2) * 2, b = $('#sofort .wind'); if (b && w !== this.puste) { this.puste = w; b.style.setProperty('--p', w + '%'); b.classList.toggle('leer', w < 100); } }
      const o = t.cool > 0 ? Math.round((t.cool / t.coolMax) * 100) : 0, c = s.held ? s.c : 0, F = $('#feuer'), key = `${o}|${Math.round(c * 200)}|${s.mark.toFixed(2)}|${on}|${!!s.shot}|${s.held}|${s.zuend}|${F.classList.contains('weg')}`;
      if (key !== this.gaugeV) { this.gaugeV = key; $('#ring').style.strokeDashoffset = o; $('#glut').style.strokeDasharray = `${c * 75} 200`; $('#glut').style.stroke = mix('#f4b41f', '#ff5a3c', c); $('#marke').style.transform = `rotate(${-135 + s.mark * 270}deg)`; F.classList.toggle('laedt', !s.zuend && (o > 0 || !(on || spukt))); F.classList.toggle('zuendet', !!s.zuend); F.classList.toggle('druck', s.held); F.classList.toggle('wartet', !!s.shot && !s.held); $('#feuer span').textContent = s.held ? (F.classList.contains('weg') ? 'Stopp' : String(Math.round(c * 100))) : s.zuend ? 'Bumm!' : s.shot ? 'Lädt' : spukt ? 'Bombe' : 'Feuer'; }
      if (t.legs) { $('#dampf i').style.width = t.steam + '%'; $('#dampf').classList.toggle('leer', t.steam < 18); }
    }
    this.tips(t, on, S);
  }
  /* Kurzer Seilkurs für die erste Partie im Advanced Mode */
  weltTipp(s, t, now) {
    const K = a => Keys.of('solo', a), app = this.app; if (s.zuend) return { schaf: 'Noch mal Feuer: Das Schaf knallt!', banane: 'Noch mal Feuer: Die Banane platzt!' }[s.zuend] || 'Und noch mal Feuer: Bananensalat!'; let n = this.seilTipp ??= Store.get('seiltipps', 0); if (n > 3) return '';
    const vor = q => { this.seilTipp = n = q; this.seilT = now + 900; Store.set('seiltipps', q); }; if (now < (this.seilT || 0)) return this.tipV;
    if (n === 0) { if (t.seil?.st === 1) vor(1); return TOUCH ? 'Ninja-Seil! Halt den Seilknopf gedrückt. Der Ring zeigt, wo der Haken greift.' : `Ninja-Seil! Ziel auf eine Insel und drück die rechte Maustaste oder ${K('seil')}.`; }
    if (n === 1) { if (t.seil && Math.abs(t.vx || 0) > 260) vor(2); return TOUCH ? 'Weiter halten und mit der Daumenscheibe in eine Richtung schwingen.' : `Schwing mit ${K('walkL')} und ${K('walkR')}. ${K('hoch')} macht das Seil kürzer, ${K('runter')} länger.`; }
    if (n === 2) { if (!t.seil) vor(3); return TOUCH ? 'Im Schwung loslassen, dann fliegst du! In der Luft gleich wieder drücken.' : 'Im Schwung noch mal drücken, dann fliegst du!'; }
    const z = app.view.frei?.z; this.z0 ??= z; if (Math.abs(z - this.z0) > 0.05 || app.view.frei?.karte) { vor(4); this.z0 = null; } return TOUCH ? 'Mit zwei Fingern zoomen. Tipp auf die Karte zeigt die ganze Welt.' : `Mausrad zoomt. ${K('karte')} zeigt die ganze Welt, ${K('prev')} und ${K('next')} wechseln die Waffe.`;
  }
  tips(t, on, S) {
    const app = this.app, s = app.seats[0], now = performance.now(), buch = this.model.cfg.geschichte && !this.model.last ? this.buchTipp(s, t, on, S) : ''; let text = '';
    if (app.src?.net?.hostPause) text = 'Der Gastgeber hat das Spiel gerade nicht offen.';
    else if (app.src?.net?.lagging?.()) text = 'Warte auf die Verbindung …';
    else if (buch) text = buch;
    else if (!s && app.multi && !app.watch) text = 'Du schaust zu und steigst in der nächsten Runde ein.';
    else if (s && app.seats.every(q => app.dead.has(q.pid)) && !this.model.last) {
      const K = a => Keys.of('solo', a); if (this.duo) text = 'Beide Türme sind Schutt. Spukt weiter oder spult vor.'; else if (s.spuke < 2) text = TOUCH ? 'Du spukst! Zieh auf dem Bild zum Schweben und wirf Bomben.' : `Du spukst! Schweb mit der Maus oder ${K('walkL')} und ${K('walkR')}. Klick oder ${K('fire')} wirft Bomben.`; else if (s.spuke < 4) text = TOUCH ? 'Der runde Knopf neben „Bombe“ dreht den Wind.' : `${K('kuppel')} dreht den Wind. Gewinnen geht nicht mehr, ärgern schon.`;
    }
    else if (on && this.model.welt && (text = this.weltTipp(s, t, now))) { /* der Seilkurs geht vor */ }
    else if (on && !this.duo) {
      const K = a => Keys.of('solo', a), many = app.arms(s).length > 1, next = n => { this.tipStep = n; this.tipT = now + 700; };
      if (now < (this.tipT || 0)) text = this.tipV;
      else if (this.tipStep === 0) { text = TOUCH ? 'Zieh auf dem Bild: Das Rohr zeigt zu deinem Finger.' : 'Das Rohr zeigt zur Maus.'; if (s.aimed > 25) next(1); }
      else if (this.tipStep === 1) { text = TOUCH ? 'Halte Feuer gedrückt: je länger, desto weiter. Loslassen schießt.' : `Maustaste oder ${K('fire')} halten: je länger, desto weiter. Loslassen schießt.`; if (s.shots) next(2); }
      else if (TOUCH && this.tipStep >= 2 && !(this.drehTipp ??= Store.get('drehtipp', 0))) { text = 'Beim Feuerhalten links und rechts wischen dreht das Rohr.'; this.drehAb ??= s.shots; if (s.gedreht > 12 || s.shots > this.drehAb + 3) { this.drehTipp = 1; Store.set('drehtipp', 1); this.tipT = now + 700; } }
      else if (this.tipStep === 2 && many) { text = TOUCH ? 'Andere Waffe? Wisch über die Leiste unten.' : `Andere Waffe? ${this.model.welt ? 'Klick sie an oder drück' : 'Mausrad drehen oder'} ${K('prev')} und ${K('next')}.`; if (s.picks) next(3); }
      else if (this.tipStep >= 2 && this.tipStep < 4 && t.legs && !this.model.welt) { text = TOUCH ? 'Dein Turm hat Beine! Lauf mit den Pfeilen.' : `Dein Turm hat Beine! Lauf mit ${K('walkL')} und ${K('walkR')}.`; if (t.walking) { this.tipStep = 4; Store.set('tipps2', 4); } }
    }
    if (text !== this.tipV) { this.tipV = text; if (text) $('#tipp').textContent = text; $('#tipp').classList.toggle('da', !!text); }
  }

  /* ----------------------------------------------- Schuss der Runde --- */
  schuss(b, film) {
    this.show('schuss'); const m = this.model, app = this.app, p = b && m.player(b.o); $('#schuss').classList.toggle('ohne', !film); $('#schussWeiter').hidden = !app.seats.length && !app.isHost; $('#schussWeiter').disabled = false; $('#schussWeiter').textContent = 'Weiter'; if (!p) return;
    const NAME = { spuk: SPUK.n, huhn: HUHN.n, wumms: 'Doppelwumms' }, was = b.dumm ? [b.dumm > 2 ? 'trifft das eigene Team' : b.dumm > 1 ? 'schießt sich selbst vom Hügel' : 'trifft sich selbst', `${b.selbst} Schaden`] : [b.id === 'spuk' ? 'aus dem Jenseits' : b.id === 'huhn' ? 'mit Anlauf losgekickt' : b.id === 'wumms' ? 'zu zweit genau getroffen' : b.tot > 1 ? 'räumt gleich doppelt ab' : '', `${b.dmg} Schaden`, b.tot ? mal(b.tot, 'Abschuss', 'Abschüsse') : '', b.id !== 'spuk' && b.id !== 'wumms' && b.weit >= 160 ? `${meter(b.weit)} Meter weit` : ''];
    $('#schussWer').replaceChildren(Art.portrait(p.design, p.color, 104)); $('#schussName').textContent = `${NAME[b.id] || ITEMS[b.id].n} von ${p.name}`; $('#schussWas').textContent = was.filter(Boolean).join(' · '); if (film) Object.assign(app.view.regie, { o: $('#schussTitel').offsetHeight, u: $('#schussTafel').offsetHeight }); $('#schussWeiter').focus({ preventScroll: true });
  }
  schussDone() { const app = this.app, b = $('#schussWeiter'); if (!app.seats.length) { app.src.match && (app.src.match.timer = 0); return; } for (const s of app.seats) app.src.cmd(s.pid, 'ready', 1); if (app.multi) { b.disabled = true; b.textContent = 'Gleich …'; } }

  /* ------------------------------------------------------ Zeughaus --- */
  shop() {
    this.show('laden'); this.resize(); this.shopSeat = 0; this.bought = {}; this.waiting = false; const m = this.model;
    const neuheit = id => (ITEMS[id].nur ? ITEMS[id].price : 0);   // im Advanced Mode steht oben, was es nur dort gibt
    $('#ladenTitel').replaceChildren('Zeughaus'); this.cards.clear(); const box = $('#regal');
    $('#gruppen').replaceChildren(...SHOP_GROUPS.map(([g, n]) => el('button', { type: 'button', 'data-g': g, onclick: () => { this.app.audio.play('click'); $('#regal h3[data-g=' + g + ']').scrollIntoView({ block: 'start', behavior: this.app.view.reduced ? 'auto' : 'smooth' }); } }, n)));
    box.replaceChildren(...SHOP_GROUPS.flatMap(([g, n, t]) => [el('h3', { 'data-g': g }, n, el('small', {}, t)), el('div', { class: 'karten' }, ITEM_IDS.filter(id => ITEMS[id].g === g && imLaden(id, m.cfg.welt)).sort((a, b) => neuheit(b) - neuheit(a)).map(id => {
      const it = ITEMS[id], hab = el('span', { class: 'hab', hidden: true }), back = el('button', { class: 'zurueck', hidden: true, onclick: () => this.giveBack(id) }, 'Zurück');
      const card = el('button', { class: 'karte', onclick: () => this.buy(id) }, Art.icon(id, 50), el('b', {}, it.n), el('p', {}, it.txt), el('span', { class: 'preis' }, `${taler(it.price)} Taler${it.pack > 1 ? ` für ${it.pack}` : ''}`), hab);
      this.cards.set(id, { card, hab, back }); return el('div', { class: 'huelle' }, card, back);
    }))]));
    box.scrollTop = 0; $('#ladenInhalt').scrollTop = 0; this.stand(); this.shopPaint(); this.shopTab(); void m;
  }
  /* zeigt an, in welcher Abteilung man gerade steht */
  shopTab() {
    const y = $('#gruppen').getBoundingClientRect().bottom + 24, hs = [...document.querySelectorAll('#regal h3')], boxes = [$('#regal'), $('#ladenInhalt')], end = boxes.some(b => b.scrollTop > 4 && b.scrollTop + b.clientHeight > b.scrollHeight - 4);
    const cur = end ? hs.at(-1) : hs.filter(h => h.getBoundingClientRect().top < y).at(-1) || hs[0]; for (const b of $('#gruppen').children) b.setAttribute('aria-pressed', b.dataset.g === cur?.dataset.g);
  }
  seat() { return this.app.seats[this.shopSeat]; }
  buy(id) {
    const s = this.seat(), v = s && this.model.invs[s.pid]; if (!v) return; const it = ITEMS[id];
    if (it.runde && v.equip[id]) { this.giveBack(id); return; }
    if (v.money < it.price) { this.app.audio.play('no'); this.toast(`Dafür fehlen dir ${taler(it.price - v.money)} Taler.`, 1800); return; }
    this.bought[id] = (this.bought[id] || 0) + 1; this.app.audio.play('buy'); this.app.src.cmd(s.pid, 'buy', id);
  }
  giveBack(id) { const s = this.seat(); if (!s || !(this.bought[id] > 0)) return; this.bought[id]--; this.app.audio.play('click'); this.app.src.cmd(s.pid, 'back', id); }
  shopPaint() {
    const s = this.seat(), v = s && this.model.invs[s.pid], m = this.model, g = $('#geld'); $('#ladenFertig').hidden = !s;
    if (!v) { g.textContent = ''; for (const { card } of this.cards.values()) card.classList.add('knapp'); return; }
    g.textContent = `${taler(v.money)} Taler`;
    for (const [id, { card, hab, back }] of this.cards) { const it = ITEMS[id], n = it.runde ? 0 : v.inv[id] || 0, an = it.runde && v.equip[id]; card.classList.toggle('knapp', v.money < it.price && !an); card.classList.toggle('gekauft', !!an || this.bought[id] > 0); hab.hidden = !(n || an); hab.textContent = an ? 'an' : n; back.hidden = !(this.bought[id] > 0); }
    const p = m.player(s.pid), last = this.shopSeat === this.app.seats.length - 1; $('#ladenTitel').textContent = this.app.seats.length > 1 && p ? `${p.name} kauft ein` : 'Zeughaus';
    const wait = m.players.filter(q => q.ai < 0 && q.conn && !q.ready); this.waiting = !!(p && p.ready && this.app.multi && wait.length);
    $('#ladenFertig').textContent = this.waiting ? 'Doch noch etwas' : !last ? 'Weiter' : !m.cfg.geschichte ? `Auf in Runde ${m.round + 1}` : m.cfg.wieder ? 'Nochmal!' : `Auf in Kapitel ${m.cfg.kapitel}`;
  }
  shopDone() {
    const app = this.app; if (this.waiting) { app.src.cmd(this.seat().pid, 'ready', 0); return; }
    if (this.shopSeat < app.seats.length - 1) { this.shopSeat++; this.bought = {}; $('#regal').scrollTop = 0; this.shopPaint(); return; }
    for (const s of app.seats) app.src.cmd(s.pid, 'ready', 1);
  }
  stand() {
    if (this.model.cfg.geschichte) { this.buchStand(); return; } const m = this.model, last = m.lastRows || {}; $('#stand').replaceChildren(el('h3', {}, `Nach Runde ${m.round} von ${m.cfg.rounds}`), m.cfg.teams ? this.punktestand() : '', el('div', { class: 'raenge' }, [...m.players].sort((a, b) => b.stars - a.stars || b.dmg - a.dmg).map(p => {
      const r = last[p.id]; return el('div', { class: `rang${this.app.uids.includes(p.uid) ? ' ich' : ''}${p.team ? ' team' : ''}`, style: p.team ? { '--t': TEAMS[p.team].c } : {} }, Art.portrait(p.design, p.color, 38), el('span', {}, p.name), el('b', {}, '★ ' + p.stars), el('small', {}, this.app.multi && p.ai < 0 ? (p.conn ? (p.ready ? 'ist bereit' : 'kauft noch ein') : 'ist weg') : r ? `${r[1]} Schaden${r[2] ? `, ${r[2]} ${r[2] > 1 ? 'Abschüsse' : 'Abschuss'}` : ''}` : ''));
    })));
  }
  shopFrame() { const e = this.model.phaseEnd, n = e ? Math.max(0, Math.ceil((e - performance.now()) / 1000)) : ''; if (n !== this.shopN) { this.shopN = n; $('#ladenZeit').textContent = n === '' ? '' : `0:${String(n).padStart(2, '0')}`; if (n && n <= 5) this.app.audio.play('count'); } }

  /* -------------------------------------------------------- Finale --- */
  final() {
    this.show('finale'); this.resize(); const m = this.model, app = this.app, rows = m.final || [], first = m.player(rows[0]?.[0]), T = m.siegteam, G = m.cfg.geschichte, wir = T && m.players.some(p => app.uids.includes(p.uid) && p.team === T), mine = T ? wir : first && app.uids.includes(first.uid) && app.uids.length === 1;
    $('#heldenSterne').hidden = true; if (G) this.buchFinale(); else {
    $('#finaleTitel').textContent = T ? `Team ${teamName(m.cfg.teams, T)} gewinnt ${m.punkte[T]} : ${m.punkte[3 - T]}` : !first ? '' : mine ? 'Der Hügel gehört dir!' : `${first.name} gehört der Hügel!`; app.audio.play(mine || !app.seats.length || app.uids.length > 1 ? 'win' : 'lose');
    const hMax = innerHeight < 560 ? 92 : clamp(innerHeight * 0.36, 138, 250), order = rows.map((r, i) => ({ r, i, p: m.player(r[0]) })).filter(o => o.p), narrow = innerWidth < 560, on = narrow ? order.slice(0, 3) : order, rest = narrow ? order.slice(3) : [], show = on.length > 2 ? [on[1], on[0], ...on.slice(2)] : on, size = clamp(innerHeight * 0.2, 60, 170);
    $('#podest').replaceChildren(...show.map(({ r, i, p }) => el('div', { class: `stufe${p.team ? ' team' : ''}`, style: p.team ? { '--t': TEAMS[p.team].c } : {} }, Art.portrait(p.design, p.color, i ? size * 0.8 : size, i > 2 ? 2 : i ? 1 : 0), el('span', {}, p.name), el('div', { style: { '--h': Math.max(78 - i, Math.round(hMax * [1, 0.76, 0.6, 0.48, 0.42, 0.38][i])) } }, el('b', {}, `${i + 1}.`), `★ ${r[1]}`, el('br'), el('small', {}, `${taler(r[4])} Schaden`)))));
    $('#podestRest').replaceChildren(...rest.map(({ r, i, p }) => el('li', { class: p.team ? 'team' : null, style: p.team ? { '--t': TEAMS[p.team].c } : {} }, el('b', {}, `${i + 1}.`), Art.portrait(p.design, p.color, 34), el('span', {}, p.name), el('small', {}, `${taler(r[4])} Schaden`), el('em', {}, `★ ${r[1]}`))));
    }
    const P = { ufo: ['UFO-Jäger', v => mal(v, 'Abschuss', 'Abschüsse')], huhn: ['Hühnerschreck', v => `${v} Hühner`], tanz: ['Tanzmeister', v => `${v}-mal`], mate: ['Falsche Seite', v => `${Math.round(v)} Schaden am eigenen Team`], weit: ['Längster Schuss', v => `${meter(v)} Meter`], selbst: ['Trifft am liebsten sich selbst', v => `${v}-mal`], nass: ['Geht gern baden', v => `${v}-mal`], spuk: ['Fleißigster Geist', v => `${v} Schaden`], kisten: ['Kistenjäger', v => mal(v, 'Kiste', 'Kisten')], daneben: ['Viel Lärm um nichts', v => `${v}-mal daneben`], genau: ['Scharfes Auge', v => `${v} % Treffer`] };
    const breit = innerWidth >= 1100 ? 4 : innerHeight < 560 && innerWidth < 760 ? 2 : 3; $('#preise').replaceChildren(...m.preise.filter(([k, id]) => P[k] && m.player(id)).slice(0, breit).map(([k, id, v]) => { const p = m.player(id); return el('li', {}, el('i', {}, Art.portrait(p.design, p.color, 64)), el('div', {}, el('b', {}, P[k][0]), el('span', {}, `${p.name}, ${P[k][1](v)}`))); }));
    $('#btnNochmal').hidden = !app.isHost; $('#btnNochmal').textContent = app.multi ? 'Zurück in den Raum' : G ? 'Kapitel wählen' : 'Revanche';
    $('#finaleHinweis').hidden = !app.multi || app.isHost; $('#finaleHinweis').textContent = 'Bleib hier: Der Gastgeber kann gleich die nächste Partie starten.';
  }
}
