import { create } from 'zustand';

/** success — 해낸 일을 알림(초록 체크) · error — 막혔거나 잘못됐음을 알림(빨간 느낌표) */
export type ToastTone = 'success' | 'error';

interface ToastState {
  message: string | null;
  tone: ToastTone;
  show: (message: string, ms?: number) => void;
  /** 오류·막힘 — 되돌렸거나 진행할 수 없을 때 */
  error: (message: string, ms?: number) => void;
  hide: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** 짧은 안내 문구. 화면 전환 없이 결과만 알릴 때 쓴다. */
export const useToast = create<ToastState>((set) => ({
  message: null,
  tone: 'success',
  show: (message, ms = 2000) => {
    clearTimeout(timer);
    set({ message, tone: 'success' });
    timer = setTimeout(() => set({ message: null }), ms);
  },
  error: (message, ms = 2400) => {
    clearTimeout(timer);
    set({ message, tone: 'error' });
    timer = setTimeout(() => set({ message: null }), ms);
  },
  hide: () => {
    clearTimeout(timer);
    set({ message: null });
  },
}));
