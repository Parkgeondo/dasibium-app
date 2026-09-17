/** 12000 → "12,000원" */
export const formatWon = (n: number): string => `${n.toLocaleString('ko-KR')}원`;

/** 12000 → "12,000" */
export const formatNumber = (n: number): string => n.toLocaleString('ko-KR');

/** '빈스웰리스빌 2차 101동 101호' → '101동 101호' */
export const shortUnit = (unit: string): string => unit.split(' ').slice(-2).join(' ');

/** 목적격 조사 — 받침이 있으면 '을', 없으면 '를'. 한글이 아니면 '를'로 둔다. */
export const objectParticle = (word: string): '을' | '를' => {
  const last = word.trim().slice(-1).charCodeAt(0);
  if (Number.isNaN(last) || last < 0xac00 || last > 0xd7a3) return '를';
  return (last - 0xac00) % 28 === 0 ? '를' : '을';
};

/** '2026.06.21' → '2026년 6월 21일' */
export const longDate = (dot: string): string => {
  const [y, m, d] = dot.split('.');
  if (!y || !m || !d) return dot;
  return `${y}년 ${Number(m)}월 ${Number(d)}일`;
};
