import { useNavigate } from 'react-router-dom';
import { Badge } from '../../components/atoms/Badge';
import { TabBar } from '../../components/molecules/BottomBar';
import {
  DashboardGroup,
  DashboardRow,
  ExpiryCarousel,
  type ExpiryCardData,
  Greeting,
  LogoBar,
  NoticeRow,
  ProgressCard,
  ProgressRow,
  StartRecordCard,
  StatTiles,
} from '../../components/organisms/Dashboard';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { daysUntil } from '../../data/derive';
import { dashboard, objections } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import { landlordHasUnread, useChat } from '../../features/chat/useChat';

/**
 * Figma `2473:4421` 01 홈 - 대시보드 (할 일 중심, 2026-10-09).
 * 이 앱은 월세 장부가 아니라 입주·퇴거 기록으로 원상복구 책임을 가리는 앱이라
 * 수입·수납 블록 없이 인사 → 임대중·세입자 수 → 퇴거 예정 및 이의 → 진행 중인 기록 순서다.
 */
export default function LandlordHome() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const selectTenant = useAppStore((s) => s.selectTenant);
  const tenants = useAppStore((s) => s.tenants);
  const buildings = useAppStore((s) => s.buildings);
  const d = dashboard;

  /* 임차인 대화에 아직 안 본 메시지가 있으면 이의 알림 줄에 빨간 점 */
  const chatUnread = useChat(landlordHasUnread);
  /* 알림 줄마다 그 세입자 상세로 — 눌러서 바로 처리할 수 있어야 알림이다 */
  const openTenant = (id: string) => {
    selectTenant(id);
    navigate(`/landlord/tenants/${id}`);
  };
  /* 만료가 가까운(60일 이내) 계약만, 가까운 순서로 최대 세 장 — 이미 지났으면 "정산 대기", 아니면 D-day.
     한참 남은 계약까지 넣으면 "만료" 카드의 의미가 흐려진다 */
  const expiryCards: ExpiryCardData[] = tenants
    .map((t) => ({ t, left: daysUntil(t.contract.endDate) }))
    .filter((x): x is { t: (typeof tenants)[number]; left: number } => x.left != null && x.left <= 60)
    .sort((a, b) => a.left - b.left)
    .slice(0, 3)
    .map(({ t, left }) => ({
      key: t.id,
      label:
        left < 0 ? '계약 만료 · 정산 대기' : left === 0 ? '오늘 퇴거 · 정산 대기' : `계약 만료 예정 · D-${left}`,
      unit: t.contract.unit,
      name: t.name,
      expiresAt: `${t.contract.endDate}일`,
      onClick: () => openTenant(t.id),
    }));
  /* 이의 건수는 대화 목록과 같은 출처에서 센다 — 따로 적어 둔 숫자(3)가 목록(2명)과 어긋났었다 */
  const objectionCount = Object.keys(objections).length;
  /* 통계는 적어 둔 숫자가 아니라 실제 목록에서 센다 — 세입자를 추가·삭제하면 같이 움직인다.
     임대중 = 계약(가구) 수 / 전체 가구, 총 세입자 수 = 그 집들에 사는 사람 수 합계 */
  const households = buildings.reduce((n, b) => n + b.units, 0);
  const occupants = tenants.reduce((n, t) => n + (t.occupants ?? 1), 0);
  /* 진행 중 목록의 이름 → 세입자 id (목업 데이터라 이름이 겹치지 않는다) */
  const tenantIdOf = (name: string) => tenants.find((t) => t.name === name)?.id;

  return (
    <ScreenLayout
      background="quaternary"
      gutter={false}
      footer={<TabBar role="landlord" active="home" />}
    >
      {/* Figma `2473:4423` 은 로고 · 30 · 인사 — 로고가 떠 보여 16 으로 좁혔다 (이전 홈과 같음) */}
      <LogoBar />
      <div style={{ height: 16 }} />

      <Greeting
        compact
        title={
          <>
            <strong>안녕하세요,</strong>
            <br />
            임대인님의 현황입니다.
          </>
        }
      />

      {/* Figma `2473:4484` 타일 행 위 10 */}
      <div style={{ height: 10 }} />
      <DashboardRow>
        <StatTiles
          tiles={[
            { icon: 'stat-rented', label: '임대중', value: `${tenants.length} 가구`, total: `${households}가구` },
            { icon: 'stat-tenants', label: '총 세입자 수', value: `${occupants}명` },
          ]}
        />
      </DashboardRow>

      {/* 2026-12-14: 홈은 배포판(10/23) 구성으로 되돌리고, 추가 버튼만 지금의 큰 시작 버튼으로 (우하단 「+ 추가」 대신) */}
      <div style={{ height: 12 }} />
      <DashboardRow>
        <StartRecordCard
          title="새 입주 기록 시작하기"
          sub="세입자 등록부터 방 사진까지"
          onClick={() =>
            navigate(
              buildings.length > 1
                ? '/landlord/buildings'
                : `/landlord/buildings/${buildings[0]?.id ?? 'b1'}/tenants/new`,
            )
          }
        />
      </DashboardRow>

      <DashboardGroup title="퇴거 예정 및 이의">
        <DashboardRow>
          {/* 계약이 끝났거나 끝나가는 세입자 — 만료일 순으로 넘겨 본다. 첫 장(정산 대기)이 퇴거 정산 입구 */}
          <ExpiryCarousel cards={expiryCards} />
        </DashboardRow>
        <DashboardRow>
          {/* Figma `2473:4451` — 틴트 박스 없이 짙은 말풍선만 (29px 칸) */}
          <NoticeRow icon="notice-chat" unread={chatUnread} onClick={() => navigate('/landlord/chats')}>
            {objectionCount}건의 임차인 이의가 있어요
          </NoticeRow>
        </DashboardRow>
      </DashboardGroup>

      <DashboardGroup title="진행 중인 기록">
        <DashboardRow>
          <ProgressCard>
            {d.inProgress.map((p) => (
              <ProgressRow
                key={p.name}
                name={p.name}
                unit={p.unit}
                badge={<Badge tone={p.tone}>{p.status}</Badge>}
                onClick={() => {
                  const id = tenantIdOf(p.name);
                  if (id) openTenant(id);
                  else toast('아직 준비 중인 화면이에요');
                }}
              />
            ))}
          </ProgressCard>
        </DashboardRow>
      </DashboardGroup>

      <div style={{ height: 10 }} />
    </ScreenLayout>
  );
}
