import styles from './Stepper.module.css';

export type StepState = 'done' | 'current' | 'wait';

export interface StepItem {
  title: string;
  caption?: string;
  state: StepState;
}

/**
 * 처리 진행 이력. Figma `900:2915`.
 * 완료 = 브랜드 채움 + 실선 / 진행 중 = 브랜드 링 + 점선 / 대기 = 회색 링 + 점선.
 */
export function Stepper({ steps }: { steps: StepItem[] }) {
  return (
    <div className={styles.stepper}>
      {steps.map((s, i) => (
        <div key={s.title} className={`${styles.step} ${styles[s.state]}`}>
          <span className={styles.indicator}>
            <span className={styles.dot} />
            {i < steps.length - 1 && <span className={styles.line} />}
          </span>
          <span className={styles.content}>
            <b>{s.title}</b>
            {s.caption && <span>{s.caption}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
