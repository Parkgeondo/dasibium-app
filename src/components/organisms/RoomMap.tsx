import { Suspense, lazy, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Lottie } from 'lottie-react';
import { roomWalkAnimation } from '../../data/assets';
import type { RoomMapMarker } from './roomMapTypes';
import styles from './RoomMap.module.css';

/** 그래버를 끝까지 내렸을 때 카드가 커질 수 있는 최대 높이 */
const MAX_HEIGHT = 600;
/** 이 만큼 더 커지면 "펼쳐졌다"고 보고 확대·이동을 연다 */
const EXPAND_THRESHOLD = 24;

/* three.js 는 무거우니 맵이 실제로 붙는 화면에서만 받아 온다 */
const RoomScene = lazy(() => import('./RoomScene'));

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
}

/** Figma 좌표만 있는 핀이 떠 있을 높이 */
const DEFAULT_PIN_H = 0.55;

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
}

/* Figma 카드(345×195) 안에서 렌더 이미지(191×168)가 차지하던 자리.
   그 이미지 기준으로 찍힌 핀 좌표를 도면 좌표로 옮길 때 쓴다. */
const CARD_W = 345;
const CARD_H = 195;
const IMG_X = (CARD_W - 191) / 2;
const IMG_Y = (CARD_H - 168) / 2;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** 카드 기준 % → 도면 바운딩 박스 안의 0~1 비율 */
function toPlanFraction(xPct: number, yPct: number) {
  return {
    u: clamp01(((xPct / 100) * CARD_W - IMG_X) / 191),
    v: clamp01(((yPct / 100) * CARD_H - IMG_Y) / 168),
  };
}

/** 그 반대 — 3D 에서 집은 자리를 핀 좌표계(카드 %)로 되돌린다 */
function toCardPercent(u: number, v: number) {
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
}: RoomMapProps) {
  const baseHeight = typeof height === 'number' ? height : CARD_H;
  const [dragHeight, setDragHeight] = useState(baseHeight);
  const dragState = useRef<{ startY: number; startHeight: number } | null>(null);
  /* 부모를 꽉 채우는 맵은 이미 충분히 커서 확대·이동을 바로 연다 */
  const expanded = height === 'fill' || (expandable && dragHeight > baseHeight + EXPAND_THRESHOLD);

  const onGrabberDown = (e: ReactPointerEvent) => {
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
    kind: 'pin',
    label: p.no,
    ...toPlanFraction(p.x, p.y),
    h: p.h ?? DEFAULT_PIN_H,
    dim: p.dim,
  }));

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
      ) : (
        /* 로딩 애니메이션일 때는 핀 좌표가 아직 무의미하므로 핀 없이 애니메이션만 보여준다 */
        <Lottie className={styles.render} src={roomWalkAnimation} loop autoplay />
      )}
    </>
  );

  const fills = height === 'fill';
  const resolvedHeight = expandable ? dragHeight : typeof height === 'number' ? height : undefined;

  return (
    <div className={`${styles.wrap} ${fills ? styles.wrapFill : ''}`}>
      <div
        className={`${styles.room} ${fills ? styles.roomFill : ''} ${onClick ? styles.tappable : ''}`}
        style={typeof resolvedHeight === 'number' ? { height: resolvedHeight } : undefined}
        onClick={onClick}
        role={onClick ? 'button' : undefined}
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
            />
          </Suspense>
        )}

        {caption && <span className={styles.caption}>{caption}</span>}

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
