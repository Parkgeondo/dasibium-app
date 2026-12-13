import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { StatusBar } from '../../components/atoms/Primitives';
import { SpotMarker } from '../../components/molecules/SpotMarker';
import { RoomMap } from '../../components/organisms/RoomMap';
import { pieceFor, roomSpot } from '../../data/mock';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins } from '../../data/derive';
import { objectionShotKey } from '../../data/photoKeys';
import { useDragScroll } from '../../hooks/useDragScroll';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { Role } from '../../types/domain';
import styles from './PhotoDetailScreen.module.css';
import { Pressable } from '../../components/atoms/Pressable';
import { getUiClip } from '../../motion/clips';
import type { UiClip } from '../../motion/uiClip';
import { runFold } from './locFold';

/** 메모 말풍선 너비 — 화면 가장자리에서 조일 때 쓴다 (CSS .memoPop 과 같게) */
const MEMO_W = 260;
/** 들어오자마자 위치 모형을 띄워 두는 시간 — 3D 가 서는 시간(약 1초)을 넉넉히 넘긴다 */
const PEEK_MS = 2600;
/** 떠 있는 위치 모형을 내려다보는 정도 — 카드 기본(0.8, 약 46°)보다 위에서(약 65°). Figma `1345:7711` */
const MODEL_ELEV = 1.65;
/** 접힌 위치 버튼의 평면도 그림 — [left, top, width, height, 색] (Figma `2690:5010`, 68×45 안쪽 기준).
    2026-10-17 시안 갱신 — 그림을 6px 내리고 아래는 버튼 밖으로 잘리게, 점 대신 물방울 핀(핀 넘버 소)을 위에 세웠다 */
const MAP_THUMB_BLOCKS: [number, number, number, number, 'thumbFloor' | 'thumbBase' | 'thumbRoom' | 'thumbWall'][] = [
  [5, 12, 57, 42, 'thumbFloor'],
  [5, 12, 57, 31, 'thumbBase'],
  [7, 14, 53, 27, 'thumbFloor'],
  [7, 14, 53, 9, 'thumbRoom'],
  [45, 32, 15, 9, 'thumbRoom'],
  [47, 21, 13, 9, 'thumbRoom'],
  [7, 30, 14, 9, 'thumbRoom'],
  [21, 14, 2, 27, 'thumbWall'],
  [45, 14, 2, 18, 'thumbWall'],
  [47, 30, 13, 2, 'thumbWall'],
  [47, 21, 13, 2, 'thumbWall'],
  [7, 28, 14, 2, 'thumbWall'],
];

/**
 * 사진 자세히 보기. Figma `1032:4986` · `1345:7711`.
 * 임차인 화면에서는 "이의 등록하기" CTA 가 붙는다.
 */
/** 접힌 위치 버튼의 평면도 그림 — 이 집의 실제 도면이 아니라 '지도' 표시. 칸 좌표는 Figma 값 그대로(테두리 1px 를 뺀 안쪽 기준).
    버튼과, 접고 펼치는 동안의 빈 판 속에서 같이 쓴다 */
function MapThumbDrawing() {
  return (
    <>
      {MAP_THUMB_BLOCKS.map(([l, t, w, h, tone], i) => (
        <span key={i} className={styles[tone]} style={{ left: l, top: t, width: w, height: h }} />
      ))}
      {/* 찍은 자리 핀 — 물방울(그림자 포함 28×32 에셋을 20×24 자리에) + 흰 점 (Figma 「핀 넘버 (소)」 `2700:5066`) */}
      <span className={styles.thumbPin}>
        <img className={styles.thumbPinBody} src="/icons/thumb-pin.svg" alt="" width={28} height={32} />
        <img className={styles.thumbPinDot} src="/icons/thumb-pin-dot.svg" alt="" width={8} height={8} />
      </span>
    </>
  );
}

