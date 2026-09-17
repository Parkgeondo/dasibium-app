import { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/atoms/Badge';
import { Button } from '../../components/atoms/Button';
import { Divider, InfoRow } from '../../components/atoms/Primitives';
import { CtaBar } from '../../components/molecules/BottomBar';
import { DashedAddCard } from '../../components/molecules/BuildingCard';
import { NavBar } from '../../components/molecules/NavBar';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins } from '../../data/derive';
import { activeTenant, tenantById, useAppStore } from '../../store/appStore';
import { formatWon, shortUnit } from '../../utils/format';
import styles from './TenantDetail.module.css';

/**
 * Figma 02 세입자 상세 - 입주 사진 후 (퇴거 정산 시작).
 * "임차인 확인 상태" 블록은 확인 요청 단계에 따라 세 모습을 갖는다.
 *   요청 전 `2088:3663` → 작성 중 `900:3115` → 확인 완료 `2082:3431`
 */
export default function TenantDetail() {
  const { tenantId } = useParams();
  const navigate = useNavigate();
  const found = useAppStore((s) => tenantById(s, tenantId));
  const tenant = useAppStore((s) => tenantById(s, tenantId) ?? activeTenant(s));
  const currentTenantId = useAppStore((s) => s.currentTenantId);
  const selectTenant = useAppStore((s) => s.selectTenant);
  const { contract, items, confirm } = tenant;
  /* 도면 위 핀 = 위치가 찍힌 입주 기록 사진 */
  const pins = photoPins(items);

  /* 주소로 바로 들어온 경우에도 아래 화면들(기록·정산·대화)이 이 세입자를 보게 맞춘다 */
  useEffect(() => {
    if (tenant.id !== currentTenantId) selectTenant(tenant.id);
  }, [tenant.id, currentTenantId, selectTenant]);

  const photoCount = items.reduce((n, i) => n + i.photos.length, 0);
  /* 입주 사진을 한 장도 안 찍었으면 요약도 정산도 아직 열리지 않는다 (Figma `900:3080`) */
  const recorded = photoCount > 0;

  /* 지워졌거나 없는 세입자 주소로 들어오면 빈 껍데기 대신 목록으로 돌려보낸다 */
  if (tenantId && !found) return <Navigate to="/landlord/buildings" replace />;

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="세입자 상세" />}
      footer={
        <CtaBar>
          <Button fullWidth disabled={!recorded} onClick={() => navigate('/landlord/exit')}>
            퇴거 비교 정산 시작
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        <RoomMap
          pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h }))}
          expandable
        />

        <section className={styles.block}>
          <h2 className={styles.blockTitle}>계약 기본 정보</h2>
          <div className={styles.rows}>
            <InfoRow label="임차인">{contract.tenantName}</InfoRow>
            <InfoRow label="주소">
              {contract.address} {shortUnit(contract.unit)}
            </InfoRow>
            <InfoRow label="계약 기간">
              {contract.startDate} – {contract.endDate}
            </InfoRow>
            <InfoRow label="보증금">{formatWon(contract.deposit)}</InfoRow>
            <InfoRow label="월세">{formatWon(contract.monthlyRent)}</InfoRow>
          </div>
        </section>

        <Divider thick />

        <section className={`${styles.block} ${styles.blockTight} ${styles.summaryBlock}`}>
          <div className={styles.block} style={{ padding: 0, gap: 20 }}>
            <h2 className={styles.blockTitle}>입주 기록 요약</h2>
            {recorded ? (
              <div className={styles.rows}>
                <InfoRow label="기록 일시" secondary>
                  {contract.moveInRecordedAt}
                </InfoRow>
                <InfoRow label="사진 수" secondary>
                  {photoCount}장
                </InfoRow>
              </div>
            ) : (
              <DashedAddCard
                icon="add-image"
                label="이미지 추가하기"
                onClick={() => navigate('/landlord/records')}
              />
            )}
          </div>
          {recorded && (
            <Button
              design="lineGray"
              size="lg"
              fullWidth
              onClick={() => navigate('/landlord/records')}
            >
              입주 기록 확인하기
            </Button>
          )}
        </section>

        <Divider thick />

        {recorded && (
          <>
            <section className={`${styles.block} ${styles.blockTight}`}>
              <div className={styles.statusHead}>
                <span className={styles.statusText}>
                  <b>임차인 확인 상태</b>
                  {confirm.stage === 'sent' && <span>{confirm.sentAt}에 링크를 보냈어요</span>}
                  {confirm.stage === 'done' && <span>{confirm.doneAt}에 확인을 마쳤어요</span>}
                </span>
                {confirm.stage === 'sent' && <Badge tone="warn">임차인 확인 대기</Badge>}
                {confirm.stage === 'done' && <Badge tone="success">임차인 확인 완료</Badge>}
              </div>
              {/* 한 번 보내고 나면 다시 보낼 수 없다 — Figma 비활성 `2082:3477` */}
              <Button
                design="lineGray"
                size="lg"
                fullWidth
                disabled={confirm.stage !== 'none'}
                onClick={() => navigate(`/landlord/tenants/${tenant.id}/send-link`)}
              >
                확인 요청 보내기
              </Button>
            </section>

            <Divider thick />
          </>
        )}
      </div>
    </ScreenLayout>
  );
}
