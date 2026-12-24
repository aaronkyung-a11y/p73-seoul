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
/* ---------- 빈 땅 채우기 ----------
   지도 자료에 빠진 작은 집이 많다. 실제 골목을 따라, 이웃한 낮은 집들이 있는 곳에만 9 m 아래 집을 지어 넣는다(부딪히지 않는 높이).
   500 m 칸을 2 m 격자로 나눠 0 빈 땅, 1 건물, 2 길, 3 물·숲·공원·명소, 4 새 집, 5 세운 차로 표시한다. */
const ON = 250, OC = new Map(), CAMP = [[-1282, 166], [-884, 0], [-283, 388], [-336, 777], [-133, 1276], [-265, 1776], [-1149, 1776], [-1414, 1110], [-1414, 666]]; // 용산기지: 실제로 비어 있다
const inPoly = (v, x, z) => { let c = false; for (let i = 0, j = v.length - 1; i < v.length; j = i++) if (v[i][1] > z !== v[j][1] > z && x < (v[j][0] - v[i][0]) * (z - v[i][1]) / (v[j][1] - v[i][1]) + v[i][0]) c = !c; return c; };
function occ(t) {
  let q = OC.get(t); if (q) return q; const x0 = X0 + (t % TX) * TS, z0 = Z0 + ((t / TX) | 0) * TS, o = new Uint8Array(ON * ON), low = new Uint8Array(25 * 25), apt = new Uint8Array(25 * 25), han = new Uint8Array(25 * 25), dir = new Float32Array(25 * 25).fill(9), roofs = [];
  for (let j = 0; j < ON; j++) for (let i = 0; i < ON; i++) { const x = x0 + i * 2 + 1, z = z0 + j * 2 + 1; if (maskAt(x, z, 2) > 60 || maskAt(x, z, 1) > 80 || maskAt(x, z, 0) > 60) o[j * ON + i] = 3; }
  for (const c of clear) if (c[0] + c[2] > x0 && c[0] - c[2] < x0 + TS && c[1] + c[2] > z0 && c[1] - c[2] < z0 + TS) for (let j = 0; j < ON; j++) for (let i = 0; i < ON; i++) if (Math.hypot(x0 + i * 2 - c[0], z0 + j * 2 - c[1]) < c[2] + 4) o[j * ON + i] = 3;
  const tx = t % TX, tz = (t / TX) | 0, list = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (tx + a >= 0 && tx + a < TX && tz + b >= 0 && tz + b < TZ) list.push((tz + b) * TX + tx + a);
  const seg = (ax, az, bx, bz, r, v) => { // 굵은 선: 볼록한 모양이라 줄마다 왼쪽 끝과 오른쪽 끝만 구해 채운다
    ax -= 1; bx -= 1; az -= 1; bz -= 1; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, nx = -dz / L * r, nz = dx / L * r, j0 = Math.max(0, Math.ceil((Math.min(az, bz) - r) / 2)), j1 = Math.min(ON - 1, Math.floor((Math.max(az, bz) + r) / 2)); for (let j = j0; j <= j1; j++) { const z = j * 2; let a = 1e9, b = -1e9, h = r * r - (z - az) * (z - az); if (h > 0) { h = Math.sqrt(h); a = ax - h; b = ax + h; } h = r * r - (z - bz) * (z - bz); if (h > 0) { h = Math.sqrt(h); if (bx - h < a) a = bx - h; if (bx + h > b) b = bx + h; } for (let s = -1; s < 2; s += 2) { const f = (z - az - nz * s) / dz; if (f >= 0 && f <= 1) { const x = ax + nx * s + dx * f; if (x < a) a = x; if (x > b) b = x; } } const i1 = Math.min(ON - 1, Math.floor(b / 2)); for (let i = Math.max(0, Math.ceil(a / 2)), p = j * ON + i; i <= i1; i++) o[p++] = v; } };
  const near = (g, x, z, R) => { const i0 = Math.max(0, Math.floor((x - R) / 20)), i1 = Math.min(24, Math.floor((x + R) / 20)), j0 = Math.max(0, Math.floor((z - R) / 20)), j1 = Math.min(24, Math.floor((z + R) / 20)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(i * 20 + 10 - x, j * 20 + 10 - z) < R) g[j * 25 + i] = Math.min(255, g[j * 25 + i] + 1); };
  const D0 = D.b, al = []; for (const k of list) for (let i = D0.o0[k]; i < D0.o0[k + 1]; i++) {
    const v = G.bVerts(D, i, k), n = v.length / 2; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let j = 0; j < n; j++) { v[j * 2] -= x0; v[j * 2 + 1] -= z0; a = Math.min(a, v[j * 2]); b = Math.max(b, v[j * 2]); c = Math.min(c, v[j * 2 + 1]); d = Math.max(d, v[j * 2 + 1]); }
    if (b < -60 || a > TS + 60 || d < -60 || c > TS + 60) continue; const s = D0.st[i] & 15, H = D0.h[i] / 10, mx = (a + b) / 2, mz = (c + d) / 2, wide = (b - a) * (d - c); if (s === 6) near(han, mx, mz, 44); else if (H < 17 && wide < 420 && s === 2) { near(low, mx, mz, 46); if (roofs.length < 60) roofs.push(D0.st[i] & 0xf0); } else if (s === 0 && H > 24) near(apt, mx, mz, 62);
    if (b < -2 || a > TS + 2 || d < -2 || c > TS + 2) continue; for (let j = Math.max(0, Math.floor(c / 2)); j <= Math.min(ON - 1, Math.floor(d / 2)); j++) { const z = j * 2 + 1, xs = []; for (let e = 0, f = n - 1; e < n; f = e++) { const ze = v[e * 2 + 1], zf = v[f * 2 + 1]; if (ze > z !== zf > z) xs.push((v[f * 2] - v[e * 2]) * (z - ze) / (zf - ze) + v[e * 2]); } xs.sort((p, q) => p - q); for (let e = 0; e + 1 < xs.length; e += 2) for (let i2 = Math.max(0, Math.floor(xs[e] / 2)); i2 <= Math.min(ON - 1, Math.floor(xs[e + 1] / 2)); i2++) o[j * ON + i2] = 1; }
    for (let e = 0, f = n - 1; e < n; f = e++) seg(v[f * 2], v[f * 2 + 1], v[e * 2], v[e * 2 + 1], 1.3, 1);
  }
  const R = D.r; for (const k of list) for (let i = R.o0[k]; i < R.o0[k + 1]; i++) { const cl = R.cl[i], c = cl & 7, v = G.rVerts(D, i, k), hw = ((cl & 8) ? HWo : HW)[c] + (c < 4 ? 2.6 : .7); for (let j = 1; j < v.length / 3; j++) { const ax = v[j * 3 - 3] - x0, az = v[j * 3 - 1] - z0, bx = v[j * 3] - x0, bz = v[j * 3 + 2] - z0; if (Math.max(ax, bx) < -12 || Math.min(ax, bx) > TS + 12 || Math.max(az, bz) < -12 || Math.min(az, bz) > TS + 12) continue; seg(ax, az, bx, bz, hw, 2); if (c >= 3 && c < 6 && !(cl & 16)) { const L = Math.hypot(bx - ax, bz - az); if (L > 5) { al.push([ax, az, (bx - ax) / L, (bz - az) / L, L, hw - .7, c, i]); const g = Math.atan2(bz - az, bx - ax); for (let s = 0; s <= L; s += 10) { const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = Math.floor(x / 20) + a, w = Math.floor(z / 20) + b; if (p >= 0 && w >= 0 && p < 25 && w < 25 && (dir[w * 25 + p] === 9 || (!a && !b))) dir[w * 25 + p] = g; } } } } } }
  const at = (g, x, z) => g[Math.min(24, Math.max(0, z / 20 | 0)) * 25 + Math.min(24, Math.max(0, x / 20 | 0))];
  const fit = (cx, cz, ux, uz, hw, hd, v, pad = .6) => { const vx = -uz, vz = ux, ex = Math.abs(ux) * (hw + pad) + Math.abs(vx) * (hd + pad), ez = Math.abs(uz) * (hw + pad) + Math.abs(vz) * (hd + pad); if (cx - ex < .6 || cz - ez < .6 || cx + ex > TS - .6 || cz + ez > TS - .6) return false; const na = Math.ceil((hw + pad) / .9), nb = Math.ceil((hd + pad) / .9); for (let b = -nb; b <= nb; b++) for (let a = -na; a <= na; a++) { const p = a / na * (hw + pad), w = b / nb * (hd + pad); if (o[((cz + uz * p + vz * w) / 2 | 0) * ON + ((cx + ux * p + vx * w) / 2 | 0)]) return false; } for (let b = -nb; b <= nb; b++) for (let a = -na; a <= na; a++) { const p = a / na * hw, w = b / nb * hd; o[((cz + uz * p + vz * w) / 2 | 0) * ON + ((cx + ux * p + vx * w) / 2 | 0)] = v; } return true; };
  const hs = [], cars = [], okH = (x, z) => { const k = Math.min(24, z / 20 | 0) * 25 + Math.min(24, x / 20 | 0); return (low[k] > 2 || han[k] > 2) && apt[k] < 3 && !(camp && inPoly(CAMP, x + x0, z + z0)); }, camp = x0 < 0 && x0 + TS > -1420 && z0 < 1780 && z0 + TS > 0, H3 = [5.7, 8.7, 8.7, 8.7], add = (cx, cz, ux, uz, hw, hd, r) => hs.push(cx, cz, ux, uz, hw, hd, H3[r * 97 % 4 | 0], at(han, cx, cz) > at(low, cx, cz) ? 6 : 2, roofs.length ? roofs[r * roofs.length | 0] : 0, r);
  // 골목을 따라 나란히
  for (const [ax, az, dx, dz, L, hw, c, id] of al) for (const sd of [1, -1]) { let s = 4 + rnd(id, sd + 5) * 4; for (let k = 0; s < L - 3 && k < 60; k++) { const r = rnd(id * 7 + k, sd * 13 + 2), w = 3.8 + r * 1.9, d = 4 + rnd(k, id) * 1.8, cx = ax + dx * (s + w) - dz * sd * (hw + 1.1 + d), cz = az + dz * (s + w) + dx * sd * (hw + 1.1 + d); if (cx > 0 && cz > 0 && cx < TS && cz < TS && okH(cx, cz) && r > .05 && fit(cx, cz, dx, dz, w, d, 4)) { add(cx, cz, dx, dz, w, d, rnd(id + k * 31, sd)); s += w * 2 + 1.1; } else s += 3.1; } }
  // 남은 안쪽 땅
  for (let j = 2; j < 83; j++) for (let i = 2; i < 83; i++) { if (!at(low, i * 6, j * 6) && !at(han, i * 6, j * 6)) continue; const x = i * 6 + rnd(t + i, j) * 2.4, z = j * 6 + rnd(t + j, i + 9) * 2.4; if (o[(z / 2 | 0) * ON + (x / 2 | 0)] || !okH(x, z)) continue; const g0 = at(dir, x, z), g = g0 === 9 ? 0 : g0, r = rnd(i * 131 + t, j * 17), ux = Math.cos(g), uz = Math.sin(g); for (const [w, d] of [[5.4, 5], [4.4, 4.4], [3.6, 3.8]]) if (fit(x, z, ux, uz, w, d, 4)) { add(x, z, ux, uz, w, d, r); break; } }
  // 세워 둔 차: 골목 가장자리와 아파트 주차장
  for (const [ax, az, dx, dz, L, hw, c, id] of al) { if (c !== 4) continue; const sd = rnd(id, 77) < .5 ? 1 : -1; for (let s = 4, k = 0; s < L - 4; s += 5.6, k++) { const r = rnd(id * 3 + k, 41); if (r > .34) continue; const cx = ax + dx * s - dz * sd * (hw - .55), cz = az + dz * s + dx * sd * (hw - .55); if (cx > 3 && cz > 3 && cx < TS - 3 && cz < TS - 3 && o[(cz / 2 | 0) * ON + (cx / 2 | 0)] === 2) cars.push(cx, cz, dx, dz, r / .34); } }
  for (let j = 1; j < 50; j++) for (let i = 1; i < 50; i++) { if (!at(apt, i * 10, j * 10)) continue; const x = i * 10 + rnd(i, t + 3) * 4, z = j * 10 + rnd(j, t + 8) * 4; if (!at(apt, x, z) || o[(z / 2 | 0) * ON + (x / 2 | 0)]) continue; const g0 = at(dir, x, z), g = g0 === 9 ? 0 : g0, ux = Math.cos(g), uz = Math.sin(g); for (const n of [9, 6, 4]) if (fit(x, z, ux, uz, n * 1.28, 2.6, 5, .5)) { for (let k = 0; k < n; k++) { const r = rnd(i * 57 + k, j * 91 + t); if (r < .74) cars.push(x + ux * (k + .5 - n / 2) * 2.55, z + uz * (k + .5 - n / 2) * 2.55, -uz, ux, r / .74); } break; } }
  q = { o, hs, cars, low, apt }; OC.set(t, q); if (OC.size > 90) OC.delete(OC.keys().next().value); return q;
}
function infill(B, t, lod, lv) { // lv 1: 집만, 2: 옥탑과 세워 둔 차까지
  const q = occ(t), x0 = X0 + (t % TX) * TS, z0 = Z0 + ((t / TX) | 0) * TS, h = q.hs;
  for (let i = 0; i < h.length; i += 10) { const cx = h[i], cz = h[i + 1], ux = h[i + 2], uz = h[i + 3], w = h[i + 4], d = h[i + 5], H = h[i + 6], s = h[i + 7], ro = h[i + 8], r = h[i + 9], sd = r * 255 | 0, g = G.hAt(D, x0 + cx, z0 + cz), lx = cx - 250, lz = cz - 250;
    if (s === 6) { const vx = -uz, vz = ux, v = [[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([a, b]) => [lx + ux * a + vx * b, lz + uz * a + vz * b]); if (lod === 0) hanok(B, v, 4, g, 5, sd, 6 | ro); else boxOn(B, lx, lz, ux, uz, w, d, g - 2, g + 4, g, 4, 6 | ro, sd, 20, 0); continue; }
    boxOn(B, lx, lz, ux, uz, w, d, g - 2.5, g + H, g, H, 2 | ro, sd, 25, 0); if (lod === 0 && lv > 1) { const a = (r * 7 % 1 - .5) * w, b = (r * 13 % 1 - .5) * d, k = r * 29 % 1; if (k < .62) boxOn(B, lx + ux * a - uz * b, lz + uz * a + ux * b, ux, uz, 1.7, 1.5, g + H, g + H + 2.2, g, H, 2 | ro, sd, 25, 3); else if (k < .8) boxOn(B, lx + ux * a - uz * b, lz + uz * a + ux * b, ux, uz, .8, .8, g + H, g + H + 1.6, g, H, 2 | ro, sd, k < .72 ? 1 : 2, 4); } }
  if (lod === 0 && lv > 1) for (let i = 0, c = q.cars; i < c.length; i += 5) { const x = c[i], z = c[i + 1], ux = c[i + 2], uz = c[i + 3], sd = c[i + 4] * 255 | 0, g = G.hAt(D, x0 + x, z0 + z) + .25; boxOn(B, x - 250, z - 250, ux, uz, 2.2, .9, g + .28, g + .95, g, 1.5, 2, sd, 1, 5); boxOn(B, x - 250 - ux * .15, z - 250 - uz * .15, ux, uz, 1.15, .78, g + .95, g + 1.45, g, 1.5, 2, sd, 1, 5); }
}
function nearTile(t, lod, lv) {
  const ox = X0 + (t % TX) * TS + 250, oz = Z0 + ((t / TX) | 0) * TS + 250, B = new Buf(24000);
  for (let i = D.b.o0[t]; i < D.b.o0[t + 1]; i++) building(B, i, t, lod, ox, oz);
  if (lv) infill(B, t, lod, lv);
  return B.done();
}
function farBlock(bx, bz) { // 5 km 덩어리: 큰 건물만 상자로, 높은 것부터. C[3]에 1 km 칸 번호를 넣어 가까운 칸은 셰이더에서 숨긴다
  const ox = X0 + bx * 5000 + 2500, oz = Z0 + bz * 5000 + 2500, b = D.b, L = [];
  for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) { const fx = bx * 5 + x, fz = bz * 5 + z;
    for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) { const t = (fz * 2 + c) * TX + fx * 2 + a;
      for (let i = b.o0[t]; i < b.o0[t + 1]; i++) { const H = b.h[i] / 10; if (H < 13) continue; const n = b.nv[i], v = G.bVerts(D, i, t), ar = area(v, n); if (!(H > 24 || ar > 650)) continue; const q = obb(v, n); L.push([H, i, q, ar, G.hAt(D, q.cx, q.cz), z * 5 + x + 1]); } } }
  L.sort((p, q) => q[0] - p[0]); const P = [], W = [], N = [], C = [], I = []; let o = 0, big = 0;
  { // 먼 저층 동네: 100 m 칸마다 지붕을 이은 낮은 판 하나. 집 하나하나는 셰이더가 무늬로 그린다
    const M = 50, ar = new Float32Array(M * M), hh = new Float32Array(M * M), x0 = X0 + bx * 5000, z0 = Z0 + bz * 5000; for (let c = 0; c < 10; c++) for (let a = 0; a < 10; a++) { const t = (bz * 10 + c) * TX + bx * 10 + a; for (let i = b.o0[t]; i < b.o0[t + 1]; i++) { const H = b.h[i] / 10; if (H > 24) continue; const n = b.nv[i], v = G.bVerts(D, i, t), s = area(v, n); if (s > 650 && H >= 13) continue; const k = Math.min(M - 1, Math.max(0, (v[1] - z0) / 100 | 0)) * M + Math.min(M - 1, Math.max(0, (v[0] - x0) / 100 | 0)); ar[k] += s; hh[k] += s * H; } }
    const on = (i, j) => i >= 0 && j >= 0 && i < M && j < M && ar[j * M + i] > 650, pv = (x, y, z, u, v, n, d, h, s, tl) => { P.push(x - ox, y, z - oz); W.push(u, v, 1000, d); N.push(...n, 6); C.push(2, s, h, tl); return o++; };
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) if (on(i, j)) { const k = j * M + i, d = Math.min(1, ar[k] / 5200), h = Math.min(13, hh[k] / ar[k]) * .92, x = x0 + i * 100, z = z0 + j * 100, sd = rnd(k, bx * 7 + bz) * 255 | 0, tl = (j / 10 | 0) * 5 + (i / 10 | 0) + 1, D1 = d * 100, y = [[x, z], [x + 100, z], [x + 100, z + 100], [x, z + 100]].map(q => G.hAt(D, q[0], q[1])), X = [x, x + 100, x + 100, x], Z = [z, z, z + 100, z + 100]; const a = [0, 1, 2, 3].map(q => pv(X[q], y[q] + h, Z[q], 0, h * 10, [0, 127, 0], D1, h * 10, sd, tl)); I.push(a[0], a[3], a[2], a[0], a[2], a[1]);
      [[0, 1, 0, -1], [1, 2, 1, 0], [2, 3, 0, 1], [3, 0, -1, 0]].forEach(([p, q, nx, nz]) => { if (on(i + nx, j + nz)) return; const n = [nx * 127, 0, nz * 127], A = pv(X[p], y[p] - 4, Z[p], 0, -40, n, D1, h * 10, sd, tl), B1 = pv(X[q], y[q] - 4, Z[q], 1000, -40, n, D1, h * 10, sd, tl), C1 = pv(X[q], y[q] + h, Z[q], 1000, h * 10, n, D1, h * 10, sd, tl), E = pv(X[p], y[p] + h, Z[p], 0, h * 10, n, D1, h * 10, sd, tl); I.push(A, E, C1, A, C1, B1); }); }
    big = I.length; }
  for (const [H, i, q, ar, g, tl] of L) { const B = new Buf(20), f = Math.sqrt(Math.min(1, ar / (4 * q.hw * q.hd + .01))); boxOn(B, 0, 0, q.ux, q.uz, q.hw * f, q.hd * f, g + b.m[i] / 10 - (b.m[i] ? 0 : 3), g + H, g, H, b.st[i], (rnd(i, 7) * 255) | 0, Math.min(255, Math.sqrt(ar) * 2.5), 0); const nv = B.n; for (let k = 0; k < nv; k++) { P.push(B.P[k * 4] / Q + q.cx - ox, B.P[k * 4 + 1] / Q, B.P[k * 4 + 2] / Q + q.cz - oz); for (let j = 0; j < 4; j++) { W.push(B.W[k * 4 + j]); N.push(B.N[k * 4 + j]); C.push(j < 3 ? B.C[k * 4 + j] : tl); } } for (let k = 0; k < B.k; k++) I.push(B.I[k] + o); o += nv; if (H > 44) big = I.length; }
  return { big, P: new Float32Array(P), W: new Int16Array(W), N: new Int8Array(N), C: new Uint8Array(C), I: new Uint32Array(I) };
}
// --- 도로와 교량
var HW = [7.6, 6.6, 5.2, 4.2, 2.9, 2.2, 3.4, 1.9], HWo = [6.6, 6.0, 4.6, 3.5, 2.4, 2.0, 3.2, 1.7];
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
  const kx = k1 % 25, kz = (k1 / 25) | 0, ox = X0 + kx * 1000 + 500, oz = Z0 + kz * 1000 + 500, R = new F(), SW = [], C = new S(), r = D.r, cars = [];
  const ord = [], tOf = new Map(); for (let q = 0; q < 4; q++) { const t = (kz * 2 + (q >> 1)) * TX + kx * 2 + (q & 1); for (let i = r.o0[t]; i < r.o0[t + 1]; i++) { ord.push(i); tOf.set(i, t); } } const maj = i => { const k = r.cl[i] & 7; return k < 4 || k === 7 || (r.cl[i] & 16) ? 0 : 1; }; ord.sort((a, b) => maj(a) - maj(b)); let split = -1;
  // 네거리 찾기: 큰길 셋 이상이 만나는 꼭짓점. 횡단보도와 정지선을 긋는 데 쓴다
  const JN = new Map(), jk = (x, z) => Math.round(x * 2) * 65536 + Math.round(z * 2); for (const i of ord) { const c = r.cl[i], k = c & 7; if (k < 1 || k > 4 || c & 48) continue; const v = G.rVerts(D, i, tOf.get(i)), n = v.length / 3; for (let j = 0; j < n; j++) { const q = jk(v[j * 3], v[j * 3 + 2]); let e = JN.get(q); if (!e) JN.set(q, e = { n: 0, L: [] }); const d = j && j < n - 1 ? 2 : 1, w = k < 4 ? d : d * .5; e.n += w; e.L.push([i, w, HW[k]]); } }
  for (const i of ord) {
    if (split < 0 && maj(i)) split = R.i.length;
    const cl = r.cl[i], k = cl & 7, ow = cl & 8, br = cl & 16, link = cl & 32, src = G.rVerts(D, i, tOf.get(i));
    let hw = (ow ? HWo : HW)[k]; if (link) hw = 3.4; if (k === 7) hw = 2.0;
    // 잘게 나눈다
    const pts = []; const n = src.length / 3;
    for (let j = 0; j < n; j++) { const x = src[j * 3], y = src[j * 3 + 1], z = src[j * 3 + 2]; if (j) { const px = src[j * 3 - 3], py = src[j * 3 - 2], pz = src[j * 3 - 1], L = Math.hypot(x - px, z - pz), m = Math.min(200, Math.ceil(L / (br ? 26 : k > 3 ? 24 : 16))); for (let q = 1; q < m; q++) { const f = q / m; pts.push([px + (x - px) * f, py + (y - py) * f, pz + (z - pz) * f]); } } pts.push([x, y, z]); }
    const jl = []; if (k > 0 && k < 4 && !br && !link) { let a = 0; for (let j = 0; j < n; j++) { if (j) a += Math.hypot(src[j * 3] - src[j * 3 - 3], src[j * 3 + 2] - src[j * 3 - 1]); const e = JN.get(jk(src[j * 3], src[j * 3 + 2])); if (e && e.n >= 3) { let w = 0; for (const [q, , h] of e.L) if (q !== i) w = Math.max(w, h); if (!w) continue; const p = jl[jl.length - 1]; if (p && a - p[1] < 34) { p[1] = a; p[3] = w; } else jl.push([a, a, w, w]); } } }
    const jd = a => { let f = 127, b = 127; for (const [s, e, w, x] of jl) { if (a <= s) f = Math.min(f, Math.max(0, s - a - w)); else if (a >= e) b = Math.min(b, Math.max(0, a - e - x)); else return [0, 0]; if (a === s || a === e) return [0, 0]; } return [Math.round(f * 2) > 127 ? 127 : f * 2, b * 2 > 127 ? 127 : b * 2]; };
    let al = 0; const m = pts.length, o = R.p.length / 4, lift = .22 + (7 - k) * .035, L = [], Rr = [];
    for (let j = 0; j < m; j++) {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(m - 1, j + 1)]; let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      let mt = 1; if (j && j < m - 1) { const e = pts[j], f = pts[j - 1], q = Math.hypot(e[0] - f[0], e[2] - f[2]) || 1; const c = ((e[0] - f[0]) * dx + (e[2] - f[2]) * dz) / q; mt = Math.min(1.8, 1 / Math.max(.4, c)); }
      if (j) al += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][2] - pts[j - 1][2]);
      const w = hw * mt, x = pts[j][0], z = pts[j][2], lx = x - dz * w, lz = z + dx * w, rx = x + dz * w, rz = z - dx * w; // l: 진행 방향 오른쪽(+)
      const yl = br ? pts[j][1] : G.hAt(D, lx, lz) + lift, yr = br ? pts[j][1] : G.hAt(D, rx, rz) + lift;
      R.p.push(lx - ox, yl, lz - oz, al, rx - ox, yr, rz - oz, al); const fl = (ow ? 1 : 0) | (br ? 2 : 0), W = Math.round(hw * 8), J = jl.length ? jd(al) : [127, 127]; R.a.push(dx * 100, dz * 100, 100, k * 8 + fl, W, J[0], J[1], 0, dx * 100, dz * 100, -100, k * 8 + fl, W, J[0], J[1], 0);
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
    if (k > 0 && k < 4 && !br && !link) for (const sd of [1, -1]) { // 보도: 길 양옆 2.7 m. 길보다 살짝 낮게 깔아 다른 길을 덮지 않는다
      let al2 = 0, on = false; for (let j = 0; j < m; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(m - 1, j + 1)]; let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (j) al2 += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][2] - pts[j - 1][2]); const J = jl.length ? jd(al2) : [127, 127], q = SW.length; SW.push([dx, dz, al2, J, ...[hw, hw + 2.7].flatMap(w => { const x = pts[j][0] - dz * w * sd, z = pts[j][2] + dx * w * sd; return [x - ox, G.hAt(D, x, z) + .15, z - oz]; }), on, sd]); on = true; } }
    if (k <= 2 && al > 60) cars.push({ pts: new Float32Array(pts.flatMap(p => [p[0], br ? p[1] + .1 : G.hAt(D, p[0], p[2]) + lift + .1, p[2]])), hw, ow: ow ? 1 : 0, len: al });
  }
  if (split < 0) split = R.i.length; for (let j = 0; j < SW.length; j++) { const [dx, dz, a, J, ax, ay, az, bx, by, bz, on, sd] = SW[j], o = R.p.length / 4; R.p.push(ax, ay, az, a, bx, by, bz, a); R.a.push(dx * 100, dz * 100, 100, 64, 11, J[0], J[1], 0, dx * 100, dz * 100, -100, 64, 11, J[0], J[1], 0); if (on) sd > 0 ? R.i.push(o - 2, o + 1, o, o - 2, o - 1, o + 1) : R.i.push(o - 2, o, o + 1, o - 2, o + 1, o - 1); }
  return { split, p: new Float32Array(R.p), a: new Int8Array(R.a), i: new Uint32Array(R.i), sp: new Float32Array(C.p), sn: new Int8Array(C.n), sc: new Uint8Array(C.c), sm: new Uint8Array(C.m), si: new Uint32Array(C.i), cars };
}
// --- 나무: 숲·공원·가로수(은행나무)
function treeTile(t, lv) {
  const x0 = X0 + (t % TX) * TS, z0 = Z0 + ((t / TX) | 0) * TS, o = [];
  const put = (x, z, s, ty) => { if (maskAt(x, z, 2) > 100 || clear.some(q => Math.hypot(x - q[0], z - q[1]) < q[2])) return; o.push(x, G.hAt(D, x, z), z, s, ty, rnd(x * 7 | 0, z * 7 | 0)); };
  const st = 9.5; for (let j = 0; j < TS / st; j++) for (let i = 0; i < TS / st; i++) { const q = rnd(t * 977 + i, j), r = rnd(j * 31 + t, i * 17), x = x0 + (i + q) * st, z = z0 + (j + r) * st, f = maskAt(x, z, 1); if (f > 110) put(x, z, 5.4 + q * q * 5.2, 0); else { const g = maskAt(x, z, 0); if (g > 127 && q < (g < 190 ? .34 : .16)) put(x, z, g < 190 ? 3.2 + r * 2.4 : 4 + r * 2.5, 1); } }
  if (lv) { const c = occ(t); for (let j = 0; j < 62; j++) for (let i = 0; i < 62; i++) { const q = rnd(t * 31 + i, j * 7), x = i * 8 + q * 7, z = j * 8 + rnd(j, i + t) * 7; if (q < .2 && !c.o[(z / 2 | 0) * ON + (x / 2 | 0)] && c.low[(z / 20 | 0) * 25 + (x / 20 | 0)]) put(x0 + x, z0 + z, 2 + q * 7, 1); } }
  const r = D.r; for (let i = r.o0[t]; i < r.o0[t + 1]; i++) { const cl = r.cl[i], k = cl & 7; if (k < 1 || k > 3 || cl & 16 || cl & 32) continue; const v = G.rVerts(D, i, t), hw = ((cl & 8) ? HWo : HW)[k] + 1.8; for (let j = 1; j < v.length / 3; j++) { const ax = v[j * 3 - 3], az = v[j * 3 - 1], bx = v[j * 3], bz = v[j * 3 + 2], L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 13); for (let q = 0; q < n; q++) { const f = (q + .5) / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f, dx = (bx - ax) / L, dz = (bz - az) / L; put(x - dz * hw, z + dx * hw, 3.1 + rnd(i, q) * 1.4, 2); if (!(cl & 8)) put(x + dz * hw, z - dx * hw, 3.1 + rnd(q, i) * 1.4, 2); } } }
  return new Float32Array(o);
}
onmessage = e => {
  const m = e.data;
  if (m.t === 'init') { D = G.decode(m.buf); mask = m.mask; MW = m.mw; MH = m.mh; clear = m.clear || []; postMessage({ t: 'ready' }); return; }
  if (m.t === 'clear') { clear = m.clear; return; }
  let r; if (m.t === 'near') r = nearTile(m.k, m.lod, m.lv); else if (m.t === 'far') r = farBlock(m.fx, m.fz); else if (m.t === 'road') r = roadTile(m.k); else if (m.t === 'tree') r = { d: treeTile(m.k, m.lv) };
  const tr = []; for (const k in r) if (r[k] && r[k].buffer) tr.push(r[k].buffer);
  postMessage({ t: 'done', id: m.id, r }, tr);
};
