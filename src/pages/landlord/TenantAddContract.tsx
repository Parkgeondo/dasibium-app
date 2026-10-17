import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { Field, Input } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { ChipRow, FieldPair, WizardBar, WizardBlock } from '../../components/templates/WizardLayout';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';
import { useAppStore } from '../../store/appStore';

const digitsOnly = (v: string) => v.replace(/[^0-9]/g, '');

/** Figma `900:1948` 03 세입자 추가 - 계약 조건 */
export default function TenantAddContract() {
  const { buildingId = 'b1' } = useParams();
  const navigate = useNavigate();
  const draft = useTenantDraft((s) => s.draft);
  const update = useTenantDraft((s) => s.update);
  const buildings = useAppStore((s) => s.buildings);
  const current = buildings.find((b) => b.id === buildingId);

  /* 주소로 바로 들어오거나 다른 건물에서 시작했을 때도 건물 이름을 URL 에 맞춘다 */
  useEffect(() => {
    if (current && draft.building !== current.name) update({ building: current.name });
  }, [current, draft.building, update]);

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
        {/* 다른 건물로 잘못 들어왔을 때 여기서 바로 바꾼다 — 고르면 마법사가 그 건물로 옮겨간다 */}
        <Field label="건물">
          {() => (
            <ChipRow>
              {buildings.map((b) => (
                <Chip
                  key={b.id}
                  kind="select"
                  selected={b.id === buildingId}
                  onClick={() => {
                    update({ building: b.name });
                    navigate(`/landlord/buildings/${b.id}/tenants/new/contract`, {
                      replace: true,
                    });
                  }}
                >
                  {b.name}
                </Chip>
              ))}
            </ChipRow>
          )}
        </Field>
        <Field label="호실">
          {(id) => (
            <Input
              id={id}
              name="unit"
              autoComplete="off"
              placeholder="예: 102동 201호"
              value={draft.unit}
              onChange={(e) => update({ unit: e.target.value })}
            />
          )}
        </Field>

        {/* 숫자 키패드만 띄우고(iOS 의 type=number 는 콤마·스크롤 사고가 잦다) 단위는 입력칸 안에 붙인다 */}
        <FieldPair>
          <Field label="월세">
            {(id) => (
              <Input
                id={id}
                name="rent"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                affix="만원"
                placeholder="85"
                value={draft.rent}
                onChange={(e) => update({ rent: digitsOnly(e.target.value) })}
              />
            )}
          </Field>
          <Field label="보증금">
            {(id) => (
              <Input
                id={id}
                name="deposit"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                affix="만원"
                placeholder="5000"
                value={draft.deposit}
                onChange={(e) => update({ deposit: digitsOnly(e.target.value) })}
              />
            )}
          </Field>
        </FieldPair>

        <Field label="계약 종료일" help="달력에서 고르거나 연-월-일 순서로 입력해요">
          {(id, describedBy) => (
            <Input
              id={id}
              name="endDate"
              type="date"
              autoComplete="off"
              value={draft.endDate}
              aria-describedby={describedBy}
              onChange={(e) => update({ endDate: e.target.value })}
            />
          )}
        </Field>
      </WizardBlock>
    </ScreenLayout>
  );
}
