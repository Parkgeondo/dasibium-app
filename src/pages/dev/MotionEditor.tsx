import { useState } from 'react';
import { CLIP_IDS, getClip, getUiClip, savedClip, savedUiClip, UI_CLIP_IDS, type ClipId, type UiClipId } from '../../motion/clips';
import CameraEditor from './CameraEditor';
import styles from './MotionEditor.module.css';
import UiEditor from './UiEditor';

type Tab = { kind: 'cam'; id: ClipId } | { kind: 'ui'; id: UiClipId };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * 모션 에디터 (개발용, /dev/motion-editor) — 앱의 움직임을 키프레임으로 고친다.
 * 앞 세 탭은 3D 도면의 카메라, 뒤 두 탭은 사진 위 위치 모형의 접기 · 펼치기.
 * 「저장」하면 src/motion/clips/<id>.json 이 바뀌고, 앱이 그 파일대로 움직인다.
 * 다른 종류의 탭으로 넘어가도 저장 안 한 값은 남는다(클립 등록부에 걸어 둔다).
 */
export default function MotionEditor() {
  const [tab, setTab] = useState<Tab>({ kind: 'cam', id: 'room-intro' });

  if (tab.kind === 'cam') {
    return (
      <CameraEditor
        key="cam"
        initial={tab.id}
        otherTabs={UI_CLIP_IDS.map((id) => (
          <button key={id} type="button" role="tab" aria-selected={false} onClick={() => setTab({ kind: 'ui', id })}>
            {getUiClip(id).label}
            {!same(getUiClip(id), savedUiClip(id)) && <i className={styles.dirtyDot} aria-label="저장 안 됨" />}
          </button>
        ))}
      />
    );
  }
  return (
    <UiEditor
      key="ui"
      initial={tab.id}
      otherTabs={CLIP_IDS.map((id) => (
        <button key={id} type="button" role="tab" aria-selected={false} onClick={() => setTab({ kind: 'cam', id })}>
          {getClip(id).label}
          {!same(getClip(id), savedClip(id)) && <i className={styles.dirtyDot} aria-label="저장 안 됨" />}
        </button>
      ))}
    />
  );
}
