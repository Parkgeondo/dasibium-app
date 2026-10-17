import type { ReactNode } from 'react';
import { AssetIcon } from '../atoms/AssetIcon';
import styles from './StandardNote.module.css';
import { Pressable } from '../atoms/Pressable';

const UNSET_NOTICE = '원상 복구 기준을 아직 정하지 않았어요.';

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
  /* 기준을 아직 안 적은 항목 — 목록에서 바로 눈에 띄게 알약과 문구를 바꿔 준다.
     퇴거 때 비교할 잣대가 없다는 뜻이라 그냥 빈칸으로 두면 놓치기 쉽다 */
  const unset = typeof children === 'string' ? children.trim() === '' : children == null;
  return (
    <div className={styles.note}>
      {onLabelClick ? (
        <Pressable
          feedback="chip"
          className={`${styles.pill} ${unset ? styles.pillWarn : ''}`}
          onClick={onLabelClick}
        >
          {unset ? '기준 없음' : label}
        </Pressable>
      ) : (
        <span className={`${styles.pill} ${unset ? styles.pillWarn : ''}`}>
          {unset ? '기준 없음' : label}
        </span>
      )}
      <p className={`${styles.body} ${unset ? styles.bodyUnset : ''}`}>
        {unset ? UNSET_NOTICE : children}
      </p>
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
  /** 공유 메시지로 들어왔고 기준 문구가 바뀌었을 때 — 브랜드 테두리 */
  highlight?: boolean;
}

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
  highlight = false,
}: StandardNoteBlockProps) {
  return (
    <div className={`${styles.block} ${highlight ? styles.blockChanged : ''}`}>
      <div className={styles.blockHead}>
        <div className={styles.blockLabelGroup}>
          <span className={styles.blockTitle}>원상 복구 기준</span>
          <Pressable feedback="chip" className={styles.lhBadge} onClick={onLhClick}>
            LH 표준
            {/* Figma `2240:4291` Info Icon — 링과 "i" 를 한 장의 SVG 로 그려 글꼴과 무관하게 가운데에 선다 */}
            <AssetIcon name="info-circle" size={12} />
          </Pressable>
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
