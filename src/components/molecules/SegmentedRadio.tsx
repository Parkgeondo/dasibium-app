import styles from './SegmentedRadio.module.css';
import { Pressable } from '../atoms/Pressable';

export type SegmentTone = 'brand' | 'warning' | 'success';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** 고른 뒤 어떤 색으로 보일지 */
  tone?: SegmentTone;
}

const toneClass: Record<SegmentTone, string> = {
  brand: styles.toneBrand,
  warning: styles.toneWarning,
  success: styles.toneSuccess,
};

/** Figma `889:2298` — 두 칸 중 하나를 고르는 선택기 (이의 여부 등) */
export function SegmentedRadio<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SegmentOption<T>[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.wrap} role="radiogroup">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <Pressable
            feedback="chip"
            key={o.value}
            role="radio"
            aria-checked={on}
            className={`${styles.option} ${toneClass[o.tone ?? 'brand']} ${on ? styles.on : ''}`}
            onClick={() => onChange(o.value)}
          >
            <span className={styles.mark} />
            {o.label}
          </Pressable>
        );
      })}
    </div>
  );
}
