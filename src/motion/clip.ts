/**
 * 카메라 클립 — 3D 도면의 카메라 움직임을 키프레임으로 적은 것.
 * 값은 `motion/clips/*.json` 에 있고, 모션 에디터(/dev/motion-editor)가 그 파일을 고친다.
 *
 * 키프레임은 절대 좌표가 아니라 "출발 자세 → 도착 자세"를 기준으로 한 상대값이다 —
 * 방마다 크기·모양이 달라서 좌표를 그대로 적으면 다른 집에서 카메라가 빗나간다.
 *   k     출발(0)에서 도착(1)까지 얼마나 갔는지
 *   yaw   그 자리에서 옆으로 돌아간 각도(°, 위에서 볼 때 반시계가 +)
 *   pitch 더 위에서 내려다보는 각도(°, +면 위로)
 *   dist  바라보는 점까지 거리의 배수(1 = 그대로, 1.2 = 20% 물러남)
 */

/** CSS cubic-bezier 와 같은 네 숫자 [x1, y1, x2, y2] */
export type Bezier = [number, number, number, number];

export interface CamKey {
  /** 클립 안에서의 시점 0~1 */
  t: number;
  k: number;
  yaw: number;
  pitch: number;
  dist: number;
  /** 이 키프레임에서 다음 키프레임까지의 속도 곡선 (없으면 일정한 속도) */
  ease?: Bezier;
}

export interface CamClip {
  id: string;
  label: string;
  /** 길이(ms) */
  duration: number;
  /** 키프레임 사이를 잇는 방법 — linear 는 곧게, smooth 는 키프레임을 지나는 매끈한 곡선으로 */
  path: 'linear' | 'smooth';
  keys: CamKey[];
}

export interface CamValue {
  k: number;
  yaw: number;
  pitch: number;
  dist: number;
}

export const CHANNELS = ['k', 'yaw', 'pitch', 'dist'] as const;
export type Channel = (typeof CHANNELS)[number];

export const LINEAR: Bezier = [0, 0, 1, 1];

/** 베지어 속도 곡선 — 시간 x(0~1)에 대한 진행 y. 끝에서 살짝 넘치는 곡선(y > 1)도 그대로 돌려준다 */
export function bezierAt(b: Bezier | undefined, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (!b) return x;
  const [x1, y1, x2, y2] = b;
  if (x1 === y1 && x2 === y2) return x;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sx = (s: number) => ((ax * s + bx) * s + cx) * s;
  /* x(s) = x 인 s 를 찾는다 — 뉴턴법 몇 번, 기울기가 납작하면 이분법으로 */
  let s = x;
  for (let i = 0; i < 8; i++) {
    const err = sx(s) - x;
    if (Math.abs(err) < 1e-6) break;
    const d = (3 * ax * s + 2 * bx) * s + cx;
    if (Math.abs(d) < 1e-6) break;
    s -= err / d;
  }
  if (s < 0 || s > 1 || Math.abs(sx(s) - x) > 1e-4) {
    let lo = 0;
    let hi = 1;
    s = x;
    for (let i = 0; i < 32; i++) {
      const v = sx(s);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
  }
  return ((ay * s + by) * s + cy) * s;
}

/** 네 점을 지나는 Catmull-Rom 곡선의 p1~p2 구간 */
const catmull = (p0: number, p1: number, p2: number, p3: number, u: number) => {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3);
};

/** 시점 t(0~1)의 값 */
export function evalClip(clip: CamClip, t: number): CamValue {
  const keys = clip.keys;
  const n = keys.length;
  if (n === 0) return { k: 1, yaw: 0, pitch: 0, dist: 1 };
  const T = Math.min(1, Math.max(0, t));
  if (n === 1 || T <= keys[0].t) return pick(keys[0]);
  if (T >= keys[n - 1].t) return pick(keys[n - 1]);
  let i = 0;
  while (i < n - 2 && T >= keys[i + 1].t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const span = b.t - a.t;
  const u = span <= 0 ? 1 : bezierAt(a.ease, (T - a.t) / span);
  const out = {} as CamValue;
  for (const ch of CHANNELS) {
    if (clip.path === 'smooth' && n > 2) {
      /* 양 끝 밖은 곧게 이어진 것으로 본다 — 키프레임이 둘뿐인 구간처럼 끝에서 휘지 않는다 */
      const p0 = i > 0 ? keys[i - 1][ch] : 2 * a[ch] - b[ch];
      const p3 = i + 2 < n ? keys[i + 2][ch] : 2 * b[ch] - a[ch];
      out[ch] = catmull(p0, a[ch], b[ch], p3, u);
    } else {
      out[ch] = a[ch] + (b[ch] - a[ch]) * u;
    }
  }
  return out;
}

const pick = (key: CamKey): CamValue => ({ k: key.k, yaw: key.yaw, pitch: key.pitch, dist: key.dist });

/** 파일에서 읽은 것을 쓸 수 있는 모양으로 — 시간 순으로 세우고 빠진 값을 채운다 */
export function normalizeClip(raw: CamClip): CamClip {
  const keys = [...raw.keys]
    .map((key) => ({
      ...key,
      t: Math.min(1, Math.max(0, key.t)),
      k: key.k ?? 0,
      yaw: key.yaw ?? 0,
      pitch: key.pitch ?? 0,
      dist: key.dist ?? 1,
    }))
    .sort((p, q) => p.t - q.t);
  return { ...raw, duration: Math.max(50, raw.duration), path: raw.path === 'smooth' ? 'smooth' : 'linear', keys };
}
