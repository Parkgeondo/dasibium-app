import type { ReactNode } from 'react';
import { Icon } from '../atoms/Icon';
import styles from './Card.module.css';

interface CardProps {
  /** plain 은 테두리·모서리 없음, elevated 는 그림자, navy 는 요약 카드 */
  variant?: 'default' | 'plain' | 'elevated' | 'navy';
  padded?: boolean;
  className?: string;
  children: ReactNode;
}

export function Card({ variant = 'default', padded = false, className, children }: CardProps) {
  const cls = [
    styles.card,
    variant === 'plain' && styles.plain,
    variant === 'elevated' && styles.elevated,
    variant === 'navy' && styles.navy,
    padded && styles.padded,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return <div className={cls}>{children}</div>;
}

export function Section({
  title,
  action,
  onAction,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  onAction?: () => void;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      {(title || action) && (
        <header className={styles.sectionHeader}>
          {title && <h2 className={styles.sectionTitle}>{title}</h2>}
          {action && (
            <button type="button" className={styles.sectionAction} onClick={onAction}>
              {action}
              <Icon name="chevron" size={14} />
            </button>
          )}
        </header>
      )}
      {children}
    </section>
  );
}

interface ListRowProps {
  leading?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  trailing?: ReactNode;
  /** 오른쪽 화살표를 붙일지 */
  chevron?: boolean;
  onClick?: () => void;
}

/** 카드 안의 한 행. 행 사이는 1px 구분선으로만 나눈다. */
export function ListRow({ leading, title, sub, trailing, chevron, onClick }: ListRowProps) {
  const content = (
    <>
      {leading}
      <span className={styles.rowBody}>
        <span className={styles.rowTitle}>{title}</span>
        {sub && <span className={styles.rowSub}>{sub}</span>}
      </span>
      <span className={styles.rowTrailing}>
        {trailing}
        {chevron && <Icon name="chevron" size={16} />}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={styles.row} onClick={onClick}>
        {content}
      </button>
    );
  }
  return <div className={styles.row}>{content}</div>;
}

export function KeyValue({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.kv}>
      <span className={styles.kvKey}>{label}</span>
      <span className={styles.kvValue}>{children}</span>
    </div>
  );
}

/** 가로 스크롤 칩 줄. 칩이 4개를 넘으면 스크롤된다(peek 패턴). */
export function ChipRow({ children }: { children: ReactNode }) {
  return <div className={styles.chipRow}>{children}</div>;
}
