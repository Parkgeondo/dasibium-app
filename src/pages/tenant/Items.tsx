import { Stagger } from '../../components/molecules/Stagger';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ItemCard } from '../../components/organisms/ItemCard';
import { RecordRoomMap } from '../../components/organisms/RecordRoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { FRESH_LABEL, freshPhotoRefs, photoPins } from '../../data/derive';
import { usePhotoSrc } from '../../hooks/usePhotos';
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
  const photoSrc = usePhotoSrc();
  /* 도면 핀 = 입주 사진이 찍힌 자리 (임대인 입주 상태 기록 목록과 같은 번호).
     퇴거 파손 핀이 아니다 — 여긴 입주 상태를 확인하는 화면이다 */
  const pins = photoPins(items);
  /* 새로 공유됨 — 임대인이 가장 최근 공유에서 처음 보낸 항목의 사진 */
  const tenant = useAppStore((s) => activeTenant(s));
  const fresh = freshPhotoRefs(tenant, 'tenant');
  const locked = tenant.confirm.stage === 'done';

  const rooms = ROOM_ORDER.filter((r) => items.some((i) => i.room === r));

  return (
    <ScreenLayout
      gutter={false}
      /* 아래 탭(기록)의 첫 화면 — 홈·대화·더보기처럼 뒤로 가기 없음 */
      header={<NavBar title="상태 확인" large />}
      footer={
        /* 최종 확인(서명) 화면으로 가는 유일한 진입점 — 항목을 다 훑은 뒤 여기서 넘어간다 */
        <CtaBar tabs={{ role: 'tenant', active: 'record' }}>
          <Button fullWidth disabled={locked} onClick={() => navigate('/tenant/sign')}>
            {locked ? '최종 확인을 마쳤어요' : '최종 확인하기'}
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.content}>
        {/* 임대인 입주 상태 기록과 같은 지도 — 평소엔 점, 방을 고르면 그 방 사진만 핀으로 */}
        <RecordRoomMap
          items={items}
          pins={pins}
          photoSrc={photoSrc}
          fresh={fresh}
          onOpen={(pin) => navigate(`/tenant/photos/${encodeURIComponent(pin.ref)}?item=${pin.itemId}`)}
        />

        {/* 방 제목 없이 한 줄로 — 순서만 방 순서(거실 → 침실 → …)를 따른다 */}
        <Stagger className={styles.group}>
          {rooms.flatMap((room) =>
            items
              .filter((i) => i.room === room)
              .map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  fresh={fresh}
                  freshLabel={FRESH_LABEL.tenant}
                  onClick={() => navigate(`/tenant/items/${item.id}`)}
                />
              )),
          )}
        </Stagger>

        {!locked && (
          <div className={styles.missing}>
            <b>항목이 누락되었나요?</b>
            <p>임대인이 포함하지 않은 항목이 있다면 추가 요청을 보낼 수 있습니다.</p>
            <Button design="dashed" size="lg" fullWidth onClick={() => navigate('/tenant/items/new')}>
              + 항목추가
            </Button>
          </div>
        )}
      </div>
    </ScreenLayout>
  );
}
