/* GitHub hält Dateien zehn Minuten im Zwischenspeicher. Damit nach einer Änderung niemand alte und
   neue Teile gemischt lädt, hängt an jeder Skript- und Stildatei ein Kürzel ihres Inhalts.
     node werkzeug/version.mjs            Kürzel in docs/index.html neu setzen (vor jedem Commit)
     node werkzeug/version.mjs --pruefen  nur nachsehen, ob sie stimmen (Teil von npm test) */
import fs from 'node:fs'; import crypto from 'node:crypto';
const docs = new URL('../docs/', import.meta.url), page = new URL('index.html', docs), old = fs.readFileSync(page, 'utf8');
const now = old.replace(/(src|href)="((?:js|css)\/[\w./-]+?)(?:\?v=\w+)?"/g, (_, a, f) => `${a}="${f}?v=${crypto.createHash('sha256').update(fs.readFileSync(new URL(f, docs))).digest('hex').slice(0, 8)}"`);
if (process.argv.includes('--pruefen')) { if (now !== old) { console.error('Versionskürzel veraltet: node werkzeug/version.mjs ausführen'); process.exit(1); } console.log('ok  Versionskürzel'); }
else { fs.writeFileSync(page, now); console.log(now === old ? 'unverändert' : 'neu gesetzt'); }
