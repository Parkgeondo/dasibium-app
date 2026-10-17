import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Input } from '../../components/atoms/Field';
import { CtaBar, HomeBar } from '../../components/molecules/BottomBar';
import { DetailLink } from '../../components/molecules/DetailLink';
import { NavBar } from '../../components/molecules/NavBar';
import { StandardNoteBlock } from '../../components/molecules/StandardNote';
import { LhStandardSheet } from '../../components/organisms/LhStandardSheet';
import { RoomToolsMap } from '../../components/organisms/RoomToolsMap';
import { ShareChangesSheet } from '../../components/organisms/ShareChangesSheet';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { freshPhotoRefs, photoPins, recordLocked, shortItemName } from '../../data/derive';
import { useShareFocus } from '../../hooks/useShareFocus';
import { lhStandardFor } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './RecordItemDetail.module.css';

/** Figma `1337:6506` 02 상태 기록 - 사진 등록 후 */
export default function RecordItemDetail() {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const items = useAppStore((s) => activeTenant(s).items);
  /* 임차인이 확인을 마친 뒤엔 사진 추가·기준 편집을 막는다 */
  const locked = useAppStore((s) => recordLocked(activeTenant(s)));
  const photoSrc = usePhotoSrc();
  const setItemStandard = useAppStore((s) => s.setItemStandard);
  const [lhOpen, setLhOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const item = items.find((i) => i.id === itemId) ?? items[0];
  /* 이 항목 사진들이 찍힌 자리 — 1, 2, 3… 은 아래 썸네일 순서와 같다 */
  const itemPins = photoPins([item]);
  /* 방금 추가한 사진 — 사진·핀 모서리에 점 */
  const fresh = freshPhotoRefs(useAppStore((s) => activeTenant(s)), 'landlord');
  /* 대화방 공유 카드에서 눌러 들어왔을 때만 — 이번에 바뀐 사진·기준에 테두리.
     새로 공유된 항목도 수정된 항목과 같은 표시(사진 전부가 "바뀐 사진")로 통일한다 */
  const focus = useShareFocus(item.id);
  const changedRefs = new Set(focus?.photoRefs ?? []);

  const addPhoto = () => {
    /* 기준을 고치다 말고 촬영하러 가도 쓰던 문구가 남아 있게 */
    if (editing) {
      setItemStandard(item.id, draft.trim());
      setEditing(false);
    }
    navigate(`/landlord/records/${item.id}/camera`, { replace: true });
  };
  const openPhotos = () => navigate(`/landlord/photos?item=${item.id}`);

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title={shortItemName(item.name)} onShare={() => setShareOpen(true)} />}
      footer={
        locked ? (
          <HomeBar />
        ) : (
        <CtaBar>
          {/* 이 항목 사진을 한 장 더 찍으러 간다 — 기준 문구는 아래 "편집 → 완료" 에서 저장된다 */}
          <Button fullWidth onClick={addPhoto}>
            촬영하기
          </Button>
        </CtaBar>
        )
      }
    >
      <div className={styles.screen}>
        {/* 입주 기록과 같은 방 도구 — 이 항목 사진이 있는 방만 버튼으로(거실·침실 전등처럼 여러 방이어도) */}
        <RoomToolsMap
          pins={itemPins.map((p) => ({
            no: p.no,
            x: p.x,
            y: p.y,
            h: p.h,
            room: p.room,
            thumb: photoSrc(p.ref),
            /* 메시지로 들어왔으면 점 대신 테두리 표시 하나로 */
            fresh: !focus && fresh.has(p.ref),
            /* 바뀐 사진이 있으면 그 자리만 또렷하게 */
            dim: changedRefs.size > 0 && !changedRefs.has(p.ref),
          }))}
          /* 핀 → 썸네일 → 누르면 그 사진 자세히보기 */
          onPinClick={(no) => {
            const pin = itemPins.find((p) => p.no === no);
            if (pin) navigate(`/landlord/photos/${encodeURIComponent(pin.ref)}?item=${item.id}`);
          }}
          expandable
          /* 사진 줄(PhotoRowField)은 지도 아래 방 · 사진 줄과 합쳤다 — 같은 사진이 두 번 나왔다.
             ＋ 칸은 두지 않는다: 아래 「촬영하기」와 같은 일이고, 사진 줄은 방마다라 어느 방에 더해지는지 헷갈린다 */
          barFoot={
            <>
              <span className={styles.caption}>
                {item.shotAt}에 찍은 사진 <em>{item.photos.length}장</em>
              </span>
              <DetailLink onClick={openPhotos} />
            </>
          }
          empty="아직 입주기록이 없어요"
        />

        <div className={styles.body}>
          <Field label="항목 이름">
            {(id) => <Input id={id} defaultValue={item.name} readOnly />}
          </Field>

          {/* 기준 문구는 사진을 찍은 뒤에 붙는다 */}
          {item.photos.length > 0 && (
          <div data-motion="reveal">
          <StandardNoteBlock
            onLhClick={() => setLhOpen(true)}
            highlight={!!focus?.standardChanged}
            editing={editing}
            value={draft}
            onChange={setDraft}
            actions={
              locked ? undefined : editing ? (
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
                    design="brand"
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
          </div>
          )}
        </div>
      </div>

      <LhStandardSheet open={lhOpen} onClose={() => setLhOpen(false)} />
      <ShareChangesSheet open={shareOpen} onClose={() => setShareOpen(false)} />
    </ScreenLayout>
  );
}
