import { useNavigate } from 'react-router-dom';
import { Avatar } from '../../components/atoms/Primitives';
import { TabBar } from '../../components/molecules/BottomBar';
import { Card, ListRow, Section } from '../../components/molecules/Card';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { ConfirmStage, Role } from '../../types/domain';
import { makeRoomyTenant, ROOMY_TENANT_ID } from './roomyTenant';
import { makeSamplePins } from './samplePins';
import { nowKo, useChat } from '../chat/useChat';

/** UT 때 임차인 확인 상태를 한 단계씩 넘겨 보기 위한 순서와 문구 */
const CONFIRM_STAGES: ConfirmStage[] = ['none', 'sent', 'done'];
const CONFIRM_LABEL: Record<ConfirmStage, string> = {
  none: '요청 전',
  sent: '임차인 확인 대기',
  done: '확인 완료',
};

/**
 * 더보기.
 * Figma 에 아직 안 그려진 화면이라 흐름이 끊기지 않을 만큼만 만들어 뒀다.
 */
export function MoreScreen({ role }: { role: Role }) {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const confirmStage = useAppStore((s) => activeTenant(s).confirm.stage);
  const setConfirmStage = useAppStore((s) => s.setConfirmStage);
  const reset = useAppStore((s) => s.reset);
  const addTenant = useAppStore((s) => s.addTenant);
  const selectTenant = useAppStore((s) => s.selectTenant);
  const hasRoomy = useAppStore((s) => s.tenants.some((t) => t.id === ROOMY_TENANT_ID));
  const setDevPins = useAppStore((s) => s.setDevPins);
  const sendChat = useChat((s) => s.send);
  const samplePinsOn = useAppStore((s) => tenantId in s.devPinBackup);

  const me = role === 'tenant' ? contract.tenantName : contract.landlordName;
  const soon = () => toast('아직 준비 중인 화면이에요');

  return (
    <ScreenLayout
      background="quaternary"
      header={<NavBar title="더보기" large />}
      footer={<TabBar role={role} active="more" />}
    >
      <Section>
        <Card>
          <ListRow
            leading={<Avatar name={me} />}
            title={me}
            sub={role === 'tenant' ? '임차인' : '임대인'}
            chevron
            onClick={soon}
          />
        </Card>
      </Section>

      <Section title="설정">
        <Card>
          <ListRow title="알림 설정" chevron onClick={soon} />
          <ListRow title="이용약관 · 개인정보 처리방침" chevron onClick={soon} />
        </Card>
      </Section>

      {/* 개발 서버에서만 — 배포본(UT 참가자)이 눌러 목업 상태를 바꾸지 못하게 한다 */}
      {import.meta.env.DEV && (
      <Section title="개발용">
        <Card>
          {import.meta.env.VITE_APP_ROLE !== 'tenant' && (
            <ListRow
              title="모션 가이드"
              sub="움직임 설정값 보기 · 눌러서 확인"
              chevron
              onClick={() => navigate('/landlord/dev/motion')}
            />
          )}
          {!import.meta.env.VITE_APP_ROLE && (
            <ListRow
              title={role === 'tenant' ? '임대인 앱으로 이동' : '임차인 앱으로 이동'}
              chevron
              onClick={() => navigate(role === 'tenant' ? '/landlord' : '/tenant/code')}
            />
          )}
          <ListRow
            title="임차인 확인 상태 넘기기"
            sub={`${contract.tenantName} · 탭할 때마다 다음 단계로`}
            trailing={<span>{CONFIRM_LABEL[confirmStage]}</span>}
            onClick={() => {
              const next =
                CONFIRM_STAGES[(CONFIRM_STAGES.indexOf(confirmStage) + 1) % CONFIRM_STAGES.length];
              setConfirmStage(tenantId, next);
              toast(`임차인 확인 상태: ${CONFIRM_LABEL[next]}`);
            }}
          />
          <ListRow
            title="임의 차감 내역"
            sub={`${contract.tenantName} · 퇴거 정산에 파손 차감을 채워요 · 탭해서 켜고 끄기`}
            trailing={<span>{samplePinsOn ? '켜짐' : '꺼짐'}</span>}
            onClick={() => {
              const tenant = activeTenant(useAppStore.getState());
              setDevPins(tenant.id, samplePinsOn ? null : makeSamplePins(tenant));
              toast(samplePinsOn ? '임의 차감 내역을 껐어요 — 원래 상태로 돌렸어요' : '임의 차감 내역을 켰어요');
            }}
          />
          {/* 임대인이 정산 화면에서 "공유하기"를 누른 것과 같은 카드를 대화방에 보내고 그 대화방으로 간다.
              앱 안에서 이동하니 위 임의 차감도 켜진 채로 — 카드를 누르면 정산 화면이 열린다 */}
          <ListRow
            title="대화방에 정산 카드 보내기"
            sub={`${contract.tenantName} · 임대인이 공유한 것처럼 · 카드를 눌러 정산 화면으로`}
            chevron
            onClick={() => {
              const tenant = activeTenant(useAppStore.getState());
              const charged = tenant.pins.filter((p) => p.verdict !== 'no-charge');
              const deduction = charged.reduce((n, p) => n + p.cost, 0);
              sendChat(tenant.id, {
                fromTenant: false,
                who: '나 (임대인)',
                text: '퇴거 정산 결과를 보내드려요. 차감 근거 사진과 함께 확인해 주세요.',
                time: nowKo(),
                settle: {
                  deposit: tenant.contract.deposit,
                  deduction,
                  returned: tenant.contract.deposit - deduction,
                  count: charged.length,
                },
              });
              navigate(role === 'tenant' ? '/tenant/chat/thread' : `/landlord/chats/${tenant.id}/thread`);
            }}
          />
          <ListRow
            title="방 많은 임시 세입자 넣기"
            sub="논현 오피스텔 302호 · 방 9개 · 새로고침하면 사라져요"
            chevron
            onClick={() => {
              if (hasRoomy) selectTenant(ROOMY_TENANT_ID);
              else addTenant(makeRoomyTenant());
              toast('임시 세입자를 넣었어요 — 새로고침하면 사라져요');
              if (role === 'landlord') navigate(`/landlord/tenants/${ROOMY_TENANT_ID}`);
            }}
          />
          <ListRow
            title="입력한 내용 모두 지우기"
            chevron
            onClick={() => {
              reset();
              toast('처음 상태로 돌렸습니다');
            }}
          />
        </Card>
      </Section>
      )}
    </ScreenLayout>
  );
}
