import { useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../atoms/Icon';
import styles from './WizardLayout.module.css';
import { Pressable } from '../atoms/Pressable';

/* 단계마다 화면이 새로 그려져 막대도 새로 생긴다 — 마지막으로 보인 폭을 기억해 두고 거기서부터 차오르게
   (앞으로 가면 늘고, 뒤로 가면 준다) */
let lastPct = 0;

/** 세입자 추가 마법사의 진행 막대 + "1 / 3 단계" 안내 */
export function WizardBar({ step, total }: { step: number; total: number }) {
  const pct = Math.round((step / total) * 100);
  /* 끝까지 갔던 막대는 새 마법사에서 0부터 */
  const [shown, setShown] = useState(lastPct >= 100 ? 0 : lastPct);
  useEffect(() => {
    /* 이전 폭이 한 번 그려진 다음 프레임에 목표 폭으로 — 그래야 CSS width 전환이 돈다 */
    const raf = requestAnimationFrame(() => setShown(pct));
    lastPct = pct;
    return () => cancelAnimationFrame(raf);
  }, [pct]);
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
        <i style={{ width: `${shown}%` }} />
      </div>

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
    <Pressable
      feedback="card"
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
    </Pressable>
  );
}
