import { useRef, useState } from 'react';
import type { Bezier } from '../../motion/clip';
import { clamp, EASES } from './editorUtil';
import styles from './MotionEditor.module.css';

/* 모션 에디터의 두 화면(카메라 · 화면 요소)이 같이 쓰는 조각 */

/* ── 숫자 칸 ─────────────────────────────────────────────────────────── */

export function Num({
  label,
  unit,
  step,
  value,
  hint,
  disabled,
  onChange,
}: {
  label: string;
  unit: string;
  step: number;
  value: number;
  hint?: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const shown = Math.round(value * 1000) / 1000;
  const [text, setText] = useState(String(shown));
  /* 바깥에서 값이 바뀌면 칸도 맞춘다 — 치는 중에는 건드리지 않는다("1." 을 "1" 로 되돌리지 않게) */
  const [focused, setFocused] = useState(false);
  const [prev, setPrev] = useState(shown);
  if (prev !== shown) {
    setPrev(shown);
    if (!focused) setText(String(shown));
  }
  return (
    <label className={styles.field} title={hint}>
      <span>{label}</span>
      <span className={styles.num}>
        <input
          type="number"
          step={step}
          value={text}
          disabled={disabled}
          onChange={(e) => {
            setText(e.target.value);
            const v = Number(e.target.value);
            if (e.target.value !== '' && Number.isFinite(v)) onChange(v);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setText(String(shown));
          }}
        />
        <i>{unit}</i>
      </span>
    </label>
  );
}

/* ── 속도 곡선 (cubic-bezier) ────────────────────────────────────────── */

const EB = { size: 168, pad: 28 };

export function EaseBox({ value, onChange }: { value: Bezier; onChange: (v: Bezier, record: boolean) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef<{ which: 0 | 1; moved: boolean } | null>(null);
  const inner = EB.size - EB.pad * 2;
  const px = (x: number) => EB.pad + x * inner;
  /* 위아래로 살짝 넘치는 곡선(-0.5~1.5)까지 보이게 세로는 절반 크기로 그린다 */
  const py = (y: number) => EB.pad + (1 - (y + 0.5) / 2) * inner;
  const [x1, y1, x2, y2] = value;

  const at = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = clamp((e.clientX - r.left - EB.pad) / inner, 0, 1);
    const y = clamp((1 - (e.clientY - r.top - EB.pad) / inner) * 2 - 0.5, -0.5, 1.5);
    return [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as const;
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = at(e);
    onChange(d.which === 0 ? [x, y, x2, y2] : [x1, y1, x, y], !d.moved);
    d.moved = true;
  };

  return (
    <div className={styles.ease}>
      <svg
        ref={ref}
        width={EB.size}
        height={EB.size}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      >
        <rect x={px(0)} y={py(1)} width={inner} height={py(0) - py(1)} className={styles.easeBg} />
        <line x1={px(0)} y1={py(0)} x2={px(1)} y2={py(1)} className={styles.easeDiag} />
        <line x1={px(0)} y1={py(0)} x2={px(x1)} y2={py(y1)} className={styles.easeArm} />
        <line x1={px(1)} y1={py(1)} x2={px(x2)} y2={py(y2)} className={styles.easeArm} />
        <path d={`M${px(0)},${py(0)} C${px(x1)},${py(y1)} ${px(x2)},${py(y2)} ${px(1)},${py(1)}`} className={styles.easeCurve} />
        {([0, 1] as const).map((w) => (
          <circle
            key={w}
            cx={px(w === 0 ? x1 : x2)}
            cy={py(w === 0 ? y1 : y2)}
            r={7}
            className={styles.easeHandle}
            onPointerDown={(e) => {
              drag.current = { which: w, moved: false };
              (e.target as Element).setPointerCapture(e.pointerId);
            }}
          />
        ))}
      </svg>
      <div className={styles.easePresets}>
        {EASES.map((p) => (
          <button
            key={p.label}
            type="button"
            className={p.value.every((n, i) => Math.abs(n - value[i]) < 0.005) ? styles.on : ''}
            onClick={() => onChange(p.value, true)}
          >
            {p.label}
          </button>
        ))}
        <code>
          {value.map((n) => Math.round(n * 100) / 100).join(', ')}
        </code>
      </div>
    </div>
  );
}
