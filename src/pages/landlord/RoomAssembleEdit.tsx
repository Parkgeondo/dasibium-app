import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { lazyWithReload } from '../../utils/lazyWithReload';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Chip } from '../../components/atoms/Chip';
import { Button } from '../../components/atoms/Button';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Icon } from '../../components/atoms/Icon';
import { Pressable } from '../../components/atoms/Pressable';
import { CtaBar } from '../../components/molecules/BottomBar';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { WizardBar } from '../../components/templates/WizardLayout';
import { AssemblePlan } from '../../features/room-assemble/AssemblePlan';
import { snapshotPlan, type PlanSnapshot } from '../../features/room-assemble/snapshot';
import {
  blankRooms,
  bounds,
  floorOf,
  houseLinked,
  KIND_ORDER,
  KINDS,
  newId,
  overlapAreas,
  overlaps,
  photoPlanRooms,
  SAVED_PLANS,
  settleDoors,
  TEMPLATES,
  toDrawnRoom,
  floorPatches,
  stairHoles,
  type EdgeState,
  type ModuleKind,
  type RoomModule,
} from '../../features/room-assemble/model';
import drawStyles from '../../features/room-draw/RoomDrawer.module.css';
import { GRID } from '../../features/room-draw/geometry';
import { LOFT } from '../../features/room-draw/scene3d';
import { buildTenant } from '../../features/tenant-add/buildTenant';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import styles from './RoomAssembleEdit.module.css';

const RoomScene3D = lazyWithReload(() => import('../../features/room-draw/RoomScene3D'));

type Step = 'layout' | 'doors' | 'check';

const GUIDE: Record<Step, { n: number; title: string; hint: string; cta: string }> = {
  layout: {
    n: 2,
    title: '방 배치와 크기를 맞춰주세요',
    hint: '방을 끌어 옮기고, 주황 손잡이로 크기를 바꿔요. 겹친 곳은 빨갛게 보여요.',
    cta: '배치 다 했어요',
  },
  doors: {
    n: 3,
    title: '방문 위치를 확인해주세요',
    hint: '문을 벽을 따라 끌어 옮겨요. 벽을 누르면 문이 생기고, 문을 누르면 없어져요. 대부분은 그대로 두셔도 돼요.',
    cta: '이대로 좋아요',
  },
  check: {
    n: 4,
    title: '이렇게 생긴 집이 맞나요?',
    hint: '돌려가며 확인해주세요.',
    cta: '해당 방구조로 추가하기',
  },
};

/**
 * 집 구조 조립 2~4단계 — 방 배치·크기 → 방문 위치 → 3D 확인.
 * 방은 격자 위 직사각형 조각이고, 방문은 두 방이 맞닿은 벽 위에만 있다(벽을 따라서만 움직임).
 * 완성하면 3D 도면(외곽·내벽·현관)으로 바꿔 세입자에 붙인다 — 방 조각 정보도 같이 남겨 방별 핀 보기에 쓴다.
 */
