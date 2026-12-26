/* 구름: 1.35~3.1 km 층을 광선 행진으로 적분해 하늘 지도에 조금씩 채운다.
   밀도는 3차원 펄린·월리 잡음, 빛은 비어 법칙 투과 + 두 갈래 HG 산란. 지도는 완성될 때마다 앞의 것과 서서히 섞고,
   읽을 때는 구름 평균 높이 평면으로 시차를 고쳐 움직이는 기체에서도 제자리에 떠 있게 한다 */
import * as T from './three.min.js';
import { U, cur } from './env.js';
import { COMMON } from './glsl.js';
import { pass } from './water.js';
const VQ = 'out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const raw = (u, fs) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: VQ, fragmentShader: fs, depthTest: false, depthWrite: false });
export const C = { t: [], o: [new T.Vector2(), new T.Vector2(), new T.Vector2()], k: 0, row: 0, w: 1536, h: 384, n: 24, steps: 44, ok: 0, name: '' };
const PRE = { dawn: { cov: .50, den: .9 }, day: { cov: .47, den: 1 }, dusk: { cov: .53, den: .95 }, night: { cov: .44, den: .8 } };
export function initClouds(r) {
  C.r = r; const at = C.atlas = new T.WebGLRenderTarget(528, 528, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, type: T.UnsignedByteType });
  const gen = raw({}, `precision highp float;precision highp int;in vec2 vUv;out vec4 O;
uvec3 hs(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(ivec3 p,int n){p=((p%n)+n)%n;return vec3(hs(uvec3(p)+uvec3(uint(n)*7u)))/4294967295.;}
float per(vec3 x,int n){vec3 p=x*float(n);ivec3 i=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float r=0.;for(int k=0;k<8;k++){ivec3 o=ivec3(k&1,(k>>1)&1,(k>>2)&1);vec3 g=h3(i+o,n)*2.-1.,w=mix(1.-u,u,vec3(o));r+=dot(g,f-vec3(o))*w.x*w.y*w.z;}return r;}
float wor(vec3 x,int n){vec3 p=x*float(n);ivec3 i=ivec3(floor(p));vec3 f=fract(p);float m=1.;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){ivec3 o=ivec3(a,b,c);vec3 d=vec3(o)+h3(i+o,n)-f;m=min(m,dot(d,d));}return 1.-sqrt(m);}
void main(){vec2 px=floor(vUv*528.);vec2 t=floor(px/66.),q=(px-t*66.-1.+.5)/64.;float s=(t.x+t.y*8.+.5)/64.;vec3 p=fract(vec3(q,s));
  float pf=.5+.5*(per(p,4)*1.+per(p,8)*.5+per(p,16)*.25+per(p,32)*.12)*1.05;float wf=wor(p,4)*.625+wor(p,8)*.25+wor(p,16)*.125;float pw=mix(wf,1.,clamp(pf,0.,1.));
  float d=wor(p,8)*.6+wor(p,16)*.28+wor(p,30)*.12;O=vec4(clamp((pw-.45)/.55,0.,1.),clamp(d,0.,1.),pf,wf);}`);
  C.gen = gen; C.u = { /* 잡음은 첫 채우기 때 굽는다: 여기서 그리면 번역이 끝날 때까지 화면이 멈춘다 */ uN3: { value: at.texture }, uO: { value: new T.Vector2() }, uCov: { value: .5 }, uDen: { value: 1 }, uT: { value: 0 }, uSt: { value: C.steps }, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uZen: U.uZen, uHor: U.uHor, uGlow: U.uGlow, uAmbU: U.uAmbU, uAmbD: U.uAmbD, uCam: { value: new T.Vector3() }, uFogD: U.uFogD, uFogK: U.uFogK, uNight: U.uNight, uTime: U.uTime, uCloud: U.uCloud };
  C.m = raw(C.u, COMMON + `in vec2 vUv;out vec4 O;uniform sampler2D uN3;uniform vec2 uO;uniform float uCov,uDen,uT,uSt;
const float H0=1350.,H1=3100.;
vec4 sl(vec2 u,float s){s=mod(s,64.);vec2 o=vec2(mod(s,8.),floor(s/8.));return textureLod(uN3,(o*66.+1.+u*64.)/528.,0.);}
vec4 n3(vec3 p){p=fract(p);float z=p.z*64.-.5,i=floor(z);return mix(sl(p.xy,i),sl(p.xy,i+1.),z-i);}
float rm(float x,float a,float b){return clamp((x-a)/(b-a),0.,1.);}
float den(vec3 p,bool hi){float h=(p.y-H0)/(H1-H0);if(h<0.||h>1.)return 0.;vec3 q=vec3(p.xz+vec2(uT*7.,uT*3.),p.y).xyz;
  vec4 lo=n3(vec3(q.xy/14500.,.37)),a=n3(vec3(q.xy/4300.,q.z/4300.+.11));float cov=clamp(uCov+(lo.z-.5)*1.5+(lo.w-.5)*.35,0.,1.);
  float top=mix(.22,1.,cov);float pr=smoothstep(0.,.07,h)*smoothstep(top,top*.35,h);float lw=1.-cov*pr*.98,b=rm(a.x*.72+a.w*.38,lw,lw+.36);if(b<=.001)return 0.;
  if(hi){vec4 e=n3(vec3(q.xy/950.,q.z/950.));float d=mix(1.-e.y,e.y,clamp(h*4.,0.,1.));b=rm(b,d*.36,1.);vec4 e2=n3(vec3(q.xy/310.,q.z/310.));b=rm(b,(1.-e2.y)*.12*(1.-b),1.);}
  return b*mix(.7,1.4,h);}
float hg(float c,float g){float k=1.+g*g-2.*g*c;return (1.-g*g)/(4.*PI*k*sqrt(k));}
void main(){float az=vUv.x*2.*PI,el=pow(vUv.y,1./.6)*PI*.5;vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el));if(d.y<.012){O=vec4(0,0,0,1);return;}
  vec3 o=vec3(uO.x,300.,uO.y);float t0=(H0-o.y)/d.y,t1=(H1-o.y)/d.y;if(t0>60000.){O=vec4(0,0,0,1);return;}t1=min(t1,t0+9000.);float N=uSt,ds=(t1-t0)/N;
  float mu=dot(d,uSunDir);float ph=mix(hg(mu,.72),hg(mu,-.18),.42)+.6*hg(mu,.93)*.18;vec3 L=uSunCol;vec3 S=vec3(0);float Tr=1.,wd=0.,ws=0.;float j=h21(gl_FragCoord.xy+floor(uT*7.));float t=t0+ds*j;float SIG=.0125*uDen;
  for(float i=0.;i<N;i++){vec3 p=o+d*t;float r=den(p,true);if(r>.002){
      float od=0.,st=95.;vec3 q=p;for(int k=0;k<5;k++){q+=uSunDir*st;od+=den(q,k<2)*st;st*=1.75;}
      float h=(p.y-H0)/(H1-H0);float bt=od*SIG;float be=exp(-bt)+.32*exp(-bt*.28)+.10*exp(-bt*.08);float pw=1.-.55*exp(-r*22.);
      vec3 sun=L*be*pw*(2.6*(1.-exp(-ph*1.35))+.10);vec3 am=mix(uAmbD*.55+uHor*.25,uAmbU*1.05+uZen*.55,smoothstep(0.,.75,h))*(.45+.55*h);if(uNight>.5)am=mix(vec3(.105,.080,.064),vec3(.030,.034,.048),smoothstep(0.,.5,h));
      vec3 s=(sun+am)*r*SIG*ds;float ex=exp(-r*SIG*ds);S+=Tr*s/(max(r*SIG*ds,1e-5))*(1.-ex);wd+=Tr*(1.-ex)*t;ws+=Tr*(1.-ex);Tr*=ex;if(Tr<.012){Tr=0.;break;}}t+=ds;}
  if(ws>.001){float dist=wd/ws,f=1.-exp(-dist*min(uFogD,2.6e-4)*.36);vec3 a=sky(normalize(vec3(d.x,max(d.y*.6,.02),d.z)));S=mix(S,a*(1.-Tr),f);}
  O=vec4(S,Tr);}`);
  C.cp = raw({ t: { value: null } }, 'precision highp float;in vec2 vUv;out vec4 O;uniform sampler2D t;void main(){O=textureLod(t,vUv,0.);}');
  resize(C.w, C.h);
}
function resize(w, h) { C.t.forEach(t => t.dispose()); C.t = [0, 1, 2].map(() => { const t = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping }); t.scissorTest = true; return t; }); C.w = w; C.h = h; C.row = 0; if (C.ok) { C.ok = 0; fill({ x: C.o[C.k].x, z: C.o[C.k].y }); } }
export function quality(w, h, steps, n) { C.steps = steps; C.n = n; if (C.r && (w !== C.w || h !== C.h)) resize(w, h); else { C.w = w; C.h = h; } }
export const CU = { uCla: { value: null }, uClb: { value: null }, uClo: { value: new T.Vector4() }, uClf: { value: 0 } };
function strip(i, a, n) { const t = C.t[i], y = Math.floor(C.h * a / n), y1 = Math.floor(C.h * (a + 1) / n); t.scissor.set(0, y, C.w, y1 - y); C.u.uO.value.copy(C.o[i]); C.u.uSt.value = C.steps; pass(C.r, C.m, t); }
function bind() { const a = C.k, b = (C.k + 1) % 3; CU.uCla.value = C.t[a].texture; CU.uClb.value = C.t[b].texture; CU.uClo.value.set(C.o[a].x, C.o[a].y, C.o[b].x, C.o[b].y); }
/* 시간대가 바뀌면 처음부터 전부 채운다. 한 번에 다 그리면 기기가 멈칫하므로 띠로 나눈다 */
let tok = 0; export async function fill(cam, wait) { if (C.gen) { pass(C.r, C.gen, C.atlas); C.gen.dispose(); C.gen = null; } const me = ++tok, p = { cov: cur.W.cov ?? PRE[cur.name].cov, den: cur.W.den ?? PRE[cur.name].den }, nm = cur.key; C.busy = true; C.u.uCov.value = p.cov; C.u.uDen.value = p.den; C.u.uT.value = U.uTime.value; C.row = 0; const a = (C.k + 2) % 3; C.o[a].set(cam.x, cam.z); const n = wait ? 16 : 1; for (let i = 0; i < n; i++) { strip(a, i, n); if (wait) { await wait(); if (me !== tok) return; } }
  const b = (a + 1) % 3; C.o[b].copy(C.o[a]); C.t[b].scissor.set(0, 0, C.w, C.h); C.cp.uniforms.t.value = C.t[a].texture; pass(C.r, C.cp, C.t[b]); C.k = a; C.name = nm; C.ok = 1; C.busy = false; CU.uClf.value = 0; bind(); }
