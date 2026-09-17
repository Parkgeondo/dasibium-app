import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar, TabBar } from '../../components/molecules/BottomBar';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import {
  AddBuildingCard,
  BuildingCard,
  SearchBox,
} from '../../components/molecules/BuildingCard';
import { AddFab } from '../../components/organisms/AddFab';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { buildingStats } from '../../data/derive';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import styles from './BuildingList.module.css';

/** Figma `900:1802` 03 건물 목록 - 등록 후 (비어있을 때는 `900:1893`) */
export default function BuildingList() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const buildings = useAppStore((s) => s.buildings);
  const tenants = useAppStore((s) => s.tenants);
  const removeBuilding = useAppStore((s) => s.removeBuilding);
  /* 제목 옆 "삭제"를 누르면 고르는 중으로 바뀐다 (Figma `2009:3359`) */
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  const empty = buildings.length === 0;
  /* 고를 게 없으면 "삭제"를 내보내지 않는다 */
  const canSelect = !empty;
  const losingTenants = tenants.filter((t) => selected.includes(t.buildingId)).length;

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((k) => k !== id) : [...prev, id]));

  const leaveSelectMode = () => {
    setSelectMode(false);
    setSelected([]);
  };

  const confirmRemove = () => {
    selected.forEach(removeBuilding);
    setConfirming(false);
    toast(`건물 ${selected.length}개를 삭제했습니다`);
    leaveSelectMode();
  };

  return (
    <ScreenLayout
      background="quaternary"
      gutter={false}
      header={
        <div className={styles.header}>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>건물</h1>
            {canSelect && (
              <button
                type="button"
                className={styles.headerAction}
                onClick={() => (selectMode ? leaveSelectMode() : setSelectMode(true))}
              >
                {selectMode ? '취소' : '삭제'}
              </button>
            )}
          </div>
          <SearchBox
            placeholder="건물 및 세입자 검색"
            onClick={() => toast('검색은 아직 준비 중이에요')}
          />
        </div>
      }
      footer={
        selectMode ? (
          <CtaBar>
            <Button fullWidth disabled={selected.length === 0} onClick={() => setConfirming(true)}>
              {selected.length}개 삭제
            </Button>
          </CtaBar>
        ) : (
          <TabBar role="landlord" active="building" />
        )
      }
      floating={selectMode ? undefined : <AddFab />}
    >
      <div className={styles.list}>
        {buildings.map((b) => (
          <BuildingCard
            key={b.id}
            building={b}
            stats={buildingStats(b, tenants)}
            selectMode={selectMode}
            selected={selected.includes(b.id)}
            onClick={() =>
              selectMode ? toggle(b.id) : navigate(`/landlord/buildings/${b.id}`)
            }
          />
        ))}
        {/* 건물이 하나라도 있으면 우하단 추가 버튼(FAB)이 담당하고, 없을 때만 목록에 진입점을 둔다 */}
        {empty && <AddBuildingCard onClick={() => navigate('/landlord/buildings/new')} />}
      </div>

      <BottomSheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`건물 ${selected.length}개를 삭제할까요?`}
        footer={
          <>
            <Button design="lineGray" onClick={() => setConfirming(false)}>
              취소
            </Button>
            <Button className={styles.danger} onClick={confirmRemove}>
              삭제하기
            </Button>
          </>
        }
      >
        <p className={styles.sheetText}>
          {losingTenants > 0
            ? `세입자 ${losingTenants}명과 그동안의 기록도 함께 지워져요. 되돌릴 수 없어요.`
            : '한 번 지우면 되돌릴 수 없어요.'}
        </p>
      </BottomSheet>
    </ScreenLayout>
  );
}
