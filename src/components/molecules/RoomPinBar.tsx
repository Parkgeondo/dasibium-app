import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useDragScroll } from '../../hooks/useDragScroll';
import { NewDot } from '../atoms/NewDot';
import { Pressable } from '../atoms/Pressable';
import styles from './RoomPinBar.module.css';

export interface BarRoom {
  id: string;
  name: string;
  /** 그 방 핀 개수 — 0 이면 숫자를 안 붙인다 */
  count?: number;
}

export interface BarPin {
  no: number | string;
  /** 그 자리에서 찍은 사진 — 없으면(파손 · 이의) 같은 핀 썸네일 칸에 사진 자리만 비워 둔다 */
  thumb?: string;
  /** 새로 들어온 사진 자리 */
  fresh?: boolean;
  /** 퇴거 때 파손으로 판정한 자리 — 번호 핀을 빨간색으로 (지도 핀과 같게) */
  damage?: boolean;
  /** 무엇을 찍었는지(항목 이름) — 화면엔 안 쓰고 읽어 주는 라벨에만 */
  label?: string;
}

/** 단계 제목 — 「1 방 고르기」. 자리 고르는 화면이 지도 아래 단계들에 같이 쓴다 */
export function StepHead({ no, children }: { no: number; children: ReactNode }) {
  return (
    <h3 className={styles.stepHead}>
      <span className={styles.stepNo}>{no}</span>
      {children}
    </h3>
  );
}

interface RoomPinBarProps {
  rooms: BarRoom[];
  /** 고른 방 id. null = 아무 방도 안 고름(사진 줄이 안 보인다) */
  value: string | null;
  onChange: (id: string) => void;
  /** 고른 방의 핀. 안 주면 방 탭만 — 자리 고르는 화면은 핀 고르기를 화면이 따로 붙인다 */
  pins?: BarPin[];
  pinValue?: number | string | null;
  /** 고른 핀을 다시 누르면 null — 고른 표시를 푼다 */
  onPin?: (no: number | string | null) => void;
  /** 방 탭 위에 「1 방 고르기」 단계 제목을 단다 */
  step?: boolean;
  /** 사진 줄 아래 한 줄 — 찍은 날 · 자세히 보기 등 화면이 붙인다 */
  foot?: ReactNode;
  /** 고른 탭에 핀이 없을 때 문구 (「전체」면 '아직 핀이 없어요') */
  emptyText?: string;
}

/**
 * 3D 지도 아래의 방 · 핀 고르기 — 모든 3D 지도가 같이 쓴다.
 * 2026-10-13 지도 오른쪽 목록(`RoomPinPanel`)을 아래로 옮겼다 — 오른쪽 목록이 방에 다가간 지도를 반쯤 가렸고, 열이 좁아 방 이름이 잘렸다.
 * 2026-10-15 Figma 시안 A(`2610:4960`)로: 방은 칩 대신 지도 바로 밑 글자 탭(고른 방만 진한 글씨 + 숫자 + 주황 밑줄),
 * 사진은 한 줄 5칸, 넘치면 옆으로 넘긴다(사용자 후속 — 시안의 3열 격자 · 사진 아래 이름은 뺐다).
 * 방이 많아 탭이 한 줄을 넘으면 탭 줄도 옆으로 넘긴다(자리 고르는 화면은 집의 방 전부라 7개 안팎).
 */
