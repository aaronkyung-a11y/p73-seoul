/* 도시 메시 생성 워커: 건물(가까움/중간/멀리), 도로·교량, 나무, 물, 지형 */
importScripts('geo.js', 'earcut.min.js');
const G = self.SeoulGeo, { X0, Z0, TX, TZ, TS } = G, Q = 40;
let D, mask, MW, MH, clear = [];
const rnd = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
const maskAt = (x, z, c) => { const i = ((x - X0) / 5) | 0, j = ((z - Z0) / 5) | 0; return i < 0 || j < 0 || i >= MW || j >= MH ? 0 : mask[(j * MW + i) * 4 + c]; };

class Buf { // 늘어나는 정점 버퍼
  constructor(n = 4096) { this.n = 0; this.k = 0; this.cap = n; this.P = new Int16Array(n * 4); this.W = new Int16Array(n * 4); this.N = new Int8Array(n * 4); this.C = new Uint8Array(n * 4); this.I = new Uint32Array(n * 2); }
  grow(v, i) {
    if (this.n + v > this.cap) { const c = Math.max(this.cap * 2, this.n + v); for (const f of 'PWNC') { const a = new this[f].constructor(c * 4); a.set(this[f]); this[f] = a; } this.cap = c; }
    if (this.k + i > this.I.length) { const a = new Uint32Array(Math.max(this.I.length * 2, this.k + i)); a.set(this.I); this.I = a; }
  }
  v(x, y, z, u, v, L, H, nx, ny, nz, f, c0, c1, c2) {
    const p = this.n++ * 4, { P, W, N, C } = this;
    P[p] = Math.round(x * Q); P[p + 1] = Math.round(y * Q); P[p + 2] = Math.round(z * Q);
    W[p] = u * 10; W[p + 1] = v * 10; W[p + 2] = L * 10; W[p + 3] = H * 10;
    N[p] = nx * 127; N[p + 1] = ny * 127; N[p + 2] = nz * 127; N[p + 3] = f; C[p] = c0; C[p + 1] = c1; C[p + 2] = c2;
  }
  quad(a, b, c, d) { const I = this.I; let k = this.k; I[k++] = a; I[k++] = b; I[k++] = c; I[k++] = a; I[k++] = c; I[k++] = d; this.k = k; }
  done() { return { P: this.P.slice(0, this.n * 4), W: this.W.slice(0, this.n * 4), N: this.N.slice(0, this.n * 4), C: this.C.slice(0, this.n * 4), I: this.n < 65536 ? new Uint16Array(this.I.subarray(0, this.k)) : this.I.slice(0, this.k) }; }
}
// 벽: a→b, 바깥 법선은 진행 방향의 (dz,-dx)
function wall(B, ax, az, bx, bz, y0, y1, g, H, c0, c1, c2, f = 0) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < .05) return;
  const nx = dz / L, nz = -dx / L, o = B.n; B.grow(4, 6);
  B.v(ax, y0, az, L, y0 - g, L, H, nx, 0, nz, f, c0, c1, c2); B.v(bx, y0, bz, 0, y0 - g, L, H, nx, 0, nz, f, c0, c1, c2);
  B.v(bx, y1, bz, 0, y1 - g, L, H, nx, 0, nz, f, c0, c1, c2); B.v(ax, y1, az, L, y1 - g, L, H, nx, 0, nz, f, c0, c1, c2);
  B.quad(o, o + 3, o + 2, o + 1);
}
function boxOn(B, cx, cz, ux, uz, hw, hd, y0, y1, g, H, c0, c1, c2, f) { // 방향 있는 상자(바닥 제외)
  const vx = -uz, vz = ux, p = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [cx + ux * a + vx * b, cz + uz * a + vz * b]);
  for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) & 3]; wall(B, a[0], a[1], b[0], b[1], y0, y1, g, H, c0, c1, c2, f); }
  const o = B.n; B.grow(4, 6); for (const a of p) B.v(a[0], y1, a[1], a[0], a[1], 0, H, 0, 1, 0, f === 0 ? 1 : f, c0, c1, c2); B.quad(o, o + 3, o + 2, o + 1);
}
function obb(v, n) { // 가장 긴 변 기준 외접 사각형
  let bl = 0, ux = 1, uz = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = v[j * 2] - v[i * 2], dz = v[j * 2 + 1] - v[i * 2 + 1], l = dx * dx + dz * dz; if (l > bl) { bl = l; const s = Math.sqrt(l); ux = dx / s; uz = dz / s; } }
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < n; i++) { const a = v[i * 2] * ux + v[i * 2 + 1] * uz, b = -v[i * 2] * uz + v[i * 2 + 1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2; return { cx: ca * ux - cb * uz, cz: ca * uz + cb * ux, ux, uz, hw: (a1 - a0) / 2, hd: (b1 - b0) / 2 };
}
const area = (v, n) => { let s = 0; for (let i = 0, j = n - 1; i < n; j = i++) s += v[j * 2] * v[i * 2 + 1] - v[i * 2] * v[j * 2 + 1]; return Math.abs(s) / 2; };

function hanok(B, v, n, g, H, seed, st) { // 기와지붕: 우진각/팔작 느낌의 휜 처마
  const o = obb(v, n), ev = 1.1, h0 = Math.max(2.6, H * .5), c0 = 6 | (st & 0xf0);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; wall(B, v[i * 2], v[i * 2 + 1], v[j * 2], v[j * 2 + 1], g - 1.5, g + h0, g, H, c0, seed, 0); }
  let { ux, uz, hw, hd, cx, cz } = o; if (hd > hw) { [ux, uz, hw, hd] = [-uz, ux, hd, hw]; }
  hw += ev; hd += ev; const vx = -uz, vz = ux, rh = Math.max(1.6, hd * .62), rl = Math.max(.3, hw - hd * .75), M = 4;
  // 단면 곡선: 처마(바깥) 완만, 용마루 쪽 가파름
  const pr = t => rh * (0.72 * t * t + .28 * t);
  const pt = (a, b, y) => [cx + ux * a + vx * b, g + h0 + y - .25, cz + uz * a + vz * b];
  const rows = []; for (let k = 0; k <= M; k++) { const t = k / M, ex = hw + (rl - hw) * t, ez = hd * (1 - t), y = pr(t), up = (1 - t) * (1 - t) * .55; rows.push([[-ex, -ez, y + up], [0, -ez, y], [ex, -ez, y + up], [ex, 0, y], [ex, ez, y + up], [0, ez, y], [-ex, ez, y + up], [-ex, 0, y]]); }
  for (let s = 0; s < 8; s++) for (let k = 0; k < M; k++) {
    const A = rows[k][s], C = rows[k][(s + 1) & 7], E = rows[k + 1][(s + 1) & 7], F = rows[k + 1][s];
    const p = [A, C, E, F].map(q => pt(q[0], q[1], q[2])); const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; let l = Math.hypot(nx, ny, nz) || 1; if (ny < 0) l = -l;
    const q0 = B.n; B.grow(4, 6); [A, C, E, F].forEach((q, i) => B.v(p[i][0], p[i][1], p[i][2], (s & 3) >> 1 === 0 && s !== 3 && s !== 7 ? q[0] + 50 : q[1] + 50, q[2], 0, rh, nx / l, ny / l, nz / l, 2, c0, seed, 0)); B.quad(q0, q0 + 3, q0 + 2, q0 + 1);
  }
}
function hanokPoly(B, v, n, g, H, seed, st) { // 회랑·큰 전각: 외곽선을 따라 처마와 경사 지붕을 두른다
  let a = 0; for (let i = 0, j = n - 1; i < n; j = i++) a += v[j * 2] * v[i * 2 + 1] - v[i * 2] * v[j * 2 + 1]; const sg = a > 0 ? 1 : -1, c0 = 6 | (st & 0xf0), h0 = Math.max(3, H * .55), rh = 2.4, nm = [], N = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = v[j * 2] - v[i * 2], dz = v[j * 2 + 1] - v[i * 2 + 1], l = Math.hypot(dx, dz) || 1; nm.push([dz / l * sg, -dx / l * sg]); wall(B, v[i * 2], v[i * 2 + 1], v[j * 2], v[j * 2 + 1], g - 1.5, g + h0, g, H, c0, seed, 0); }
  for (let i = 0; i < n; i++) { const p = nm[(i + n - 1) % n], q = nm[i], k = Math.max(.35, 1 + p[0] * q[0] + p[1] * q[1]); N.push([(p[0] + q[0]) / k, (p[1] + q[1]) / k]); }
  const off = (i, d) => [v[i * 2] + N[i][0] * d, v[i * 2 + 1] + N[i][1] * d], ins = []; for (let i = 0; i < n; i++) ins.push(...off(i, -2.6));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = off(i, 1), C = off(j, 1), E = off(j, -2.6), F = off(i, -2.6), y0 = g + h0 - .2, y1 = g + h0 + rh, q = nm[i], ny = .83, nl = .56, L = Math.hypot(C[0] - A[0], C[1] - A[1]), o = B.n; B.grow(4, 6); B.v(A[0], y0, A[1], 0, 0, 0, rh, q[0] * nl, ny, q[1] * nl, 2, c0, seed, 0); B.v(C[0], y0, C[1], L, 0, 0, rh, q[0] * nl, ny, q[1] * nl, 2, c0, seed, 0); B.v(E[0], y1, E[1], L, rh, 0, rh, q[0] * nl, ny, q[1] * nl, 2, c0, seed, 0); B.v(F[0], y1, F[1], 0, rh, 0, rh, q[0] * nl, ny, q[1] * nl, 2, c0, seed, 0); if (sg > 0) B.quad(o, o + 3, o + 2, o + 1); else B.quad(o, o + 1, o + 2, o + 3); }
  const tr = self.earcut(ins), o = B.n; B.grow(n, tr.length); for (let j = 0; j < n; j++) B.v(ins[j * 2], g + h0 + rh, ins[j * 2 + 1], ins[j * 2], 0, 0, H, 0, 1, 0, 2, c0, seed, 0); for (let j = 0; j < tr.length; j += 3) { const a = tr[j], bb = tr[j + 1], c = tr[j + 2], cr = (ins[bb * 2] - ins[a * 2]) * (ins[c * 2 + 1] - ins[a * 2 + 1]) - (ins[bb * 2 + 1] - ins[a * 2 + 1]) * (ins[c * 2] - ins[a * 2]); B.I[B.k++] = o + a; B.I[B.k++] = o + (cr > 0 ? c : bb); B.I[B.k++] = o + (cr > 0 ? bb : c); }
}
function building(B, i, t, lod, ox, oz) {
  const b = D.b, n = b.nv[i], v = G.bVerts(D, i, t), st = b.st[i], s = st & 15, seed = (rnd(i, 7) * 255) | 0;
  let g = 0; for (let j = 0; j < n; j++) { g += G.hAt(D, v[j * 2], v[j * 2 + 1]); v[j * 2] -= ox; v[j * 2 + 1] -= oz; } g /= n;
  const H = b.h[i] / 10, mh = b.m[i] / 10;
  if (s === 6) { const q = obb(v, n), fill = area(v, n) / (4 * q.hw * q.hd + .01); if (n < 24 && fill > .72 && q.hd < 14) hanok(B, v, n, g, H, seed, st); else hanokPoly(B, v, n, g, H, seed, st); return; }
  const y0 = mh > 0 ? g + mh : g - 3, y1 = g + H, ar = area(v, n), para = lod === 0 && H > 5 && ar > 40 && s !== 5, yr = para ? y1 - .95 : y1;
  const c2 = Math.min(255, Math.sqrt(ar) * 2.5);
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n, ax = v[j * 2], az = v[j * 2 + 1], bx = v[k * 2], bz = v[k * 2 + 1];
    wall(B, ax, az, bx, bz, y0, y1, g, H, st, seed, c2);
    if (para) wall(B, bx, bz, ax, az, yr, y1, g, H, st, seed, c2, 3);
  }
  const tr = self.earcut(v), o = B.n; B.grow(n, tr.length);
  for (let j = 0; j < n; j++) B.v(v[j * 2], yr, v[j * 2 + 1], v[j * 2], v[j * 2 + 1], 0, H, 0, 1, 0, 1, st, seed, c2);
  for (let j = 0; j < tr.length; j += 3) { const a = tr[j], bb = tr[j + 1], c = tr[j + 2]; const cr = (v[bb * 2] - v[a * 2]) * (v[c * 2 + 1] - v[a * 2 + 1]) - (v[bb * 2 + 1] - v[a * 2 + 1]) * (v[c * 2] - v[a * 2]); B.I[B.k++] = o + a; B.I[B.k++] = o + (cr > 0 ? c : bb); B.I[B.k++] = o + (cr > 0 ? bb : c); }
  if (lod === 0 && ar > 55 && H > 5 && s < 5) { // 옥탑, 물탱크, 기계실
    const q = obb(v, n), r = seed / 255;
    if (s === 0) { const m = Math.max(1, Math.round(q.hw * 2 / 28)); for (let k = 0; k < m; k++) { const a = ((k + .5) / m * 2 - 1) * q.hw; boxOn(B, q.cx + q.ux * a, q.cz + q.uz * a, q.ux, q.uz, 3.2, Math.min(2.8, q.hd * .6), yr, y1 + 3.4, g, H, st, seed, c2, 3); } }
    else if (s === 1) { boxOn(B, q.cx, q.cz, q.ux, q.uz, q.hw * .56, q.hd * .5, yr, y1 + 4.5, g, H, st, seed, c2, 3); boxOn(B, q.cx + q.ux * q.hw * .2, q.cz + q.uz * q.hw * .2, q.ux, q.uz, q.hw * .22, q.hd * .24, y1 + 4.5, y1 + 8, g, H, st, seed, c2, 3); }
    else {
      const w = Math.min(2.6, q.hw * .45), d = Math.min(2.2, q.hd * .45), sx = (r - .5) * q.hw * .8, sz = (rnd(i, 3) - .5) * q.hd * .8;
      boxOn(B, q.cx + q.ux * sx - q.uz * sz, q.cz + q.uz * sx + q.ux * sz, q.ux, q.uz, w, d, yr, y1 + 2.5, g, H, st, seed, c2, 3);
      if (rnd(i, 9) < .5 && q.hd > 3.5) { const tx = -sx * .9, tz = -sz * .9, col = rnd(i, 11) < .6 ? 1 : 2; boxOn(B, q.cx + q.ux * tx - q.uz * tz, q.cz + q.uz * tx + q.ux * tz, q.ux, q.uz, .9, .9, yr + .6, yr + 2.4, g, H, st, seed, col, 4); }
    }
  }
}
function nearTile(t, lod) {
  const ox = X0 + (t % TX) * TS + 250, oz = Z0 + ((t / TX) | 0) * TS + 250, B = new Buf(24000);
  for (let i = D.b.o0[t]; i < D.b.o0[t + 1]; i++) building(B, i, t, lod, ox, oz);
  return B.done();
}
function farBlock(bx, bz) { // 5 km 덩어리: 큰 건물만 상자로, 높은 것부터. C[3]에 1 km 칸 번호를 넣어 가까운 칸은 셰이더에서 숨긴다
  const ox = X0 + bx * 5000 + 2500, oz = Z0 + bz * 5000 + 2500, b = D.b, L = [];
  for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) { const fx = bx * 5 + x, fz = bz * 5 + z;
    for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) { const t = (fz * 2 + c) * TX + fx * 2 + a;
      for (let i = b.o0[t]; i < b.o0[t + 1]; i++) { const H = b.h[i] / 10; if (H < 13) continue; const n = b.nv[i], v = G.bVerts(D, i, t), ar = area(v, n); if (!(H > 24 || ar > 650)) continue; const q = obb(v, n); L.push([H, i, q, ar, G.hAt(D, q.cx, q.cz), z * 5 + x + 1]); } } }
  L.sort((p, q) => q[0] - p[0]); const P = [], W = [], N = [], C = [], I = []; let o = 0, big = 0;
  for (const [H, i, q, ar, g, tl] of L) { const B = new Buf(20), f = Math.sqrt(Math.min(1, ar / (4 * q.hw * q.hd + .01))); boxOn(B, 0, 0, q.ux, q.uz, q.hw * f, q.hd * f, g + b.m[i] / 10 - (b.m[i] ? 0 : 3), g + H, g, H, b.st[i], (rnd(i, 7) * 255) | 0, Math.min(255, Math.sqrt(ar) * 2.5), 0); const nv = B.n; for (let k = 0; k < nv; k++) { P.push(B.P[k * 4] / Q + q.cx - ox, B.P[k * 4 + 1] / Q, B.P[k * 4 + 2] / Q + q.cz - oz); for (let j = 0; j < 4; j++) { W.push(B.W[k * 4 + j]); N.push(B.N[k * 4 + j]); C.push(j < 3 ? B.C[k * 4 + j] : tl); } } for (let k = 0; k < B.k; k++) I.push(B.I[k] + o); o += nv; if (H > 44) big = I.length; }
  return { big, P: new Float32Array(P), W: new Int16Array(W), N: new Int8Array(N), C: new Uint8Array(C), I: new Uint32Array(I) };
}
// --- 도로와 교량
const HW = [7.6, 6.6, 5.2, 4.2, 2.9, 2.2, 3.4, 1.9], HWo = [6.6, 6.0, 4.6, 3.5, 2.4, 2.0, 3.2, 1.7];
class F { constructor() { this.p = []; this.a = []; this.i = []; } }
class S { // 단색 구조물
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; }
  q(a, b, c, d, col, m) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx *= 127 / l; ny *= 127 / l; nz *= 127 / l;
    const o = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { this.n.push(nx, ny, nz, 0); this.c.push(...col, 255); this.m.push(...m); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  box(x, y0, y1, z, ux, uz, hw, hd, col, m) {
    const vx = -uz, vz = ux, p = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [x + ux * a + vx * b, z + uz * a + vz * b]);
    for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) & 3]; this.q([a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]], col, m); }
    this.q([p[0][0], y1, p[0][1]], [p[3][0], y1, p[3][1]], [p[2][0], y1, p[2][1]], [p[1][0], y1, p[1][1]], col, m);
  }
}
const CON = [148, 146, 140], CM = [215, 0, 0, 0];
function roadTile(k1) { // 1 km 칸(500 m 칸 넷)
  const kx = k1 % 25, kz = (k1 / 25) | 0, ox = X0 + kx * 1000 + 500, oz = Z0 + kz * 1000 + 500, R = new F(), C = new S(), r = D.r, cars = [];
  const ord = [], tOf = new Map(); for (let q = 0; q < 4; q++) { const t = (kz * 2 + (q >> 1)) * TX + kx * 2 + (q & 1); for (let i = r.o0[t]; i < r.o0[t + 1]; i++) { ord.push(i); tOf.set(i, t); } } const maj = i => { const k = r.cl[i] & 7; return k < 4 || k === 7 || (r.cl[i] & 16) ? 0 : 1; }; ord.sort((a, b) => maj(a) - maj(b)); let split = -1;
  for (const i of ord) {
    if (split < 0 && maj(i)) split = R.i.length;
    const cl = r.cl[i], k = cl & 7, ow = cl & 8, br = cl & 16, link = cl & 32, src = G.rVerts(D, i, tOf.get(i));
    let hw = (ow ? HWo : HW)[k]; if (link) hw = 3.4; if (k === 7) hw = 2.0;
    // 잘게 나눈다
    const pts = []; const n = src.length / 3;
    for (let j = 0; j < n; j++) { const x = src[j * 3], y = src[j * 3 + 1], z = src[j * 3 + 2]; if (j) { const px = src[j * 3 - 3], py = src[j * 3 - 2], pz = src[j * 3 - 1], L = Math.hypot(x - px, z - pz), m = Math.min(200, Math.ceil(L / (br ? 26 : k > 3 ? 24 : 16))); for (let q = 1; q < m; q++) { const f = q / m; pts.push([px + (x - px) * f, py + (y - py) * f, pz + (z - pz) * f]); } } pts.push([x, y, z]); }
    let al = 0; const m = pts.length, o = R.p.length / 4, lift = .22 + (7 - k) * .035, L = [], Rr = [];
    for (let j = 0; j < m; j++) {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(m - 1, j + 1)]; let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      let mt = 1; if (j && j < m - 1) { const e = pts[j], f = pts[j - 1], q = Math.hypot(e[0] - f[0], e[2] - f[2]) || 1; const c = ((e[0] - f[0]) * dx + (e[2] - f[2]) * dz) / q; mt = Math.min(1.8, 1 / Math.max(.4, c)); }
      if (j) al += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][2] - pts[j - 1][2]);
      const w = hw * mt, x = pts[j][0], z = pts[j][2], lx = x - dz * w, lz = z + dx * w, rx = x + dz * w, rz = z - dx * w; // l: 진행 방향 오른쪽(+)
      const yl = br ? pts[j][1] : G.hAt(D, lx, lz) + lift, yr = br ? pts[j][1] : G.hAt(D, rx, rz) + lift;
      R.p.push(lx - ox, yl, lz - oz, al, rx - ox, yr, rz - oz, al); const fl = (ow ? 1 : 0) | (br ? 2 : 0), W = Math.round(hw * 8); R.a.push(dx * 100, dz * 100, 100, k * 8 + fl, W, 0, 0, 0, dx * 100, dz * 100, -100, k * 8 + fl, W, 0, 0, 0);
      if (j) { const q = o + j * 2; R.i.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); }
      L.push([lx - ox, yl, lz - oz]); Rr.push([rx - ox, yr, rz - oz]);
    }
    if (br) { // 상판 두께, 난간, 교각
      const th = k === 7 ? 1.6 : 1.9; let acc = 20;
      for (let j = 1; j < m; j++) {
        const a = L[j - 1], b = L[j], c = Rr[j - 1], d = Rr[j], dn = (p, y) => [p[0], p[1] + y, p[2]];
        C.q(dn(a, .85), dn(b, .85), dn(b, -th), dn(a, -th), CON, CM); C.q(dn(d, .85), dn(c, .85), dn(c, -th), dn(d, -th), CON, CM);
        C.q(dn(a, -th), dn(b, -th), dn(d, -th), dn(c, -th), [96, 96, 94], CM);
        const P = pts[j], seg = Math.hypot(P[0] - pts[j - 1][0], P[2] - pts[j - 1][2]); acc += seg;
        const wet = maskAt(P[0], P[2], 2) > 127, gy = wet ? 0 : G.hAt(D, P[0], P[2]) - 1, top = P[1] - th;
        if (acc > (wet ? 48 : 32) && top - gy > 4.5 && !clear.some(q => Math.hypot(P[0] - q[0], P[2] - q[1]) < q[2])) {
          acc = 0; const ux = (P[0] - pts[j - 1][0]) / (seg || 1), uz = (P[2] - pts[j - 1][2]) / (seg || 1);
          C.box(P[0] - ox, gy, top - 1.2, P[2] - oz, ux, uz, wet ? 1.5 : 1.0, Math.min(hw * .55, 3.4), CON, CM); C.box(P[0] - ox, top - 1.6, top, P[2] - oz, ux, uz, 1.3, hw * .92, CON, CM);
        }
      }
    }
    if (k <= 2 && al > 60) cars.push({ pts: new Float32Array(pts.flatMap(p => [p[0], br ? p[1] + .1 : G.hAt(D, p[0], p[2]) + lift + .1, p[2]])), hw, ow: ow ? 1 : 0, len: al });
  }
  return { split: split < 0 ? R.i.length : split, p: new Float32Array(R.p), a: new Int8Array(R.a), i: new Uint32Array(R.i), sp: new Float32Array(C.p), sn: new Int8Array(C.n), sc: new Uint8Array(C.c), sm: new Uint8Array(C.m), si: new Uint32Array(C.i), cars };
}
// --- 나무: 숲·공원·가로수(은행나무)
function treeTile(t) {
  const x0 = X0 + (t % TX) * TS, z0 = Z0 + ((t / TX) | 0) * TS, o = [];
  const put = (x, z, s, ty) => { if (maskAt(x, z, 2) > 100 || clear.some(q => Math.hypot(x - q[0], z - q[1]) < q[2])) return; o.push(x, G.hAt(D, x, z), z, s, ty, rnd(x * 7 | 0, z * 7 | 0)); };
  const st = 9.5; for (let j = 0; j < TS / st; j++) for (let i = 0; i < TS / st; i++) { const q = rnd(t * 977 + i, j), r = rnd(j * 31 + t, i * 17), x = x0 + (i + q) * st, z = z0 + (j + r) * st, f = maskAt(x, z, 1); if (f > 110) put(x, z, 5.4 + q * q * 5.2, 0); else if (maskAt(x, z, 0) > 127 && q < .16) put(x, z, 4 + r * 2.5, 1); }
  const r = D.r; for (let i = r.o0[t]; i < r.o0[t + 1]; i++) { const cl = r.cl[i], k = cl & 7; if (k < 1 || k > 3 || cl & 16 || cl & 32) continue; const v = G.rVerts(D, i, t), hw = ((cl & 8) ? HWo : HW)[k] + 1.8; for (let j = 1; j < v.length / 3; j++) { const ax = v[j * 3 - 3], az = v[j * 3 - 1], bx = v[j * 3], bz = v[j * 3 + 2], L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 13); for (let q = 0; q < n; q++) { const f = (q + .5) / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f, dx = (bx - ax) / L, dz = (bz - az) / L; put(x - dz * hw, z + dx * hw, 3.1 + rnd(i, q) * 1.4, 2); if (!(cl & 8)) put(x + dz * hw, z - dx * hw, 3.1 + rnd(q, i) * 1.4, 2); } } }
  return new Float32Array(o);
}
onmessage = e => {
  const m = e.data;
  if (m.t === 'init') { D = G.decode(m.buf); mask = m.mask; MW = m.mw; MH = m.mh; clear = m.clear || []; postMessage({ t: 'ready' }); return; }
  if (m.t === 'clear') { clear = m.clear; return; }
  let r; if (m.t === 'near') r = nearTile(m.k, m.lod); else if (m.t === 'far') r = farBlock(m.fx, m.fz); else if (m.t === 'road') r = roadTile(m.k); else if (m.t === 'tree') r = { d: treeTile(m.k) };
  const tr = []; for (const k in r) if (r[k] && r[k].buffer) tr.push(r[k].buffer);
  postMessage({ t: 'done', id: m.id, r }, tr);
};
