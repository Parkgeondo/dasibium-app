import type { Entrance, Point, RoomPlan } from '../../types/domain';

/** 도면 격자 간격 */
export const GRID = 18;
/** 내부 벽 끝을 외곽선에 붙이는 거리 */
export const SNAP_DIST = 30;

/** 편집 중인 점. Point 와 같지만 이름으로 의도를 드러낸다. */
export type EditablePoint = Point;

export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export const snapToGrid = (v: number): number => Math.round(v / GRID) * GRID;

/* ── 1. 스케치 정규화 ──────────────────────────────────────────────── */

/** Ramer–Douglas–Peucker — 흔들린 손그림의 점을 줄인다 */
export function rdp(pts: Point[], eps: number): Point[] {
  if (pts.length < 3) return pts.slice();
  let maxD = 0;
  let idx = 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abLen = Math.hypot(abx, aby) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((pts[i].x - a.x) * aby - (pts[i].y - a.y) * abx) / abLen;
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const l = rdp(pts.slice(0, idx + 1), eps);
    const r = rdp(pts.slice(idx), eps);
    return l.slice(0, -1).concat(r);
  }
  return [a, b];
}

/** 모든 선분을 수평·수직으로 꺾는다 */
export function orthogonalize(pts: Point[]): Point[] {
  if (pts.length < 2) return pts.slice();
  const out: Point[] = [{ x: pts[0].x, y: pts[0].y }];
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1];
    const p = pts[i];
    const dx = p.x - prev.x;
    const dy = p.y - prev.y;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    if (Math.abs(dx) >= Math.abs(dy)) out.push({ x: p.x, y: prev.y });
    else out.push({ x: prev.x, y: p.y });
  }
  return out;
}

export const quantize = (pts: Point[], g: number): Point[] =>
  pts.map((p) => ({ x: Math.round(p.x / g) * g, y: Math.round(p.y / g) * g }));

/** 같은 점·일직선 위의 불필요한 점을 걷어낸다 */
export function cleanPolyline(pts: EditablePoint[], closed: boolean): EditablePoint[] {
  let out: EditablePoint[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) out.push({ ...p });
  }
  if (closed && out.length > 1) {
    const f = out[0];
    const l = out[out.length - 1];
    if (f.x === l.x && f.y === l.y) out.pop();
  }

  const collinear = (a: Point, b: Point, c: Point) =>
    (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y);

  let changed = true;
  while (changed && out.length > 2) {
    changed = false;
    const n = out.length;
    const keep: EditablePoint[] = [];
    for (let i = 0; i < n; i++) {
      const a = out[(i - 1 + n) % n];
      const b = out[i];
      const c = out[(i + 1) % n];
      if (!closed && (i === 0 || i === n - 1)) {
        keep.push(b);
        continue;
      }
      if (collinear(a, b, c) && !b.pin) {
        changed = true;
        continue;
      }
      keep.push(b);
    }
    out = keep;
  }
  return out;
}

function processOutline(stroke: Point[]): EditablePoint[] {
  let pts = rdp(stroke, 9);
  pts = orthogonalize(pts);
  pts = quantize(pts, GRID);
  if (pts.length > 2) {
    const f = pts[0];
    const l = pts[pts.length - 1];
    /* 마지막 점이 시작점과 같은 축에 없으면 모서리 하나를 보태 닫는다 */
    if (l.x !== f.x && l.y !== f.y) pts.push({ x: f.x, y: l.y });
  }
  return cleanPolyline(pts, true);
}

export function polygonArea(poly: Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}

/** 내부 벽의 양 끝을 가까운 외곽선에 붙인다 */
export function snapWallEnds(wall: EditablePoint[], outline: Point[]): EditablePoint[] {
  const snapEnd = (endIdx: number, adjIdx: number) => {
    const e = wall[endIdx];
    const a = wall[adjIdx];
    const horizontal = e.y === a.y;
    let best: Point | null = null;
    let bestD = SNAP_DIST;
    const n = outline.length;
    for (let i = 0; i < n; i++) {
      const p = outline[i];
      const q = outline[(i + 1) % n];
      if (horizontal && p.x === q.x) {
        const yMin = Math.min(p.y, q.y);
        const yMax = Math.max(p.y, q.y);
        if (e.y >= yMin - GRID && e.y <= yMax + GRID) {
          const d = Math.abs(e.x - p.x);
          if (d < bestD) {
            bestD = d;
            best = { x: p.x, y: e.y };
          }
        }
      } else if (!horizontal && p.y === q.y) {
        const xMin = Math.min(p.x, q.x);
        const xMax = Math.max(p.x, q.x);
        if (e.x >= xMin - GRID && e.x <= xMax + GRID) {
          const d = Math.abs(e.y - p.y);
          if (d < bestD) {
            bestD = d;
            best = { x: e.x, y: p.y };
          }
        }
      }
    }
    if (best) {
      e.x = best.x;
      e.y = best.y;
    }
  };

  if (wall.length >= 2) {
    snapEnd(0, 1);
    snapEnd(wall.length - 1, wall.length - 2);
  }
  return wall;
}

