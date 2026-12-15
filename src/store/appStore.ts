import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { recordChanges, snapshotItems } from '../data/derive';
import {
  TODAY,
  buildings as baseBuildings,
  lhStandardFor,
  moveInDoorObjection,
  moveInDoorStandard,
  newConfirm,
  objectionFor,
  objections as baseObjections,
  tenants as baseTenants,
  baseMarks,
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
  RoomName,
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
  place: { x: number; y: number; h?: number } | null;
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
  /** 임차인이 앱에서 보낸 항목 추가 요청 (세입자 id → 요청). 목업 이의보다 이게 우선한다 */
  requests: Record<string, Objection>;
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
  /** 임차인 앱 인증 통과 여부 */
  tenantAuthorized: boolean;
  /** 지운 건물·세입자 id — 목업이라 새로 깔려도 다시 살아나지 않게 기억해 둔다 */
  removedIds: string[];
  /**
   * 최노은(t1) 이의에 임대인이 이미 답했는지 — UT 임차인 1·2번 과제는 답변 전 상태로 시작해야 해서
   * UT 도구가 seedState 로 false 를 심는다. false 면 홈 알림 줄과 대화의 마지막 임대인 답변을 뺀다.
   */
  landlordReplied: boolean;
  /**
   * 최노은(t1)를 입주 확인 단계로 본다 — UT 임차인 과제가 seedState 로 true 를 심는다.
   * 퇴거 파손 판정(핀)과 그 이의 대화를 빼고 대화를 비운 채 시작한다.
   * landlordReplied 도 true 면 "손잡이 이의를 걸었고 임대인이 답했다"(2번 과제를 마친 뒤) 상태로 깐다.
   */
  moveInFlow: boolean;
  /**
   * 손잡이 이의 답변 뒤 임대인이 손잡이 기준을 고쳐 입주 기록을 다시 공유했는지 — UT 임차인 3·4번 과제가 true 를 심는다.
   * moveInFlow·landlordReplied 와 함께일 때만 뜻이 있다: 손잡이 기준이 바뀌고, 대화에 공유 카드가 붙는다.
   */
  landlordReshared: boolean;
  /**
   * 개발용 임의 차감 내역을 켠 세입자 → 켜기 전 원래 핀. 끄면 이걸로 되돌린다.
   * 저장하지 않는다(새로고침하면 꺼진 상태 = 목업 그대로).
   */
  devPinBackup: Record<string, DamagePin[]>;

  setRole: (role: Role) => void;
  addBuilding: (building: Building) => void;
  /** 건물과 그 건물에 속한 세입자까지 함께 지운다 */
  removeBuilding: (id: string) => void;
  selectTenant: (id: string) => void;
  /**
   * 임차인 화면은 기본으로 t1 의 입주 확인 단계(손잡이 이의 · 침실 1건)로 본다 (2026-10-09 요청).
   * 아직 입주 확인 흐름이 아니면 merge 와 같은 모양으로 바꾼다 — 대화 다시 깔기는 부르는 쪽(App)이 한다.
   * 바꿨으면 true.
   */
  enterTenantView: () => boolean;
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
  /** 현재 세입자에게 퇴거 정산을 보냈다고 남긴다 — sig 는 보낸 내용(`settleSig`), snapshot 은 보낸 당시 금액·근거 */
  markSettleSent: (at: string, sig: string, snapshot?: { deposit: number; charged: DamagePin[] }) => void;
  /** 임차인이 현재 정산 내역을 확인했다고 남긴다 */
  markSettleConfirmed: (at: string) => void;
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
  /** 입주 기록에서 사진·동영상을 뺀다 (사진 기록 화면의 선택 삭제). 표시·찍은 원본도 같이 지운다 */
  deleteRecordMedia: (refs: string[]) => void;
  addItem: (item: RecordItem) => void;
  /** 원상 복구 기준 문구를 고쳐 쓴다. 빈 문자열이면 "아직 안 정함" */
  setItemStandard: (itemId: string, standard: string) => void;
  /** 카테고리 선택지에 이 집만의 항목을 더한다 (다른 세입자에게는 안 보인다) */
  addCategory: (name: string) => void;
  /** 임차인이 "이 항목도 기록에 넣어 달라"고 보낸다 — 임대인 대화·이의 목록에 그대로 뜬다 */
  requestItem: (tenantId: string, request: { target: string; reason: string; photo: string; room: RoomName }) => void;
  startDraft: (src: string) => void;
  updateDraft: (patch: Partial<PhotoDraft>) => void;
  addDraftMark: (x: number, y: number) => void;
  setLastMarkMemo: (memo: string) => void;
  setMarkMemo: (no: number, memo: string) => void;
  removeDraftMark: (no: number) => void;
  /** 임시 사진을 카테고리에 맞는 항목에 붙이고(없으면 새 항목) draft 를 비운다. 붙은 항목 id 를 돌려준다. */
  commitDraft: () => string;
  setTenantAuthorized: (ok: boolean) => void;
  /** 개발용 — 핀을 임의 차감 내역으로 갈아 끼운다(null 이면 원래 핀으로 되돌린다) */
  setDevPins: (tenantId: string, pins: DamagePin[] | null) => void;
  reset: () => void;
}

