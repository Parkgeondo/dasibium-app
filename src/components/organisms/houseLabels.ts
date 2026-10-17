import { GRID, planBounds } from '../../features/room-draw/geometry';
import type { DrawnRoom } from '../../types/domain';
import { toCardPercent } from './RoomMap';

/**
 * 집의 방마다 이름표 자리 — 카드 % 좌표(RoomMap labels 와 같은 좌표계), 방 가운데.
 * 조립으로 만든 집(방 구획이 있는 집)만 — 손으로 그린 옛 도면이면 빈 목록.
 */
export function houseLabels(room: DrawnRoom | null | undefined): { text: string; x: number; y: number }[] {
  const pieces = (room?.rooms ?? []).filter((r) => r.kind !== 'stair');
  if (!room || !pieces.length) return [];
  const b = planBounds(room.plan);
  const seen = new Set<string>();
  return pieces
    .filter((r) => (seen.has(r.name) ? false : (seen.add(r.name), true)))
    .map((r) => {
      const c = toCardPercent(((r.x + r.w / 2) * GRID - b.x0) / b.w, ((r.y + r.h / 2) * GRID - b.y0) / b.h);
      return { text: r.name, x: c.x, y: c.y };
    });
}
