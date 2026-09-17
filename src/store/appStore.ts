import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { snapshotItems } from '../data/derive';
import {
  TODAY,
  buildings as baseBuildings,
  lhStandardFor,
  newConfirm,
  objection as baseObjection,
  tenants as baseTenants,
} from '../data/mock';
import type {
  Building,
  ConfirmStage,
  Contract,
  DamagePin,
  Objection,
  ObjectionPin,
  RecordItem,
  Role,
  Tenant,
  Verdict,
} from '../types/domain';

/** 카메라로 찍은 사진 — 키는 촬영 맥락(예: 'exit:wall:2'), 값은 dataURL */
type CapturedPhotos = Record<string, string>;

/** 사진 한 장에 찍은 강조 표시 */
export interface PhotoMark {
  no: number;
  /** 사진 기준 % */
  x: number;
  y: number;
  memo: string;
}

/**
 * 촬영 → 강조 표시 → 메모 → 카테고리 → 위치 지정으로 이어지는 동안
 * 들고 다니는 임시 사진. 마지막 단계에서 항목에 붙고 비워진다.
 */
export interface PhotoDraft {
  src: string;
  marks: PhotoMark[];
  category: string | null;
  /** 도면 위 위치 (카드 기준 %) + 벽 높이 대비 높이 (바닥은 0) */
  pin: { x: number; y: number; h?: number } | null;
}

/**
 * 판정/이의 시트에서 적던 내용 — 자세히 보기에 다녀와도 안 날아가게 들고 있는다.
 * 임대인 퇴거 판정과 임차인 이의가 같은 모양이라 한 타입을 같이 쓴다.
 */
export interface ExitSheetState {
  /** 임대인 퇴거 판정인지 임차인 이의인지 — 항목 id 가 같아서 이걸로 가른다 */
  screen: 'exit' | 'objection';
  itemId: string;
  step: 'reason' | 'place';
  mode: 'new' | 'edit';
  /** 고치는 중인 기존 판정의 핀 번호 — 이게 빠지면 돌아왔을 때 사진이 사라진다 */
  editing: number | null;
  target: number | null;
  place: { x: number; y: number } | null;
  reason: string;
  cost: number;
}

interface AppState {
  role: Role;
  buildings: Building[];
  /** 세입자 전원. 계약·기록·핀·방 구조는 전부 이 안에 세입자별로 들어 있다 */
  tenants: Tenant[];
  /** 지금 보고 있는 세입자 — 상세 아래 화면들(기록·정산·대화·임차인 앱)은 전부 이 사람 기준 */
  currentTenantId: string;
  objection: Objection;
  capturedPhotos: CapturedPhotos;
  /** 촬영 파이프라인에서 만들어지는 임시 사진 */
  draft: PhotoDraft | null;
  /** 사진 참조 → 그 사진에 찍어 둔 동그라미. 자세히 보기에서 그대로 보여 준다 */
  photoMarks: Record<string, PhotoMark[]>;
  /**
   * 퇴거 판정 시트를 열어 둔 채 자세히 보기로 빠져나갈 때 들고 있는 값.
   * 화면이 다시 열리면 적던 내용 그대로 시트를 되살린다.
   */
  exitSheet: ExitSheetState | null;
  /** 서명 이미지 dataURL */
  signature: string | null;
  /** 임차인 앱 인증 통과 여부 */
  tenantAuthorized: boolean;
  /** 지운 건물·세입자 id — 목업이라 새로 깔려도 다시 살아나지 않게 기억해 둔다 */
  removedIds: string[];

