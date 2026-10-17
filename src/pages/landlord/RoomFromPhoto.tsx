import { useEffect, useState } from 'react';
import { Icon } from '../../components/atoms/Icon';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { WizardBar } from '../../components/templates/WizardLayout';
import { imageOf } from '../../data/assets';
import drawStyles from '../../features/room-draw/RoomDrawer.module.css';
import { useAppStore } from '../../store/appStore';
import styles from './RoomFromPhoto.module.css';

/** 분석 단계 — 하나씩 체크되며 넘어간다. 실제 인식이 아니라 목업이라 시간만 흘려보낸다 */
const STEPS = ['벽과 외곽선 찾기', '방 나누기', '방문·현관 위치 찾기', '평면으로 정리하기'];
const STEP_MS = 700;

/**
 * "도면 사진으로 만들기" 경로의 분석 화면.
 * 찍은 도면 사진을 분석하는 척(단계별 체크 + 스캔 줄)을 보여 준 뒤, 3D 로 바로 가지 않고
 * 찾아 낸 구조를 위에서 본 평면(조립 편집)으로 넘긴다 — 틀린 곳을 먼저 고치게.
 */
export default function RoomFromPhoto({ onAnalyzed, onRetake }: { onAnalyzed: () => void; onRetake: () => void }) {
  const photo = useAppStore((s) => s.capturedPhotos.draft) ?? imageOf.floorPlanShot;
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (done >= STEPS.length) {
      const id = window.setTimeout(onAnalyzed, 350);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => setDone((n) => n + 1), STEP_MS);
    return () => window.clearTimeout(id);
  }, [done, onAnalyzed]);

  return (
    <ScreenLayout scroll={false} header={<NavBar title="도면으로 구조 만들기" onBack={onRetake} />}>
      <div className={drawStyles.wrap}>
        <WizardBar step={1} total={4} />
        <div className={drawStyles.guide}>
          <b>도면을 분석하고 있어요</b>
          <span>잠시만요, 사진에서 벽과 방을 찾고 있어요.</span>
        </div>

        <div className={drawStyles.stage}>
          <div className={styles.scan}>
            <img src={photo} alt="찍은 도면 사진" />
            <span className={styles.scanLine} aria-hidden />
            <ol className={styles.steps} aria-live="polite">
              {STEPS.map((label, i) => (
                <li key={label} className={i < done ? styles.stepDone : i === done ? styles.stepNow : ''}>
                  <span className={styles.stepMark}>{i < done && <Icon name="check" size={12} />}</span>
                  {label}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </ScreenLayout>
  );
}
