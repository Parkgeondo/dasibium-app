/**
 * 개발용 코드 보기 단축키 — Shift+B 를 누르면 code-inspector 의 고르기 모드가 켜지고,
 * 그 상태에서 요소를 누르면 에디터에서 그 JSX 줄이 열린다(열고 나면 저절로 꺼진다). 한 번 더 누르면 끈다.
 * 플러그인 자체 단축키는 Ctrl·Alt·Shift·Meta 조합만 받아서 vite.config.ts 에서 끄고 여기서 켠다.
 * 글을 쓰는 칸에서는 대문자 B 를 쳐야 하니 가로채지 않는다.
 */
type Inspector = HTMLElement & { open: boolean };

const typing = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyB' || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  if (typing(document.activeElement)) return;
  const inspector = document.querySelector<Inspector>('code-inspector-component');
  if (!inspector) return;
  e.preventDefault();
  inspector.open = !inspector.open;
});
