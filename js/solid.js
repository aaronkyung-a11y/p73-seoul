/* 구조물·명소·기체 공용 재질: 정점 색 + (거칠기, 금속성, 발광, 무늬) */
import * as T from './three.min.js';
import { W, makeMat } from './world.js';
export const PAT = { NONE: 0, GLASS: 1, TILE: 2, DAN: 3, PANEL: 4, STONE: 5, DOOR: 6, LED: 7, TRUSS: 8, FIN: 9, SEAT: 10, PLASTER: 11, LAMP: 12, SCREEN: 13 };
export function solidMat(o = {}) {
  return makeMat({
    side: o.side, u: { uFlash: { value: 0 }, uEmi: { value: 1 }, uCut: { value: 0 } }, d: o.d,
    vs: `in vec4 aN;in vec4 aCol;in vec4 aM;in vec2 aUV;
#ifdef INST
in vec4 iF;out vec4 vF;
#endif
#ifdef HERO
out vec3 vH;
#endif
#ifdef USE_INSTANCING
in vec3 iCol; // 차마다 다른 색: 흰 면에만 칠한다
#endif
out vec3 vP;out vec3 vN;out vec4 vC;out vec4 vM;out vec2 vU;out vec3 vL;
void main(){mat4 m=modelMatrix;
#ifdef USE_INSTANCING
m=m*instanceMatrix;
#endif
#ifdef INST
vF=iF;
#endif
vec4 w=m*vec4(position,1.);vL=position;vP=w.xyz;vN=mat3(m)*aN.xyz;vC=aCol;
#ifdef USE_INSTANCING
if(aCol.r>.99&&aCol.g>.99&&aCol.b>.99)vC.rgb=iCol;
#endif
#ifdef HERO
vH=aN.xyz;
#endif
vM=aM;vU=aUV;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fs: `in vec3 vP;in vec3 vN;in vec4 vC;in vec4 vM;in vec2 vU;in vec3 vL;uniform float uFlash,uEmi,uCut;
#ifdef INST
in vec4 vF;
#endif
#ifdef HERO
in vec3 vH;uniform sampler2D uDec;
#endif
#ifdef CKP
uniform vec3 uSl;
float sm(float a,float b,float x){return smoothstep(a,b,x);}
// 조종석 안의 햇빛: 덮개가 열린 곳으로 들어와 덮개 틀과 눈부심 덮개에 가린다
float ckSun(vec3 p){vec3 L=uSl;float s=1.;if(p.y<-.197){if(L.y<.02)return 0.;vec3 q=p+L*((-.19-p.y)/L.y);s=sm(.475,.445,abs(q.x))*sm(-.98,-.94,q.z)*sm(.74,.70,q.z);}
  if(p.y<-.152&&L.y>.0){vec3 q=p+L*((-.150-p.y)/L.y);s*=1.-sm(.40,.37,abs(q.x))*sm(-.395,-.41,q.z)*sm(-1.02,-.98,q.z);}
  float t=(-.62-p.z)/(abs(L.z)<1e-3?1e-3:L.z);if(t>.02){vec3 q=p+L*t;vec2 e=vec2(q.x/.47,max(q.y+.2,0.)/.585);float r=length(e);s*=1.-.92*sm(.985,.955,abs(r-.965)+.94)*step(-.2,q.y);}return s;}
#endif
float bx(float f,float a,float b,float w){return clamp((f-a)/w+.5,0.,1.)*clamp((b-f)/w+.5,0.,1.);}
void main(){
#ifdef HERO
  if(uCut>.5&&(vL.z<-1.52||(vL.z<-1.15&&abs(vL.x)<.47)))discard; // 조종석에서 볼 때 기수 쪽은 조종석 모형이 대신한다
#endif
  vec3 V=normalize(uCam-vP),N=normalize(vN+vec3(0,1e-4,0));if(!gl_FrontFacing)N=-N;vec3 G=N;vec3 alb=vC.rgb*vC.rgb,em=vec3(0);float rough=vM.x,metal=vM.y,ao=1.;int pt=int(vM.w*255.+.5);
  vec2 q=vU;float px=max(length(vec2(dFdx(q.x),dFdy(q.x))),1e-3),py=max(length(vec2(dFdx(q.y),dFdy(q.y))),1e-3);
  float lamp=smoothstep(.05,1.,uNight);
  em+=alb*vM.z*vM.z*9.*uEmi;
  if(pt==1){ // 유리 외벽: a = 창 켜짐 정도
    float bw=1.6,fh=4.;vec2 g=vec2(q.x/bw,q.y/fh),c=floor(g),f=fract(g);float wx=px/bw,wy=py/fh,fd=smoothstep(.3,.95,max(wx,wy));
    float mul=bx(f.x,.03,.97,wx)*bx(f.y,.06,.98,wy);float id=h21(c+7.),id2=h11(id*77.);
    vec3 gls=alb*.34;alb=mix(alb*1.1,gls,mix(mul,.9,fd));rough=mix(.45,.07+.06*id2,mul);metal=0.;N=normalize(N+(1.-fd)*mul*.022*vec3(id-.5,(id2-.5)*.6,h11(id*9.)-.5));
    float fr=.17+.83*pow(clamp(1.-dot(N,V),0.,1.),5.);vec3 rf=envGlass(reflect(-V,N),vP);em+=rf*fr*.9*mix(mul,.9,fd)*mix(vec3(1.),vC.rgb*1.3,.45);
    float on=step(1.-vC.a,h21(vec2(c.y*3.,floor(c.x/4.)))*.6+id*.4);vec2 cg=floor(q/vec2(26.,4.));float cs=step(1.-vC.a,h21(cg+3.))*(.55+.5*h11(cg.x*7.+cg.y*3.1)),cf=smoothstep(.30,1.0,max(px/26.,py/4.));
    em+=mix(vec3(1.,.74,.44),vec3(.80,.92,1.),step(.5,h11(cg.y*3.7+1.)))*lamp*mix(on*mul*(.4+.9*id2)*1.2,mix(cs*.75,vC.a*.34,cf),fd);
  }else if(pt==2){ // 기와
    float s=abs(fract(q.x*2.2)-.5)*2.,f=smoothstep(.25,.8,px*2.2),r=smoothstep(.2,.75,s);alb=mix(mix(alb*.42,alb*1.25,r),alb*.8,f)*(.82+.36*vn(q*vec2(1.5,3.)));rough=.55;
    float rw=fract(q.y*2.8);alb*=mix(1.-.25*smoothstep(.8,1.,rw),1.,smoothstep(.2,.7,py*2.8));em+=alb*vec3(1.,.62,.3)*lamp*.30;
  }else if(pt==3){ // 단청 띠
    float x=q.x*1.35,f=fract(x),y=q.y,fd=smoothstep(.3,.9,px*1.35);vec3 gr=vec3(.025,.21,.15),rd=vec3(.42,.055,.03),bl=vec3(.03,.10,.33),yl=vec3(.62,.38,.07);
    vec3 c=y<.36?mix(rd,yl,bx(f,.42,.58,px*1.35)):y<.72?mix(gr,mix(bl,yl,step(.5,fract(x*2.))),bx(f,.22,.78,px*1.35)*.8):mix(gr,rd,step(.5,f));alb=mix(c,(gr*1.4+rd+bl*.6)/3.,fd);rough=.7;ao=.62;em+=alb*vec3(1.,.75,.5)*lamp*1.3;
  }else if(pt==4){ // 기체 패널
#ifdef HERO
    vec2 g=q*vec2(1.35,1.05);g.x+=.5*mod(floor(g.y),2.);vec2 c=floor(g),f=fract(g);g=vec2(1.35,1.05);float l=min(bx(f.x,.008,.992,px*1.35),bx(f.y,.007,.993,py*1.05));float fd=smoothstep(.12,.4,max(px,py)*2.);alb*=mix(mix(.62,1.,l),1.,fd)*(.95+.09*h21(c));
#else
    vec2 g=q*vec2(3.1,2.3);vec2 c=floor(g),f=fract(g);float l=min(bx(f.x,.025,.975,px*3.1),bx(f.y,.03,.97,py*2.3));float fd=smoothstep(.3,.8,max(px,py)*3.);alb*=mix(mix(.35,1.,l),1.,fd)*(.88+.24*h21(c));
#endif
    rough=clamp(rough+.14*(vn(q*9.)-.5),.08,1.);
#ifdef HERO
    if(vC.r>.6&&vC.b>.6){vec4 t=texture(uDec,vec2((vL.x+3.5)/7.,(vL.z+5.1)/10.2));float up=smoothstep(.10,.45,vH.y);alb=mix(alb,t.rgb*t.rgb,t.a*up);if(vH.y<-.3)alb*=.74;}
    float ds=vn(vec2(vL.x*11.,vL.z*.9))*.6+vn(vec2(vL.x*27.,vL.z*2.1))*.4;alb*=.88+.18*ds;
#endif
  }else if(pt==5){ // 돌쌓기
    float row=floor(q.y/.62),ox=h11(row*3.1)*1.7;vec2 g=vec2((q.x+ox)/1.25,q.y/.62),c=floor(g),f=fract(g);float l=bx(f.x,.02,.98,px/1.25)*bx(f.y,.035,.965,py/.62),fd=smoothstep(.3,.9,max(px/1.25,py/.62));alb*=mix(mix(.45,1.,l)*(.78+.44*h21(c)),.95,fd)*(.85+.3*vn(q*2.));em+=alb*vec3(1.,.70,.42)*lamp*.55*exp(-max(q.y,0.)*.12);
  }else if(pt==6){ // 창호
    vec2 f=fract(q*vec2(.62,.42)),k=fract(q*vec2(4.,3.));float fr=max(1.-bx(f.x,.06,.94,px*.62),1.-bx(f.y,.05,.95,py*.42)),la=max(1.-bx(k.x,.1,.9,px*4.),1.-bx(k.y,.1,.9,py*3.));float fd=smoothstep(.2,.8,px*4.);vec3 pa=vec3(.62,.55,.42);alb=mix(pa,vec3(.03,.16,.11),mix(la,.35,fd));alb=mix(alb,vec3(.30,.05,.03),fr);em+=pa*(1.-mix(la,.35,fd))*(1.-fr)*vec3(1.,.66,.32)*lamp*1.5;
  }else if(pt==13){ // 대형 전광판: 흐르는 빛의 띠
    float a=q.x*.055+uTime*.35,b=sin(q.y*.17+uTime*.42+sin(q.x*.09-uTime*.2)*1.6);vec3 k=.5+.5*cos(6.2832*(a*.16+b*.17+vec3(.02,.16,.36)));k=mix(k,vec3(1.,.96,.9),smoothstep(.86,.98,sin(q.y*.62+q.x*.11+b*2.2-uTime*1.3)));
    vec2 f=fract(q*4.)-.5;float gd=mix(1.6*smoothstep(.5,.2,length(f)),1.,smoothstep(.15,.5,px*4.));em+=k*k*gd*mix(1.1,2.3,uNight);alb*=.06;
  }else if(pt==12){ // 밤에만 켜지는 조명
    float nt=smoothstep(.45,1.,uNight);em+=alb*nt*(1.5+vM.y*22.);if(vM.y>.01)alb=mix(vec3(.36,.36,.35),alb,nt);
  }else if(pt==7){ // 흐르는 LED
    float b=.55+.45*sin(q.x*.35-uTime*2.2+q.y*.5);em+=vC.rgb*vC.rgb*(2.+5.*b)*mix(.25,1.,lamp);alb*=.3;
  }else if(pt==9){ // 세로 핀
    float f=fract(q.x*.9),fd=smoothstep(.3,.9,px*.9);alb*=mix(.55+.55*bx(f,.0,.55,px*.9),.85,fd);
  }else if(pt==10){float f=fract(q.y*1.3);alb*=.75+.35*step(.5,f);}
  else if(pt==11){float n=vn(q*.8)*.6+vn(q*4.)*.4;alb*=.82+.3*n;ao=mix(.7,1.,smoothstep(0.,6.,q.y));}
  else {alb*=.93+.14*vn(vP.xz*.6+vP.y*.4);}
#if !defined(HERO)&&!defined(INST)&&!defined(CKP)
  weather(alb,rough,G.y,vP,.95);
#endif
  float fl=uFlash;
#ifdef INST
  fl=vF.x;if(vM.z>.5)em=vF.yzw*vM.z*8.;
#endif
#ifdef CKP
  float sh=ckSun(vL);ao*=mix(.24,1.,smoothstep(-.95,-.16,vL.y));
#else
  float sh=shadow(vP,G);
#endif
  vec3 c=pbr(alb,max(rough,.05),metal,N,V,vP,sh,ao);
#ifdef HERO
  {float f0=.05+.95*pow(1.-max(dot(N,V),0.),5.);c+=envGlass(reflect(-V,N),vP)*f0*(1.-rough)*.95;} // 도료 위의 투명막
#endif
  c=mix(c+em,vec3(9.,6.5,4.),fl*.65);
#ifdef CKP
  c+=alb*(1.-metal)*ao*(mix(uAmbU,uAmbD,.4)*.9*(1.-uNight)+uNight*vec3(.035,.055,.075)*smoothstep(-.14,-.30,vL.y)*smoothstep(.2,-.5,vL.z)*2.); // 유리 안에서 되비치는 빛, 밤에는 계기 조명
  O=vec4(c,1.);
#else
  O=vec4(aerial(c,vP),1.);
#endif
}` });
}
/* ---------- 모델 조립기 ---------- */
export class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.u = []; this.i = []; this.st = [new T.Matrix4()]; this.col(.6, .6, .6); this.mat(.7); this.smooth = false; }
  get M() { return this.st[this.st.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s)); this.st.push(this.M.clone().multiply(m)); return this; }
  pop() { this.st.pop(); return this; }
  col(r, g, b, a = .5) { this.C = [r, g, b, a].map(v => Math.max(0, Math.min(255, Math.round(v * 255)))); return this; }
  hex(h, a = .5) { return this.col(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255, a); }
  mat(rough = .7, metal = 0, em = 0, pat = 0) { this.X = [rough * 255, metal * 255, em * 255, pat].map(v => Math.round(v)); return this; }
  v(x, y, z, nx, ny, nz, u, w) { const e = this.M.elements, i = this.p.length / 3; this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); let a = e[0] * nx + e[4] * ny + e[8] * nz, b = e[1] * nx + e[5] * ny + e[9] * nz, c = e[2] * nx + e[6] * ny + e[10] * nz; const l = Math.hypot(a, b, c) || 1; this.n.push(a / l * 127, b / l * 127, c / l * 127, 0); this.c.push(...this.C); this.m.push(...this.X); this.u.push(u, w); return i; }
  quad(a, b, c, d, uw, uh) { // 반시계(바깥에서 볼 때)
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (Math.hypot(nx, ny, nz) < 1e-6) { const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx; }
    const w = uw ?? Math.hypot(ux, uy, uz), h = uh ?? Math.hypot(vx, vy, vz), i = this.v(...a, nx, ny, nz, 0, 0); this.v(...b, nx, ny, nz, w, 0); this.v(...c, nx, ny, nz, w, h); this.v(...d, nx, ny, nz, 0, h); this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  box(x, y, z, w, h, d, tx = 1, tz = 1) { // 중심 x,z / 바닥 y, 위쪽 비율 tx,tz
    const a = w / 2, c = d / 2, A = a * tx, C = c * tz, p = [[x - a, y, z - c], [x + a, y, z - c], [x + a, y, z + c], [x - a, y, z + c], [x - A, y + h, z - C], [x + A, y + h, z - C], [x + A, y + h, z + C], [x - A, y + h, z + C]];
    const f = (i, j, k, l) => this.quad(p[i], p[j], p[k], p[l]); f(3, 2, 6, 7); f(1, 0, 4, 5); f(2, 1, 5, 6); f(0, 3, 7, 4); f(7, 6, 5, 4); f(0, 1, 2, 3); return this;
  }
  lathe(pr, seg = 24, o = {}) { // pr: [[r,y],...] 아래→위
    const { a0 = 0, a1 = Math.PI * 2, sx = 1, sz = 1, flat = false } = o; let vv = 0; const row = [];
    for (let k = 0; k < pr.length; k++) { const a = pr[Math.max(0, k - 1)], b = pr[Math.min(pr.length - 1, k + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; if (k) vv += Math.hypot(pr[k][0] - pr[k - 1][0], pr[k][1] - pr[k - 1][1]); const r = []; for (let s = 0; s <= seg; s++) { const t = a0 + (a1 - a0) * s / seg, c = Math.cos(t), q = Math.sin(t); r.push(this.v(pr[k][0] * c * sx, pr[k][1], pr[k][0] * q * sz, c * dy / l, -dr / l, q * dy / l, s / seg * (a1 - a0) * Math.max(pr[k][0], 1), vv)); } row.push(r); }
    for (let k = 0; k < pr.length - 1; k++) for (let s = 0; s < seg; s++) { const a = row[k][s], b = row[k][s + 1], c = row[k + 1][s + 1], d = row[k + 1][s]; this.i.push(a, c, b, a, d, c); } return this;
  }
  cyl(x, y, z, r, h, seg = 12, r2 = r) { this.push(x, y, z); this.lathe([[r, 0], [r2, h]], seg); this.lathe([[r2, h], [.001, h + .001]], seg); return this.pop(); }
  tube(a, b, r, seg = 6, r2 = r) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), l = d.length(); const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); this.st.push(this.M.clone().multiply(new T.Matrix4().compose(A, q, new T.Vector3(1, 1, 1)))); this.lathe([[r, 0], [r2, l]], seg); return this.pop(); }
  path(pts, r, seg = 6) { for (let i = 1; i < pts.length; i++) this.tube(pts[i - 1], pts[i], r, seg); return this; }
  extrude(poly, y0, y1, o = {}) { // poly: [[x,z],...] 임의 방향 → 벽+지붕
    let a = 0; const n = poly.length; for (let i = 0, j = n - 1; i < n; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; const P = a > 0 ? poly : [...poly].reverse(); let u = 0;
    const S = o.top || P; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], s = S[i], t = S[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]); const k = this.p.length; this.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [s[0], y1, s[1]], [t[0], y1, t[1]], L, y1 - y0); const b = this.u.length - 8; for (let w = 0; w < 4; w++) this.u[b + w * 2] += u; u += L; }
    if (o.cap !== false) { const tr = self.earcut(S.flat()); const b = S.map(s => this.v(s[0], y1, s[1], 0, 1, 0, s[0], s[1])); for (let k = 0; k < tr.length; k += 3) { const [x, y, z] = [tr[k], tr[k + 1], tr[k + 2]], c = (S[y][0] - S[x][0]) * (S[z][1] - S[x][1]) - (S[y][1] - S[x][1]) * (S[z][0] - S[x][0]); this.i.push(b[x], b[c > 0 ? z : y], b[c > 0 ? y : z]); } } return this;
  }
  grid(nu, nv, f, o = {}) { // f(u,v)->[x,y,z], 부드러운 면
    const id = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), e = .002, a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e)); const A = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], B = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; if (Math.hypot(...n) < 1e-9) { const E = .03, a2 = f(Math.min(1, u + E), v), b2 = f(Math.max(0, u - E), v), c2 = f(u, Math.min(1, v + E)), d2 = f(u, Math.max(0, v - E)), A2 = [a2[0] - b2[0], a2[1] - b2[1], a2[2] - b2[2]], B2 = [c2[0] - d2[0], c2[1] - d2[1], c2[2] - d2[2]]; n = [A2[1] * B2[2] - A2[2] * B2[1], A2[2] * B2[0] - A2[0] * B2[2], A2[0] * B2[1] - A2[1] * B2[0]]; if (Math.hypot(...n) < 1e-9) n = [0, 1, 0]; } if (o.flip) n = n.map(x => -x); id.push(this.v(...p, ...n, u * (o.uw || 1), v * (o.vh || 1))); }
    const w = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = id[j * w + i], b = id[j * w + i + 1], c = id[(j + 1) * w + i + 1], d = id[(j + 1) * w + i]; o.flip ? this.i.push(a, c, b, a, d, c) : this.i.push(a, b, c, a, c, d); } return this;
  }
  sphere(x, y, z, r, seg = 12, o = {}) { this.push(x, y, z, 0, 0, 0, o.s || 1); const p = []; const n = Math.max(4, seg >> 1); for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + Math.PI * i / n; p.push([Math.max(.0005, Math.cos(t) * r), Math.sin(t) * r]); } this.lathe(p, seg); return this.pop(); }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('aN', new T.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('aCol', new T.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aM', new T.BufferAttribute(new Uint8Array(this.m), 4, true)); g.setAttribute('aUV', new T.BufferAttribute(new Float32Array(this.u), 2)); g.setIndex(new T.BufferAttribute(this.p.length / 3 < 65536 ? new Uint16Array(this.i) : new Uint32Array(this.i), 1)); g.computeBoundingSphere(); return g; }
}
