import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '../../components/atoms/Button';
import { Icon } from '../../components/atoms/Icon';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { WizardBar } from '../../components/templates/WizardLayout';
import type { DrawnRoom, Entrance, Point, RoomPlan } from '../../types/domain';
import {
  applyEdit,
  finishEdit,
  insertPinnedVertex,
  planHitTest,
  prepareDrag,
  type Hit,
} from './edit';
import {
  defaultPlan,
  pickEntrance,
  planTransform,
  processSketch,
  snapToGrid,
  type PlanTransform,
} from './geometry';
import { drawPlan, drawSketch } from './render2d';
import styles from './RoomDrawer.module.css';

/* three.js 는 무거우므로 3D 단계에 들어갈 때만 불러온다 */
const RoomScene3D = lazy(() => import('./RoomScene3D'));

/** 1 그리기 · 2 정리 중 · 3 모양 다듬기 · 4 입구 표시 · 5 3D 확인 */
type Step = 1 | 2 | 3 | 4 | 5;

const GUIDE: Record<Step, { title: string; hint: string; cta: string }> = {
  1: {
    title: '방 모양을 그려주세요',
    hint: '정밀하게 그리지 않아도 괜찮아요.',
    cta: '건물 다 그렸어요',
  },
  2: { title: '도면으로 정리하고 있어요', hint: '잠시만요', cta: '' },
  3: {
    title: '모양을 다듬어주세요',
    hint: '동그라미를 끌어 옮기거나, 벽을 눌러 조절점을 더할 수 있어요.',
    cta: '해당 모습이 맞아요!',
  },
  4: {
    title: '입구는 어디인가요?',
    hint: '집으로 들어오는 현관을 표시해주세요.',
    cta: '입구표시 완료했어요',
  },
  5: {
    title: '이렇게 생긴 방이 맞나요?',
    hint: '돌려가며 확인해주세요.',
    cta: '해당 방구조로 추가하기',
  },
};

interface RoomDrawerProps {
  onDone: (room: DrawnRoom) => void;
  onCancel?: () => void;
}

