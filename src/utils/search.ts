/*
 * 목록 검색용 글자 맞추기.
 * - 띄어쓰기·대소문자는 무시한다 ("101 호" 로 쳐도 "101호" 가 나온다)
 * - 초성만 친 검색어는 초성끼리 견준다 ("ㅂㅁㅅ" → 박민식, "ㄴㅎ" → 논현 오피스텔)
 */

const CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;
/** 종성 28 × 중성 21 — 한 초성이 차지하는 음절 수 */
const PER_CHOSEONG = 588;

const normalize = (s: string) => s.replace(/\s+/g, '').toLowerCase();

const toChoseong = (s: string) =>
  Array.from(s, (ch) => {
    const code = ch.charCodeAt(0);
    return code >= HANGUL_START && code <= HANGUL_END
      ? CHOSEONG[Math.floor((code - HANGUL_START) / PER_CHOSEONG)]
      : ch;
  }).join('');

const isChoseongOnly = (s: string) => Array.from(s).every((ch) => CHOSEONG.includes(ch));

/** 검색어가 fields 중 하나에라도 걸리면 true. 검색어가 비어 있으면 전부 걸린 것으로 본다 */
export function matchesQuery(query: string, ...fields: string[]): boolean {
  const q = normalize(query);
  if (!q) return true;
  const byChoseong = isChoseongOnly(q);
  return fields.some((f) => {
    const target = normalize(f);
    return byChoseong ? toChoseong(target).includes(q) : target.includes(q);
  });
}
