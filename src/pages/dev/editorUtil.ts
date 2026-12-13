import type { Bezier } from '../../motion/clip';

/* 모션 에디터의 두 화면이 같이 쓰는 값 */

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export const EASES: { label: string; value: Bezier }[] = [
  { label: '일정하게', value: [0, 0, 1, 1] },
  { label: '부드럽게', value: [0.3333, 0, 0.6667, 1] },
  { label: '감속', value: [0.3333, 1, 0.6667, 1] },
  { label: '가속', value: [0.3333, 0, 0.6667, 0] },
  { label: 'iOS 시트', value: [0.32, 0.72, 0, 1] },
  { label: '살짝 넘침', value: [0.34, 1.56, 0.64, 1] },
];
