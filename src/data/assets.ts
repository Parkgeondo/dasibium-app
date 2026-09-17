import type { AssetKey, PhotoRef } from '../types/domain';

/**
 * 사진 키 → public/images 경로.
 * 실제 사진으로 바꿀 때는 public/images 안의 파일만 덮어쓰면 된다.
 */
export const imageOf: Record<AssetKey, string> = {
  room3d: '/images/room3d.png',
  wall: '/images/wall.jpg',
  cameraMock: '/images/camera-mock.jpg',
  bedroom: '/images/bedroom.jpg',
  w1: '/images/w1.jpg',
  w2: '/images/w2.jpg',
  w3: '/images/w3.jpg',
  w4: '/images/w4.jpg',
  w5: '/images/w5.jpg',
  l1: '/images/l1.jpg',
  l2: '/images/l2.jpg',
  l3: '/images/l3.jpg',
  d1: '/images/d1.jpg',
  d2: '/images/d2.jpg',
  d3: '/images/d3.jpg',
  d4: '/images/d4.jpg',
};

/** 도면 자리에 3D 대신 띄우는 로티 애니메이션 */
export const roomWalkAnimation = '/animations/room-walk.json';

/**
 * 사진 참조를 실제 src 로 푼다.
 * 목업 사진이면 public 경로, 직접 찍은 사진이면 dataURL 을 돌려준다.
 */
export function resolvePhoto(ref: PhotoRef, captured: Record<string, string> = {}): string {
  return imageOf[ref as AssetKey] ?? captured[ref] ?? imageOf.wall;
}
