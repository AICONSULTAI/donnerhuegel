'use strict';
/* Kleiner QR-Code-Erzeuger (Bytemodus, Fehlerkorrektur M, Version 1–8) */
const QR = (() => {
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 285; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  // je Version: [Korrektur-Bytes je Block, [[Blöcke, Datenbytes], …]] für Stufe M
  const T = [0, [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]]];
  const ALIGN = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42]];
  const rs = (data, n) => { let g = [1]; for (let i = 0; i < n; i++) { const h = new Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= c ? EXP[LOG[c] + i] : 0; }); g = h; } const r = [...data, ...new Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const c = r[i]; if (c) for (let j = 1; j < g.length; j++) r[i + j] ^= g[j] ? EXP[LOG[g[j]] + LOG[c]] : 0; } return r.slice(data.length); };
  const bch = (v, poly, len) => { let d = v << len; const top = 31 - Math.clz32(poly); while (d && 31 - Math.clz32(d) >= top) d ^= poly << (31 - Math.clz32(d) - top); return (v << len) | d; };
  function make(text) {
    const raw = [...new TextEncoder().encode(text)]; let v = 1; const cap = k => T[k][1].reduce((s, [n, d]) => s + n * d, 0); while (v < 9 && raw.length + 2 > cap(v)) v++; if (v > 8) return null;
    const total = cap(v), bits = []; const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); }; put(4, 4); put(raw.length, 8); raw.forEach(b => put(b, 8)); put(0, Math.min(4, total * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 0; data.length < total; p++) data.push(p % 2 ? 17 : 236);
    const blocks = [], ecc = []; let o = 0; for (const [n, d] of T[v][1]) for (let i = 0; i < n; i++) { const b = data.slice(o, o + d); o += d; blocks.push(b); ecc.push(rs(b, T[v][0])); }
    const out = []; const mx = Math.max(...blocks.map(b => b.length)); for (let i = 0; i < mx; i++) for (const b of blocks) if (i < b.length) out.push(b[i]); for (let i = 0; i < T[v][0]; i++) for (const e of ecc) out.push(e[i]);
    const N = 17 + 4 * v, M = Array.from({ length: N }, () => new Array(N).fill(null)), fix = Array.from({ length: N }, () => new Array(N).fill(false)); const set = (r, c, x) => { if (r >= 0 && c >= 0 && r < N && c < N) { M[r][c] = x; fix[r][c] = true; } };
    for (const [r, c] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) set(r + i, c + j, i >= 0 && i < 7 && j >= 0 && j < 7 && (i === 0 || i === 6 || j === 0 || j === 6 || (i > 1 && i < 5 && j > 1 && j < 5)));
    for (const r of ALIGN[v]) for (const c of ALIGN[v]) if (!fix[r][c]) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
    for (let i = 8; i < N - 8; i++) { if (!fix[6][i]) set(6, i, i % 2 === 0); if (!fix[i][6]) set(i, 6, i % 2 === 0); }
    const fmtPos = []; for (let i = 0; i < 15; i++) { const a = i < 6 ? [i, 8] : i < 8 ? [i + 1, 8] : i === 8 ? [8, 7] : [8, 14 - i], b = i < 8 ? [8, N - 1 - i] : [N - 15 + i, 8]; fmtPos.push([a, b]); } for (const [a, b] of fmtPos) { set(...a, false); set(...b, false); } set(N - 8, 8, true);
    if (v > 6) { const w = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const x = !!((w >> i) & 1), r = (i / 3) | 0, c = (i % 3) + N - 11; set(r, c, x); set(c, r, x); } }
    let k = 0; const seq = out.flatMap(b => [7, 6, 5, 4, 3, 2, 1, 0].map(i => !!((b >> i) & 1))); for (let c = N - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < N; i++) { const r = up ? N - 1 - i : i; for (const cc of [c, c - 1]) if (!fix[r][cc]) M[r][cc] = seq[k++] || false; } }
    const mask = [(r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (((r / 2) | 0) + ((c / 3) | 0)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0]; let best = null, bs = 1e9;
    mask.forEach((f, id) => { const Q = M.map((row, r) => row.map((x, c) => (fix[r][c] ? x : x !== f(r, c)))), w = bch(id, 0x537, 10) ^ 0x5412; fmtPos.forEach(([a, b], i) => { const x = !!((w >> i) & 1); Q[a[0]][a[1]] = x; Q[b[0]][b[1]] = x; }); Q[N - 8][8] = true; let s = 0, dark = 0; for (let r = 0; r < N; r++) for (const g of [i => Q[r][i], i => Q[i][r]]) { let run = 1; for (let i = 1; i <= N; i++) { if (i < N && g(i) === g(i - 1)) run++; else { if (run > 4) s += run - 2; run = 1; } } } for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { if (Q[r][c]) dark++; if (r && c && Q[r][c] === Q[r - 1][c] && Q[r][c] === Q[r][c - 1] && Q[r][c] === Q[r - 1][c - 1]) s += 3; } s += Math.floor(Math.abs(dark / (N * N) - 0.5) * 20) * 10; if (s < bs) { bs = s; best = Q; } });
    return best;
  }
  function canvas(text, px = 150) { const q = make(text); if (!q) return null; const n = q.length + 8, u = Math.max(3, Math.ceil((px * 2) / n)), k = makeCanvas(n * u, n * u), c = k.getContext('2d'); c.fillStyle = '#fffaf0'; c.fillRect(0, 0, k.width, k.height); c.fillStyle = '#2a2036'; q.forEach((row, r) => row.forEach((x, i) => { if (x) c.fillRect((i + 4) * u, (r + 4) * u, u, u); })); k.style.width = k.style.height = px + 'px'; k.setAttribute('role', 'img'); k.setAttribute('aria-label', 'QR-Code zum Beitreten'); return k; }
  return { make, canvas };
})();
