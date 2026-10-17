import { GRID } from '../room-draw/geometry';
import type { DoorLeaf, DrawnRoom, FloorPatch, Point, StairRun } from '../../types/domain';

/**
 * 집 구조 조립 — 방을 "모듈"(격자 위 직사각형)로 두고 이어 붙여 집을 만든다.
 * 손으로 그리던 방식은 그리기가 어렵고, 방이 구분되지 않아 "이 방의 핀만 보기"를 할 수 없었다.
 * 방문은 방에 붙이지 않고 두 방이 맞닿은 벽 위의 연결 부품으로 따로 둔다 — 벽을 따라서만 옮긴다.
 * 좌표는 격자 칸 단위(1칸 ≈ 0.6m). 3D 로 넘길 때 GRID 를 곱한다.
 */

export type ModuleKind =
  | 'living'
  | 'kitchen'
  | 'hall'
  | 'entry'
  | 'master'
  | 'room'
  | 'bath'
  | 'utility'
  | 'dress'
  | 'balcony'
  | 'stair';

export const KINDS: Record<ModuleKind, { label: string; hub: boolean; tone: 'common' | 'private' | 'wet' }> = {
  living: { label: '거실', hub: true, tone: 'common' },
  kitchen: { label: '주방', hub: true, tone: 'common' },
  hall: { label: '복도', hub: true, tone: 'common' },
  entry: { label: '현관', hub: true, tone: 'common' },
  master: { label: '안방', hub: false, tone: 'private' },
  room: { label: '방', hub: false, tone: 'private' },
  bath: { label: '화장실', hub: false, tone: 'wet' },
  utility: { label: '다용도실', hub: false, tone: 'wet' },
  dress: { label: '드레스룸', hub: false, tone: 'private' },
  balcony: { label: '베란다', hub: false, tone: 'wet' },
  /* 복층의 계단 — 1층에 놓고, 2층에서는 그 자리가 뚫린 채로 남는다. 공용 공간처럼 벽 없이 이어진다 */
  stair: { label: '계단', hub: true, tone: 'common' },
};

/** 방 추가 시트에 보여 줄 순서 */
export const KIND_ORDER: ModuleKind[] = [
  'room',
  'master',
  'bath',
  'living',
  'kitchen',
  'entry',
  'hall',
  'utility',
  'dress',
  'balcony',
  'stair',
];

export interface RoomModule {
  id: string;
  kind: ModuleKind;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 방문을 공용 공간 대신 이 종류의 방 쪽에 낸다 (드레스룸·안방 화장실 → 안방) */
  via?: ModuleKind;
  /** 0 = 1층(기본), 1 = 2층 — 복층일 때만 쓴다 */
  floor?: number;
  /** 계단만 — 다 올라간 쪽(끝). 사용자가 시작·끝을 끌어 정한다. 없으면 2층 방 위치로 짐작 */
  run?: 'n' | 's' | 'w' | 'e';
}

/** 두 방이 맞닿은 벽 한 토막 */
export interface SharedEdge {
  key: string;
  a: string;
  b: string;
  /** 세로 벽(x 고정)인지 */
  vertical: boolean;
  /** 고정 좌표(세로면 x, 가로면 y)와 벽이 걸친 구간 */
  at: number;
  from: number;
  to: number;
}

/** 벽 하나의 상태 — 뚫림(거실·주방처럼 이어진 공간) / 막힘 / 방문(벽 위 위치 0~1) */
export type EdgeState = 'open' | 'wall' | number;

export interface Assembly {
  rooms: RoomModule[];
  doors: Record<string, EdgeState>;
}

/** 방문 폭 (칸) ≈ 0.9m */
export const DOOR_CELLS = 1.5;

let seq = 0;
export const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

const m = (
  kind: ModuleKind,
  x: number,
  y: number,
  w: number,
  h: number,
  name?: string,
  via?: ModuleKind,
  floor?: number,
): RoomModule => ({
  id: newId(),
  kind,
  name: name ?? KINDS[kind].label,
  x,
  y,
  w,
  h,
  ...(via ? { via } : {}),
  ...(floor ? { floor } : {}),
});

export const floorOf = (r: RoomModule) => r.floor ?? 0;

export interface Template {
  id: string;
  name: string;
  sub: string;
  build: () => RoomModule[];
}