export function RoomDrawer({ onDone, onCancel }: RoomDrawerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  /* <canvas> 마운트 여부를 state 로도 들고 있는다 — ref 콜백은 형제/부모 ref 가
     아직 안 붙었을 수도 있는 시점에 불려서, 크기 재기(fit)는 커밋이 끝난 뒤
     도는 effect 에서 이 값을 보고 하는 편이 안전하다. */
  const [canvasMounted, setCanvasMounted] = useState(false);

  const [step, setStep] = useState<Step>(1);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [plan, setPlan] = useState<RoomPlan | null>(null);
  const [entrance, setEntrance] = useState<Entrance | null>(null);
  /* 첫 획을 긋는 동안 안내 문구를 감추기 위한 것 */
  const [drawing, setDrawing] = useState(false);

  /* 드래그 중에는 리렌더 없이 캔버스만 다시 그린다 */
  const currentStroke = useRef<Point[] | null>(null);
  const dragRef = useRef<{ hit: Hit; t: PlanTransform; moved: boolean } | null>(null);
  /* 4단계 — 현관을 누른 채로 끌고 있는 동안인지 */
  const entranceDragging = useRef(false);
  const [, forceDraw] = useState(0);
  const redraw = useCallback(() => forceDraw((n) => n + 1), []);

  /* 5단계(3D)에 갔다 오면 <canvas> 자체가 통째로 언마운트·리마운트된다
     (JSX 가 canvas ↔ RoomScene3D 를 조건부로 바꿔 끼우므로). ref 콜백 안에서
     바로 stageRef.current 를 읽으면, 형제 ref(stage)가 아직 안 붙은 시점에
     불릴 수 있어(같은 커밋 안에서 ref 부착 순서가 보장 안 됨) 실패한다 —
     그래서 여기선 마운트 여부만 state 로 남기고, 실제 크기 재기는 커밋이
     끝난 뒤 도는 아래 effect(둘 다 붙은 게 보장됨)에서 한다. */
  const setCanvasRef = useCallback((node: HTMLCanvasElement | null) => {
    canvasRef.current = node;
    setCanvasMounted(!!node);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!canvasMounted || !stage || !canvas) return;

    const fit = () => {
      const r = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { w: r.width, h: r.height };
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      const ctx = canvas.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw();
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [canvasMounted, redraw]);

  /* ── 그리기 ─────────────────────────────────────────────────── */
  useEffect(() => {
    if (step === 5) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const { w, h } = sizeRef.current;
    if (!w || !h) return;

    if (step === 1) {
      drawSketch(ctx, w, h, strokes, currentStroke.current);
      return;
    }
    if (!plan) return;
    const t = dragRef.current?.t ?? planTransform(plan, 46, w, h);
    drawPlan(ctx, w, h, plan, t, {
      entrance: step >= 4 ? entrance : null,
      handles: step === 3,
      activeHit: dragRef.current?.hit ?? null,
    });
  });

  const localPoint = (e: ReactPointerEvent): Point => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /* ── 포인터 ─────────────────────────────────────────────────── */
  const onPointerDown = (e: ReactPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = localPoint(e);

    if (step === 1) {
      currentStroke.current = [p];
      setDrawing(true);
      return;
    }

    if (step === 3 && plan) {
      const { w, h } = sizeRef.current;
      const t = planTransform(plan, 46, w, h);
      const hit = planHitTest(plan, p.x, p.y, t);
      if (!hit) return;
      const next: RoomPlan = { outline: plan.outline.map((q) => ({ ...q })), walls: plan.walls.map((wl) => wl.map((q) => ({ ...q }))) };
      const prepared = prepareDrag(next, hit);
      dragRef.current = { hit: prepared, t, moved: false };
      setPlan(next);
      return;
    }

    if (step === 4 && plan) {
      const { w, h } = sizeRef.current;
      const t = planTransform(plan, 46, w, h);
      const picked = pickEntrance(plan, p.x, p.y, t);
      if (picked) {
        setEntrance(picked);
        entranceDragging.current = true;
      }
    }
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const p = localPoint(e);

    if (step === 1 && currentStroke.current) {
      currentStroke.current.push(p);
      redraw();
      return;
    }

    const drag = dragRef.current;
    if (step === 3 && drag && plan) {
      const wp = drag.t.invert(p);
      applyEdit(plan, drag.hit, snapToGrid(wp.x), snapToGrid(wp.y));
      drag.moved = true;
      redraw();
      return;
    }

    /* 현관 — 누른 채로 끌면 벽을 따라(또는 다른 벽으로) 계속 자리를 다시 잡는다 */
    if (step === 4 && entranceDragging.current && plan) {
      const { w, h } = sizeRef.current;
      const t = planTransform(plan, 46, w, h);
      const picked = pickEntrance(plan, p.x, p.y, t);
      if (picked) setEntrance(picked);
    }
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    const p = localPoint(e);
    entranceDragging.current = false;

    if (step === 1 && currentStroke.current) {
      const stroke = currentStroke.current;
      currentStroke.current = null;
      setDrawing(false);
      if (stroke.length > 1) setStrokes((prev) => [...prev, stroke]);
      redraw();
      return;
    }

    const drag = dragRef.current;
    if (step === 3 && drag && plan) {
      /* 움직이지 않았으면 "탭" — 그 자리에 조절점을 심는다 */
      if (!drag.moved && (drag.hit.type === 'oe' || drag.hit.type === 'we')) {
        insertPinnedVertex(plan, drag.hit, drag.t.invert(p));
      }
      dragRef.current = null;
      setPlan(finishEdit(plan));
      setEntrance(null);
    }
  };

  /* ── 단계 이동 ──────────────────────────────────────────────── */
  const goNext = () => {
    if (step === 1) {
      setStep(2);
      /* 정리하는 티가 나게 한 박자 쉰다 */
      setTimeout(() => {
        const { w, h } = sizeRef.current;
        setPlan(processSketch(strokes) ?? defaultPlan(w, h));
        setStep(3);
      }, 420);
      return;
    }
    if (step === 3) {
      setStep(4);
      return;
    }
    if (step === 4) {
      setStep(5);
      return;
    }
    if (step === 5 && plan) {
      onDone({ plan, entrance });
    }
  };

  const goBack = () => {
    if (step === 1) {
      onCancel?.();
      return;
    }
    if (step === 3) {
      setPlan(null);
      setStep(1);
      return;
    }
    setStep((s) => (s === 5 ? 4 : 3) as Step);
  };

  const guide = GUIDE[step];
  const nextDisabled =
    (step === 1 && strokes.length === 0) || (step === 4 && !entrance) || step === 2;
  /* 1단계는 아직 아무것도 그리지 않았으면 되돌아갈 것도 없어 같이 잠근다 (Figma `1993:4831`) */
  const backDisabled = step === 1 && strokes.length === 0;

  /* 상단 뒤로가기 화살표는 단계와 무관하게 항상 "세입자 추가하기"(방 구조 선택) 화면으로 —
     단계를 하나씩 되짚는 건 하단 "이전 단계로" 버튼(goBack)만 담당한다 */
  const exitToRoomChoice = () => onCancel?.();

  return (
    <ScreenLayout
      scroll={false}
      header={<NavBar title="방 구조 그리기" onBack={exitToRoomChoice} />}
      footer={
        step === 2 ? undefined : (
          <CtaBar>
            <Button design="lineGray" onClick={goBack} disabled={backDisabled}>
              이전 단계로
            </Button>
            <Button disabled={nextDisabled} onClick={goNext}>
              {guide.cta}
            </Button>
          </CtaBar>
        )
      }
    >
      <div className={styles.wrap}>
        <WizardBar step={step} total={5} />
        <div className={styles.guide}>
          <b>{guide.title}</b>
          <span>{guide.hint}</span>
        </div>

        <div
          ref={stageRef}
          className={styles.stage}
          onPointerDown={step === 5 ? undefined : onPointerDown}
          onPointerMove={step === 5 ? undefined : onPointerMove}
          onPointerUp={step === 5 ? undefined : onPointerUp}
          onPointerCancel={step === 5 ? undefined : onPointerUp}
        >
          {step === 5 && plan ? (
            <Suspense fallback={<div className={styles.processing}>3D 를 준비하고 있어요</div>}>
              <RoomScene3D plan={plan} entrance={entrance} />
            </Suspense>
          ) : (
            <canvas ref={setCanvasRef} />
          )}

          {step === 1 && strokes.length === 0 && !drawing && (
            <div className={styles.empty}>여기에 손가락으로 그려주세요</div>
          )}

          {step === 1 && (
            <div
              className={styles.tools}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className={styles.tool}
                onClick={() => setStrokes([])}
                disabled={strokes.length === 0}
                aria-label="전체 지우기"
              >
                <Icon name="eraser" size={18} />
              </button>
              <button
                type="button"
                className={styles.tool}
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                disabled={strokes.length === 0}
                aria-label="한 단계 되돌리기"
              >
                <Icon name="undo" size={18} />
              </button>
            </div>
          )}

          {step === 2 && <div className={styles.processing}>도면으로 정리하고 있어요…</div>}
        </div>
      </div>
    </ScreenLayout>
  );
}
