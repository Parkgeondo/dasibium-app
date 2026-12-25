import { Suspense, useEffect, useRef, useState } from 'react';
import { lazyWithReload } from '../../utils/lazyWithReload';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Lottie } from 'lottie-react';
import { roomLoadingAnimation } from '../../data/assets';
import type { RoomMapMarker } from './roomMapTypes';
import styles from './RoomMap.module.css';

/** 그래버를 끝까지 내렸을 때 카드가 커질 수 있는 최대 높이 */
const MAX_HEIGHT = 600;
/** 이 만큼 더 커지면 "펼쳐졌다"고 보고 확대·이동을 연다 */
const EXPAND_THRESHOLD = 24;

/* three.js 는 무거우니 맵이 실제로 붙는 화면에서만 받아 온다 */
const RoomScene = lazyWithReload(() => import('./RoomScene'));

export interface RoomPin {
  no: number | string;
  /** 맵 카드(345×195) 기준 백분율 — Figma 좌표를 그대로 쓴다 */
  x: number;
  y: number;
  /**
   * 벽 높이 대비 높이 (0 = 바닥, 1 = 벽 꼭대기).
   * Figma 핀에는 높이가 없어 기본값은 벽 중간쯤이고,
   * 도면을 눌러 직접 찍은 핀은 누른 자리의 높이가 그대로 들어온다.
   */
  h?: number;
  dim?: boolean;
  /** 핀 자리에서 찍은 사진 src. 있으면 핀 → 썸네일 → (다시 누르면) onPinClick 순서로 동작한다 */
  thumb?: string;
  /** 번호 핀 대신 누를 수 없는 주황 점으로 (자리만 보여 줄 때) */
  dot?: boolean;
  /** 번호 없이 찍은 자리만 — 점 + 퍼지는 원, 값이 있으면 그 글자(방 이름)를 말풍선으로 위에 단다 (사진 자세히 보기) */
  spot?: string | true;
  /** 새로 추가된 사진 자리 (`freshPhotoRefs`) */
  fresh?: boolean;
  /** 퇴거 때 파손으로 판정한 자리 — 빨간 핀 (퇴거 기록 · 정산, 2026-10-18) */
  damage?: boolean;
}

