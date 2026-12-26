/* 한강 배와 반포대교 달빛무지개분수 */
import * as T from './three.min.js';
import { W, LAYER, makeMat } from './world.js';
import { Build, PAT } from './solid.js';
import { WATER_Y, uW } from './water.js';
import { BR } from './landmarks.js';
import { spawn, K } from './fx.js';
import { U } from './env.js';
export const boats = []; let path = [], len = [0], fmesh, fm;
export function initRiver(scene, river) {
  path = river; for (let i = 1; i < river.length; i++) len.push(len[i - 1] + Math.hypot(river[i][0] - river[i - 1][0], river[i][1] - river[i - 1][1]));
  const B = new Build(), hull = (l, w, h) => { const S = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * 2 - 1; S.push([w / 2 * (t < -.35 ? Math.sqrt(Math.max(0, 1 - Math.pow((-t - .35) / .65, 2))) : 1), t * l / 2]); } const p = [...S, ...S.slice().reverse().map(q => [-q[0], q[1]])].filter((q, i, a) => i === 0 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > .05); B.extrude(p.map(q => [q[0] * .86, q[1] * .94]), -.8, h, { top: p }); };
  B.hex(0xf2f0ea).mat(.4); hull(36, 9, 1.7); B.hex(0x1f6fb5).mat(.45).box(0, 1.1, 1, 9.1, .35, 33); B.hex(0x54707f, .85).mat(.1, 0, 0, PAT.GLASS).box(0, 1.7, 2, 7.6, 2.5, 25, .96, .97); B.hex(0xf5f3ee).mat(.45).box(0, 4.2, 2, 8, .3, 26); B.hex(0x54707f, .8).mat(.1, 0, 0, PAT.GLASS).box(0, 4.5, -4, 6, 2.1, 10, .9, .9); B.hex(0xf5f3ee).mat(.45).box(0, 6.6, -4, 6, .25, 10); B.hex(0xfff0c8).mat(.4, 0, .5); for (let i = 0; i < 9; i++) for (const s of [1, -1]) B.sphere(s * 4, 4.6, -9 + i * 3, .12, 5); B.hex(0xd8432a).mat(.5).cyl(0, 6.8, -6, .1, 3, 6);
  const g = B.geo(); for (let i = 0; i < 7; i++) { const m = new T.Mesh(g, W.mats.solid); m.layers.enable(LAYER.SHADOW); m.layers.enable(LAYER.REFLECT); scene.add(m); boats.push({ m, s: len[len.length - 1] * (i + .5) / 7, d: i % 2 ? 1 : -1, v: 5.6 + (i % 3) * 1.1, x: 0, z: 0, dx: 1, dz: 0 }); }
  fountain(scene);
}
function pos(s, o) { let i = 1; while (i < len.length - 1 && len[i] < s) i++; const f = (s - len[i - 1]) / (len[i] - len[i - 1] || 1), a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; o.x = a[0] + (b[0] - a[0]) * f; o.z = a[1] + (b[1] - a[1]) * f; o.tx = (b[0] - a[0]) / L; o.tz = (b[1] - a[1]) / L; }
export function updateRiver(dt, t, cam) {
  const L = len[len.length - 1], o = {}; for (const b of boats) { b.s += b.v * b.d * dt; if (b.s > L - 300) b.d = -1; if (b.s < 300) b.d = 1; pos(b.s, o); const k = Math.min(1, dt * .5) || 1; if (!b.i) { b.dx = o.tx * b.d; b.dz = o.tz * b.d; b.i = 1; } b.dx += (o.tx * b.d - b.dx) * k; b.dz += (o.tz * b.d - b.dz) * k; const l = Math.hypot(b.dx, b.dz) || 1; const lane = 34; b.x = o.x - b.dz / l * lane; b.z = o.z + b.dx / l * lane; b.m.position.set(b.x, WATER_Y + Math.sin(t * .9 + b.s) * .07, b.z); b.m.rotation.set(Math.sin(t * .8 + b.s) * .008, Math.atan2(-b.dx, -b.dz), Math.sin(t * .63 + b.s) * .014); }
  const near = boats.slice().sort((a, b) => Math.hypot(a.x - cam.x, a.z - cam.z) - Math.hypot(b.x - cam.x, b.z - cam.z)); for (let i = 0; i < 3; i++) { const b = near[i], l = Math.hypot(b.dx, b.dz) || 1; uW.uBt.value[i].set(b.x, b.z, b.dx / l * b.v, b.dz / l * b.v); }
  if (fmesh) { const d = Math.hypot(cam.x - 531, cam.z - 2680); fmesh.visible = d < 4200; if (d < 420) for (let i = 0; i < 3; i++) { const s = Math.random() < .5 ? 1 : -1, a = (Math.random() - .5) * 1000, [ax, az, bx, bz, w] = BR['반포대교'], q = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / q, uz = (bz - az) / q, r = w / 2 + 34 + Math.random() * 8, x = (ax + bx) / 2 + ux * a - uz * r * s, z = (az + bz) / 2 + uz * a + ux * r * s; spawn(K.SPRAY, x, WATER_Y + .5, z, Math.random() * 4 - 2, 3 + Math.random() * 3, Math.random() * 4 - 2, { s: 1.2, s1: 5.5, l: 1.1, a: .5, grav: 6, drag: .03 }); } }
}
export function fountMat() {
  if (fm) return fm; fm = makeMat({ tr: true, dw: false, side: T.DoubleSide, d: {}, bl: T.CustomBlending, u: { uW2: { value: 0 } }, vs: `in vec4 aq;uniform float uW2;out vec4 q;out vec3 vP;out vec3 vC;
void main(){q=aq;float T1=2.62,t=aq.y*T1;float sw=sin(uTime*.55+aq.z*.09)*.5+.5;float vx=9.5+5.5*sw,vy=4.6+3.2*(1.-sw);float y=20.6+vy*t-4.905*t*t;float x=uW2+1.+vx*t*(1.-.05*t);float wd=.12+.62*aq.y;
  vec4 w=modelMatrix*vec4(position.x+aq.x*wd,max(y,3.)-0.,position.z*x,1.);vP=w.xyz;float h=aq.z*.021+uTime*.05;vC=.55+.45*cos(6.2832*(h+vec3(0.,.33,.67)));gl_Position=projectionMatrix*viewMatrix*w;}`, fs: `in vec4 q;in vec3 vP;in vec3 vC;void main(){float t=q.y*2.62;float n=vn(vec2(q.x*2.+q.z*7.,q.y*9.-uTime*4.2))*.6+vn(vec2(q.x*5.+q.z*3.,q.y*26.-uTime*9.))*.4;float a=smoothstep(.28,.75,n+.16)*(1.-pow(abs(q.x),2.))*mix(.95,.42,q.y);vec3 lit=uSunCol*.30+uAmbU*1.0;float ln=smoothstep(.1,.6,uNight);vec3 c=mix(vec3(.75,.80,.84)*lit,vC*vC*(2.6*exp(-q.y*1.5)+.35)+vec3(.04),ln);O=vec4(aerial(c,vP)*a,a*mix(1.,.55,ln));}` }); fm.blendSrc = T.OneFactor; fm.blendDst = T.OneMinusSrcAlphaFactor; fm.blendSrcAlpha = T.ZeroFactor; fm.blendDstAlpha = T.OneFactor;
  return fm;
}
function fountain(scene) { // 노즐 속도 17 m/s로 비스듬히 뿜어 20 m 아래로 떨어지는 포물선 막
  const [ax, az, bx, bz, w] = BR['반포대교'], L = Math.hypot(bx - ax, bz - az), P = [], A = [], I = [], N = 114, M = 14; for (const s of [1, -1]) for (let i = 0; i < N; i++) { const x = -L / 2 + 210 + i * (L - 420) / N; for (let e = 0; e < 2; e++) for (let j = 0; j <= M; j++) { P.push(x, 0, s); A.push(e * 2 - 1, j / M, i, s); } const o = P.length / 3 - 2 * (M + 1); for (let j = 0; j < M; j++) { const a = o + j, b = a + M + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aq', new T.BufferAttribute(new Float32Array(A), 4)); g.setIndex(I); fountMat(); fm.uniforms.uW2.value = w / 2;
  fmesh = new T.Mesh(g, fm); fmesh.position.set((ax + bx) / 2, 0, (az + bz) / 2); fmesh.rotation.y = -Math.atan2(bz - az, bx - ax); fmesh.updateMatrix(); fmesh.matrixAutoUpdate = false; fmesh.frustumCulled = false; fmesh.renderOrder = 95; fmesh.layers.enable(LAYER.REFLECT); scene.add(fmesh);
}
