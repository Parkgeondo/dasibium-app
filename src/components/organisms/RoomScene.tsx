import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { buildWallSegs, createRoomScene, viewFace, WALL_H } from '../../features/room-draw/scene3d';
import type { RoomScene as Scene, SceneAnchor, WallSeg } from '../../features/room-draw/scene3d';
import { GRID, planBounds } from '../../features/room-draw/geometry';
import { floorPatches } from '../../features/room-assemble/model';
import { DEFAULT_ROOM } from '../../data/mock';
import { activeTenant, useAppStore } from '../../store/appStore';
import { resolveLabelOverlap } from './roomLabelLayout';
import type { LabelBox } from './roomLabelLayout';
import type { RoomMapMarker } from './roomMapTypes';
import styles from './RoomMap.module.css';
import { Pressable } from '../atoms/Pressable';
import { NewDot } from '../atoms/NewDot';

/** 렌더링 단위 하나 — 핀 낱개거나, 실제로 가까운 핀들이 뭉친 것 */
interface MarkerGroup {
  key: string;
  /** markers/anchors 배열 안의 인덱스들 */
  indices: number[];
}

/**
 * 마커를 렌더 단위로 나눈다 — 지금은 늘 낱개.
 * 예전엔 가까운 핀을 검은 개수 배지로 뭉쳤지만, 지도 시험안(2026-10-12)부터 고른 방의 핀만 보여서
 * 겹칠 일이 적고 배지가 오히려 헷갈린다는 피드백으로 뭉치지 않는다.
 * (anchors·worldThreshold 는 3D 쪽 onAnchors 가 넘겨 주는 값 — 다시 뭉치게 할 때를 위해 자리만 둔다)
 */
function buildGroups(
  _anchors: SceneAnchor[] | null,
  _worldThreshold: number,
  markers: RoomMapMarker[],
): MarkerGroup[] {
  return markers.map((m, i) => ({ key: m.key, indices: [i] }));
}

/** 뭉침 구성이 실제로 바뀌었을 때만 리렌더하기 위한 서명 */
function groupSignature(groups: MarkerGroup[]): string {
  return groups
    .map((g) => g.indices.slice().sort((a, b) => a - b).join(','))
    .sort()
    .join('|');
}

/**
 * 3D 맵의 알맹이. three.js 를 쓰므로 `RoomMap` 이 lazy 로 불러온다.
 *
 * 마커는 캔버스 위에 얹은 평범한 DOM 이고, 매 프레임 three.js 가 알려주는
 * 화면 좌표로 옮긴다 — 그래서 도면을 돌리면 핀도 벽을 따라 같이 돈다.
 * 위치만 바꾸므로 React 리렌더는 일어나지 않는다(뭉침 구성이 바뀔 때만 예외).
 */
/** 벽에서 이만큼(도면 단위) 넘게 떨어진 자리는 벽 대신 바닥에 내려놓는다 */
const WALL_SNAP = GRID * 1.6;
/** 이 높이(벽 대비) 아래면 원래 바닥에 찍은 것으로 본다 */
const FLOOR_H = 0.12;
/** 벽 표면에서 이만큼 띄워 벽 속에 묻히지 않게 — 가림 판정 여유(OCCLUSION_EPS 1.5)보다 조금 크게 */
const SURFACE_GAP = 2;
/** 벽면 법선과 보는 방향의 내적이 이보다 작으면 카메라 반대쪽(벽 뒤)이라 붙이지 않는다 */
const FACING_MIN = -0.2;

/**
 * 공중에 뜬 자리를 벽면이나 바닥에 붙인다.
 * 목업 사진 핀처럼 도면 한가운데 좌표에 높이만 있는 자리는 허공에 뜨므로,
 * 가까운 벽의 **기본 시점에서 보이는 쪽 면**이 있으면 거기로 옮기고(높이 유지), 없거나 멀면 바닥(h=0)에 내린다.
 * (보이지 않는 면에 붙이면 "벽 뒤 핀" 으로 흐리게 그려진다)
 * 도면을 눌러 직접 찍은 핀은 이미 보이는 벽 위라 거의 제자리다. 2층(h>1)은 건드리지 않는다.
 */
