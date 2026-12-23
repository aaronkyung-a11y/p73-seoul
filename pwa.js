/* 설치 단추, 새 버전 알림, 오프라인 저장 등록 */
(() => {
  const h = document.querySelector('#tl header'); if (!h || !('serviceWorker' in navigator)) return; const b = document.createElement('button'); b.id = 'ins'; b.hidden = true; h.append(b);
  let ask = null, wait = null, act = null; const show = (t, f) => { b.textContent = t; act = f; b.hidden = false; }; b.onclick = () => act && act();
  const inst = () => { if (ask && !wait) show('앱으로 설치', async () => { const q = ask; ask = null; b.hidden = true; q.prompt(); const r = await q.userChoice; if (r.outcome !== 'accepted') { ask = q; } }); };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; inst(); }); addEventListener('appinstalled', () => { ask = null; if (!wait) b.hidden = true; });
  // 아이폰은 설치 창이 없어 방법을 적어 준다
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), alone = matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches || navigator.standalone; if (ios && !alone) { const p = document.createElement('p'); p.id = 'insp'; p.textContent = '공유 단추 → 홈 화면에 추가'; h.append(p); }
  const had = !!navigator.serviceWorker.controller; let done = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && wait && !done) { done = true; location.reload(); } });
  const ready = w => { wait = w; show('새 버전으로 바꾸기', () => { b.textContent = '바꾸는 중'; w.postMessage('go'); }); };
  const reg = async () => { try { const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); if (r.waiting && navigator.serviceWorker.controller) ready(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w); }); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); }); if (alone && navigator.storage?.persist) navigator.storage.persist(); } catch (e) { console.warn(e); } };
  // 게임을 다 불러온 뒤에 저장을 시작해 첫 실행을 느리게 하지 않는다
  const t = setInterval(() => { if (document.body.dataset.m && document.body.dataset.m !== 'load') { clearInterval(t); reg(); } }, 500);
})();
