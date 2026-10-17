import type { PhotoPin } from '../../data/derive';
import type { RecordItem } from '../../types/domain';
import { RoomToolsMap } from './RoomToolsMap';

/**
 * 입주 기록 지도 — 임대인 "입주 상태 기록"과 임차인 "상태 기록"이 같이 쓴다.
 * 처음엔 방 이름표만, 방(이름표 · 도면 · 오른쪽 방 목록)을 고르면 그 방으로 다가가고
 * 그 방 사진만 번호 핀(누르면 썸네일 → 사진 자세히보기)으로 나타난다. 오른쪽 둘째 열이 그 방의 핀 목록.
 * 방 · 핀 도구는 `RoomToolsMap` 이 맡는다 — 사진이 하나도 없으면 목록은 숨는다.
 */
export function RecordRoomMap({
  items,
  pins,
  photoSrc,
  onOpen,
  fresh,
}: {
  items: RecordItem[];
  pins: PhotoPin[];
  photoSrc: (ref: string) => string;
  /** 썸네일을 눌렀을 때 — 그 사진 자세히보기로 */
  onOpen: (pin: PhotoPin) => void;
  /** 새로 들어온 사진(`freshPhotoRefs`) — 그 자리 점에 링 */
  fresh?: ReadonlySet<string>;
}) {
  /* 핀마다 어느 방인지 — 항목의 방(거실·침실·주방·욕실…) */
  const roomOf = new Map(items.map((i) => [i.id, i.room]));
  return (
    <RoomToolsMap
      expandable
      pins={pins.map((p) => ({
        no: p.no,
        x: p.x,
        y: p.y,
        h: p.h,
        thumb: photoSrc(p.ref),
        fresh: fresh?.has(p.ref),
        room: p.room ?? roomOf.get(p.itemId),
        label: p.label,
      }))}
      onPinClick={(no) => {
        const pin = pins.find((p) => p.no === no);
        if (pin) onOpen(pin);
      }}
    />
  );
}
