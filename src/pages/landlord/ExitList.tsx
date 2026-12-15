import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { InlineError } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ItemCard, type PhotoBlockData } from '../../components/organisms/ItemCard';
import { RoomToolsMap } from '../../components/organisms/RoomToolsMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { TODAY, exitPhotos } from '../../data/mock';
import { exitShotKey } from '../../data/photoKeys';
import { photoPins } from '../../data/derive';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './ExitList.module.css';
import { Stagger } from '../../components/molecules/Stagger';
import { shortUnit } from '../../utils/format';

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

  /* 지도 핀 — 입주 사진 자리(입주 기록 목록과 같은 번호) 위에 그 자리의 퇴거 판정을 얹고,
     입주 사진 없이 새 자리에 남긴 파손은 그 뒤 번호로.
     썸네일 → 사진 자세히 보기(다른 지도와 같은 규칙). 파손으로 판정한 자리는 입주 사진 대신 퇴실 때 찍은 파손 사진을 띄우고 연다 */
  const photoSrc = usePhotoSrc();
  const spots = photoPins(items);
  const judgedAt = (ref: string) => pins.find((p) => p.beforePhoto === ref);
  const mapPins = [
    ...spots.map((sp) => {
      const judged = judgedAt(sp.ref);
      const damage = judged?.verdict === 'damaged';
      const photo = damage && judged.afterPhoto ? judged.afterPhoto : sp.ref;
      return {
        no: sp.no,
        itemId: sp.itemId,
        photo,
        x: sp.x,
        y: sp.y,
        h: sp.h,
        room: sp.room,
        label: sp.label,
        thumb: photoSrc(photo),
        damage,
        dim: judged?.verdict === 'no-charge',
      };
    }),
    ...pins
      .filter((p) => !p.beforePhoto && p.verdict !== 'no-charge')
      .map((p, i) => ({
        no: spots.length + i + 1,
        itemId: p.itemId,
        photo: p.afterPhoto as string | undefined,
        x: p.x,
        y: p.y,
        h: p.h,
        room: p.room as string,
        label: items.find((it) => it.id === p.itemId)?.name,
        /* 입주 사진이 없는 자리라 퇴실 때 찍은 파손 사진을 띄운다 */
        thumb: p.afterPhoto ? photoSrc(p.afterPhoto) : undefined,
        damage: true,
        dim: false,
      })),
  ];

  /* 정산은 세입자 전체를 놓고 하는 일이라 항목이 아니라 여기(목록)에서 연다.
     퇴실 사진이 한 장도 없으면 비교할 게 없어 잠가 둔다. */
  const hasExitPhoto = items.some((i) => exitPhotosOf(i.id).length > 0);
  const [triedSettle, setTriedSettle] = useState(false);
  const cardsRef = useRef<HTMLDivElement>(null);

  const openSettle = () => {
    if (!hasExitPhoto) {
      setTriedSettle(true);
      cardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    navigate('/landlord/settle');
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title={`퇴거 기록 (${shortUnit(contract.unit)})`} />}
      footer={
        <CtaBar>
          <div className={styles.ctaStack}>
            {triedSettle && !hasExitPhoto && (
              <InlineError>
                퇴실 사진을 1장 이상 찍은 뒤 정산을 시작할 수 있어요
              </InlineError>
            )}
            <Button fullWidth onClick={openSettle}>
              정산 시작
            </Button>
          </div>
        </CtaBar>
      }
    >
      {/* 원본은 "퇴실 사진 전"(`900:3459`)에만 3D 맵이 있다 — 다른 상태 기록 화면과 맞춰 항상 둔다 */}
      <div className={styles.screen}>
        {/* 입주 기록과 같은 방 도구 — 방을 고르면 그 방으로 다가가고 다른 방 핀은 흐리게 */}
        {/* 입주 사진 자리가 곧 다시 볼 자리 — 입주 기록 목록과 같은 번호 핀(누르면 썸네일 → 사진 자세히 보기).
            파손으로 판정한 자리는 진홍 핀(사진은 퇴실 파손 사진), 청구 없음으로 넘긴 자리는 흐리게 — 지도가 "어디까지 봤는지" 점검표가 된다(2026-10-18).
            입주 사진 없이 새 자리에 찍은 파손은 그 뒤 번호의 진홍 핀. 판정 화면은 아래 항목 카드로 연다. 방 탭은 집의 방 전부 */}
        <RoomToolsMap
          pins={mapPins.map(({ itemId: _itemId, photo: _photo, ...p }) => p)}
          onPinClick={(no) => {
            const hit = mapPins.find((p) => p.no === no);
            /* from=exit — 사진 화면에서 곧장 「이 자리 파손 남기기」 · 「파손 기록 고치기」 */
            if (hit?.photo) navigate(`/landlord/photos/${encodeURIComponent(hit.photo)}?item=${hit.itemId}&from=exit`);
          }}
          roomSource="house"
          expandable
        />

        <div ref={cardsRef}>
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
      </div>
    </ScreenLayout>
  );
}
