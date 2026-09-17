import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AssetIcon, type AssetIconName } from '../atoms/AssetIcon';
import styles from './AddFab.module.css';

interface FabItem {
  key: string;
  icon: AssetIconName;
  label: string;
  to: string;
}

/* 기본은 건물·세입자 추가만 — 항목 추가는 입주 상태 기록 화면에서만 단독으로 노출한다 */
const DEFAULT_ITEMS: FabItem[] = [
  { key: 'tenant', icon: 'fab-tenant', label: '세입자 추가', to: '/landlord/buildings/b1/tenants/new' },
  { key: 'building', icon: 'fab-building', label: '건물 추가', to: '/landlord/buildings/new' },
];

const RECORD_ITEMS: FabItem[] = [
  { key: 'record', icon: 'fab-item', label: '항목 추가', to: '/landlord/records/wall/camera' },
];

interface AddFabProps {
  /** 'record' 면 입주 상태 기록 화면용 — 항목 추가 하나만 보여주고, 하단 탭바가 없는
   * 만큼 버튼을 더 아래로 내린다 */
  variant?: 'default' | 'record';
}

/**
 * 홈 화면 우하단 "추가" 플로팅 버튼. Figma `Add Button` 컴포넌트(`1976:4439`,
 * Property=Close/Open) 그대로 — 닫힘 = 파란(브랜드) 필 "+ 추가", 열림 = 항목/건물/
 * 세입자 추가 줄(흰 필)이 아래→위로 펼쳐지고 버튼 자체는 흰 원 안의 X 로 바뀐다.
 */
export function AddFab({ variant = 'default' }: AddFabProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const items = variant === 'record' ? RECORD_ITEMS : DEFAULT_ITEMS;

  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  return (
    <div className={`${styles.wrap} ${variant === 'record' ? styles.wrapLow : ''}`}>
      {open && <button type="button" className={styles.scrim} aria-label="닫기" onClick={() => setOpen(false)} />}

      <div className={styles.stack}>
        {/* column-reverse 라서 DOM 맨 앞이 맨 아래로 온다 — 버튼을 먼저 두어 항상 바닥에 고정 */}
        <button
          type="button"
          className={`${styles.fab} ${open ? styles.fabOpen : ''}`}
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? '닫기' : '추가'}
        >
          <span className={`${styles.plus} ${open ? styles.plusOpen : ''}`} />
          {!open && <span className={styles.fabLabel}>추가</span>}
        </button>

        {items.map((item, i) => (
          <button
            key={item.key}
            type="button"
            className={styles.item}
            style={{ transitionDelay: open ? `${i * 30}ms` : '0ms' }}
            data-open={open || undefined}
            onClick={() => go(item.to)}
            tabIndex={open ? 0 : -1}
            aria-hidden={!open}
          >
            <span className={styles.itemIcon}>
              <AssetIcon name={item.icon} size={24} />
            </span>
            <span className={styles.itemLabel}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
