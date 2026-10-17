import { useState } from 'react';
import { AssetIcon } from '../atoms/AssetIcon';
import styles from './SpotMarker.module.css';
import { Pressable } from '../atoms/Pressable';

interface SpotMarkerProps {
  no: number | string;
  /** 부모 기준 백분율 (마커 중심) */
  x: number;
  y: number;
  /** 아래에 메모 말풍선을 붙일지 */
  memo?: boolean;
  onClick?: () => void;
}

/** 사진 위에서 "여기를 봐 달라"고 가리키는 마커 */
export function SpotMarker({ no, x, y, memo = false, onClick }: SpotMarkerProps) {
  /* 누를 때마다 톡 튀는 애니메이션을 처음부터 다시 — key 를 바꿔 새로 붙인다 */
  const [pop, setPop] = useState(0);
  const content = (
    <span key={pop} className={`${styles.body} ${pop ? styles.pop : ''}`}>
      <AssetIcon name="spot-glow" size={56} className={styles.glow} />
      <AssetIcon name="spot-ring" size={62} className={styles.ring} />
      <span className={styles.badge}>
        {/* 번호를 위에 얹어야 해서 AssetIcon 래퍼 없이 직접 깐다 */}
        <img src="/icons/spot-badge.svg" alt="" />
        <span>{no}</span>
      </span>
      {memo && <AssetIcon name="memo-bubble" width={37} height={24} className={styles.memo} />}
    </span>
  );

  const style = { left: `${x}%`, top: `${y}%` };

  if (onClick) {
    return (
      <Pressable
        feedback="icon"
        className={`${styles.marker} ${styles.clickable}`}
        style={style}
        onClick={(e) => {
          /* 부모(사진)의 "탭해서 새로 찍기" 핸들러로 새지 않게 막는다 */
          e.stopPropagation();
          setPop((k) => k + 1);
          onClick();
        }}
        aria-label={`표시 ${no}`}
      >
        {content}
      </Pressable>
    );
  }
  return (
    <span className={styles.marker} style={style}>
      {content}
    </span>
  );
}
