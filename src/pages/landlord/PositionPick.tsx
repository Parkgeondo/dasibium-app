import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { NavBar } from '../../components/molecules/NavBar';
import { RoomMap, toCardPercent, toPlanFraction } from '../../components/organisms/RoomMap';
import { RoomPinBar } from '../../components/molecules/RoomPinBar';
import { GRID, planBounds } from '../../features/room-draw/geometry';
import type { RoomPiece } from '../../types/domain';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { FALLBACK_PHOTO } from '../../data/assets';
import { photoPins } from '../../data/derive';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './CategoryPick.module.css';

/**
 * Figma `1335:4744` 위치 지정. UT 뒤 Figma와 다르게 바꿈 (2026-10-11 시험안).
 * UT 2026-10-10: 사진 위치를 정하는 단계가 복잡했다 — 처음부터 집 전체에 다른 사진 점이 깔려 있고
 * 방 바가 위에 가로로 있어, 어디를 눌러야 할지 몰랐다.
 * → 처음엔 핀 없이 방 이름만 보인다. 이름표나 오른쪽 방 목록(첫째 열)을 누르거나 도면의 방을 누르면
 *   그 방만 밝아지고 다가간 뒤에야 그 방의 사진 핀이 나타난다(둘째 열에 그 방 핀 목록). 그 방 안을 눌러 자리를 찍는다.
 *   지도 시험안(2026-10-12)으로 다른 지도들과 같은 방 · 핀 목록을 쓴다.
 * 2026-10-13: 목록을 지도 아래로 옮기고 「1 방 고르기 → 2 자리 찍기」 두 단계로 — UT 에서 도면보다 방 버튼을 먼저 누르려 했다.
 *   기존 사진 핀 목록은 뺐다(도면의 흐린 핀을 누르면 그 사진이 펼쳐진다).
 */
/** 방 탭 맨 앞 「전체」 — 다른 3D 지도의 방 탭과 같다 */
const ALL = '__all';

