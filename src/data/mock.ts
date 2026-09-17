import type {
  Building,
  Contract,
  Dashboard,
  DamagePin,
  DrawnRoom,
  Objection,
  RecordItem,
  Tenant,
  TenantConfirm,
} from '../types/domain';

/* ══════════════════════════════════════════════════════════════════════
   Figma 파일(oFSpZkLvC32dyUnKwHMVbo)에 적힌 값을 그대로 옮긴 더미 데이터.

   이 앱의 목적은 디자인 재현이므로 숫자끼리 아귀가 맞는지는 따지지 않는다
   (원본에도 안 맞는 곳이 있고, 그것까지 그대로 둔다).
   문구·금액·날짜를 바꾸고 싶으면 이 파일만 고치면 된다.
   ══════════════════════════════════════════════════════════════════════ */

export const TODAY = '2026.09.21';

export const contract: Contract = {
  tenantName: '박건도',
  landlordName: '김민수',
  unit: '빈스웰리스빌 2차 101동 101호',
  address: '서울 송파구 문정동 81-2',
  /* TODAY(2026.09.21) 기준 D-12 — 목록 배지·건물 "만료 임박"이 여기서 계산된다 */
  startDate: '2024.10.03',
  endDate: '2026.10.03',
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
  { id: 'floor', room: '거실', name: '바닥(장판·마루)' },
  { id: 'bath', room: '욕실', name: '화장실' },
  { id: 'kitchen', room: '주방', name: '주방' },
  { id: 'light', room: '거실', name: '전등' },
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

/** LH 표준 설명 시트 (Figma `1375:3328`) */
export const lhStandard = {
  lead: '한국토지주택공사(LH)가 임대주택 퇴거 시 원상복구 범위를 판단하기 위해 정한 공식 기준이에요.',
  cases: [
    {
      title: '자연 마모 — 청구 제외',
      example: '예: 오래 사용해 자연스럽게 변색된 벽지',
      chargeable: false,
    },
    {
      title: '고의·과실 손상 — 청구 가능',
      example: '예: 못 구멍, 찢김, 낙서',
      chargeable: true,
    },
  ],
  source: '출처 : LH 원상복구 기준 (2022.06.28) · 도배(벽지)',
} as const;

/**
 * 항목 모델은 방 기준 — 거실 2개(5장) / 침실 1개(4장), 합계 9장.
 * 사진마다 `pin` 이 3D 도면 위 어디를 찍었는지다 (카드 % 좌표 + 벽 높이 비율).
 * 사진 파일은 public/images/*.jpg — 실제 사진으로 바꿀 때 파일만 덮어쓰면 된다.
 */
export const recordItems: RecordItem[] = [
  {
    id: 'wall',
    room: '거실',
    name: '벽지(도배)',
    photos: [
      { ref: 'w1', pin: { x: 37.5, y: 34.9, h: 0.55 } },
      { ref: 'w4', pin: { x: 51.7, y: 50.3, h: 0.5 } },
    ],
    standard: lhStandards['벽지(도배)'],
    shotAt: '2026.06.21',
  },
  {
    id: 'light',
    room: '거실',
    name: '전등',
    photos: [
      { ref: 'l1', pin: { x: 44, y: 28, h: 0.95 } },
      { ref: 'l2', pin: { x: 60, y: 40, h: 0.95 } },
      { ref: 'l3', pin: { x: 33, y: 58, h: 0.95 } },
    ],
    standard: lhStandards['전등'],
    shotAt: '2026.06.21',
  },
  {
    id: 'door',
    room: '침실',
    name: '방문 손잡이·문',
    photos: [
      { ref: 'd1', pin: { x: 63.3, y: 40, h: 0.5 } },
      { ref: 'd2', pin: { x: 68, y: 62, h: 0.45 } },
      { ref: 'd3', pin: { x: 70, y: 30, h: 0.4 } },
      { ref: 'd4', pin: { x: 56, y: 72, h: 0.5 } },
    ],
    standard: lhStandards['방문 손잡이·문'],
    shotAt: '2026.06.21',
  },
  /* 기본 항목 중 아직 안 찍은 것들 — 목록에서 "사진찍고 작성하기" 로 뜬다 */
  ...defaultRecordItems().filter((d) => !['wall', 'light'].includes(d.id)),
];

/**
 * 퇴실 때 다시 찍은 사진 (항목 id → 사진 목록).
 * 퇴거 비교 화면에서 입실 사진 아래에 한 묶음 더 붙는다.
 */
export const exitPhotos: Record<string, string[]> = {
  wall: ['w2', 'w3', 'w5', 'w1'],
  light: ['l2', 'l3'],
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
  '몰딩·걸레받이',
  '에어컨 타공·실외기',
];

/**
 * 벽지(도배)의 핀 3개 — 퇴거 비교·정산의 기준 데이터.
 * 핀은 촬영 위치 전체가 아니라 파손이 확인된 위치에만 존재한다.
 * `itemId` 로 항목을 가르므로 전등·방문 손잡이는 아직 판정 전(핀 0개)이다.
 *
 * `beforePhoto` 는 그 자리에서 찍어 둔 입주 사진이다. 두 가지 경우가 다 들어 있다 —
 * 핀 1·2 는 입주 때 찍어 둔 자리(w1 / w4)에 퇴실 사진을 맞춘 것이고,
 * 핀 3 은 입주 기록에 없던 자리라 비교할 입주 사진이 없다(퇴실에서 처음 발견).
 */
export const damagePins: DamagePin[] = [
  {
    no: 1,
    itemId: 'wall',
    x: 37.5,
    y: 34.9,
    room: '거실',
    beforePhoto: 'w1',
    afterPhoto: 'w2',
    memo: '콘센트 뚜껑 없음. 사용에는 문제없음',
    reason: '세 번째 사진의 벽지는 붙박이장에 가려진 부분으로 변상 의무가 없음',
    verdict: 'damaged',
    cost: PIN_UNIT_COST,
  },
  {
    no: 2,
    itemId: 'wall',
    x: 51.7,
    y: 50.3,
    room: '거실',
    beforePhoto: 'w4',
    afterPhoto: 'w3',
    memo: '',
    reason: 'TV 뒷벽 못 구멍 3개 — 부분 재시공 필요',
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
    afterPhoto: 'w2',
    memo: '',
    reason: '창가 쪽 벽지 흡연 자국 — 실내 흡연으로 판단',
    verdict: 'damaged',
    cost: PIN_UNIT_COST,
  },
];

/** 임차인이 등록한 이의 — 3번 핀에 대한 것 */
export const objection: Objection = {
  target: '벽지(도배)',
  pinNo: 3,
  filedAt: TODAY,
  reason: '붙박이장에 가려진 부분의 도배 자국은 입주 당시부터 있던 노후 흔적입니다.',
  summary: '실내 흡연 자국의 경우, 임차인 부담',
  reply: '확인했습니다. 입주 점검 기록과 대조해 보고 오늘 중으로 답변드리겠습니다.',
};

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
  objectionCount: 3,
  expiringSoon: {
    name: '김서연',
    unit: '빈스웰리스빌 2차 102동',
    expiresAt: '2026.07.27일',
  },
  inProgress: [
    {
      name: '박건도',
      unit: '빈스웰리스빌 2차 101동 101호',
      status: '기록 중',
      tone: 'info',
    },
    {
      name: '김서연',
      unit: '빈스웰리스빌 2차 102동 201호',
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
  { id: 'b1', name: '빈스웰리스빌 2차', units: 18 },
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
 * (`data/derive.ts`). TODAY(2026.09.21) 기준으로 박건도·이수진은 만료 임박, 김서연은 여유.
 * 박건도(t1)만 Figma 원본의 전체 데이터(파손 핀 3개·이의)를 갖고, 나머지는 단계가 다른 예시다:
 * 이수진은 입주 사진만 있고 파손 핀은 없음, 김서연은 아직 아무것도 안 찍은 상태.
 */
/**
 * 확인 요청을 아직 안 보낸 상태 — 세입자는 전부 여기서 시작한다.
 * (Figma `2088:3663` 배지 없이 "확인 요청 보내기" 만 열려 있는 화면)
 */
export const newConfirm = (): TenantConfirm => ({ stage: 'none', sentAt: '', doneAt: '' });

export const tenants: Tenant[] = [
  {
    id: 't1',
    buildingId: 'b1',
    name: '박건도',
    unit: '101호',
    contract,
    items: recordItems,
    pins: damagePins,
    objections: [],
    confirm: newConfirm(),
    room: DEFAULT_ROOM,
    /* 9/20 에 한 번 공유한 뒤로 벽지 사진 1장을 더 찍고, 전등 기준을 LH 문구로 바꾸고,
       방문 손잡이·문을 새로 기록했다 — 공유 시트의 "달라진 점" 예시 데이터 */
    share: {
      sharedAt: '2026.09.20',
      items: [
        { id: 'wall', name: '벽지(도배)', photoRefs: ['w1'], standard: lhStandards['벽지(도배)'] },
        {
          id: 'light',
          name: '전등',
          photoRefs: ['l1', 'l2', 'l3'],
          standard: '전구 수명 소진은 자연 소모, 커버 파손은 기준 초과로 분류됩니다.',
        },
      ],
    },
  },
  {
    id: 't2',
    buildingId: 'b1',
    name: '이수진',
    unit: '102호',
    contract: {
      tenantName: '이수진',
      landlordName: '김민수',
      unit: '빈스웰리스빌 2차 101동 102호',
      address: '서울 송파구 문정동 81-2',
      startDate: '2024.10.05',
      endDate: '2026.10.05',
      deposit: 30_000_000,
      monthlyRent: 700_000,
      payDay: '매월 5일',
      moveInRecordedAt: '2024.10.05',
      moveOutShotAt: '',
    },
    items: [
      {
        id: 'wall',
        room: '거실',
        name: '벽지(도배)',
        photos: [
          { ref: 'w3', pin: { x: 40, y: 36, h: 0.55 } },
          { ref: 'w5', pin: { x: 58, y: 50, h: 0.5 } },
        ],
        standard: lhStandards['벽지(도배)'],
        shotAt: '2024.10.05',
      },
      {
        id: 'door',
        room: '침실',
        name: '방문 손잡이·문',
        photos: [
          { ref: 'd2', pin: { x: 66, y: 66, h: 0.45 } },
          { ref: 'd4', pin: { x: 30, y: 64, h: 0.5 } },
        ],
        standard: lhStandards['방문 손잡이·문'],
        shotAt: '2024.10.05',
      },
    ],
    pins: [],
    objections: [],
    confirm: { stage: 'sent', sentAt: '2026.09.18', doneAt: '' },
    room: STUDIO_ROOM,
    share: null,
  },
  {
    id: 't3',
    buildingId: 'b1',
    name: '김서연',
    unit: '201호',
    contract: {
      tenantName: '김서연',
      landlordName: '김민수',
      unit: '빈스웰리스빌 2차 102동 201호',
      address: '서울 송파구 문정동 81-2',
      startDate: '2025.03.14',
      endDate: '2027.03.14',
      deposit: 20_000_000,
      monthlyRent: 750_000,
      payDay: '매월 14일',
      moveInRecordedAt: '',
      moveOutShotAt: '',
    },
    items: [],
    pins: [],
    objections: [],
    confirm: newConfirm(),
    room: L_ROOM,
    share: null,
  },
  {
    id: 't4',
    buildingId: 'b2',
    name: '정하늘',
    unit: '301호',
    contract: {
      tenantName: '정하늘',
      landlordName: '김민수',
      unit: '논현 오피스텔 301호',
      address: '서울 강남구 논현동 12-3',
      startDate: '2024.09.30',
      endDate: '2026.09.30',
      deposit: 10_000_000,
      monthlyRent: 900_000,
      payDay: '매월 말일',
      moveInRecordedAt: '2024.09.30',
      moveOutShotAt: '',
    },
    items: [
      {
        id: 'floor',
        room: '거실',
        name: '바닥(장판·마루)',
        photos: [
          { ref: 'bedroom', pin: { x: 48, y: 52, h: 0.05 } },
          { ref: 'w2', pin: { x: 36, y: 40, h: 0.5 } },
        ],
        standard: '장판 찍힘·들뜸은 자연 마모, 타는 자국이나 큰 긁힘은 기준 초과로 분류됩니다.',
        shotAt: '2024.09.30',
      },
    ],
    pins: [],
    objections: [],
    confirm: { stage: 'done', sentAt: '2026.09.14', doneAt: '2026.09.17' },
    room: OFFICETEL_ROOM,
    share: null,
  },
];

/** 방 구조 선택 화면의 "만들었던 방 구조" 카드 (Figma `973:2007`) */
export const savedRoomPlans = [
  { id: 'r1', name: '101호 · 투룸', usedAt: '6월 19일 사용' },
  { id: 'r2', name: '102호 · 원룸', usedAt: '6월 15일 사용' },
  { id: 'r3', name: '103호 · 투룸', usedAt: '6월 12일 사용' },
];

/** 임차인 앱 입장 코드 */
export const TENANT_ACCESS_CODE = 'ABC123';

