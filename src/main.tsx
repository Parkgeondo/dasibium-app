import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import './styles/global.css';
import { reloadOnceForStaleChunk } from './utils/lazyWithReload';

/* 배포 직후 열려 있던 예전 화면이 지워진 조각 파일을 미리 받으려다 실패할 때 — 새로고침으로 새 버전을 받는다 */
window.addEventListener('vite:preloadError', (e) => {
  if (reloadOnceForStaleChunk(new Error('Failed to fetch dynamically imported module'))) e.preventDefault();
});

/* 개발 서버에서만 — Shift+B 로 코드 보기(요소를 누르면 에디터에서 그 줄이 열린다) */
if (import.meta.env.DEV) void import('./devInspector');

/* iOS 사파리는 터치 리스너가 하나도 없으면 :active 를 안 켠다 — 누름 반응(motion.css)이 폰에서도 보이게 */
document.addEventListener('touchstart', () => {}, { passive: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
