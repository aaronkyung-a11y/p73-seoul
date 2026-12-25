/* 무장: 무장대가 두 곳 있고 다섯 가지 가운데 하나씩 싣는다. 같은 것을 두 곳에 실으면 한 덩어리로 합친다.
   n: 이름, c(l): 한 곳에 싣는 수, s(l): 보급 한 번에 받는 수, d: 피해, l: 정비 '유도탄' 단계(0~4) */
export const ARM = {
  aam: { n: '유도탄', f: '단거리 유도탄', use: '공중과 지상 모두. 고루 쓴다', c: (l, i) => (6 + l + (i ? 0 : 1)) >> 1, s: (l, i) => i ? 1 + (l > 3) : 1 + (l > 1), d: 16, rg: 1500, rgG: 1100, an: .54, lt: .22, rp: .14, rt: 1 },
  lr: { n: '장거리', f: '장거리 유도탄', use: '폭격기와 에이스. 멀리서 크게 때린다', c: l => 2 + (l >> 1), s: () => 1, d: 46, rg: 3600, an: .46, lt: .45, rp: .4, rt: 3, air: 1 },
  mini: { n: '소형탄', f: '소형 유도탄', use: '드론 떼. 한 번에 넷까지 나눠 쏜다', c: l => 8 + 2 * l, s: () => 4, d: 5.4, rg: 1100, an: .66, lt: .07, rp: .07, rt: .5 },
  rkt: { n: '로켓', f: '로켓', use: '대공포와 가까운 적. 누르는 동안 쏟아붓는다', c: l => 14 + 3 * l, s: () => 7, d: 9, rg: 1300, an: .2, lt: 9, rp: .1, rt: .35, dumb: 1 },
  bmb: { n: '폭탄', f: '유도 폭탄', use: '지상과 기함. 둘레까지 날려 버린다', c: l => 2 + (l >> 1), s: () => 1, d: 90, rg: 1900, an: .95, lt: .4, rp: .5, rt: 3.5, gnd: 1 } };
export const KEYS = Object.keys(ARM), DEF = ['aam', 'aam'];
export const okArms = a => Array.isArray(a) && a.length === 2 && a.every(k => ARM[k]) ? [...a] : [...DEF];
export function rack(a, l = 0, ml = 1) { // 실제로 싣는 것. 같은 종류는 합친다
  const o = []; a.forEach((k, i) => { const q = o.find(p => p.k === k), c = ARM[k].c(l, k === 'aam' && !q && i ? 0 : i), s = ARM[k].s(l, q ? 1 : 0); if (q) { q.m += c; q.n += c; q.s += s; } else o.push({ k, n: c, m: c, s, t: 0 }); }); if (ml !== 1) for (const q of o) q.n = q.m = Math.max(1, Math.round(q.m * ml)); return o; } // ml: 기체가 싣는 몫
export const total = (k, l) => ARM[k].c(l, 0);
