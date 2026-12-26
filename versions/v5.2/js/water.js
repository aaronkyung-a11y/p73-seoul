/* 한강.
   1) 파랑: 주기 격자 위의 파수마다 ω² = g·k + (σ/ρ)·k³ 로 위상을 돌리고, 경사 분산(Cox–Munk)에 맞춰 진폭을 정한다.
   2) 물결 반응: 2차원 파동방정식을 GPU로 적분한다. 하강풍·피탄·파편이 압력으로 들어간다.
   3) 빛: 프레넬, 평면 반사, 미해상 경사 분산을 쓴 햇빛 윤슬. */
import * as T from './three.min.js';
import { W, LAYER, makeMat, hAt, maskAt } from './world.js';
import { U, cur } from './env.js';
import { COMMON } from './glsl.js';
import { Build, PAT } from './solid.js';
const G9 = 9.81, ST = 7.4e-5, NWV = 28;
export const WATER_Y = 3;
export const S = { on: true, refl: true, N: 256, simL: 144, splats: [], lvl: 0 };
const fsq = new T.Mesh(new T.PlaneGeometry(2, 2)); fsq.frustumCulled = false; const fsS = new T.Scene(); fsS.add(fsq); const fsC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export function pass(r, m, rt) { fsq.material = m; const o = r.getRenderTarget(); r.setRenderTarget(rt); r.render(fsS, fsC); r.setRenderTarget(o); }
const VQ = 'out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const raw = (u, fs, d) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, defines: d || {}, vertexShader: VQ, fragmentShader: 'precision highp float;in vec2 vUv;out vec4 O;\n' + fs, depthTest: false, depthWrite: false });
// 바람: 서북서 4 m/s, 한강처럼 취송 거리가 짧은 파랑. 칸마다 경사 분산(mss)을 지정한다
// sp: 방향 퍼짐(작은 파일수록 사방으로 퍼진다)
const CAS = [{ L: 47, n0: 2, n1: 12, mss: .0044, sp: 1.15, N: 256 }, { L: 10.7, n0: 2, n1: 12, mss: .0072, sp: 1.9, N: 256 }, { L: 2.57, n0: 2, n1: 12, mss: .0088, sp: 2.6, N: 256 }, { L: .73, n0: 2, n1: 9, mss: .0060, sp: 3.4, N: 128 }];
const WIND = Math.atan2(.45, .9);
let rng = 1234567; const rnd = () => (rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296;
for (const c of CAS) {
  c.w = []; let s = 0; const used = new Set(); while (c.w.length < NWV) { const n = c.n0 * Math.pow(c.n1 / c.n0, rnd()), a = WIND + (rnd() + rnd() + rnd() - 1.5) * c.sp, i = Math.round(Math.cos(a) * n), j = Math.round(Math.sin(a) * n); if ((!i && !j) || used.has(i * 99 + j)) { if (used.size > 200) used.clear(); used.add(rnd()); continue; } used.add(i * 99 + j); const kx = i * 2 * Math.PI / c.L, kz = j * 2 * Math.PI / c.L, k = Math.hypot(kx, kz), sp = (.35 + .65 * Math.max(0, Math.cos(Math.atan2(j, i) - WIND))) * Math.pow(k * c.L / 12, -.25); c.w.push({ kx, kz, k, a: sp / k, o: Math.sqrt(G9 * k + ST * k * k * k), p: rnd() * 6.283 }); s += sp * sp / 2; }
  const f = Math.sqrt(c.mss / s); c.w.forEach(w => w.a *= f); c.u = { uW: { value: c.w.map(() => new T.Vector4()) }, uL: { value: c.L }, uA: { value: 1 } };
}
const hf = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
export const uW = { uC0: { value: null }, uC1: { value: null }, uC2: { value: null }, uC3: { value: null }, uWv: { value: 1 }, uSim: { value: null }, uSimO: { value: new T.Vector4() }, uRef: { value: null }, uRefM: { value: new T.Matrix4() }, uFov: { value: new T.Vector2(1, 1) }, uFwd: { value: new T.Vector3() }, uRefOn: { value: 0 }, uMaskW: { value: null }, uFlow: { value: new T.Vector2() }, uBt: { value: [0, 1, 2].map(() => new T.Vector4(1e6, 1e6, 1, 0)) } };
export function waterMat() {
  return W.mats.water = makeMat({
    u: uW,
    vs: `out vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fs: `in vec3 vP;uniform sampler2D uC0,uC1,uC2,uC3,uSim,uRef,uMaskW;uniform float uWv;uniform vec4 uSimO;uniform mat4 uRefM;uniform vec2 uFov,uFlow;uniform vec3 uFwd;uniform float uRefOn;uniform vec4 uBt[3];
void main(){
  vec2 q=vP.xz;vec3 E=uCam-vP;float dist=length(E);vec3 V=E/dist;V.y=max(V.y,.004);
  // 바람 얼룩: 넓은 공간에서 파랑 세기가 달라진다
  float gust=.50+.95*smoothstep(.28,.78,vn(q*.0052+uTime*.010)*.62+vn(q*.021-uTime*.018)*.38);
  vec2 f=q-uFlow;mat2 R=mat2(.8,.6,-.6,.8);
  mat2 R2=mat2(.28,-.96,.96,.28);
  vec4 a=texture(uC0,f/47.),b=texture(uC1,R*f/10.7),c=texture(uC2,R2*f/2.57),e=texture(uC0,R*f/139.+.37),k3=texture(uC3,R*R2*f/.73);
  vec2 s=a.xy+transpose(R)*b.xy+transpose(R2)*c.xy+transpose(R)*e.xy*.55+transpose(R*R2)*k3.xy;
  float var=max(a.z-dot(a.xy,a.xy),0.)+max(b.z-dot(b.xy,b.xy),0.)+max(c.z-dot(c.xy,c.xy),0.)+.3*max(e.z-dot(e.xy,e.xy),0.)+max(k3.z-dot(k3.xy,k3.xy),0.);
  gust*=uWv;s*=gust;var*=gust*gust;
  float foam=0.;
  vec2 sq=(q-uSimO.xy)/uSimO.z+.5;vec2 ed=abs(sq-.5);
  if(max(ed.x,ed.y)<.49){float t=1./uSimO.w,k=smoothstep(.49,.40,max(ed.x,ed.y));float h0=texture(uSim,sq-vec2(t,0)).x,h1=texture(uSim,sq+vec2(t,0)).x,h2=texture(uSim,sq-vec2(0,t)).x,h3=texture(uSim,sq+vec2(0,t)).x;vec4 sc=texture(uSim,sq);vec2 rs=vec2(h1-h0,h3-h2)*uSimO.w/uSimO.z*.5;s+=rs*k;foam+=sc.z*k;var+=min(dot(rs,rs)*.12,.02)*k;}
  // 배 뒤의 켈빈 항적: 쐐기 반각 19.47°, 가로파 파수 g/v², 첨단파는 35.3°로 1.5배 파수
  for(int i=0;i<3;i++){vec2 r=q-uBt[i].xy;float v=length(uBt[i].zw);vec2 u=uBt[i].zw/v;float a2=-dot(r,u)-15.,b2=dot(r,vec2(-u.y,u.x));
    if(a2>-6.&&a2<420.&&abs(b2)<a2*.42+9.){float k0=9.81/(v*v),wd=a2*.3535+3.5,e=abs(b2)/wd,dc=1./sqrt(1.+a2*.045);
      float tr=.075*dc*smoothstep(1.,.7,e)*smoothstep(-4.,14.,a2);s+=-u*tr*cos(k0*a2);
      float cu=.21*dc*exp(-pow((e-.93)/.15,2.))*smoothstep(0.,10.,a2);vec2 dir=normalize(u*-.816+vec2(-u.y,u.x)*sign(b2)*.577);s+=dir*cu*cos(1.5*k0*(a2*.816+abs(b2)*.577));
      foam+=exp(-pow(b2/(2.4+a2*.020),2.))*exp(-max(a2,0.)/95.)*smoothstep(-6.,2.,a2)*(.55+.45*vn(q*1.1))*.9+exp(-pow((e-1.)/.06,2.))*exp(-a2/38.)*step(0.,a2)*.5;}}
  if(uWet>.5){var+=.0035;if(dist<330.){float k=1.-smoothstep(110.,330.,dist);for(int l=0;l<2;l++){vec2 g=q*(l==0?.52:.95)+float(l)*11.3,i=floor(g);float r=h21(i+float(l)*7.),T=uTime*1.35+r*9.,t=fract(T);vec2 d=fract(g)-.5-(h22(i+floor(T)*3.1)-.5)*.45;float L=length(d)+1e-4,z=L-t*.40;s+=d/L*sin(z*44.)*exp(-z*z*130.)*(1.-t)*.55*k;}}} // 빗방울이 만드는 동그라미
  float mk=texture(uMaskW,(q-vec2(-11500.,-7500.))/vec2(25000.,15000.)).b;
  float shoreK=smoothstep(.99,.55,mk);
  vec3 N=normalize(vec3(-s.x,1.,-s.y));
  float sg=sqrt(var+1e-5),cv=clamp(dot(V,N),.02,1.);
  float F=.02+.98*pow(1.-cv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));F=clamp(F,0.,1.);
  float sh=shadow(vP+vec3(0,5.4,0),vec3(0,1,0));
  // 반사: 기울어진 미세면의 반사광선을 직접 구해 거울 카메라 화면에 투영한다. 해상되지 않은 경사 분산은 세로로 번진다
  vec3 rr=reflect(-V,N);rr.y=abs(rr.y)+.004;rr=normalize(rr);vec3 refl=sky(rr);
  if(uRefOn>.5&&vP.y<3.6){
    vec4 c4=uRefM*vec4(vP+rr*(120.+dist*.5),1.);vec2 uv=c4.xy/max(c4.w,1e-3);vec2 e2=smoothstep(vec2(.5),vec2(.32),abs(uv-.5));float in1=c4.w>0.?e2.x*e2.y:0.;
    float sp=clamp(sg*2./uFov.y,0.,.16),lod=clamp(log2(sp*110.+1.),0.,5.);vec3 r=vec3(0);float w=0.;
    for(int i=-3;i<=3;i++){float t=float(i)/3.;float g=exp(-t*t*1.6);r+=g*textureLod(uRef,clamp(uv+vec2(sp*V.y*t*.5,sp*t*1.25),.003,.997),lod).rgb;w+=g;}
    r/=w;if(uNight>.5){const vec3 LW=vec3(.3,.5,.2);float lr=dot(r,LW),lk=max(lr-dot(refl,LW)*1.12-.004,0.);r+=r*lk/(lr+1e-4)*4.2;}refl=mix(refl,r,in1);
  }else if(vP.y>3.6){float tr=smoothstep(.42,.12,rr.y+(vn(q*.09)-.5)*.22);refl=mix(refl,vec3(.035,.042,.022)*(uAmbU*1.3+uSunCol*.35),tr*.85);} // 못: 둘레 나무가 비친다
  // 물속에서 올라오는 빛: 탁한 강물의 산란
  vec3 irr=uSunCol*max(uSunDir.y,.0)*sh*.9+mix(uAmbD,uAmbU,.85)*.9+plights(vP,vec3(0,1,0))*1.2;
  float turb=.8+.4*vn(q*.004+3.);vec3 body=mix(vec3(.027,.046,.040),vec3(.048,.066,.048),shoreK*.7+.18*turb)*irr*1.5;
  vec3 col=mix(body,refl,F);
  // 햇빛: 반사 조건을 만족하는 경사의 확률밀도로 계산
  {vec3 H=normalize(V+uSunDir);vec2 z=-H.xz/max(H.y,.05)-s;float s2=var+.00022;float p=exp(-dot(z,z)/(2.*s2))/(2.*PI*s2);float fh=.02+.98*pow(clamp(1.-dot(H,V),0.,1.),5.);float g=p*fh/(4.*max(V.y,.06)*pow(max(H.y,.05),4.));col+=uSunCol*min(g,60.)*sh*(uNight>.5?.5:.62);}
  for(int i=0;i<4;i++){vec3 L=uPL[i].xyz-vP;float l=length(L);if(l<uPL[i].w*2.6){L/=l;vec3 H=normalize(V+L);vec2 z=-H.xz/max(H.y,.05)-s;float s2=var+.0016;float p=exp(-dot(z,z)/(2.*s2))/(2.*PI*s2);float at=max(0.,1.-l/(uPL[i].w*2.6));col+=uPC[i]*min(p*.004/max(V.y,.08),1.6)*at*at;}}
  // 물가 포말과 물거품
  float lap=smoothstep(.80,.60,mk+.05*sin(uTime*.9+vn(q*.08)*9.))*smoothstep(.42,.62,vn(q*.9+vec2(uTime*.12,0.)))*step(vP.y,3.6);foam=clamp(foam+lap*.42,0.,1.);
  if(foam>.01){float t=vn(q*3.1+uTime*.2)*.6+vn(q*9.)*.4;float k=smoothstep(1.-foam,1.35-foam*.6,t+.18);col=mix(col,vec3(.62,.66,.66)*(irr*.75),k*.8);}
  O=vec4(aerial(col,vP),1.);
}` });
}
export function initWater(scene, shoreMat) {
  const D = W.D.water, n = D.v.length / 2, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = D.v[i * 2] / 2; P[i * 3 + 1] = D.h[i] / 10; P[i * 3 + 2] = D.v[i * 2 + 1] / 2; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); const I = D.i.slice(); // 위를 보도록 감김 방향 통일
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if ((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[b + 2] - P[a + 2]) * (P[c] - P[a]) > 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } } g.setIndex(new T.BufferAttribute(I, 1));
  uW.uMaskW.value = W.tMask;
  const m = W.mats.water || waterMat();
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 5; scene.add(mesh); S.mesh = mesh;
  // 파랑 렌더 타깃
  for (const c of CAS) { c.rt = hf(c.N, c.N, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 4 }); c.m = raw(c.u, `uniform vec4 uW[${NWV}];uniform float uL;void main(){vec2 p=vUv*uL;vec2 s=vec2(0);float h=0.;for(int i=0;i<${NWV};i++){vec4 w=uW[i];float t=dot(w.xy,p)-w.w;h+=w.z*cos(t);s-=w.xy*w.z*sin(t);}O=vec4(s,dot(s,s),h);}`); }
  uW.uC0.value = CAS[0].rt.texture; uW.uC1.value = CAS[1].rt.texture; uW.uC2.value = CAS[2].rt.texture; uW.uC3.value = CAS[3].rt.texture;
  // 물결 시뮬레이션
  S.a = hf(S.N, S.N); S.b = hf(S.N, S.N); uW.uSim.value = S.a.texture; uW.uSimO.value.set(0, 0, S.simL, S.N);
  S.u = { uH: { value: null }, uOff: { value: new T.Vector2() }, uDt: { value: .016 }, uT: { value: S.simL / S.N }, uS: { value: [...Array(8)].map(() => new T.Vector4(0, 0, 1, 0)) } };
  S.m = raw(S.u, `uniform sampler2D uH;uniform vec2 uOff;uniform float uDt,uT;uniform vec4 uS[8];
void main(){vec2 u=vUv+uOff;float t=1./${S.N}.;vec4 c=vec4(0);float l=0.;
  if(all(greaterThan(u,vec2(t)))&&all(lessThan(u,vec2(1.-t)))){c=texture(uH,u);l=texture(uH,u+vec2(t,0)).x+texture(uH,u-vec2(t,0)).x+texture(uH,u+vec2(0,t)).x+texture(uH,u-vec2(0,t)).x-4.*c.x;}
  float v=c.y+uDt*(13.0*l/(uT*uT));vec2 p=(vUv-.5)*${S.simL}.;float fo=c.z*exp(-uDt*.55);
  for(int i=0;i<8;i++){vec4 s=uS[i];if(s.w==0.)continue;vec2 d=p-s.xy;float r=dot(d,d)/(s.z*s.z);if(r<9.){v+=s.w*(1.-r)*exp(-r)*uDt;fo+=min(abs(s.w)*.05*uDt,.9)*exp(-r*.9);}}
  v*=exp(-uDt*.75);float h=(c.x+v*uDt)*exp(-uDt*.22);vec2 e=abs(vUv-.5);float k=smoothstep(.5,.44,max(e.x,e.y));O=vec4(clamp(h,-1.2,1.2)*k,clamp(v,-14.,14.)*k,clamp(fo,0.,1.)*k,1.);}`);
  // 평면 반사
  S.rt = new T.WebGLRenderTarget(640, 300, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); S.cam = new T.PerspectiveCamera(); S.cam.layers.set(LAYER.REFLECT); uW.uRef.value = S.rt.texture;
  shores(scene, shoreMat);
}
function shores(scene, m) { // 콘크리트 호안: 물가 → 지면
  const D = W.D.water, B = new Build(); let k = 0; const cells = new Map(); const get = (x, z) => { const key = Math.floor(x / 5000) * 100 + Math.floor(z / 5000); let b = cells.get(key); if (!b) cells.set(key, b = new Build()); return b; };
  for (let r = 0; r < D.shore.length; r++) {
    const n = D.shore[r], pt = []; for (let i = 0; i < n; i++, k++) pt.push([D.sv[k * 2] / 2, D.sv[k * 2 + 1] / 2, D.h[k] / 10]);
    let vote = 0; for (let i = 0; i < n; i += Math.max(1, n >> 5)) { const a = pt[i], b = pt[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; vote += maskAt(mx - dz / l * 9, mz + dx / l * 9, 2) > 127 ? 1 : -1; }
    const s = vote > 0 ? 1 : -1; let ac = 0; const off = []; for (let i = 0; i < n; i++) { const a = pt[(i + n - 1) % n], b = pt[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; off.push([dz / l * s, -dx / l * s]); }
    for (let i = 0; i < n; i++) {
      const a = pt[i], b = pt[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 900 || L < .1) continue; const big = a[2] <= 3.05, w = big ? 7 : 5.6, ns = Math.max(1, Math.ceil(L / 24)), oa = off[i], ob = off[(i + 1) % n];
      const Bl = get(a[0], a[1]); Bl.hex(big ? 0x76736b : 0x6f6c63).mat(.9, 0, 0, PAT.STONE);
      for (let q = 0; q < ns; q++) { const f = q / ns, g = (q + 1) / ns, P = t => { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, ox = oa[0] + (ob[0] - oa[0]) * t, oz = oa[1] + (ob[1] - oa[1]) * t, X = x + ox * w, Z = z + oz * w; return [[x - ox * 1.5, a[2] - 1.2, z - oz * 1.5], [X, Math.max(hAt(X, Z) + .12, a[2] + .5), Z]]; }; const p = P(f), t = P(g); s > 0 ? Bl.quad(p[0], t[0], t[1], p[1]) : Bl.quad(t[0], p[0], p[1], t[1]); const e = Bl.u.length - 8; for (let z = 0; z < 4; z++) Bl.u[e + z * 2] += ac + (s > 0 ? 0 : 0); ac += L / ns; }
    }
  }
  for (const b of cells.values()) { const me = new T.Mesh(b.geo(), m); me.matrixAutoUpdate = false; me.renderOrder = 1; me.layers.enable(LAYER.REFLECT); scene.add(me); }
}
export function splat(x, z, r, s) { S.splats.push([x, z, r, s]); }
let flow = 0, seen = new T.Box3();
export function updateWater(r, dt, t, cam, center) {
  flow += dt * .45; uW.uFlow.value.set(-flow * .75, -flow * .66); // 강물은 서쪽(하류)으로 흐른다
  uW.uWv.value += (cur.wv - uW.uWv.value) * (Math.abs(cur.wv - uW.uWv.value) > .05 ? 1 : .1); for (const c of CAS) { c.w.forEach((w, i) => c.u.uW.value[i].set(w.kx, w.kz, w.a, (w.o * t + w.p) % 6.283185)); pass(r, c.m, c.rt); }
  // 물결 창을 기체 주변으로 옮긴다(격자 단위로만)
  const T0 = S.simL / S.N, cx = Math.round(center.x / T0) * T0, cz = Math.round(center.z / T0) * T0, o = uW.uSimO.value; let ox = (cx - o.x) / S.simL, oz = (cz - o.y) / S.simL; const steps = Math.min(3, Math.max(1, Math.round(dt / .0167)));
  for (let k = 0; k < steps; k++) { S.u.uH.value = S.a.texture; S.u.uOff.value.set(k ? 0 : ox, k ? 0 : oz); S.u.uDt.value = Math.min(.02, dt / steps); for (let i = 0; i < 8; i++) { const q = S.splats[i]; q ? S.u.uS.value[i].set(q[0] - cx, q[1] - cz, q[2], q[3] * (q[4] || 1)) : S.u.uS.value[i].set(0, 0, 1, 0); } pass(r, S.m, S.b);[S.a, S.b] = [S.b, S.a]; }
  o.x = cx; o.y = cz; S.splats.splice(0, 8); uW.uSim.value = S.a.texture;
}
const pl = new T.Plane(), v4 = new T.Vector4(), q4 = new T.Vector4(), vA = new T.Vector3(), vB = new T.Vector3(), uc = new T.Vector3();
export function renderReflection(r, scene, cam) {
  const c = S.cam; if (!S.refl) { uW.uRefOn.value = 0; return; }
  cam.updateMatrixWorld(); const y = WATER_Y; c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = cam.far;
  c.position.setFromMatrixPosition(cam.matrixWorld); uc.copy(c.position); c.position.y = 2 * y - c.position.y;
  vA.set(0, 0, -1).transformDirection(cam.matrixWorld); vA.y *= -1; vB.set(0, 1, 0).transformDirection(cam.matrixWorld); vB.y *= -1; c.up.copy(vB).negate(); c.lookAt(vA.add(c.position)); c.updateMatrixWorld(); c.updateProjectionMatrix();
  uW.uRefM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  // 수면 아래를 자르는 비스듬한 근평면
  pl.normal.set(0, 1, 0); pl.constant = -(y - .3); pl.applyMatrix4(c.matrixWorldInverse); v4.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = c.projectionMatrix.elements; q4.set((Math.sign(v4.x) + e[8]) / e[0], (Math.sign(v4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); v4.multiplyScalar(2 / v4.dot(q4)); e[2] = v4.x; e[6] = v4.y; e[10] = v4.z + 1; e[14] = v4.w;
  U.uCam.value.copy(c.position); S.mesh.visible = false; W.uH.value = 0; const o = r.getRenderTarget(); r.setRenderTarget(S.rt); r.clear(); r.render(scene, c); r.setRenderTarget(o); S.mesh.visible = true; W.uH.value = 1; U.uCam.value.copy(uc);
  uW.uRefOn.value = 1; const fy = cam.fov * Math.PI / 180; uW.uFov.value.set(fy * cam.aspect, fy); uW.uFwd.value.set(0, 0, -1).transformDirection(cam.matrixWorld);
}
