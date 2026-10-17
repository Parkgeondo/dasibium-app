import { PHOTO_KEYS, type PhotoKey } from './photoCatalog';
import { settleDoors, TENANT_ROOMS, toDrawnRoom } from '../features/room-assemble/model';
import { GRID, planBounds } from '../features/room-draw/geometry';
import type {
  Building,
  Contract,
  Dashboard,
  DamagePin,
  DrawnRoom,
  Objection,
  ObjectionPin,
  RecordItem,
  RoomPiece,
  Tenant,
  TenantConfirm,
} from '../types/domain';
import type { PhotoMark } from '../store/appStore';

/* ══════════════════════════════════════════════════════════════════════
   Figma 파일(oFSpZkLvC32dyUnKwHMVbo)에 적힌 값을 그대로 옮긴 더미 데이터.

   이 앱의 목적은 디자인 재현이므로 숫자끼리 아귀가 맞는지는 따지지 않는다
   (원본에도 안 맞는 곳이 있고, 그것까지 그대로 둔다).
   문구·금액·날짜를 바꾸고 싶으면 이 파일만 고치면 된다.
   ══════════════════════════════════════════════════════════════════════ */

export const TODAY = '2026.09.21';

export const contract: Contract = {
  tenantName: '최노은',
  landlordName: '이정훈',
  unit: '숭의동 2차 101동 101호',
  address: '인천 미추홀구 숭의동 000-00',
  /* 입주 기록(2026.06.21)에 맞춰 이제 막 들어온 계약 — 만료까지 한참 남아 D-day 배지가 안 붙는다 */
  startDate: '2026.06.21',
  endDate: '2028.06.20',
  deposit: 50_000_000,
  monthlyRent: 850_000,
  payDay: '매월 7일',
  moveInRecordedAt: '2026.06.21',
  moveOutShotAt: '2026.07.02',
};

/** 핀 1개당 복구 가격 — 파일 전체 단일 단가 */
export const PIN_UNIT_COST = 120_000;

/**
 * LH「임대주택 수선비 부담 및 원상복구 기준」(2022.06) 의 항목별 기본 문구.
 * 별표2「퇴거 시 주요항목에 대한 사례별 원상복구비 부과 기준」의
 * 미부과(임대인 부담) / 부과(임차인 부담) 구분을 항목 이름에 맞춰 한 줄로 옮긴 것이다.
 * 항목을 새로 만들면 이 문구가 먼저 들어가고, 임대인이 고치면 고친 값이 우선한다.
 */
export const lhStandards: Record<string, string> = {
  '벽지(도배)':
    '압정·핀 구멍, 일조에 의한 변색, 가구에 눌린 자국은 임대인 부담. 찢김·낙서·오염, 담배 그을음, 사회 통념을 넘는 못박기는 임차인 부담입니다.',
  전등: '전구·형광등은 임차인이 교체하는 소모성 자재. 안정기·스위치의 노후 작동 불량은 임대인 부담입니다.',
  '방문 손잡이·문':
    '문틀 변형·휨과 개폐 불량, 손잡이·경첩의 노후 마모는 임대인 부담. 파손·탈락과 오염은 임차인 부담입니다.',
  '바닥(장판·마루)':
    '생활 중 생기는 잔기스·찍힘과 누수로 인한 변색·곰팡이는 임대인 부담. 이삿짐에 의한 훼손, 통상 범위를 넘는 패임·파손은 임차인 부담입니다.',
  '창문·창틀':
    '창틀 마모·개폐 불량과 유리의 자연적 깨짐은 임대인 부담. 고의로 깨진 유리, 방충망 찢김·망실, 부착물 자국은 임차인 부담입니다.',
  신발장:
    '노후에 따른 교체와 랩핑지 들뜸은 임대인 부담. 사용 부주의로 인한 오염·그을림, 과도한 수납으로 인한 탈락은 임차인 부담입니다.',
  /* LH 별표에 붙박이장 항목은 따로 없다 — 같은 수납 가구인 신발장 기준을 같이 쓴다 (원문 확인 필요) */
  붙박이장:
    '노후에 따른 교체와 랩핑지 들뜸은 임대인 부담. 사용 부주의로 인한 오염·그을림, 과도한 수납으로 인한 탈락은 임차인 부담입니다.',
  '몰딩·걸레받이':
    '노후와 누수로 인한 들뜸·곰팡이는 임대인 부담. 오염과 훼손은 임차인 부담입니다.',
  화장실:
    '타일 들뜸·크랙, 도기의 자연 균열, 수전·배관 노후는 임대인 부담. 파손·깨짐, 부착물 자국, 부주의로 인한 배수 막힘은 임차인 부담이고 양변기 시트는 소모품입니다.',
  주방: '싱크대 노후 교체와 상판의 자연 균열, 수전·배관 노후는 임대인 부담. 문짝 오염·그을림, 상판에 눌은 자국, 부주의로 인한 배수 막힘, 렌지후드 필터 교체는 임차인 부담입니다.',
  /* 제9조②다 — 에어컨 설치를 위한 천공은 임차인이 되돌릴 의무가 없다 (별표4 기준 주체도 LH) */
  '에어컨 타공·실외기':
    '에어컨 설치를 위한 배관 천공·고정 자국은 임차인이 되돌릴 의무가 없습니다. 다만 누수를 방치해 생긴 벽·바닥 2차 피해는 임차인 부담입니다.',
};

/** 항목 이름에 맞는 LH 기본 문구. 목록에 없는 항목은 임대인이 직접 적어야 한다 */
export const lhStandardFor = (itemName: string): string => lhStandards[itemName] ?? '';

/**
 * 세입자를 새로 만들면 입주 상태 기록이 이 다섯 항목으로 시작한다.
 * 사진은 아직 없고 기준만 LH 문구로 채워져 있어, 임대인은 사진만 찍으면 된다.
 */
const DEFAULT_ITEMS = [
  { id: 'wall', room: '거실', name: '벽지(도배)' },
  { id: 'light', room: '거실', name: '전등' },
  { id: 'door', room: '침실', name: '방문 손잡이·문' },
  { id: 'floor', room: '거실', name: '바닥(장판·마루)' },
  { id: 'kitchen', room: '주방', name: '주방' },
  { id: 'bath', room: '욕실', name: '화장실' },
] as const;

export const defaultRecordItems = (): RecordItem[] =>
  DEFAULT_ITEMS.map((d) => ({
    id: d.id,
    room: d.room,
    name: d.name,
    photos: [],
    standard: lhStandardFor(d.name),
    shotAt: '',
  }));

/** LH 표준 설명 시트 (Figma `1375:3328`) — 일러스트 카드 2장으로 대비를 보여준다 */
export const lhStandard = {
  lead: '한국토지주택공사(LH)가 임대주택 퇴거 시 원상복구 범위를 판단하기 위해 정한 공식 기준이에요.',
  cases: [
    { title: '자연 마모는 청구 제외', image: '/images/ui/lh-wear.svg' },
    { title: '고의 과실 손상은 청구 가능', image: '/images/ui/lh-damage.svg' },
  ],
  source: '출처 : LH 원상복구 기준 (2022.06.28) · 도배(벽지)',
} as const;

