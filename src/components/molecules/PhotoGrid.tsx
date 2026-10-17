import type { ReactNode } from 'react';
import { Icon } from '../atoms/Icon';
import styles from './PhotoGrid.module.css';
import { Pressable } from '../atoms/Pressable';

export interface PhotoCellData {
  key: string;
  src: string;
  /** 좌상단 배지 (예: 입주 사진 / 방금 촬영) */
  badge?: string;
}

interface PhotoGridProps {
  photos: PhotoCellData[];
  /** 선택 모드 */
  selectable?: boolean;
  selectedKeys?: string[];
  onSelect?: (key: string) => void;
  onOpen?: (key: string) => void;
  /** 마지막 칸에 촬영 추가 버튼 */
  onAdd?: () => void;
}

export function PhotoGrid({
  photos,
  selectable = false,
  selectedKeys = [],
  onSelect,
  onOpen,
  onAdd,
}: PhotoGridProps) {
  return (
    <div className={styles.grid}>
      {photos.map((p) => {
        const selected = selectedKeys.includes(p.key);
        return (
          <Pressable
            feedback="card"
            key={p.key}
            className={`${styles.cell} ${selected ? styles.selected : ''}`}
            onClick={() => (selectable ? onSelect?.(p.key) : onOpen?.(p.key))}
          >
            <img src={p.src} alt="" loading="lazy" />
            {p.badge && <span className={styles.badge}>{p.badge}</span>}
            {selectable && (
              <span className={styles.selectMark}>
                <Icon name="check" size={13} />
              </span>
            )}
          </Pressable>
        );
      })}
      {onAdd && (
        <Pressable feedback="card" className={styles.add} onClick={onAdd}>
          <Icon name="camera" size={20} />
          촬영
        </Pressable>
      )}
    </div>
  );
}

/** 항목 카드 안의 작은 썸네일 줄 */
export function ThumbRow({ srcs, size = 56 }: { srcs: string[]; size?: number }) {
  return (
    <div className={styles.thumbRow}>
      {srcs.map((src, i) => (
        <img
          key={`${src}-${i}`}
          src={src}
          width={size}
          height={size}
          alt=""
          loading="lazy"
          style={{ borderRadius: 8, objectFit: 'cover', flex: '0 0 auto' }}
        />
      ))}
    </div>
  );
}

export function DateHeader({ date, summary }: { date: string; summary?: ReactNode }) {
  return (
    <div className={styles.dateHeader}>
      <b>{date}</b>
      {summary && <span>{summary}</span>}
    </div>
  );
}
