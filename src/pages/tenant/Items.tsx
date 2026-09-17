import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ItemCard, RoomGroupHeader } from '../../components/organisms/ItemCard';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { RoomName } from '../../types/domain';
import styles from './Items.module.css';

const ROOM_ORDER: RoomName[] = ['거실', '침실', '주방', '욕실'];

/**
 * Figma `1646:4149` 임차인 03 상태 기록 - 항목 목록.
 * 임대인 목록(`1337:6071`)과 같은 카드를 쓰되 방별로 묶고,
 * 하단에 항목 추가를 "요청"하는 안내 패널이 붙는다.
 */
export default function TenantItems() {
  const navigate = useNavigate();
  const items = useAppStore((s) => activeTenant(s).items);
  const pins = useAppStore((s) => activeTenant(s).pins);

  const rooms = ROOM_ORDER.filter((r) => items.some((i) => i.room === r));

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="상태 기록" />}
      footer={
        /* 최종 확인(서명) 화면으로 가는 유일한 진입점 — 항목을 다 훑은 뒤 여기서 넘어간다 */
        <CtaBar helper="항목을 모두 확인했다면">
          <Button fullWidth onClick={() => navigate('/tenant/sign')}>
            최종 확인하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.content}>
        <RoomMap
          pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y }))}
          expandable
        />

        {rooms.map((room) => {
          const roomItems = items.filter((i) => i.room === room);
          return (
            <div key={room} className={styles.group}>
              <RoomGroupHeader room={room} count={roomItems.length} />
              {roomItems.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  onClick={() => navigate(`/tenant/items/${item.id}`)}
                />
              ))}
            </div>
          );
        })}

        <div className={styles.missing}>
          <b>항목이 누락되었나요?</b>
          <p>임대인이 포함하지 않은 항목이 있다면 추가 요청을 보낼 수 있습니다.</p>
          <Button
            design="dashed"
            size="lg"
            fullWidth
            onClick={() => navigate('/tenant/items/new')}
          >
            + 항목추가
          </Button>
        </div>
      </div>
    </ScreenLayout>
  );
}