/**
 * 항목 모델은 방 기준 — 거실 3개(7장) / 침실 1개(4장) / 주방 1개(4장) / 욕실 1개(3장), 합계 18장.
 * 사진마다 `pin` 이 3D 도면 위 어디를 찍었는지다 (카드 % 좌표 + 벽 높이 비율).
 * 사진 파일은 public/images/photos/<항목>/in-N.jpg · out-N.jpg — 무엇을 찍은 자리인지는 public/images/README.md.
 */
export const recordItems: RecordItem[] = [
  {
    id: 'wall',
    room: '거실',
    name: '벽지(도배)',
    photos: [
      { ref: 'wall/in-1', pin: { x: 37.5, y: 34.9, h: 0.55 } },
      { ref: 'wall/in-2', pin: { x: 51.7, y: 50.3, h: 0.5 } },
    ],
    videos: [
      { ref: 'wall/vid-1', pin: { x: 45, y: 42, h: 0.5 }, duration: '0:32' },
    ],
    standard: lhStandards['벽지(도배)'],
    shotAt: '2026.06.21',
  },
  {
    id: 'light',
    room: '거실',
    name: '전등',
    photos: [
      { ref: 'light/in-1', pin: { x: 44, y: 28, h: 0.95 } },
      { ref: 'light/in-2', pin: { x: 60, y: 40, h: 0.95 } },
      { ref: 'light/in-3', pin: { x: 33, y: 58, h: 0.95 } },
    ],
    videos: [
      { ref: 'light/vid-1', pin: { x: 52, y: 44, h: 0.95 }, duration: '0:18' },
    ],
    standard: lhStandards['전등'],
    shotAt: '2026.06.21',
  },
  {
    id: 'door',
    room: '침실',
    name: '방문 손잡이·문',
    photos: [
      { ref: 'door/in-1', pin: { x: 63.3, y: 40, h: 0.5 } },
      { ref: 'door/in-2', pin: { x: 68, y: 62, h: 0.45 } },
      { ref: 'door/in-3', pin: { x: 70, y: 30, h: 0.4 } },
      { ref: 'door/in-4', pin: { x: 56, y: 72, h: 0.5 } },
      /* 이 집 방문은 둘 — 침실 문(위 4장)과 베란다 문(아래 2장). 자리는 placeRecordPins 가 각 방의 문 앞에 놓는다 */
      { ref: 'door/in-7', pin: { x: 30, y: 70, h: 0.5 }, room: '베란다' },
      { ref: 'door/in-8', pin: { x: 30, y: 72, h: 0.45 }, room: '베란다' },
    ],
    videos: [
      { ref: 'door/vid-1', pin: { x: 66, y: 50, h: 0.45 }, duration: '1:04' },
      { ref: 'door/vid-2', pin: { x: 60, y: 66, h: 0.5 }, duration: '0:32' },
    ],
    standard: lhStandards['방문 손잡이·문'],
    shotAt: '2026.06.21',
  },
  {
    id: 'floor',
    room: '거실',
    name: '바닥(장판·마루)',
    photos: [
      { ref: 'floor/in-3', pin: { x: 46, y: 66, h: 0.02 } },
      { ref: 'floor/in-4', pin: { x: 29, y: 45, h: 0.02 } },
    ],
    standard: lhStandards['바닥(장판·마루)'],
    shotAt: '2026.06.21',
  },
  {
    id: 'kitchen',
    room: '주방',
    name: '주방',
    photos: [
      { ref: 'kitchen/in-10', pin: { x: 23, y: 72, h: 0.5 } },
      { ref: 'kitchen/in-11', pin: { x: 31, y: 78, h: 0.5 } },
      { ref: 'kitchen/in-12', pin: { x: 20, y: 64, h: 0.35 } },
      { ref: 'kitchen/in-13', pin: { x: 27, y: 68, h: 0.82 } },
    ],
    standard: lhStandards['주방'],
    shotAt: '2026.06.21',
  },
  {
    id: 'bath',
    room: '욕실',
    name: '화장실',
    photos: [
      { ref: 'bath/in-5', pin: { x: 22, y: 22, h: 0.55 } },
      { ref: 'bath/in-6', pin: { x: 16, y: 30, h: 0.25 } },
      { ref: 'bath/in-7', pin: { x: 30, y: 17, h: 0.45 } },
    ],
    standard: lhStandards['화장실'],
    shotAt: '2026.06.21',
  },
];

/**
 * 퇴실 때 다시 찍은 사진 (항목 id → 사진 목록).
 * 퇴거 비교 화면에서 입실 사진 아래에 한 묶음 더 붙는다.
 */
/**
 * 미리 깔아 둔 퇴실 사진 — 없다. 퇴거 기록은 임대인이 그 자리에서 직접 찍는 흐름이라
 * 처음 화면에는 입실 사진만 있고, 찍는 순간부터 항목에 퇴실 사진이 붙는다.
 */
export const exitPhotos: Record<string, string[]> = {};

/**
 * 카메라에 미리 띄울(=셔터를 누르면 찍히는) 항목별 목업 사진.
 * 실제 카메라가 없으니 "그 항목을 찍으면 나올 법한" 사진을 정해 둔다.
 * 여기 없는 항목은 기본 목업(창틀 사진)을 쓴다 — 창문·창틀 항목이 바로 그 사진이다.
 */
export const cameraShots: Record<string, PhotoKey> = {
  wall: 'wall/in-1',
  light: 'light/in-1',
  door: 'door/in-2',
  floor: 'floor/in-1',
  kitchen: 'kitchen/in-1',
  bath: 'bath/in-1',
  wardrobe: 'wardrobe/in-1',
  aircon: 'aircon/in-1',
};

/**
 * 퇴거 촬영은 "상한 뒤" 사진이 있으면 그걸 쓴다 —
 * 전등은 커버가 깨진 사진(light/out-1). UT 4번 과제(침실 전등 파손)와 맞춘 상태.
 */
export const exitCameraShots: Record<string, PhotoKey> = {
  light: 'light/out-1',
  wall: 'wall/out-1',
};

export const itemCategories = [
  '벽지(도배)',
  '바닥(장판·마루)',
  '화장실',
  '주방',
  '전등',
  '방문 손잡이·문',
  '창문·창틀',
  '신발장',
  '붙박이장',
  '몰딩·걸레받이',
  '에어컨 타공·실외기',
];

/**
 * 벽지(도배)의 핀 3개 — 퇴거 비교·정산의 기준 데이터.
 * 핀은 촬영 위치 전체가 아니라 파손이 확인된 위치에만 존재한다.
 * `itemId` 로 항목을 가르므로 전등·방문 손잡이는 아직 판정 전(핀 0개)이다.
 *
 * `beforePhoto` 는 그 자리에서 찍어 둔 입주 사진이다. 두 가지 경우가 다 들어 있다 —
 * 핀 1·2 는 입주 때 찍어 둔 자리(wall/in-1 / in-2)에 퇴실 사진(out-1 / out-2)을 맞춘 것이고,
 * 핀 3 은 입주 기록에 없던 자리라 비교할 입주 사진이 없다(퇴실에서 처음 발견).
 */
