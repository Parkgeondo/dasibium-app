import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { Field, Input } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { ChipRow, WizardBlock } from '../../components/templates/WizardLayout';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';

const TYPES = ['다세대', '오피스텔', '단독주택', '상가'];

/** Figma `900:1859` 02 건물 추가 - 정보 입력 */
export default function BuildingAdd() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const addBuilding = useAppStore((s) => s.addBuilding);
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [units, setUnits] = useState('18');
  const [type, setType] = useState(TYPES[0]);
  const nameRef = useRef<HTMLInputElement>(null);
  /* CTA 는 항상 눌리게 두고, 누른 뒤에 빠진 걸 그 자리에서 알려준다 */
  const [tried, setTried] = useState(false);
  const nameMissing = !name.trim();
  const nameError = tried && nameMissing ? '건물 이름을 입력해 주세요' : undefined;

  const submit = () => {
    if (nameMissing) {
      setTried(true);
      nameRef.current?.focus();
      return;
    }
    const id = `b${Date.now()}`;
    addBuilding({ id, name: name.trim(), units: Number(units) || 0 });
    toast('건물이 추가되었습니다');
    /* 방금 만든 건물로 바로 들어간다 — replace 라 뒤로 가면 입력 화면이 아니라 목록으로 */
    navigate(`/landlord/buildings/${id}`, { replace: true });
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="건물 추가하기" />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={submit}>
            추가하기
          </Button>
        </CtaBar>
      }
    >
      <WizardBlock
        title={
          <>
            현재 관리중인 건물을
            <br />
            등록해주세요
          </>
        }
      >
        <Field label="건물 주소">
          {(id) => (
            <Input
              id={id}
              name="buildingAddress"
              autoComplete="street-address"
              placeholder="예: 인천 미추홀구 숭의동"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          )}
        </Field>
        <Field label="건물명" required error={nameError}>
          {(id, describedBy) => (
            <Input
              ref={nameRef}
              id={id}
              name="buildingName"
              autoComplete="off"
              placeholder="예: 숭의 리버뷰 오피스텔"
              value={name}
              invalid={!!nameError}
              aria-describedby={describedBy}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Field label="세대 수">
          {(id) => (
            <Input
              id={id}
              name="buildingUnits"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              affix="가구"
              value={units}
              onChange={(e) => setUnits(e.target.value.replace(/[^0-9]/g, ''))}
            />
          )}
        </Field>
        <Field label="건물 유형">
          {() => (
            <ChipRow>
              {TYPES.map((t) => (
                <Chip key={t} kind="select" selected={type === t} onClick={() => setType(t)}>
                  {t}
                </Chip>
              ))}
            </ChipRow>
          )}
        </Field>
      </WizardBlock>
    </ScreenLayout>
  );
}
