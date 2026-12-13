import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { settleDoors, TEMPLATES, TENANT_ROOMS, toDrawnRoom, floorPatches } from '../../features/room-assemble/model';
import { GRID } from '../../features/room-draw/geometry';
import { createRoomScene, type MotionRig, type RoomScene } from '../../features/room-draw/scene3d';
import { offsetsFor, poseAt, type Pose } from '../../motion/cameraPose';
import { CHANNELS, evalClip, type CamClip, type CamKey, type Channel } from '../../motion/clip';
import { CLIP_IDS, getClip, markSaved, savedClip, setClipOverride, type ClipId } from '../../motion/clips';
import type { RoomPiece } from '../../types/domain';
import { EaseBox, Num } from './editorParts';
import { clamp } from './editorUtil';
import styles from './MotionEditor.module.css';

/* ── 고를 수 있는 것들 ───────────────────────────────────────────────── */

const CLIP_HELP: Record<ClipId, string> = {
  'room-intro': '3D 도면이 처음 뜰 때 — 돌아가 있던 자리에서 제자리로',
  'room-focus': '방을 고르면 그 방으로 다가갈 때 (보는 방향은 그대로)',
  'room-topdown': '방을 위에서 내려다보는 시점으로 넘어갈 때 (보는 방향이 바뀜)',
};

const HOUSES = [
  { id: 't1', name: '최노은 101호 (투룸)', build: TENANT_ROOMS.t1 },
  ...TEMPLATES.map((t) => ({ id: t.id, name: `${t.name} · ${t.sub}`, build: t.build })),
].filter((h) => h.build);

const STAGES = [
  { id: 'card', label: '맵 카드 (345×195)', w: 690, h: 390 },
  { id: 'wide', label: '넓은 카드 (345×260)', w: 690, h: 520 },
  { id: 'tall', label: '세로 시트 (345×420)', w: 428, h: 520 },
];

const CHANNEL_INFO: Record<Channel, { label: string; unit: string; step: number; hint: string }> = {
  k: { label: '진행', unit: '%', step: 1, hint: '출발 자세(0%)에서 도착 자세(100%)까지 얼마나 갔는지' },
  yaw: { label: '옆으로 회전', unit: '°', step: 1, hint: '그 자리에서 옆으로 돌아간 각도' },
  pitch: { label: '높이각', unit: '°', step: 1, hint: '+면 더 위에서 내려다본다' },
  dist: { label: '거리', unit: '×', step: 0.01, hint: '1 = 그대로, 1.2 = 20% 물러남' },
};

const FRAME = 1000 / 60;
const NEAR_KEY = 0.004;
const same = (a: CamClip, b: CamClip) => JSON.stringify(a) === JSON.stringify(b);

/** 처음·끝 키프레임은 출발·도착 자세라 잠근다. 등장은 출발이 자유(돌아가 있던 자리) */
function lockOf(clipId: ClipId, i: number, n: number): { t: boolean; k: boolean; offs: boolean } {
  const first = i === 0;
  const last = i === n - 1;
  if (clipId === 'room-intro') return { t: first || last, k: true, offs: last };
  return { t: first || last, k: first || last, offs: first || last };
}

/* ── 화면 ────────────────────────────────────────────────────────────── */

/**
 * 카메라 클립 고치기 — 3D 도면의 카메라 움직임을 키프레임으로 고친다 (모션 에디터의 앞 세 탭).
 * 「저장」하면 src/motion/clips/<id>.json 이 바뀌고, 앱의 3D 화면이 그 파일대로 움직인다.
 */