export const damagePins: DamagePin[] = [
  {
    no: 1,
    itemId: 'wall',
    x: 37.5,
    y: 34.9,
    room: '거실',
    beforePhoto: 'wall/in-1',
    afterPhoto: 'wall/out-1',
    memo: '벽지 전체가 누렇게 변색됨',
    reason: '거실 벽지 흡연 변색 — 실내 흡연으로 판단, 해당 면 재시공 필요',
    verdict: 'damaged',
    cost: PIN_UNIT_COST,
  },
  {
    no: 2,
    itemId: 'floor',
    x: 51.7,
    y: 50.3,
    room: '거실',
    beforePhoto: 'floor/in-2',
    afterPhoto: 'floor/in-4',
    memo: '장판 이음새가 들뜸',
    reason: '거실 장판 눌림 자국과 긁힘 — 가구 이동 흔적, 부분 교체 필요',
    verdict: 'damaged',
    cost: PIN_UNIT_COST,
  },
  {
    no: 3,
    itemId: 'wall',
    x: 63.3,
    y: 40,
    /* 정산 화면의 차감 근거 그룹이 "거실 2건 · 주방 1건" 이라 3번만 주방이다 */
    room: '주방',
    beforePhoto: '',
    afterPhoto: 'wall/out-3',
    memo: '붙박이장을 치우니 드러난 자국',
    reason: '주방 벽지 이음매 누런 변색과 아래쪽 얼룩 — 생활 오염으로 판단',
    verdict: 'damaged',
    cost: PIN_UNIT_COST,
  },
];

/**
 * 세입자별 이의 한 건씩.
 * t1(최노은) — 파손 판정(3번 핀)에 대한 반박, t2(박민식) — 기록에서 빠진 항목을 넣어 달라는 요청.
 */
export const objections: Record<string, Objection> = {
  t1: {
    target: '벽지(도배)',
    kind: 'damage',
    pinNo: 3,
    filedAt: TODAY,
    reason: '붙박이장에 가려져 있던 벽의 이음매 변색과 얼룩은 입주 당시부터 있던 노후 흔적입니다.',
    summary: '이음매 변색·얼룩은 생활 오염으로 보아 임차인 부담',
    reply: '확인했습니다. 입주 점검 기록과 대조해 보고 오늘 중으로 답변드리겠습니다.',
    photo: 'wall/in-1',
    room: '거실',
  },
  t2: {
    target: '전등',
    kind: 'add',
    pinNo: 0,
    filedAt: TODAY,
    reason: '거실 전등이 기록에 빠져 있어요. 입주 전에 집을 둘러보니 커버에 금이 가 있던데, 퇴거할 때 제 탓이 될까 걱정됩니다.',
    summary: '기록에 없는 전등을 추가해 달라는 요청',
    reply: '알려 주셔서 감사합니다. 보내주신 사진으로 전등 항목을 기록에 추가할게요.',
    photo: 'light/in-2',
    room: '거실',
  },
};

/**
 * 입주 확인 흐름(UT 임차인 과제)에서 최노은가 방문 손잡이에 건 이의 — 2번 과제에서 참가자가 하는 일을
 * 미리 해 둔 모습이다. 3·4번 과제가 "이의를 걸었고 임대인이 답했다" 상태에서 시작할 때 깔린다.
 */
export const moveInDoorObjection: ObjectionPin = {
  no: 1,
  itemId: 'door',
  x: 63.3,
  y: 40,
  room: '침실',
  beforePhoto: 'door/in-1',
  afterPhoto: 'door/in-1',
  reason: '방문 손잡이가 살짝 흔들려요. 입주할 때부터 이랬던 거라 제가 망가뜨린 게 아니에요.',
  filedAt: TODAY,
};

/** 위 손잡이 이의에 임대인이 남긴 답변 */
export const moveInDoorReply = '확인했습니다. 손잡이 흔들림은 입주 전부터 있던 것으로 기록해 둘게요. 퇴거 때 문제 삼지 않겠습니다.';

/**
 * 답변대로 임대인이 손잡이 항목의 원상 복구 기준을 고쳐 다시 공유한 뒤의 문구 (UT 임차인 3번 과제).
 * 대화방 공유 카드로 들어가면 이 기준 블록에 "바뀜" 테두리가 선다.
 */
export const moveInDoorStandard = `${lhStandards['방문 손잡이·문']} 단, 침실 방문 손잡이 흔들림은 입주 전부터 있던 상태로 기록해 퇴거 때 임차인 부담에서 뺍니다.`;

/** 그 세입자의 이의. 목업에 없는 세입자면 최노은 것을 쓴다 */
export const objectionFor = (tenantId: string): Objection => objections[tenantId] ?? objections.t1;

export const dashboard: Dashboard = {
  monthlyIncome: 9_100_000,
  collected: 9_100_000,
  uncollected: 850_000,
  collectionRate: 91,
  households: 22,
  rented: 20,
  tenants: 20,
  totalDeposit: '10억',
  totalIncome: '1억 1,940만',
  /* 정하늘 계약이 이틀 전에 끝났다 — 퇴거 정산(임대인 과제 4)으로 들어가는 입구 */
  expiringSoon: {
    name: '정하늘',
    unit: '논현 오피스텔 301호',
    expiresAt: '2026.09.19일',
  },
  inProgress: [
    {
      name: '최노은',
      unit: '숭의동 2차 101동 101호',
      status: '임차인 확인 대기',
      tone: 'warn',
    },
    {
      name: '박민식',
      unit: '숭의동 2차 101동 102호',
      status: '임차인 확인 대기',
      tone: 'warn',
    },
  ],
};

/**
 * 건물 목록.
 * 원본은 두 건물 다 18가구(합 36)여서 대시보드 가구 수(22)와 안 맞았다.
 * 18 + 4 = 22 로 맞춰 둔 값이다.
 */
export const buildings: Building[] = [
  { id: 'b1', name: '숭의동 2차', units: 18 },
  { id: 'b2', name: '논현 오피스텔', units: 4 },
];

/* ── 방 도면 — 좌표는 그리기 도구와 같은 단위(GRID 18) ─────────────────── */

/**
 * 3D 맵에 세우는 기본 도면(투룸).
 * 직접 그린 방이 없을 때 쓰며, Figma 렌더 이미지와 같은 모양이다.
 */
