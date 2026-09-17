import { create } from 'zustand';

interface ToastState {
  message: string | null;
  show: (message: string, ms?: number) => void;
  hide: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** 짧은 안내 문구. 화면 전환 없이 결과만 알릴 때 쓴다. */
export const useToast = create<ToastState>((set) => ({
  message: null,
  show: (message, ms = 2000) => {
    clearTimeout(timer);
    set({ message });
    timer = setTimeout(() => set({ message: null }), ms);
  },
  hide: () => {
    clearTimeout(timer);
    set({ message: null });
  },
}));
