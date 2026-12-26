/* 몇 명이 하는지 세기(GoatCounter). 쿠키를 쓰지 않고, 이름과 게임 기록, 초대 코드는 보내지 않는다. 클로드 안과 개발용 컴퓨터, 자동 점검에서는 세지 않는다 */
import { emb } from './site.js';
const q = new URLSearchParams(location.search), local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), to = local ? q.get('gc') : emb || navigator.webdriver ? '' : 'https://5001games.goatcounter.com/count', sent = new Set();
// 글마다 주소 끝에 ?from=이름 을 붙이면 어느 글에서 왔는지 나뉜다. 읽은 뒤에는 주소에서 지워, 다시 공유할 때 따라가지 않게 한다
const from = (/^[\w가-힣-]{1,24}$/.exec(q.get('from') || '') || [q.get('r') ? '친구 초대' : q.get('d') ? '도전장' : ''])[0];
if (q.has('from')) try { q.delete('from'); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) { }
const day = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const mem = { get() { try { return JSON.parse(localStorage.getItem('p73.seen')) || {}; } catch (e) { return {}; } }, set(v) { try { localStorage.setItem('p73.seen', JSON.stringify(v)); } catch (e) { } } };
const EV = { go: '출격', done: '임무 완료', back: '다시 온 기기', inst: '앱 설치' };
function send(k) { // 같은 것은 하루에 한 번만 보낸다
  const id = k + day(); if (!to || sent.has(id)) return; sent.add(id); const p = new URLSearchParams({ p: EV[k] ? 'p73-' + EV[k] : '/p73', t: 'P-73 ' + (EV[k] || '첫 화면'), s: [screen.width, screen.height, devicePixelRatio || 1].join(), rnd: Math.random().toString(36).slice(2, 8) });
  if (EV[k]) p.set('e', 'true'); else { let r = ''; try { if (document.referrer && new URL(document.referrer).host !== location.host) r = document.referrer; } catch (e) { } if (r) p.set('r', r); if (from) p.set('q', 'utm_campaign=' + encodeURIComponent(from)); }
  try { fetch(to + '?' + p, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', keepalive: true }).catch(() => { }); } catch (e) { }
}
export const tally = k => { if (k !== 'open') return send(k); send('open'); const m = mem.get(), d = day(); if (m.d && m.d !== d) send('back'); if (!m.a && (navigator.standalone || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches && !document.fullscreenElement)) { m.a = 1; send('inst'); } if (to) { m.d = d; mem.set(m); } };
addEventListener('appinstalled', () => { const m = mem.get(); if (m.a) return; m.a = 1; mem.set(m); send('inst'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && mem.get().d && mem.get().d !== day() && sent.size) tally('open'); }); // 켜 둔 채 날이 바뀐 경우
