/** 3D 맵 위에 얹는 마커 하나. `RoomMap` 이 만들고 `RoomScene` 이 배치한다. */
export interface RoomMapMarker {
  key: string;
  /** pin 물방울 핀(번호) · count 뭉침 배지 · dot 누를 수 없는 주황 점 · spot 찍은 자리(점 + 퍼지는 원 + 방 말풍선) */
  kind: 'pin' | 'count' | 'dot' | 'label' | 'spot';
  label: number | string;
  /** 도면 바운딩 박스 안에서의 위치 (0~1) */
  u: number;
  v: number;
  /** 벽 높이 대비 높이 (0 = 바닥). 개수 배지는 지붕 위로 띄운다. */
  h?: number;
  dim?: boolean;
  /** 이름표만 — 강조(이 사진이 찍힌 방처럼) */
  strong?: boolean;
  /** 이름표만 — 누르면 `onLabelClick` 으로 돌려줄 방 id */
  labelId?: string;
  /** 이름표만 — 간추린 전체 보기에서 그 방의 번호 핀 개수 (0 이면 생략) */
  count?: number;
  /** 핀에 붙은 사진. 있으면 핀을 한 번 누르면 이 사진 썸네일로 펼쳐진다 */
  thumb?: string;
  /** 새로 추가된 사진 자리 — 점은 링, 핀은 모서리 점 */
  fresh?: boolean;
  /** 퇴거 때 파손으로 판정한 자리 — 핀을 빨간색으로 */
  damage?: boolean;
}
