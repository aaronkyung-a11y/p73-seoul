/* 전투 비행 역학. 단위는 m, s, 질량당 힘(m/s²)
   양력 = kl·V²·CL(받음각), 항력 = kd·V² + ki·양력²/V²(유도항력), 추력은 기수 방향, 중력 9.81.
   조종은 전기식 조종(FBW): 스틱이 선회율·하중을 명령하면 기체가 스스로 기울이고 당긴다            */
import * as T from './three.min.js';
const V = T.Vector3, Y = new V(0, 1, 0), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/* 사람이 타지 않으니 13 G까지 쓴다. 날개 양력에 더해 벡터 노즐과 카나드가 dir m/s²까지 옆·위로 바로 민다.
   급선회 중에는 자동 출력이 코너 속도(turn)로 줄여 반경을 좁힌다 */
export const G9 = 9.81, AIR = { kl: .0340, am: .30, kd: .00125, ki: 8, cy: .034, tm: 27, ab: 52, nmax: 13, nmin: -4, dir: 42, cruise: 88, fast: 168, slow: 44, turn: 62, w0: 1.38, wb: 1.80, slew: 4.6 };
const a1 = new V(), a2 = new V(), a3 = new V(), ds = new V(), dc = new V(), vh = new V(), hy = new V(), kv = new V(), dq = new T.Quaternion();
export class Jet {
  constructor() { this.p = new V(); this.v = new V(); this.q = new T.Quaternion(); this.w = new V(); this.f = new V(0, 0, -1); this.r = new V(1, 0, 0); this.u = new V(0, 1, 0); this.h = new V(1, 0, 0); this.over = false; this.al = 0; this.be = 0; this.L = G9; this.n = 1; this.T = 12; this.thr = 12; this.V = 96; this.phi = 0; this.gam = 0; this.g = new V(); this.sx = 0; this.sy = 0; this.cmdL = G9; this.ds = new V(); this.tq = 0; this.ch = this.cv = 0; this.ld = 1; this.wh = this.wv = 0; }
  set(x, y, z, yaw, sp) { this.p.set(x, y, z); this.q.setFromAxisAngle(Y, yaw); this.axes(); this.v.copy(this.f).multiplyScalar(sp); this.w.set(0, 0, 0); this.h.copy(this.r); this.over = false; this.ds.set(0, 0, 0); this.tq = 0; this.ch = this.cv = 0; this.ld = 1; this.wh = this.wv = 0; this.V = sp; this.phi = 0; this.g.set(0, 0, 0); }
  axes() { this.f.set(0, 0, -1).applyQuaternion(this.q); this.r.set(1, 0, 0).applyQuaternion(this.q); this.u.set(0, 1, 0).applyQuaternion(this.q); }
  /* sx: 오른쪽 +, sy: 상승 +, 둘 다 −1…1. easy: 경로를 바로 명령, 아니면 롤·피치를 직접 */
  step(sx, sy, o, dt) {
    const A = AIR, v = this.v, V0 = Math.max(12, v.length()); vh.copy(v).multiplyScalar(1 / V0); this.axes(); const f = this.f, r = this.r, u = this.u; this.V = V0; const gam = this.gam = Math.asin(clamp(vh.y, -1, 1)); let pc, nL; dc.set(0, 0, 0);
    // 수평 기준축 h: 수직에 가까우면 직전 값을 이어 써서 공중제비가 끊기지 않게 한다
    hy.crossVectors(vh, Y); if (Math.abs(vh.y) < .93 && !(this.over && sy > .2)) { this.h.copy(hy).normalize(); this.over = false; } else { this.h.addScaledVector(vh, -this.h.dot(vh)).normalize(); this.over = this.h.dot(hy) < 0; } const h = this.h; kv.crossVectors(h, vh).normalize(); this.phi = Math.atan2(u.dot(h), u.dot(kv));
    if (o.easy) {
      const w1 = (o.brake ? A.wb : A.w0) * (.55 + .45 * (o.sens || 1)), wm = Math.min(w1, .94 * A.nmax * G9 / V0); this.wm = wm; this.tq += (Math.min(1, Math.hypot(sx, sy)) - this.tq) * Math.min(1, dt * 5); { const k = A.slew * (o.sens || 1) * dt, a = sx * wm, b = sy * wm * (sy < 0 ? .75 : 1), q = 1 - Math.exp(-dt * 11); this.ch += clamp((a - this.ch) * q, -k * (a * this.ch < 0 || Math.abs(a) < Math.abs(this.ch) ? 1.5 : 1), k * (a * this.ch < 0 || Math.abs(a) < Math.abs(this.ch) ? 1.5 : 1)); this.cv += clamp((b - this.cv) * q, -k * 1.3, k * 1.3); } let wh = this.ch + (o.ax || 0), wv = this.cv + (o.ay || 0); if (!this.over && o.level !== false) wv += clamp(-gam * .65, -.38, .38) * (1 - ss(.04, .22, Math.abs(sy)));
      let ah = V0 * wh, ak = V0 * wv + G9 * kv.y; const m = Math.hypot(ah, ak), lim = A.nmax * G9; if (m > lim) { ah *= lim / m; ak *= lim / m; }
      const sm = .40 + 1.0 * Math.pow(Math.min(1, Math.abs(wh) / wm), .8), pd = clamp(Math.atan2(ah, Math.max(ak, .27 * Math.abs(ah) + 2.2)), -sm, sm); /* 살짝 꺾으면 살짝만 눕는다 */ pc = clamp(wrap(pd - this.phi) * 6, -(2.2 + 2.0 * this.tq), 2.2 + 2.0 * this.tq); nL = Math.min(ah * u.dot(h) + ak * u.dot(kv), A.kl * V0 * V0 * .96 + 4); if (sy > -.08) nL = Math.max(nL, Math.abs(wrap(pd - this.phi)) > .5 ? 1.5 : -1.4 * G9); // 되감아 돌 때는 먼저 구르고 나서 당긴다
      const cn = Math.cos(this.phi), sn = Math.sin(this.phi); const dv = clamp(ak - nL * cn, -A.dir, A.dir), dm = Math.sqrt(A.dir * A.dir - dv * dv); dc.copy(h).multiplyScalar(clamp(ah - nL * sn, -dm, dm)).addScaledVector(kv, dv); // 구르는 동안 모자라는 몫을 바로 민다
    } else { pc = sx * 4.6; const tr = G9 * u.y; nL = sy > 0 ? tr + sy * (A.nmax * G9 - tr) : tr + sy * (-A.nmin * G9 + tr); }
    nL = clamp(nL, A.nmin * G9, A.nmax * G9); this.cmdL = nL;
    // 공력
    const vf = v.dot(f), al = this.al = Math.atan2(-v.dot(u), Math.max(1, vf)), be = this.be = Math.atan2(v.dot(r), Math.max(1, vf)); let cl = al / A.am; if (cl > 1) cl = Math.max(.35, 1 - (cl - 1) * .7); else if (cl < -.62) cl = -.62; const L = this.L = A.kl * V0 * V0 * cl, Yf = -A.cy * V0 * V0 * be * .5;
    const fan = (1 - ss(40, 64, V0)) * clamp(G9 * 1.15 - L * u.y, 0, G9 * 1.15); // 저속에서는 날개 속 팬이 떠받친다
    const D = A.kd * V0 * V0 * (o.brake ? 3.4 : 1) + A.ki * L * L / (V0 * V0); this.ds.lerp(dc, Math.min(1, dt * 11)); const vt = o.boost ? A.fast : o.vt ? o.vt : o.brake ? A.slow : A.cruise - (A.cruise - A.turn) * ss(.2, .92, this.tq), tc = clamp(D + G9 * vh.y * .85 + (vt - V0) * 1.5, 0, o.boost ? A.ab : A.tm); this.T += (tc - this.T) * Math.min(1, dt * 5); this.thr = this.T;
    a1.copy(u).addScaledVector(vh, -u.dot(vh)).normalize(); this.g.set(0, 0, 0).addScaledVector(a1, L).addScaledVector(u, fan).addScaledVector(r, Yf).add(this.ds).addScaledVector(vh, -D).addScaledVector(f, this.T); this.n = this.g.dot(u) / G9; this.ld = a3.copy(this.g).addScaledVector(vh, -this.g.dot(vh)).length() / G9; this.g.y -= G9;
    // 각속도 명령: 경로가 도는 만큼 기수도 돌리고, 모자란 받음각을 채운다
    const V2 = A.kl * V0 * V0, ac = clamp((nL - fan) / V2, -.6, 1) * A.am, qp = (L + fan + this.ds.dot(u) - G9 * u.y) / V0; const wx = clamp(qp + (ac - al) * 12, -2.8, 3.8), wy = clamp(-(Yf + this.ds.dot(r) - G9 * r.y) / V0 - be * 7, -2.4, 2.4);
    this.w.x += (wx - this.w.x) * Math.min(1, dt * 18); this.w.y += (wy - this.w.y) * Math.min(1, dt * 14); this.w.z += (-pc - this.w.z) * Math.min(1, dt * 14); const wl = this.w.length(); if (wl > 1e-6) { dq.setFromAxisAngle(a2.copy(this.w).multiplyScalar(1 / wl), wl * dt); this.q.multiply(dq).normalize(); }
    this.wh = this.g.dot(h) / V0; this.wv = this.g.dot(kv) / V0; v.addScaledVector(this.g, dt); this.p.addScaledVector(v, dt);
  }
  run(sx, sy, o, dt) { const n = Math.max(1, Math.ceil(dt * 125)); for (let i = 0; i < n; i++) this.step(sx, sy, o, dt / n); this.axes(); this.V = this.v.length(); }
}
