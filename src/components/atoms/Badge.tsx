import type { ReactNode } from 'react';
import styles from './Badge.module.css';

/** Figma `상태 뱃지`(1602:3012) Type=Info / Warning / Error / Success + 중립(`2103:3702` 상태 작성 중) */
export type BadgeTone = 'info' | 'warn' | 'success' | 'error' | 'neutral';

interface BadgeProps {
  tone?: BadgeTone;
  children?: ReactNode;
}

/** 상태 알약. 틴트 배경 + 글자용 시맨틱 색(전부 5:1 이상). */
export function Badge({ tone = 'info', children }: BadgeProps) {
  return <span className={`${styles.badge} ${styles[tone]}`}>{children}</span>;
}