export function updateClouds(cam) { if (!C.ok || C.busy || C.name !== cur.key) return; const nx = (C.k + 2) % 3; if (C.row === 0) { C.o[nx].set(cam.x, cam.z); C.u.uT.value = U.uTime.value; } strip(nx, C.row, C.n); C.row++; CU.uClf.value = C.row / C.n; if (C.row >= C.n) { C.row = 0; C.k = (C.k + 1) % 3; CU.uClf.value = 0; } bind(); }
export const CLOUD = /* glsl */`
uniform sampler2D uCla,uClb;uniform vec4 uClo;uniform float uClf;
vec4 cl1(sampler2D t,vec3 d,vec2 o){vec3 q=uCam+d*((1900.-uCam.y)/max(d.y,.004))-vec3(o.x,300.,o.y);q=normalize(q);return textureLod(t,vec2(atan(q.z,q.x)/(2.*PI),pow(clamp(asin(clamp(q.y,0.,1.))/(PI*.5),0.,1.),.6)),0.);}
vec4 cl4(sampler2D t,vec3 d,vec2 o){vec3 q=uCam+d*((1900.-uCam.y)/max(d.y,.004))-vec3(o.x,300.,o.y);q=normalize(q);vec2 u=vec2(atan(q.z,q.x)/(2.*PI),pow(clamp(asin(clamp(q.y,0.,1.))/(PI*.5),0.,1.),.6)),e=.62/vec2(textureSize(t,0));return .25*(textureLod(t,u+e,0.)+textureLod(t,u-e,0.)+textureLod(t,u+vec2(e.x,-e.y),0.)+textureLod(t,u+vec2(-e.x,e.y),0.));}
vec4 boltC(vec4 k,vec3 d){if(uBolt>.001)k.rgb+=uBolt*(1.-k.a)*vec3(.34,.40,.60)*(.25+1.5*pow(vn(d.xz/(d.y+.25)*1.4+7.),2.)*2.);return k;}
vec4 clouds(vec3 d){return d.y<.008?vec4(0,0,0,1):boltC(mix(cl4(uCla,d,uClo.xy),cl4(uClb,d,uClo.zw),uClf),d);}
vec4 cloudR(vec3 d){return d.y<.008?vec4(0,0,0,1):cl1(uClb,d,uClo.zw);}`;
