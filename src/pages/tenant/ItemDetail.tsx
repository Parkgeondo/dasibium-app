import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Input, Textarea } from '../../components/atoms/Field';
import { Divider } from '../../components/atoms/Primitives';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { CtaBar } from '../../components/molecules/BottomBar';
import { DashedAddCard } from '../../components/molecules/BuildingCard';
import { DetailLink } from '../../components/molecules/DetailLink';
import { NavBar } from '../../components/molecules/NavBar';
import { PinPicker } from '../../components/molecules/PinPicker';
import { SegmentedRadio } from '../../components/molecules/SegmentedRadio';
import { StandardNoteBlock } from '../../components/molecules/StandardNote';
import { Stepper } from '../../components/molecules/Stepper';
import type { StepItem } from '../../components/molecules/Stepper';
import { LhStandardSheet } from '../../components/organisms/LhStandardSheet';
import { PinRow } from '../../components/organisms/PinRow';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins } from '../../data/derive';
import { objectionShotKey } from '../../data/photoKeys';
import { TODAY } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { ObjectionPin } from '../../types/domain';
import styles from './ItemDetail.module.css';

type Verdict = 'none' | 'raised';

/**
 * 이의 시트의 탭 — 임대인 파손 판정(`2042:3681`·`2042:3517`)과 같은 구성이다.
 * `null` 이면 시트가 닫힌 상태.
 */
type SheetStep = 'reason' | 'place';

const TABS: Array<{ id: SheetStep; label: string }> = [
  { id: 'reason', label: '이의 사유' },
  { id: 'place', label: '이의 위치 표시' },
];

/** 임대인이 진행 상황을 어디까지 처리했는지 — 지금은 더미로 고정 */
const HISTORY: StepItem[] = [
  { title: '이의 전달 완료', caption: '2026.09.21', state: 'done' },
  { title: '임대인 확인 중', caption: '임대인이 검토하고 있어요', state: 'current' },
  { title: '상태 확인 완료', caption: '합의가 끝나면 기록이 확정돼요', state: 'wait' },
];

/**
 * Figma `900:2847` 임차인 04 상태 확인 - 항목 상세.
 * 임대인 화면(`1337:6506`)과 같은 뼈대지만 편집 버튼이 없고,
 * 대신 이의 여부를 고르는 패널과 처리 진행 이력이 붙는다.
 * 이의를 거는 흐름은 임대인 파손 판정(`ExitItem`)과 똑같다 —
 * 사진 찍기 → 강조 표시 → 이의 사유 / 이의 위치 표시 탭 → 목록에 한 줄.
 */
