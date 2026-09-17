import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Input, Textarea } from '../../components/atoms/Field';
import { RadioRow } from '../../components/atoms/Primitives';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { CtaBar } from '../../components/molecules/BottomBar';
import { DashedAddCard } from '../../components/molecules/BuildingCard';
import { DetailLink } from '../../components/molecules/DetailLink';
import { NavBar } from '../../components/molecules/NavBar';
import { PinPicker } from '../../components/molecules/PinPicker';
import { StandardNoteBlock } from '../../components/molecules/StandardNote';
import { LhStandardSheet } from '../../components/organisms/LhStandardSheet';
import { PinRow, PinTotal } from '../../components/organisms/PinRow';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins } from '../../data/derive';
import { PIN_UNIT_COST } from '../../data/mock';
import { exitShotKey } from '../../data/photoKeys';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { activeTenant, totalRestoreCost, useAppStore } from '../../store/appStore';
import type { DamagePin } from '../../types/domain';
import { formatNumber } from '../../utils/format';
import styles from './ExitItem.module.css';

type DamageChoice = 'no-charge' | 'damaged';

/**
 * 파손 판정 시트의 탭 — Figma `2042:3681` 파손 사유 / `2042:3517` 파손 위치 표시.
 * 시트는 하나고 탭으로 오간다. `null` 이면 시트가 닫힌 상태다.
 */
type SheetStep = 'reason' | 'place';

const TABS: Array<{ id: SheetStep; label: string }> = [
  { id: 'reason', label: '파손 사유' },
  { id: 'place', label: '파손 위치 표시' },
];

