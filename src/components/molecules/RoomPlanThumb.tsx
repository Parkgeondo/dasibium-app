import { planBounds } from '../../features/room-draw/geometry';
import type { DrawnRoom } from '../../types/domain';
import styles from './RoomPlanThumb.module.css';

/** 현관 틈의 폭 (도면 단위 — 직접 그리기 격자 18 기준 한 칸 남짓) */
const DOOR = 20;

/**
 * 방 구조를 위에서 내려다본 평면 썸네일.
 * 3D 그림 한 장을 돌려쓰던 자리에, 그 방의 실제 도면(외곽·내벽·현관)을 선으로 그린다 —
 * 원룸·투룸·ㄱ자 방이 카드마다 달라 보여야 "어느 구조를 고르는지"가 읽힌다.
 */
export function RoomPlanThumb({ room, className = '' }: { room: DrawnRoom; className?: string }) {
  const { plan, entrance } = room;
  const b = planBounds(plan);
  const pad = 10;
  const pts = plan.outline;

  /* 현관이 있는 변은 가운데를 끊어 두 토막으로 그린다 */
  const edges = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    if (!entrance || entrance.edge !== i) return [[p, q]];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    const c = { x: p.x + (q.x - p.x) * entrance.t, y: p.y + (q.y - p.y) * entrance.t };
    const a = { x: c.x - ux * (DOOR / 2), y: c.y - uy * (DOOR / 2) };
    const z = { x: c.x + ux * (DOOR / 2), y: c.y + uy * (DOOR / 2) };
    return [
      [p, a],
      [z, q],
    ];
  });
  const door = (() => {
    if (!entrance) return null;
    const p = pts[entrance.edge];
    const q = pts[(entrance.edge + 1) % pts.length];
    return { x: p.x + (q.x - p.x) * entrance.t, y: p.y + (q.y - p.y) * entrance.t };
  })();

  return (
    <svg
      className={`${styles.thumb} ${className}`}
      viewBox={`${b.x0 - pad} ${b.y0 - pad} ${b.w + pad * 2} ${b.h + pad * 2}`}
      role="img"
      aria-label="방 구조 평면도"
    >
      <polygon className={styles.floor} points={pts.map((p) => `${p.x},${p.y}`).join(' ')} />
      {plan.walls.map((w, i) => (
        <polyline key={`w${i}`} className={styles.inner} points={w.map((p) => `${p.x},${p.y}`).join(' ')} />
      ))}
      {edges.flat().map(([p, q], i) => (
        <line key={`o${i}`} className={styles.outer} x1={p.x} y1={p.y} x2={q.x} y2={q.y} />
      ))}
      {door && <circle className={styles.door} cx={door.x} cy={door.y} r={8} />}
    </svg>
  );
}
