/* HDR 렌더 경로: 장면 → 블룸 → 빛줄기 → 톤매핑/색보정, 그리고 그림자 지도 */
import * as T from './three.min.js';
import { U, cur } from './env.js';
import { W, LAYER } from './world.js';
import { pass } from './water.js';
const VQ = 'out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const raw = (u, fs) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: VQ, fragmentShader: 'precision highp float;in vec2 vUv;out vec4 O;\n' + fs, depthTest: false, depthWrite: false });
export const P = { rt: null, mips: [], w: 0, h: 0, msaa: 4, rays: true, u: null };
const hf = (w, h, o) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
export function initPost() {
  P.down = raw({ t: { value: null }, p: { value: new T.Vector2() }, k: { value: 0 } }, `uniform sampler2D t;uniform vec2 p;uniform float k;vec3 s(vec2 o){vec3 c=texture(t,vUv+o*p).rgb;c=min(c,vec3(60.));return k>.5?c/(1.+max(c.r,max(c.g,c.b))*.25):c;}
void main(){vec3 a=s(vec2(0))*4.+s(vec2(-1,-1))*1.+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1))+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2))+s(vec2(0,-2)))*1.;a/=12.;if(k>.5){float l=dot(a,vec3(.3,.6,.1));a*=smoothstep(.75,2.4,l);}O=vec4(a,1.);}`);
  P.up = raw({ t: { value: null }, b: { value: null }, p: { value: new T.Vector2() }, w: { value: .7 } }, `uniform sampler2D t,b;uniform vec2 p;uniform float w;void main(){vec3 c=vec3(0);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){float g=(i==0?2.:1.)*(j==0?2.:1.);c+=g*texture(t,vUv+vec2(i,j)*p).rgb;}O=vec4(c/16.*w+texture(b,vUv).rgb,1.);}`);
  P.ray = raw({ t: { value: null }, s: { value: new T.Vector2() } }, `uniform sampler2D t;uniform vec2 s;void main(){vec2 d=(s-vUv)/22.;vec2 u=vUv;vec3 c=vec3(0);float w=1.,k=0.;for(int i=0;i<22;i++){vec3 a=min(texture(t,u).rgb,vec3(6.));c+=a*w;k+=w;w*=.93;u+=d;}O=vec4(c/k,1.);}`);
  P.u = { t: { value: null }, b: { value: null }, r: { value: null }, ex: { value: 1 }, sat: { value: 1 }, tint: { value: cur.tint }, bl: { value: .10 }, ry: { value: 0 }, tm: U.uTime, sp: { value: 0 }, dm: { value: 0 }, fl: { value: 0 }, rs: { value: new T.Vector2() }, c: { value: new T.Vector2(.5, .5) }, em: { value: 0 }, aa: { value: 0 } };
  P.fin = raw(P.u, `uniform sampler2D t,b,r;uniform float ex,sat,bl,ry,tm,sp,dm,fl,em;uniform vec3 tint;uniform vec2 rs,c;uniform float aa;
float lm(vec3 c){float l=dot(c,vec3(.3,.59,.11))*ex;return l/(1.+l);}
vec3 fx(vec2 u){vec2 p=1./rs;vec3 m=texture(t,u).rgb;float M=lm(m),a=lm(texture(t,u+vec2(-1,-1)*p).rgb),b=lm(texture(t,u+vec2(1,-1)*p).rgb),c1=lm(texture(t,u+vec2(-1,1)*p).rgb),d=lm(texture(t,u+vec2(1,1)*p).rgb);float mn=min(M,min(min(a,b),min(c1,d))),mx=max(M,max(max(a,b),max(c1,d)));if(mx-mn<max(.03,mx*.10))return m;vec2 g=vec2(-((a+b)-(c1+d)),(a+c1)-(b+d));float r=max((a+b+c1+d)*.03,.008),k=1./(min(abs(g.x),abs(g.y))+r);g=clamp(g*k,-8.,8.)*p;vec3 A=.5*(texture(t,u+g*(1./3.-.5)).rgb+texture(t,u+g*(2./3.-.5)).rgb),B=A*.5+.25*(texture(t,u-g*.5).rgb+texture(t,u+g*.5).rgb);float l=lm(B);return l<mn||l>mx?A:B;}
vec3 tmap(vec3 x){x*=ex;const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(B*x,0.,1.);}
float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 u=vUv,d=u-c;float r2=dot(d,d);vec3 a;
  if(sp>.01){a=vec3(0);float j=hh(u*rs+tm)*.5;for(int i=0;i<7;i++){float k=(float(i)+j)/7.*sp*.075*smoothstep(.01,.35,r2*2.);a+=texture(t,u-d*k).rgb;}a/=7.;}
  else a=aa>.5?fx(u):texture(t,u).rgb;
  if(dm>.01||em>.01){float k=.005*(dm+em)*(r2*3.+.1);vec3 o=texture(t,u).rgb;a.r=max(0.,a.r+texture(t,u+d*k).r-o.r);a.b=max(0.,a.b+texture(t,u-d*k).b-o.b);}
  a+=texture(b,u).rgb*bl;if(ry>.001)a+=texture(r,u).rgb*ry;
  a*=1.-smoothstep(.28,1.05,length(vUv-.5)*1.12)*.42;a=tmap(a*tint);
  float l=dot(a,vec3(.2126,.7152,.0722));a=mix(vec3(l),a,sat);a=mix(a,a*a*(3.-2.*a),.22);
  a=mix(a,vec3(.75,.04,.02),dm*smoothstep(.30,.85,length(vUv-.5))*.34);a+=fl;
  a=pow(max(a,0.),vec3(1./2.2));a+=(hh(gl_FragCoord.xy+fract(tm)*61.)-.5)*.018;O=vec4(a,1.);}`);
}
export function resize(w, h) {
  if (P.rt) { P.rt.dispose(); P.mips.forEach(m => m.forEach(x => x.dispose())); P.rr.dispose(); } P.w = w; P.h = h;
  P.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: P.msaa, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); P.mips = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); P.mips.push([hf(a, b), hf(a, b)]); } P.rr = hf(w >> 2, h >> 2); P.u.rs.value.set(w, h); P.u.aa.value = P.msaa ? 0 : 1;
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
  P.u.ry.value = 0; if (P.rays && U.uNight.value < .5) { sp.copy(U.uSunDir.value).multiplyScalar(5000).add(cam.position).project(cam); const f = cam.getWorldDirection(t0).dot(U.uSunDir.value); if (f > .2 && Math.abs(sp.x) < 1.6 && Math.abs(sp.y) < 1.6) { P.ray.uniforms.t.value = m[1][0].texture; P.ray.uniforms.s.value.set(sp.x * .5 + .5, sp.y * .5 + .5); pass(r, P.ray, P.rr); P.u.ry.value = .20 * Math.min(1, (f - .2) * 2) * Math.max(0, 1 - Math.max(0, Math.max(Math.abs(sp.x), Math.abs(sp.y)) - 1) / .6); } }
  P.u.t.value = P.rt.texture; P.u.b.value = t; P.u.r.value = P.rr.texture; P.u.ex.value = cur.exp; P.u.sat.value = cur.sat; P.u.bl.value = U.uNight.value > .5 ? .16 : .085; pass(r, P.fin, null);
}
