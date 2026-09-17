import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { NavBar } from '../../components/molecules/NavBar';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { imageOf } from '../../data/assets';
import { photoPins } from '../../data/derive';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './CategoryPick.module.css';

/**
 * Figma `1335:4744` 위치 지정.
 * 찍은 사진이 도면의 어디인지 3D 도면을 눌러 정한다 — 핀은 다른 화면과 같은 물방울 핀이고,
 * 도면을 돌려도 찍은 자리에 그대로 붙어 있는다.
 */
export default function PositionPick() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const draft = useAppStore((s) => s.draft);
  const startDraft = useAppStore((s) => s.startDraft);
  const updateDraft = useAppStore((s) => s.updateDraft);
  const commitDraft = useAppStore((s) => s.commitDraft);
  const items = useAppStore((s) => activeTenant(s).items);

  useEffect(() => {
    if (!draft) startDraft(imageOf.wall);
  }, [draft, startDraft]);

  const pin = draft?.pin ?? null;
  /* 이미 찍힌 사진 자리는 흐리게 깔아 두고, 새 자리는 그 다음 번호로 */
  const existing = photoPins(items);
  const nextNo = existing.length + 1;
  const goBack = () => navigate(`/landlord/records/${itemId}/category`, { replace: true });

  return (
    <ScreenLayout background="dark" scroll={false} header={<NavBar onPhoto onBack={goBack} />}>
      <div className={styles.stage}>
        <img src={draft?.src ?? imageOf.wall} alt="" />
      </div>

      <BottomSheet
        open
        tall
        onClose={goBack}
        title="해당 사진은 어디에 위치하나요?"
        footer={
          <Button
            disabled={!pin}
            onClick={() => {
              const targetId = commitDraft();
              toast('사진이 추가되었습니다');
              navigate(`/landlord/records/${targetId}`, { replace: true });
            }}
          >
            완료하기
          </Button>
        }
      >
        {/* Figma `1335:4744` 에는 안내 문구가 없다 — 도면 카드 하나만 놓는다.
            자리를 정확히 찍는 화면이라 시트 세로를 그대로 다 쓴다. */}
        <RoomMap
          height="fill"
          pins={[
            ...existing.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h, dim: true })),
            ...(pin ? [{ no: nextNo, x: pin.x, y: pin.y, h: pin.h }] : []),
          ]}
          onPick={(at) => updateDraft({ pin: at })}
        />
      </BottomSheet>
    </ScreenLayout>
  );
}