  setRole: (role: Role) => void;
  addBuilding: (building: Building) => void;
  /** 건물과 그 건물에 속한 세입자까지 함께 지운다 */
  removeBuilding: (id: string) => void;
  selectTenant: (id: string) => void;
  addTenant: (tenant: Tenant) => void;
  removeTenant: (id: string) => void;
  setVerdict: (pinNo: number, verdict: Verdict, cost: number, reason: string) => void;
  /**
   * 임차인 확인 요청 단계를 옮긴다 (Figma `2088:3663` → `900:3115` → `2082:3431`).
   * 링크를 보내면 'sent', 임차인이 최종 확인을 마치면 'done'.
   * UT 때 단계별로 실험할 수 있게 되돌리는 것도 허용한다.
   */
  setConfirmStage: (tenantId: string, stage: ConfirmStage) => void;
  /** 현재 세입자의 입주 기록을 임차인에게 공유한다 — 오늘 날짜와 지금 항목 모습을 남긴다 */
  shareRecord: () => void;
  /** 퇴실 사진을 찍어 파손 핀을 새로 만든다. 붙은 핀 번호를 돌려준다. */
  addPin: (pin: Omit<DamagePin, 'no'>) => number;
  /** 핀 한 개를 고친다 — 판정·사유·복구 가격·퇴실 사진·도면 위 자리 */
  updatePin: (pinNo: number, patch: Partial<Omit<DamagePin, 'no'>>) => void;
  /** 파손 기록 한 건을 지운다 */
  removePin: (pinNo: number) => void;
  /** 임차인 이의를 새로 건다. 붙은 번호를 돌려준다 */
  addObjection: (objection: Omit<ObjectionPin, 'no'>) => number;
  updateObjection: (no: number, patch: Partial<Omit<ObjectionPin, 'no'>>) => void;
  removeObjection: (no: number) => void;
  addPhoto: (key: string, dataUrl: string) => void;
  setPhotoMarks: (ref: string, marks: PhotoMark[]) => void;
  setExitSheet: (state: ExitSheetState | null) => void;
  removePhoto: (key: string) => void;
  addItem: (item: RecordItem) => void;
  /** 원상 복구 기준 문구를 고쳐 쓴다. 빈 문자열이면 "아직 안 정함" */
  setItemStandard: (itemId: string, standard: string) => void;
  startDraft: (src: string) => void;
  updateDraft: (patch: Partial<PhotoDraft>) => void;
  addDraftMark: (x: number, y: number) => void;
  setLastMarkMemo: (memo: string) => void;
  setMarkMemo: (no: number, memo: string) => void;
  removeDraftMark: (no: number) => void;
  /** 임시 사진을 카테고리에 맞는 항목에 붙이고(없으면 새 항목) draft 를 비운다. 붙은 항목 id 를 돌려준다. */
  commitDraft: () => string;
  setSignature: (dataUrl: string | null) => void;
  setTenantAuthorized: (ok: boolean) => void;
  reset: () => void;
}

const initial = {
  role: 'landlord' as Role,
  buildings: baseBuildings,
  tenants: baseTenants,
  currentTenantId: baseTenants[0].id,
  objection: baseObjection,
  capturedPhotos: {} as CapturedPhotos,
  photoMarks: {} as Record<string, PhotoMark[]>,
  exitSheet: null as ExitSheetState | null,
  draft: null as PhotoDraft | null,
  signature: null,
  tenantAuthorized: false,
  removedIds: [] as string[],
};

const mockTenantIds = new Set(baseTenants.map((t) => t.id));
const mockBuildingIds = new Set(baseBuildings.map((b) => b.id));

/** 세입자를 전부 지웠을 때 화면이 깨지지 않게 받쳐 주는 빈 세입자 */
const BLANK_TENANT: Tenant = {
  id: '',
  buildingId: '',
  name: '',
  unit: '',
  contract: {
    tenantName: '',
    landlordName: '',
    unit: '',
    address: '',
    startDate: '',
    endDate: '',
    deposit: 0,
    monthlyRent: 0,
    payDay: '',
    moveInRecordedAt: '',
    moveOutShotAt: '',
  },
  items: [],
  pins: [],
  objections: [],
  confirm: newConfirm(),
  room: null,
  share: null,
};

