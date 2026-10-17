import type { PhotoMark } from '../../store/appStore';
import styles from './MarkList.module.css';

/**
 * 사유 시트의 "사진에 강조한 부분" — 촬영 때 남긴 표시(번호 + 메모)를 목록으로 보여준다.
 * 사유를 따로 적는 대신 이 목록이 판단·이의의 근거가 된다.
 * 표시가 없는 옛 기록은 `fallback`(그때 적어 둔 사유 한 덩어리)으로 대신 보여준다.
 */
export function MarkList({
  id,
  marks,
  fallback,
}: {
  id?: string;
  marks: PhotoMark[];
  fallback?: string;
}) {
  if (!marks.length) {
    return (
      <div id={id} className={styles.list}>
        {fallback?.trim() ? (
          <p className={styles.fallback}>{fallback}</p>
        ) : (
          <p className={styles.empty}>사진에 표시한 부분이 아직 없어요</p>
        )}
      </div>
    );
  }
  return (
    <ul id={id} className={styles.list}>
      {marks.map((m) => (
        <li key={m.no} className={styles.row}>
          <span className={styles.no} aria-label={`표시 ${m.no}`}>
            {m.no}
          </span>
          <span className={m.memo.trim() ? styles.memo : styles.memoEmpty}>
            {m.memo.trim() || '메모 없이 표시만 해뒀어요'}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 사진 위에 목록과 같은 번호의 작은 점 — 어느 줄이 사진의 어디인지 짝으로 읽힌다 */
export function MarkOverlay({ marks }: { marks: PhotoMark[] }) {
  return (
    <>
      {marks.map((m) => (
        <span
          key={m.no}
          className={styles.dot}
          style={{ left: `${m.x}%`, top: `${m.y}%` }}
          aria-hidden="true"
        >
          {m.no}
        </span>
      ))}
    </>
  );
}
