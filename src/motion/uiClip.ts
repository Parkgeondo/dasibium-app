import { bezierAt, type Bezier } from './clip';

/**
 * 화면 요소 클립 — 여러 겹(layer)이 저마다의 값(track)을 시간에 따라 바꾸는 움직임.
 * 사진 위치 모형의 접기·펼치기처럼 겹마다 크기·자리·투명도가 따로 움직이는 것을 적는다.
 * 값은 `motion/clips/*.json` 에 있고, 모션 에디터(/dev/motion-editor)가 그 파일을 고친다.
 */
export interface UiKey {
  /** 클립 안에서의 시점 0~1 */
  t: number;
  v: number;
  /** 이 키프레임에서 다음 키프레임까지의 속도 곡선 (없으면 일정한 속도) */
  ease?: Bezier;
}

export interface UiTrack {
  prop: string;
  label: string;
  unit: string;
  keys: UiKey[];
}

export interface UiLayer {
  id: string;
  label: string;
  tracks: UiTrack[];
}

export interface UiClip {
  id: string;
  label: string;
  /** 길이(ms) */
  duration: number;
  layers: UiLayer[];
}

/** 트랙의 시점 t(0~1) 값 — 첫 키프레임 앞·끝 키프레임 뒤는 그 값 그대로 */
export function evalTrack(keys: UiKey[], t: number): number {
  const n = keys.length;
  if (n === 0) return 0;
  if (t <= keys[0].t) return keys[0].v;
  if (t >= keys[n - 1].t) return keys[n - 1].v;
  let i = 0;
  while (i < n - 2 && t >= keys[i + 1].t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const span = b.t - a.t;
  const u = span <= 0 ? 1 : bezierAt(a.ease, (t - a.t) / span);
  return a.v + (b.v - a.v) * u;
}

/** 한 겹의 시점 t 값들 — { opacity: 1, y: 0, … } */
export function evalLayer(layer: UiLayer, t: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const tr of layer.tracks) out[tr.prop] = evalTrack(tr.keys, t);
  return out;
}

/**
 * 한 겹을 촘촘히 뽑은 값 — 웹 애니메이션 키프레임으로 옮길 때 쓴다.
 * 고르게 나눈 시점에 그 겹의 키프레임 시점을 모두 더해, 꺾이는 자리가 뭉개지지 않게 한다.
 */
export function sampleLayer(layer: UiLayer, duration: number): { offset: number; values: Record<string, number> }[] {
  const steps = Math.min(120, Math.max(40, Math.round(duration / 8)));
  const at = new Set<number>();
  for (let i = 0; i <= steps; i++) at.add(Math.round((i / steps) * 1e4) / 1e4);
  for (const tr of layer.tracks) for (const key of tr.keys) at.add(Math.round(Math.min(1, Math.max(0, key.t)) * 1e4) / 1e4);
  return [...at].sort((p, q) => p - q).map((offset) => ({ offset, values: evalLayer(layer, offset) }));
}

/** 파일에서 읽은 것을 쓸 수 있는 모양으로 — 트랙마다 시간 순으로 세운다 */
export function normalizeUiClip(raw: UiClip): UiClip {
  return {
    ...raw,
    duration: Math.max(50, raw.duration),
    layers: raw.layers.map((l) => ({
      ...l,
      tracks: l.tracks.map((tr) => ({
        ...tr,
        keys: [...tr.keys].map((key) => ({ ...key, t: Math.min(1, Math.max(0, key.t)) })).sort((p, q) => p.t - q.t),
      })),
    })),
  };
}

/** 거꾸로 돌린 클립 — 접기를 펼치기로(또는 반대로) 옮길 때. 속도 곡선도 구간마다 뒤집는다 */
export function reverseUiClip(src: UiClip, into: Pick<UiClip, 'id' | 'label'>): UiClip {
  return {
    ...src,
    ...into,
    layers: src.layers.map((l) => ({
      ...l,
      tracks: l.tracks.map((tr) => {
        const keys = [...tr.keys].reverse().map((key, i, arr): UiKey => {
          /* 뒤집힌 뒤 이 키프레임에서 시작하는 구간은, 원래는 다음 키프레임(arr[i + 1])에서 시작하던 구간이다 */
          const e = arr[i + 1]?.ease;
          const out: UiKey = { t: Math.round((1 - key.t) * 1e4) / 1e4, v: key.v };
          if (e) out.ease = [1 - e[2], 1 - e[3], 1 - e[0], 1 - e[1]];
          return out;
        });
        return { ...tr, keys };
      }),
    })),
  };
}

/**
 * 키프레임 줄이기 — 곧게 이어도 tol 넘게 어긋나지 않는 키프레임을 뺀다 (Ramer–Douglas–Peucker).
 * 속도 곡선이 걸린 구간의 양 끝은 건드리지 않는다.
 */
export function thinKeys(keys: UiKey[], tol: number): UiKey[] {
  if (keys.length <= 2) return keys;
  const keep = new Array<boolean>(keys.length).fill(false);
  keep[0] = keep[keys.length - 1] = true;
  keys.forEach((key, i) => {
    if (key.ease) keep[i] = keep[Math.min(keys.length - 1, i + 1)] = true;
  });
  const walk = (a: number, b: number) => {
    let worst = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const span = keys[b].t - keys[a].t;
      const lin = span <= 0 ? keys[a].v : keys[a].v + ((keys[b].v - keys[a].v) * (keys[i].t - keys[a].t)) / span;
      const err = Math.abs(lin - keys[i].v);
      if (err > worst) {
        worst = err;
        at = i;
      }
    }
    if (at >= 0 && worst > tol) {
      keep[at] = true;
      walk(a, at);
      walk(at, b);
    }
  };
  const fixed = keep.map((k, i) => (k ? i : -1)).filter((i) => i >= 0);
  for (let i = 0; i < fixed.length - 1; i++) walk(fixed[i], fixed[i + 1]);
  return keys.filter((_, i) => keep[i]);
}
