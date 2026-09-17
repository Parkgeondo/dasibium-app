import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { NavBar } from '../../components/molecules/NavBar';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { imageOf } from '../../data/assets';
import { itemCategories } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import styles from './CategoryPick.module.css';

/**
 * 찍은 사진이 어느 항목에 해당하는지 고른다.
 * 촬영 → 강조 표시를 거치지 않고 /records/new 로 바로 들어와도 같은 화면을 쓴다.
 */
export default function CategoryPick() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const draft = useAppStore((s) => s.draft);
  const startDraft = useAppStore((s) => s.startDraft);
  const updateDraft = useAppStore((s) => s.updateDraft);

  useEffect(() => {
    if (!draft) startDraft(imageOf.wall);
  }, [draft, startDraft]);

  const category = draft?.category ?? null;
  /* 마법사 단계끼리는 히스토리를 쌓지 않고 서로 바꿔 끼운다 */
  const goBack = () => navigate(`/landlord/records/${itemId}/mark`, { replace: true });

  return (
    <ScreenLayout background="dark" scroll={false} header={<NavBar onPhoto onBack={goBack} />}>
      <div className={styles.stage}>
        <img src={draft?.src ?? imageOf.wall} alt="" />
      </div>

      <BottomSheet
        open
        tall
        onClose={goBack}
        title="해당 사진은 어디에 해당하나요?"
        footer={
          <Button
            disabled={!category}
            onClick={() => navigate(`/landlord/records/${itemId}/position`, { replace: true })}
          >
            다음으로
          </Button>
        }
      >
        <div className={styles.chips}>
          {itemCategories.map((c) => (
            <Chip
              key={c}
              brand
              selected={category === c}
              onClick={() => updateDraft({ category: c })}
            >
              {c}
            </Chip>
          ))}
          <Chip onClick={() => toast('새 카테고리를 직접 만들 수 있어요')}>
            ＋ 카테고리 추가하기
          </Chip>
        </div>
      </BottomSheet>
    </ScreenLayout>
  );
}
