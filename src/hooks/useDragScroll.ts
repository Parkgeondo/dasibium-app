import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react';

/**
 * 손으로 누를 때 손가락·마우스는 늘 몇 px 흔들린다. 그 정도는 클릭으로 보고,
 * 이보다 크게 움직였을 때만 "끌었다"고 본다.
 */
const DRAG_SLOP = 8;

/**
 * 가로로 넘치는 줄(탭·칩·카드 행)을 터치 스와이프뿐 아니라 마우스로도 잡고 끌어서
 * 스크롤할 수 있게 한다. 터치/트랙패드는 `overflow-x: auto`만으로 이미 되지만,
 * 데스크톱 마우스 드래그는 기본으로 안 먹혀서 별도로 붙여준다.
 *
 * 끌고 나서 손을 뗄 때 안의 버튼이 눌리는 건 막아야 하지만, **그 판정이 빡빡하면
 * 평범한 클릭까지 삼켜 버린다**. 그래서 두 조건을 다 만족할 때만 클릭을 막는다 —
 * 움직임이 DRAG_SLOP 을 넘고, 실제로 스크롤 위치가 바뀌었을 것.
 */
export function useDragScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const state = useRef({ dragging: false, startX: 0, startScroll: 0, moved: false });

  const onPointerDown = (e: ReactPointerEvent<T>) => {
    const el = ref.current;
    if (!el) return;
    /* 터치는 브라우저가 알아서 스크롤한다 — 끌기는 붙이지 않되 판정은 새로 시작한다 */
    state.current = {
      dragging: e.pointerType !== 'touch',
      startX: e.clientX,
      startScroll: el.scrollLeft,
      moved: false,
    };
  };

  const onPointerMove = (e: ReactPointerEvent<T>) => {
    const el = ref.current;
    if (!el || !state.current.dragging) return;
    const dx = e.clientX - state.current.startX;
    el.scrollLeft = state.current.startScroll - dx;
    /* 끝에 닿아 더 못 가는 경우엔 스크롤이 안 움직이므로 클릭 그대로 둔다 */
    if (Math.abs(dx) > DRAG_SLOP && el.scrollLeft !== state.current.startScroll) {
      state.current.moved = true;
      /* 여기서야 포인터를 붙잡는다 — pointerdown 때 잡아 버리면 pointerup 이 컨테이너로
         리타깃돼서 click 타깃이 안쪽 버튼이 아니라 이 줄이 되고, 평범한 클릭이 통째로 사라진다 */
      if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
    }
  };

  const endDrag = (e: ReactPointerEvent<T>) => {
    const el = ref.current;
    state.current.dragging = false;
    if (el && el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  };

  /** 끌어서 스크롤한 뒤 손 떼는 순간 안의 버튼이 클릭되는 걸 막는다 */
  const onClickCapture = (e: ReactMouseEvent<T>) => {
    if (!state.current.moved) return;
    e.preventDefault();
    e.stopPropagation();
    /* 한 번 막고 나면 바로 푼다 — 안 그러면 다음 클릭까지 따라 막힌다 */
    state.current.moved = false;
  };

  return {
    ref,
    dragProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onClickCapture,
    },
  };
}
