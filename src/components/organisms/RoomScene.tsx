import { useEffect, useRef, useState } from 'react';
import { createRoomScene, WALL_H } from '../../features/room-draw/scene3d';
import type { RoomScene as Scene, SceneAnchor } from '../../features/room-draw/scene3d';
import { planBounds } from '../../features/room-draw/geometry';
import { DEFAULT_ROOM } from '../../data/mock';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { RoomMapMarker } from './roomMapTypes';
import styles from './RoomMap.module.css';

/** 렌더링 단위 하나 — 핀 낱개거나, 실제로 가까운 핀들이 뭉친 것 */
interface MarkerGroup {
  key: string;
  /** markers/anchors 배열 안의 인덱스들 */
  indices: number[];
}

/** 핀 두 개의 실제 3D 거리(도면 단위) — 화면 좌표가 아니라 도면 좌표+높이로 잰다 */
function anchorDistance(a: SceneAnchor, b: SceneAnchor): number {
  return Math.hypot(a.x - b.x, (a.h ?? 0) * WALL_H - (b.h ?? 0) * WALL_H, a.y - b.y);
}

/**
 * 핀끼리 "실제" 거리 기준으로 묶는다 — 화면 좌표가 아니라 도면상 3D 거리를 쓰므로,
 * 카메라를 돌리다가 우연히 겹쳐 보이는 것과는 무관하고 오직 확대 수준(worldThreshold)에만 반응한다.
 * `anchors` 가 없으면(첫 렌더) 낱개로 시작한다.
 */
