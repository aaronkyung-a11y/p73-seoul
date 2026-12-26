// 나무: 속이 찬 수관 + 줄기 + 가장자리 잎 뭉치(알파 카드). 가까운 타일만 잎 카드를 그린다
import * as T from './three.min.js'; import { CPU } from './env.js';
let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function leaf(g, x, y, l, w, a, v) { g.save(); g.translate(x, y); g.rotate(a); const c = v * 255 | 0; g.fillStyle = `rgb(${c},${c},${c})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w * 1.5, l, 0); g.quadraticCurveTo(0, w * 1.5, -l, 0); g.fill(); g.restore(); }
function tex(c, rep) { const t = new T.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.colorSpace = T.NoColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 2; return t; }
export function leafTex() {
  const N = 256, a = document.createElement('canvas'); a.width = a.height = N; let g = a.getContext('2d', CPU);
  for (let i = 0; i < 230; i++) { const r = Math.pow(R(), .62) * .445 * N, u = R() * 6.283, k = i / 230; leaf(g, N / 2 + Math.cos(u) * r, N / 2 + Math.sin(u) * r, 9 + R() * 8, 4.5 + R() * 3, u + (R() - .5) * 2.4, .34 + .5 * k + .16 * R()); }
  const b = document.createElement('canvas'); b.width = b.height = N; g = b.getContext('2d', CPU); g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 620; i++) { const x = R() * N, y = R() * N, k = i / 620, l = 9 + R() * 8, w = 4.5 + R() * 3, t = R() * 6.283, v = .22 + .56 * k + .2 * R(); for (const dx of [0, -N, N]) for (const dy of [0, -N, N]) if (x + dx > -20 && x + dx < N + 20 && y + dy > -20 && y + dy < N + 20) leaf(g, x + dx, y + dy, l, w, t, v); }
  return [tex(a), tex(b, 1)];
}
export function treeGeo() { // 순서: 성긴 수관 | 줄기 | 촘촘한 수관 | 잎 카드
  const P = [], N = [], C = [], I = []; const put = (p, n, u, v, k, s) => { P.push(...p); N.push(...n); C.push(u, v, k, s); return P.length / 3 - 1; };
  const ball = (nu, nv) => { const o = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const th = i / nu * 6.28318, ph = j / nv * Math.PI, x = Math.sin(ph) * Math.cos(th), y = Math.cos(ph), z = Math.sin(ph) * Math.sin(th), f = nu < 7 ? .93 : .80, k = f + .13 * Math.sin(x * 5.1 + y * 4.3) * Math.cos(z * 4.7 - y * 2.1) + .07 * Math.sin(x * 9 + z * 8); put([x * k, y * k, z * k], [x, y, z], i / nu * 3, j / nv * 1.5, 0, 1); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; if (j) I.push(a, a + 1, b); if (j < nv - 1) I.push(a + 1, b + 1, b); } };
  ball(6, 4); const low = I.length; // 멀리서 쓰는 성긴 수관
  const s0 = P.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i <= 5; i++) { const th = i / 5 * 6.28318, r = j ? .62 : 1; put([Math.cos(th) * r, j ? 1 : 0, Math.sin(th) * r], [Math.cos(th), 0, Math.sin(th)], i / 5, j, 1, 1); }
  for (let i = 0; i < 5; i++) { const a = s0 + i, b = a + 6; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const trunk = I.length; ball(8, 6); const M = 17; for (let i = 0; i < M; i++) { const y = 1 - 2 * (i + .5) / M, r = Math.sqrt(1 - y * y), th = i * 2.39996 + R() * .5, d = new T.Vector3(Math.cos(th) * r, y, Math.sin(th) * r), n = d.clone().add(new T.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(1.5)).normalize(), t = new T.Vector3(R() - .5, R() - .5, R() - .5).cross(n).normalize(), b = n.clone().cross(t), h = .50 + R() * .16, o = d.clone().multiplyScalar(.74 + R() * .16), sh = .8 + R() * .35; const q = []; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = o.clone().addScaledVector(t, u * h).addScaledVector(b, v * h), nn = d.clone().multiplyScalar(1.4).add(p).normalize(); q.push(put(p.toArray(), nn.toArray(), u * .5 + .5, v * .5 + .5, 2, sh)); } I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('aC', new T.BufferAttribute(new Float32Array(C), 4)); g.setIndex(new T.BufferAttribute(new Uint16Array(I), 1)); g.userData = { low, trunk, all: I.length - low }; return g;
}
const PLACE = `
vec3 place(out vec3 n,out float hgt){float s=iP.w,r=iT.y*6.28,ty=iT.x;mat2 M=mat2(cos(r),-sin(r),sin(r),cos(r));vec3 p=position;n=normal;n.xz=M*n.xz;
  float cy=s*(ty>1.5?1.12:ty>.5?1.05:.80);vec3 sz=ty>1.5?vec3(.50,.70,.50):ty>.5?vec3(.62,.60,.62):vec3(.66,.70,.66);sz.xz*=.9+.25*fract(iT.y*17.);
  if(aC.z>.5&&aC.z<1.5){p=vec3(M*p.xz*s*.050*(1.+.5*(1.-p.y)*(1.-p.y)),p.y*cy).xzy;}
  else{p.xz=M*p.xz;p*=sz*s;p.y+=cy;}
  hgt=clamp(p.y/(cy+sz.y*s),0.,1.);
  float sw=sin(uTime*1.3+iP.x*.1+iP.z*.07)*.016+sin(uTime*3.7+iP.z*.3+position.x*3.+position.y*5.)*.006*step(1.5,aC.z);p.x+=sw*p.y;p.z+=sw*.6*p.y;return p+iP.xyz;}`;
export function treeMats(mat) {
  const [lf, cp] = leafTex(); const u = { uLeaf: { value: lf }, uCarp: { value: cp } };
  const mk = near => mat({
    u, side: near ? T.DoubleSide : T.FrontSide, d: near ? { CARDS: 1 } : {},
    vs: `in vec4 iP;in vec3 iT;in vec4 aC;out vec3 vP;out vec3 vN;out vec3 vC;out vec4 vU;out float vA;${PLACE}
void main(){vec3 n;float h;vec3 w=place(n,h);vP=w;vN=normalize(n);vA=h;vU=aC;float ty=iT.x;
  vC=ty<.5?mix(vec3(.050,.080,.024),vec3(.14,.125,.032),iT.z):ty<1.5?mix(vec3(.075,.108,.027),vec3(.21,.105,.026),iT.z*iT.z):mix(vec3(.47,.31,.026),vec3(.25,.25,.042),iT.z);
  if(ty<.5&&iT.z>.90)vC=vec3(.25,.078,.022);vC*=aC.w;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fs: `in vec3 vP;in vec3 vN;in vec3 vC;in vec4 vU;in float vA;uniform sampler2D uLeaf,uCarp;void main(){vec3 V=normalize(uCam-vP);vec3 N=normalize(vN),a;float ao,tr=1.;
  if(vU.z>1.5){
#ifdef CARDS
    vec2 g=max(abs(dFdx(vU.xy)),abs(dFdy(vU.xy)))*256.;float lod=max(0.,log2(max(max(g.x,g.y),1.)));vec4 t=texture(uLeaf,vU.xy);if(t.a*(1.+lod*.35)<.45)discard;float l=t.r/max(t.a,.3);
    N=normalize(N+(vec3(h21(floor(vU.xy*18.)),h21(floor(vU.xy*18.)+3.),h21(floor(vU.xy*18.)+7.))-.5)*.7);a=vC*(.35+1.15*l);ao=mix(.55,1.12,vA)*(.55+.55*l);
#else
    discard;
#endif
  }else if(vU.z>.5){a=vec3(.105,.080,.058)*(.7+.6*vn(vec2(vU.x*22.,vP.y*2.2)));ao=.35+.45*(1.-vU.y);tr=0.;}
  else{float l=texture(uCarp,vU.xy).r;
#ifndef CARDS
    if(dot(normalize(vN),V)<.50*(1.05-l))discard;
#endif
    float n=vn(vP.xz*1.1+vP.y*1.3);
#ifdef CARDS
    a=vC*(.18+.95*l);ao=mix(.30,.80,vA)*(.45+.6*l);
#else
    a=vC*(.30+1.15*l)*(.8+.4*n);ao=mix(.42,1.05,vA)*(.5+.6*l);
#endif
    N=normalize(N+vec3(l-.5,n-.5,vn(vP.zy*2.9)-.5)*.9);}
  if(uSnow>.01){float k=uSnow*smoothstep(-.05,.75,N.y+(vA-.55)*.5)*(vU.z>.5&&vU.z<1.5?.25:.88);a=mix(a,vec3(.72,.76,.83),k);tr*=1.-k*.8;ao=mix(ao,1.,k*.5);}else a*=1.-.18*uWet;
  float sh=shadow(vP+N*.35,N);vec3 c=pbr(a,.92,0.,N,V,vP,sh,ao);float bk=pow(max(dot(-V,uSunDir),0.),3.)*.40+.16*max(0.,-dot(N,uSunDir)+.2);c+=a*vec3(1.05,1.1,.7)*uSunCol*bk*sh*tr;
  if(uNight>.05)c+=a*vec3(1.,.62,.3)*uNight*.25*(1.-vA);O=vec4(aerial(c,vP),1.);}` });
  const dep = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { uTime: { value: 0 } }, side: T.DoubleSide, colorWrite: false, vertexShader: `precision highp float;in vec4 iP;in vec3 iT;in vec4 aC;uniform float uTime;${PLACE}
void main(){vec3 n;float h;vec3 w=place(n,h);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, fragmentShader: 'precision mediump float;out vec4 O;void main(){O=vec4(1.);}' });
  return { near: mk(1), far: mk(0), dep };
}
