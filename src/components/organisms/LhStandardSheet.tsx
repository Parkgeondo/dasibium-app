import { Button } from '../atoms/Button';
import { BottomSheet } from '../molecules/BottomSheet';
import { lhStandard } from '../../data/mock';
import styles from './LhStandardSheet.module.css';

/**
 * Figma `1375:3328` LH 표준 설명 시트.
 * "LH 표준" 배지를 누르면 열리며, 청구 제외 / 청구 가능 두 줄만 보여준다.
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
          <div key={c.title} className={styles.case}>
            <span
              className={`${styles.dot} ${c.chargeable ? styles.chargeable : styles.excluded}`}
            />
            <span className={styles.caseText}>
              <b>{c.title}</b>
              <span>{c.example}</span>
            </span>
          </div>
        ))}
      </div>

      <p className={styles.source}>{lhStandard.source}</p>
    </BottomSheet>
  );
}
