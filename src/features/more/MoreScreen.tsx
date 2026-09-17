import { useNavigate } from 'react-router-dom';
import { Avatar } from '../../components/atoms/Primitives';
import { TabBar } from '../../components/molecules/BottomBar';
import { Card, ListRow, Section } from '../../components/molecules/Card';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { ConfirmStage, Role } from '../../types/domain';

/** UT 때 임차인 확인 상태를 한 단계씩 넘겨 보기 위한 순서와 문구 */
const CONFIRM_STAGES: ConfirmStage[] = ['none', 'sent', 'done'];
const CONFIRM_LABEL: Record<ConfirmStage, string> = {
  none: '요청 전',
  sent: '상태 작성 중',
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

  const me = role === 'tenant' ? contract.tenantName : contract.landlordName;
  const soon = () => toast('아직 준비 중인 화면이에요');

  return (
    <ScreenLayout
      background="quaternary"
      header={<NavBar title="더보기" back={false} />}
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
          <ListRow title="원상 복구 기준 관리" chevron onClick={soon} />
          <ListRow title="이용약관 · 개인정보 처리방침" chevron onClick={soon} />
        </Card>
      </Section>

      <Section title="개발용">
        <Card>
          <ListRow
            title={role === 'tenant' ? '임대인 앱으로 이동' : '임차인 앱으로 이동'}
            chevron
            onClick={() => navigate(role === 'tenant' ? '/landlord' : '/tenant/code')}
          />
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
            title="입력한 내용 모두 지우기"
            chevron
            onClick={() => {
              reset();
              toast('처음 상태로 돌렸습니다');
            }}
          />
        </Card>
      </Section>
    </ScreenLayout>
  );
}
