import { useNavigate } from 'react-router-dom';
import { TabBar } from '../../components/molecules/BottomBar';
import {
  DashboardGroup,
  DashboardRow,
  Greeting,
  LogoBar,
  ProgressCard,
  ReplyCard,
  ScheduleRow,
  StartRecordCard,
} from '../../components/organisms/Dashboard';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { daysUntil } from '../../data/derive';
import { objections } from '../../data/mock';
import { useAppStore } from '../../store/appStore';
import { landlordHasUnread, useChat } from '../../features/chat/useChat';

/**
 * Figma `2473:4421` 01 홈 - 대시보드 (할 일 중심, 2026-10-09).
 * 이 앱은 월세 장부가 아니라 입주·퇴거 기록으로 원상복구 책임을 가리는 앱이라
 * 수입·수납 블록 없이 인사 → 답이 필요해요(이의, 있을 때만) → 임대중·세입자 수 → 새 입주 기록 시작 → 퇴거 예정(있을 때만) 순서다.
 * 2026-11-25: 진행 중인 기록 목록·우하단 FAB 를 빼고 큰 시작 버튼 하나로 바꿈.
 */
export default function LandlordHome() {
  const navigate = useNavigate();
  const selectTenant = useAppStore((s) => s.selectTenant);
  const tenants = useAppStore((s) => s.tenants);
  const buildings = useAppStore((s) => s.buildings);

  /* 임차인 대화에 아직 안 본 메시지가 있으면 이의 알림 줄에 빨간 점 */
  const chatUnread = useChat(landlordHasUnread);
  /* 알림 줄마다 그 세입자 상세로 — 눌러서 바로 처리할 수 있어야 알림이다 */
  const openTenant = (id: string) => {
    selectTenant(id);
    navigate(`/landlord/tenants/${id}`);
  };
  /* 만료가 가까운(60일 이내) 계약만, 가까운 순서로 최대 세 장 — 이미 지났으면 "정산 대기", 아니면 D-day.
     한참 남은 계약까지 넣으면 "만료" 카드의 의미가 흐려진다 */
  const expiries = tenants
    .map((t) => ({ t, left: daysUntil(t.contract.endDate) }))
    .filter((x): x is { t: (typeof tenants)[number]; left: number } => x.left != null && x.left <= 60)
    .sort((a, b) => a.left - b.left)
    .slice(0, 3)
    .map(({ t, left }) => ({
      id: t.id,
      name: t.name,
      unit: t.contract.unit,
      /* 날짜 칸: 지났거나 오늘이면 말로, 아니면 월.일 + D-day */
      /* 날짜 칸은 늘 월.일, 아래 줄은 그날까지 남은 정도 — 형식을 한 가지로 */
      when: t.contract.endDate.slice(5),
      sub: left < 0 ? '지남' : left === 0 ? '오늘' : `D-${left}`,
      today: left <= 0,
    }));
  /* 이의 건수는 대화 목록과 같은 출처에서 센다 — 따로 적어 둔 숫자(3)가 목록(2명)과 어긋났었다 */
  const objectionIds = Object.keys(objections);
  const objectionCount = objectionIds.length;
  /* 「정하늘 님 외 1명」 — 누가 기다리는지 이름부터 */
  const firstObjectorT = tenants.find((t) => t.id === objectionIds[0]);
  const firstObjector = firstObjectorT?.name;
  const objectionTitle = firstObjector
    ? `${firstObjector} 님${objectionCount > 1 ? ` 외 ${objectionCount - 1}명` : ''}이 이의를 남겼어요`
    : `임차인 이의가 ${objectionCount}건 있어요`;
  const todayMoveOuts = expiries.filter((e) => e.today).length;
  /* 인사 둘째 줄 — 오늘 할 일 요약. 할 일이 없으면 평범한 인사 */
  const todos = [
    todayMoveOuts > 0 && `오늘 퇴거 ${todayMoveOuts}건`,
    objectionCount > 0 && `답할 이의 ${objectionCount}건`,
  ].filter(Boolean) as string[];
  const summary = todos.length ? `${todos.join(', ')}이 있어요.` : '오늘은 급한 일이 없어요.';
  /* 통계는 적어 둔 숫자가 아니라 실제 목록에서 센다 — 세입자를 추가·삭제하면 같이 움직인다.
     임대중 = 계약(가구) 수 / 전체 가구, 총 세입자 수 = 그 집들에 사는 사람 수 합계 */
  const households = buildings.reduce((n, b) => n + b.units, 0);
  const occupants = tenants.reduce((n, t) => n + (t.occupants ?? 1), 0);

  return (
    <ScreenLayout
      background="quaternary"
      gutter={false}
      footer={<TabBar role="landlord" active="home" />}
    >
      {/* Figma `2473:4423` 은 로고 · 30 · 인사 — 로고가 떠 보여 16 으로 좁혔다 (이전 홈과 같음) */}
      <LogoBar />
      <div style={{ height: 16 }} />

      {/* 인사 = 오늘 요약 + 현황 한 줄. 통계 타일은 지금 할 일과 무관해 한 줄로 낮춤 (2026-11-26) */}
      <Greeting
        compact
        title={
          <>
            <strong>안녕하세요,</strong>
            <br />
            {summary}
          </>
        }
      >
        <b>{households}가구</b> 중 <b>{tenants.length}가구</b> 임대 중 · 세입자 <b>{occupants}명</b>
      </Greeting>

      {/* 위 카드 묶음 — 답이 필요해요(이의, 있을 때만) · 새 입주 기록. 둘 사이 12, 인사와 20 (2026-11-26 간격 정리)
          이의는 일정과 따로 맨 위에 (에어비앤비 호스트 「투데이」 구조),
          새 입주 기록은 퇴거 목록 위 — 목록이 길어져도 밀려 내려가지 않게. 오렌지 큰 면 첫 안 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 10 }}>
        {objectionCount > 0 && (
          <DashboardRow>
            <ReplyCard
              label="답이 필요해요"
              title={objectionTitle}
              sub={firstObjectorT?.contract.unit}
              unread={chatUnread}
              onClick={() => navigate('/landlord/chats')}
            />
          </DashboardRow>
        )}
        <DashboardRow>
          <StartRecordCard
            title="새 입주 기록 시작하기"
            sub="세입자 등록부터 방 사진까지"
            onClick={() => navigate('/landlord/buildings/b1/tenants/new')}
          />
        </DashboardRow>
      </div>

      {/* 퇴거 예정 — 일정이라 날짜가 첫 칸. 60일 안 계약만, 있을 때만 */}
      {expiries.length > 0 && (
        <DashboardGroup title="퇴거 예정">
          <DashboardRow>
            <ProgressCard>
              {expiries.map((e) => (
                <ScheduleRow
                  key={e.id}
                  when={e.when}
                  sub={e.sub}
                  name={e.name}
                  unit={e.unit}
                  onClick={() => openTenant(e.id)}
                />
              ))}
            </ProgressCard>
          </DashboardRow>
        </DashboardGroup>
      )}


      <div style={{ height: 10 }} />
    </ScreenLayout>
  );
}
