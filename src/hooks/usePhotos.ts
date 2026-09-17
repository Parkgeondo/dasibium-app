import { useCallback } from 'react';
import { resolvePhoto } from '../data/assets';
import { useAppStore } from '../store/appStore';
import type { PhotoRef } from '../types/domain';

/**
 * 사진 참조 → src.
 * 목업 사진과 참가자가 직접 찍은 사진을 같은 방식으로 다룰 수 있게 해 준다.
 */
export function usePhotoSrc() {
  const captured = useAppStore((s) => s.capturedPhotos);
  return useCallback((ref: PhotoRef) => resolvePhoto(ref, captured), [captured]);
}
