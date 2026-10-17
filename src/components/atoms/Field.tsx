import type { InputHTMLAttributes, ReactNode, Ref, TextareaHTMLAttributes } from 'react';
import { useId } from 'react';
import styles from './Field.module.css';

interface FieldProps {
  label?: ReactNode;
  required?: boolean;
  help?: ReactNode;
  /** 있으면 도움말 대신 빨간 안내가 뜨고, 입력칸에 aria-describedby 로 연결된다 */
  error?: ReactNode;
  /** @deprecated 입력칸은 한 가지 크기다 (결정 3). 남아 있어도 무시된다 */
  variant?: 'section' | 'form';
  /**
   * id 는 label 과 연결할 입력칸 id, describedBy 는 오류/도움말 id.
   * <Input id={id} aria-describedby={describedBy} aria-invalid={!!error} />
   */
  children: (id: string, describedBy?: string) => ReactNode;
}

/** 라벨 + 입력 + 도움말/오류를 묶는 껍데기 — Figma `Input`(946:209) Large 48 */
export function Field({ label, required, help, error, children }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-error` : help ? `${id}-help` : undefined;
  return (
    <div className={styles.field}>
      {label && (
        <label className={styles.label} htmlFor={id}>
          {label}
          {required && (
            <span className={styles.required} aria-label="필수">
              *
            </span>
          )}
        </label>
      )}
      {children(id, describedBy)}
      {error ? (
        <span id={`${id}-error`} className={styles.error} role="alert" data-motion="reveal">
          {error}
        </span>
      ) : (
        help && (
          <span id={`${id}-help`} className={styles.help}>
            {help}
          </span>
        )
      )}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** React 19 — ref 는 일반 prop 으로 내려가 <input> 에 그대로 붙는다 */
  ref?: Ref<HTMLInputElement>;
  invalid?: boolean;
  /** 오른쪽에 붙는 단위 (예: 원 · 만원) */
  affix?: string;
}

export function Input({ invalid, affix, className, ...rest }: InputProps) {
  const input = (
    <input
      className={[styles.input, invalid && styles.invalid, className].filter(Boolean).join(' ')}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
  if (!affix) return input;
  return (
    <span className={styles.affixWrap}>
      {input}
      <span className={styles.affix} aria-hidden="true">
        {affix}
      </span>
    </span>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** React 19 — ref 는 일반 prop 으로 내려가 <textarea> 에 그대로 붙는다 */
  ref?: Ref<HTMLTextAreaElement>;
  invalid?: boolean;
}

export function Textarea({ invalid, className, ...rest }: TextareaProps) {
  return (
    <textarea
      className={[styles.textarea, invalid && styles.invalid, className].filter(Boolean).join(' ')}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
}

/**
 * 입력칸에 붙지 않는 오류 한 줄 — 고르기(핀·체크)처럼 Field 가 아닌 곳에서 빠진 걸 알릴 때.
 * 모양은 Field 의 오류 문구와 같다. 버튼을 막는 대신 누른 뒤에 띄운다.
 */
export function InlineError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} className={styles.error} role="alert" data-motion="reveal">
      {children}
    </span>
  );
}

/** 수정할 수 없는 값 (계약 정보처럼 이미 정해진 것) */
export function ReadonlyField({ children }: { children: ReactNode }) {
  return <div className={styles.readonly}>{children}</div>;
}
