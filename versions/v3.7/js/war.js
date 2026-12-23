/* 서울 방어전: 열한 구역을 이레 동안 지키고 여드레째에 기함을 잡는다. 하루에 한 곳만 직접 나갈 수 있다 */
import { AREA } from './daily.js';
const Q = n => AREA.find(a => a.n === n);
const AIR = { n: '서울공항', at: [11060, 9700], start: [11085, 9300, 190], air: [10900, 6500, 290], guns: [[10500, 6500], [11500, 6100], [10250, 5300], [11300, 5000], [10700, 4300]], path: [[9300, 700, 320], [9900, 3300, 330], [10650, 6300, 280], [11080, 9700, 230]] };
/* m: 지도에서 이름을 적을 자리, r: 구역이 하는 일, x: 잃으면 */
export const SEC = [
  { id: 'yong', q: Q('용산'), m: [-1900, 900], r: '지휘소', d: '여기가 무너지면 전쟁이 끝난다.' },
  { id: 'air', q: AIR, m: [11060, 9900], r: '활주로', d: '무장을 가득 싣고 뜬다. 잃으면 절반만 싣는다.' },
  { id: 'jam', q: Q('잠실'), m: [9700, 2900], r: '편대 기지', d: '송골매가 함께 난다. 잃으면 혼자 난다.' },
  { id: 'buk', q: Q('북악산'), m: [-2100, -6300], r: '레이더', d: '무엇이 오는지 미리 안다. 잃으면 모른다.' },
  { id: 'sung', q: Q('성수'), m: [4300, -300], r: '정비창', d: '기체를 하룻밤에 다 고친다. 잃으면 35만 고친다.' },
  { id: 'yeo', q: Q('여의도'), m: [-5300, 1500], r: '방공 포대', d: '비워 둔 구역의 피해를 줄인다.' },
  { id: 'sang', q: Q('상암'), m: [-9000, -2100], r: '보급 기지', d: '싸우는 동안 보급이 자주 떨어진다.' },
  { id: 'gang', q: Q('강남'), m: [3000, 3700], r: '부품 공장', d: '날마다 부품 40을 만든다.' },
  { id: 'gwang', q: Q('광화문'), m: [-1300, -3300], r: '시민 본부', d: '모든 구역이 날마다 6씩 회복한다.' },
  { id: 'dong', q: Q('동대문'), m: [2100, -3500], r: '공구 시장', d: '날마다 부품 25를 만든다.' },
  { id: 'sin', q: Q('신촌'), m: [-5200, -2300], r: '통신소', d: '지켜 낸 구역이 더 많이 회복한다.' }];
export const byId = i => SEC.find(s => s.id === i), DAYS = 7;
export const TY = { air: ['편대', 42], guns: ['대공포', 46], bomb: ['폭격기', 56], ace: ['에이스', 62] };
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const J = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 44032; return w + (c >= 0 && c % 28 ? a : b); }; const own = (w, i) => w.sec[i].o === 1; export const held = w => SEC.filter(s => own(w, s.id)).length;
export function newWar(run = 1, seed = (Math.random() * 1e9) | 0) { const w = { v: 1, run, seed, d: 1, sec: {}, hull: 100, atk: [], news: ['적 기함이 서울로 오고 있습니다. 이레만 버티면 우리가 먼저 칩니다.'], end: '', send: '', win: 0, sorties: 0 }; const r = rng(seed + 5); for (const s of SEC) w.sec[s.id] = { o: 1, h: s.id === 'yong' ? 100 : 70 + (r() * 7 | 0) * 5 }; plan(w); return w; }
function plan(w) { // 오늘 적이 노리는 곳. 약해진 곳과 적의 땅 옆을 먼저 노리고, 지휘소는 나중에 노린다
  const r = rng(w.seed + w.d * 7919); for (let i = 0; i < 4; i++) r(); w.send = ''; if (w.d > DAYS) { w.atk = [{ id: ['yong', 'gwang', 'jam'][(w.run - 1) % 3], t: 'boss' }]; return; }
  const n = [2, 3, 4, 4, 5, 5, 5][w.d - 1] + (w.run > 1 ? 1 : 0), foe = SEC.filter(s => !own(w, s.id)), L = SEC.filter(s => own(w, s.id)).map(s => { const near = foe.some(f => Math.hypot(f.q.at[0] - s.q.at[0], f.q.at[1] - s.q.at[1]) < 5200); return { id: s.id, k: (s.id === 'yong' ? w.d < 3 ? 0 : w.d < 5 ? .5 : 1.1 : 1) * (near ? 1.8 : 1) * (1 + (100 - w.sec[s.id].h) / 90) }; });
  w.atk = []; while (w.atk.length < n && L.length) { let t = r() * L.reduce((a, q) => a + q.k, 0), i = 0; while (i < L.length - 1 && (t -= L[i].k) > 0) i++; const p = r(), ty = p < .32 ? 'air' : p < .60 ? 'guns' : p < (w.d > 2 ? .84 : 1) ? 'bomb' : 'ace'; w.atk.push({ id: L[i].id, t: ty }); L.splice(i, 1); } }
