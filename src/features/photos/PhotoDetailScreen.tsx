import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { StatusBar } from '../../components/atoms/Primitives';
import { SpotMarker } from '../../components/molecules/SpotMarker';
import { RoomMap } from '../../components/organisms/RoomMap';
import { houseLabels } from '../../components/organisms/houseLabels';
import { pieceFor } from '../../data/mock';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins } from '../../data/derive';
import { objectionShotKey } from '../../data/photoKeys';
import { useDragScroll } from '../../hooks/useDragScroll';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { Role } from '../../types/domain';
import styles from './PhotoDetailScreen.module.css';
import { Pressable } from '../../components/atoms/Pressable';

/** 메모 말풍선 너비 — 화면 가장자리에서 조일 때 쓴다 (CSS .memoPop 과 같게) */
const MEMO_W = 260;
/** 들어오자마자 위치 모형을 띄워 두는 시간 — 3D 가 서는 시간(약 1초)을 넉넉히 넘긴다 */
const PEEK_MS = 2600;

/**
 * 사진 자세히 보기. Figma `1032:4986` · `1345:7711`.
 * 임차인 화면에서는 "이의 등록하기" CTA 가 붙는다.
 */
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

  /* 대화에서 열어 본 사진은 "그 메시지의 사진 한 장"이다 —
     다른 사진으로 넘기는 필름스트립도, 이의 등록 CTA 도 붙이지 않는다 */
  const fromChat = search.get('from') === 'chat';
  /* 이의 시트의 사진 '자세히 보기'에서 왔다 — 이미 이의를 적는 중이라 '이의 등록하기'를 다시 달지 않는다 */
  const fromSheet = search.get('from') === 'sheet';
  /* 시트에서 적는 중인 사진이라 표시를 고칠 수 있다 — 메모가 없는 표시도 눌러서 지울 수 있게 다 열어 둔다 */
  const editable = fromSheet;
  const deleteMark = () => {
    /* 촬영 화면과 같은 규칙 — 번호는 1,2,3… 을 유지해 뒤엣것들이 당겨진다 */
    const rest = markers.filter((m) => m.no !== openNo).map((m, i) => ({ ...m, no: i + 1 }));
    setPhotoMarks(current, rest);
    setOpenNo(null);
  };

  /* 위치 카드 — 들어오면 잠깐 띄웠다가(peek) 「위치 보기」 칩 쪽으로 접혀 들어간다.
     UT 2026-10-10: 사진을 열고도 「위치 보기」를 지나친 참여자가 있었다 → 2026-10-11 시험안.
     띄워 둔 동안 모형을 만지면 보는 중이라 접지 않는다 */
  const [cardOpen, setCardOpen] = useState(placed);
  const [peeking, setPeeking] = useState(placed);
  /* 접히는 중 — 사라지는 애니메이션이 끝나면 닫는다. tuck = 칩 쪽으로 빨려 들어감(자동), fade = 닫기 버튼 */
  const [cardClosing, setCardClosing] = useState<false | 'fade' | 'tuck'>(false);
  /* 접혀 들어간 직후 — 칩이 한 번 톡 튀어 "여기서 다시 연다"를 알린다 */
  const [arrived, setArrived] = useState(false);
  const closeCard = (how: 'fade' | 'tuck' = 'fade') => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setCardOpen(false);
      return;
    }
    setCardClosing(how);
  };
  useEffect(() => {
    if (!peeking) return;
    const t = window.setTimeout(() => {
      setPeeking(false);
      closeCard('tuck');
    }, PEEK_MS);
    return () => window.clearTimeout(t);
  }, [peeking]);
  /* 이 사진을 찍은 자리 — 항목 상세 도면과 같은 번호를 쓴다 */
  const spot = photoPins([owner]).find((p) => p.ref === current);
  /* 위치 모형 — 이 사진이 찍힌 방 이름표 하나만 늘 띄운다 (다른 3D 이름표와 같은 흰 칩) */
  const house = useAppStore((s) => activeTenant(s).room);
  const placeName = spot ? (pieceFor(house?.rooms ?? [], spot.room)?.name ?? spot.room) : null;
  const placeLabels = houseLabels(house)
    .filter((l) => l.text === placeName);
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
            <b>{owner.name}</b>
            <span>{placed ? contract.moveInRecordedAt : '방금 촬영'}</span>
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
        {placed && cardOpen && (
          <div
            className={`${styles.locationCard} ${cardClosing === 'tuck' ? styles.locationTuck : cardClosing ? styles.locationClosing : ''}`}
            onPointerDown={() => setPeeking(false)}
            onAnimationEnd={(e) => {
              if (e.target !== e.currentTarget || !cardClosing) return;
              setArrived(cardClosing === 'tuck');
              setCardClosing(false);
              setCardOpen(false);
            }}
          >
            {/* 실제 3D 도면 — 카드 없이 모형만 사진 위에 떠 있고, 이 사진의 자리에 핀을 세운다 */}
            <RoomMap
              bare
              height={195}
              pins={spot ? [{ no: spot.no, x: spot.x, y: spot.y, h: spot.h }] : []}
              labels={placeLabels}
            />

            <Pressable
              feedback="icon"
              className={styles.closeCard}
              onClick={() => {
                setPeeking(false);
                closeCard();
              }}
              aria-label="위치 카드 닫기"
            >
              <AssetIcon name="close-round" size={24} />
            </Pressable>
          </div>
        )}

        {placed && !cardOpen && (
          <Pressable
            feedback="chip"
            data-motion="fade"
            className={`${styles.roomToggle} ${arrived ? styles.roomToggleArrive : ''}`}
            onClick={() => {
              setArrived(false);
              setCardOpen(true);
            }}
            aria-label="위치 지도 열기"
          >
            {/* 찍은 방 이름을 누르기 전에도 보이게 — "어디서 찍었나"는 보조 정보라 큰 버튼 대신 칩 글자로 답한다
                (UT 2026-10-10: 사진을 열고도 「위치 보기」를 지나친 참여자가 있었다) */}
            <AssetIcon name="map-pin" size={14} />
            {placeName ? `${placeName} · 위치 보기` : '위치 보기'}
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
              onClick={() => navigate(`${base}/photos/${encodeURIComponent(k)}`, { replace: true })}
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

        <div className={styles.homeBar} aria-hidden="true" />
      </div>
    </ScreenLayout>
  );
}