export const DEFAULT_ROOM: DrawnRoom = {
  plan: {
    outline: [
      { x: 0, y: 0 },
      { x: 252, y: 0 },
      { x: 252, y: 180 },
      { x: 0, y: 180 },
    ],
    walls: [
      /* 오른쪽 위 방을 가르는 세로벽 */
      [
        { x: 162, y: 0 },
        { x: 162, y: 90 },
      ],
      /* 왼쪽 복도를 만드는 가로벽 */
      [
        { x: 0, y: 90 },
        { x: 108, y: 90 },
      ],
    ],
  },
  /* 아래쪽 변 가운데가 현관 */
  entrance: { edge: 2, t: 0.5 },
};

/** 원룸 — 내벽 없는 직사각형 */
export const STUDIO_ROOM: DrawnRoom = {
  plan: {
    outline: [
      { x: 0, y: 0 },
      { x: 216, y: 0 },
      { x: 216, y: 162 },
      { x: 0, y: 162 },
    ],
    walls: [],
  },
  entrance: { edge: 2, t: 0.5 },
};

/** ㄱ자 방 — 오른쪽 아래가 파인 모양에 왼쪽 아래 작은 방 */
export const L_ROOM: DrawnRoom = {
  plan: {
    outline: [
      { x: 0, y: 0 },
      { x: 234, y: 0 },
      { x: 234, y: 108 },
      { x: 126, y: 108 },
      { x: 126, y: 198 },
      { x: 0, y: 198 },
    ],
    walls: [
      [
        { x: 0, y: 108 },
        { x: 90, y: 108 },
      ],
    ],
  },
  /* (126,198)→(0,198) 변의 가운데가 현관 */
  entrance: { edge: 4, t: 0.5 },
};

/** 오피스텔 — 작은 직사각형에 현관 쪽 짧은 가림벽 */
export const OFFICETEL_ROOM: DrawnRoom = {
  plan: {
    outline: [
      { x: 0, y: 0 },
      { x: 180, y: 0 },
      { x: 180, y: 144 },
      { x: 0, y: 144 },
    ],
    walls: [
      [
        { x: 108, y: 0 },
        { x: 108, y: 72 },
      ],
    ],
  },
  entrance: { edge: 2, t: 0.3 },
};

/**
 * 세입자 목록 — 각자 계약·기록·핀·방 도면을 따로 가진다.
 * 목록의 D-day·계약 한 줄과 건물 카드의 임대중/만료 임박/공실은 여기서 계산한다
 * (`data/derive.ts`). TODAY(2026.09.21) 기준으로 정하늘은 오늘 만료(정산 대기), 김서연은 만료 임박(D-18),
 * 박민식은 10월 1일 입주 예정, 최노은는 여유.
 * 최노은(t1)만 Figma 원본의 전체 데이터(파손 핀 3개·이의)를 갖고, 나머지는 단계가 다른 예시다:
 * 박민식은 입주 사진만 있고 파손 핀은 없음, 김서연은 아직 아무것도 안 찍은 상태.
 */
/**
 * 확인 요청을 아직 안 보낸 상태 — 세입자는 전부 여기서 시작한다.
 * (Figma `2088:3663` 배지 없이 "확인 요청 보내기" 만 열려 있는 화면)
 */
export const newConfirm = (): TenantConfirm => ({ stage: 'none', sentAt: '', doneAt: '' });

/**
 * 화면을 채우는 더미 세입자 16명 — 대시보드 "임대중 20 / 22가구"와 실제 세입자 목록 수를 맞춘다.
 * 숭의동 2차 14명(+기존 3 = 17/18), 논현 오피스텔 2명(+기존 1 = 3/4) → 20/22, 건물마다 공실 1.
 * 전부 입주 기록에 임차인 확인까지 끝낸 상태라 정하늘(t4)과 합쳐 "확인 완료 17 / 20".
 * 계약 만료는 2027~2028년으로 둬서 홈의 퇴거·만료 카드(60일 이내)에는 끼지 않는다.
 */
function fillerTenants(): Tenant[] {
  const rows: Array<[string, string, string, string, number, number]> = [
    /* 이름, 건물, 동, 호, 보증금(만원), 월세(만원) */
    ['이도윤', 'b1', '101동', '103호', 2000, 70],
    ['한지우', 'b1', '101동', '201호', 1000, 65],
    ['오서준', 'b1', '101동', '202호', 2000, 70],
    ['윤하린', 'b1', '101동', '203호', 1500, 68],
    ['장민재', 'b1', '101동', '301호', 3000, 60],
    ['임수아', 'b1', '101동', '302호', 2000, 72],
    ['강예준', 'b1', '101동', '303호', 1000, 75],
    ['조유나', 'b1', '102동', '101호', 2000, 70],
    ['신현우', 'b1', '102동', '102호', 1500, 70],
    ['배지안', 'b1', '102동', '103호', 2000, 68],
    ['문태오', 'b1', '102동', '202호', 3000, 62],
    ['송다은', 'b1', '102동', '203호', 1000, 75],
    ['황시우', 'b1', '102동', '301호', 2000, 70],
    ['서채원', 'b1', '102동', '302호', 2000, 72],
    ['권도현', 'b2', '', '302호', 1000, 90],
    ['남소율', 'b2', '', '401호', 1000, 95],
  ];
  return rows.map(([name, buildingId, dong, ho, deposit, rent], i) => {
    const officetel = buildingId === 'b2';
    /* 만료일을 2027.01 ~ 2028.08 사이로 흩는다. 계약은 2년 */
    const endY = 2027 + Math.floor(i / 8);
    const endM = String((i % 8) + 1).padStart(2, '0');
    const day = String(((i * 7) % 27) + 1).padStart(2, '0');
    const start = `${endY - 2}.${endM}.${day}`;
    return {
      id: `f${i + 1}`,
      buildingId,
      /* 두 명씩, 두 집만 세 명 — 기존 4가구(6명)와 합쳐 40명 */
      occupants: i === 3 || i === 9 ? 3 : 2,
      name,
      unit: ho,
      contract: {
        tenantName: name,
        landlordName: '이정훈',
        unit: officetel ? `논현 오피스텔 ${ho}` : `숭의동 2차 ${dong} ${ho}`,
        address: officetel ? '인천 남동구 논현동 000-00' : '인천 미추홀구 숭의동 000-00',
        startDate: start,
        endDate: `${endY}.${endM}.${day}`,
        deposit: deposit * 10_000,
        monthlyRent: rent * 10_000,
        payDay: `매월 ${Number(day)}일`,
        moveInRecordedAt: start,
        moveOutShotAt: '',
      },
      items: defaultRecordItems(),
      pins: [],
      objections: [],
      confirm: { stage: 'done', sentAt: start, doneAt: start },
      room: officetel ? OFFICETEL_ROOM : i % 2 ? L_ROOM : STUDIO_ROOM,
      share: null,
    };
  });
}