export function PhotoDetailScreen({ role }: { role: Role }) {
  const { photoKey } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const items = useAppStore((s) => activeTenant(s).items);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const photoMarks = useAppStore((s) => s.photoMarks);
  const setPhotoMarks = useAppStore((s) => s.setPhotoMarks);
  const addPhoto = useAppStore((s) => s.addPhoto);
  const startDraft = useAppStore((s) => s.startDraft);
  const photoSrc = usePhotoSrc();

  const itemPhotos = items.flatMap((i) => i.photos.map((p) => p.ref));
  const current = photoKey ? decodeURIComponent(photoKey) : itemPhotos[0];
  /* 어느 항목 사진인지 — 항목에 없는 사진은 ?item= 으로 넘겨받는다 */
  const owner =
    items.find((i) => i.photos.some((p) => p.ref === current)) ??
    items.find((i) => i.id === search.get('item')) ??
    items[0];
  /* 필름스트립은 제목과 같은 항목의 사진만 — 다른 항목 사진이 섞이면 지금 뭘 보는지 헷갈린다.
     아직 항목에 안 붙은 사진(퇴실 촬영본)이면 맨 앞에 끼워 준다 */
  const ownerPhotos = owner.photos.map((p) => p.ref);
  const strip = ownerPhotos.includes(current) ? ownerPhotos : [current, ...ownerPhotos];

  /* 사진마다 찍어 둔 강조 표시 — 없으면(동영상·메모 없는 사진) 아무것도 얹지 않는다 */
  const markers = photoMarks[current] ?? [];
  /* 누른 표시의 메모를 말풍선으로 — 평소엔 보기 전용, 판정·이의 시트에서 왔으면 지울 수도 있다 */
  const [openNo, setOpenNo] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const openMark = markers.find((m) => m.no === openNo) ?? null;
  useEffect(() => setOpenNo(null), [current]);
  /**
   * 방금 찍어서 아직 어느 자리에도 안 붙인 사진은 위치가 없다 —
   * 위치 카드를 띄우면 엉뚱한 자리를 찍은 것처럼 보인다.
   */
  const placed = itemPhotos.includes(current);
  /* 대화에서 온 임차인 사진(기록에 없는 사진)은 메시지에 적힌 방(?room=)으로 자리를 잡는다 —
     대화 말풍선의 방 칩을 빼고, 여기서 다른 사진처럼 위치 모형으로 보여 준다(2026-10-17).
     방 한가운데, 전등 같은 천장 항목이면(?what=) 천장 높이 */
  const house = useAppStore((s) => activeTenant(s).room);
  const chatRoom = placed ? null : search.get('room');
  const chatSpot = chatRoom ? roomSpot(house, chatRoom, search.get('what') ?? '') : null;
  /* 위치를 보여 줄 수 있는 사진 — 기록에 붙은 사진이거나, 방을 아는 대화 사진 */
  const located = placed || !!chatSpot;

  /* 대화에서 열어 본 사진은 "그 메시지의 사진 한 장"이다 —
     다른 사진으로 넘기는 필름스트립도, 이의 등록 CTA 도 붙이지 않는다 */
  const fromChat = search.get('from') === 'chat';
  /* 이의 시트의 사진 '자세히 보기'에서 왔다 — 이미 이의를 적는 중이라 '이의 등록하기'를 다시 달지 않는다 */
  const fromSheet = search.get('from') === 'sheet';
  /* 시트에서 적는 중인 사진이라 표시를 고칠 수 있다 — 메모가 없는 표시도 눌러서 지울 수 있게 다 열어 둔다 */
  const editable = fromSheet;
  /* 퇴거 기록(목록 지도 · 항목 화면)에서 연 사진 — 그 자리에 곧장 파손을 남기거나 남긴 판정을 고친다(2026-10-18).
     이미 판정한 자리(입주 사진 자리 · 퇴실 파손 사진)면 고치기, 아니면 새로 남기기 */
  const fromExit = role === 'landlord' && search.get('from') === 'exit';
  const damagePins = useAppStore((s) => activeTenant(s).pins);
  const judgedHere = fromExit
    ? damagePins.find((p) => p.verdict === 'damaged' && (p.afterPhoto === current || (!!p.beforePhoto && p.beforePhoto === current)))
    : undefined;
  const deleteMark = () => {
    /* 촬영 화면과 같은 규칙 — 번호는 1,2,3… 을 유지해 뒤엣것들이 당겨진다 */
    const rest = markers.filter((m) => m.no !== openNo).map((m, i) => ({ ...m, no: i + 1 }));
    setPhotoMarks(current, rest);
    setOpenNo(null);
  };

  /* 위치 모형 — 들어오면 잠깐 띄웠다가(peek) 아래 평면도 버튼으로 접혀 들어간다.
     UT 2026-10-10: 사진을 열고도 「위치 보기」를 지나친 참여자가 있었다 → 2026-10-11 시험안.
     띄워 둔 동안 모형을 만지면 보는 중이라 접지 않는다.
     접기 · 펼치기는 레퍼런스(최소화.mp4, 2026-10-17)처럼 내용과 판을 따로 움직인다 —
     접을 땐 모형이 먼저 옅어지고 빈 판이 버튼 크기로 줄어 버튼이 되고,
     펼칠 땐 버튼이 가로로 한 번 늘었다가 빈 판이 모형 크기로 커진 뒤 모형이 나타난다.
     모형(240×195)과 버튼(68×45)은 같은 바닥선 · 같은 가운데라 판은 아래 가운데를 기준으로 크기만 바꾼다 */
  const [locPhase, setLocPhase] = useState<'open' | 'collapsing' | 'closed' | 'expanding'>(located ? 'open' : 'closed');
  const [peeking, setPeeking] = useState(located);
  const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  /* 한 번이라도 접었으면 다시 펼친 뒤엔 처음 등장(옅게 나타남)을 또 돌리지 않는다 */
  const [folded, setFolded] = useState(false);
  const collapseModel = () => {
    setFolded(true);
    setLocPhase(reduceMotion() ? 'closed' : 'collapsing');
  };
  const expandModel = () => setLocPhase(reduceMotion() ? 'open' : 'expanding');

  /* 접기 · 펼치기 움직임 — 값은 클립(motion/clips/loc-fold · loc-unfold.json)에 있고 세 겹을 웹 애니메이션으로 함께 돌린다.
     모션 에디터(/dev/motion-editor)가 이 화면을 띄워 놓고 고치는 중인 클립의 한 시점을 세워 볼 수 있다(개발 서버에서만) */
  const [preview, setPreview] = useState<{ kind: 'fold' | 'unfold'; clip: UiClip; t: number } | null>(null);
  const phase = preview ? (preview.kind === 'fold' ? 'collapsing' : 'expanding') : locPhase;
  const clipRef = useRef<HTMLSpanElement>(null);
  const modelRef = useRef<HTMLDivElement>(null);
  const plateRef = useRef<HTMLSpanElement>(null);
  const planRef = useRef<HTMLSpanElement>(null);
  const foldAnims = useRef<Animation[]>([]);
  const previewClip = preview?.clip;
  useLayoutEffect(() => {
    if (phase !== 'collapsing' && phase !== 'expanding') return;
    const clip = previewClip ?? getUiClip(phase === 'collapsing' ? 'loc-fold' : 'loc-unfold');
    const targets = { clip: clipRef.current, model: modelRef.current, plate: plateRef.current, plan: planRef.current };
    const list = runFold(clip, targets, !!previewClip);
    foldAnims.current = list;
    let live = true;
    if (!previewClip) {
      const done = () => live && setLocPhase(phase === 'collapsing' ? 'closed' : 'open');
      if (list.length) list[0].finished.then(done, () => {});
      else done();
    }
    return () => {
      live = false;
      list.forEach((a) => a.cancel());
      foldAnims.current = [];
    };
  }, [phase, previewClip]);
  useLayoutEffect(() => {
    if (!preview) return;
    for (const a of foldAnims.current) a.currentTime = preview.t * preview.clip.duration;
  }, [preview]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __locFoldPreview?: (p: typeof preview) => void };
    w.__locFoldPreview = (p) => {
      setPeeking(false);
      setPreview(p);
    };
    return () => {
      delete w.__locFoldPreview;
    };
  }, []);
  useEffect(() => {
    if (!peeking) return;
    const t = window.setTimeout(() => {
      setPeeking(false);
      collapseModel();
    }, PEEK_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peeking]);
  /* 이 사진을 찍은 자리 — 항목 상세 도면과 같은 번호를 쓴다 */
  const spot = photoPins([owner]).find((p) => p.ref === current);
  /* 위치 모형 — 찍은 자리 말풍선에 띄울 방 이름 */
  const placeRoom = spot?.room ?? chatRoom;
  const placeName = placeRoom ? (pieceFor(house?.rooms ?? [], placeRoom)?.name ?? placeRoom) : null;
  const filmstripScroll = useDragScroll<HTMLDivElement>();

  /* 보고 있는 사진을 필름스트립 가운데로. 처음 뜰 땐 바로 맞추고, 넘길 땐 미끄러진다 */
  const centeredOnce = useRef(false);
  useEffect(() => {
    const el = filmstripScroll.ref.current;
    const on = el?.querySelector<HTMLElement>('[data-on]');
    if (!el || !on) return;
    const left = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
    el.scrollTo({ left, behavior: centeredOnce.current ? 'smooth' : 'auto' });
    centeredOnce.current = true;
  }, [current, filmstripScroll.ref]);

  const base = role === 'tenant' ? '/tenant' : '/landlord';

  /* 이의 등록 — 새로 찍지 않고 지금 보고 있는 사진 위에 문제 자리를 표시·메모한 뒤
     이의 사유 → 위치로 간다. 임대인이 찍고 "강조할 부분 체크하기"로 가는 흐름과 같다.
     위치는 이 사진이 찍힌 자리를 미리 골라 둔다 */
  const raiseObjection = () => {
    const src = photoSrc(current);
    addPhoto(objectionShotKey(owner.id), src);
    startDraft(src);
    const q = new URLSearchParams({ next: 'objection', from: 'photo' });
    if (spot) q.set('spot', String(spot.no));
    navigate(`/tenant/items/${owner.id}/mark?${q}`);
  };

  /* 파손 남기기 — 근거는 지금 상태라 퇴실 사진은 새로 찍는다(이의와 달리 촬영이 한 단계 더).
     찍고 표시한 뒤 돌아가면 이 사진의 자리가 위치로 미리 골라져 있다 */
  const leaveDamage = () => {
    const q = new URLSearchParams({ next: 'exit' });
    if (spot) q.set('spot', String(spot.no));
    navigate(`/landlord/exit/${owner.id}/camera?${q}`);
  };
  /* 이미 남긴 파손 — 그 판정을 고치는 시트를 연다 */
  const fixDamage = () => {
    if (!judgedHere) return;
    navigate(`/landlord/exit/${judgedHere.itemId}?fix=${judgedHere.no}`);
  };

  return (
    <ScreenLayout background="dark" scroll={false} statusBar={false}>
      <div className={styles.stage} ref={stageRef}>
        <img src={photoSrc(current)} alt={owner.name} />
      </div>

      <div className={styles.headerWrap}>
        <StatusBar dark />

        <div className={styles.header}>
          <Pressable
            feedback="icon"
            className={styles.headerSlot}
            onClick={() => navigate(-1)}
            aria-label="뒤로"
          >
            <AssetIcon name="nav-back-photo" size={31} />
          </Pressable>
          <span className={styles.headerTitle}>
            {/* 기록에 없는 대화 사진은 요청한 항목 이름과 보낸 사람으로 — 아무 항목 이름(첫 항목)이 붙어 보였다 */}
            <b>{chatSpot ? search.get('what') || '보낸 사진' : owner.name}</b>
            <span>
              {placed ? contract.moveInRecordedAt : chatSpot ? `${contract.tenantName} 님이 보낸 사진` : '방금 촬영'}
            </span>
          </span>
          <span className={styles.headerSlot} />
        </div>
      </div>

      {/* 표시 바깥을 누르면 말풍선을 닫는다 */}
      {openMark && (
        <button type="button" className={styles.memoScrim} aria-label="메모 닫기" onClick={() => setOpenNo(null)} />
      )}

      {markers.map((m) => (
        <SpotMarker
          key={m.no}
          no={m.no}
          x={m.x}
          y={m.y}
          memo={m.no !== openNo && !!m.memo}
          onClick={m.memo || editable ? () => setOpenNo(openNo === m.no ? null : m.no) : undefined}
        />
      ))}

      {openMark && (() => {
        /* 말풍선은 화면 밖으로 안 나가게 가운데를 조이고, 꼬리는 표시 바로 아래에 둔다 */
        const W = stageRef.current?.clientWidth ?? 375;
        const at = (openMark.x / 100) * W;
        const center = Math.min(Math.max(at, MEMO_W / 2 + 16), W - MEMO_W / 2 - 16);
        return (
          <div
            key={openMark.no}
            data-motion="pop"
            className={`${styles.memoPop} ${editable ? styles.memoPopEditable : ''}`}
            style={{ left: center, top: `calc(${openMark.y}% + 40px)` }}
          >
            <span className={styles.memoTail} style={{ left: MEMO_W / 2 + (at - center) }} />
            {editable && (
              <div className={styles.memoHead}>
                <Pressable feedback="dim" className={styles.memoDelete} onClick={deleteMark}>
                  삭제
                </Pressable>
              </div>
            )}
            <p className={openMark.memo ? undefined : styles.memoEmpty}>{openMark.memo || '적어 둔 메모가 없어요'}</p>
          </div>
        );
      })()}

      <div className={styles.bottom}>
        {/* 위치 카드·토글은 하단 블록 바로 위에 붙는다 — 임차인 화면은 CTA 가 더 붙어
            블록이 190px 로 커지므로, 고정 좌표로 두면 필름스트립에 파묻힌다 */}
        {/* 접어도 모형은 내리지 않고 숨겨만 둔다 — 누를 때마다 3D 를 새로 세우면 0.1초 넘게 화면이 멈춰 펼치는 모션 앞부분이 끊겼다.
            숨겨 둔 동안(data-loc-hidden)엔 찍은 자리의 퍼지는 원을 멈춰 두었다가 펼칠 때 다시 돌린다 */}
        {/* 모형을 빈 판과 똑같이 줄어드는 상자에 담아 접고 펼치는 동안 상자 밖을 잘라 낸다(2026-10-17 요청) —
            판 속 평면도처럼 모형도 판 모양 안에서만 보인다. 펼쳐 둔 동안엔 자르지 않는다(닫기 버튼 · 그림자) */}
        {located && (
          <span
            ref={clipRef}
            className={`${styles.modelClip} ${phase === 'collapsing' || phase === 'expanding' ? styles.clipFolding : ''}`}
          >
          <div
            ref={modelRef}
            className={`${styles.locationCard} ${
              phase === 'collapsing'
                ? styles.modelOut
                : phase === 'expanding'
                  ? styles.modelIn
                  : phase === 'closed'
                    ? styles.modelHidden
                    : folded
                      ? styles.modelSettled
                      : ''
            }`}
            data-loc-hidden={phase === 'closed' ? '' : undefined}
            aria-hidden={phase === 'closed' || undefined}
            onPointerDown={() => setPeeking(false)}
          >
            {/* 실제 3D 도면 — 카드 없이 모형만 사진 위에 떠 있고, 이 사진의 자리에 핀을 세운다 */}
            {/* 번호 핀 대신 찍은 자리만 — 점 + 퍼지는 원, 그 위 말풍선에 방 이름(2026-10-17, Figma 시안 A).
                지금 보는 사진 한 장의 자리라 번호가 할 일이 없다. 모형은 조금 더 위에서 내려다본다(Figma `1345:7711`) */}
            <RoomMap
              bare
              height={195}
              elev={MODEL_ELEV}
              /* 돌면서 나타나는 등장은 끈다 — 사진 위 작은 버튼에서 펼쳐지는 모션으로 바꿀 자리(2026-10-17) */
              intro={false}
              pins={(() => {
                const at = spot ?? chatSpot;
                return at ? [{ no: 1, x: at.x, y: at.y, h: at.h, spot: placeName ?? true }] : [];
              })()}
            />

            <Pressable
              feedback="icon"
              className={styles.closeCard}
              onClick={() => {
                setPeeking(false);
                collapseModel();
              }}
              aria-label="위치 카드 닫기"
            >
              <AssetIcon name="close-round" size={24} />
            </Pressable>
          </div>
          </span>
        )}

        {/* 접히고 펼쳐지는 동안만 뜨는 빈 판 — 모형 크기 ↔ 버튼 크기.
            안에 평면도 그림을 넣고 판 밖은 잘라 낸다 — 애펙에서 「빈 판 2」를 매트로 써서 그림이 판 안에서만 보였다:
            판이 줄어드는 동안 크게 확대된 평면도가 판 안에서 줄어들며(카메라가 물러나듯) 버튼 그림이 된다 */}
        {located && (phase === 'collapsing' || phase === 'expanding') && (
          <span ref={plateRef} className={styles.morph} aria-hidden>
            <span ref={planRef} className={styles.morphPlan}>
              <MapThumbDrawing />
            </span>
          </span>
        )}

        {/* 버튼은 접힌 동안만 — 접고 펼치는 동안엔 빈 판 속 그림이 버튼 노릇을 하고, 끝 모습이 버튼과 똑같아 바뀌는 게 안 보인다 */}
        {located && phase === 'closed' && (
          <Pressable
            feedback="card"
            className={styles.roomToggle}
            onClick={expandModel}
            /* 이름은 늘 「위치 지도 열기」 그대로 — UT 임차인 첫 과제(t0)가 이 이름으로 성공을 가린다. 방 이름은 title 로 */
            aria-label="위치 지도 열기"
            title={placeName ? `${placeName} · 위치 보기` : undefined}
          >
            {/* 「위치 보기」 글자 칩 대신 작은 평면도 그림 — 주황 점이 "여기서 찍었다"를 말한다 (Figma `2690:5010`, 2026-10-17) */}
            <MapThumbDrawing />
          </Pressable>
        )}

        {/* 아직 어느 자리에도 안 붙인 촬영본은 한 장뿐이라 필름스트립을 접는다 */}
        {placed && !fromChat && (
        <div
          className={styles.filmstrip}
          ref={filmstripScroll.ref}
          {...filmstripScroll.dragProps}
        >
          {strip.map((k) => (
            <img
              key={k}
              src={photoSrc(k)}
              alt=""
              className={`${styles.frame} ${k === current ? styles.frameOn : ''}`}
              data-on={k === current || undefined}
              data-press="card"
              /* 퇴거에서 왔으면 넘겨 봐도 파손 버튼이 남게 출처를 이어 준다 */
              onClick={() =>
                navigate(`${base}/photos/${encodeURIComponent(k)}${fromExit ? `?item=${owner.id}&from=exit` : ''}`, { replace: true })
              }
            />
          ))}
        </div>
        )}

        {role === 'tenant' && !fromChat && !fromSheet && (
          <div className={styles.cta}>
            <Button fullWidth onClick={raiseObjection}>
              이의 등록하기
            </Button>
          </div>
        )}

        {fromExit && (
          <div className={styles.cta}>
            <Button fullWidth onClick={judgedHere ? fixDamage : leaveDamage}>
              {judgedHere ? '파손 기록 고치기' : '이 자리 파손 남기기'}
            </Button>
          </div>
        )}

        <div className={styles.homeBar} aria-hidden="true" />
      </div>
    </ScreenLayout>
  );
}