/**
 * 자주 쓰는 한국 주거 구조 — 공개된 자료로 유형과 크기를 맞췄다 (1칸 ≈ 0.6m, 넓이는 전용면적 기준 근사).
 * - 원룸: 서울 월세 통계가 "전용 33㎡ 이하 연립·다세대"를 원룸으로 묶는다. 흔한 크기 5~8평(약 17~26㎡) → 약 23㎡.
 * - 1.5룸·투룸·쓰리룸(빌라): 연립·다세대 임대에 흔한 구성. 약 32·42·52㎡.
 * - 아파트 59㎡: 3베이 판상형이 전통적(방-거실-안방이 앞면에 나란히), 최근엔 방 3·화장실 2가 흔하다.
 * - 아파트 84㎡: 4베이 판상형(방-방-거실-안방)이 대표.
 * 순서는 월세 매물에 흔한 빌라·원룸을 앞에, 아파트를 뒤에 둔다.
 */
export const TEMPLATES: Template[] = [
  {
    id: 'studio',
    name: '원룸',
    sub: '방 1 · 화장실 1',
    build: () => [m('entry', 0, 0, 3, 3), m('bath', 0, 3, 3, 4), m('living', 3, 0, 6, 7, '방')],
  },
  {
    id: 'one-half',
    name: '1.5룸 (분리형)',
    sub: '방 1 · 작은방 1 · 화장실 1',
    build: () => [
      m('entry', 0, 0, 3, 3),
      m('bath', 3, 0, 3, 3),
      m('living', 0, 3, 6, 5, '거실'),
      m('room', 6, 0, 5, 5, '방'),
      m('room', 6, 5, 5, 3, '작은방'),
    ],
  },
  {
    id: 'two-villa',
    name: '투룸 (빌라)',
    sub: '방 2 · 화장실 1',
    build: () => [
      m('entry', 0, 0, 3, 3),
      m('bath', 3, 0, 5, 3),
      m('living', 0, 3, 8, 6, '거실'),
      m('master', 8, 0, 5, 5),
      m('room', 8, 5, 5, 4, '작은방'),
    ],
  },
  {
    id: 'three-villa',
    name: '쓰리룸 (빌라)',
    sub: '방 3 · 화장실 1',
    build: () => [
      m('entry', 0, 0, 3, 3),
      m('bath', 3, 0, 4, 3),
      m('room', 7, 0, 4, 3, '작은방2'),
      m('living', 0, 3, 11, 6, '거실'),
      m('master', 11, 0, 5, 5),
      m('room', 11, 5, 5, 4, '작은방'),
    ],
  },
  {
    id: 'loft',
    name: '복층 오피스텔',
    sub: '1층 거실·주방 · 2층 침실',
    build: () => [
      m('entry', 0, 0, 3, 3),
      m('bath', 3, 0, 4, 3),
      m('living', 0, 3, 7, 6, '거실'),
      m('stair', 7, 0, 2, 4),
      m('room', 0, 0, 7, 5, '침실', undefined, 1),
    ],
  },
  {
    id: 'apt-59',
    name: '아파트 59㎡ (24평)',
    sub: '방 3 · 화장실 2 · 3베이',
    build: () => [
      m('room', 0, 0, 4, 5, '작은방2'),
      m('kitchen', 4, 0, 5, 5),
      m('bath', 9, 0, 3, 3),
      m('entry', 12, 0, 3, 3),
      m('bath', 15, 0, 2, 5, '안방 화장실', 'master'),
      m('hall', 9, 3, 6, 2),
      m('room', 0, 5, 4, 5, '작은방'),
      m('living', 4, 5, 7, 5),
      m('master', 11, 5, 6, 5),
    ],
  },
  {
    id: 'apt-84',
    name: '아파트 84㎡ (34평)',
    sub: '방 3 · 화장실 2 · 4베이',
    build: () => [
      m('kitchen', 0, 0, 8, 6, '주방'),
      m('bath', 8, 0, 3, 4),
      m('entry', 11, 0, 4, 4),
      m('hall', 8, 4, 7, 2),
      m('dress', 15, 0, 3, 6, '드레스룸', 'master'),
      m('bath', 18, 0, 4, 6, '안방 화장실', 'master'),
      m('room', 0, 6, 4, 5, '작은방'),
      m('room', 4, 6, 4, 5, '작은방2'),
      m('living', 8, 6, 7, 5),
      m('master', 15, 6, 7, 5),
    ],
  },
];

/**
 * 도면 사진에서 찾은 구조(목업) — 렌즈에 뜨는 종이 도면(욕실·다용도실·침실·안방·주방·거실·현관)을 칸으로 옮긴 것.
 * 분석이 끝나면 3D 로 바로 가지 않고 이 평면부터 보여 주어 고칠 수 있게 한다.
 */
