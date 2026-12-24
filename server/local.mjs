// Spielserver fürs eigene WLAN, ohne Abhängigkeiten:  node server/local.mjs [Port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../docs/', import.meta.url)), PORT = +(process.argv[2] || process.env.PORT || 8080);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const MAX_PEERS = 12, MAX_BYTES = 64 * 1024;
const rooms = new Map();
const lan = () => Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);

const server = http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  // Damit der QR-Code auch stimmt, wenn der Gastgeber die Seite über localhost geöffnet hat
  if (p === '/adresse') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(lan().map(ip => `http://${ip}:${PORT}/`))); return; }
  if (p === '/ws/da') { res.writeHead(200, { 'content-type': 'application/json' }).end('{"donnerhuegel":1,"lan":1}'); return; }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Nicht gefunden'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(data);
  });
});

const frame = text => {
  const b = Buffer.from(text), n = b.length;
  const h = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => { const x = Buffer.alloc(10); x[0] = 0x81; x[1] = 127; x.writeBigUInt64BE(BigInt(n), 2); return x; })();
  return Buffer.concat([h, b]);
};

server.on('upgrade', (req, sock) => {
  const m = req.url.match(/^\/ws\/([A-Z]{4})$/), key = req.headers['sec-websocket-key'];
  if (!m || !key) { sock.destroy(); return; }
  const code = m[1]; if (!rooms.has(code)) rooms.set(code, new Map());
  const room = rooms.get(code); if (room.size >= MAX_PEERS) { sock.destroy(); return; }
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  sock.setNoDelay(true);
  const id = crypto.randomUUID().slice(0, 8), me = { send: t => sock.writable && sock.write(frame(t)), last: null };
  const cast = t => { for (const [k, p] of room) if (k !== id) p.send(t); };
  me.send(JSON.stringify({ id }));
  for (const [k, p] of room) if (p.last) me.send(`{"f":"${k}","d":${p.last}}`);
  room.set(id, me);

  let gone = false;
  const bye = () => { if (gone) return; gone = true; room.delete(id); cast(JSON.stringify({ l: id })); if (!room.size) rooms.delete(code); sock.destroy(); };
  let buf = Buffer.alloc(0), parts = [];
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 128, op = buf[0] & 15, masked = buf[1] & 128; let len = buf[1] & 127, o = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); o = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); o = 10; }
      if (len > MAX_BYTES || !masked) { bye(); return; }
      if (buf.length < o + 4 + len) return;
      const mask = buf.subarray(o, o + 4), body = Buffer.from(buf.subarray(o + 4, o + 4 + len));
      for (let i = 0; i < len; i++) body[i] ^= mask[i & 3];
      buf = buf.subarray(o + 4 + len);
      if (op === 8) { bye(); return; }
      if (op === 9) { sock.write(Buffer.concat([Buffer.from([0x8a, len]), body])); continue; }
      if (op !== 1 && op !== 0) continue;
      parts.push(body); if (!fin) { if (parts.reduce((s, b) => s + b.length, 0) > MAX_BYTES) { bye(); return; } continue; }
      const text = Buffer.concat(parts).toString(); parts = [];
      try { JSON.parse(text); } catch { continue; }
      me.last = text; cast(`{"f":"${id}","d":${text}}`);
    }
  });
  sock.on('close', bye); sock.on('error', bye); sock.on('end', bye);
});

server.listen(PORT, () => {
  console.log(`\n  Donnerhügel läuft.\n\n  Dieser Rechner:  http://localhost:${PORT}/`);
  for (const ip of lan()) console.log(`  Handys im WLAN:  http://${ip}:${PORT}/`);
  console.log('\n  Am besten hier die WLAN-Adresse öffnen, dann stimmt auch der QR-Code. Beenden mit Strg+C.\n');
});