export const tenants: Tenant[] = [
  {
    id: 't1',
    buildingId: 'b1',
    occupants: 2,
    name: '최노은',
    unit: '101호',
    contract,
    items: recordItems,
    pins: damagePins,
    objections: [],
    /* 입주 기록을 보내고 임차인 확인을 기다리는 중 — 임차인 앱 과제(이의·답변·최종 확인)가 이 상태에서 시작한다 */
    confirm: { stage: 'sent', sentAt: '2026.09.18', doneAt: '' },
    room: DEFAULT_ROOM,
    /* 9/20 에 한 번 공유한 뒤로 벽지 사진 1장을 더 찍고, 전등 기준을 LH 문구로 바꾸고,
       방문 손잡이·문을 새로 기록했다 — 공유 시트의 "달라진 점" 예시 데이터 */
    share: {
      sharedAt: '2026.09.20',
      items: [
        { id: 'wall', name: '벽지(도배)', photoRefs: ['wall/in-1'], standard: lhStandards['벽지(도배)'] },
        {
          id: 'light',
          name: '전등',
          photoRefs: ['light/in-1', 'light/in-2', 'light/in-3'],
          standard: '전구 수명 소진은 자연 소모, 커버 파손은 기준 초과로 분류됩니다.',
        },
      ],
    },
  },
  {
    id: 't2',
    buildingId: 'b1',
    occupants: 1,
    name: '박민식',
    unit: '102호',
    contract: {
      tenantName: '박민식',
      landlordName: '이정훈',
      unit: '숭의동 2차 101동 102호',
      address: '인천 미추홀구 숭의동 000-00',
      /* 곧 입주할 세입자 — TODAY(2026.09.21) 기준 열흘 뒤 입주. 입주 전에 집 상태를 미리 찍어 두었다 */
      startDate: '2026.10.01',
      endDate: '2028.09.30',
      deposit: 30_000_000,
      monthlyRent: 700_000,
      payDay: '매월 5일',
      moveInRecordedAt: '2026.09.19',
      moveOutShotAt: '',
    },
    items: [
      {
        id: 'wall',
        room: '거실',
        name: '벽지(도배)',
        photos: [
          { ref: 'wall/in-3', pin: { x: 40, y: 36, h: 0.55 } },
          { ref: 'wall/in-4', pin: { x: 58, y: 50, h: 0.5 } },
        ],
        standard: lhStandards['벽지(도배)'],
        shotAt: '2026.09.19',
      },
      {
        id: 'door',
        room: '침실',
        name: '방문 손잡이·문',
        photos: [
          { ref: 'door/in-5', pin: { x: 66, y: 66, h: 0.45 } },
          { ref: 'door/in-6', pin: { x: 64, y: 62, h: 0.4 } },
        ],
        standard: lhStandards['방문 손잡이·문'],
        shotAt: '2026.09.19',
      },
      {
        id: 'bath',
        room: '욕실',
        name: '화장실',
        photos: [
          { ref: 'bath/in-1', pin: { x: 72, y: 34, h: 0.5 } },
          { ref: 'bath/in-2', pin: { x: 76, y: 40, h: 0.2 } },
          { ref: 'bath/in-3', pin: { x: 70, y: 30, h: 0.4 } },
          { ref: 'bath/in-4', pin: { x: 78, y: 30, h: 0.6 } },
        ],
        standard: lhStandards['화장실'],
        shotAt: '2026.09.19',
      },
      {
        id: 'kitchen',
        room: '주방',
        name: '주방',
        photos: [
          { ref: 'kitchen/in-1', pin: { x: 30, y: 60, h: 0.5 } },
          { ref: 'kitchen/in-2', pin: { x: 34, y: 64, h: 0.5 } },
          { ref: 'kitchen/in-3', pin: { x: 28, y: 58, h: 0.35 } },
          { ref: 'kitchen/in-4', pin: { x: 36, y: 66, h: 0.7 } },
        ],
        standard: lhStandards['주방'],
        shotAt: '2026.09.19',
      },
      {
        id: 'window',
        room: '거실',
        name: '창문·창틀',
        photos: [
          { ref: 'window/in-1', pin: { x: 46, y: 26, h: 0.55 } },
          { ref: 'window/in-2', pin: { x: 52, y: 28, h: 0.5 } },
        ],
        standard: lhStandards['창문·창틀'],
        shotAt: '2026.09.19',
      },
      {
        id: 'aircon',
        room: '거실',
        name: '에어컨 타공·실외기',
        photos: [
          { ref: 'aircon/in-1', pin: { x: 58, y: 30, h: 0.85 } },
          { ref: 'aircon/in-2', pin: { x: 60, y: 32, h: 0.85 } },
        ],
        standard: lhStandards['에어컨 타공·실외기'],
        shotAt: '2026.09.19',
      },
    ],
    pins: [],
    objections: [],
    confirm: { stage: 'sent', sentAt: '2026.09.20', doneAt: '' },
    room: STUDIO_ROOM,
    share: null,
  },
  {
    id: 't3',
    buildingId: 'b1',
    occupants: 2,
    name: '김서연',
    unit: '201호',
    contract: {
      tenantName: '김서연',
      landlordName: '이정훈',
      unit: '숭의동 2차 102동 201호',
      address: '인천 미추홀구 숭의동 000-00',
      startDate: '2025.03.14',
      /* TODAY 기준 D-18 */
      endDate: '2026.10.09',
      deposit: 20_000_000,
      monthlyRent: 750_000,
      payDay: '매월 14일',
      moveInRecordedAt: '',
      moveOutShotAt: '',
    },
    items: defaultRecordItems(),
    pins: [],
    objections: [],
    confirm: newConfirm(),
    room: L_ROOM,
    share: null,
  },
  {
    id: 't4',
    buildingId: 'b2',
    occupants: 1,
    name: '정하늘',
    unit: '301호',
    contract: {
      tenantName: '정하늘',
      landlordName: '이정훈',
      unit: '논현 오피스텔 301호',
      address: '인천 남동구 논현동 000-00',
      /* TODAY(2026.09.21) 가 바로 만료일 = 퇴거일 — 목록 배지가 "정산 대기"로 뜨는 유일한 세입자.
         세입자 상세 말풍선은 "오늘이 퇴거일이에요" (UT 임대인 4번 과제가 "퇴거하는 날"이라 맞춤) */
      startDate: '2024.09.19',
      endDate: '2026.09.21',
      deposit: 10_000_000,
      monthlyRent: 900_000,
      payDay: '매월 말일',
      moveInRecordedAt: '2024.09.19',
      moveOutShotAt: '',
    },
    items: [
      {
        id: 'light',
        room: '거실',
        name: '전등',
        photos: [
          { ref: 'light/in-1', pin: { x: 50, y: 40, h: 0.95 } },
          /* 이 집 전등은 두 개 — 거실 한 개, 침실 한 개. UT 4번 과제는 침실 전등 파손을 기록한다 */
          { ref: 'light/in-2', pin: { x: 52, y: 42, h: 0.95 }, room: '침실' },
        ],
        standard: lhStandards['전등'],
        shotAt: '2024.09.19',
      },
      {
        id: 'floor',
        room: '거실',
        name: '바닥(장판·마루)',
        photos: [
          { ref: 'floor/in-1', pin: { x: 48, y: 52, h: 0.05 } },
          { ref: 'floor/in-2', pin: { x: 36, y: 40, h: 0.05 } },
        ],
        standard: '장판 찍힘·들뜸은 자연 마모, 타는 자국이나 큰 긁힘은 기준 초과로 분류됩니다.',
        shotAt: '2024.09.19',
      },
      {
        id: 'kitchen',
        room: '주방',
        name: '주방',
        photos: [
          { ref: 'kitchen/in-5', pin: { x: 30, y: 58, h: 0.5 } },
          { ref: 'kitchen/in-6', pin: { x: 34, y: 62, h: 0.5 } },
          { ref: 'kitchen/in-7', pin: { x: 28, y: 56, h: 0.35 } },
          { ref: 'kitchen/in-8', pin: { x: 36, y: 64, h: 0.7 } },
          { ref: 'kitchen/in-9', pin: { x: 40, y: 68, h: 0.4 } },
        ],
        standard: lhStandards['주방'],
        shotAt: '2024.09.19',
      },
      {
        id: 'wardrobe',
        room: '침실',
        name: '붙박이장',
        photos: [
          { ref: 'wardrobe/in-1', pin: { x: 66, y: 40, h: 0.5 } },
          { ref: 'wardrobe/in-2', pin: { x: 70, y: 44, h: 0.5 } },
          { ref: 'wardrobe/in-3', pin: { x: 64, y: 38, h: 0.5 } },
          { ref: 'wardrobe/in-4', pin: { x: 72, y: 46, h: 0.5 } },
        ],
        standard: lhStandards['붙박이장'],
        shotAt: '2024.09.19',
      },
      {
        id: 'window',
        room: '거실',
        name: '창문·창틀',
        photos: [
          { ref: 'window/in-3', pin: { x: 48, y: 28, h: 0.55 } },
          { ref: 'window/in-4', pin: { x: 54, y: 30, h: 0.55 } },
        ],
        standard: lhStandards['창문·창틀'],
        shotAt: '2024.09.19',
      },
      {
        id: 'aircon',
        room: '거실',
        name: '에어컨 타공·실외기',
        photos: [
          { ref: 'aircon/in-3', pin: { x: 58, y: 32, h: 0.85 } },
          { ref: 'aircon/in-4', pin: { x: 60, y: 34, h: 0.85 } },
        ],
        standard: lhStandards['에어컨 타공·실외기'],
        shotAt: '2024.09.19',
      },
    ],
    pins: [],
    objections: [],
    confirm: { stage: 'done', sentAt: '2026.09.14', doneAt: '2026.09.17' },
    room: OFFICETEL_ROOM,
    share: null,
  },
  ...fillerTenants(),
];

