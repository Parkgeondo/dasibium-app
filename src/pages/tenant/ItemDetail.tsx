import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { Field, InlineError, Input } from '../../components/atoms/Field';
import { MarkList, MarkOverlay } from '../../components/molecules/MarkList';
import { Divider } from '../../components/atoms/Primitives';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { ConfirmDialog } from '../../components/molecules/ConfirmDialog';
import { DashedAddCard } from '../../components/molecules/BuildingCard';
import { DetailLink } from '../../components/molecules/DetailLink';
import { NavBar } from '../../components/molecules/NavBar';
import { PinPicker } from '../../components/molecules/PinPicker';
import { StepHead } from '../../components/molecules/RoomPinBar';
import { SegmentedRadio } from '../../components/molecules/SegmentedRadio';
import { StandardNoteBlock } from '../../components/molecules/StandardNote';
import { Stepper } from '../../components/molecules/Stepper';
import type { StepItem } from '../../components/molecules/Stepper';
import { LhStandardSheet } from '../../components/organisms/LhStandardSheet';
import { PinRow } from '../../components/organisms/PinRow';
import { RoomToolsMap, pieceAtCard, randomSpotIn, type RoomCenter } from '../../components/organisms/RoomToolsMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { freshPhotoRefs, photoPins, shortItemName } from '../../data/derive';
import { NewDot } from '../../components/atoms/NewDot';
import { useShareFocus } from '../../hooks/useShareFocus';
import { objectionShotKey } from '../../data/photoKeys';
import { TODAY } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { useReplaySheet } from '../../hooks/useReplaySheet';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { ObjectionPin, RoomName } from '../../types/domain';
import styles from './ItemDetail.module.css';
import { Pressable } from '../../components/atoms/Pressable';
import { nowKo, useChat } from '../../features/chat/useChat';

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

/**
 * 이의 처리 진행 이력. 첫 단계 날짜는 처음 이의를 등록한 날이다.
 * 임대인 쪽 처리 단계는 아직 데이터가 없어 "확인 중"에 머문다.
 */
