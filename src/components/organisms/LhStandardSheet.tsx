import { Button } from '../atoms/Button';
import { BottomSheet } from '../molecules/BottomSheet';
import { lhStandard } from '../../data/mock';
import styles from './LhStandardSheet.module.css';

/**
 * Figma `1375:3328` LH 표준 설명 시트.
 * "LH 표준" 배지를 누르면 열리며, 청구 제외 / 청구 가능을 일러스트 카드 두 장으로 대비해 보여준다.
 */
export function LhStandardSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      variant="info"
      title="LH 표준이란?"
      footer={
        <Button fullWidth onClick={onClose}>
          확인
        </Button>
      }
    >
      <p className={styles.lead}>{lhStandard.lead}</p>

      <div className={styles.compare}>
        {lhStandard.cases.map((c) => (
          <figure key={c.title} className={styles.case}>
            <img className={styles.illust} src={c.image} alt="" />
            <figcaption className={styles.caseTitle}>{c.title}</figcaption>
          </figure>
        ))}
      </div>

      <p className={styles.source}>{lhStandard.source}</p>
    </BottomSheet>
  );
}
