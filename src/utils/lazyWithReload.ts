import { lazy } from 'react';
import type { ComponentType } from 'react';

const KEY = 'manyfast-stale-chunk-reload';

/**
 * 새로 배포한 뒤, 예전 버전이 열려 있던 화면이 이미 지워진 조각 파일(예: RoomScene3D-옛해시.js)을 찾으면
 * "Failed to fetch dynamically imported module" 로 화면이 깨진다 — 한 번만 새로고침해서 새 버전을 받는다.
 * 10초 안에 또 실패하면(진짜 네트워크 문제) 새로고침을 되풀이하지 않고 오류를 그대로 넘긴다.
 */
export function reloadOnceForStaleChunk(err: unknown): boolean {
  const msg = String((err as Error)?.message ?? err);
  if (!/dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(msg)) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 10_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* 저장소를 못 쓰는 환경 — 그래도 한 번은 새로고침한다 */
  }
  window.location.reload();
  return true;
}

/** React.lazy 와 같지만, 배포로 사라진 조각 파일이면 새로고침으로 넘긴다 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithReload<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((err) => {
      /* 새로고침하는 동안엔 끝나지 않는 약속으로 둬서 오류 화면이 번쩍이지 않게 */
      if (reloadOnceForStaleChunk(err)) return new Promise<{ default: T }>(() => {});
      throw err;
    }),
  );
}
