/**
 * 서비스 도메인 타입.
 * 값은 Figma 파일의 확정 목업 기준값을 따른다 — src/data/ 참고.
 */

/** public/images 에 있는 사진 키 */
export type AssetKey =
  | 'room3d'
  | 'wall'
  | 'cameraMock'
  | 'bedroom'
  | 'w1'
  | 'w2'
  | 'w3'
  | 'w4'
  | 'w5'
  | 'l1'
  | 'l2'
  | 'l3'
  | 'd1'
  | 'd2'
  | 'd3'
  | 'd4';

/**
 * 사진 참조. 목업 사진은 AssetKey, 참가자가 직접 찍은 사진은
 * 스토어의 capturedPhotos 키(`shot-...`)다. 둘 다 resolvePhoto() 로 푼다.
 */
export type PhotoRef = string;

/** 항목이 속한 방. 데이터 모델이 방(카테고리) 단위로 확정돼 있다. */
export type RoomName = '거실' | '침실' | '주방' | '욕실';

export type Role = 'landlord' | 'tenant';

/** 상태 배지 톤 */
export type Tone = 'info' | 'warn' | 'gray' | 'success' | 'error';

export interface Contract {
  tenantName: string;
  landlordName: string;
  /** 동·호수 */
  unit: string;
  address: string;
  startDate: string;
  endDate: string;
  deposit: number;
  monthlyRent: number;
  /** 예: '매월 7일' */
  payDay: string;
  moveInRecordedAt: string;
  moveOutShotAt: string;
}

/**
 * 3D 도면 위의 한 지점. x/y 는 맵 카드(345×195) 기준 백분율(Figma 좌표 그대로),
 * h 는 벽 높이 대비 높이(0 = 바닥, 1 = 벽 꼭대기).
 */
export interface MapPin {
  x: number;
  y: number;
  h?: number;
}

/** 기록에 붙은 사진 한 장 — 어느 사진인지 + 방 어디를 찍은 건지 */
export interface RecordPhoto {
  ref: PhotoRef;
  /** 위치 지정 단계에서 찍은 자리. 아직 안 찍었으면 null */
  pin: MapPin | null;
}

/** 입주 상태 기록의 한 항목 (예: 거실 · 벽지(도배)) */
export interface RecordItem {
  id: string;
  room: RoomName;
  name: string;
  photos: RecordPhoto[];
  /** 원상 복구 기준 문구 */
  standard: string;
  shotAt: string;
}

/** 핀 하나에 대한 파손 판정 결과 */
export type Verdict = 'pending' | 'damaged' | 'no-charge';

/**
 * 파손 핀. 판정 단위는 항목이 아니라 핀(위치)다.
 * x/y 는 3D 도면 박스 기준 백분율.
 */
export interface DamagePin {
  no: number;
  /** 어느 항목(RecordItem)의 파손인지 — 항목마다 판정이 따로 쌓인다 */
  itemId: string;
  x: number;
  y: number;
  room: RoomName;
  /** 입주 사진 */
  beforePhoto: PhotoRef;
  /** 퇴실 사진 — 직접 찍은 사진이면 capturedPhotos 키가 들어온다 */
  afterPhoto: PhotoRef;
  memo: string;
  /** 임대인 판단 사유 */
  reason: string;
  verdict: Verdict;
  /** 복구 가격 */
  cost: number;
}

/**
 * 임차인이 항목에 건 이의 한 건. 임대인의 파손 핀(`DamagePin`)과 같은 구조로,
 * 사진을 찍고 사유를 적고 도면 위 자리를 고르면 한 줄이 쌓인다.
 */
export interface ObjectionPin {
  no: number;
  /** 어느 항목에 건 이의인지 — 이의도 항목마다 따로 쌓인다 */
  itemId: string;
  x: number;
  y: number;
  room: RoomName;
  /** 비교할 입주 사진. 새 자리에 건 이의면 비어 있다 */
  beforePhoto: PhotoRef;
  /** 임차인이 방금 찍은 사진 */
  afterPhoto: PhotoRef;
  /** 임차인 이의 사유 */
  reason: string;
  filedAt: string;
}

