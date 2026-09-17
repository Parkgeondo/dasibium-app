import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Textarea } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { PinPicker } from '../../components/molecules/PinPicker';
import { StandardNoteBlock } from '../../components/molecules/StandardNote';
import { LhStandardSheet } from '../../components/organisms/LhStandardSheet';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { imageOf } from '../../data/assets';
import { lhStandards } from '../../data/mock';
import { nowKo, useChat } from '../../features/chat/useChat';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './Objection.module.css';

/**
 * Figma `1689:3293` 임차인 05 이의 등록.
 * 방금 찍은 사진 → 기준 확인 → 사유 작성 → 어느 핀인지 고르기 순서다.
 */
export default function TenantObjection() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const send = useChat((s) => s.send);

  const [reason, setReason] = useState('');
  const [pinNo, setPinNo] = useState<number | null>(null);
  const [lhOpen, setLhOpen] = useState(false);

  const submit = () => {
    if (!reason.trim()) {
      toast('이의 사유를 적어주세요');
      return;
    }
    send({
      fromTenant: true,
      who: `${contract.tenantName} (임차인)`,
      text: reason.trim(),
      time: nowKo(),
      attachment: 'w1',
      room: '거실',
    });
    toast('이의를 등록했습니다');
    navigate('/tenant/chat', { replace: true });
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="이의 등록" />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={submit}>
            이의 등록하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.content}>
        <div className={styles.heroWrap}>
          <img src={imageOf.w1} alt="문제를 제기할 사진" className={styles.hero} />
          <span className={styles.heroBadge}>방금 촬영</span>
        </div>

        {/* 임차인은 기준을 읽기만 한다 — 편집·초기화 없음 */}
        <StandardNoteBlock onLhClick={() => setLhOpen(true)}>
          {lhStandards['벽지(도배)']}
        </StandardNoteBlock>

        <Field label="이의 사유" required variant="form">
          {(id) => (
            <Textarea
              id={id}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="어느 부분이 왜 잘못됐는지 적어주세요"
            />
          )}
        </Field>

        <h2 className={styles.mapTitle}>이의 위치 표시</h2>

        <RoomMap
          pins={pins.map((p) => ({
            no: p.no,
            x: p.x,
            y: p.y,
            selected: pinNo === p.no,
            dim: pinNo != null && pinNo !== p.no,
          }))}
          onPinClick={(no) => setPinNo(Number(no))}
          expandable
        />

        <PinPicker
          pins={pins.map((p) => ({ no: p.no, photo: p.beforePhoto }))}
          value={pinNo}
          onChange={setPinNo}
          onNew={() => toast('사진 위에서 직접 표시할 수 있어요')}
        />
      </div>

      <LhStandardSheet open={lhOpen} onClose={() => setLhOpen(false)} />
    </ScreenLayout>
  );
}
