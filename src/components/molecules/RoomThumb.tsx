import { useEffect, useRef, useState } from 'react';
import { roomSnapshot } from './roomSnapshot';
import { GRID, planBounds } from '../../features/room-draw/geometry';
import { WALL_H, buildWallSegs } from '../../features/room-draw/scene3d';
import type { DrawnRoom, Point } from '../../types/domain';

/* 3D 맵(`scene3d` card 프리셋)과 같은 색을 써서 같은 방으로 읽히게 한다 */
const FLOOR = '#f2e9d5';
const WALL_TOP = '#fbf7ef';
const WALL_LEFT = '#ece5d6';
const WALL_RIGHT = '#dfd7c5';
const EDGE = 'rgba(207, 196, 171, 0.8)';
const ENTRANCE = '#cc8a3d';

/* 등각 투영 — 오른쪽 아래에서 내려다본 각도 */
const COS = Math.cos(Math.PI / 6);
const SIN = Math.sin(Math.PI / 6);
const Z_SCALE = 0.9;

type P3 = { x: number; y: number; z: number };
const project = (p: P3) => ({ sx: (p.x - p.y) * COS, sy: (p.x + p.y) * SIN - p.z * Z_SCALE });

/**
 * 방 도면을 조그맣게 3D 처럼 그린 정적 썸네일.
 * three.js 없이 캔버스 2D 로 벽 상자를 등각 투영해 그린다 — 목록에 여러 개 깔려도 가볍고,
 * 돌리거나 만질 수는 없다(그건 상세의 RoomMap 몫).
 */
export function RoomThumb({ room, size = 80 }: { room: DrawnRoom; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  /* 실제 3D 로 찍은 방 모양 — 찍는 동안은 아래의 간단한 등각 그림을 보여 준다 */
  const [shot, setShot] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setShot(null);
    roomSnapshot(room, size)
      .then((url) => alive && setShot(url))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [room, size]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const { plan, entrance } = room;
    const segs = buildWallSegs(plan, entrance);

    /* 벽 상자 8개 꼭짓점 — 바닥 4개 + 꼭대기 4개 */
    const boxOf = (s: (typeof segs)[number]) => {
      const off = s.center ? -s.t / 2 : 0;
      const ax = s.ax + s.nx * off;
      const ay = s.ay + s.ny * off;
      const bx = s.bx + s.nx * off;
      const by = s.by + s.ny * off;
      const base: Point[] = [
        { x: ax, y: ay },
        { x: bx, y: by },
        { x: bx + s.nx * s.t, y: by + s.ny * s.t },
        { x: ax + s.nx * s.t, y: ay + s.ny * s.t },
      ];
      return { base, h: s.h };
    };

    /* 화면에 다 들어오게 맞춘다 — 바닥과 벽 꼭대기까지 포함한 투영 범위 */
    const b = planBounds(plan);
    const corners: P3[] = [];
    for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [0, WALL_H]) corners.push({ x, y, z });
    const pr = corners.map(project);
    const minX = Math.min(...pr.map((p) => p.sx));
    const maxX = Math.max(...pr.map((p) => p.sx));
    const minY = Math.min(...pr.map((p) => p.sy));
    const maxY = Math.max(...pr.map((p) => p.sy));
    const pad = size * 0.08;
    const scale = Math.min((size - pad * 2) / (maxX - minX), (size - pad * 2) / (maxY - minY));
    const ox = (size - (maxX - minX) * scale) / 2 - minX * scale;
    const oy = (size - (maxY - minY) * scale) / 2 - minY * scale;
    const S = (p: P3) => {
      const q = project(p);
      return { x: ox + q.sx * scale, y: oy + q.sy * scale };
    };

    const poly = (pts: P3[], fill: string, stroke?: string) => {
      ctx.beginPath();
      pts.forEach((p, i) => {
        const q = S(p);
        if (i === 0) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    };

    /* 바닥 */
    poly(
      plan.outline.map((p) => ({ x: p.x, y: p.y, z: 0 })),
      FLOOR,
      EDGE,
    );

    /* 입구 쐐기 — 바닥에 납작하게 */
    if (entrance) {
      const n = plan.outline.length;
      const p = plan.outline[entrance.edge];
      const q = plan.outline[(entrance.edge + 1) % n];
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const ux = (q.x - p.x) / len;
      const uy = (q.y - p.y) / len;
      const mx = p.x + (q.x - p.x) * entrance.t;
      const my = p.y + (q.y - p.y) * entrance.t;
      /* 안쪽 방향 — 도면 중심 쪽으로 */
      const cx = b.x0 + b.w / 2;
      const cy = b.y0 + b.h / 2;
      let nx = -uy;
      let ny = ux;
      if ((cx - mx) * nx + (cy - my) * ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      const wHalf = GRID * 0.8;
      const depth = GRID * 1.6;
      poly(
        [
          { x: mx - ux * wHalf, y: my - uy * wHalf, z: 0.5 },
          { x: mx + ux * wHalf, y: my + uy * wHalf, z: 0.5 },
          { x: mx + nx * depth, y: my + ny * depth, z: 0.5 },
        ],
        ENTRANCE,
      );
    }

    /* 벽 — 멀리 있는 것부터 (x+y 가 작을수록 뒤) */
    const boxes = segs.map(boxOf);
    boxes.sort((A, B) => {
      const da = A.base.reduce((s, p) => s + p.x + p.y, 0) / 4;
      const db = B.base.reduce((s, p) => s + p.x + p.y, 0) / 4;
      return da - db;
    });
    for (const { base, h } of boxes) {
      const top = base.map((p) => ({ x: p.x, y: p.y, z: h }));
      const bot = base.map((p) => ({ x: p.x, y: p.y, z: 0 }));
      /* 옆면 4개 — 뒷면은 어차피 앞면이 덮는다. 향한 방향에 따라 명암을 달리한다 */
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        /* 면의 바깥 방향이 +x 쪽이면 빛을 덜 받는 쪽으로 친다 */
        const facingRight = base[j].y - base[i].y > 0;
        poly([bot[i], bot[j], top[j], top[i]], facingRight ? WALL_RIGHT : WALL_LEFT, EDGE);
      }
      poly(top, WALL_TOP, EDGE);
    }
  }, [room, size]);

  if (shot) return <img src={shot} width={size} height={size} alt="" aria-hidden="true" style={{ display: 'block' }} draggable={false} />;
  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, display: 'block' }}
      aria-hidden="true"
    />
  );
}