/* 박민식(t2)은 9/20 확인 요청 때 입주 기록을 그대로 공유해 두었다 — 대화에서 전등을 추가하면
   공유 시트에 "새 항목 1"(전등)만 잡힌다 (UT 임대인 3번 과제). derive 를 부르면 순환 import 라 직접 찍는다 */
const parkMinsik = tenants.find((t) => t.id === 't2');
if (parkMinsik) {
  parkMinsik.share = {
    sharedAt: '2026.09.20',
    items: parkMinsik.items
      .filter((i) => i.photos.length > 0)
      .map((i) => ({ id: i.id, name: i.name, photoRefs: i.photos.map((p) => p.ref), standard: i.standard })),
  };
}

/* ── 기존 세입자 방 구성 + 사진 자리 ─────────────────────────────────────
 * 손으로 그린 옛 도면(DEFAULT_ROOM 등)에는 거실·침실 같은 방 구분이 없어, 사진 핀이 어느 방인지
 * 알 수 없었다. 방을 조립 구조(TENANT_ROOMS)로 바꾸고, 사진마다 그 항목의 방(item.room) 안에 고르게 놓는다.
 * 사진 객체를 그 자리에서 고치므로 recordItems·damagePins 를 직접 쓰는 곳도 같은 자리를 본다.
 */

/* 카드(345×195) 안 렌더 이미지(191×168) 자리 — RoomMap 의 toPlanFraction 과 짝 */
const toCardPct = (u: number, v: number) => ({
  x: Math.round(((u * 191 + (345 - 191) / 2) / 345) * 1000) / 10,
  y: Math.round(((v * 168 + (195 - 168) / 2) / 195) * 1000) / 10,
});

/** 항목의 방 이름 → 조립 조각. 이름이 같으면 그 방, 없으면 종류로 */
export function pieceFor(rooms: RoomPiece[], room: string): RoomPiece | undefined {
  const byName = rooms.find((r) => r.name === room);
  if (byName) return byName;
  const kinds: Record<string, string[]> = { 거실: ['living'], 침실: ['master', 'room'], 주방: ['kitchen', 'living'], 욕실: ['bath'] };
  for (const k of kinds[room] ?? ['living']) {
    const hit = rooms.find((r) => r.kind === k);
    if (hit) return hit;
  }
  return rooms.find((r) => r.kind === 'living') ?? rooms[0];
}

/** 항목 성격별 자리 — 방문은 문 앞, 전등은 천장, 창·에어컨은 바깥벽, 바닥은 바닥, 나머지는 벽을 따라 */
type Spot = 'door' | 'ceiling' | 'exterior' | 'floor' | 'wall';
const SPOT_OF: Record<string, Spot> = {
  door: 'door',
  light: 'ceiling',
  window: 'exterior',
  aircon: 'exterior',
  floor: 'floor',
};
const spotOf = (itemId: string, name: string): Spot =>
  SPOT_OF[itemId] ??
  (/방문|문 /.test(name) ? 'door' : /전등|조명/.test(name) ? 'ceiling' : /창|에어컨|실외기/.test(name) ? 'exterior' : /바닥|장판|마루/.test(name) ? 'floor' : 'wall');

/**
 * 기록에 아직 없는 항목의 자리(빠진 항목 추가 요청) — 그 방 한가운데. 전등 같은 천장 항목이면 천장 높이로.
 * 카드 % 좌표 · 방 구획이 없는 집이면 null
 */
export function roomSpot(room: DrawnRoom | null | undefined, roomName: string, itemName: string) {
  const pieces = (room?.rooms ?? []).filter((r) => r.kind !== 'stair');
  const r = room && pieces.length ? pieceFor(pieces, roomName) : undefined;
  if (!room || !r) return null;
  const b = planBounds(room.plan);
  const c = toCardPct(((r.x + r.w / 2) * GRID - b.x0) / b.w, ((r.y + r.h / 2) * GRID - b.y0) / b.h);
  return { ...c, h: spotOf('', itemName) === 'ceiling' ? 0.95 : 0 };
}

