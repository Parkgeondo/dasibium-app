/** 3D 맵 위에 얹는 마커 하나. `RoomMap` 이 만들고 `RoomScene` 이 배치한다. */
export interface RoomMapMarker {
  key: string;
  kind: 'pin' | 'count';
  label: number | string;
  /** 도면 바운딩 박스 안에서의 위치 (0~1) */
  u: number;
  v: number;
  /** 벽 높이 대비 높이 (0 = 바닥). 개수 배지는 지붕 위로 띄운다. */
  h?: number;
  dim?: boolean;
}
