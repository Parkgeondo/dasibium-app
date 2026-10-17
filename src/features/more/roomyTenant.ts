import { toCardPercent } from '../../components/organisms/RoomMap';
import { lhStandards, newConfirm } from '../../data/mock';
import type { RecordItem, RoomName, Tenant } from '../../types/domain';
import { settleDoors, toDrawnRoom, type ModuleKind, type RoomModule } from '../room-assemble/model';

/**
 * 개발용 임시 세입자 — 방이 9개라 방 버튼 줄이 넘칠 때(양 끝 흐림)를 확인하려고 만든다.
 * 더보기 › 개발용에서 넣고, 저장하지 않으므로(`tmp-` 아이디는 persist 에서 뺀다) 새로고침하면 사라진다.
 * 사진 방 이름은 데이터 모델의 4가지(거실·침실·주방·욕실) 밖이라 확인용으로만 억지로 넣는다.
 */
export const ROOMY_TENANT_ID = 'tmp-roomy';

const W = 16;
const H = 10;
const mod = (kind: ModuleKind, name: string, x: number, y: number, w: number, h: number): RoomModule => ({
  id: `roomy-${kind}-${x}-${y}`,
  kind,
  name,
  x,
  y,
  w,
  h,
});

const ROOMS: RoomModule[] = [
  mod('entry', '현관', 0, 0, 3, 3),
  mod('bath', '욕실', 0, 3, 3, 4),
  mod('balcony', '베란다', 0, 7, 3, 3),
  mod('kitchen', '주방', 3, 0, 5, 4),
  mod('living', '거실', 3, 4, 5, 6),
  mod('master', '침실', 8, 0, 5, 5),
  mod('room', '작은방', 8, 5, 5, 5),
  mod('utility', '다용도실', 13, 0, 3, 5),
  mod('dress', '드레스룸', 13, 5, 3, 5),
];

/** 그 방 가운데쯤(조금씩 비켜서)에 사진 핀 */
const pinIn = (r: RoomModule, h: number, i: number) => {
  const p = toCardPercent((r.x + r.w * (0.4 + 0.1 * (i % 3))) / W, (r.y + r.h * 0.5) / H);
  return { x: p.x, y: p.y, h };
};

const item = (id: string, name: string, h: number, refs: string[]): RecordItem => ({
  id,
  room: '거실',
  name,
  photos: refs.map((ref, i) => {
    const r = ROOMS[i % ROOMS.length];
    return { ref, pin: pinIn(r, h, i), room: r.name as RoomName };
  }),
  standard: lhStandards[name] ?? '',
  shotAt: '2026.09.01',
});

export function makeRoomyTenant(): Tenant {
  return {
    id: ROOMY_TENANT_ID,
    buildingId: 'b2',
    name: '임시 방많음',
    unit: '302호',
    contract: {
      tenantName: '임시 방많음',
      landlordName: '이정훈',
      unit: '논현 오피스텔 302호',
      address: '인천 남동구 논현동 000-00',
      startDate: '2026.09.01',
      endDate: '2028.08.31',
      deposit: 10_000_000,
      monthlyRent: 900_000,
      payDay: '매월 1일',
      moveInRecordedAt: '2026.09.01',
      moveOutShotAt: '',
    },
    items: [
      /* 벽지는 9개 방 모두, 바닥은 6개, 전등은 5개 방에 사진 */
      item('wall', '벽지(도배)', 0.5, ['wall/in-1', 'wall/in-2', 'wall/in-3', 'wall/in-4', 'window/in-1', 'window/in-2', 'window/in-3', 'window/in-4', 'window/in-5']),
      item('floor', '바닥(장판·마루)', 0.05, ['floor/in-1', 'floor/in-2', 'floor/in-3', 'floor/in-4', 'door/in-1', 'door/in-2']),
      item('light', '전등', 0.95, ['light/in-1', 'light/in-2', 'light/in-3', 'aircon/in-1', 'aircon/in-2']),
    ],
    pins: [],
    objections: [],
    confirm: newConfirm(),
    room: toDrawnRoom({ rooms: ROOMS, doors: settleDoors(ROOMS) }),
    share: null,
  };
}