/** 카드 % 로 잡은 한 구역 — 이리로 다가가 본다 */
export interface RoomMapFocus {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Figma 좌표만 있는 핀이 떠 있을 높이 */
const DEFAULT_PIN_H = 0.55;
/** 단층·기본 방 이름표 높이 — 벽 꼭대기(1) 바로 위 */
const DEFAULT_LABEL_H = 1.05;

interface RoomMapProps {
  pins?: RoomPin[];
  onPinClick?: (no: number | string) => void;
  /** 도면을 눌러 자리를 고를 때 — 핀과 같은 카드 기준 % + 높이로 알려준다 */
  onPick?: (at: { x: number; y: number; h: number }) => void;
  onClick?: () => void;
  caption?: ReactNode;
  src?: string;
  /** 3D 대신 예전 렌더 이미지를 쓰고 싶을 때 */
  flat?: boolean;
  /** 기본은 Figma 의 195px. 'fill' 이면 부모(시트 등)를 꽉 채운다. */
  height?: number | 'fill';
  /**
   * 하단 중앙에 그래버(잡고 내리는 손잡이)를 얹는다. 아래로 끌면 카드 세로가
   * 커지고, 커진 만큼 확대(휠/핀치)·이동(가운데버튼 드래그/두 손가락)이 열린다.
   */
  expandable?: boolean;
  /** 이 구역(카드 %)으로 다가가 본다. null·없음이면 집 전체 */
  focus?: RoomMapFocus | null;
  /** 이 구역(카드 %) 바닥을 브랜드 색으로 칠한다 — 고른 방 보여 주기 */
  highlight?: RoomMapFocus | null;
  /** 카드 오른쪽 위에 얹는 것 (방 종류 버튼 등) */
  topRight?: ReactNode;
  /** 카드 배경 없이 3D 모형만 — 사진 위에 떠 있게 */
  bare?: boolean;
  /** 방 이름표 — 카드 % 좌표. 주면 도면 위에 이름을 띄운다. id 를 주면 `onLabelClick` 으로 누를 수 있다 */
  labels?: { text: string; x: number; y: number; h?: number; strong?: boolean; id?: string; count?: number }[];
  onLabelClick?: (id: string) => void;
  /** 바깥에서 고른 핀 — 그 핀으로 다가가 펼친다 (`RoomScene`) */
  openPin?: number | string | null;
  onOpenPin?: (no: number | string | null) => void;
  /** 카드 오른쪽을 덮는 목록 폭(px) — 방으로 다가가면 그 왼쪽에 놓는다 */
  rightInset?: number;
  /** focus 구역을 바로 위에서 내려다본다 (`RoomScene`) */
  topDown?: boolean;
  /**
   * 카드를 이 높이까지 세로로 늘린다(expandable 일 때) — 방을 고르면 그 방이 크게 보이게.
   * null·없음이면 원래 높이로 돌아간다. 손잡이로 더 늘려 둔 높이는 줄이지 않는다
   */
  grow?: number | null;
  /** 내려다보는 정도 — 카드 기본(0.8)보다 크면 더 위에서 본다 (`createRoomScene` elev) */
  elev?: number;
  /** 처음 뜰 때 돌면서 나타나는 등장 (기본 켬) */
  intro?: boolean;
}

/* Figma 카드(345×195) 안에서 렌더 이미지(191×168)가 차지하던 자리.
   그 이미지 기준으로 찍힌 핀 좌표를 도면 좌표로 옮길 때 쓴다. */
const CARD_W = 345;
const CARD_H = 195;
const IMG_X = (CARD_W - 191) / 2;
const IMG_Y = (CARD_H - 168) / 2;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** 카드 기준 % → 도면 바운딩 박스 안의 0~1 비율 */
export function toPlanFraction(xPct: number, yPct: number) {
  return {
    u: clamp01(((xPct / 100) * CARD_W - IMG_X) / 191),
    v: clamp01(((yPct / 100) * CARD_H - IMG_Y) / 168),
  };
}

/** 그 반대 — 3D 에서 집은 자리를 핀 좌표계(카드 %)로 되돌린다 */
export function toCardPercent(u: number, v: number) {
  return {
    x: ((clamp01(u) * 191 + IMG_X) / CARD_W) * 100,
    y: ((clamp01(v) * 168 + IMG_Y) / CARD_H) * 100,
  };
}

/**
 * 3D 룸 맵. Figma `1394:8842` 기준.
 * 그라디언트 카드 안에 three.js 로 세운 진짜 도면이 들어가고,
 * 핀은 도면의 좌표에 붙어 있어 돌리면 같이 돈다.
 * 세 파일이 한 벌이다 — 이 파일(껍데기) · `RoomScene`(three.js) · `roomMapTypes`.
 */
export function RoomMap({
  pins = [],
  onPinClick,
  onPick,
  onClick,
  caption,
  src,
  flat = false,
  height,
  expandable = false,
  focus = null,
  highlight = null,
  topRight,
  labels = [],
  bare = false,
  onLabelClick,
  openPin,
  onOpenPin,
  rightInset,
  topDown = false,
  grow = null,
  elev,
  intro,
}: RoomMapProps) {
  const baseHeight = typeof height === 'number' ? height : CARD_H;
  const [dragHeight, setDragHeight] = useState(baseHeight);
  const dragState = useRef<{ startY: number; startHeight: number } | null>(null);
  /* 부모를 꽉 채우는 맵은 이미 충분히 커서 확대·이동을 바로 연다 */
  const expanded = height === 'fill' || (expandable && dragHeight > baseHeight + EXPAND_THRESHOLD);

  /* 방을 고르면 세로로 늘리고, 풀면 원래대로 — 손으로 끄는 동안이 아니면 높이가 부드럽게 바뀐다 */
  const [easing, setEasing] = useState(false);
  useEffect(() => {
    if (!expandable) return;
    setEasing(true);
    setDragHeight((h) => (grow ? Math.max(h, grow) : baseHeight));
    const t = window.setTimeout(() => setEasing(false), 320);
    return () => window.clearTimeout(t);
  }, [grow, expandable, baseHeight]);

  const onGrabberDown = (e: ReactPointerEvent) => {
    setEasing(false);
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = { startY: e.clientY, startHeight: dragHeight };
  };
  const onGrabberMove = (e: ReactPointerEvent) => {
    const d = dragState.current;
    if (!d) return;
    const next = Math.min(MAX_HEIGHT, Math.max(baseHeight, d.startHeight + (e.clientY - d.startY)));
    setDragHeight(next);
  };
  const onGrabberUp = () => {
    dragState.current = null;
  };

  const markers: RoomMapMarker[] = pins.map((p) => ({
    key: `pin-${p.no}`,
    kind: p.spot ? 'spot' : p.dot ? 'dot' : 'pin',
    label: typeof p.spot === 'string' ? p.spot : p.no,
    ...toPlanFraction(p.x, p.y),
    h: p.h ?? DEFAULT_PIN_H,
    dim: p.dim,
    thumb: p.thumb,
    fresh: p.fresh,
    damage: p.damage,
  }));
  /* 방 이름표는 핀 뒤에 붙인다 — 핀 번호(인덱스)가 흔들리지 않게.
     key 는 text 기준으로 두어 count 가 바뀌어도 이름표 이동 전환이 끊기지 않게 한다 */
  labels.forEach((l, i) =>
    markers.push({
      key: `label-${i}-${l.text}`,
      kind: 'label',
      label: l.text,
      ...toPlanFraction(l.x, l.y),
      h: l.h ?? DEFAULT_LABEL_H,
      strong: l.strong,
      labelId: l.id,
      count: l.count,
    }),
  );

  /* 3D 를 세우는 동안(그리고 flat 일 때) 보여줄 대체 화면 — src 가 없으면 로티 애니메이션 */
  const fallback = (
    <>
      {src ? (
        <>
          <img className={styles.render} src={src} alt="집 도면" draggable={false} />
          {pins.map((p) => (
            <span
              key={p.no}
              className={`${styles.marker} ${styles.pin} ${p.dim ? styles.dim : ''}`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, width: 20, height: 25 }}
            >
              <span className={styles.glyph} />
              <span className={styles.label}>{p.no}</span>
            </span>
          ))}
        </>
      ) : bare ? null : (
        /* 로딩 애니메이션일 때는 핀 좌표가 아직 무의미하므로 핀 없이 애니메이션만 보여준다.
           떠 있는 모형(bare)은 바탕이 없어 로딩 화면이 흰 판처럼 반짝이므로 아무것도 안 띄운다 */
        <Lottie
          className={styles.loading}
          src={roomLoadingAnimation}
          rendererSettings={{ preserveAspectRatio: 'xMidYMid slice' }}
          loop
          autoplay
        />
      )}
    </>
  );

