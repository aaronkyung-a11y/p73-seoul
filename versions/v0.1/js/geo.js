/* 서울 도시 데이터 해독 + 지형 높이 함수. 메인 스레드와 워커가 함께 쓴다(클래식 스크립트). */
(function (G) {
  const X0 = -11500, Z0 = -7500, X1 = 13500, Z1 = 7500;      // 본도시 범위(m)
  const FX0 = -22000, FZ0 = -22000, FX1 = 22000, FZ1 = 19000; // 먼 산세 범위(m)
  const NW = 801, NH = 481, NS = 31.25, FW = 353, FH = 329, FS = 125;
  const TX = 50, TZ = 30, TS = 500;

  function decode(buf) {
    const dv = new DataView(buf), hl = dv.getUint32(0, true);
    const hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    const base = 4 + hl;
    const raw = k => new Uint8Array(buf, base + hdr[k][0], hdr[k][1]);
    const as = (k, T) => { const r = raw(k); return new T(r.slice().buffer); };
    const lohi = (k, T) => { const r = raw(k), n = r.length >> 1, o = new T(n); for (let i = 0; i < n; i++) o[i] = r[i] | (r[n + i] << 8); return o; };
    const height = (k, w, h) => {
      const d = lohi(k, Int16Array), o = new Float32Array(w * h), q = new Int32Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const p = j * w + i; q[p] = d[p] + (i ? q[p - 1] : j ? q[p - w] : 0); o[p] = q[p] / 10;
      }
      return o;
    };
    const D = { near: height('terr_near', NW, NH), far: height('terr_far', FW, FH) };
    // 건물
    const cnt = as('b_cnt', Uint16Array), st = raw('b_st').slice(), nv = raw('b_nv').slice();
    D.b = { cnt, st, nv, h: lohi('b_h', Uint16Array), m: lohi('b_m', Uint16Array), x: lohi('b_x', Int16Array), z: lohi('b_z', Int16Array), dx: lohi('b_dx', Int16Array), dz: lohi('b_dz', Int16Array) };
    const o0 = new Uint32Array(TX * TZ + 1); for (let i = 0; i < TX * TZ; i++) o0[i + 1] = o0[i] + cnt[i];
    const v0 = new Uint32Array(nv.length + 1); for (let i = 0; i < nv.length; i++) v0[i + 1] = v0[i] + nv[i] - 1;
    D.b.o0 = o0; D.b.v0 = v0;
    // 도로
    const rc = as('r_cnt', Uint16Array), cl = raw('r_cl').slice(), rn = raw('r_nv').slice();
    D.r = { cnt: rc, cl, nv: rn, x: lohi('r_x', Int16Array), z: lohi('r_z', Int16Array), dx: lohi('r_dx', Int16Array), dz: lohi('r_dz', Int16Array), h: lohi('r_h', Uint16Array) };
    const r0 = new Uint32Array(TX * TZ + 1); for (let i = 0; i < TX * TZ; i++) r0[i + 1] = r0[i] + rc[i];
    const rv = new Uint32Array(rn.length + 1), rh = new Uint32Array(rn.length + 1);
    for (let i = 0; i < rn.length; i++) { rv[i + 1] = rv[i] + rn[i] - 1; rh[i + 1] = rh[i] + (cl[i] & 16 ? rn[i] : 0); }
    D.r.o0 = r0; D.r.v0 = rv; D.r.h0 = rh;
    // 물·호안·나무·성곽
    D.water = { v: as('water_v', Int32Array), h: as('water_h', Uint16Array), i: as('water_i', Uint32Array), shore: as('shore', Uint32Array), sv: as('shore_v', Int32Array) };
    D.trees = as('trees', Int16Array); D.wallN = as('wall_n', Uint16Array); D.wallV = as('wall_v', Int16Array);
    D.hAt = (x, z) => hAt(D, x, z);
    return D;
  }
  // 지형 메시의 삼각형 분할과 똑같이 보간한다
  function tri(a, w, h, fx, fz) {
    fx = Math.min(Math.max(fx, 0), w - 1.001); fz = Math.min(Math.max(fz, 0), h - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, p = j * w + i;
    const A = a[p], B = a[p + 1], C = a[p + w], E = a[p + w + 1];
    return u + v <= 1 ? A + (B - A) * u + (C - A) * v : E + (C - E) * (1 - u) + (B - E) * (1 - v);
  }
  function hAt(D, x, z) {
    if (x >= X0 && x <= X1 && z >= Z0 && z <= Z1) return tri(D.near, NW, NH, (x - X0) / NS, (z - Z0) / NS);
    return tri(D.far, FW, FH, (x - FX0) / FS, (z - FZ0) / FS);
  }
  // 건물 한 동의 꼭짓점을 세계 좌표로
  function bVerts(D, i, t) {
    const b = D.b, n = b.nv[i], ox = X0 + (t % TX) * TS, oz = Z0 + ((t / TX) | 0) * TS, o = new Float32Array(n * 2);
    let x = b.x[i], z = b.z[i], k = b.v0[i]; o[0] = ox + x / 4; o[1] = oz + z / 4;
    for (let j = 1; j < n; j++, k++) { x += b.dx[k]; z += b.dz[k]; o[j * 2] = ox + x / 4; o[j * 2 + 1] = oz + z / 4; }
    return o;
  }
  function rVerts(D, i, t) {
    const r = D.r, n = r.nv[i], ox = X0 + (t % TX) * TS, oz = Z0 + ((t / TX) | 0) * TS, o = new Float32Array(n * 3), br = r.cl[i] & 16;
    let x = r.x[i], z = r.z[i], k = r.v0[i];
    for (let j = 0; j < n; j++) { if (j) { x += r.dx[k]; z += r.dz[k]; k++; } o[j * 3] = ox + x / 4; o[j * 3 + 1] = br ? r.h[r.h0[i] + j] / 10 : -1; o[j * 3 + 2] = oz + z / 4; }
    return o;
  }
  G.SeoulGeo = { X0, Z0, X1, Z1, FX0, FZ0, FX1, FZ1, NW, NH, NS, FW, FH, FS, TX, TZ, TS, decode, hAt, bVerts, rVerts };
})(typeof self !== 'undefined' ? self : globalThis);
