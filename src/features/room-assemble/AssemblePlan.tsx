import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { GRID } from '../room-draw/geometry';
import {
  bounds,
  doorSpan,
  entranceSpan,
  KINDS,
  overlapAreas,
  sharedEdges,
  stairEnds,
  stairFrom,
  stairLinks,
  stairRuns,
  toDrawnRoom,
  areaOf,
  type EdgeState,
  type RoomModule,
  type SharedEdge,
  swingSide,
} from './model';
import styles from './AssemblePlan.module.css';
import type { StairRun } from '../../types/domain';

type Mode = 'layout' | 'doors';

interface Props {
  mode: Mode;
  rooms: RoomModule[];
  doors: Record<string, EdgeState>;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** 끌기·크기 조절이 끝났을 때 — 다른 방과 겹쳐도 그대로 놓는다(겹친 자리는 빨갛게) */
  onRoomsChange: (rooms: RoomModule[]) => void;
  onDoorsChange: (doors: Record<string, EdgeState>) => void;
  /** 예전 — 겹치면 되돌릴 때 불렀다. 이제 방은 겹쳐도 놓인다 */
  onBlocked?: () => void;
  /** 바뀔 때마다 겹친 자리를 한 번 깜빡여 강조한다 (다음 단계로 넘어가려다 막혔을 때) */
  flash?: number;
  /** 이 층에서 자리를 차지하는 다른 층의 것 — 2층에서 본 계단 구멍. 방을 못 놓는다 */
  ghosts?: RoomModule[];
  /** 밑에 흐리게 깔아 두는 다른 층 방들 — 2층을 맞출 때 1층이 어디인지 보이게 */
  underlay?: RoomModule[];
  /**
   * 집 전체 방(두 층 모두) — 계단을 그리고 시작·끝이 어느 방과 이어졌는지 따질 때 쓴다.
   * 계단은 1층에선 계단 방, 2층에선 뚫린 자리 위에 시작 점 → 점선 → 끝 화살표로 그린다.
   */
  allRooms?: RoomModule[];
  /** 계단을 끌어 옮기거나 시작·끝을 바꿨을 때 (두 층 어디서든) */
  onStairChange?: (stair: RoomModule) => void;
}

type Drag =
  | { kind: 'move' | 'resize'; id: string; sx: number; sy: number; orig: RoomModule; moved: boolean }
  | { kind: 'door'; key: string; moved: boolean }
  /* 계단 — body 는 통째로 옮기기, start·end 는 그 끝만 끌어 길이·방향을 바꾼다 */
  | { kind: 'stair'; part: 'start' | 'end' | 'body'; sx: number; sy: number; orig: RoomModule; run: StairRun['end']; moved: boolean };

/** 손가락이 이만큼(px) 넘게 움직여야 끌기 — 그보다 작으면 누른 것 */
const SLOP = 6;

/**
 * 위에서 내려다본 조립 평면.
 * 배치 단계 — 방을 끌어 옮기고, 오른쪽 아래 손잡이로 크기를 바꾼다(격자에 달라붙음).
 * 방문 단계 — 방은 고정, 문(전개도 기호)을 맞닿은 벽을 따라서만 끈다. 벽을 누르면 문을 더하고, 문을 누르면 없앤다.
 */
