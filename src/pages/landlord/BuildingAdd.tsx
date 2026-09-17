import { useState } from 'react';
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

  const submit = () => {
    addBuilding({ id: `b${Date.now()}`, name: name.trim(), units: Number(units) || 0 });
    toast('건물이 추가되었습니다');
    navigate(-1);
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="건물 추가하기" />}
      footer={
        <CtaBar>
          <Button fullWidth disabled={!name.trim()} onClick={submit}>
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
        <Field label="건물 주소" variant="form">
          {(id) => (
            <Input
              id={id}
              placeholder="서울시 마포구 공덕동"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          )}
        </Field>
        <Field label="건물명" variant="form" required>
          {(id) => (
            <Input
              id={id}
              placeholder="공덕 리버뷰 오피스텔"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Field label="세대" variant="form">
          {(id) => (
            <Input
              id={id}
              type="number"
              inputMode="numeric"
              value={units}
              onChange={(e) => setUnits(e.target.value)}
            />
          )}
        </Field>
        <Field label="건물 유형" variant="form">
          {() => (
            <ChipRow>
              {TYPES.map((t) => (
                <Chip key={t} selection selected={type === t} onClick={() => setType(t)}>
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
