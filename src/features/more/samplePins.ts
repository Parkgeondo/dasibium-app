import type { DamagePin, Tenant } from '../../types/domain';

/** 항목 순서대로 붙일 금액·사유 — 정산 화면에서 방별 묶음·소계가 고르게 보이도록 값이 다르다 */
const SAMPLES: { cost: number; reason: (name: string) => string; memo: string }[] = [
  /* 어느 항목에 붙어도 어색하지 않은 말로 — 항목은 집마다 다르다 */
  { cost: 150_000, reason: (n) => `${n} 훼손 — 부분 교체 필요`, memo: '퇴실 점검 때 발견' },
  { cost: 80_000, reason: (n) => `${n} 긁힘·찍힘 — 보수 필요`, memo: '가구 이동 흔적' },
  { cost: 45_000, reason: (n) => `${n} 얼룩 — 전문 클리닝 필요`, memo: '생활 오염' },
  { cost: 120_000, reason: (n) => `${n} 파손 — 복구 필요`, memo: '퇴실 사진에서 확인' },
];

/**
 * 개발용 임의 차감 내역 — 그 세입자의 실제 항목·사진으로 파손 핀을 만든다.
 * 항목 이름·방·사진이 그 집 것이라 정산 화면(방별 묶음·근거 사진)이 자연스럽게 채워진다.
 */
export function makeSamplePins(tenant: Tenant): DamagePin[] {
  return tenant.items
    .filter((i) => i.photos.length > 0)
    .slice(0, SAMPLES.length)
    .map((item, idx) => {
      const sample = SAMPLES[idx];
      const photo = item.photos[item.photos.length - 1];
      return {
        no: idx + 1,
        itemId: item.id,
        x: photo.pin?.x ?? 50,
        y: photo.pin?.y ?? 50,
        h: photo.pin?.h,
        room: photo.room ?? item.room,
        beforePhoto: item.photos[0].ref,
        afterPhoto: photo.ref,
        memo: sample.memo,
        reason: sample.reason(item.name),
        verdict: 'damaged',
        cost: sample.cost,
      };
    });
}