export const dmgOf = (w, a) => Math.round((TY[a.t][1] + (w.d > 4 ? 6 : 0) + (w.run - 1) * 4 - (own(w, 'yeo') ? 10 : 0)) * (w.send === a.id ? .3 : 1));
/* 하루를 마친다. id: 직접 나간 구역, win: 이겼는지, hp: 돌아온 기체 */
export function resolve(w, id, win, hp) {
  const N = [], nm = i => byId(i).q.n; w.sorties++; if (win) w.win++; const S = w.sec, a0 = w.atk.find(a => a.id === id);
  if (a0?.t === 'boss') { w.end = win ? 'win' : 'lose'; w.news = [win ? '기함이 떨어졌습니다. 서울을 지켰습니다.' : '기함을 막지 못했습니다.']; return w.news; }
  if (a0) { if (win) { S[id].h = Math.min(100, S[id].h + (own(w, 'sin') ? 40 : 25)); N.push(`${nm(id)} 방어에 성공했습니다.`); } else { S[id].h -= 60; N.push(`${nm(id)} 방어에 실패했습니다. 방어력 -60`); } } else if (win) { S[id] = { o: 1, h: 60 }; N.push(`${nm(id)} 탈환! 다시 우리 구역입니다.`); } else N.push(`${nm(id)} 탈환에 실패했습니다.`);
  for (const a of w.atk) { if (a.id === id) continue; const d = dmgOf(w, a); S[a.id].h -= d; N.push(w.send === a.id ? `송골매가 ${nm(a.id)}에서 버텼습니다. 방어력 -${d}` : `${nm(a.id)} 방어력 -${d}`); }
  for (const s of SEC) { const q = S[s.id]; if (q.o && q.h <= 0) { q.o = 0; q.h = 100; N.push(`${J(s.q.n, '을', '를')} 빼앗겼습니다. ${J(s.r, '을', '를')} 쓸 수 없습니다.`); } } if (own(w, 'gwang')) for (const s of SEC) if (S[s.id].o) S[s.id].h = Math.min(100, S[s.id].h + 6);
  w.hull = Math.round(Math.min(100, Math.max(10, hp) + (own(w, 'sung') ? 100 : 35))); const add = (own(w, 'gang') ? 40 : 0) + (own(w, 'dong') ? 25 : 0); w.d++; w.news = N; w.add = add;
  if (!own(w, 'yong')) { w.end = 'lose'; N.unshift('지휘소가 무너졌습니다.'); } else if (held(w) < 5) { w.end = 'lose'; N.unshift('남은 구역이 다섯이 안 됩니다. 더 버틸 수 없습니다.'); } else plan(w); return N; }