function snapToSurface(a: SceneAnchor, segs: WallSeg[], view: { x: number; y: number }): SceneAnchor {
  const h = a.h ?? 0;
  if (h > 1) return a;
  if (h <= FLOOR_H) return { ...a, h: 0 };

  let best: { x: number; y: number; d: number; h: number } | null = null;
  for (const s of segs) {
    const vx = s.bx - s.ax;
    const vy = s.by - s.ay;
    const len2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((a.x - s.ax) * vx + (a.y - s.ay) * vy) / len2));
    const px = s.ax + vx * t;
    const py = s.ay + vy * t;
    const d = Math.hypot(a.x - px, a.y - py);
    if (d > WALL_SNAP || (best && d >= best.d)) continue;
    /* 붙일 수 있는 면: 바깥벽은 안쪽 면 하나(법선 반대), 내벽은 양쪽 면 */
    const faces = s.center
      ? [
          { fx: s.nx, fy: s.ny, off: s.t / 2 + SURFACE_GAP },
          { fx: -s.nx, fy: -s.ny, off: s.t / 2 + SURFACE_GAP },
        ]
      : [{ fx: -s.nx, fy: -s.ny, off: SURFACE_GAP }];
    /* 카메라 쪽을 향한 면 중 원래 자리에 가까운 쪽 */
    const visible = faces
      .filter((f) => f.fx * view.x + f.fy * view.y >= FACING_MIN)
      .sort((f, g) => (g.fx * (a.x - px) + g.fy * (a.y - py)) - (f.fx * (a.x - px) + f.fy * (a.y - py)));
    const f = visible[0];
    if (!f) continue;
    best = { x: px + f.fx * f.off, y: py + f.fy * f.off, d, h: Math.min(h, (s.h / WALL_H) * 0.95) };
  }
  if (!best) return { ...a, h: 0 };
  return { x: best.x, y: best.y, h: best.h };
}

/** 펼친 썸네일 높이(꼬리 포함) — RoomMap.module.css `.openThumb` */
const THUMB_H = 142;
/** 펼쳤을 때 핀 자리에 남는 번호 동그라미 지름과, 동그라미~썸네일 꼬리 사이 틈 — RoomMap.module.css `button.openPin` */
const OPEN_DOT = 24;
const OPEN_GAP = 4;
/** 새로 붙은 핀 · 방금 접은 핀에 등장 표시(data-enter · data-settle)를 달아 두는 시간 — 차례 지연까지 넉넉히.
    지나면 다음 렌더에서 떼어 낸다(떼어도 애니메이션은 다시 돌지 않는다) */
const ENTER_MS = 900;
/** 방 이름표가 새 자리로 미끄러져 가는 시간 — 방을 고를 때 카메라가 다가가는 것과 함께 */
const LABEL_MOVE_MS = 420;

