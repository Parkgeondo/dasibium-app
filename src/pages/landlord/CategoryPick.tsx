import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { Field, InlineError, Input } from '../../components/atoms/Field';
import { NavBar } from '../../components/molecules/NavBar';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { FALLBACK_PHOTO } from '../../data/assets';
import { itemCategories } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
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
  const extraCategories = useAppStore((s) => activeTenant(s).extraCategories) ?? [];
  const addCategory = useAppStore((s) => s.addCategory);

  /* 이 집에만 있는 항목은 여기서 바로 만든다 — 사진을 찍던 흐름이 끊기지 않게 시트 안에서 이름만 받는다 */
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  /* 버튼은 막지 않는다 — 누른 뒤에 빠진 걸 그 자리에서 알린다 */
  const [pickTried, setPickTried] = useState(false);
  const [nameTried, setNameTried] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const nameError = nameTried && !newName.trim() ? '항목 이름을 입력해 주세요' : undefined;
  const categories = [...itemCategories, ...extraCategories];

  const createCategory = () => {
    const name = newName.trim();
    if (!name) {
      setNameTried(true);
      nameRef.current?.focus();
      return;
    }
    const same = categories.find((c) => c === name);
    if (!same) addCategory(name);
    updateDraft({ category: same ?? name });
    toast(same ? '이미 있는 항목이라 그 항목을 골랐어요' : `'${name}' 항목을 만들었어요`);
    setNewName('');
    setNameTried(false);
    setAdding(false);
  };
  const closeAdding = () => {
    setNameTried(false);
    setAdding(false);
  };

  useEffect(() => {
    if (!draft) startDraft(FALLBACK_PHOTO);
  }, [draft, startDraft]);

  const category = draft?.category ?? null;
  const pickError = pickTried && !category ? '사진이 어떤 항목인지 하나 골라 주세요' : undefined;
  const next = () => {
    if (!category) {
      setPickTried(true);
      return;
    }
    navigate(`/landlord/records/${itemId}/position`, { replace: true });
  };
  /* 마법사 단계끼리는 히스토리를 쌓지 않고 서로 바꿔 끼운다 */
  const goBack = () => navigate(`/landlord/records/${itemId}/mark`, { replace: true });

  return (
    <ScreenLayout background="dark" scroll={false} header={<NavBar onPhoto onBack={goBack} />}>
      <div className={styles.stage}>
        <img src={draft?.src ?? FALLBACK_PHOTO} alt="" />
      </div>

      <BottomSheet
        open
        tall
        onClose={goBack}
        title="해당 사진은 어디에 해당하나요?"
        footer={
          <Button onClick={next}>다음으로</Button>
        }
      >
        <div className={styles.chips}>
          {categories.map((c) => (
            <Chip
              key={c}
              brand
              selected={category === c}
              onClick={() => updateDraft({ category: c })}
            >
              {c}
            </Chip>
          ))}
          <Chip onClick={() => setAdding(true)}>＋ 카테고리 추가하기</Chip>
        </div>
        {pickError && <InlineError>{pickError}</InlineError>}
      </BottomSheet>

      {/* 만든 항목은 이 세입자에게만 남는다 — 집마다 있는 것이 달라서 */}
      <BottomSheet
        open={adding}
        onClose={closeAdding}
        title="새 항목 만들기"
        description="이 집에만 있는 항목을 추가해요. 다른 세입자에게는 보이지 않아요."
        footer={
          <>
            <Button design="lineGray" onClick={closeAdding}>
              취소
            </Button>
            <Button onClick={createCategory}>
              만들기
            </Button>
          </>
        }
      >
        <Field label="항목 이름" required error={nameError}>
          {(id, describedBy) => (
            <Input
              ref={nameRef}
              id={id}
              aria-describedby={describedBy}
              invalid={!!nameError}
              name="category"
              autoComplete="off"
              autoFocus
              placeholder="예: 베란다 창고"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') createCategory();
              }}
            />
          )}
        </Field>
      </BottomSheet>
    </ScreenLayout>
  );
}