export const photoPlanRooms = (): RoomModule[] => [
  m('bath', 0, 0, 5, 5, '욕실'),
  m('utility', 5, 0, 6, 3),
  m('room', 0, 5, 5, 7, '침실'),
  m('master', 0, 12, 5, 6),
  m('kitchen', 5, 3, 4, 7),
  m('entry', 9, 3, 2, 7),
  m('living', 5, 10, 6, 8),
];

/** 전에 만들어 둔 방 구조 — 고르면 그 구조로 조립 화면이 열려 고친 뒤 추가한다 */
/**
 * 기존(목업) 세입자들의 방 구성 — 방 이름은 기록 항목의 방(거실·침실·주방·욕실)과 같게 둔다.
 * 사진 자리(핀)는 이 방들 안에 놓인다(data/mock 의 placeRecordPins).
 */
export const TENANT_ROOMS: Record<string, () => RoomModule[]> = {
  /* 최노은 101호 — 투룸 빌라 */
  t1: () => [
    m('entry', 0, 0, 3, 3),
    m('bath', 0, 3, 3, 4, '욕실'),
    m('kitchen', 3, 0, 5, 4, '주방'),
    m('living', 3, 4, 5, 6, '거실'),
    m('master', 8, 0, 5, 5, '침실'),
    m('room', 8, 5, 5, 5, '작은방'),
    m('balcony', 0, 7, 3, 3),
  ],
  /* 박민식 102호 — 1.5룸 */
  t2: () => [
    m('entry', 0, 0, 3, 3),
    m('bath', 0, 3, 3, 5, '욕실'),
    m('kitchen', 3, 0, 4, 3, '주방'),
    m('living', 3, 3, 4, 5, '거실'),
    m('master', 7, 0, 4, 8, '침실'),
  ],
  /* 김서연 201호 — ㄱ자 투룸 */
  t3: () => [
    m('entry', 0, 0, 3, 3),
    m('bath', 0, 3, 3, 4, '욕실'),
    m('living', 3, 0, 6, 5, '거실'),
    m('kitchen', 3, 5, 4, 3, '주방'),
    m('master', 9, 0, 4, 5, '침실'),
  ],
  /* 정하늘 논현 오피스텔 301호 */
  t4: () => [
    m('entry', 0, 0, 3, 3),
    m('bath', 0, 3, 3, 5, '욕실'),
    m('kitchen', 3, 0, 4, 3, '주방'),
    m('master', 7, 0, 4, 3, '침실'),
    m('living', 3, 3, 8, 5, '거실'),
  ],
};

export const SAVED_PLANS: { id: string; name: string; usedAt: string; build: () => RoomModule[] }[] = [
  {
    id: 'r1',
    name: '101호 · 투룸',
    usedAt: '6월 19일 사용',
    build: TENANT_ROOMS.t1,
  },
  {
    id: 'r2',
    name: '102호 · 1.5룸',
    usedAt: '6월 15일 사용',
    build: TENANT_ROOMS.t2,
  },
  {
    id: 'r3',
    name: '103호 · 투룸',
    usedAt: '6월 12일 사용',
    build: () => [
      m('entry', 0, 0, 3, 3),
      m('bath', 0, 3, 3, 4),
      m('living', 3, 0, 7, 7, '거실'),
      m('master', 10, 0, 5, 4),
      m('room', 10, 4, 5, 3, '작은방'),
    ],
  },
];

/** 조각들의 대략 넓이 합 (㎡) */
export const totalArea = (rooms: RoomModule[]) => Math.round(rooms.reduce((n, r) => n + r.w * r.h, 0) * 0.36);

/** 빈 방부터 — 현관과 거실만 두고 나머지는 직접 붙인다 */
export const blankRooms = (): RoomModule[] => [m('entry', 0, 0, 3, 3), m('living', 3, 0, 7, 6)];

export const overlaps = (a: RoomModule, b: RoomModule) =>
  floorOf(a) === floorOf(b) && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export interface OverlapArea {
  floor: 0 | 1;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 겹친 두 방 (2층 계단 구멍은 'hole:<계단 id>') */
  ids: [string, string];
}

/**
 * 같은 층에서 방끼리 겹친 자리 — 겹친 사각형마다 하나. 2층은 계단 구멍과 겹친 것도 센다.
 * 배치 단계에서는 겹쳐 놓아도 되고(일단 옮겨 두고 나중에 고치게), 다음 단계로 넘어갈 때 이것으로 막는다.
 */
