import type { ReactNode } from 'react';
import { AssetIcon, type AssetIconName } from '../atoms/AssetIcon';
import { Button } from '../atoms/Button';
import styles from './EmptyState.module.css';

interface EmptyStateProps {
  /** 한 줄 제목 — "아직 등록한 세입자가 없어요" */
  title: ReactNode;
  /** 무엇을 하면 되는지 — "세입자를 추가하면 입주 기록을 시작할 수 있어요" */
  description?: ReactNode;
  icon?: AssetIconName;
  /** 다음 행동 버튼 */
  actionLabel?: string;
  onAction?: () => void;
  /** 카드 안처럼 여백을 줄여야 할 때 */
  compact?: boolean;
}

/**
 * 내용이 없을 때 빈 화면 대신 보여주는 안내.
 * 제목 + 설명 + 다음 행동 하나. 사진 0장·대화 0건·기록 0건 같은 자리에 쓴다.
 */
export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  compact = false,
}: EmptyStateProps) {
  return (
    <div className={`${styles.empty} ${compact ? styles.compact : ''}`} role="status">
      {icon && (
        <span className={styles.icon} aria-hidden="true">
          <AssetIcon name={icon} size={32} />
        </span>
      )}
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {actionLabel && onAction && (
        <Button design="lineGray" size="md" onClick={onAction} className={styles.action}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
