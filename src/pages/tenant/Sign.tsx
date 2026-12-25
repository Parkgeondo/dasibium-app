import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { Checkbox } from '../../components/atoms/Primitives';
import { CtaBar } from '../../components/molecules/BottomBar';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { NavBar } from '../../components/molecules/NavBar';
import { StandardNote } from '../../components/molecules/StandardNote';
import { RoomToolsMap } from '../../components/organisms/RoomToolsMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { freshPhotoRefs, photoPins } from '../../data/derive';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { useReplaySheet } from '../../hooks/useReplaySheet';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { RoomName } from '../../types/domain';
import styles from './Sign.module.css';
import { Pressable } from '../../components/atoms/Pressable';

const ROOM_ORDER: RoomName[] = ['거실', '침실', '주방', '욕실'];

/**
 * Figma `900:3021` 임차인 08 최종 확인.
 * 방별 항목을 펼쳐 훑고 동의 두 가지를 체크하면 끝난다.
 */
export default function TenantSign() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const tenant = useAppStore((s) => activeTenant(s));
  const { items, objections } = tenant;
  /* 내가 남긴 이의 — 최종 확인 화면에서 "제대로 들어갔나"를 다시 들어가 보지 않아도 알 수 있게 위에 모아 보여 준다 */
  const objCount = (itemId: string) => objections.filter((o) => o.itemId === itemId).length;
  const itemName = (itemId: string) => items.find((i) => i.id === itemId)?.name ?? '항목';
  /* 홈·상태 기록과 같은 도면 — 입주 사진을 찍은 자리 전부를 주황 점으로 */
  const pins = photoPins(items);
  const fresh = freshPhotoRefs(tenant, 'tenant');
  const setConfirmStage = useAppStore((s) => s.setConfirmStage);
  const photoSrc = usePhotoSrc();
  const locked = tenant.confirm.stage === 'done';

  const [agreeState, setAgreeState] = useState(false);
  const [agreeStandard, setAgreeStandard] = useState(false);
  const [confirming, setConfirming] = useState(false);
  /* UT 결과의 화면 재생 — ?ut-sheet=「입주 기록에 동의할까요?」이면 확인 창을 열어 둔다 */
  useReplaySheet((name) => name === '입주 기록에 동의할까요?' && setConfirming(true));
  const agreed = agreeState && agreeStandard;
  /* 동의하기를 한 번 눌러 봤는지 — 그 전에는 오류를 칠하지 않는다 */
  const [tried, setTried] = useState(false);
  const agreeRef = useRef<HTMLDivElement>(null);
  const missing = Number(!agreeState) + Number(!agreeStandard);
  const showError = tried && missing > 0;

  /* 버튼은 막지 않는다 — 빠진 동의가 있으면 그 자리로 데려가 무엇을 체크할지 알려 준다 */
  const submit = () => {
    if (agreed) {
      setConfirming(true);
      return;
    }
    setTried(true);
    const first = agreeRef.current?.querySelector<HTMLElement>('[role="checkbox"][aria-checked="false"]');
    first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    first?.focus({ preventScroll: true });
  };

  /* 무엇에 동의하는지 시트에서 한 줄로 되짚어 준다 */
  const photoCount = items.reduce((n, i) => n + i.photos.length, 0);

  const rooms = ROOM_ORDER.filter((r) => items.some((i) => i.room === r));
  /* 방 묶음은 펼친 채로 시작한다 (Figma `900:3021`) — 접은 방만 기억한다 */
  const [closed, setClosed] = useState<RoomName[]>([]);
  const toggleRoom = (room: RoomName) =>
    setClosed((prev) => (prev.includes(room) ? prev.filter((r) => r !== room) : [...prev, room]));

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="최종 확인" />}
      footer={
        <CtaBar>
          {/* 되돌릴 수 없는 동의라 한 번 더 묻는다 */}
          <Button fullWidth disabled={locked} onClick={submit}>
            {locked ? '최종 확인을 마쳤어요' : '동의하기'}
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        {/* 방을 골라야 그 방 사진 핀이 보인다 — 핀을 누르면 썸네일만(동의 화면이라 다른 화면으로 넘기지 않는다) */}
        <RoomToolsMap
          pins={pins.map((p) => ({
            no: p.no,
            x: p.x,
            y: p.y,
            h: p.h,
            room: p.room,
            thumb: photoSrc(p.ref),
            fresh: fresh.has(p.ref),
          }))}
          expandable
        />

        {objections.length > 0 && (
          <section className={styles.objections} aria-label="내가 남긴 이의">
            <div className={styles.objHead}>
              <b>
                내가 남긴 이의 <em>{objections.length}건</em>
              </b>
            </div>
            <ul>
              {objections.map((o) => (
                <li key={o.no}>
                  <Pressable
                    feedback="dim"
                    className={styles.objRow}
                    onClick={() => navigate(`/tenant/items/${o.itemId}`)}
                  >
                    {/* 이의를 걸며 찍은 사진 — 다른 리스트 행과 같은 40px 썸네일 */}
                    <img className={styles.objThumb} src={photoSrc(o.afterPhoto)} alt="" loading="lazy" />
                    <span className={styles.objText}>
                      <b>
                        {o.room} · {itemName(o.itemId)}
                      </b>
                      <span>{o.reason || '사진에 표시한 부분'}</span>
                    </span>
                    <AssetIcon name="chevron-right" size={16} rotate={-90} />
                  </Pressable>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className={styles.overview}>
          {rooms.map((room) => {
            const roomItems = items.filter((i) => i.room === room);
            const open = !closed.includes(room);
            return (
              <div key={room} className={styles.group}>
                <Pressable
                  feedback="dim"
                  className={styles.groupHead}
                  onClick={() => toggleRoom(room)}
                  aria-expanded={open}
                  aria-controls={`room-${room}`}
                >
                  <span className={styles.groupLabel}>
                    <b>{room}</b>
                    <span>{roomItems.length}개</span>
                  </span>
                  <AssetIcon name="chevron-up-sm" width={12} height={6} rotate={open ? 0 : 180} />
                </Pressable>

                {/* hidden 이 풀릴 때(display 가 돌아올 때) 애니메이션이 다시 돈다 */}
                <div className={styles.itemList} id={`room-${room}`} hidden={!open} data-motion="reveal">
                  {roomItems.map((item) => (
                    <div key={item.id} className={styles.itemCard}>
                      <Pressable
                        feedback="dim"
                        className={styles.itemRow}
                        onClick={() => navigate(`/tenant/items/${item.id}`)}
                      >
                        <span className={styles.itemLeft}>
                          <img src={photoSrc(item.photos[0]?.ref ?? 'wall')} alt="" loading="lazy" />
                          <b>{item.name}</b>
                          {objCount(item.id) > 0 && <span className={styles.objBadge}>이의 {objCount(item.id)}</span>}
                        </span>
                        <span>사진 {item.photos.length}장</span>
                      </Pressable>
                      <StandardNote>{item.standard}</StandardNote>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className={styles.agree} ref={agreeRef}>
          {!locked && (
            <p className={styles.agreeNotice}>
              동의하면 기록과 이의를 더 이상 고칠 수 없고, 이 기록이 퇴거 정산의 기준이 돼요.
            </p>
          )}
          <Checkbox
            checked={locked || agreeState}
            onChange={(v) => !locked && setAgreeState(v)}
            invalid={showError}
            describedBy="agree-error"
          >
            {objections.length > 0
              ? '이의를 남긴 항목을 뺀 나머지 항목의 입주 시점 상태에 동의합니다'
              : '모든 항목의 입주 시점 상태에 동의합니다'}
          </Checkbox>
          <Checkbox
            checked={locked || agreeStandard}
            onChange={(v) => !locked && setAgreeStandard(v)}
            invalid={showError}
            describedBy="agree-error"
          >
            확인한 항목의 원상복구 기준에 동의합니다
          </Checkbox>
          {showError && (
            <p id="agree-error" className={styles.agreeError} role="alert" data-motion="reveal">
              {missing === 2 ? '동의 항목 2개를 모두 체크해 주세요' : '남은 동의 1개를 체크해 주세요'}
            </p>
          )}
        </div>
      </div>

      <BottomSheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title="입주 기록에 동의할까요?"
        /* 마지막 동의 — 확인 시트(Figma `2208:3722`) 위에 OK 캐릭터(`2705:5028`) */
        illustration="/images/ui/agree-ok.svg"
        /* 본문 대신 제목 바로 아래 설명으로 — 시트 gap(24) 대신 제목·설명 간격(4)으로 붙는다 */
        description={
          <>
            <b className={styles.sheetStrong}>
              항목 {items.length}개 · 사진 {photoCount}장
            </b>
            을 확인했어요.
            {objections.length > 0 && (
              <>
                {' '}
                남긴 <b className={styles.sheetStrong}>이의 {objections.length}건</b>은 그대로 임대인에게 남아요.
              </>
            )}{' '}
            동의하면 임대인에게 바로 전달되고 더 이상 고칠 수 없어요. 이 기록이 퇴거 정산의 기준이 돼요.
          </>
        }
        footer={
          <>
            <Button design="lineGray" onClick={() => setConfirming(false)}>
              취소
            </Button>
            <Button
              onClick={() => {
                setConfirming(false);
                /* 임차인이 확인을 마친 순간 — 임대인 쪽 확인 상태가 "확인 완료" 로 바뀐다 (`2082:3431`) */
                setConfirmStage(tenantId, 'done');
                toast('동의가 완료되었습니다');
                setTimeout(() => navigate('/tenant/home'), 700);
              }}
            >
              동의하기
            </Button>
          </>
        }
      />
    </ScreenLayout>
  );
}
