import type { ReactNode } from 'react';
import { AssetIcon } from '../atoms/AssetIcon';
import styles from './ReasonCard.module.css';

interface ReasonCardProps {
  photo: string;
  title: string;
  /** 정산 화면(차감 근거)에서만 준다 — 이의 목록(`1610:3688`)에는 금액이 없다 */
  amount?: ReactNode;
  quote: string;
  date: string;
  /** 이 이의의 대화에 아직 안 본 메시지 수 — 있으면 제목 옆에 빨간 숫자 */
  unread?: number;
  onClick?: () => void;
  /** 정산 지도의 파손 핀 번호 — 주면 사진 모서리에 같은 번호의 빨간 핀을 단다 */
  pinNo?: number;
}

/** Figma `1610:3522` 정보 카드 — 차감 근거 · 이의 항목에서 함께 쓴다 */
export function ReasonCard({ photo, title, amount, quote, date, unread = 0, onClick, pinNo }: ReasonCardProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag {...(onClick ? { type: 'button' as const, onClick } : {})} className={styles.card}>
      {pinNo != null ? (
        <span className={styles.photoWrap}>
          <img src={photo} alt="" />
          <span className={styles.pin} aria-label={`지도 핀 ${pinNo}`}>
            <span>{pinNo}</span>
          </span>
        </span>
      ) : (
        <img src={photo} alt="" />
      )}
      <span className={styles.body}>
        <span className={styles.titleRow}>
          <b>
            {title}
            {unread > 0 && (
              <span className={styles.unread} aria-label={`새 메시지 ${unread}개`}>
                {unread}
              </span>
            )}
          </b>
          {amount != null && <span>{amount}</span>}
        </span>
        <p className={styles.quote}>{quote}</p>
        <span className={styles.date}>{date}</span>
      </span>
      {/* 탭해서 이동하는 카드(이의 목록)에만 붙는 화살표 — 정산 요약은 눌리지 않는다 */}
      {onClick && <AssetIcon name="chevron-card" size={31} className={styles.chevron} />}
    </Tag>
  );
}
