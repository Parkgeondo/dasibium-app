import type { Point, RoomPlan } from '../../types/domain';
import {
  GRID,
  cleanPolyline,
  dist,
  distToSegment,
  snapToGrid,
  snapWallEnds,
  wallLength,
  type PlanTransform,
} from './geometry';

/**
 * 무엇을 잡았는지.
 * ov 외곽 꼭짓점 · oe 외곽 변 · wv 내부 벽 꼭짓점 · we 내부 벽 몸통
 */
export type Hit =
  | { type: 'ov'; i: number }
  | { type: 'oe'; i: number }
  | { type: 'wv'; w: number; i: number }
  | { type: 'we'; w: number; i: number };

/** 화면 좌표에서 잡을 수 있는 것을 찾는다. 꼭짓점이 변보다 우선한다. */
export function planHitTest(
  plan: RoomPlan,
  px: number,
  py: number,
  t: PlanTransform,
): Hit | null {
  const sp = { x: px, y: py };

  for (let i = 0; i < plan.outline.length; i++) {
    if (dist(sp, t.apply(plan.outline[i])) < 17) return { type: 'ov', i };
  }
  for (let wi = 0; wi < plan.walls.length; wi++) {
    const w = plan.walls[wi];
    for (let i = 0; i < w.length; i++) {
      if (dist(sp, t.apply(w[i])) < 15) return { type: 'wv', w: wi, i };
    }
  }

  const n = plan.outline.length;
  for (let i = 0; i < n; i++) {
    const a = t.apply(plan.outline[i]);
    const b = t.apply(plan.outline[(i + 1) % n]);
    if (distToSegment(sp, a, b) < 13) return { type: 'oe', i };
  }
  for (let wi = 0; wi < plan.walls.length; wi++) {
    const w = plan.walls[wi];
    for (let i = 0; i < w.length - 1; i++) {
      const a = t.apply(w[i]);
      const b = t.apply(w[i + 1]);
      if (distToSegment(sp, a, b) < 13) return { type: 'we', w: wi, i };
    }
  }
  return null;
}

const isStraightVertex = (prev: Point, v: Point, next: Point) =>
  (prev.y === v.y && next.y === v.y) || (prev.x === v.x && next.x === v.x);

/** 변 위에서 끝에 너무 붙지 않는 지점을 격자에 맞춰 고른다 */
function pointOnEdgeSnapped(a: Point, b: Point, p: Point): Point | null {
  if (a.y === b.y) {
    const lo = Math.min(a.x, b.x) + GRID;
    const hi = Math.max(a.x, b.x) - GRID;
    if (lo > hi) return null;
    return { x: Math.max(lo, Math.min(hi, snapToGrid(p.x))), y: a.y };
  }
  const lo = Math.min(a.y, b.y) + GRID;
  const hi = Math.max(a.y, b.y) - GRID;
  if (lo > hi) return null;
  return { x: a.x, y: Math.max(lo, Math.min(hi, snapToGrid(p.y))) };
}

/** 벽을 탭하면 그 자리에 조절점을 하나 심는다 */
export function insertPinnedVertex(plan: RoomPlan, hit: Hit, wp: Point): boolean {
  if (hit.type === 'oe') {
    const O = plan.outline;
    const np = pointOnEdgeSnapped(O[hit.i], O[(hit.i + 1) % O.length], wp);
    if (np) {
      O.splice(hit.i + 1, 0, { ...np, pin: true });
      return true;
    }
  } else if (hit.type === 'we') {
    const w = plan.walls[hit.w];
    const np = pointOnEdgeSnapped(w[hit.i], w[hit.i + 1], wp);
    if (np) {
      w.splice(hit.i + 1, 0, { ...np, pin: true });
      return true;
    }
  }
  return false;
}

/* ── 드래그 준비 ──────────────────────────────────────────────────
   일직선 위의 점을 잡아 끌면 ㄷ자 요철이 생기도록 코너 점을 미리 벌려 둔다.
   그래야 직교(수평·수직)를 유지한 채로 모양이 바뀐다.
   ───────────────────────────────────────────────────────────────── */

function notchPoints(v: Point, prev: Point): Point[] {
  const g = GRID;
  if (prev.y === v.y) {
    const d = Math.sign(v.x - prev.x) || 1;
    return [
      { x: v.x - d * g, y: v.y },
      { x: v.x - d * g, y: v.y },
      { x: v.x + d * g, y: v.y },
      { x: v.x + d * g, y: v.y },
    ];
  }
  const d = Math.sign(v.y - prev.y) || 1;
  return [
    { x: v.x, y: v.y - d * g },
    { x: v.x, y: v.y - d * g },
    { x: v.x, y: v.y + d * g },
    { x: v.x, y: v.y + d * g },
  ];
}