function placeRecordPins(room: DrawnRoom, items: RecordItem[], damage: DamagePin[] = []) {
  const pieces = room.rooms ?? [];
  if (!pieces.length) return;
  const b = planBounds(room.plan);
  const toPct = (cx: number, cy: number) => toCardPct((cx * GRID - b.x0) / b.w, (cy * GRID - b.y0) / b.h);
  const jitter = (i: number) => ((((i * 37) % 7) - 3) * 0.04);

  /* 방(조각)·항목마다 놓을 사진(과 영상) — 사진에 방이 따로 적혀 있으면 그 방으로 */
  type Entry = { pin: { x: number; y: number; h?: number }; ref: string };
  const groups = new Map<string, { piece: RoomPiece; item: RecordItem; list: Entry[] }>();
  for (const item of items) {
    const home = pieceFor(pieces, item.room);
    for (const ph of [...item.photos, ...(item.videos ?? [])]) {
      if (!ph.pin) continue;
      const piece = ('room' in ph && ph.room ? pieceFor(pieces, ph.room) : undefined) ?? home;
      if (!piece) continue;
      const key = `${piece.id}|${item.id}`;
      const g = groups.get(key) ?? { piece, item, list: [] };
      g.list.push({ pin: ph.pin, ref: ph.ref });
      groups.set(key, g);
    }
  }

  /* 조각의 네 변 — 다른 방과 맞닿지 않은 변이 바깥벽(창이 날 수 있는 벽) */
  const sides = (r: RoomPiece) => [
    { ax: r.x, ay: r.y, bx: r.x + r.w, by: r.y, nx: 0, ny: 1 },
    { ax: r.x, ay: r.y + r.h, bx: r.x + r.w, by: r.y + r.h, nx: 0, ny: -1 },
    { ax: r.x, ay: r.y, bx: r.x, by: r.y + r.h, nx: 1, ny: 0 },
    { ax: r.x + r.w, ay: r.y, bx: r.x + r.w, by: r.y + r.h, nx: -1, ny: 0 },
  ];
  const isExterior = (r: RoomPiece, sd: ReturnType<typeof sides>[number]) =>
    !pieces.some((o) => {
      if (o.id === r.id || (o.floor ?? 0) !== (r.floor ?? 0)) return false;
      if (sd.ay === sd.by) {
        const onLine = o.y === sd.ay || o.y + o.h === sd.ay;
        return onLine && Math.min(sd.bx, o.x + o.w) - Math.max(sd.ax, o.x) > 0.5;
      }
      const onLine = o.x === sd.ax || o.x + o.w === sd.ax;
      return onLine && Math.min(sd.by, o.y + o.h) - Math.max(sd.ay, o.y) > 0.5;
    });
  /* 방 둘레(벽 안쪽 0.35칸)를 따라 n개 — start 로 항목마다 출발점을 엇갈린다 */
  const aroundWalls = (r: RoomPiece, n: number, start: number) => {
    const d = 0.35;
    const w = r.w - d * 2;
    const h = r.h - d * 2;
    const per = 2 * (w + h);
    return Array.from({ length: n }, (_, i) => {
      let t = ((((i + 0.5) / n + start) % 1) + 1) % 1 * per;
      if (t < w) return { x: r.x + d + t, y: r.y + d };
      t -= w;
      if (t < h) return { x: r.x + d + w, y: r.y + d + t };
      t -= h;
      if (t < w) return { x: r.x + d + w - t, y: r.y + d + h };
      t -= w;
      return { x: r.x + d, y: r.y + d + h - t };
    });
  };

  const at = new Map<string, { x: number; y: number }>();
  const roomOrder = new Map<string, number>();
  for (const { piece: r, item, list } of groups.values()) {
    const nth = roomOrder.get(r.id) ?? 0;
    roomOrder.set(r.id, nth + 1);
    const n = list.length;
    const spot = spotOf(item.id, item.name);
    let pts: { x: number; y: number }[] = [];

    if (spot === 'door') {
      /* 이 방의 방문(도면의 문짝) 바로 앞 — 문 폭을 따라 나란히 */
      const leaf = (room.plan.doors ?? [])
        .map((d) => ({ mx: (d.h.x + d.j.x) / 2 / GRID, my: (d.h.y + d.j.y) / 2 / GRID, ux: d.j.x - d.h.x, uy: d.j.y - d.h.y }))
        .find(
          (d) =>
            d.mx >= r.x - 0.01 && d.mx <= r.x + r.w + 0.01 && d.my >= r.y - 0.01 && d.my <= r.y + r.h + 0.01 &&
            (Math.abs(d.mx - r.x) < 0.01 || Math.abs(d.mx - r.x - r.w) < 0.01 || Math.abs(d.my - r.y) < 0.01 || Math.abs(d.my - r.y - r.h) < 0.01),
        );
      if (leaf) {
        const len = Math.hypot(leaf.ux, leaf.uy) || 1;
        const ux = leaf.ux / len;
        const uy = leaf.uy / len;
        /* 방 안쪽 방향 */
        const cx = r.x + r.w / 2 - leaf.mx;
        const cy = r.y + r.h / 2 - leaf.my;
        const inx = Math.abs(ux) > 0.5 ? 0 : Math.sign(cx);
        const iny = Math.abs(ux) > 0.5 ? Math.sign(cy) : 0;
        /* 문 폭보다 조금 넓게 펼치고, 문에서 떨어진 거리도 번갈아 — 어느 쪽에서 봐도 핀이 겹치지 않게 */
        const span = Math.min(1.4, (len / GRID) * 1.1);
        pts = list.map((_, i) => {
          const along = n === 1 ? 0 : (i / (n - 1) - 0.5) * span;
          const depth = n === 1 ? 0.4 : i % 2 ? 0.8 : 0.35;
          return { x: leaf.mx + ux * along + inx * depth, y: leaf.my + uy * along + iny * depth };
        });
      }
    } else if (spot === 'ceiling') {
      /* 천장 가운데 — 여러 장이면 가운데를 둘러 조금씩 */
      pts = list.map((_, i) => {
        const a = (i / Math.max(1, n)) * Math.PI * 2;
        const rad = n === 1 ? 0 : 0.45;
        return { x: r.x + r.w / 2 + Math.cos(a) * rad, y: r.y + r.h / 2 + Math.sin(a) * rad };
      });
    } else if (spot === 'exterior') {
      /* 바깥벽 중 가장 긴 변 — 벽에서 0.3칸 안쪽, 변을 따라 나란히 */
      const ext = sides(r)
        .filter((sd) => isExterior(r, sd))
        .sort((p1, p2) => Math.hypot(p2.bx - p2.ax, p2.by - p2.ay) - Math.hypot(p1.bx - p1.ax, p1.by - p1.ay))[0];
      if (ext) {
        const off = item.id === 'aircon' ? 0.25 : 0.5;
        pts = list.map((_, i) => {
          const t = n === 1 ? off : 0.25 + (0.5 * i) / Math.max(1, n - 1);
          return { x: ext.ax + (ext.bx - ext.ax) * t + ext.nx * 0.3, y: ext.ay + (ext.by - ext.ay) * t + ext.ny * 0.3 };
        });
      }
    } else if (spot === 'floor') {
      /* 바닥 — 방 안쪽 격자에 고르게 (가장자리 20% 는 비운다) */
      const cols = Math.max(1, Math.ceil(Math.sqrt((n * r.w) / r.h)));
      const rows = Math.max(1, Math.ceil(n / cols));
      pts = list.map((_, i) => ({
        x: r.x + r.w * (0.2 + (0.6 * ((i % cols) + 0.5)) / cols) + jitter(i),
        y: r.y + r.h * (0.2 + (0.6 * (Math.floor(i / cols) + 0.5)) / rows) + jitter(i + 3),
      }));
    }
    /* 벽을 따라 (벽지·주방·욕실·붙박이장, 또는 위에서 자리를 못 찾은 경우) */
    if (!pts.length) pts = aroundWalls(r, n, nth * 0.37);

    list.forEach((it, i) => {
      const pct = toPct(pts[i].x, pts[i].y);
      it.pin.x = pct.x;
      it.pin.y = pct.y;
      if (spot === 'ceiling') it.pin.h = 0.95;
      at.set(it.ref, pct);
    });
  }

  /* 파손 핀은 입실 사진과 같은 자리 — 입실 사진이 없으면 그 방 가운데 */
  for (const d of damage) {
    const hit = at.get(d.beforePhoto);
    if (hit) {
      d.x = hit.x;
      d.y = hit.y;
      continue;
    }
    const r = pieceFor(pieces, d.room);
    if (!r) continue;
    const pct = toPct(r.x + r.w / 2, r.y + r.h * 0.6);
    d.x = pct.x;
    d.y = pct.y;
  }
}

