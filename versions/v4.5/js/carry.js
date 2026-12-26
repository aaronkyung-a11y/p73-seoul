/* 기록 옮기기: 최고 기록, 등급, 부품, 강화를 글자 한 줄로 만들고 다시 읽는다. 합칠 때는 앞선 쪽만 남겨 잃는 것이 없게 한다 */
import { GEAR, COST } from './gear.js';
const RK = ['하', '중', '상', '특'], int = (v, a, b) => Math.min(b, Math.max(a, Math.round(+v) || 0)), sum = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
export const worth = g => g.p + GEAR.reduce((a, q) => a + COST.slice(0, g.lv[q.k] || 0).reduce((x, y) => x + y, 0), 0); // 쓴 것까지 더한 부품
export function pack(ids, best, rank, gear) {
  const b = {}, r = {}; for (const i of ids) { if (best[i]) b[i] = Math.round(best[i]); const k = RK.indexOf(rank[i]); if (k >= 0) r[i] = k; }
  const s = btoa(JSON.stringify({ b, r, p: gear.p, l: GEAR.map(g => gear.lv[g.k] || 0).join('') })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return `P73.${s}.${sum(s)}`; }
export function unpack(text, ids) { // 메신저를 거치며 섞인 다른 글이나 줄바꿈은 걸러 낸다
  const m = /P73\.([\w-]+)\.([0-9a-z]+)/.exec(String(text).replace(/\s+/g, '')); if (!m || sum(m[1]) !== m[2]) return null;
  try { const o = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))), best = {}, rank = {}, lv = {}; for (const i of ids) { const v = int(o.b?.[i], 0, 1e8); if (v) best[i] = v; const k = o.r?.[i]; if (RK[k]) rank[i] = RK[k]; } GEAR.forEach((g, n) => { const l = int(String(o.l)[n], 0, 4); if (l) lv[g.k] = l; }); return { best, rank, gear: { p: int(o.p, 0, 1e7), lv } }; } catch (e) { return null; } }
export function merge(a, b) { // a: 이 기기, b: 가져온 것
  const best = { ...a.best }, rank = { ...a.rank }; let n = 0; for (const i in b.best) if (b.best[i] > (best[i] || 0)) { best[i] = b.best[i]; n++; } for (const i in b.rank) if (RK.indexOf(b.rank[i]) > RK.indexOf(rank[i])) { rank[i] = b.rank[i]; n++; }
  const g = worth(b.gear) > worth(a.gear); return { best, rank, gear: g ? b.gear : a.gear, n, g }; }
