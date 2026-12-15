import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { InfoRow } from '../../components/atoms/Primitives';
import { TabBar } from '../../components/molecules/BottomBar';
import { EmptyState } from '../../components/molecules/EmptyState';
import { NavBar } from '../../components/molecules/NavBar';
import { UnreadDot } from '../../components/atoms/UnreadDot';
import { RoomToolsMap } from '../../components/organisms/RoomToolsMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { roomSpot, TODAY } from '../../data/mock';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, objectionOf, useAppStore } from '../../store/appStore';
import { formatWon, shortUnit } from '../../utils/format';
import type { Role, RoomName } from '../../types/domain';
import styles from './DisputeDetail.module.css';
import { Pressable } from '../../components/atoms/Pressable';
import { unreadOf, useChat } from '../../features/chat/useChat';

/**
 * Figma `1009:4471` 03 임차인 이의 상세 (펼침은 `1010:4769`).
 * 임차인도 같은 화면을 쓴다(`/tenant/chat`) — 대화 탭 → 이 목록 → 행을 누르면 대화방. 임차인은 늘 자기 계약 기준.
 */
export default function DisputeDetail({ role = 'landlord' }: { role?: Role }) {
  const params = useParams();
  const tenantSelf = useAppStore((s) => activeTenant(s).id);
  const chatId = role === 'tenant' ? tenantSelf : (params.chatId ?? 't1');
  const navigate = useNavigate();
  const currentId = useAppStore((s) => activeTenant(s).id);
  const selectTenant = useAppStore((s) => s.selectTenant);
  /* 주소로 바로 들어와도 그 세입자 기준으로 보여 준다 */
  useEffect(() => {
    if (chatId !== currentId) selectTenant(chatId);
  }, [chatId, currentId, selectTenant]);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const allPins = useAppStore((s) => activeTenant(s).pins);
  const house = useAppStore((s) => activeTenant(s).room);
  const items = useAppStore((s) => activeTenant(s).items);
  const photoSrc = usePhotoSrc();
  /* 이 세입자 대화에 아직 안 본 메시지 — 대화로 이어지는 첫 카드에 빨간 숫자를 단다 */
  const unread = useChat((s) => unreadOf(s, chatId ?? '', role));
  const itemName = (id: string) => items.find((i) => i.id === id)?.name ?? '기타';
  const [open, setOpen] = useState(false);
  /* 파손 판정에 대한 반박이면 핀 목록을, 빠진 항목을 넣어 달라는 요청이면 그 요청 한 장을 보여 준다 */
  const objection = useAppStore((s) => objectionOf(s, chatId));
  /* 행마다 실제 대화 앞부분 — 그 핀에 건 이의 → 그 항목을 말한 임차인 메시지 → 이 대화의 마지막 메시지 */
  const thread = useChat((s) => s.threads[chatId] ?? []);
  const objectionPins = useAppStore((s) => activeTenant(s).objections);
  const messageFor = (pin: { no: number; itemId: string; reason: string }) => {
    const tenantMsgs = thread.filter((m) => m.fromTenant);
    /* 그 핀을 두고 한 말 (목업 대화는 pinNo 로 이어져 있다) */
    const about = [...tenantMsgs].reverse().find((m) => m.pinNo === pin.no);
    if (about) return about.text;
    /* 항목 이름을 말한 메시지 — "벽지(도배)" 면 "벽지" 로 찾는다 */
    const keyword = itemName(pin.itemId).split('(')[0];
    const said = [...tenantMsgs].reverse().find((m) => m.text.includes(keyword));
    if (said) return said.text;
    const last = thread[thread.length - 1];
    const mine = (last?.fromTenant ?? false) === (role === 'tenant');
    return last
      ? `${mine ? '나' : role === 'tenant' ? contract.landlordName : contract.tenantName}: ${last.text}`
      : pin.reason;
  };

  const isAdd = objection.kind === 'add';
  /* 이의가 걸린 파손 핀만 — 이의 대상 핀과 대화에서 핀을 짚어 말한 것. 판정만 있고 이의가 없는 핀은 지도 · 목록에서 뺀다(2026-10-17) */
  const disputed = new Set<number>([
    ...(isAdd ? [] : [objection.pinNo]),
    ...thread.filter((m) => m.fromTenant && m.pinNo != null).map((m) => m.pinNo as number),
  ]);
  const pins = allPins.filter((p) => disputed.has(p.no));
  /*
   * 한 목록에 두 갈래를 합친다 —
   * ① 대화로 건 이의(파손 판정 반박) : 누르면 대화방
   * ② 상태 확인 화면에서 항목에 건 이의(ObjectionPin) : 대화에 올라가 있으면 그 대화방, 아니면 그 항목 화면
   * 방마다 묶고, 번호는 지도 핀과 같게 ①→② 순서로 이어 붙인다.
   */
  type Row = {
    key: string;
    room: RoomName;
    name: string;
    photo: string;
    text: string;
    date: string;
    from: 'chat' | 'item';
    itemId: string;
    inThread: boolean;
  };
  const chatRows: Row[] = isAdd
    ? []
    : pins.map((p) => ({
        key: `d${p.no}`,
        room: p.room,
        name: itemName(p.itemId),
        photo: p.afterPhoto,
        text: messageFor(p),
        date: TODAY,
        from: 'chat',
        itemId: p.itemId,
        inThread: true,
      }));
  const itemRows: Row[] = objectionPins.map((o) => ({
    key: `o${o.no}`,
    room: o.room,
    name: itemName(o.itemId),
    photo: o.afterPhoto || o.beforePhoto,
    text: o.reason,
    date: `${o.filedAt} · 상태 확인에서 등록`,
    from: 'item',
    itemId: o.itemId,
    inThread: thread.some((m) => m.objectionNo === o.no),
  }));
  const allRows = [...chatRows, ...itemRows];
  const rooms = [...new Set(allRows.map((r) => r.room))];
  /* 빠진 항목 추가 요청 — 기록에 자리가 없으니 그 방 한가운데(전등이면 천장)에 핀을 세운다 */
  const addSpot = isAdd ? roomSpot(house, objection.room, objection.target) : null;
  /* 지도에도 같은 순서 번호로 — 추가 요청 → 파손 핀 → 항목 이의 핀. 핀마다 그 이의의 사진을 썸네일로,
     썸네일을 누르면 목록 행과 같은 곳(대화방 · 항목 화면)으로 */
  const mapEntries = [
    ...(addSpot ? [{ ...addSpot, room: objection.room, photo: objection.photo, go: () => openThread() }] : []),
    ...chatRows.map((r, i) => ({ x: pins[i].x, y: pins[i].y, h: pins[i].h, room: r.room, photo: r.photo, go: () => openRow(r) })),
    ...itemRows.map((r, i) => {
      const o = objectionPins[i];
      return { x: o.x, y: o.y, h: o.h, room: r.room, photo: r.photo, go: () => openRow(r) };
    }),
  ];
  const mapPins = mapEntries.map(({ photo, go: _go, ...p }, i) => ({ ...p, no: i + 1, thumb: photo ? photoSrc(photo) : undefined }));
  /* 안 읽은 메시지 점은 대화로 이어지는 첫 행에만 */
  const firstThreadKey = rooms.flatMap((room) => allRows.filter((r) => r.room === room)).find((r) => r.inThread)?.key;
  const openRow = (r: Row) =>
    r.inThread
      ? openThread()
      : navigate(role === 'tenant' ? `/tenant/items/${r.itemId}` : `/landlord/records/${r.itemId}`);
  const openThread = () => navigate(role === 'tenant' ? '/tenant/chat/thread' : `/landlord/chats/${chatId}/thread`);

  return (
    <ScreenLayout
      gutter={false}
      background="quaternary"
      /* 임차인은 대화 탭 첫 화면이라 뒤로 가기가 없고, 제목도 탭 이름(대화)과 같게 */
      header={role === 'tenant' ? <NavBar title="대화" large /> : <NavBar title={`${contract.tenantName}님의 이의`} />}
      footer={<TabBar role={role} active="chat" />}
    >
      <div className={styles.screen}>
        {/* 지도 + 계약 정보는 Figma "박민식님의 이의 블록" — 흰 배경 한 덩어리다 */}
        <div className={styles.topBlock}>
          {/* 입주 기록과 같은 방 도구 — 방을 고르면 그 방으로 다가가고 다른 방 핀은 흐리게 */}
          {/* 주소로 바로 들어오면 처음 한 번은 앞 세입자 기준으로 그려진다 — 세입자가 바뀌면 지도를 새로 세워 처음 고를 방을 다시 정한다 */}
          <RoomToolsMap
            key={currentId}
            pins={mapPins} onPinClick={(no) => mapEntries[Number(no) - 1]?.go()} expandable />

          <div className={styles.contractBlock}>
            <Pressable
              feedback="dim"
              className={styles.contractHead}
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
            >
              <b>계약 기본 정보</b>
              <span className={styles.more}>
                자세히보기
                <AssetIcon name="chevron-card-down" size={31} rotate={open ? 180 : 0} className={styles.moreIcon} />
              </span>
            </Pressable>

            {open && (
              <div className={styles.rows} data-motion="reveal">
                {role === 'tenant' ? (
                  <InfoRow label="임대인">{contract.landlordName}</InfoRow>
                ) : (
                  <InfoRow label="임차인">{contract.tenantName}</InfoRow>
                )}
                <InfoRow label="주소">
                  {contract.address} {shortUnit(contract.unit)}
                </InfoRow>
                <InfoRow label="계약 기간">
                  {contract.startDate} – {contract.endDate}
                </InfoRow>
                <InfoRow label="보증금">{formatWon(contract.deposit)}</InfoRow>
                <InfoRow label="월세">{formatWon(contract.monthlyRent)}</InfoRow>
              </div>
            )}
          </div>
        </div>

        {/* 요약 한 줄 — 무엇에 대한 이의인지 먼저. 임차인은 이의가 없어도 대화방 진입 가능 */}
        <div className={styles.summary}>
          <b>
            {isAdd
              ? `항목 추가 요청 1건${itemRows.length ? ` · 이의 ${itemRows.length}건` : ''}`
              : `이의 ${allRows.length}건`}
          </b>
          {role === 'tenant' && (
            <Button size="sm" design="lineGray" onClick={openThread}>
              임대인과 대화하기
            </Button>
          )}
        </div>

        {/* 방마다 흰 카드 한 장, 안은 구분선으로만 행을 나눈다 — 대화로 건 이의는 대화방, 항목에 건 이의는 그 항목 화면으로 */}
        {isAdd && (
          <section className={styles.group}>
            <h3 className={styles.groupHead}>
              {objection.room}
              <span>1건</span>
            </h3>
            <div className={styles.list}>
              <Pressable feedback="dim" className={styles.row} onClick={openThread}>
                <img className={styles.thumb} src={photoSrc(objection.photo)} alt="" />
                <span className={styles.rowText}>
                  <span className={styles.rowHead}>
                    <b>{objection.target} 추가 요청</b>
                    {unread > 0 && <UnreadDot className={styles.unread} />}
                  </span>
                  <span className={styles.quote}>{objection.reason}</span>
                  <span className={styles.date}>{objection.filedAt}</span>
                </span>
              </Pressable>
            </div>
          </section>
        )}
        {!isAdd && allRows.length === 0 && (
          <EmptyState
            compact
            title="아직 등록된 이의가 없어요"
            description={
              role === 'tenant'
                ? '궁금한 점이 있다면 위 버튼으로 임대인과 바로 대화할 수 있어요'
                : '임차인이 이의를 등록하면 이곳에 표시돼요'
            }
          />
        )}
        {rooms.map((room) => {
          const roomRows = allRows.filter((r) => r.room === room);
          return (
            <section key={room} className={styles.group}>
              <h3 className={styles.groupHead}>
                {room}
                <span>{roomRows.length}건</span>
              </h3>
              <div className={styles.list}>
                {roomRows.map((r) => (
                  <Pressable key={r.key} feedback="dim" className={styles.row} onClick={() => openRow(r)}>
                    <img className={styles.thumb} src={photoSrc(r.photo)} alt="" />
                    <span className={styles.rowText}>
                      <span className={styles.rowHead}>
                        <b>{r.name}</b>
                        {/* 안 읽은 메시지가 있으면 대화로 이어지는 첫 행에만 빨간 점 */}
                        {!isAdd && r.key === firstThreadKey && unread > 0 && <UnreadDot className={styles.unread} />}
                      </span>
                      <span className={styles.quote}>{r.text}</span>
                      <span className={styles.date}>{r.date}</span>
                    </span>
                  </Pressable>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </ScreenLayout>
  );
}
