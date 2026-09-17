import { useRef, useState } from 'react';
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
  const nameRef = useRef<HTMLInputElement>(null);
  /* CTA 는 항상 눌리게 두고, 누른 뒤에 빠진 걸 그 자리에서 알려준다 */
  const [tried, setTried] = useState(false);
  const nameMissing = !draft.name.trim();
  const nameError = tried && nameMissing ? '세입자 이름을 입력해 주세요' : undefined;

  const next = () => {
    if (nameMissing) {
      setTried(true);
      nameRef.current?.focus();
      return;
    }
    navigate(`/landlord/buildings/${buildingId}/tenants/new/contract`);
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="세입자 추가하기" />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={next}>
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
        <Field label="이름" required error={nameError}>
          {(id, describedBy) => (
            <Input
              ref={nameRef}
              id={id}
              name="tenantName"
              autoComplete="name"
              placeholder="예: 홍길동"
              value={draft.name}
              invalid={!!nameError}
              aria-describedby={describedBy}
              onChange={(e) => update({ name: e.target.value })}
            />
          )}
        </Field>
        <Field label="전화번호" help="확인 요청 링크를 보낼 번호예요">
          {(id, describedBy) => (
            <Input
              id={id}
              name="tenantPhone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="예: 010-1234-5678"
              value={draft.phone}
              aria-describedby={describedBy}
              onChange={(e) => update({ phone: e.target.value })}
            />
          )}
        </Field>
      </WizardBlock>
    </ScreenLayout>
  );
}
