/* 날씨 효과: 비와 눈은 카메라 둘레의 상자 안에서 끝없이 되풀이되는 줄기로 그리고, 번개는 구름에서 땅이나 높은 탑으로 떨어진다. 천둥은 거리만큼 늦게 들린다 */
import * as T from './three.min.js';
import { U, cur, bolt } from './env.js'; import { W, makeMat, hAt } from './world.js'; import { P as PP } from './post.js';
const v = (a = 0, b = 0, c = 0) => new T.Vector3(a, b, c), BX = [v(46, 34, 46), v(170, 110, 170)], off = [v(), v()], last = v(1e9), vel = v(), a = v(), b = v(), d = v(), s = v();
export const X = { m: null, n: 1800, view: 0, low: false, sfx: null, light: null, next: 4, tok: 0 }; const FALL = { rain: v(3.2, -11, 1.8), snow: v(1.7, -2.1, 1.1) };
const TALL = [[9957, 3048, 556], [-157, -1218, 480], [-4375, 2262, 262], [-5500, 1430, 336], [6190, 3420, 240]]; // 롯데월드타워, N서울타워, 63빌딩, 파크원, 트레이드타워
export function initWeather(scene, hooks) {
  Object.assign(X, hooks); const N = 5200, S = new Float32Array(N * 16), C = new Float32Array(N * 8), I = new Uint32Array(N * 6); let q = 9; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const k = [r(), r(), r(), r()]; for (let j = 0; j < 4; j++) { S.set(k, (i * 4 + j) * 4); C.set([j & 1 ? 1 : -1, j >> 1], (i * 4 + j) * 2); } I.set([0, 1, 2, 2, 1, 3].map(k => k + i * 4), i * 6); }
  const g = new T.BufferGeometry(); g.setAttribute('aS', new T.BufferAttribute(S, 4)); g.setAttribute('aC', new T.BufferAttribute(C, 2)); g.setIndex(new T.BufferAttribute(I, 1));
  X.u = { uB0: { value: BX[0] }, uB1: { value: BX[1] }, uO0: { value: off[0] }, uO1: { value: off[1] }, uRV: { value: v() }, uSn: { value: 0 }, uNr: { value: 1.6 }, uRs: { value: new T.Vector2(800, 400) } };
  X.m = new T.Mesh(g, makeMat({ tr: true, dw: false, side: T.DoubleSide, u: X.u, vs: `in vec4 aS;in vec2 aC;uniform vec3 uB0,uB1,uO0,uO1,uRV;uniform float uSn,uNr;uniform vec2 uRs;out vec2 q;out float vK;out vec3 vP;
void main(){bool fr=aS.w>.58;vec3 B=fr?uB1:uB0;vec3 p=mod(aS.xyz*B-(fr?uO1:uO0),B)-.5*B;float r=fract(aS.w*37.7);
  if(uSn>.5)p.xz+=vec2(sin(uTime*(.9+r)+aS.x*40.),cos(uTime*(.8+r)+aS.y*40.))*.5;
  float l=length(uRV),ex=min(uSn>.5?.010:.021,(uSn>.5?2.6:5.5)/max(l,1.));vec3 A=uCam+p,E=A-uRV*ex*(.6+.8*r);
  vec4 ca=projectionMatrix*viewMatrix*vec4(A,1.),ce=projectionMatrix*viewMatrix*vec4(E,1.);float dist=length(p);vec3 e=abs(p)/B;
  if(ca.w<.4||ce.w<.4){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 pa=ca.xy/ca.w*uRs,pe=ce.xy/ce.w*uRs;vec2 t=pa-pe;float L=length(t);t=L>.5?t/L:vec2(0.,1.);vec2 n=vec2(-t.y,t.x);
  float sz=(uSn>.5?.022+.024*r:.0095)*(fr?1.7:1.),w=sz*projectionMatrix[1][1]*uRs.y/ca.w,w1=max(w,uSn>.5?1.15:.8);if(uSn>.5&&L<w1*2.){vec2 c=(pa+pe)*.5;pa=c+t*w1;pe=c-t*w1;}
  vec4 o=aC.y>.5?ca:ce;o.xy=((aC.y>.5?pa:pe)+n*aC.x*w1)/uRs*o.w;gl_Position=o;q=vec2(aC.x,aC.y*2.-1.);vP=A;
  vK=min(1.,w/w1*1.6)*smoothstep(uNr,uNr*1.7,dist)*(1.-smoothstep(.36,.5,max(e.x,max(e.y,e.z))))*(uSn>.5?.88:.46);}`,
    fs: `in vec2 q;in float vK;in vec3 vP;uniform float uSn;void main(){float m=uSn>.5?smoothstep(1.,.35,length(q)):(1.-q.x*q.x)*smoothstep(1.,.55,abs(q.y));float al=m*vK;if(al<.004)discard;
  vec3 c=uSn>.5?uAmbU*1.75+uSunCol*.30+uHor*.25:uAmbU*1.05+uHor*.62+uSunCol*.2;if(uNight>.4)c+=cityL(vP)*exp(-max(vP.y-20.,0.)*.012)*.55;c+=plights(vP,vec3(0.,1.,0.))*.6;O=vec4(c,al);}` }));
  X.m.frustumCulled = false; X.m.visible = false; X.m.renderOrder = 70; scene.add(X.m);
  const bg = new T.BufferGeometry(); X.bp = new Float32Array(260 * 12); X.ba = new Float32Array(260 * 8); const bi = []; for (let i = 0; i < 260; i++) bi.push(...[0, 1, 2, 2, 1, 3].map(k => k + i * 4)); bg.setAttribute('position', new T.BufferAttribute(X.bp, 3)); bg.setAttribute('aA', new T.BufferAttribute(X.ba, 2)); bg.setIndex(bi);
  X.bu = { uK: { value: 0 } }; X.b = new T.Mesh(bg, makeMat({ tr: true, dw: false, side: T.DoubleSide, bl: T.AdditiveBlending, u: X.bu, vs: 'in vec2 aA;out vec2 k;out vec3 vP;void main(){k=aA;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fs: `in vec2 k;in vec3 vP;uniform float uK;void main(){float e=max(0.,1.-abs(k.x));float f=exp(-fogOD(uCam,vP)*.5);O=vec4((vec3(26.,29.,44.)*pow(e,7.)+vec3(2.2,2.6,5.)*e*e)*uK*k.y*f,1.);}` })); X.b.frustumCulled = false; X.b.visible = false; X.b.renderOrder = 58; scene.add(X.b);
}
function strike(cam) { // 구름 밑 1.3 km에서 표적까지 꺾이며 내려온다
  cam.getWorldDirection(d); d.y = 0; d.normalize(); let to = null; if (Math.random() < .4) { const c = TALL.filter(q => { a.set(q[0], 0, q[1]).sub(cam.position); a.y = 0; const l = a.length(); return l > 700 && l < 6500 && a.dot(d) / l > .5; }); if (c.length) { const q = c[Math.random() * c.length | 0]; to = v(q[0], q[2], q[1]); } }
  if (!to) { const t = (Math.random() - .5) * 1.7, l = 1500 + Math.random() * 3600; to = v(cam.position.x + (d.x * Math.cos(t) - d.z * Math.sin(t)) * l, 0, cam.position.z + (d.x * Math.sin(t) + d.z * Math.cos(t)) * l); to.y = hAt(to.x, to.z) + 12; }
  const dist = to.distanceTo(cam.position); let n = 0; const seg = (p, q, w, k) => { if (n >= 260) return; a.copy(q).sub(p); b.copy(p).sub(cam.position).cross(a).normalize().multiplyScalar(w); const o = n * 12; [[p, -1], [p, 1], [q, -1], [q, 1]].forEach(([e, z], i) => { X.bp[o + i * 3] = e.x + b.x * z; X.bp[o + i * 3 + 1] = e.y + b.y * z; X.bp[o + i * 3 + 2] = e.z + b.z * z; X.ba[n * 8 + i * 2] = z; X.ba[n * 8 + i * 2 + 1] = k; }); n++; };
  const run = (p, q, w, k, dep) => { const N = Math.max(4, Math.round(p.distanceTo(q) / 46)), J = p.distanceTo(q) * .05; let o = p.clone(), jx = 0, jz = 0; for (let i = 1; i <= N; i++) { const f = i / N; jx += (Math.random() - .5) * J; jz += (Math.random() - .5) * J; const e = p.clone().lerp(q, f); const h = Math.sin(f * Math.PI); e.x += jx * h * 1.6; e.z += jz * h * 1.6; e.y += (Math.random() - .5) * 16 * h; seg(o, e, w * (1 - f * .35), k); if (dep && f > .12 && f < .85 && Math.random() < .26) run(e, e.clone().add(v((Math.random() - .5) * 560, -160 - Math.random() * 330, (Math.random() - .5) * 560)), w * .45, k * .4, dep - 1); o = e; } };
  X.bp.fill(0); const w = Math.max(5, dist * .0042); run(v(to.x + (Math.random() - .5) * 700, 1400, to.z + (Math.random() - .5) * 700), to, w, 1, 2); X.b.geometry.attributes.position.needsUpdate = X.b.geometry.attributes.aA.needsUpdate = true; X.b.visible = true; X.t = 0; X.k = Math.min(1, 2600 / (dist + 900)); X.light?.(to.clone().setY(to.y + 40), 420, [7, 8, 12], .3); const me = X.tok; setTimeout(() => me === X.tok && X.sfx?.(dist < 2100 ? 'thun0' : 'thun1', { v: Math.min(1.25, 2600 / (dist + 700)) }), Math.min(9000, dist / 343 * 1000)); }
export function reset() { X.tok++; X.t = 9; X.next = 3 + Math.random() * 3; last.set(1e9, 0, 0); if (X.b) X.b.visible = false; bolt(0); }
export function update(dt, cam, res) {
  const w = cur.W, on = !!w.rate; X.m.visible = on; PP.u.dr.value = cur.wx === 'rain' && !X.view ? 1 : 0; if (!on) { if (cur.bolt) bolt(0); return; } const F = FALL[cur.wx], u = X.u; s.copy(cam.position).sub(last); last.copy(cam.position); const l = s.length(); if (l > 60 || dt <= 0) s.set(0, 0, 0); if (dt > 0) { a.copy(s).multiplyScalar(1 / Math.max(dt, .004)); vel.lerp(a, l > 60 ? 1 : .5); }
  for (let i = 0; i < 2; i++) { const o = off[i], B = BX[i]; o.add(s).addScaledVector(F, -dt); for (const k of ['x', 'y', 'z']) o[k] -= Math.floor(o[k] / B[k]) * B[k]; } u.uRV.value.copy(F).sub(vel); u.uSn.value = cur.wx === 'snow' ? 1 : 0; u.uNr.value = X.view ? 9 : cur.wx === 'snow' ? 3.4 : 1.6; u.uRs.value.set(res[0], res[1]); X.m.geometry.setDrawRange(0, X.n * 6);
  if (cur.wx === 'rain') { X.next -= dt; if (X.next < 0) { X.next = 6 + Math.random() * 9; strike(cam); } if (X.t < .6) { X.t += dt; const t = X.t, soft = X.low, k = soft ? Math.max(0, 1 - t * 2.4) * .4 : t < .07 ? 1 : t < .12 ? .25 : Math.max(0, .85 - (t - .12) * 2.6); X.bu.uK.value = k; bolt(k * .8 * X.k); if (k <= 0) { X.b.visible = false; bolt(0); X.t = 9; } } }
}
