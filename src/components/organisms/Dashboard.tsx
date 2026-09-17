import type { ReactNode } from 'react';
import { AssetIcon, type AssetIconName } from '../atoms/AssetIcon';
import { formatWon } from '../../utils/format';
import styles from './Dashboard.module.css';

export function HeroEarnings({ label, amount }: { label: string; amount: number }) {
  return (
    <div className={styles.hero}>
      <small>{label}</small>
      <b>{formatWon(amount)}</b>
    </div>
  );
}

/** 소제목으로 묶는 그룹. 소제목은 Secondary 색 16 SemiBold. */
export function DashboardGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <h2 className={styles.groupTitle}>{title}</h2>
      {children}
    </section>
  );
}

/** 카드 한 장이 들어가는 행 (좌우 16px) */
export function DashboardRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

export function ExpiryCard({
  label,
  unit,
  name,
  expiresAt,
  onClick,
}: {
  label: string;
  unit: string;
  name: string;
  expiresAt: string;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={styles.expiry} onClick={onClick}>
      <span className={styles.expiryTop}>
        <span className={styles.label}>{label}</span>
      </span>
      <span className={styles.name}>
        {unit} {name}
      </span>
      <span className={styles.date}>{expiresAt} 만료</span>
    </button>
  );
}

export function NoticeRow({
  icon,
  tinted = false,
  sub,
  children,
  onClick,
}: {
  icon: AssetIconName;
  /** 브랜드 틴트 박스를 두를지 */
  tinted?: boolean;
  /** 누르면 어디로 가는지 — "대화 열기" 처럼 짧게 */
  sub?: ReactNode;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={styles.notice} onClick={onClick}>
      <span className={styles.noticeBody}>
        {tinted ? (
          <span className={styles.noticeIconTint}>
            <AssetIcon name={icon} width={20} height={16} />
          </span>
        ) : (
          <AssetIcon name={icon} size={29} />
        )}
        <p>
          {children}
          {sub && <span className={styles.noticeSub}>{sub}</span>}
        </p>
      </span>
      <AssetIcon name="chevron-right" size={16} rotate={-90} />
    </button>
  );
}

/** 수납률 도넛 + 수납/미수납 */
export function CollectionCard({
  rate,
  title,
  collected,
  uncollected,
}: {
  rate: number;
  title: string;
  collected: number;
  uncollected: number;
}) {
  /* 74px 링, 두께 8 — Figma 의 Ellipse 두 장과 같은 비율 */
  const r = 33;
  const circumference = 2 * Math.PI * r;

  return (
    <div className={styles.collection}>
      <div className={styles.donut}>
        <svg width="74" height="74" viewBox="0 0 74 74" aria-hidden="true">
          <circle cx="37" cy="37" r={r} stroke="var(--bg-tertiary)" strokeWidth="8" fill="none" />
          <circle
            cx="37"
            cy="37"
            r={r}
            stroke="var(--brand-primary)"
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference.toFixed(1)}
            strokeDashoffset={(circumference * (1 - rate / 100)).toFixed(1)}
            transform="rotate(-90 37 37)"
          />
        </svg>
        <span className={styles.donutLabel}>{rate}%</span>
      </div>

      <div className={styles.collectionBody}>
        <span className={styles.collectionTitle}>{title}</span>
        <div className={styles.collectionRows}>
          <div className={styles.collectionLine}>
            <span>수납</span>
            <b>{formatWon(collected)}</b>
          </div>
          <div className={styles.collectionLine}>
            <span>미수납</span>
            <b className={styles.unpaid}>{formatWon(uncollected)}</b>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface TileData {
  icon: AssetIconName;
  label: string;
  value: string;
}

export function StatTiles({ tiles }: { tiles: TileData[] }) {
  return (
    <div className={styles.tiles}>
      {tiles.map((t) => (
        <div key={t.label} className={styles.tile}>
          <span className={styles.tileLabel}>
            <AssetIcon name={t.icon} size={20} />
            {t.label}
          </span>
          <b>{t.value}</b>
        </div>
      ))}
    </div>
  );
}

/** 진행 중인 기록 — 흰 카드 하나 안에 행 여러 개 */
export function ProgressCard({ children }: { children: ReactNode }) {
  return <div className={styles.progress}>{children}</div>;
}

export function ProgressRow({
  name,
  unit,
  badge,
  onClick,
}: {
  name: string;
  unit: string;
  badge: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={styles.progressRow} onClick={onClick}>
      <span className={styles.progressName}>
        <b>{name}</b>
        <span>{unit}</span>
      </span>
      <span className={styles.progressTrailing}>
        {badge}
        <AssetIcon name="chevron-row" size={31} />
      </span>
    </button>
  );
}