  const fills = height === 'fill';
  const resolvedHeight = expandable ? dragHeight : typeof height === 'number' ? height : undefined;

  return (
    <div className={`${styles.wrap} ${fills ? styles.wrapFill : ''}`}>
      <div
        className={`${styles.room} ${bare ? styles.bare : ''} ${fills ? styles.roomFill : ''} ${onClick ? styles.tappable : ''} ${expandable ? styles.withGrabber : ''}`}
        style={
          typeof resolvedHeight === 'number'
            ? { height: resolvedHeight, transition: easing ? 'height var(--motion-slow) var(--motion-ease-move)' : undefined }
            : undefined
        }
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        data-press={onClick ? 'card' : undefined}
        tabIndex={onClick ? 0 : undefined}
      >
        {flat || src ? (
          fallback
        ) : (
          <Suspense fallback={fallback}>
            <RoomScene
              markers={markers}
              onPinClick={onPinClick}
              onPick={onPick && (({ u, v, h }) => onPick({ ...toCardPercent(u, v), h }))}
              zoomPan={expanded}
              onLabelClick={onLabelClick}
              openPin={openPin}
              onOpenPin={onOpenPin}
              rightInset={rightInset}
              topDown={topDown}
              elev={elev}
              intro={intro}
              focus={
                focus
                  ? (() => {
                      const a = toPlanFraction(focus.x0, focus.y0);
                      const b = toPlanFraction(focus.x1, focus.y1);
                      return { u0: a.u, v0: a.v, u1: b.u, v1: b.v };
                    })()
                  : null
              }
              highlight={
                highlight
                  ? (() => {
                      const a = toPlanFraction(highlight.x0, highlight.y0);
                      const b = toPlanFraction(highlight.x1, highlight.y1);
                      return { u0: a.u, v0: a.v, u1: b.u, v1: b.v };
                    })()
                  : null
              }
            />
          </Suspense>
        )}

        {caption && <span className={styles.caption}>{caption}</span>}
        {topRight && (
          <div className={styles.topRight} onClick={(e) => e.stopPropagation()}>
            {topRight}
          </div>
        )}

        {expandable && (
          <div
            className={styles.grabber}
            onPointerDown={onGrabberDown}
            onPointerMove={onGrabberMove}
            onPointerUp={onGrabberUp}
            onPointerCancel={onGrabberUp}
            onClick={(e) => e.stopPropagation()}
            role="slider"
            aria-label="지도 크기 조절"
            aria-valuenow={Math.round(dragHeight)}
            aria-valuemin={baseHeight}
            aria-valuemax={MAX_HEIGHT}
          >
            <span className={styles.grabberBar} />
          </div>
        )}
      </div>
    </div>
  );
}
