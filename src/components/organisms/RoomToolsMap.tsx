import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { pieceFor } from '../../data/mock';
import { GRID, planBounds } from '../../features/room-draw/geometry';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { RoomPiece } from '../../types/domain';
import { RoomPinBar } from '../molecules/RoomPinBar';
import { RoomMap, toCardPercent, toPlanFraction, type RoomMapFocus, type RoomPin } from './RoomMap';
import styles from './RoomToolsMap.module.css';
import type { DrawnRoom } from '../../types/domain';

/** 벽에 찍은 자리를 지금 방으로 봐 줄 여유(칸) — 벽 두께(0.55칸)를 넘겨 벽 윗면 · 바깥 면을 눌러도 옆방으로 넘어가지 않게 */
export const WALL_PICK_SLACK = 0.6;

/** 카드 % 자리가 집의 어느 방인지 (방 구획이 없으면 null) — 2층 높이면 2층 방부터.
    prefer(방 id 또는 이름)를 주면, 그 방 둘레 벽 언저리(WALL_PICK_SLACK)까지는 그 방으로 본다 —
    고른 방의 벽에 핀을 두면 벽 가운데 선이 옆방과 맞닿아 있어 방이 옆방으로 바뀌던 문제(2026-10-17) */
export function pieceAtCard(room: DrawnRoom | null | undefined, at: { x: number; y: number; h?: number }, prefer?: string | null) {
  const pieces = (room?.rooms ?? []).filter((r) => r.kind !== 'stair');
  if (!room || !pieces.length) return null;
  const b = planBounds(room.plan);
  const { u, v } = toPlanFraction(at.x, at.y);
  const cx = (b.x0 + u * b.w) / GRID;
  const cy = (b.y0 + v * b.h) / GRID;
  const keep = prefer ? pieces.find((r) => r.id === prefer || r.name === prefer) : undefined;
  if (keep && pieceNear(keep, cx, cy, at.h ?? 0)) return keep;
  const inside = pieces.filter((r) => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h);
  const upper = (at.h ?? 0) > 1 ? inside.find((r) => r.floor === 1) : undefined;
  return upper ?? inside.find((r) => !r.floor) ?? inside[0] ?? null;
}

/** 칸 좌표가 그 방 안이거나 둘레 벽 언저리인지 — 2층 방은 2층 높이(h > 1)에서만, 1층 방은 1층 높이에서만 */
function pieceNear(r: RoomPiece, cx: number, cy: number, h: number) {
  if ((h > 1) !== (r.floor === 1)) return false;
  const s = WALL_PICK_SLACK;
  return cx >= r.x - s && cx <= r.x + r.w + s && cy >= r.y - s && cy <= r.y + r.h + s;
}

/** 고른 방 바닥 — 한가운데(카드 %)와 방 크기(w · h, 카드 %). 2층 방이면 floorH 가 1 남짓 */
export type RoomCenter = { x: number; y: number; h: number; w: number; d: number };

/** 「새로 표시하기」로 핀을 처음 놓을 자리 — 방 한가운데에서 살짝 비껴서(방 크기의 ±20% 안) 매번 조금씩 다르게 */
export function randomSpotIn(c: RoomCenter) {
  const jitter = (size: number) => (Math.random() - 0.5) * size * 0.4;
  return { x: c.x + jitter(c.w), y: c.y + jitter(c.d), h: c.h };
}

/** 방 이름이 붙은 핀 — 어느 방에 속하는지, 무엇을 찍었는지(항목 이름 — 방 탭 사진 격자에서 사진 아래) */
export type RoomToolsPin = RoomPin & { room?: string; label?: string };

/** 방을 골랐을 때 늘릴 카드 높이 — 세로 썸네일(142)과 방 전체가 함께 들어오게 */
const GROW_H = 340;
/** 방 탭 맨 앞 「전체」 — 방에 다가가지 않고 집 전체 핀 · 사진을 본다 (2026-10-16 보는 지도, 2026-10-17 자리 고르는 지도도) */
const ALL = '__all';
/** 전체 보기에서 번호 핀이 이 개수를 넘으면 겹침을 막기 위해 간추린 보기로 전환한다 */
const COMPACT_PIN_LIMIT = 6;
/** 간추린 보기에서 2층 방 이름표 높이 — 높이 1 = 한 층. 1층 기본 높이(1.05)와 겹쳐 개수가 가려지지 않게 한 층만큼 높인다 */
const UPPER_FLOOR_LABEL_H = 2.05;