export function overlapAreas(rooms: RoomModule[]): OverlapArea[] {
  const all = [...rooms, ...stairHoles(rooms)];
  const out: OverlapArea[] = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      if (!overlaps(a, b)) continue;
      /* 계단과 그 계단의 구멍은 같은 자리라 겹침이 아니다 */
      if (a.id === `hole:${b.id}` || b.id === `hole:${a.id}`) continue;
      const x = Math.max(a.x, b.x);
      const y = Math.max(a.y, b.y);
      out.push({
        floor: floorOf(a) === 1 ? 1 : 0,
        x,
        y,
        w: Math.min(a.x + a.w, b.x + b.w) - x,
        h: Math.min(a.y + a.h, b.y + b.h) - y,
        ids: [a.id, b.id],
      });
    }
  }
  return out;
}

/** 맞닿은 벽 찾기 — 한 변이 다른 방 변과 겹치는 구간 */
export function sharedEdges(rooms: RoomModule[]): SharedEdge[] {
  const out: SharedEdge[] = [];
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i];
      const b = rooms[j];
      /* 다른 층끼리는 벽을 나누지 않는다 */
      if (floorOf(a) !== floorOf(b)) continue;
      const push = (vertical: boolean, at: number, lo: number, hi: number) => {
        if (hi - lo <= 0) return;
        const [p, q] = a.id < b.id ? [a, b] : [b, a];
        out.push({ key: `${p.id}|${q.id}`, a: p.id, b: q.id, vertical, at, from: lo, to: hi });
      };
      if (a.x + a.w === b.x || b.x + b.w === a.x) {
        push(true, a.x + a.w === b.x ? b.x : a.x, Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h));
      }
      if (a.y + a.h === b.y || b.y + b.h === a.y) {
        push(false, a.y + a.h === b.y ? b.y : a.y, Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w));
      }
    }
  }
  return out;
}

/**
 * 벽마다 기본 상태를 정한다.
 * 거실·주방·복도·현관끼리는 뚫어 두고(이어진 공간), 방·화장실은 이 공용 공간 쪽 가장 긴 벽 가운데에 방문을 하나 낸다.
 * 공용 공간에 안 닿는 방(안방 화장실 등)은 가장 긴 이웃 벽에 낸다. 나머지 벽은 막는다.
 * 사용자가 이미 옮겨 둔 방문은 그대로 둔다.
 */
export function settleDoors(rooms: RoomModule[], prev: Record<string, EdgeState> = {}): Record<string, EdgeState> {
  const edges = sharedEdges(rooms);
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const hub = (id: string) => KINDS[byId.get(id)!.kind].hub;
  const next: Record<string, EdgeState> = {};
  for (const e of edges) next[e.key] = hub(e.a) && hub(e.b) ? 'open' : 'wall';

  for (const r of rooms) {
    if (KINDS[r.kind].hub) continue;
    const mine = edges.filter((e) => e.a === r.id || e.b === r.id);
    if (mine.some((e) => typeof prev[e.key] === 'number')) continue;
    const other = (e: SharedEdge) => byId.get(e.a === r.id ? e.b : e.a)!;
    const toVia = r.via ? mine.filter((e) => other(e).kind === r.via) : [];
    const toHub = mine.filter((e) => hub(other(e).id));
    const pool = toVia.length ? toVia : toHub.length ? toHub : mine;
    const best = [...pool].sort((p, q) => q.to - q.from - (p.to - p.from))[0];
    if (best && next[best.key] === 'wall') next[best.key] = 0.5;
  }
  /* 사용자가 정한 값(방문 위치·추가·삭제)은 그 벽이 아직 있으면 살린다 */
  for (const [k, v] of Object.entries(prev)) if (k in next) next[k] = v;
  /* 현관문 위치는 벽이 아니라 현관 바깥 구간 기준이라 따로 이어 받는다 */
  if (typeof prev.entrance === 'number') next.entrance = prev.entrance;
  return next;
}

/** 2층에서 계단이 있는 자리 — 1층 계단을 2층 좌표로 옮긴 것(뚫린 구멍이자 2층 방이 붙어야 하는 곳) */
export const stairHoles = (rooms: RoomModule[]): RoomModule[] =>
  rooms.filter((r) => floorOf(r) === 0 && r.kind === 'stair').map((r) => ({ ...r, id: `hole:${r.id}`, floor: 1 }));

/**
 * 층마다 방이 이어져 있는지, 2층 방은 계단 자리에 붙어 있는지.
 * 'stair' 를 돌려주면 2층은 있는데 1층에 계단이 없는 것.
 */
