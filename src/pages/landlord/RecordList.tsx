import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Input } from '../../components/atoms/Field';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { HomeBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { AddFab } from '../../components/organisms/AddFab';
import { ItemCard, TodoCard } from '../../components/organisms/ItemCard';
import { RecordRoomMap } from '../../components/organisms/RecordRoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { FRESH_LABEL, freshPhotoRefs, photoPins, recordLocked } from '../../data/derive';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { lhStandardFor } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import { shortUnit } from '../../utils/format';
import styles from './RecordList.module.css';
import { Stagger } from '../../components/molecules/Stagger';

/** Figma `1337:6071` 03 입주 상태 기록 - 항목 목록 */
export default function RecordList() {
  const navigate = useNavigate();
  const items = useAppStore((s) => activeTenant(s).items);
  const contract = useAppStore((s) => activeTenant(s).contract);
  /* 임차인이 확인을 마친 뒤엔 보기만 — 항목 추가·촬영 입구를 모두 닫는다 */
  const locked = useAppStore((s) => recordLocked(activeTenant(s)));
  const photoSrc = usePhotoSrc();
  const toast = useToast((s) => s.show);
  const addItem = useAppStore((s) => s.addItem);
  const addCategory = useAppStore((s) => s.addCategory);
  /* 도면 위 핀 = 위치가 찍힌 기록 사진 하나하나 */
  const pins = photoPins(items);
  /* 방금 추가 — 임대인이 앱에서 직접 찍어 넣었고 아직 공유 안 한 사진만 */
  const tenant = useAppStore((s) => activeTenant(s));
  const fresh = freshPhotoRefs(tenant, 'landlord');
  /* 사진 없이 이름만 먼저 세워 두는 길 — 만든 항목은 "사진찍고 작성하기" 카드로 목록에 붙는다 */
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  /* 만들기 버튼은 막지 않는다 — 이름 없이 누르면 칸 아래에 알린다 */
  const [nameTried, setNameTried] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const nameError = nameTried && !newName.trim() ? '항목 이름을 입력해 주세요' : undefined;
  const closeAdding = () => {
    setNameTried(false);
    setAdding(false);
  };
  const createItem = () => {
    const name = newName.trim();
    if (!name) {
      setNameTried(true);
      nameRef.current?.focus();
      return;
    }
    const same = items.find((i) => i.name === name);
    if (same) {
      toast('이미 있는 항목이에요');
    } else {
      addCategory(name);
      addItem({
        id: `item-${Date.now()}`,
        room: '거실',
        name,
        photos: [],
        /* LH 기준에 있는 이름이면 그 문구로 시작하고, 없으면 비어 있어 "기준 없음" 으로 뜬다 */
        standard: lhStandardFor(name),
        shotAt: '',
      });
      toast(`'${name}' 항목을 만들었어요`);
    }
    setNewName('');
    closeAdding();
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title={`상태 기록 (${shortUnit(contract.unit)})`} />}
      floating={locked ? undefined : <AddFab variant="record" onCreateItem={() => setAdding(true)} />}
      footer={<HomeBar />}
    >
      <div className={styles.block}>
        <RecordRoomMap
          items={items}
          pins={pins}
          photoSrc={photoSrc}
          fresh={fresh}
          /* 핀 → 썸네일 → 누르면 그 사진 자세히보기 */
          onOpen={(pin) => navigate(`/landlord/photos/${encodeURIComponent(pin.ref)}?item=${pin.itemId}`)}
        />

        {/* 아직 한 장도 안 찍은 항목은 카드 대신 "사진찍고 작성하기" 로 둔다 */}
        <Stagger className={styles.cards}>
          {/* 사진을 찍은 항목(내용 있는 카드)을 위로, 아직 안 찍은 항목은 아래로 — 같은 무리 안 순서는 그대로 */}
          {[...items]
            .sort((a, b) => Number(b.photos.length > 0) - Number(a.photos.length > 0))
            .map((item) =>
            item.photos.length === 0 ? (
              <TodoCard
                key={item.id}
                name={item.name}
                disabled={locked}
                onShoot={() => navigate(`/landlord/records/${item.id}/camera`)}
              />
            ) : (
              <ItemCard
                key={item.id}
                item={item}
                fresh={fresh}
                freshLabel={FRESH_LABEL.landlord}
                onClick={() => navigate(`/landlord/records/${item.id}`)}
              />
            ),
          )}
        </Stagger>
      </div>

      <BottomSheet
        open={adding}
        onClose={closeAdding}
        title="새 항목 만들기"
        description="이름만 먼저 만들어 두고 사진은 나중에 찍어도 돼요."
        footer={
          <>
            <Button design="lineGray" onClick={closeAdding}>
              취소
            </Button>
            <Button onClick={createItem}>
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
              name="itemName"
              autoComplete="off"
              autoFocus
              placeholder="예: 베란다 창고"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') createItem();
              }}
            />
          )}
        </Field>
      </BottomSheet>
    </ScreenLayout>
  );
}