export default function RoomScene({
  markers,
  onPinClick,
  onPick,
  zoomPan = false,
  focus = null,
  highlight = null,
  onLabelClick,
  openPin,
  onOpenPin,
  rightInset = 0,
  topDown = false,
  elev,
  intro = true,
}: {
  markers: RoomMapMarker[];
  onPinClick?: (no: number | string) => void;
  /** 방 이름표를 눌렀을 때 — 이름표의 `labelId` */
  onLabelClick?: (id: string) => void;
  /** 바깥(오른쪽 핀 목록)에서 고른 핀 — 그 핀으로 다가가고, 사진이 붙은 핀이면 썸네일을 펼친다 */
  openPin?: number | string | null;
  /** 핀이 펼쳐지거나(도면에서 눌러서) 접힐 때 알려 준다 — 오른쪽 핀 목록이 따라간다 */
  onOpenPin?: (no: number | string | null) => void;
  /** 카드 오른쪽을 덮는 목록 폭(px) — 방으로 다가가면 그 왼쪽에 놓는다 */
  rightInset?: number;
  /** 고른 방(focus)을 바로 위에서 축에 맞춰 내려다본다 */
  topDown?: boolean;
  /** 내려다보는 정도 — 처음 세울 때만 읽는다 */
  elev?: number;
  /** 처음 뜰 때 돌면서 나타나는 등장 — 사진 위에 떠 있는 위치 모형은 끈다 */
  intro?: boolean;
  /** 도면을 눌러 자리를 고를 때 — 바운딩 박스 안의 0~1 비율 + 누른 높이 */
  onPick?: (at: { u: number; v: number; h: number }) => void;
  /** 확대(휠/핀치)·이동(가운데버튼 드래그/두 손가락) 을 열지 — "자세히보기" 로 커졌을 때 */
  zoomPan?: boolean;
  /** 이 구역(도면 바운딩 박스 안 0~1)으로 다가가 본다 */
  focus?: { u0: number; v0: number; u1: number; v1: number } | null;
  /** 이 구역(0~1) 바닥을 브랜드 색으로 칠한다 — 고른 방 보여 주기 */
  highlight?: { u0: number; v0: number; u1: number; v1: number } | null;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const markerElRef = useRef<Record<string, HTMLElement | null>>({});
  const sceneRef = useRef<Scene | null>(null);
  const drawn = useAppStore((s) => activeTenant(s).room);
  const [groups, setGroups] = useState<MarkerGroup[]>(() => buildGroups(null, 0, markers));
  const groupSigRef = useRef(groupSignature(groups));
  /* 사진 썸네일로 펼쳐진 핀 (한 번에 하나). 도면을 돌리기 시작하면 다시 핀으로 접힌다 */
  const [openKey, setOpenKey] = useState<string | null>(null);
  /* 썸네일 말고 다른 곳을 누르면 다시 핀으로 접는다 (화면 어디든).
     단, 사진 줄(RoomPinBar)의 사진 버튼은 그쪽 click 토글에 맡겨 먼저 닫히고 다시 펼쳐지는 버그를 막는다 */
  useEffect(() => {
    if (!openKey) return;
    const onDown = (e: PointerEvent) => {
      const el = markerElRef.current[openKey];
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      if (e.target instanceof Element && e.target.closest('[data-pin-thumb]')) return;
      setOpenKey(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [openKey]);

  /* 씬을 다시 세우지 않고도 최신 값을 쓰도록 ref 로 들고 있는다 */
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const markersRef = useRef(markers);
  markersRef.current = markers;
  const zoomPanRef = useRef(zoomPan);
  zoomPanRef.current = zoomPan;
  const focusRef = useRef(focus);
  focusRef.current = focus;

  /* 개수가 하나라도 표시된 보기에서 방 이름표(kind label, 고른 방 아님)의 크기를
     글자·개수가 바뀔 때만 재서 기억한다 — 매 프레임 레이아웃을 읽지 않기 위함 */
  const labelSizeRef = useRef<Map<string, { w: number; h: number }>>(new Map());
  const sceneBoundsRef = useRef({ minY: 0, maxY: 195 });
  const hasCountLabel = markers.some(
    (m) => m.kind === 'label' && !m.strong && m.count != null && m.count > 0,
  );
  const labelSizeSig = hasCountLabel
    ? markers
        .filter((m) => m.kind === 'label' && !m.strong)
        .map((m) => `${m.key}:${m.label}:${m.count != null && m.count > 0 ? m.count : ''}`)
        .join('|')
    : '';
  useLayoutEffect(() => {
    const next = new Map<string, { w: number; h: number }>();
    if (labelSizeSig) {
      for (const m of markersRef.current) {
        if (m.kind !== 'label' || m.strong) continue;
        const el = markerElRef.current[m.key];
        if (!el) continue;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        if (w > 0 && h > 0) next.set(m.key, { w, h });
      }
    }
    labelSizeRef.current = next;
  }, [labelSizeSig]);

  const room = drawn ?? DEFAULT_ROOM;

  /* 핀 구성 자체가 바뀌면(개수·위치) 뭉침도 낱개로 되돌려 다음 프레임에 새로 뭉치게 한다.
     markers 는 렌더마다 새 배열이라 자리·종류로 만든 서명으로 본다 — 흐림만 바뀐 걸로 펼친 썸네일을 접지 않게.
     주의: 이 효과(markerSig)가 아래 openPin 효과보다 반드시 먼저 선언돼야 한다.
     간추린 보기에서 사진 줄의 숨은 핀을 고르면 같은 커밋에서 markers 와 openPin 이 함께 바뀌는데,
     여기서 openKeyRef.current 와 openKey 를 먼저 비운 뒤 이어지는 openPin 효과가 새 핀을 다시 펼친다
     (React 가 상태 갱신을 묶어 처리하므로 중간 null 상태는 보이지 않는다). */
  const openKeyRef = useRef(openKey);
  openKeyRef.current = openKey;
  const markerSig = markers.map((m) => `${m.key}:${m.kind}:${m.u.toFixed(4)}:${m.v.toFixed(4)}:${m.h ?? ''}`).join('|');
  useEffect(() => {
    const next = buildGroups(null, 0, markers);
    groupSigRef.current = groupSignature(next);
    setGroups(next);
    /* 같은 커밋에서 뒤에 도는 openPin 효과가 낡은 openKeyRef 로 막히지 않도록 ref 도 함께 비운다 */
    openKeyRef.current = null;
    setOpenKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markerSig]);

  /* 오른쪽 핀 목록에서 고른 핀 → 그 핀을 펼친다 */
  useEffect(() => {
    if (openPin === undefined) return;
    const key = openPin == null ? null : `pin-${openPin}`;
    /* 도면에서 펼친 걸 부모가 되돌려 준 것 — 이미 펼쳐 있다 */
    if (key === openKeyRef.current) return;
    setOpenKey(key);
  }, [openPin]);
  const openPinRef = useRef(onOpenPin);
  openPinRef.current = onOpenPin;
  const firstOpen = useRef(true);
  useEffect(() => {
    if (firstOpen.current) {
      firstOpen.current = false;
      return;
    }
    const m = openKey ? markersRef.current.find((k) => k.key === openKey) : undefined;
    openPinRef.current?.(m ? m.label : null);
  }, [openKey]);

  /* 핀 애니메이션 표시 — 처음 보인 때를 핀마다 적어 두고, 화면에서 빠진 핀은 지운다(그 방을 다시 고르면 또 떨어진다).
     방금 접힌 핀은 그때를 따로 적는다. 렌더 중에 ref 만 고치므로 리렌더는 늘지 않는다 */
  const bornAt = useRef(new Map<string, number>());
  const settle = useRef<{ key: string; at: number } | null>(null);
  const prevOpen = useRef(openKey);
  const now = performance.now();
  if (prevOpen.current !== openKey) {
    if (prevOpen.current) settle.current = { key: prevOpen.current, at: now };
    prevOpen.current = openKey;
  }
  const live = new Set(markers.filter((m) => m.kind !== 'label').map((m) => m.key));
  for (const k of bornAt.current.keys()) if (!live.has(k)) bornAt.current.delete(k);
  live.forEach((k) => {
    if (!bornAt.current.has(k)) bornAt.current.set(k, now);
  });
  /* 자리를 옮긴 핀 — 같은 핀의 자리가 바뀌면 그때를 적어 둔다(처음 꽂힐 땐 떨어지는 모션만).
     연달아 옮기면 a ↔ b 를 바꿔 애니메이션 이름이 달라져야 다시 흔들린다 */
  const movedAt = useRef(new Map<string, { pos: string; at: number; n: number }>());
  for (const k of movedAt.current.keys()) if (!live.has(k)) movedAt.current.delete(k);
  markers.forEach((m) => {
    if (m.kind === 'label') return;
    const pos = `${m.u.toFixed(4)},${m.v.toFixed(4)},${(m.h ?? 0).toFixed(3)}`;
    const prev = movedAt.current.get(m.key);
    if (!prev) movedAt.current.set(m.key, { pos, at: -Infinity, n: 0 });
    else if (prev.pos !== pos) movedAt.current.set(m.key, { pos, at: now, n: prev.n + 1 });
  });
  const motionAttrs = (key: string, i: number) => {
    const born = bornAt.current.get(key);
    const s = settle.current;
    const mv = movedAt.current.get(key);
    return {
      'data-move': mv && now - mv.at < ENTER_MS ? (mv.n % 2 ? 'a' : 'b') : undefined,
      'data-enter': born != null && now - born < ENTER_MS ? '' : undefined,
      'data-settle': s && s.key === key && key !== openKey && now - s.at < ENTER_MS ? '' : undefined,
      style: { '--pin-i': i } as CSSProperties,
    };
  };

  /* 마커의 도면 좌표 — 0~1 비율을 도면 바운딩 박스 안으로 편다.
     핀·점은 허공에 뜨지 않게 벽면·바닥에 붙인다 (이름표는 공중에 띄워 두는 게 맞다) */
  const segs = useMemo(() => buildWallSegs(room.plan, room.entrance ?? null), [room]);
  /* 이 카드가 처음 보여 주는 방향 — 그쪽에서 보이는 벽면에만 붙인다 */
  const view = useMemo(() => viewFace(room.plan, room.entrance ?? null), [room]);
  const anchors: SceneAnchor[] = markers.map((m) => {
    const b = planBounds(room.plan);
    const raw = { x: b.x0 + b.w * m.u, y: b.y0 + b.h * m.v, h: m.h };
    return m.kind === 'pin' || m.kind === 'dot' || m.kind === 'spot' ? snapToSurface(raw, segs, view) : raw;
  });
  /* onAnchors 클로저는 씬 생성 시 한 번만 만들어지므로 최신 anchors 는 ref 로 전달한다 */
  const anchorsRef = useRef(anchors);
  anchorsRef.current = anchors;

  /* 씬은 도면이 바뀔 때만 다시 만든다 */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const updateBounds = () => {
      const ch = host.clientHeight || 195;
      /* .withGrabber .scene 은 top: -16px 라 윗부분이 카드(.room overflow:hidden) 위로 잘린다 */
      const clipTop = Math.max(0, -host.offsetTop);
      sceneBoundsRef.current = { minY: clipTop, maxY: ch };
    };
    const size = () => {
      updateBounds();
      return {
        w: host.clientWidth || 345,
        h: host.clientHeight || 195,
      };
    };
    const { w, h } = size();

    /* 캔버스는 매번 새로 만든다 — dispose 때 WebGL 컨텍스트를 놓아 주는데,
       한 번 잃은 캔버스에는 컨텍스트를 다시 붙일 수 없기 때문이다 */
    const canvas = document.createElement('canvas');
    canvas.className = styles.canvas;
    host.insertBefore(canvas, host.firstChild);

    let scene: Scene;
    try {
      scene = createRoomScene(canvas, room.plan, room.entrance, w, h, {
        floors: floorPatches(room),
        upper: room.upper ? { plan: room.upper.plan, slabs: room.upper.slabs } : undefined,
        stairs: room.upper ? room.stairs : undefined,
        preset: 'card',
        elev,
        lockView: !zoomPanRef.current,
        onDragStart: () => setOpenKey(null),
        /* 화면에 처음 붙을 때 살짝 돌면서 나타난다 */
        intro,
        onPick: (hit) => {
          const b = planBounds(room.plan);
          pickRef.current?.({
            u: (hit.x - b.x0) / b.w,
            v: (hit.y - b.y0) / b.h,
            h: hit.h,
          });
        },
        onAnchors: (points, clusterWorldThreshold) => {
          const currentMarkers = markersRef.current;
          const nextGroups = buildGroups(anchorsRef.current, clusterWorldThreshold, currentMarkers);
          const sig = groupSignature(nextGroups);
          if (sig !== groupSigRef.current) {
            groupSigRef.current = sig;
            setGroups(nextGroups);
          }

          /* 고른 방이 없고 개수가 하나라도 표시된 보기일 때만,
             화면에 보이는(front) 모든 방 이름표(strong 제외)를 모아 투영 뒤 겹치면 세로로 벌린다 */
          const visibleLabels: LabelBox[] = [];
          const hasCountView =
            !focusRef.current &&
            currentMarkers.some((m) => m.kind === 'label' && !m.strong && m.count != null && m.count > 0);
          if (hasCountView) {
            for (const g of nextGroups) {
              if (g.indices.length !== 1) continue;
              const idx = g.indices[0];
              const pt = points[idx];
              const m = currentMarkers[idx];
              if (!pt || !pt.front || !m || m.kind !== 'label' || m.strong) continue;
              const measured = labelSizeRef.current.get(g.key);
              if (!measured) continue;
              visibleLabels.push({ key: g.key, x: pt.x, y: pt.y, w: measured.w, h: measured.h });
            }
          }
          const labelDy = visibleLabels.length > 1 ? resolveLabelOverlap(visibleLabels, sceneBoundsRef.current) : null;

          nextGroups.forEach((g) => {
            const el = markerElRef.current[g.key];
            /* markers 가 막 늘어난 프레임엔 이 인덱스의 좌표가 아직 없을 수 있다 — 다음 프레임에 다시 맞춘다 */
            if (!el || g.indices.some((i) => !points[i])) return;
            const xs = g.indices.map((i) => points[i].x);
            const ys = g.indices.map((i) => points[i].y);
            const x = xs.reduce((a, b) => a + b, 0) / xs.length;
            const y = ys.reduce((a, b) => a + b, 0) / ys.length;
            const dy = labelDy?.[g.key] ?? 0;
            const py = y + dy;
            /* 뭉치는 배지처럼 가운데 기준, 낱개 핀은 물방울 끝(아래)이 자리를 가리킨다.
               펼친 핀은 번호 동그라미의 가운데가 자리에 온다 */
            const open = g.key === openKeyRef.current;
            const isPin = g.indices.length === 1 && currentMarkers[g.indices[0]].kind === 'pin' && !open;
            /* 자리는 translate 속성으로 — 누름 피드백(scale)이 transform 에 곱해져 자리까지 줄이는 걸 피한다.
               앵커(가운데/물방울 끝)도 같은 속성 안에서 % 로 뺀다 */
            el.style.translate = `calc(${x}px - 50%) calc(${py}px - ${isPin ? 100 : 50}%)`;
            /* 펼친 썸네일이 위로 잘리면 아래로 펼친다(2026-10-13 요청) — 아래도 모자라면 위가 기본 */
            if (open) {
              const reach = OPEN_DOT / 2 + OPEN_GAP + THUMB_H;
              const hostH = host.clientHeight;
              const flip = y - reach < 4 && y + reach <= hostH - 4;
              if (flip) el.dataset.flip = '';
              else delete el.dataset.flip;
            }
            el.style.transform = 'none';
            const front = g.indices.some((i) => points[i].front);
            const occluded = g.indices.every((i) => points[i].occluded);
            el.style.visibility = front ? 'visible' : 'hidden';
            /* 벽 뒤에 있으면 지우지 않고 흐리게 — 어디 있었는지는 보이는 편이 낫다.
               펼쳐 둔 핀은 예외 — 위에서 내려다보면 벽에 붙은 핀이 벽 꼭대기에 걸려 가린 것으로 잡히곤 한다 */
            /* 찍은 자리 표시(spot — 사진 자세히 보기)는 벽에 가려도 흐리게 하지 않는다 — 이 화면은 그 자리 하나를 보여 주는 게 전부라
               벽 뒤라고 옅어지면 어디인지 안 보인다(2026-10-17 요청) */
            /* 파손 핀도 같다 — 퇴거 지도 · 정산에서 가장 중요한 자리라 벽 뒤(천장 전등 등)여도 또렷하게(2026-10-18) */
            const m = g.indices.length === 1 ? currentMarkers[g.indices[0]] : undefined;
            const alwaysShown =
              !!m && (m.kind === 'spot' || !!m.damage || (m.kind === 'label' && m.count != null && m.count > 0));
            el.style.opacity = occluded && !alwaysShown && g.key !== openKeyRef.current ? '0.28' : '';
          });
        },
      });
    } catch {
      /* WebGL 을 못 쓰는 환경 — 맵만 비고 화면은 그대로 쓴다 */
      canvas.remove();
      return;
    }
    sceneRef.current = scene;

    const ro = new ResizeObserver(() => {
      const next = size();
      scene.resize(next.w, next.h);
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      scene.dispose();
      canvas.remove();
      sceneRef.current = null;
    };
    /* room 은 참조가 바뀔 때만 다시 세우면 된다 */
  }, [room]);

  /* 핀만 바뀌었을 때는 씬을 다시 만들지 않고 좌표만 갈아 끼운다.
     방 이름표는 자리가 바뀌면(고른 방 이름표가 위쪽 끝으로) 뚝 옮기지 않고 미끄러져 간다 — 매 프레임 사이 자리를 넣어 준다 */
  const labelShown = useRef(new Map<string, SceneAnchor>());
  const labelTween = useRef(0);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const from = new Map(labelShown.current);
    const moving = markers.some((m, i) => {
      if (m.kind !== 'label') return false;
      const a = from.get(m.key);
      return !!a && (a.x !== anchors[i].x || a.y !== anchors[i].y || a.h !== anchors[i].h);
    });
    cancelAnimationFrame(labelTween.current);
    const frame = (k: number) => {
      const t = 1 - Math.pow(1 - k, 3);
      const next = anchors.map((a, i) => {
        const m = markers[i];
        if (m.kind !== 'label') return a;
        const f = from.get(m.key);
        const cur = f && k < 1
          ? { ...a, x: f.x + (a.x - f.x) * t, y: f.y + (a.y - f.y) * t, h: (f.h ?? 0) + ((a.h ?? 0) - (f.h ?? 0)) * t }
          : a;
        labelShown.current.set(m.key, cur);
        return cur;
      });
      scene.setAnchors(next);
    };
    if (!moving || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      frame(1);
      return;
    }
    const start = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / LABEL_MOVE_MS);
      frame(k);
      if (k < 1) labelTween.current = requestAnimationFrame(step);
    };
    step();
  });
  useEffect(() => () => cancelAnimationFrame(labelTween.current), []);

  /* 덮는 폭은 다가가기 전에 먼저 알려 둔다 (같은 렌더의 effect 는 위에서부터 돈다) */
  useEffect(() => {
    sceneRef.current?.setRightInset(rightInset);
  });

  /* 방 종류 버튼 — 그 방 구역으로 다가가거나(값) 집 전체로 돌아온다(null) */
  const focusKey = focus ? [focus.u0, focus.v0, focus.u1, focus.v1].map((n) => n.toFixed(3)).join(',') + (topDown ? ':top' : '') : '';
  const lastFocus = useRef('');
  useEffect(() => {
    const scene = sceneRef.current;
    const prev = lastFocus.current;
    lastFocus.current = focusKey;
    if (!scene) return;
    if (!focus) {
      /* 처음 뜰 때(고른 방이 없던 상태)는 건드리지 않는다 — 등장 회전과 카메라를 두고 다투면 끊겨 보인다 */
      if (prev) scene.focusOn(null);
      return;
    }
    const b = planBounds(room.plan);
    scene.focusOn(
      {
        x0: b.x0 + b.w * Math.min(focus.u0, focus.u1),
        y0: b.y0 + b.h * Math.min(focus.v0, focus.v1),
        x1: b.x0 + b.w * Math.max(focus.u0, focus.u1),
        y1: b.y0 + b.h * Math.max(focus.v0, focus.v1),
      },
      topDown,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  /* 고른 방만 남기고 나머지를 어둡게 덮는다 (덮는 색은 scene3d 의 DIM_TONE) */
  const hlKey = highlight ? [highlight.u0, highlight.v0, highlight.u1, highlight.v1].map((n) => n.toFixed(3)).join(',') : '';
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (!highlight) {
      scene.highlight(null);
      return;
    }
    const b = planBounds(room.plan);
    scene.highlight({
      x0: b.x0 + b.w * Math.min(highlight.u0, highlight.u1),
      y0: b.y0 + b.h * Math.min(highlight.v0, highlight.v1),
      x1: b.x0 + b.w * Math.max(highlight.u0, highlight.u1),
      y1: b.y0 + b.h * Math.max(highlight.v0, highlight.v1),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hlKey, room]);

  /* 핀을 눌러 썸네일을 펼치면(도면에서든 오른쪽 목록에서든) 그 핀 바로 위에서 축에 맞춰 내려다본다(2026-10-12 요청) —
     핀이 가운데보다 썸네일 높이의 절반만큼 아래에 와서 핀+썸네일 묶음이 화면 가운데에 온다. 접으면 원래 자리·각도로 */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const i = openKey ? markersRef.current.findIndex((m) => m.key === openKey) : -1;
    const a = i >= 0 ? anchorsRef.current[i] : undefined;
    /* 사진 없는 핀(파손·이의)은 썸네일이 없으니 핀 자체를 가운데로 */
    scene.focusPin(a ?? null, i >= 0 && markersRef.current[i].thumb ? THUMB_H / 2 : 0, !!a);
  }, [openKey]);

  /* "자세히보기" 로 확대·이동을 열고 닫을 때도 씬을 다시 세우지 않는다 */
  useEffect(() => {
    sceneRef.current?.setLockView(!zoomPan);
  }, [zoomPan]);

  /* 간추린 보기에서 숨은 핀을 고른 직후 한 프레임 동안 groups 와 markers 길이가 어긋나지 않게 맞춘다 */
  const groupsAligned =
    groups.reduce((n, g) => n + g.indices.length, 0) === markers.length &&
    groups.every((g) => g.indices.every((i) => markers[i] != null) && (g.indices.length > 1 || markers[g.indices[0]]?.key === g.key));
  const renderGroups = groupsAligned ? groups : buildGroups(null, 0, markers);

  return (
    <div ref={hostRef} className={styles.scene}>
      {renderGroups.map((g) => {
        const isCluster = g.indices.length > 1;
        const first = markers[g.indices[0]];
        if (!first) return null;
        const kind = isCluster ? 'count' : first.kind;
        /* 뭉친 무리 안에 새 사진 자리가 하나라도 있으면 무리에도 점을 단다 */
        const fresh = g.indices.some((i) => markers[i]?.fresh);
        /* 방 이름표 */
        if (!isCluster && kind === 'label') {
          const hasCount = first.count != null && first.count > 0;
          const content = (
            <>
              {first.label}
              {hasCount && (
                <span className={styles.roomLabelCount}>{first.count}</span>
              )}
            </>
          );
          /* 누를 수 있는 이름표 — 방을 고른다 */
          if (onLabelClick && first.labelId) {
            const id = first.labelId;
            return (
              <Pressable
                feedback="chip"
                key={g.key}
                ref={(el) => {
                  markerElRef.current[g.key] = el;
                }}
                className={`${styles.marker} ${styles.marker3d} ${styles.roomLabel} ${hasCount ? styles.roomLabelWithCount : ''} ${first.strong ? styles.roomLabelStrong : ''}`}
                onClick={() => onLabelClick(id)}
                aria-pressed={!!first.strong}
                aria-label={hasCount ? `${first.label}, 핀 ${first.count}개` : undefined}
              >
                {content}
              </Pressable>
            );
          }
          return (
            <span
              key={g.key}
              ref={(el) => {
                markerElRef.current[g.key] = el;
              }}
              className={`${styles.marker} ${styles.marker3d} ${styles.roomLabel} ${hasCount ? styles.roomLabelWithCount : ''} ${first.strong ? styles.roomLabelStrong : ''}`}
            >
              {content}
            </span>
          );
        }
        /* 찍은 자리 — 번호 없이 점 + 퍼지는 원, 그 위에 방 이름 말풍선(사진 자세히 보기, 2026-10-17) */
        if (!isCluster && kind === 'spot') {
          return (
            <span
              key={g.key}
              ref={(el) => {
                markerElRef.current[g.key] = el;
              }}
              className={`${styles.marker} ${styles.marker3d} ${styles.spot}`}
              {...motionAttrs(g.key, g.indices[0])}
            >
              <span className={styles.spotRing} aria-hidden />
              <span className={styles.spotCore} aria-hidden />
              {typeof first.label === 'string' && first.label && (
                <span className={styles.spotBubble}>{first.label}</span>
              )}
            </span>
          );
        }
        /* 누를 수 없는 주황 점 — 자리만 보여 준다 */
        if (!isCluster && kind === 'dot') {
          return (
            <span
              key={g.key}
              ref={(el) => {
                markerElRef.current[g.key] = el;
              }}
              className={`${styles.marker} ${styles.marker3d} ${fresh ? styles.dotNew : styles.dot} ${first.dim ? styles.dim : ''}`}
              {...motionAttrs(g.key, g.indices[0])}
              aria-hidden
            >
            </span>
          );
        }
        const label = isCluster ? g.indices.length : first.label;
        const dim = !isCluster && first.dim;
        /* 파손으로 판정한 자리는 빨간 핀 — 퇴거 기록 · 정산 지도 (2026-10-18) */
        const damage = !isCluster && kind === 'pin' && first.damage;
        const cls = [styles.marker, styles.marker3d, kind === 'count' ? styles.count : styles.pin, dim ? styles.dim : '', damage ? styles.pinDamage : '']
          .filter(Boolean)
          .join(' ');
        /* 핀은 Figma 스펙(16×20)보다 눈에 잘 띄게 살짝 키운 값 */
        const motion = motionAttrs(g.key, g.indices[0]);
        const style = { ...motion.style, ...(kind === 'count' ? { width: 25, height: 25 } : { width: 20, height: 25 }) };
        const inner =
          kind === 'count' ? (
            <>
              <img src="/icons/pin-large.svg" alt="" draggable={false} />
              <span className={styles.label}>{label}</span>
              {fresh && <NewDot className={styles.pinNew} />}
            </>
          ) : (
            <>
              <span className={styles.glyph} />
              <span className={styles.label}>{label}</span>
              {fresh && <NewDot className={styles.pinNew} />}
            </>
          );

        /* 사진이 붙은 핀: 한 번 누르면 썸네일로 펼쳐지고, 썸네일을 누르면 onPinClick(사진 보기).
           펼쳐도 핀 자리는 번호 동그라미로 남는다 — 어느 핀의 사진인지 보이게(2026-10-13 요청) */
        if (!isCluster && kind === 'pin' && first.thumb && openKey === g.key) {
          return (
            <Pressable
              feedback="card"
              key={g.key}
              ref={(el) => {
                markerElRef.current[g.key] = el;
              }}
              className={`${styles.marker} ${styles.marker3d} ${styles.openPin} ${damage ? styles.pinDamage : ''}`}
              onClick={() => onPinClick?.(first.label)}
              aria-label={`핀 ${first.label} 사진 보기`}
            >
              <span className={styles.openThumb}>
                <img src={first.thumb} alt="" draggable={false} />
              </span>
              <span className={styles.openLabel}>{first.label}</span>
            </Pressable>
          );
        }

        return !isCluster && kind === 'pin' && (onPinClick || first.thumb) ? (
          <Pressable
            feedback="icon"
            key={g.key}
            ref={(el) => {
              markerElRef.current[g.key] = el;
            }}
            className={cls}
            style={style}
            data-enter={motion['data-enter']}
            data-settle={motion['data-settle']}
            data-move={motion['data-move']}
            onClick={() => (first.thumb ? setOpenKey(g.key) : onPinClick?.(first.label))}
            aria-label={`핀 ${first.label}`}
          >
            {inner}
          </Pressable>
        ) : (
          <span
            key={g.key}
            ref={(el) => {
              markerElRef.current[g.key] = el;
            }}
            className={cls}
            style={style}
            data-enter={motion['data-enter']}
            data-settle={motion['data-settle']}
            data-move={motion['data-move']}
            aria-label={isCluster ? `핀 ${g.indices.length}개 뭉침 — 확대하면 나뉘어요` : undefined}
          >
            {inner}
          </span>
        );
      })}
    </div>
  );
}
