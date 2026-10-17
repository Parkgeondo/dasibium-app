import type {
  Building,
  Contract,
  MapPin,
  RecordItem,
  SharedItem,
  Tenant,
  TenantStatus,
  Tone,
} from '../types/domain';
import { TODAY } from './mock';

/** 만료 임박으로 볼 남은 날수 */
export const EXPIRING_DAYS = 30;

/** '2026.10.03' → 오늘(TODAY) 기준 남은 날. 날짜가 없거나 이상하면 null */
export function daysUntil(dot: string, today: string = TODAY): number | null {
  if (!dot) return null;
  const end = new Date(dot.replaceAll('.', '-')).getTime();
  const now = new Date(today.replaceAll('.', '-')).getTime();
  if (Number.isNaN(end) || Number.isNaN(now)) return null;
  return Math.round((end - now) / 86_400_000);
}

/** 오늘(TODAY)이 속한 달 — "9월". 대시보드 제목이 날짜와 어긋나지 않게 여기서만 읽는다 */
export function currentMonthLabel(today: string = TODAY): string {
  return `${Number(today.split('.')[1])}월`;
}

/** '매월 7일' → 오늘 이후(오늘 포함) 가장 가까운 납부일 '2026.10.07'. 숫자가 없으면 null */
export function nextPayDate(payDay: string, today: string = TODAY): string | null {
  const day = Number(payDay.match(/\d+/)?.[0]);
  if (!day) return null;
  const [y, m, d] = today.split('.').map(Number);
  const due = d <= day ? new Date(y, m - 1, day) : new Date(y, m, day);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${due.getFullYear()}.${pad(due.getMonth() + 1)}.${pad(due.getDate())}`;
}

/** '2026.10.07' → '10월 7일' */
export function monthDayLabel(dot: string): string {
  const [, m, d] = dot.split('.').map(Number);
  return `${m}월 ${d}일`;
}

/** 제목줄용 짧은 항목 이름 — 괄호 속 설명을 뺀다. '바닥(장판·마루)' → '바닥', '벽지(도배)' → '벽지' */
export function shortItemName(name: string): string {
  return name.replace(/\s*\([^)]*\)/g, '').trim() || name;
}

/** 세입자 카드의 D-day 배지 문구. 지났거나 날짜가 없으면 배지를 안 단다 */
/** 만료 30일 이내에만 D-day 를 띄운다 — 멀리 남은 계약까지 빨간 알약을 달면 위계가 사라진다 */
export function ddayLabel(endDate: string): string | undefined {
  const d = daysUntil(endDate);
  /* 당일(0)은 '정산 대기' 배지가 대신한다 — D-0 을 같이 달지 않는다 */
  return d != null && d > 0 && d <= 30 ? `D-${d}` : undefined;
}

/** 세입자 카드의 계약 한 줄 — "월세 85만원 · 2028.06.20 만료" */
export function contractLine(c: Contract): string | undefined {
  const parts = [
    c.monthlyRent ? `월세 ${Math.round(c.monthlyRent / 10_000)}만원` : null,
    c.endDate ? `${c.endDate} 만료` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

/**
 * 세입자 상태 뱃지 — 저장값이 아니라 계약·기록·확인 단계에서 계산한다.
 * 조건은 Figma 주석 `2102:3591`·`3599`·`3600`·`3603`·`3606` 그대로.
 * 퇴거일이 지난 뒤에는 확인이 어디까지 갔든 그게 가장 급한 사실이라 먼저 본다.
 */
export function tenantStatus(t: Tenant): { label: TenantStatus; tone: Tone } {
  const left = daysUntil(t.contract.endDate);
  /* 만료일(=퇴거일) 당일부터 정산 대기 */
  if (left != null && left <= 0) return { label: '정산 대기', tone: 'error' };
  if (t.confirm.stage === 'done') return { label: '임차인 확인 완료', tone: 'success' };
  if (t.confirm.stage === 'sent') return { label: '임차인 확인 대기', tone: 'warn' };
  const photos = t.items.reduce((n, i) => n + i.photos.length, 0);
  return photos > 0 ? { label: '기록 중', tone: 'info' } : { label: '기록 전', tone: 'neutral' };
}

/**
 * 입주 기록 잠금 — 임차인이 확인을 마친(서명한) 뒤로는 임대인이 입주 기록을 고칠 수 없다.
 * 서명한 기록이 퇴거 정산의 기준이 되므로, 확인 대기(sent) 중에는 아직 고칠 수 있다.
 * 저장 필드를 따로 두지 않고 확인 단계(confirm.stage)에서 바로 읽는다.
 */
export function recordLocked(t: Tenant): boolean {
  return t.confirm.stage === 'done';
}

/** 공유할 때 남겨 둘 항목 모습. 사진이 한 장도 없는 기본 항목은 임차인에게 보일 게 없어 뺀다 */
export function snapshotItems(items: RecordItem[]): SharedItem[] {
  return items
    .filter((i) => i.photos.length > 0)
    .map((i) => ({
      id: i.id,
      name: i.name,
      photoRefs: i.photos.map((p) => p.ref),
      standard: i.standard,
    }));
}

export type ItemChangeKind = 'added' | 'updated' | 'removed';

export interface ItemChange {
  id: string;
  name: string;
  kind: ItemChangeKind;
  /** "사진 2장 추가" · "원상 복구 기준 수정" 같은 한 줄 설명 조각 */
  details: string[];
  /** 이번에 새로 들어온 사진 — 새 항목이면 전부. 공유 메시지로 들어오면 이 사진들에 표시한다 */
  addedRefs: string[];
  /** 원상 복구 기준 문구가 바뀌었는지 */
  standardChanged: boolean;
}

/**
 * 마지막 공유 이후 항목별로 달라진 점.
 * 지난 공유가 없으면 사진이 있는 항목이 전부 새 항목이다.
 */
export function recordChanges(items: RecordItem[], shared: SharedItem[] = []): ItemChange[] {
  const now = snapshotItems(items);
  const before = new Map(shared.map((s) => [s.id, s]));
  const changes: ItemChange[] = [];

  for (const cur of now) {
    const prev = before.get(cur.id);
    if (!prev) {
      changes.push({
        id: cur.id,
        name: cur.name,
        kind: 'added',
        details: [`사진 ${cur.photoRefs.length}장`],
        addedRefs: cur.photoRefs,
        standardChanged: false,
      });
      continue;
    }
    const addedRefs = cur.photoRefs.filter((r) => !prev.photoRefs.includes(r));
    const removed = prev.photoRefs.filter((r) => !cur.photoRefs.includes(r)).length;
    const standardChanged = cur.standard !== prev.standard;
    const details = [
      addedRefs.length > 0 ? `사진 ${addedRefs.length}장 추가` : '',
      removed > 0 ? `사진 ${removed}장 삭제` : '',
      standardChanged ? '원상 복구 기준 수정' : '',
    ].filter(Boolean);
    if (details.length) {
      changes.push({ id: cur.id, name: cur.name, kind: 'updated', details, addedRefs, standardChanged });
    }
  }

  const nowIds = new Set(now.map((n) => n.id));
  for (const prev of shared) {
    if (!nowIds.has(prev.id)) {
      changes.push({
        id: prev.id,
        name: prev.name,
        kind: 'removed',
        details: [`사진 ${prev.photoRefs.length}장`],
        addedRefs: [],
        standardChanged: false,
      });
    }
  }
  return changes;
}

/**
 * 새로 들어온 사진(작은 점 표시) — 사진 단위.
 * 임차인: 가장 최근 공유에서 처음 받은 항목의 사진 → "새로 공유됨".
 * 임대인: 앱에서 직접 찍어 추가했고 아직 공유하지 않은 사진만 → "방금 추가". 목업 사진·공유 끝난 사진은 표시하지 않는다.
 */
export function freshPhotoRefs(t: Tenant, role: 'landlord' | 'tenant'): Set<string> {
  if (role === 'landlord') return new Set(t.freshPhotos ?? []);
  const added = new Set(t.share?.addedIds ?? []);
  return new Set(t.items.filter((i) => added.has(i.id)).flatMap((i) => i.photos.map((p) => p.ref)));
}

/** 카드 이름 오른쪽 위 점의 뜻(읽기 도구용) — 역할마다 뜻이 다르다 */
export const FRESH_LABEL = { landlord: '기록 추가한 항목', tenant: '새로 공유됨' } as const;

export interface BuildingStats {
  rented: number;
  expiring: number;
  vacant: number;
  /** 점유율 % (정수) */
  occupancy: number;
}

/** 건물 카드의 임대중 / 만료 임박 / 공실 / 점유율 — 실제 세입자 목록에서 센다 */
export function buildingStats(building: Building, tenants: Tenant[]): BuildingStats {
  const mine = tenants.filter((t) => t.buildingId === building.id);
  const rented = mine.length;
  const expiring = mine.filter((t) => {
    const d = daysUntil(t.contract.endDate);
    return d != null && d >= 0 && d <= EXPIRING_DAYS;
  }).length;
  const vacant = Math.max(0, building.units - rented);
  const occupancy = building.units ? Math.round((rented / building.units) * 100) : 0;
  return { rented, expiring, vacant, occupancy };
}

export interface PhotoPin extends MapPin {
  no: number;
  itemId: string;
  ref: string;
  /** 이 사진이 찍힌 방 — 사진에 따로 적혀 있으면 그 방, 아니면 항목의 방 */
  room: string;
  /** 무엇을 찍었는지 — 항목 이름에서 괄호 설명을 뺀 것(벽지(도배) → 벽지) */
  label: string;
}

/** 기록 사진 중 위치가 찍힌 것만 1, 2, 3… 번호를 붙여 도면에 올릴 핀으로 */
export function photoPins(items: RecordItem[]): PhotoPin[] {
  const out: PhotoPin[] = [];
  for (const item of items) {
    for (const p of item.photos) {
      if (!p.pin) continue;
      out.push({
        no: out.length + 1,
        itemId: item.id,
        ref: p.ref,
        room: p.room ?? item.room,
        label: shortItemName(item.name),
        ...p.pin,
      });
    }
  }
  return out;
}
