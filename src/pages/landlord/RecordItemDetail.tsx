import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { Field, Input } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { DashedAddCard } from '../../components/molecules/BuildingCard';
import { DetailLink } from '../../components/molecules/DetailLink';
import { NavBar } from '../../components/molecules/NavBar';
import { StandardNoteBlock } from '../../components/molecules/StandardNote';
import { LhStandardSheet } from '../../components/organisms/LhStandardSheet';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ShareChangesSheet } from '../../components/organisms/ShareChangesSheet';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins } from '../../data/derive';
import { lhStandardFor } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './RecordItemDetail.module.css';

/** Figma `1337:6506` 02 상태 기록 - 사진 등록 후 */
export default function RecordItemDetail() {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const items = useAppStore((s) => activeTenant(s).items);
  const photoSrc = usePhotoSrc();
  const setItemStandard = useAppStore((s) => s.setItemStandard);
  const [lhOpen, setLhOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const item = items.find((i) => i.id === itemId) ?? items[0];
  /* 이 항목 사진들이 찍힌 자리 — 1, 2, 3… 은 아래 썸네일 순서와 같다 */
  const itemPins = photoPins([item]);
  const shown = item.photos.slice(0, 5);
  const rest = item.photos.length - shown.length;

  /* 편집 중에는 입력칸 값이 기준이고, 아니면 저장된 값이 기준이다 */
  const standard = editing ? draft : item.standard;
  const addPhoto = () => navigate(`/landlord/records/${item.id}/camera`, { replace: true });

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="상태기록" onShare={() => setShareOpen(true)} />}
      footer={
        <CtaBar>
          {/* 기준이 비어 있으면 퇴거 때 비교할 잣대가 없다 — 적기 전에는 못 넘어간다 */}
          <Button
            fullWidth
            disabled={!standard.trim()}
            onClick={() => {
              if (editing) setItemStandard(item.id, draft.trim());
              setEditing(false);
              toast('저장했습니다');
              setTimeout(() => navigate(-1), 700);
            }}
          >
            저장하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        <RoomMap
          pins={itemPins.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h }))}
          expandable
        />

        <div className={styles.body}>
          <Field label="항목 이름">
            {(id) => <Input id={id} defaultValue={item.name} readOnly />}
          </Field>

          {/* 아직 한 장도 안 찍었으면 점선 카드만 (Figma `1337:6448`) */}
          {item.photos.length === 0 ? (
            <div className={styles.emptyPhoto}>
              <span className={styles.photoTitle}>사진</span>
              <DashedAddCard
                icon="add-image"
                label="이미지 추가하기"
                onClick={addPhoto}
              />
            </div>
          ) : (
            <div className={styles.photoField}>
              <div className={styles.photoHead}>
                <span className={styles.photoTitle}>
                  사진 <em>{item.photos.length}장</em>
                </span>
                <DetailLink onClick={() => navigate(`/landlord/photos?item=${item.id}`)} />
              </div>

              <div className={styles.thumbs}>
                {/* Figma `2104:3817` — 사진이 있을 때는 줄 맨 앞 점선 칸으로 더 찍는다 */}
                <button
                  type="button"
                  className={styles.addThumb}
                  onClick={addPhoto}
                  aria-label="사진 추가"
                >
                  <AssetIcon name="photo-add" size={22} />
                </button>
                {shown.map((p, i) => {
                  const isLast = i === shown.length - 1 && rest > 0;
                  return (
                    <span
                      key={`${p.ref}-${i}`}
                      className={`${styles.thumb} ${isLast ? styles.thumbMore : ''}`}
                      data-rest={isLast ? `+${rest}` : undefined}
                    >
                      <img src={photoSrc(p.ref)} alt="" loading="lazy" />
                    </span>
                  );
                })}
              </div>

              <p className={styles.caption}>{item.shotAt}에 찍은 사진</p>
            </div>
          )}

          {/* 기준 문구는 사진을 찍은 뒤에 붙는다 */}
          {item.photos.length > 0 && (
          <StandardNoteBlock
            onLhClick={() => setLhOpen(true)}
            editing={editing}
            value={draft}
            onChange={setDraft}
            actions={
              editing ? (
                <>
                  {/* LH 기준에 있는 항목이면 그 문구로 되돌리고, 없으면 빈 칸이 된다 */}
                  <Button
                    design="lineGray"
                    size="sm"
                    onClick={() => setDraft(lhStandardFor(item.name))}
                  >
                    초기화
                  </Button>
                  <Button
                    design="lineBrand"
                    size="sm"
                    onClick={() => {
                      setItemStandard(item.id, draft.trim());
                      setEditing(false);
                    }}
                  >
                    완료
                  </Button>
                </>
              ) : (
                <Button
                  design="lineGray"
                  size="sm"
                  onClick={() => {
                    setDraft(item.standard);
                    setEditing(true);
                  }}
                >
                  편집
                </Button>
              )
            }
          >
            {item.standard}
          </StandardNoteBlock>
          )}
        </div>
      </div>

      <LhStandardSheet open={lhOpen} onClose={() => setLhOpen(false)} />
      <ShareChangesSheet open={shareOpen} onClose={() => setShareOpen(false)} />
    </ScreenLayout>
  );
}
