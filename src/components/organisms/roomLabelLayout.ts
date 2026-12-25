/** 투영된 이름표의 중심 좌표와 크기(px) */
export interface LabelBox {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 카드 안에서 이름표가 머물 수 있는 세로 범위(px) */
export interface LabelBounds {
  minY: number;
  maxY: number;
}

/** 겹침을 풀 때 이름표 사이에 확보할 세로 틈(px) */
const LABEL_GAP = 2;
/** 연쇄 겹침과 경계 반발이 수렴할 때까지 반복할 최대 횟수 */
const MAX_ROUNDS = 200;
/** 부동소수점 오차로 불필요하게 밀리지 않도록 두는 허용 오차(px) */
const EPS = 0.01;

/**
 * 투영 뒤 겹치는 방 이름표들만 세로로 벌려 `key`별 세로 이동량 `dy`(px)를 돌려준다.
 *
 * - **순서를 원래 높이(`y`) → 배열 순서(`i`)로 한 번만 정하는 이유**:
 *   매 라운드 다시 정렬하거나 가로로 먼 이름표를 기준으로 순서를 바꾸면 위아래 순서가 뒤집히고
 *   프레임마다 흔들릴 수 있으므로, 초기 투영 높이와 배열 순서로 위→아래 순서를 한 번 고정한다.
 * - **움직인 이름표에만 틈(`gap`)을 요구하는 이유**:
 *   원래 겹치지 않는 이름표 쌍에는 맞닿는 거리(`touch`)만 검사해 1px도 건드리지 않으므로
 *   단층 집처럼 안 겹치는 배치의 자리가 전혀 바뀌지 않는다. 한 번이라도 밀린 이름표가
 *   포함된 쌍에만 `touch + gap`을 요구해 겹침을 푼 뒤 읽기 좋은 여백을 남긴다.
 * - **반씩 밀기를 되풀이하는 이유**:
 *   겹치는 두 이름표를 위·아래로 `push`만큼 반씩 나누어 밀고 경계(`bounds.minY`/`bounds.maxY`)
 *   안에 가두는 과정을 변화가 없을 때까지 되풀이하면, 한쪽이 위·아래 경계에 막혀도
 *   남은 겹침이 다음 라운드에서 반대쪽으로 자연스럽게 밀려나며 연쇄 겹침까지 안정적으로 풀린다.
 */
export function resolveLabelOverlap(
  boxes: readonly LabelBox[],
  bounds: LabelBounds,
  gap = LABEL_GAP,
): Record<string, number> {
  const order = boxes.map((b, i) => ({ b, i })).sort((p, q) => p.b.y - q.b.y || p.i - q.i).map((p) => p.b);
  const y = order.map((b) => b.y);
  const moved = order.map(() => false);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let changed = false;
    for (let up = 0; up < order.length; up++) {
      for (let down = up + 1; down < order.length; down++) {
        const a = order[up];
        const b = order[down];
        if (Math.abs(a.x - b.x) >= (a.w + b.w) / 2) continue;
        const touch = (a.h + b.h) / 2;
        const need = moved[up] || moved[down] ? touch + gap : touch;
        const now = y[down] - y[up];
        if (now >= need - EPS) continue;
        const push = (touch + gap - now) / 2;
        const top = Math.max(bounds.minY + a.h / 2, y[up] - push);
        const bottom = Math.min(bounds.maxY - b.h / 2, y[down] + push);
        if (top !== y[up] || bottom !== y[down]) changed = true;
        y[up] = top;
        y[down] = bottom;
        moved[up] = moved[down] = true;
      }
    }
    if (!changed) break;
  }
  return Object.fromEntries(order.map((b, i) => [b.key, moved[i] ? y[i] - b.y : 0] as const));
}
