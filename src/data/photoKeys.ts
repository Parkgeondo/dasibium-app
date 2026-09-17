/**
 * capturedPhotos 의 키 규칙.
 * 촬영 화면과 그 사진을 받아 쓰는 화면이 같은 문자열을 만들어야 해서 한곳에 모아 둔다.
 */

/** 퇴거 판정에서 방금 찍은 퇴실 사진 — 판정 시트가 끝나면 핀이 이 키를 물고 간다 */
export const exitShotKey = (itemId: string) => `exit:${itemId}:shot`;

/** 임차인이 이의를 걸려고 방금 찍은 사진 */
export const objectionShotKey = (itemId: string) => `objection:${itemId}:shot`;
