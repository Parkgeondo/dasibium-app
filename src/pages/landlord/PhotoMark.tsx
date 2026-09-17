import type { MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { StatusBar } from '../../components/atoms/Primitives';
import { NavBar } from '../../components/molecules/NavBar';
import { SpotMarker } from '../../components/molecules/SpotMarker';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { imageOf } from '../../data/assets';
import { exitShotKey, objectionShotKey } from '../../data/photoKeys';
import { useAppStore } from '../../store/appStore';
import styles from './PhotoMark.module.css';

const MAX = 50;
/** 찍은 지점을 화면 가운데로 옮기며 이 배율만큼 확대한다 */
const ZOOM = 2.4;

/**
 * Figma `1332:3579` / `1332:3646` / `1332:3685`.
 * 방금 찍은 사진에서 기록해 둘 곳을 눌러 표시한다.
 * 동그라미를 찍으면 사진이 화면 전체로 커지면서 그 지점이 가운데로 오고,
 * 바로 아래 말풍선으로 메모를 적을 수 있다 (키보드는 textarea 포커스로 자동으로 뜬다).
 * 말풍선의 "삭제"를 누르면 그 표시를 지운다.
 */
export default function PhotoMark() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  /* 퇴거 파손 판정·임차인 이의에서 들어오면 항목에 붙이지 않고 그 시트로 돌아간다 */
  const next = search.get('next');
  const forExit = next === 'exit';
  const forObjection = next === 'objection';
  const draft = useAppStore((s) => s.draft);
  const setPhotoMarks = useAppStore((s) => s.setPhotoMarks);
  const startDraft = useAppStore((s) => s.startDraft);
  const addDraftMark = useAppStore((s) => s.addDraftMark);
  const setMarkMemo = useAppStore((s) => s.setMarkMemo);
  const removeDraftMark = useAppStore((s) => s.removeDraftMark);

  /* 카메라를 건너뛰고 바로 들어온 경우에도 화면이 비지 않게 한다 */
  useEffect(() => {
    if (!draft) startDraft(imageOf.wall);
  }, [draft, startDraft]);

  const marks = draft?.marks ?? [];
  const src = draft?.src ?? imageOf.wall;

  const [activeNo, setActiveNo] = useState<number | null>(null);
  const [memo, setMemo] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeMark = marks.find((m) => m.no === activeNo) ?? null;

  useEffect(() => {
    if (!activeMark) return;
    setMemo(activeMark.memo);
    /* 확대 트랜지션이 끝날 즈음 포커스해야 키보드가 화면을 밀 때 덜 덜컹거린다 */
    const t = setTimeout(() => textareaRef.current?.focus(), 260);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNo]);

  const closeComposer = () => {
    if (activeNo != null) setMarkMemo(activeNo, memo);
    setActiveNo(null);
  };

  const onDelete = () => {
    if (activeNo != null) removeDraftMark(activeNo);
    setActiveNo(null);
  };

  const onTap = (e: MouseEvent<HTMLDivElement>) => {
    /* 말풍선이 떠 있을 때 사진의 다른 곳을 누르면 새로 찍지 말고 그냥 닫는다(저장) */
    if (activeMark) {
      closeComposer();
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    const no = marks.length + 1;
    addDraftMark(x, y);
    setActiveNo(no);
  };

  return (
    <ScreenLayout background="dark" scroll={false} statusBar={false}>
      <div className={styles.dim}>
        <img src={src} alt="" />
      </div>

      <StatusBar dark />
      <NavBar
        title="강조할 부분 체크하기"
        onPhoto
        onBack={() => {
          if (forExit) navigate(`/landlord/exit/${itemId}/camera?next=exit`, { replace: true });
          else if (forObjection)
            navigate(`/tenant/items/${itemId}/camera?next=objection`, { replace: true });
          else navigate(`/landlord/records/${itemId}/camera`, { replace: true });
        }}
        action="완료"
        onAction={() => {
          if (activeNo != null) setMarkMemo(activeNo, memo);
          if (forObjection) {
            setPhotoMarks(
              objectionShotKey(itemId),
              activeNo != null ? marks.map((m) => (m.no === activeNo ? { ...m, memo } : m)) : marks,
            );
            navigate(`/tenant/items/${itemId}?shot=1`, { replace: true });
            return;
          }
          if (forExit) {
            /* setMarkMemo 는 다음 렌더에 반영되므로 마지막 메모는 직접 얹어 넘긴다 */
            setPhotoMarks(
              exitShotKey(itemId),
              activeNo != null ? marks.map((m) => (m.no === activeNo ? { ...m, memo } : m)) : marks,
            );
            navigate(`/landlord/exit/${itemId}?shot=1`, { replace: true });
            return;
          }
          navigate(`/landlord/records/${itemId}/category`, { replace: true });
        }}
      />

      <div className={`${styles.photo} ${activeMark ? styles.expanded : ''}`} onClick={onTap}>
        <div
          className={styles.zoomLayer}
          style={
            activeMark
              ? {
                  transformOrigin: `${activeMark.x}% ${activeMark.y}%`,
                  /* scale 은 찍은 지점 기준으로 제자리에서 커지고, 뒤이은 translate 가
                     그 지점을 다시 화면(= 지금은 전체 화면인 `.photo`) 가운데로 밀어 준다.
                     퍼센트 translate 는 이 레이어 자신의 크기 기준이라 픽셀 계산이 필요 없다. */
                  transform: `translate(${50 - activeMark.x}%, ${50 - activeMark.y}%) scale(${ZOOM})`,
                }
              : undefined
          }
        >
          <img src={src} alt="방금 찍은 사진" />
          {marks.map((m) => (
            <SpotMarker
              key={m.no}
              no={m.no}
              x={m.x}
              y={m.y}
              memo={m.no !== activeNo && !!m.memo}
              onClick={() => setActiveNo(m.no)}
            />
          ))}
        </div>
      </div>

      {activeMark && (
        <div className={styles.composer} onClick={(e) => e.stopPropagation()}>
          <span className={styles.composerTail} />
          <div className={styles.composerBox}>
            <div className={styles.composerHead}>
              <button type="button" className={styles.composerDelete} onClick={onDelete}>
                삭제
              </button>
            </div>
            <textarea
              ref={textareaRef}
              maxLength={MAX}
              placeholder="어떤 상태인지 적어주세요"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
            <div className={styles.composerCounter}>
              {memo.length}/{MAX}
            </div>
            <Button size="lg" fullWidth className={styles.composerAction} onClick={closeComposer}>
              완료
            </Button>
          </div>
        </div>
      )}

      {!activeMark && (
        <p className={styles.hint}>
          {marks.length ? '더 표시할 곳이 있으면 눌러주세요' : '기록해 둘 곳을 손가락으로 눌러주세요'}
        </p>
      )}

      <div className={styles.bottom}>
        <div className={styles.homeBar} aria-hidden="true" />
      </div>
    </ScreenLayout>
  );
}
