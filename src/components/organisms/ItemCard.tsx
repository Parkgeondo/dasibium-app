import type { ReactNode } from 'react';
import { Button } from '../atoms/Button';
import { NewDot } from '../atoms/NewDot';
import { DetailLink } from '../molecules/DetailLink';
import { StandardNote } from '../molecules/StandardNote';
import { usePhotoSrc } from '../../hooks/usePhotos';
import type { PhotoRef, RecordItem } from '../../types/domain';
import styles from './ItemCard.module.css';
import { Pressable } from '../atoms/Pressable';

/** 썸네일은 최대 5장까지 보이고 마지막 칸에 남은 장수를 겹친다 */
const MAX_THUMBS = 5;

/** 카드 한 장의 껍데기 — 항목 카드와 미작성 항목 카드가 같은 shell 을 쓴다 */
function CardShell({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  if (onClick) {
    return (
      <Pressable feedback="card" className={styles.card} onClick={onClick}>
        {children}
      </Pressable>
    );
  }
  return <div className={styles.card}>{children}</div>;
}

/** link 가 false 면 꺾쇠를 뺀다 — 사진이 없어 들어가 볼 상세가 없는 카드 */
function CardHead({
  name,
  link = true,
  fresh,
  freshCount = 0,
}: {
  name: string;
  link?: boolean;
  fresh?: string;
  /** 새로 들어온 사진 수 — 이름 옆 빨간 숫자 배지(대화 목록의 안 읽은 수와 같은 모양) */
  freshCount?: number;
}) {
  return (
    <span className={styles.head}>
      <span className={styles.nameRow}>
        <span className={styles.name}>{name}</span>
        {fresh && freshCount > 0 && (
          <span className={styles.freshCount} aria-label={`${fresh} ${freshCount}장`}>
            {freshCount}
          </span>
        )}
      </span>
      {link && <DetailLink />}
    </span>
  );
}

export function RoomGroupHeader({ room, count }: { room: string; count: number }) {
  return (
    <div className={styles.roomGroup}>
      <b>{room}</b>
      <span>{count}개</span>
    </div>
  );
}

/** 사진 한 묶음 — 메타 한 줄 + 46px 썸네일 줄 */
export interface PhotoBlockData {
  photos: PhotoRef[];
  /** 가운데 조각 (예: "2026.06.21에 찍은 사진" 또는 "2026.07.02") */
  date: string;
  /** 마지막 꼬리표 (예: "입실 사진" / "퇴실 사진") */
  label: string;
}

function PhotoBlock({ block, fresh }: { block: PhotoBlockData; fresh?: ReadonlySet<string> }) {
  const photoSrc = usePhotoSrc();
  const shown = block.photos.slice(0, MAX_THUMBS);
  const rest = block.photos.length - shown.length;

  return (
    <span className={styles.photoBlock}>
      <span className={styles.meta}>
        총 {block.photos.length}장
        <i className={styles.dot} />
        {block.date}
        <i className={styles.dot} />
        <b>{block.label}</b>
      </span>

      <span className={styles.thumbs}>
        {shown.map((k, i) => {
          const isLast = i === shown.length - 1 && rest > 0;
          return (
            <span
              key={`${k}-${i}`}
              className={`${styles.thumb} ${isLast ? styles.thumbMore : ''}`}
              data-rest={isLast ? `+${rest}` : undefined}
            >
              <img src={photoSrc(k)} alt="" loading="lazy" />
              {fresh?.has(k) && <NewDot className={styles.thumbNew} />}
            </span>
          );
        })}
      </span>
    </span>
  );
}

interface ItemCardProps {
  item: RecordItem;
  /**
   * 사진 묶음. 생략하면 입실 사진 한 묶음만 보여준다.
   * 퇴거 비교 화면은 입실 + 퇴실 두 묶음을 넘긴다.
   */
  blocks?: PhotoBlockData[];
  onClick?: () => void;
  /** 새로 들어온 사진(`freshPhotoRefs`) — 그 사진 모서리에 점 */
  fresh?: ReadonlySet<string>;
  /** 새 사진이 있을 때 이름 오른쪽 위 점의 뜻 — 화면엔 안 보이고 읽기 도구가 읽는다 (`FRESH_LABEL`) */
  freshLabel?: string;
}

export function ItemCard({ item, blocks, onClick, fresh, freshLabel }: ItemCardProps) {
  const freshCount = fresh ? item.photos.filter((p) => fresh.has(p.ref)).length : 0;
  const list: PhotoBlockData[] = blocks ?? [
    {
      photos: item.photos.map((p) => p.ref),
      date: `${item.shotAt}에 찍은 사진`,
      label: '입실 사진',
    },
  ];

  return (
    <CardShell onClick={onClick}>
      <CardHead name={item.name} fresh={freshCount ? freshLabel : undefined} freshCount={freshCount} />
      <span className={styles.blocks}>
        {list.map((b) => (
          <PhotoBlock key={b.label} block={b} fresh={fresh} />
        ))}
      </span>
      <StandardNote>{item.standard}</StandardNote>
    </CardShell>
  );
}

/** 아직 기록하지 않은 항목 — 같은 카드 안에 "사진찍고 작성하기" 버튼 */
export function TodoCard({
  name,
  onShoot,
  disabled = false,
}: {
  name: string;
  onShoot: () => void;
  /** 입주 기록이 잠겼을 때 — 자리는 남기고 누를 수만 없게 */
  disabled?: boolean;
}) {
  return (
    <CardShell>
      <CardHead name={name} link={false} />
      <Button design="lineGray" size="lg" fullWidth disabled={disabled} onClick={onShoot}>
        사진찍고 작성하기
      </Button>
    </CardShell>
  );
}
