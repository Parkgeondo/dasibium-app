import { AssetIcon } from '../atoms/AssetIcon';
import { Badge } from '../atoms/Badge';
import { Icon } from '../atoms/Icon';
import { contractLine, ddayLabel, tenantStatus } from '../../data/derive';
import { DEFAULT_ROOM } from '../../data/mock';
import type { Tenant } from '../../types/domain';
import { RoomThumb } from './RoomThumb';
import styles from './TenantCard.module.css';
import { Pressable } from '../atoms/Pressable';

/** Figma `990:2865` 세입자 카드 */
export function TenantCard({
  tenant,
  onClick,
  selectMode = false,
  selected = false,
}: {
  tenant: Tenant;
  onClick?: () => void;
  /** 삭제할 세입자를 고르는 중 — 누르면 들어가는 대신 선택된다 */
  selectMode?: boolean;
  selected?: boolean;
}) {
  const t = tenant;
  const line = contractLine(t.contract);
  const dday = ddayLabel(t.contract.endDate);
  const status = tenantStatus(t);

  return (
    <Pressable
      feedback="card"
      className={`${styles.card} ${selected ? styles.selected : ''}`}
      onClick={onClick}
      aria-pressed={selectMode ? selected : undefined}
    >
      {selectMode && (
        <span className={styles.check} data-motion="pop">
          <Icon name="check" size={13} />
        </span>
      )}

      {/* 그 세입자의 방 도면을 작게 세워 보여준다 (돌리기는 상세에서) */}
      <span className={styles.avatar}>
        <RoomThumb room={t.room ?? DEFAULT_ROOM} size={80} />
      </span>

      <span className={styles.body}>
        <span className={styles.info}>
          <span className={styles.nameRow}>
            <b>{t.name}</b>
            <span>{t.unit}</span>
          </span>
          {line && <span className={styles.contract}>{line}</span>}

          <span className={styles.badges}>
            {dday && <Badge tone="error">{dday}</Badge>}
            <Badge tone={status.tone}>{status.label}</Badge>
          </span>
        </span>

        {/* 고르는 중에는 "들어가기" 화살표를 감춘다 */}
        {!selectMode && <AssetIcon name="chevron-card" size={31} />}
      </span>
    </Pressable>
  );
}
