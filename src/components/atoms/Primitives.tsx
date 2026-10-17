import type { ReactNode } from 'react';
import { Icon } from './Icon';
import styles from './Primitives.module.css';
import { Pressable } from './Pressable';

/** 얇은 구분선. 섹션 사이의 8px 회색 바는 thick 을 쓴다. */
export function Divider({ thick = false }: { thick?: boolean }) {
  return <hr className={`${styles.divider} ${thick ? styles.dividerThick : ''}`} />;
}

/** 라벨 ↔ 값 한 줄. 계약 기본 정보·입주 기록 요약처럼 반복되는 형태. */
export function InfoRow({
  label,
  children,
  secondary = false,
}: {
  label: ReactNode;
  children: ReactNode;
  /** 라벨을 Secondary 색으로 (입주 기록 요약 쪽) */
  secondary?: boolean;
}) {
  return (
    <div className={`${styles.infoRow} ${secondary ? styles.infoRowSecondary : ''}`}>
      <span>{label}</span>
      <span>{children}</span>
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  return (
    <span className={styles.avatar} aria-hidden="true">
      {name.slice(0, 1)}
    </span>
  );
}

/** 진행 막대 — 마법사 단계, 점유율 등 */
export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className={styles.progress}
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Thumbnail({
  src,
  size = 40,
  alt = '',
}: {
  src: string;
  size?: number;
  alt?: string;
}) {
  return (
    <img className={styles.thumbnail} src={src} width={size} height={size} alt={alt} loading="lazy" />
  );
}

/** 3D 도면 위 핀. x/y 는 부모 기준 백분율. */
export function PinMarker({
  no,
  x,
  y,
  dim = false,
  selected = false,
  onClick,
}: {
  no: number | string;
  x: number;
  y: number;
  dim?: boolean;
  selected?: boolean;
  onClick?: () => void;
}) {
  const cls = [styles.pinMarker, dim && styles.pinDim, selected && styles.pinSelected]
    .filter(Boolean)
    .join(' ');
  const style = { left: `${x}%`, top: `${y}%` };
  if (!onClick)
    return (
      <span className={cls} style={style}>
        {no}
      </span>
    );
  return (
    <Pressable
      feedback="icon"
      className={cls}
      style={style}
      onClick={onClick}
      aria-label={`핀 ${no}`}
      aria-pressed={selected}
    >
      {no}
    </Pressable>
  );
}

/** 목업용 iOS 상태바. 실제 정보가 아니라 스크린리더엔 숨긴다. */
export function StatusBar({ dark = false, solid = false }: { dark?: boolean; solid?: boolean }) {
  return (
    <div
      className={`${styles.statusBar} ${dark ? styles.statusBarDark : ''} ${solid ? styles.statusBarSolid : ''}`}
      aria-hidden="true"
    >
      <span>9:41</span>
      <span className={styles.statusIcons}>
        <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor">
          <rect x="0" y="7" width="3" height="4" rx="1" />
          <rect x="4.5" y="5" width="3" height="6" rx="1" />
          <rect x="9" y="2.5" width="3" height="8.5" rx="1" />
          <rect x="13.5" y="0" width="3" height="11" rx="1" />
        </svg>
        <svg width="25" height="12" viewBox="0 0 25 12" fill="none" stroke="currentColor">
          <rect x="0.7" y="0.7" width="20" height="10.6" rx="2.6" opacity="0.4" />
          <rect x="2.2" y="2.2" width="16" height="7.6" rx="1.4" fill="currentColor" stroke="none" />
          <path d="M22.5 4v4a2 2 0 0 0 0-4Z" fill="currentColor" opacity="0.4" stroke="none" />
        </svg>
      </span>
    </div>
  );
}

export function Toast({ children, tone = 'success' }: { children: ReactNode; tone?: 'success' | 'error' }) {
  return (
    <div
      className={styles.toast}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      data-motion="toast"
    >
      {tone === 'error' ? (
        /* 경고 — 빨간 원 안 느낌표 */
        <span className={`${styles.toastCheck} ${styles.toastError}`} aria-hidden="true">
          {/* 글자 '!' 는 글꼴 기준선 때문에 원 안에서 위아래로 치우친다 — 막대+점을 직접 그려 정중앙에 */}
          <svg width="12" height="12" viewBox="0 0 12 12">
            <rect x="5" y="1.6" width="2" height="5.4" rx="1" fill="currentColor" />
            <circle cx="6" cy="9.3" r="1.1" fill="currentColor" />
          </svg>
        </span>
      ) : (
        <span className={styles.toastCheck} aria-hidden="true">
          <Icon name="check" size={12} />
        </span>
      )}
      <span className={styles.toastText}>{children}</span>
    </div>
  );
}

/** 동의 항목 — 22px 체크박스 + 14 Regular. 행 전체가 44 이상의 탭 영역이다. */
export function Checkbox({
  checked,
  onChange,
  children,
  invalid = false,
  describedBy,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  /** 필수인데 안 체크한 채로 다음을 눌렀을 때 — 상자 테두리가 오류색이 된다 */
  invalid?: boolean;
  /** 오류 문구 id (aria-describedby) */
  describedBy?: string;
}) {
  return (
    <Pressable
      feedback="dim"
      role="checkbox"
      aria-checked={checked}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? describedBy : undefined}
      className={styles.checkRow}
      onClick={() => onChange(!checked)}
    >
      <span
        className={[styles.checkBox, checked && styles.checkBoxOn, invalid && !checked && styles.checkBoxInvalid]
          .filter(Boolean)
          .join(' ')}
        aria-hidden="true"
      >
        <Icon name="check" size={14} />
      </span>
      <span>{children}</span>
    </Pressable>
  );
}
