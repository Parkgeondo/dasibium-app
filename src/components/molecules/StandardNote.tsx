import type { ReactNode } from 'react';
import { AssetIcon } from '../atoms/AssetIcon';
import styles from './StandardNote.module.css';

interface StandardNoteProps {
  children: ReactNode;
  /** 타이틀 알약 문구 */
  label?: string;
  onLabelClick?: () => void;
  actions?: ReactNode;
}

/**
 * 원상 복구 기준 — 작은 버전 (Figma `489:1801`).
 * 항목 카드 안에 들어가는 틴트 박스 + 알약 타이틀.
 */
export function StandardNote({
  children,
  label = '원상 복구 기준',
  onLabelClick,
  actions,
}: StandardNoteProps) {
  return (
    <div className={styles.note}>
      {onLabelClick ? (
        <button type="button" className={styles.pill} onClick={onLabelClick}>
          {label}
        </button>
      ) : (
        <span className={styles.pill}>{label}</span>
      )}
      <p className={styles.body}>{children}</p>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}

interface StandardNoteBlockProps {
  /** 읽기 모드 본문. 비어 있으면 안내 문구가 회색으로 대신 뜬다 */
  children?: ReactNode;
  /** LH 표준 배지를 눌렀을 때 (설명 시트 열기) */
  onLhClick?: () => void;
  /** 편집 / 초기화 버튼 */
  actions?: ReactNode;
  /** 편집 중이면 본문이 입력칸으로 바뀐다 */
  editing?: boolean;
  value?: string;
  onChange?: (value: string) => void;
}

const UNSET_NOTICE = '원상 복구 기준을 아직 정하지 않았어요.';

/**
 * 원상 복구 기준 — 큰 버전 (Figma `1337:6548`).
 * 항목 상세 화면에서 쓰며, 제목 옆에 LH 표준 배지가 붙고 본문이 흰 박스다.
 */
export function StandardNoteBlock({
  children,
  onLhClick,
  actions,
  editing = false,
  value = '',
  onChange,
}: StandardNoteBlockProps) {
  return (
    <div className={styles.block}>
      <div className={styles.blockHead}>
        <div className={styles.blockLabelGroup}>
          <span className={styles.blockTitle}>원상 복구 기준</span>
          <button type="button" className={styles.lhBadge} onClick={onLhClick}>
            LH 표준
            <span className={styles.infoIcon}>
              <AssetIcon name="info-circle" size={12} className={styles.infoRing} />
              <span>i</span>
            </span>
          </button>
        </div>
        {actions && <div className={styles.blockActions}>{actions}</div>}
      </div>
      {editing ? (
        <textarea
          className={`${styles.blockBody} ${styles.blockInput}`}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder="어디까지가 원상 복구인지 적어 주세요"
          autoFocus
        />
      ) : (
        <p className={`${styles.blockBody} ${children ? '' : styles.blockEmpty}`}>
          {children || UNSET_NOTICE}
        </p>
      )}
    </div>
  );
}
