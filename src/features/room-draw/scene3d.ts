import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Entrance, FloorPatch, Point, RoomPlan, StairRun } from '../../types/domain';
import { GRID, dist, planBounds, pointInPolygon, polygonArea } from './geometry';
import { poseAt, type Pose } from '../../motion/cameraPose';
import { getClip, type ClipId } from '../../motion/clips';

export const WALL_H = GRID * 3.8;
const WALL_T = GRID * 0.55;
/** 방 사이 칸막이벽은 바깥벽보다 살짝 낮다 — 문 위 인방도 이 높이까지만 올려야 칸막이 위로 솟지 않는다 */
const INNER_WALL_RATIO = 0.96;
/** 복층 위층 — 다락처럼 천장이 낮다. 바닥판 두께와 벽 높이 비율 */
export const LOFT = { slab: GRID * 0.35, wallRatio: 0.7 } as const;

/** 마루 널판 텍스처. 레퍼런스처럼 대각선으로 깔린다. */
function plankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  const rows = 8;
  const rowH = c.height / rows;
  const shades = ['#e7d2a6', '#dfc796', '#edd9b0', '#e3cc9e'];

  for (let r = 0; r < rows; r++) {
    g.fillStyle = shades[r % shades.length];
    g.fillRect(0, r * rowH, c.width, rowH);
    g.strokeStyle = 'rgba(165,130,80,.5)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, r * rowH + 1);
    g.lineTo(c.width, r * rowH + 1);
    g.stroke();

    /* 널판 이음새를 줄마다 엇갈리게 */
    g.strokeStyle = 'rgba(165,130,80,.35)';
    for (let x = (r % 2) * (c.width / 4) + c.width / 8; x < c.width; x += c.width / 2) {
      g.beginPath();
      g.moveTo(x, r * rowH);
      g.lineTo(x, (r + 1) * rowH);
      g.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.center.set(0.5, 0.5);
  /* 벽과 나란한 결 — 대각선이면 방이 기울어 보인다 */
  tex.rotation = 0;
  tex.repeat.set(1 / 120, 1 / 120);
  tex.anisotropy = 8;
  return tex;
}

/**
 * 타일 텍스처 — 물 쓰는 곳(화장실·다용도실·베란다). 30cm 남짓한 흰 타일 + 회색 줄눈.
 * stone 이면 현관용 큰 석재 타일(60cm, 따뜻한 회색, 결 무늬 살짝).
 */
function tileTexture(kind: 'tile' | 'stone'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  const n = kind === 'tile' ? 8 : 4;
  const size = c.width / n;
  const grout = kind === 'tile' ? '#c9ccd0' : '#9d978d';
  const tones = kind === 'tile' ? ['#f4f5f6', '#eef0f2', '#f1f2f4'] : ['#cfc8bc', '#c7c0b3', '#d4cdc1', '#cbc4b7'];
  g.fillStyle = grout;
  g.fillRect(0, 0, c.width, c.height);
  let seed = kind === 'tile' ? 7 : 13;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const line = kind === 'tile' ? 3 : 4;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      g.fillStyle = tones[Math.floor(rand() * tones.length)];
      g.fillRect(i * size + line / 2, j * size + line / 2, size - line, size - line);
      if (kind === 'stone') {
        /* 석재 결 — 옅은 사선 몇 줄 */
        g.strokeStyle = 'rgba(120,110,95,.12)';
        g.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          const y = j * size + rand() * size;
          g.beginPath();
          g.moveTo(i * size + 4, y);
          g.lineTo(i * size + size - 4, y + (rand() - 0.5) * size * 0.4);
          g.stroke();
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** 텍스처 한 장이 도면에서 차지하는 길이 — 마루 230, 타일 8장(≈2.4m) 72, 석재 4장(≈2.4m) 72 */
/* 마루는 널판이 촘촘하게 보이도록 한 장을 작게 (230 → 120) */
const PATCH_SPAN = { wood: 120, tile: 72, stone: 72 } as const;

/** 직교 선분 위에 점이 놓여 있는지 */
function pointOnSeg(e: Point, p: Point, q: Point, eps = 0.6): boolean {
  if (Math.abs(p.x - q.x) < 1e-6) {
    return (
      Math.abs(e.x - p.x) < eps &&
      e.y >= Math.min(p.y, q.y) - eps &&
      e.y <= Math.max(p.y, q.y) + eps
    );
  }
  if (Math.abs(p.y - q.y) < 1e-6) {
    return (
      Math.abs(e.y - p.y) < eps &&
      e.x >= Math.min(p.x, q.x) - eps &&
      e.x <= Math.max(p.x, q.x) + eps
    );
  }
  return false;
}

/** 내부 벽 끝점이 외곽선이나 다른 벽에 닿아 있는지 */
function endTouchesWall(plan: RoomPlan, e: Point, selfIdx: number): boolean {
  const O = plan.outline;
  const n = O.length;
  for (let i = 0; i < n; i++) {
    if (pointOnSeg(e, O[i], O[(i + 1) % n])) return true;
  }
  for (let wi = 0; wi < plan.walls.length; wi++) {
    if (wi === selfIdx) continue;
    const w = plan.walls[wi];
    for (let i = 1; i < w.length; i++) {
      if (pointOnSeg(e, w[i - 1], w[i])) return true;
    }
  }
  return false;
}

export interface WallSeg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** 바깥쪽 법선 */
  nx: number;
  ny: number;
  t: number;
  h: number;
  /** 내부 벽은 선 위에 가운데 정렬한다 */
  center?: boolean;
}

/** 외곽·내부 벽을 3D 박스 사양으로. 입구 자리에는 틈을 남긴다. (2D 썸네일도 같은 벽을 쓴다) */
export function buildWallSegs(plan: RoomPlan, entrance: Entrance | null): WallSeg[] {
  const outline = plan.outline;
  const n = outline.length;
  const segs: WallSeg[] = [];

  /* 볼록 코너만 벽 끝을 두께만큼 늘려 이음새를 채운다 */
  const orient = Math.sign(polygonArea(outline));
  const convex: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const a = outline[(i - 1 + n) % n];
    const b = outline[i];
    const c = outline[(i + 1) % n];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    convex[i] = Math.sign(cross) === orient;
  }

  let ent: { edge: number; from: number; to: number } | null = null;
  if (entrance) {
    const p = outline[entrance.edge];
    const q = outline[(entrance.edge + 1) % n];
    const len = dist(p, q);
    const gapHalf = GRID * 0.95;
    const c = len * entrance.t;
    ent = {
      edge: entrance.edge,
      from: Math.max(0, c - gapHalf),
      to: Math.min(len, c + gapHalf),
    };
  }

  for (let i = 0; i < n; i++) {
    const p = outline[i];
    const q = outline[(i + 1) % n];
    const len = dist(p, q);
    if (len < 1) continue;
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    let nx = -uy;
    let ny = ux;
    if (
      pointInPolygon({ x: (p.x + q.x) / 2 + nx * 2, y: (p.y + q.y) / 2 + ny * 2 }, outline)
    ) {
      nx = -nx;
      ny = -ny;
    }

    const parts: Array<[number, number, boolean, boolean]> =
      ent && ent.edge === i
        ? [
            [0, ent.from, convex[i], false],
            [ent.to, len, false, convex[(i + 1) % n]],
          ]
        : [[0, len, convex[i], convex[(i + 1) % n]]];

    for (const [s0, s1, extA, extB] of parts) {
      if (s1 - s0 < 2) continue;
      const ea = extA ? WALL_T : 0;
      const eb = extB ? WALL_T : 0;
      segs.push({
        ax: p.x + ux * (s0 - ea),
        ay: p.y + uy * (s0 - ea),
        bx: p.x + ux * (s1 + eb),
        by: p.y + uy * (s1 + eb),
        nx,
        ny,
        t: WALL_T,
        h: WALL_H,
      });
    }
  }

  plan.walls.forEach((w, wi) => {
    for (let i = 1; i < w.length; i++) {
      const p = w[i - 1];
      const q = w[i];
      const len = dist(p, q);
      if (len < 1) continue;
      const ux = (q.x - p.x) / len;
      const uy = (q.y - p.y) / len;
      /* 다른 벽에 닿는 끝만 두께 절반만큼 밀어 넣는다. 자유 끝단은 그대로. */
      const ea = i - 1 > 0 || endTouchesWall(plan, p, wi) ? WALL_T / 2 : 0;
      const eb = i < w.length - 1 || endTouchesWall(plan, q, wi) ? WALL_T / 2 : 0;
      segs.push({
        ax: p.x - ux * ea,
        ay: p.y - uy * ea,
        bx: q.x + ux * eb,
        by: q.y + uy * eb,
        nx: -uy,
        ny: ux,
        center: true,
        t: WALL_T,
        h: WALL_H * INNER_WALL_RATIO,
      });
    }
  });

  return segs;
}

/** 3D 공간에 붙여 두고 화면 좌표를 받아 쓸 지점 (핀 등) */
export interface SceneAnchor {
  /** 도면 좌표 */
  x: number;
  y: number;
  /** 벽 높이 대비 높이 (0 = 바닥, 1 = 벽 꼭대기) */
  h?: number;
}

export interface ScenePoint {
  /** 캔버스 좌상단 기준 px */
  x: number;
  y: number;
  /** 카메라 반대편(뒤쪽)이면 false */
  front: boolean;
  /** 벽에 가려져 있으면 true (벽에 붙은 핀을 반대편에서 볼 때) */
  occluded: boolean;
}

/** 도면 위를 눌렀을 때 맞은 자리 */
export interface ScenePick {
  /** 도면 좌표 */
  x: number;
  y: number;
  /** 벽 높이 대비 높이 (바닥을 눌렀으면 0) */
  h: number;
}

export interface RoomSceneOptions {
  /** 매 프레임 화면 좌표를 돌려줄 지점들 */
  anchors?: SceneAnchor[];
  /**
   * 화면 좌표(points)와 함께, 지금 확대 수준에서 "화면상 CLUSTER_PX 만큼 떨어져 보이는"
   * 실제 3D 거리(도면 단위)를 알려준다. 화면 좌표만으로 핀을 묶으면 돌리다가 우연히
   * 겹쳐 보일 때도 뭉쳐 버리므로, 뭉칠지 말지는 이 실거리 기준으로 판단해야 한다.
   */
  onAnchors?: (points: ScenePoint[], clusterWorldThreshold: number) => void;
  /** 바닥·벽을 톡 눌렀을 때 (돌리는 드래그와는 구분된다) */
  onPick?: (hit: ScenePick) => void;
  /**
   * 조립 애니메이션 — 위에서 본 2D 평면(바닥에 깔린 그림)에서 시작해 카메라가 기울며 평면이 눕고,
   * 벽이 바닥에서 솟아올라 3D 가 된다. 조립 화면의 "2D → 3D" 넘어가는 순간에 쓴다.
   */
  build?: boolean;
  /**
   * 조립 애니메이션 첫 장면에 깔 그림 — 방문 단계 화면을 그대로 떠낸 것(features/room-assemble/snapshot).
   * 없으면 벽선만 그린 간단한 평면을 쓴다. cx·cy·w·h 는 도면 좌표.
   */
  buildImage?: { image: HTMLCanvasElement | HTMLImageElement; cx: number; cy: number; w: number; h: number };
  /** 첫 그림을 그린 직후 한 번 — 캔버스를 그때 페이드인하면 빈 캔버스가 비치지 않는다 */
  onFirstDraw?: () => void;
  /** 복층 위층 — 1층 벽 위에 바닥판을 얹고 그 위에 낮은 벽을 세운다. floors 중 level 1 인 것이 이 바닥 위에 깔린다 */
  upper?: { plan: RoomPlan; slabs?: { x: number; y: number; w: number; h: number }[] };
  /** 화면을 채우는 정도 — 프리셋 값 대신 (정사각 썸네일처럼 꽉 채워 찍을 때) */
  fill?: number;
  /** 복층 계단 — 1층 바닥에서 end 쪽으로 2층 바닥 높이까지 올라가는 디딤판 */
  stairs?: StairRun[];
  /** 정면(앞쪽)에서 비스듬히 내려다본다 — 기본은 모서리(45°)에서 */
  frontView?: boolean;
  /** 방마다 다른 바닥 — 주면 기본 바닥 위에 얹는다 (조립으로 만든 집) */
  floors?: FloorPatch[];
  /** 누른 채 손가락이 탭 허용치를 넘어 움직인 순간 — 한 번 누름에 한 번만 */
  onDragStart?: () => void;
  /** 돌려볼 수 있게 할지 (기본 true) */
  interactive?: boolean;
  /**
   * editor = 방 그리기 5단계의 큰 화면 (마루 무늬 · 확대/이동 허용)
   * card   = 화면마다 붙는 345×195 맵 카드 (Figma 렌더처럼 밝고 담백하게, 돌리기만)
   */
  preset?: 'editor' | 'card';
  /** 확대·이동을 잠글지. 생략하면 프리셋 기본값(`card`=잠금, `editor`=열림)을 따른다. */
  lockView?: boolean;
  /** 처음 뜰 때 살짝 돌면서 나타나게 할지 (맵 카드용). 모션 줄이기 설정이면 무시된다. */
  intro?: boolean;
  /** 내려다보는 정도 — 프리셋의 elev 대신. 클수록 위에서 본다 (사진 자세히 보기의 떠 있는 모형은 1.65) */
  elev?: number;
}

/* 등장 — 작고 돌아간 자리에서 시작해 돌면서 커지다 제자리에 선다.
   얼마나 돌고 물러나 있는지·길이·속도 곡선은 카메라 클립 `room-intro` 에 있다
   (motion/clips/room-intro.json — 모션 에디터 /dev/motion-editor 로 고친다).
   페이드는 CSS 쪽 `[data-motion='room-intro']` 이 맡는다 (styles/motion.css). */

/**
 * `fill` 은 도면이 화면을 채우는 정도다.
 * 1 이 "여덟 꼭짓점이 화면 가장자리에 딱 닿는" 값이고, 넘기면 먼 모서리가 살짝 밖으로 나간다.
 * 카드 쪽 값은 계산이 아니라 실제 화면을 보고 맞춘 것이다 — 계산대로 두면 너무 멀어 보인다.
 */
const PRESETS = {
  editor: {
    plank: true,
    shadowMapSize: 2048,
    fill: 0.9,
    /* 시선 방향의 높이 성분 — 클수록 위에서 내려다본다 */
    elev: 0.88,
    /* 카드 프리셋과 같은 밝기(어두워 보인다는 피드백 반영) */
    hemi: 2.4,
    sun: 1.35,
    wall: '#fbf7ef',
    floor: '#e8dcc0',
    edge: 0.4,
    shadow: 0.12,
    lockView: false,
  },
  card: {
    plank: true,
    shadowMapSize: 1024,
    /* 1.5 는 도면이 카드 밖으로 넘쳐 잘렸다. 한 걸음 물러나 여백을 두고 본다 */
    fill: 0.63,
    /* Figma 렌더와 같은 각도. 카드가 가로로 납작해 편집기보다 살짝 낮게 본다. */
    elev: 0.8,
    hemi: 2.4,
    sun: 1.35,
    wall: '#fbf7ef',
    floor: '#f2e9d5',
    /* 바닥이 밝아진 만큼 모서리 선과 그림자로 형태를 잡아 준다 */
    edge: 0.4,
    shadow: 0.12,
    lockView: true,
  },
} as const;

export interface RoomScene {
  /** 캔버스 크기가 바뀌었을 때 */
  resize: (w: number, h: number) => void;
  /** 핀 위치가 바뀌었을 때 */
  setAnchors: (anchors: SceneAnchor[]) => void;
  /** "자세히보기" 로 카드가 커지고 작아질 때 — 씬을 다시 세우지 않고 확대·이동만 켜고 끈다 */
  setLockView: (locked: boolean) => void;
  /** 복층 — 전체 / 1층만(2층을 거의 투명하게) / 2층만(1층을 거의 투명하게). 씬을 다시 세우지 않는다 */
  setFloorView: (mode: 'all' | 'lower' | 'upper') => void;
  /** 도면의 한 구역(도면 좌표)으로 부드럽게 다가간다. null 이면 처음 자리로 */
  /** topDown: 그 구역을 바로 위에서 축에 맞춰 내려다본다 (방 고르기 — 보는 화면) */
  focusOn: (box: { x0: number; y0: number; x1: number; y1: number } | null, topDown?: boolean) => void;
  /** 카드 오른쪽을 이만큼(px) 덮는 것이 있을 때(방 · 핀 목록) — 구역으로 다가가면 그 왼쪽 가운데에 놓는다 */
  setRightInset: (px: number) => void;
  /**
   * 핀 하나로 다가간다 — 핀 끝이 화면 가운데보다 belowPx 만큼 아래에 오게(위로 펼쳐지는 썸네일 자리).
   * null 이면 핀으로 다가가기 전 자리(고른 방 구역 또는 처음 자리)로 돌아간다.
   */
  focusPin: (anchor: SceneAnchor | null, belowPx?: number, topDown?: boolean) => void;
  /**
   * 한 방(도면 좌표 구역)만 남기고 나머지를 어둡게 덮어 "이 방"을 보여 준다. null 이면 걷는다.
   * color 를 주면 덮는 색을 바꾼다(기본은 DIM_TONE).
   * 위치 지정(UT 2026-10-10 이후) — 방을 고르면 그 방만 밝혀 두고 그 안을 누르게 한다
   */
  highlight: (box: { x0: number; y0: number; x1: number; y1: number; level?: number } | null, color?: string) => void;
  /** 모션 에디터(/dev/motion-editor)용 — 카메라를 직접 놓고, 다가간 자세를 미리 받아 본다 */
  motionRig: () => MotionRig;
  dispose: () => void;
}

/** 모션 에디터가 3D 화면을 바깥에서 다루는 손잡이 — 앱 화면은 쓰지 않는다 */
export interface MotionRig {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  /** 집 전체를 보는 제자리 자세 */
  rest: () => Pose;
  getPose: () => Pose;
  /** 카메라를 이 자세에 바로 놓는다 (진행 중이던 이동은 멈춘다) */
  setPose: (p: Pose) => void;
  /** 구역으로 다가간 자세를 움직임 없이 바로 잡고 돌려준다. null 이면 제자리 */
  focusInstant: (box: { x0: number; y0: number; x1: number; y1: number } | null, topDown?: boolean) => Pose;
  /** 이 카메라로 대신 그린다. null 이면 원래 카메라 */
  setRenderCamera: (cam: THREE.Camera | null) => void;
  invalidate: () => void;
}

/**
 * 도면을 3D 로 세워 캔버스에 그린다.
 * 손가락/마우스로 돌려 보는 건 OrbitControls 가 맡는다.
 */
/**
 * 카드·상세 3D 도면의 기본 보는 방향(도면 좌표 x·y 단위 벡터) — 현관 바깥쪽에서 똑바로 본다.
 * 현관이 없거나 조립 화면(frontView)이면 도면 아래쪽(+y)에서.
 * `RoomScene` 이 핀을 벽에 붙일 때 이 방향에서 보이는 쪽 벽면을 고르는 데 같이 쓴다.
 */
export function viewFace(plan: RoomPlan, entrance: Entrance | null, frontView = false): { x: number; y: number } {
  if (frontView || !entrance || plan.outline.length < 2) return { x: 0, y: 1 };
  const n = plan.outline.length;
  const p = plan.outline[entrance.edge];
  const q = plan.outline[(entrance.edge + 1) % n];
  const len = dist(p, q) || 1;
  let nx = -(q.y - p.y) / len;
  let ny = (q.x - p.x) / len;
  const mx = p.x + (q.x - p.x) * entrance.t;
  const my = p.y + (q.y - p.y) * entrance.t;
  if (pointInPolygon({ x: mx + nx * 3, y: my + ny * 3 }, plan.outline)) {
    nx = -nx;
    ny = -ny;
  }
  return { x: Math.round(nx), y: Math.round(ny) };
}

export function createRoomScene(
  canvas: HTMLCanvasElement,
  plan: RoomPlan,
  entrance: Entrance | null,
  width: number,
  height: number,
  opts: RoomSceneOptions = {},
): RoomScene {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    // 화면 캡처(Ctrl+Shift+S)가 마지막으로 그린 3D 를 읽을 수 있게 — 가만히 있을 땐 다시 안 그리므로 버퍼를 남겨 둔다
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  /* PCFSoftShadowMap 은 three 0.186 에서 없어졌다 (쓰면 경고만 뜨고 PCF 로 떨어진다) */
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const b = planBounds(plan);
  const cx = b.x0 + b.w / 2;
  const cz = b.y0 + b.h / 2;
  const radius = Math.max(b.w, b.h);

  const look = PRESETS[opts.preset ?? 'editor'];

  /*
   * 보는 방향 — 현관 바깥쪽(도면 좌표의 바깥 법선)에서 똑바로 본다. 현관이 늘 화면 아래, 비틀림 없이.
   * 현관이 없으면 도면 아래쪽(+y)에서.
   */
  const face = viewFace(plan, entrance, opts.frontView);
  const faceX = face.x;
  const faceZ = face.y;
  /* 해도 보는 방향을 따라 돈다 — 늘 카메라 쪽 오른편 위에서 비친다 */
  const faceA = Math.atan2(faceX, faceZ);
  const rotXZ = (x: number, z: number) => [x * Math.cos(faceA) + z * Math.sin(faceA), -x * Math.sin(faceA) + z * Math.cos(faceA)];

  const scene = new THREE.Scene();

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd6ccba, look.hemi));
  const sun = new THREE.DirectionalLight(0xfff8ec, look.sun);
  const [sunX, sunZ] = rotXZ(radius * 0.9, radius * 0.55);
  sun.position.set(cx + sunX, radius * 1.6, cz + sunZ);
  sun.target.position.set(cx, 0, cz);
  sun.castShadow = true;
  sun.shadow.mapSize.set(look.shadowMapSize, look.shadowMapSize);
  const sc = sun.shadow.camera;
  sc.left = -radius * 1.4;
  sc.right = radius * 1.4;
  sc.top = radius * 1.4;
  sc.bottom = -radius * 1.4;
  sc.near = 1;
  sc.far = radius * 6;
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  /* 바닥 */
  const shape = new THREE.Shape();
  plan.outline.forEach((p, i) => {
    if (i === 0) shape.moveTo(p.x, -p.y);
    else shape.lineTo(p.x, -p.y);
  });
  shape.closePath();
  const floor = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    look.plank
      ? new THREE.MeshStandardMaterial({ map: plankTexture(), roughness: 0.92, metalness: 0 })
      : new THREE.MeshStandardMaterial({
          color: new THREE.Color(look.floor).convertSRGBToLinear(),
          roughness: 0.95,
          metalness: 0,
        }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  /* 눌러서 자리를 찍을 때 광선을 맞힐 대상 — 바닥과 벽만 (그림자 받이는 제외) */
  const pickTargets: THREE.Mesh[] = [floor];

  /* 방별 바닥 — 마루·타일·석재. 기본 바닥 바로 위에 얹어 겹침 깜빡임을 피한다 */
  const patchBases = { wood: plankTexture(), tile: tileTexture('tile'), stone: tileTexture('stone') };
  /* 새로 만드는 벽·문·바닥이 들어갈 곳과, 조립 애니메이션에서 하나씩 솟게 할지 */
  let into: THREE.Object3D = scene;
  let rises = true;
  /* 땅 아래는 그리지 않는다 — 조립 애니메이션에서 벽이 땅속에 있다가 올라온다 */
  const groundClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.01);
  /* 방별 바닥을 기본 바닥 위로 띄우는 높이 */
  const PATCH_Y = 0.25;
  renderer.localClippingEnabled = true;
  const addPatch = (f: FloorPatch, y: number) => {
    /*
     * 텍스처 반복·회전으로 맞추면 three 가 "회전한 뒤 가로세로 따로 늘리기" 순서로 계산해서,
     * 가로가 좁은 방에서는 대각선 널판이 찌그러진다. UV 를 도면 좌표에서 바로 계산해 넣는다 —
     * 어느 방이든 같은 크기·같은 각도, 옆방과도 무늬가 이어진다.
     */
    const tex = patchBases[f.kind].clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, 1);
    tex.offset.set(0, 0);
    tex.center.set(0, 0);
    tex.rotation = 0;
    const span = PATCH_SPAN[f.kind];
    /* 마루 결은 벽과 나란하게 — 대각선이면 방이 기울어 보인다 */
    const turn = 0;
    const geo = new THREE.PlaneGeometry(f.w, f.h);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      /* 평면을 눕히면 로컬 y 가 도면의 -y 쪽이 된다 */
      const X = f.x + f.w / 2 + pos.getX(i);
      const Z = f.y + f.h / 2 - pos.getY(i);
      uv.setXY(i, (X * Math.cos(turn) - Z * Math.sin(turn)) / span, (X * Math.sin(turn) + Z * Math.cos(turn)) / span);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: f.kind === 'wood' ? 0.92 : 0.55,
        metalness: 0,
        clippingPlanes: [groundClip],
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(f.x + f.w / 2, y, f.y + f.h / 2);
    mesh.receiveShadow = true;
    into.add(mesh);
    pickTargets.push(mesh);
    return mesh;
  };
  if (opts.floors?.length) {
    for (const f of opts.floors.filter((p) => !p.level)) addPatch(f, PATCH_Y);
  }

  /* 벽 */
  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(look.wall).convertSRGBToLinear(),
    roughness: 0.95,
    metalness: 0,
    clippingPlanes: [groundClip],
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xcfc4ab,
    transparent: true,
    opacity: look.edge,
    clippingPlanes: [groundClip],
  });

  /* 조립 애니메이션에서 솟아오르게 할 벽들 */
  /* y0 — 벽 밑동에서 떨어진 높이(문 위 인방). 솟을 때는 바닥 쪽으로 눌렸다가 제자리로 편다 */
  const wallMeshes: { mesh: THREE.Mesh; h: number; base: number; y0?: number }[] = [];
  const segs = buildWallSegs(plan, entrance);
  const addWall = (s: WallSeg, base: number, h: number) => {
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
    const geo = new THREE.BoxGeometry(len, h, s.t);
    const mesh = new THREE.Mesh(geo, wallMat);
    const off = s.center ? 0 : s.t / 2;
    mesh.position.set((s.ax + s.bx) / 2 + s.nx * off, base + h / 2, (s.ay + s.by) / 2 + s.ny * off);
    mesh.rotation.y = -Math.atan2(s.by - s.ay, s.bx - s.ax);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat));
    into.add(mesh);
    pickTargets.push(mesh);
    if (rises) wallMeshes.push({ mesh, h, base });
  };
  /* 복층이면 바깥벽은 2층 꼭대기까지 한 번에 — 1·2층이 한 덩어리 건물로 보이게. 안쪽 칸막이는 1층 높이 */
  const shellH = opts.upper ? WALL_H * (1 + LOFT.wallRatio) : WALL_H;
  for (const s of segs) addWall(s, 0, s.center ? s.h : (s.h * shellH) / WALL_H);

  /* ── 방문: 문짝(판넬·손잡이) + 문 위 인방 ─────────────────────────────── */
  /* 문은 닫아 둔다(open 0). 열어 두려면 각도(라디안)를 넣는다.
     높이는 벽의 80% — 0.88 이면 인방이 실처럼 얇아 문이 천장까지 닿아 보였다(2026-10-11) */
  const DOOR = { ratio: 0.8, leafT: GRID * 0.14, open: 0 };
  const doorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dcc29c').convertSRGBToLinear(),
    roughness: 0.7,
    metalness: 0,
  });
  doorMat.clippingPlanes = [groundClip];
  /* 문짝 위 판넬(살짝 도드라진 사각 두 칸) — 밋밋한 판자 한 장으로 보이지 않게 */
  const panelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfb48b').convertSRGBToLinear(),
    roughness: 0.75,
    metalness: 0,
    clippingPlanes: [groundClip],
  });
  const knobMat = new THREE.MeshStandardMaterial({ color: 0x6b6f76, roughness: 0.35, metalness: 0.6, clippingPlanes: [groundClip] });
  const doorEdgeMat = new THREE.LineBasicMaterial({ color: 0x9c7b55, transparent: true, opacity: 0.6, clippingPlanes: [groundClip] });
  /* 현관문만 안쪽으로 열어 둔다 — 어디로 들어오는지 한눈에 */
  const ENTRANCE_OPEN = (68 * Math.PI) / 180;
  /**
   * 문짝 하나. hinge 경첩(벽면 위), u 닫혔을 때 문이 놓이는 방향, n 열리는 쪽, w 문 폭.
   * 문은 경첩을 축으로 n 쪽으로 DOOR.open 만큼 열려 있다.
   */
  const addLeaf = (
    hx: number,
    hy: number,
    ux: number,
    uy: number,
    nx: number,
    ny: number,
    w: number,
    base: number,
    dh: number,
    open: number = DOOR.open,
  ) => {
    const dx = ux * Math.cos(open) + nx * Math.sin(open);
    const dy = uy * Math.cos(open) + ny * Math.sin(open);
    const lw = w - GRID * 0.06;
    const geo = new THREE.BoxGeometry(lw, dh, DOOR.leafT);
    const leaf = new THREE.Mesh(geo, doorMat);
    leaf.position.set(hx + (dx * lw) / 2, base + dh / 2, hy + (dy * lw) / 2);
    leaf.rotation.y = -Math.atan2(dy, dx);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    leaf.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), doorEdgeMat));
    /* 판넬 — 양면에 위아래 두 칸 */
    const pw = lw * 0.62;
    const pd = GRID * 0.035;
    const panels = [
      { h: dh * 0.4, y: dh / 2 - dh * 0.09 - (dh * 0.4) / 2 },
      { h: dh * 0.32, y: -dh / 2 + dh * 0.09 + (dh * 0.32) / 2 },
    ];
    for (const side of [1, -1]) {
      for (const pnl of panels) {
        const pg = new THREE.BoxGeometry(pw, pnl.h, pd);
        const pm = new THREE.Mesh(pg, panelMat);
        pm.position.set(-GRID * 0.04, pnl.y, side * (DOOR.leafT / 2 + pd / 2));
        pm.add(new THREE.LineSegments(new THREE.EdgesGeometry(pg, 30), doorEdgeMat));
        leaf.add(pm);
      }
      /* 손잡이 — 경첩 반대쪽, 허리 높이. 둥근 받침 + 문 가운데 쪽으로 누운 레버 */
      const hx = lw / 2 - GRID * 0.3;
      const hy = -dh / 2 + dh * 0.48;
      const rose = new THREE.Mesh(new THREE.CylinderGeometry(GRID * 0.1, GRID * 0.1, GRID * 0.04, 16), knobMat);
      rose.rotation.x = Math.PI / 2;
      rose.position.set(hx, hy, side * (DOOR.leafT / 2 + GRID * 0.02));
      leaf.add(rose);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(GRID * 0.36, GRID * 0.07, GRID * 0.07), knobMat);
      lever.position.set(hx - GRID * 0.15, hy, side * (DOOR.leafT / 2 + GRID * 0.1));
      leaf.add(lever);
    }
    into.add(leaf);
    if (rises) wallMeshes.push({ mesh: leaf, h: dh, base });
  };
  /* 문 위를 막는 인방 — 벽 두께 그대로, 문 높이부터 천장까지 */
  const addLintel = (cx: number, cy: number, ux: number, uy: number, w: number, base: number, dh: number, h: number, t: number) => {
    const lh = h - dh;
    if (lh <= 0.5) return;
    const geo = new THREE.BoxGeometry(w, lh, t);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(cx, base + dh + lh / 2, cy);
    mesh.rotation.y = -Math.atan2(uy, ux);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat));
    into.add(mesh);
    pickTargets.push(mesh);
    if (rises) wallMeshes.push({ mesh, h: lh, base, y0: dh });
  };
  /* 방 사이 문 — 벽 한가운데 선 위. 경첩은 열리는 쪽 벽면에. h 는 그 문이 난 칸막이벽 높이 */
  const addRoomDoors = (leaves: RoomPlan['doors'], base: number, h: number) => {
    const dh = Math.min(WALL_H * DOOR.ratio, h * 0.84);
    for (const d of leaves ?? []) {
      const w = Math.hypot(d.j.x - d.h.x, d.j.y - d.h.y);
      if (w < 1) continue;
      const ux = (d.j.x - d.h.x) / w;
      const uy = (d.j.y - d.h.y) / w;
      /* 열려 있으면 열리는 쪽 벽면에 경첩, 닫혀 있으면 벽 두께 한가운데 */
      const hs = DOOR.open ? WALL_T / 2 : 0;
      addLeaf(d.h.x + d.n.x * hs, d.h.y + d.n.y * hs, ux, uy, d.n.x, d.n.y, w, base, dh);
      addLintel((d.h.x + d.j.x) / 2, (d.h.y + d.j.y) / 2, ux, uy, w, base, dh, h, WALL_T);
    }
  };
  addRoomDoors(plan.doors, 0, WALL_H * INNER_WALL_RATIO);

  /* 현관문 — 바깥벽 틈(buildWallSegs 의 입구 자리)에 안쪽으로 열린 문. 바깥벽은 윤곽선 바깥으로 두께를 가진다 */
  if (entrance) {
    const n = plan.outline.length;
    const p = plan.outline[entrance.edge];
    const q = plan.outline[(entrance.edge + 1) % n];
    const len = dist(p, q) || 1;
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    let nx = -uy;
    let ny = ux;
    const c = len * entrance.t;
    const from = Math.max(0, c - GRID * 0.95);
    const to = Math.min(len, c + GRID * 0.95);
    const mx = p.x + ux * c;
    const my = p.y + uy * c;
    if (!pointInPolygon({ x: mx + nx * 3, y: my + ny * 3 }, plan.outline)) {
      nx = -nx;
      ny = -ny;
    }
    const w = to - from;
    const dh = WALL_H * DOOR.ratio;
    /* 바깥벽은 윤곽선 바깥으로 두께를 가진다 — 닫힌 문은 그 두께 한가운데 */
    const hs = ENTRANCE_OPEN ? 0 : -WALL_T / 2;
    addLeaf(p.x + ux * from + nx * hs, p.y + uy * from + ny * hs, ux, uy, nx, ny, w, 0, dh, ENTRANCE_OPEN);
    const mid = (from + to) / 2;
    addLintel(p.x + ux * mid - (nx * WALL_T) / 2, p.y + uy * mid - (ny * WALL_T) / 2, ux, uy, w, 0, dh, shellH, WALL_T);
  }

  /* 복층 위층 — 1층 벽 꼭대기에 바닥판, 그 위에 낮은 벽. 계단 자리는 윤곽에서 빠져 뚫린다 */
  const upperTop = opts.upper ? WALL_H + WALL_H * LOFT.wallRatio : WALL_H;
  /* 2층 전체 — 조립 애니메이션에서 바깥벽과 같은 속도로 바닥에서 함께 솟는다 */
  let upperGroup: THREE.Group | null = null;
  /* 2층 바깥벽 토막이 1층 바깥벽 위에 그대로 놓이는지 — 그러면 이미 높게 세운 바깥벽이 대신한다 */
  const onLowerShell = (s: WallSeg) => {
    const mx = (s.ax + s.bx) / 2;
    const my = (s.ay + s.by) / 2;
    const sl = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
    const n = plan.outline.length;
    for (let i = 0; i < n; i++) {
      const p = plan.outline[i];
      const q = plan.outline[(i + 1) % n];
      const len = dist(p, q) || 1;
      const ux = (q.x - p.x) / len;
      const uy = (q.y - p.y) / len;
      if (Math.abs(ux * (s.by - s.ay) - uy * (s.bx - s.ax)) / sl > 0.01) continue;
      const along = (mx - p.x) * ux + (my - p.y) * uy;
      const off = Math.abs((mx - p.x) * uy - (my - p.y) * ux);
      if (off < 1 && along > -0.5 && along < len + 0.5) return true;
    }
    return false;
  };
  if (opts.upper) {
    const level = WALL_H;
    upperGroup = new THREE.Group();
    scene.add(upperGroup);
    into = upperGroup;
    rises = false;
    /* 바닥판 — 방마다 한 장씩(계단 자리는 비워 둔다). slabs 가 없으면 윤곽 전체 */
    const shapes: THREE.Shape[] = [];
    if (opts.upper.slabs?.length) {
      for (const r of opts.upper.slabs) {
        const sh = new THREE.Shape();
        sh.moveTo(r.x, -r.y);
        sh.lineTo(r.x + r.w, -r.y);
        sh.lineTo(r.x + r.w, -(r.y + r.h));
        sh.lineTo(r.x, -(r.y + r.h));
        sh.closePath();
        shapes.push(sh);
      }
    } else {
      const shape = new THREE.Shape();
      opts.upper.plan.outline.forEach((p, i) => (i ? shape.lineTo(p.x, -p.y) : shape.moveTo(p.x, -p.y)));
      shape.closePath();
      shapes.push(shape);
    }
    for (const shape of shapes) {
      const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: LOFT.slab, bevelEnabled: false });
      const slab = new THREE.Mesh(slabGeo, wallMat);
      slab.rotation.x = -Math.PI / 2;
      slab.position.y = level - LOFT.slab;
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.add(new THREE.LineSegments(new THREE.EdgesGeometry(slabGeo, 30), edgeMat));
      into.add(slab);
      pickTargets.push(slab);
    }

    for (const s of buildWallSegs(opts.upper.plan, null)) {
      if (s.center) addWall(s, level, s.h * LOFT.wallRatio);
      /* 빈 공간(거실)을 내려다보는 쪽은 낮은 난간 — 두께는 벽과 같게(얇게 하면 모서리 연장분이 삐져나온다) */
      else if (!onLowerShell(s)) addWall(s, level, WALL_H * 0.45);
    }
    addRoomDoors(opts.upper.plan.doors, level, WALL_H * INNER_WALL_RATIO * LOFT.wallRatio);
    for (const f of (opts.floors ?? []).filter((p) => p.level === 1)) addPatch(f, level + PATCH_Y);
    into = scene;
    rises = true;
  }

  /* 복층 계단 — 1층 바닥(시작)에서 2층 방이 붙은 쪽(끝)으로 한 칸씩 높아지는 디딤판 */
  if (opts.upper && opts.stairs?.length) {
    const stepMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#dcc29c').convertSRGBToLinear(),
      roughness: 0.75,
      metalness: 0,
      clippingPlanes: [groundClip],
    });
    for (const s of opts.stairs) {
      const alongY = s.end === 'n' || s.end === 's';
      const len = alongY ? s.h : s.w;
      const wid = (alongY ? s.w : s.h) - WALL_T * 0.3;
      const sign = s.end === 's' || s.end === 'e' ? 1 : -1;
      const a0 = alongY ? (sign > 0 ? s.y : s.y + s.h) : sign > 0 ? s.x : s.x + s.w;
      const c = alongY ? s.x + s.w / 2 : s.y + s.h / 2;
      const n = Math.max(6, Math.round(len / (GRID * 0.42)));
      const run = len / n;
      for (let i = 0; i < n; i++) {
        const h = (WALL_H * (i + 1)) / n;
        const along = a0 + sign * run * (i + 0.5);
        const geo = alongY ? new THREE.BoxGeometry(wid, h, run) : new THREE.BoxGeometry(run, h, wid);
        const step = new THREE.Mesh(geo, stepMat);
        step.position.set(alongY ? c : along, h / 2, alongY ? along : c);
        step.castShadow = true;
        step.receiveShadow = true;
        step.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), doorEdgeMat));
        scene.add(step);
        pickTargets.push(step);
        wallMeshes.push({ mesh: step, h, base: 0 });
      }
    }
  }

  /* 입구 쐐기는 문을 가리키며 앞뒤로 살짝 흔들린다 — 어디가 입구인지 눈에 띄게 */
  let entranceBounce: { mesh: THREE.Mesh; nx: number; ny: number } | null = null;
  const ENTRANCE_BOUNCE_DIST = GRID * 0.35;
  const ENTRANCE_BOUNCE_MS = 1400;

  /* 입구 표시 — 브랜드 색 쐐기 */
  if (entrance) {
    const n = plan.outline.length;
    const p = plan.outline[entrance.edge];
    const q = plan.outline[(entrance.edge + 1) % n];
    const len = dist(p, q) || 1;
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    const mx = p.x + (q.x - p.x) * entrance.t;
    const my = p.y + (q.y - p.y) * entrance.t;
    let nx = -uy;
    let ny = ux;
    if (!pointInPolygon({ x: mx + nx * 3, y: my + ny * 3 }, plan.outline)) {
      nx = -nx;
      ny = -ny;
    }
    const wHalf = GRID * 0.8;
    const depth = GRID * 1.6;
    const tri = new THREE.Shape();
    tri.moveTo(mx - ux * wHalf, -(my - uy * wHalf));
    tri.lineTo(mx + ux * wHalf, -(my + uy * wHalf));
    tri.lineTo(mx + nx * depth, -(my + ny * depth));
    tri.closePath();
    const wedge = new THREE.Mesh(
      new THREE.ExtrudeGeometry(tri, { depth: 7, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#cc8a3d').convertSRGBToLinear(),
        roughness: 0.75,
      }),
    );
    wedge.rotation.x = -Math.PI / 2;
    wedge.position.y = 0.5;
    wedge.castShadow = true;
    scene.add(wedge);
    entranceBounce = { mesh: wedge, nx, ny };
  }

  /* 그림자 받이 */
  const catcher = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 12, radius * 12),
    new THREE.ShadowMaterial({ opacity: look.shadow }),
  );
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.set(cx, -0.6, cz);
  catcher.receiveShadow = true;
  scene.add(catcher);

  /* 카메라 — 도면의 여덟 꼭짓점이 실제로 화면 안에 들어올 때까지 거리를 맞춘다.
     바운딩 스피어로 어림잡으면 비스듬히 내려다볼 때 모서리가 잘린다. */
  /*
   * near 를 1 로 두면 멀리서 볼 때 깊이 정밀도가 모자라 바닥 위에 얹은 방별 바닥·2D 그림이 기본 바닥과
   * 번갈아 비친다(z-fighting, 텍스처가 겹쳐 보임). 집 크기에 비례해 올린다 — 가장 가까이 다가가도(minDistance) 한참 멀다.
   */
  const camera = new THREE.PerspectiveCamera(38, width / height, Math.max(1, radius * 0.05), radius * 30);
  const target = new THREE.Vector3(cx, WALL_H * 0.42, cz);
  /* 정면 시점은 모서리 시점보다 좀 더 위에서 내려다본다 — 앞쪽 벽이 뒤를 덜 가리게 */
  /* 조립 화면(frontView)은 도면 그대로 아래쪽에서 조금 더 높이, 나머지(카드·상세)는 현관 정면에서 */
  const dir = new THREE.Vector3(faceX, (opts.elev ?? look.elev) * (opts.frontView ? 1.5 : 1.3), faceZ).normalize();
  const corners: THREE.Vector3[] = [];
  for (const y of [0, upperTop]) {
    for (const [px, pz] of [
      [b.x0, b.y0],
      [b.x1, b.y0],
      [b.x1, b.y1],
      [b.x0, b.y1],
    ]) {
      corners.push(new THREE.Vector3(px, y, pz));
    }
  }

  const fill = opts.fill ?? look.fill;
  const probeV = new THREE.Vector3();

  /** 현재 시선 방향은 두고 거리만 맞춘다 */
  const fitCamera = (viewDir: THREE.Vector3) => {
    let d = Math.max(b.w, b.h) * 2;
    /* 끝까지 맞춘다 — 0.4% 쯤에서 멈추면 크기를 조금씩 바꿀 때마다 멈춘 자리가 들쭉날쭉해
       카드를 끌어 늘리는 동안 집이 1px 씩 커졌다 작아졌다 하며 탁탁 끊겨 보였다 */
    for (let i = 0; i < 24; i++) {
      camera.position.copy(target).addScaledVector(viewDir, d);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      let worst = 0;
      for (const c of corners) {
        const p = probeV.copy(c).project(camera);
        worst = Math.max(worst, Math.abs(p.x), Math.abs(p.y));
      }
      if (Math.abs(worst - fill) < 1e-5) break;
      d *= worst / fill;
    }
    return d;
  };

  const fitDist = fitCamera(dir);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = fitDist * 0.35;
  controls.maxDistance = fitDist * 3;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.minPolarAngle = 0.25;
  if (opts.interactive === false) controls.enabled = false;

  /* 휠 확대는 이미 있으니 마우스 가운데 버튼은 확대(DOLLY) 대신 이동(PAN)에 쓴다.
     오른쪽 버튼도 이동 — 왼쪽(회전)만 남기고 나머지 둘은 같은 동작. */
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.PAN,
    RIGHT: THREE.MOUSE.PAN,
  };
  /* 손가락 두 개 = 확대(핀치)+이동을 같이 하는 three.js 기본값을 그대로 쓴다 */
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  /* 작은 카드는 기본으로 돌리기만 — 확대·이동은 `setLockView(false)` 로 열어 준다
     ("자세히보기" 로 카드가 커질 때). editor 프리셋은 처음부터 열려 있다. */
  let locked = opts.lockView ?? look.lockView;
  const applyLock = () => {
    controls.enableZoom = !locked;
    controls.enablePan = !locked;
  };
  applyLock();
  controls.update();

  /* 처음 뜰 때 살짝 돌면서 나타난다. 제자리 각도를 먼저 기억해 두고,
     거기서 클립(room-intro)의 첫 키프레임만큼 돌아간 자리에서 출발해 되돌아온다.
     도는 동안에는 조작을 막아 둔다 — 손가락 회전과 겹치면 튀기 때문. */
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* 제자리 — 화면 크기에 맞춰 잰 거리다. 카드가 커지고 작아지면 resize 가 다시 잰다. */
  const restOffset = camera.position.clone().sub(target);
  const restDir = restOffset.clone().normalize();
  const restPose: Pose = { T: target, P: new THREE.Vector3() };
  const introPose: Pose = { T: new THREE.Vector3(), P: new THREE.Vector3() };
  const wasEnabled = controls.enabled;
  const intro = Boolean(opts.intro) && !reduceMotion;
  /* 시계는 첫 프레임에 맞춘다 — 탭이 숨어 있어 rAF 가 안 돌던 동안은 흐르지 않아야
     돌아왔을 때 중간부터 튀어나오지 않는다 */
  let introStart: number | null = null;
  let introDone = !intro;

  /** 등장이 얼마나 진행됐나(시간). 0 = 막 나타난 순간, 1 = 제자리 — 속도 곡선은 클립이 건다 */
  const introK = () =>
    introStart === null ? 0 : Math.min(1, (performance.now() - introStart) / getClip('room-intro').duration);

  /* 제자리를 기준으로 k 만큼 되돌린 자리에 카메라를 놓는다.
     거리는 항상 제자리 거리에서 곱해 내므로, 도는 동안에도 화면에 꽉 차는 정도가 어긋나지 않는다. */
  const placeIntro = (k: number) => {
    restPose.P.copy(target).add(restOffset);
    poseAt(getClip('room-intro'), k, restPose, restPose, introPose);
    camera.position.copy(introPose.P);
    camera.lookAt(target);
  };

  if (intro) {
    controls.enabled = false;
    canvas.dataset.motion = 'room-intro';
    /* 첫 그림부터 이미 작고 돌아간 자리 — rAF 를 기다리다 제자리가 한 컷 비치는 걸 막는다 */
    placeIntro(0);
    controls.update();
  }

  /* ── 조립 애니메이션: 2D 평면 → 눕기 → 벽 솟기 ─────────────────────────── */
  const build = Boolean(opts.build) && !reduceMotion;
  let buildStart: number | null = null;
  let buildDone = !build;
  let overlay: THREE.Mesh | null = null;
  const BUILD_MS = 1900;
  const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  /* 위 방향은 늘 +y 로 둔다 — 바로 위(90° 조금 못 미치게)에서 볼 때도 lookAt 이 화면 위쪽을 도면 위쪽(-z)으로 잡아 준다 */
  /* 방별 바닥(PATCH_Y)보다 확실히 위 */
  const OVERLAY_Y = 0.6;
  /* k(0~1): 0 = 건물 전체가 땅속(꼭대기가 땅 높이), 1 = 제자리. 모두 같은 거리만큼 함께 올라온다 */
  const RISE = upperTop + 1;
  const placeRise = (k: number) => {
    const drop = (1 - k) * RISE;
    for (const w of wallMeshes) {
      w.mesh.scale.y = 1;
      w.mesh.position.y = w.base + (w.y0 ?? 0) + w.h / 2 - drop;
    }
    if (upperGroup) upperGroup.position.y = -drop;
  };
  /* 깔린 그림의 자리 — 떠낸 그림이 있으면 그 화면 그대로, 없으면 도면 둘레 한 칸 */
  const ov = opts.buildImage
    ? { cx: opts.buildImage.cx, cz: opts.buildImage.cy, w: opts.buildImage.w, h: opts.buildImage.h }
    : { cx, cz, w: b.w + GRID * 2, h: b.h + GRID * 2 };
  /* 위에서 봤을 때 깔린 그림이 화면에 딱 맞는 카메라 높이 — 2D 화면과 첫 장면이 똑같이 겹치게 */
  const topDist = () => {
    const fov = (camera.fov * Math.PI) / 180;
    const need = Math.max(ov.h, ov.w / camera.aspect);
    return OVERLAY_Y + need / 2 / Math.tan(fov / 2) - target.y;
  };

  if (build) {
    controls.enabled = false;
    /* 벽·문·2층은 제 크기 그대로 땅속에 묻어 두고(땅 아래는 잘려 안 보인다), 입구 쐐기는 끝에 나타난다 */
    placeRise(0);
    if (entranceBounce) entranceBounce.mesh.visible = false;

    /* 바닥에 까는 2D 평면 그림 — 떠낸 화면이 있으면 그대로, 없으면 회색 바닥 + 검은 벽선 */
    const pad = GRID;
    const S = 4;
    const c2 = document.createElement('canvas');
    c2.width = Math.ceil((b.w + pad * 2) * S);
    c2.height = Math.ceil((b.h + pad * 2) * S);
    const g = c2.getContext('2d')!;
    g.fillStyle = '#f7f7f7';
    g.fillRect(0, 0, c2.width, c2.height);
    const X = (x: number) => (x - b.x0 + pad) * S;
    const Y = (y: number) => (y - b.y0 + pad) * S;
    g.fillStyle = '#ebebeb';
    g.beginPath();
    plan.outline.forEach((p, i) => (i ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y))));
    g.closePath();
    g.fill();
    g.strokeStyle = '#1b1b1b';
    g.lineCap = 'square';
    for (const s of segs) {
      g.lineWidth = s.t * S;
      const off = s.center ? 0 : s.t / 2;
      g.beginPath();
      g.moveTo(X(s.ax + s.nx * off), Y(s.ay + s.ny * off));
      g.lineTo(X(s.bx + s.nx * off), Y(s.by + s.ny * off));
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(opts.buildImage ? opts.buildImage.image : c2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    overlay = new THREE.Mesh(
      new THREE.PlaneGeometry(ov.w, ov.h),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
    );
    overlay.rotation.x = -Math.PI / 2;
    overlay.position.set(ov.cx, OVERLAY_Y, ov.cz);
    overlay.renderOrder = 2;
    scene.add(overlay);
  }

  /* k(0~1) 만큼 위에서 제자리로 기울인 카메라 */
  const topTarget = new THREE.Vector3(ov.cx, target.y, ov.cz);
  /* 제자리 시선의 높이각·방위각 — 바로 위(90°)에서 여기까지 각도만 줄여 간다 */
  const restPitch = Math.asin(Math.max(-1, Math.min(1, restDir.y)));
  const restYaw = Math.atan2(restDir.x, restDir.z);
  const buildDir = new THREE.Vector3();
  /* k(0~1): 0 = 바로 위에서 그림에 꽉 차게, 1 = 제자리 */
  const placeBuild = (k: number) => {
    const pitch = Math.PI / 2 - 0.0002 - (Math.PI / 2 - restPitch) * k;
    const yaw = restYaw * k;
    buildDir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const d = topDist() + (restOffset.length() - topDist()) * k;
    const at = topTarget.clone().lerp(target, k);
    camera.position.copy(at).addScaledVector(buildDir, d);
    camera.lookAt(at);
  };
  if (build) placeBuild(0);

  const animateBuild = () => {
    if (buildDone) return;
    if (buildStart === null) buildStart = performance.now();
    const t = performance.now() - buildStart;
    /* ① 0.3~1.1초: 평면이 눕는다(카메라가 기운다). 앞 0.3초는 2D 와 겹친 채 가만히 — 캔버스가 페이드인하는 시간 */
    placeBuild(smooth((t - 300) / 800));
    /* ② 0.95~1.55초: 벽이 한 번에 솟는다 */
    placeRise(smooth((t - 950) / 600));
    /* ③ 1.05~1.65초: 2D 그림이 옅어지며 바닥 재질이 드러난다 */
    if (overlay) (overlay.material as THREE.MeshBasicMaterial).opacity = 1 - smooth((t - 1050) / 600);
    if (entranceBounce && t > 1550) entranceBounce.mesh.visible = true;
    dirty = true;
    if (t >= BUILD_MS) {
      buildDone = true;
      placeBuild(1);
      /* 제자리에 선 뒤에야 컨트롤을 다시 붙인다 — 여기서부터는 손으로 돌릴 수 있다 */
      controls.update();
      if (overlay) {
        scene.remove(overlay);
        overlay.geometry.dispose();
        (overlay.material as THREE.MeshBasicMaterial).map?.dispose();
        (overlay.material as THREE.Material).dispose();
        overlay = null;
      }
      controls.enabled = wasEnabled;
    }
  };

  /* 톡 누르면 그 자리를 집는다. 돌리려고 끈 것과 헷갈리지 않게
     누른 자리에서 거의 안 움직였을 때만 집은 것으로 본다. */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downAt: { x: number; y: number } | null = null;
  /* 탭과 드래그를 가르는 거리 — onUp 의 탭 판정과 같은 값 */
  const TAP_SLOP = 8;
  let dragged = false;

  const onDown = (e: PointerEvent) => {
    downAt = { x: e.clientX, y: e.clientY };
    dragged = false;
  };

  const onMove = (e: PointerEvent) => {
    if (!downAt || dragged) return;
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) <= TAP_SLOP) return;
    dragged = true;
    /* 손으로 돌리기 시작하면 카메라는 손이 잡는다 — 진행 중인 다가가기는 멈춘다 */
    focusAnim = null;
    opts.onDragStart?.();
  };

  const onUp = (e: PointerEvent) => {
    const from = downAt;
    downAt = null;
    /* 돌리는 동안 썸네일이 접혔으면 손을 뗀 뒤에 제자리로 돌아간다 */
    if (restorePending) {
      restorePending = false;
      focusOn(activeFocus, false, activeTopDown);
    }
    if (!from || !opts.onPick) return;
    /* 손가락은 누르는 동안 조금씩 흔들린다 — 그 정도는 탭으로 본다 */
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > TAP_SLOP) return;

    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(pickTargets, false)[0];
    if (!hit) return;
    opts.onPick({ x: hit.point.x, y: hit.point.z, h: hit.point.y / WALL_H });
  };

  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointermove', onMove);
  renderer.domElement.addEventListener('pointerup', onUp);

  /* 핀 — 매 프레임 3D 위치를 화면 좌표로 바꿔 알려준다.
     DOM 마커가 이 값을 그대로 쓰므로 돌려도 제자리에 붙어 있는다. */
  let anchors = opts.anchors ?? [];
  const probe = new THREE.Vector3();
  const toAnchor = new THREE.Vector3();
  let vw = width;
  let vh = height;

  /* 벽에 딱 붙은 핀은 그 벽 자신에 맞기 때문에, 벽 두께보다 작은 여유를 두고 센다 */
  const OCCLUSION_EPS = 1.5;

  /* 화면상 이 정도(px) 안으로 붙어 있어야 뭉친다 — 기본 화면에서는 핀이 낱개로 보이고,
     사실상 같은 자리에 찍힌 핀만 하나로 묶인다. 확대할수록 이 값이 줄어든다 */
  const CLUSTER_SCREEN_PX = 10;
  const fovRad = (camera.fov * Math.PI) / 180;

  /** X-Ray 로 유령이 된 자리인지 — 유령 벽은 핀을 가리지 않는다(아래 하이라이트에서 채운다) */
  let ghostAt: ((p: THREE.Vector3) => boolean) | null = null;

  const projectAnchors = () => {
    if (!opts.onAnchors) return;
    /* 회전은 카메라 "거리"를 안 바꾸므로, 뭉침 기준을 거리(=확대 수준)에만 매어 두면
       돌리다가 우연히 겹쳐 보이는 것과 실제로 확대해서 가까워진 것을 구분할 수 있다. */
    const camDist = camera.position.distanceTo(target);
    const worldPerPixel = (2 * camDist * Math.tan(fovRad / 2)) / vh;
    const clusterWorldThreshold = CLUSTER_SCREEN_PX * worldPerPixel;

    opts.onAnchors(
      anchors.map((a) => {
        probe.set(a.x, (a.h ?? 0) * WALL_H, a.y);

        toAnchor.copy(probe).sub(camera.position);
        const reach = toAnchor.length();
        raycaster.set(camera.position, toAnchor.normalize());
        const blocker = raycaster.intersectObjects(pickTargets, false).find((h) => !ghostAt?.(h.point));

        probe.project(camera);
        return {
          x: (probe.x * 0.5 + 0.5) * vw,
          y: (-probe.y * 0.5 + 0.5) * vh,
          front: probe.z < 1,
          occluded: !!blocker && blocker.distance < reach - OCCLUSION_EPS,
        };
      }),
      clusterWorldThreshold,
    );
  };

  /* 맵은 화면마다 붙어 있으므로 가만히 있을 때는 그리지 않는다.
     돌리는 동안에는 controls.update() 가 계속 true 를 돌려주어 이어서 그린다.
     입구 쐐기가 있으면 그 흔들림 때문에 계속 그린다(아래 animateEntrance). */
  let dirty = true;
  controls.addEventListener('change', () => {
    dirty = true;
  });

  const animateEntrance = () => {
    if (!entranceBounce) return;
    const wave = Math.sin((performance.now() / ENTRANCE_BOUNCE_MS) * Math.PI * 2) * ENTRANCE_BOUNCE_DIST;
    entranceBounce.mesh.position.x = entranceBounce.nx * wave;
    entranceBounce.mesh.position.z = entranceBounce.ny * wave;
    dirty = true;
  };

  /* 한 구역으로 다가가기 — 보던 방향은 그대로, 바라보는 점과 거리만 옮긴다 */
  /* 길이·속도 곡선·지나가는 길은 카메라 클립에 있다 — 보는 방향이 그대로면 `room-focus`,
     방향이 바뀌면(비스듬히 ↔ 위에서) `room-topdown` (motion/clips/*.json) */
  const focusMs = () => getClip('room-focus').duration;
  let focusAnim: {
    t0: number;
    fromT: THREE.Vector3;
    toT: THREE.Vector3;
    fromP: THREE.Vector3;
    toP: THREE.Vector3;
    clip?: ClipId;
  } | null = null;
  /* 보는 방향이 이만큼(rad, 약 20°) 넘게 달라지면 "방향이 바뀌는" 전환으로 친다 */
  const TURN_MIN = 0.35;
  const focusFrom: Pose = { T: new THREE.Vector3(), P: new THREE.Vector3() };
  const focusTo: Pose = { T: new THREE.Vector3(), P: new THREE.Vector3() };
  const focusPose: Pose = { T: new THREE.Vector3(), P: new THREE.Vector3() };
  const baseMinDistance = controls.minDistance;
  /* 등장 회전 중에 들어온 확대 요청 — 회전이 끝나면 이어서 한다(둘이 동시에 카메라를 잡으면 끊겨 보인다) */
  let pendingFocus: { x0: number; y0: number; x1: number; y1: number } | null | undefined;
  let pendingTopDown = false;
  /* 지금 다가가 있는 구역 — 화면 크기가 바뀌면 다시 맞춘다 */
  let activeFocus: { x0: number; y0: number; x1: number; y1: number } | null = null;
  let rightInset = 0;
  /* 오른쪽이 목록에 덮였을 때 방을 얼마나 비켜 둘지 — 덮인 폭에 곱한다. 0.5 면 남은 자리 한가운데인데,
     목록 쪽이 비어 보여 방이 왼쪽으로 쏠려 보였다(2026-10-12 요청) — 그보다 살짝 오른쪽에 둔다 */
  const INSET_SHIFT = 0.35;
  /* 핀이 이만큼 안쪽에 들어와야 "보인다"로 친다 — 위쪽은 '방 이름' 같은 버튼 줄 자리까지 비운다 */
  const FIT_EDGE = 24;
  const FIT_TOP = 52;
  const fitCam = new THREE.PerspectiveCamera();
  /** 화면에 다 보여야 하는 것 — 핀 자리 p 와, 그 위로 펼쳐지는 썸네일 높이(up)·반폭(half) px */
  type Fit = { p: THREE.Vector3; up: number; half: number };
  const inView = (cam: THREE.PerspectiveCamera, f: Fit) => {
    cam.updateMatrixWorld();
    const s = f.p.clone().project(cam);
    const x = ((s.x + 1) / 2) * vw;
    const y = ((1 - s.y) / 2) * vh;
    const half = Math.max(f.half, 12);
    /* 썸네일이 떠 있으면 핀 위나 아래 한쪽에 다 들어가면 된다 — 위로 잘리면 아래로 펼친다(RoomScene data-flip).
       버튼 줄 위로 겹쳐도 읽힌다. 핀 동그라미 반지름+틈(16)만큼 더 본다 */
    const reach = f.up + 16;
    const top = f.up > 0 ? y - reach >= 8 || y + reach <= vh - 8 : y >= FIT_TOP;
    /* 오른쪽 목록과는 살짝만 띄우면 된다 — 목록 바로 옆까지는 보인다 */
    const rightEdge = rightInset > 0 ? vw - rightInset - 8 : vw - FIT_EDGE;
    return s.z < 1 && x - half >= FIT_EDGE && x + half <= rightEdge && top && y <= vh - FIT_EDGE;
  };
  /* fit 이 화면 안에 들어올 때까지 바라보는 점은 그대로 두고 뒤로만 물러난 거리. place(d) = 그 거리에서 바라볼 점.
     물러날수록 핀은 화면 가운데로 모일 뿐이라, 작은 도면에서는 썸네일(142px)이 끝내 다 안 들어올 수 있다 —
     그럴 땐 썸네일 높이를 빼고 핀만 들어오게 맞추고, 그래도 안 되면 움직이지 않는다. 최대 FIT_MAX 배까지만 물러난다 */
  const FIT_MAX = 2.2;
  const fitDistance = (fit: Fit, viewDir: THREE.Vector3, place: (d: number) => THREE.Vector3, d0: number) => {
    fitCam.copy(camera);
    const ok = (f: Fit, d: number) => {
      const t = place(d);
      fitCam.position.copy(t).addScaledVector(viewDir, d);
      fitCam.lookAt(t);
      return inView(fitCam, f);
    };
    const tries: Fit[] = [fit, { ...fit, up: 0 }, { ...fit, up: 0, half: 0 }];
    const f = tries.find((t) => ok(t, d0 * FIT_MAX));
    if (!f) return d0;
    let d = d0;
    while (d < d0 * FIT_MAX && !ok(f, d)) d *= 1.06;
    return Math.min(d, d0 * FIT_MAX);
  };
  /* 위에서 내려다보기 전에 보던 방향 — 핀에서 돌아올 때 이 방향으로 */
  let savedDir: THREE.Vector3 | null = null;
  /* 위에서 보는 동안 풀어 둔 높이각 제한 — 원래 방향으로 다 돌아온 뒤에 되돌린다(도중에 되돌리면 update 가 카메라를 끌어당긴다) */
  const baseMinPolar = controls.minPolarAngle;
  let polarRestore = false;
  /* 지금 구역을 위에서 보고 있는지 — 핀에서 돌아오거나 크기가 바뀌어 다시 맞출 때 그대로 */
  let activeTopDown = false;
  /** 위에서 보기 방향 — 보던 쪽을 가장 가까운 도면 축(동서남북)에 맞춰 벽이 화면에 반듯하게 선다.
   *  정확히 수직이면 lookAt 이 화면 위쪽을 못 정해 도는 수가 있어 아주 조금 기울인다 */
  const topDownView = () => {
    if (!savedDir) savedDir = camera.position.clone().sub(controls.target).normalize();
    const flat =
      Math.abs(savedDir.x) > Math.abs(savedDir.z)
        ? new THREE.Vector3(Math.sign(savedDir.x), 0, 0)
        : new THREE.Vector3(0, 0, Math.sign(savedDir.z) || 1);
    controls.minPolarAngle = 0;
    polarRestore = false;
    const viewDir = new THREE.Vector3(0, 1, 0).addScaledVector(flat, 0.02).normalize();
    /* 위에서 볼 때 화면 위쪽 = 카메라에서 멀어지는 바닥 방향 */
    const screenUp = flat.clone().negate();
    return { viewDir, screenUp, alongX: flat.x !== 0 };
  };
  /** fit: 이 점(고른 핀)이 화면 밖이면 옮기지 않고 그만큼 뒤로 물러나 보이게 한다 */
  const focusOn = (
    box: { x0: number; y0: number; x1: number; y1: number } | null,
    instant = false,
    topDown = false,
    fit?: Fit,
  ) => {
    if (!introDone) {
      pendingFocus = box;
      pendingTopDown = topDown;
      return;
    }
    activeFocus = box;
    activeTopDown = topDown && !!box;
    if (box && activeTopDown) {
      const fov = (camera.fov * Math.PI) / 180;
      const { viewDir, screenUp, alongX } = topDownView();
      /* 위에서 보면 화면 세로 = 보는 축 방향 길이, 가로 = 그 옆 축. 오른쪽 목록이 덮는 폭은 빼고 맞춘다 */
      const sx = Math.max(box.x1 - box.x0, GRID * 4);
      const sy = Math.max(box.y1 - box.y0, GRID * 4);
      const vert = alongX ? sx : sy;
      const horiz = alongX ? sy : sx;
      const aspect = Math.max(0.3, (vw - rightInset) / vh);
      /* 방 전체가 다 들어오게 — 둘레 여유 1.35배, 벽 꼭대기는 카메라에 벽 높이만큼 가까워 크게 보이니 그만큼 더 뒤로 */
      const fitDist = (Math.max(vert, horiz / aspect) * 1.35) / 2 / Math.tan(fov / 2) + WALL_H;
      const right = new THREE.Vector3().crossVectors(screenUp, viewDir).normalize();
      const place = (d: number) => {
        const t = new THREE.Vector3((box.x0 + box.x1) / 2, 0, (box.y0 + box.y1) / 2);
        if (rightInset > 0) t.addScaledVector(right, rightInset * INSET_SHIFT * ((2 * d * Math.tan(fov / 2)) / vh));
        return t;
      };
      const dist = fit ? fitDistance(fit, viewDir, place, fitDist) : fitDist;
      controls.minDistance = Math.min(baseMinDistance, fitDist * 0.8);
      const toT = place(dist);
      const toP = toT.clone().addScaledVector(viewDir, dist);
      if (instant) {
        controls.target.copy(toT);
        camera.position.copy(toP);
        camera.lookAt(toT);
        dirty = true;
        return;
      }
      focusAnim = { t0: performance.now(), fromT: controls.target.clone(), toT, fromP: camera.position.clone(), toP };
      return;
    }
    const viewDir = savedDir ?? camera.position.clone().sub(controls.target).normalize();
    if (savedDir) {
      savedDir = null;
      polarRestore = true;
    }
    let toT: THREE.Vector3;
    let dist: number;
    if (box) {
      toT = new THREE.Vector3((box.x0 + box.x1) / 2, WALL_H * 0.3, (box.y0 + box.y1) / 2);
      const fov = (camera.fov * Math.PI) / 180;
      /* 너무 바짝 붙지 않게 — 구역이 작아도 최소 6칸 크기로, 둘레를 넉넉히(위쪽 버튼 줄에 가리지 않게) */
      const bw = Math.max(box.x1 - box.x0, GRID * 6);
      const bh = Math.max(box.y1 - box.y0, GRID * 6);
      /* 가로로 긴 카드는 위쪽 버튼 줄에 가리지 않게 넉넉히, 세로로 긴 화면(위치 지정 시트)은 더 바짝 */
      const room = camera.aspect < 1.2 ? 1.9 : 2.6;
      const baseDist = Math.min(restOffset.length(), (Math.max(bh, bw / camera.aspect) * room) / 2 / Math.tan(fov / 2));
      controls.minDistance = Math.min(baseMinDistance, baseDist * 0.8);
      /* 오른쪽이 덮여 있으면 바라보는 점을 오른쪽으로 비켜 — 구역이 남은 자리에 온다(INSET_SHIFT) */
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const center = toT.clone();
      const place = (d: number) => {
        const t = center.clone();
        if (rightInset > 0) t.addScaledVector(right, rightInset * INSET_SHIFT * ((2 * d * Math.tan(fov / 2)) / vh));
        return t;
      };
      dist = fit ? fitDistance(fit, viewDir, place, baseDist) : baseDist;
      toT = place(dist);
    } else {
      toT = target.clone();
      dist = restOffset.length();
      controls.minDistance = baseMinDistance;
    }
    const toP = toT.clone().addScaledVector(viewDir, dist);
    if (instant) {
      controls.target.copy(toT);
      camera.position.copy(toP);
      camera.lookAt(toT);
      dirty = true;
      return;
    }
    focusAnim = {
      t0: performance.now(),
      fromT: controls.target.clone(),
      toT,
      fromP: camera.position.clone(),
      toP,
    };
  };
  /* 핀 하나로 다가가기 — 보던 방향은 그대로, 핀이 가운데보다 살짝 아래에 오게 */
  const PIN_ZOOM = 0.6;
  let pinFocused = false;
  /* 핀을 펼치기 전 방을 위에서 보고 있었는지 — 접으면 그 시점으로 돌아간다 */
  let pinPrevTopDown = false;
  let restorePending = false;
  /** topDown: 핀 바로 위에서 내려다본다 (오른쪽 핀 목록에서 골랐을 때) */
  const focusPin = (a: SceneAnchor | null, belowPx = 0, topDown = false) => {
    if (!a) {
      if (!pinFocused) return;
      pinFocused = false;
      activeTopDown = pinPrevTopDown;
      /* 돌리는 중에 접혔으면 손을 뗄 때까지 기다린다 — 손과 카메라를 두고 다투지 않게 */
      if (downAt && dragged) restorePending = true;
      else focusOn(activeFocus, false, activeTopDown);
      return;
    }
    if (!introDone) return;
    restorePending = false;
    /* 방에 다가가 있으면 핀이 아니라 그 방을 가운데에 둔 채 위에서 내려다본다 (2026-10-12 요청: 핀 말고 방이 가운데) */
    if (activeFocus) {
      if (!pinFocused) pinPrevTopDown = activeTopDown;
      pinFocused = true;
      /* 고른 핀이 화면(목록에 덮인 자리 빼고) 밖이면 카메라를 핀 쪽으로 옮기지 않고, 방을 가운데에 둔 채
         핀이 들어올 만큼만 뒤로 물러난다 (2026-10-12 요청) */
      /* belowPx 는 썸네일(100×142) 높이의 절반으로 들어온다 — 썸네일이 통째로 보이게 그 크기까지 함께 맞춘다 */
      const fit: Fit = { p: new THREE.Vector3(a.x, (a.h ?? 0) * WALL_H, a.y), up: belowPx * 2, half: belowPx * (100 / 142) };
      const top = activeTopDown || topDown;
      if (focusAnim || top !== activeTopDown || !inView(camera, fit)) focusOn(activeFocus, false, top, fit);
      return;
    }
    pinFocused = true;
    let viewDir = camera.position.clone().sub(controls.target).normalize();
    /* 위에서 보기 — 보던 쪽(화면 위쪽 방향)은 그대로 두고 거의 수직으로 세운다.
       정확히 수직이면 lookAt 이 화면 위쪽을 못 정해 도는 수가 있어 아주 조금 기울인다 */
    let screenUp: THREE.Vector3 | null = null;
    if (topDown) {
      const v = topDownView();
      viewDir = v.viewDir;
      screenUp = v.screenUp;
    }
    /* 처음 거리의 60% — 이미 더 가까이 있으면 그대로 */
    const dist = Math.max(
      controls.minDistance,
      Math.min(camera.position.distanceTo(controls.target), restOffset.length() * PIN_ZOOM),
    );
    /* 바라보는 점을 핀에서 화면 위쪽으로 belowPx 만큼 올리면 핀이 그만큼 아래에 보인다 */
    const up = screenUp ?? new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const worldPerPixel = (2 * dist * Math.tan(fovRad / 2)) / vh;
    const toT = new THREE.Vector3(a.x, (a.h ?? 0) * WALL_H, a.y).addScaledVector(up, belowPx * worldPerPixel);
    /* 오른쪽이 목록에 덮여 있으면 그 폭의 절반만큼 비켜서 — 핀이 남은 자리 가운데에 온다 (카메라 기준 오른쪽 = 위 × 뒤) */
    if (rightInset > 0) {
      const right = screenUp ? new THREE.Vector3().crossVectors(up, viewDir).normalize() : new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      toT.addScaledVector(right, (rightInset / 2) * worldPerPixel);
    }
    focusAnim = {
      t0: performance.now(),
      fromT: controls.target.clone(),
      toT,
      fromP: camera.position.clone(),
      toP: toT.clone().addScaledVector(viewDir, dist),
    };
  };
  const animateFocus = () => {
    if (!focusAnim) return;
    focusFrom.T.copy(focusAnim.fromT);
    focusFrom.P.copy(focusAnim.fromP);
    focusTo.T.copy(focusAnim.toT);
    focusTo.P.copy(focusAnim.toP);
    if (!focusAnim.clip) {
      const a = focusFrom.P.clone().sub(focusFrom.T);
      const b = focusTo.P.clone().sub(focusTo.T);
      focusAnim.clip = a.angleTo(b) > TURN_MIN ? 'room-topdown' : 'room-focus';
    }
    const clip = getClip(focusAnim.clip);
    const k = Math.min(1, (performance.now() - focusAnim.t0) / clip.duration);
    poseAt(clip, k, focusFrom, focusTo, focusPose);
    controls.target.copy(focusPose.T);
    camera.position.copy(focusPose.P);
    camera.lookAt(controls.target);
    dirty = true;
    if (k >= 1) {
      focusAnim = null;
      if (polarRestore) {
        polarRestore = false;
        controls.minPolarAngle = baseMinPolar;
      }
    }
  };

  /* ── 층별 흐리기 — 2층 묶음은 재질을 따로 떠서 1층과 따로 흐려진다 ── */
  const FLOOR_FADE = 0.03;
  const FADE_MS = 280;
  const upperMats = new Set<THREE.Material>();
  const lowerMats = new Set<THREE.Material>();
  const upperMeshes: THREE.Object3D[] = [];
  const lowerMeshes: THREE.Object3D[] = [];
  const matBase = new Map<THREE.Material, { opacity: number; transparent: boolean; depthWrite: boolean }>();
  if (upperGroup) {
    const clones = new Map<THREE.Material, THREE.Material>();
    upperGroup.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m)) return;
      if (!clones.has(m)) clones.set(m, m.clone());
      (o as THREE.Mesh).material = clones.get(m)!;
      upperMats.add(clones.get(m)!);
      upperMeshes.push(o);
    });
    const skip = new Set<THREE.Object3D>([upperGroup, catcher]);
    const walk = (o: THREE.Object3D) => {
      if (skip.has(o)) return;
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && !Array.isArray(m) && o !== overlay) {
        lowerMats.add(m);
        lowerMeshes.push(o);
      }
      o.children.forEach(walk);
    };
    scene.children.forEach(walk);
    for (const m of [...upperMats, ...lowerMats]) matBase.set(m, { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite });
  }
  const applyFade = (mats: Set<THREE.Material>, meshes: THREE.Object3D[], a: number) => {
    for (const m of mats) {
      const b = matBase.get(m)!;
      const transparent = b.transparent || a < 0.999;
      if (m.transparent !== transparent) {
        m.transparent = transparent;
        m.needsUpdate = true;
      }
      m.opacity = b.opacity * a;
      m.depthWrite = b.depthWrite && a > 0.5;
    }
    /* 거의 투명한 층은 그림자도 드리우지 않는다 */
    for (const o of meshes) if ((o as THREE.Mesh).isMesh) o.castShadow = a > 0.5;
  };
  let fadeNow = { lo: 1, up: 1 };
  let fadeAnim: { t0: number; from: { lo: number; up: number }; to: { lo: number; up: number } } | null = null;
  const setFloorView = (mode: 'all' | 'lower' | 'upper') => {
    if (!upperGroup) return;
    fadeAnim = {
      t0: performance.now(),
      from: { ...fadeNow },
      to: { lo: mode === 'upper' ? FLOOR_FADE : 1, up: mode === 'lower' ? FLOOR_FADE : 1 },
    };
  };
  const animateFade = () => {
    if (!fadeAnim) return;
    const k = smooth((performance.now() - fadeAnim.t0) / FADE_MS);
    fadeNow = {
      lo: fadeAnim.from.lo + (fadeAnim.to.lo - fadeAnim.from.lo) * k,
      up: fadeAnim.from.up + (fadeAnim.to.up - fadeAnim.from.up) * k,
    };
    applyFade(lowerMats, lowerMeshes, fadeNow.lo);
    applyFade(upperMats, upperMeshes, fadeNow.up);
    dirty = true;
    if (k >= 1) fadeAnim = null;
  };

  /* ── 방 하이라이트 — 고른 방 말고 나머지를 가린다(2026-10-15, 예전엔 주황 뚜껑 + 굵은 테두리).
     벽 꼭대기 높이에 고른 방 자리만 구멍을 뚫은 큰 판을 눕힌다. 카메라는 늘 그 높이보다 위라
     다른 방(바닥·벽·가구)은 모두 이 판을 지나서 보여 한꺼번에 어두워지고(dark) 바래진다(light).
     벽은 방끼리 나눠 쓰므로 재질을 방마다 흐리는 것보다 이쪽이 깔끔하다 — 구멍 아래 고른 방만 원래 색.
     작은 방(욕실·현관)도 위에서 보이는 높이라 앞벽에 가려지지 않는다(2026-10-11 실측).
     층별 흐리기 재질 수집 뒤에 만들어 거기 섞이지 않게 한다 ── */
  /* 처음엔 덮지 않는다 — 카메라가 그 방 위로 거의 다 옮겨 갔을 때(HL_AFTER) 바깥에서 방 쪽으로 어둠이
     사사삭 조여 들어온다(조리개처럼 구멍이 집 전체 크기에서 방 크기로 줄며 진해진다, 2026-10-15 요청).
     덮인 채 다른 방으로 바꾸면 걷지 않고 구멍만 카메라와 함께 새 방으로 옮긴다(hlMorph). 방을 풀면 빠르게 걷는다 */
  const HL_IN_MS = 340;
  const HL_OUT_MS = 160;
  /** 카메라 이동이 이만큼 진행됐을 때 덮기 시작 */
  const HL_AFTER = 0.6;
  /** 'dark' = 나머지를 어둡게, 'light' = 카드 배경색으로 바래게(투명해 보이게) */
  const DIM_TONE: 'dark' | 'light' = 'dark';
  const DIM = DIM_TONE === 'dark' ? { color: 0x1e273d, opacity: 0.5 } : { color: 0xf3f4f6, opacity: 0.72 };
  /** 판이 집 바깥까지 넉넉히 덮도록 — 카메라가 멀리 물러나도 가장자리가 안 보이게 */
  const DIM_REACH = 1e4;
  /**
   * 고른 방 드러내기 방식 — 'spotlight' = 나머지를 어둡게 덮기, 'xray' = 나머지를 유령처럼 비치게(2026-10-15 시험).
   * X-Ray 는 모든 집 재질의 셰이더에 "이 점이 고른 방 박스 안인가"를 끼워 넣는다. 벽을 방끼리 나눠 써도
   * 화면의 점 단위로 가르니 벽을 쪼갤 필요가 없다. 밖의 점은 밝은 색으로 바래고, 벽 · 가구(바닥보다 높은 점)는
   * 4×4 격자 무늬로 일부를 지워 뒤가 비쳐 보이게 한다 — 반투명 섞기와 달리 깊이가 그대로라 그리는 순서가 꼬이지 않는다
   */
  const FOCUS_STYLE = 'xray' as 'spotlight' | 'xray';
  /** 벽 · 가구를 얼마나 지울지(0~1) 와 바랜 색 · 바래는 정도 */
  const XRAY_CUT = 0.72;
  const XRAY_TINT = 0xe9edf5;
  const XRAY_WASH = 0.6;
  const xU = {
    uXBox: { value: new THREE.Vector4(0, 0, 0, 0) },
    uXY: { value: new THREE.Vector2(-1, WALL_H + 1) },
    uXPad: { value: 0 },
    uXOn: { value: 0 },
    uXTint: { value: new THREE.Color(XRAY_TINT).convertSRGBToLinear() },
    uXWash: { value: XRAY_WASH },
    uXCut: { value: XRAY_CUT },
  };
  if (FOCUS_STYLE === 'xray') {
    const skip = new Set<THREE.Object3D>([catcher, ...(overlay ? [overlay] : [])]);
    const patched = new Set<THREE.Material>();
    const patch = (m: THREE.Material) => {
      if (patched.has(m) || (m as THREE.ShadowMaterial).isShadowMaterial) return;
      patched.add(m);
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, xU);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vXWorld;')
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
            vec4 xw = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              xw = instanceMatrix * xw;
            #endif
            vXWorld = (modelMatrix * xw).xyz;`,
          );
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            varying vec3 vXWorld;
            uniform vec4 uXBox; uniform vec2 uXY; uniform float uXPad, uXOn, uXWash, uXCut; uniform vec3 uXTint;
            float xBayer(vec2 p) {
              int i = int(mod(p.x, 4.0)) + int(mod(p.y, 4.0)) * 4;
              float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
              return (m[i] + 0.5) / 16.0;
            }`,
          )
          .replace(
            '#include <dithering_fragment>',
            `#include <dithering_fragment>
            if (uXOn > 0.0) {
              float inX = step(uXBox.x - uXPad, vXWorld.x) * step(vXWorld.x, uXBox.z + uXPad);
              float inZ = step(uXBox.y - uXPad, vXWorld.z) * step(vXWorld.z, uXBox.w + uXPad);
              float inY = step(uXY.x, vXWorld.y) * step(vXWorld.y, uXY.y);
              float ghost = uXOn * (1.0 - inX * inZ * inY);
              if (ghost > 0.0) {
                gl_FragColor.rgb = mix(gl_FragColor.rgb, uXTint, ghost * uXWash);
                /* 바닥(방 높이 기준 2 미만)은 지우지 않는다 — 바닥까지 뚫리면 집 모양이 사라진다 */
                if (vXWorld.y - uXY.x > 3.0 && xBayer(gl_FragCoord.xy) < ghost * uXCut) discard;
              }
            }`,
          );
      };
      m.customProgramCacheKey = () => 'room-xray';
      m.needsUpdate = true;
    };
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || skip.has(o)) return;
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(patch);
    });
  }
  /** 고른 방 박스(+여유) 밖이면 유령 — 핀 가림 판정이 쓴다 */
  const xrayGhost = (h: HlBox, pad: number) => (p: THREE.Vector3) =>
    p.x < h.x0 - pad || p.x > h.x1 + pad || p.z < h.z0 - pad || p.z > h.z1 + pad || p.y < h.y - WALL_H - 1.5 || p.y > h.y + 1;
  /** 벽은 방 경계선 위(가운데 · 바깥)에 서므로 두께만큼 넉넉히 넣어야 고른 방의 벽이 온전히 남는다 */
  const XRAY_WALL_PAD = WALL_T + 0.5;
  const applyXray = (h: HlBox, on: number, pad: number) => {
    xU.uXBox.value.set(h.x0, h.z0, h.x1, h.z1);
    xU.uXY.value.set(h.y - WALL_H - 1.5, h.y + 1);
    xU.uXPad.value = pad;
    xU.uXOn.value = on;
    ghostAt = on > 0.5 ? xrayGhost(h, pad) : null;
  };

  const hlDimMat = new THREE.MeshBasicMaterial({ color: DIM.color, transparent: true, opacity: 0, depthWrite: false });
  const hlDim = new THREE.Mesh(new THREE.BufferGeometry(), hlDimMat);
  hlDim.rotation.x = -Math.PI / 2;
  hlDim.renderOrder = 3;
  hlDim.visible = false;
  scene.add(hlDim);
  type HlBox = { x0: number; z0: number; x1: number; z1: number; y: number };
  /** 지금 그리고 있는 구멍(방) · 다음에 덮을 방(카메라가 닿기를 기다리는 중) */
  let hlShown: HlBox | null = null;
  let hlWant: HlBox | null = null;
  let hlPending = false;
  let hlNow = 0;
  let hlAnim: { t0: number; from: number; to: number; ms: number } | null = null;
  const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  /** 구멍을 방 둘레로 m 만큼 넓혀 판을 다시 만든다 (꼭짓점 8개라 매 프레임 만들어도 가볍다). 눕히면 로컬 y 가 -z */
  const buildLid = (h: HlBox, m: number) => {
    const R = DIM_REACH;
    const lid = new THREE.Shape([
      new THREE.Vector2(-R, R),
      new THREE.Vector2(R, R),
      new THREE.Vector2(R, -R),
      new THREE.Vector2(-R, -R),
    ]);
    lid.holes.push(
      new THREE.Path([
        new THREE.Vector2(h.x0 - m, -(h.z0 - m)),
        new THREE.Vector2(h.x0 - m, -(h.z1 + m)),
        new THREE.Vector2(h.x1 + m, -(h.z1 + m)),
        new THREE.Vector2(h.x1 + m, -(h.z0 - m)),
      ]),
    );
    hlDim.geometry.dispose();
    hlDim.geometry = new THREE.ShapeGeometry(lid);
    hlDim.position.set(0, h.y, 0);
  };
  /** 조리개가 얼마나 열려 있는지 — 다 열리면 방 크기의 1.2배 + 4칸만큼 넓다 */
  const irisOf = (h: HlBox) => Math.max(h.x1 - h.x0, h.z1 - h.z0) * 1.2 + GRID * 4;
  /** 덮인 채 다른 방으로 옮길 때 — 구멍이 카메라와 같은 시간 · 곡선으로 새 방으로 미끄러진다(다시 밝아지지 않게, 2026-10-15) */
  let hlMorph: { t0: number; from: HlBox; to: HlBox } | null = null;
  const lerpBox = (p: HlBox, q: HlBox, k: number): HlBox => ({
    x0: p.x0 + (q.x0 - p.x0) * k,
    x1: p.x1 + (q.x1 - p.x1) * k,
    z0: p.z0 + (q.z0 - p.z0) * k,
    z1: p.z1 + (q.z1 - p.z1) * k,
    y: p.y + (q.y - p.y) * k,
  });
  const highlight = (box: { x0: number; y0: number; x1: number; y1: number; level?: number } | null, color?: string) => {
    if (color) hlDimMat.color.set(color).convertSRGBToLinear();
    hlWant = box
      ? {
          x0: Math.min(box.x0, box.x1),
          x1: Math.max(box.x0, box.x1),
          z0: Math.min(box.y0, box.y1),
          z1: Math.max(box.y0, box.y1),
          y: (box.level ?? 0) + WALL_H + 0.5,
        }
      : null;
    dirty = true;
    /* 이미 덮여 있거나 덮이는 중이면 — 걷지 않고 구멍만 새 방으로 옮긴다 */
    if (hlWant && hlShown && (hlNow > 0 || hlAnim) && !(hlAnim && hlAnim.to === 0)) {
      const from = hlMorph ? lerpBox(hlMorph.from, hlMorph.to, smooth((performance.now() - hlMorph.t0) / focusMs())) : hlShown;
      hlMorph = { t0: performance.now(), from, to: hlWant };
      hlShown = hlWant;
      hlPending = false;
      return;
    }
    hlPending = !!hlWant;
    /* 방을 풀면 걷는다 */
    if (hlNow > 0 || hlAnim) hlAnim = { t0: performance.now(), from: hlNow, to: 0, ms: HL_OUT_MS };
  };
  const animateHighlight = () => {
    /* 걷힌 상태에서 기다리던 방이 있으면 — 카메라가 거의 다 왔을 때 조여 들기 시작 */
    if (hlPending && !hlAnim && hlNow === 0 && introDone) {
      const camK = focusAnim ? (performance.now() - focusAnim.t0) / getClip(focusAnim.clip ?? 'room-focus').duration : 1;
      if (camK >= HL_AFTER && hlWant) {
        hlPending = false;
        hlShown = hlWant;
        hlMorph = null;
        hlDim.visible = FOCUS_STYLE === 'spotlight';
        hlAnim = { t0: performance.now(), from: 0, to: 1, ms: HL_IN_MS };
      }
    }
    if ((!hlAnim && !hlMorph) || !hlShown) return;
    if (hlAnim) {
      const raw = reduceMotion ? 1 : (performance.now() - hlAnim.t0) / hlAnim.ms;
      const k = hlAnim.to > hlAnim.from ? easeOut(raw) : smooth(raw);
      hlNow = hlAnim.from + (hlAnim.to - hlAnim.from) * k;
      hlDimMat.opacity = DIM.opacity * hlNow;
      if (raw >= 1) {
        hlNow = hlAnim.to;
        hlAnim = null;
        if (hlNow === 0) {
          hlDim.visible = false;
          hlMorph = null;
        }
      }
    }
    let hole = hlShown;
    if (hlMorph) {
      const raw = reduceMotion ? 1 : (performance.now() - hlMorph.t0) / focusMs();
      hole = lerpBox(hlMorph.from, hlMorph.to, smooth(raw));
      if (raw >= 1) hlMorph = null;
    }
    if (FOCUS_STYLE === 'spotlight') buildLid(hole, irisOf(hole) * (1 - hlNow));
    else applyXray(hole, hlNow, XRAY_WALL_PAD + irisOf(hole) * (1 - hlNow));
    dirty = true;
  };

  const animateIntro = () => {
    if (introDone) return;
    if (introStart === null) introStart = performance.now();
    const k = introK();
    placeIntro(k);
    dirty = true;
    if (k >= 1) {
      introDone = true;
      controls.enabled = wasEnabled;
      if (pendingFocus !== undefined) {
        const box = pendingFocus;
        pendingFocus = undefined;
        focusOn(box, false, pendingTopDown);
      }
    }
  };

  /* 모션 에디터의 "바깥에서 보기" — 클립이 움직이는 카메라는 그대로 두고 다른 카메라로 그린다 */
  let renderCam: THREE.Camera | null = null;
  let drawnOnce = false;
  const draw = () => {
    dirty = false;
    renderer.render(scene, renderCam ?? camera);
    projectAnchors();
    if (!drawnOnce) {
      drawnOnce = true;
      opts.onFirstDraw?.();
    }
  };

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    animateBuild();
    animateIntro();
    animateEntrance();
    animateFocus();
    animateFade();
    animateHighlight();
    /*
     * 조립 애니메이션 중에는 OrbitControls 를 돌리지 않는다.
     * update() 는 카메라를 controls.target(집 가운데) 둘레로 다시 놓고 minPolarAngle(0.25rad≈14°)로
     * 높이각을 깎아서, 바로 위에서 내려다보는 첫 장면이 살짝 기울어져 버린다.
     */
    const moving = buildDone ? controls.update() : false;
    if (!dirty && !moving) return;
    draw();
  };
  loop();

  return {
    focusOn: (box, topDown) => focusOn(box, false, topDown),
    focusPin,
    highlight,
    setRightInset(px) {
      rightInset = px;
    },
    setFloorView,
    setLockView(next) {
      locked = next;
      applyLock();
    },
    resize(w, h) {
      vw = w;
      vh = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (introDone) {
        /* 가로세로 비가 바뀌면 보던 각도는 두고 거리만 다시 맞춘다.
           fitCamera 는 재는 동안 camera.position 을 움직인다 —
           거리를 먼저 받아 두지 않으면 옮겨진 자리에 또 더해져 두 배로 밀려난다. */
        /* 위에서 보는 중이면 그 전 각도로 잰다 — 집 전체로 돌아갈 자리가 위에서 보기로 바뀌지 않게 */
        /* 집 전체로 돌아가는 중이면 도착할 방향으로 — 도는 도중의 각도로 재면 제자리 각도가 틀어진다 */
        const viewDir =
          savedDir?.clone() ??
          (focusAnim && !activeFocus
            ? focusAnim.toP.clone().sub(focusAnim.toT).normalize()
            : camera.position.clone().sub(controls.target).normalize());
        const dist = fitCamera(viewDir);
        camera.position.copy(target).addScaledVector(viewDir, dist);
        controls.target.copy(target);
        restOffset.copy(viewDir).multiplyScalar(dist);
        /* 한 방에 다가가 있던 중이면 새 크기에 맞춰 다시 그 방으로 — 안 그러면 크기가 바뀔 때 집 전체로 튄다 */
        if (activeFocus) {
          focusAnim = null;
          focusOn(activeFocus, true, activeTopDown);
        } else if (focusAnim) {
          /* 집 전체로 돌아가는 중에 카드가 줄어들면(방 고르기를 풀 때) 도착 자리를 새 크기로 다시 잡는다 —
             안 그러면 큰 카드 기준 거리로 도착해 집이 작게 보인다 */
          focusAnim.toT = target.clone();
          focusAnim.toP = target.clone().add(restOffset);
          camera.position.copy(focusAnim.fromP);
          controls.target.copy(focusAnim.fromT);
        }
      } else {
        /* 등장 중이라면 지금 돌아가 있는 각도가 아니라 "제자리" 각도로 다시 잰다.
           돌아간 각도로 재면 제자리에 섰을 때 크기가 어긋나, 다음 번 크기 조절에서 툭 튄다. */
        restOffset.copy(restDir).multiplyScalar(fitCamera(restDir));
        placeIntro(introK());
      }
      controls.update();
      draw();
    },
    setAnchors(next) {
      anchors = next;
      draw();
    },
    motionRig() {
      const now = (): Pose => ({ T: controls.target.clone(), P: camera.position.clone() });
      return {
        scene,
        camera,
        controls,
        rest: () => ({ T: target.clone(), P: target.clone().add(restOffset) }),
        getPose: now,
        setPose(p) {
          focusAnim = null;
          controls.target.copy(p.T);
          camera.position.copy(p.P);
          camera.lookAt(p.T);
          dirty = true;
        },
        focusInstant(box, topDown = false) {
          focusAnim = null;
          focusOn(box, true, topDown);
          return now();
        },
        setRenderCamera(cam) {
          renderCam = cam;
          dirty = true;
        },
        invalidate() {
          dirty = true;
        },
      };
    },
    dispose() {
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          m.dispose();
        });
      });
      /* 맵은 화면마다 붙었다 떨어지므로 WebGL 컨텍스트를 확실히 놓아 준다.
         (브라우저가 동시에 열어 주는 컨텍스트 수는 十여 개뿐이다) */
      renderer.forceContextLoss();
      renderer.dispose();
    },
  };
}
