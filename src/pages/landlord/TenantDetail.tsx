import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Divider, InfoRow } from '../../components/atoms/Primitives';
import { ConfirmDialog } from '../../components/molecules/ConfirmDialog';
import { NavBar } from '../../components/molecules/NavBar';
import { LeaseTrack, StageCards, type Stage, type StageState } from '../../components/organisms/StageCards';
import { RoomToolsMap } from '../../components/organisms/RoomToolsMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { daysUntil, freshPhotoRefs, photoPins } from '../../data/derive';
import { TODAY } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, tenantById, useAppStore } from '../../store/appStore';
import { formatWon, shortUnit } from '../../utils/format';
import styles from './TenantDetail.module.css';

/** 퇴거일 며칠 전부터 퇴거 기록을 "지금 단계"로 올릴지 */
export const EXIT_SOON_DAYS = 30;

/** 펼친 카드 일러스트 — Figma `2652:4987` 단계별 포커스에서 카드 크기만큼 잘라 낸 SVG (2026-10-16) */
const HERO = {
  moveIn: '/images/stage/focus-move-in.svg',
  confirm: '/images/stage/focus-confirm.svg',
  moveOut: '/images/stage/focus-move-out.svg',
};

/** '2028.06.20' 에서 n일 앞뒤 날짜 */
function shiftDays(dot: string, n: number): string {
  const d = new Date(dot.replaceAll('.', '-'));
  d.setDate(d.getDate() + n);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

/**
 * Figma 02 세입자 상세. UT 뒤 Figma와 다르게 바꿈 (2026-10-11, 시안 `2587:4921` B3-3 D1).
 * UT 2026-10-10: 입주 기록에 사진을 더하려던 8명 중 5명이 하단 고정 「퇴거 기록 하기」를 눌렀다(4명은 첫 터치).
 * → 하단 버튼과 "입주 기록 요약"·"임차인 확인 상태" 블록을 없애고, 계약 정보 아래에
 *   입주 기록 → 임차인 확인 → 퇴거 기록 세 단계를 둔다. 지금 할 단계 한 장만 펼쳐 주 버튼을 그 안에 둔다.
 */
export default function TenantDetail() {
  const { tenantId } = useParams();
  const navigate = useNavigate();
  const found = useAppStore((s) => tenantById(s, tenantId));
  const tenant = useAppStore((s) => tenantById(s, tenantId) ?? activeTenant(s));
  const currentTenantId = useAppStore((s) => s.currentTenantId);
  const selectTenant = useAppStore((s) => s.selectTenant);
  const { contract, items, confirm } = tenant;
  /* 도면 위 핀 = 위치가 찍힌 입주 기록 사진 */
  const pins = photoPins(items);
  const fresh = freshPhotoRefs(tenant, 'landlord');
  const photoSrc = usePhotoSrc();

  /* 주소로 바로 들어온 경우에도 아래 화면들(기록·정산·대화)이 이 세입자를 보게 맞춘다 */
  useEffect(() => {
    if (tenant.id !== currentTenantId) selectTenant(tenant.id);
  }, [tenant.id, currentTenantId, selectTenant]);

  const photoCount = items.reduce((n, i) => n + i.photos.length, 0);
  const recorded = photoCount > 0;
  const leftDays = daysUntil(contract.endDate);
  const startIn = daysUntil(contract.startDate);
  /* 이미 퇴거 기록을 시작했으면(퇴실 사진·파손 핀) 날짜와 상관없이 퇴거 단계 */
  const exitStarted = !!contract.moveOutShotAt || tenant.pins.length > 0;
  const exitPhase = recorded && (exitStarted || (leftDays != null && leftDays <= EXIT_SOON_DAYS));
  /* 퇴거일 전에 퇴거 기록을 열면 실수로 누른 건 아닌지 한 번 묻는다 (이어서 하는 중이면 묻지 않음) */
  const exitEarly = !exitStarted && (leftDays == null || leftDays > 0);
  const [askingEarly, setAskingEarly] = useState(false);
  const goExit = () => navigate('/landlord/exit');
  const openExit = () => (exitEarly ? setAskingEarly(true) : goExit());
  const goRecords = () => navigate('/landlord/records');
  const goSendLink = () => navigate(`/landlord/tenants/${tenant.id}/send-link`);

  /* 지금 할 단계. 확인을 받으면 입주 기록이 잠기므로(recordLocked) 퇴거 30일 전까지는 할 일이 없다 → 퇴거를 "다음"으로 */
  const current = !recorded ? 1 : exitPhase ? 3 : confirm.stage === 'none' ? 2 : confirm.stage === 'sent' ? 1 : 0;

  const s1: StageState = current === 1 ? 'active' : recorded ? 'done' : 'todo';
  const s2: StageState =
    current === 2 ? 'active' : confirm.stage === 'done' ? 'done' : confirm.stage === 'sent' ? 'waiting' : 'todo';
  const s3: StageState = current === 3 ? 'active' : current === 0 ? 'next' : 'todo';

  /* 퇴거일까지 며칠인지는 위 계약 기간 말풍선이 알려 주므로 카드에선 할 일만 말한다 (Figma `2652:4987`) */
  const exitStatus = tenant.settleConfirmed
    ? `${tenant.settleConfirmed} 정산 확인 완료`
    : tenant.settleSent
      ? `${tenant.settleSent.at} 정산 공유됨`
      : exitStarted
        ? '이어서 파손을 기록하고\n정산해요'
        : '입주 사진과 비교하며\n파손을 기록해요';
  const exitOpens =
    leftDays == null ? '퇴거일이 정해지지 않았어요' : `${shiftDays(contract.endDate, -EXIT_SOON_DAYS)}부터 열려요`;

  const stages: Stage[] = [
    {
      no: 1,
      title: '입주 기록',
      hero: HERO.moveIn,
      state: s1,
      status: !recorded
        ? '집 상태를 사진으로 남겨요'
        : s1 === 'active'
          ? '현재 방의 상태를 기록해요'
          : `사진 ${photoCount}장 · ${contract.moveInRecordedAt}`,
      action: { label: recorded ? '사진 추가하기' : '사진 찍기', onClick: goRecords },
      onOpen: goRecords,
    },
    {
      no: 2,
      title: '임차인 확인',
      hero: HERO.confirm,
      state: s2,
      status:
        s2 === 'active'
          ? `${contract.tenantName} 님에게 입주 기록을 보내요`
          : s2 === 'done'
            ? `${confirm.doneAt} 확인 완료`
            : s2 === 'waiting'
              ? `${confirm.sentAt}에 보냈어요 · 확인 기다리는 중`
              : recorded
                ? '아직 확인을 받지 않았어요'
                : '입주 기록을 마치면 보낼 수 있어요',
      action: { label: '확인 요청 보내기', onClick: goSendLink },
      /* 보낸 뒤로는 다시 보낼 수 없다 — 줄도 누를 수 없게 */
      onOpen: recorded && confirm.stage === 'none' ? goSendLink : undefined,
    },
    {
      no: 3,
      title: '퇴거 기록',
      hero: HERO.moveOut,
      state: s3,
      status:
        s3 === 'active'
          ? exitStatus
          : s3 === 'next' && leftDays != null
            ? `${exitOpens} · D-${leftDays}`
            : exitOpens,
      action:
        s3 === 'active'
          ? { label: exitStarted ? '퇴거 기록 이어하기' : '퇴거 기록 시작', onClick: openExit }
          : { label: '지금 시작하기', onClick: openExit },
      /* 입주 사진이 없으면 비교할 게 없어 열지 않는다 */
      onOpen: recorded ? openExit : undefined,
    },
  ];

  const tipLabel =
    startIn != null && startIn > 0
      ? `오늘 · 입주까지 ${startIn}일`
      : leftDays == null
        ? ''
        : leftDays > 0
          ? `오늘 · 퇴거까지 ${leftDays}일`
          : leftDays === 0
            ? '오늘 · 퇴거일'
            : `오늘 · 퇴거일 ${-leftDays}일 지남`;

  /* 지워졌거나 없는 세입자 주소로 들어오면 빈 껍데기 대신 목록으로 돌려보낸다 */
  if (tenantId && !found) return <Navigate to="/landlord/buildings" replace />;

  return (
    <ScreenLayout gutter={false} header={<NavBar title="세입자 상세" />}>
      <div className={styles.screen}>
        {/* 입주 기록과 같은 방 · 핀 지도 — 방을 골라야 그 방 사진 핀이 보이고, 핀 → 썸네일 → 사진 자세히보기 */}
        <RoomToolsMap
          pins={pins.map((p) => ({
            no: p.no,
            x: p.x,
            y: p.y,
            h: p.h,
            room: p.room,
            label: p.label,
            thumb: photoSrc(p.ref),
            fresh: fresh.has(p.ref),
          }))}
          onPinClick={(no) => {
            const p = pins.find((q) => q.no === no);
            if (p) navigate(`/landlord/photos/${encodeURIComponent(p.ref)}?item=${p.itemId}`);
          }}
          expandable
        />

        <section className={styles.block}>
          <h2 className={styles.blockTitle}>계약 기본 정보</h2>
          <div className={styles.rows}>
            <InfoRow label="임차인">{contract.tenantName}</InfoRow>
            <InfoRow label="주소">
              {contract.address} {shortUnit(contract.unit)}
            </InfoRow>
            <InfoRow label="계약 기간">
              {contract.startDate} – {contract.endDate}
            </InfoRow>
            <InfoRow label="보증금">{formatWon(contract.deposit)}</InfoRow>
            <InfoRow label="월세">{formatWon(contract.monthlyRent)}</InfoRow>
          </div>
        </section>

        <Divider thick />

        <section className={`${styles.block} ${styles.stageBlock}`} aria-label="입주 · 퇴거 기록 단계">
          {leftDays != null && contract.startDate && (
            <LeaseTrack start={contract.startDate} end={contract.endDate} today={TODAY} label={tipLabel} />
          )}
          <StageCards stages={stages} />
        </section>
      </div>

      <ConfirmDialog
        open={askingEarly}
        onCancel={() => setAskingEarly(false)}
        onConfirm={() => {
          setAskingEarly(false);
          goExit();
        }}
        title={leftDays == null ? '퇴거일이 정해지지 않았어요' : '아직 퇴거일 전이에요'}
        description={
          <>
            {leftDays == null ? '계약 정보에 퇴거일이 없어요.' : `퇴거일(${contract.endDate})까지 ${leftDays}일 남았어요.`}
            <br />
            지금 퇴거 기록을 시작할까요?
          </>
        }
        cancelLabel="나중에"
        confirmLabel="기록 시작"
        /* UT 2026-10-10: 입주 기록에 흠을 더하려다 여기까지 온 사람이 많았다 — 바로 돌아갈 길 */
        extra={{
          label: '입주 기록 보기',
          onClick: () => {
            setAskingEarly(false);
            goRecords();
          },
        }}
      />
    </ScreenLayout>
  );
}
