import type { ReactNode } from 'react';
import { usePhotoSrc } from '../../hooks/usePhotos';
import type { PhotoRef } from '../../types/domain';
import { formatNumber, formatWon } from '../../utils/format';
import styles from './PinRow.module.css';

/** 임대인 파손 핀·임차인 이의가 같은 줄을 쓴다 — 번호와 비교 사진만 있으면 된다 */
export interface ComparePin {
  no: number;
  beforePhoto: PhotoRef;
  afterPhoto: PhotoRef;
  cost?: number;
}

interface PinRowProps {
  pin: ComparePin;
  /** 아직 판정하지 않았으면 금액 대신 "미확인" */
  judged?: boolean;
  /** 오른쪽에 붙일 내용. 기본은 복구 가격 */
  right?: ReactNode;
  /** 두 사진 위 라벨. 임차인 이의에서는 "퇴실" 대신 "이의" 를 쓴다 */
  labels?: [string, string];
  onClick?: () => void;
  /** 오른쪽 ✕ — 이 줄을 지운다 */
  onRemove?: () => void;
}

/**
 * Figma `1562:3129` 「C. 가로 스트립형」 — 핀 하나의 입주 ↔ 퇴실 비교 행.
 * 행 전체가 판정 시트를 여는 버튼이라, 삭제 ✕ 는 그 버튼 밖에 따로 둔다
 * (button 안에 button 을 넣을 수 없다).
 */
export function PinRow({
  pin,
  judged = true,
  right,
  labels = ['입주', '퇴실'],
  onClick,
  onRemove,
}: PinRowProps) {
  const photoSrc = usePhotoSrc();
  const Main = onClick ? 'button' : 'div';

  return (
    <div className={styles.row}>
      <span className={styles.stripe} />
      <span className={styles.pin}>
        <span className={styles.glyph} />
        <span>{pin.no}</span>
      </span>

      <Main
        {...(onClick ? { type: 'button' as const, onClick } : {})}
        className={styles.main}
      >
        <span className={styles.compare}>
          <span className={styles.shot}>
            <span>{labels[0]}</span>
            {pin.beforePhoto ? (
              <img src={photoSrc(pin.beforePhoto)} alt="" />
            ) : (
              <span className={styles.missing}>–</span>
            )}
          </span>

          <span className={styles.arrow}>
            <img src="/icons/arrow-compare.svg" alt="" width={28} height={9.4} />
          </span>

          <span className={styles.shot}>
            <span>{labels[1]}</span>
            <img src={photoSrc(pin.afterPhoto)} alt="" />
          </span>
        </span>

        <span className={styles.spacer} />
        <span className={`${styles.price} ${judged ? '' : styles.pending}`}>
          {right ?? (judged ? formatWon(pin.cost ?? 0) : '미확인')}
        </span>
      </Main>

      {onRemove && (
        <button
          type="button"
          className={styles.remove}
          onClick={onRemove}
          aria-label={`핀 ${pin.no} 기록 삭제`}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path
              d="M0 0 L10 10 M10 0 L0 10"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}

export function PinTotal({ total }: { total: number }) {
  return (
    <div className={styles.total}>
      <div className={styles.totalDivider} />
      <div className={styles.totalRow}>
        <b>총 복구 가격</b>
        <span className={styles.totalAmount}>
          <em>{formatNumber(total)}</em>
          <span>원</span>
        </span>
      </div>
    </div>
  );
}