/** 현재 세입자. id 가 어긋나도 화면이 비지 않게 첫 세입자로 받친다 */
export const activeTenant = (s: Pick<AppState, 'tenants' | 'currentTenantId'>): Tenant =>
  s.tenants.find((t) => t.id === s.currentTenantId) ?? s.tenants[0] ?? BLANK_TENANT;

export const tenantById = (s: Pick<AppState, 'tenants'>, id: string | undefined) =>
  s.tenants.find((t) => t.id === id);

/** 현재 세입자만 고쳐서 tenants 배열을 새로 만든다 */
/** 예전에는 "아직 안 정함"을 이 문장으로 저장했다 — 이제는 빈 문자열이 그 뜻이다 */
const LEGACY_UNSET_STANDARD = '원상 복구 기준을 아직 정하지 않았어요.';

const patchCurrent = (s: AppState, patch: (t: Tenant) => Partial<Tenant>) => ({
  tenants: s.tenants.map((t) => (t.id === s.currentTenantId ? { ...t, ...patch(t) } : t)),
});

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial,

      setRole: (role) => set({ role }),

      addBuilding: (building) => set((s) => ({ buildings: [...s.buildings, building] })),

      removeBuilding: (id) =>
        set((s) => {
          const tenants = s.tenants.filter((t) => t.buildingId !== id);
          const gone = s.tenants.filter((t) => t.buildingId === id).map((t) => t.id);
          return {
            buildings: s.buildings.filter((b) => b.id !== id),
            tenants,
            currentTenantId: tenants.some((t) => t.id === s.currentTenantId)
              ? s.currentTenantId
              : (tenants[0]?.id ?? ''),
            removedIds: [...s.removedIds, id, ...gone],
          };
        }),

      selectTenant: (id) => set({ currentTenantId: id }),

      addTenant: (tenant) =>
        set((s) => ({ tenants: [...s.tenants, tenant], currentTenantId: tenant.id })),

      removeTenant: (id) =>
        set((s) => {
          const tenants = s.tenants.filter((t) => t.id !== id);
          return {
            tenants,
            currentTenantId: s.currentTenantId === id ? (tenants[0]?.id ?? '') : s.currentTenantId,
            removedIds: [...s.removedIds, id],
          };
        }),

      setVerdict: (pinNo, verdict, cost, reason) =>
        set((s) =>
          patchCurrent(s, (t) => ({
            pins: t.pins.map((p) => (p.no === pinNo ? { ...p, verdict, cost, reason } : p)),
          })),
        ),

      setConfirmStage: (tenantId, stage) =>
        set((s) => ({
          tenants: s.tenants.map((t) =>
            t.id === tenantId
              ? {
                  ...t,
                  confirm: {
                    stage,
                    /* 보낸 날은 처음 보낸 날을 지킨다 — 되돌리면 같이 지운다 */
                    sentAt: stage === 'none' ? '' : t.confirm.sentAt || TODAY,
                    doneAt: stage === 'done' ? t.confirm.doneAt || TODAY : '',
                  },
                }
              : t,
          ),
        })),

      shareRecord: () =>
        set((s) =>
          patchCurrent(s, (t) => ({ share: { sharedAt: TODAY, items: snapshotItems(t.items) } })),
        ),

      addPin: (pin) => {
        const s = get();
        /* 번호는 지금 세입자의 핀 중 가장 큰 것 다음 — 지웠다 다시 찍어도 안 겹친다 */
        const no = activeTenant(s).pins.reduce((max, p) => Math.max(max, p.no), 0) + 1;
        set(patchCurrent(s, (t) => ({ pins: [...t.pins, { ...pin, no }] })));
        return no;
      },

      updatePin: (pinNo, patch) =>
        set((s) =>
          patchCurrent(s, (t) => ({
            pins: t.pins.map((p) => (p.no === pinNo ? { ...p, ...patch } : p)),
          })),
        ),

      removePin: (pinNo) =>
        set((s) => patchCurrent(s, (t) => ({ pins: t.pins.filter((p) => p.no !== pinNo) }))),

      addObjection: (objection) => {
        const s = get();
        const no = activeTenant(s).objections.reduce((max, o) => Math.max(max, o.no), 0) + 1;
        set(patchCurrent(s, (t) => ({ objections: [...t.objections, { ...objection, no }] })));
        return no;
      },

      updateObjection: (no, patch) =>
        set((s) =>
          patchCurrent(s, (t) => ({
            objections: t.objections.map((o) => (o.no === no ? { ...o, ...patch } : o)),
          })),
        ),

      removeObjection: (no) =>
        set((s) => patchCurrent(s, (t) => ({ objections: t.objections.filter((o) => o.no !== no) }))),

      addPhoto: (key, dataUrl) =>
        set((s) => ({ capturedPhotos: { ...s.capturedPhotos, [key]: dataUrl } })),

      setPhotoMarks: (ref, marks) =>
        set((s) => ({ photoMarks: { ...s.photoMarks, [ref]: marks } })),

      setExitSheet: (exitSheet) => set({ exitSheet }),

      removePhoto: (key) =>
        set((s) => {
          const next = { ...s.capturedPhotos };
          delete next[key];
          return { capturedPhotos: next };
        }),

      addItem: (item) => set((s) => patchCurrent(s, (t) => ({ items: [...t.items, item] }))),

      setItemStandard: (itemId, standard) =>
        set((s) =>
          patchCurrent(s, (t) => ({
            items: t.items.map((i) => (i.id === itemId ? { ...i, standard } : i)),
          })),
        ),

      startDraft: (src) => set({ draft: { src, marks: [], category: null, pin: null } }),

      updateDraft: (patch) => set((s) => (s.draft ? { draft: { ...s.draft, ...patch } } : {})),

      addDraftMark: (x, y) =>
        set((s) =>
          s.draft
            ? {
                draft: {
                  ...s.draft,
                  marks: [...s.draft.marks, { no: s.draft.marks.length + 1, x, y, memo: '' }],
                },
              }
            : {},
        ),

      setLastMarkMemo: (memo) =>
        set((s) => {
          if (!s.draft || s.draft.marks.length === 0) return {};
          const marks = s.draft.marks.slice();
          marks[marks.length - 1] = { ...marks[marks.length - 1], memo };
          return { draft: { ...s.draft, marks } };
        }),

      setMarkMemo: (no, memo) =>
        set((s) => {
          if (!s.draft) return {};
          const marks = s.draft.marks.map((m) => (m.no === no ? { ...m, memo } : m));
          return { draft: { ...s.draft, marks } };
        }),

      removeDraftMark: (no) =>
        set((s) => {
          if (!s.draft) return {};
          /* 번호는 항상 1,2,3... 순서를 유지한다 — 하나를 지우면 뒤엣것들이 당겨진다 */
          const marks = s.draft.marks
            .filter((m) => m.no !== no)
            .map((m, i) => ({ ...m, no: i + 1 }));
          return { draft: { ...s.draft, marks } };
        }),

      commitDraft: () => {
        const s = get();
        const draft = s.draft;
        const current = activeTenant(s);
        if (!draft) return current.items[0]?.id ?? 'wall';

        const key = `shot-${Date.now()}`;
        const existing = current.items.find((i) => i.name === draft.category);
        const target: RecordItem = existing ?? {
          id: `item-${Date.now()}`,
          room: '거실',
          name: draft.category ?? '기타',
          photos: [],
          /* LH 기준에 있는 항목이면 그 문구로 시작한다 — 없으면 직접 적어야 저장된다 */
          standard: lhStandardFor(draft.category ?? ''),
          shotAt: TODAY,
        };
        /* 기본 항목은 촬영일 없이 깔려 있다 — 첫 장을 붙이는 날이 그 항목의 촬영일이 된다 */
        const withPhoto = {
          ...target,
          photos: [...target.photos, { ref: key, pin: draft.pin }],
          shotAt: target.shotAt || TODAY,
        };
        const items = existing
          ? current.items.map((i) => (i.id === target.id ? withPhoto : i))
          : [...current.items, withPhoto];

        set({
          capturedPhotos: { ...s.capturedPhotos, [key]: draft.src },
          photoMarks: { ...s.photoMarks, [key]: draft.marks },
          ...patchCurrent(s, () => ({ items })),
          draft: null,
        });
        return target.id;
      },

      setSignature: (signature) => set({ signature }),

      setTenantAuthorized: (tenantAuthorized) => set({ tenantAuthorized }),

      reset: () => set(initial),
    }),
    {
      name: 'manyfast-app',
      version: 4,
      /**
       * 목업 데이터(`data/mock.ts`)에서 온 것은 저장하지 않는다.
       * 저장해 두면 mock.ts 를 고쳐도 예전 값이 계속 떠서 디자인 대조가 막힌다.
       * 사진도 용량이 커서 제외 — 새로고침하면 다시 찍는다.
       * 마법사로 직접 추가한 세입자만 남긴다.
       */
      partialize: (s) => ({
        role: s.role,
        signature: s.signature,
        tenantAuthorized: s.tenantAuthorized,
        removedIds: s.removedIds,
        tenants: s.tenants.filter((t) => !mockTenantIds.has(t.id)),
        buildings: s.buildings.filter((b) => !mockBuildingIds.has(b.id)),
      }),
      /* 저장돼 있던 "직접 추가한" 세입자·건물을 목업 뒤에 이어 붙이고, 지운 것은 도로 뺀다 */
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        const removed = new Set(p.removedIds ?? []);
        /* 구버전에 저장된 세입자에는 confirm 이 없다 — 요청 전 상태로 채워 준다.
           기준이 비어 있던(또는 안내 문구만 있던) 항목은 LH 기본 문구로 채운다.
           임대인이 직접 적어 둔 문구는 그대로 둔다. */
        const addedTenants = (p.tenants ?? [])
          .filter((t) => !mockTenantIds.has(t.id))
          .map((t) => ({
            ...t,
            confirm: t.confirm ?? newConfirm(),
            share: t.share ?? null,
            items: t.items.map((i) =>
              i.standard && i.standard !== LEGACY_UNSET_STANDARD
                ? i
                : { ...i, standard: lhStandardFor(i.name) },
            ),
          }));
        const addedBuildings = (p.buildings ?? []).filter((b) => !mockBuildingIds.has(b.id));
        const tenants = [...current.tenants, ...addedTenants].filter((t) => !removed.has(t.id));
        return {
          ...current,
          ...p,
          tenants,
          buildings: [...current.buildings, ...addedBuildings].filter((b) => !removed.has(b.id)),
          currentTenantId: tenants.some((t) => t.id === current.currentTenantId)
            ? current.currentTenantId
            : (tenants[0]?.id ?? ''),
        };
      },
      migrate: (persisted) => {
        const p = { ...(persisted as Record<string, unknown>) };
        delete p.drawnRoom;
        return p as unknown as AppState;
      },
    },
  ),
);

/* ── 파생값 ─────────────────────────────────────────────────────────── */

/** 파손으로 확정된 핀만 합산한 복구 가격 */
export const totalRestoreCost = (pins: DamagePin[]): number =>
  pins.filter((p) => p.verdict === 'damaged').reduce((sum, p) => sum + p.cost, 0);

/** 아직 판정하지 않은 핀 수 */
export const pendingPinCount = (pins: DamagePin[]): number =>
  pins.filter((p) => p.verdict === 'pending').length;

/** 보증금 반환액 */
export const depositReturn = (contract: Contract, pins: DamagePin[]): number =>
  contract.deposit - totalRestoreCost(pins);