function buildGroups(
  anchors: SceneAnchor[] | null,
  worldThreshold: number,
  markers: RoomMapMarker[],
): MarkerGroup[] {
  const groups: MarkerGroup[] = [];
  const pinIdx: number[] = [];
  markers.forEach((m, i) => {
    if (m.kind === 'pin') pinIdx.push(i);
    else groups.push({ key: m.key, indices: [i] });
  });

  /* markers 가 막 바뀐 프레임엔 3D 쪽 anchors 가 아직 이전 개수일 수 있다
     (markersRef 는 렌더마다 바로 갱신되지만 setAnchors 는 effect 로 한 박자 늦게 돈다) —
     그 사이엔 좌표 없는 핀은 낱개로 두고, 다음 프레임에 다시 뭉친다. */
  if (!anchors || pinIdx.some((i) => !anchors[i])) {
    pinIdx.forEach((i) => groups.push({ key: markers[i].key, indices: [i] }));
    return groups;
  }

  /* union-find: worldThreshold 안으로 붙는 핀은 사슬로 이어 같은 뭉치가 된다 */
  const parent = new Map<number, number>(pinIdx.map((i) => [i, i]));
  const find = (x: number): number => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (parent.get(c) !== r) {
      const next = parent.get(c)!;
      parent.set(c, r);
      c = next;
    }
    return r;
  };
  for (let a = 0; a < pinIdx.length; a++) {
    for (let b = a + 1; b < pinIdx.length; b++) {
      const i = pinIdx[a];
      const j = pinIdx[b];
      if (anchorDistance(anchors[i], anchors[j]) < worldThreshold) {
        const ri = find(i);
        const rj = find(j);
        if (ri !== rj) parent.set(ri, rj);
      }
    }
  }
  const byRoot = new Map<number, number[]>();
  pinIdx.forEach((i) => {
    const root = find(i);
    if (!byRoot.has(root)) byRoot.set(root, []);
    byRoot.get(root)!.push(i);
  });
  byRoot.forEach((idxs) => {
    const key =
      idxs.length > 1
        ? `cluster-${idxs
            .map((i) => markers[i].label)
            .sort()
            .join('-')}`
        : markers[idxs[0]].key;
    groups.push({ key, indices: idxs });
  });
  return groups;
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
export default function RoomScene({
  markers,
  onPinClick,
  onPick,
  zoomPan = false,
}: {
  markers: RoomMapMarker[];
  onPinClick?: (no: number | string) => void;
  /** 도면을 눌러 자리를 고를 때 — 바운딩 박스 안의 0~1 비율 + 누른 높이 */
  onPick?: (at: { u: number; v: number; h: number }) => void;
  /** 확대(휠/핀치)·이동(가운데버튼 드래그/두 손가락) 을 열지 — "자세히보기" 로 커졌을 때 */
  zoomPan?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const markerElRef = useRef<Record<string, HTMLElement | null>>({});
  const sceneRef = useRef<Scene | null>(null);
  const drawn = useAppStore((s) => activeTenant(s).room);
  const [groups, setGroups] = useState<MarkerGroup[]>(() => buildGroups(null, 0, markers));
  const groupSigRef = useRef(groupSignature(groups));

  /* 씬을 다시 세우지 않고도 최신 값을 쓰도록 ref 로 들고 있는다 */
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const markersRef = useRef(markers);
  markersRef.current = markers;
  const zoomPanRef = useRef(zoomPan);
  zoomPanRef.current = zoomPan;

  const room = drawn ?? DEFAULT_ROOM;

  /* 핀 구성 자체가 바뀌면(개수·위치) 뭉침도 낱개로 되돌려 다음 프레임에 새로 뭉치게 한다 */
  useEffect(() => {
    const next = buildGroups(null, 0, markers);
    groupSigRef.current = groupSignature(next);
    setGroups(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers]);

  /* 마커의 도면 좌표 — 0~1 비율을 도면 바운딩 박스 안으로 편다 */
  const anchors: SceneAnchor[] = markers.map((m) => {
    const b = planBounds(room.plan);
    return { x: b.x0 + b.w * m.u, y: b.y0 + b.h * m.v, h: m.h };
  });
  /* onAnchors 클로저는 씬 생성 시 한 번만 만들어지므로 최신 anchors 는 ref 로 전달한다 */
  const anchorsRef = useRef(anchors);
  anchorsRef.current = anchors;

  /* 씬은 도면이 바뀔 때만 다시 만든다 */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const size = () => ({
      w: host.clientWidth || 345,
      h: host.clientHeight || 195,
    });
    const { w, h } = size();

    /* 캔버스는 매번 새로 만든다 — dispose 때 WebGL 컨텍스트를 놓아 주는데,
       한 번 잃은 캔버스에는 컨텍스트를 다시 붙일 수 없기 때문이다 */
    const canvas = document.createElement('canvas');
    canvas.className = styles.canvas;
    host.insertBefore(canvas, host.firstChild);

    let scene: Scene;
    try {
      scene = createRoomScene(canvas, room.plan, room.entrance, w, h, {
        preset: 'card',
        lockView: !zoomPanRef.current,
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

          nextGroups.forEach((g) => {
            const el = markerElRef.current[g.key];
            /* markers 가 막 늘어난 프레임엔 이 인덱스의 좌표가 아직 없을 수 있다 — 다음 프레임에 다시 맞춘다 */
            if (!el || g.indices.some((i) => !points[i])) return;
            const xs = g.indices.map((i) => points[i].x);
            const ys = g.indices.map((i) => points[i].y);
            const x = xs.reduce((a, b) => a + b, 0) / xs.length;
            const y = ys.reduce((a, b) => a + b, 0) / ys.length;
            /* 뭉치는 배지처럼 가운데 기준, 낱개 핀은 물방울 끝(아래)이 자리를 가리킨다 */
            const isPin = g.indices.length === 1 && currentMarkers[g.indices[0]].kind === 'pin';
            const anchor = isPin ? '-50%, -100%' : '-50%, -50%';
            el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(${anchor})`;
            const front = g.indices.some((i) => points[i].front);
            const occluded = g.indices.every((i) => points[i].occluded);
            el.style.visibility = front ? 'visible' : 'hidden';
            /* 벽 뒤에 있으면 지우지 않고 흐리게 — 어디 있었는지는 보이는 편이 낫다 */
            el.style.opacity = occluded ? '0.28' : '';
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

  /* 핀만 바뀌었을 때는 씬을 다시 만들지 않고 좌표만 갈아 끼운다 */
  useEffect(() => {
    sceneRef.current?.setAnchors(anchors);
  });

  /* "자세히보기" 로 확대·이동을 열고 닫을 때도 씬을 다시 세우지 않는다 */
  useEffect(() => {
    sceneRef.current?.setLockView(!zoomPan);
  }, [zoomPan]);

  return (
    <div ref={hostRef} className={styles.scene}>
      {groups.map((g) => {
        const isCluster = g.indices.length > 1;
        const first = markers[g.indices[0]];
        if (!first) return null;
        const kind = isCluster ? 'count' : first.kind;
        const label = isCluster ? g.indices.length : first.label;
        const dim = !isCluster && first.dim;
        const cls = [styles.marker, styles.marker3d, kind === 'count' ? styles.count : styles.pin, dim ? styles.dim : '']
          .filter(Boolean)
          .join(' ');
        /* 핀은 Figma 스펙(16×20)보다 눈에 잘 띄게 살짝 키운 값 */
        const style = kind === 'count' ? { width: 25, height: 25 } : { width: 20, height: 25 };
        const inner =
          kind === 'count' ? (
            <>
              <img src="/icons/pin-large.svg" alt="" draggable={false} />
              <span className={styles.label}>{label}</span>
            </>
          ) : (
            <>
              <span className={styles.glyph} />
              <span className={styles.label}>{label}</span>
            </>
          );

        return !isCluster && kind === 'pin' && onPinClick ? (
          <button
            key={g.key}
            ref={(el) => {
              markerElRef.current[g.key] = el;
            }}
            type="button"
            className={cls}
            style={style}
            onClick={() => onPinClick(first.label)}
            aria-label={`핀 ${first.label}`}
          >
            {inner}
          </button>
        ) : (
          <span
            key={g.key}
            ref={(el) => {
              markerElRef.current[g.key] = el;
            }}
            className={cls}
            style={style}
            aria-label={isCluster ? `핀 ${g.indices.length}개 뭉침 — 확대하면 나뉘어요` : undefined}
          >
            {inner}
          </span>
        );
      })}
    </div>
  );
}
