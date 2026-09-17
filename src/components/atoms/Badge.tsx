import type { ReactNode } from 'react';
import styles from './Badge.module.css';

export type BadgeTone = 'info' | 'warn' | 'success' | 'error' | 'gray' | 'brand';

interface BadgeProps {
  tone?: BadgeTone;
  children?: ReactNode;
}

/** 알약 배지. 강조가 꼭 필요한 자리에만 — 기본은 StatusDot 을 쓴다. */
export function Badge({ tone = 'gray', children }: BadgeProps) {
  return <span className={`${styles.badge} ${styles[tone]}`}>{children}</span>;
}

const dotClass: Record<BadgeTone, string> = {
  info: styles.dotInfo,
  warn: styles.dotWarn,
  success: styles.dotSuccess,
  error: styles.dotError,
  gray: styles.dotGray,
  brand: styles.dotBrand,
};

/**
 * 상태 표시의 기본형 — 6px 점 + 12px 회색 텍스트.
 * 색은 점에만 넣는다(08 최종 확인·LH 표준 설명 화면에서 확정된 패턴).
 */
export function StatusDot({ tone = 'gray', children }: BadgeProps) {
  return <span className={`${styles.statusDot} ${dotClass[tone]}`}>{children}</span>;
}
