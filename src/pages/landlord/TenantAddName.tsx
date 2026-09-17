import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Input } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { WizardBar, WizardBlock } from '../../components/templates/WizardLayout';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';

/** Figma `900:1919` 02 세입자 추가 - 이름·연락처 */
export default function TenantAddName() {
  const { buildingId = 'b1' } = useParams();
  const navigate = useNavigate();
  const draft = useTenantDraft((s) => s.draft);
  const update = useTenantDraft((s) => s.update);

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="세입자 추가하기" />}
      footer={
        <CtaBar>
          <Button
            fullWidth
            disabled={!draft.name.trim()}
            onClick={() => navigate(`/landlord/buildings/${buildingId}/tenants/new/contract`)}
          >
            다음으로
          </Button>
        </CtaBar>
      }
    >
      <WizardBar step={1} total={3} />
      <WizardBlock
        title={
          <>
            세입자의 이름 및 전화번호를
            <br />
            입력해주세요
          </>
        }
      >
        <Field label="이름" variant="form" required>
          {(id) => (
            <Input
              id={id}
              placeholder="이름"
              value={draft.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          )}
        </Field>
        <Field label="전화번호" variant="form">
          {(id) => (
            <Input
              id={id}
              type="tel"
              placeholder="010-0000-0000"
              value={draft.phone}
              onChange={(e) => update({ phone: e.target.value })}
            />
          )}
        </Field>
      </WizardBlock>
    </ScreenLayout>
  );
}
