/* 서울 도시: 지형, 건물, 도로, 나무, 하늘, 타일 스트리밍 */
import * as T from './three.min.js';
import { COMMON, SHADOW, LIGHT } from './glsl.js';
import { treeGeo, treeMats } from './tree.js';
import { U, CPU } from './env.js';
import { CU, CLOUD } from './clouds.js';
const G = self.SeoulGeo;
export const LAYER = { MAIN: 0, SHADOW: 1, REFLECT: 2, SHFAR: 3 };
const mat = (o) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...CU, ...(o.u || {}) }, defines: { ...(W.shadows ? { SHADOWS: 1 } : {}), ...(o.d || {}) }, vertexShader: COMMON + o.vs, fragmentShader: COMMON + CLOUD + SHADOW + LIGHT + 'out vec4 O;\n' + o.fs, side: o.side ?? T.FrontSide, transparent: !!o.tr, depthWrite: o.dw ?? true, polygonOffset: !!o.po, polygonOffsetFactor: o.po || 0, polygonOffsetUnits: o.po || 0, blending: o.bl ?? T.NormalBlending });
export const W = { D: null, shadows: true, R1: 2600, R0: 800, treeR: 620, cardR: 120, roadR: 2800, mats: {}, near: new Map(), far: [], roads: new Map(), trees: new Map(), fill: 2, scene: null, clear: [], pend: 0 };
export { mat as makeMat };

