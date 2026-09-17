import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Chip.module.css';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  /** 선택 색을 브랜드로 (카테고리 고르기 등). 기본은 네이비 채움. */
  brand?: boolean;
  /** Figma `Selection Chip` — h44 · radius 22 · 브랜드 틴트 */
  selection?: boolean;
  small?: boolean;
  /** 칩 오른쪽 숫자 (예: 전체 9) */
  count?: number;
  children?: ReactNode;
}

/** Figma `Tab Button` / `Selection Chip` */
export function Chip({
  selected = false,
  brand = false,
  selection = false,
  small = false,
  count,
  className,
  children,
  ...rest
}: ChipProps) {
  const cls = [
    styles.chip,
    selection && styles.selection,
    selected &&
      (selection ? styles.selectionOn : brand ? styles.brandSelected : styles.selected),
    small && styles.small,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" className={cls} aria-pressed={selected} {...rest}>
      {children}
      {count != null && <span className={styles.count}>{count}</span>}
    </button>
  );
}
