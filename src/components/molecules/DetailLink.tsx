import { AssetIcon } from '../atoms/AssetIcon';
import styles from './DetailLink.module.css';
import { Pressable } from '../atoms/Pressable';

interface DetailLinkProps {
  /** 생략하면 꺾쇠만 (카드 전체가 눌리는 경우) */
  label?: string;
  /** 없으면 span 으로 그린다 — 카드 버튼 안에 버튼을 넣지 않기 위해 */
  onClick?: () => void;
}

/** 카드 헤더 오른쪽의 "자세히보기 ›" */
export function DetailLink({ label = '자세히보기', onClick }: DetailLinkProps) {
  const inner = (
    <>
      {label && <span>{label}</span>}
      <AssetIcon name="chevron-right" size={16} rotate={-90} />
    </>
  );

  if (!onClick) return <span className={styles.link}>{inner}</span>;
  return (
    <Pressable feedback="dim" className={`${styles.link} ${styles.tappable}`} onClick={onClick}>
      {inner}
    </Pressable>
  );
}