export default function CameraEditor({ initial, otherTabs }: { initial: ClipId; otherTabs?: ReactNode }) {
  const [clipId, setClipId] = useState<ClipId>(initial);
  const [work, setWork] = useState<Record<ClipId, CamClip>>(
    () => Object.fromEntries(CLIP_IDS.map((id) => [id, getClip(id)])) as Record<ClipId, CamClip>,
  );
  const [saved, setSaved] = useState<Record<ClipId, CamClip>>(
    () => Object.fromEntries(CLIP_IDS.map((id) => [id, savedClip(id)])) as Record<ClipId, CamClip>,
  );
  const clip = work[clipId];
  const undo = useRef<{ id: ClipId; clip: CamClip }[]>([]);

  const [sel, setSel] = useState(0);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [view, setView] = useState<'camera' | 'outside'>('camera');
  const [houseId, setHouseId] = useState(HOUSES[0].id);
  const [roomIdx, setRoomIdx] = useState(0);
  const [reverse, setReverse] = useState(false);
  const [stageId, setStageId] = useState('card');
  const [drift, setDrift] = useState(false);
  const [note, setNote] = useState('');

  const stage = STAGES.find((s) => s.id === stageId)!;
  const house = useMemo(() => {
    const rooms = HOUSES.find((h) => h.id === houseId)!.build();
    return toDrawnRoom({ rooms, doors: settleDoors(rooms) });
  }, [houseId]);
  const pieces = useMemo<RoomPiece[]>(
    () => (house.rooms ?? []).filter((r) => r.kind !== 'stair' && (r.floor ?? 0) === 0),
    [house],
  );
  const piece = pieces[Math.min(roomIdx, pieces.length - 1)];

  /* 최신 값을 rAF·이벤트에서 읽는다 */
  const live = useRef({ clip, clipId, t, playing, loop, speed, view, sel });
  live.current = { clip, clipId, t, playing, loop, speed, view, sel };

  const say = useCallback((msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote((cur) => (cur === msg ? '' : cur)), 2600);
  }, []);

  /** 클립을 고친다 — 되돌리기 기록을 남기고, 앱의 3D 화면에도 바로 비춘다 */
  const commit = useCallback(
    (next: CamClip, record = true) => {
      const { clipId: id, clip: cur } = live.current;
      if (record) {
        undo.current.push({ id, clip: cur });
        if (undo.current.length > 200) undo.current.shift();
      }
      setClipOverride(id, next);
      setWork((w) => ({ ...w, [id]: next }));
    },
    [],
  );

  /* ── 3D 화면 ── */
  const hostRef = useRef<HTMLDivElement>(null);
  const three = useRef<{
    scene: RoomScene;
    rig: MotionRig;
    observer: THREE.PerspectiveCamera;
    observerControls: OrbitControls;
    gizmos: THREE.Group;
    line: THREE.Line;
    dots: THREE.Mesh[];
    ghost: THREE.LineSegments;
    sight: THREE.Line;
    restDist: number;
  } | null>(null);
  const poses = useRef<{ from: Pose; to: Pose } | null>(null);
  /* 클립 자세를 놓은 뒤 화면이 자리 잡은 카메라 자리 — 손으로 돌렸는지 견줄 기준 */
  const expected = useRef<{ P: THREE.Vector3; settle: number }>({ P: new THREE.Vector3(), settle: 0 });
  const [sceneTick, setSceneTick] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = document.createElement('canvas');
    canvas.className = styles.canvas;
    host.appendChild(canvas);
    const scene = createRoomScene(canvas, house.plan, house.entrance, stage.w, stage.h, {
      floors: floorPatches(house),
      upper: house.upper ? { plan: house.upper.plan, slabs: house.upper.slabs } : undefined,
      stairs: house.upper ? house.stairs : undefined,
      preset: 'card',
      lockView: false,
    });
    const rig = scene.motionRig();
    rig.controls.enablePan = false;
    const rest = rig.rest();
    const restDist = rest.P.distanceTo(rest.T);

    /* 바깥에서 보는 카메라 — 집과 카메라 길이 함께 보이게 비스듬히 뒤에서 */
    const observer = new THREE.PerspectiveCamera(40, stage.w / stage.h, rig.camera.near, rig.camera.far * 2);
    const back = rest.P.clone().sub(rest.T).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.9).multiplyScalar(1.8);
    back.y = Math.max(back.y, restDist * 0.9);
    observer.position.copy(rest.T).add(back);
    observer.lookAt(rest.T);
    const observerControls = new OrbitControls(observer, canvas);
    observerControls.target.copy(rest.T);
    observerControls.enableDamping = true;
    observerControls.dampingFactor = 0.1;
    observerControls.enabled = false;

    const gizmos = new THREE.Group();
    gizmos.visible = false;
    const overlay = { depthTest: false, depthWrite: false, transparent: true };
    const line = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(81 * 3), 3)),
      new THREE.LineBasicMaterial({ color: 0xff7119, ...overlay }),
    );
    line.renderOrder = 20;
    line.frustumCulled = false;
    const sight = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)),
      new THREE.LineBasicMaterial({ color: 0x7b8794, opacity: 0.7, ...overlay }),
    );
    sight.renderOrder = 19;
    sight.frustumCulled = false;
    /* 카메라 모양 — 꼭짓점이 카메라 자리, 네모 쪽이 보는 방향(-z) */
    const L = restDist * 0.1;
    const hw = L * 0.42 * Math.min(1.6, stage.w / stage.h);
    const hh = L * 0.42;
    const c = [
      [-hw, hh, -L],
      [hw, hh, -L],
      [hw, -hh, -L],
      [-hw, -hh, -L],
    ];
    const seg: number[] = [];
    c.forEach((p, i) => {
      seg.push(0, 0, 0, ...p);
      seg.push(...p, ...c[(i + 1) % 4]);
    });
    const ghost = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)),
      new THREE.LineBasicMaterial({ color: 0x43b4ff, ...overlay }),
    );
    ghost.renderOrder = 21;
    gizmos.add(line, sight, ghost);
    rig.scene.add(gizmos);

    three.current = { scene, rig, observer, observerControls, gizmos, line, dots: [], ghost, sight, restDist };
    setSceneTick((n) => n + 1);
    return () => {
      three.current = null;
      poses.current = null;
      observerControls.dispose();
      scene.dispose();
      canvas.remove();
    };
  }, [house, stage]);

  /* 지금 클립 시점의 자세를 화면에 놓는다 */
  const apply = useCallback((at: number) => {
    const th = three.current;
    const ps = poses.current;
    if (!th || !ps) return;
    th.rig.setPose(poseAt(live.current.clip, at, ps.from, ps.to));
    expected.current.settle = 2;
    setDrift(false);
  }, []);

  /* 출발·도착 자세 — 앱이 실제로 쓰는 계산(focusOn)으로 잡는다 */
  useEffect(() => {
    const th = three.current;
    if (!th) return;
    const box = piece && {
      x0: piece.x * GRID,
      y0: piece.y * GRID,
      x1: (piece.x + piece.w) * GRID,
      y1: (piece.y + piece.h) * GRID,
    };
    const rest = th.rig.focusInstant(null);
    let from = rest;
    let to = rest;
    if (clipId === 'room-focus' && box) to = th.rig.focusInstant(box, false);
    if (clipId === 'room-topdown' && box) {
      from = th.rig.focusInstant(box, false);
      to = th.rig.focusInstant(box, true);
    }
    poses.current = reverse && clipId !== 'room-intro' ? { from: to, to: from } : { from, to };
    apply(live.current.t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneTick, clipId, piece, reverse]);

  /* 길·키프레임 점을 다시 그린다 */
  useEffect(() => {
    const th = three.current;
    const ps = poses.current;
    if (!th || !ps) return;
    const pos = th.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const p: Pose = { T: new THREE.Vector3(), P: new THREE.Vector3() };
    for (let i = 0; i <= 80; i++) {
      poseAt(clip, i / 80, ps.from, ps.to, p);
      pos.setXYZ(i, p.P.x, p.P.y, p.P.z);
    }
    pos.needsUpdate = true;
    while (th.dots.length > clip.keys.length) {
      const d = th.dots.pop()!;
      th.gizmos.remove(d);
      d.geometry.dispose();
      (d.material as THREE.Material).dispose();
    }
    while (th.dots.length < clip.keys.length) {
      const d = new THREE.Mesh(
        new THREE.SphereGeometry(th.restDist * 0.009, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true }),
      );
      d.renderOrder = 22;
      th.dots.push(d);
      th.gizmos.add(d);
    }
    clip.keys.forEach((key, i) => {
      poseAt(clip, key.t, ps.from, ps.to, p);
      th.dots[i].position.copy(p.P);
      th.dots[i].scale.setScalar(i === sel ? 1.45 : 1);
      (th.dots[i].material as THREE.MeshBasicMaterial).color.set(i === sel ? 0xff7119 : 0xffffff);
    });
    th.rig.invalidate();
  }, [clip, sel, sceneTick, clipId, piece, reverse]);

  /* 보는 방식 — 카메라 시점 / 바깥에서 */
  useEffect(() => {
    const th = three.current;
    if (!th) return;
    const outside = view === 'outside';
    th.gizmos.visible = outside;
    th.rig.setRenderCamera(outside ? th.observer : null);
    th.rig.controls.enabled = !outside;
    th.observerControls.enabled = outside;
    apply(live.current.t);
  }, [view, sceneTick, apply]);

  /* 클립이 바뀌면 지금 시점 자세를 다시 놓는다 */
  useEffect(() => {
    apply(live.current.t);
  }, [clip, apply]);

  /* 재생 · 카메라 표시 · 손으로 돌렸는지 */
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tmp = new THREE.Vector3();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = now - last;
      last = now;
      const th = three.current;
      const s = live.current;
      if (s.playing) {
        let next = s.t + (dt * s.speed) / s.clip.duration;
        if (next >= 1) {
          if (s.loop) next = next % 1;
          else {
            next = 1;
            setPlaying(false);
          }
        }
        live.current.t = next;
        setT(next);
        apply(next);
      }
      if (!th) return;
      const e = expected.current;
      if (e.settle > 0) {
        e.settle--;
        if (e.settle === 0) e.P.copy(th.rig.camera.position);
      } else if (s.view === 'camera' && !s.playing) {
        const moved = th.rig.camera.position.distanceTo(e.P) > th.restDist * 0.003;
        setDrift((d) => (d === moved ? d : moved));
      }
      if (s.view === 'outside') {
        th.ghost.position.copy(th.rig.camera.position);
        th.ghost.quaternion.copy(th.rig.camera.quaternion);
        const sp = th.sight.geometry.getAttribute('position') as THREE.BufferAttribute;
        tmp.copy(th.rig.controls.target);
        sp.setXYZ(0, th.rig.camera.position.x, th.rig.camera.position.y, th.rig.camera.position.z);
        sp.setXYZ(1, tmp.x, tmp.y, tmp.z);
        sp.needsUpdate = true;
        th.observerControls.update();
        th.rig.invalidate();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [apply]);

  /* ── 고치기 ── */
  const seek = useCallback(
    (at: number) => {
      const v = clamp(at, 0, 1);
      live.current.t = v;
      setT(v);
      apply(v);
    },
    [apply],
  );

  const setKey = (i: number, patch: Partial<CamKey>, record = true) => {
    const keys = clip.keys.map((key, j) => (j === i ? { ...key, ...patch } : key));
    commit({ ...clip, keys }, record);
  };

  const keyAtPlayhead = () => clip.keys.findIndex((key) => Math.abs(key.t - t) < NEAR_KEY);

  const addKey = () => {
    const at = keyAtPlayhead();
    if (at >= 0) {
      setSel(at);
      return say('이 시점에는 이미 키프레임이 있어요');
    }
    const v = evalClip(clip, t);
    const round = (n: number, d: number) => Math.round(n * d) / d;
    const key: CamKey = { t: round(t, 1000), k: round(v.k, 1000), yaw: round(v.yaw, 10), pitch: round(v.pitch, 10), dist: round(v.dist, 1000) };
    const keys = [...clip.keys, key].sort((p, q) => p.t - q.t);
    commit({ ...clip, keys });
    setSel(keys.indexOf(key));
  };

  const removeKey = (i = sel) => {
    if (i <= 0 || i >= clip.keys.length - 1) return say('처음·끝 키프레임은 지울 수 없어요');
    commit({ ...clip, keys: clip.keys.filter((_, j) => j !== i) });
    setSel(Math.max(0, i - 1));
  };

  /** 손으로 돌려 놓은 카메라 자세를 키프레임으로 */
  const capture = () => {
    const th = three.current;
    const ps = poses.current;
    if (!th || !ps) return;
    const P = th.rig.camera.position.clone();
    const at = keyAtPlayhead();
    if (at >= 0) {
      if (lockOf(clipId, at, clip.keys.length).offs) return say('처음·끝 키프레임은 출발·도착 자세라 바꿀 수 없어요');
      setKey(at, offsetsFor(P, clip.keys[at].k, ps.from, ps.to));
      setSel(at);
      return say('이 키프레임을 지금 카메라 자세로 바꿨어요');
    }
    const k = Math.round(evalClip(clip, t).k * 1000) / 1000;
    const key: CamKey = { t: Math.round(t * 1000) / 1000, k, ...offsetsFor(P, k, ps.from, ps.to) };
    const keys = [...clip.keys, key].sort((p, q) => p.t - q.t);
    commit({ ...clip, keys });
    setSel(keys.indexOf(key));
    say('지금 카메라 자세로 키프레임을 찍었어요');
  };

  const undoOnce = () => {
    const last = undo.current.pop();
    if (!last) return say('되돌릴 것이 없어요');
    setClipOverride(last.id, last.clip);
    setWork((w) => ({ ...w, [last.id]: last.clip }));
    setClipId(last.id);
    setSel((s) => Math.min(s, last.clip.keys.length - 1));
  };

  const revert = () => {
    if (same(clip, saved[clipId])) return;
    commit(saved[clipId]);
    setSel(0);
    say('저장된 값으로 되돌렸어요');
  };

  const save = async () => {
    try {
      const res = await fetch('/__motion/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(clip),
      });
      const body = (await res.json()) as { ok?: boolean; file?: string; error?: string };
      if (!res.ok || !body.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      markSaved(clipId, clip);
      setSaved((s) => ({ ...s, [clipId]: clip }));
      say(`저장했어요 · ${body.file}`);
    } catch (e) {
      say(`저장하지 못했어요 — ${(e as Error).message}`);
    }
  };

  /* 단축키 */
  const keysRef = useRef({ addKey, removeKey, undoOnce, save, seek });
  keysRef.current = { addKey, removeKey, undoOnce, save, seek };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
      const f = keysRef.current;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void f.save();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (typing) return;
        e.preventDefault();
        f.undoOnce();
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = live.current;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!s.playing && s.t >= 1) f.seek(0);
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'k') f.addKey();
      else if (e.key === 'Delete' || e.key === 'Backspace') f.removeKey();
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        f.seek(s.t + ((e.key === 'ArrowLeft' ? -1 : 1) * FRAME * (e.shiftKey ? 5 : 1)) / s.clip.duration);
      } else if (e.key === 'Home') f.seek(0);
      else if (e.key === 'End') f.seek(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* 바깥에서 보기 — 키프레임 점을 눌러 고르고, 끌어서 길을 휜다 */
  const dragDot = useRef<{ i: number; moved: boolean; plane: THREE.Plane } | null>(null);
  const dotAt = (e: React.PointerEvent | PointerEvent) => {
    const th = three.current;
    const host = hostRef.current;
    if (!th || !host) return -1;
    const r = host.getBoundingClientRect();
    const v = new THREE.Vector3();
    let best = -1;
    let bestD = 16;
    th.dots.forEach((d, i) => {
      v.copy(d.position).project(th.observer);
      if (v.z > 1) return;
      const dx = ((v.x + 1) / 2) * r.width - (e.clientX - r.left);
      const dy = ((1 - v.y) / 2) * r.height - (e.clientY - r.top);
      const dist = Math.hypot(dx, dy);
      if (dist < bestD) {
        bestD = dist;
        best = i;
      }
    });
    return best;
  };
  const onStageDown = (e: React.PointerEvent) => {
    const th = three.current;
    if (view !== 'outside' || !th || e.button !== 0) return;
    const i = dotAt(e);
    if (i < 0) return;
    /* 점을 잡았으면 바깥 카메라는 돌지 않게 */
    e.stopPropagation();
    setPlaying(false);
    setSel(i);
    seek(clip.keys[i].t);
    const normal = th.observer.getWorldDirection(new THREE.Vector3());
    dragDot.current = { i, moved: false, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, th.dots[i].position) };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onStageMove = (e: React.PointerEvent) => {
    const th = three.current;
    const ps = poses.current;
    const host = hostRef.current;
    const d = dragDot.current;
    if (!d || !th || !ps || !host) return;
    if (lockOf(clipId, d.i, clip.keys.length).offs) {
      if (!d.moved) say('처음·끝 키프레임은 출발·도착 자세라 옮길 수 없어요');
      d.moved = true;
      return;
    }
    const r = host.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, th.observer);
    const hit = ray.ray.intersectPlane(d.plane, new THREE.Vector3());
    if (!hit) return;
    setKey(d.i, offsetsFor(hit, clip.keys[d.i].k, ps.from, ps.to), !d.moved);
    d.moved = true;
  };
  const onStageUp = () => {
    dragDot.current = null;
  };

  const dirty = !same(clip, saved[clipId]);
  const lock = lockOf(clipId, sel, clip.keys.length);
  const key = clip.keys[Math.min(sel, clip.keys.length - 1)];
  const ms = Math.round(t * clip.duration);

  return (
    <div className={styles.root}>
      <header className={styles.top}>
        <h1>모션 에디터</h1>
        <div className={styles.tabs} role="tablist" aria-label="클립">
          {CLIP_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={id === clipId}
              className={id === clipId ? styles.on : ''}
              onClick={() => {
                setPlaying(false);
                setClipId(id);
                setSel(0);
                seek(0);
              }}
            >
              {work[id].label}
              {!same(work[id], saved[id]) && <i className={styles.dirtyDot} aria-label="저장 안 됨" />}
            </button>
          ))}
          {otherTabs}
        </div>
        <span className={styles.note} role="status">
          {note || CLIP_HELP[clipId]}
        </span>
        <div className={styles.actions}>
          <button type="button" onClick={undoOnce} title="Ctrl+Z">
            되돌리기
          </button>
          <button type="button" onClick={revert} disabled={!dirty}>
            저장본으로
          </button>
          <button type="button" className={styles.primary} onClick={() => void save()} disabled={!dirty} title="Ctrl+S">
            {dirty ? '저장' : '저장됨'}
          </button>
        </div>
      </header>

      <div className={styles.main}>
        <section className={styles.viewport}>
          <div className={styles.viewBar}>
            <div className={styles.seg} role="radiogroup" aria-label="보는 방식">
              <button type="button" role="radio" aria-checked={view === 'camera'} className={view === 'camera' ? styles.on : ''} onClick={() => setView('camera')}>
                카메라 시점
              </button>
              <button type="button" role="radio" aria-checked={view === 'outside'} className={view === 'outside' ? styles.on : ''} onClick={() => setView('outside')}>
                바깥에서 보기 (길)
              </button>
            </div>
            <label>
              집
              <select
                value={houseId}
                onChange={(e) => {
                  setHouseId(e.target.value);
                  setRoomIdx(0);
                }}
              >
                {HOUSES.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
            {clipId !== 'room-intro' && (
              <>
                <label>
                  방
                  <select value={Math.min(roomIdx, pieces.length - 1)} onChange={(e) => setRoomIdx(Number(e.target.value))}>
                    {pieces.map((r, i) => (
                      <option key={r.id} value={i}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.check}>
                  <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} />
                  반대 방향(돌아올 때)
                </label>
              </>
            )}
            <label>
              화면
              <select value={stageId} onChange={(e) => setStageId(e.target.value)}>
                {STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className={styles.stageWrap}>
            <div
              ref={hostRef}
              className={styles.stage}
              style={{ width: stage.w, height: stage.h }}
              onPointerDownCapture={onStageDown}
              onPointerMove={onStageMove}
              onPointerUp={onStageUp}
              onPointerCancel={onStageUp}
            />
          </div>

          <div className={styles.hintBar}>
            {view === 'camera' ? (
              drift ? (
                <>
                  <span>카메라를 손으로 돌려 놓았어요.</span>
                  <button type="button" className={styles.primary} onClick={capture}>
                    이 자세로 키프레임 찍기
                  </button>
                  <button type="button" onClick={() => apply(t)}>
                    클립 자세로 돌아가기
                  </button>
                </>
              ) : (
                <span>끌어서 돌리고 휠로 다가가면, 그 자세를 지금 시점의 키프레임으로 찍을 수 있어요.</span>
              )
            ) : (
              <span>주황 선이 카메라가 지나가는 길이에요. 점을 누르면 그 키프레임을 고르고, 가운데 점은 끌어서 길을 휠 수 있어요.</span>
            )}
          </div>
        </section>

        <aside className={styles.side}>
          <h2>
            키프레임 {sel + 1} / {clip.keys.length}
            {lock.offs && <em>{sel === 0 ? '출발 자세 (고정)' : '도착 자세 (고정)'}</em>}
          </h2>
          <Num label="시점" unit="%" step={1} value={key.t * 100} disabled={lock.t} onChange={(v) => {
            const lo = clip.keys[sel - 1].t + 0.01;
            const hi = clip.keys[sel + 1].t - 0.01;
            setKey(sel, { t: clamp(v / 100, lo, hi) });
          }} />
          {CHANNELS.map((ch) => {
            const info = CHANNEL_INFO[ch];
            const off = ch === 'k' ? lock.k : lock.offs;
            if (ch === 'k' && clipId === 'room-intro') return null;
            return (
              <Num
                key={ch}
                label={info.label}
                unit={info.unit}
                step={info.step}
                hint={info.hint}
                value={ch === 'k' ? key.k * 100 : key[ch]}
                disabled={off}
                onChange={(v) => setKey(sel, { [ch]: ch === 'k' ? v / 100 : ch === 'dist' ? Math.max(0.05, v) : v })}
              />
            );
          })}
          <div className={styles.row}>
            <button type="button" onClick={addKey} title="K">
              지금 시점에 추가
            </button>
            <button type="button" onClick={() => removeKey()} disabled={sel === 0 || sel === clip.keys.length - 1} title="Delete">
              삭제
            </button>
          </div>

          <h2>
            속도 곡선
            <em>{sel < clip.keys.length - 1 ? `키프레임 ${sel + 1} → ${sel + 2}` : '끝 키프레임은 곡선이 없어요'}</em>
          </h2>
          {sel < clip.keys.length - 1 && (
            <EaseBox value={key.ease ?? [0, 0, 1, 1]} onChange={(ease, record) => setKey(sel, { ease }, record)} />
          )}

          <h2>클립</h2>
          <Num label="길이" unit="ms" step={10} value={clip.duration} onChange={(v) => commit({ ...clip, duration: clamp(Math.round(v), 50, 10000) })} />
          <div className={styles.field}>
            <span>키프레임 사이</span>
            <div className={styles.seg}>
              <button type="button" className={clip.path === 'linear' ? styles.on : ''} onClick={() => commit({ ...clip, path: 'linear' })}>
                곧게
              </button>
              <button type="button" className={clip.path === 'smooth' ? styles.on : ''} onClick={() => commit({ ...clip, path: 'smooth' })}>
                매끈한 곡선
              </button>
            </div>
          </div>
        </aside>
      </div>

      <footer className={styles.timeline}>
        <div className={styles.transport}>
          <button type="button" onClick={() => seek(0)} aria-label="처음으로" title="Home">
            ⏮
          </button>
          <button
            type="button"
            className={styles.play}
            onClick={() => {
              if (!playing && t >= 1) seek(0);
              setPlaying((p) => !p);
            }}
            title="Space"
          >
            {playing ? '❚❚ 멈춤' : '▶ 재생'}
          </button>
          <label className={styles.check}>
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
            반복
          </label>
          <div className={styles.seg} role="radiogroup" aria-label="재생 속도">
            {[1, 0.5, 0.25, 0.1].map((x) => (
              <button key={x} type="button" role="radio" aria-checked={speed === x} className={speed === x ? styles.on : ''} onClick={() => setSpeed(x)}>
                {x}×
              </button>
            ))}
          </div>
          <span className={styles.time}>
            {ms} / {clip.duration}ms
          </span>
          <span className={styles.keysHint}>Space 재생 · K 키프레임 · ←→ 한 프레임 · Ctrl+Z 되돌리기 · Ctrl+S 저장</span>
        </div>
        <Track
          clip={clip}
          clipId={clipId}
          t={t}
          sel={sel}
          onSeek={(v) => {
            setPlaying(false);
            seek(v);
          }}
          onSelect={(i) => {
            setPlaying(false);
            setSel(i);
            seek(clip.keys[i].t);
          }}
          onMoveKey={(i, v, record) => {
            const lo = clip.keys[i - 1].t + 0.01;
            const hi = clip.keys[i + 1].t - 0.01;
            setKey(i, { t: Math.round(clamp(v, lo, hi) * 1000) / 1000 }, record);
            seek(clamp(v, lo, hi));
          }}
        />
      </footer>
    </div>
  );
}

/* ── 타임라인 ────────────────────────────────────────────────────────── */

const ROW_H = 46;
const KEY_H = 30;
const LABEL_W = 132;

function Track({
  clip,
  clipId,
  t,
  sel,
  onSeek,
  onSelect,
  onMoveKey,
}: {
  clip: CamClip;
  clipId: ClipId;
  t: number;
  sel: number;
  onSeek: (t: number) => void;
  onSelect: (i: number) => void;
  onMoveKey: (i: number, t: number, record: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const drag = useRef<{ kind: 'seek' } | { kind: 'key'; i: number; moved: boolean } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    /* 붙이는 순간 한 번 불려서 첫 폭도 여기서 잡힌다 */
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const channels = CHANNELS.filter((ch) => !(ch === 'k' && clipId === 'room-intro'));
  const x = (v: number) => v * w;
  const tOf = (e: React.PointerEvent) => clamp((e.clientX - ref.current!.getBoundingClientRect().left) / w, 0, 1);

  /* 채널마다 값 곡선 — 그 채널의 최소·최대에 맞춰 세로를 편다 */
  const curves = useMemo(() => {
    const N = 120;
    const samples = Array.from({ length: N + 1 }, (_, i) => evalClip(clip, i / N));
    return channels.map((ch) => {
      const vals = samples.map((s) => s[ch]);
      let lo = Math.min(...vals);
      let hi = Math.max(...vals);
      if (hi - lo < 1e-6) {
        lo -= 0.5;
        hi += 0.5;
      }
      const y = (v: number) => ROW_H - 5 - ((v - lo) / (hi - lo)) * (ROW_H - 10);
      return { ch, y, pts: vals.map((v, i) => `${(i / N) * w},${y(v).toFixed(1)}`).join(' ') };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip, w, clipId]);

  const now = evalClip(clip, t);
  const fmt = (ch: Channel, v: number) =>
    ch === 'k' ? `${Math.round(v * 100)}%` : ch === 'dist' ? `${v.toFixed(2)}×` : `${v.toFixed(1)}°`;
  const ticks = useMemo(() => {
    const step = [50, 100, 200, 250, 500, 1000].find((s) => (s / clip.duration) * w >= 56) ?? 1000;
    return Array.from({ length: Math.floor(clip.duration / step) + 1 }, (_, i) => i * step);
  }, [clip.duration, w]);
  const height = KEY_H + channels.length * ROW_H;

  return (
    <div className={styles.track}>
      <div className={styles.labels} style={{ width: LABEL_W }}>
        <div style={{ height: 22 }} />
        <div style={{ height: KEY_H }}>키프레임</div>
        {channels.map((ch) => (
          <div key={ch} style={{ height: ROW_H }} title={CHANNEL_INFO[ch].hint}>
            {CHANNEL_INFO[ch].label}
            <b>{fmt(ch, now[ch])}</b>
          </div>
        ))}
      </div>
      <div
        ref={ref}
        className={styles.lanes}
        onPointerDown={(e) => {
          drag.current = { kind: 'seek' };
          e.currentTarget.setPointerCapture(e.pointerId);
          onSeek(tOf(e));
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (d.kind === 'seek') onSeek(tOf(e));
          else {
            onMoveKey(d.i, tOf(e), !d.moved);
            d.moved = true;
          }
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <div className={styles.ruler}>
          {ticks.map((msTick) => (
            <span key={msTick} style={{ left: x(msTick / clip.duration) }}>
              {msTick}
            </span>
          ))}
        </div>
        <svg width={w} height={height} className={styles.lanesSvg}>
          <rect x={0} y={0} width={w} height={KEY_H} className={styles.keyLane} />
          {curves.map((c, i) => (
            <g key={c.ch} transform={`translate(0 ${KEY_H + i * ROW_H})`}>
              <line x1={0} x2={w} y1={ROW_H - 0.5} y2={ROW_H - 0.5} className={styles.laneLine} />
              <polyline points={c.pts} className={styles.curve} />
              {clip.keys.map((key, j) => (
                <circle key={j} cx={x(key.t)} cy={c.y(key[c.ch])} r={j === sel ? 3.5 : 2.5} className={j === sel ? styles.curveDotOn : styles.curveDot} />
              ))}
            </g>
          ))}
          {clip.keys.map((key, i) => {
            const fixed = i === 0 || i === clip.keys.length - 1;
            return (
              <rect
                key={i}
                x={x(key.t) - 6}
                y={KEY_H / 2 - 6}
                width={12}
                height={12}
                transform={`rotate(45 ${x(key.t)} ${KEY_H / 2})`}
                className={`${styles.diamond} ${i === sel ? styles.diamondOn : ''} ${fixed ? styles.diamondFixed : ''}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect(i);
                  if (!fixed) {
                    drag.current = { kind: 'key', i, moved: false };
                    ref.current!.setPointerCapture(e.pointerId);
                  }
                }}
              />
            );
          })}
          <line x1={x(t)} x2={x(t)} y1={0} y2={height} className={styles.playhead} />
        </svg>
      </div>
    </div>
  );
}
