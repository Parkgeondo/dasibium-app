import type { ElementType, ReactNode } from 'react';
import type { TypographyVariant } from '../../styles/tokens';
import styles from './Text.module.css';

export type TextColor =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'inverse'
  | 'disable'
  | 'brand'
  | 'success'
  | 'warning'
  | 'error'
  | 'info';

interface TextProps {
  /** Figma 텍스트 스타일 이름 */
  variant?: TypographyVariant;
  color?: TextColor;
  as?: ElementType;
  className?: string;
  children?: ReactNode;
}

/**
 * 모든 텍스트는 이걸 통한다. 폰트 크기/색을 컴포넌트에서 직접 쓰지 말 것 —
 * Figma 스타일과 1:1 로 맞춰 두는 게 대조할 때 유일한 기준이 된다.
 */
export function Text({
  variant = 'B2_R',
  color = 'primary',
  as: Tag = 'span',
  className,
  children,
}: TextProps) {
  const cls = [styles.text, styles[variant], styles[color], className].filter(Boolean).join(' ');
  return <Tag className={cls}>{children}</Tag>;
}