export function RoomPinBar({
  rooms,
  value,
  onChange,
  pins,
  pinValue = null,
  onPin,
  step,
  foot,
  emptyText = '이 방엔 핀이 없어요',
}: RoomPinBarProps) {
  const tabRow = useDragScroll<HTMLDivElement>();
  const strip = useDragScroll<HTMLDivElement>();
  /* 고른 방 탭 · 고른 사진이 줄 밖에 있으면(지도에서 골랐을 때) 보이는 자리로 넘겨 준다 */
  useEffect(() => {
    tabRow.ref.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }, [value, tabRow.ref]);
  /* 탭이 오른쪽으로 더 남았으면 끝을 흐리게 — 화면 밖 탭(베란다 등)이 있다는 표시 */
  const [moreTabs, setMoreTabs] = useState(false);
  const checkMore = () => {
    const el = tabRow.ref.current;
    if (el) setMoreTabs(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  };

  /* 주황 밑줄 하나가 고른 탭으로 미끄러져 간다 — 탭마다 밑줄을 켜고 끄면 뚝 끊겨 보였다.
     굵기가 바뀐 뒤의 너비를 재야 해서 그리기 직전(layout effect)에 잰다. 처음 자리는 미끄러지지 않고 바로 */
  const [ink, setInk] = useState<{ x: number; w: number } | null>(null);
  const inkMoved = useRef(false);
  const measureInk = () => {
    const tab = tabRow.ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    setInk(tab ? { x: tab.offsetLeft, w: tab.offsetWidth } : null);
  };
  useLayoutEffect(() => {
    measureInk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, rooms.length]);
  useEffect(() => {
    if (ink) inkMoved.current = true;
  }, [ink]);

  useEffect(() => {
    checkMore();
    const el = tabRow.ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      checkMore();
      measureInk();
    });
    ro.observe(el);
    /* 글꼴이 늦게 들어오면 탭 너비가 바뀐다 */
    document.fonts?.ready.then(measureInk).catch(() => {});
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms.length]);
  useEffect(() => {
    strip.ref.current
      ?.querySelector('[aria-checked="true"]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }, [pinValue, strip.ref]);

  /* 사진 줄은 고른 탭 쪽에서 밀려 들어온다 — 오른쪽 탭을 고르면 오른쪽에서, 왼쪽이면 왼쪽에서 */
  const idx = rooms.findIndex((r) => r.id === value);
  const prevIdx = useRef(idx);
  const dir = useRef(0);
  if (prevIdx.current !== idx) {
    dir.current = prevIdx.current < 0 || idx < 0 ? 0 : idx > prevIdx.current ? 1 : -1;
    prevIdx.current = idx;
  }

  return (
    <div className={styles.bar}>
      {step && <StepHead no={1}>방 고르기</StepHead>}
      <div
        className={`${styles.tabs} ${moreTabs ? styles.tabsMore : ''}`}
        role="tablist"
        aria-label="방 고르기"
        ref={tabRow.ref}
        onScroll={checkMore}
        {...tabRow.dragProps}
      >
        {rooms.map((r) => {
          const on = r.id === value;
          return (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={r.count ? `${r.name} ${r.count}개` : r.name}
              className={`${styles.tab} ${on ? styles.tabOn : ''}`}
              /* 고른 방을 다시 눌러도 풀지 않는다 */
              onClick={() => !on && onChange(r.id)}
            >
              {r.name}
              {/* 안 고른 탭도 숫자 자리는 잡아 둔다 — 고를 때 탭 줄이 옆으로 밀리지 않게 */}
              {!!r.count && <span className={styles.tabCount}>{r.count}</span>}
            </button>
          );
        })}
        {ink && (
          <span
            className={`${styles.ink} ${inkMoved.current ? styles.inkMove : ''}`}
            style={{ translate: `${ink.x}px 0`, width: ink.w }}
            aria-hidden
          />
        )}
      </div>

      {value && pins && (
        /* 방을 바꾸면 key 가 바뀌어 사진이 다시 떠오른다 */
        <div
          key={value}
          role="tabpanel"
          className={styles.tabPanel}
          style={{ '--dir': dir.current } as CSSProperties}
        >
          {pins.length === 0 && <span className={styles.empty}>{emptyText}</span>}
          {pins.length > 0 && (
            /* 한 줄 5칸, 넘치면 옆으로 — 줄을 화면 오른쪽 끝까지 늘려 다음 사진이 살짝 보이게.
               사진 없는 핀(파손 · 이의)도 「N번」 칩 대신 같은 핀 썸네일 칸으로(사진 자리만 비운다).
               하나를 고르면 나머지는 지도처럼 살짝 흐려진다(data-picked) */
            <div
              className={styles.strip}
              role="radiogroup"
              aria-label="핀 고르기"
              data-picked={pins.some((p) => p.no === pinValue) ? '' : undefined}
              ref={strip.ref}
              {...strip.dragProps}
            >
              {pins.map((p, i) => (
                <PhotoPin key={p.no} pin={p} i={i} on={p.no === pinValue} onPin={onPin} />
              ))}
            </div>
          )}
        </div>
      )}
      {foot && <div className={styles.foot}>{foot}</div>}
    </div>
  );
}

function PhotoPin({ pin, i, on, onPin }: { pin: BarPin; i: number; on: boolean; onPin?: (no: number | string | null) => void }) {
  return (
    <Pressable
      feedback="card"
      role="radio"
      aria-checked={on}
      aria-label={pin.label ? `${pin.no}번 핀 · ${pin.label}` : `${pin.no}번 핀`}
      data-pin-thumb=""
      className={`${styles.thumb} ${on ? styles.thumbOn : ''} ${pin.thumb ? '' : styles.thumbEmpty}`}
      style={{ '--i': i } as CSSProperties}
      /* 고른 핀을 다시 누르면 풀린다 */
      onClick={() => onPin?.(on ? null : pin.no)}
    >
      {pin.thumb && <img src={pin.thumb} alt="" loading="lazy" />}
      <span className={`${styles.badge} ${pin.damage ? styles.badgeDamage : ''}`}>
        {/* 핀 모양은 ::before 가 아니라 진짜 요소로 — 화면 캡처(modern-screenshot)가 가상 요소의 배경 SVG 를 빼먹는다 */}
        <span className={styles.badgePin} aria-hidden />
        <span className={styles.badgeNo}>{pin.no}</span>
      </span>
      {pin.fresh && <NewDot className={styles.fresh} />}
    </Pressable>
  );
}
