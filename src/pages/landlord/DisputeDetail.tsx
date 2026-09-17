import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { InfoRow } from '../../components/atoms/Primitives';
import { TabBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ReasonCard } from '../../components/molecules/ReasonCard';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { TODAY } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, useAppStore } from '../../store/appStore';
import { formatWon, shortUnit } from '../../utils/format';
import type { RoomName } from '../../types/domain';
import styles from './DisputeDetail.module.css';

/** Figma `1009:4471` 03 임차인 이의 상세 (펼침은 `1010:4769`) */
export default function DisputeDetail() {
  const { chatId = 't1' } = useParams();
  const navigate = useNavigate();
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const items = useAppStore((s) => activeTenant(s).items);
  const photoSrc = usePhotoSrc();
  const itemName = (id: string) => items.find((i) => i.id === id)?.name ?? '기타';
  const [open, setOpen] = useState(false);

  const rooms = [...new Set(pins.map((p) => p.room))] as RoomName[];

  /* 임시: 핀이 화면에서 겹칠 때 검은 원으로 뭉치는지 눈으로 확인하기 위해
     2번 핀 옆에 4번을 붙여 둔다. 실제 파손 데이터(damagePins)는 그대로 두므로
     정산 금액·핀 개수 같은 다른 화면 계산에는 영향이 없다 — 이 지도에만 보이는 시연용. */
  const pin2 = pins.find((p) => p.no === 2);
  const mapPins = pin2 ? [...pins, { ...pin2, no: 4, x: pin2.x + 1.8, y: pin2.y + 1.4 }] : pins;

  return (
    <ScreenLayout
      gutter={false}
      background="quaternary"
      header={<NavBar title={`${contract.tenantName}님의 이의`} />}
      footer={<TabBar role="landlord" active="chat" />}
    >
      <div className={styles.screen}>
        {/* 지도 + 계약 정보는 Figma "박건도님의 이의 블록" — 흰 배경 한 덩어리다 */}
        <div className={styles.topBlock}>
          <RoomMap
            pins={mapPins.map((p) => ({ no: p.no, x: p.x, y: p.y }))}
            expandable
          />

          <div className={styles.contractBlock}>
            <button
              type="button"
              className={styles.contractHead}
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
            >
              <b>계약 기본 정보</b>
              <span className={styles.more}>
                자세히보기
                <AssetIcon name={open ? 'chevron-card-up' : 'chevron-card-down'} size={31} />
              </span>
            </button>

            {open && (
              <div className={styles.rows}>
                <InfoRow label="임차인">{contract.tenantName}</InfoRow>
                <InfoRow label="주소">
                  {contract.address} {shortUnit(contract.unit)}
                </InfoRow>
                <InfoRow label="계약 기간">
                  {contract.startDate} – {contract.endDate}
                </InfoRow>
                <InfoRow label="보증금">{formatWon(contract.deposit)}</InfoRow>
                <InfoRow label="월세">{formatWon(contract.monthlyRent)}</InfoRow>
              </div>
            )}
          </div>
        </div>

        {rooms.map((room) => {
          const roomPins = pins.filter((p) => p.room === room);
          return (
            <div key={room} className={styles.group}>
              <div className={styles.groupHead}>
                <b>{room}</b>
                <span className={styles.count}>{roomPins.length}</span>
              </div>
              <div className={styles.cards}>
                {roomPins.map((p) => (
                  <ReasonCard
                    key={p.no}
                    photo={photoSrc(p.afterPhoto)}
                    title={itemName(p.itemId)}
                    quote={p.reason}
                    date={TODAY}
                    onClick={() => navigate(`/landlord/chats/${chatId}/thread`)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </ScreenLayout>
  );
}
