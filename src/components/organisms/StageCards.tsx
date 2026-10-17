import type { CSSProperties } from 'react';
import { Icon } from '../atoms/Icon';
import { Pressable } from '../atoms/Pressable';
import styles from './StageCards.module.css';

/**
 * 세입자 상세의 입주 기록 → 임차인 확인 → 퇴거 기록 세 단계 (Figma `2587:4921` B3-3 D1 지금 단계 확장형,
 * 펼친 카드는 `2652:4987` 단계별 포커스 — 단계 원만 남기고 큰 일러스트를 오른쪽 아래에 깐다, 2026-10-16).
 * UT 2026-10-10: 하단 고정 「퇴거 기록 하기」를 입주 기록에 사진을 더하려던 8명 중 5명이 눌렀다.
 * 그래서 하단 버튼을 없애고, 지금 할 단계 한 장만 펼쳐 주 버튼을 그 안에 둔다. 나머지는 한 줄로 접는다.
 *
 * active = 지금 할 단계(펼침·주 버튼) · next = 할 일은 없지만 다음에 올 단계(펼침·글자 링크)
 * done = 끝남(체크) · waiting = 상대를 기다림 · todo = 아직(회색 번호)
 */
export type StageState = 'active' | 'next' | 'done' | 'waiting' | 'todo';

export interface Stage {
  no: number;
  title: string;
  status: string;
  state: StageState;
  /** 펼친 카드 오른쪽 아래에 까는 일러스트 (public 경로) */
  hero: string;
  /** 펼친 카드의 버튼 */
  action?: { label: string; onClick: () => void };
  /** 접힌 줄을 눌렀을 때. 없으면 누를 수 없는 줄 */
  onOpen?: () => void;
}

function StepBadge({ no, state }: { no: number; state: StageState }) {
  return (
    <span className={styles.badge} data-state={state} aria-hidden="true">
      {state === 'done' ? <Icon name="check" size={14} strokeWidth={2.6} /> : no}
    </span>
  );
}

function OpenCard({ stage }: { stage: Stage }) {
  const active = stage.state === 'active';
  return (
    <section className={styles.open} data-state={stage.state} aria-current={active ? 'step' : undefined}>
      <img className={styles.hero} src={stage.hero} alt="" />
      <div className={styles.openText}>
        <span className={styles.stepRow}>
          <StepBadge no={stage.no} state={stage.state} />
        </span>
        <h3 className={styles.openTitle}>{stage.title}</h3>
        <p className={styles.status}>{stage.status}</p>
        {stage.action &&
          (active ? (
            <Pressable className={styles.pill} onClick={stage.action.onClick}>
              {stage.action.label}
            </Pressable>
          ) : (
            <Pressable feedback="dim" className={styles.link} onClick={stage.action.onClick}>
              {stage.action.label}
              <Icon name="chevron" size={14} />
            </Pressable>
          ))}
      </div>
    </section>
  );
}

function FoldRow({ stage }: { stage: Stage }) {
  const body = (
    <>
      <StepBadge no={stage.no} state={stage.state} />
      <span className={styles.foldText}>
        <b>{stage.title}</b>
        <span>{stage.status}</span>
      </span>
      {stage.onOpen && <Icon name="chevron" size={16} className={styles.chev} />}
    </>
  );
  return stage.onOpen ? (
    <Pressable feedback="card" className={styles.fold} data-state={stage.state} onClick={stage.onOpen}>
      {body}
    </Pressable>
  ) : (
    <div className={styles.fold} data-state={stage.state}>
      {body}
    </div>
  );
}

export function StageCards({ stages }: { stages: Stage[] }) {
  return (
    <ol className={styles.list}>
      {stages.map((s) => (
        <li key={s.no}>
          {s.state === 'active' || s.state === 'next' ? <OpenCard stage={s} /> : <FoldRow stage={s} />}
        </li>
      ))}
    </ol>
  );
}

/**
 * 계약 기간 트랙 — 입주일 ↔ 퇴거일 사이에 "오늘" 점과 검은 말풍선.
 * 왼쪽 끝 = 입주, 오른쪽 끝 = 퇴거라 아래 카드 순서(입주 → 퇴거)와 같은 방향으로 읽힌다.
 */
export function LeaseTrack({
  start,
  end,
  today,
  label,
}: {
  start: string;
  end: string;
  today: string;
  label: string;
}) {
  const t = (d: string) => new Date(d.replaceAll('.', '-')).getTime();
  const span = t(end) - t(start);
  const pct = span > 0 ? Math.min(1, Math.max(0, (t(today) - t(start)) / span)) * 100 : 0;
  /* 말풍선이 양 끝에서 잘리지 않게 — 가장자리 근처면 그쪽 끝에 붙이고 꼬리만 점을 가리킨다 */
  const align = pct < 18 ? 'start' : pct > 82 ? 'end' : 'center';
  return (
    <div className={styles.track} style={{ '--pct': `${pct}%` } as CSSProperties}>
      <div className={styles.tipRow}>
        <span className={styles.tip} data-align={align}>
          {label}
        </span>
        <span className={styles.tail} aria-hidden="true" />
      </div>
      <div className={styles.bar} aria-hidden="true">
        <span className={styles.barFill} />
        <span className={styles.endDot} data-on="true" />
        <span className={styles.endDot} data-end="true" data-on={pct >= 100 ? 'true' : undefined} />
        <span className={styles.today} />
      </div>
      <div className={styles.ends}>
        <span data-on={pct < 100 ? 'true' : undefined}>
          입주<b>{start}</b>
        </span>
        <span data-on={pct >= 100 ? 'true' : undefined}>
          퇴거<b>{end}</b>
        </span>
      </div>
    </div>
  );
}