for (const t of tenants) {
  const build = TENANT_ROOMS[t.id];
  if (!build) continue;
  const rooms = build();
  t.room = toDrawnRoom({ rooms, doors: settleDoors(rooms) });
  placeRecordPins(t.room, t.items, t.pins);
}

/** 방 구조 선택 화면의 "만들었던 방 구조" 카드 (Figma `973:2007`) */
/** 임차인 앱 입장 코드 */
export const TENANT_ACCESS_CODE = 'ABC123';

/** 사진 폴더별로 그럴듯한 메모 — 사진마다 여기서 몇 개를 골라 강조 표시로 얹는다 */
const MEMO_POOL: Record<string, string[]> = {
  room: ['벽 모서리 얼룩', '바닥 긁힘 자국', '창가 쪽 벽지 들뜸'],
  wall: ['못 자국 — 액자 걸었던 자리', '벽지 이음매 살짝 들뜸', '콘센트 옆 눌린 자국', '모서리 얼룩', '스위치 주변 손때'],
  floor: ['장판 찍힘 자국', '문턱 앞 마루 긁힘', '가구 다리 눌림 자국', '걸레받이 틈'],
  light: ['전등 커버 미세 흠집', '커버 안쪽 벌레 자국', '전구 한 개 어두움'],
  door: ['손잡이 헐거움', '문 하단 스크래치', '문틀 페인트 벗겨짐', '경첩에서 소리 남'],
  bath: ['실리콘 곰팡이 얼룩', '타일 줄눈 변색', '수전 물때', '배수구 주변 얼룩'],
  kitchen: ['상판 칼자국', '후드 기름때', '수납장 문 틈 벌어짐', '타일 모서리 깨짐', '가스레인지 주변 그을음'],
  window: ['창틀 페인트 벗겨짐', '방충망 작은 구멍', '실리콘 변색', '잠금장치 뻑뻑함'],
  aircon: ['타공 주변 마감 틈', '배관 커버 들뜸', '연결부 녹'],
  wardrobe: ['문 경첩 처짐', '선반 모서리 까짐', '안쪽 곰팡이 얼룩'],
};

/* 표시가 겹치지 않게 미리 정해 둔 자리들 (화면 기준 %) — 위는 헤더, 아래는 필름스트립을 피한다 */
const MARK_SLOTS = [
  { x: 32, y: 30 },
  { x: 66, y: 33 },
  { x: 48, y: 46 },
  { x: 29, y: 58 },
  { x: 69, y: 58 },
  { x: 52, y: 25 },
];

/** 사진 키로 늘 같은 값이 나오는 난수 — 새로고침해도 표시 자리가 바뀌지 않게 */
function seeded(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** 사진마다 1~3개, 자리·메모가 서로 다른 목업 표시 */
function mockMarks(key: string): PhotoMark[] {
  const rand = seeded(key);
  const pool = MEMO_POOL[key.split('/')[0]] ?? MEMO_POOL.room;
  const count = 1 + Math.floor(rand() * 3);
  const slots = [...MARK_SLOTS].sort(() => rand() - 0.5).slice(0, count);
  const memos = [...pool].sort(() => rand() - 0.5);
  return slots.map((s, i) => ({
    no: i + 1,
    x: Math.round((s.x + (rand() - 0.5) * 8) * 10) / 10,
    y: Math.round((s.y + (rand() - 0.5) * 6) * 10) / 10,
    memo: memos[i % memos.length],
  }));
}

/**
 * 사진에 찍어 둔 강조 표시(메모) — 사진 기록 목록의 "메모 N" 배지가 이 길이를 센다.
 * 사진마다 자리·메모를 다르게 목업으로 채우고, 아래 몇 장은 손으로 정한 값을 쓴다.
 * 메모가 없는 사진(예: door/in-2)은 배지도 딤드도 없이 사진만 보인다. 동영상에는 메모가 없다.
 */
const NO_MARKS = new Set<string>(['door/in-2']);
export const baseMarks: Record<string, PhotoMark[]> = {
  ...Object.fromEntries(
    PHOTO_KEYS.filter((k) => !k.includes('/vid-') && !NO_MARKS.has(k)).map((k) => [k, mockMarks(k)]),
  ),
  'wall/in-1': [
    { no: 1, x: 67.7, y: 35.1, memo: '못 자국 2개 — 액자 걸었던 자리' },
    { no: 2, x: 42.9, y: 58.9, memo: '콘센트 옆 살짝 눌린 자국' },
    { no: 3, x: 28.0, y: 22.5, memo: '천장 모서리 미세 들뜸' },
  ],
  'wall/in-2': [{ no: 1, x: 55.0, y: 48.0, memo: '벽지 이음매 확인' }],
  'light/in-2': [{ no: 1, x: 50.0, y: 40.0, memo: '전등 커버 미세 흠집' }],
  /* 깨진 전등 퇴거 사진 둘 — 랜덤 풀(벌레 자국 등 "더러움" 메모)이 붙으면 사진과 안 맞는다 */
  'light/out-1': [{ no: 1, x: 52.0, y: 44.0, memo: '커버 중앙 깨짐 — 금 여러 갈래' }],
  'light/out-2': [{ no: 1, x: 50.0, y: 45.0, memo: '커버 깨짐 — 조각 떨어져 나감' }],
  'door/in-1': [
    { no: 1, x: 61.0, y: 44.0, memo: '손잡이 헐거움 — 입주 전부터' },
    { no: 2, x: 38.0, y: 70.0, memo: '문 하단 스크래치' },
  ],
};