const initial = {
  role: 'landlord' as Role,
  buildings: baseBuildings,
  tenants: baseTenants,
  currentTenantId: baseTenants[0].id,
  objection: baseObjections.t1,
  requests: {} as Record<string, Objection>,
  capturedPhotos: {} as CapturedPhotos,
  photoMarks: baseMarks as Record<string, PhotoMark[]>,
  exitSheet: null as ExitSheetState | null,
  draft: null as PhotoDraft | null,
  tenantAuthorized: false,
  removedIds: [] as string[],
  landlordReplied: true,
  moveInFlow: false,
  landlordReshared: false,
  devPinBackup: {} as Record<string, DamagePin[]>,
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

/** 그 세입자의 이의 — 임차인이 앱에서 보낸 요청이 있으면 그것을, 없으면 목업 이의를 쓴다 */
export const objectionOf = (s: Pick<AppState, 'requests'>, tenantId: string): Objection =>
  s.requests[tenantId] ?? objectionFor(tenantId);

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

      enterTenantView: () => {
        const s = get();
        const already = s.moveInFlow;
        set({
          currentTenantId: 't1',
          ...(already
            ? {}
            : {
                moveInFlow: true,
                tenants: s.tenants.map((t) =>
                  t.id === 't1'
                    ? { ...t, pins: [], objections: s.landlordReplied === false ? [] : [moveInDoorObjection] }
                    : t,
                ),
              }),
        });
        return !already;
      },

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

      markSettleSent: (at, sig, snapshot) =>
        set((s) =>
          patchCurrent(s, () => ({
            settleSent: { at, sig, ...snapshot },
            settleConfirmed: undefined,
          })),
        ),

      markSettleConfirmed: (at) => set((s) => patchCurrent(s, () => ({ settleConfirmed: at }))),

      shareRecord: () =>
        set((s) =>
          patchCurrent(s, (t) => ({
            share: {
              sharedAt: TODAY,
              items: snapshotItems(t.items),
              /* 이번 공유에서 처음 가는 항목 — 양쪽 화면의 N 표시가 다음 공유 전까지 이걸 쓴다 */
              addedIds: recordChanges(t.items, t.share?.items)
                .filter((c) => c.kind === 'added')
                .map((c) => c.id),
            },
            /* 보냈으니 임대인 쪽 "방금 추가" 는 끝 — 이제 임차인 쪽 "새로 공유됨" 이 이어받는다 */
            freshPhotos: [],
          })),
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

      deleteRecordMedia: (refs) =>
        set((s) => {
          const gone = new Set(refs);
          const marks = { ...s.photoMarks };
          const shots = { ...s.capturedPhotos };
          for (const r of refs) {
            delete marks[r];
            delete shots[r];
          }
          return {
            ...patchCurrent(s, (t) => ({
              items: t.items.map((i) => {
                const photos = i.photos.filter((p) => !gone.has(p.ref));
                const videos = i.videos?.filter((v) => !gone.has(v.ref));
                /* 다 지워지면 "사진찍고 작성하기" 카드로 돌아가게 찍은 날도 비운다 */
                const empty = !photos.length && !(videos?.length);
                return { ...i, photos, ...(videos ? { videos } : {}), ...(empty ? { shotAt: '' } : {}) };
              }),
            })),
            photoMarks: marks,
            capturedPhotos: shots,
          };
        }),

      addItem: (item) => set((s) => patchCurrent(s, (t) => ({ items: [...t.items, item] }))),

      setItemStandard: (itemId, standard) =>
        set((s) =>
          patchCurrent(s, (t) => ({
            items: t.items.map((i) => (i.id === itemId ? { ...i, standard } : i)),
          })),
        ),

      requestItem: (tenantId, { target, reason, photo, room }) =>
        set((s) => ({
          requests: {
            ...s.requests,
            [tenantId]: {
              target,
              kind: 'add',
              pinNo: 0,
              filedAt: TODAY,
              reason,
              summary: `기록에 없는 ${target}을(를) 추가해 달라는 요청`,
              reply: '',
              photo,
              room,
            },
          },
        })),

      addCategory: (name) =>
        set((s) =>
          patchCurrent(s, (t) => ({
            /* 이미 있는 이름이면 그대로 둔다 — 고르는 쪽에서 그 칩을 선택해 준다 */
            extraCategories: (t.extraCategories ?? []).includes(name)
              ? t.extraCategories
              : [...(t.extraCategories ?? []), name],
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
          /* 임대인이 실제로 찍어 넣은 사진만 "방금 추가" 로 표시된다 (목업 사진은 아님) */
          ...patchCurrent(s, (t) => ({ items, freshPhotos: [...(t.freshPhotos ?? []), key] })),
          draft: null,
        });
        return target.id;
      },

      setTenantAuthorized: (tenantAuthorized) => set({ tenantAuthorized }),

      setDevPins: (tenantId, pins) =>
        set((s) => {
          const { [tenantId]: original, ...rest } = s.devPinBackup;
          const target = s.tenants.find((t) => t.id === tenantId);
          if (!target) return s;
          if (pins) {
            return {
              tenants: s.tenants.map((t) => (t.id === tenantId ? { ...t, pins } : t)),
              /* 이미 켜져 있으면 처음 원본을 지킨다 */
              devPinBackup: { ...s.devPinBackup, [tenantId]: original ?? target.pins },
            };
          }
          if (!original) return s;
          return {
            tenants: s.tenants.map((t) => (t.id === tenantId ? { ...t, pins: original } : t)),
            devPinBackup: rest,
          };
        }),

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
        tenantAuthorized: s.tenantAuthorized,
        removedIds: s.removedIds,
        landlordReplied: s.landlordReplied,
        moveInFlow: s.moveInFlow,
        landlordReshared: s.landlordReshared,
        /* 개발용 임시 세입자(`tmp-`)도 저장하지 않는다 — 새로고침하면 사라진다 */
        tenants: s.tenants.filter((t) => !mockTenantIds.has(t.id) && !t.id.startsWith('tmp-')),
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
        /* 입주 확인 흐름이면 최노은의 퇴거 파손 핀을 빼고, 답변까지 받은 상태면 손잡이 이의를 깔아 둔다 */
        /* 답변 뒤 다시 공유까지 했으면 손잡이 기준도 고친 문구로 */
        const reshared = p.moveInFlow && p.landlordReplied !== false && p.landlordReshared;
        const base = p.moveInFlow
          ? current.tenants.map((t) =>
              t.id === 't1'
                ? {
                    ...t,
                    pins: [],
                    objections: p.landlordReplied === false ? [] : [moveInDoorObjection],
                    items: reshared
                      ? t.items.map((i) => (i.id === 'door' ? { ...i, standard: moveInDoorStandard } : i))
                      : t.items,
                  }
                : t,
            )
          : current.tenants;
        const tenants = [...base, ...addedTenants].filter((t) => !removed.has(t.id));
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

/** 보증금 반환액 (음수 방지) */
export const depositReturn = (contract: Contract, pins: DamagePin[]): number =>
  Math.max(0, contract.deposit - totalRestoreCost(pins));
