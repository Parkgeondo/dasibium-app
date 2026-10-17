import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { StatusBar } from '../../components/atoms/Primitives';
import { NavBar } from '../../components/molecules/NavBar';
import { SpotMarker } from '../../components/molecules/SpotMarker';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { FALLBACK_PHOTO } from '../../data/assets';
import { useAppStore } from '../../store/appStore';
import styles from './PhotoMark.module.css';

const MAX = 50;

/** Figma `1332:3685` 03 강조 메모 입력 — 마지막으로 찍은 표시에 메모를 남긴다 */
export default function PhotoMemo() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const draft = useAppStore((s) => s.draft);
  const startDraft = useAppStore((s) => s.startDraft);
  const addDraftMark = useAppStore((s) => s.addDraftMark);
  const setLastMarkMemo = useAppStore((s) => s.setLastMarkMemo);

  const lastMark = draft?.marks[draft.marks.length - 1];
  const [memo, setMemo] = useState(lastMark?.memo ?? '');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!draft) {
      startDraft(FALLBACK_PHOTO);
      return;
    }
    if (draft.marks.length === 0) addDraftMark(56, 38);
  }, [draft, startDraft, addDraftMark]);

  useEffect(() => {
    const t = setTimeout(() => ref.current?.focus(), 260);
    return () => clearTimeout(t);
  }, []);

  const src = draft?.src ?? FALLBACK_PHOTO;

  return (
    <ScreenLayout background="dark" scroll={false} statusBar={false}>
      <div className={styles.dim}>
        <img src={src} alt="" />
      </div>

      <StatusBar dark />
      <NavBar title="강조 메모하기" onPhoto />

      <div className={styles.photo}>
        <img src={src} alt="" />
        {lastMark && <SpotMarker no={lastMark.no} x={lastMark.x} y={lastMark.y} />}
      </div>

      <div className={styles.memoWrap}>
        <div className={styles.memoBox}>
          <textarea
            ref={ref}
            maxLength={MAX}
            placeholder="어떤 상태인지 적어주세요"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
          <div className={styles.counter}>
            {memo.length}/{MAX}
          </div>
        </div>
        <Button
          fullWidth
          onClick={() => {
            setLastMarkMemo(memo);
            navigate(`/landlord/records/${itemId}/category`);
          }}
        >
          저장하고 다음으로
        </Button>
        <div className={styles.homeBar} aria-hidden="true" />
      </div>
    </ScreenLayout>
  );
}
