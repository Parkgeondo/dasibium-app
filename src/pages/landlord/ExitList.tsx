import { useNavigate } from 'react-router-dom';
import { HomeBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ItemCard, type PhotoBlockData } from '../../components/organisms/ItemCard';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { exitPhotos } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './ExitList.module.css';

/** Figma `900:3444` 06 퇴거 비교 - 항목 목록 (퇴실 사진 후) */
export default function ExitList() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const items = useAppStore((s) => activeTenant(s).items);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="입주 상태 기록" />}
      footer={
        <div className={styles.bottom}>
          <HomeBar />
        </div>
      }
    >
      {/* 원본은 "퇴실 사진 전"(`900:3459`)에만 3D 맵이 있다 — 다른 상태 기록 화면과 맞춰 항상 둔다 */}
      <div className={styles.screen}>
        <RoomMap
          pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y }))}
          expandable
        />

        <div className={styles.cards}>
        {items.map((item) => {
          const exit = exitPhotos[item.id];
          const blocks: PhotoBlockData[] = [
            {
              photos: item.photos.map((p) => p.ref),
              date: `${item.shotAt}에 찍은 사진`,
              label: '입실 사진',
            },
          ];
          if (exit) {
            blocks.push({ photos: exit, date: contract.moveOutShotAt, label: '퇴실 사진' });
          }
          return (
            <ItemCard
              key={item.id}
              item={item}
              blocks={blocks}
              onClick={() =>
                exit
                  ? navigate(`/landlord/exit/${item.id}`)
                  : toast('이 항목은 퇴실 사진이 아직 없어요')
              }
            />
          );
        })}
        </div>
      </div>
    </ScreenLayout>
  );
}
