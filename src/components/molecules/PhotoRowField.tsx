import { AssetIcon } from '../atoms/AssetIcon';
import { NewDot } from '../atoms/NewDot';
import { DashedAddCard } from './BuildingCard';
import { DetailLink } from './DetailLink';
import styles from './PhotoRowField.module.css';
import { Pressable } from '../atoms/Pressable';

export interface PhotoRowItem {
  key: string;
  src: string;
}

interface PhotoRowFieldProps {
  photos: PhotoRowItem[];
  /** 점선 칸(＋)을 눌렀을 때 — 촬영으로 보낸다. 없으면 ＋ 칸을 그리지 않는다(읽기 전용) */
  onAdd?: () => void;
  /** 주면 "자세히보기" 가 붙고, 넘치는 장수를 덮은 칸도 여기로 간다 */
  onMore?: () => void;
  /** 썸네일 줄 아래 회색 한 줄 (예: `2026.06.21에 찍은 사진`) */
  caption?: string;
  /** 한 장도 없을 때 점선 카드에 적을 문구 */
  emptyLabel?: string;
  /** 새로 들어온 사진(키) — 모서리에 점 */
  fresh?: ReadonlySet<string>;
  /** 공유 메시지로 들어왔을 때 이번에 바뀐 사진(src 가 아니라 key) — 테두리로 표시하고 앞으로 당긴다 */
  highlight?: ReadonlySet<string>;
}

/** 줄에 그대로 보여 줄 최대 장수 — 넘치면 마지막 칸을 "+N" 으로 덮는다 */
const SHOWN = 5;

/**
 * 항목의 사진 줄 (Figma `1337:6506` · 점선 칸은 `2104:3817`).
 * 임대인 기록과 임차인 요청이 같은 모양을 쓰도록 한곳에 뒀다 —
 * "사진 N장 / 자세히보기" 머리줄 + 맨 앞 ＋ 칸 + 46px 썸네일 + 촬영일 한 줄.
 */
export function PhotoRowField({
  photos: rawPhotos,
  onAdd,
  onMore,
  caption,
  emptyLabel = '이미지 추가하기',
  fresh,
  highlight,
}: PhotoRowFieldProps) {
  /* 바뀐 사진이 5장 뒤로 밀려 가려지지 않게 앞으로 */
  const photos = highlight?.size
    ? [...rawPhotos.filter((p) => highlight.has(p.key)), ...rawPhotos.filter((p) => !highlight.has(p.key))]
    : rawPhotos;
  if (photos.length === 0) {
    return (
      <div className={styles.empty}>
        <span className={styles.title}>사진</span>
        {onAdd ? (
          <DashedAddCard icon="add-image" label={emptyLabel} onClick={onAdd} />
        ) : (
          <p className={styles.emptyText}>찍은 사진이 없어요</p>
        )}
      </div>
    );
  }

  const shown = photos.slice(0, SHOWN);
  const rest = photos.length - shown.length;

  return (
    <div className={styles.field}>
      <div className={styles.head}>
        <span className={styles.title}>
          사진 <em>{photos.length}장</em>
        </span>
        {onMore && <DetailLink onClick={onMore} />}
      </div>

      <div className={styles.thumbs}>
        {onAdd && (
          <Pressable feedback="card" className={styles.addThumb} onClick={onAdd} aria-label="사진 추가">
            <AssetIcon name="photo-add" size={22} />
          </Pressable>
        )}
        {shown.map((p, i) => {
          const isLast = i === shown.length - 1 && rest > 0;
          const changed = !!highlight?.has(p.key);
          const img = (
            <>
              <img src={p.src} alt="" loading="lazy" />
              {fresh?.has(p.key) && <NewDot className={styles.thumbNew} />}
            </>
          );

          /* 남은 장수를 덮어쓴 칸은 눌러서 전체 사진으로 — "자세히보기" 와 같은 곳 */
          return isLast && onMore ? (
            <Pressable
              key={`${p.key}-${i}`}
              feedback="card"
              className={`${styles.thumb} ${styles.thumbMore} ${changed ? styles.changed : ''}`}
              data-rest={`+${rest}`}
              onClick={onMore}
              aria-label={`사진 ${photos.length}장 모두 보기`}
            >
              {img}
            </Pressable>
          ) : (
            <span key={`${p.key}-${i}`} className={`${styles.thumb} ${changed ? styles.changed : ''}`}>
              {img}
            </span>
          );
        })}
      </div>

      {caption && <p className={styles.caption}>{caption}</p>}
    </div>
  );
}
