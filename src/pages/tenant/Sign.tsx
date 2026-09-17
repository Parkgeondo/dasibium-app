import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { Checkbox } from '../../components/atoms/Primitives';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { RoomMap } from '../../components/organisms/RoomMap';
import { SignaturePad } from '../../components/organisms/SignaturePad';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { RoomName } from '../../types/domain';
import styles from './Sign.module.css';

const ROOM_ORDER: RoomName[] = ['거실', '침실', '주방', '욕실'];

/**
 * Figma `900:3021` 임차인 08 최종 확인 · 서명.
 * 방별 항목을 훑고 동의 두 가지를 체크한 뒤 서명한다.
 * (서명 단계는 Figma 에 아직 없어 동의 체크가 끝나면 열리도록 뒀다)
 */
export default function TenantSign() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const items = useAppStore((s) => activeTenant(s).items);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const signature = useAppStore((s) => s.signature);
  const setSignature = useAppStore((s) => s.setSignature);
  const setConfirmStage = useAppStore((s) => s.setConfirmStage);
  const photoSrc = usePhotoSrc();

  const [agreeState, setAgreeState] = useState(false);
  const [agreeStandard, setAgreeStandard] = useState(false);
  const agreed = agreeState && agreeStandard;

  const rooms = ROOM_ORDER.filter((r) => items.some((i) => i.room === r));

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="최종 확인" />}
      footer={
        <CtaBar
          helper={
            !agreed
              ? '아래 동의 2개를 체크하면 서명할 수 있어요'
              : !signature
                ? '서명을 남기면 동의가 완료돼요'
                : '이 기록은 퇴거 정산의 기준이 됩니다.'
          }
        >
          <Button
            fullWidth
            disabled={!agreed || !signature}
            onClick={() => {
              /* 임차인이 확인을 마친 순간 — 임대인 쪽 확인 상태가 "확인 완료" 로 바뀐다 (`2082:3431`) */
              setConfirmStage(tenantId, 'done');
              toast('동의가 완료되었습니다');
              setTimeout(() => navigate('/tenant/home'), 700);
            }}
          >
            동의하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        <RoomMap
          pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y }))}
          expandable
        />

        <div className={styles.overview}>
          {rooms.map((room) => {
            const roomItems = items.filter((i) => i.room === room);
            return (
              <div key={room} className={styles.group}>
                <div className={styles.groupHead}>
                  <span className={styles.groupLabel}>
                    <b>{room}</b>
                    <span>{roomItems.length}개</span>
                  </span>
                  <AssetIcon name="chevron-up-sm" width={12} height={6} />
                </div>

                <div className={styles.itemList}>
                  {roomItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.itemRow}
                      onClick={() => navigate(`/tenant/items/${item.id}`)}
                    >
                      <span className={styles.itemLeft}>
                        <img src={photoSrc(item.photos[0]?.ref ?? 'wall')} alt="" loading="lazy" />
                        <b>{item.name}</b>
                      </span>
                      <span>사진 {item.photos.length}장</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className={styles.agree}>
          <Checkbox checked={agreeState} onChange={setAgreeState}>
            모든 항목의 입주 시점 상태에 동의합니다
          </Checkbox>
          <Checkbox checked={agreeStandard} onChange={setAgreeStandard}>
            확인한 항목의 원상복구 기준에 동의합니다
          </Checkbox>
        </div>

        {agreed && (
          <div className={styles.signBlock}>
            <b>서명</b>
            <SignaturePad onChange={setSignature} />
          </div>
        )}
      </div>
    </ScreenLayout>
  );
}
