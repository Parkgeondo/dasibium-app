import { useState } from 'react';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { InlineError } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { ConfirmDialog } from '../../components/molecules/ConfirmDialog';
import { EmptyState } from '../../components/molecules/EmptyState';
import { NavBar } from '../../components/molecules/NavBar';
import { ReasonCard } from '../../components/molecules/ReasonCard';
import { RoomMap } from '../../components/organisms/RoomMap';
import { houseLabels } from '../../components/organisms/houseLabels';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { TODAY } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { useReplaySheet } from '../../hooks/useReplaySheet';
import { activeTenant, depositReturn, pendingPinCount, totalRestoreCost, useAppStore } from '../../store/appStore';
import type { DamagePin } from '../../types/domain';
import { formatNumber, formatWon } from '../../utils/format';
import type { RoomName } from '../../types/domain';
import styles from './Settle.module.css';
import { Pressable } from '../../components/atoms/Pressable';
import { useNavigate } from 'react-router-dom';
import { nowKo, useChat } from '../../features/chat/useChat';

/** 보낸 정산이 지금 정산과 같은지 가르는 값 — 보증금과 차감한 핀(번호·판정·금액)이 같으면 같은 정산 */
function settleSig(deposit: number, charged: DamagePin[]) {
  return JSON.stringify([deposit, charged.map((p) => [p.no, p.verdict, p.cost]).sort((a, b) => Number(a[0]) - Number(b[0]))]);
}

/**
 * Figma `1610:3297` 08 퇴거 정산 결과 · 공유.
 * 임차인도 같은 화면을 본다(대화방 정산 카드 → `/tenant/settle`) — 문구만 임차인 시점으로 바꾸고
 * 공유 대신 "문의하기 · 확인했어요" 를 둔다.
 */