/** 지도 위 방 하나 — 조립한 집이면 방 구획, 그려서 만든 한 칸 집이면 핀에 적힌 방 이름 */
interface Area {
  id: string;
  name: string;
  box: RoomMapFocus | null;
}

/**
 * 방 · 핀 목록이 달린 3D 지도. 입주 기록 · 퇴거 기록 · 이의 · 사진 모아보기 · 파손 위치 표시가 같이 쓴다.
 * UT 2026-10-10 뒤 지도 시험안(2026-10-12):
 * - 처음엔 핀 없이 방 이름표만. 이름표나 지도 아래 방 줄을 누르거나 도면의 방을 누르면
 *   그 방이 밝아지고 다가간 뒤에야 그 방의 핀이 나타난다.
 * - 방 줄 아래 핀 줄(사진 핀은 썸네일) — 누르면 그 핀으로 다가가 펼친다(사진 핀은 썸네일 → 사진).
 * - 방 목록은 `roomSource` — 'pins' 면 핀이 있는 방만(하나도 없으면 목록을 숨긴다), 'house' 면 집의 모든 방
 * 2026-10-13: 목록을 지도 오른쪽에서 아래로 옮겼다(`RoomPinBar`). 자리를 고르는 화면(`steps`)은
 * UT 에서 핀보다 방 버튼을 먼저 누르려 해서 「1 방 고르기 → 2 자리 고르기」 두 단계로 — 지도 아래엔 1단계만 두고,
 * 2단계(PinPicker 등)는 화면이 `onRoomChange` 로 받은 그 방 핀만 걸러 붙인다.
 */
