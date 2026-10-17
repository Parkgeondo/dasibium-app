import styles from './UnreadDot.module.css';

/**
 * 아직 안 본 새 소식이 있다는 빨간 점 — 국내 앱의 "N" 배지에서 글자만 뺀 모양.
 * 홈 알림 줄·하단 탭 "대화"에 같은 점을 써서 "빨간 점 = 아직 안 봄"으로 한 번에 읽히게 한다.
 */
export function UnreadDot({ className = '' }: { className?: string }) {
  return <span className={`${styles.dot} ${className}`} role="status" aria-label="새 소식" />;
}
