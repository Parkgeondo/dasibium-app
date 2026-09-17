import type { ReactNode } from 'react';
import { Icon, type IconName } from '../atoms/Icon';
import styles from './WizardLayout.module.css';

/** 세입자 추가 마법사의 진행 막대 + "1 / 3 단계" 안내 */
export function WizardBar({ step, total }: { step: number; total: number }) {
  const pct = Math.round((step / total) * 100);
  return (
    <div className={styles.barWrap}>
      <div
        className={styles.bar}
        role="progressbar"
        aria-label="진행 단계"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuetext={`${total}단계 중 ${step}단계`}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
      <span className={styles.stepLabel} aria-hidden="true">
        {step} / {total} 단계
      </span>
    </div>
  );
}

/** 제목 + 필드를 묶는 블록 */
export function WizardBlock({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.titleBlock}>
      <h2 className={styles.title}>{title}</h2>
      <div className={styles.fields}>{children}</div>
    </div>
  );
}

export function FieldPair({ children }: { children: ReactNode }) {
  return <div className={styles.two}>{children}</div>;
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <div className={styles.chipRow}>{children}</div>;
}

interface ChoiceCardProps {
  icon: IconName;
  title: ReactNode;
  description: ReactNode;
  selected?: boolean;
  onClick?: () => void;
}

export function ChoiceCard({ icon, title, description, selected, onClick }: ChoiceCardProps) {
  return (
    <button
      type="button"
      className={`${styles.choice} ${selected ? styles.choiceOn : ''}`}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span className={styles.choiceIcon} aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <span className={styles.choiceBody}>
        <b>{title}</b>
        <span>{description}</span>
      </span>
    </button>
  );
}
