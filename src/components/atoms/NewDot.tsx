import styles from './NewDot.module.css';

/**
 * 새로 들어온 사진·자리를 알리는 작은 점 — 사진 모서리와 번호 핀 모서리에 같은 모양으로 붙는다.
 * 모양은 안 읽음 점(`UnreadDot`)과 똑같다(빨간 6px + 흰 2px) — 빨간 점 하나로 "아직 안 본 새 것" 을 알린다.
 * 항목 카드에선 이름 글씨 오른쪽 위에도 같은 점이 붙는다(글자 대신). 뜻은 aria-label 로만. 규칙은 `freshPhotoRefs`.
 */
export function NewDot({ className, label = '새로 추가됨' }: { className?: string; label?: string }) {
  return <span className={[styles.dot, className].filter(Boolean).join(' ')} role="img" aria-label={label} />;
}
