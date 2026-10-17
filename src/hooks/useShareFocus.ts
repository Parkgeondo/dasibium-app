import { useLocation } from 'react-router-dom';

/** 공유 메시지의 항목 버튼을 눌러 들어올 때만 따라오는 표시 정보 */
export interface ShareFocus {
  itemId: string;
  kind: 'added' | 'updated' | 'removed';
  /** 이번 공유로 새로 들어온 사진 */
  photoRefs: string[];
  /** 원상 복구 기준이 바뀌었는지 */
  standardChanged: boolean;
  /** 메시지에 적힌 한 줄 (예: "사진 1장 추가") */
  detail: string;
  /* 새로 공유된 항목(added)이면 photoRefs 가 그 항목 사진 전부 — 수정 항목과 같은 테두리로 보인다 */
}

/**
 * 대화방 공유 카드에서 항목을 눌러 들어왔을 때만 값이 있다 (라우터 location.state).
 * state 는 그 한 번의 이동에만 붙으므로, 나갔다가 목록·세입자 카드로 다시 들어오면 null — 표시가 사라진다.
 * 사진 자세히보기에 다녀와 뒤로 오면 같은 기록으로 돌아오는 것이라 표시가 유지된다.
 */
export function useShareFocus(itemId: string | undefined): ShareFocus | null {
  const { state } = useLocation();
  const focus = (state as { shareFocus?: ShareFocus } | null)?.shareFocus;
  return focus && focus.itemId === itemId ? focus : null;
}
