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

/** 세입자 카드의 D-day 배지 문구. 지났거나 날짜가 없으면 배지를 안 단다 */
/** 만료 30일 이내에만 D-day 를 띄운다 — 멀리 남은 계약까지 빨간 알약을 달면 위계가 사라진다 */
export function ddayLabel(endDate: string): string | undefined {
  const d = daysUntil(endDate);
  return d != null && d >= 0 && d <= 30 ? `D-${d}` : undefined;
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
  if (left != null && left < 0) return { label: '정산 대기', tone: 'error' };
  if (t.confirm.stage === 'done') return { label: '임차인 확인 완료', tone: 'success' };
  if (t.confirm.stage === 'sent') return { label: '임차인 확인 대기', tone: 'warn' };
  const photos = t.items.reduce((n, i) => n + i.photos.length, 0);
  return photos > 0 ? { label: '기록 중', tone: 'info' } : { label: '기록 전', tone: 'info' };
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
      changes.push({ id: cur.id, name: cur.name, kind: 'added', details: [`사진 ${cur.photoRefs.length}장`] });
      continue;
    }
    const added = cur.photoRefs.filter((r) => !prev.photoRefs.includes(r)).length;
    const removed = prev.photoRefs.filter((r) => !cur.photoRefs.includes(r)).length;
    const details = [
      added > 0 ? `사진 ${added}장 추가` : '',
      removed > 0 ? `사진 ${removed}장 삭제` : '',
      cur.standard !== prev.standard ? '원상 복구 기준 수정' : '',
    ].filter(Boolean);
    if (details.length) changes.push({ id: cur.id, name: cur.name, kind: 'updated', details });
  }

  const nowIds = new Set(now.map((n) => n.id));
  for (const prev of shared) {
    if (!nowIds.has(prev.id)) {
      changes.push({ id: prev.id, name: prev.name, kind: 'removed', details: [`사진 ${prev.photoRefs.length}장`] });
    }
  }
  return changes;
}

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
}

/** 기록 사진 중 위치가 찍힌 것만 1, 2, 3… 번호를 붙여 도면에 올릴 핀으로 */
export function photoPins(items: RecordItem[]): PhotoPin[] {
  const out: PhotoPin[] = [];
  for (const item of items) {
    for (const p of item.photos) {
      if (!p.pin) continue;
      out.push({ no: out.length + 1, itemId: item.id, ref: p.ref, ...p.pin });
    }
  }
  return out;
}