export function houseLinked(rooms: RoomModule[]): true | 'apart' | 'stair' | 'loft' | 'stairStart' | 'stairEnd' {
  const lower = rooms.filter((r) => floorOf(r) === 0);
  const upper = rooms.filter((r) => floorOf(r) === 1);
  if (!connected(lower)) return 'apart';
  if (!upper.length) return true;
  const holes = stairHoles(rooms);
  if (!holes.length) return 'stair';
  if (!connected([...upper, ...holes])) return 'loft';
  for (const s of rooms.filter((r) => floorOf(r) === 0 && r.kind === 'stair')) {
    const link = stairLinks(s, rooms);
    if (!link.start) return 'stairStart';
    if (!link.end) return 'stairEnd';
  }
  return true;
}

/* ── 계단: 시작(1층)·끝(2층) 두 점으로 다룬다 ─────────────────────────────── */

type Pt2 = { x: number; y: number };
/** 계단 폭 (칸) ≈ 1.2m */
export const STAIR_W = 2;

/** 계단의 시작·끝 — 각 끝머리 변의 가운데 (칸 좌표) */
export function stairEnds(s: RoomModule, run: StairRun['end'] = s.run ?? guessRun(s, [])): { start: Pt2; end: Pt2; run: StairRun['end'] } {
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  const top = { x: cx, y: s.y };
  const bottom = { x: cx, y: s.y + s.h };
  const left = { x: s.x, y: cy };
  const right = { x: s.x + s.w, y: cy };
  if (run === 'n') return { start: bottom, end: top, run };
  if (run === 's') return { start: top, end: bottom, run };
  if (run === 'w') return { start: right, end: left, run };
  return { start: left, end: right, run };
}

/**
 * 한쪽 끝(fixed)은 그대로 두고 다른 끝을 moving 으로 끌었을 때의 계단.
 * 더 많이 움직인 축으로 눕거나 서고, 길이는 칸 단위(최소 2칸), 폭은 STAIR_W.
 */
export function stairFrom(orig: RoomModule, fixed: Pt2, moving: Pt2, movingIsEnd: boolean): RoomModule {
  const dx = moving.x - fixed.x;
  const dy = moving.y - fixed.y;
  const horizontal = Math.abs(dx) > Math.abs(dy);
  const d = horizontal ? dx : dy;
  const L = Math.max(2, Math.round(Math.abs(d)));
  const pos = d >= 0;
  const half = STAIR_W / 2;
  if (horizontal) {
    const run: StairRun['end'] = movingIsEnd ? (pos ? 'e' : 'w') : pos ? 'w' : 'e';
    return { ...orig, x: pos ? fixed.x : fixed.x - L, y: Math.round(fixed.y - half), w: L, h: STAIR_W, run };
  }
  const run: StairRun['end'] = movingIsEnd ? (pos ? 's' : 'n') : pos ? 'n' : 's';
  return { ...orig, x: Math.round(fixed.x - half), y: pos ? fixed.y : fixed.y - L, w: STAIR_W, h: L, run };
}

/** 계단 끝머리 한 칸 — 이 칸에 닿은 방이 그 끝과 이어진 방이다 */
function stairZone(s: RoomModule, which: 'start' | 'end', run: StairRun['end']): RoomModule {
  const atLow = (run === 'n' || run === 'w') === (which === 'end');
  if (run === 'n' || run === 's') return { ...s, y: atLow ? s.y : s.y + s.h - 1, h: 1 };
  return { ...s, x: atLow ? s.x : s.x + s.w - 1, w: 1 };
}

const touches = (a: RoomModule, b: RoomModule) =>
  ((a.x + a.w === b.x || b.x + b.w === a.x) && a.y < b.y + b.h && a.y + a.h > b.y) ||
  ((a.y + a.h === b.y || b.y + b.h === a.y) && a.x < b.x + b.w && a.x + a.w > b.x);

/** 계단 시작이 1층 방에, 끝이 2층 방에 닿아 있는지 */
export function stairLinks(s: RoomModule, rooms: RoomModule[]): { start: boolean; end: boolean } {
  const run = s.run ?? guessRun(s, rooms);
  const lower = rooms.filter((r) => floorOf(r) === 0 && r.id !== s.id);
  const upper = rooms.filter((r) => floorOf(r) === 1);
  const zs = stairZone(s, 'start', run);
  const ze = stairZone(s, 'end', run);
  return {
    start: lower.some((r) => touches(r, zs)),
    end: upper.some((r) => touches({ ...r, floor: 0 }, ze)),
  };
}

