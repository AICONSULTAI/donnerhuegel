'use strict';
/* Das Abenteuer auf dem Schirm: Kapitelwahl, Raum für die Helden, Dialogszenen, Aufgabe im Gefecht, Abspann.
   Drehbuch und Regeln stehen in geschichte.js. Der Fortschritt bleibt auf jedem Gerät, das einen Helden gespielt hat. */

const Lesezeichen = {
  stand() { const s = Store.get('geschichte', null) || {}; return { frei: clamp(s.frei | 0, 1, KAPITEL_N), st: s.st || {} }; },
  /* Ein Stern, der einmal geholt ist, bleibt */
  merke(k, sterne) { const s = this.stand(); s.st[k] = [0, 1, 2].map(i => (sterne[i] || s.st[k]?.[i] ? 1 : 0)); s.frei = Math.max(s.frei, Math.min(k + 1, KAPITEL_N)); Store.set('geschichte', s); },
};
const sternZiele = k => { const B = KAPITEL[k].bonus; return ['Geschafft', 'Kein Held umgefallen', B.zeit ? `In ${B.zeit} Sekunden` : B.oma ? 'Oma noch halb heil' : `${B.wumms}-mal Doppelwumms`]; };
const minuten = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

Object.assign(UI.prototype, {
  _buchWire() {
    const app = this.app; $('#btnStory').addEventListener('click', () => { app.audio.play('click'); this.buch(); });
    $('#szene').addEventListener('click', e => { if (e.target.closest('#szeneAus')) { app.audio.play('click'); this.szeneFertig(); } else this.szeneWeiter(); });
    addEventListener('keydown', e => {
      if (this.screen !== 'szene' || this.blocked || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'BUTTON') return;
      if (e.code === 'Escape') this.szeneFertig(); else if (['Space', 'Enter'].includes(e.code) || ['solo', 'duoA', 'duoB'].some(p => Keys.map[p].fire.includes(e.code))) this.szeneWeiter(); else return; e.preventDefault();
    });
  },

  /* ------------------------------------------------ Kapitelwahl --- */
  sterne(l, px) { return el('em', { class: 'sterne', 'aria-label': `${l.filter(Boolean).length} von 3 Sternen` }, l.map(v => el('i', { class: v ? 'an' : null, 'aria-hidden': 'true' }, '★'))); },
  /* Fünf Bilder nebeneinander. Was noch kommt, sieht man nur als Schatten. */
  etappen(get, set, n = 2) {
    const S = Lesezeichen.stand(), ziel = el('div', { class: 'aufgabe', role: 'status' }), row = el('div', { class: 'etappen', role: 'group', 'aria-label': 'Kapitel' });
    const paint = () => { const k = get(), K = KAPITEL[k], st = S.st[k] || [0, 0, 0]; [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', i + 1 === k)); ziel.replaceChildren(el('b', {}, mitZahl(K.auftrag, k, n)), el('ul', {}, sternZiele(k).map((t, i) => el('li', { class: st[i] ? 'an' : null }, el('i', { 'aria-hidden': 'true' }, '★'), t)))); };
    row.append(...KAPITEL.slice(1).map((K, i) => {
      const k = i + 1, zu = k > S.frei, B = BIOMES[K.biome], f = K.truppe[0].f, F = FIGUR[f];
      return el('button', { type: 'button', class: `etappe${zu ? ' zu' : ''}`, disabled: zu, 'aria-label': zu ? `Kapitel ${k}, noch zu` : `Kapitel ${k}: ${K.n}`, style: { '--h1': B.sky[0], '--h2': B.sky[2], '--h3': B.sky[3], '--g': B.turf, '--g2': B.turfLo }, onclick: () => { this.app.audio.play('click'); set(k); paint(); } },
        el('span', { class: 'bild' }, Art.portrait(F.d, F.c, 66, 0, f)), el('b', {}, zu ? '???' : K.n), this.sterne(S.st[k] || [0, 0, 0]));
    })); paint(); return el('div', { class: 'feld' }, row, ziel);
  },
  buch() {
    const app = this.app, o = app.opts.buch, S = Lesezeichen.stand(); o.k = S.st[KAPITEL_N] ? clamp(o.k, 1, KAPITEL_N) : S.frei; const los = f => () => { this.close(); f(); };
    this.dialog([el('h2', {}, 'Der geklaute Donner'), el('p', { class: 'vorspann' }, 'Auf dem Donnerhügel donnert es nicht mehr. Holt ihn euch zurück, zu zweit, zu dritt oder zu viert!'), this.etappen(() => o.k, v => app.setBuch('k', v)),
      this._grad(o),
      el('div', { class: 'reihe' }, el('button', { class: 'btn rot', id: 'buchRaum', onclick: los(() => app.openRoom('buch')) }, 'Zusammen mit Code'), TOUCH ? null : el('button', { class: 'btn senf', id: 'buchDuo', onclick: los(() => app.startStory(true)) }, 'Zu zweit an einer Tastatur'), el('button', { class: 'btn', id: 'buchAllein', onclick: los(() => app.startStory(false)) }, `Allein mit ${HELFER[0]}`))]);
    $('#dialog').classList.add('breit');
  },
  /* Raum: was der Gastgeber einstellt */
  buchFelder() { const app = this.app, o = app.opts.buch; return [this.etappen(() => o.k, v => app.setBuch('k', v), this.helden().length), this._grad(o)]; },
  _grad(o) { const f = this.choice('Schwierigkeit', GRAD, () => o.level, v => this.app.setBuch('level', v)); f.classList.add('zeilig'); return f; },
  buchHinweis(menschen, dabei) { const bot = this.model.players.find(p => p.ai >= 0)?.name || HELFER[0]; return this.app.isHost ? (menschen >= HELDEN ? 'Ihr seid komplett. Auf geht’s!' : menschen > 1 ? `Ihr seid zu ${['zweit', 'dritt'][menschen - 2]}, bis zu vier Helden passen rein. Je mehr ihr seid, desto zäher die Schurken.` : menschen || !this.app.watch ? `Schick den Code deinen Freunden, bis zu vier Helden passen rein. Bis dahin hilft ${bot}.` : 'Die Helden fehlen noch. Schick ihnen den Code.') : !dabei ? 'Vier Helden sind schon dabei. Du schaust zu.' : `Kapitel ${this.model.cfg.kapitel}: ${KAPITEL[this.model.cfg.kapitel].n}. Der Gastgeber startet.`; },

  /* ---------------------------------------------------- Dialogszenen --- */
  helden() { return this.model.players.filter(p => !p.fig); },
  szene(sz) {
    this.show('szene'); const app = this.app, [art, k, st, , sek] = sz, K = KAPITEL[k], vor = art === 'vor'; $('#szene').className = `screen ${art}`;
    $('#szeneKapitel').textContent = vor ? `Kapitel ${k} von ${KAPITEL_N}` : `Kapitel ${k}: ${K.n}`; $('#szeneTitel').textContent = vor ? K.n : art === 'nieder' ? 'Umgepustet!' : k === KAPITEL_N ? 'Der Donner ist frei!' : 'Geschafft!';
    $('#szeneZiel').replaceChildren(...(art === 'nach' ? sternZiele(k).map((t, i) => el('span', { class: `stern${st[i] ? ' an' : ''}`, style: { '--i': i } }, el('i', { 'aria-hidden': 'true' }, '★'), i || !sek ? t : `Geschafft in ${minuten(sek)}`)) : [el('span', { class: 'auftrag' }, mitZahl(K.auftrag, k, this.helden().length))]));
    if (art === 'nach') st.forEach((v, i) => v && setTimeout(() => this.sz === z && app.audio.play('stern', { pitch: i }), 500 + i * 320));
    // das höchste Textfeld gibt die Höhe vor, sonst hüpft das Bild von Satz zu Satz
    const p = $('#szeneSatz'); p.style.minHeight = ''; let h = 0; for (const [, t] of K[art]) { p.replaceChildren(this._satz(t, k)); h = Math.max(h, p.offsetHeight); } p.style.minHeight = h + 'px'; p.replaceChildren();
    const z = this.sz = { art, k, zeilen: K[art], i: -1, n: 0, len: 0, warte: 0, pid: -1, fertig: false, frei: performance.now() + 450 }, sitz = app.seats.length > 0; $('#szeneKnopf').hidden = !sitz; for (const b of [$('#szeneWeiter'), $('#szeneAus')]) b.disabled = false; $('#szeneAus').hidden = false; document.activeElement?.blur?.(); this._sprich();
  },
  _satz(t, k) { const H = this.helden().map(p => p.name); return mitZahl(t, k, H.length).replace('{alle}', H.length > 1 ? `${H.slice(0, -1).join(', ')} und ${H.at(-1)}` : H[0] || 'Held'); },
  /* h1 und h2 im Drehbuch: Sind drei oder vier dabei, kommt jeder mal zu Wort */
  _sprecher(wer, k) { const H = this.helden(); return H[((wer === 'h2' ? 1 : 0) + (H.length > 2 && (k === 3 || k === 4) ? 2 : 0)) % (H.length || 1)]; },
  /* nächster Satz */
  _sprich() {
    const z = this.sz, [wer, text, fx] = z.zeilen[++z.i], app = this.app, m = this.model, H = this.helden(), p = wer === 'h1' || wer === 'h2' ? this._sprecher(wer, z.k) : m.players.find(q => q.fig === wer), F = FIGUR[wer], name = p?.name || F?.n || 'Held', design = p?.design ?? F?.d ?? 0, color = p?.color ?? (F ? figFarbe(wer, H.map(q => q.color)) : 0);
    z.pid = p ? p.id : -1; z.text = this._satz(text, z.k); z.len = z.text.length; z.n = app.view.reduced ? z.len : 0; z.warte = 0; $('#szeneWer').replaceChildren(Art.portrait(design, color, innerHeight < 560 ? 104 : 168, z.art === 'nieder' && p && !p.fig ? 1 : 0, p?.fig || (F ? wer : ''))); $('#szeneWer').classList.remove('da'); void $('#szeneWer').offsetWidth; $('#szeneWer').classList.add('da');
    $('#szeneName').textContent = name; $('#szeneName').style.color = mix(COLORS[color].c, '#ffffff', 0.45); $('#szeneSatz').setAttribute('aria-label', z.text); this._tippe(); app.audio.play('voice', { pitch: p ? p.id : design, hoch: STIMME[wer] || 1 });
    $('#szeneWeiter').textContent = z.i < z.zeilen.length - 1 ? 'Weiter' : z.art === 'vor' ? 'Auf geht’s!' : z.art === 'nieder' ? 'Nochmal!' : z.k === KAPITEL_N ? 'Ende gut!' : 'Zum Zeughaus';
    if (fx === 'donner') setTimeout(() => { if (this.sz !== z) return; app.audio.play('donner', {}); app.view.shake = 0.8; if (!app.view.reduced) app.view.flash = 0.9; app.buzz(200); }, 350);
  },
  _tippe() { const z = this.sz, n = Math.floor(z.n); if (n === z.gezeigt && z.i === z.satz) return; z.gezeigt = n; z.satz = z.i; $('#szeneSatz').replaceChildren(z.text.slice(0, n), el('span', { class: 'gleich', 'aria-hidden': 'true' }, z.text.slice(n))); },
  /* Tippen lässt erst ausreden, dann kommt der nächste Satz */
  szeneWeiter(auto) {
    const z = this.sz; if (!z || z.fertig || (!auto && (performance.now() < z.frei || !this.app.seats.length))) return;
    if (z.n < z.len) { z.n = z.len; this._tippe(); return; } this.app.audio.play('click'); if (z.i < z.zeilen.length - 1) this._sprich(); else this.szeneFertig();
  },
  szeneFertig() { const app = this.app, z = this.sz; if (!z || z.fertig || !app.seats.length || performance.now() < z.frei) return; z.fertig = true; for (const s of app.seats) app.src.cmd(s.pid, 'ready', 1); z.n = z.len; this._tippe(); this.szeneWarten(); },
  /* online: Wer schon durch ist, wartet auf die anderen */
  szeneWarten() { const z = this.sz, app = this.app, b = $('#szeneWeiter'); if (!z?.fertig || !app.multi) return; const w = this.model.players.find(p => p.ai < 0 && p.conn && !p.ready && !app.uids.includes(p.uid)); b.disabled = true; $('#szeneAus').hidden = true; b.textContent = w ? `Warte auf ${w.name} …` : 'Gleich …'; },
  szeneFrame(S, dt) {
    const z = this.sz, v = this.app.view; if (!z || this.screen !== 'szene') return; const t = S?.towers.find(q => q.id === z.pid && q.x > -100), nah = Math.max(v.base * 1.25, v.vw / 1000), F = v.regie ||= { x: v.W / 2, y: 800, z: 1 };
    if (t) Object.assign(F, { x: t.alive ? t.x : v._v(t.id).rx || t.x, y: t.y - 60, z: 0.92 }); else Object.assign(F, { x: v.W / 2, y: 700, z: v.base / nah }); F.o = $('#szeneKopf').offsetHeight; F.u = $('#szeneTafel').offsetHeight;
    if (z.n < z.len) { z.n = Math.min(z.len, z.n + dt * 46); this._tippe(); } else if (!this.app.seats.length && z.i < z.zeilen.length - 1 && (z.warte += dt) > 1.5 + z.len * 0.028) this.szeneWeiter(true);
  },
  /* spricht gerade und wackelt dabei: Nummer des Turms */
  redet() { const z = this.screen === 'szene' && this.sz; return z && z.n < z.len ? z.pid : -1; },

  /* ------------------------------------------------------- Gefecht --- */
  auftrag(S) {
    const [a, b] = S.ziel || [0, 1], k = this.model.round, K = KAPITEL[k]; if (!K || !S.ziel) return; const key = `${k}|${a}`; if (key === this.zielV) return; const erst = this.zielV?.split('|')[0] !== String(k); this.zielV = key; const r = $('#regel');
    r.textContent = K.ziel === 'zeit' ? `${K.kurz} ${minuten(b - a)}` : K.ziel === 'boss' ? `${K.kurz} ${a} %` : `${K.kurz} ${a}/${b}`; r.style.setProperty('--p', `${(K.ziel === 'boss' ? 1 - a / b : a / b) * 100}%`); r.className = 'ziel';
    if (!erst && a && K.ziel !== 'zeit' && K.ziel !== 'boss') { void r.offsetWidth; r.classList.add('ping'); }
  },
  buchTipp(s, t, on, S) {
    const m = this.model, now = performance.now(), H = this.helden(), turm = q => S.towers.find(o => o.id === q.id), andere = H.filter(q => q.id !== s?.pid && turm(q)); if (!m.live) return '';
    const o = andere.map(turm).find(q => !q.alive && q.bau > 0), p = o && m.player(o.id), nah = t && !t.alive && andere.filter(q => turm(q).alive).sort((a, b) => Math.abs(turm(a).x - t.x) - Math.abs(turm(b).x - t.x))[0];
    if (!s) return this.app.watch ? '' : 'Die Helden sind schon unterwegs. Du schaust zu.';
    if (t && !t.alive && t.bau > 0) return this.duo ? '' : t.hilfe && nah ? `${nah.name} hilft dir hoch: noch ${Math.ceil(t.bau)} Sekunden.` : s.spuke < 3 ? 'Wirf Geisterbomben auf die Schurken: Jeder Treffer baut dich schneller auf.' : '';
    if (on && o) return o.hilfe ? '' : `${p.name} liegt am Boden. Stell dich daneben und hilf!`;
    if (on && !this.wummsKennt && this.tipStep >= 2 && now > this.goT + 5000 && now < this.goT + 15000) return 'Trefft zu zweit kurz nacheinander denselben Schurken: Dann macht es Doppelwumms!'; return '';
  },

  /* ------------------------------------------- Zeughaus und Abspann --- */
  buchStand() {
    const m = this.model, k = m.cfg.kapitel, K = KAPITEL[k], last = m.lastRows || {}, S = Lesezeichen.stand().st; if (!K) return;
    $('#stand').replaceChildren(el('h3', {}, m.cfg.wieder ? 'Auf ein Neues' : `Als Nächstes: Kapitel ${k}`), el('div', { class: 'naechstes' }, el('b', {}, K.n), el('span', {}, mitZahl(K.auftrag, k, this.helden().length)), m.cfg.wieder ? el('small', {}, 'Eure Waffen sind wieder da, und ihr haltet jetzt mehr aus.') : this.sterne(S[k] || [0, 0, 0])),
      el('div', { class: 'raenge' }, this.helden().map(p => { const r = last[p.id]; return el('div', { class: `rang team${this.app.uids.includes(p.uid) ? ' ich' : ''}`, style: { '--t': TEAMS[1].c } }, Art.portrait(p.design, p.color, 38), el('span', {}, p.name), el('b', {}, ''), el('small', {}, this.app.multi && p.ai < 0 ? (p.conn ? (p.ready ? 'ist bereit' : 'kauft noch ein') : 'ist weg') : r ? `${r[1]} Schaden${r[2] ? `, ${mal(r[2], 'Abschuss', 'Abschüsse')}` : ''}` : 'ist dabei')); })));
  },
  buchFinale() {
    const m = this.model, app = this.app, alle = m.alle || {}, ks = Object.keys(alle).map(Number).sort((a, b) => a - b), n = ks.reduce((s, k) => s + alle[k], 0), px = clamp(innerHeight * 0.24, 80, 210); $('#finaleTitel').textContent = 'Der Donner ist zurück!'; app.audio.play('win'); setTimeout(() => this.screen === 'finale' && app.audio.play('donner', {}), 1300);
    $('#podest').replaceChildren(...(m.final || []).map(r => m.player(r[0])).filter(Boolean).map((p, i) => { const r = m.final.find(q => q[0] === p.id); return el('div', { class: 'stufe team', style: { '--t': TEAMS[1].c } }, Art.portrait(p.design, p.color, px), el('span', {}, p.name), el('div', { style: { '--h': innerHeight < 560 ? 62 : 84 } }, mal(p.kills, 'Abschuss', 'Abschüsse'), el('br'), el('small', {}, `${taler(r[4])} Schaden`))); }));
    $('#podestRest').replaceChildren(); $('#heldenSterne').replaceChildren(...ks.map(k => el('li', {}, el('span', {}, KAPITEL[k].n), this.sterne([0, 1, 2].map(i => alle[k] > i))))); $('#heldenSterne').hidden = false; $('#heldenSterne').setAttribute('aria-label', `${n} von ${ks.length * 3} Sternen`);
  },
});