export default function Settle({ role = 'landlord' }: { role?: 'landlord' | 'tenant' }) {
  const tenantView = role === 'tenant';
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const sendChat = useChat((s) => s.send);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const sent = useAppStore((s) => activeTenant(s).settleSent);
  const settleConfirmed = useAppStore((s) => activeTenant(s).settleConfirmed);
  const markSettleSent = useAppStore((s) => s.markSettleSent);
  const markSettleConfirmed = useAppStore((s) => s.markSettleConfirmed);
  const items = useAppStore((s) => activeTenant(s).items);
  const photoSrc = usePhotoSrc();
  const itemName = (id: string) => items.find((i) => i.id === id)?.name ?? '기타';

  /* 파손으로 확정된 핀만 차감 근거로 계산한다 (pending 핀 제외, 0원 왜곡 방지) */
  const charged = pins.filter((p) => p.verdict === 'damaged');
  const pendingCount = pendingPinCount(pins);
  const deduction = totalRestoreCost(pins);
  const returned = depositReturn(contract, pins);

  /* 임차인 화면은 보낸 시점 스냅샷을 우선 렌더링 — 재전송 전 임대인이 판정을 고쳐도 대화방 카드와 어긋나지 않게 */
  const displayDeposit = tenantView && sent?.deposit != null ? sent.deposit : contract.deposit;
  const displayCharged = tenantView && sent?.charged ? sent.charged : charged;
  const displayDeduction = tenantView && sent?.charged
    ? displayCharged.reduce((n, p) => n + p.cost, 0)
    : deduction;
  const displayReturned = Math.max(0, displayDeposit - displayDeduction);

  /* 같은 정산을 여러 번 보내지 않게 — UT(2026-10-10)에서 공유하기를 3~6번씩 눌러 대화방에 정산 카드가 쌓였다.
     판정을 고쳐 내용이 바뀌었으면 "바뀐 내용 다시 보내기"로 다시 보낼 수 있다 */
  const sig = settleSig(contract.deposit, charged);
  const sentSame = !!sent && sent.sig === sig;
  const resend = !!sent && !sentSame;

  const rooms = [...new Set(displayCharged.map((p) => p.room))] as RoomName[];
  /* 지도 핀 번호 — 아래 차감 근거와 같은 순서(방 → 그 방의 파손)로 1, 2, 3… */
  const ordered = rooms.flatMap((room) => displayCharged.filter((p) => p.room === room));
  const pinNoOf = new Map(ordered.map((p, i) => [p.no, i + 1]));
  const house = useAppStore((s) => activeTenant(s).room);
  const [openRoom, setOpenRoom] = useState<RoomName | null>(rooms[0] ?? null);
  const [sharing, setSharing] = useState(false);
  const [confirmingTenant, setConfirmingTenant] = useState(false);
  const [pendingError, setPendingError] = useState(false);
  /* UT 결과의 화면 재생 — ?ut-sheet=「임차인에게 정산 결과를 보낼까요?」이면 확인 창을 열어 둔다 */
  useReplaySheet((name) => name === '임차인에게 정산 결과를 보낼까요?' && setSharing(true));

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="퇴거 정산 결과" />}
      footer={
        tenantView ? (
          <CtaBar>
            {/* 궁금한 차감은 대화로 묻고, 괜찮으면 확인 상태를 저장한다 */}
            <Button design="lineGray" onClick={() => navigate('/tenant/chat/thread')}>
              문의하기
            </Button>
            <Button
              disabled={!!settleConfirmed}
              onClick={() => setConfirmingTenant(true)}
            >
              {settleConfirmed ? '확인 완료' : '확인했어요'}
            </Button>
          </CtaBar>
        ) : (
          <CtaBar>
            <div className={styles.ctaStack}>
              {pendingError && pendingCount > 0 && (
                <InlineError>
                  아직 판정하지 않은 항목 {pendingCount}건을 마친 뒤 공유할 수 있어요
                </InlineError>
              )}
              {resend ? (
                <p className={styles.sentNote} role="status">
                  {sent.at}에 보낸 뒤 판정이 바뀌었어요
                </p>
              ) : settleConfirmed ? (
                <p className={styles.sentNote} role="status">
                  임차인이 {settleConfirmed}에 정산 내역을 확인했어요
                </p>
              ) : sent ? (
                <p className={styles.sentNote} role="status">
                  {sent.at}에 임차인에게 보냈어요
                </p>
              ) : null}
              {/* README "버튼 막지 않기": 미판정이 있으면 누른 뒤 인라인 오류로 안내. 이미 같은 내용을 보냈을 때만 비활성 */}
              <Button
                fullWidth
                disabled={sentSame}
                onClick={() => {
                  if (pendingCount > 0) {
                    setPendingError(true);
                    return;
                  }
                  setPendingError(false);
                  setSharing(true);
                }}
              >
                {sentSame ? '보낸 정산이에요' : resend ? '바뀐 내용 다시 보내기' : '임차인에게 내용 공유하기'}
              </Button>
            </div>
          </CtaBar>
        )
      }
    >
      <div className={styles.heroWrap}>
        <div className={styles.hero}>
          <div>
            <p className={styles.heroLabel}>{tenantView ? '돌려받을 보증금' : '임차인에게 돌려줄 보증금'}</p>
            <div className={styles.heroAmount}>
              <b>{formatNumber(displayReturned)}</b>
              <span>원</span>
            </div>
          </div>

          <div className={styles.heroDivider} />

          <div className={styles.heroSplit}>
            <div>
              <p className={styles.heroLabel}>보증금</p>
              <b>{formatWon(displayDeposit)}</b>
            </div>
            <div>
              <p className={styles.heroLabel}>{tenantView ? '차감' : '차감(임대인 환수)'}</p>
              {/* 차감이 없으면 "-0원" 이 아니라 "0원" */}
              <b className={styles.minus}>
                {displayDeduction > 0 ? '-' : ''}
                {formatWon(displayDeduction)}
              </b>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.sectionBar} />

      <div className={styles.reasons}>
        <p className={styles.reasonsTitle}>차감 근거</p>

        {/* 파손이 집 어디인지 — 차감한 자리만 빨간 번호 핀(아래 카드 사진의 번호와 같다). 핀을 누르면 퇴실 때 찍은 사진.
            임차인도 같은 화면이라, 입주 때 위치를 보던 지도로 차감 자리를 확인한다(2026-10-18) */}
        {ordered.length > 0 && (
          <div className={styles.map}>
            <RoomMap
              labels={houseLabels(house)}
              pins={ordered.map((p) => ({
                no: pinNoOf.get(p.no) ?? p.no,
                x: p.x,
                y: p.y,
                h: p.h,
                thumb: photoSrc(p.afterPhoto),
                damage: true,
              }))}
            />
          </div>
        )}

        {rooms.length === 0 && (
          <EmptyState
            compact
            title="차감 내역이 없어요"
            description="파손으로 판정한 항목이 없어 보증금을 전액 돌려줍니다"
          />
        )}

        {rooms.map((room) => {
          const roomPins = displayCharged.filter((p) => p.room === room);
          const subtotal = roomPins.reduce((n, p) => n + p.cost, 0);
          const open = openRoom === room;
          return (
            <div key={room} className={styles.group}>
              <Pressable
                feedback="dim"
                className={styles.groupHead}
                onClick={() => setOpenRoom(open ? null : room)}
                aria-expanded={open}
              >
                <span className={styles.groupLeft}>
                  <b>{room}</b>
                  <span>{roomPins.length}건</span>
                </span>
                <span className={styles.groupRight}>
                  <b>{formatWon(subtotal)}</b>
                  <AssetIcon name="chevron-down-sm" width={12} height={6} rotate={open ? 180 : 0} />
                </span>
              </Pressable>

              {/* 펼치는 건 지금 누른 반응이라 뒤로 돌아온 화면(POP)에서도 차례로 뜬다 — Stagger 대신 속성만 */}
              {open && (
                <div className={styles.items} data-stagger="">
                  {roomPins.map((p) => (
                    <ReasonCard
                      key={p.no}
                      pinNo={pinNoOf.get(p.no)}
                      photo={photoSrc(p.afterPhoto)}
                      title={itemName(p.itemId)}
                      amount={formatWon(p.cost)}
                      quote={p.reason}
                      date={TODAY}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={sharing}
        onCancel={() => setSharing(false)}
        title="임차인에게 정산 결과를 보낼까요?"
        description={
          <>
            돌려줄 보증금 {formatWon(returned)} · 차감 {deduction > 0 ? '-' : ''}
            {formatWon(deduction)}
            <br />
            {resend
              ? '지난번에 보낸 정산과 내용이 달라요. 임차인은 이 내용을 새 정산으로 받아요.'
              : '보낸 내용은 임차인 앱에서 바로 열리고, 차감 근거 사진도 함께 보여요.'}
          </>
        }
        confirmLabel="공유하기"
        onConfirm={() => {
          setSharing(false);
          /* 임차인 대화방에 정산 카드 — 누르면 임차인 정산 화면으로 */
          sendChat(tenantId, {
            fromTenant: false,
            who: '나 (임대인)',
            text: resend
              ? '판정을 고친 퇴거 정산 결과를 다시 보내드려요. 이 내용으로 확인해 주세요.'
              : '퇴거 정산 결과를 보내드려요. 차감 근거 사진과 함께 확인해 주세요.',
            time: nowKo(),
            settle: {
              deposit: contract.deposit,
              deduction,
              returned,
              count: charged.length,
            },
          });
          markSettleSent(`${TODAY} ${nowKo()}`, sig, { deposit: contract.deposit, charged });
          toast('임차인에게 보냈습니다');
        }}
      />

      <ConfirmDialog
        open={confirmingTenant}
        onCancel={() => setConfirmingTenant(false)}
        title="정산 내역을 확인하고 동의할까요?"
        description={
          <>
            돌려받을 보증금 {formatWon(displayReturned)} · 차감 {displayDeduction > 0 ? '-' : ''}
            {formatWon(displayDeduction)}
            <br />
            확인하면 임대인에게 정산 확인 상태가 전달돼요.
          </>
        }
        confirmLabel="확인했어요"
        onConfirm={() => {
          setConfirmingTenant(false);
          markSettleConfirmed(TODAY);
          toast('정산 내역을 확인했어요');
          setTimeout(() => navigate('/tenant/home'), 700);
        }}
      />
    </ScreenLayout>
  );
}