/** 방이 전부 이어져 있는지 — 떨어진 방이 있으면 한 집이 아니다 (같은 층 목록을 준다) */
export function connected(rooms: RoomModule[]): boolean {
  if (rooms.length <= 1) return true;
  const edges = sharedEdges(rooms);
  const seen = new Set([rooms[0].id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const e of edges) {
      if (seen.has(e.a) !== seen.has(e.b)) {
        seen.add(e.a);
        seen.add(e.b);
        grew = true;
      }
    }
  }
  return seen.size === rooms.length;
}

export function bounds(rooms: RoomModule[]) {
  const x0 = Math.min(...rooms.map((r) => r.x));
  const y0 = Math.min(...rooms.map((r) => r.y));
  const x1 = Math.max(...rooms.map((r) => r.x + r.w));
  const y1 = Math.max(...rooms.map((r) => r.y + r.h));
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** 방문(또는 뚫림) 한 토막이 벽 위에서 차지하는 구간 */
export function doorSpan(e: SharedEdge, t: number) {
  const len = e.to - e.from;
  const gap = Math.min(DOOR_CELLS, len - 0.2);
  const c = e.from + gap / 2 + (len - gap) * t;
  return { a: c - gap / 2, b: c + gap / 2, c };
}

/** 방 조각들의 바깥 윤곽(시계 방향) — 칸을 채우고 경계를 따라 돈다 */
export function outlineOf(rooms: RoomModule[]): Point[] {
  /* 2층 방을 다 지운 빈 층 등 — 그릴 윤곽이 없다 */
  if (!rooms.length) return [];
  const filled = new Set<string>();
  for (const r of rooms) for (let x = r.x; x < r.x + r.w; x++) for (let y = r.y; y < r.y + r.h; y++) filled.add(`${x},${y}`);
  const on = (x: number, y: number) => filled.has(`${x},${y}`);
  const next = new Map<string, [number, number][]>();
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    const k = `${x1},${y1}`;
    next.set(k, [...(next.get(k) ?? []), [x2, y2]]);
  };
  for (const key of filled) {
    const [x, y] = key.split(',').map(Number);
    if (!on(x, y - 1)) add(x, y, x + 1, y);
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) add(x, y + 1, x, y);
  }
  /* 가장 위-왼쪽 점에서 출발해 한 바퀴 */
  const starts = [...next.keys()].map((k) => k.split(',').map(Number)).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  const [sx, sy] = starts[0];
  const loop: [number, number][] = [[sx, sy]];
  let cur: [number, number] = [sx, sy];
  for (let guard = 0; guard < 10000; guard++) {
    const outs = next.get(`${cur[0]},${cur[1]}`);
    if (!outs?.length) break;
    const nxt = outs.shift()!;
    if (nxt[0] === sx && nxt[1] === sy) break;
    loop.push(nxt);
    cur = nxt;
  }
  /* 일직선 위의 중간 점은 뺀다 */
  const pts = loop.filter((p, i) => {
    const a = loop[(i - 1 + loop.length) % loop.length];
    const b = loop[(i + 1) % loop.length];
    return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
  });
  return pts.map(([x, y]) => ({ x, y }));
}

/**
 * 현관문이 놓일 수 있는 구간 — 현관 방이 바깥과 닿은 가장 긴 변. 문은 이 구간 안에서만 움직인다.
 * a·b 는 그 윤곽 변의 양 끝(진행 방향), lo·hi 는 현관이 닿은 부분.
 */
export interface EntranceSpan {
  edge: number;
  vertical: boolean;
  at: number;
  lo: number;
  hi: number;
  a: number;
  b: number;
}

export function entranceSpan(rooms: RoomModule[], outline: Point[] = outlineOf(rooms)): EntranceSpan | null {
  const entry = rooms.find((r) => r.kind === 'entry');
  if (!entry) return null;
  let best: EntranceSpan | null = null;
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i];
    const q = outline[(i + 1) % outline.length];
    const vertical = p.x === q.x;
    const sides = vertical
      ? [entry.x, entry.x + entry.w].map((at) => ({ at, lo: entry.y, hi: entry.y + entry.h }))
      : [entry.y, entry.y + entry.h].map((at) => ({ at, lo: entry.x, hi: entry.x + entry.w }));
    for (const sd of sides) {
      if ((vertical ? p.x : p.y) !== sd.at) continue;
      const a = vertical ? p.y : p.x;
      const b = vertical ? q.y : q.x;
      const lo = Math.max(Math.min(a, b), sd.lo);
      const hi = Math.min(Math.max(a, b), sd.hi);
      if (hi - lo > (best ? best.hi - best.lo : 0)) best = { edge: i, vertical, at: sd.at, lo, hi, a, b };
    }
  }
  return best;
}

