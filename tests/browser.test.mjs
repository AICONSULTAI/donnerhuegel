/* Spielt echte Partien in echten Browsern. Braucht Playwright (nicht Teil des Spiels):
     node tests/browser.test.mjs            alle Teile nebeneinander
     node tests/browser.test.mjs server     Laptop + zwei Handys über den WLAN-Server
     node tests/browser.test.mjs raum       dasselbe über einen nachgebauten Claude-Raum
     node tests/browser.test.mjs pages      dasselbe als statische Seite wie auf GitHub, Browser zu Browser
                                            (holt den Vermittlungsserver per npx)
     node tests/browser.test.mjs neu        zum ersten Mal da: Einladung, Namensabfrage, ruhiger Start, Laden
     node tests/browser.test.mjs allein     Einzelspiel, Tastatur, Zweierspiel, Weiterspielen
     node tests/browser.test.mjs hand       Bedienung: halten und loslassen, wischen, Mausrad, Tasten umbelegen */
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const PORT = 18000 + (process.pid % 4000), URL0 = process.env.BASE || `http://localhost:${PORT}/`;
const LAPTOP = { viewport: { width: 1280, height: 720 } }, HANDY = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };
const srv = spawn(process.execPath, [fileURLToPath(new URL('../server/local.mjs', import.meta.url)), PORT], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const browser = await chromium.launch({ args: ['--window-size=1400,1000'] }), fails = [];

/* Nachbau von claude.use("room"): gleiche Aufrufe, gleiche Grenzen, Pakete gehen auch mal verloren */
const FAKE_ROOM = () => {
  const me = Math.random().toString(36).slice(2, 10) + 'x', chan = new BroadcastChannel('raum'), rooms = new Map();
  const check = (v, d = 1) => { if (typeof v === 'number' && !Number.isFinite(v)) throw 0; if (v && typeof v === 'object') { if (d > 8) throw 'zu tief'; for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v) && !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(k)) throw 'Schlüssel ' + k; if (x === undefined) throw 'undefined'; check(x, d + 1); } } };
  const join = async name => {
    let mine = {}, dirty = false, fn = null; const peers = new Map(), pend = { joined: [], updated: [], left: [] }; window.__raum = { groesste: 0, abgelehnt: [], gesendet: 0 };
    const S = (p, presence) => ({ peer: p, by: null, isMe: p === me, sameTab: p === me, kind: 'viewer', guest: false, presence, updatedAt: Date.now() }); pend.joined.push(S(me, {}));
    const say = m => window.__raum.absturz || chan.postMessage({ name, from: me, ...m });
    const hear = e => { const m = e.data; if (m.name !== name) return; if (m.bye) { if (peers.delete(m.from)) pend.left.push(S(m.from, {})); return; } if (Math.random() < 0.03) return; const neu = !peers.has(m.from); peers.set(m.from, m.p); pend[neu ? 'joined' : 'updated'].push(S(m.from, m.p)); if (neu) say({ p: mine }); }; chan.addEventListener('message', hear);
    const t = setInterval(() => { if (dirty) { dirty = false; window.__raum.gesendet++; say({ p: mine }); } if (fn && (pend.joined.length || pend.updated.length || pend.left.length)) { const c = { peers: [], joined: pend.joined.splice(0), updated: pend.updated.splice(0), left: pend.left.splice(0) }; fn(c); } }, 33);
    addEventListener('pagehide', () => say({ bye: 1 })); say({ p: mine });
    return { name, onPeers: f => { fn = f; return () => { fn = null; }; }, peers: () => [], presence: async patch => { const n = { ...mine }; for (const [k, v] of Object.entries(patch)) if (v === null) delete n[k]; else n[k] = v; try { check(n); const b = new TextEncoder().encode(JSON.stringify(n)).length; window.__raum.groesste = Math.max(window.__raum.groesste, b); if (b > 4096) throw 'zu groß ' + b; } catch (e) { window.__raum.abgelehnt.push(String(e)); throw Object.assign(new Error(e), { code: 'invalid_argument' }); } mine = structuredClone(n); dirty = true; }, leave: async () => { say({ bye: 1 }); clearInterval(t); chan.removeEventListener('message', hear); } };
  };
  window.claude = { use: async n => (n === 'room' ? { join } : null) };
};

