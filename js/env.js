/* 시간대별 빛과 하늘 색. 한 곳에서 관리해 모든 재질이 같은 공기를 공유한다. */
import * as T from './three.min.js';
export const CPU = { willReadFrequently: true }; // 무늬용 2D 캔버스는 CPU로 그린다: 그래픽 장치가 번역으로 바쁠 때 기다리지 않게
const v = (a, b, c) => new T.Vector3(a, b, c);
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return v(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
export const TIMES = {
  dawn: { wv: 0.72, sun: dir(121, 8.5), sunCol: v(4.6, 2.55, 1.25), zen: v(.13, .24, .46), hor: v(.86, .50, .33), glow: v(2.3, 1.05, .42), ambU: v(.34, .37, .50), ambD: v(.20, .15, .13), fog: 1.05e-4, fk: .0042, night: .18, cloud: .52, exp: 1.0, sat: 1.12, tint: v(1.03, 1.0, .97), tS: v(.92, .98, 1.12), tH: v(1.03, 1.0, .95) },
  day: { wv: 1.0, sun: dir(168, 42), sunCol: v(4.75, 4.25, 3.55), zen: v(.075, .21, .60), hor: v(.50, .65, .82), glow: v(.55, .48, .36), ambU: v(.30, .39, .56), ambD: v(.20, .185, .16), fog: 5.6e-5, fk: .0030, night: 0, cloud: .50, exp: .90, sat: 1.16, tint: v(1.0, 1.0, 1.0), tS: v(.97, 1.0, 1.05), tH: v(1.03, 1.0, .965) },
  dusk: { wv: 0.8, sun: dir(243, 7), sunCol: v(4.7, 2.1, .85), zen: v(.10, .18, .41), hor: v(.90, .47, .27), glow: v(2.6, 1.05, .38), ambU: v(.29, .32, .48), ambD: v(.20, .13, .12), fog: 1.0e-4, fk: .0040, night: .35, cloud: .55, exp: 1.0, sat: 1.14, tint: v(1.03, .99, .99), tS: v(.90, .97, 1.14), tH: v(1.03, 1.0, .94) },
  night: { wv: .55, sun: dir(215, 48), sunCol: v(.24, .31, .50), zen: v(.007, .013, .038), hor: v(.140, .108, .118), glow: v(.04, .045, .06), ambU: v(.050, .062, .105), ambD: v(.062, .050, .042), fog: 9.5e-5, fk: .0045, night: 1, cloud: .42, exp: 1.42, sat: 1.12, tint: v(1.0, 1.0, 1.03), tS: v(.90, .98, 1.14), tH: v(1.03, 1.0, .96) }
};
export const U = {
  uSunDir: { value: v(0, 1, 0) }, uSunCol: { value: v(1, 1, 1) }, uZen: { value: v(0, 0, 0) }, uHor: { value: v(0, 0, 0) }, uGlow: { value: v(0, 0, 0) }, uAmbU: { value: v(0, 0, 0) }, uAmbD: { value: v(0, 0, 0) }, uCam: { value: v(0, 0, 0) },
  uFogD: { value: 1e-4 }, uFogK: { value: .004 }, uNight: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uBolt: { value: 0 }, uTime: { value: 0 }, uCloud: { value: .5 },
  uSh0: { value: null }, uSh1: { value: null }, uShM0: { value: new T.Matrix4() }, uShM1: { value: new T.Matrix4() },
  uGl: { value: null }, uPL: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, -1e5, 0, 1)) }, uPC: { value: [0, 1, 2, 3].map(() => v(0, 0, 0)) }
};
/* 날씨: 시간대의 빛에 곱하고 섞는다. sun 직사광, gray 하늘이 잿빛이 되는 정도, lum 그 밝기, fog 안개 배율(낮은 안개는 fd·fk로 직접), cov·den 구름, wv 물결, wet 젖음, snow 쌓인 눈, rate 내리는 양, see 적의 눈이 닿는 거리 */
export const WX = {
  clear: {}, rain: { sun: .06, gray: .82, lum: .84, glow: .05, amb: 1.12, fog: 2.9, fk: .5, night: .30, cov: .93, den: 1.7, wv: 1.6, wet: 1, sat: .92, exp: 1.18, rate: 1, see: .85 },
  snow: { sun: .15, gray: .86, lum: .98, glow: .08, amb: 1.18, fog: 4.4, fk: .5, night: .16, cov: .88, den: 1.3, wv: .8, wet: .2, snow: 1, sat: .88, exp: 1.0, rate: 1, see: .8 },
  fog: { sun: .62, gray: .38, lum: 1.05, glow: .75, amb: 1.12, fd: 5.4e-3, fk: .0128, night: .08, wv: .55, wet: .25, sat: .96, see: .6 }
};
export const cur = { wv: 1, exp: 1, sat: 1, tint: v(1, 1, 1), tS: v(1, 1, 1), tH: v(1, 1, 1), name: '', wx: 'clear', W: WX.clear, key: '', ray: 1, bolt: 0 };
const B = { zen: v(0, 0, 0), hor: v(0, 0, 0), ambU: v(0, 0, 0) }, gr = (o, k, l) => { const y = (o.x * .3 + o.y * .59 + o.z * .11) * l; return o.multiplyScalar(1 - k).add(v(y * .97, y * 1.0, y * 1.05).multiplyScalar(k)); };
export function setTime(n, wx = 'clear') {
  const t = TIMES[n], w = WX[wx] || WX.clear, d = (k, z = 1) => w[k] ?? z, nt = n === 'night'; cur.name = n; cur.wx = wx; cur.W = w; cur.key = n + wx; cur.bolt = 0; U.uBolt.value = 0;
  U.uSunDir.value.copy(t.sun); U.uSunCol.value.copy(t.sunCol).multiplyScalar(nt ? Math.max(.35, d('sun')) : d('sun')); U.uGlow.value.copy(t.glow).multiplyScalar(d('glow')); const k = d('gray', 0) * (nt ? .55 : 1), l = d('lum') * (nt ? 1.5 : 1);
  gr(U.uHor.value.copy(t.hor), k, l); gr(U.uZen.value.copy(t.zen), k, l * (w.gray ? 1.35 : 1)); U.uZen.value.lerp(U.uHor.value, k * .45); gr(U.uAmbU.value.copy(t.ambU), k * .8, 1).multiplyScalar(d('amb') * (nt && w.gray ? 1.3 : 1)); U.uAmbD.value.copy(t.ambD).multiplyScalar(d('amb') * (w.snow ? 1.35 : 1)); B.zen.copy(U.uZen.value); B.hor.copy(U.uHor.value); B.ambU.copy(U.uAmbU.value);
  U.uFogD.value = w.fd ?? t.fog * d('fog'); U.uFogK.value = w.fd ? w.fk : t.fk * d('fk'); U.uNight.value = nt ? 1 : t.night >= .5 ? t.night : Math.min(.48, t.night + (w.night || 0)); U.uCloud.value = t.cloud; U.uWet.value = w.wet || 0; U.uSnow.value = w.snow || 0; cur.ray = Math.min(1, d('sun') * 1.4); cur.exp = t.exp * d('exp'); cur.wv = t.wv * d('wv'); cur.sat = t.sat * d('sat'); cur.tint.copy(t.tint); cur.tS.copy(t.tS); cur.tH.copy(t.tH);
}
export function bolt(k) { // 번개가 하늘과 도시를 한순간 밝힌다
  cur.bolt = k; U.uBolt.value = k; U.uZen.value.copy(B.zen).addScaledVector(v(.20, .24, .36), k); U.uHor.value.copy(B.hor).addScaledVector(v(.17, .20, .28), k); U.uAmbU.value.copy(B.ambU).addScaledVector(v(.36, .42, .60), k); }
