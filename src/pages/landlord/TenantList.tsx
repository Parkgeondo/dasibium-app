import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { CtaBar, TabBar } from '../../components/molecules/BottomBar';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { AddBuildingCard } from '../../components/molecules/BuildingCard';
import { EmptyState } from '../../components/molecules/EmptyState';
import { NavBar } from '../../components/molecules/NavBar';
import { SearchBox } from '../../components/molecules/SearchBox';
import { TenantCard } from '../../components/molecules/TenantCard';
import { AddFab } from '../../components/organisms/AddFab';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { tenantStatus } from '../../data/derive';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';
import { useDragScroll } from '../../hooks/useDragScroll';
import { useSearchQuery } from '../../hooks/useSearchQuery';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import type { TenantStatus } from '../../types/domain';
import { matchesQuery } from '../../utils/search';
import styles from './TenantList.module.css';
import { Stagger } from '../../components/molecules/Stagger';

/** 목록 상단 필터 칩 — 상태 뱃지와 같은 순서(기록 → 확인 → 퇴거). 개수는 실제 세입자로 센다 */
const FILTERS: Array<'전체' | TenantStatus> = [
  '전체',
  '기록 전',
  '기록 중',
  '임차인 확인 대기',
  '임차인 확인 완료',
  '정산 대기',
];

/** Figma `900:2080` 05 세입자 목록 - 등록 후 (비어있을 때는 `900:2043`) */
export default function TenantList() {
  const { buildingId = 'b1' } = useParams();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const resetDraft = useTenantDraft((s) => s.reset);
  const buildings = useAppStore((s) => s.buildings);
  const allTenants = useAppStore((s) => s.tenants);
  const selectTenant = useAppStore((s) => s.selectTenant);
  const removeTenant = useAppStore((s) => s.removeTenant);
  const [filter, setFilter] = useState<'전체' | TenantStatus>('전체');
  const [query, setQuery] = useSearchQuery();
  /* 타이틀 바 "삭제"를 누르면 고르는 중으로 바뀐다 (건물 목록과 같은 방식) */
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const filterRow = useDragScroll<HTMLDivElement>();

  const building = buildings.find((b) => b.id === buildingId) ?? buildings[0];
  const tenants = allTenants.filter((t) => t.buildingId === building.id);
  const empty = tenants.length === 0;
  /* 검색어로 먼저 거르고 그 안에서 칩으로 한 번 더 — 칩 옆 개수도 검색 결과 기준 */
  const found = tenants.filter((t) => matchesQuery(query, t.name, t.unit));
  const shown =
    filter === '전체' ? found : found.filter((t) => tenantStatus(t).label === filter);
  const countOf = (f: '전체' | TenantStatus) =>
    f === '전체' ? found.length : found.filter((t) => tenantStatus(t).label === f).length;
  const losingPhotos = tenants
    .filter((t) => selected.includes(t.id))
    .reduce((n, t) => n + t.items.reduce((m, i) => m + i.photos.length, 0), 0);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((k) => k !== id) : [...prev, id]));

  const leaveSelectMode = () => {
    setSelectMode(false);
    setSelected([]);
  };

  const confirmRemove = () => {
    selected.forEach(removeTenant);
    setConfirming(false);
    toast(`세입자 ${selected.length}명을 삭제했습니다`);
    leaveSelectMode();
  };

  const startAdd = () => {
    resetDraft();
    navigate(`/landlord/buildings/${buildingId}/tenants/new`);
  };

  /* 상세 아래 화면들이 전부 "현재 세입자"를 보므로 들어가기 전에 먼저 골라 둔다 */
  const openTenant = (id: string) => {
    selectTenant(id);
    navigate(`/landlord/tenants/${id}`);
  };

  return (
    <ScreenLayout
      background="quaternary"
      gutter={false}
      header={
        <NavBar
          title={<><b>{building.name} </b>세입자 목록</>}
          action={empty ? undefined : selectMode ? '취소' : '삭제'}
          onAction={() => (selectMode ? leaveSelectMode() : setSelectMode(true))}
        />
      }
      footer={
        selectMode ? (
          <CtaBar>
            <Button fullWidth disabled={selected.length === 0} onClick={() => setConfirming(true)}>
              {selected.length}명 삭제
            </Button>
          </CtaBar>
        ) : (
          <TabBar role="landlord" active="building" />
        )
      }
      floating={selectMode ? undefined : <AddFab />}
    >
      <div className={styles.searchBlock}>
        <SearchBox
          value={query}
          onChange={setQuery}
          placeholder={empty ? '건물 및 세입자 검색' : '찾고자 하는 세입자 이름을 검색하세요'}
        />
        {/* 세입자가 없으면 거를 것도 없으니 칩 줄을 감춘다 (Figma `900:2043`) */}
        {!empty && (
          <div className={styles.filters} ref={filterRow.ref} {...filterRow.dragProps}>
            {FILTERS.map((f) => (
              <Chip key={f} selected={filter === f} count={countOf(f)} onClick={() => setFilter(f)}>
                {f}
              </Chip>
            ))}
          </div>
        )}
      </div>

      <Stagger className={styles.list}>
        {shown.map((t) => (
          <TenantCard
            key={t.id}
            tenant={t}
            selectMode={selectMode}
            selected={selected.includes(t.id)}
            onClick={() => (selectMode ? toggle(t.id) : openTenant(t.id))}
          />
        ))}
        {/* 세입자가 없을 때만 목록 끝에 추가 진입점을 둔다 — 있을 땐 우하단 추가 버튼(FAB)이 대신한다 (Figma `900:2080`) */}
        {empty && <AddBuildingCard label="세입자 추가하기" onClick={startAdd} />}
        {!empty && shown.length === 0 && (
          <EmptyState
            title={query ? `'${query}'에 맞는 세입자가 없어요` : `${filter} 세입자가 없어요`}
            description={query ? '이름이나 호수로 찾아보세요' : undefined}
            actionLabel={query ? '검색어 지우기' : undefined}
            onAction={() => setQuery('')}
          />
        )}
      </Stagger>

      <BottomSheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`세입자 ${selected.length}명을 삭제할까요?`}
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
          {losingPhotos > 0
            ? `계약 정보와 입주 기록 사진 ${losingPhotos}장이 함께 지워져요. 되돌릴 수 없어요.`
            : '한 번 지우면 되돌릴 수 없어요.'}
        </p>
      </BottomSheet>
    </ScreenLayout>
  );
}