/** Figma `1370:8498` 02 · `1521:2955` 02-1 · `1525:3879` 05 항목 상세 - 파손 판정 */
export default function ExitItem() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const toast = useToast((s) => s.show);
  const items = useAppStore((s) => activeTenant(s).items);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const shotSrc = useAppStore((s) => s.capturedPhotos[exitShotKey(itemId)]);
  const addPin = useAppStore((s) => s.addPin);
  const updatePin = useAppStore((s) => s.updatePin);
  const removePin = useAppStore((s) => s.removePin);
  const setVerdict = useAppStore((s) => s.setVerdict);
  const addPhoto = useAppStore((s) => s.addPhoto);
  const removePhoto = useAppStore((s) => s.removePhoto);
  const photoMarks = useAppStore((s) => s.photoMarks);
  const setPhotoMarks = useAppStore((s) => s.setPhotoMarks);
  const exitSheet = useAppStore((s) => s.exitSheet);
  const setExitSheet = useAppStore((s) => s.setExitSheet);
  const photoSrc = usePhotoSrc();

  const item = items.find((i) => i.id === itemId) ?? items[0];
  /* 판정은 항목마다 따로 쌓인다 — 벽지에서 찍은 핀이 전등 화면에 나오면 안 된다 */
  const itemPins = pins.filter((p) => p.itemId === item.id);
  /**
   * 파손 위치 후보. 이 항목에서 **이미 찍어 둔 사진**들이 각자 자리를 들고 있으므로
   * 퇴실 사진은 그 중 하나에 맞추거나(=대응), 아니면 도면에서 새 자리를 찍는다.
   */
  const spots = photoPins([item]);

  /* 기본값은 청구 없음. 이미 잡아 둔 핀이 있으면 파손 확인 상태로 연다 */
  const [choice, setChoice] = useState<DamageChoice>(
    itemPins.length > 0 ? 'damaged' : 'no-charge',
  );
  /* 청구 없음으로 넘길 때의 판정 스냅샷 — 파손 확인으로 되돌리면 그대로 살린다 */
  const judgedBefore = useRef<DamagePin[] | null>(null);

  const [step, setStep] = useState<SheetStep | null>(null);
  /** 방금 찍은 사진을 판정하는 중인지, 이미 있는 핀을 고치는 중인지 */
  const [mode, setMode] = useState<'new' | 'edit'>('new');
  /* 판정이 들어갈 핀. 새 사진을 아직 어느 자리에도 안 붙였으면 null */
  const [target, setTarget] = useState<number | null>(null);
  /* 고치는 중인 기존 판정의 핀 번호 */
  const [editing, setEditing] = useState<number | null>(null);
  /* 도면을 눌러 직접 찍은 자리 */
  const [place, setPlace] = useState<{ x: number; y: number } | null>(null);
  const [reason, setReason] = useState('');
  const [cost, setCost] = useState(PIN_UNIT_COST);
  const [lhOpen, setLhOpen] = useState(false);

  const editingPin = editing != null ? (itemPins.find((p) => p.no === editing) ?? null) : null;
  const targetSpot = target != null ? (spots.find((s) => s.no === target) ?? null) : null;
  /* 고른 자리에 이미 판정이 있으면 그걸 고치는 것이 된다 */
  const pinAtTarget = targetSpot
    ? (itemPins.find((p) => p.beforePhoto === targetSpot.ref) ?? null)
    : null;
  /* 기존 핀을 고치는 중이면 대기 중인 촬영본은 쓰지 않는다 */
  const freshShot = mode === 'new' ? shotSrc : undefined;
  const heroSrc = freshShot ?? (editingPin ? photoSrc(editingPin.afterPhoto) : null);

  const total = totalRestoreCost(itemPins);
  const canSave = choice === 'no-charge' || itemPins.length > 0;
  /* 자리를 찍었거나 기존 핀을 골랐어야 판정이 끝난다 */
  const canFinishPlace = target != null || place != null;

  const goCamera = () => navigate(`/landlord/exit/${item.id}/camera?next=exit`);

  const closeSheet = () => {
    setStep(null);
    setTarget(null);
    setEditing(null);
    setPlace(null);
    setExitSheet(null);
  };

  /* 자세히 보기에 다녀왔으면 적던 내용 그대로 시트를 되살린다.
     맡겨 둔 값은 시트를 닫거나 저장할 때 비운다 — 여기서 비우면 StrictMode 의
     첫 마운트가 지워 버려서 정작 살아남는 마운트에는 아무것도 안 남는다. */
  useEffect(() => {
    if (!exitSheet || exitSheet.screen !== 'exit' || exitSheet.itemId !== itemId) return;
    setStep(exitSheet.step);
    setMode(exitSheet.mode);
    setEditing(exitSheet.editing);
    setTarget(exitSheet.target);
    setPlace(exitSheet.place);
    setReason(exitSheet.reason);
    setCost(exitSheet.cost);
    setChoice('damaged');
  }, [exitSheet, itemId]);

  /* 촬영을 마치고 돌아오면 바로 파손 사유 시트를 연다 */
  useEffect(() => {
    if (search.get('shot') !== '1') return;
    setChoice('damaged');
    setMode('new');
    setTarget(null);
    setPlace(null);
    setReason('');
    setCost(PIN_UNIT_COST);
    setStep('reason');
    /* 뒤로 갔다 와도 시트가 다시 열리지 않게 쿼리는 지운다 */
    setSearch({}, { replace: true });
  }, [search, setSearch]);

  const pickNoCharge = () => {
    judgedBefore.current = itemPins;
    setChoice('no-charge');
    itemPins.forEach((p) => setVerdict(p.no, 'no-charge', 0, p.reason));
  };

  const pickDamaged = () => {
    /* 청구 없음으로 한 번 밀어 놓은 판정을 도로 살린다 */
    judgedBefore.current?.forEach((p) =>
      updatePin(p.no, { verdict: p.verdict, cost: p.cost, reason: p.reason }),
    );
    judgedBefore.current = null;
    setChoice('damaged');
  };

  const openPin = (pin: DamagePin) => {
    setMode('edit');
    setEditing(pin.no);
    setTarget(spots.find((s) => s.ref === pin.beforePhoto)?.no ?? null);
    setPlace(pin.beforePhoto ? null : { x: pin.x, y: pin.y });
    setReason(pin.reason);
    setCost(pin.cost || PIN_UNIT_COST);
    setStep('reason');
  };

  /* 촬영본을 핀 전용 키로 옮겨 둔다 — 다음 촬영이 덮어쓰지 않게 */
  const stashShot = () => {
    const key = `shot-${Date.now()}`;
    addPhoto(key, freshShot as string);
    /* 촬영 때 찍어 둔 동그라미도 같이 따라간다 */
    const marks = photoMarks[exitShotKey(itemId)];
    if (marks?.length) setPhotoMarks(key, marks);
    removePhoto(exitShotKey(itemId));
    return key;
  };

  /** 사진 한 장을 자세히 보기로 연다. 시트를 열어 둔 채면 적던 내용을 맡겨 두고 간다 */
  const openPhoto = (ref: string) => {
    if (step) {
      setExitSheet({ screen: 'exit', itemId, step, mode, editing, target, place, reason, cost });
    }
    navigate(`/landlord/photos/${encodeURIComponent(ref)}?item=${item.id}`);
  };

  const commit = () => {
    const shot = freshShot ? stashShot() : null;
    /* 자리를 골랐으면 그 자리의 입주 사진이 비교 대상, 새로 찍었으면 비교할 입주 사진이 없다 */
    const at = targetSpot ?? place ?? { x: 50, y: 45 };
    const before = targetSpot ? targetSpot.ref : '';
    /* 이미 그 자리에 판정이 있으면 새로 만들지 않고 고친다 */
    const existing = editingPin ?? pinAtTarget;

    if (existing) {
      updatePin(existing.no, {
        verdict: 'damaged',
        cost,
        reason,
        x: at.x,
        y: at.y,
        beforePhoto: before,
        ...(shot ? { afterPhoto: shot } : {}),
      });
    } else {
      addPin({
        itemId: item.id,
        x: at.x,
        y: at.y,
        room: item.room,
        beforePhoto: before,
        afterPhoto: shot ?? 'wall',
        memo: '',
        reason,
        verdict: 'damaged',
        cost,
      });
    }
    closeSheet();
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="상태기록" onShare={() => toast('공유 링크를 복사했습니다')} />}
      footer={
        <CtaBar>
          <Button
            fullWidth
            disabled={!canSave}
            onClick={() => {
              toast('저장했습니다');
              setTimeout(() => navigate('/landlord/settle'), 700);
            }}
          >
            저장하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        <RoomMap pins={itemPins.map((p) => ({ no: p.no, x: p.x, y: p.y }))} expandable />

        <div className={styles.body}>
          <Field label="항목 이름">
            {(id) => <Input id={id} defaultValue={item.name} readOnly />}
          </Field>

          <div className={styles.photoField}>
            <div className={styles.photoHead}>
              <span className={styles.photoTitle}>
                사진 <em>{item.photos.length}장</em>
              </span>
              <DetailLink onClick={() => navigate('/landlord/photos')} />
            </div>
            <div className={styles.thumbs}>
              {item.photos.map((p, i) => (
                <button
                  type="button"
                  key={`${p.ref}-${i}`}
                  className={styles.thumb}
                  onClick={() => openPhoto(p.ref)}
                  aria-label={`${i + 1}번째 사진 자세히 보기`}
                >
                  <img src={photoSrc(p.ref)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
            <p className={styles.caption}>{item.shotAt}에 찍은 사진</p>
          </div>

          <StandardNoteBlock onLhClick={() => setLhOpen(true)}>
            {item.standard}
          </StandardNoteBlock>

          <div className={styles.panel}>
            <span className={styles.panelTitle}>파손 여부</span>

            <RadioRow<DamageChoice>
              options={[
                { value: 'no-charge', label: '청구 없음', tone: 'success' },
                { value: 'damaged', label: '파손 확인', tone: 'warning' },
              ]}
              value={choice}
              onChange={(v) => (v === 'no-charge' ? pickNoCharge() : pickDamaged())}
            />

            {/* 파손 확인을 고르면 찍을 자리부터 만든다 (Figma 02-1) */}
            {choice === 'damaged' && (
              <>
                {itemPins.length > 0 && (
                  <div className={styles.pins}>
                    {itemPins.map((p) => (
                      <PinRow
                        key={p.no}
                        pin={p}
                        judged={p.verdict === 'damaged'}
                        onClick={() => openPin(p)}
                        onRemove={() => removePin(p.no)}
                      />
                    ))}
                  </div>
                )}

                <DashedAddCard icon="add-image" label="파손 사진 찍기" onClick={goCamera} />

                {itemPins.length > 0 && <PinTotal total={total} />}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 파손 판정 시트 — 탭 하나로 사유·위치를 오간다 (Figma `2042:3681` · `2042:3517`) */}
      <BottomSheet
        open={step !== null}
        onClose={closeSheet}
        label="파손 판정"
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

        {/* 탭을 바꿔도 시트 높이가 튀지 않게 본문 높이를 붙들어 둔다 */}
        <div className={styles.tabPanel}>
          {step === 'reason' ? (
            <>
              {heroSrc && (
                <button
                  type="button"
                  className={styles.sheetHero}
                  onClick={() =>
                    openPhoto(mode === 'new' ? exitShotKey(itemId) : (editingPin?.afterPhoto ?? ''))
                  }
                  aria-label="사진 자세히 보기"
                >
                  <img src={heroSrc} alt="퇴실 당시" />
                  <span className={styles.sheetHeroZoom}>자세히 보기</span>
                </button>
              )}

              <Field label="임대인 판단 사유" required variant="form">
                {(id) => (
                  <Textarea
                    id={id}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="어디가 어떻게 상했는지 적어주세요"
                  />
                )}
              </Field>

              <Field label="복구 가격" required variant="form">
                {(id) => (
                  <Input
                    id={id}
                    value={formatNumber(cost)}
                    inputMode="numeric"
                    onChange={(e) => setCost(Number(e.target.value.replace(/[^0-9]/g, '')) || 0)}
                  />
                )}
              </Field>
            </>
          ) : (
            <>
              <RoomMap
                height={266}
                pins={[
                  /* 이미 찍어 둔 사진들의 자리를 미리 올려 둔다 — 여기에 맞추면 된다 */
                  ...spots.map((sp) => ({
                    no: sp.no,
                    x: sp.x,
                    y: sp.y,
                    h: sp.h,
                    dim: target != null && sp.no !== target,
                  })),
                  /* 도면을 눌러 찍은 새 자리는 다음 번호로 미리 보여준다 */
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
                  toast('도면을 눌러 파손 자리를 표시해주세요');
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