/** 현관문 가운데 — 구간 안 위치(0~1, 기본 가운데) */
export function entranceCenter(span: EntranceSpan, t = 0.5) {
  const g = Math.min(DOOR_CELLS, span.hi - span.lo - 0.2);
  return span.lo + g / 2 + (span.hi - span.lo - g) * t;
}

/**
 * 조립한 집 → 3D 도면(RoomPlan). 칸 좌표에 GRID 를 곱한다.
 * 막힌 벽은 그대로, 방문 자리는 벽을 끊어 틈으로, 뚫린 벽은 아예 안 세운다.
 * 현관은 현관 방이 바깥과 닿은 가장 긴 변의 가운데.
 */
/** 한 층의 벽 — 맞닿은 벽 중 뚫리지 않은 것, 방문 자리는 끊어서 */
function wallsOf(rooms: RoomModule[], doors: Record<string, EdgeState>): Point[][] {
  const S = GRID;
  const walls: Point[][] = [];
  for (const e of sharedEdges(rooms)) {
    /* 계단 자리(hole:)와 맞닿은 면은 난간처럼 열어 둔다 */
    if (e.key.includes('hole:')) continue;
    const st = doors[e.key] ?? 'wall';
    if (st === 'open') continue;
    const seg = (lo: number, hi: number) => {
      if (hi - lo < 0.05) return;
      walls.push(
        e.vertical
          ? [
              { x: e.at * S, y: lo * S },
              { x: e.at * S, y: hi * S },
            ]
          : [
              { x: lo * S, y: e.at * S },
              { x: hi * S, y: e.at * S },
            ],
      );
    };
    if (st === 'wall') seg(e.from, e.to);
    else {
      const d = doorSpan(e, st);
      seg(e.from, d.a);
      seg(d.b, e.to);
    }
  }
  return walls;
}

/**
 * 계단마다 올라가는 방향 — 계단은 늘 긴 쪽을 따라 오른다(짧은 쪽으로 오르면 너무 가파르다).
 * 끝(end)은 2층 방이 닿은 쪽: 2층 방이 계단 끝머리에 붙었으면 그쪽, 긴 옆면에 붙었으면
 * 닿은 구간이 더 치우친 끝. 닿은 방이 없거나 한가운데면 위(n)·왼쪽(w). 칸 단위.
 */
export function stairRuns(rooms: RoomModule[]): StairRun[] {
  return rooms
    .filter((r) => floorOf(r) === 0 && r.kind === 'stair')
    .map((s) => ({ x: s.x, y: s.y, w: s.w, h: s.h, end: s.run ?? guessRun(s, rooms) }));
}

/** 방향을 아직 안 정한 계단 — 긴 쪽을 따라, 2층 방이 닿은 쪽 끝으로 */
function guessRun(s: RoomModule, rooms: RoomModule[]): StairRun['end'] {
  const upper = rooms.filter((r) => floorOf(r) === 1);
  const alongY = s.h >= s.w;
  const lo = alongY ? s.y : s.x;
  const hi = alongY ? s.y + s.h : s.x + s.w;
  let pull = 0;
  for (const u of upper) {
    if (alongY && u.y + u.h === s.y && u.x < s.x + s.w && u.x + u.w > s.x) pull -= 100;
    if (alongY && u.y === s.y + s.h && u.x < s.x + s.w && u.x + u.w > s.x) pull += 100;
    if (!alongY && u.x + u.w === s.x && u.y < s.y + s.h && u.y + u.h > s.y) pull -= 100;
    if (!alongY && u.x === s.x + s.w && u.y < s.y + s.h && u.y + u.h > s.y) pull += 100;
    const side = alongY
      ? (u.x + u.w === s.x || u.x === s.x + s.w) && u.y < hi && u.y + u.h > lo
      : (u.y + u.h === s.y || u.y === s.y + s.h) && u.x < hi && u.x + u.w > lo;
    if (side) {
      const c0 = Math.max(lo, alongY ? u.y : u.x);
      const c1 = Math.min(hi, alongY ? u.y + u.h : u.x + u.w);
      pull += (c0 + c1) / 2 - (lo + hi) / 2;
    }
  }
  return alongY ? (pull > 0 ? 's' : 'n') : pull > 0 ? 'e' : 'w';
}

/** 문이 열리는 쪽 — 방(개인 공간) 안쪽으로. 둘 다 방이면 via 로 이어진 쪽(안방 화장실 → 화장실 안쪽). +1 이면 좌표가 커지는 쪽 */
export function swingSide(e: SharedEdge, rooms: RoomModule[]): 1 | -1 {
  const A = rooms.find((r) => r.id === e.a)!;
  const B = rooms.find((r) => r.id === e.b)!;
  const into = !KINDS[A.kind].hub && KINDS[B.kind].hub ? A : !KINDS[B.kind].hub && KINDS[A.kind].hub ? B : A.via ? A : B;
  return e.vertical ? (into.x >= e.at ? 1 : -1) : into.y >= e.at ? 1 : -1;
}

