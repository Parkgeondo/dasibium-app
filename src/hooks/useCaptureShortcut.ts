import { useEffect, type RefObject } from 'react';
import { useToast } from './useToast';

/**
 * Ctrl+Shift+S(맥은 ⌘+Shift+S) — 지금 보이는 앱 화면(기기 프레임 안)을 PNG 로 저장하고 클립보드에도 복사한다.
 * Ctrl+Shift+F(⌘+Shift+F) — 같은 방식인데 본문 스크롤을 끝까지 펼쳐 세로로 긴 한 장으로 찍는다.
 * Ctrl+T 는 크롬·엣지가 새 탭으로 먼저 가져가 페이지에 키가 오지 않아서 이 조합을 쓴다.
 * 캡처 라이브러리는 누를 때만 불러와 초기 번들에 안 들어간다.
 * 3D 맵(WebGL)은 scene3d 의 preserveDrawingBuffer 덕분에 마지막 그림이 남아 같이 찍힌다.
 */
export function useCaptureShortcut(target: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let busy = false;

    const onKey = async (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || (e.code !== 'KeyS' && e.code !== 'KeyF')) return;
      e.preventDefault();
      const el = target.current;
      if (!el || busy) return;
      busy = true;
      const full = e.code === 'KeyF';
      let restore = () => {};
      try {
        if (full) restore = await expandForFullCapture(el);
        await loadLazyImages(el);
        const { domToBlob, domToCanvas } = await import('modern-screenshot');
        const opts = {
          // 가로로 넘겨 둔 필름스트립·캐러셀, 내려 둔 본문이 처음 위치로 돌아가 찍히지 않게
          features: { restoreScrollPosition: true },
          // 데스크톱 미리보기의 둥근 폰 테두리·그림자는 빼고 화면만
          style: { borderRadius: '0', boxShadow: 'none' },
        };
        /* 새로 붙은 요소(방금 연 바텀시트·스크림 등)는 첫 캡처에서 빠진다 — 두 번째부터 제대로 찍힌다.
           그래서 작게 한 번 먼저 찍어 버리고 진짜를 찍는다 */
        await domToCanvas(el, { ...opts, scale: 0.2 });
        const blob = await domToBlob(el, { ...opts, scale: 2, type: 'image/png' });
        if (!blob) throw new Error('empty');

        const page = location.pathname.replace(/^\/+|\/+$/g, '').replace(/\//g, '_') || 'home';
        const d = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `capture_${page}${full ? '_full' : ''}_${stamp}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);

        // 클립보드는 되는 브라우저에서만 — 실패해도 파일은 이미 저장됨
        await navigator.clipboard?.write([new ClipboardItem({ 'image/png': blob })]).catch(() => {});
        restore();
        restore = () => {};
        useToast.getState().show(full ? '화면 전체를 세로로 캡처했어요' : '화면을 캡처했어요');
      } catch {
        useToast.getState().error('화면 캡처에 실패했어요');
      } finally {
        restore();
        busy = false;
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target]);
}

/**
 * 화면 밖이라 아직 안 불러온 loading="lazy" 사진(가로로 넘기는 핀 바 등)을 지금 불러온다.
 * 그대로 두면 modern-screenshot 이 그 사진이 뜨길 기본 30초(timeout)씩 기다려
 * 사진 많은 화면(임차인 상태 확인)은 단축키를 눌러도 한참 반응이 없었다 — 31초 → 1초.
 */
async function loadLazyImages(root: HTMLElement) {
  const pending = [...root.querySelectorAll('img')].filter((img) => !img.complete);
  pending.forEach((img) => (img.loading = 'eager'));
  await Promise.all(pending.map((img) => img.decode().catch(() => {})));
}

/**
 * 세로 전체 캡처용 — 지금 화면에서 가장 길게 스크롤되는 영역(보통 ScreenLayout 본문)만큼
 * 기기 프레임 높이를 늘려, 상단바·하단 버튼은 위아래에 한 번씩 두고 본문이 끝까지 펼쳐지게 한다.
 * 돌려받은 함수로 원래대로 되돌린다.
 */
async function expandForFullCapture(device: HTMLElement): Promise<() => void> {
  /* 화면 전환 중엔 두 화면이 겹쳐 있으니 마지막(새로 들어온) 화면 안에서 찾는다 */
  const screens = device.querySelectorAll<HTMLElement>(':scope > [data-enter]');
  const root = screens[screens.length - 1] ?? device;
  let scroller: HTMLElement | null = null;
  let extra = 0;
  root.querySelectorAll<HTMLElement>('*').forEach((n) => {
    const oy = getComputedStyle(n).overflowY;
    if (oy !== 'auto' && oy !== 'scroll') return;
    const more = n.scrollHeight - n.clientHeight;
    if (more > extra) {
      extra = more;
      scroller = n;
    }
  });
  if (!scroller || extra < 1) return () => {};

  const target: HTMLElement = scroller;
  const prevTop = target.scrollTop;
  const prev = device.getAttribute('style');
  target.scrollTop = 0;
  device.style.height = `${device.offsetHeight + extra}px`;
  device.style.maxHeight = 'none';
  device.style.flex = '0 0 auto';
  /* 늘어난 높이로 다시 그려질 때까지 두 프레임 기다린다 */
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  return () => {
    if (prev == null) device.removeAttribute('style');
    else device.setAttribute('style', prev);
    target.scrollTop = prevTop;
  };
}
