import type { MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { StatusBar } from '../../components/atoms/Primitives';
import { NavBar } from '../../components/molecules/NavBar';
import { SpotMarker } from '../../components/molecules/SpotMarker';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { FALLBACK_PHOTO, imageOf } from '../../data/assets';
import { cameraShots, exitCameraShots } from '../../data/mock';
import { exitShotKey, flowOf, objectionShotKey } from '../../data/photoKeys';
import { useAppStore } from '../../store/appStore';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import styles from './PhotoMark.module.css';
import { Pressable } from '../../components/atoms/Pressable';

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
  const { pathname } = useLocation();
  /* 퇴거 파손 판정·임차인 이의에서 들어오면 항목에 붙이지 않고 그 시트로 돌아간다.
     ?next 가 없으면(UT 결과의 화면 재생처럼 주소만으로 다시 연 경우) 경로로 짐작한다 */
  const next = search.get('next') ?? flowOf(pathname);
  const forExit = next === 'exit';
  const forObjection = next === 'objection';
  const forRequest = next === 'request';
  /* 임차인이 사진 자세히 보기에서 곧장 이의를 걸러 온 경우 — 카메라를 거치지 않았다 */
  const fromPhoto = search.get('from') === 'photo';
  /* 판정·이의 시트의 사진 '자세히 보기'에서 왔다 — 이미 표시해 둔 사진을 다시 고친다(추가·메모·삭제).
     '완료'는 그 사진의 표시를 덮어쓰고 시트로 돌아간다 */
  const editKey = search.get('edit');
  const photoSrc = usePhotoSrc();
  const photoMarks = useAppStore((s) => s.photoMarks);
  const updateDraft = useAppStore((s) => s.updateDraft);
  const draft = useAppStore((s) => s.draft);
  const setPhotoMarks = useAppStore((s) => s.setPhotoMarks);
  const startDraft = useAppStore((s) => s.startDraft);
  const addDraftMark = useAppStore((s) => s.addDraftMark);
  const setMarkMemo = useAppStore((s) => s.setMarkMemo);
  const removeDraftMark = useAppStore((s) => s.removeDraftMark);
  const warn = useToast((s) => s.error);
  /* 표시 없이 '완료'를 눌렀다 — 안내 문구를 흔들어 눈길을 끈다(누를 때마다 다시) */
  const [nudge, setNudge] = useState(0);

  /* 고치러 왔으면 그 사진과 이미 찍어 둔 표시를 그대로 펼쳐 놓고 시작한다 */
  const editSrc = editKey ? photoSrc(editKey) : null;
  useEffect(() => {
    if (!editKey || !editSrc) return;
    startDraft(editSrc);
    updateDraft({ marks: photoMarks[editKey] ?? [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editKey]);

  /* 카메라를 건너뛰고 바로 들어온 경우에도 화면이 비지 않게 한다 */
  useEffect(() => {
    /* 찍은 사진 없이 바로 들어왔으면 그 항목의 촬영 화면에 뜨는 사진으로 — 엉뚱한 방 사진이 뜨지 않게 */
    if (!draft && !editKey) startDraft(shotFor(itemId, next) ?? FALLBACK_PHOTO);
  }, [draft, editKey, startDraft]);

  /* 고치는 사진이 draft 에 올라오기 전(첫 렌더)엔 이전 촬영의 표시가 비치지 않게 */
  const draftReady = !editSrc || draft?.src === editSrc;
  const marks = draftReady ? (draft?.marks ?? []) : [];
  const src = editSrc ?? draft?.src ?? FALLBACK_PHOTO;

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

      {/* 사진 자세히보기와 같은 어두운 띠 — 밝은 사진 위에서도 화살표·제목이 읽힌다 */}
      <div className={styles.headerWrap}>
        <StatusBar dark />
        <NavBar
          title="강조할 부분 체크하기"
          onPhoto
          onBack={() => {
            /* 고치러 왔으면 바꾼 표시를 버리고 시트로 돌아간다 */
            if (editKey) navigate(-1);
            else if (forExit)
              navigate(`/landlord/exit/${itemId}/camera?next=exit${search.get('spot') ? `&spot=${search.get('spot')}` : ''}`, {
                replace: true,
              });
            else if (forRequest)
              navigate('/tenant/items/new/camera?next=request', { replace: true });
            else if (forObjection && fromPhoto) navigate(-1);
            else if (forObjection)
              navigate(`/tenant/items/${itemId}/camera?next=objection`, { replace: true });
            else navigate(`/landlord/records/${itemId}/camera`, { replace: true });
          }}
          action="완료"
          onAction={() => {
            /* 이의·파손은 사진에 표시한 곳(메모)이 사유가 된다 — 하나도 없으면 넘어가지 않고 여기서 알려 준다 */
            if ((forObjection || forExit) && marks.length === 0) {
              warn('사진에서 문제가 있는 곳을 눌러 표시해 주세요');
              setNudge((n) => n + 1);
              return;
            }
            if (activeNo != null) setMarkMemo(activeNo, memo);
            if (editKey) {
              setPhotoMarks(
                editKey,
                activeNo != null ? marks.map((m) => (m.no === activeNo ? { ...m, memo } : m)) : marks,
              );
              navigate(-1);
              return;
            }
            if (forRequest) {
              setPhotoMarks(
                search.get('key') ?? '',
                activeNo != null ? marks.map((m) => (m.no === activeNo ? { ...m, memo } : m)) : marks,
              );
              navigate('/tenant/items/new?shot=1', { replace: true });
              return;
            }
            if (forObjection) {
              setPhotoMarks(
                objectionShotKey(itemId),
                activeNo != null ? marks.map((m) => (m.no === activeNo ? { ...m, memo } : m)) : marks,
              );
              /* 사진 자세히 보기에서 왔으면 그 사진의 자리를 위치로 미리 넘긴다 */
              const spot = search.get('spot');
              navigate(`/tenant/items/${itemId}?shot=1${spot ? `&spot=${spot}` : ''}`, { replace: true });
              return;
            }
            if (forExit) {
              /* setMarkMemo 는 다음 렌더에 반영되므로 마지막 메모는 직접 얹어 넘긴다 */
              setPhotoMarks(
                exitShotKey(itemId),
                activeNo != null ? marks.map((m) => (m.no === activeNo ? { ...m, memo } : m)) : marks,
              );
              /* 사진 자세히 보기에서 왔으면 그 사진의 자리를 위치로 미리 넘긴다(이의와 같은 규칙) */
              const spot = search.get('spot');
              navigate(`/landlord/exit/${itemId}?shot=1${spot ? `&spot=${spot}` : ''}`, { replace: true });
              return;
            }
            navigate(`/landlord/records/${itemId}/category`, { replace: true });
          }}
        />
      </div>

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
        <div className={styles.composer} data-motion="pop" onClick={(e) => e.stopPropagation()}>
          <span className={styles.composerTail} />
          <div className={styles.composerBox}>
            <div className={styles.composerHead}>
              <Pressable feedback="dim" className={styles.composerDelete} onClick={onDelete}>
                삭제
              </Pressable>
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
            <Button fullWidth className={styles.composerAction} onClick={closeComposer}>
              완료
            </Button>
          </div>
        </div>
      )}

      {!activeMark && (
        <p key={nudge} className={`${styles.hint} ${nudge ? styles.hintNudge : ''}`}>
          {marks.length ? '더 표시할 곳이 있으면 눌러주세요' : '기록해 둘 곳을 손가락으로 눌러주세요'}
        </p>
      )}

      <div className={styles.bottom}>
        <div className={styles.homeBar} aria-hidden="true" />
      </div>
    </ScreenLayout>
  );
}

/** 그 항목의 촬영 화면에 뜨는 사진 — 퇴거면 상한 뒤 사진, 아니면 평소 사진 */
function shotFor(itemId: string, next: string | null): string | undefined {
  const key = (next === 'exit' ? exitCameraShots[itemId] : undefined) ?? cameraShots[itemId];
  /* 정해 둔 사진이 없는 항목(창문·창틀 등)은 카메라 기본 화면과 같은 사진 */
  return key ? imageOf[key] : imageOf.cameraMock;
}
