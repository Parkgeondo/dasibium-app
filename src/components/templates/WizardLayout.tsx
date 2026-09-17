import type { ReactNode } from 'react';
import { Icon, type IconName } from '../atoms/Icon';
import styles from './WizardLayout.module.css';

/** 세입자 추가 마법사의 진행 막대 */
export function WizardBar({ step, total }: { step: number; total: number }) {
  return (
    <div className={styles.bar}>
      <i style={{ width: `${Math.round((step / total) * 100)}%` }} />
    </div>
  );
}

/** 제목 + 필드를 35px 간격으로 묶는 블록 */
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
      <span className={styles.choiceIcon}>
        <Icon name={icon} size={20} />
      </span>
      <span className={styles.choiceBody}>
        <b>{title}</b>
        <span>{description}</span>
      </span>
    </button>
  );
}