export default function TenantItemDetail() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const toast = useToast((s) => s.show);
  const items = useAppStore((s) => activeTenant(s).items);
  const objections = useAppStore((s) => activeTenant(s).objections);
  const shotSrc = useAppStore((s) => s.capturedPhotos[objectionShotKey(itemId)]);
  const addObjection = useAppStore((s) => s.addObjection);
  const updateObjection = useAppStore((s) => s.updateObjection);
  const removeObjection = useAppStore((s) => s.removeObjection);
  const addPhoto = useAppStore((s) => s.addPhoto);
  const removePhoto = useAppStore((s) => s.removePhoto);
  const photoMarks = useAppStore((s) => s.photoMarks);
  const setPhotoMarks = useAppStore((s) => s.setPhotoMarks);
  const exitSheet = useAppStore((s) => s.exitSheet);
  const setExitSheet = useAppStore((s) => s.setExitSheet);
  const photoSrc = usePhotoSrc();

  const item = items.find((i) => i.id === itemId) ?? items[0];
  /* 도면 위 핀은 이 항목 사진들이 찍힌 자리 — 이의를 걸 때 고르는 후보이기도 하다 */
  const spots = photoPins([item]);
  /* 이의도 항목마다 따로 쌓인다 */
  const itemObjections = objections.filter((o) => o.itemId === item.id);

  const [verdict, setVerdict] = useState<Verdict>(
    itemObjections.length > 0 ? 'raised' : 'none',
  );
  const [lhOpen, setLhOpen] = useState(false);

  const [step, setStep] = useState<SheetStep | null>(null);
  const [mode, setMode] = useState<'new' | 'edit'>('new');
  /** 고치는 중인 기존 이의 번호 */
  const [editing, setEditing] = useState<number | null>(null);
  /** 고른 자리(입주 사진) 번호 */
  const [target, setTarget] = useState<number | null>(null);
  const [place, setPlace] = useState<{ x: number; y: number } | null>(null);
  const [reason, setReason] = useState('');

  const editingObjection =
    editing != null ? (itemObjections.find((o) => o.no === editing) ?? null) : null;
  const targetSpot = target != null ? (spots.find((s) => s.no === target) ?? null) : null;
  const atTarget = targetSpot
    ? (itemObjections.find((o) => o.beforePhoto === targetSpot.ref) ?? null)
    : null;
  const freshShot = mode === 'new' ? shotSrc : undefined;
  const heroSrc = freshShot ?? (editingObjection ? photoSrc(editingObjection.afterPhoto) : null);
  const canFinishPlace = target != null || place != null;

  const shown = item.photos.slice(0, 5);
  const rest = item.photos.length - shown.length;

  const goCamera = () => navigate(`/tenant/items/${item.id}/camera?next=objection`);

  const closeSheet = () => {
    setStep(null);
    setTarget(null);
    setEditing(null);
    setPlace(null);
    setExitSheet(null);
  };

  /* 자세히 보기에 다녀왔으면 적던 내용 그대로 시트를 되살린다 */
  useEffect(() => {
    if (!exitSheet || exitSheet.screen !== 'objection' || exitSheet.itemId !== itemId) return;
    setStep(exitSheet.step);
    setMode(exitSheet.mode);
    setEditing(exitSheet.editing);
    setTarget(exitSheet.target);
    setPlace(exitSheet.place);
    setReason(exitSheet.reason);
    setVerdict('raised');
  }, [exitSheet, itemId]);

  /* 촬영을 마치고 돌아오면 바로 이의 사유 시트를 연다 */
  useEffect(() => {
    if (search.get('shot') !== '1') return;
    setVerdict('raised');
    setMode('new');
    setEditing(null);
    setTarget(null);
    setPlace(null);
    setReason('');
    setStep('reason');
    setSearch({}, { replace: true });
  }, [search, setSearch]);

  const openObjection = (o: ObjectionPin) => {
    setMode('edit');
    setEditing(o.no);
    setTarget(spots.find((s) => s.ref === o.beforePhoto)?.no ?? null);
    setPlace(o.beforePhoto ? null : { x: o.x, y: o.y });
    setReason(o.reason);
    setStep('reason');
  };

  /** 사진 한 장을 자세히 보기로 연다. 시트를 열어 둔 채면 적던 내용을 맡겨 두고 간다 */
  const openPhoto = (ref: string) => {
    if (step) {
      setExitSheet({
        screen: 'objection',
        itemId,
        step,
        mode,
        editing,
        target,
        place,
        reason,
        cost: 0,
      });
    }
    navigate(`/tenant/photos/${encodeURIComponent(ref)}?item=${item.id}`);
  };

  /* 촬영본을 이의 전용 키로 옮겨 둔다 — 다음 촬영이 덮어쓰지 않게 */
  const stashShot = () => {
    const key = `shot-${Date.now()}`;
    addPhoto(key, freshShot as string);
    const marks = photoMarks[objectionShotKey(itemId)];
    if (marks?.length) setPhotoMarks(key, marks);
    removePhoto(objectionShotKey(itemId));
    return key;
  };

  const commit = () => {
    const shot = freshShot ? stashShot() : null;
    const at = targetSpot ?? place ?? { x: 50, y: 45 };
    const before = targetSpot ? targetSpot.ref : '';
    const existing = editingObjection ?? atTarget;

    if (existing) {
      updateObjection(existing.no, {
        reason,
        x: at.x,
        y: at.y,
        beforePhoto: before,
        ...(shot ? { afterPhoto: shot } : {}),
      });
    } else {
      addObjection({
        itemId: item.id,
        x: at.x,
        y: at.y,
        room: item.room,
        beforePhoto: before,
        afterPhoto: shot ?? 'wall',
        reason,
        filedAt: TODAY,
      });
    }
    closeSheet();
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="상태 확인" />}
      footer={
        <CtaBar>
          <Button
            fullWidth
            disabled={verdict === 'raised' && itemObjections.length === 0}
            onClick={() => {
              toast(verdict === 'raised' ? '이의를 등록했습니다' : '저장했습니다');
              setTimeout(() => navigate(-1), 700);
            }}
          >
            {verdict === 'raised' ? '이의 등록하기' : '확인했어요'}
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        <RoomMap pins={spots.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h }))} expandable />

        <div className={styles.body}>
          <Field label="항목 이름">
            {(id) => <Input id={id} defaultValue={item.name} readOnly />}
          </Field>

          <div className={styles.photoField}>
            <div className={styles.photoHead}>
              <span className={styles.photoTitle}>
                사진 <em>{item.photos.length}장</em>
              </span>
              <DetailLink onClick={() => navigate('/tenant/photos')} />
            </div>

            <div className={styles.thumbs}>
              {shown.map((p, i) => {
                const isLast = i === shown.length - 1 && rest > 0;
                return (
                  <button
                    key={`${p.ref}-${i}`}
                    type="button"
                    className={`${styles.thumb} ${isLast ? styles.thumbMore : ''}`}
                    data-rest={isLast ? `+${rest}` : undefined}
                    onClick={() => openPhoto(p.ref)}
                  >
                    <img src={photoSrc(p.ref)} alt="" loading="lazy" />
                  </button>
                );
              })}
            </div>

            <p className={styles.caption}>{item.shotAt}에 찍은 사진</p>
          </div>

          {/* 임차인은 기준 문구를 고칠 수 없다 — 편집·초기화 버튼 없음 */}
          <StandardNoteBlock onLhClick={() => setLhOpen(true)}>
            {item.standard}
          </StandardNoteBlock>

          <div className={styles.objectionPanel}>
            <span className={styles.panelTitle}>이의 여부</span>
            <SegmentedRadio<Verdict>
              options={[
                { value: 'none', label: '이의 없음' },
                { value: 'raised', label: '이의 있음', tone: 'warning' },
              ]}
              value={verdict}
              onChange={setVerdict}
            />

            {/* 이의 있음을 고르면 사진부터 찍는다 — 임대인 파손 판정과 같은 흐름 */}
            {verdict === 'raised' && (
              <>
                {itemObjections.length > 0 && (
                  <div className={styles.pinList}>
                    {itemObjections.map((o) => (
                      <PinRow
                        key={o.no}
                        pin={o}
                        labels={['입주', '이의']}
                        right={o.filedAt}
                        onClick={() => openObjection(o)}
                        onRemove={() => removeObjection(o.no)}
                      />
                    ))}
                  </div>
                )}

                <DashedAddCard icon="add-image" label="이의 사진 찍기" onClick={goCamera} />
              </>
            )}
          </div>
        </div>

        <Divider thick />

        <h2 className={styles.historyTitle}>처리 진행 이력</h2>
        <div className={styles.history}>
          <Stepper steps={HISTORY} />
        </div>
      </div>

      {/* 이의 시트 — 탭 하나로 사유·위치를 오간다 (임대인 판정 시트와 같은 구성) */}
      <BottomSheet
        open={step !== null}
        onClose={closeSheet}
        label="이의 등록"
        footer={
          step === 'reason' ? (
            <Button disabled={reason.trim() === ''} onClick={() => setStep('place')}>
              다음으로
            </Button>
          ) : (
            <Button disabled={!canFinishPlace} onClick={commit}>
              완료하기
            </Button>
          )
        }
      >
        <div className={styles.tabs} role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={step === t.id}
              className={`${styles.tab} ${step === t.id ? styles.tabOn : ''}`}
              onClick={() => setStep(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className={styles.tabPanel}>
          {step === 'reason' ? (
            <>
              {heroSrc && (
                <button
                  type="button"
                  className={styles.sheetHero}
                  onClick={() =>
                    openPhoto(
                      mode === 'new'
                        ? objectionShotKey(itemId)
                        : (editingObjection?.afterPhoto ?? ''),
                    )
                  }
                  aria-label="사진 자세히 보기"
                >
                  <img src={heroSrc} alt="이의를 걸 사진" />
                  <span className={styles.sheetHeroZoom}>자세히 보기</span>
                </button>
              )}

              <Field label="이의 사유" required>
                {(id) => (
                  <Textarea
                    id={id}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="어느 부분이 왜 잘못됐는지 적어주세요"
                  />
                )}
              </Field>
            </>
          ) : (
            <>
              <RoomMap
                height={266}
                pins={[
                  ...spots.map((sp) => ({
                    no: sp.no,
                    x: sp.x,
                    y: sp.y,
                    h: sp.h,
                    dim: target != null && sp.no !== target,
                  })),
                  ...(place ? [{ no: spots.length + 1, x: place.x, y: place.y }] : []),
                ]}
                onPinClick={(no) => {
                  setTarget(Number(no));
                  setPlace(null);
                }}
                onPick={(at) => {
                  setPlace({ x: at.x, y: at.y });
                  setTarget(null);
                }}
                expandable
              />

              <PinPicker
                pins={spots.map((sp) => ({ no: sp.no, photo: sp.ref }))}
                value={place ? null : target}
                newOn={place != null}
                onChange={(no) => {
                  setTarget(no);
                  setPlace(null);
                }}
                onNew={() => {
                  setTarget(null);
                  setPlace(null);
                  toast('도면을 눌러 이의 자리를 표시해주세요');
                }}
              />
            </>
          )}
        </div>
      </BottomSheet>

      <LhStandardSheet open={lhOpen} onClose={() => setLhOpen(false)} />
    </ScreenLayout>
  );
}
