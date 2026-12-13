import type { ReactNode } from 'react';
import { AssetIcon, type AssetIconName } from '../atoms/AssetIcon';
import { formatWon } from '../../utils/format';
import styles from './Dashboard.module.css';
import { Pressable } from '../atoms/Pressable';
import { UnreadDot } from '../atoms/UnreadDot';

/** 홈 맨 위 로고 줄 — Figma `1879:3441`. 「다시비움」의 ㄷㅅㅂㅇ 을 도형으로 그린 로고(72×16.46 원본 벡터 `public/icons/logo.svg`) */
export function LogoBar({ flush = false }: {
  /** true 면 좌 20 — 아래 소제목과 왼쪽 끝을 맞춘다 (임차인 홈) */
  flush?: boolean;
}) {
  return (
    <div className={`${styles.logoBar} ${flush ? styles.logoBarFlush : ''}`}>
      <img src="/icons/logo.svg" width={72} height={16.457} alt="다시비움" draggable={false} />
    </div>
  );
}

/** 홈 맨 위 인사 — 누구의 앱인지, 오늘 할 일이 몇 건인지부터 말한다 */
export function Greeting({ title, children, compact = false }: {
  title: ReactNode;
  children?: ReactNode;
  /** 임대인 홈(Figma `2473:4430`) — 20px 두 줄, 첫 줄만 ExtraBold. 아래 통계 타일이 바로 붙어 아래 여백 10 */
  compact?: boolean;
}) {
  return (
    <div className={`${styles.greeting} ${compact ? styles.greetingCompact : ''}`}>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </div>
  );
}

export function HeroEarnings({ label, amount }: { label: string; amount: number }) {
  return (
    <div className={styles.hero}>
      <small>{label}</small>
      <b>{formatWon(amount)}</b>
    </div>
  );
}

/** 소제목으로 묶는 그룹. 소제목은 Secondary 색 16 SemiBold. */
export function DashboardGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={styles.group}>
      {title && <h2 className={styles.groupTitle}>{title}</h2>}
      {children}
    </section>
  );
}

/** 카드 한 장이 들어가는 행 (좌우 16px) */
export function DashboardRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

export function NoticeRow({
  icon,
  tinted = false,
  sub,
  unread = false,
  children,
  onClick,
}: {
  icon: AssetIconName;
  /** 아직 안 본 새 소식이 있으면 아이콘 오른쪽 위에 빨간 점 */
  unread?: boolean;
  /** 브랜드 틴트 박스를 두를지 */
  tinted?: boolean;
  /** 누르면 어디로 가는지 — "대화 열기" 처럼 짧게 */
  sub?: ReactNode;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <Pressable feedback="card" className={styles.notice} onClick={onClick}>
      <span className={styles.noticeBody}>
        {tinted ? (
          <span className={styles.noticeIconTint}>
            <AssetIcon name={icon} width={20} height={16} />
          </span>
        ) : (
          /* A안 — 새 소식이면 말풍선 오른쪽 위에 빨간 점 */
          <span className={styles.noticeIcon}>
            <AssetIcon name={icon} size={29} />
            {unread && <UnreadDot className={styles.noticeDot} />}
          </span>
        )}
        <p>
          {children}
          {sub && <span className={styles.noticeSub}>{sub}</span>}
        </p>
      </span>
      <AssetIcon name="chevron-right" size={16} rotate={-90} />
    </Pressable>
  );
}

/**
 * 홈의 주 행동 — 새 입주 기록 시작 (2026-11-25 첫 안, 11-26 사용자 선택으로 되돌림).
 * 브랜드색 큰 면 + 흰 + 원 · 제목 · 설명 · 셰브런. 홈에서 색을 쓰는 큰 면은 이것 하나.
 * (토스식 작은 알약 줄도 해 봤지만 첫 안이 낫다는 결정)
 */
