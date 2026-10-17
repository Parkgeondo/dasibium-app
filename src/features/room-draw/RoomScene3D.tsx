import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Entrance, FloorPatch, RoomPlan } from '../../types/domain';
import { createRoomScene, type RoomScene, type RoomSceneOptions, type ScenePoint } from './scene3d';
import styles from './RoomScene3D.module.css';

export interface SceneLabel {
  text: string;
  /** 도면 좌표 (방 가운데) */
  x: number;
  y: number;
  /** 벽 높이 대비 이름표 높이 — 기본 1.1(1층 벽 꼭대기 조금 위), 2층 방은 더 위 */
  h?: number;
}

/**
 * 3D 확인 단계. three.js 를 쓰는 유일한 곳이라
 * 조립·도면 사진 화면에서 lazy 로 불러 초기 번들에 안 들어가게 한다.
 * labels 를 주면 방 가운데 바닥에 방 이름을 띄운다 — 돌려도 따라다니고, 벽 뒤로 가면 흐려진다.
 */
export default function RoomScene3D({
  plan,
  entrance,
  labels = [],
  floors,
  build = false,
  buildImage,
  frontView = false,
  upper,
  stairs,
  floorView = 'all',
}: {
  plan: RoomPlan;
  entrance: Entrance | null;
  labels?: SceneLabel[];
  /** 방별 바닥 재질 (조립으로 만든 집) */
  floors?: FloorPatch[];
  /** 2D 평면에서 3D 로 솟아오르는 조립 애니메이션으로 시작 */
  build?: boolean;
  /** 조립 애니메이션 첫 장면에 깔 그림 (방문 단계 화면을 떠낸 것) */
  buildImage?: RoomSceneOptions['buildImage'];
  /** 정면에서 비스듬히 본다 */
  frontView?: boolean;
  /** 복층 위층 */
  upper?: RoomSceneOptions['upper'];
  /** 복층 계단 */
  stairs?: RoomSceneOptions['stairs'];
  /** 복층 — 전체 / 1층만 / 2층만 (안 보는 층은 거의 투명하게) */
  floorView?: 'all' | 'lower' | 'upper';
}) {
  const sceneRef = useRef<RoomScene | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [points, setPoints] = useState<ScenePoint[]>([]);
  /* 조립 애니메이션 중에는 이름표를 감춘다 — 위에서 볼 땐 원근 때문에 방 밖으로 떠 보인다 */
  const [labelsOn, setLabelsOn] = useState(!build);
  /* 조립이면 첫 그림이 그려진 뒤 캔버스를 페이드인 — 2D 평면에서 끊김 없이 넘어가게 */
  const [shown, setShown] = useState(!build);
  /* 멀리서 보면 이름표끼리 겹친다 — 겹치는 것 중 뒤 순서(작은 방·벽 뒤)를 숨긴다 */
  const labelEls = useRef<(HTMLSpanElement | null)[]>([]);
  const [crowded, setCrowded] = useState('');
  useLayoutEffect(() => {
    const order = labels
      .map((_, i) => i)
      .sort((a, b) => Number(points[a]?.occluded ?? 0) - Number(points[b]?.occluded ?? 0));
    const placed: DOMRect[] = [];
    const hide: number[] = [];
    for (const i of order) {
      const el = labelEls.current[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const hit = placed.some((p) => r.left < p.right + 2 && r.right > p.left - 2 && r.top < p.bottom + 2 && r.bottom > p.top - 2);
      if (hit) hide.push(i);
      else placed.push(r);
    }
    const key = hide.sort((a, b) => a - b).join(',');
    setCrowded((prev) => (prev === key ? prev : key));
  }, [points, labels, labelsOn]);
  const crowdedSet = new Set(crowded ? crowded.split(',').map(Number) : []);
  useEffect(() => {
    if (!build) return;
    const id = window.setTimeout(() => setLabelsOn(true), 1700);
    return () => window.clearTimeout(id);
  }, [build]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const r = host.getBoundingClientRect();

    /* 캔버스는 매번 새로 만든다 — dispose 때 WebGL 컨텍스트를 놓아 주는데,
       한 번 잃은 캔버스에는 컨텍스트를 다시 붙일 수 없기 때문이다 */
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.prepend(canvas);

    let scene: RoomScene | null = null;
    try {
      scene = createRoomScene(canvas, plan, entrance, r.width, r.height, {
        /* 벽 꼭대기보다 살짝 위에 띄운다 — 바닥에 두면 앞쪽 벽에 가려 대부분 흐려진다 */
        anchors: labels.map((l) => ({ x: l.x, y: l.y, h: l.h ?? 1.1 })),
        onAnchors: (pts) => setPoints(pts),
        floors,
        build,
        buildImage,
        frontView,
        upper,
        stairs,
        onFirstDraw: () => setShown(true),
      });
      sceneRef.current = scene;
      if (floorViewRef.current !== 'all') scene.setFloorView(floorViewRef.current);
    } catch {
      /* WebGL 을 못 쓰는 환경 — 3D 만 비고 나머지 흐름은 그대로 간다 */
      canvas.remove();
      return;
    }

    const ro = new ResizeObserver(() => {
      const next = host.getBoundingClientRect();
      scene?.resize(next.width, next.height);
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      scene?.dispose();
      sceneRef.current = null;
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, entrance, upper, stairs]);

  /* 층 보기 — 씬은 그대로 두고 흐리기만 바꾼다 */
  const floorViewRef = useRef(floorView);
  floorViewRef.current = floorView;
  useEffect(() => {
    sceneRef.current?.setFloorView(floorView);
  }, [floorView]);

  /* 이름표 목록이 바뀌면(층 보기·켜기/끄기) 좌표만 갈아 끼운다 */
  const labelKey = labels.map((l) => `${l.text}@${l.x},${l.y},${l.h ?? ''}`).join('|');
  useEffect(() => {
    sceneRef.current?.setAnchors(labels.map((l) => ({ x: l.x, y: l.y, h: l.h ?? 1.1 })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelKey]);

  return (
    <div ref={hostRef} className={`${styles.host} ${shown ? styles.shown : styles.hidden} ${build ? styles.solid : ''}`}>
      {labelsOn && labels.map((l, i) => {
        const p = points[i];
        if (!p || !p.front) return null;
        return (
          <span
            key={`${l.text}-${i}`}
            ref={(el) => {
              labelEls.current[i] = el;
            }}
            className={`${styles.label} ${p.occluded ? styles.occluded : ''} ${crowdedSet.has(i) ? styles.crowded : ''}`}
            style={{ left: p.x, top: p.y }}
          >
            {l.text}
          </span>
        );
      })}
    </div>
  );
}