const historyOf = (filedAt: string, replied: boolean, locked: boolean): StepItem[] => [
  { title: '이의 전달 완료', caption: filedAt, state: 'done' },
  {
    title: replied ? '임대인 답변 완료' : '임대인 확인 중',
    caption: replied ? '임대인이 답변을 남겼어요' : '임대인이 검토하고 있어요',
    state: replied ? 'done' : 'current',
  },
  {
    title: '상태 확인 완료',
    caption: locked ? '최종 확인을 마쳐 기록이 확정됐어요' : '합의가 끝나면 기록이 확정돼요',
    state: locked ? 'done' : replied ? 'current' : 'wait',
  },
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
  const locked = useAppStore((s) => activeTenant(s).confirm.stage === 'done');
  const replied = useAppStore((s) => s.landlordReplied);
  const [pendingRemove, setPendingRemove] = useState<number | null>(null);
  const shotSrc = useAppStore((s) => s.capturedPhotos[objectionShotKey(itemId)]);
  const addObjection = useAppStore((s) => s.addObjection);
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const tenantName = useAppStore((s) => activeTenant(s).contract.tenantName);
  const sendChat = useChat((s) => s.send);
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
  /* 새로 공유된 사진 — 사진·핀 모서리에 점 */
  const fresh = freshPhotoRefs(useAppStore((s) => activeTenant(s)), 'tenant');
  /* 대화방 공유 카드에서 눌러 들어왔을 때만 — 이번에 바뀐 사진·기준에 테두리.
     새로 공유된 항목도 수정된 항목과 같은 표시(사진 전부가 "바뀐 사진")로 통일한다 */
  const focus = useShareFocus(item.id);
  const changedRefs = new Set(focus?.photoRefs ?? []);
  /* 이의도 항목마다 따로 쌓인다 */
  const itemObjections = objections.filter((o) => o.itemId === item.id);
  /* 화면에 들어올 때 이미 적어 둔 게 있었는지 — 아래 "다 작성했어요" 버튼을 떠오르게 할지 가른다 */
  const hadDone = useRef(itemObjections.length > 0);

  const [verdict, setVerdict] = useState<Verdict>(
    itemObjections.length > 0 ? 'raised' : 'none',
  );
  const [lhOpen, setLhOpen] = useState(false);

  const [step, setStep] = useState<SheetStep | null>(null);
  const [mode, setMode] = useState<'new' | 'edit'>('new');
  /* UT 결과의 화면 재생 — ?ut-sheet=「이의 등록 · 탭」이면 그 탭으로 시트를 열어 둔다 */
  useReplaySheet((name, tab) => {
    if (name !== '이의 등록') return;
    setMode('new');
    setStep(tab === '이의 위치 표시' ? 'place' : 'reason');
  });
  /** 고치는 중인 기존 이의 번호 */
  const [editing, setEditing] = useState<number | null>(null);
  /** 고른 자리(입주 사진) 번호 */
  const [target, setTarget] = useState<number | null>(null);
  const [place, setPlace] = useState<{ x: number; y: number; h?: number } | null>(null);
  /* 고른 방 바닥 한가운데 — 「새로 표시하기」로 핀을 처음 놓는 자리 */
  const [roomCenter, setRoomCenter] = useState<RoomCenter | null>(null);
  /* 자리 고르기 1단계에서 고른 방의 핀 번호들 — 2단계 후보를 그 방 것만 보여 준다. null = 아직 방을 안 고름 */
  const [roomPinNos, setRoomPinNos] = useState<(number | string)[] | null>(null);
  const [reason, setReason] = useState('');

  const editingObjection =
    editing != null ? (itemObjections.find((o) => o.no === editing) ?? null) : null;
  const targetSpot = target != null ? (spots.find((s) => s.no === target) ?? null) : null;
  /* 집 도면 — 이의 자리가 어느 방인지 가를 때 */
  const houseRoom = useAppStore((st) => activeTenant(st).room);
  const atTarget = targetSpot
    ? (itemObjections.find((o) => o.beforePhoto === targetSpot.ref) ?? null)
    : null;
  const freshShot = mode === 'new' ? shotSrc : undefined;
  const heroSrc = freshShot ?? (editingObjection ? photoSrc(editingObjection.afterPhoto) : null);
  /* 시트가 보고 있는 사진의 강조 표시 — 사유는 따로 적지 않고 이 표시(메모)들이 근거가 된다 */
  const sheetMarks =
    (mode === 'new'
      ? photoMarks[objectionShotKey(itemId)]
      : editingObjection
        ? photoMarks[editingObjection.afterPhoto]
        : undefined) ?? [];
  const canFinishPlace = target != null || place != null;
  /* 시트 버튼은 막지 않는다 — 누른 뒤에 빠진 칸을 그 자리에서 알린다 */
  const [reasonTried, setReasonTried] = useState(false);
  const [placeTried, setPlaceTried] = useState(false);
  /* 근거는 사진 위 강조 표시 — 표시가 하나도 없는 옛 이의는 그때 적어 둔 사유로 대신한다 */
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

  /* 바뀐 사진이 5장 뒤로 밀려 가려지지 않게 앞으로 */
  const ordered = changedRefs.size
    ? [...item.photos.filter((p) => changedRefs.has(p.ref)), ...item.photos.filter((p) => !changedRefs.has(p.ref))]
    : item.photos;
  const shown = ordered.slice(0, 5);
  const rest = item.photos.length - shown.length;

  /* 촬영→강조→이 화면은 히스토리 한 칸으로 접는다 — 안 그러면 이의를 등록하고 뒤로 가도 이 화면이 한 번 더 나온다 */
  const goCamera = () => navigate(`/tenant/items/${item.id}/camera?next=objection`, { replace: true });

  const closeSheet = () => {
    setStep(null);
    setReasonTried(false);
    setPlaceTried(false);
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

  /* 촬영(또는 사진 위 표시)을 마치고 돌아오면 바로 이의 사유 시트를 연다.
     사진 자세히 보기에서 왔으면 그 사진의 자리(spot)를 위치로 미리 골라 둔다 */
  useEffect(() => {
    if (search.get('shot') !== '1') return;
    const spot = Number(search.get('spot'));
    setVerdict('raised');
    setMode('new');
    setEditing(null);
    setTarget(Number.isFinite(spot) && spot > 0 ? spot : null);
    setPlace(null);
    setReason('');
    setStep('reason');
    setSearch({}, { replace: true });
  }, [search, setSearch]);

  const openObjection = (o: ObjectionPin) => {
    setMode('edit');
    setEditing(o.no);
    setTarget(spots.find((s) => s.ref === o.beforePhoto)?.no ?? null);
    setPlace(o.beforePhoto ? null : { x: o.x, y: o.y, h: o.h });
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
    /* 시트에서 왔으면(from=sheet) 사진 화면에 '이의 등록하기'를 달지 않는다 — 이미 이의를 적는 중이다 */
    navigate(`/tenant/photos/${encodeURIComponent(ref)}?item=${item.id}${step ? '&from=sheet' : ''}`);
  };

  /** 시트 사진의 '자세히 보기' — 촬영 직후의 표시 화면으로 가서 표시를 더하거나 고친다 */
  const openMarkEditor = (ref: string) => {
    if (step) {
      setExitSheet({ screen: 'objection', itemId, step, mode, editing, target, place, reason, cost: 0 });
    }
    navigate(`/tenant/items/${item.id}/mark?next=objection&edit=${encodeURIComponent(ref)}`);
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
    /* 저장되는 사유 = 강조 표시의 메모들. 메모가 없으면 옛 사유, 그것도 없으면 표시 개수로 남긴다 */
    const memoReason = sheetMarks
      .map((m) => m.memo.trim())
      .filter(Boolean)
      .join(' · ');
    const finalReason =
      memoReason || reason.trim() || (sheetMarks.length ? `강조 표시 ${sheetMarks.length}곳` : '');
    const shot = freshShot ? stashShot() : null;
    const at = targetSpot ?? place ?? { x: 50, y: 45 };
    const before = targetSpot ? targetSpot.ref : '';
    /* 어느 방 쪽인지 — 고른 사진 자리면 그 사진의 방, 도면을 눌렀으면 누른 자리의 방, 아니면 항목의 방 */
    const objRoom = (targetSpot?.room ?? (place ? pieceAtCard(houseRoom, place)?.name : undefined) ?? item.room) as RoomName;
    const existing = editingObjection ?? atTarget;

    /* 등록·수정 모두 여기서 끝난다 — 하단 CTA 를 없앤 뒤로 이 시트가 유일한 마무리 지점이다 */
    if (existing) {
      updateObjection(existing.no, {
        reason: finalReason,
        x: at.x,
        y: at.y,
        h: at.h,
        beforePhoto: before,
        ...(shot ? { afterPhoto: shot } : {}),
      });
    } else {
      const no = addObjection({
        itemId: item.id,
        x: at.x,
        y: at.y,
        h: at.h,
        room: objRoom,
        beforePhoto: before,
        afterPhoto: shot ?? 'wall',
        reason: finalReason,
        filedAt: TODAY,
      });
      /* 새 이의는 임대인 대화에도 올린다 — 임대인이 거기서 답하고, 이의 목록의 이 행도 그 대화로 이어진다 */
      sendChat(tenantId, {
        fromTenant: true,
        who: `${tenantName} (임차인)`,
        text: finalReason,
        time: nowKo(),
        attachment: shot ?? (before || undefined),
        room: objRoom,
        objectionNo: no,
      });
    }
    /* 어느 방의 무엇인지까지 — "침실 방문 손잡이에 이의를 등록했어요" (UT 임차인 2번 과제가 이 안내로 성공을 가린다) */
    const what = `${objRoom} ${item.name.split('·')[0]}`;
    toast(existing ? `${what} 이의를 수정했어요` : `${what}에 이의를 등록했어요`);
    closeSheet();
  };

  return (
    <ScreenLayout
      gutter={false}
      /* 이의는 "이의 사진 찍기"(아래 패널)로 걸고, 확인은 최종 확인 화면에서 한 번에 한다.
         이의를 하나라도 걸었으면 아래에 "다 작성했어요"가 나타나 항목 목록으로 돌아가 다음 항목을 연다 */
      header={<NavBar title={shortItemName(item.name)} />}
      footer={
        itemObjections.length > 0 && !locked ? (
          <CtaBar>
            {/* 들어올 때부터 있던 버튼은 그대로, 보는 도중 처음 생기면 떠오르며 나타난다 */}
            <div className={styles.doneCta} data-motion={hadDone.current ? undefined : 'cta-reveal'}>
              <Button fullWidth onClick={() => navigate('/tenant/items', { replace: true })}>
                이의를 다 작성했어요
              </Button>
            </div>
          </CtaBar>
        ) : undefined
      }
    >
      <div className={styles.screen}>
        {/* 임대인 상태기록과 같은 방 도구 — 이 항목 사진이 있는 방만 버튼으로 */}
        <RoomToolsMap
          pins={spots.map((p) => ({
            no: p.no,
            x: p.x,
            y: p.y,
            h: p.h,
            room: p.room,
            thumb: photoSrc(p.ref),
            /* 메시지로 들어왔으면 점 대신 테두리 표시 하나로 */
            fresh: !focus && fresh.has(p.ref),
            dim: changedRefs.size > 0 && !changedRefs.has(p.ref),
          }))}
          /* 핀 → 썸네일 → 누르면 그 사진 자세히보기 */
          onPinClick={(no) => {
            const spot = spots.find((p) => p.no === no);
            if (spot) navigate(`/tenant/photos/${encodeURIComponent(spot.ref)}?item=${item.id}`);
          }}
          expandable
        />

        <div className={styles.body}>
          <Field label="항목 이름">
            {(id) => <Input id={id} defaultValue={item.name} readOnly />}
          </Field>

          <div className={styles.photoField}>
            <div className={styles.photoHead}>
              <span className={styles.photoTitle}>
                사진 <em>{item.photos.length}장</em>
              </span>
              <DetailLink onClick={() => navigate(`/tenant/photos?item=${item.id}`)} />
            </div>

            <div className={styles.thumbs}>
              {shown.map((p, i) => {
                const isLast = i === shown.length - 1 && rest > 0;
                return (
                  <Pressable
                    feedback="card"
                    key={`${p.ref}-${i}`}
                    className={[
                      styles.thumb,
                      isLast && styles.thumbMore,
                      changedRefs.has(p.ref) && styles.changed,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    data-rest={isLast ? `+${rest}` : undefined}
                    onClick={() => openPhoto(p.ref)}
                  >
                    <img src={photoSrc(p.ref)} alt="" loading="lazy" />
                    {!focus && fresh.has(p.ref) && <NewDot className={styles.thumbNew} />}
                  </Pressable>
                );
              })}
            </div>

            <p className={styles.caption}>{item.shotAt}에 찍은 사진</p>
          </div>

          {/* 임차인은 기준 문구를 고칠 수 없다 — 편집·초기화 버튼 없음 */}
          <StandardNoteBlock onLhClick={() => setLhOpen(true)} highlight={!!focus?.standardChanged}>
            {item.standard}
          </StandardNoteBlock>

          <div className={styles.objectionPanel}>
            <span className={styles.panelTitle}>이의 여부</span>
            {locked && (
              <p className={styles.lockedBanner} role="status">
                최종 확인을 마쳐 수정할 수 없는 기록이에요
              </p>
            )}
            <SegmentedRadio<Verdict>
              options={[
                { value: 'none', label: '이의 없음' },
                { value: 'raised', label: '이의 있음', tone: 'warning' },
              ]}
              value={verdict}
              onChange={(v) => {
                if (locked) {
                  toast('최종 확인을 마쳐 수정할 수 없어요');
                  return;
                }
                setVerdict(v);
              }}
            />

            {/* 이의 있음을 고르면 사진부터 찍는다 — 임대인 파손 판정과 같은 흐름 */}
            {verdict === 'raised' && (
              <>
                {itemObjections.length > 0 && (
                  <div className={styles.pinList} data-motion="reveal">
                    {itemObjections.map((o) => (
                      <PinRow
                        key={o.no}
                        pin={o}
                        labels={['입주', '이의']}
                        right={o.filedAt}
                        onClick={() =>
                          locked
                            ? toast('최종 확인을 마쳐 이의를 수정할 수 없어요')
                            : openObjection(o)
                        }
                        onRemove={locked ? undefined : () => setPendingRemove(o.no)}
                      />
                    ))}
                  </div>
                )}

                {!locked && (
                  <div data-motion="reveal">
                    <DashedAddCard icon="add-image" label="이의 사진 찍기" onClick={goCamera} />
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* 이의를 실제로 등록한 뒤에만 — "이의 있음"을 고르기만 한 상태에선 진행할 게 없다 */}
        {itemObjections.length > 0 && (
          <>
            <Divider thick />

            <h2 className={styles.historyTitle} data-motion="reveal">
              처리 진행 이력
            </h2>
            <div className={styles.history} data-motion="reveal">
              <Stepper steps={historyOf(itemObjections[0].filedAt, replied, locked)} />
            </div>
          </>
        )}
      </div>

      {/* 이의 시트 — 탭 하나로 사유·위치를 오간다 (임대인 판정 시트와 같은 구성) */}
      <BottomSheet
        open={step !== null}
        onClose={closeSheet}
        label="이의 등록"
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

        <div className={styles.tabPanel}>
          {step === 'reason' ? (
            <>
              {heroSrc && (
                <Pressable
                  feedback="card"
                  className={styles.sheetHero}
                  onClick={() =>
                    openMarkEditor(
                      mode === 'new'
                        ? objectionShotKey(itemId)
                        : (editingObjection?.afterPhoto ?? ''),
                    )
                  }
                  aria-label="사진 자세히 보기"
                >
                  <img src={heroSrc} alt="이의를 걸 사진" />
                  <MarkOverlay marks={sheetMarks} />
                  <span className={styles.sheetHeroZoom}>자세히 보기</span>
                </Pressable>
              )}

              {/* 사유를 따로 적지 않는다 — 촬영 때 사진 위에 표시한 곳(메모)이 이의의 근거다 */}
              <Field label="사진에 강조한 부분" required error={reasonError}>
                {(id) => <MarkList id={id} marks={sheetMarks} fallback={reason} />}
              </Field>
            </>
          ) : (
            <>
              {/* 임대인 파손 위치 표시와 같은 방 · 핀 도구 — 이 항목의 방이 골라진 채로 시작하고,
                  도면의 다른 방을 찍으면 그 방이 따라 골라진다 */}
              <RoomToolsMap
                roomSource="house"
                initialRoom={item.room}
                roomFollowsPin
                steps
                onRoomChange={(r, how) => {
                  setRoomPinNos(r ? r.pins : null);
                  setRoomCenter(r?.center ?? null);
                  /* 방을 바꾸면 고른 자리를 푼다 — 고른 방과 자리가 늘 같은 방. 도면을 찍어 방이 바뀐 거면 이어서 onPick 이 새 자리를 놓는다 */
                  if (how === 'user') {
                    setTarget(null);
                    setPlace(null);
                  }
                }}
                height={266}
                pins={[
                  ...spots.map((sp) => ({
                    no: sp.no,
                    x: sp.x,
                    y: sp.y,
                    h: sp.h,
                    room: sp.room,
                    dim: target != null && sp.no !== target,
                  })),
                  ...(place
                    ? [{
                        no: spots.length + 1,
                        x: place.x,
                        y: place.y,
                        h: place.h,
                        room: pieceAtCard(houseRoom, place)?.name ?? item.room,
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
                      toast('도면을 누르면 이의 자리를 옮길 수 있어요');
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
        title="이의를 삭제할까요?"
        description="삭제한 이의 내용은 다시 되돌릴 수 없어요."
        confirmLabel="삭제"
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove !== null) removeObjection(pendingRemove);
          setPendingRemove(null);
        }}
      />
    </ScreenLayout>
  );
}
