/* 입자·예광탄·파편. 모든 입자는 중력, 항력(∝v²), 부력으로 움직이고 물에 닿으면 물결과 물보라를 만든다 */
import * as T from './three.min.js';
import { W, LAYER, makeMat, hAt, isWater, hitBuilding } from './world.js';
import { U } from './env.js';
import { splat, WATER_Y } from './water.js';
export const K = { FIRE: 0, SMOKE: 1, GLOW: 2, STREAK: 3, SPRAY: 4, RING: 5, MUZZLE: 6, ORB: 7, FLAK: 8 };
const N = 2400, V3 = T.Vector3; let mesh, A, B, C, D, geo; const ps = []; const free = [];
export const F = { q: 1, count: 0 };
class P { constructor() { this.on = false; this.p = new V3(); this.v = new V3(); } }
export function initFx(scene) {
  geo = new T.InstancedBufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = n => { const a = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(T.DynamicDrawUsage); geo.setAttribute(n, a); return a; }; A = mk('iA'); B = mk('iB'); C = mk('iC'); D = mk('iD');
  const m = makeMat({
    tr: true, dw: false, bl: T.CustomBlending, side: T.DoubleSide,
    vs: `in vec4 iA,iB,iC,iD;out vec2 q;out vec4 c;flat out vec3 k;out vec3 vP;out vec3 vR,vU2;
void main(){q=position.xy;c=iB;k=iC.xyw;vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vec3 p=iA.xyz;float s=iA.w;
  if(iC.x>2.5&&iC.x<3.5){vec3 d=iD.xyz;vec3 v=normalize(p-uCam);vec3 side=normalize(cross(d,v)+1e-5);float l=length(uCam-p);float w=max(s,l*.0011);p+=side*q.x*w+d*(q.y*.5-.5);}
  else{float a=iC.z,cs=cos(a),sn=sin(a);vec2 r=mat2(cs,sn,-sn,cs)*q;p+=(R*r.x+Up*r.y)*s;}
  vP=p;vR=R;vU2=Up;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);if(iB.a<=0.&&iC.x>98.)gl_Position=vec4(2,2,2,1);}`,
    fs: `in vec2 q;in vec4 c;flat in vec3 k;in vec3 vP;in vec3 vR,vU2;
void main(){float r=length(q),t=k.z,s=k.y*63.;int y=int(k.x+.5);vec3 col=vec3(0);float a=0.;
  if(y==3){float w=max(0.,1.-abs(q.x));/* 가장자리 표본은 1을 넘는다. 음수를 pow에 넣으면 흰 점이 찍힌다 */float e=w*w*smoothstep(-1.,-.2,q.y);col=c.rgb*(e+pow(w,8.)*1.6*step(-.6,q.y))*c.a;O=vec4(col,0.);return;}
  if(r>1.)discard;
  if(y==0){float n=fbm(q*1.9+s+vec2(0,-t*1.4))*1.25+vn(q*7.+s)*.22;float e=(1.-r*r)*1.5-t*1.35;float d=smoothstep(.15,.75,n*.95+e-.62);float h=clamp(n*1.25+(1.-t)*.95-r*.75-.25,0.,1.4);
    vec3 f=mix(vec3(.05,.028,.02),mix(vec3(2.4,.40,.05),vec3(6.2,3.2,.95),smoothstep(.55,1.15,h)),smoothstep(.22,.62,h));a=d*c.a*smoothstep(1.,.8,t)*smoothstep(3.,26.,distance(uCam,vP));col=f*c.rgb*a*(uNight>.5?.55:1.);a*=mix(.55,1.,t);}
  else if(y==1||y==8){float n=fbm(q*1.6+s+t*.35);float d=smoothstep(.12,.72,n+(1.-r*r)*.85-.42-t*.22)*c.a;vec3 N3=vec3(q.x,q.y,sqrt(max(0.,1.-r*r)));vec3 Nw=normalize(vR*N3.x+vU2*N3.y+normalize(uCam-vP)*N3.z+(n-.5)*1.2);float l=max(dot(Nw,uSunDir)*.6+.4,0.);
    vec3 lit=uSunCol*l*.42+mix(uAmbD,uAmbU,.6)+plights(vP,Nw)*.9;float bs=pow(max(dot(normalize(vP-uCam),uSunDir),0.),6.);lit+=uSunCol*bs*(1.-d)*.8;float nr=smoothstep(1.,7.,distance(uCam,vP));d*=nr;col=aerial(c.rgb*lit,vP)*d;a=d;if(y==8){float fl=smoothstep(.12,0.,t);col+=vec3(9.,4.6,1.4)*fl*(1.-r)*1.2*smoothstep(3.,30.,distance(uCam,vP));d*=smoothstep(1.5,9.,distance(uCam,vP));col*=smoothstep(1.5,9.,distance(uCam,vP));a=d;}}
  else if(y==2){float g=max(0.,1.-r*r);g=g*g/(1.+r*r*16.)*1.15;col=c.rgb*g*c.a*smoothstep(3.,34.,distance(uCam,vP));}
  else if(y==4){ // 물보라: 잔 물방울 덩어리. 가장자리는 옅고 해를 등지면 밝게 빛난다
    float n=vn(q*2.6+s)*.5+vn(q*8.+s*1.7)*.3+vn(q*21.+s*2.3)*.35;float d=smoothstep(.42,1.05,n+(1.-r*r)*.55-t*.30)*c.a;d*=(1.-r)*1.5;d=min(d,.72)*smoothstep(1.,6.,distance(uCam,vP));float fw2=pow(max(dot(normalize(vP-uCam),uSunDir),0.),5.);vec3 lit=uSunCol*(.10+.6*fw2)+uAmbU*.62+plights(vP,vec3(0,1,0));col=aerial(c.rgb*lit,vP)*d;a=d;}
  else if(y==5){float w=.07+.10*t;float e=exp(-pow((r-.86)/w,2.));col=c.rgb*e*c.a*(1.-t)*(1.-t)*smoothstep(8.,60.,distance(uCam,vP))*(uNight>.5?.5:1.);}
  else if(y==6){float an=atan(q.y,q.x);float st=pow(abs(cos(an*2.5+s)),3.);float e=exp(-r*r*(7.-4.5*st))*(1.-r);col=c.rgb*e*c.a;}
  else if(y==7){float cr=exp(-r*r*26.),h=exp(-r*r*4.5)-.011;col=c.rgb*h*1.1+vec3(1.,.92,.85)*cr*9.;col*=c.a;}
  O=vec4(col,a);}` });
  m.blendSrc = T.OneFactor; m.blendDst = T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor;
  mesh = new T.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 100; mesh.layers.enable(LAYER.REFLECT); scene.add(mesh); for (let i = 0; i < N; i++) { ps.push(new P()); }
  initDebris(scene);
}
let head = 0;
export function spawn(kind, x, y, z, vx, vy, vz, o) { // o:{s,s1,l,r,g,b,a,drag,grav,buoy,rot,vr,len,hit}
  let p; for (let i = 0; i < 40; i++) { head = (head + 1) % N; if (!ps[head].on) break; } p = ps[head]; p.on = true; p.nb = 1; p.k = kind; p.p.set(x, y, z); p.v.set(vx, vy, vz); p.t = 0; p.l = o.l || 1; p.s = o.s || 1; p.s1 = o.s1 ?? p.s; p.r = o.r ?? 1; p.g = o.g ?? 1; p.b = o.b ?? 1; p.a = o.a ?? 1; p.drag = o.drag || 0; p.gr = o.grav || 0; p.rot = o.rot ?? Math.random() * 6.28; p.vr = o.vr || 0; p.sd = Math.random(); p.len = o.len || .03; p.hit = o.hit || 0; p.fi = o.fi || 0; p.pw = o.pw || .5; return p;
}
const R = (a = 1) => (Math.random() * 2 - 1) * a;
export function updateFx(dt, bullets) {
  let n = 0; const a = A.array, b = B.array, c = C.array, d = D.array;
  const put = (k, x, y, z, s, r, g, bb, al, sd, rot, t, dx, dy, dz) => { if (n >= N) return; const i = n++ * 4; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; b[i] = r; b[i + 1] = g; b[i + 2] = bb; b[i + 3] = al; c[i] = k; c[i + 1] = sd; c[i + 2] = rot; c[i + 3] = t; d[i] = dx; d[i + 1] = dy; d[i + 2] = dz; };
  const live = []; for (let i = 0; i < N; i++) { const p = ps[i]; if (!p.on) continue; if (p.nb) { p.nb = 0; live.push(p); continue; } p.t += dt; if (p.t >= p.l) { p.on = false; continue; }
    const v = p.v, sp = v.length(), q = p.drag ? 1 / (1 + p.drag * sp * dt) : 1; v.multiplyScalar(q); v.y -= p.gr * dt; p.p.addScaledVector(v, dt); p.rot += p.vr * dt;
    if (p.hit) { const wy = isWater(p.p.x, p.p.z) ? WATER_Y : -99, gy = wy > 0 ? wy : hAt(p.p.x, p.p.z); if (p.p.y < gy) { if (wy > 0) { splat(p.p.x, p.p.z, .9, -90); p.on = false; if (Math.random() < .4) spawn(K.SPRAY, p.p.x, gy + .2, p.p.z, 0, 3, 0, { s: .5, s1: 1.4, l: .5, a: .5, grav: 9.8 }); continue; } p.p.y = gy; v.y *= -.38; v.x *= .6; v.z *= .6; } }
    live.push(p); }
  live.sort((x, y) => (x.k === 1 || x.k === 8 ? 0 : 1) - (y.k === 1 || y.k === 8 ? 0 : 1));
  for (const p of live) { const t = p.t / p.l, s = p.s + (p.s1 - p.s) * Math.pow(t, p.pw), f = p.fi && p.t < p.fi ? p.t / p.fi : 1, al = p.a * f * (p.k === 1 || p.k === 4 || p.k === 8 ? Math.min(1, (1 - t) * 1.6) : p.k === 3 || p.k === 2 ? 1 - t * t : 1); put(p.k, p.p.x, p.p.y, p.p.z, s, p.r, p.g, p.b, al, p.sd, p.rot, t, p.v.x * p.len, p.v.y * p.len, p.v.z * p.len); }
  if (bullets) bullets(put); F.count = n; geo.instanceCount = n; A.needsUpdate = B.needsUpdate = C.needsUpdate = D.needsUpdate = true;
  updateDebris(dt); lights(dt);
}
/* ---- 순간 조명 ---- */
const Ls = []; export function light(p, r, c, l) { Ls.push({ x: p.x, y: p.y, z: p.z, r, c, l, t: 0 }); }
function lights(dt) { for (const q of Ls) q.t += dt; for (let i = Ls.length - 1; i >= 0; i--) if (Ls[i].t > Ls[i].l) Ls.splice(i, 1); const cam = U.uCam.value; Ls.sort((a, b) => (Math.hypot(a.x - cam.x, a.z - cam.z) / a.r) - (Math.hypot(b.x - cam.x, b.z - cam.z) / b.r)); for (let i = 0; i < 4; i++) { const q = Ls[i]; if (q) { const f = Math.pow(1 - q.t / q.l, 1.5); U.uPL.value[i].set(q.x, q.y, q.z, q.r); U.uPC.value[i].set(q.c[0] * f, q.c[1] * f, q.c[2] * f); } else { U.uPL.value[i].set(0, -1e5, 0, 1); U.uPC.value[i].set(0, 0, 0); } } }
/* ---- 복합 효과 ---- */
export function explode(p, s = 1, v = null, o = {}) {
  if (F.rec) F.rec('x', p, s, v, o);
  const vx = v ? v.x : 0, vy = v ? v.y : 0, vz = v ? v.z : 0, q = F.q;
  spawn(K.GLOW, p.x, p.y, p.z, vx * .5, vy * .5, vz * .5, { s: 9 * s, s1: 14 * s, l: .20, r: 16, g: 9, b: 4 }); spawn(K.RING, p.x, p.y, p.z, vx * .3, 0, vz * .3, { s: 2 * s, s1: 17 * s, l: .36, r: 1.5, g: 1.0, b: .7, a: 1, pw: .6 });
  for (let i = 0; i < 9 * q; i++) { const a = R(), b = R(), c = R(), k = 13 * s; spawn(K.FIRE, p.x + a * s, p.y + b * s, p.z + c * s, vx * .6 + a * k, vy * .5 + b * k + 3 * s, vz * .6 + c * k, { s: (1.4 + Math.random()) * s, s1: (3.6 + Math.random() * 2.4) * s, l: .45 + Math.random() * .45, drag: .10 / s, vr: R(1.4), grav: -5 }); }
  for (let i = 0; i < 6 * q; i++) spawn(K.SMOKE, p.x + R(1.5 * s), p.y + R(1.5 * s), p.z + R(1.5 * s), vx * .35 + R(7 * s), vy * .3 + 3 * s + R(5 * s), vz * .35 + R(7 * s), { s: 1.6 * s, s1: (6.5 + Math.random() * 4) * s, l: 1.7 + Math.random() * 1.5, r: .10, g: .095, b: .09, a: .85, drag: .06 / s, grav: -2.2, vr: R(.5), fi: .15 });
  for (let i = 0; i < 16 * q; i++) { const u = Math.random() * 6.283, w = R(), h = Math.sqrt(1 - w * w), k = (26 + Math.random() * 46) * Math.sqrt(s); spawn(K.STREAK, p.x, p.y, p.z, vx * .7 + Math.cos(u) * h * k, vy * .6 + w * k + 8, vz * .7 + Math.sin(u) * h * k, { s: .09 * s, l: .5 + Math.random() * .8, r: 10, g: 4.6, b: 1.3, drag: .012, grav: 9.81, len: .035, hit: 1 }); }
  light(p, 60 * s + 25, [9 * s, 5 * s, 2.2 * s], .38); if (o.debris !== 0) for (let i = 0; i < (o.debris || 7) * q; i++) debris(p, v, s);
}
export function splash(x, z, s = 1, v = null) { if (F.rec) F.rec('s', { clone: () => ({ x, y: WATER_Y, z }) }, s, v, null); // 물기둥(워싱턴 제트) + 왕관 모양 물막. 초속 v0로 솟아 t=2v0/g 뒤에 떨어진다
  const y = WATER_Y, q = F.q; splat(x, z, 1.4 * Math.sqrt(s) + .5, -900 * Math.sqrt(s)); const n = 9 + 9 * s, vx = v ? v.x * .10 : 0, vz = v ? v.z * .10 : 0;
  for (let i = 0; i < n * q; i++) { const u = Math.random() * 6.283, k = (1.5 + Math.random() * 9.5) * Math.sqrt(s), r = (1.0 + Math.random() * 3.2 * (1 - k / (13 * Math.sqrt(s)))) * Math.sqrt(s); spawn(K.SPRAY, x + Math.cos(u) * .3 * s, y, z + Math.sin(u) * .3 * s, Math.cos(u) * r + vx, k, Math.sin(u) * r + vz, { s: .22 * s + .10, s1: 1.25 * s + .35, l: 2 * k / 9.81 * .95, a: .55, grav: 9.81, drag: .006, vr: R(1) }); }
  for (let i = 0; i < 5 * q * s; i++) { const u = Math.random() * 6.283, k = 7 + Math.random() * 9; spawn(K.STREAK, x, y, z, Math.cos(u) * 4 * s + vx, k * Math.sqrt(s), Math.sin(u) * 4 * s + vz, { s: .035, l: .9, r: U.uAmbU.value.x * 1.6 + U.uSunCol.value.x * .25, g: U.uAmbU.value.y * 1.6 + U.uSunCol.value.y * .25, b: U.uAmbU.value.z * 1.6 + U.uSunCol.value.z * .25, grav: 9.81, drag: .01, len: .045 }); }
}
export function hitSpark(p, v, n = 5) { for (let i = 0; i < n * F.q; i++) spawn(K.STREAK, p.x, p.y, p.z, v.x * .7 + R(22), v.y * .6 + R(20) + 4, v.z * .7 + R(22), { s: .05, l: .18 + Math.random() * .25, r: 12, g: 7, b: 2.4, grav: 9.81, drag: .02, len: .03 }); spawn(K.GLOW, p.x, p.y, p.z, v.x, v.y, v.z, { s: 1.1, s1: .4, l: .08, r: 9, g: 5, b: 2 }); }
export function flakBurst(p) { if (F.rec) F.rec('f', p, 1, null); spawn(K.FLAK, p.x, p.y, p.z, 0, .6, 0, { s: 1.5, s1: 7.5, l: 2.4, r: .055, g: .05, b: .05, a: .92, pw: .28, vr: R(.2) }); spawn(K.GLOW, p.x, p.y, p.z, 0, 0, 0, { s: 6, s1: 8, l: .10, r: 6.5, g: 3, b: 1 }); for (let i = 0; i < 6 * F.q; i++) { const u = Math.random() * 6.283, w = R(), h = Math.sqrt(1 - w * w), k = 45 + Math.random() * 45; spawn(K.STREAK, p.x, p.y, p.z, Math.cos(u) * h * k, w * k, Math.sin(u) * h * k, { s: .06, l: .22, r: 9, g: 4.2, b: 1.4, drag: .02, len: .03 }); } light(p, 45, [5, 2.6, 1], .16); }
/* ---- 파편: 회전하는 강체 조각 ---- */
let dm, dgeo; const DN = 90, ds = []; let di = 0; const m4 = new T.Matrix4(), sc = new V3(), eu = new T.Euler(), qu = new T.Quaternion();
function initDebris(scene) { dgeo = new T.BoxGeometry(1, .18, .6); const n = dgeo.attributes.position.count, nn = dgeo.attributes.normal, N8 = new Int8Array(n * 4), c = new Uint8Array(n * 4), m = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { N8[i * 4] = nn.getX(i) * 127; N8[i * 4 + 1] = nn.getY(i) * 127; N8[i * 4 + 2] = nn.getZ(i) * 127; c.set([70, 68, 70, 255], i * 4); m.set([130, 150, 0, 0], i * 4); } dgeo.setAttribute('aN', new T.BufferAttribute(N8, 4, true)); dgeo.setAttribute('aCol', new T.BufferAttribute(c, 4, true)); dgeo.setAttribute('aM', new T.BufferAttribute(m, 4, true)); dgeo.deleteAttribute('normal'); dgeo.deleteAttribute('uv'); dm = new T.InstancedMesh(dgeo, W.mats.solid, DN); dm.frustumCulled = false; dm.count = DN; dm.layers.enable(LAYER.SHADOW); for (let i = 0; i < DN; i++) { ds.push({ on: false, p: new V3(), v: new V3(), r: new V3(), w: new V3(), s: 1 }); m4.makeScale(0, 0, 0); dm.setMatrixAt(i, m4); } scene.add(dm); }
export function debris(p, v, s) { const d = ds[di = (di + 1) % DN]; d.on = true; d.t = 0; d.p.copy(p); d.v.set(R(16) + (v ? v.x * .8 : 0), R(12) + 8 + (v ? v.y * .7 : 0), R(16) + (v ? v.z * .8 : 0)); d.r.set(R(3), R(3), R(3)); d.w.set(R(14), R(14), R(14)); d.s = (.22 + Math.random() * .5) * Math.sqrt(s); d.b = 0; }
function updateDebris(dt) { for (let i = 0; i < DN; i++) { const d = ds[i]; if (!d.on) continue; d.t += dt; const sp = d.v.length(); d.v.multiplyScalar(1 / (1 + .012 * sp * dt)); d.v.y -= 9.81 * dt; d.p.addScaledVector(d.v, dt); d.r.addScaledVector(d.w, dt); const w = isWater(d.p.x, d.p.z), g = w ? WATER_Y : hAt(d.p.x, d.p.z); if (d.p.y < g) { if (w) { splash(d.p.x, d.p.z, .35 * d.s + .15, d.v); d.on = false; } else { d.p.y = g; d.v.y *= -.32; d.v.x *= .55; d.v.z *= .55; d.w.multiplyScalar(.5); if (++d.b > 3) d.v.set(0, 0, 0), d.w.set(0, 0, 0); } } if (d.t > 5) d.on = false; if (d.on) { if (d.t < 1.1 && Math.random() < .25) spawn(K.SMOKE, d.p.x, d.p.y, d.p.z, 0, 1, 0, { s: .3, s1: 1.5, l: .8, r: .12, g: .11, b: .10, a: .45, grav: -1 }); qu.setFromEuler(eu.set(d.r.x, d.r.y, d.r.z)); m4.compose(d.p, qu, sc.setScalar(d.s)); } else m4.makeScale(0, 0, 0); dm.setMatrixAt(i, m4); } dm.instanceMatrix.needsUpdate = true; }
export function clearFx() { ps.forEach(p => p.on = false); ds.forEach((d, i) => { d.on = false; m4.makeScale(0, 0, 0); dm.setMatrixAt(i, m4); }); Ls.length = 0; }
