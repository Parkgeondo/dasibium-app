/**
 * capturedPhotos 의 키 규칙.
 * 촬영 화면과 그 사진을 받아 쓰는 화면이 같은 문자열을 만들어야 해서 한곳에 모아 둔다.
 */

/** 퇴거 판정에서 방금 찍은 퇴실 사진 — 판정 시트가 끝나면 핀이 이 키를 물고 간다 */
export const exitShotKey = (itemId: string) => `exit:${itemId}:shot`;

/** 임차인이 이의를 걸려고 방금 찍은 사진 */
export const objectionShotKey = (itemId: string) => `objection:${itemId}:shot`;

/**
 * 임차인이 "항목 추가 요청" 을 하려고 찍은 사진.
 * 아직 붙일 항목이 없어서 접두사로 모아 두고, 요청을 보낼 때 함께 비운다.
 */
export const REQUEST_SHOT_PREFIX = 'request:new:shot';
export const newRequestShotKey = () => `${REQUEST_SHOT_PREFIX}-${Date.now()}`;
export const requestShotKeys = (captured: Record<string, string>) =>
  Object.keys(captured).filter((k) => k.startsWith(REQUEST_SHOT_PREFIX)).sort();

/** 주소만으로 어느 흐름인지 — 퇴거 파손 · 임차인 이의 · 임차인 항목 추가 요청 */
export function flowOf(pathname: string): 'exit' | 'objection' | 'request' | null {
  if (pathname.startsWith('/landlord/exit/')) return 'exit';
  if (pathname.startsWith('/tenant/items/new/')) return 'request';
  if (pathname.startsWith('/tenant/items/')) return 'objection';
  return null;
}
