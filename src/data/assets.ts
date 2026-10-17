import type { AssetKey, PhotoRef } from '../types/domain';
import { BORROWS, PHOTO_KEYS, type PhotoKey } from './photoCatalog';

/**
 * 사진 키 → public/images 경로.
 * 목업 사진은 `photos/<키>.jpg` — 실제 사진으로 바꿀 때는 같은 이름으로 덮어쓰면 된다.
 * 키 목록과 "빌려 쓰는 자리"는 data/photoCatalog.ts.
 */
export const imageOf: Record<AssetKey, string> = {
  room3d: '/images/ui/room3d.png',
  cameraMock: '/images/ui/camera-mock.jpg',
  /* "도면 사진을 찍어서 구조 만들기" 에서 렌즈에 뜨는 종이 도면 */
  floorPlanShot: '/images/ui/floor-plan-shot.jpg',
  ...(Object.fromEntries(
    PHOTO_KEYS.map((k) => [k, `/images/photos/${BORROWS[k] ?? k}.jpg`]),
  ) as Record<PhotoKey, string>),
};

/** 사진이 없거나 못 찾았을 때, 막 찍은 사진 자리에 대신 띄우는 방 전경 */
export const FALLBACK_PHOTO = imageOf['room/overview'];

/**
 * 폴더 정리(2026-09-19) 전의 사진 키. 브라우저에 저장된 기록에 남아 있을 수 있어
 * 새 키로 이어 준다 (퇴거 핀의 afterPhoto 기본값이 'wall' 이었다).
 */
const LEGACY_KEYS: Record<string, AssetKey> = {
  wall: 'room/overview',
  bedroom: 'floor/in-1',
  w1: 'wall/in-1',
  w2: 'wall/out-1',
  w3: 'wall/out-2',
  w4: 'wall/in-2',
  w5: 'wall/out-4',
  l1: 'light/in-1',
  l2: 'light/in-2',
  l3: 'light/in-3',
  d1: 'door/in-1',
  d2: 'door/in-2',
  d3: 'door/in-3',
  d4: 'door/in-4',
};

/** 도면 자리에 3D 대신 띄우는 로티 애니메이션 (AE `점 필드 웨이브` 내보내기) */
/* 3D 도면을 불러오는 동안 — 흰 점들이 퍼지는 링 (디자이너 제공 data4.json) */
export const roomLoadingAnimation = '/animations/room-loading-dots.json';

/**
 * 사진 참조를 실제 src 로 푼다.
 * 목업 사진이면 public 경로, 직접 찍은 사진이면 dataURL 을 돌려준다.
 */
export function resolvePhoto(ref: PhotoRef, captured: Record<string, string> = {}): string {
  const key = (LEGACY_KEYS[ref] ?? ref) as AssetKey;
  return imageOf[key] ?? captured[ref] ?? FALLBACK_PHOTO;
}
