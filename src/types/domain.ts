/**
 * 서비스 도메인 타입.
 * 값은 Figma 파일의 확정 목업 기준값을 따른다 — src/data/ 참고.
 */

import type { PhotoKey } from '../data/photoCatalog';

/**
 * 목업 사진 키 = public/images/photos 안의 `항목폴더/파일이름` (확장자 뺌) — 목록은 data/photoCatalog.ts.
 * in-N 은 입주 때, out-N 은 퇴거 때 찍은 사진. 무엇을 찍은 자리인지는 public/images/README.md.
 * room3d·cameraMock 은 사진이 아니라 화면 그림(public/images/ui).
 */
export type AssetKey = 'room3d' | 'cameraMock' | 'floorPlanShot' | PhotoKey;

/**
 * 사진 참조. 목업 사진은 AssetKey, 참가자가 직접 찍은 사진은
 * 스토어의 capturedPhotos 키(`shot-...`)다. 둘 다 resolvePhoto() 로 푼다.
 */
export type PhotoRef = string;

/** 항목이 속한 방. 데이터 모델이 방(카테고리) 단위로 확정돼 있다. */
/** 기록 항목·사진의 방. 베란다는 한 항목이 여러 방에 걸칠 때(베란다 쪽 방문 등) 사진 단위로 쓴다 */
export type RoomName = '거실' | '침실' | '주방' | '욕실' | '베란다';

export type Role = 'landlord' | 'tenant';

/** 상태 배지 톤 */
export type Tone = 'info' | 'warn' | 'success' | 'error' | 'neutral';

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
  /** 항목의 방과 다른 방에서 찍었으면 그 방 (예: 전등 항목의 침실 전등) */
  room?: RoomName;
}

/** 기록에 붙은 동영상 한 편 — 포스터는 ref 로 사진처럼 푼다 */
export interface RecordVideo {
  ref: PhotoRef;
  pin: MapPin | null;
  /** 재생 길이 표기 (예: 0:32) */
  duration: string;
}

/** 입주 상태 기록의 한 항목 (예: 거실 · 벽지(도배)) */
export interface RecordItem {
  id: string;
  room: RoomName;
  name: string;
  photos: RecordPhoto[];
  /** 사진과 따로 센다 — "사진 N장" 을 세는 곳이 많아 섞지 않는다 */
  videos?: RecordVideo[];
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
  /** 높이(벽 높이 비율) — 도면을 눌러 찍었으면 누른 표면(바닥 0 · 벽 · 천장 1). 없으면 기본 높이 */
  h?: number;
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
  /** 높이(벽 높이 비율) — 도면을 눌러 찍었으면 누른 표면(바닥 0 · 벽 · 천장 1). 없으면 기본 높이 */
  h?: number;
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
  /**
   * damage = 임대인이 매긴 파손 판정에 대한 이의 (핀 하나를 가리킨다)
   * add    = 기록에 빠진 항목을 넣어 달라는 요청 (가리킬 핀이 없어 pinNo 는 0)
   */
  kind: 'damage' | 'add';
  pinNo: number;
  filedAt: string;
  reason: string;
  summary: string;
  reply: string;
  /** 임차인이 함께 보낸 사진 — 대화와 이의 카드가 같이 쓴다 */
  photo: PhotoRef;
  room: RoomName;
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
  /** 이 집에 사는 사람 수 — 홈 "총 세입자 수"는 계약(가구) 수가 아니라 이 합계다. 없으면 1명 */
  occupants?: number;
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
  /**
   * 임차인에게 마지막으로 보낸 퇴거 정산 — 언제 보냈는지와 그때 내용(sig).
   * 같은 내용은 다시 못 보내고, 판정을 고쳐 내용이 바뀌면 다시 보낼 수 있다. 안 보냈으면 없음
   */
  settleSent?: { at: string; sig: string; deposit?: number; charged?: DamagePin[] };
  /** 임차인이 정산 내역을 확인한 날 */
  settleConfirmed?: string;
  /** 임대인이 앱에서 직접 찍어 추가했고 아직 공유하지 않은 사진 — 임대인 화면의 "방금 추가" 표시. 공유하면 비운다 */
  freshPhotos?: string[];
  /** 이 집에만 있는 항목(베란다 창고처럼) — 기본 카테고리 목록 뒤에 붙는다 */
  extraCategories?: string[];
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
  /** 이 공유에서 처음 보낸 항목 — 임차인·임대인 화면의 "새 항목(N)" 표시가 이걸 읽는다 */
  addedIds?: string[];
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
  /** 방문 — 3D 에서 문짝을 세운다. h 경첩, j 반대쪽 문설주, n 열리는 쪽(단위 벡터) */
  doors?: DoorLeaf[];
}

export interface DoorLeaf {
  h: Point;
  j: Point;
  n: Point;
}

/** 조립으로 만든 집의 방 한 칸 (격자 칸 단위) — 핀이 어느 방에 속하는지 가를 때 쓴다 */
export interface RoomPiece {
  id: string;
  name: string;
  /** 방 종류 (living·bath·entry …) — 3D 바닥 재질을 고를 때 쓴다 */
  kind?: string;
  /** 0 = 1층(기본), 1 = 2층 */
  floor?: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 3D 바닥 한 조각 (도면 좌표) — 방 종류에 따라 마루·타일·석재 */
export interface FloorPatch {
  kind: 'wood' | 'tile' | 'stone';
  x: number;
  y: number;
  w: number;
  h: number;
  /** 1 이면 2층(복층 위층) 바닥 */
  level?: number;
}

export interface DrawnRoom {
  plan: RoomPlan;
  entrance: Entrance | null;
  /** 조립으로 만든 집이면 방 조각 목록 (손그림·도면 사진은 없음) */
  rooms?: RoomPiece[];
  /** 복층이면 위층 — 도면과 방 조각. 1층 벽 위에 얹히고 계단 자리는 뚫린다 */
  /** 2층 — plan 은 벽(계단 자리 포함, 계단 쪽은 열림), slabs 는 바닥판이 깔리는 방 사각형(계단 자리는 뚫림) */
  upper?: { plan: RoomPlan; rooms: RoomPiece[]; slabs: { x: number; y: number; w: number; h: number }[] };
  /** 복층 계단 — 1층 바닥에서 end 쪽(2층 방이 붙은 쪽)으로 올라간다. 도면 좌표 */
  stairs?: StairRun[];
}

export interface StairRun {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 다 올라간 쪽 — n 위(-y) · s 아래(+y) · w 왼쪽 · e 오른쪽 */
  end: 'n' | 's' | 'w' | 'e';
}
