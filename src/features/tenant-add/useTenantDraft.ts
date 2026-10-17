import { create } from 'zustand';

/** 방 구조 만드는 방법 — 조립(템플릿·모듈) 또는 도면 사진 */
export type RoomMethod = 'assemble' | 'photo';

/** 세입자 추가 마법사(3단계) 동안만 사는 입력값 */
export interface TenantDraft {
  name: string;
  phone: string;
  /** 세입자 본인을 포함해 이 집에 사는 사람 수 (4 = 4명 이상) */
  occupants: number;
  building: string;
  unit: string;
  /** 만원 단위 */
  rent: string;
  deposit: string;
  endDate: string;
  method: RoomMethod;
}

const empty: TenantDraft = {
  name: '',
  phone: '',
  occupants: 1,
  building: '숭의동 2차',
  unit: '',
  rent: '',
  deposit: '',
  endDate: '',
  method: 'assemble',
};

interface TenantDraftState {
  draft: TenantDraft;
  update: (patch: Partial<TenantDraft>) => void;
  reset: () => void;
}

/* ?demo=1 — 화면 캡처·개발용으로 입력이 채워진 상태에서 시작 */
const initial = (): TenantDraft =>
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === '1'
    ? { ...empty, name: '정민수', phone: '010-2345-6789', occupants: 2, unit: '302호', rent: '65', deposit: '1000', endDate: '2027-09-30' }
    : empty;

export const useTenantDraft = create<TenantDraftState>((set) => ({
  draft: initial(),
  update: (patch) => set((s) => ({ draft: { ...s.draft, ...patch } })),
  reset: () => set({ draft: empty }),
}));
