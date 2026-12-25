/* HDR 렌더 경로: 장면 → 블룸 → 빛줄기 → 톤매핑/색보정, 그리고 그림자 지도 */
import * as T from './three.min.js';
import { U, cur } from './env.js';
import { W, LAYER } from './world.js';
import { pass } from './water.js';
const VQ = 'out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const raw = (u, fs) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: VQ, fragmentShader: 'precision highp float;in vec2 vUv;out vec4 O;\n' + fs, depthTest: false, depthWrite: false });
export const P = { rt: null, mips: [], w: 0, h: 0, msaa: 4, rays: true, aoOn: true, aoK: .85, u: null };
const hf = (w, h, o) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
export function initPost() {
  P.down = raw({ t: { value: null }, p: { value: new T.Vector2() }, k: { value: 0 } }, `uniform sampler2D t;uniform vec2 p;uniform float k;vec3 s(vec2 o){vec3 c=texture(t,vUv+o*p).rgb;c=min(c,vec3(60.));return k>.5?c/(1.+max(c.r,max(c.g,c.b))*.25):c;}
void main(){vec3 a=s(vec2(0))*4.+s(vec2(-1,-1))*1.+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1))+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2))+s(vec2(0,-2)))*1.;a/=12.;if(k>.5){float l=dot(a,vec3(.3,.6,.1));a*=smoothstep(.75,2.4,l);}O=vec4(a,1.);}`);
  P.up = raw({ t: { value: null }, b: { value: null }, p: { value: new T.Vector2() }, w: { value: .7 } }, `uniform sampler2D t,b;uniform vec2 p;uniform float w;void main(){vec3 c=vec3(0);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){float g=(i==0?2.:1.)*(j==0?2.:1.);c+=g*texture(t,vUv+vec2(i,j)*p).rgb;}O=vec4(c/16.*w+texture(b,vUv).rgb,1.);}`);
  P.ray = raw({ t: { value: null }, s: { value: new T.Vector2() } }, `uniform sampler2D t;uniform vec2 s;void main(){vec2 d=(s-vUv)/22.;vec2 u=vUv;vec3 c=vec3(0);float w=1.,k=0.;for(int i=0;i<22;i++){vec3 a=min(texture(t,u).rgb,vec3(6.));c+=a*w;k+=w;w*=.93;u+=d;}O=vec4(c/k,1.);}`);
  // 화면 공간 주변광 차폐: 골목과 건물 밑동, 기체 틈을 어둡게
  P.ao = raw({ d: { value: null }, pj: { value: new T.Vector4() }, rs: { value: new T.Vector2() } }, `uniform sampler2D d;uniform vec4 pj;uniform vec2 rs;
float lz(vec2 u){float z=textureLod(d,u,0.).r;return pj.z*pj.w/(pj.w-z*(pj.w-pj.z));}
vec3 vp(vec2 u){float z=lz(u);return vec3((u*2.-1.)*pj.xy*z,z);}
void main(){vec2 u=vUv,e=1./rs;vec3 p=vp(u);if(p.z>2600.){O=vec4(1.,2600.,0.,1.);return;}
  vec3 r=vp(u+vec2(e.x,0))-p,l=p-vp(u-vec2(e.x,0)),t=vp(u+vec2(0,e.y))-p,b=p-vp(u-vec2(0,e.y));vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(t.z)<abs(b.z)?t:b;vec3 n=normalize(cross(dy,dx));if(n.z>0.)n=-n;
  float R=mix(3.2,26.,smoothstep(20.,1100.,p.z)),px=clamp(R/(p.z*pj.y*2.)*rs.y,2.5,rs.y*.11);vec2 c=mod(floor(gl_FragCoord.xy),4.);float ph=(c.x*4.+c.y*7.+mod(c.x*c.y,3.)*5.)*.3927,s=0.;float bi=.0016*p.z+.02;
  for(int i=0;i<11;i++){float f=(float(i)+.6)/11.,a=float(i)*2.39996+ph;vec3 v=vp(u+vec2(cos(a),sin(a))*sqrt(f)*px*e)-p;float d2=dot(v,v);s+=max(0.,dot(v,n)-bi)/(d2+.02*R*R*.1+.01)*max(0.,1.-d2/(R*R));}
  O=vec4(max(0.,1.-s*R*.19),p.z,0.,1.);}`);
  P.aob = raw({ t: { value: null }, rs: { value: new T.Vector2() } }, `uniform sampler2D t;uniform vec2 rs;void main(){vec2 e=1./rs;vec2 c=textureLod(t,vUv,0.).rg;float s=0.,w=0.;for(int i=-2;i<2;i++)for(int j=-2;j<2;j++){vec2 a=textureLod(t,vUv+(vec2(i,j)+.5)*e,0.).rg;float k=max(.001,1.-abs(a.g-c.g)/(c.g*.03+.4));s+=a.r*k;w+=k;}O=vec4(s/w,c.g,0.,1.);}`);
  P.u = { ao: { value: null }, ak: { value: 0 }, sh: { value: .3 }, hz: { value: new T.Vector4(0, 0, 0, 0) }, tS: { value: cur.tS }, tH: { value: cur.tH }, asp: { value: 1 }, t: { value: null }, b: { value: null }, r: { value: null }, ex: { value: 1 }, sat: { value: 1 }, tint: { value: cur.tint }, bl: { value: .10 }, ry: { value: 0 }, tm: U.uTime, sp: { value: 0 }, dm: { value: 0 }, fl: { value: 0 }, rs: { value: new T.Vector2() }, c: { value: new T.Vector2(.5, .5) }, em: { value: 0 }, gl: { value: 0 }, dr: { value: 0 }, aa: { value: 0 } };
  P.fin = raw(P.u, `uniform sampler2D ao;uniform float ak,sh,asp;uniform vec4 hz;uniform vec3 tS,tH;uniform sampler2D t,b,r;uniform float ex,sat,bl,ry,tm,sp,dm,fl,em,gl;uniform vec3 tint;uniform vec2 rs,c;uniform float aa,dr;
float lm(vec3 c){float l=dot(c,vec3(.3,.59,.11))*ex;return l/(1.+l);}
vec3 fx(vec2 u){vec2 p=1./rs;vec3 m=texture(t,u).rgb;float M=lm(m),a=lm(texture(t,u+vec2(-1,-1)*p).rgb),b=lm(texture(t,u+vec2(1,-1)*p).rgb),c1=lm(texture(t,u+vec2(-1,1)*p).rgb),d=lm(texture(t,u+vec2(1,1)*p).rgb);float mn=min(M,min(min(a,b),min(c1,d))),mx=max(M,max(max(a,b),max(c1,d)));if(mx-mn<max(.03,mx*.10))return m;vec2 g=vec2(-((a+b)-(c1+d)),(a+c1)-(b+d));float r=max((a+b+c1+d)*.03,.008),k=1./(min(abs(g.x),abs(g.y))+r);g=clamp(g*k,-6.,6.)*p;vec3 A=.5*(texture(t,u+g*(1./3.-.5)).rgb+texture(t,u+g*(2./3.-.5)).rgb),B=A*.5+.25*(texture(t,u-g*.5).rgb+texture(t,u+g*.5).rgb);float l=lm(B);return l<mn||l>mx||abs(l-M)>.30*(mx-mn)?A:B;}
vec3 tmap(vec3 x){x*=ex;const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(B*x,0.,1.);}
float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
// 바깥 카메라 렌즈에 맺혀 흘러내리는 빗방울. 방울 속에는 풍경이 뒤집혀 보인다
vec4 lens(vec2 u){vec2 o=vec2(0.);float sh=0.,hl=0.;for(int l=0;l<2;l++){float s=l==0?3.4:6.8;vec2 g=u*vec2(asp,1.)*s+float(l)*3.7,i=floor(g);float a=hh(i+float(l)*9.1),t=tm*(.12+.14*a)+a*7.,ph=fract(t);vec2 r=vec2(hh(i+floor(t)*1.7),hh(i.yx+floor(t)*2.3+4.));if(r.x>.30)continue;vec2 c=vec2(.32+.36*r.y,.66-.26*ph*ph),f=fract(g)-c;float R=(.055+.10*fract(r.x*31.))*(1.-.25*ph),d=length(f*vec2(1.,.80+.9*max(f.y,0.)))/R;float m=smoothstep(1.,.80,d)*smoothstep(1.,.75,ph)*smoothstep(0.,.03,ph);if(m<=0.)continue;o+=-f/s/vec2(asp,1.)*2.4*m*(1.+d*d*1.6);sh=max(sh,m*smoothstep(.45,1.,d)*.55);hl=max(hl,m*smoothstep(.34,.10,length(f/R-vec2(-.28,.42))));}return vec4(o,sh,hl);}
vec3 wt(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}
void main(){vec2 u=vUv;vec4 le=vec4(0.);if(dr>.5){le=lens(u);u=clamp(u+le.xy,.002,.998);}
  if(hz.w>.001){vec2 q=(u-hz.xy)*vec2(asp,1.);float g=smoothstep(hz.z,0.,length(q));if(g>0.){vec2 w=u*vec2(asp,1.)*150./(.35+hz.z*6.);u+=(vec2(hh(floor(w+vec2(0.,-tm*22.))),hh(floor(w.yx+tm*17.)))-.5)*.0*g+vec2(sin(w.y*2.1-tm*31.)+sin(w.x*1.7+w.y*1.3-tm*23.),sin(w.x*2.3+tm*27.))*g*hz.w*.00042;}}
  vec2 d=u-c;float r2=dot(d,d);vec3 a;
  if(sp>.01){a=vec3(0);float j=hh(u*rs+tm)*.5;for(int i=0;i<7;i++){float k=(float(i)+j)/7.*sp*.075*smoothstep(.01,.35,r2*2.);a+=texture(t,u-d*k).rgb;}a/=7.;}
  else a=aa>.5?fx(u):texture(t,u).rgb;
  if(dm>.01||em>.01){float k=.005*(dm+em)*(r2*3.+.1);vec3 o=texture(t,u).rgb;a.r=max(0.,a.r+texture(t,u+d*k).r-o.r);a.b=max(0.,a.b+texture(t,u-d*k).b-o.b);}
  if(sh>.01&&sp<.01){vec2 p=1./rs;vec3 m=wt(a),n0=wt(texture(t,u+vec2(p.x,0)).rgb),n1=wt(texture(t,u-vec2(p.x,0)).rgb),n2=wt(texture(t,u+vec2(0,p.y)).rgb),n3=wt(texture(t,u-vec2(0,p.y)).rgb);vec3 lo=min(m,min(min(n0,n1),min(n2,n3))),hi=max(m,max(max(n0,n1),max(n2,n3)));float sk=sh*(1.-smoothstep(.5,.78,max(hi.r,max(hi.g,hi.b))));/* 아주 밝은 불꽃에는 걸지 않는다. 걸면 톱니가 생긴다 */{vec3 cc=hi-lo;sk*=1.-.85*smoothstep(.10,.30,max(cc.r,max(cc.g,cc.b)));}/* 이미 또렷한 가장자리는 건드리지 않는다. 작은 창이 X자로 보이는 것을 막는다 */vec3 q=clamp(m+(m-(n0+n1+n2+n3)*.25)*sk*2.2,lo*.86,hi+(1.-hi)*.14*hi);q=min(q,vec3(.985));a=q/(1.-max(q.r,max(q.g,q.b)));}
  if(ak>.001){vec2 o=texture(ao,u).rg;float l=dot(a,vec3(.3,.6,.1)),k=ak*exp(-o.g*.00075)*(1.-smoothstep(1.2,5.,l));a*=mix(vec3(1.),mix(vec3(o.r),vec3(1.),.10*vec3(.9,1.,1.4)),k);}
  a=a*(1.-le.z)+a*le.w*.9;
  a+=texture(b,u).rgb*bl;if(ry>.001)a+=texture(r,u).rgb*ry;
  a*=1.-smoothstep(.28,1.05,length(vUv-.5)*1.12)*.42;a=tmap(a*tint);
  float l=dot(a,vec3(.2126,.7152,.0722));a=mix(vec3(l),a,sat);a*=mix(tS,tH,smoothstep(.02,.55,l));a=clamp(a,0.,1.);a=mix(a,a*a*(3.-2.*a),.30);
  if(gl>.005){float q=length((vUv-.5)*vec2(min(asp,1.5),max(1.,.8/asp*1.)));a=mix(a,vec3(dot(a,vec3(.3,.6,.1))),min(1.,gl*1.1));a*=1.-min(.97,gl*1.35)*smoothstep(.62-.52*gl,.86-.42*gl,q);} /* 급선회: 색이 빠지고 가장자리부터 어두워진다 */
  a=mix(a,vec3(.75,.04,.02),dm*smoothstep(.30,.85,length(vUv-.5))*.34);a+=fl;
  a=pow(max(a,0.),vec3(1./2.2));a+=(hh(gl_FragCoord.xy+fract(tm)*61.)-.5)*.018;O=vec4(a,1.);}`);
}
export function resize(w, h) {
  if (P.rt) { P.rt.depthTexture?.dispose(); P.rt.dispose(); P.mips.forEach(m => m.forEach(x => x.dispose())); P.rr.dispose(); } P.w = w; P.h = h;
  P.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: P.msaa, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) }); P.mips = []; P.a0 && [P.a0, P.a1].forEach(x => x.dispose()); const aw = Math.max(2, Math.round(w * .5)), ah = Math.max(2, Math.round(h * .5)); P.a0 = hf(aw, ah); P.a1 = hf(aw, ah); P.u.asp.value = w / h; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); P.mips.push([hf(a, b), hf(a, b)]); } P.rr = hf(w >> 2, h >> 2); P.u.rs.value.set(w, h); P.u.aa.value = P.msaa ? 0 : 1;
}
const s0 = new T.OrthographicCamera(-1, 1, 1, -1, 1, 6000), s1 = new T.OrthographicCamera(-1, 1, 1, -1, 1, 14000); s0.layers.set(LAYER.SHADOW); s1.layers.set(LAYER.SHFAR);
const dm = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
export const SH = { a: null, b: null, last: new T.Vector3(1e9, 0, 0), n: 0, on: true, dyn: [] };
function srt(n) { const r = new T.WebGLRenderTarget(n, n, { type: T.UnsignedByteType, depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); r.depthTexture = new T.DepthTexture(n, n, T.UnsignedIntType); r.depthTexture.compareFunction = T.LessEqualCompare; r.depthTexture.minFilter = r.depthTexture.magFilter = T.LinearFilter; return r; }
export function initShadow() { SH.a = srt(2048); SH.b = srt(2048); U.uSh0.value = SH.a.depthTexture; U.uSh1.value = SH.b.depthTexture; }
const B = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), t0 = new T.Vector3(), t1 = new T.Vector3(), lx = new T.Vector3(), ly = new T.Vector3();
function fit(c, ctr, R, D) { const d = U.uSunDir.value; lx.set(-d.z, 0, d.x).normalize(); ly.crossVectors(d, lx); const tx = 2 * R / 2048, a = Math.round(ctr.dot(lx) / tx) * tx, b = Math.round(ctr.dot(ly) / tx) * tx, e = ctr.dot(d); t0.copy(lx).multiplyScalar(a).addScaledVector(ly, b).addScaledVector(d, e); c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = D; c.up.copy(ly); c.position.copy(t0).addScaledVector(d, D * .55); c.lookAt(t0); c.updateMatrixWorld(); c.updateProjectionMatrix(); return new T.Matrix4().multiplyMatrices(B, c.projectionMatrix).multiply(c.matrixWorldInverse); }
export function shadows(r, scene, ctr, fwd, force) {
  if (!SH.on || !W.shadows) return; SH.n++; if (SH.skip && SH.n % SH.skip && !force && SH.ok) return; SH.ok = 1; const o = r.getRenderTarget(), ov = scene.overrideMaterial; scene.overrideMaterial = dm;
  t1.copy(ctr).addScaledVector(fwd, 260); t1.y = Math.max(20, ctr.y * .5); U.uShM0.value.copy(fit(s0, t1, 380, 3000)); r.setRenderTarget(SH.a); r.clear(); r.render(scene, s0); if (W.tsc) r.render(W.tsc, s0);
  t1.copy(ctr).addScaledVector(fwd, 1100); t1.y = 40; if (force || SH.last.distanceTo(t1) > 160) { SH.last.copy(t1); U.uShM1.value.copy(fit(s1, t1, 2100, 12000)); r.setRenderTarget(SH.b); r.clear(); r.render(scene, s1); }
  scene.overrideMaterial = ov; r.setRenderTarget(o);
}
const sp = new T.Vector3();
export function render(r, scene, cam) {
  r.setRenderTarget(P.rt); r.clear(); r.render(scene, cam);
  let src = P.rt.texture, w = P.w, h = P.h; const m = P.mips;
  for (let i = 0; i < m.length; i++) { P.down.uniforms.t.value = src; P.down.uniforms.p.value.set(1 / w, 1 / h); P.down.uniforms.k.value = i ? 0 : 1; pass(r, P.down, m[i][0]); src = m[i][0].texture; w = m[i][0].width; h = m[i][0].height; }
  let t = m[m.length - 1][0].texture; for (let i = m.length - 2; i >= 0; i--) { P.up.uniforms.t.value = t; P.up.uniforms.b.value = m[i][0].texture; P.up.uniforms.p.value.set(1 / m[i + 1][0].width, 1 / m[i + 1][0].height); P.up.uniforms.w.value = .85; pass(r, P.up, m[i][1]); t = m[i][1].texture; }
  P.u.ry.value = 0; if (P.rays && U.uNight.value < .5) { sp.copy(U.uSunDir.value).multiplyScalar(5000).add(cam.position).project(cam); const f = cam.getWorldDirection(t0).dot(U.uSunDir.value); if (f > .2 && Math.abs(sp.x) < 1.6 && Math.abs(sp.y) < 1.6) { P.ray.uniforms.t.value = m[1][0].texture; P.ray.uniforms.s.value.set(sp.x * .5 + .5, sp.y * .5 + .5); pass(r, P.ray, P.rr); P.u.ry.value = .20 * cur.ray * Math.min(1, (f - .2) * 2) * Math.max(0, 1 - Math.max(0, Math.max(Math.abs(sp.x), Math.abs(sp.y)) - 1) / .6); } }
  P.u.ak.value = 0; if (P.aoOn) { const ty = Math.tan(cam.fov * Math.PI / 360), a = P.ao.uniforms; a.d.value = P.rt.depthTexture; a.pj.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5], cam.near, cam.far); a.rs.value.set(P.a0.width, P.a0.height); pass(r, P.ao, P.a0); P.aob.uniforms.t.value = P.a0.texture; P.aob.uniforms.rs.value.set(P.a0.width, P.a0.height); pass(r, P.aob, P.a1); P.u.ao.value = P.a1.texture; P.u.ak.value = P.aoK; }
  P.u.t.value = P.rt.texture; P.u.b.value = t; P.u.r.value = P.rr.texture; P.u.ex.value = cur.exp; P.u.sat.value = cur.sat; P.u.bl.value = U.uNight.value > .5 ? .16 : .085; pass(r, P.fin, null);
}
