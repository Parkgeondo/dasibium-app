/**
 * 목업 사진 목록 — public/images/photos 안의 `폴더/파일이름`(확장자 뺌)이 곧 키다.
 * in-N = 입주 때, out-N = 퇴거 때. 무엇을 찍은 사진인지는 public/images/README.md 의 표.
 *
 * 사진을 더하려면: 파일을 `폴더/in-N.jpg` 로 넣고 → 여기 한 줄 → mock.ts 에서 그 키를 쓴다.
 */
export const PHOTO_KEYS = [
  'room/overview',
  'room/overview-2',
  'room/overview-3',
  'wall/in-1',
  'wall/in-2',
  'wall/in-3',
  'wall/in-4',
  'wall/out-1',
  'wall/out-2',
  'wall/out-3',
  'wall/out-4',
  'floor/in-1',
  'floor/in-2',
  'floor/in-3',
  'floor/in-4',
  'light/in-1',
  'light/in-2',
  'light/in-3',
  'light/out-1',
  'light/out-2',
  'door/in-1',
  'door/in-2',
  'door/in-3',
  'door/in-4',
  'door/in-5',
  'door/in-6',
  'door/in-7',
  'door/in-8',
  'bath/in-1',
  'bath/in-2',
  'bath/in-3',
  'bath/in-4',
  'bath/in-5',
  'bath/in-6',
  'bath/in-7',
  'kitchen/in-1',
  'kitchen/in-2',
  'kitchen/in-3',
  'kitchen/in-4',
  'kitchen/in-5',
  'kitchen/in-6',
  'kitchen/in-7',
  'kitchen/in-8',
  'kitchen/in-9',
  'kitchen/in-10',
  'kitchen/in-11',
  'kitchen/in-12',
  'kitchen/in-13',
  'window/in-1',
  'window/in-2',
  'window/in-3',
  'window/in-4',
  'window/in-5',
  'aircon/in-1',
  'aircon/in-2',
  'aircon/in-3',
  'aircon/in-4',
  'wardrobe/in-1',
  'wardrobe/in-2',
  'wardrobe/in-3',
  'wardrobe/in-4',
  /* 동영상 포스터 — 진짜 영상이 생기면 같은 키로 썸네일을 넣는다 */
  'wall/vid-1',
  'light/vid-1',
  'door/vid-1',
  'door/vid-2',
] as const;

export type PhotoKey = (typeof PHOTO_KEYS)[number];

/**
 * 아직 제 사진이 없는 자리 → 빌려 쓰는 파일 (복사본을 두지 않는다).
 * 사진이 생기면 제 이름(`wall/out-3.jpg`)으로 넣고 여기서 그 줄을 지우면 된다.
 */
export const BORROWS: Partial<Record<PhotoKey, PhotoKey>> = {
  /* 최노은 벽지 — in-1(깨끗한 벽) · out-1(흡연 변색) · out-2(못 구멍) · out-3(이음매 변색·얼룩)은 같은 구도의 실제 사진 */
  'wall/in-2': 'wall/in-1', // 핀2 입주 사진 — 못 구멍이 나기 전의 같은 벽
  'wall/out-4': 'wall/in-1', // 퇴거 때 이상 없는 벽
  /* 박민식 벽지 — 최노은와 겹치지 않게 방 전경 사진의 벽을 쓴다. 벽 사진이 생기면 교체 */
  'wall/in-3': 'room/overview-2',
  'wall/in-4': 'room/overview-3',
  /* 동영상 포스터 자리 — 영상이 없어 같은 항목 사진을 빌린다 */
  'wall/vid-1': 'wall/out-2',
  'light/vid-1': 'light/in-3',
  'door/vid-1': 'door/in-3',
  'door/vid-2': 'door/in-4',
  /* 최노은 바닥·화장실·주방 — 이 셋은 제 사진이 아직 없다.
     박민식(화장실·주방 A)·정하늘(바닥) 사진을 빌려 같은 구도로 채워 둔다.
     101호를 따로 찍으면 `floor/in-3.jpg` 처럼 제 이름으로 넣고 여기 줄을 지운다. */
  'floor/in-3': 'floor/in-1', // 밝은 오크 장판 — 거실 바닥 전체
  'floor/in-4': 'floor/in-2', // 흰 나뭇결 장판 — 현관 쪽
  'bath/in-5': 'bath/in-1', // 욕실 전체
  'bath/in-6': 'bath/in-2', // 양변기
  'bath/in-7': 'bath/in-3', // 세면대·배관
  'kitchen/in-10': 'kitchen/in-1', // 주방 전체 정면
  'kitchen/in-11': 'kitchen/in-2', // 주방 전체 비스듬히
  'kitchen/in-12': 'kitchen/in-3', // 싱크볼·수전
  'kitchen/in-13': 'kitchen/in-4', // 렌지후드
};