export const wingOk = w => own(w, 'jam') && !w.send, known = w => own(w, 'buk');
export function warStage(w, id) { // 구역과 적에 맞춘 짧은 출격
  const s = byId(id), q = s.q, a0 = w.atk.find(a => a.id === id), t = a0 ? a0.t : 'take', r = rng(w.seed + w.d * 131 + SEC.indexOf(s) * 17); for (let i = 0; i < 4; i++) r(); const d = w.d, A = q.air, hard = d > 4 ? 1 : 0, up = (dx, dz, dy) => [A[0] + dx, A[1] + dz, A[2] + dy], shuf = L => { L = L.slice(); for (let i = L.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [L[i], L[j]] = [L[j], L[i]]; } return L; };
  const wing = { t: 'air', txt: '적 편대', say: '', g: [{ k: 'wasp', n: 5 + hard, at: A }] }, tail = { t: 'air', txt: '남은 적', say: '마지막 무리가 옵니다. 하나도 보내지 마십시오.', g: [{ k: 'jet', n: 1 + hard, at: up(300, -200, 160) }, { k: 'wasp', n: 4, at: up(-150, 100, 40) }] }, gun = n => ({ t: 'guns', txt: '대공포', say: `${q.n} 옥상에 대공포가 들어섰습니다. 다 부수십시오.`, at: shuf(q.guns).slice(0, n), g: [{ k: 'wasp', n: 3, at: up(150, 100, 60) }], more: hard }), v = r() * 4 | 0, N = ['붉은솔개', '참수리', '수리부엉이', '검독수리'], P1 = q.path[1];
  const steps = t === 'air' ? [wing, { t: 'air', txt: '적 전투기', say: '적 전투기가 뒤따라 들어옵니다.', g: [{ k: 'jet', n: 2 + hard, at: up(0, 0, 140) }, { k: r() < .5 ? 'ray' : 'gunner', n: 3, at: up(-200, 150, 30) }] }, tail] : t === 'guns' ? [wing, gun(5), tail] : t === 'bomb' ? [{ t: 'bomb', txt: '폭격기', say: `폭격기가 ${q.n} 쪽으로 옵니다. 둘을 놓치면 막지 못합니다.`, path: q.path, n: 2 + hard, g: [{ k: 'wasp', n: 3, at: [P1[0], P1[1], P1[2] + 40] }] }, { t: 'air', txt: '적 전투기', say: '폭격기를 지키던 전투기가 남았습니다.', g: [{ k: 'jet', n: 2, at: up(0, 0, 140) }] }, ...(d > 2 ? [tail] : [])] : t === 'ace' ? [wing, tail, { t: 'air', txt: '적 에이스', say: `에이스 ${N[v]}입니다. 뒤를 내주지 마십시오.`, g: [{ k: 'ace', v, n: 1, at: up(300, 200, 170) }, { k: 'jet', n: 1 + hard, at: up(200, 0, 150) }] }] : t === 'boss' ? [{ t: 'air', txt: '호위 편대', say: '', g: [{ k: 'jet', n: 2, at: up(0, 0, 120) }, { k: 'wasp', n: 3 + Math.max(0, 9 - held(w)), at: A }] }, { t: 'boss' }] : [{ ...gun(5), say: `${q.n}에 적 대공포가 자리 잡고 있습니다. 모두 부수고 되찾으십시오.` }, { t: 'air', txt: '남은 적', say: '마지막 적 편대가 버티고 있습니다.', g: [{ k: 'jet', n: 1 + hard, at: up(0, 0, 140) }, { k: 'wasp', n: 4, at: A }] }];
  const time = ['dawn', 'day', 'dusk', 'night'][r() * 4 | 0], p = r(), wx = p < .55 ? 'clear' : p < .75 ? 'rain' : p < .9 ? 'snow' : 'fog', bs = t === 'boss' ? [Q('여의도').boss, Q('광화문').boss, Q('잠실').boss][(w.run - 1) % 3] : null;
  return { id: 'war', sec: id, name: t === 'boss' ? '기함 요격' : q.n + (a0 ? ' 방어' : ' 탈환'), sub: `서울 방어전 ${d}일째`, time, wx, mus: ['m1', 'm2', 'm3'][r() * 3 | 0], start: q.start, face: [A[0], A[1]], lv: .36 + d * .012 + (w.run - 1) * .05, leak: t === 'bomb' ? 2 : 0, call: a0 ? `해동청, ${q.n}입니다. ${t === 'boss' ? '기함이 보입니다. 끝을 냅시다.' : '적이 이미 들어와 있습니다.'}` : `해동청, ${J(q.n, '을', '를')} 되찾으러 갑니다.`, steps, boss: bs, hull: w.hull, half: own(w, 'air') ? 0 : 1, kk: own(w, 'sang') ? 5 : 0, solo: !wingOk(w), arms: { air: ['mini', 'aam'], guns: ['aam', 'rkt'], bomb: ['lr', 'aam'], ace: ['aam', 'lr'], boss: ['aam', 'bmb'], take: ['rkt', 'bmb'] }[t] }; }