/* ---------- 읽기 ---------- */
export async function load(progress) {
  const get = async (u, w) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); if (!r.body) return new Uint8Array(await r.arrayBuffer()); const rd = r.body.getReader(), ch = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; progress(w, value.length); } const o = new Uint8Array(n); let p = 0; for (const c of ch) { o.set(c, p); p += c.length; } return o; };
  const img = async u => { const b = await get(u, u); const bl = new Blob([b], { type: u.endsWith('webp') ? 'image/webp' : 'image/jpeg' }); if (self.createImageBitmap) try { return await createImageBitmap(bl, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch (e) { } return await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(bl); }); };
  const [txt, mask, sn, sf] = await Promise.all([get('data/city.txt', 'city'), img('data/mask.webp'), img('data/sat_near.jpg'), img('data/sat_far.jpg')]);
  // base64 → gzip → 원본
  const T64 = new Uint8Array(123); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => T64[c.charCodeAt(0)] = i);
  let L = txt.length; while (txt[L - 1] === 61 || txt[L - 1] === 10) L--; const o = new Uint8Array((L * 3) >> 2); let p = 0;
  for (let i = 0; i < L; i += 4) { const a = T64[txt[i]], b = T64[txt[i + 1]], c = T64[txt[i + 2] || 65], d = T64[txt[i + 3] || 65]; o[p++] = (a << 2) | (b >> 4); if (p < o.length) o[p++] = ((b & 15) << 4) | (c >> 2); if (p < o.length) o[p++] = ((c & 3) << 6) | d; }
  const buf = await new Response(new Blob([o]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  W.D = G.decode(buf);
  const cv = document.createElement('canvas'); cv.width = mask.width; cv.height = mask.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(mask, 0, 0); W.mask = g.getImageData(0, 0, cv.width, cv.height).data; W.MW = cv.width; W.MH = cv.height; cv.width = 1;
  const tex = (im, mip) => { const t = new T.Texture(im); t.flipY = false; t.generateMipmaps = mip; t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.colorSpace = T.NoColorSpace; t.needsUpdate = true; return t; };
  W.tMask = tex(mask, true); W.tNear = tex(sn, true); W.tFar = tex(sf, true);
  return buf;
}
export const maskAt = (x, z, c) => { const i = ((x - G.X0) / 5) | 0, j = ((z - G.Z0) / 5) | 0; return i < 0 || j < 0 || i >= W.MW || j >= W.MH ? 0 : W.mask[(j * W.MW + i) * 4 + c]; };
export const hAt = (x, z) => W.D.hAt(x, z);
export const isWater = (x, z) => maskAt(x, z, 2) > 127;

/* ---------- 워커 ---------- */
const jobs = new Map(); let wid = 0, wk = [], wi = 0;
export function startWorkers(buf, n = 2) {
  const code = 'js/worker.js'; const ps = [];
  for (let i = 0; i < n; i++) { const w = new Worker(code); wk.push(w); ps.push(new Promise((ok, no) => { w.onerror = e => no(new Error('worker ' + e.message)); w.onmessage = e => { const m = e.data; if (m.t === 'ready') ok(); else if (m.t === 'done') { const f = jobs.get(m.id); jobs.delete(m.id); W.pend--; f && f(m.r); } }; })); w.postMessage({ t: 'init', buf: buf.slice(0), mask: W.mask, mw: W.MW, mh: W.MH, clear: W.clear }); }
  return Promise.all(ps);
}
const ask = (m) => new Promise(ok => { m.id = ++wid; jobs.set(m.id, ok); W.pend++; wk[(m.t === 'near' || m.t === 'tree' ? m.k + (m.k / 50 | 0) : wi++) % wk.length].postMessage(m); }); /* 같은 칸은 늘 같은 일꾼에게: 빈 땅 계산을 다시 쓴다 */

/* ---------- 간판 ---------- */
function signTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d', CPU);
  const w = ['약국', '치과의원', '노래연습장', '부동산', '김밥', '피시방', '호프', '영어학원', '편의점', '카페', '미용실', '한의원', '당구장', '분식', '치킨', '세탁소', '안경', '떡볶이', '국밥', '내과', '피부과', '태권도', '수학학원', '문구', '은행', '족발', '횟집', '냉면', '헬스', '삼겹살', '빵집', '꽃집', '서점', '사진관', '커피', '설렁탕', '정형외과', '필라테스', '만화카페', '독서실', '순대국', '갈비', '칼국수', '중화요리', '스터디', '만두', '이비인후과', '소아과', '공인중개', '마트', '찜질방', '포차', '곱창', '돈까스', '초밥', '요가', '네일', '철물점', '한정식', '옷수선', '열쇠', '감자탕', '해장국', '보쌈'];
  const bg = ['#c4161c', '#f4f2ea', '#123f8c', '#f2c200', '#0c7a3d', '#ffffff', '#1b1b1d', '#e8590c', '#7a1f6b', '#f7f7f7', '#0a6ebd', '#b3001b', '#ffd43b', '#2b2b2b', '#e9ecef', '#d6336c'];
  for (let i = 0; i < 64; i++) { const x = (i % 4) * 256, y = (i >> 2) * 64, b = bg[(i * 7 + (i >> 3)) % 16]; g.fillStyle = b; g.fillRect(x, y, 256, 64); const l = parseInt(b.slice(1), 16), lum = ((l >> 16) & 255) * .3 + ((l >> 8) & 255) * .59 + (l & 255) * .11; g.fillStyle = lum > 140 ? ['#b3001b', '#123f8c', '#1b1b1d', '#0c5c30'][i % 4] : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 46; g.font = `900 ${s}px "Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif`; const m = g.measureText(w[i]).width; if (m > 226) g.font = g.font.replace(s + 'px', Math.floor(s * 226 / m) + 'px'); g.fillText(w[i], x + 128, y + 34); }
  const t = new T.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; t.colorSpace = T.NoColorSpace; return t;
}
function digitTex() { const c = document.createElement('canvas'); c.width = 640; c.height = 96; const g = c.getContext('2d', CPU); g.fillStyle = '#000'; g.fillRect(0, 0, 640, 96); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 92px Arial,sans-serif'; for (let i = 0; i < 10; i++) g.fillText(i, i * 64 + 32, 52); const t = new T.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.colorSpace = T.NoColorSpace; return t; }

/* ---------- 밤거리 불빛 지도: 실제 도로마다 가로등 띠를 긋는다 (20 m/픽셀) ---------- */
function glowTex() {
  const w = 1250, h = 750, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', CPU), D = W.D, sx = w / 25000, L = [[0, 1.5, 235], [1, 1.4, 225], [2, 1.2, 180], [3, 1.0, 120], [4, .9, 150], [5, .8, 60]]; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; const P = L.map(() => new Path2D());
  for (let t = 0; t < G.TX * G.TZ; t++) for (let i = D.r.o0[t]; i < D.r.o0[t + 1]; i++) { const k = Math.min(5, D.r.cl[i] & 15), v = G.rVerts(D, i, t), p = P[k]; for (let j = 0; j < v.length; j += 3) { const x = (v[j] - G.X0) * sx, y = (v[j + 2] - G.Z0) * sx; j ? p.lineTo(x, y) : p.moveTo(x, y); } }
  L.forEach(([k, lw, a], i) => { g.lineWidth = lw; g.strokeStyle = k < 4 ? `rgb(${a * .35 | 0},${a},0)` : `rgb(${a},${a * .12 | 0},0)`; g.stroke(P[i]); });
  const t = new T.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.colorSpace = T.NoColorSpace; return t;
}
/* ---------- 재질 ---------- */
export function buildMaterials() {
  W.tiles = new Uint8Array(25 * 15 * 4); const tt = new T.DataTexture(W.tiles, 25, 15, T.RGBAFormat, T.UnsignedByteType); tt.minFilter = tt.magFilter = T.NearestFilter; tt.needsUpdate = true; W.uT = { value: tt }; W.uH = { value: 1 }; W.uM = { uMask: { value: null }, uSat: { value: null }, uSatF: { value: null } }; // 지도 그림은 다 내려받은 뒤 initWorld에서 끼운다
  const M = W.mats;
  M.bld = mat({
    u: { uSign: { value: signTex() }, uDig: { value: digitTex() }, uTiles: W.uT, uHide: W.uH, uFar: { value: 0 } }, // 가까운 것과 먼 것은 값(uFar)만 다르다: 정의를 나누면 같은 코드를 두 번 번역하게 된다
    vs: `in vec4 aW;in vec4 aN;in vec4 aC;uniform sampler2D uTiles;uniform float uHide,uFar;
out vec3 vP;out vec2 vUV;flat out vec4 vD;flat out vec3 vN;flat out vec4 vS;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vUV=aW.xy*.1;vD=vec4(aW.zw*.1,aN.w,aC.y);vN=normalize(aN.xyz);float s=aC.x;vS=vec4(mod(s,16.),floor(s/16.),aC.z,0.);gl_Position=projectionMatrix*viewMatrix*w;
  if(uFar>.5){float k=aC.w-1.;vec2 b=floor((modelMatrix[3].xz-vec2(-11500.,-7500.))/5000.);ivec2 c=ivec2(b)*5+ivec2(int(mod(k,5.)),int(floor(k/5.)));if(uHide>.5&&texelFetch(uTiles,c,0).r>.5)gl_Position=vec4(2.,2.,2.,1.);}
}`,
    fs: `in vec3 vP;in vec2 vUV;flat in vec4 vD;flat in vec3 vN;flat in vec4 vS;uniform sampler2D uSign,uDig;
float bx(float f,float a,float b,float w){return clamp((f-a)/w+.5,0.,1.)*clamp((b-f)/w+.5,0.,1.);}
vec3 pal(float s,float r){
  if(s<.5){return r<.45?vec3(.70,.68,.64):r<.7?vec3(.62,.60,.57):r<.85?vec3(.58,.55,.50):vec3(.52,.53,.55);}
  if(s<1.5){return r<.35?vec3(.30,.33,.37):r<.6?vec3(.42,.41,.39):r<.8?vec3(.20,.22,.25):vec3(.50,.47,.42);}
  if(s<2.5){return r<.34?vec3(.34,.17,.12):r<.52?vec3(.42,.25,.18):r<.72?vec3(.60,.55,.47):r<.88?vec3(.50,.47,.43):vec3(.64,.62,.58);}
  if(s<3.5){return r<.25?vec3(.52,.49,.45):r<.45?vec3(.38,.36,.35):r<.6?vec3(.60,.57,.52):r<.75?vec3(.36,.24,.19):r<.9?vec3(.30,.32,.35):vec3(.66,.65,.62);}
  if(s<4.5)return r<.5?vec3(.62,.57,.49):vec3(.56,.40,.31);
  if(s<5.5)return r<.5?vec3(.46,.48,.50):vec3(.55,.54,.52);
  return vec3(.66,.62,.54);
}
void main(){
  vec3 V=normalize(uCam-vP),N=vN;float st=vS.x,sd=vD.w/255.,ro=vS.y,kind=vD.z,L=vD.x,H=vD.y,sz=vS.z/2.5;
  float dist=distance(uCam,vP);vec3 alb=pal(st,sd),em=vec3(0);float rough=.82,metal=0.,ao=1.,gl=0.;
  if(kind>5.5){ // 먼 저층 동네
    float d=vD.y*.1,a=sd*6.28;vec2 q=N.y>.5?mat2(cos(a),sin(a),-sin(a),cos(a))*vP.xz:vec2(vUV.x+sd*90.,0.),g=q/vec2(13.,12.),i=floor(g),f=abs(fract(g)-.5);float fw=max(length(dFdx(g)),length(dFdy(g))),r=h21(i+floor(sd*77.)),on=step(r,.35+d*.9),bk=smoothstep(.45,.45-max(fw,.05),f.x)*(N.y>.5?smoothstep(.45,.45-max(fw,.05),f.y):1.)*on,fd=smoothstep(.55,1.6,fw);float c=h11(r*91.+3.);
    vec3 rf=N.y>.5?(c<.24?vec3(.115,.27,.165):c<.52?vec3(.38,.37,.35):c<.72?vec3(.53,.52,.50):c<.88?vec3(.36,.19,.13):vec3(.20,.21,.22)):(c<.5?vec3(.40,.24,.17):vec3(.52,.48,.42));vec3 av=N.y>.5?vec3(.31,.30,.26):vec3(.42,.34,.27);
    float cv=.80*(.35+d*.9);alb=mix(mix(vec3(.10,.10,.10),rf*(.8+.4*h11(r*37.)),bk),mix(vec3(.10,.10,.10),av,clamp(cv,0.,.85)),fd);ao=mix(.55+.45*bk,.86,fd);if(N.y<.5)ao*=.45+.55*smoothstep(-1.,7.,vUV.y);rough=.9;
    if(uNight>.05){float w=step(.80,h21(floor(q/5.)+3.))*on;em+=vec3(1.,.70,.40)*uNight*mix(w*.55,.10*cv,smoothstep(.6,2.,fw*2.4))*(N.y>.5?.5:1.);em+=alb*uNight*cityL(vP)*.7;}
  }else if(kind<.5||kind>2.5){
    float u=vUV.x,v=vUV.y;float px=max(length(vec2(dFdx(u),dFdy(u))),1e-3),py=max(length(vec2(dFdx(v),dFdy(v))),1e-3);
    {float bh=h11(sd*913.+H*.37);alb*=(.80+.38*bh)*mix(vec3(1.06,1.,.92),vec3(.93,1.,1.06),h11(bh*77.));}
    ao=mix(.40,1.,smoothstep(-2.,18.,v))*mix(.93,1.,vn(vec2(u*.35+sd*90.,v*.12)));
    float streak=vn(vec2(u*1.7+sd*50.,v*.05));alb*=.90+.16*streak*smoothstep(H,H*.4,v);
    if(kind>2.5){alb*=.92;if(kind>4.5){float c=h11(sd*77.);alb=c<.30?vec3(.62):c<.52?vec3(.035):c<.70?vec3(.26,.27,.28):c<.80?vec3(.44,.15,.03):c<.88?vec3(.05,.12,.30):vec3(.36,.05,.04);rough=.34;if(N.y<.5&&v>.93&&v<1.4){alb=vec3(.02,.024,.028);rough=.12;}ao=.55+.45*smoothstep(0.,.9,v);}else if(kind>3.5)alb=vS.z<1.5?vec3(.75,.52,.06):vec3(.08,.26,.52);}
    else if(v>.2&&v<H-.4){
      float fh=st<.5?2.9:st<1.5?3.9:st<3.5?3.4:3.6,bw=st<.5?3.9:st<1.5?1.55:st<2.5?3.1:st<3.5?2.6:3.2;
      float top=H-(st<.5?.9:.7);float nf=max(1.,floor(top/fh+.4)),fy=v/top*nf,fl=floor(fy),ff=fract(fy);fh=top/nf;
      float nb=max(1.,floor(L/bw+.5)),bxx=u/L*nb,bi=floor(bxx),bf=fract(bxx);bw=L/nb;
      float wx=px/bw,wy=py/fh,fx=smoothstep(.38,1.05,wx),fz=smoothstep(.38,1.05,wy),fade=max(fx,fz);
      float id=h21(vec2(bi+sd*311.,fl+sd*71.)),id2=h11(id*91.7+3.);
      float win=0.,cov=.3;vec3 frame=alb;float jit=.012;
      if(st<.5){ // 아파트
        bool gable=L<17.&&sz>14.;
        if(gable){win=0.;cov=0.;
          float band=smoothstep(.0,.3,abs(u/L-.5)-.30);alb=mix(alb,alb*vec3(.72,.70,.72),(1.-band)*step(.35,sd));
          float nh=4.6,nv=v-(H-10.);float nu=(u-(L*.5-4.2))/2.8;
          if(nv>0.&&nv<nh&&nu>0.&&nu<3.&&H>25.){float num=101.+floor(sd*37.);float d=nu<1.?floor(num/100.):nu<2.?mod(floor(num/10.),10.):mod(num,10.);float t=texture(uDig,vec2((d+fract(nu))/10.,1.-nv/nh)).r;alb=mix(alb,sd<.5?vec3(.16,.20,.30):vec3(.30,.16,.12),t);}
        }else{
          float pr=mod(bi,3.);float lo=pr<1.5?.14:.30,hi=pr<1.5?.96:.80,sl=pr<1.5?.06:.22;
          win=mix(bx(ff,lo,hi,wy),hi-lo,fz)*mix(bx(bf,sl,1.-sl,wx),1.-2.*sl,fx);cov=(hi-lo)*(1.-2.*sl);
          float mul=bx(fract(bf*(pr<1.5?3.:2.)),.05,1.,wx*3.);win*=mix(mul,.95,fx);
          alb=mix(alb,alb*.80,bx(ff,0.,.10,wy)*(1.-fade));
          float strip=step(.62,h11(floor(bi/3.)+sd*17.))*step(.3,sd);alb=mix(alb,alb*vec3(.66,.67,.72),strip);
          if(v<fh*1.05)alb*=.72;
        }
      }else if(st<1.5){ // 유리 커튼월
        float glassy=sd<.62?1.:0.;
        if(glassy>.5){win=mix(bx(ff,.05,.97,wy),.92,fz)*mix(bx(bf,.03,.985,wx),.955,fx);cov=.90;float sp=bx(ff,.0,.24,wy);win*=1.-.45*mix(sp,.24,fz);frame=alb*.8;}
        else{win=mix(bx(ff,.26,.86,wy),.6,fz)*mix(bx(bf,.10,.90,wx),.8,fx);cov=.50;}
        jit=.02;
      }else if(st<2.5){win=mix(bx(ff,.34,.80,wy),.46,fz)*mix(bx(bf,.26,.76,wx)*step(.16,id2),.42,fx);cov=.20;alb=mix(alb,alb*.86+.03,bx(ff,.0,.07,wy)*(1.-fade));
        if(v<fh&&sd>.35){alb*=.42;win=0.;} }
      else if(st<3.5){win=mix(bx(ff,.30,.88,wy),.58,fz)*mix(bx(bf,.06,.95,wx),.89,fx);cov=.52;
        // 간판
        float sb=max(1.,floor(L/5.2+.5)),su=u/L*sb,si=floor(su),sf=fract(su);float fk=h21(vec2(si+sd*133.,fl*3.+sd*57.));
        if(fl<5.5&&fk>(fl<1.5?.12:.45)&&L>5.){float a=bx(ff,.0,.27,wy)*bx(sf,.04,.96,px/(L/sb));float idx=floor(h11(fk*77.+si)*64.);vec2 suv=(vec2(mod(idx,4.),floor(idx/4.))+vec2(clamp((sf-.04)/.92,.02,.98),clamp(1.-ff/.27,.03,.97)))*vec2(.25,.0625);
          vec3 s=textureGrad(uSign,suv,vec2(dFdx(u),dFdy(u)).xx*0.+vec2(px/(L/sb)*.25,0.),vec2(0.,wy/.27*.0625)).rgb;s*=s;alb=mix(alb,s*.85,a);win*=1.-a;em+=s*a*(uNight*1.9);rough=mix(rough,.45,a);}
      }else if(st<4.5){win=mix(bx(ff,.32,.82,wy),.5,fz)*mix(bx(bf,.08,.92,wx),.84,fx);cov=.42;}
      else if(st<5.5){alb*=.88+.12*step(.5,fract(u*1.4))*(1.-smoothstep(.2,.6,px*1.4));win=step(.6,ff)*bx(bf,.1,.9,wx)*step(.4,id2);cov=.12;}
      else{float col=bx(bf,.0,.09,wx);alb=mix(alb,vec3(.20,.11,.07),max(col,bx(ff,.0,.06,wy)));win=bx(ff,.3,.85,wy)*bx(bf,.3,.75,wx)*step(.5,id2);cov=.15;}
      gl=win;
      vec3 g=vec3(.030,.036,.042);if(st<1.5&&st>.5){float q=h11(sd*531.);g=q<.30?vec3(.012,.026,.040):q<.52?vec3(.030,.026,.018):q<.72?vec3(.012,.032,.028):vec3(.024,.027,.031);}
      float cur=step(.55,id2)*(st<1.5&&st>.5?.25:.8);g=mix(g,vec3(.20,.19,.17)*(.5+id),cur*(1.-fade*.7)*.7);
      if(st<.5||st>1.5)g*=1.-.62*smoothstep(.55,.92,ff)*(1.-fade);
      alb=mix(frame*(st<1.5&&st>.5?1.:1.)*(alb/max(frame,vec3(.01))),g,win);
      rough=mix(rough,.10+.10*id2,win);
      N=normalize(vN+win*(1.-fade)*jit*vec3(id-.5,(id2-.5)*.7,h11(id*13.)-.5)*2.);
      if(uNight>.05){
        float occ=st<.5?.46:st<1.5?.42:st<2.5?.34:st<3.5?.5:st<4.5?.18:.10;float fr=h21(vec2(fl,sd*991.));
        if(st>.5&&st<1.5)occ=fr<.35?.88:.16;
        // 한 층을 몇 칸씩 묶어 켠다(사무실). 집은 칸마다 다르다
        float grp=st>.5&&st<1.5?h21(vec2(floor(bi/5.)+sd*71.,fl+sd*13.)):h11(id*37.+sd*5.);float on=step(1.-occ,grp)*step(.10,h11(id*51.));float cg=step(1.-occ,h21(vec2(floor(bxx*.25)+sd*71.,floor(fy*.34)+sd*13.))),f2=smoothstep(1.1,3.2,max(wx*.25,wy*.34));float m=mix(on*(.35+.75*id2),mix(cg*.95,occ*.55,f2)*(.55+.9*h11(sd*37.+H)),fade);
        float hu=h11(st<1.5&&st>.5?fr*19.+sd*7.:id*7.7);vec3 lc=st>.5&&st<1.5?mix(vec3(1.,.80,.56),vec3(.72,.88,1.),smoothstep(.35,.75,hu)):mix(vec3(1.,.62,.30),vec3(1.,.90,.74),step(.55,hu));
        float inn=mix(.28+1.05*smoothstep(.15,.95,ff)*(.92+.08*sin(bf*11.+id*40.)),.8,fz);
        em+=lc*m*win*inn*(st>.5&&st<1.5?1.55:1.75)*smoothstep(.05,1.,uNight);
      }
    }
    if(uNight>.05)em+=alb*uNight*cityL(vP+vN*9.)*(2.3*exp(-max(v,0.)*.085)+.10);
    if(uNight>.5&&H>70.&&v>H-1.6&&kind<.5)em+=(sd<.45?vec3(.35,.8,1.7):sd<.75?vec3(1.7,.85,.30):vec3(1.3,1.35,1.4))*1.6*step(.3,sd);
  }else if(kind<1.5){ // 평지붕
    vec2 q=vP.xz;float n=vn(q*.55)*.6+vn(q*2.3)*.4,fw=max(length(dFdx(q)),length(dFdy(q)));
    alb=ro<.5?vec3(.40,.39,.37):ro<1.5?vec3(.22,.22,.23):ro<2.5?vec3(.115,.27,.165):ro<3.5?vec3(.53,.53,.515):ro<4.5?vec3(.12,.19,.29):ro<5.5?vec3(.40,.19,.13):vec3(.52,.47,.39);
    alb*=.70+.55*n;if(ro>1.5&&ro<2.5)alb=mix(alb,vec3(.33,.36,.31),smoothstep(.55,.85,vn(q*.23+sd*40.)));
    float sm=max(bx(fract(q.x*.25+sd),.0,.02,fw*.25),bx(fract(q.y*.25+sd),.0,.02,fw*.25));alb*=1.-.22*sm;rough=.88;ao=.96;
    {float fd=smoothstep(1100.,500.,dist);if(fd>0.){vec2 g=q/7.7+sd*31.,i=floor(g),f=fract(g);float r=h21(i);if(r>.60){vec2 c0=.3+.4*h22(i+3.),s=.07+.13*h22(i+9.);float w=fw/7.7+.004;vec2 a=abs(f-c0)-s,b=abs(f+uSunDir.xz/max(uSunDir.y,.4)*.17-c0)-s;float bm=clamp(.5-max(a.x,a.y)/w,0.,1.),bs=clamp(.5-max(b.x,b.y)/w,0.,1.);alb=mix(alb,alb*.42,bs*(1.-bm)*.8*fd*(1.-uNight));float fin=.85+.15*sin((f.x-c0.x)*190.)*smoothstep(.02,.006,w);alb=mix(alb,vec3(.40,.41,.42)*(.55+.8*h11(r*77.))*fin,bm*fd);}
      float st2=vn(q*.09+sd*17.);alb*=.82+.36*st2;}}
    if(uNight>.05)em+=alb*uNight*(cityL(vP)*.30*exp(-H*.03)+.008);
  }else{ // 기와
    float w=length(vec2(dFdx(vUV.x),dFdy(vUV.x)));float s=abs(fract(vUV.x*2.1)-.5)*2.;float r=smoothstep(.25,.8,s);float f=smoothstep(.2,.7,w*2.1);
    alb=mix(mix(vec3(.065,.072,.082),vec3(.185,.195,.21),r),vec3(.125,.132,.143),f)*(.8+.4*vn(vP.xz*1.3));rough=.62;
    if(uNight>.05)em+=alb*vec3(1.,.62,.3)*uNight*.22;
  }
  if(kind<5.5&&(kind<.5||kind>2.5)){if(uWet>.01)alb*=1.-.16*uWet;if(uSnow>.01&&vUV.y>vD.y-.5)alb=mix(alb,vec3(.72,.76,.83),.8*uSnow);}else weather(alb,rough,vN.y,vP,1.);
  float sh=shadow(vP,vN);
  vec3 c=pbr(alb,rough,0.,N,V,vP,sh,ao);if(uWet>.5&&kind>.5&&kind<1.5)c+=cityL(vP)*uNight*uWet*.05;
  if(gl>.01){float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);fr=mix(fr,min(1.,fr+(st>.5&&st<1.5?.24:.05)),1.);c+=envGlass(reflect(-V,N),vP)*fr*gl*.9;}
  O=vec4(aerial(c+em,vP),1.);
}` });
  M.bldFar = M.bld.clone(); M.bldFar.uniforms = { ...M.bld.uniforms, uFar: { value: 1 } };
  M.ter = mat({
    u: { ...W.uM, uTiles: W.uT, uHide: W.uH, uCo: { value: 0 }, uNr: { value: 1 } }, // uCo: 성긴 지형, uNr: 물 자리를 비우는 본도시
    vs: `in vec3 aN;out vec3 vP;out vec3 vN;
in vec2 aT;uniform sampler2D uTiles;uniform float uHide,uCo;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=aN;gl_Position=projectionMatrix*viewMatrix*w;
  if(uCo>.5&&uHide>.5&&texelFetch(uTiles,ivec2(aT),0).g>.5)gl_Position=vec4(2.,2.,2.,1.);
}`,
    fs: `in vec3 vP;in vec3 vN;uniform sampler2D uMask,uSat,uSatF;uniform float uNr;
void main(){
  vec2 q=vP.xz;vec3 V=normalize(uCam-vP),N=normalize(vN);float dist=distance(uCam,vP);
  vec2 un=(q-vec2(${G.X0}.,${G.Z0}.))/vec2(25000.,15000.),uf=(q-vec2(${G.FX0}.,${G.FZ0}.))/vec2(44000.,41000.);
  bool inn=un.x>0.&&un.x<1.&&un.y>0.&&un.y<1.;
  vec3 m=inn?texture(uMask,un).rgb:vec3(0);
  if(uNr>.5&&m.b>.5)discard;
  vec3 s=inn?texture(uSat,un).rgb:texture(uSatF,uf).rgb;s*=s;
  float n1=vn(q*.9),n2=vn(q*.13),n3=vn(q*5.);
  float lum=dot(s,vec3(.33));vec3 alb;float ao=1.;
  float gr=max(s.g-max(s.r,s.b)*.98,0.)*14.;
  float fo=inn?smoothstep(.30,.62,m.g+(n1-.5)*.30):smoothstep(.02,.30,gr)*smoothstep(.16,.05,lum),ga=inn?smoothstep(.40,.60,m.r+(n1-.5)*.12)*(1.-fo):0.;
  vec3 urb=mix(vec3(.118,.116,.112),vec3(.158,.152,.143),n2)*(.93+.14*n1)*(.90+.20*n3)*(.75+min(lum,.4)*1.1);
  // 궁궐 마당: 마사토
  {vec4 a=step(vec4(-1414.,-4828.,-133.,-4994.),q.xyxy)*step(q.xyxy,vec4(-928.,-3995.,574.,-4162.));vec4 b=step(vec4(133.,-4162.,-1458.,-2997.),q.xyxy)*step(q.xyxy,vec4(574.,-3607.,-1193.,-2719.));float pk=clamp(a.x*a.y+a.z*a.w+b.x*b.y+b.z*b.w,0.,1.);urb=mix(urb,vec3(.36,.285,.19)*(.85+.22*n1+.14*n3),pk*.85);if(pk>.5)dist=max(dist,300.);}
  if(dist<260.){vec2 g=abs(fract(q/3.2)-.5)*3.2;float fw=max(length(dFdx(q)),length(dFdy(q)));float l=clamp((.05-min(g.x,g.y))/max(fw,.02)+.5,0.,1.);urb*=1.-.30*l*smoothstep(260.,90.,dist);urb*=.94+.12*h21(floor(q/3.2+.5));}
  if(dist>1500.)urb=mix(urb,s*.80+.012,smoothstep(1500.,4200.,dist));
  vec3 grs=mix(vec3(.115,.145,.045),vec3(.21,.19,.085),n2*.7+n1*.3)*(.75+.5*n3);
  // 위성사진에서 초록이 도는 주택가 빈터는 마당·풀밭으로
  if(inn){float gd=smoothstep(.10,.42,gr+(n1-.5)*.14)*(1.-ga)*(1.-fo);urb=mix(urb,grs*(.72+.30*n3),gd*.85);float so=smoothstep(.045,.11,s.r-s.b)*(1.-gd);urb=mix(urb,vec3(.225,.195,.155)*(.78+.28*n1+.22*n2),so*.6);if(so>.4)dist=max(dist,300.);}
  vec3 fr=mix(vec3(.030,.052,.018),vec3(.085,.088,.028),n1*.55+n2*.45)*(.55+1.1*vn(q*.31+7.));fr=mix(fr,vec3(.16,.085,.025),smoothstep(.62,.9,vn(q*.045))*.5);
  alb=mix(mix(urb,grs,ga),fr,fo);
  if(fo>.01){float f=1.-smoothstep(500.,3500.,dist);vec2 e=vec2(.9,0);float a=vn(q*.22),bx=vn((q+vec2(2.5,0))*.22)-a,bz=vn((q+vec2(0,2.5))*.22)-a;N=normalize(N+vec3(-bx,0,-bz)*fo*(.35+1.1*f));ao=mix(1.,.55+.6*a,fo);}
  if(!inn){float rk=smoothstep(.42,.75,1.-N.y+.0)*smoothstep(.05,.11,lum);alb=mix(alb,vec3(.36,.34,.31),rk*.6);}
  else{float rk=smoothstep(.36,.6,1.-vN.y)*fo;alb=mix(alb,vec3(.33,.31,.28)*(.7+.5*n1),rk*.55);}
  float tro=.95;weather(alb,tro,mix(vN.y,1.,.35),vP,mix(.94,.80,fo));
  float sh=shadow(vP,N);
  vec3 c=pbr(alb,tro,0.,N,V,vP,sh,ao);
  if(uNight>.05&&inn){float ur=(1.-fo)*(1.-ga*.8);c+=min(alb,vec3(.2))*uNight*(cityL(vP)*3.2+vec3(1.,.8,.6)*.10*ur*n2);if(dist>2400.){float k=h21(floor(q/14.));c+=vec3(1.,.70,.40)*step(.86,k)*ur*uNight*.55*smoothstep(2400.,4500.,dist);}}
  O=vec4(aerial(c,vP),1.);
}` });
  M.terFar = M.ter.clone(); M.terFar.uniforms = { ...M.ter.uniforms, uNr: { value: 0 } }; M.terC = M.ter.clone(); M.terC.uniforms = { ...M.ter.uniforms, uCo: { value: 1 } };
  M.road = mat({
    po: -2,
    vs: `in vec4 pos;in vec4 aA;in vec4 aB;out vec3 vP;out vec2 vQ;flat out vec3 vK;out vec2 vD;out vec2 vJ;
void main(){vec4 w=modelMatrix*vec4(pos.xyz,1.);vP=w.xyz;vJ=aB.yz*.5;vQ=vec2(aA.z/100.,pos.w);vD=aA.xy/100.;vK=vec3(floor(aA.w/8.),mod(aA.w,8.),aB.x/8.);vec4 c=projectionMatrix*viewMatrix*w;c.z-=.0012*c.w/max(c.w*.02,1.);gl_Position=c;}`,
    fs: `in vec3 vP;in vec2 vQ;flat in vec3 vK;in vec2 vD;in vec2 vJ;
float ln(float d,float w,float p){return clamp((w-abs(d))/p+.5,0.,1.);}
float bx1(float f,float w,float p){return clamp(f/p+.5,0.,1.)*clamp((w-f)/p+.5,0.,1.);}
void main(){
  float k=vK.x,hw=vK.z,x=vQ.x*hw,al=vQ.y;bool ow=mod(vK.y,2.)>.5;vec3 V=normalize(uCam-vP);float dist=distance(uCam,vP);
  float pw=max(length(vec2(dFdx(x),dFdy(x))),.004),pl=max(length(vec2(dFdx(al),dFdy(al))),.004);
  float n=vn(vP.xz*.8),n2=vn(vP.xz*6.);vec3 alb=k>6.5?vec3(.21,.18,.155):k>5.5?vec3(.36,.33,.30):vec3(.092,.094,.098)*(.80+.35*n+.14*n2);
  if(k>7.5){if(min(vJ.x,vJ.y)<.6)discard;vec2 g=vec2(x,al)/.45;float fg=max(pw,pl)/.45,ed=smoothstep(.5,.42,abs(fract(g.x+step(.5,fract(g.y*.5))*.5)-.5))*smoothstep(.5,.42,abs(fract(g.y)-.5));alb=vec3(.245,.225,.205)*(.84+.22*n+.10*n2)*mix(mix(.8,1.,ed),.95,smoothstep(.3,1.,fg));alb=mix(alb,vec3(.44,.43,.41),ln(x-1.27,.10,pw));alb=mix(alb,vec3(.42,.30,.06),ln(x-.2,.14,pw)*.6);k=3.6;}
  if(k<3.5&&k>=0.)alb*=1.-.13*vn(vec2(x*1.4,al*.02));
  vec3 em=vec3(0);float rough=.86;
  if(k<3.5){
    float lw=3.25,nl=max(1.,floor((ow?2.*hw:hw)/lw)),f=0.;vec3 col=vec3(.72);
    float side=ow?x+hw:abs(x);float ed=hw-abs(x);
    float m=ln(ed-.45,.075,pw);
    float li=side/lw,lf=(fract(li+.5)-.5)*lw,id=floor(li+.5);if(id>.5&&id<nl-.2&&dist<1400.){float ds=clamp((abs(fract(al/10.)-.5)*10.-2.5)/max(pl,.05)+.5,0.,1.);m=max(m,ln(lf,.07,pw)*ds);}
    if(!ow){float y=max(ln(abs(x)-.16,.07,pw),0.);col=mix(col,vec3(.80,.52,.06),y);m=max(m,y);}
    if(k<1.5&&k>.5&&ow){float b=ln(side-lw-.05,.10,pw);col=mix(col,vec3(.05,.17,.62),b);m=max(m,b);}
    // 네거리: 안쪽은 차선을 지우고, 어귀에 횡단보도와 정지선을 긋는다
    if(dist<1100.&&min(vJ.x,vJ.y)<16.){float a=vJ.x,b=vJ.y,in0=step(min(a,b),1.2);m*=1.-max(in0,smoothstep(9.4,9.2,min(a,b))*step(ed,hw-.9));
      float cz=max(ln(a-3.9,1.9,pl)*step(8.,b),ln(b-3.9,1.9,pl)*step(8.,a))*step(.5,ed);float br=bx1(fract(x/.95),.5,pw/.95);m=max(m,cz*mix(br,.52,smoothstep(.5,1.4,pw/.95)));
      float ap=ow?1.:step(.2,x),aq=ow?0.:step(.2,-x);m=max(m,max(ln(a-7.9,.22,pl)*step(8.,b)*ap,ln(b-7.9,.22,pl)*step(8.,a)*aq)*step(.5,ed));col=mix(col,vec3(.78),step(.01,cz));}
    alb=mix(alb,col,m*.82*(.75+.25*n2));
    // 달리는 차 흐름(멀리서)
    float far=smoothstep(330.,520.,dist);
    if(far>0.&&k<2.5){
      float lane=floor(side/lw),lx=(fract(side/lw)-.5)*lw;float dir=ow?1.:(x>0.?1.:-1.);if(lane<nl){
      float sp=(k<.5?19.:11.)+3.*h11(lane+3.),s=al*dir-uTime*sp,gap=k<.5?27.:22.,c=floor(s/gap),ph=(fract(s/gap)-.5)*gap,r=h21(vec2(c,lane*7.+k*3.+floor(hw*8.)));
      if(r>.32){float ox=(h11(r*91.)-.5)*gap*.45;float bw=.95,bl=2.3;float car=ln(lx,bw,pw)*ln(ph-ox,bl,max(pl,pw));float h=h11(r*57.);vec3 cc=h<.32?vec3(.75):h<.52?vec3(.02):h<.68?vec3(.30):h<.76?vec3(.62,.24,.02):h<.82?vec3(.05,.20,.50):vec3(.42);alb=mix(alb,cc,car*far);rough=mix(rough,.35,car*far);
        if(uNight>.1){vec2 vd=normalize(uCam.xz-vP.xz);float tw=dot(vd,vD*dir);float hd=ln(ph-ox-1.9,.55,max(pl,pw)),tl=ln(ph-ox+2.,.4,max(pl,pw));float lamp=ln(abs(lx)-.62,.28,pw);float g=min(1.,dist*.0016)*2.2+1.;
          em+=smoothstep(.12,.5,uNight)*(vec3(1.,.93,.80)*hd*smoothstep(-.4,.6,tw)*7.+vec3(1.,.06,.03)*tl*smoothstep(-.4,.6,-tw)*4.)*max(lamp,smoothstep(.5,2.,pw))*far*uNight*g;
          em+=vec3(1.,.85,.62)*.28*uNight*far*ln(lx,1.1,pw)*smoothstep(12.,2.,ph-ox)*step(2.,ph-ox);}
      }}}
  }
  if(uNight>.05&&k<4.5){float sp=34.;float d1=(fract(al/sp)-.5)*sp;float p=exp(-(d1*d1)/90.)*exp(-pow(max(abs(x)-hw*.4,0.),2.)/40.);em+=mix(vec3(1.,.62,.30),vec3(.95,.88,.78),step(k,1.5))*alb*uNight*(1.4*p+.35)*(k<3.5?1.6:.8);}
  // 눈길: 바퀴가 지나간 자리는 녹아 젖고 차선 사이와 가장자리에 남는다
  float sk=k>4.5?.9:.62*smoothstep(.35,.75,abs(fract(x/1.62)-.5)*2.+(n-.5)*.7)+.25*smoothstep(hw-1.6,hw,abs(x));if(uSnow>.01&&k<4.5){alb*=.75;rough=.45;}weather(alb,rough,1.,vP,sk);
  float sh=shadow(vP,vec3(0,1,0));vec3 c=pbr(alb,rough,0.,vec3(0,1,0),V,vP,sh,1.);
  if(uWet>.3){float fr=pow(1.-max(V.y,0.),3.);c+=cityL(vP+vec3(0,0,0))*uNight*uWet*fr*.55*(.4+.9*n2);em*=1.+uWet*(.12+.7*fr);} // 젖은 길에 불빛이 번진다
  O=vec4(aerial(c+em,vP),1.);
}` });
  { const t = treeMats(mat); M.tree = t.far; M.treeN = t.near; M.treeD = t.dep; W.tsc = new T.Scene(); W.tsc.matrixAutoUpdate = false; }
  M.sky = mat({
    side: T.BackSide, dw: false,
    vs: `out vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
    fs: `in vec3 vD;
void main(){vec3 d=normalize(vD);vec3 c=sky(d);float mu=dot(d,uSunDir);if(d.y<-.03)c=mix(c,vec3(.05,.052,.045)*(uAmbU+uSunCol*.2),smoothstep(-.03,-.12,d.y));
  if(uNight<.5){c+=uSunCol*smoothstep(.99992,.99997,mu)*22.;}
  else{ vec2 g=d.xz/(d.y+.35)*240.;vec2 id=floor(g);float s=h21(id);if(s>.985&&d.y>.02){vec2 o=fract(g)-.5;c+=vec3(.8,.88,1.)*exp(-dot(o,o)*40.)*(s-.985)*60.*smoothstep(.02,.3,d.y);}
    float md=smoothstep(.99985,.99990,mu);c+=vec3(2.6,2.5,2.2)*md*(.7+.3*vn(d.xy*300.));c+=vec3(.10,.12,.16)*pow(max(mu,0.),180.);}
  if(d.y>.02){ // 새털구름은 높은 얼음 구름이라 먼저, 그 아래 뭉게구름을 덮는다
    vec2 p=d.xz/(d.y+.055)*.62,w=vec2(uTime*.0022,uTime*.0009);vec2 wq=vec2(vn(p*.9),vn(p*.9+7.))*.7;float ci=fbm(vec2(p.x*.42+p.y*.16,p.y*1.35-p.x*.32)*2.2+wq+w*2.+20.)*.8+fbm(vec2(p.x*.9+p.y*.3,p.y*5.-p.x*1.2)*1.6+wq*2.)*.24;c=mix(c,uSunCol*(.15+.25*pow(max(mu,0.),6.))+uHor*.42+c*.35,smoothstep(.50,.90,ci)*.42*smoothstep(.04,.28,d.y));}
  {vec4 k=clouds(d);c=c*k.a+k.rgb;}
  O=vec4(c,1.);}` });
}

/* ---------- 지오메트리 도우미 ---------- */
const nCol = 32; // 1 km 칸 = 32 구간
function terrainTiles(scene) {
  const D = W.D, { NW, NH, NS, X0, Z0 } = G, idx = [];
  const n = nCol + 1; for (let j = 0; j < nCol; j++) for (let i = 0; i < nCol; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
  const I = new T.BufferAttribute(new Uint16Array(idx), 1), lod = st => { const q = []; for (let j = 0; j < nCol; j += st) for (let i = 0; i < nCol; i += st) { const a = j * n + i, b = a + st, c = a + n * st, d = c + st; q.push(a, c, b, b, c, d); } return new T.BufferAttribute(new Uint16Array(q), 1); }; W.terI = [I, lod(2), lod(4)]; W.ter = [];
  const grp = new T.Group();
  for (let tz = 0; tz < 15; tz++) for (let tx = 0; tx < 25; tx++) {
    const P = new Float32Array(n * n * 3), N = new Int8Array(n * n * 4); let k = 0, q = 0, mn = 1e9, mx = -1e9, land = false;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gx = tx * 32 + i, gz = tz * 32 + j, x = X0 + gx * NS, z = Z0 + gz * NS, at = (a, b) => D.near[Math.min(NH - 1, Math.max(0, b)) * NW + Math.min(NW - 1, Math.max(0, a))]; const h = at(gx, gz);
      P[k++] = x; P[k++] = h; P[k++] = z; mn = Math.min(mn, h); mx = Math.max(mx, h);
      const nx = at(gx - 1, gz) - at(gx + 1, gz), nz = at(gx, gz - 1) - at(gx, gz + 1), l = Math.hypot(nx, 2 * NS, nz); N[q++] = nx / l * 127; N[q++] = 2 * NS / l * 127; N[q++] = nz / l * 127; N[q++] = 0;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aN', new T.BufferAttribute(N, 4, true)); g.setIndex(I); g.computeBoundingSphere();
    const m = new T.Mesh(g, W.mats.ter); m.matrixAutoUpdate = false; m.renderOrder = 2; if (mx - mn > 25) { m.layers.enable(LAYER.SHADOW); } grp.add(m); W.ter.push([m, X0 + tx * 1000 + 500, Z0 + tz * 1000 + 500, tz * 25 + tx]);
  }
  // 성긴 지형(125 m): 멀리와 반사용
  for (let bz = 0; bz < 3; bz++) for (let bx = 0; bx < 5; bx++) { const P = [], N = [], A = [], I2 = []; for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) { const tx = bx * 5 + x, tz = bz * 5 + z, o = P.length / 3; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) { const gx = tx * 32 + i * 4, gz = tz * 32 + j * 4, at = (a, b) => D.near[Math.min(NH - 1, Math.max(0, b)) * NW + Math.min(NW - 1, Math.max(0, a))], nx = at(gx - 4, gz) - at(gx + 4, gz), nz = at(gx, gz - 4) - at(gx, gz + 4), l = Math.hypot(nx, 8 * NS, nz); P.push(X0 + gx * NS, at(gx, gz), Z0 + gz * NS); N.push(nx / l * 127, 8 * NS / l * 127, nz / l * 127, 0); A.push(tx, tz); } for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const a = o + j * 9 + i; I2.push(a, a + 9, a + 1, a + 1, a + 9, a + 10); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aN', new T.BufferAttribute(new Int8Array(N), 4, true)); g.setAttribute('aT', new T.BufferAttribute(new Uint8Array(A), 2)); g.setIndex(I2); g.computeBoundingSphere(); const m = new T.Mesh(g, W.mats.terC); m.matrixAutoUpdate = false; m.renderOrder = 2; m.layers.enable(LAYER.REFLECT); m.layers.enable(LAYER.SHFAR); grp.add(m); }
  // 먼 산세: 본도시 자리는 비운다
  const { FW, FH, FS, FX0, FZ0 } = G, w = (FW + 1) >> 1, hh = (FH + 1) >> 1, ST = FS * 2, P = new Float32Array(w * hh * 3), N = new Int8Array(w * hh * 4); let k = 0, q = 0;
  const f0 = (a, b) => D.far[Math.min(FH - 1, Math.max(0, b)) * FW + Math.min(FW - 1, Math.max(0, a))], at = (i, j) => { const a = i * 2, b = j * 2, h = f0(a, b), m = Math.max(h, f0(a + 1, b), f0(a - 1, b), f0(a, b + 1), f0(a, b - 1)); return h + (m - h) * .55; };
  for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const x = FX0 + i * ST, z = FZ0 + j * ST, ins = x >= X0 && x <= G.X1 && z >= Z0 && z <= G.Z1; P[k++] = x; P[k++] = ins ? D.hAt(x, z) - .5 : at(i, j); P[k++] = z; const nx = at(i - 1, j) - at(i + 1, j), nz = at(i, j - 1) - at(i, j + 1), l = Math.hypot(nx, 2 * ST, nz); N[q++] = nx / l * 127; N[q++] = 2 * ST / l * 127; N[q++] = nz / l * 127; N[q++] = 0; }
  W.farY = (x, z) => P[(Math.round((z - FZ0) / ST) * w + Math.round((x - FX0) / ST)) * 3 + 1]; const B = 44, cells = new Map(); for (let j = 0; j < hh - 1; j++) for (let i = 0; i < w - 1; i++) { const x = FX0 + i * ST, z = FZ0 + j * ST; if (x >= X0 && x < G.X1 && z >= Z0 && z < G.Z1) continue; if (x >= 8500 && x < 13750 && z >= 7500 && z < 13000) continue; /* 서울공항 구역은 field.js가 따로 그린다 */ const a = j * w + i, key = ((j / B) | 0) * 100 + ((i / B) | 0); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const pa = new T.BufferAttribute(P, 3), na = new T.BufferAttribute(N, 4, true);
  for (const c of cells.values()) { const g = new T.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('aN', na); g.setIndex(new T.BufferAttribute(new Uint32Array(c), 1)); const b = new T.Box3(), v = new T.Vector3(); for (const i of c) b.expandByPoint(v.fromArray(P, i * 3)); g.boundingSphere = b.getBoundingSphere(new T.Sphere()); g.boundingBox = b; const m = new T.Mesh(g, W.mats.terFar); m.matrixAutoUpdate = false; m.renderOrder = 3; m.layers.enable(LAYER.REFLECT); grp.add(m); }
  scene.add(grp);
}
function bldGeo(r) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(r.P, 4)); g.setAttribute('aW', new T.BufferAttribute(r.W, 4)); 
  const n = new T.BufferAttribute(r.N, 4); g.setAttribute('aN', n); g.setAttribute('aC', new T.BufferAttribute(r.C, 4)); g.setIndex(new T.BufferAttribute(r.I, 1)); return g;
}
function bldMesh(r, ox, oz, s) {
  const g = bldGeo(r); let y0 = 1e9, y1 = -1e9; for (let i = 1; i < r.P.length; i += 4) { const y = r.P[i]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  g.boundingSphere = new T.Sphere(new T.Vector3(0, (y0 + y1) / 2, 0), Math.hypot(s * 40 * .80, (y1 - y0) / 2) + 400); const m = new T.Mesh(g, W.mats.bld); m.position.set(ox, 0, oz); m.scale.setScalar(1 / 40); m.updateMatrix(); m.matrixAutoUpdate = false; return m;
}
export function treeLod(c) { // 가까운 500 m 칸만 잎 카드까지 그린다
  const { X0, Z0, TX, TS } = G, u = W.treeGeo.userData; for (const [t, n] of W.trees) { if (!n.m || !n.m[0]) continue; const x = X0 + (t % TX) * TS, z = Z0 + ((t / TX) | 0) * TS, dx = Math.max(x - c.x, 0, c.x - x - TS), dz = Math.max(z - c.z, 0, c.z - z - TS), m = n.m[0], g = m.geometry, d = Math.hypot(dx, dz, Math.max(0, c.y - g.boundingSphere.center.y - 25)), near = d < W.cardR * (g.instanceCount > 1300 ? .5 : 1); if (n.nr === near) continue; n.nr = near; m.material = near ? W.mats.treeN : W.mats.tree; near ? m.geometry.setDrawRange(u.low, u.all) : m.geometry.setDrawRange(0, u.trunk); }
}
export function structGeo(p, n, c, m, i, uv) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aN', new T.BufferAttribute(n, 4, true)); g.setAttribute('aCol', new T.BufferAttribute(c, 4, true)); g.setAttribute('aM', new T.BufferAttribute(m, 4, true)); if (uv) g.setAttribute('aUV', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(i, 1)); return g; }

/* ---------- 스트리밍 ---------- */
export async function initWorld(scene) {
  W.scene = scene; if (!W.mats.bld) buildMaterials(); W.uM.uMask.value = W.tMask; W.uM.uSat.value = W.tNear; W.uM.uSatF.value = W.tFar; U.uGl.value = glowTex(); terrainTiles(scene);
  const sky = new T.Mesh(new T.SphereGeometry(1, 48, 32), W.mats.sky); sky.frustumCulled = false; sky.renderOrder = 90; sky.layers.enable(LAYER.REFLECT); scene.add(sky); W.sky = sky;
  // 나무 기본형
  W.treeGeo = treeGeo();
}
export async function buildFar(progress) {
  const ps = []; for (let z = 0; z < 3; z++) for (let x = 0; x < 5; x++) ps.push(ask({ t: 'far', fx: x, fz: z }).then(r => { progress && progress(); if (!r.I.length) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(r.P, 3)); g.setAttribute('aW', new T.BufferAttribute(r.W, 4)); g.setAttribute('aN', new T.BufferAttribute(r.N, 4)); g.setAttribute('aC', new T.BufferAttribute(r.C, 4)); g.setIndex(new T.BufferAttribute(r.I, 1)); g.computeBoundingSphere(); const m = new T.Mesh(g, W.mats.bldFar); m.position.set(G.X0 + x * 5000 + 2500, 0, G.Z0 + z * 5000 + 2500); m.updateMatrix(); m.matrixAutoUpdate = false; m.renderOrder = 1; m.layers.enable(LAYER.REFLECT); m.layers.enable(LAYER.SHFAR); W.scene.add(m); W.far.push([m, m.position.x, m.position.z, r.big]); }));
  await Promise.all(ps);
}
const key = (a, b) => a * 1000 + b;
const F0 = new T.Vector3();
export function stream(cam, fwd, sync) { // cam: 시점, fwd: 진행 방향(앞쪽을 먼저 만든다)
  let tch = false; const flag = (i, c, v) => { if (W.tiles[i * 4 + c] !== v) { W.tiles[i * 4 + c] = v; tch = true; } };
  for (const [m, x, z, i] of W.ter) { const d = Math.hypot(x - cam.x, z - cam.z), k = d < 1500 ? 0 : 1; m.visible = d < 2900; flag(i, 1, m.visible ? 255 : 0); if (m.geometry.index !== W.terI[k]) m.geometry.setIndex(W.terI[k]); }
  for (const [m, x, z, big] of W.far) { const d = Math.hypot(Math.max(0, Math.abs(x - cam.x) - 2500), Math.max(0, Math.abs(z - cam.z) - 2500)); m.geometry.setDrawRange(0, d > W.R1 * 1.7 ? big : Infinity); }
  for (const [, n] of W.roads) if (n.rm) { const d = Math.hypot(n.x - cam.x, n.z - cam.z); n.rm.geometry.setDrawRange(0, d > 1900 ? n.split : Infinity); }
  const cx = cam.x, cz = cam.z, { X0, Z0, TX, TZ, TS } = G, want = [];
  for (let z = 0; z < 15; z++) for (let x = 0; x < 25; x++) {
    const dx = Math.max(X0 + x * 1000 - cx, 0, cx - X0 - x * 1000 - 1000), dz = Math.max(Z0 + z * 1000 - cz, 0, cz - Z0 - z * 1000 - 1000), d = Math.hypot(dx, dz);
    let all = d < W.R1; if (all) for (let q = 0; q < 4; q++) { const t = (z * 2 + (q >> 1)) * TX + x * 2 + (q & 1), n = W.near.get(t); if (!n || !n.ready) { all = false; } }
    if (d < W.R1) for (let q = 0; q < 4; q++) { const t = (z * 2 + (q >> 1)) * TX + x * 2 + (q & 1), wx = X0 + (x * 2 + (q & 1)) * TS + 250 - cx, wz = Z0 + (z * 2 + (q >> 1)) * TS + 250 - cz, dd = Math.hypot(wx, wz), front = (wx * fwd.x + wz * fwd.z) / (dd || 1); want.push([t, dd * (1.35 - .6 * front), dd < W.R0 + 350 ? 0 : 1, dd]); }
    flag(z * 25 + x, 0, all ? 255 : 0);
    for (let q = 0; q < 4; q++) { const t = (z * 2 + (q >> 1)) * TX + x * 2 + (q & 1), n = W.near.get(t); if (n && n.mesh) n.mesh.visible = all; }
  }
  if (tch) W.uT.value.needsUpdate = true; want.sort((a, b) => a[1] - b[1]); const ps = [];
  for (const [t, , lod, dd] of want) {
    if (!sync && W.pend > 5) break; let n = W.near.get(t);
    if (n && (n.busy || n.lod === lod || (n.lod === 0 && dd < W.R0 + 700))) continue;
    if (!n) W.near.set(t, n = { lod: -1, ready: false }); n.busy = true;
    ps.push(ask({ t: 'near', k: t, lod, lv: W.fill }).then(r => { n.busy = false; if (n.dead) return; const was = !!n.mesh && n.mesh.visible; if (n.mesh) { W.scene.remove(n.mesh); n.mesh.geometry.dispose(); n.mesh = null; } n.lod = lod; n.ready = true; if (!r.I.length) return; const m = bldMesh(r, X0 + (t % TX) * TS + 250, Z0 + ((t / TX) | 0) * TS + 250, 500); m.layers.enable(LAYER.SHADOW); m.renderOrder = dd < 700 ? 0 : 1; m.visible = was; n.mesh = m; W.scene.add(m); }));
  }
  const rt = (map, R, kind, make, TS = G.TS, TX = G.TX, TZ = G.TZ) => {
    const L = []; const r = Math.ceil(R / TS), tx = Math.floor((cx - X0) / TS), tz = Math.floor((cz - Z0) / TS);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = tx + i, b = tz + j; if (a < 0 || b < 0 || a >= TX || b >= TZ) continue; const wx = X0 + (a + .5) * TS - cx, wz = Z0 + (b + .5) * TS - cz, d = Math.hypot(wx, wz); if (d < R) L.push([b * TX + a, d - (wx * fwd.x + wz * fwd.z) * .5]); }
    L.sort((a, b) => a[1] - b[1]); for (const [t] of L) { if (!sync && W.pend > 5) break; if (map.has(t)) continue; const n = {}; map.set(t, n); ps.push(ask({ t: kind, k: t, lv: W.fill }).then(r => { if (!n.dead) make(n, r, t); })); }
    for (const [t, n] of map) { const wx = X0 + (t % TX + .5) * TS - cx, wz = Z0 + (((t / TX) | 0) + .5) * TS - cz; if (Math.hypot(wx, wz) > R + 800) { n.dead = true; if (n.s) { W.tsc.remove(n.s); const h = n.s.geometry; h.index = null; h.attributes = {}; h.dispose(); const k = n.m[0].geometry; k.index = null; for (const a of ['position', 'normal', 'aC']) delete k.attributes[a]; } (n.m || []).forEach(m => { W.scene.remove(m); m.geometry.dispose(); }); map.delete(t); } }
  };
  rt(W.roads, W.roadR, 'road', (n, r, t) => {
    const ox = X0 + (t % 25) * 1000 + 500, oz = Z0 + ((t / 25) | 0) * 1000 + 500; n.m = []; n.cars = r.cars; const put = (g, mt, ro) => { g.computeBoundingSphere || 0; const m = new T.Mesh(g, mt); m.position.set(ox, 0, oz); m.updateMatrix(); m.matrixAutoUpdate = false; m.renderOrder = ro; W.scene.add(m); n.m.push(m); return m; };
    if (r.i.length) { const g = new T.BufferGeometry(); g.setAttribute('pos', new T.BufferAttribute(r.p, 4)); g.setAttribute('position', g.attributes.pos); const ib = new T.InterleavedBuffer(r.a, 8); g.setAttribute('aA', new T.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aB', new T.InterleavedBufferAttribute(ib, 4, 4)); g.setIndex(new T.BufferAttribute(r.i, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, 40, 0), 1500); n.rm = put(g, W.mats.road, 4); n.split = r.split; n.x = ox; n.z = oz; }
    if (r.si.length) { const g = structGeo(r.sp, r.sn, r.sc, r.sm, r.si); g.computeBoundingSphere(); const m = put(g, W.mats.solid, 1); m.layers.enable(LAYER.SHADOW); m.layers.enable(LAYER.SHFAR); m.layers.enable(LAYER.REFLECT); }
  }, 1000, 25, 15);
  if (W.treeR > 0) rt(W.trees, W.treeR, 'tree', (n, r, t) => {
    n.m = []; const c = r.d.length / 6; if (!c) return; const g = new T.InstancedBufferGeometry(); g.index = W.treeGeo.index; g.attributes.position = W.treeGeo.attributes.position; g.attributes.normal = W.treeGeo.attributes.normal; g.attributes.aC = W.treeGeo.attributes.aC;
    const a = new Float32Array(c * 4), b = new Float32Array(c * 3); let y = 0; for (let i = 0; i < c; i++) { const q = i * 6; a[i * 4] = r.d[q]; a[i * 4 + 1] = r.d[q + 1]; a[i * 4 + 2] = r.d[q + 2]; a[i * 4 + 3] = r.d[q + 3]; b[i * 3] = r.d[q + 4]; b[i * 3 + 1] = r.d[q + 5]; b[i * 3 + 2] = (r.d[q + 5] * 7.13) % 1; y += r.d[q + 1]; }
    g.setAttribute('iP', new T.InstancedBufferAttribute(a, 4)); g.setAttribute('iT', new T.InstancedBufferAttribute(b, 3)); g.instanceCount = c; g.boundingSphere = new T.Sphere(new T.Vector3(X0 + (t % TX) * TS + 250, y / c, Z0 + ((t / TX) | 0) * TS + 250), 400); const m = new T.Mesh(g, W.mats.tree); m.matrixAutoUpdate = false; m.renderOrder = 1; W.scene.add(m); n.m.push(m); g.setDrawRange(0, W.treeGeo.userData.trunk); const g2 = new T.InstancedBufferGeometry(); g2.index = g.index; g2.attributes = { ...g.attributes }; g2.instanceCount = c; g2.boundingSphere = g.boundingSphere; const q = new T.Mesh(g2, W.mats.treeD); q.geometry.setDrawRange(0, W.treeGeo.userData.trunk); q.matrixAutoUpdate = false; q.layers.set(LAYER.SHADOW); W.tsc.add(q); n.s = q;
  });
  // 멀어진 건물 타일 정리
  for (const [t, n] of W.near) { const wx = X0 + (t % TX) * TS + 250 - cx, wz = Z0 + ((t / TX) | 0) * TS + 250 - cz; if (Math.hypot(wx, wz) > W.R1 + 2300 && !n.busy) { n.dead = true; if (n.mesh) { W.scene.remove(n.mesh); n.mesh.geometry.dispose(); } W.near.delete(t); } }
  return Promise.all(ps);
}
/* ---------- 충돌: 실제 건물 외곽선 ---------- */
const cacheT = new Map();
function tileB(t) { let c = cacheT.get(t); if (c) return c; const D = W.D; c = []; if (t >= 0 && t < G.TX * G.TZ) for (let i = D.b.o0[t]; i < D.b.o0[t + 1]; i++) { const H = D.b.h[i] / 10; if (H < 9) break; const v = G.bVerts(D, i, t); let a = 1e9, b = -1e9, e = 1e9, f = -1e9, g = 0; const n = v.length / 2; for (let j = 0; j < n; j++) { a = Math.min(a, v[j * 2]); b = Math.max(b, v[j * 2]); e = Math.min(e, v[j * 2 + 1]); f = Math.max(f, v[j * 2 + 1]); g += D.hAt(v[j * 2], v[j * 2 + 1]); } g /= n; c.push({ v, a, b, e, f, y0: D.b.m[i] ? g + D.b.m[i] / 10 : g - 5, y1: g + H, ar: 0, i, s: D.b.st[i] & 15 }); } if (cacheT.size > 200) cacheT.delete(cacheT.keys().next().value); cacheT.set(t, c); return c; }
export const SOLID = []; // 직접 만든 명소의 충돌체(다각 기둥)
export function solidPoly(v, y0, y1) { const o = { v: new Float32Array(v), y0, y1, a: 1e9, b: -1e9, e: 1e9, f: -1e9, lm: 1 }; for (let i = 0; i < v.length; i += 2) { o.a = Math.min(o.a, v[i]); o.b = Math.max(o.b, v[i]); o.e = Math.min(o.e, v[i + 1]); o.f = Math.max(o.f, v[i + 1]); } SOLID.push(o); }
export function solidBox(x, z, ang, x0, x1, z0, z1, y0, y1) { const c = Math.cos(ang), s = Math.sin(ang), v = []; for (const [a, b] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) v.push(x + a * c - b * s, z + a * s + b * c); solidPoly(v, y0, y1); }
export function solidCyl(x, z, r, y0, y1, n = 10) { const v = []; for (let i = 0; i < n; i++) v.push(x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r); solidPoly(v, y0, y1); }
const AFC = new Map(), ck = (i, j) => i * 1000 + j; export function addSolid(b) { for (let i = Math.floor(b.a / 200); i <= Math.floor(b.b / 200); i++) for (let j = Math.floor(b.e / 200); j <= Math.floor(b.f / 200); j++) { const k = ck(i, j); let c = AFC.get(k); if (!c) AFC.set(k, c = []); c.push(b); } } // 서울공항 둘레의 건물
export function buildingsNear(x, z, r, fn) { if (z + r > 7450) for (let i = Math.floor((x - r) / 200); i <= Math.floor((x + r) / 200); i++) for (let j = Math.floor((z - r) / 200); j <= Math.floor((z + r) / 200); j++) for (const b of AFC.get(ck(i, j)) || []) if (b.b > x - r && b.a < x + r && b.f > z - r && b.e < z + r && fn(b) === true) return; for (const b of SOLID) if (b.b > x - r && b.a < x + r && b.f > z - r && b.e < z + r && fn(b) === true) return; const { X0, Z0, TX, TS } = G; for (let j = Math.floor((z - r - 90 - Z0) / TS); j <= Math.floor((z + r + 90 - Z0) / TS); j++) for (let i = Math.floor((x - r - 90 - X0) / TS); i <= Math.floor((x + r + 90 - X0) / TS); i++) { if (i < 0 || j < 0 || i >= TX || j >= G.TZ) continue; for (const b of tileB(j * TX + i)) if (b.b > x - r && b.a < x + r && b.f > z - r && b.e < z + r && fn(b) === true) return; } }
export function inside(v, x, z) { let c = false; for (let i = 0, n = v.length / 2, j = n - 1; i < n; j = i++) { const zi = v[i * 2 + 1], zj = v[j * 2 + 1]; if (zi > z !== zj > z && x < (v[j * 2] - v[i * 2]) * (z - zi) / (zj - zi) + v[i * 2]) c = !c; } return c; }
export function hitBuilding(x, y, z, r = 0) { // 반경 r 구가 건물에 닿으면 밀어낼 방향을 돌려준다
  let best = null; buildingsNear(x, z, r + 1, b => { if (y > b.y1 + r || y < b.y0) return; const v = b.v, n = v.length / 2; let md = 1e9, nx = 0, nz = 0; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = v[j * 2], az = v[j * 2 + 1], dx = v[i * 2] - ax, dz = v[i * 2 + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz); if (d < md) { md = d; nx = x - px; nz = z - pz; } } const ins = inside(v, x, z); if (ins || md < r) { const l = Math.hypot(nx, nz) || 1, s = ins ? -1 : 1, up = b.y1 - y; best = { nx: nx / l * s, nz: nz / l * s, d: ins ? md + r : r - md, up, b }; return true; } }); return best;
}
