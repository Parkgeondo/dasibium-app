import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';

export type ButtonDesign =
  | 'brand'
  | 'lineGray'
  | 'dashed'
  | 'lineBrand'
  | 'tint'
  | 'ghost'
  | 'dark';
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
  const cls = [
    styles.button,
    styles[size],
    styles[design],
    fullWidth && styles.fullWidth,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={cls} disabled={disabled || loading} {...rest}>
      {loading ? (
        <span className={styles.spinner} aria-label="처리 중">
          <i />
          <i />
          <i />
        </span>
      ) : (
        children
      )}
    </button>
  );
}
