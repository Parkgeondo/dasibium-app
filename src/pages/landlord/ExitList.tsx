import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ItemCard, type PhotoBlockData } from '../../components/organisms/ItemCard';
import { RoomToolsMap } from '../../components/organisms/RoomToolsMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { TODAY, exitPhotos } from '../../data/mock';
import { photoPins } from '../../data/derive';
import { exitShotKey } from '../../data/photoKeys';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './ExitList.module.css';
import { Stagger } from '../../components/molecules/Stagger';

/** Figma `900:3444` 06 퇴거 비교 - 항목 목록 (퇴실 사진 후) */
export default function ExitList() {
  const navigate = useNavigate();
  const items = useAppStore((s) => activeTenant(s).items);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const capturedPhotos = useAppStore((s) => s.capturedPhotos);

  /**
   * 항목의 퇴실 사진 = 미리 깔린 목업 + 판정을 저장하며 핀에 붙은 사진 + 아직 저장 전인 촬영본.
   * 판정을 저장하면 촬영본이 핀 전용 키로 옮겨 가므로, 핀을 안 세면 방금 찍은 사진이 목록에서 사라진다.
   */
  const exitPhotosOf = (itemId: string): string[] => [
    ...(exitPhotos[itemId] ?? []),
    ...pins.filter((p) => p.itemId === itemId && p.afterPhoto).map((p) => p.afterPhoto),
    ...(capturedPhotos[exitShotKey(itemId)] ? [exitShotKey(itemId)] : []),
  ];

  /* 정산은 세입자 전체를 놓고 하는 일이라 항목이 아니라 여기(목록)에서 연다.
     퇴실 사진이 한 장도 없으면 비교할 게 없어 잠가 둔다. */
  const hasExitPhoto = items.some((i) => exitPhotosOf(i.id).length > 0);

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="퇴거 기록" />}
      footer={
        <CtaBar>
          <Button fullWidth disabled={!hasExitPhoto} onClick={() => navigate('/landlord/settle')}>
            정산 시작
          </Button>
        </CtaBar>
      }
    >
      {/* 원본은 "퇴실 사진 전"(`900:3459`)에만 3D 맵이 있다 — 다른 상태 기록 화면과 맞춰 항상 둔다 */}
      <div className={styles.screen}>
        {/* 입주 기록과 같은 방 도구 — 방을 고르면 그 방으로 다가가고 다른 방 핀은 흐리게 */}
        <RoomToolsMap
          pins={[
            /* 입주 사진 자리 — 누를 수 없는 점 (퇴거하며 어디를 비교할지 보이게). 번호는 파손 핀과 안 겹치게 문자로 */
            ...photoPins(items).map((p) => ({ no: `in-${p.no}`, x: p.x, y: p.y, h: p.h, dot: true, room: p.room })),
            /* 파손 기록 — 번호 핀 */
            ...pins.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h, room: p.room })),
          ]}
          expandable
        />

        <Stagger className={styles.cards}>
        {items.map((item) => {
          const exitRefs = exitPhotosOf(item.id);
          const exit = exitRefs.length ? exitRefs : undefined;
          const blocks: PhotoBlockData[] = [
            {
              photos: item.photos.map((p) => p.ref),
              date: `${item.shotAt}에 찍은 사진`,
              label: '입실 사진',
            },
          ];
          if (exit) {
            blocks.push({ photos: exit, date: contract.moveOutShotAt || TODAY, label: '퇴실 사진' });
          }
          return (
            <ItemCard
              key={item.id}
              item={item}
              blocks={blocks}
              /* 퇴실 사진이 아직 없어도 들어간다 — 그 화면에서 파손 확인을 고르면 바로 찍는다 */
              onClick={() => navigate(`/landlord/exit/${item.id}`)}
            />
          );
        })}
        </Stagger>
      </div>
    </ScreenLayout>
  );
}