/** 임차인이 등록한 이의 */
export interface Objection {
  target: string;
  pinNo: number;
  filedAt: string;
  reason: string;
  summary: string;
  reply: string;
}

/**
 * 건물. 임대중·만료 임박·공실·점유율은 저장하지 않고 세입자 목록에서 계산한다
 * (`data/derive.ts` 의 buildingStats).
 */
export interface Building {
  id: string;
  name: string;
  units: number;
}

/**
 * 세입자 상태 뱃지 (Figma `2103:3702`·`3715`·`3703`·`3705`·`3704`).
 * 저장하지 않고 계약·기록·확인 단계에서 계산한다 — `data/derive.ts` 의 tenantStatus.
 */
export type TenantStatus =
  | '기록 전'
  | '기록 중'
  | '임차인 확인 대기'
  | '임차인 확인 완료'
  | '정산 대기';

/**
 * 임차인 확인 요청 단계 (Figma `2088:3663` → `900:3115` → `2082:3431`).
 * none  — 아직 요청을 안 보냄. 배지 없이 "확인 요청 보내기" 만 열려 있다
 * sent  — 링크를 보냈고 임차인이 작성 중. 파란 "상태 작성 중" 배지
 * done  — 임차인이 확인을 마침. 초록 "확인 완료" 배지 + 버튼 잠김
 */
export type ConfirmStage = 'none' | 'sent' | 'done';

export interface TenantConfirm {
  stage: ConfirmStage;
  /** 확인 요청 링크를 보낸 날. stage 가 none 이면 빈 문자열 */
  sentAt: string;
  /** 임차인이 확인을 마친 날. stage 가 done 일 때만 채워진다 */
  doneAt: string;
}

export interface TenantSummary {
  id: string;
  name: string;
  unit: string;
}

/** 세입자 한 명의 전체 데이터 — 목록 카드 정보 + 계약·기록·핀·방 구조 */
export interface Tenant extends TenantSummary {
  buildingId: string;
  contract: Contract;
  items: RecordItem[];
  pins: DamagePin[];
  /** 임차인이 건 이의 (항목별) */
  objections: ObjectionPin[];
  /** 임차인 확인 요청 진행 상태 — 세입자 상세의 "임차인 확인 상태" 블록이 이걸 읽는다 */
  confirm: TenantConfirm;
  /** 직접 그린 방. 없으면 기본 도면(DEFAULT_ROOM)을 쓴다 */
  room: DrawnRoom | null;
  /** 임차인에게 마지막으로 공유한 입주 기록. 한 번도 안 했으면 null */
  share: RecordShare | null;
}

/** 공유한 날의 항목 모습 — 다음 공유 때 무엇이 달라졌는지 견줄 기준이다 */
export interface SharedItem {
  id: string;
  name: string;
  photoRefs: string[];
  standard: string;
}

export interface RecordShare {
  sharedAt: string;
  items: SharedItem[];
}

export interface Dashboard {
  monthlyIncome: number;
  collected: number;
  uncollected: number;
  collectionRate: number;
  households: number;
  rented: number;
  tenants: number;
  totalDeposit: string;
  totalIncome: string;
  /** 홈 알림 줄에 뜨는 이의 건수 */
  objectionCount: number;
  expiringSoon: { name: string; unit: string; expiresAt: string };
  inProgress: Array<{ name: string; unit: string; status: string; tone: Tone }>;
}

/* ── 방 구조 그리기 ──────────────────────────────────────────────── */

export interface Point {
  x: number;
  y: number;
  /** 사용자가 벽을 눌러 직접 찍은 점 — 도면을 정리할 때 지우지 않는다 */
  pin?: boolean;
}

/** 입구 — outline 의 edge 번째 변 위 t(0~1) 지점 */
export interface Entrance {
  edge: number;
  t: number;
}

export interface RoomPlan {
  /** 바깥 윤곽 (닫힌 다각형) */
  outline: Point[];
  /** 내벽 (열린 폴리라인) */
  walls: Point[][];
}

export interface DrawnRoom {
  plan: RoomPlan;
  entrance: Entrance | null;
}
