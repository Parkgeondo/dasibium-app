import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { useId } from 'react';
import styles from './Field.module.css';

interface FieldProps {
  label?: ReactNode;
  required?: boolean;
  help?: ReactNode;
  error?: ReactNode;
  /**
   * section = 항목 상세류 (라벨 16 SemiBold · 입력칸 44)
   * form = 건물/세입자 추가류 (라벨 14 Regular · 입력칸 48)
   */
  variant?: 'section' | 'form';
  children: (id: string) => ReactNode;
}

/** 라벨 + 입력 + 도움말/오류를 묶는 껍데기 */
export function Field({ label, required, help, error, variant = 'section', children }: FieldProps) {
  const id = useId();
  return (
    <div className={`${styles.field} ${variant === 'form' ? styles.form : ''}`}>
      {label && (
        <label className={styles.label} htmlFor={id}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}
      {children(id)}
      {error ? (
        <span className={styles.error}>{error}</span>
      ) : (
        help && <span className={styles.help}>{help}</span>
      )}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  /** 오른쪽에 붙는 단위 (예: 원) */
  affix?: string;
}

export function Input({ invalid, affix, className, ...rest }: InputProps) {
  const input = (
    <input
      className={[styles.input, invalid && styles.invalid, className].filter(Boolean).join(' ')}
      {...rest}
    />
  );
  if (!affix) return input;
  return (
    <span className={styles.affixWrap}>
      {input}
      <span className={styles.affix}>{affix}</span>
    </span>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({ invalid, className, ...rest }: TextareaProps) {
  return (
    <textarea
      className={[styles.textarea, invalid && styles.invalid, className].filter(Boolean).join(' ')}
      {...rest}
    />
  );
}

/** 수정할 수 없는 값 (계약 정보처럼 이미 정해진 것) */
export function ReadonlyField({ children }: { children: ReactNode }) {
  return <div className={styles.readonly}>{children}</div>;
}