export function RoomToolsMap({
  pins,
  roomSource = 'pins',
  initialRoom = null,
  roomFollowsPin = false,
  selectedPin,
  height,
  expandable,
  onPinClick,
  onPick,
  steps,
  onRoomChange,
  barFoot,
  empty,
}: {
  pins: RoomToolsPin[];
  roomSource?: 'pins' | 'house';
  /** 처음부터 골라 둘 방 이름 (파손 위치 표시 — 그 항목의 방) */
  initialRoom?: string | null;
  /** 도면을 찍으면 그 자리의 방이 골라진다 (파손 위치 표시) */
  roomFollowsPin?: boolean;
  /** 바깥에서 고른 핀(이의 등록의 핀 고르기) — 그 핀의 방과 핀을 따라 고른다 */
  selectedPin?: number | string | null;
  height?: number | 'fill';
  expandable?: boolean;
  onPinClick?: (no: number | string) => void;
  /** 도면을 눌러 자리를 고를 때. 없으면 도면을 누르면 그 방을 고른다 */
  onPick?: (at: { x: number; y: number; h: number }) => void;
  /** 지도 아래를 「1 방 고르기」 단계로 — 핀 줄 없이 방 줄만. 2단계는 화면이 붙인다 */
  steps?: boolean;
  /**
   * 고른 방이 바뀔 때 — 그 방 이름과 그 방에 든 핀 번호들. 'init' 은 처음 한 번(처음 골라 둔 방),
   * 'user' 는 방 줄·이름표·도면으로 바꿨을 때. 도면을 찍어 방이 따라 바뀌면 이 알림이 `onPick` 보다 먼저 온다.
   * `center` 는 그 방 바닥 한가운데와 크기(카드 %) — 「새로 표시하기」가 이 근처(`randomSpotIn`)에 핀을 떨어뜨린다
   */
  onRoomChange?: (
    room: { name: string; pins: (number | string)[]; center?: RoomCenter } | null,
    how: 'init' | 'user',
  ) => void;
  /** 방 · 핀 줄 맨 아래 한 줄 (`RoomPinBar` foot) */
  barFoot?: ReactNode;
  /** 핀이 하나도 없어 방 줄을 숨길 때 그 자리에 보일 문구 */
  empty?: string;
}) {
  const room = useAppStore((s) => activeTenant(s).room);
  /* 집의 방 구획(조립으로 만든 집) — 이름표·다가갈 구역을 여기서 잡는다 */
  const pieces: RoomPiece[] = (room?.rooms ?? []).filter((r) => r.kind !== 'stair');
  const b = room ? planBounds(room.plan) : null;
  const boxOf = (r: RoomPiece) => {
    if (!b) return null;
    const p = toCardPercent((r.x * GRID - b.x0) / b.w, (r.y * GRID - b.y0) / b.h);
    const q = toCardPercent(((r.x + r.w) * GRID - b.x0) / b.w, ((r.y + r.h) * GRID - b.y0) / b.h);
    return { x0: p.x, y0: p.y, x1: q.x, y1: q.y };
  };

  const hasUpper = pieces.some((r) => r.floor === 1);
  /* 핀이 어느 방인지 — 이름이 같은 방 → 핀이 놓인 방 → 방 종류로 짐작(침실 → 안방) 순서.
     복층에서는 항목의 기본 방(p.room)과 실제 핀이 놓인 층이 다를 수 있어(예: 1층 거실 항목 핀을
     2층에 찍거나 2층 침실 항목 핀을 1층에 찍은 경우), 이름 방의 층과 핀 높이 층(h > 1 이면 2층)이
     다르면 이름 대신 pieceAtCard 가 찾은 방으로 센다(못 찾으면 이름으로 돌아간다). */
  const areaIdOf = (p: RoomToolsPin): string | null => {
    if (!pieces.length) return p.room ?? null;
    const named = p.room ? pieces.find((r) => r.name === p.room) : undefined;
    if (named) {
      const pinUpper = (p.h ?? 0) > 1;
      if (hasUpper && (named.floor === 1) !== pinUpper) {
        return (pieceAtCard(room, p) ?? named).id;
      }
      return named.id;
    }
    return (pieceAtCard(room, p) ?? (p.room ? pieceFor(pieces, p.room) : undefined))?.id ?? null;
  };

  const pinRoomNames = [...new Set(pins.map((p) => p.room).filter((r): r is string => !!r))];
  const areas: Area[] = pieces.length
    ? pieces.map((r) => ({ id: r.id, name: r.name, box: boxOf(r) }))
    : pinRoomNames.map((name) => {
        const ps = pins.filter((p) => p.room === name);
        return {
          id: name,
          name,
          box: {
            x0: Math.min(...ps.map((p) => p.x)) - 6,
            y0: Math.min(...ps.map((p) => p.y)) - 8,
            x1: Math.max(...ps.map((p) => p.x)) + 6,
            y1: Math.max(...ps.map((p) => p.y)) + 8,
          },
        };
      });
  const pinsIn = (id: string) => pins.filter((p) => areaIdOf(p) === id);
  const countIn = (id: string) => pinsIn(id).filter((p) => !p.dot).length;
  const listedAll = roomSource === 'house' ? areas : areas.filter((a) => pinsIn(a.id).length > 0);
  /* 보는 지도의 방 탭은 사진 많은 방부터 (자리 고르는 단계는 집 순서 그대로) */
  const listed = steps ? listedAll : [...listedAll].sort((a, b) => countIn(b.id) - countIn(a.id));

  const areaIdByName = (name: string | null) => {
    if (!name) return null;
    if (!pieces.length) return name;
    return (pieces.find((r) => r.name === name) ?? pieceFor(pieces, name))?.id ?? null;
  };
  /* 모든 지도는 처음에 「전체」로 시작한다 — 핀이 있는 방이 딱 하나면 그 방을 골라 둔다(2026-10-18 요청).
     예전엔 보는 지도는 사진이 가장 많은 방을, 위치 단계는 항목의 기본 방을 골라 뒀는데, 사진이 여러 방에 걸친
     항목(전등: 거실·침실)에서 UT 과제의 오답(거실)이 미리 골라져 있었다 */
  const roomsWithPins = listedAll.filter((a) => countIn(a.id) > 0);
  const [roomPick, setRoomPick] = useState<string | null>(
    () =>
      areaIdByName(initialRoom) ??
      (selectedPin != null ? null : roomsWithPins.length === 1 ? roomsWithPins[0].id : ALL),
  );
  const [pinPick, setPinPick] = useState<number | string | null>(null);
  /* 지금 펼쳐 둔 핀 — 고른 표시(pinPick)와 따로 둔다(바깥에서 고른 핀은 접혀도 고른 표시가 남는다).
     같은 핀을 목록에서 다시 누르면 다시 펼쳐진다 */
  const [pinOpen, setPinOpen] = useState<number | string | null>(null);
  const picked = areas.find((a) => a.id === roomPick) ?? null;

  /* 방 바닥 한가운데 — 2층 방은 2층 바닥(h 1 남짓, pieceAtCard 가 2층으로 읽는 높이) */
  const centerOf = (a: Area) => {
    if (!a.box) return undefined;
    const upper = pieces.find((r) => r.id === a.id)?.floor === 1;
    return {
      x: (a.box.x0 + a.box.x1) / 2,
      y: (a.box.y0 + a.box.y1) / 2,
      h: upper ? 1.01 : 0,
      w: Math.abs(a.box.x1 - a.box.x0),
      d: Math.abs(a.box.y1 - a.box.y0),
    };
  };
  /* 집 전체 바닥 — 「전체」를 골랐을 때 「새로 표시하기」가 집 한가운데 근처에 핀을 떨어뜨린다 */
  const house = toCardPercent(0, 0);
  const houseEnd = toCardPercent(1, 1);
  const houseCenter: RoomCenter = {
    x: (house.x + houseEnd.x) / 2,
    y: (house.y + houseEnd.y) / 2,
    h: 0,
    w: Math.abs(houseEnd.x - house.x),
    d: Math.abs(houseEnd.y - house.y),
  };
  const notify = (id: string | null, how: 'init' | 'user') => {
    if (id === ALL) {
      onRoomChange?.({ name: '', pins: pins.map((p) => p.no), center: houseCenter }, how);
      return;
    }
    const a = areas.find((x) => x.id === id);
    onRoomChange?.(a ? { name: a.name, pins: pinsIn(a.id).map((p) => p.no), center: centerOf(a) } : null, how);
  };
  /* 처음 골라 둔 방(파손 위치 표시) — 화면이 그 방 핀만 걸러 2단계를 그린다.
     고를 방이 하나도 없는 집(방 구획 없이 그린 한 칸 집 등)은 1단계를 건너뛰고 핀 전부로 2단계를 연다 */
  useEffect(() => {
    if (steps && listed.length === 0) {
      onRoomChange?.({ name: '', pins: pins.map((p) => p.no) }, 'init');
      return;
    }
    notify(roomPick, 'init');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setRoom = (id: string | null) => {
    setRoomPick(id);
    if (id !== roomPick) notify(id, 'user');
  };

  const chooseRoom = (id: string | null) => {
    setRoom(id);
    setPinPick(null);
    setPinOpen(null);
  };

  /* 바깥에서 핀을 고르면(이의 등록 · 사진에서 곧장 파손 남기기) 그 핀의 방으로.
     화면이 옮긴 것이라 'init' 으로 알린다 — 'user' 로 알리면 화면이 "방을 바꿨다"며 미리 골라 둔 자리를 풀어 버린다(2026-10-18) */
  useEffect(() => {
    if (selectedPin === undefined) return;
    const hit = selectedPin == null ? undefined : pins.find((p) => p.no === selectedPin);
    if (hit) {
      const id = areaIdOf(hit);
      setRoomPick(id);
      if (id !== roomPick) notify(id, 'init');
    }
    setPinPick(selectedPin);
    setPinOpen(selectedPin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPin]);

  const handlePinClick = (no: number | string) => {
    setPinPick(no);
    setPinOpen(no);
    onPinClick?.(no);
  };
  /* 도면을 누르면: 자리를 고르는 화면은 그 자리를 넘기고(방도 따라 고르기), 보는 화면은 그 방을 고른다 */
  const handlePick = (at: { x: number; y: number; h: number }) => {
    /* 고른 방의 벽을 눌렀으면 그 방 그대로 — 벽이 옆방과 맞닿아 있다 */
    const id = pieces.length ? pieceAtCard(room, at, roomPick)?.id ?? null : null;
    if (onPick) {
      if (roomFollowsPin && id) setRoom(id);
      onPick(at);
      return;
    }
    if (id && id !== roomPick) chooseRoom(id);
  };

  /* 고른 방의 핀만 — 방을 고르기 전엔 하나도 안 보인다. 핀을 골랐으면 나머지는 흐리게.
     전체 보기에서 방 구획이 있고 번호 핀이 기준을 넘으면 도면엔 파손·점·고른 핀만 남긴다(아래 사진 줄은 전부 유지) */
  const roomPins = roomPick === ALL ? pins : picked ? pinsIn(picked.id) : [];
  const numberPinCount = pins.filter((p) => !p.dot).length;
  const compact = roomPick === ALL && !steps && pieces.length > 0 && numberPinCount > COMPACT_PIN_LIMIT;
  const mapPins = compact
    ? roomPins.filter((p) => p.damage || p.dot || (pinPick != null && p.no === pinPick))
    : roomPins;
  const shownPins: RoomPin[] = mapPins.map(({ room: _room, label: _label, ...p }) =>
    pinPick != null && !p.dot && p.no !== pinPick ? { ...p, dim: true } : p,
  );

  const labels = areas.map((a) => {
    const cnt = compact ? countIn(a.id) : 0;
    const upper = pieces.find((r) => r.id === a.id)?.floor === 1;
    return {
      id: a.id,
      text: a.name,
      x: a.box ? (a.box.x0 + a.box.x1) / 2 : 50,
      /* 고른 방은 이름표를 방 위쪽 끝으로 — 한가운데에 두면 그 방 핀 · 새로 떨어뜨린 핀을 가린다.
         방을 고를 때 카메라가 그 방으로 다가가는 동안 함께 옮겨 가서 튀어 보이지 않는다 */
      y: a.box
        ? a.id === roomPick
          ? Math.min(a.box.y0, a.box.y1) + Math.abs(a.box.y1 - a.box.y0) * 0.12
          : (a.box.y0 + a.box.y1) / 2
        : 50,
      h: compact && upper ? UPPER_FLOOR_LABEL_H : undefined,
      strong: a.id === roomPick,
      /* text 에 합치면 key 가 바뀌어 이름표가 미끄러지지 않으므로 별도 필드로 넘긴다 */
      count: cnt > 0 ? cnt : undefined,
    };
  });

  const bar = listed.length > 0 ? (
    <RoomPinBar
      rooms={[
        /* 자리 고르는 단계도 「전체」부터 — 보는 지도와 같은 탭 줄(2026-10-17). 전체에선 2단계가 집의 핀 전부 */
        { id: ALL, name: '전체', count: pins.filter((p) => !p.dot).length },
        ...listed.map((a) => ({ id: a.id, name: a.name, count: countIn(a.id) })),
      ]}
      value={roomPick}
      onChange={chooseRoom}
      step={steps}
      pins={
        steps
          ? undefined
          : roomPins.filter((p) => !p.dot).map((p) => ({ no: p.no, thumb: p.thumb, fresh: p.fresh, damage: p.damage, label: p.label }))
      }
      pinValue={pinPick}
      onPin={(no) => {
        /* 고른 사진을 다시 누르면 풀린다 — 지도에서 다른 곳을 눌러 접을 때와 같게(바깥에서 고른 핀은 그 핀으로) */
        if (no == null) {
          setPinOpen(null);
          setPinPick(selectedPin ?? null);
          return;
        }
        setPinPick(no);
        setPinOpen(no);
        /* 사진 없는 핀(파손·이의)은 펼칠 썸네일이 없다 — 도면에서 누른 것과 같게 */
        const hit = roomPins.find((p) => p.no === no);
        if (hit && !hit.thumb) onPinClick?.(no);
      }}
      foot={barFoot}
      emptyText={roomPick === ALL ? '아직 핀이 없어요' : undefined}
    />
  ) : (
    empty && <p className={styles.empty}>{empty}</p>
  );

  return (
    <div className={`${styles.stack} ${height === 'fill' ? styles.fill : ''}`}>
      <RoomMap
        pins={shownPins}
        onPinClick={handlePinClick}
        onPick={handlePick}
        onLabelClick={chooseRoom}
        openPin={pinOpen}
        onOpenPin={(no) => {
          /* 도면에서 사진 핀을 눌러 펼치면 아래 핀 줄도 따라 고른다.
             다른 곳을 눌러 접히면 고른 표시도 풀어 흐려졌던 핀 · 사진이 원래대로 돌아온다(2026-10-15 요청) —
             바깥에서 고른 핀(이의 등록)은 그 화면이 쥐고 있으니 그 핀으로 되돌린다 */
          setPinOpen(no);
          setPinPick(no ?? selectedPin ?? null);
        }}
        height={height}
        expandable={expandable}
        focus={picked?.box ?? null}
        /* 방을 고르면 그 방을 위에서 내려다본다 — 보는 지도도 자리를 찍는 시트 속 지도도 같게(2026-10-17 요청).
           세로로 늘리는 건 보는 지도(손잡이가 달린 카드)만 — 아래 grow */
        topDown={!!picked}
        /* 단계로 고르는 시트는 늘리지 않는다 — 늘리면 2단계(자리 고르기)가 시트 아래로 밀려 안 보인다.
           시트 밖 단계 지도(이의 등록 — 높이를 안 정한 지도)는 보는 지도처럼 늘린다.
           「전체」도 늘린 높이 그대로 — 방 ↔ 전체를 오갈 때마다 카드가 줄었다 늘면 아래 탭 · 사진 줄이 145px 씩
           오르내리고, 그동안 3D 가 매 프레임 크기를 다시 맞추며 집 전체로 돌아가는 카메라가 툭툭 끊겼다 */
        grow={expandable && !(steps && height != null) && (picked || roomPick === ALL) ? GROW_H : null}
        highlight={picked?.box ?? null}
        labels={labels}
        caption={!picked && roomPick !== ALL && pins.length > 0 ? (steps ? '먼저 방을 골라 주세요' : '방을 누르면 핀이 보여요') : undefined}
      />
      {bar}
    </div>
  );
}
