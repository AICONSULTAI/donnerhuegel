/* Donnerhügel auf Cloudflare: statische Dateien + ein "Raum" je vierstelligem Code.
   Der Raum rechnet nichts. Er reicht nur weiter, was der Gastgeber und die Mitspieler senden. */

const MAX_PEERS = 12, MAX_BYTES = 64 * 1024, MAX_PER_SEC = 90;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws/da') return Response.json({ donnerhuegel: 1 });
    const m = url.pathname.match(/^\/ws\/([A-Z]{4})$/);
    if (m) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
      const origin = request.headers.get('Origin');
      if (origin && new URL(origin).host !== url.host) return new Response('Fremde Seite', { status: 403 });
      return env.RAUM.get(env.RAUM.idFromName(m[1])).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

export class Raum {
  constructor() { this.peers = new Map(); }

  async fetch() {
    if (this.peers.size >= MAX_PEERS) return new Response('Raum voll', { status: 503 });
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    const id = crypto.randomUUID().slice(0, 8), me = { ws, last: null, n: 0, sec: 0 };
    ws.send(JSON.stringify({ id }));
    for (const [pid, p] of this.peers) if (p.last) ws.send(`{"f":"${pid}","d":${p.last}}`);
    this.peers.set(id, me);

    ws.addEventListener('message', ev => {
      const now = Math.floor(Date.now() / 1000);
      if (me.sec !== now) { me.sec = now; me.n = 0; }
      if (++me.n > MAX_PER_SEC || typeof ev.data !== 'string' || ev.data.length > MAX_BYTES) return;
      try { JSON.parse(ev.data); } catch { return; }
      me.last = ev.data;
      this.cast(id, `{"f":"${id}","d":${ev.data}}`);
    });
    const bye = () => { if (this.peers.delete(id)) this.cast(id, JSON.stringify({ l: id })); };
    ws.addEventListener('close', bye);
    ws.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }

  cast(from, text) {
    for (const [id, p] of this.peers) if (id !== from) try { p.ws.send(text); } catch { this.peers.delete(id); }
  }
}
