import { useDragScroll } from '../../hooks/useDragScroll';
import { usePhotoSrc } from '../../hooks/usePhotos';
import type { PhotoRef } from '../../types/domain';
import styles from './PinPicker.module.css';
import { Pressable } from '../atoms/Pressable';

/** 고를 수 있는 자리 하나 — 그 자리에서 찍어 둔 사진을 썸네일로 쓴다 */
export interface PinCandidate {
  no: number;
  photo: PhotoRef;
  /** 그 자리의 방 — 썸네일만으로는 어느 방인지 몰라서 "핀 2 · 침실"로 같이 적는다 */
  room?: string;
}

interface PinPickerProps {
  pins: PinCandidate[];
  value: number | null;
  onChange: (no: number) => void;
  /** "새로 표시하기" 칸을 눌렀을 때 */
  onNew?: () => void;
  /** 기존 핀이 아닌 새 자리를 고른 상태 — "새로 표시하기" 칸이 켜진다 */
  newOn?: boolean;
  /**
   * 지금 찍은 사진. 주면 고른 핀 썸네일(= 입주 때 임대인이 찍은 사진) 위에 작게 얹고
   * 화살표로 이어서 "그때 이 자리가 지금 이렇게 됐다"를 보여 준다 — Figma `2042:3645`
   */
  afterSrc?: string;
}

/**
 * 어느 자리(핀)에 대한 이야기인지 고르는 가로 스트립.
 * Figma `1689:3748` · `2042:3517` — 첫 칸은 새 자리를 직접 찍는 자리다.
 * 썸네일을 누르면 그 핀이 선택된다 (도면에서도 그 핀만 남고 나머지는 흐려진다).
 */
export function PinPicker({ pins, value, onChange, onNew, newOn, afterSrc }: PinPickerProps) {
  const photoSrc = usePhotoSrc();
  /* 후보가 화면보다 많아서 가로로 넘친다 — 터치 스와이프 + 마우스 드래그 둘 다 열어 둔다 */
  const scroll = useDragScroll<HTMLDivElement>();

  return (
    <div className={styles.list} ref={scroll.ref} {...scroll.dragProps}>
      {onNew && (
        <Pressable feedback="card" className={styles.candidate} onClick={onNew}>
          <span className={`${styles.newThumb} ${newOn ? styles.on : ''}`} />
          <span className={`${styles.label} ${newOn ? styles.labelOn : ''}`}>새로 표시하기</span>
        </Pressable>
      )}

      {pins.map((p) => {
        const on = value === p.no;
        return (
          <Pressable
            feedback="card"
            key={p.no}
            className={styles.candidate}
            onClick={() => onChange(p.no)}
          >
            <span className={`${styles.thumbWrap} ${on ? styles.on : ''}`}>
              <img src={photoSrc(p.photo)} alt="" loading="lazy" />
              <span className={styles.pinBadge}>
                {/* 핀 모양은 진짜 요소로 — 화면 캡처가 ::before 배경 SVG 를 빼먹는다 (RoomPinBar 와 같은 이유) */}
                <span className={styles.pinShape} aria-hidden />
                <span className={styles.pinNo}>{p.no}</span>
              </span>
              {/* 모든 후보에 깔아 두고 고른 것만 보인다 — 늘 그려 둬야 나타날 때도 사라질 때도 이어서 움직인다 */}
              {afterSrc && (
                <span className={styles.compare} aria-hidden={!on}>
                  {/* 핀 번호 바로 아래에서 내려와 지금 사진 왼쪽 가장자리에 닿는 화살표.
                      색은 currentColor(역할 색), 좌표는 썸네일 안쪽(91×91) 기준.
                      꼬리는 핀 물방울 끝(x 16.5 · y 32 — 배지 left 6 + 폭 21 의 가운데, 에셋 끝 y20 × 1.3 + top 6) 바로 아래에서 시작한다.
                      예전엔 x 14 라 핀 가운데에서 왼쪽으로 비껴 나와 보였다(2026-10-17) */}
                  <svg className={styles.arrow} viewBox="0 0 91 91" width="91" height="91">
                    <path className={styles.arrowLine} pathLength={1} d="M16.5 35 V51 Q16.5 59.5 25 59.5 H31" />
                    <path className={styles.arrowHead} d="M26.5 55 L31 59.5 L26.5 64" />
                  </svg>
                  <img className={styles.after} src={afterSrc} alt={on ? '지금 찍은 사진' : ''} />
                </span>
              )}
            </span>
            <span className={`${styles.label} ${on ? styles.labelOn : ''}`}>
              핀 {p.no}
              {p.room && ` · ${p.room}`}
            </span>
          </Pressable>
        );
      })}
    </div>
  );
}
