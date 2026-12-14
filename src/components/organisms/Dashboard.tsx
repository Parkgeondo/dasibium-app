import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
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

export interface ExpiryCardData {
  key: string;
  label: string;
  unit: string;
  name: string;
  expiresAt: string;
  onClick?: () => void;
}

export function ExpiryCard({
  label,
  unit,
  name,
  expiresAt,
  onClick,
  page,
}: Omit<ExpiryCardData, 'key'> & {
  /** 여러 장을 넘겨 볼 때 — 오른쪽 위 점으로 몇 번째인지 보여 준다 */
  page?: { index: number; count: number };
}) {
  return (
    /* Figma `1879:3448` — 라벨 줄(점 페이지 표시) · 4 · 이름+만료일 묶음 */
    <Pressable feedback="card" className={styles.expiry} onClick={onClick}>
      <span className={styles.expiryTop}>
        <span className={styles.label}>{label}</span>
        {page && page.count > 1 && (
          <span className={styles.dots} aria-hidden="true">
            {Array.from({ length: page.count }, (_, i) => (
              <i key={i} className={i === page.index ? styles.dotOn : undefined} />
            ))}
          </span>
        )}
      </span>
      <span className={styles.expiryBody}>
        <span className={styles.name}>
          {unit} {name}
        </span>
        <span className={styles.date}>{expiresAt} 만료</span>
      </span>
    </Pressable>
  );
}

/** 이만큼 넘게 밀어야 다음 장으로 넘어간다 */
const SWIPE_PX = 40;

/**
 * 계약 만료 카드 여러 건 — 카드(네이비 판·점)는 제자리에 두고 안의 글만 옆으로 넘긴다.
 * 점이 카드 안에 있는 디자인(Figma `1879:3448`)이라 판째 밀면 점까지 같이 밀려 가서다.
 * 손가락으로 밀거나 마우스로 끌어 넘기고, 넘기는 동안은 카드가 눌리지 않는다.
 * 누르면 지금 보이는 건의 세입자로 간다.
 */
export function ExpiryCarousel({ cards }: { cards: ExpiryCardData[] }) {
  const [index, setIndex] = useState(0);
  const [dx, setDx] = useState(0);
  const drag = useRef<{ x: number; y: number; id: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const count = cards.length;
  const go = (i: number) => setIndex(Math.max(0, Math.min(count - 1, i)));

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.moved && Math.abs(mx) < 8) return;
    /* 세로로 움직이면 화면 스크롤에 양보한다 */
    if (!d.moved && Math.abs(my) > Math.abs(mx)) {
      drag.current = null;
      return;
    }
    if (!d.moved) {
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    /* 양 끝에서는 덜 끌리게 해 더 없다는 걸 알려 준다 */
    const atEdge = (index === 0 && mx > 0) || (index === count - 1 && mx < 0);
    setDx(atEdge ? mx / 3 : mx);
  };
  const onPointerEnd = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    suppressClick.current = true;
    if (dx <= -SWIPE_PX) go(index + 1);
    else if (dx >= SWIPE_PX) go(index - 1);
    setDx(0);
  };

  if (count === 0) return null;
  const current = cards[index];

  return (
    <Pressable
      feedback="card"
      className={`${styles.expiry} ${styles.expiryCarousel}`}
      onClick={() => current.onClick?.()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={(e) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      aria-roledescription="carousel"
      aria-label={`계약 만료 ${count}건 중 ${index + 1}번째 — ${current.unit} ${current.name}`}
    >
      {/* 점은 판에 붙어 제자리 — 지금 몇 번째인지만 바뀐다 */}
      {count > 1 && (
        <span className={`${styles.dots} ${styles.dotsFixed}`} aria-hidden="true">
          {cards.map((c, i) => (
            <i key={c.key} className={i === index ? styles.dotOn : undefined} />
          ))}
        </span>
      )}
      <span className={styles.viewport}>
        <span
          className={`${styles.track} ${dx ? styles.dragging : ''}`}
          style={{ transform: `translateX(calc(${-index} * (100% + var(--carousel-gap)) + ${dx}px))` }}
        >
          {cards.map((c, i) => (
            <span key={c.key} className={styles.slide} aria-hidden={i !== index}>
              <span className={styles.label}>{c.label}</span>
              <span className={styles.expiryBody}>
                <span className={styles.name}>
                  {c.unit} {c.name}
                </span>
                <span className={styles.date}>{c.expiresAt} 만료</span>
              </span>
            </span>
          ))}
        </span>
      </span>
    </Pressable>
  );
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

/**
 * 새 입주 기록 시작 — 홈의 주 행동. 브랜드색 큰 면, 흰 글자.
 * (2026-12-14 홈을 10/23 배포판으로 되돌릴 때 이 버튼만 지금 것으로 남김)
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