export function AssemblePlan({
  mode,
  rooms,
  doors,
  selected,
  onSelect,
  onRoomsChange,
  onDoorsChange,
  flash = 0,
  ghosts = [],
  underlay = [],
  allRooms = [],
  onStairChange,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [preview, setPreview] = useState<RoomModule | null>(null);
  const [doorPreview, setDoorPreview] = useState<{ key: string; t: number } | null>(null);
  const [stairPreview, setStairPreview] = useState<RoomModule | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const [pxPerCell, setPxPerCell] = useState(20);

  /* 보는 틀은 손을 뗐을 때만 다시 맞춘다 — 끄는 동안 틀이 움직이면 손가락과 방이 어긋난다 */
  const view = useMemo(() => {
    const b = bounds([...rooms, ...ghosts, ...underlay]);
    const pad = mode === 'layout' ? 2 : 1.2;
    return { x: b.x0 - pad, y: b.y0 - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms, ghosts, underlay, mode]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      /* preserveAspectRatio meet — 더 빡빡한 쪽이 배율을 정한다 */
      setPxPerCell(Math.min(r.width / view.w, r.height / view.h) || 20);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  const px = (n: number) => n / pxPerCell;

  /* 계단 기호 — 디딤판 줄 + 시작(1층) → 점선 → 끝(2층 방 쪽) 화살촉 */
  const stairSymbol = (s: RoomModule, run: StairRun['end']) => {
    const { start: A, end: B } = stairEnds(s, run);
    const alongY = run === 'n' || run === 's';
    const len = alongY ? s.h : s.w;
    const n = Math.max(4, Math.round(len / 0.42));
    const inset = 0.18;
    const treads = Array.from({ length: n - 1 }, (_, i) => (i + 1) / n);
    const ux = Math.sign(B.x - A.x);
    const uy = Math.sign(B.y - A.y);
    const head = px(9);
    const tip = { x: B.x - ux * 0.25, y: B.y - uy * 0.25 };
    const back = { x: tip.x - ux * head, y: tip.y - uy * head };
    return (
      <g className={styles.stair} key={`st-${s.id}`}>
        {treads.map((t, i) =>
          alongY ? (
            <line key={i} className={styles.tread} x1={s.x + inset} x2={s.x + s.w - inset} y1={s.y + s.h * t} y2={s.y + s.h * t} />
          ) : (
            <line key={i} className={styles.tread} y1={s.y + inset} y2={s.y + s.h - inset} x1={s.x + s.w * t} x2={s.x + s.w * t} />
          ),
        )}
        <line className={styles.stairPath} x1={A.x + ux * 0.25} y1={A.y + uy * 0.25} x2={tip.x} y2={tip.y} />
        <polyline
          className={styles.stairArrow}
          points={`${back.x - uy * head * 0.7},${back.y - ux * head * 0.7} ${tip.x},${tip.y} ${back.x + uy * head * 0.7},${back.y + ux * head * 0.7}`}
        />
      </g>
    );
  };

  const toCell = (e: ReactPointerEvent) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };

  /* 이 평면은 한 층만 그린다 — 2층 방도 여기서는 바닥층처럼 다룬다 */
  const flat = useMemo(() => rooms.map((r) => (r.floor ? { ...r, floor: 0 } : r)), [rooms]);
  const edges = useMemo(() => sharedEdges(flat), [flat]);
  /* 끄는 중인 문(현관 포함)은 미리 보기 값으로 그린다 */
  const liveDoors = useMemo(
    () => (doorPreview ? { ...doors, [doorPreview.key]: doorPreview.t } : doors),
    [doors, doorPreview],
  );
  const plan = useMemo(() => toDrawnRoom({ rooms: flat, doors: liveDoors }), [flat, liveDoors]);
  const entSpan = useMemo(() => entranceSpan(flat), [flat]);
  const outline = plan.plan.outline.map((p) => ({ x: p.x / GRID, y: p.y / GRID }));

  const shown = rooms.map((r) =>
    preview && preview.id === r.id ? preview : stairPreview && stairPreview.id === r.id ? stairPreview : r,
  );
  /* 계단 — 끄는 중이면 미리 보기 자리로. 시작·끝이 각각 방에 닿았는지도 */
  const liveAll = useMemo(
    () => allRooms.map((r) => (stairPreview && r.id === stairPreview.id ? stairPreview : r)),
    [allRooms, stairPreview],
  );
  const stairList = useMemo(() => {
    const list = liveAll.filter((r) => !r.floor && r.kind === 'stair');
    const runs = stairRuns(liveAll);
    return list.map((st, i) => ({ st, run: runs[i].end, link: stairLinks(st, liveAll) }));
  }, [liveAll]);
  const stairOf = (id: string) => stairList.find((x) => x.st.id === id || `hole:${x.st.id}` === id);
  const shownGhosts = ghosts.map((g) => {
    const live = stairOf(g.id)?.st;
    return live ? { ...g, x: live.x, y: live.y, w: live.w, h: live.h } : g;
  });
  /* 겹친 자리 — 끄는 중이면 미리 보기 자리로 바로 따진다. 이 평면은 한 층만이라 모두 바닥층으로 */
  const clashes = useMemo(
    () =>
      mode === 'layout'
        ? overlapAreas([...shown, ...shownGhosts.map((g) => ({ ...g, id: g.id.replace(/^hole:/, 'ghost:') }))].map((r) => ({ ...r, floor: 0 })))
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, rooms, ghosts, preview, stairPreview],
  );
  const clashIds = new Set(clashes.flatMap((c) => c.ids));

  const start = (e: ReactPointerEvent, d: Drag) => {
    e.stopPropagation();
    try {
      /* 손가락이 조각 밖으로 빠르게 나가도 계속 따라오게 */
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* 이미 떨어진 포인터 — 무시 */
    }
    downAt.current = { x: e.clientX, y: e.clientY };
    setDrag(d);
  };

  const onMove = (e: ReactPointerEvent) => {
    if (!drag || !downAt.current) return;
    const far = Math.hypot(e.clientX - downAt.current.x, e.clientY - downAt.current.y) > SLOP;
    if (!drag.moved && !far) return;
    if (!drag.moved) setDrag({ ...drag, moved: true });
    const p = toCell(e);
    if (drag.kind === 'door' && drag.key === 'entrance') {
      /* 현관문 — 현관이 바깥과 닿은 구간 안에서만 */
      if (!entSpan) return;
      const along = entSpan.vertical ? p.y : p.x;
      const len = entSpan.hi - entSpan.lo;
      const gap = Math.min(1.5, len - 0.2);
      const t = Math.max(0, Math.min(1, (along - entSpan.lo - gap / 2) / Math.max(0.01, len - gap)));
      setDoorPreview({ key: 'entrance', t: Math.round(t * 20) / 20 });
      return;
    }
    if (drag.kind === 'door') {
      const edge = edges.find((x) => x.key === drag.key)!;
      const along = edge.vertical ? p.y : p.x;
      const len = edge.to - edge.from;
      const gap = Math.min(1.5, len - 0.2);
      const t = Math.max(0, Math.min(1, (along - edge.from - gap / 2) / Math.max(0.01, len - gap)));
      setDoorPreview({ key: drag.key, t: Math.round(t * 20) / 20 });
      return;
    }
    if (drag.kind === 'stair') {
      const o = drag.orig;
      const ends = stairEnds(o, drag.run);
      if (drag.part === 'body') {
        setStairPreview({ ...o, x: o.x + Math.round(p.x - drag.sx), y: o.y + Math.round(p.y - drag.sy), run: drag.run });
      } else if (drag.part === 'start') {
        setStairPreview(stairFrom(o, ends.end, p, false));
      } else {
        setStairPreview(stairFrom(o, ends.start, p, true));
      }
      return;
    }
    const dx = Math.round(p.x - drag.sx);
    const dy = Math.round(p.y - drag.sy);
    const o = drag.orig;
    setPreview(
      drag.kind === 'move'
        ? { ...o, x: o.x + dx, y: o.y + dy }
        : { ...o, w: Math.max(2, o.w + dx), h: Math.max(2, o.h + dy) },
    );
  };

  const onUp = () => {
    const d = drag;
    setDrag(null);
    downAt.current = null;
    if (!d) return;
    if (d.kind === 'stair') {
      if (d.moved && stairPreview) onStairChange?.(stairPreview);
      setStairPreview(null);
      return;
    }
    if (d.kind === 'door') {
      if (d.moved && doorPreview) onDoorsChange({ ...doors, [doorPreview.key]: doorPreview.t });
      /* 끌지 않고 누르기만 했으면 그 문을 없앤다 — 현관문은 없앨 수 없다 */
      if (!d.moved && d.key !== 'entrance') onDoorsChange({ ...doors, [d.key]: 'wall' });
      setDoorPreview(null);
      return;
    }
    if (!d.moved || !preview) {
      setPreview(null);
      return;
    }
    /* 겹쳐도 놓는다 — 일단 옮겨 두고 나중에 고치게. 겹친 자리는 빨갛게 남는다 */
    onRoomsChange(rooms.map((r) => (r.id === preview.id ? preview : r)));
    setPreview(null);
  };

  /* 막힌 벽을 누르면 그 자리에 문을 낸다 */
  const addDoorAt = (e: ReactPointerEvent, edge: SharedEdge) => {
    e.stopPropagation();
    const p = toCell(e);
    const along = edge.vertical ? p.y : p.x;
    const len = edge.to - edge.from;
    const gap = Math.min(1.5, len - 0.2);
    const t = Math.max(0, Math.min(1, (along - edge.from - gap / 2) / Math.max(0.01, len - gap)));
    onDoorsChange({ ...doors, [edge.key]: Math.round(t * 20) / 20 });
  };

  const line = (e: SharedEdge, lo: number, hi: number) =>
    e.vertical ? { x1: e.at, y1: lo, x2: e.at, y2: hi } : { x1: lo, y1: e.at, x2: hi, y2: e.at };

  /* 문이 열리는 쪽 — 방(개인 공간) 안쪽으로. 둘 다 방이면 via 로 이어진 쪽(안방 화장실 → 화장실 안쪽) */
  const swingInto = (e: SharedEdge) => swingSide(e, rooms);

  /* 전개도의 문 기호 — 문짝(경첩에서 수직으로 선 선) + 여닫는 궤적(1/4 원) */
  const doorSymbol = (H: Pt, L: Pt, J: Pt) => {
    const r = Math.hypot(L.x - H.x, L.y - H.y);
    const cross = (L.x - H.x) * (J.y - H.y) - (L.y - H.y) * (J.x - H.x);
    return (
      <>
        <path className={styles.swing} d={`M ${L.x} ${L.y} A ${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${J.x} ${J.y}`} />
        <line className={styles.leaf} x1={H.x} y1={H.y} x2={L.x} y2={L.y} />
      </>
    );
  };

  /* 문이 차지하는 네모(문짝이 여닫는 범위) — 방 이름이 여기에 걸리면 글씨를 흐리게 한다 */
  const doorBoxes = useMemo(() => {
    if (mode !== 'doors') return [] as { x0: number; y0: number; x1: number; y1: number }[];
    const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
    for (const e of edges) {
      const st = doors[e.key] ?? 'wall';
      if (typeof st !== 'number') continue;
      const t = doorPreview?.key === e.key ? doorPreview.t : st;
      const d = doorSpan(e, t);
      const s = swingInto(e);
      const g = d.b - d.a;
      if (e.vertical) out.push({ x0: Math.min(e.at, e.at + s * g), x1: Math.max(e.at, e.at + s * g), y0: d.a, y1: d.b });
      else out.push({ x0: d.a, x1: d.b, y0: Math.min(e.at, e.at + s * g), y1: Math.max(e.at, e.at + s * g) });
    }
    if (plan.entrance) {
      const p = outline[plan.entrance.edge];
      const q = outline[(plan.entrance.edge + 1) % outline.length];
      const c = { x: p.x + (q.x - p.x) * plan.entrance.t, y: p.y + (q.y - p.y) * plan.entrance.t };
      out.push({ x0: c.x - 1.6, x1: c.x + 1.6, y0: c.y - 1.6, y1: c.y + 1.6 });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, edges, doors, doorPreview, plan]);

  const labelHidden = (r: RoomModule) => {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    /* 글자 폭 — 한글은 글자 크기만큼, 숫자·기호는 그 절반 남짓 */
    const hw = Math.max(r.name.length * px(13), `약 ${areaOf(r)}㎡`.length * px(11) * 0.6) / 2;
    const hh = px(15);
    return doorBoxes.some((b) => cx - hw < b.x1 && cx + hw > b.x0 && cy - hh < b.y1 && cy + hh > b.y0);
  };

  /* 선택한 방은 맨 위에 그린다 — 주황 테두리가 이웃 방 밑으로 숨지 않게 */
  const ordered = [...shown].sort((p, q) => Number(p.id === selected) - Number(q.id === selected));

  return (
    <svg
      ref={svgRef}
      className={styles.svg}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerDown={() => mode === 'layout' && onSelect(null)}
      role="img"
      aria-label="방 구조 평면"
    >
      {/* 모눈 점 — 1칸(≈0.6m)마다, 크기를 가늠하게 */}
      <defs>
        <pattern id="assemble-dots" width="1" height="1" patternUnits="userSpaceOnUse">
          <circle cx="0" cy="0" r={px(1.1)} className={styles.dot} />
        </pattern>
      </defs>
      <rect x={view.x} y={view.y} width={view.w} height={view.h} fill="url(#assemble-dots)" pointerEvents="none" />

      {/* 다른 층 밑그림 — 흐린 점선 */}
      {underlay.map((r) => (
        <rect key={`u-${r.id}`} x={r.x} y={r.y} width={r.w} height={r.h} className={styles.underlay} />
      ))}
      {/* 계단 구멍 — 2층에서 방을 놓을 수 없는 자리 */}
      {shownGhosts.map((r) => (
        <g key={`g-${r.id}`}>
          <rect
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            className={`${styles.ghost} ${mode === 'layout' && onStairChange ? styles.ghostGrab : ''}`}
            onPointerDown={
              mode === 'layout' && onStairChange
                ? (e) => {
                    const it = stairOf(r.id);
                    if (!it) return;
                    const p = toCell(e);
                    start(e, { kind: 'stair', part: 'body', sx: p.x, sy: p.y, orig: it.st, run: it.run, moved: false });
                  }
                : undefined
            }
          />
          {(() => {
            const it = stairOf(r.id);
            return it ? stairSymbol(it.st, it.run) : null;
          })()}
          <text x={r.x + r.w / 2} y={r.y + r.h / 2} className={styles.ghostLabel} style={{ fontSize: px(11) }}>
            계단
          </text>
        </g>
      ))}

      {/* 방 바닥 */}
      {ordered.map((r) => {
        const tone = KINDS[r.kind].tone;
        const isSel = mode === 'layout' && selected === r.id;
        const bad = mode === 'layout' && clashIds.has(r.id);
        return (
          <g key={r.id}>
            <rect
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              className={`${styles.room} ${styles[tone]} ${isSel ? styles.selected : ''} ${bad ? styles.bad : ''}`}
              onPointerDown={
                mode === 'layout'
                  ? (e) => {
                      onSelect(r.id);
                      const p = toCell(e);
                      const it = r.kind === 'stair' && onStairChange ? stairOf(r.id) : undefined;
                      if (it) start(e, { kind: 'stair', part: 'body', sx: p.x, sy: p.y, orig: it.st, run: it.run, moved: false });
                      else start(e, { kind: 'move', id: r.id, sx: p.x, sy: p.y, orig: r, moved: false });
                    }
                  : undefined
              }
            />
            {r.kind === 'stair' &&
              (() => {
                const it = stairOf(r.id);
                return it ? stairSymbol(r, it.run) : null;
              })()}
            {/* 이름·넓이 두 줄을 한 덩어리로 방 가운데에 — 문 여닫는 자리에 걸리면 흐리게 */}
            <g className={styles.labels} opacity={labelHidden(r) ? 0.25 : 1}>
              <text x={r.x + r.w / 2} y={r.y + r.h / 2 - px(8)} className={styles.label} style={{ fontSize: px(13) }}>
                {r.name}
              </text>
              <text x={r.x + r.w / 2} y={r.y + r.h / 2 + px(9)} className={styles.area} style={{ fontSize: px(11) }}>
                약 {areaOf(r)}㎡
              </text>
            </g>
          </g>
        );
      })}

      {/* 겹친 자리 — 빨간 빗금. 다음으로 넘어가려다 막히면(flash) 한 번 깜빡인다 */}
      {clashes.length > 0 && (
        <g key={`clash-${flash}`} className={flash ? styles.clashFlash : undefined} pointerEvents="none">
          <defs>
            <pattern id="assemble-clash" width={px(8)} height={px(8)} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2={px(8)} className={styles.clashHatch} />
            </pattern>
          </defs>
          {clashes.map((c, i) => (
            <g key={i}>
              <rect x={c.x} y={c.y} width={c.w} height={c.h} className={styles.clashFill} />
              <rect x={c.x} y={c.y} width={c.w} height={c.h} fill="url(#assemble-clash)" />
              <rect x={c.x} y={c.y} width={c.w} height={c.h} className={styles.clashEdge} />
            </g>
          ))}
        </g>
      )}

      {/* 뚫린 경계(점선) — 검은 벽보다 먼저 그려 벽 위로 넘어오지 않게 */}
      {mode === 'doors' &&
        edges.map((e) =>
          (doors[e.key] ?? 'wall') === 'open' ? <line key={`o-${e.key}`} {...line(e, e.from, e.to)} className={styles.openEdge} /> : null,
        )}

      {/* 바깥벽 — 배치 단계에선 방이 떨어질 수 있어 방문 단계에서만 굵게 */}
      {mode === 'doors' && (
        <polygon className={styles.outline} points={outline.map((p) => `${p.x},${p.y}`).join(' ')} />
      )}

      {/* 맞닿은 벽 */}
      {mode === 'doors' &&
        edges.map((e) => {
          const st = doors[e.key] ?? 'wall';
          if (st === 'open') return null;
          if (st === 'wall')
            return (
              <g key={e.key}>
                <line {...line(e, e.from, e.to)} className={styles.wall} />
                <line {...line(e, e.from, e.to)} className={styles.hit} onPointerDown={(ev) => addDoorAt(ev, e)} />
              </g>
            );
          const t = doorPreview?.key === e.key ? doorPreview.t : st;
          const d = doorSpan(e, t);
          const s = swingInto(e);
          const g = d.b - d.a;
          const H = e.vertical ? { x: e.at, y: d.a } : { x: d.a, y: e.at };
          const L = e.vertical ? { x: e.at + s * g, y: d.a } : { x: d.a, y: e.at + s * g };
          const J = e.vertical ? { x: e.at, y: d.b } : { x: d.b, y: e.at };
          const box = {
            x: Math.min(H.x, L.x, J.x) - px(10),
            y: Math.min(H.y, L.y, J.y) - px(10),
            w: Math.abs((e.vertical ? L.x : J.x) - H.x) + px(20),
            h: Math.abs((e.vertical ? J.y : L.y) - H.y) + px(20),
          };
          return (
            <g key={e.key}>
              <line {...line(e, e.from, d.a)} className={styles.wall} />
              <line {...line(e, d.b, e.to)} className={styles.wall} />
              {doorSymbol(H, L, J)}
              {/* 손가락으로 잡기 쉽게 문 둘레를 넉넉히 — 벽 양쪽으로도 한 뼘씩 */}
              <rect
                x={box.x}
                y={box.y}
                width={box.w}
                height={box.h}
                className={styles.doorHit}
                onPointerDown={(ev) => start(ev, { kind: 'door', key: e.key, moved: false })}
              />
              <line
                {...line(e, d.a, d.b)}
                className={styles.doorHitLine}
                onPointerDown={(ev) => start(ev, { kind: 'door', key: e.key, moved: false })}
              />
              {/* 끌 수 있다는 표시 — 문 가운데 벽 위에 양쪽 화살표 손잡이 (벽 방향으로 돌려 둔다) */}
              <g
                className={`${styles.grip} ${drag?.kind === 'door' && drag.key === e.key ? styles.gripOn : ''}`}
                transform={`translate(${e.vertical ? e.at : d.c} ${e.vertical ? d.c : e.at}) rotate(${e.vertical ? 90 : 0}) scale(${px(1)})`}
                onPointerDown={(ev) => start(ev, { kind: 'door', key: e.key, moved: false })}
              >
                <circle r={11} className={styles.gripBg} />
                <path d="M -2.5 -4 L -6.5 0 L -2.5 4 M 2.5 -4 L 6.5 0 L 2.5 4" className={styles.gripArrow} />
              </g>
            </g>
          );
        })}

      {/* 현관문 — 바깥벽을 끊고 안쪽으로 열리는 문 기호 */}
      {mode === 'doors' &&
        plan.entrance &&
        (() => {
          const p = outline[plan.entrance.edge];
          const q = outline[(plan.entrance.edge + 1) % outline.length];
          const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
          const dx = (q.x - p.x) / len;
          const dy = (q.y - p.y) / len;
          /* 시계 방향 윤곽이라 진행 방향의 오른쪽이 집 안 */
          const n = { x: -dy, y: dx };
          const g = Math.min(1.5, len - 0.2);
          const c = { x: p.x + (q.x - p.x) * plan.entrance.t, y: p.y + (q.y - p.y) * plan.entrance.t };
          const H = { x: c.x - (dx * g) / 2, y: c.y - (dy * g) / 2 };
          const J = { x: c.x + (dx * g) / 2, y: c.y + (dy * g) / 2 };
          const L = { x: H.x + n.x * g, y: H.y + n.y * g };
          const grab = (ev: ReactPointerEvent) => start(ev, { kind: 'door', key: 'entrance', moved: false });
          const box = {
            x: Math.min(H.x, L.x, J.x) - px(10),
            y: Math.min(H.y, L.y, J.y) - px(10),
            w: Math.max(Math.abs(L.x - H.x), Math.abs(J.x - H.x)) + px(20),
            h: Math.max(Math.abs(L.y - H.y), Math.abs(J.y - H.y)) + px(20),
          };
          const vertical = Math.abs(dx) < 0.5;
          return (
            <g>
              <line className={styles.entranceGap} x1={H.x} y1={H.y} x2={J.x} y2={J.y} />
              {doorSymbol(H, L, J)}
              {/* 현관문도 현관 바깥벽을 따라 끌어 옮긴다 */}
              <rect x={box.x} y={box.y} width={box.w} height={box.h} className={styles.doorHit} onPointerDown={grab} />
              <g
                className={`${styles.grip} ${drag?.kind === 'door' && drag.key === 'entrance' ? styles.gripOn : ''}`}
                transform={`translate(${c.x} ${c.y}) rotate(${vertical ? 90 : 0}) scale(${px(1)})`}
                onPointerDown={grab}
              >
                <circle r={11} className={styles.gripBg} />
                <path d="M -2.5 -4 L -6.5 0 L -2.5 4 M 2.5 -4 L 6.5 0 L 2.5 4" className={styles.gripArrow} />
              </g>
            </g>
          );
        })()}

      {/* 계단 손잡이 — 시작(1층 방에 닿으면 채워짐) · 끝(2층 방에 닿으면 채워짐). 두 층 어디서든 끈다 */}
      {mode === 'layout' &&
        onStairChange &&
        stairList.map(({ st, run, link }) => {
          const { start: A, end: B } = stairEnds(st, run);
          const grab = (part: 'start' | 'end') => (e: ReactPointerEvent) => {
            const p = toCell(e);
            start(e, { kind: 'stair', part, sx: p.x, sy: p.y, orig: st, run, moved: false });
          };
          const dirDeg = { n: -90, s: 90, w: 180, e: 0 }[run];
          return (
            <g key={`sh-${st.id}`}>
              <g
                className={`${styles.stairGrip} ${link.start ? styles.stairLinked : ''}`}
                transform={`translate(${A.x} ${A.y}) scale(${px(1)})`}
                onPointerDown={grab('start')}
              >
                <circle r={16} className={styles.stairGripHit} />
                <circle r={9} className={styles.stairGripBg} />
                <circle r={3.5} className={styles.stairGripDot} />
              </g>
              <g
                className={`${styles.stairGrip} ${link.end ? styles.stairLinked : ''}`}
                transform={`translate(${B.x} ${B.y}) scale(${px(1)})`}
                onPointerDown={grab('end')}
              >
                <circle r={16} className={styles.stairGripHit} />
                <circle r={9} className={styles.stairGripBg} />
                <path d="M -2.5 -3.5 L 2 0 L -2.5 3.5" transform={`rotate(${dirDeg})`} className={styles.stairGripArrow} />
              </g>
            </g>
          );
        })}

      {/* 크기 손잡이 — 계단은 위의 시작·끝 손잡이로 */}
      {mode === 'layout' &&
        (() => {
          const r = shown.find((x) => x.id === selected);
          if (!r || r.kind === 'stair') return null;
          return (
            <circle
              cx={r.x + r.w}
              cy={r.y + r.h}
              r={px(11)}
              className={styles.handle}
              onPointerDown={(e) => {
                const p = toCell(e);
                start(e, { kind: 'resize', id: r.id, sx: p.x, sy: p.y, orig: r, moved: false });
              }}
            />
          );
        })()}
    </svg>
  );
}

interface Pt {
  x: number;
  y: number;
}
