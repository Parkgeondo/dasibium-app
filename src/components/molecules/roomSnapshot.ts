import type { DrawnRoom } from '../../types/domain';

/* 같은 방은 한 번만 찍는다 — 목록을 오가도 다시 렌더하지 않는다 */
const cache = new WeakMap<DrawnRoom, Promise<string>>();
/* WebGL 컨텍스트를 한꺼번에 여러 개 열지 않게 한 장씩 차례로 */
let queue: Promise<unknown> = Promise.resolve();

/**
 * 방 도면을 상세 화면과 같은 3D(카드 프리셋)로 한 장 찍어 PNG 주소로 돌려준다.
 * 목록 썸네일용 — three.js 는 여기서 처음 필요할 때 불러온다.
 */
export function roomSnapshot(room: DrawnRoom, size: number): Promise<string> {
  const hit = cache.get(room);
  if (hit) return hit;
  const job = queue.then(async () => {
    const [{ createRoomScene }, { floorPatches }] = await Promise.all([
      import('../../features/room-draw/scene3d'),
      import('../../features/room-assemble/model'),
    ]);
    const canvas = document.createElement('canvas');
    let url = '';
    const scene = createRoomScene(canvas, room.plan, room.entrance, size, size, {
      preset: 'card',
      interactive: false,
      lockView: true,
      /* 정사각 썸네일 — 카드(가로로 긴 칸)보다 꽉 채운다 */
      fill: 0.8,
      floors: floorPatches(room),
      upper: room.upper ? { plan: room.upper.plan, slabs: room.upper.slabs } : undefined,
      stairs: room.upper ? room.stairs : undefined,
      /* 첫 그림을 그린 바로 그 순간에 떠야 빈 캔버스가 안 나온다 */
      onFirstDraw: () => {
        url = canvas.toDataURL('image/png');
      },
    });
    scene.dispose();
    if (!url) throw new Error('snapshot');
    return url;
  });
  queue = job.catch(() => undefined);
  cache.set(room, job);
  return job;
}