export function StartRecordCard({ title, sub, onClick }: {
  title: ReactNode;
  sub?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <Pressable feedback="card" className={styles.start} onClick={onClick}>
      <span className={styles.startPlus} aria-hidden />
      <span className={styles.startText}>
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
    </Pressable>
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
  /** "/ 22가구" 처럼 값 뒤에 흐리게 붙는 전체 수 (Figma `2473:4493`) */
  total?: string;
  /** 보조 숫자 — 큰 타일 대신 아래 한 장짜리 카드에 줄로 들어간다 */
  minor?: boolean;
}

/** 통계 — 주인공 숫자(임대중·세입자)는 큰 타일, 나머지는 한 카드 안의 줄로 낮춘다 */
export function StatTiles({ tiles }: { tiles: TileData[] }) {
  const major = tiles.filter((t) => !t.minor);
  const minor = tiles.filter((t) => t.minor);
  return (
    <div className={styles.stats}>
      <div className={styles.tiles}>
        {major.map((t) => (
          <div key={t.label} className={styles.tile}>
            <span className={styles.tileLabel}>
              <AssetIcon name={t.icon} size={20} />
              {t.label}
            </span>
            <b>
              {t.value}
              {t.total && <span className={styles.tileTotal}> / {t.total}</span>}
            </b>
          </div>
        ))}
      </div>
      {minor.length > 0 && (
        <div className={styles.minorCard}>
          {minor.map((t) => (
            <div key={t.label} className={styles.minorRow}>
              <span className={styles.tileLabel}>
                <AssetIcon name={t.icon} size={20} />
                {t.label}
              </span>
              <b>{t.value}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 답이 필요한 일 — 임차인 이의처럼 상대가 기다리는 것 (2026-11-26).
 * 일정(퇴거)과 성격이 달라 맨 위에 따로 둔다. 버튼 없이 카드 전체를 누르면 대화로.
 */
export function ReplyCard({ label, title, sub, unread = false, onClick }: {
  label: string;
  title: ReactNode;
  /** 어느 집 이야기인지 — 퇴거 목록과 이어 보이게 */
  sub?: ReactNode;
  /** 아직 안 본 메시지가 있으면 라벨 옆 빨간 점 (대화 탭과 같은 표시) */
  unread?: boolean;
  onClick?: () => void;
}) {
  return (
    <Pressable feedback="card" className={styles.reply} onClick={onClick}>
      <span className={styles.replyBody}>
        <span className={styles.replyLabel}>
          {label}
          {unread && <UnreadDot />}
        </span>
        <span className={styles.replyTitle}>{title}</span>
        {sub && <span className={styles.replySub}>{sub}</span>}
      </span>
      <AssetIcon name="chevron-right" size={16} rotate={-90} />
    </Pressable>
  );
}

/** 일정 줄 — 날짜가 첫 칸(「오늘」/「12.14」 + D-day), 그 옆에 이름·호수. 색 없이 굵기로만 */
export function ScheduleRow({ when, sub, name, unit, onClick }: {
  when: string;
  sub?: string;
  name: string;
  unit: string;
  onClick?: () => void;
}) {
  return (
    <Pressable feedback="dim" className={`${styles.progressRow} ${styles.schedule}`} onClick={onClick}>
      <span className={styles.scheduleWhen}>
        <b>{when}</b>
        {sub && <span>{sub}</span>}
      </span>
      <span className={styles.progressName}>
        <b>{name}</b>
        <span>{unit}</span>
      </span>
      <AssetIcon name="chevron-row" size={31} />
    </Pressable>
  );
}

/** 흰 카드 하나 안에 행 여러 개, 사이는 얇은 구분선 (홈 「확인할 일」) */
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
    <Pressable feedback="dim" className={styles.progressRow} onClick={onClick}>
      <span className={styles.progressName}>
        <b>{name}</b>
        <span>{unit}</span>
      </span>
      <span className={styles.progressTrailing}>
        {badge}
        <AssetIcon name="chevron-row" size={31} />
      </span>
    </Pressable>
  );
}