async function open(name, opt, { ctx, url = URL0, fake, peer, neu } = {}) {
  const c = ctx || (await browser.newContext(opt)), p = await c.newPage(); if (ctx) await p.setViewportSize(opt.viewport);
  p.on('pageerror', e => fails.push(`${name}: ${e.stack.split('\n').slice(0, 3).join(' | ')}`)); p.on('console', m => m.type() === 'error' && fails.push(`${name} Konsole: ${m.text()}`));
  if (!neu) await p.addInitScript(n => { localStorage['dh.ich'] ??= JSON.stringify({ name: n }); }, name.slice(0, 14));   // sonst fragt das Spiel beim ersten Raum nach dem Namen
  if (fake) await p.addInitScript(FAKE_ROOM); if (peer) await p.addInitScript(port => { window.DH_PEER = { host: '127.0.0.1', port, path: '/', secure: false }; }, peer); await p.goto(url); await p.waitForFunction('window.app', null, { timeout: 15000 }); return p;
}
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
const until = (p, f, a, t = 15000) => p.waitForFunction(f, a, { timeout: t });
const say = (part, t) => console.log(`${part.padEnd(7)} ${t}`);

/* wie GitHub Pages: nur Dateien, unter einem Unterordner, kein Server dahinter */
async function pages() {
  const { createServer } = await import('node:http'), pub = fileURLToPath(new URL('../docs/', import.meta.url)), T = { html: 'text/html', js: 'text/javascript', css: 'text/css' }, peer = PORT + 5000;
  const web = createServer((q, r) => { const m = q.url.split('?')[0].match(/^\/donnerhuegel\/([\w/.-]*)$/), f = m && !m[1].includes('..') && pub + (m[1] || 'index.html'); if (!f || !fs.existsSync(f)) { r.writeHead(q.url === '/ws/da' ? 200 : 404).end(''); return; } r.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'text/plain' }).end(fs.readFileSync(f)); }).listen(PORT + 4500);
  const ps = spawn('npx', ['--yes', '-p', 'peer@1.0.2', 'peerjs', '--port', peer, '--path', '/', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
  try { for (let i = 0; i < 80; i++) { if (await fetch(`http://127.0.0.1:${peer}/peerjs/id`).then(r => r.ok).catch(() => false)) break; await new Promise(r => setTimeout(r, 250)); } await multi('pages', false, { url: `http://localhost:${PORT + 4500}/donnerhuegel/`, peer }); } finally { web.close(); process.kill(-ps.pid); }
}

async function multi(part, fake, extra) {
  const ctx = fake ? await browser.newContext(LAPTOP) : null, o = { ctx, fake, ...extra };
  const [H, A, B] = await Promise.all([open('Laptop', LAPTOP, o), open('Handy A', HANDY, o), open('Handy B', HANDY, o)]), all = [H, A, B];
  // Playwright hält Seiten im selben Kontext alle sichtbar, also laufen auch alle Bilder weiter
  await H.click('#btnRaum'); await until(H, 'app.phase==="lobby"'); const code = (await H.textContent('#codeGross')).trim(); assert.match(code, /^[A-Z]{4}$/);
  await A.evaluate(c => { location.hash = 'spiel-' + c.toLowerCase(); }, code); await B.fill('#code', code.toLowerCase()); await B.click('#beitreten button');
  await until(H, 'app.model.players.filter(p=>p.ai<0).length===3'); await Promise.all([until(A, 'app.model.players.length===4'), until(B, 'app.model.players.length===4')]); await shot(H, part + '_raum'); await shot(A, part + '_raum_handy');
  say(part, 'drei Geräte in einem Raum');
  await H.click('#lobbyStart'); await Promise.all(all.map(p => until(p, 'app.model.live&&app.seats.length===1')));
  const [pa, pb] = await Promise.all([A, B].map(p => p.evaluate('app.seats[0].pid'))); assert.notEqual(pa, pb);
  await A.evaluate(() => { app.seats[0].ang = 80; app.seats[0].pow = 40; }); await A.click('#feuer', { delay: 350 }); await until(H, id => app.src.match.sim.tower(id).cool > 0, pa, 4000); say(part, 'Schuss vom Handy kommt an');
  const x0 = await H.evaluate(id => app.src.match.sim.tower(id).x, pb), W = await H.evaluate('app.view.W'), box = await B.locator('#beine button').nth(x0 > W / 2 ? 0 : 1).boundingBox();
  await B.mouse.move(box.x + 30, box.y + 30); await B.mouse.down(); await until(H, ([id, x]) => Math.abs(app.src.match.sim.tower(id).x - x) > 12 || !app.src.match.sim.tower(id).alive, [pb, x0], 5000); await shot(B, part + '_lauf'); await B.mouse.up(); say(part, 'Turm läuft per Handy');
  for (let i = 0; i < 5; i++) { await Promise.all(all.map((p, j) => p.evaluate(([i, j]) => { const s = app.seats[0]; s.ang = 45 + ((i * 37 + j * 50) % 90); app.shoot(s, 35 + ((i * 23) % 40)); }, [i, j]))); await H.waitForTimeout(700); }
  await H.evaluate(() => { app.src.match.paused = true; }); await H.waitForTimeout(900);
  const sum = await Promise.all(all.map(p => p.evaluate(() => { const S = app.src.state(); return JSON.stringify([app.view.terrain.checksum(), S.towers.map(t => [t.id, Math.ceil(t.hp), Math.round(t.x * 10)])]); }))); assert.equal(new Set(sum).size, 1, 'Stände weichen ab: ' + sum.join('\n')); say(part, 'Gelände, Leben und Plätze überall gleich'); await H.evaluate(() => { app.src.match.paused = false; });
  await B.reload(); await until(B, 'window.app&&(app.phase==="battle"||app.phase==="shop")&&app.seats.length===1'); assert.equal(await B.evaluate('app.seats[0].pid'), pb); await H.waitForTimeout(600);
  const g = await Promise.all([H, B].map(p => p.evaluate('app.view.terrain.checksum()'))); if (await H.evaluate('app.phase==="battle"')) { await H.evaluate(() => { app.src.match.paused = true; }); await H.waitForTimeout(700); const h = await Promise.all([H, B].map(p => p.evaluate('app.view.terrain.checksum()'))); assert.equal(h[0], h[1], 'Gelände nach Neuladen'); await H.evaluate(() => { app.src.match.paused = false; }); } void g; say(part, 'nach Neuladen zurück im eigenen Turm');
  await geist(part, A, H, pa, !fake); assert.ok(await A.evaluate('document.querySelector("#spulen").hidden'), 'online kein Vorspulen');
  await H.evaluate(() => { const s = app.src.match.sim; if (!s.over) { Object.assign(s.salven[0], { dmg: 60, opfer: [1], weit: 400, th: 1.2, x: s.towers[1].x, y: s.towers[1].y }); for (const t of s.towers.slice(1)) if (t.alive) s.hurt(t, 9999, 0, 'kugel'); } }); await wiederholung(part, all); await Promise.all(all.map(p => until(p, 'app.phase==="shop"'))); assert.equal(new Set(await Promise.all([H.evaluate('app.src.match.sim.terrain.checksum()'), ...all.map(p => p.evaluate('app.view.terrain.checksum()'))])).size, 1, 'Gelände nach der Wiederholung'); say(part, 'Schuss der Runde auf allen Geräten');
  const before = await A.evaluate('app.model.invs[app.seats[0].pid].money'); await A.locator('.karte').nth(3).click(); await until(A, m => app.model.invs[app.seats[0].pid].money < m, before, 4000); assert.equal(await H.evaluate(id => app.src.match.player(id).money, pa), await A.evaluate('app.model.invs[app.seats[0].pid].money')); await shot(A, part + '_laden'); say(part, 'Einkauf am Handy');
  await Promise.all(all.map(p => p.click('#ladenFertig'))); await Promise.all(all.map(p => until(p, 'app.model.round===2&&app.phase==="battle"'))); say(part, 'Runde 2 startet auf allen');
  if (fake) { const r = await Promise.all(all.map(p => p.evaluate('window.__raum'))); assert.deepEqual(r.flatMap(x => x.abgelehnt), [], 'Raum lehnt Pakete ab'); say(part, `größte Pakete ${r.map(x => x.groesste).join(', ')} Byte von 4096`); }
  if (fake) await H.evaluate(() => { window.__raum.absturz = 1; });   // Browser abgestürzt: niemand meldet sich ab
  await H.close(); await until(A, () => document.querySelector('#dialog').open, null, 30000); say(part, 'Gastgeber weg: ' + (await A.textContent('#dialog p')));
}

/* Nach der Runde läuft der beste Schuss noch einmal: warten, prüfen, wegtippen */
async function wiederholung(part, ps, film = true) {
  await Promise.all(ps.map(p => until(p, 'app.phase==="schuss"')));
  await Promise.all(ps.map(async (p, i) => { const x = await p.evaluate(() => [!!app.film.lauf, document.querySelector('#schussName').textContent, document.querySelector('#schuss').hidden]); if (film && !i) assert.ok(x[0], 'Wiederholung läuft'); assert.ok(x[1].includes(' von '), x[1]); assert.equal(x[2], false); return x[0]; })).then(l => say(part, `Wiederholung läuft auf ${l.filter(Boolean).length} von ${l.length} Geräten`));
  await ps[0].waitForTimeout(700); await shot(ps[0], part + '_schuss'); await Promise.all(ps.map(p => p.click('#schussWeiter')));
}
/* Ein sicherer Volltreffer auf Turm 1, danach fallen die übrigen. Ohne nennenswerten Schuss gäbe es keine Wiederholung. */
async function volltreffer(p) {
  await until(p, 'app.src.match.sim.live'); await p.evaluate(() => { const s = app.src.match.sim, t = s.tower(0), z = s.towers[1]; if (z.shield) z.shield = 0; z.hp = 5; t.cool = 0; t.ang = 90; t.pow = 60; const vor = new Set(s.shots); s.fire(t, 'kugel'); const k = s.shots.find(q => !vor.has(q) && q.o === 0); k.x = z.x; k.y = z.y - 190; k.vx = 0; k.vy = 260; });
  await until(p, '!app.src.match.sim.towers[1].alive', null, 5000); await p.evaluate(() => { const s = app.src.match.sim; for (const t of s.towers.slice(2)) s.hurt(t, 9999, 0, 'kugel'); });
}
/* Eigener Turm weg: schweben, Bombe werfen, Wind drehen; so, wie es beim Gastgeber ankommt */
async function geist(part, p, H, pid, touch) {
  await H.evaluate(id => { const s = app.src.match.sim; for (const t of s.towers) if (t.id !== id) { t.hp = t.maxHp = 5000; } s.hurt(s.tower(id), 9999, id ? 0 : 1, 'kugel'); }, pid); await until(p, 'app.geist()&&document.querySelector("#hud").classList.contains("spukt")');
  const x0 = await H.evaluate(id => app.src.match.sim.tower(id).x, pid), links = x0 > (await H.evaluate('app.view.W')) / 2, v = p.viewportSize(), ziel = [v.width * (links ? 0.25 : 0.75), v.height * 0.45];
  if (touch) await p.touchscreen.tap(...ziel); else await p.mouse.move(...ziel); await until(H, ([id, x, l]) => (app.src.match.sim.tower(id).x - x) * (l ? -1 : 1) > 60, [pid, x0, links], 8000); say(part, 'Geist schwebt dem ' + (touch ? 'Finger' : 'Mauszeiger') + ' nach');
  await until(H, id => app.src.match.sim.tower(id).cool <= 0, pid, 12000); const n0 = await H.evaluate(id => app.src.match.sim.salven.filter(s => s.o === id && s.id === 'spuk').length, pid); if (touch) await p.tap('#feuer'); else await p.keyboard.press('Space'); await until(H, ([id, n]) => app.src.match.sim.salven.filter(s => s.o === id && s.id === 'spuk').length > n, [pid, n0], 5000); say(part, 'Geist wirft eine Bombe');
  await H.evaluate(id => { app.src.match.sim.tower(id).steam = 100; }, pid); await until(p, 'app.geist().steam>=99.5', null, 5000); if (touch) await p.tap('#sofort .wind'); else await p.keyboard.press('KeyF'); await until(H, id => app.src.match.sim.tower(id).steam < 60, pid, 5000); await shot(p, part + '_geist'); say(part, 'Geist dreht den Wind');
}

async function solo(part) {
  const p = await open('Allein', LAPTOP); await p.click('#btnOptionen'); await p.click('#dialog button:has-text("Viel")'); await p.click('#dialog .btn.rot'); await until(p, 'app.model.live'); assert.equal(await p.evaluate('app.src.match.sim.towers[0].maxHp'), 500, 'gewähltes Leben gilt'); const a0 = await p.evaluate('app.seats[0].ang');
  await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(300); await p.keyboard.up('ArrowLeft'); assert.ok((await p.evaluate('app.seats[0].ang')) > a0 + 1); await p.keyboard.press('KeyE'); assert.equal(await p.evaluate('app.seats[0].weapon'), 'drilling'); await p.keyboard.press('Space', { delay: 350 }); await until(p, 'app.src.match.sim.tower(app.seats[0].pid).cool>0'); say(part, 'Tastatur: zielen, Waffe, Feuer');
  const x = await p.evaluate('app.src.match.sim.tower(0).x'), k = x > 780 ? 'KeyA' : 'KeyD'; await p.keyboard.down(k); await until(p, x => Math.abs(app.src.match.sim.tower(0).x - x) > 10, x, 5000); await p.keyboard.up(k); say(part, 'Tastatur: laufen');
  await p.keyboard.press('Escape'); assert.ok(await p.evaluate('app.src.match.paused')); await p.keyboard.press('Escape'); await until(p, '!app.src.match.paused', null, 3000); say(part, 'Pause');
  await volltreffer(p); await wiederholung(part, [p]); await until(p, 'app.phase==="shop"'); assert.ok(await p.evaluate('app.view.terrain.checksum()===app.src.match.sim.terrain.checksum()'), 'Gelände nach der Wiederholung'); say(part, 'Schuss der Runde'); const m0 = await p.evaluate('app.model.invs[0].money'); await p.locator('.karte').first().click(); await until(p, m => app.model.invs[0].money < m, m0, 5000); const m = await p.evaluate('app.model.invs[0].money'); await p.waitForTimeout(150); await p.locator('.huelle .zurueck').first().click(); await until(p, m => app.model.invs[0].money > m, m, 3000); await p.locator('.karte').first().click(); await p.waitForTimeout(200);
  await p.reload(); await p.waitForFunction('window.app'); await shot(p, 'weiter'); await p.click('#btnWeiter'); await until(p, 'app.phase==="shop"'); assert.ok(await p.evaluate('app.model.invs[0].equip.beine')); await p.click('#ladenFertig'); await until(p, 'app.model.round===2&&app.model.live'); assert.ok(await p.evaluate('app.src.match.sim.tower(0).legs')); say(part, 'Weiterspielen nach Neuladen, gekaufte Beine sind dran');
  await geist(part, p, p, 0, false); await p.click('#spulen'); assert.equal(await p.evaluate('app.src.speed'), 4); await until(p, () => document.querySelector('#spulen').textContent === 'Wieder normal'); await p.click('#spulen'); assert.equal(await p.evaluate('app.src.speed'), 1); say(part, 'Vorspulen an und aus');
  const uhr = () => p.evaluate('(app.ui.floodT-performance.now())/1000-(app.src.match.sim.floodAt-app.src.match.sim.t)'), u0 = await uhr(); assert.ok(Math.abs(u0) < 1.5, 'Flut-Uhr geht falsch: ' + u0); say(part, 'Flut-Uhr stimmt mit dem Spiel überein');
}
async function duo(part) {
  const p = await open('Zu zweit', LAPTOP); await p.click('#btnDuo'); await until(p, 'app.model.live'); assert.equal(await p.evaluate('app.seats.length'), 2); await Promise.all([p.keyboard.press('Space', { delay: 350 }), p.keyboard.press('Enter', { delay: 350 })]); await until(p, 'app.src.match.sim.tower(0).cool>0&&app.src.match.sim.tower(1).cool>0', null, 4000); await shot(p, 'duo');
  await volltreffer(p); await wiederholung(part, [p]); await until(p, 'app.phase==="shop"'); const t1 = await p.textContent('#ladenTitel'); await p.click('#ladenFertig'); assert.notEqual(await p.textContent('#ladenTitel'), t1); await p.click('#ladenFertig'); await until(p, 'app.model.round===2'); say(part, 'zu zweit an einer Tastatur, Laden nacheinander');
}
async function ganz(part) {   // eine ganze Partie im Zeitraffer bis zur Siegerehrung, dann Revanche
  const p = await open('Ganz', HANDY); await p.evaluate(() => { app.opts.rounds = 3; app.opts.hp = 150; app.startSolo(); }); await p.evaluate(() => { window.__t = setInterval(() => { if (!app.src) return; if (app.phase === 'battle') app.src.speed = 12; else if (app.phase === 'schuss') { window.__f = (window.__f || 0) + !!app.film.lauf; app.ui.schussDone(); } else if (app.phase === 'shop') app.ui.shopDone(); }, 100); });
  await until(p, 'app.phase==="final"', null, 55000); await p.evaluate('clearInterval(window.__t)'); await p.waitForTimeout(500); assert.ok((await p.locator('#preise li').count()) >= 2, 'Spaßpreise'); assert.ok(await p.evaluate('window.__f') >= 1, 'mindestens eine Wiederholung'); await shot(p, 'finale'); await p.click('#btnNochmal'); await until(p, 'app.model.round===1&&app.phase==="battle"'); say(part, 'ganze Partie bis zum Sieger, Revanche');
}

/* Jemand ist zum ersten Mal da: bekommt den Link, stellt sich vor, spielt; und das Bild bleibt auf jedem Gerät frei */
async function neu(part) {
  const H = await open('Gastgeberin', { ...LAPTOP, permissions: ['clipboard-read', 'clipboard-write'] }); await H.click('#btnRaum'); await until(H, 'app.phase==="lobby"'); await H.click('#btnTeilen'); await until(H, () => document.querySelector('#meldung').textContent.startsWith('Link kopiert')); const link = await H.evaluate(() => navigator.clipboard.readText()), code = await H.evaluate('app.code'); assert.ok(link.endsWith('#spiel-' + code.toLowerCase()), link); say(part, 'Einladungslink kopiert');
  const N = await open('Neuling', HANDY, { neu: true, url: URL0 + '#spiel-' + code.toLowerCase() }); await until(N, () => document.querySelector('#dialog').open); assert.equal(await N.textContent('#dialog h2'), 'Wer bist du?'); await N.fill('#pname', 'Frieda'); await N.click('#dialog .btn.gruen'); await until(H, 'app.model.players.some(p=>p.name==="Frieda")'); say(part, 'stellt sich vor, Name kommt an');
  await N.locator('#spieler .btn').click(); await H.click('#lobbyStart'); await until(N, 'app.phase==="battle"&&!app.ui.blocked'); say(part, 'offener Dialog geht zu, wenn die Runde beginnt'); await Promise.all([H.close(), N.close()]);
  // ruhiger Start: in der allerersten Partie schießt niemand, bevor man selbst geschossen hat
  const p = await open('Erste Partie', HANDY, { neu: true }); await p.click('#btnSolo'); await until(p, 'app.model.live'); await p.waitForTimeout(3500); assert.ok(await p.evaluate('app.src.match.sim.shots.length===0&&app.src.match.sim.towers.every(t=>t.cool<=0)'), 'Computer schießen zu früh'); await p.click('#feuer', { delay: 350 }); await until(p, 'app.src.match.sim.towers.slice(1).some(t=>t.cool>0)', null, 12000); say(part, 'Computer warten auf den ersten Schuss');
  await p.evaluate(() => { const s = app.src.match.sim; s.hurt(s.towers[1], s.towers[1].hp * 0.5, 0, 'kugel'); }); await until(p, () => { const w = parseFloat(document.querySelectorAll('.kopf u i')[1].style.width); return w > 5 && w < 60; }); say(part, 'Lebensbalken in der Kopfleiste');
  // Turm unter der Leiste: sie wird durchsichtig
  await p.evaluate(() => { window.__h = setInterval(() => { const t = app.src.match.sim.towers[1], v = app.view, r = document.querySelector('#chips').getBoundingClientRect(); t.x = (r.left + 60 - v.ox) / v.cam.s; t.y = (r.bottom + 10 - v.oy) / v.cam.s; t.vy = 0; }, 8); }); await until(p, () => document.querySelector('#chips').classList.contains('blass')); await p.evaluate('clearInterval(window.__h)'); say(part, 'Leiste gibt den Blick auf Türme frei');
  await volltreffer(p); await wiederholung(part, [p], false); await until(p, 'app.phase==="shop"'); for (const g of ['schuss', 'sofort', 'runde', 'gang']) { await p.click(`#gruppen [data-g=${g}]`); await until(p, g => document.querySelector('#gruppen [aria-pressed=true]').dataset.g === g, g, 4000); } say(part, 'Sprungmarken im Zeughaus');
}

/* Bedienung mit echten Gesten. Gezählt wird, was wirklich beim Spiel ankommt: jeder Schuss mit Waffe und Kraft. */
const calm = p => p.evaluate(() => { const m = app.src.match, c = app.src.cmd.bind(app.src); for (const q of m.players) q.bot = null; m.sim.towers[0].hp = 1000; m.players[0].inv = { drilling: 3, brummer: 2, kuppel: 1, flicken: 2, nase: 2, lanze: 1, hopser: 3, portal: 2, frost: 2, regen: 1, wall: 3 }; m._inv(m.players[0]); window.S = []; app.src.cmd = (...a) => { if (a[1] === 'fire') S.push({ waffe: a[2], pow: a[4] }); return c(...a); }; });
const ready = p => until(p, 'app.src.match.sim.tower(0).cool<=0', null, 12000), weapon = p => p.evaluate('app.seats[0].weapon'), shots = p => p.evaluate('S');
async function finger(part, name, opt) {
  const p = await open(name, opt); await p.click('#btnSolo'); await until(p, 'app.model.live'); await calm(p); await p.waitForTimeout(400); assert.equal(await p.evaluate('app.audio.music'), 0, 'Musik muss ab Werk aus sein');
  const cdp = await p.context().newCDPSession(p), T = (type, ...q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q.map(([x, y], id) => ({ x, y, id })) }), mid = async s => { const b = await p.locator(s).first().boundingBox(); assert.ok(b, `${s} fehlt: ${await p.evaluate('JSON.stringify([app.phase,app.model.live,app.towers?.find(t=>t.id===0)])')}`); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const F = await mid('#feuer'), B = await mid('#waffen'), hold = async ms => { await T('touchStart', F); await p.waitForTimeout(ms); await T('touchEnd'); await p.waitForTimeout(120); };
  await Promise.all([T('touchStart', F), T('touchEnd')]); await p.waitForTimeout(300); assert.equal((await shots(p)).length, 0, 'Antippen darf nicht schießen');
  await hold(350); await ready(p); await hold(1300); const [a, b] = await shots(p); assert.ok(b && b.pow > a.pow * 1.5, `länger halten muss weiter schießen: ${JSON.stringify([a, b])}`); say(part, `${name}: kurz gehalten Kraft ${a.pow}, lang gehalten ${b.pow}`);
  await hold(500); assert.equal((await shots(p)).length, 2, 'wartet, bis nachgeladen ist'); await until(p, 'S.length===3', null, 9000); say(part, `${name}: beim Nachladen geladen, Schuss folgt von selbst`);
  await ready(p); await T('touchStart', F); await p.waitForTimeout(400); await T('touchMove', [F[0] - 220, F[1] - 60]); await T('touchEnd'); await p.waitForTimeout(300); assert.equal((await shots(p)).length, 3, 'Wegziehen muss abbrechen');
  const t = await p.evaluate(() => { const t = app.towers.find(q => q.id === 0); return app.view.toScreen(t.x, t.y - PIVOT - app.view._v(0).lift); }), side = t[0] > opt.viewport.width / 2 ? -1 : 1, Z = [t[0] + side * 80, t[1] - 80]; await T('touchStart', [Z[0] - side * 20, Z[1] + 20]); await T('touchMove', Z); await p.waitForTimeout(80);
  const ang = await p.evaluate('app.seats[0].ang'); void side; const off = await p.evaluate(([x, y]) => { const t = app.towers.find(q => q.id === 0), [a, b] = app.view.toScreen(t.x, t.y - PIVOT - app.view._v(0).lift); return Math.abs((Math.atan2(b - y, x - a) * 180) / Math.PI - app.seats[0].ang); }, Z); assert.ok(off < 3, 'Rohr zeigt zum Finger, daneben um ' + off); await T('touchStart', Z, F); await p.waitForTimeout(400); await T('touchMove', [Z[0], Z[1] - 50], F); await until(p, a => app.seats[0].held && Math.abs(app.seats[0].ang - a) > 4, ang, 3000).catch(() => assert.fail('zielen und laden zugleich')); await T('touchEnd'); await until(p, 'S.length>3', null, 3000); assert.equal((await shots(p)).length, 4); say(part, `${name}: ein Finger zielt, der andere lädt`);
  // Schuss ist noch in der Luft (hoch folgt ihm das Bild): beim Zielen muss der eigene Turm wieder zu sehen sein
  await ready(p); await p.evaluate(() => app.shoot(app.seats[0], 95)); await until(p, 'app.src.match.sim.shots.length>0'); await p.waitForTimeout(700); await T('touchStart', [opt.viewport.width / 2, 200]); await T('touchMove', [opt.viewport.width / 2 + 20, 180]); await p.waitForTimeout(900);
  const me = await p.evaluate(() => { const t = app.towers.find(q => q.id === 0); return [app.view.toScreen(t.x, t.y)[0], app.src.match.sim.shots.length]; }); await T('touchEnd'); assert.ok(me[0] > 0 && me[0] < opt.viewport.width, `eigener Turm im Bild: ${me}`); say(part, `${name}: beim Zielen bleibt der eigene Turm im Bild`);
  const w0 = await weapon(p), swipe = async d => { await T('touchStart', [B[0] - d * 65, B[1]]); for (let i = 1; i <= 12; i++) { await T('touchMove', [B[0] - d * 65 + d * i * 11, B[1]]); await p.waitForTimeout(16); } await T('touchEnd'); await p.waitForTimeout(700); }; await swipe(-1); const w1 = await weapon(p); assert.notEqual(w1, w0, 'Wischen wechselt die Waffe');
  const pick = await p.evaluate(() => { const w = document.querySelector('#waffen'), m = w.getBoundingClientRect(), b = [...w.children].filter(b => b.getAttribute('aria-selected') === 'true'), q = b[0].getBoundingClientRect(); return [b.length, b[0].dataset.id, Math.abs(q.left + q.width / 2 - m.left - m.width / 2)]; }); assert.deepEqual(pick.slice(0, 2), [1, w1]); assert.ok(pick[2] < 4, 'gewählte Waffe rastet in der Mitte ein'); const place = () => p.evaluate(() => { const k = [...document.querySelector('#waffen').children], n = k.length / 3; return Math.floor(k.findIndex(b => b.getAttribute('aria-selected') === 'true') / n); });
  await swipe(1); await swipe(1); await swipe(1); for (let i = 0; i < 40 && (await place()) !== 1; i++) await p.waitForTimeout(100); assert.equal(await place(), 1, 'das Rad läuft endlos');
  await T('touchStart', [B[0] - 60, B[1]]); for (let i = 1; i <= 14; i++) { await T('touchMove', [B[0] - 60 + i * 12, B[1]]); await p.waitForTimeout(16); } const s0 = await p.evaluate(() => document.querySelector('#waffen').scrollLeft); await p.waitForTimeout(500); assert.ok(Math.abs((await p.evaluate(() => document.querySelector('#waffen').scrollLeft)) - s0) < 60, 'Rad springt nicht unter dem Finger weg'); await T('touchEnd'); await p.waitForTimeout(500); say(part, `${name}: Wischen ${w0} → ${w1}, Rad ohne Anschlag`);
  await p.evaluate(() => app.setWahl('links', true)); await p.waitForTimeout(100); assert.ok((await mid('#feuer'))[0] < (await mid('#beine'))[0], 'Feuer links für Linkshänder'); await shot(p, 'links_' + name); say(part, `${name}: Linkshänder`);
}
async function tasten(part) {
  const p = await open('Tasten', LAPTOP); await p.click('#btnSolo'); await until(p, 'app.model.live'); await calm(p); const t = await p.evaluate(() => { const t = app.towers.find(q => q.id === 0); return app.view.toScreen(t.x, t.y - PIVOT - app.view._v(0).lift); });
  const d = t[0] > 640 ? -1 : 1; await p.mouse.move(t[0] + d * 90, t[1] - 90); const w = await p.evaluate('app.seats[0].ang'); assert.ok(Math.abs(w - (d > 0 ? 45 : 135)) < 3, `Rohr folgt der Maus: ${w}`); await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.up(); await until(p, 'S.length===1'); say(part, 'Maus: zielen, halten, loslassen');
  const w0 = await weapon(p); await p.mouse.wheel(0, 100); await p.waitForTimeout(150); const w1 = await weapon(p); assert.notEqual(w1, w0); await p.keyboard.press('ArrowUp'); assert.equal(await weapon(p), w0); await p.keyboard.press('Digit3'); assert.equal(await weapon(p), 'hopser'); say(part, 'Waffe per Mausrad, Pfeil und Zahl');
  await p.keyboard.press('Escape'); await p.click('text=Einstellungen'); await p.click('.taste[data-akt=fire]'); await p.keyboard.press('KeyF'); assert.deepEqual(await p.evaluate('[Keys.map.solo.fire[0],Keys.map.solo.kuppel[0]]'), ['KeyF', 'Space'], 'doppelte Belegung wird getauscht'); await p.click('.taste[data-akt=next]'); await p.keyboard.press('Escape'); assert.ok(await p.evaluate('app.ui.blocked'), 'Esc bricht nur die Tastensuche ab'); await shot(p, 'tasten'); await p.click('#dialog .btn.gruen');
  await ready(p); await p.waitForTimeout(700); await p.keyboard.press('KeyF', { delay: 350 }); await until(p, 'S.length===2'); await p.reload(); await p.waitForFunction('window.app'); assert.equal(await p.evaluate('Keys.map.solo.fire[0]'), 'KeyF', 'Belegung bleibt'); await p.click('#btnWahl'); await p.click('text=Zurück auf Werkseinstellung'); assert.equal(await p.evaluate('Keys.map.solo.fire[0]'), 'Space'); say(part, 'Taste umgelegt, getauscht, bleibt nach Neuladen, zurückgesetzt');
}
const hand = () => Promise.all([finger('hand', 'quer', HANDY), finger('hand', 'hoch', { ...HANDY, viewport: { width: 390, height: 844 } }), tasten('hand')]);

const PARTS = { hand, server: () => multi('server', false), raum: () => multi('raum', true), pages, neu: () => neu('neu'), allein: () => Promise.all([solo('allein'), duo('duo'), ganz('ganz')]) };
const want = process.argv.slice(2), run = Object.entries(PARTS).filter(([n]) => !want.length || want.includes(n));
const res = await Promise.allSettled(run.map(([, f]) => f())); res.forEach((r, i) => { if (r.status === 'rejected') fails.push(`${run[i][0]}: ${r.reason.stack.slice(0, 900)}`); });
await browser.close(); srv.kill(); if (fails.length) { console.log('\nFEHLER\n' + fails.join('\n')); process.exit(1); } console.log('\nalles in Ordnung');
