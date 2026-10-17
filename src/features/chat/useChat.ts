import { create } from 'zustand';
import { moveInDoorObjection, moveInDoorReply, objections } from '../../data/mock';
import { useAppStore } from '../../store/appStore';
import type { AssetKey, PhotoRef, RoomName } from '../../types/domain';

export interface ChatMessage {
  /** 임차인이 보낸 메시지인지 */
  fromTenant: boolean;
  who: string;
  text: string;
  time: string;
  /** 목업 사진 키이거나, 임차인이 방금 찍어 보낸 사진(capturedPhotos 키) */
  attachment?: PhotoRef;
  room?: RoomName;
  /** 이의 대화에서 어느 파손 핀에 대한 말인지 — 이의 상세의 행마다 이 메시지 앞부분을 보여 준다 */
  pinNo?: number;
  /** 상태 확인 화면에서 항목에 건 이의(ObjectionPin 번호) — 이의 목록의 그 행이 이 대화로 이어진다 */
  objectionNo?: number;
  /** 앱에서 방금 보낸 메시지만 가진다 (처음 깔린 목업 대화엔 없다) — UT 도구가 "보냈다"를 알아보는 표식 */
  sentAt?: number;
  /** 입주 기록 공유 — 달라진 항목들. 대화방에 항목 버튼으로 뜨고, 누르면 그 항목으로 간다 */
  share?: SharedChange[];
  /** 퇴거 정산 결과 공유 — 대화방에 정산 카드로 뜨고, 누르면 정산 화면으로 간다 */
  settle?: SharedSettle;
}

/** 보낼 때의 정산 금액 — 카드에 적히는 숫자. 화면은 누른 시점의 최신 값으로 다시 계산한다 */
export interface SharedSettle {
  deposit: number;
  deduction: number;
  returned: number;
  /** 차감 건수 */
  count: number;
}

export interface SharedChange {
  id: string;
  name: string;
  kind: 'added' | 'updated' | 'removed';
  /** "사진 2장 추가" 같은 한 줄 설명 */
  detail: string;
  /** 이 공유로 새로 들어온 사진 — 메시지 버튼으로 들어가면 여기에 표시한다 */
  photoRefs?: string[];
  /** 원상 복구 기준 문구가 바뀌었는지 */
  standardChanged?: boolean;
}

/**
 * 이의 스레드는 세입자마다 따로다. 임대인·임차인이 같은 스레드를 본다.
 * t1(최노은) — 파손 판정 반박, t2(박민식) — 빠진 전등을 넣어 달라는 요청.
 */
const initialThreads: Record<string, ChatMessage[]> = {
  t1: [
    /* 파손 판정 3건에 각각 건 반박 — 이의 상세의 세 행이 이 말들의 앞부분을 보여 준다 */
    {
      fromTenant: true,
      who: '최노은 (임차인)',
      text: '거실 벽지가 누렇게 된 건 남향 창으로 들어온 햇빛 때문이에요. 저는 집 안에서 담배를 피운 적이 없습니다.',
      time: '오전 10:05',
      pinNo: 1,
    },
    {
      fromTenant: true,
      who: '최노은 (임차인)',
      text: '거실 바닥 눌림은 입주 때부터 있던 소파 자리예요. 입주 사진에도 같은 자리에 자국이 보입니다.',
      time: '오전 10:08',
      pinNo: 2,
    },
    {
      fromTenant: true,
      who: '최노은 (임차인)',
      text: `${objections.t1.reason} 사진 1번 참고 부탁드립니다.`,
      time: '오전 10:12',
      attachment: objections.t1.photo as AssetKey,
      room: objections.t1.room,
      pinNo: objections.t1.pinNo,
    },
    {
      fromTenant: false,
      who: '나 (임대인)',
      text: objections.t1.reply,
      time: '오전 11:04',
    },
  ],
  t2: [
    {
      fromTenant: true,
      who: '박민식 (임차인)',
      text: '안녕하세요, 입주 기록을 확인했는데 거실 전등이 항목에 없더라고요.',
      time: '오후 2:31',
    },
    {
      fromTenant: true,
      who: '박민식 (임차인)',
      text: `${objections.t2.reason} 사진 보내드립니다.`,
      time: '오후 2:33',
      attachment: objections.t2.photo as AssetKey,
      room: objections.t2.room,
    },
    {
      fromTenant: false,
      who: '나 (임대인)',
      text: '확인했습니다. 사진 잘 받았어요.',
      time: '오후 3:05',
    },
    {
      fromTenant: true,
      who: '박민식 (임차인)',
      text: '전등도 기록에 넣어 주실 수 있을까요? 지금 상태 그대로 남겨 두고 싶어요.',
      time: '오후 3:12',
    },
  ],
};

/** 입주 확인 흐름에서 손잡이 이의를 걸고 임대인이 답한 대화 (UT 임차인 3·4번 과제의 시작점) */
const moveInDoorThread: ChatMessage[] = [
  {
    fromTenant: true,
    who: '최노은 (임차인)',
    text: moveInDoorObjection.reason,
    time: '오전 10:05',
    attachment: moveInDoorObjection.afterPhoto,
    room: moveInDoorObjection.room,
    objectionNo: moveInDoorObjection.no,
  },
  { fromTenant: false, who: '나 (임대인)', text: moveInDoorReply, time: '오전 11:04' },
];