export default function RoomAssembleEdit() {
  const { buildingId = 'b1' } = useParams();
  const [search] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  /* 어디서 왔는지 — 주소로 가른다 (UT 가 "직접 조립"만 따로 셀 수 있게) */
  const source: 'template' | 'saved' | 'photo' = pathname.endsWith('/photo/edit')
    ? 'photo'
    : pathname.endsWith('/saved/edit')
      ? 'saved'
      : 'template';
  const toast = useToast((s) => s.show);
  const warn = useToast((s) => s.error);
  const addTenant = useAppStore((s) => s.addTenant);
  const draft = useTenantDraft((s) => s.draft);
  const resetDraft = useTenantDraft((s) => s.reset);

  const [rooms, setRooms] = useState<RoomModule[]>(() => {
    /* 템플릿(?t=) · 만들었던 구조(?saved=) · 빈 방(?t=blank) · 도면 사진 어느 쪽이든 여기서 고친 뒤 추가한다 */
    if (source === 'photo') return photoPlanRooms();
    const saved = SAVED_PLANS.find((x) => x.id === search.get('saved'));
    if (saved) return saved.build();
    const t = TEMPLATES.find((x) => x.id === search.get('t'));
    return t ? t.build() : blankRooms();
  });
  const [doors, setDoors] = useState<Record<string, EdgeState>>(() => settleDoors(rooms));
  /* ?step=doors|check — 화면 캡처·개발용으로 특정 단계에서 바로 시작 */
  const [step, setStep] = useState<Step>(() => {
    const s = search.get('step');
    return import.meta.env.DEV && (s === 'doors' || s === 'check') ? s : 'layout';
  });
  /* 3D 로 넘어갈 때 방문 단계 화면을 떠 두었다가 첫 장면에 깐다 */
  const stageRef = useRef<HTMLDivElement>(null);
  const [snapshot, setSnapshot] = useState<PlanSnapshot | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  /* 겹친 채로 다음을 누르면 겹친 자리를 깜빡인다 — 누를 때마다 1씩 올려 애니메이션을 다시 건다 */
  const [flash, setFlash] = useState(0);
  const [sheet, setSheet] = useState<'add' | 'rename' | null>(null);
  /* 복층 — 지금 보는 층과 2층이 있는지. 2층 방은 1층 계단 자리(구멍)에 붙어 있어야 한다 */
  const [floor, setFloor] = useState<0 | 1>(() => (import.meta.env.DEV && search.get('floor') === '1' ? 1 : 0));
  const [loft, setLoft] = useState(() => rooms.some((r) => floorOf(r) === 1));
  /* 3D 확인에서 2층을 걷어 내고 1층만 보기 */
  /* 3D 확인 — 전체 / 1층만 / 2층만. 안 보는 층은 거의 투명하게(씬은 다시 세우지 않는다) */
  const [floorView, setFloorView] = useState<'all' | 'lower' | 'upper'>('all');
  /* 3D 확인에서 방 이름표 켜기·끄기 */
  const [showNames, setShowNames] = useState(true);
  const floorRooms = useMemo(() => rooms.filter((r) => floorOf(r) === floor), [rooms, floor]);
  const holes = useMemo(() => stairHoles(rooms), [rooms]);
  /* 계단을 끌었을 때 — 방처럼 겹쳐도 놓는다(1층은 방, 2층은 계단 구멍 자리가 빨갛게). 넘어갈 때 막는다 */
  const moveStair = (next: RoomModule) => {
    commitRooms(rooms.map((r) => (r.id === next.id ? next : r)));
  };
  const ghosts = floor === 1 ? holes : [];
  const underlay = floor === 1 ? rooms.filter((r) => floorOf(r) === 0) : [];
  /* 이 층의 방만 바뀐다 — 다른 층은 그대로 합친다 */
  const commitFloor = (next: RoomModule[]) => commitRooms([...rooms.filter((r) => floorOf(r) !== floor), ...next]);

  const sel = rooms.find((r) => r.id === selected) ?? null;
  /* 도면 사진에서 왔으면 첫 단계 안내가 다르다 — 찾아 낸 구조를 확인하고 고치는 단계 */
  const guide =
    step === 'layout' && source === 'photo'
      ? {
          ...GUIDE.layout,
          title: '도면에서 찾은 구조예요',
          hint: '다른 곳이 있으면 방을 끌어 옮기거나 주황 손잡이로 크기를 바꿔요.',
        }
      : GUIDE[step];
  const drawn = useMemo(() => (step === 'check' ? toDrawnRoom({ rooms, doors }) : null), [step, rooms, doors]);
  /* 3D 에 넘기는 값은 같은 참조로 — 새 객체를 넘기면 3D 가 처음부터 다시 세워진다(건물이 다시 솟는다) */
  const upperOpt = useMemo(() => (drawn?.upper ? { plan: drawn.upper.plan, slabs: drawn.upper.slabs } : undefined), [drawn]);
  const patches = useMemo(() => (drawn ? floorPatches(drawn) : undefined), [drawn]);
  /* 이름표 높이 — 2층은 2층 벽 꼭대기 조금 위, 2층 바닥판에 덮인 1층 방은 벽 중간(위에 두면 2층 안에 떠 보인다) */
  /* 이름표 높이 — 방 한가운데에 보이게 바닥 가까이(벽 높이의 30%). 2층 방은 2층 바닥 조금 위 */
  const labelH = (r: RoomModule) => (floorOf(r) === 1 ? 1 + LOFT.wallRatio * 0.3 : 0.3);

  const commitRooms = (next: RoomModule[]) => {
    setRooms(next);
    setDoors((prev) => settleDoors(next, prev));
  };

  /**
   * 새 방은 지금 층의 방에 맞닿는 빈자리에 붙인다 — 방문을 낼 수 있게 거실·복도 같은 공용 공간 옆을 먼저 찾는다.
   * 2층이면 계단 구멍 옆도 후보다(2층 방은 계단에 닿아야 한다). 계단은 1층에만 놓는다.
   */
  const placeRoom = (kind: ModuleKind, at: 0 | 1, name?: string): RoomModule | null => {
    const w = kind === 'stair' ? 2 : kind === 'bath' || kind === 'utility' || kind === 'entry' ? 3 : 4;
    const h = kind === 'stair' ? 4 : w;
    const mine = rooms.filter((r) => floorOf(r) === at);
    const anchors = [...mine, ...(at === 1 ? holes : [])].sort((p, q) => Number(KINDS[q.kind].hub) - Number(KINDS[p.kind].hub));
    const tries: { x: number; y: number }[] = [];
    for (const r of anchors) {
      for (let d = 0; d <= Math.max(r.w, r.h); d++) {
        tries.push({ x: r.x + r.w, y: r.y + d }, { x: r.x + d, y: r.y + r.h }, { x: r.x - w, y: r.y + d }, { x: r.x + d, y: r.y - h });
      }
    }
    const blockers = at === 1 ? [...mine, ...holes] : mine;
    const b = bounds(anchors.length ? anchors : rooms);
    const spot =
      tries.find((p) => {
        const c: RoomModule = { id: 'c', kind, name: '', x: p.x, y: p.y, w, h, floor: at };
        return !blockers.some((r) => overlaps({ ...r, floor: at }, c)) && houseLinked([...rooms, c]) === true;
      }) ?? (anchors.length ? null : { x: b.x1, y: b.y0 });
    if (!spot) return null;
    return { id: newId(), kind, name: name ?? KINDS[kind].label, x: spot.x, y: spot.y, w, h, ...(at ? { floor: at } : {}) };
  };

  const addRoom = (kind: ModuleKind) => {
    if (kind === 'stair' && floor === 1) {
      warn('계단은 1층에 놓아요');
      return;
    }
    if (floor === 1 && !holes.length) {
      warn('1층에 계단을 먼저 놓아주세요');
      return;
    }
    const r = placeRoom(kind, floor);
    if (!r) {
      warn(floor === 1 ? '계단 옆에 붙일 빈자리가 없어요' : '붙일 빈자리가 없어요');
      return;
    }
    commitRooms([...rooms, r]);
    setSelected(r.id);
    setSheet(null);
  };

  /* 2층 추가 — 1층에 계단이 없으면 하나 놓고, 2층에 첫 방(다락 침실)을 계단 옆에 붙여 시작한다 */
  const addLoft = () => {
    let next = rooms;
    if (!holes.length) {
      const stair = placeRoom('stair', 0);
      if (!stair) {
        warn('계단을 놓을 빈자리가 없어요');
        return;
      }
      next = [...next, stair];
    }
    const hole = stairHoles(next)[0];
    const first: RoomModule = { id: newId(), kind: 'room', name: '침실', x: hole.x - 5, y: hole.y, w: 5, h: 4, floor: 1 };
    const fits = !stairHoles(next).some((g) => overlaps({ ...g }, first)) && houseLinked([...next, first]) === true;
    commitRooms(fits ? [...next, first] : next);
    setLoft(true);
    setFloor(1);
    setSelected(fits ? first.id : null);
    toast(fits ? '2층에 침실을 놓았어요' : '2층이 생겼어요. 계단 옆에 방을 붙여주세요');
  };

  const autoLoft = useRef(import.meta.env.DEV && search.get('auto') === 'loft');
  useEffect(() => {
    if (!autoLoft.current) return;
    autoLoft.current = false;
    addLoft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const removeLoft = () => {
    commitRooms(rooms.filter((r) => floorOf(r) !== 1));
    setLoft(false);
    setFloor(0);
    setSelected(null);
  };

  const renameTo = (kind: ModuleKind) => {
    if (!sel) return;
    commitRooms(rooms.map((r) => (r.id === sel.id ? { ...r, kind, name: KINDS[kind].label } : r)));
    setSheet(null);
  };

  const removeSelected = () => {
    if (!sel) return;
    if (rooms.length <= 1) {
      warn('방이 하나는 있어야 해요');
      return;
    }
    if (sel.kind === 'stair' && rooms.some((r) => floorOf(r) === 1) && holes.length === 1) {
      warn('2층이 있는 동안은 계단을 지울 수 없어요');
      return;
    }
    commitRooms(rooms.filter((r) => r.id !== sel.id));
    setSelected(null);
  };

  const goNext = () => {
    if (step === 'layout') {
      /* 방은 겹쳐 놓을 수 있다(일단 옮겨 두고 고치게) — 넘어가기 전에만 막고, 겹친 자리를 강조한다 */
      const clash = overlapAreas(rooms);
      if (clash.length) {
        warn(clash.length > 1 ? `방이 겹친 곳이 ${clash.length}군데 있어요. 빨간 곳을 고쳐주세요` : '방이 겹친 곳이 있어요. 빨간 곳을 고쳐주세요');
        if (!clash.some((c) => c.floor === floor)) setFloor(clash[0].floor);
        setFlash((n) => n + 1);
        return;
      }
      const link = houseLinked(rooms);
      if (link !== true) {
        warn(
          link === 'apart'
            ? '떨어진 방이 있어요. 다른 방에 붙여주세요'
            : link === 'stair'
              ? '2층이 있으면 1층에 계단이 있어야 해요'
              : link === 'stairStart'
                ? '계단 시작을 1층 방에 붙여주세요'
                : link === 'stairEnd'
                  ? '계단 끝을 2층 방에 붙여주세요'
                  : '2층 방은 계단 자리에 붙여주세요',
        );
        if (link === 'loft' || link === 'stairEnd') setFloor(1);
        else setFloor(0);
        return;
      }
      setSelected(null);
      setStep('doors');
      return;
    }
    if (step === 'doors') {
      /* 첫 장면에 깔 그림은 1층 평면이어야 한다 — 2층을 보고 있었으면 1층으로 바꿔 그려진 뒤에 뜬다 */
      const shoot = () => {
        const svg = stageRef.current?.querySelector('svg');
        if (!svg) {
          setStep('check');
          return;
        }
        snapshotPlan(svg)
          .catch(() => null)
          .then((snap) => {
            setSnapshot(snap);
            setStep('check');
          });
      };
      if (floor === 0) shoot();
      else {
        setFloor(0);
        setSelected(null);
        /* 1층 평면이 화면에 다시 그려질 때까지 두 프레임 기다린다 */
        requestAnimationFrame(() => requestAnimationFrame(shoot));
      }
      return;
    }
    const room = toDrawnRoom({ rooms, doors });
    const tenant = buildTenant(draft, room, buildingId);
    addTenant(tenant);
    toast('세입자가 등록되었습니다');
    resetDraft();
    /* 등록한 세입자 상세로 — 뒤로 가면 마법사가 아니라 세입자 목록이 나오게 목록을 한 칸 깔아 둔다 */
    navigate(`/landlord/buildings/${buildingId}`, { replace: true });
    navigate(`/landlord/tenants/${tenant.id}`);
  };

  const goBack = () => {
    if (step === 'check') setStep('doors');
    else if (step === 'doors') setStep('layout');
    else navigate(-1);
  };

  return (
    <ScreenLayout
      scroll={false}
      header={<NavBar title="방 구조 조립하기" onBack={goBack} />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={goNext}>
            {guide.cta}
          </Button>
        </CtaBar>
      }
    >
      <div className={drawStyles.wrap}>
        <WizardBar step={guide.n} total={4} />
        <div className={drawStyles.guide}>
          <b>{guide.title}</b>
          <span>{guide.hint}</span>
        </div>

        <div ref={stageRef} className={`${drawStyles.stage} ${styles.stage}`}>
          {step === 'check' && drawn ? (
            <>
            {/* 3D 캔버스가 페이드인하는 동안 뒤에 깔린 2D 평면 — 첫 장면이 이것과 겹친다 */}
            <div className={styles.frozen} aria-hidden>
              <AssemblePlan
                allRooms={rooms}
                mode="doors"
                rooms={rooms.filter((r) => floorOf(r) === 0)}
                doors={doors}
                selected={null}
                onSelect={() => {}}
                onRoomsChange={() => {}}
                onDoorsChange={() => {}}
                onBlocked={() => {}}
              />
            </div>
            <Suspense
              fallback={null}
            >
              <RoomScene3D
                plan={drawn.plan}
                entrance={drawn.entrance}
                labels={(showNames ? rooms : [])
                  .filter((r) => (floorView === 'lower' ? floorOf(r) === 0 : floorView === 'upper' ? floorOf(r) === 1 : true))
                  /* 겹치면 뒤 순서가 숨는다 — 큰 방 이름이 먼저 자리를 잡게 */
                  .sort((p, q) => q.w * q.h - p.w * p.h)
                  .map((r) => ({ text: r.name, x: (r.x + r.w / 2) * GRID, y: (r.y + r.h / 2) * GRID, h: labelH(r) }))}
                floors={patches}
                upper={upperOpt}
                stairs={drawn.stairs}
                floorView={floorView}
                /* ?anim=0 — 화면 캡처용: 조립 애니메이션 없이 바로 완성 모습 */
                build={!(import.meta.env.DEV && search.get('anim') === '0')}
                buildImage={snapshot ?? undefined}
                frontView
              />
            </Suspense>
            </>
          ) : (
            <>
            {/* 도면 사진에서 왔으면 원본을 모서리에 — 비교하며 고치게 */}
            <AssemblePlan
              allRooms={rooms}
              onStairChange={moveStair}
              mode={step === 'doors' ? 'doors' : 'layout'}
              rooms={floorRooms}
              ghosts={ghosts}
              underlay={underlay}
              doors={doors}
              selected={selected}
              onSelect={setSelected}
              onRoomsChange={commitFloor}
              onDoorsChange={setDoors}
              flash={flash}
            />
            {/* 층 고르기 — 2층이 있으면 1층·2층, 없으면 배치 단계에서 2층 추가 */}
            {loft ? (
              <div className={styles.floors}>
                <Pressable feedback="chip" className={`${styles.floorBtn} ${floor === 0 ? styles.floorOn : ''}`} onClick={() => { setFloor(0); setSelected(null); }}>
                  1층
                </Pressable>
                <Pressable feedback="chip" className={`${styles.floorBtn} ${floor === 1 ? styles.floorOn : ''}`} onClick={() => { setFloor(1); setSelected(null); }}>
                  2층
                </Pressable>
              </div>
            ) : (
              step === 'layout' && (
                /* 2층 추가 — Figma `2497:4991`: 계단 아이콘(18×13) · 간격 6 · 좌우 16 */
                <Pressable feedback="chip" className={`${styles.tool} ${styles.add} ${styles.floorAddChip}`} onClick={addLoft}>
                  <AssetIcon name="floor-add" width={18} height={13} />
                  2층 추가
                </Pressable>
              )
            )}
            {floor === 1 && floorRooms.length === 0 && (
              <p className={styles.floorHint}>계단 옆에 방을 붙여주세요 — 아래 '방 추가'</p>
            )}
            </>
          )}
          {step === 'check' && (
            <Pressable
              feedback="chip"
              className={`${styles.namesBtn} ${showNames ? styles.floorOn : ''}`}
              aria-pressed={showNames}
              onClick={() => setShowNames((v) => !v)}
            >
              방 이름
            </Pressable>
          )}
          {step === 'check' && drawn?.upper && (
            <div className={styles.floors}>
              {(
                [
                  ['all', '전체'],
                  ['lower', '1층만'],
                  ['upper', '2층만'],
                ] as const
              ).map(([v, t]) => (
                <Pressable
                  key={v}
                  feedback="chip"
                  className={`${styles.floorBtn} ${floorView === v ? styles.floorOn : ''}`}
                  onClick={() => setFloorView(v)}
                >
                  {t}
                </Pressable>
              ))}
            </div>
          )}
        </div>

        {/* 배치 단계 도구 — 고른 방이 있으면 이름 바꾸기·지우기, 늘 방 추가 */}
        {step === 'layout' && (
          <div className={styles.tools}>
            {sel ? (
              <>
                <Pressable feedback="chip" className={styles.tool} onClick={() => setSheet('rename')}>
                  {sel.name}
                  <Icon name="pen" size={13} />
                </Pressable>
                <Pressable feedback="chip" className={styles.tool} onClick={removeSelected}>
                  지우기
                </Pressable>
              </>
            ) : null}
            {loft && floor === 1 && !sel && (
              <Pressable feedback="chip" className={styles.tool} onClick={removeLoft}>
                2층 지우기
              </Pressable>
            )}
            <Pressable feedback="chip" className={`${styles.tool} ${styles.add}`} onClick={() => setSheet('add')}>
              <Icon name="plus" size={14} />방 추가
            </Pressable>
          </div>
        )}
      </div>

      <BottomSheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet === 'add' ? '어떤 방을 붙일까요?' : '이 방은 무엇인가요?'}
      >
        {/* 사진 항목 고르기 시트(해당 사진은 어디에 해당하나요?)와 같은 선택 칩 */}
        <div className={styles.kinds}>
          {KIND_ORDER.filter((k) => !(k === 'stair' && floor === 1)).map((k) => (
            <Chip
              key={k}
              kind="select"
              selected={sheet === 'rename' && sel?.kind === k}
              onClick={() => (sheet === 'add' ? addRoom(k) : renameTo(k))}
            >
              {KINDS[k].label}
            </Chip>
          ))}
        </div>
      </BottomSheet>
    </ScreenLayout>
  );
}
