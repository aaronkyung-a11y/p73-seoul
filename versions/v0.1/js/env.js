/* 시간대별 빛과 하늘 색. 한 곳에서 관리해 모든 재질이 같은 공기를 공유한다. */
import * as T from './three.min.js';
const v = (a, b, c) => new T.Vector3(a, b, c);
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return v(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
export const TIMES = {
  dawn: { wv: 0.72, sun: dir(121, 8.5), sunCol: v(4.6, 2.55, 1.25), zen: v(.13, .24, .46), hor: v(.86, .50, .33), glow: v(2.3, 1.05, .42), ambU: v(.34, .37, .50), ambD: v(.20, .15, .13), fog: 1.05e-4, fk: .0042, night: .18, cloud: .52, exp: 1.0, sat: 1.12, tint: v(1.03, 1.0, .97) },
  day: { wv: 1.0, sun: dir(168, 42), sunCol: v(3.75, 3.45, 3.0), zen: v(.085, .23, .62), hor: v(.50, .66, .84), glow: v(.55, .48, .36), ambU: v(.42, .55, .78), ambD: v(.23, .22, .20), fog: 5.6e-5, fk: .0030, night: 0, cloud: .50, exp: .92, sat: 1.16, tint: v(1.0, 1.0, 1.0) },
  dusk: { wv: 0.8, sun: dir(243, 7), sunCol: v(4.7, 2.1, .85), zen: v(.12, .17, .40), hor: v(.92, .42, .28), glow: v(2.6, .95, .35), ambU: v(.32, .31, .47), ambD: v(.20, .13, .12), fog: 1.0e-4, fk: .0040, night: .35, cloud: .55, exp: 1.0, sat: 1.14, tint: v(1.03, .99, .99) },
  night: { wv: 0.55, sun: dir(215, 48), sunCol: v(.17, .22, .36), zen: v(.008, .014, .036), hor: v(.085, .070, .092), glow: v(.03, .035, .05), ambU: v(.046, .058, .098), ambD: v(.075, .055, .040), fog: 8.5e-5, fk: .0045, night: 1, cloud: .42, exp: 1.35, sat: 1.10, tint: v(1.0, 1.0, 1.04) }
};
export const U = {
  uSunDir: { value: v(0, 1, 0) }, uSunCol: { value: v(1, 1, 1) }, uZen: { value: v(0, 0, 0) }, uHor: { value: v(0, 0, 0) }, uGlow: { value: v(0, 0, 0) }, uAmbU: { value: v(0, 0, 0) }, uAmbD: { value: v(0, 0, 0) }, uCam: { value: v(0, 0, 0) },
  uFogD: { value: 1e-4 }, uFogK: { value: .004 }, uNight: { value: 0 }, uTime: { value: 0 }, uCloud: { value: .5 },
  uSh0: { value: null }, uSh1: { value: null }, uShM0: { value: new T.Matrix4() }, uShM1: { value: new T.Matrix4() },
  uPL: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, -1e5, 0, 1)) }, uPC: { value: [0, 1, 2, 3].map(() => v(0, 0, 0)) }
};
export const cur = { wv: 1, exp: 1, sat: 1, tint: v(1, 1, 1), name: '' };
export function setTime(n) {
  const t = TIMES[n]; cur.name = n; U.uSunDir.value.copy(t.sun); U.uSunCol.value.copy(t.sunCol); U.uZen.value.copy(t.zen); U.uHor.value.copy(t.hor); U.uGlow.value.copy(t.glow); U.uAmbU.value.copy(t.ambU); U.uAmbD.value.copy(t.ambD);
  U.uFogD.value = t.fog; U.uFogK.value = t.fk; U.uNight.value = t.night; U.uCloud.value = t.cloud; cur.exp = t.exp; cur.wv = t.wv; cur.sat = t.sat; cur.tint.copy(t.tint);
}
