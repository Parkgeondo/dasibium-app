import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Textarea } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { PinPicker } from '../../components/molecules/PinPicker';
import { StepHead } from '../../components/molecules/RoomPinBar';
import { StandardNoteBlock } from '../../components/molecules/StandardNote';
import { LhStandardSheet } from '../../components/organisms/LhStandardSheet';
import { RoomToolsMap } from '../../components/organisms/RoomToolsMap';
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
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const send = useChat((s) => s.send);

  const [reason, setReason] = useState('');
  const [pinNo, setPinNo] = useState<number | null>(null);
  /* 1단계에서 고른 방의 핀 번호들 — 2단계 후보를 그 방 것만. null = 아직 방을 안 고름 */
  const [roomPinNos, setRoomPinNos] = useState<(number | string)[] | null>(null);
  const [lhOpen, setLhOpen] = useState(false);

  const submit = () => {
    if (!reason.trim()) {
      toast('이의 사유를 적어주세요');
      return;
    }
    send(tenantId, {
      fromTenant: true,
      who: `${contract.tenantName} (임차인)`,
      text: reason.trim(),
      time: nowKo(),
      attachment: 'wall/in-1',
      room: '거실',
    });
    toast('이의를 등록했습니다');
    navigate('/tenant/chat/thread', { replace: true });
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
          <img src={imageOf['wall/in-1']} alt="문제를 제기할 사진" className={styles.hero} />
          <span className={styles.heroBadge}>방금 촬영</span>
        </div>

        {/* 임차인은 기준을 읽기만 한다 — 편집·초기화 없음 */}
        <StandardNoteBlock onLhClick={() => setLhOpen(true)}>
          {lhStandards['벽지(도배)']}
        </StandardNoteBlock>

        <Field label="이의 사유" required>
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

        {/* 1 방 고르기 → 2 자리 고르기. UT 에서 핀보다 방 버튼을 먼저 누르려 해서 방부터 고르게 했다.
            아래 자리 고르기로 고르면 지도도 그 핀으로 따라간다 */}
        <RoomToolsMap
          pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h, room: p.room }))}
          roomSource="house"
          selectedPin={pinNo}
          onPinClick={(no) => setPinNo(Number(no))}
          steps
          onRoomChange={(r, how) => {
            setRoomPinNos(r ? r.pins : null);
            if (how === 'user') setPinNo((no) => (no != null && r?.pins.includes(no) ? no : null));
          }}
          expandable
        />

        {roomPinNos && (
          <div className={styles.pickStep}>
            <StepHead no={2}>자리 고르기</StepHead>
            <PinPicker
              pins={pins.filter((p) => roomPinNos.includes(p.no)).map((p) => ({ no: p.no, photo: p.beforePhoto }))}
              value={pinNo}
              onChange={setPinNo}
              onNew={() => toast('사진 위에서 직접 표시할 수 있어요')}
            />
          </div>
        )}
      </div>

      <LhStandardSheet open={lhOpen} onClose={() => setLhOpen(false)} />
    </ScreenLayout>
  );
}
