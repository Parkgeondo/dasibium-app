import { useNavigate } from 'react-router-dom';
import { HomeBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { AddFab } from '../../components/organisms/AddFab';
import { ItemCard, TodoCard } from '../../components/organisms/ItemCard';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins } from '../../data/derive';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './RecordList.module.css';

/** Figma `1337:6071` 03 입주 상태 기록 - 항목 목록 */
export default function RecordList() {
  const navigate = useNavigate();
  const items = useAppStore((s) => activeTenant(s).items);
  /* 도면 위 핀 = 위치가 찍힌 기록 사진 하나하나 */
  const pins = photoPins(items);

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="입주 상태 기록" />}
      floating={<AddFab variant="record" />}
      footer={<HomeBar />}
    >
      <div className={styles.block}>
        <RoomMap
          pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h }))}
          expandable
        />

        {/* 아직 한 장도 안 찍은 항목은 카드 대신 "사진찍고 작성하기" 로 둔다 */}
        <div className={styles.cards}>
          {items.map((item) =>
            item.photos.length === 0 ? (
              <TodoCard
                key={item.id}
                name={item.name}
                onShoot={() => navigate(`/landlord/records/${item.id}/camera`)}
              />
            ) : (
              <ItemCard
                key={item.id}
                item={item}
                onClick={() => navigate(`/landlord/records/${item.id}`)}
              />
            ),
          )}
        </div>
      </div>
    </ScreenLayout>
  );
}
