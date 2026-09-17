import type { Entrance, Point, RoomPlan } from '../../types/domain';
import { entranceGeometry, type PlanTransform } from './geometry';
import type { Hit } from './edit';

/* 도면 색 — 캔버스라 CSS 변수를 못 읽는다. tokens.ts 와 결이 맞게 잡아 뒀다. */
const INK = '#14181f';
const FLOOR = '#ffe9d8';
const WALL = '#1e273d';
const ACCENT = '#ff7119';

/** 손그림 획 그대로 그리기 (1단계) */
export function drawSketch(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  strokes: Point[][],
  current: Point[] | null,
) {
  ctx.clearRect(0, 0, W, H);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;

  const all = current ? [...strokes, current] : strokes;
  for (const st of all) {
    if (st.length < 2) {
      if (st.length === 1) {
        ctx.beginPath();
        ctx.arc(st[0].x, st[0].y, 2, 0, Math.PI * 2);
        ctx.fillStyle = INK;
        ctx.fill();
      }
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(st[0].x, st[0].y);
    for (let i = 1; i < st.length; i++) ctx.lineTo(st[i].x, st[i].y);
    ctx.stroke();
  }
}

interface DrawPlanOptions {
  entrance?: Entrance | null;
  /** 꼭짓점 손잡이를 보여줄지 (3단계 편집) */
  handles?: boolean;
  activeHit?: Hit | null;
}

/** 정리된 도면 그리기 (2~4단계) */
export function drawPlan(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  plan: RoomPlan,
  t: PlanTransform,
  { entrance = null, handles = false, activeHit = null }: DrawPlanOptions = {},
) {
  ctx.clearRect(0, 0, W, H);

  const O = plan.outline.map(t.apply);
  if (O.length === 0) return;

  ctx.beginPath();
  ctx.moveTo(O[0].x, O[0].y);
  for (let i = 1; i < O.length; i++) ctx.lineTo(O[i].x, O[i].y);
  ctx.closePath();
  ctx.fillStyle = FLOOR;
  ctx.fill();

  ctx.lineJoin = 'miter';
  ctx.lineCap = 'square';
  ctx.strokeStyle = WALL;
  ctx.lineWidth = Math.max(5, 7 * t.s);
  ctx.stroke();

  for (const w of plan.walls) {
    const P = w.map(t.apply);
    ctx.beginPath();
    ctx.moveTo(P[0].x, P[0].y);
    for (let i = 1; i < P.length; i++) ctx.lineTo(P[i].x, P[i].y);
    ctx.stroke();
  }

  if (entrance) {
    const { a, b, mid, normal } = entranceGeometry(plan, entrance, t);

    /* 입구 자리의 벽을 브랜드 색으로 덮는다 */
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = Math.max(7, 9 * t.s);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    /* 바깥쪽을 가리키는 화살표 */
    const ar = 17;
    const off = 26;
    const cx = mid.x + normal.x * off;
    const cy = mid.y + normal.y * off;
    const dirX = -normal.x;
    const dirY = -normal.y;
    const px = -dirY;
    const py = dirX;
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.moveTo(cx + dirX * ar, cy + dirY * ar);
    ctx.lineTo(cx + px * ar * 0.75, cy + py * ar * 0.75);
    ctx.lineTo(cx + px * ar * 0.3, cy + py * ar * 0.3);
    ctx.lineTo(cx + px * ar * 0.3 - dirX * ar * 0.75, cy + py * ar * 0.3 - dirY * ar * 0.75);
    ctx.lineTo(cx - px * ar * 0.3 - dirX * ar * 0.75, cy - py * ar * 0.3 - dirY * ar * 0.75);
    ctx.lineTo(cx - px * ar * 0.3, cy - py * ar * 0.3);
    ctx.lineTo(cx - px * ar * 0.75, cy - py * ar * 0.75);
    ctx.closePath();
    ctx.fill();
  }

  if (handles) {
    const drawHandle = (sp: Point, r: number, isActive: boolean) => {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? ACCENT : '#fff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = ACCENT;
      ctx.stroke();
    };

    plan.outline.forEach((p, i) => {
      drawHandle(t.apply(p), 7, activeHit?.type === 'ov' && activeHit.i === i);
    });
    plan.walls.forEach((w, wi) => {
      w.forEach((p, i) => {
        drawHandle(
          t.apply(p),
          5.5,
          activeHit?.type === 'wv' && activeHit.w === wi && activeHit.i === i,
        );
      });
    });
  }
}
