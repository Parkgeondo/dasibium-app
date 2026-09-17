import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Input, ReadonlyField } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { FieldPair, WizardBar, WizardBlock } from '../../components/templates/WizardLayout';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';

/** Figma `900:1948` 03 세입자 추가 - 계약 조건 */
export default function TenantAddContract() {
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
            onClick={() => navigate(`/landlord/buildings/${buildingId}/tenants/new/room`)}
          >
            다음으로
          </Button>
        </CtaBar>
      }
    >
      <WizardBar step={2} total={3} />
      <WizardBlock
        title={
          <>
            세입자의 계약 조건을
            <br />
            입력해 주세요
          </>
        }
      >
        <Field label="건물" variant="form">
          {() => <ReadonlyField>{draft.building}</ReadonlyField>}
        </Field>
        <Field label="호실" variant="form">
          {(id) => (
            <Input
              id={id}
              placeholder="예: 102동 201호"
              value={draft.unit}
              onChange={(e) => update({ unit: e.target.value })}
            />
          )}
        </Field>

        <FieldPair>
          <Field label="월세 (만원)" variant="form">
            {(id) => (
              <Input
                id={id}
                type="number"
                inputMode="numeric"
                placeholder="85"
                value={draft.rent}
                onChange={(e) => update({ rent: e.target.value })}
              />
            )}
          </Field>
          <Field label="보증금 (만원)" variant="form">
            {(id) => (
              <Input
                id={id}
                type="number"
                inputMode="numeric"
                placeholder="5000"
                value={draft.deposit}
                onChange={(e) => update({ deposit: e.target.value })}
              />
            )}
          </Field>
        </FieldPair>

        <Field label="계약 종료일" variant="form">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={draft.endDate}
              onChange={(e) => update({ endDate: e.target.value })}
            />
          )}
        </Field>
      </WizardBlock>
    </ScreenLayout>
  );
}
