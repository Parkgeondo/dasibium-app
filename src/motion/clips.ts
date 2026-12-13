import { normalizeClip, type CamClip } from './clip';
import { normalizeUiClip, type UiClip } from './uiClip';

/**
 * 모션 클립 등록부 — `clips/*.json` 을 읽어 이름으로 꺼내 쓴다.
 * 카메라 클립(3D 도면의 카메라)과 화면 요소 클립(겹마다 크기·자리·투명도) 두 가지가 있다.
 * 모션 에디터가 그 파일을 고쳐 저장하고, 고치는 중에는 `set…Override` 로 저장 전 값을 바로 비춰 본다.
 */
export type ClipId = 'room-intro' | 'room-focus' | 'room-topdown';
export type UiClipId = 'loc-fold' | 'loc-unfold';

export const CLIP_IDS: ClipId[] = ['room-intro', 'room-focus', 'room-topdown'];
export const UI_CLIP_IDS: UiClipId[] = ['loc-fold', 'loc-unfold'];

const files = import.meta.glob('./clips/*.json', { eager: true, import: 'default' }) as Record<string, CamClip | UiClip>;

const saved = new Map<string, CamClip>();
const savedUi = new Map<string, UiClip>();
for (const raw of Object.values(files)) {
  if ('layers' in raw) savedUi.set(raw.id, normalizeUiClip(raw));
  else saved.set(raw.id, normalizeClip(raw));
}

const overrides = new Map<string, CamClip>();
const overridesUi = new Map<string, UiClip>();

/** 지금 쓸 카메라 클립 — 에디터가 고치는 중이면 그 값, 아니면 파일에 저장된 값 */
export function getClip(id: ClipId): CamClip {
  const clip = overrides.get(id) ?? saved.get(id);
  if (!clip) throw new Error(`카메라 클립이 없어요: ${id}`);
  return clip;
}

/** 파일에 저장된 값 (에디터의 "저장본으로 되돌리기") */
export const savedClip = (id: ClipId): CamClip => saved.get(id)!;

/** 저장 전 값을 앱에 바로 비춘다. null 이면 걷는다 */
export function setClipOverride(id: ClipId, clip: CamClip | null) {
  if (clip) overrides.set(id, normalizeClip(clip));
  else overrides.delete(id);
}

/** 에디터가 파일에 저장한 뒤 — 새로고침 없이 저장본도 맞춰 둔다 */
export function markSaved(id: ClipId, clip: CamClip) {
  saved.set(id, normalizeClip(clip));
}

/* ── 화면 요소 클립 ── */

export function getUiClip(id: UiClipId): UiClip {
  const clip = overridesUi.get(id) ?? savedUi.get(id);
  if (!clip) throw new Error(`화면 요소 클립이 없어요: ${id}`);
  return clip;
}

export const savedUiClip = (id: UiClipId): UiClip => savedUi.get(id)!;

export function setUiClipOverride(id: UiClipId, clip: UiClip | null) {
  if (clip) overridesUi.set(id, normalizeUiClip(clip));
  else overridesUi.delete(id);
}

export function markUiSaved(id: UiClipId, clip: UiClip) {
  savedUi.set(id, normalizeUiClip(clip));
}
