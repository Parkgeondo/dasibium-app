import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AssetIcon, type AssetIconName } from '../atoms/AssetIcon';
import styles from './AddFab.module.css';
import { Pressable } from '../atoms/Pressable';

interface FabItem {
  key: string;
  icon: AssetIconName;
  label: string;
  /** 눌렀을 때 갈 곳. 화면에서 시트를 여는 항목은 대신 onClick 을 받는다 */
  to?: string;
  onClick?: () => void;
}

/* 기본은 건물·세입자 추가만 — 항목 추가는 입주 상태 기록 화면에서만 단독으로 노출한다 */
const DEFAULT_ITEMS: FabItem[] = [
  { key: 'tenant', icon: 'fab-tenant', label: '세입자 추가', to: '/landlord/buildings/b1/tenants/new' },
  { key: 'building', icon: 'fab-building', label: '건물 추가', to: '/landlord/buildings/new' },
];

const RECORD_ITEMS: FabItem[] = [
  { key: 'record', icon: 'fab-item', label: '사진 찍어 추가', to: '/landlord/records/new/camera' },
];

interface AddFabProps {
  /** 'record' 면 입주 상태 기록 화면용 — 항목 추가 하나만 보여주고, 하단 탭바가 없는
   * 만큼 버튼을 더 아래로 내린다 */
  variant?: 'default' | 'record';
  /** 주면 "이름만 먼저 만들기" 줄이 하나 더 붙는다 (입주 상태 기록 화면) */
  onCreateItem?: () => void;
}

/**
 * 홈 화면 우하단 "추가" 플로팅 버튼. Figma `Add Button` 컴포넌트(`1976:4439`,
 * Property=Close/Open) 그대로 — 닫힘 = 파란(브랜드) 필 "+ 추가", 열림 = 항목/건물/
 * 세입자 추가 줄(흰 필)이 아래→위로 펼쳐지고 버튼 자체는 흰 원 안의 X 로 바뀐다.
 */
export function AddFab({ variant = 'default', onCreateItem }: AddFabProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const base = variant === 'record' ? RECORD_ITEMS : DEFAULT_ITEMS;
  const items: FabItem[] = onCreateItem
    ? [
        ...base,
        /* 사진은 나중에 — 빠진 항목의 이름만 먼저 세워 둘 때 */
        { key: 'blank', icon: 'fab-text', label: '항목 이름만 만들기', onClick: onCreateItem },
      ]
    : base;

  const run = (item: FabItem) => {
    setOpen(false);
    if (item.onClick) item.onClick();
    else if (item.to) navigate(item.to);
  };

  return (
    <div className={`${styles.wrap} ${variant === 'record' ? styles.wrapLow : ''}`}>
      {open && <button type="button" className={styles.scrim} aria-label="닫기" onClick={() => setOpen(false)} />}

      <div className={styles.stack}>
        {/* column-reverse 라서 DOM 맨 앞이 맨 아래로 온다 — 버튼을 먼저 두어 항상 바닥에 고정 */}
        <Pressable
          feedback="button"
          className={`${styles.fab} ${open ? styles.fabOpen : ''}`}
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? '닫기' : '추가'}
        >
          <span className={`${styles.plus} ${open ? styles.plusOpen : ''}`} />
          {!open && <span className={styles.fabLabel}>추가</span>}
        </Pressable>

        {items.map((item, i) => (
          <Pressable
            feedback="button"
            key={item.key}
            className={styles.item}
            style={{ transitionDelay: open ? `${i * 30}ms` : '0ms' }}
            data-open={open || undefined}
            onClick={() => run(item)}
            tabIndex={open ? 0 : -1}
            aria-hidden={!open}
          >
            <span className={styles.itemIcon}>
              <AssetIcon name={item.icon} size={24} />
            </span>
            <span className={styles.itemLabel}>{item.label}</span>
          </Pressable>
        ))}
      </div>
    </div>
  );
}