export default function PositionPick() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const draft = useAppStore((s) => s.draft);
  const startDraft = useAppStore((s) => s.startDraft);
  const updateDraft = useAppStore((s) => s.updateDraft);
  const commitDraft = useAppStore((s) => s.commitDraft);
  const items = useAppStore((s) => activeTenant(s).items);
  const room = useAppStore((s) => activeTenant(s).room);
  const photoSrc = usePhotoSrc();

  /* ── 방 단위로 고르기 — 조립으로 만든 집이면 방이 나뉘어 있다 ── */
  const pieces = useMemo(() => (room?.rooms ?? []).filter((r) => r.kind !== 'stair'), [room]);
  const bounds = room ? planBounds(room.plan) : null;
  /* 방(칸 단위) → 카드 % 구역 */
  const boxOf = (r: RoomPiece) => {
    if (!bounds) return null;
    const a = toCardPercent((r.x * GRID - bounds.x0) / bounds.w, (r.y * GRID - bounds.y0) / bounds.h);
    const b = toCardPercent(((r.x + r.w) * GRID - bounds.x0) / bounds.w, ((r.y + r.h) * GRID - bounds.y0) / bounds.h);
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  };
  /* 카드 % 자리 → 그 자리가 속한 방 (2층 높이면 2층 방부터) */
  const pieceAt = (at: { x: number; y: number; h: number }) => {
    if (!bounds) return null;
    const { u, v } = toPlanFraction(at.x, at.y);
    const cx = (bounds.x0 + u * bounds.w) / GRID;
    const cy = (bounds.y0 + v * bounds.h) / GRID;
    const inside = pieces.filter((r) => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h);
    const upper = at.h > 1 ? inside.find((r) => r.floor === 1) : undefined;
    return upper ?? inside.find((r) => !r.floor) ?? inside[0] ?? null;
  };
  /* 처음엔 「전체」 — 다른 3D 지도처럼 집 전체와 찍어 둔 사진 자리가 보인다(2026-10-17).
     자리는 방을 고른 뒤 그 방 안을 눌러야 찍힌다 */
  const [roomId, setRoomId] = useState<string | null>(ALL);
  const all = roomId === ALL;
  const picked = pieces.find((r) => r.id === roomId) ?? null;
  /* 방 구획이 없는 집(그려서 만든 한 칸 집)은 예전처럼 바로 찍는다 */
  const byRoom = pieces.length > 0;

  useEffect(() => {
    if (!draft) startDraft(FALLBACK_PHOTO);
  }, [draft, startDraft]);

  const pin = draft?.pin ?? null;
  /* 이미 찍힌 사진 자리는 흐리게 깔아 두고, 새 자리는 그 다음 번호로.
     방으로 고르는 집이면 고른 방 안의 점만 */
  const allExisting = photoPins(items);
  const existing = byRoom && !all ? (picked ? allExisting.filter((p) => pieceAt({ x: p.x, y: p.y, h: p.h ?? 0 })?.id === picked.id) : []) : allExisting;
  /* 새 자리 번호는 집 전체 사진 핀 다음 — 다른 지도의 번호와 같게 */
  const nextNo = allExisting.length + 1;
  /* 도면에서 펼친 기존 사진 핀 — 방을 바꾸면 접는다 */
  const [openNo, setOpenNo] = useState<number | string | null>(null);
  const goBack = () => navigate(`/landlord/records/${itemId}/category`, { replace: true });
  /* 버튼은 막지 않는다 — 자리를 안 찍고 누르면 도면 아래 안내 한 줄이 경고로 바뀐다.
     누를 때마다 숫자가 올라 경고가 다시 흔들린다 */
  const [tries, setTries] = useState(0);
  const pinError =
    tries > 0 && !pin
      ? byRoom && !picked
        ? '먼저 사진을 찍은 방을 골라 주세요'
        : '도면에서 사진을 찍은 자리를 눌러 주세요'
      : undefined;
  const hint =
    pinError ??
    (byRoom && !picked
      ? '방을 고르면 그 방에서 자리를 찍을 수 있어요'
      : pin
        ? '다시 누르면 자리가 옮겨져요'
        : picked
          ? `도면의 ${picked.name}에서 사진을 찍은 자리를 눌러 주세요`
          : '도면에서 사진을 찍은 자리를 눌러 주세요');
  /* 방을 바꾸면 다른 방에 찍어 둔 자리는 지운다 — 밝힌 방과 핀이 늘 같은 방 */
  const chooseRoom = (id: string | null) => {
    setRoomId(id);
    setOpenNo(null);
    /* 방을 고르면 경고는 거둔다 — 다음 할 일(그 방에서 자리 찍기) 안내로 돌아간다 */
    setTries(0);
    /* 「전체」로 나가도 찍어 둔 자리는 그대로 */
    if (pin && byRoom && id !== ALL) {
      const at = pieceAt({ x: pin.x, y: pin.y, h: pin.h ?? 0 });
      if (!id || at?.id !== id) updateDraft({ pin: null });
    }
  };
  const guide = !byRoom
    ? undefined
    : !picked
      ? '먼저 아래에서 방을 골라 주세요'
      : undefined;
  const finish = () => {
    if (!pin) {
      setTries((n) => n + 1);
      return;
    }
    const targetId = commitDraft();
    toast('사진이 추가되었습니다');
    navigate(`/landlord/records/${targetId}`, { replace: true });
  };

  return (
    <ScreenLayout background="dark" scroll={false} header={<NavBar onPhoto onBack={goBack} />}>
      <div className={styles.stage}>
        <img src={draft?.src ?? FALLBACK_PHOTO} alt="" />
      </div>

      <BottomSheet
        open
        tall
        onClose={goBack}
        title="해당 사진이 위치하는 곳을 골라주세요"
        footer={
          <Button onClick={finish}>완료하기</Button>
        }
      >
        {/* 자리를 정확히 찍는 화면이라 도면이 시트의 남는 세로를 다 쓰고, 아래에 1 방 고르기 · 2 자리 찍기 단계를 둔다 */}
        <RoomMap
          height="fill"
          pins={[
            /* 이미 찍힌 사진 자리는 흐린 번호 핀(누르면 그 사진 썸네일) — 새로 놓는 핀만 또렷하게 */
            ...existing.map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h, dim: true, thumb: photoSrc(p.ref) })),
            ...(pin && (!byRoom || picked || all) ? [{ no: nextNo, x: pin.x, y: pin.y, h: pin.h }] : []),
          ]}
          onPick={(at) => {
            if (!byRoom) {
              updateDraft({ pin: at });
              return;
            }
            /* 방을 아직 안 골랐거나 다른 방을 누르면 → 그 방을 고르기만. 고른 방 안을 눌러야 자리가 찍힌다 */
            const hit = pieceAt(at);
            if (!hit) return;
            if (!picked || hit.id !== picked.id) {
              chooseRoom(hit.id);
              return;
            }
            updateDraft({ pin: at });
          }}
          focus={picked ? boxOf(picked) : null}
          /* 방을 고르면 다른 3D 지도처럼 그 방을 위에서 내려다본다 */
          topDown={!!picked}
          highlight={picked ? boxOf(picked) : null}
          caption={guide}
          labels={pieces.map((r) => {
            const c = boxOf(r)!;
            /* 고른 방 이름표는 방 위쪽 끝으로 — 다른 3D 지도(RoomToolsMap)와 같게. 가운데에 두면 핀을 가린다 */
            const on = r.id === roomId;
            const y = on ? Math.min(c.y0, c.y1) + Math.abs(c.y1 - c.y0) * 0.12 : (c.y0 + c.y1) / 2;
            return { id: r.id, text: r.name, x: (c.x0 + c.x1) / 2, y, strong: on };
          })}
          onLabelClick={chooseRoom}
          openPin={openNo}
          onOpenPin={setOpenNo}
        />
        {/* 단계 제목(1 방 고르기 · 2 사진 위치 지정)은 뺐다 — 탭 줄과 안내 한 줄로 충분(2026-10-17) */}
        {byRoom && (
            <RoomPinBar
              rooms={[
                { id: ALL, name: '전체', count: allExisting.length },
                ...pieces.map((r) => ({
                  id: r.id,
                  name: r.name,
                  count: allExisting.filter((p) => pieceAt({ x: p.x, y: p.y, h: p.h ?? 0 })?.id === r.id).length,
                })),
              ]}
              value={roomId}
              onChange={chooseRoom}
            />
        )}
        {/* 안내 한 줄은 늘 자리를 잡아 둔다 — 방을 고를 때나 경고가 뜰 때 새 줄이 생기면 도면이 갑자기 줄어
            시트 위쪽이 툭 바뀌고 다가가는 카메라가 끊겼다. 경고도 같은 줄에서 글씨만 바뀐다 */}
        <p
          key={pinError ? `err-${tries}` : 'hint'}
          className={`${styles.pickHint} ${pinError ? styles.pickHintError : ''}`}
          role={pinError ? 'alert' : undefined}
        >
          <span className={styles.pickHintBody}>
            {pinError && (
              <svg className={styles.pickHintIcon} viewBox="0 0 16 16" aria-hidden>
                <circle cx="8" cy="8" r="8" fill="currentColor" />
                <rect x="7.15" y="3.8" width="1.7" height="5.4" rx="0.85" fill="#fff" />
                <circle cx="8" cy="11.6" r="1" fill="#fff" />
              </svg>
            )}
            {hint}
          </span>
        </p>
      </BottomSheet>
    </ScreenLayout>
  );
}
