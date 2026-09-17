import { create } from 'zustand';

export type RoomMethod = 'draw' | 'photo';

/** 세입자 추가 마법사(3단계) 동안만 사는 입력값 */
export interface TenantDraft {
  name: string;
  phone: string;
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
  building: '빈스웰리스빌 2차',
  unit: '',
  rent: '',
  deposit: '',
  endDate: '',
  method: 'draw',
};

interface TenantDraftState {
  draft: TenantDraft;
  update: (patch: Partial<TenantDraft>) => void;
  reset: () => void;
}

export const useTenantDraft = create<TenantDraftState>((set) => ({
  draft: empty,
  update: (patch) => set((s) => ({ draft: { ...s.draft, ...patch } })),
  reset: () => set({ draft: empty }),
}));
