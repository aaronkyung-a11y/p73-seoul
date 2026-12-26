/* 정비: 부품으로 올리는 여섯 갈래. 값은 모두 1단계마다 같은 폭으로 오른다 */
export const COST = [60, 120, 200, 300];
const pc = v => Math.round(v * 100) + '%', s1 = v => v.toFixed(1) + '초';
export const GEAR = [
  { k: 'gun', n: '기관포', f: l => ({ dmg: 1 + .2 * l, rng: 760 + 25 * l }), t: g => `피해 ${pc(g.dmg)}, 자동 사격 ${g.rng - 60} m` },
  { k: 'msl', n: '무장', f: l => ({ mn: 6 + l, mr: 2.4 - .25 * l, md: 16 + 1.5 * l }), t: (g, ez, l) => `유도탄 ${g.mn}발, ${ez ? '재장전 ' + s1(g.mr) : '보급 때 ' + (2 + (l > 1) + (l > 3)) + '발'}, 피해 ${pc(g.md / 16)}` },
  { k: 'eng', n: '엔진', f: l => ({ cr: 88 + 3 * l, fa: 168 + 7 * l, bu: 17 - 1.7 * l }), t: g => `순항 ${Math.round(g.cr * 3.6)} km/h, 최고 ${Math.round(g.fa * 3.6)} km/h, 가속 ${s1(100 / g.bu)}` },
  { k: 'wing', n: '날개', f: l => ({ w0: 1.38 * (1 + .04 * l), wb: 1.80 * (1 + .04 * l) }), t: g => `선회 ${pc(g.w0 / 1.38)}` },
  { k: 'arm', n: '장갑', f: l => ({ arm: 1 - .09 * l, rep: 24 + 4 * l }), t: g => `받는 피해 ${pc(g.arm)}, 보급 수리 ${g.rep}` },
  { k: 'ecm', n: '전자전', f: l => ({ fn: 3 + (l >> 1), fs: 1 + (l >> 2), fr: 9 - 1.1 * l, lk: 1.3 + .2 * l }), t: (g, ez) => `섬광탄 ${g.fn}발, ${ez ? '재장전 ' + s1(g.fr) : '보급 때 ' + g.fs + '발'}, 적 조준 ${s1(g.lk)}` }];
export const GR = {}; // 지금 기체에 걸린 값
/* 기체마다 다른 몫을 얹는다. f는 jets.js의 표 */
export const adj = (o, f) => { if (!f) return o; const q = { ...o }; for (const [k, m] of [['cr', f.cr], ['fa', f.fa], ['w0', f.w], ['wb', f.w], ['arm', f.arm], ['lk', f.lk], ['bu', f.bu]]) if (k in q) q[k] *= m; if ('mn' in q) q.mn = Math.round(q.mn * f.ml); if ('fn' in q) q.fn += f.fn; return q; };
export function fit(lv, AIR, f) { for (const g of GEAR) Object.assign(GR, adj(g.f(lv[g.k] || 0), f)); GR.hit = 5.3 * (f ? f.hr * f.hr : 1); AIR.cruise = GR.cr; AIR.fast = GR.fa; AIR.w0 = GR.w0; AIR.wb = GR.wb; }
export const parts = (score, rank, first) => Math.round(score / 300) + ({ 특: 60, 상: 40, 중: 20, 하: 10 }[rank] || 0) + (first ? 80 : 0);
