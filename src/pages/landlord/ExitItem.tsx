import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, InlineError, Input } from '../../components/atoms/Field';
import { MarkList, MarkOverlay } from '../../components/molecules/MarkList';
import { SegmentedRadio } from '../../components/molecules/SegmentedRadio';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { ConfirmDialog } from '../../components/molecules/ConfirmDialog';
import { CtaBar, HomeBar } from '../../components/molecules/BottomBar';
import { DashedAddCard } from '../../components/molecules/BuildingCard';
import { DetailLink } from '../../components/molecules/DetailLink';
import { NavBar } from '../../components/molecules/NavBar';
import { PinPicker } from '../../components/molecules/PinPicker';
import { StepHead } from '../../components/molecules/RoomPinBar';
import { StandardNoteBlock } from '../../components/molecules/StandardNote';
import { LhStandardSheet } from '../../components/organisms/LhStandardSheet';
import { PinRow, PinTotal } from '../../components/organisms/PinRow';
import { RoomToolsMap, pieceAtCard, randomSpotIn, type RoomCenter } from '../../components/organisms/RoomToolsMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins, shortItemName } from '../../data/derive';
import { PIN_UNIT_COST } from '../../data/mock';
import { exitShotKey } from '../../data/photoKeys';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { useReplaySheet } from '../../hooks/useReplaySheet';
import { activeTenant, totalRestoreCost, useAppStore } from '../../store/appStore';
import type { DamagePin, RoomName } from '../../types/domain';
import { formatNumber } from '../../utils/format';
import styles from './ExitItem.module.css';
import { Pressable } from '../../components/atoms/Pressable';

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
  /* 집 도면 — 파손 자리가 어느 방인지 가를 때 */
  const houseRoom = useAppStore((s) => activeTenant(s).room);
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
  /* 화면에 들어올 때 이미 적어 둔 게 있었는지 — 아래 "다 작성했어요" 버튼을 떠오르게 할지 가른다 */
  const hadDone = useRef(itemPins.length > 0);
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
  const [pendingRemove, setPendingRemove] = useState<number | null>(null);
  /** 방금 찍은 사진을 판정하는 중인지, 이미 있는 핀을 고치는 중인지 */
  const [mode, setMode] = useState<'new' | 'edit'>('new');
  /* UT 결과의 화면 재생 — ?ut-sheet=「파손 판정 · 탭」이면 그 탭으로 시트를 열어 둔다 */
  useReplaySheet((name, tab) => {
    if (name !== '파손 판정') return;
    setMode('new');
    setStep(tab === '파손 위치 표시' ? 'place' : 'reason');
  });
  /* 판정이 들어갈 핀. 새 사진을 아직 어느 자리에도 안 붙였으면 null */
  const [target, setTarget] = useState<number | null>(null);
  /* 고치는 중인 기존 판정의 핀 번호 */
  const [editing, setEditing] = useState<number | null>(null);
  /* 사진 자세히 보기에서 미리 골라 온 자리 — 위치 단계 지도가 그 방 · 그 핀으로 열린다. 손으로 다른 자리를 고르면 푼다 */
  const [presetPin, setPresetPin] = useState<number | undefined>(undefined);
  /* 다른 자리를 고르거나(새로 표시하기 · 도면 누르기 포함) 시트를 닫으면 미리 골라 온 자리는 놓아 준다 */
  useEffect(() => {
    if (presetPin != null && target !== presetPin) setPresetPin(undefined);
  }, [target, presetPin]);
  /* 도면을 눌러 직접 찍은 자리 */
  const [place, setPlace] = useState<{ x: number; y: number; h?: number } | null>(null);
  /* 고른 방 바닥 한가운데 — 「새로 표시하기」로 핀을 처음 놓는 자리 */
  const [roomCenter, setRoomCenter] = useState<RoomCenter | null>(null);
  /* 자리 고르기 1단계에서 고른 방의 핀 번호들 — 2단계 후보를 그 방 것만 보여 준다. null = 아직 방을 안 고름 */
  const [roomPinNos, setRoomPinNos] = useState<(number | string)[] | null>(null);
  /* 지금 고른 방 이름 — 벽에 찍은 자리를 옆방이 아니라 이 방으로 보게 (pieceAtCard prefer) */
  const [roomName, setRoomName] = useState<string | null>(null);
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
  /* 시트가 보고 있는 사진의 강조 표시 — 사유는 따로 적지 않고 이 표시(메모)들이 근거가 된다 */
  const sheetMarks =
    (mode === 'new'
      ? photoMarks[exitShotKey(itemId)]
      : editingPin
        ? photoMarks[editingPin.afterPhoto]
        : undefined) ?? [];

  const total = totalRestoreCost(itemPins);
  /* 자리를 찍었거나 기존 핀을 골랐어야 판정이 끝난다 */
  const canFinishPlace = target != null || place != null;
  /* 시트 버튼은 막지 않는다 — 누른 뒤에 빠진 칸을 그 자리에서 알린다 */
  const [reasonTried, setReasonTried] = useState(false);
  const [placeTried, setPlaceTried] = useState(false);
  /* 근거는 사진 위 강조 표시 — 표시가 하나도 없는 옛 기록은 그때 적어 둔 사유로 대신한다 */
  const canFinishReason = sheetMarks.length > 0 || !!reason.trim();
  const reasonError =
    reasonTried && !canFinishReason
      ? '강조 표시가 없어요. 사진을 다시 찍으며 기록할 곳을 표시해 주세요'
      : undefined;
  const placeError = placeTried && !canFinishPlace
      ? roomPinNos
        ? '입주 사진 자리를 고르거나, 도면을 눌러 새로 표시해 주세요'
        : '먼저 방을 골라 주세요'
      : undefined;
  const goPlace = () => {
    if (!canFinishReason) {
      setReasonTried(true);
      return;
    }
    setStep('place');
  };
  const finish = () => {
    /* 위치 탭으로 바로 넘어온 경우 — 근거부터 확인하게 사유 탭으로 돌려보낸다 */
    if (!canFinishReason) {
      setReasonTried(true);
      setStep('reason');
      return;
    }
    if (!canFinishPlace) {
      setPlaceTried(true);
      return;
    }
    commit();
  };

  /* 촬영→강조→이 화면은 히스토리 한 칸으로 접는다 — 안 그러면 파손을 기록하고 뒤로 가도 이 화면이 한 번 더 나온다 */
  const goCamera = () => navigate(`/landlord/exit/${item.id}/camera?next=exit`, { replace: true });

  const closeSheet = () => {
    setStep(null);
    setReasonTried(false);
    setPlaceTried(false);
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

  /* 촬영을 마치고 돌아오면 바로 파손 사유 시트를 연다.
     사진 자세히 보기의 「이 자리 파손 남기기」로 왔으면 그 사진의 자리(spot)를 위치로 미리 골라 둔다(2026-10-18) */
  useEffect(() => {
    if (search.get('shot') !== '1') return;
    const spot = Number(search.get('spot'));
    const preset = Number.isFinite(spot) && spot > 0 ? spot : null;
    setChoice('damaged');
    setMode('new');
    setEditing(null);
    setPresetPin(preset ?? undefined);
    setTarget(preset);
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
    setPlace(pin.beforePhoto ? null : { x: pin.x, y: pin.y, h: pin.h });
    setReason(pin.reason);
    setCost(pin.cost || PIN_UNIT_COST);
    setStep('reason');
  };

  /* 사진 자세히 보기의 「파손 기록 고치기」(?fix=핀 번호) — 그 판정 시트를 바로 연다 */
  useEffect(() => {
    const no = Number(search.get('fix'));
    if (!no) return;
    const pin = itemPins.find((p) => p.no === no);
    if (pin) {
      setChoice('damaged');
      openPin(pin);
    }
    setSearch({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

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
    /* 시트에서 왔으면(from=sheet) 사진 화면에서 강조 표시를 지울 수 있다 — 지금 적는 중인 사진이다 */
    /* 시트 밖(지도 · 사진 줄)에서 연 사진은 퇴거에서 왔다고 알려 — 그 화면에서 곧장 파손을 남길 수 있다 */
    navigate(`/landlord/photos/${encodeURIComponent(ref)}?item=${item.id}${step ? '&from=sheet' : '&from=exit'}`);
  };

  /** 시트 사진의 '자세히 보기' — 촬영 직후의 표시 화면으로 가서 표시를 더하거나 고친다 */
  const openMarkEditor = (ref: string) => {
    if (step) {
      setExitSheet({ screen: 'exit', itemId, step, mode, editing, target, place, reason, cost });
    }
    navigate(`/landlord/exit/${item.id}/mark?next=exit&edit=${encodeURIComponent(ref)}`);
  };

  const commit = () => {
    /* 저장되는 사유 = 강조 표시의 메모들. 메모가 없으면 옛 사유, 그것도 없으면 표시 개수로 남긴다 */
    const memoReason = sheetMarks
      .map((m) => m.memo.trim())
      .filter(Boolean)
      .join(' · ');
    const finalReason =
      memoReason || reason.trim() || (sheetMarks.length ? `강조 표시 ${sheetMarks.length}곳` : '');
    const shot = freshShot ? stashShot() : null;
    /* 자리를 골랐으면 그 자리의 입주 사진이 비교 대상, 새로 찍었으면 비교할 입주 사진이 없다 */
    const at = targetSpot ?? place ?? { x: 50, y: 45 };
    const before = targetSpot ? targetSpot.ref : '';
    /* 파손 자리의 방 — 고른 사진 자리면 그 사진의 방, 도면을 눌렀으면 누른 자리의 방, 아니면 항목의 방 */
    const damageRoom = (targetSpot?.room ??
      (place ? pieceAtCard(houseRoom, place, roomName)?.name : undefined) ??
      item.room) as RoomName;
    /* 이미 그 자리에 판정이 있으면 새로 만들지 않고 고친다 */
    const existing = editingPin ?? pinAtTarget;

    if (existing) {
      updatePin(existing.no, {
        verdict: 'damaged',
        cost,
        reason: finalReason,
        x: at.x,
        y: at.y,
        h: at.h,
        room: damageRoom,
        beforePhoto: before,
        ...(shot ? { afterPhoto: shot } : {}),
      });
    } else {
      addPin({
        itemId: item.id,
        x: at.x,
        y: at.y,
        h: at.h,
        room: damageRoom,
        beforePhoto: before,
        afterPhoto: shot ?? 'room/overview',
        memo: '',
        reason: finalReason,
        verdict: 'damaged',
        cost,
      });
    }
    closeSheet();
    /* 어느 방의 무엇인지까지 — "침실 전등 파손을 기록했어요" (UT 4번 과제가 이 안내로 성공을 가린다) */
    toast(`${damageRoom} ${item.name} 파손을 기록했어요`);
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title={shortItemName(item.name)} onShare={() => toast('공유 링크를 복사했습니다')} />}
      /* 저장 버튼을 두지 않는다 — 판정은 시트의 「완료」·「청구 없음」을 고르는 순간 저장된다(입주 기록과 같은 규칙).
         다 봤으면 뒤로 가서 목록에서 다음 항목을 연다 */
      /* 판정은 시트에서 고르는 순간 저장된다 — 파손을 하나라도 적었으면 아래에 "다 작성했어요"가 나타나
         누르면 퇴거 기록 목록으로 돌아가 다음 항목을 연다. 아직 없으면 버튼 없이 홈바만 */
      footer={
        itemPins.length > 0 ? (
          <CtaBar>
            {/* 들어올 때부터 있던 버튼은 그대로, 보는 도중 처음 생기면 떠오르며 나타난다 */}
            <div className={styles.doneCta} data-motion={hadDone.current ? undefined : 'cta-reveal'}>
              <Button fullWidth onClick={() => navigate('/landlord/exit', { replace: true })}>
                파손 여부를 다 작성했어요
              </Button>
            </div>
          </CtaBar>
        ) : (
          <HomeBar />
        )
      }
    >
      <div className={styles.screen}>
        {/* 이 항목의 사진 자리는 번호 핀(아래 사진 줄·파손 위치 표시와 같은 번호, 누르면 썸네일 → 사진),
            입주 사진 없이 새 자리에 찍은 파손은 그 다음 번호로. 방 도구로 그 방에 다가가 본다(이 항목 핀이 있는 방만).
            파손으로 판정한 자리는 빨간 핀, 청구 없음으로 넘긴 자리는 흐리게 — 퇴거 기록 목록 지도와 같은 표시(2026-10-18) */}
        <RoomToolsMap
          pins={[
            ...spots.map((sp) => {
              const judged = itemPins.find((p) => p.beforePhoto === sp.ref);
              return {
                no: sp.no,
                x: sp.x,
                y: sp.y,
                h: sp.h,
                thumb: photoSrc(sp.ref),
                room: sp.room,
                damage: judged?.verdict === 'damaged',
                dim: judged?.verdict === 'no-charge',
              };
            }),
            ...itemPins
              .filter((p) => !p.beforePhoto)
              .map((p, i) => ({
                no: spots.length + i + 1,
                x: p.x,
                y: p.y,
                h: p.h,
                room: p.room,
                damage: p.verdict === 'damaged',
                dim: p.verdict === 'no-charge',
              })),
          ]}
          onPinClick={(no) => {
            const sp = spots.find((s) => s.no === no);
            if (sp) openPhoto(sp.ref);
          }}
          expandable
          /* 사진 블록은 지도 아래 방 · 사진 줄과 합쳤다 — 같은 사진이 두 번 나왔다. 찍은 날 · 자세히 보기만 그 줄 아래에 */
          barFoot={
            <>
              <span className={styles.caption}>
                {item.shotAt}에 찍은 사진 <em>{item.photos.length}장</em>
              </span>
              <DetailLink onClick={() => navigate(`/landlord/photos?item=${item.id}`)} />
            </>
          }
          empty="아직 퇴거기록이 없어요"
        />

        <div className={styles.body}>
          <Field label="항목 이름">
            {(id) => <Input id={id} defaultValue={item.name} readOnly />}
          </Field>

          <StandardNoteBlock onLhClick={() => setLhOpen(true)}>
            {item.standard}
          </StandardNoteBlock>

          <div className={styles.panel}>
            <span className={styles.panelTitle}>파손 여부</span>

            <SegmentedRadio<DamageChoice>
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
                  <div className={styles.pins} data-motion="reveal">
                    {itemPins.map((p) => (
                      <PinRow
                        key={p.no}
                        pin={p}
                        judged={p.verdict === 'damaged'}
                        onClick={() => openPin(p)}
                        onRemove={() => setPendingRemove(p.no)}
                      />
                    ))}
                  </div>
                )}

                <div className={styles.shoot} data-motion="reveal">
                  <DashedAddCard icon="add-image" label="파손 사진 찍기" onClick={goCamera} />
                </div>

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
            <Button onClick={goPlace}>
              다음으로
            </Button>
          ) : (
            <Button onClick={finish}>
              완료하기
            </Button>
          )
        }
      >
        <div className={styles.tabs} role="tablist">
          {TABS.map((t) => (
            <Pressable
              feedback="chip"
              key={t.id}
              role="tab"
              aria-selected={step === t.id}
              className={`${styles.tab} ${step === t.id ? styles.tabOn : ''}`}
              onClick={() => setStep(t.id)}
            >
              {t.label}
            </Pressable>
          ))}
        </div>

        {/* 탭을 바꿔도 시트 높이가 튀지 않게 본문 높이를 붙들어 둔다 */}
        <div className={styles.tabPanel}>
          {step === 'reason' ? (
            <>
              {heroSrc && (
                <Pressable
                  feedback="card"
                  className={styles.sheetHero}
                  onClick={() =>
                    openMarkEditor(mode === 'new' ? exitShotKey(itemId) : (editingPin?.afterPhoto ?? ''))
                  }
                  aria-label="사진 자세히 보기"
                >
                  <img src={heroSrc} alt="퇴실 당시" />
                  <MarkOverlay marks={sheetMarks} />
                  <span className={styles.sheetHeroZoom}>자세히 보기</span>
                </Pressable>
              )}

              {/* 사유를 따로 적지 않는다 — 촬영 때 사진 위에 표시한 곳(메모)이 판단 근거다 */}
              <Field label="사진에 강조한 부분" required error={reasonError}>
                {(id) => <MarkList id={id} marks={sheetMarks} fallback={reason} />}
              </Field>

              <Field label="복구 가격" required>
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
              {/* 입주 기록과 같은 방 · 핀 도구 — 「전체」로 시작해 방부터 직접 고른다(이 항목 사진이 한 방에만 있으면 그 방이 골라져 있다).
                  도면의 다른 방을 찍으면 그 방이 따라 골라진다 */}
              <RoomToolsMap
                roomSource="house"
                roomFollowsPin
                steps
                onRoomChange={(r, how) => {
                  setRoomPinNos(r ? r.pins : null);
                  setRoomName(r?.name || null);
                  setRoomCenter(r?.center ?? null);
                  /* 방을 바꾸면 고른 자리를 푼다 — 고른 방과 자리가 늘 같은 방. 도면을 찍어 방이 바뀐 거면 이어서 onPick 이 새 자리를 놓는다 */
                  if (how === 'user') {
                    setTarget(null);
                    setPlace(null);
                    setPresetPin(undefined);
                  }
                }}
                /* 사진 자세히 보기에서 골라 온 자리면 그 방 · 그 핀으로 연다 */
                selectedPin={presetPin}
                height={266}
                pins={[
                  /* 이미 찍어 둔 사진들의 자리를 미리 올려 둔다 — 여기에 맞추면 된다 */
                  ...spots.map((sp) => ({
                    no: sp.no,
                    x: sp.x,
                    y: sp.y,
                    h: sp.h,
                    dim: target != null && sp.no !== target,
                    room: sp.room,
                  })),
                  /* 도면을 눌러 찍은 새 자리는 다음 번호로 미리 보여준다 — 방은 찍은 자리의 방 */
                  ...(place
                    ? [{
                        no: spots.length + 1,
                        x: place.x,
                        y: place.y,
                        h: place.h,
                        room: pieceAtCard(houseRoom, place, roomName)?.name ?? item.room,
                      }]
                    : []),
                ]}
                onPinClick={(no) => {
                  setTarget(Number(no));
                  setPlace(null);
                }}
                onPick={(at) => {
                  /* 누른 표면의 높이까지 — 빼면 기본 높이(벽 중간)에 서서, 바닥을 눌러도 핀이 벽 쪽에 붙어 보인다 */
                  setPlace({ x: at.x, y: at.y, h: at.h });
                  setTarget(null);
                }}
                expandable
              />

              {/* 2단계 — 고른 방의 입주 사진 자리만. 고른 핀 썸네일(입주 사진) 위에 지금 사진을 얹는다 */}
              {roomPinNos && (
                <div className={styles.pickStep}>
                  <StepHead no={2}>자리 고르기</StepHead>
                  <PinPicker
                    pins={spots.filter((sp) => roomPinNos.includes(sp.no)).map((sp) => ({ no: sp.no, photo: sp.ref, room: sp.room }))}
                    afterSrc={heroSrc ?? undefined}
                    value={place ? null : target}
                    newOn={place != null}
                    onChange={(no) => {
                      setTarget(no);
                      setPlace(null);
                    }}
                    onNew={() => {
                      /* 고른 방 한가운데 근처(살짝 랜덤)에 새 핀을 바로 떨어뜨린다(지도의 새 핀 등장 — 떨어져 꽂힌다). 옮기는 건 도면을 눌러서 */
                      setTarget(null);
                      setPlace(roomCenter && randomSpotIn(roomCenter));
                      toast('도면을 누르면 파손 자리를 옮길 수 있어요');
                    }}
                  />
                </div>
              )}
              {placeError && <InlineError>{placeError}</InlineError>}
            </>
          )}
        </div>
      </BottomSheet>

      <LhStandardSheet open={lhOpen} onClose={() => setLhOpen(false)} />
      <ConfirmDialog
        open={pendingRemove !== null}
        title="파손 기록을 삭제할까요?"
        description="삭제한 파손 기록과 복구 금액은 다시 되돌릴 수 없어요."
        confirmLabel="삭제"
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove !== null) removePin(pendingRemove);
          setPendingRemove(null);
        }}
      />
    </ScreenLayout>
  );
}
