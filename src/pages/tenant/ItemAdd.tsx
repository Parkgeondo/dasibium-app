import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Input, Textarea } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { PhotoRowField } from '../../components/molecules/PhotoRowField';
import { RoomToolsMap } from '../../components/organisms/RoomToolsMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { requestShotKeys } from '../../data/photoKeys';
import { nowKo, useChat } from '../../features/chat/useChat';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { TODAY } from '../../data/mock';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './ItemAdd.module.css';

/**
 * Figma `989:2531` 03-1 상태 기록 - 항목 추가.
 * 임대인이 빠뜨린 항목을 임차인이 직접 올려 "요청" 한다 — 기록을 바꾸는 건 임대인 몫이라
 * 여기서 만드는 건 항목이 아니라 대화에 쌓이는 요청 한 건이다.
 * 사진은 임대인 기록과 똑같이 촬영 → 강조 표시를 거친다.
 */
export default function TenantItemAdd() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const locked = useAppStore((s) => activeTenant(s).confirm.stage === 'done');
  const requestItem = useAppStore((s) => s.requestItem);
  /* 촬영을 마치고 돌아오면 이 접두사로 사진이 쌓여 있다 (여러 장 가능) */
  const captured = useAppStore((s) => s.capturedPhotos);
  const removePhoto = useAppStore((s) => s.removePhoto);
  const addPhoto = useAppStore((s) => s.addPhoto);
  const shots = requestShotKeys(captured);
  const send = useChat((s) => s.send);
  const photoSrc = usePhotoSrc();

  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  /* 버튼은 막지 않는다 — 이름 없이 누르면 그 칸에 오류를 띄우고 포커스를 옮긴다 */
  const [tried, setTried] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const nameError = tried && !name.trim() ? '어떤 항목인지 이름을 입력해 주세요' : undefined;

  useEffect(() => {
    if (locked) toast('최종 확인을 마쳐 항목을 추가할 수 없어요');
  }, [locked, toast]);

  if (locked) return <Navigate to="/tenant/items" replace />;

  const goCamera = () => navigate('/tenant/items/new/camera?next=request');

  const submit = () => {
    const target = name.trim();
    if (!target) {
      setTried(true);
      nameRef.current?.focus();
      nameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const text = reason.trim() || `${target}이(가) 기록에 없어요. 항목에 추가해 주세요.`;

    /* 보낸 사진은 "보관용" 키로 옮긴다 — 그대로 두면 다음 요청 화면에 또 딸려 나온다.
       대화·요청이 이 키를 물고 있으므로 지우지 않고 이름만 바꾸는 셈이다 */
    const sent = shots.map((k, i) => {
      const moved = `request:sent:${Date.now()}-${i}`;
      addPhoto(moved, captured[k]);
      removePhoto(k);
      return moved;
    });
    const first = sent[0];

    /* 임대인 쪽에서는 "이의 = 항목 추가 요청" 한 건으로 뜬다 (대화 목록·이의 상세·대화 머리말) */
    requestItem(tenantId, { target, reason: text, photo: first ?? '', room: '거실' });
    send(tenantId, {
      fromTenant: true,
      who: `${contract.tenantName} (임차인)`,
      text,
      time: nowKo(),
      ...(first ? { attachment: first, room: '거실' as const } : {}),
    });
    toast('임대인에게 항목 추가를 요청했습니다');
    setTimeout(() => navigate(-1), 700);
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="상태 확인" />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={submit}>
            추가 요청하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        <RoomToolsMap pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h, room: p.room }))} expandable />

        <div className={styles.body}>
          <Field label="항목 이름" required error={nameError}>
            {(id, describedBy) => (
              <Input
                ref={nameRef}
                id={id}
                aria-describedby={describedBy}
                invalid={!!nameError}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예) 베란다 창고"
              />
            )}
          </Field>

          <Field label="왜 필요한지">
            {(id, describedBy) => (
              <Textarea
                id={id}
                aria-describedby={describedBy}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="예) 입주할 때부터 문이 잘 안 닫혔어요"
              />
            )}
          </Field>

          {/* 임대인 기록 상세와 같은 사진 줄 — 맨 앞 ＋ 칸으로 더 찍는다 */}
          <PhotoRowField
            photos={shots.map((k) => ({ key: k, src: photoSrc(k) }))}
            onAdd={goCamera}
            caption={shots.length ? `${TODAY}에 찍은 사진` : undefined}
            emptyLabel="사진 찍기"
          />
        </div>
      </div>
    </ScreenLayout>
  );
}