/** 답변대로 손잡이 기준을 고쳐 다시 공유한 메시지 — 임대인 공유 시트가 보내는 것과 같은 모양 (UT 임차인 3번 과제) */
const moveInDoorReshare: ChatMessage = {
  fromTenant: false,
  who: '나 (임대인)',
  text: '입주 기록을 다시 공유했어요. 달라진 1개 항목을 확인해 주세요.',
  time: '오전 11:06',
  share: [
    {
      id: moveInDoorObjection.itemId,
      name: '방문 손잡이·문',
      kind: 'updated',
      detail: '원상 복구 기준 수정',
      photoRefs: [],
      standardChanged: true,
    },
  ],
};

/**
 * 임대인 답변 전 상태(UT 임차인 1·2번 과제)면 t1 의 마지막 임대인 답변을 뺀다.
 * 입주 확인 흐름이면 t1 은 퇴거 이의 대신 — 답변 전이면 빈 대화, 답변 뒤면 손잡이 이의 대화,
 * 다시 공유까지 했으면 그 뒤에 공유 카드.
 */
const seedThreads = (): Record<string, ChatMessage[]> => {
  const { landlordReplied, moveInFlow, landlordReshared } = useAppStore.getState();
  if (moveInFlow) {
    const t1 = !landlordReplied ? [] : landlordReshared ? [...moveInDoorThread, moveInDoorReshare] : moveInDoorThread;
    return { ...initialThreads, t1 };
  }
  return landlordReplied ? initialThreads : { ...initialThreads, t1: initialThreads.t1.slice(0, -1) };
};

export type ChatViewer = 'landlord' | 'tenant';

/**
 * 역할마다 그 대화에서 몇 번째 메시지까지 봤는지.
 * t1 — 임대인이 답변을 보냈고 임차인은 아직 못 봤다(임차인 홈 알림·탭 점·대화방 구분선의 출발점).
 * t2 — 박민식이 마지막으로 보낸 "전등도 넣어 주세요"를 임대인이 아직 못 봤다.
 */
const initialRead: Record<string, Record<ChatViewer, number>> = {
  t1: { landlord: 4, tenant: 3 },
  t2: { landlord: 3, tenant: 4 },
};

/* 입주 확인 흐름도 같은 모양 — 임차인은 마지막 임대인 답변(다시 공유했으면 그 카드까지)을 아직 못 봤다 */
const seedRead = (): Record<string, Record<ChatViewer, number>> => {
  const { moveInFlow, landlordReplied, landlordReshared } = useAppStore.getState();
  if (!moveInFlow) return initialRead;
  const n = seedThreads().t1.length;
  const unseen = landlordReplied && landlordReshared ? 2 : 1;
  return { ...initialRead, t1: { landlord: n, tenant: Math.max(0, n - unseen) } };
};

interface ChatState {
  /** 세입자 id → 메시지 */
  threads: Record<string, ChatMessage[]>;
  readUpTo: Record<string, Record<ChatViewer, number>>;
  send: (tenantId: string, message: ChatMessage) => void;
  /** 대화방을 열어 둔 동안 — 지금까지 온 메시지를 다 본 것으로 */
  markRead: (tenantId: string, viewer: ChatViewer) => void;
  reset: () => void;
}

export const useChat = create<ChatState>((set) => ({
  threads: seedThreads(),
  readUpTo: seedRead(),
  send: (tenantId, message) =>
    set((s) => {
      const next = [...(s.threads[tenantId] ?? []), { ...message, sentAt: Date.now() }];
      /* 내가 보낸 메시지는 내게 새 소식이 아니다 — 보낸 쪽은 끝까지 읽은 것으로 */
      const sender: ChatViewer = message.fromTenant ? 'tenant' : 'landlord';
      const read = s.readUpTo[tenantId] ?? { landlord: 0, tenant: 0 };
      return {
        threads: { ...s.threads, [tenantId]: next },
        readUpTo: { ...s.readUpTo, [tenantId]: { ...read, [sender]: next.length } },
      };
    }),
  markRead: (tenantId, viewer) =>
    set((s) => {
      const len = s.threads[tenantId]?.length ?? 0;
      const read = s.readUpTo[tenantId] ?? { landlord: 0, tenant: 0 };
      if (read[viewer] === len) return s;
      return { readUpTo: { ...s.readUpTo, [tenantId]: { ...read, [viewer]: len } } };
    }),
  reset: () => set({ threads: seedThreads(), readUpTo: seedRead() }),
}));

/** 그 대화에서 이 역할이 아직 안 본 메시지 수 */
export const unreadOf = (s: ChatState, tenantId: string, viewer: ChatViewer) =>
  Math.max(0, (s.threads[tenantId]?.length ?? 0) - (s.readUpTo[tenantId]?.[viewer] ?? 0));

/** 임대인 — 어느 세입자 대화든 안 본 게 하나라도 있는지 */
export const landlordHasUnread = (s: ChatState) =>
  Object.keys(s.threads).some((id) => unreadOf(s, id, 'landlord') > 0);

/** 그 세입자의 대화. 아직 한 줄도 없으면 빈 배열 */
export const threadOf = (s: ChatState, tenantId: string) => s.threads[tenantId] ?? [];

/** '오후 12:12' 같은 한국식 표기 */
export function nowKo(): string {
  const d = new Date();
  const h = d.getHours();
  const am = h < 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${am ? '오전' : '오후'} ${h12}:${String(d.getMinutes()).padStart(2, '0')}`;
}
