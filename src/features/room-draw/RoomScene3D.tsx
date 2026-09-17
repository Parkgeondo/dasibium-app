import { useEffect, useRef } from 'react';
import type { Entrance, RoomPlan } from '../../types/domain';
import { createRoomScene, type RoomScene } from './scene3d';

/**
 * 3D 확인 단계. three.js 를 쓰는 유일한 곳이라
 * RoomDrawer 에서 lazy 로 불러 초기 번들에 안 들어가게 한다.
 */
export default function RoomScene3D({
  plan,
  entrance,
}: {
  plan: RoomPlan;
  entrance: Entrance | null;
}) {
  const hostRef = useRef<HTMLDivElement>(null);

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
    host.appendChild(canvas);

    let scene: RoomScene | null = null;
    try {
      scene = createRoomScene(canvas, plan, entrance, r.width, r.height);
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
      canvas.remove();
    };
  }, [plan, entrance]);

  return <div ref={hostRef} style={{ width: '100%', height: '100%' }} />;
}
