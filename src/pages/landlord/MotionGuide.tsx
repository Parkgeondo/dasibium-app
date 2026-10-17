import { useEffect, useState } from 'react';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { Pressable, type PressFeedback } from '../../components/atoms/Pressable';
import { ProgressBar } from '../../components/atoms/Primitives';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { Card, Section } from '../../components/molecules/Card';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useToast } from '../../hooks/useToast';
import { motionGroups } from '../../styles/motion';
import styles from './MotionGuide.module.css';

const PRESS_KINDS: { kind: PressFeedback; where: string }[] = [
  { kind: 'button', where: 'Button · FAB' },
  { kind: 'card', where: '카드 · 사진 칸' },
  { kind: 'chip', where: '칩 · 탭' },
  { kind: 'icon', where: '아이콘 버튼' },
  { kind: 'dim', where: '글자 링크 · 목록 줄' },
];

const SCREEN_KINDS = [
  { key: 'push', label: '앞으로' },
  { key: 'pop', label: '뒤로' },
  { key: 'fade', label: '탭 이동' },
] as const;

/** 1층 시간 토큰(ms) — "느리게 보기"가 이것만 늘린다 */
const DURATIONS = [80, 120, 180, 240, 320];
const SLOW_FACTOR = 5;

/**
 * 모션 가이드 — 앱의 움직임 설정값을 한 화면에서 보고, 눌러서 확인한다.
 * 값은 styles/motion.css 에서 실시간으로 읽는다. 그 파일을 고치고 저장하면 여기 숫자와 움직임이 바로 바뀐다.
 */
export default function MotionGuide() {
  const toast = useToast((s) => s.show);
  const [values, setValues] = useState<Record<string, string>>({});
  const [slow, setSlow] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [listRun, setListRun] = useState(0);
  const [screen, setScreen] = useState<{ kind: string; run: number }>({ kind: 'push', run: 0 });
  const [progress, setProgress] = useState(30);

  /* 느리게 보기 — 1층 시간 토큰만 늘린다. 2·3층은 alias 라 전부 따라 느려진다.
     그다음 motion.css 의 실제 값을 읽는다 (var() 는 브라우저가 풀어서 준다) */
  useEffect(() => {
    const root = document.documentElement;
    if (slow) {
      for (const ms of DURATIONS) root.style.setProperty(`--duration-${ms}`, `${ms * SLOW_FACTOR}ms`);
    }
    /* 스타일이 반영된 다음 프레임에 읽는다 */
    const frame = requestAnimationFrame(() => {
      const css = getComputedStyle(root);
      const next: Record<string, string> = {};
      for (const g of motionGroups) {
        for (const t of g.tokens) next[t.name] = css.getPropertyValue(t.name).trim();
      }
      setValues(next);
    });
    return () => {
      cancelAnimationFrame(frame);
      DURATIONS.forEach((ms) => root.style.removeProperty(`--duration-${ms}`));
    };
  }, [slow]);

  return (
    <ScreenLayout background="quaternary" header={<NavBar title="모션 가이드" />}>
      <Section>
        <Card padded>
          <p className={styles.lead}>
            설정값은 전부 <b>src/styles/motion.css</b> 한 파일에 있어요. 고치고 저장하면 아래 숫자와
            움직임이 바로 바뀝니다.
          </p>
          <div className={styles.row}>
            <Chip selected={slow} onClick={() => setSlow((v) => !v)}>
              느리게 보기 ×{SLOW_FACTOR}
            </Chip>
          </div>
        </Card>
      </Section>

      <Section title="눌러 보기">
        <Card padded>
          <h3 className={styles.demoTitle}>누름 — Pressable feedback</h3>
          <div className={styles.pressGrid}>
            {PRESS_KINDS.map((p) => (
              <Pressable key={p.kind} feedback={p.kind} className={styles.pressBox}>
                <b>{p.kind}</b>
                <span>{p.where}</span>
              </Pressable>
            ))}
          </div>

          <h3 className={styles.demoTitle}>화면 전환</h3>
          <div className={styles.row}>
            {SCREEN_KINDS.map((s) => (
              <Button
                key={s.key}
                design="lineGray"
                size="sm"
                onClick={() => setScreen((prev) => ({ kind: s.key, run: prev.run + 1 }))}
              >
                {s.label}
              </Button>
            ))}
          </div>
          <div className={styles.stage}>
            <div key={screen.run} className={styles.miniScreen} data-enter={screen.kind}>
              화면
            </div>
          </div>

          <h3 className={styles.demoTitle}>목록 차례 등장 — Stagger</h3>
          <div className={styles.row}>
            <Button design="lineGray" size="sm" onClick={() => setListRun((n) => n + 1)}>
              다시 보기
            </Button>
          </div>
          <div key={listRun} data-stagger="" className={styles.miniList}>
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className={styles.miniRow}>
                {n}번째 줄
              </div>
            ))}
          </div>

          <h3 className={styles.demoTitle}>바텀시트 · 토스트 · 진행 막대</h3>
          <div className={styles.row}>
            <Button design="lineGray" size="sm" onClick={() => setSheet(true)}>
              시트 열기
            </Button>
            <Button design="lineGray" size="sm" onClick={() => toast('토스트가 이렇게 내려와요')}>
              토스트
            </Button>
            <Button
              design="lineGray"
              size="sm"
              onClick={() => setProgress((v) => (v >= 90 ? 10 : v + 30))}
            >
              진행 +30
            </Button>
          </div>
          <div className={styles.progress}>
            <ProgressBar value={progress} />
          </div>
        </Card>
      </Section>

      {motionGroups.map((g) => (
        <Section key={g.title} title={g.title}>
          <Card padded>
            {g.note && <p className={styles.note}>{g.note}</p>}
            <dl className={styles.tokens}>
              {g.tokens.map((t) => (
                <div key={t.name} className={styles.token}>
                  <dt>
                    <code>{t.name}</code>
                    <span className={styles.value}>{values[t.name] ?? '…'}</span>
                  </dt>
                  <dd>
                    {t.desc}
                    {t.from && <span className={styles.from}> ← {t.from}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </Section>
      ))}

      <BottomSheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="바텀시트"
        footer={<Button onClick={() => setSheet(false)}>닫기</Button>}
      >
        <p className={styles.lead}>올라올 때는 --sheet-in, 내려갈 때는 --sheet-out 값을 씁니다.</p>
      </BottomSheet>
    </ScreenLayout>
  );
}