/** 방문 자리 → 3D 문짝 (도면 좌표). 2D 방문 기호와 같은 경첩·방향 */
function doorLeavesOf(rooms: RoomModule[], doors: Record<string, EdgeState>): DoorLeaf[] {
  const S = GRID;
  const out: DoorLeaf[] = [];
  for (const e of sharedEdges(rooms)) {
    if (e.key.includes('hole:')) continue;
    const st = doors[e.key];
    if (typeof st !== 'number') continue;
    const d = doorSpan(e, st);
    const s = swingSide(e, rooms);
    out.push(
      e.vertical
        ? { h: { x: e.at * S, y: d.a * S }, j: { x: e.at * S, y: d.b * S }, n: { x: s, y: 0 } }
        : { h: { x: d.a * S, y: e.at * S }, j: { x: d.b * S, y: e.at * S }, n: { x: 0, y: s } },
    );
  }
  return out;
}

/** 조립한 집 → 3D 도면. 1층이 바닥·외곽·현관을 정하고, 2층이 있으면 upper 로 따로 담는다 */
export function toDrawnRoom({ rooms, doors }: Assembly): DrawnRoom & { rooms: RoomModule[] } {
  const S = GRID;
  const lower = rooms.filter((r) => floorOf(r) === 0);
  const upperRooms = rooms.filter((r) => floorOf(r) === 1);
  const outline = outlineOf(lower);
  const walls = wallsOf(lower, doors);

  let entrance: DrawnRoom['entrance'] = null;
  /* 현관문 — 사용자가 옮겼으면(doors.entrance) 그 자리, 아니면 현관 바깥벽 가운데 */
  const span = entranceSpan(lower, outline);
  if (span) {
    const c = entranceCenter(span, typeof doors.entrance === 'number' ? doors.entrance : 0.5);
    entrance = { edge: span.edge, t: (c - span.a) / (span.b - span.a) };
  }
  /* 2층 벽은 계단 자리까지 한 덩어리로 두른다(계단 둘레는 낮은 난간이 된다). 바닥판은 방 자리에만 */
  const upperAll = [...upperRooms, ...stairHoles(rooms)];
  const upper = upperRooms.length
    ? {
        plan: {
          outline: outlineOf(upperAll).map((p) => ({ x: p.x * S, y: p.y * S })),
          walls: wallsOf(upperAll, doors),
          doors: doorLeavesOf(upperAll, doors),
        },
        rooms: upperRooms,
        slabs: upperRooms.map((r) => ({ x: r.x * S, y: r.y * S, w: r.w * S, h: r.h * S })),
      }
    : undefined;
  return {
    plan: { outline: outline.map((p) => ({ x: p.x * S, y: p.y * S })), walls, doors: doorLeavesOf(lower, doors) },
    entrance,
    rooms,
    ...(upper ? { upper } : {}),
    ...(upper ? { stairs: stairRuns(rooms).map((r) => ({ ...r, x: r.x * S, y: r.y * S, w: r.w * S, h: r.h * S })) } : {}),
  };
}

/** 방 종류 → 바닥 재질. 물 쓰는 곳은 타일, 현관은 석재, 나머지는 마루 */
export const FLOOR_OF: Record<ModuleKind, FloorPatch['kind']> = {
  living: 'wood',
  kitchen: 'wood',
  hall: 'wood',
  master: 'wood',
  room: 'wood',
  dress: 'wood',
  entry: 'stone',
  bath: 'tile',
  utility: 'tile',
  balcony: 'tile',
  stair: 'wood',
};

/** 3D 바닥 조각 (도면 좌표) — 조립으로 만든 집만 방 정보가 있다 */
export function floorPatches(room: DrawnRoom | null | undefined): FloorPatch[] {
  return (room?.rooms ?? []).map((r) => ({
    kind: FLOOR_OF[(r.kind ?? 'room') as ModuleKind] ?? 'wood',
    x: r.x * GRID,
    y: r.y * GRID,
    w: r.w * GRID,
    h: r.h * GRID,
    ...(r.floor ? { level: r.floor } : {}),
  }));
}

/** 대략 넓이 (㎡) — 1칸 0.6m 기준 */
export const areaOf = (r: RoomModule) => Math.round(r.w * r.h * 0.36);
