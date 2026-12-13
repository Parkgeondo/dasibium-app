import { sampleLayer, type UiClip } from '../../motion/uiClip';

/**
 * 위치 모형 접기 · 펼치기 — 클립(`motion/clips/loc-fold.json` · `loc-unfold.json`)의 값을
 * 세 겹(3D 모형 · 빈 판 · 판 속 평면도)의 웹 애니메이션으로 옮긴다.
 * 값은 모션 에디터(/dev/motion-editor)에서 고친다 — 예전엔 CSS @keyframes 에 숫자로 적혀 있었다.
 */
export interface FoldTargets {
  /** 모형을 담는 상자 — 빈 판과 같은 크기 · 모서리 · 튐으로 줄며 밖을 잘라 낸다 */
  clip: HTMLElement | null;
  model: HTMLElement | null;
  plate: HTMLElement | null;
  plan: HTMLElement | null;
}

const px = (n: number) => `${Math.round(n * 100) / 100}px`;
const num = (n: number) => `${Math.round(n * 1000) / 1000}`;
/* 빈 판의 모서리는 크기를 따라 늘었다 준다 — 다 줄었을 때가 버튼(68×45, 모서리 8)과 같게 */
const radius = (w: number, h: number) => `${px((w * 8) / 68)} / ${px((h * 8) / 45)}`;

/** 겹마다 웹 애니메이션 키프레임 — 가운데 맞춤(-50%)과 세로 이동은 같은 translate 에 담는다(transform 에 두면 scale 에 같이 늘어난다) */
export function foldKeyframes(clip: UiClip): Record<keyof FoldTargets, Keyframe[]> {
  const layer = (id: string) => clip.layers.find((l) => l.id === id);
  const sample = (id: string) => {
    const l = layer(id);
    return l ? sampleLayer(l, clip.duration) : [];
  };
  const plate = sample('plate');
  return {
    model: sample('model').map(({ offset, values: v }) => ({
      offset,
      opacity: num(v.opacity ?? 1),
      translate: `0 ${px(v.y ?? 0)}`,
      scale: num(v.scale ?? 1),
    })),
    plate: plate.map(({ offset, values: v }) => ({
      offset,
      opacity: num(v.opacity ?? 1),
      width: px(v.w),
      height: px(v.h),
      borderRadius: radius(v.w, v.h),
      translate: `-50% ${px(v.y ?? 0)}`,
    })),
    clip: plate.map(({ offset, values: v }) => ({
      offset,
      width: px(v.w),
      height: px(v.h),
      borderRadius: radius(v.w, v.h),
      translate: `-50% ${px(v.y ?? 0)}`,
    })),
    plan: sample('plan').map(({ offset, values: v }) => ({
      offset,
      opacity: num(v.opacity ?? 1),
      translate: `-50% ${px(v.y ?? 0)}`,
      scale: `${num(v.sx ?? 1)} ${num(v.sy ?? 1)}`,
    })),
  };
}

/** 세 겹을 함께 움직인다. paused 면 세워 둔 채 돌려준다(에디터가 시점을 직접 놓는다) */
export function runFold(clip: UiClip, targets: FoldTargets, paused = false): Animation[] {
  const frames = foldKeyframes(clip);
  const out: Animation[] = [];
  for (const id of Object.keys(frames) as (keyof FoldTargets)[]) {
    const el = targets[id];
    if (!el || frames[id].length < 2) continue;
    const a = el.animate(frames[id], { duration: clip.duration, easing: 'linear', fill: 'both' });
    if (paused) a.pause();
    out.push(a);
  }
  return out;
}
