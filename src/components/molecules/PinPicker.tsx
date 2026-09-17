import { useDragScroll } from '../../hooks/useDragScroll';
import { usePhotoSrc } from '../../hooks/usePhotos';
import type { PhotoRef } from '../../types/domain';
import styles from './PinPicker.module.css';

/** 고를 수 있는 자리 하나 — 그 자리에서 찍어 둔 사진을 썸네일로 쓴다 */
export interface PinCandidate {
  no: number;
  photo: PhotoRef;
}

interface PinPickerProps {
  pins: PinCandidate[];
  value: number | null;
  onChange: (no: number) => void;
  /** "새로 표시하기" 칸을 눌렀을 때 */
  onNew?: () => void;
  /** 기존 핀이 아닌 새 자리를 고른 상태 — "새로 표시하기" 칸이 켜진다 */
  newOn?: boolean;
}

/**
 * 어느 자리(핀)에 대한 이야기인지 고르는 가로 스트립.
 * Figma `1689:3748` · `2042:3517` — 첫 칸은 새 자리를 직접 찍는 자리다.
 * 썸네일을 누르면 그 핀이 선택된다 (도면에서도 그 핀만 남고 나머지는 흐려진다).
 */
export function PinPicker({ pins, value, onChange, onNew, newOn }: PinPickerProps) {
  const photoSrc = usePhotoSrc();
  /* 후보가 화면보다 많아서 가로로 넘친다 — 터치 스와이프 + 마우스 드래그 둘 다 열어 둔다 */
  const scroll = useDragScroll<HTMLDivElement>();

  return (
    <div className={styles.list} ref={scroll.ref} {...scroll.dragProps}>
      {onNew && (
        <button type="button" className={styles.candidate} onClick={onNew}>
          <span className={`${styles.newThumb} ${newOn ? styles.on : ''}`} />
          <span className={`${styles.label} ${newOn ? styles.labelOn : ''}`}>새로 표시하기</span>
        </button>
      )}

      {pins.map((p) => {
        const on = value === p.no;
        return (
          <button
            key={p.no}
            type="button"
            className={styles.candidate}
            onClick={() => onChange(p.no)}
          >
            <span className={`${styles.thumbWrap} ${on ? styles.on : ''}`}>
              <img src={photoSrc(p.photo)} alt="" loading="lazy" />
              <span className={styles.pinBadge}>
                <span>{p.no}</span>
              </span>
            </span>
            <span className={`${styles.label} ${on ? styles.labelOn : ''}`}>핀 {p.no}</span>
          </button>
        );
      })}
    </div>
  );
}
