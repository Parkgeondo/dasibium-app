import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar, TabBar } from '../../components/molecules/BottomBar';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { AddBuildingCard, BuildingCard } from '../../components/molecules/BuildingCard';
import { EmptyState } from '../../components/molecules/EmptyState';
import { NavBar } from '../../components/molecules/NavBar';
import { SearchBox } from '../../components/molecules/SearchBox';
import { TenantCard } from '../../components/molecules/TenantCard';
import { AddFab } from '../../components/organisms/AddFab';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { buildingStats } from '../../data/derive';
import { useSearchQuery } from '../../hooks/useSearchQuery';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import { matchesQuery } from '../../utils/search';
import styles from './BuildingList.module.css';
import { Stagger } from '../../components/molecules/Stagger';

/** Figma `2149:3780` 03 건물 목록 - 등록 후 (비어있을 때는 `900:1893`) */
export default function BuildingList() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const buildings = useAppStore((s) => s.buildings);
  const tenants = useAppStore((s) => s.tenants);
  const removeBuilding = useAppStore((s) => s.removeBuilding);
  const selectTenant = useAppStore((s) => s.selectTenant);
  const [query, setQuery] = useSearchQuery();
  /* 제목 옆 "삭제"를 누르면 고르는 중으로 바뀐다 (Figma `2009:3359`) */
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  const empty = buildings.length === 0;
  /* 고를 게 없으면 "삭제"를 내보내지 않는다 */
  const canSelect = !empty;
  const losingTenants = tenants.filter((t) => selected.includes(t.buildingId)).length;

  /* 검색 중이면 건물은 이름으로, 세입자는 이름·호수로 찾는다.
     세입자는 여러 건물에 흩어져 있으니 건물별로 묶어 어느 건물 사람인지 보이게 한다.
     건물을 고르는 중(삭제)에는 세입자 결과를 내보내지 않는다 */
  const searching = query.trim() !== '';
  const shownBuildings = buildings.filter((b) => matchesQuery(query, b.name));
  const tenantGroups =
    searching && !selectMode
      ? buildings
          .map((b) => ({
            building: b,
            tenants: tenants.filter(
              (t) => t.buildingId === b.id && matchesQuery(query, t.name, t.unit),
            ),
          }))
          .filter((g) => g.tenants.length > 0)
      : [];
  const noResult = searching && shownBuildings.length === 0 && tenantGroups.length === 0;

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
        <>
          {/* Figma `2149:3956` Title Bar — 탭 첫 화면(대화·더보기)과 같이 왼쪽 큰 제목, 뒤로 가기 없음 */}
          <NavBar
            large
            title="건물"
            action={canSelect ? (selectMode ? '취소' : '삭제') : undefined}
            onAction={() => (selectMode ? leaveSelectMode() : setSelectMode(true))}
          />
          <div className={styles.searchBlock}>
            <SearchBox value={query} onChange={setQuery} placeholder="건물 및 세입자 검색" />
          </div>
        </>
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
      <Stagger className={styles.list}>
        {searching && shownBuildings.length > 0 && tenantGroups.length > 0 && (
          <h2 className={styles.sectionLabel}>건물 {shownBuildings.length}</h2>
        )}
        {shownBuildings.map((b) => (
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

        {tenantGroups.map((g) => (
          <section key={g.building.id} className={styles.group}>
            <h2 className={styles.sectionLabel}>
              {g.building.name} 세입자 {g.tenants.length}
            </h2>
            {g.tenants.map((t) => (
              <TenantCard
                key={t.id}
                tenant={t}
                onClick={() => {
                  /* 세입자 목록과 같이 — 상세 아래 화면들이 "현재 세입자"를 본다 */
                  selectTenant(t.id);
                  navigate(`/landlord/tenants/${t.id}`);
                }}
              />
            ))}
          </section>
        ))}

        {noResult && (
          <EmptyState
            title={`'${query}'에 맞는 건물이나 세입자가 없어요`}
            description="건물 이름, 세입자 이름, 호수로 찾아보세요"
            actionLabel="검색어 지우기"
            onAction={() => setQuery('')}
          />
        )}
      </Stagger>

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
