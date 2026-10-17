import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Chip.module.css';
import { Pressable } from './Pressable';

/**
 * filter = Figma `Tab Button` — 목록을 거르는 단일 선택 탭. 선택 = 브랜드 채움 + 흰 글자
 * select = Figma `Selection Chip` — 값을 고르는 선택지. 선택 = 브랜드 틴트 + 브랜드 테두리
 * (결정 4: 네이비 채움 폐기, 두 종류로 통일)
 */
export type ChipKind = 'filter' | 'select';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: ChipKind;
  selected?: boolean;
  /** 칩 오른쪽 숫자 (예: 전체 9) */
  count?: number;
  /** @deprecated kind="select" 를 쓸 것 */
  selection?: boolean;
  /** @deprecated kind="select" 를 쓸 것 */
  brand?: boolean;
  /** @deprecated 높이는 항상 44 (결정 9) */
  small?: boolean;
  children?: ReactNode;
}

export function Chip({
  kind,
  selected = false,
  count,
  selection,
  brand,
  small: _small,
  className,
  children,
  ...rest
}: ChipProps) {
  const resolved: ChipKind = kind ?? (selection || brand ? 'select' : 'filter');
  const cls = [
    styles.chip,
    resolved === 'select' && styles.select,
    selected && (resolved === 'select' ? styles.selectOn : styles.filterOn),
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Pressable feedback="chip" className={cls} aria-pressed={selected} {...rest}>
      {children}
      {count != null && <span className={styles.count}>{count}</span>}
    </Pressable>
  );
}
