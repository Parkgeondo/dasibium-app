import { useState } from 'react';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ReasonCard } from '../../components/molecules/ReasonCard';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { TODAY } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { activeTenant, depositReturn, totalRestoreCost, useAppStore } from '../../store/appStore';
import { formatNumber, formatWon } from '../../utils/format';
import type { RoomName } from '../../types/domain';
import styles from './Settle.module.css';

/** Figma `1610:3297` 08 퇴거 정산 결과 · 공유 */
export default function Settle() {
  const toast = useToast((s) => s.show);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const items = useAppStore((s) => activeTenant(s).items);
  const photoSrc = usePhotoSrc();
  const itemName = (id: string) => items.find((i) => i.id === id)?.name ?? '기타';

  /* 정산 화면은 판정 여부와 무관하게 전체 핀을 차감 근거로 보여준다 */
  const charged = pins.filter((p) => p.verdict !== 'no-charge');
  const deduction = charged.reduce((n, p) => n + p.cost, 0) || totalRestoreCost(pins);
  const returned = contract.deposit - deduction || depositReturn(contract, pins);

  const rooms = [...new Set(charged.map((p) => p.room))] as RoomName[];
  const [openRoom, setOpenRoom] = useState<RoomName | null>(rooms[0] ?? null);

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="퇴거 정산 결과" />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={() => toast('임차인에게 보냈습니다')}>
            임차인에게 내용 공유하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.heroWrap}>
        <div className={styles.hero}>
          <div>
            <p className={styles.heroLabel}>임차인에게 돌려줄 보증금</p>
            <div className={styles.heroAmount}>
              <b>{formatNumber(returned)}</b>
              <span>원</span>
            </div>
          </div>

          <div className={styles.heroDivider} />

          <div className={styles.heroSplit}>
            <div>
              <p className={styles.heroLabel}>보증금</p>
              <b>{formatWon(contract.deposit)}</b>
            </div>
            <div>
              <p className={styles.heroLabel}>차감(임대인 환수)</p>
              <b className={styles.minus}>-{formatWon(deduction)}</b>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.sectionBar} />

      <div className={styles.reasons}>
        <p className={styles.reasonsTitle}>차감 근거</p>

        {rooms.map((room) => {
          const roomPins = charged.filter((p) => p.room === room);
          const subtotal = roomPins.reduce((n, p) => n + p.cost, 0);
          const open = openRoom === room;
          return (
            <div key={room} className={styles.group}>
              <button
                type="button"
                className={styles.groupHead}
                onClick={() => setOpenRoom(open ? null : room)}
                aria-expanded={open}
              >
                <span className={styles.groupLeft}>
                  <b>{room}</b>
                  <span>{roomPins.length}건</span>
                </span>
                <span className={styles.groupRight}>
                  <b>{formatWon(subtotal)}</b>
                  <AssetIcon
                    name={open ? 'chevron-up-sm' : 'chevron-down-sm'}
                    width={12}
                    height={6}
                  />
                </span>
              </button>

              {open && (
                <div className={styles.items}>
                  {roomPins.map((p) => (
                    <ReasonCard
                      key={p.no}
                      photo={photoSrc(p.afterPhoto)}
                      title={itemName(p.itemId)}
                      amount={formatWon(p.cost)}
                      quote={p.reason}
                      date={TODAY}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </ScreenLayout>
  );
}