export function wallLength(pts: Point[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
  return len;
}

function processWall(stroke: Point[], outline: Point[]): EditablePoint[] | null {
  let pts: EditablePoint[] = rdp(stroke, 9);
  pts = orthogonalize(pts);
  pts = quantize(pts, GRID);
  pts = cleanPolyline(pts, false);
  if (pts.length < 2) return null;
  pts = snapWallEnds(pts, outline);
  pts = cleanPolyline(pts, false);
  if (wallLength(pts) < GRID * 1.5) return null;
  return pts;
}

/**
 * 손그림 여러 획 → 도면.
 * 가장 넓은 획을 바깥 윤곽으로 보고, 나머지는 내부 벽으로 정리한다.
 * 너무 작거나 면적이 없으면 null — 호출 쪽에서 기본 사각형으로 대체한다.
 */
export function processSketch(strokes: Point[][]): RoomPlan | null {
  if (!strokes.length) return null;

  let outlineIdx = 0;
  let maxArea = -1;
  strokes.forEach((s, i) => {
    let x0 = 1e9;
    let y0 = 1e9;
    let x1 = -1e9;
    let y1 = -1e9;
    for (const p of s) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    const a = (x1 - x0) * (y1 - y0);
    if (a > maxArea) {
      maxArea = a;
      outlineIdx = i;
    }
  });

  const outline = processOutline(strokes[outlineIdx]);
  if (outline.length < 4 || Math.abs(polygonArea(outline)) < GRID * GRID * 4) return null;

  const walls: Point[][] = [];
  strokes.forEach((s, i) => {
    if (i === outlineIdx) return;
    const w = processWall(s, outline);
    if (w) walls.push(w);
  });

  return { outline, walls };
}

/** 아무렇게나 눌러도 다음 단계로 넘어가게 하는 기본 방 모양 */
export function defaultPlan(width: number, height: number): RoomPlan {
  const w = snapToGrid(Math.min(width * 0.62, 260));
  const h = snapToGrid(Math.min(height * 0.42, 220));
  const x = snapToGrid((width - w) / 2);
  const y = snapToGrid((height - h) / 2);
  return {
    outline: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
    walls: [],
  };
}

/* ── 2. 도면 좌표 변환 ─────────────────────────────────────────────── */

export interface PlanBounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w: number;
  h: number;
}

export function planBounds(plan: RoomPlan): PlanBounds {
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  const eat = (p: Point) => {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  };
  plan.outline.forEach(eat);
  plan.walls.forEach((w) => w.forEach(eat));
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

export interface PlanTransform {
  s: number;
  ox: number;
  oy: number;
  apply: (p: Point) => Point;
  invert: (p: Point) => Point;
}

/** 도면을 캔버스 가운데에 맞춰 넣는 변환 */
export function planTransform(
  plan: RoomPlan,
  pad: number,
  W: number,
  H: number,
): PlanTransform {
  const b = planBounds(plan);
  const s = Math.min((W - pad * 2) / Math.max(b.w, 1), (H - pad * 2) / Math.max(b.h, 1), 1.6);
  const ox = (W - b.w * s) / 2 - b.x0 * s;
  const oy = (H - b.h * s) / 2 - b.y0 * s;
  return {
    s,
    ox,
    oy,
    apply: (p) => ({ x: p.x * s + ox, y: p.y * s + oy }),
    invert: (p) => ({ x: (p.x - ox) / s, y: (p.y - oy) / s }),
  };
}

/* ── 3. 입구 ───────────────────────────────────────────────────────── */

export interface EntranceGeometry {
  a: Point;
  b: Point;
  mid: Point;
  /** 바깥쪽을 가리키는 단위 법선 */
  normal: Point;
}

export function entranceGeometry(
  plan: RoomPlan,
  entrance: Entrance,
  t: PlanTransform,
): EntranceGeometry {
  const n = plan.outline.length;
  const p = plan.outline[entrance.edge];
  const q = plan.outline[(entrance.edge + 1) % n];
  const halfW = GRID * 0.9;
  const ex = p.x + (q.x - p.x) * entrance.t;
  const ey = p.y + (q.y - p.y) * entrance.t;
  const len = dist(p, q) || 1;
  const ux = (q.x - p.x) / len;
  const uy = (q.y - p.y) / len;
  let nx = -uy;
  let ny = ux;
  if (pointInPolygon({ x: ex + nx * 3, y: ey + ny * 3 }, plan.outline)) {
    nx = -nx;
    ny = -ny;
  }
  return {
    a: t.apply({ x: ex - ux * halfW, y: ey - uy * halfW }),
    b: t.apply({ x: ex + ux * halfW, y: ey + uy * halfW }),
    mid: t.apply({ x: ex, y: ey }),
    normal: { x: nx, y: ny },
  };
}

/** 화면 좌표에서 가장 가까운 외곽 변을 골라 입구 위치로 삼는다 */
export function pickEntrance(
  plan: RoomPlan,
  px: number,
  py: number,
  t: PlanTransform,
): Entrance | null {
  const n = plan.outline.length;
  let best: Entrance | null = null;
  let bestD = 55;
  for (let i = 0; i < n; i++) {
    const p = t.apply(plan.outline[i]);
    const q = t.apply(plan.outline[(i + 1) % n]);
    const vx = q.x - p.x;
    const vy = q.y - p.y;
    const L2 = vx * vx + vy * vy;
    if (L2 < 1) continue;
    let tt = ((px - p.x) * vx + (py - p.y) * vy) / L2;
    /* 변의 끝에 딱 붙지 않게 가운데 쪽으로 가둔다 */
    tt = Math.max(0.12, Math.min(0.88, tt));
    const cx = p.x + vx * tt;
    const cy = p.y + vy * tt;
    const d = Math.hypot(px - cx, py - cy);
    if (d < bestD) {
      bestD = d;
      best = { edge: i, t: tt };
    }
  }
  return best;
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const L2 = vx * vx + vy * vy;
  if (L2 < 1e-9) return dist(p, a);
  let t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / L2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
}
