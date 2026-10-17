import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';
import { Pressable } from './Pressable';

/**
 * Figma `Component 3` 의 Design 축과 같다.
 * brand = BG_Brand · gray = Gray · lineGray = Line_Gray
 * dashed = Line_Gray 의 점선 변형("+ 항목추가" 처럼 새로 만드는 동작)
 * ghost  = 배경 없는 텍스트 버튼 (헤더 보조 동작)
 */
export type ButtonDesign = 'brand' | 'gray' | 'lineGray' | 'dashed' | 'ghost';
/** Figma Size = X Large 52 / Large 48 / Medium 44 / Small 38 */
export type ButtonSize = 'xl' | 'lg' | 'md' | 'sm';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  design?: ButtonDesign;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  children?: ReactNode;
}

export function Button({
  design = 'brand',
  size = 'xl',
  fullWidth = false,
  loading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const cls = [styles.button, styles[size], styles[design], fullWidth && styles.fullWidth, className]
    .filter(Boolean)
    .join(' ');

  return (
    <Pressable
      feedback="button"
      type={type}
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <span className={styles.spinner} role="status" aria-label="처리 중">
          <i />
          <i />
          <i />
        </span>
      ) : (
        children
      )}
    </Pressable>
  );
}
