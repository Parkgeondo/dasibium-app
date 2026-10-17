import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { Field, Input } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { ChipRow, WizardBar, WizardBlock } from '../../components/templates/WizardLayout';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';

/** 총 인원 선택지 — 마지막 칸 "4명 이상"을 고르면 숫자 칸이 열려 정확한 인원을 적는다 */
const OCCUPANTS = [1, 2, 3, 4] as const;
const MANY = 4;
const MAX_OCCUPANTS = 20;

/** Figma `900:1919` 02 세입자 추가 - 이름·연락처 */
export default function TenantAddName() {
  const { buildingId = 'b1' } = useParams();
  const navigate = useNavigate();
  const draft = useTenantDraft((s) => s.draft);
  const update = useTenantDraft((s) => s.update);
  const nameRef = useRef<HTMLInputElement>(null);
  const manyRef = useRef<HTMLInputElement>(null);
  /* "4명 이상" 숫자 칸의 글자 — 비우는 중에도 칸이 닫히지 않게 저장값(occupants)과 따로 든다 */
  const [manyText, setManyText] = useState(draft.occupants >= MANY ? String(draft.occupants) : '');
  const many = draft.occupants >= MANY;
  /* CTA 는 항상 눌리게 두고, 누른 뒤에 빠진 걸 그 자리에서 알려준다 */
  const [tried, setTried] = useState(false);
  const nameMissing = !draft.name.trim();
  const nameError = tried && nameMissing ? '세입자 이름을 입력해 주세요' : undefined;
  const manyCount = Number(manyText);
  const manyInvalid = many && !(manyCount >= MANY && manyCount <= MAX_OCCUPANTS);
  const manyError = tried && manyInvalid ? `${MANY}명에서 ${MAX_OCCUPANTS}명 사이로 입력해 주세요` : undefined;

  const pick = (n: number) => {
    if (n === MANY) {
      /* 처음 열 때는 4명으로 채워 두고, 정확한 인원은 고쳐 쓰게 한다 */
      const text = manyText || String(MANY);
      setManyText(text);
      update({ occupants: Math.max(MANY, Number(text) || MANY) });
    } else {
      update({ occupants: n });
    }
  };

  const next = () => {
    if (nameMissing || manyInvalid) {
      setTried(true);
      (nameMissing ? nameRef : manyRef).current?.focus();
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
        {/* 한 집에 여러 명이 살 수 있다 — 홈 "총 세입자 수"가 이 인원의 합이다. 기본 1명이라 안 골라도 넘어간다 */}
        <Field label="총 인원">
          {() => (
            <ChipRow>
              {OCCUPANTS.map((n) => (
                <Chip
                  key={n}
                  kind="select"
                  selected={n === MANY ? many : draft.occupants === n}
                  onClick={() => pick(n)}
                >
                  {n === MANY ? `${MANY}명 이상` : `${n}명`}
                </Chip>
              ))}
            </ChipRow>
          )}
        </Field>
        {many && (
          /* "4명 이상"을 고르면 칩 아래에서 떠오른다 */
          <div data-motion="reveal">
            <Field label="몇 명인가요?" error={manyError}>
              {(id, describedBy) => (
                <Input
                  ref={manyRef}
                  id={id}
                  name="tenantOccupants"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  affix="명"
                  placeholder={`예: ${MANY + 1}`}
                  value={manyText}
                  invalid={!!manyError}
                  aria-describedby={describedBy}
                  onChange={(e) => {
                    const text = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                    setManyText(text);
                    /* 저장값은 4 아래로 내리지 않는다 — 내리면 "4명 이상" 칸이 닫혀 버린다. 범위는 다음으로 누를 때 본다 */
                    update({ occupants: Math.max(MANY, Number(text) || MANY) });
                  }}
                />
              )}
            </Field>
          </div>
        )}
      </WizardBlock>
    </ScreenLayout>
  );
}
