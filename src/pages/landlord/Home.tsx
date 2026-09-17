import { useNavigate } from 'react-router-dom';
import { Badge } from '../../components/atoms/Badge';
import { AddFab } from '../../components/organisms/AddFab';
import { TabBar } from '../../components/molecules/BottomBar';
import {
  CollectionCard,
  DashboardGroup,
  DashboardRow,
  ExpiryCard,
  HeroEarnings,
  NoticeRow,
  ProgressCard,
  ProgressRow,
  StatTiles,
} from '../../components/organisms/Dashboard';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { contract, dashboard } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';

/** Figma `1879:3439` 01 홈 - 대시보드 (소제목 그룹핑) */
export default function LandlordHome() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const selectTenant = useAppStore((s) => s.selectTenant);
  const d = dashboard;

  /* 홈의 알림·진행 중 줄은 전부 박건도(t1) 것이다 */
  const openFirstTenant = () => {
    selectTenant('t1');
    navigate('/landlord/tenants/t1');
  };

  return (
    <ScreenLayout
      background="quaternary"
      gutter={false}
      footer={<TabBar role="landlord" active="home" />}
      floating={<AddFab />}
    >
      {/* 상태바 아래 24px 여백 */}
      <div style={{ height: 24 }} />

      <HeroEarnings label="이번 달 총 수익" amount={d.monthlyIncome} />

      <DashboardGroup title="확인이 필요한 항목">
        <DashboardRow>
          <ExpiryCard
            label="계약 만료 임박"
            unit={d.expiringSoon.unit}
            name={d.expiringSoon.name}
            expiresAt={d.expiringSoon.expiresAt}
            onClick={() => toast('아직 준비 중인 화면이에요')}
          />
        </DashboardRow>
        <DashboardRow>
          <NoticeRow icon="notice-agree" onClick={openFirstTenant}>
            {contract.tenantName}님이 입주 기록에 동의했습니다
          </NoticeRow>
        </DashboardRow>
        <DashboardRow>
          <NoticeRow icon="notice-chat" tinted onClick={() => navigate('/landlord/chats')}>
            {d.objectionCount}건의 임차인 이의가 있어요
          </NoticeRow>
        </DashboardRow>
      </DashboardGroup>

      <DashboardGroup title="현황 한눈에 보기">
        <DashboardRow>
          <CollectionCard
            rate={d.collectionRate}
            title="6월 수납 현황"
            collected={d.collected}
            uncollected={d.uncollected}
          />
        </DashboardRow>
        <DashboardRow>
          <StatTiles
            tiles={[
              {
                icon: 'stat-rented',
                label: '임대중',
                value: `${d.households}가구 중 ${d.rented}개`,
              },
              { icon: 'stat-tenants', label: '세입자 수', value: `${d.tenants}명` },
              { icon: 'stat-deposit', label: '총 보증금', value: d.totalDeposit },
              { icon: 'stat-income', label: '총 수익', value: d.totalIncome },
            ]}
          />
        </DashboardRow>
      </DashboardGroup>

      <DashboardGroup title="진행 중인 기록">
        <DashboardRow>
          <ProgressCard>
            {d.inProgress.map((p, i) => (
              <ProgressRow
                key={p.name}
                name={p.name}
                unit={p.unit}
                badge={<Badge tone={p.tone}>{p.status}</Badge>}
                onClick={i === 0 ? openFirstTenant : () => toast('아직 준비 중인 화면이에요')}
              />
            ))}
          </ProgressCard>
        </DashboardRow>
      </DashboardGroup>

      <div style={{ height: 10 }} />
    </ScreenLayout>
  );
}