function prepareOutlineEdge(plan: RoomPlan, i: number): Hit {
  let O = plan.outline;
  const n = O.length;
  /* 잡은 변이 (1,2)가 되도록 배열을 돌린다 */
  const k = (i - 1 + n) % n;
  if (k) {
    O = O.slice(k).concat(O.slice(0, k));
    plan.outline = O;
  }
  let ei = 1;
  const a = O[1];
  const b = O[2];
  const prev = O[0];
  const next = O[3];
  const horizontal = a.y === b.y;
  if (horizontal ? next.y === b.y : next.x === b.x) O.splice(3, 0, { x: b.x, y: b.y });
  if (horizontal ? prev.y === a.y : prev.x === a.x) {
    O.splice(1, 0, { x: a.x, y: a.y });
    ei = 2;
  }
  return { type: 'oe', i: ei };
}

function prepareWallEdge(plan: RoomPlan, wi: number, i: number): Hit {
  const w = plan.walls[wi];
  const a = w[i];
  const b = w[i + 1];
  const horizontal = a.y === b.y;
  if (i + 2 < w.length) {
    const next = w[i + 2];
    if (horizontal ? next.y === b.y : next.x === b.x) w.splice(i + 2, 0, { x: b.x, y: b.y });
  }
  if (i - 1 >= 0) {
    const prev = w[i - 1];
    if (horizontal ? prev.y === a.y : prev.x === a.x) {
      w.splice(i, 0, { x: a.x, y: a.y });
      i += 1;
    }
  }
  return { type: 'we', w: wi, i };
}

export function prepareDrag(plan: RoomPlan, hit: Hit): Hit {
  if (hit.type === 'ov') {
    const O = plan.outline;
    const n = O.length;
    if (isStraightVertex(O[(hit.i - 1 + n) % n], O[hit.i], O[(hit.i + 1) % n])) {
      const pts = notchPoints(O[hit.i], O[(hit.i - 1 + n) % n]);
      O.splice(hit.i, 1, ...pts);
      return { type: 'oe', i: hit.i + 1 };
    }
    return hit;
  }
  if (hit.type === 'wv') {
    const w = plan.walls[hit.w];
    if (hit.i > 0 && hit.i < w.length - 1 && isStraightVertex(w[hit.i - 1], w[hit.i], w[hit.i + 1])) {
      const pts = notchPoints(w[hit.i], w[hit.i - 1]);
      w.splice(hit.i, 1, ...pts);
      return { type: 'we', w: hit.w, i: hit.i + 1 };
    }
    return hit;
  }
  if (hit.type === 'oe') return prepareOutlineEdge(plan, hit.i);
  return prepareWallEdge(plan, hit.w, hit.i);
}

/** 직교를 유지하며 꼭짓점을 옮긴다 — 이웃이 공유하는 축도 같이 움직인다 */
function moveRectVertex(pts: Point[], i: number, wx: number, wy: number, closed: boolean) {
  const n = pts.length;
  const v = pts[i];
  const prev = closed ? pts[(i - 1 + n) % n] : i > 0 ? pts[i - 1] : null;
  const next = closed ? pts[(i + 1) % n] : i < n - 1 ? pts[i + 1] : null;
  if (prev) {
    if (prev.y === v.y) prev.y = wy;
    else prev.x = wx;
  }
  if (next) {
    if (next.y === v.y) next.y = wy;
    else next.x = wx;
  }
  v.x = wx;
  v.y = wy;
}

export function applyEdit(plan: RoomPlan, hit: Hit, wx: number, wy: number) {
  const O = plan.outline;
  const n = O.length;

  if (hit.type === 'ov') {
    moveRectVertex(O, hit.i, wx, wy, true);
  } else if (hit.type === 'oe') {
    const a = O[hit.i];
    const b = O[(hit.i + 1) % n];
    if (a.y === b.y) {
      a.y = wy;
      b.y = wy;
    } else {
      a.x = wx;
      b.x = wx;
    }
  } else if (hit.type === 'wv') {
    const w = plan.walls[hit.w];
    if (hit.i === 0 || hit.i === w.length - 1) {
      /* 끝점은 벽이 뻗은 방향으로만 늘이고 줄인다 */
      const adj = w[hit.i === 0 ? 1 : w.length - 2];
      const v = w[hit.i];
      if (adj.y === v.y) v.x = wx;
      else v.y = wy;
    } else {
      moveRectVertex(w, hit.i, wx, wy, false);
    }
  } else {
    const w = plan.walls[hit.w];
    const a = w[hit.i];
    const b = w[hit.i + 1];
    if (a.y === b.y) {
      a.y = wy;
      b.y = wy;
    } else {
      a.x = wx;
      b.x = wx;
    }
  }
}

/** 드래그가 끝나면 도면을 다시 정리한다. 구조가 바뀌었으니 입구는 비운다. */
export function finishEdit(plan: RoomPlan): RoomPlan {
  const outline = cleanPolyline(plan.outline, true);
  const walls = plan.walls
    .map((w) => cleanPolyline(w, false))
    .map((w) => (w.length >= 2 ? snapWallEnds(w, outline) : w))
    .map((w) => cleanPolyline(w, false))
    .filter((w) => w.length >= 2 && wallLength(w) >= GRID);
  return { outline, walls };
}
