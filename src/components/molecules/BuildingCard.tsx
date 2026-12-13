import { AssetIcon } from '../atoms/AssetIcon';
import type { AssetIconName } from '../atoms/AssetIcon';
import { Icon } from '../atoms/Icon';
import type { BuildingStats } from '../../data/derive';
import type { Building } from '../../types/domain';
import styles from './BuildingCard.module.css';
import { Pressable } from '../atoms/Pressable';

/** Figma `915:3019` building-status-card */
export function BuildingCard({
  building,
  stats,
  onClick,
  selectMode = false,
  selected = false,
}: {
  building: Building;
  /** 세입자 목록에서 계산한 임대중·만료 임박·공실·점유율 (`buildingStats`) */
  stats: BuildingStats;
  onClick?: () => void;
  /** 삭제할 건물을 고르는 중 — 누르면 들어가는 대신 선택된다 */
  selectMode?: boolean;
  selected?: boolean;
}) {
  const b = building;
  const pct = (n: number) => (b.units ? (n / b.units) * 100 : 0);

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

      <span className={styles.body}>
        <span className={styles.head}>
          <span className={styles.titleGroup}>
            <span className={styles.name}>{b.name}</span>
            <span className={styles.count}>총 {b.units}가구</span>
          </span>
          <span className={styles.occupancy}>점유 {stats.occupancy}%</span>
        </span>

        {/* 임대중은 남는 폭을 다 쓰고, 만료 임박·공실은 가구 수 비율만큼 */}
        {/* 처음 그려질 때 왼쪽부터 차오른다 */}
        <span className={styles.bar} data-motion="grow">
          {stats.rented > 0 && <span className={styles.rented} style={{ flex: 1 }} />}
          {stats.expiring > 0 && (
            <span className={styles.expiring} style={{ width: `${pct(stats.expiring)}%` }} />
          )}
          <span
            className={styles.vacant}
            style={stats.rented > 0 ? { width: `${pct(stats.vacant)}%` } : { flex: 1 }}
          />
        </span>

        <span className={styles.legend}>
          <span className={styles.legendItem}>
            <AssetIcon name="dot-rented" size={8} />
            <span className={styles.legendText}>
              임대중<em>{stats.rented}</em>
            </span>
          </span>
          <span className={styles.legendItem}>
            <AssetIcon name="dot-expiring" size={8} />
            <span className={styles.legendText}>
              만료 임박<em>{stats.expiring}</em>
            </span>
          </span>
          <span className={styles.legendItem}>
            <AssetIcon name="dot-vacant" size={8} />
            <span className={styles.legendText}>
              공실<em>{stats.vacant}</em>
            </span>
          </span>
        </span>
      </span>

      {/* 고르는 중에는 "들어가기" 화살표를 감춘다 */}
      {!selectMode && <AssetIcon name="chevron-row" size={31} />}
    </Pressable>
  );
}

/** Figma `900:1901` 건물 추가하기 — 점선 카드 */
export function AddBuildingCard({
  label = '건물 추가하기',
  onClick,
}: {
  label?: string;
  onClick?: () => void;
}) {
  return (
    <Pressable feedback="card" className={styles.addCard} onClick={onClick}>
      <span className={styles.addIcon}>
        <AssetIcon name="add-house" width={22} height={22.158} className={styles.house} />
        <AssetIcon name="add-plus" size={7} className={styles.plus} />
      </span>
      {label}
    </Pressable>
  );
}

/** 같은 점선 카드에 다른 아이콘을 끼운 것 (이미지 추가하기 등) */
export function DashedAddCard({
  icon,
  label,
  onClick,
}: {
  icon: AssetIconName;
  label: string;
  onClick?: () => void;
}) {
  return (
    <Pressable feedback="card" className={styles.addCard} onClick={onClick}>
      <AssetIcon name={icon} width={25} height={21} />
      {label}
    </Pressable>
  );
}
