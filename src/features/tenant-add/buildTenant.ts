import {
  TODAY,
  contract as baseContract,
  defaultRecordItems,
  newConfirm,
} from '../../data/mock';
import type { DrawnRoom, Tenant } from '../../types/domain';
import type { TenantDraft } from './useTenantDraft';

/** '2028-06-20' → '2028.06.20' */
const dot = (iso: string) => iso.replaceAll('-', '.');

/**
 * 세입자 추가 마법사 입력값을 실제 세입자 레코드로 만든다 (기록·핀은 비어 있는 상태로 시작).
 * 목록의 D-day·계약 한 줄은 저장하지 않고 계약에서 계산한다 (`data/derive.ts`).
 */
export function buildTenant(draft: TenantDraft, room: DrawnRoom | null, buildingId: string): Tenant {
  const rent = Number(draft.rent) || 0;
  const deposit = Number(draft.deposit) || 0;
  const endDate = draft.endDate ? dot(draft.endDate) : '';
  const unit = draft.unit.trim() || '호실 미입력';

  return {
    id: `t${Date.now()}`,
    buildingId,
    occupants: draft.occupants,
    name: draft.name.trim() || '이름 미입력',
    unit,
    contract: {
      tenantName: draft.name.trim() || '이름 미입력',
      landlordName: baseContract.landlordName,
      unit: `${draft.building} ${unit}`,
      address: baseContract.address,
      startDate: TODAY,
      endDate,
      deposit: deposit * 10_000,
      monthlyRent: rent * 10_000,
      payDay: '매월 1일',
      moveInRecordedAt: '',
      moveOutShotAt: '',
    },
    /* 입주 상태 기록은 LH 기준이 채워진 기본 항목으로 시작한다 */
    items: defaultRecordItems(),
    pins: [],
    objections: [],
    /* 새로 만든 세입자는 늘 "확인 요청 보내기" 부터 (Figma `2088:3663`) */
    confirm: newConfirm(),
    room,
    share: null,
  };
}
