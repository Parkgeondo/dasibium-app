import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Entrance, Point, RoomPlan } from '../../types/domain';
import { GRID, dist, planBounds, pointInPolygon, polygonArea } from './geometry';

export const WALL_H = GRID * 3.8;
const WALL_T = GRID * 0.55;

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
  tex.rotation = Math.PI / 4;
  tex.repeat.set(1 / 230, 1 / 230);
  tex.anisotropy = 8;
  return tex;
}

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
        h: WALL_H * 0.96,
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
  /** 돌려볼 수 있게 할지 (기본 true) */
  interactive?: boolean;
  /**
   * editor = 방 그리기 5단계의 큰 화면 (마루 무늬 · 확대/이동 허용)
   * card   = 화면마다 붙는 345×195 맵 카드 (Figma 렌더처럼 밝고 담백하게, 돌리기만)
   */
  preset?: 'editor' | 'card';
  /** 확대·이동을 잠글지. 생략하면 프리셋 기본값(`card`=잠금, `editor`=열림)을 따른다. */
  lockView?: boolean;
}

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
    fill: 1.5,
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
  dispose: () => void;
}

/**
 * 도면을 3D 로 세워 캔버스에 그린다.
 * 손가락/마우스로 돌려 보는 건 OrbitControls 가 맡는다.
 */
export function createRoomScene(
  canvas: HTMLCanvasElement,
  plan: RoomPlan,
  entrance: Entrance | null,
  width: number,
  height: number,
  opts: RoomSceneOptions = {},
): RoomScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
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

  const scene = new THREE.Scene();

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd6ccba, look.hemi));
  const sun = new THREE.DirectionalLight(0xfff8ec, look.sun);
  sun.position.set(cx + radius * 0.9, radius * 1.6, cz + radius * 0.55);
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

  /* 벽 */
  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(look.wall).convertSRGBToLinear(),
    roughness: 0.95,
    metalness: 0,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xcfc4ab,
    transparent: true,
    opacity: look.edge,
  });

  for (const s of buildWallSegs(plan, entrance)) {
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
    const geo = new THREE.BoxGeometry(len, s.h, s.t);
    const mesh = new THREE.Mesh(geo, wallMat);
    const off = s.center ? 0 : s.t / 2;
    mesh.position.set(
      (s.ax + s.bx) / 2 + s.nx * off,
      s.h / 2,
      (s.ay + s.by) / 2 + s.ny * off,
    );
    mesh.rotation.y = -Math.atan2(s.by - s.ay, s.bx - s.ax);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat));
    scene.add(mesh);
    pickTargets.push(mesh);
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
  const camera = new THREE.PerspectiveCamera(38, width / height, 1, radius * 30);
  const target = new THREE.Vector3(cx, WALL_H * 0.42, cz);
  const dir = new THREE.Vector3(0.72, look.elev, 0.72).normalize();
  const corners: THREE.Vector3[] = [];
  for (const y of [0, WALL_H]) {
    for (const [px, pz] of [
      [b.x0, b.y0],
      [b.x1, b.y0],
      [b.x1, b.y1],
      [b.x0, b.y1],
    ]) {
      corners.push(new THREE.Vector3(px, y, pz));
    }
  }

  const fill = look.fill;
  const probeV = new THREE.Vector3();

  /** 현재 시선 방향은 두고 거리만 맞춘다 */
  const fitCamera = (viewDir: THREE.Vector3) => {
    let d = Math.max(b.w, b.h) * 2;
    for (let i = 0; i < 8; i++) {
      camera.position.copy(target).addScaledVector(viewDir, d);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      let worst = 0;
      for (const c of corners) {
        const p = probeV.copy(c).project(camera);
        worst = Math.max(worst, Math.abs(p.x), Math.abs(p.y));
      }
      if (Math.abs(worst - fill) < 0.004) break;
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

  /* 톡 누르면 그 자리를 집는다. 돌리려고 끈 것과 헷갈리지 않게
     누른 자리에서 거의 안 움직였을 때만 집은 것으로 본다. */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downAt: { x: number; y: number } | null = null;

  const onDown = (e: PointerEvent) => {
    downAt = { x: e.clientX, y: e.clientY };
  };

  const onUp = (e: PointerEvent) => {
    const from = downAt;
    downAt = null;
    if (!from || !opts.onPick) return;
    /* 손가락은 누르는 동안 조금씩 흔들린다 — 그 정도는 탭으로 본다 */
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) return;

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

  /* 화면상 이 정도(px) 떨어져 보이면 뭉쳐도 되는 "실제" 거리로 친다 — 확대할수록 이 값이 줄어든다 */
  const CLUSTER_SCREEN_PX = 26;
  const fovRad = (camera.fov * Math.PI) / 180;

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
        const blocker = raycaster.intersectObjects(pickTargets, false)[0];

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

  const draw = () => {
    dirty = false;
    renderer.render(scene, camera);
    projectAnchors();
  };

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    animateEntrance();
    const moving = controls.update();
    if (!dirty && !moving) return;
    draw();
  };
  loop();

  return {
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
      /* 가로세로 비가 바뀌면 보던 각도는 두고 거리만 다시 맞춘다 */
      const viewDir = camera.position.clone().sub(target).normalize();
      camera.position.copy(target).addScaledVector(viewDir, fitCamera(viewDir));
      controls.update();
      draw();
    },
    setAnchors(next) {
      anchors = next;
      draw();
    },
    dispose() {
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener('pointerdown', onDown);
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
