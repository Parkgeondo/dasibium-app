import { create } from 'zustand';
import { objection } from '../../data/mock';
import type { AssetKey, RoomName } from '../../types/domain';

export interface ChatMessage {
  /** 임차인이 보낸 메시지인지 */
  fromTenant: boolean;
  who: string;
  text: string;
  time: string;
  attachment?: AssetKey;
  room?: RoomName;
}

/** 이의 채팅 스레드. 임대인·임차인이 같은 스레드를 본다. */
const initialThread: ChatMessage[] = [
  {
    fromTenant: true,
    who: '박건도 (임차인)',
    text: `${objection.reason} 사진 1번 참고 부탁드립니다.`,
    time: '오전 10:12',
    attachment: 'w1',
    room: '거실',
  },
  {
    fromTenant: false,
    who: '나 (임대인)',
    text: objection.reply,
    time: '오전 11:04',
  },
];

interface ChatState {
  messages: ChatMessage[];
  send: (message: ChatMessage) => void;
  reset: () => void;
}

export const useChat = create<ChatState>((set) => ({
  messages: initialThread,
  send: (message) => set((s) => ({ messages: [...s.messages, message] })),
  reset: () => set({ messages: initialThread }),
}));

/** '오후 12:12' 같은 한국식 표기 */
export function nowKo(): string {
  const d = new Date();
  const h = d.getHours();
  const am = h < 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${am ? '오전' : '오후'} ${h12}:${String(d.getMinutes()).padStart(2, '0')}`;
}
