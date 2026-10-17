import { Fragment, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Icon } from '../../components/atoms/Icon';
import { Button } from '../../components/atoms/Button';
import { Text } from '../../components/atoms/Text';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { TODAY, lhStandardFor } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { activeTenant, objectionOf, useAppStore } from '../../store/appStore';
import type { Role } from '../../types/domain';
import { nowKo, threadOf, useChat } from './useChat';
import type { SharedChange, SharedSettle } from './useChat';
import { formatWon } from '../../utils/format';
import styles from './ChatScreen.module.css';
import { Pressable } from '../../components/atoms/Pressable';
import { ShareChangesSheet } from '../../components/organisms/ShareChangesSheet';
import { recordChanges } from '../../data/derive';

/**
 * 이의 채팅. Figma `1014:2340`(임대인) · `1020:8183`(임차인).
 * 두 역할이 같은 스레드를 보고, 보내는 쪽만 달라진다.
 */
export function ChatScreen({ role }: { role: Role }) {
  const toast = useToast((s) => s.show);
  const navigate = useNavigate();
  /* 주소로 바로 들어와도(UT·새로고침) 그 세입자의 이의·대화를 보도록 맞춰 준다 */
  const { chatId } = useParams();
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const selectTenant = useAppStore((s) => s.selectTenant);
  useEffect(() => {
    if (chatId && chatId !== tenantId) selectTenant(chatId);
  }, [chatId, tenantId, selectTenant]);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const items = useAppStore((s) => activeTenant(s).items);
  const addItem = useAppStore((s) => s.addItem);
  /* 이의도 대화도 세입자마다 따로다 — 지금 보고 있는 세입자 것만 읽는다 */
  const objection = useAppStore((s) => objectionOf(s, tenantId));
  /* 추가 요청이면서 그 항목이 이미 기록에 있으면 추가를 마친 것 */
  const alreadyAdded = objection.kind === 'add' && items.some((i) => i.name === objection.target);
  /* 추가는 했는데 아직 임차인에게 안 보냈으면 — 같은 버튼이 "공유하기"로 바뀐다 (기록 화면까지 돌아가지 않게) */
  const share = useAppStore((s) => activeTenant(s).share);
  const unshared = recordChanges(items, share?.items).length > 0;
  const [shareOpen, setShareOpen] = useState(false);
  /* 목업 사진도, 임차인이 방금 찍어 보낸 사진(capturedPhotos)도 같은 함수로 푼다 */
  const photoSrc = usePhotoSrc();
  const messages = useChat((s) => threadOf(s, tenantId));
  const send = useChat((s) => s.send);
  const markRead = useChat((s) => s.markRead);

  /* 들어오는 순간 어디까지 봤었는지 잡아 둔다 — 그 뒤부터가 "새 메시지".
     구분선은 이번에 보는 동안은 그대로 두고, 다음에 다시 열면 사라진다 */
  const threadId = chatId ?? tenantId;
  const [firstNew] = useState(() => {
    const s = useChat.getState();
    const len = threadOf(s, threadId).length;
    const read = s.readUpTo[threadId]?.[role] ?? len;
    return read < len ? read : null;
  });
  useEffect(() => {
    markRead(threadId, role);
  }, [threadId, role, messages.length, markRead]);

  const [text, setText] = useState('');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  /* 대화방을 열 때 이미 있던 메시지 수 — 그 뒤로 새로 온(보낸) 메시지만 떠오르게 한다 */
  const openedWith = useRef(messages.length);

  /* 항목 추가 시트에 미리보기로 띄울 사진 — 임차인이 이의를 걸며 보낸 그 사진이다 */
  const tenantPhoto = messages.find((m) => m.fromTenant && m.attachment);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  /* 첨부 사진 → 그 사진 자세히보기. 어느 항목 사진인지 알면 그 항목 사진첩으로 넘긴다 */
  const openPhoto = (ref: string) => {
    const item = items.find((i) => i.photos.some((p) => p.ref === ref));
    /* from=chat — 대화에서 온 사진은 자세히보기에서 그 한 장만 보여 준다 */
    const query = item ? `?item=${item.id}&from=chat` : '?from=chat';
    navigate(`/${role}/photos/${encodeURIComponent(ref)}${query}`);
  };

  const submit = () => {
    const v = text.trim();
    if (!v) return;
    send(tenantId, {
      fromTenant: role === 'tenant',
      who: role === 'tenant' ? '나 (임차인)' : '나 (임대인)',
      text: v,
      time: nowKo(),
    });
    setText('');
  };

  return (
    <ScreenLayout
      background="quaternary"
      gutter={false}
      header={
        <>
          {/* 임대인은 "누구의 이의인지"(Figma `1012:5502`). 임차인은 대화 상대(임대인)가 제목 —
              이 대화방엔 여러 항목 이의가 섞이므로 첫 이의 항목(벽지 등)을 제목으로 쓰면 그 얘기만 하는 방처럼 보인다 */}
          <NavBar title={role === 'landlord' ? `${contract.tenantName}님의 이의` : `${contract.landlordName} 님과의 대화`} />
          {/* 위 고정 카드는 임대인만 — 임차인은 첫 이의 한 건만 보여 주면 헷갈려서 뺀다(어느 방 얘기인지는 말풍선 꼬리표가 보여 준다) */}
          {role === 'landlord' && (
          <div className={styles.headerBlock}>
            <div className={styles.noticeCard}>
              <img src={photoSrc(objection.photo)} alt="" />
              <span className={styles.noticeText}>
                {/* "무엇을 해 달라는 요청인지"를 먼저 본다 */}
                <b>{`${objection.target} ${objection.kind === 'add' ? '추가' : '이의'}`}</b>
                {/* 요약 대신 이 대화의 실제 첫 메시지 (없으면 이의 사유) */}
                <span>{messages[0]?.text ?? objection.reason}</span>
              </span>
            </div>
            {role === 'landlord' && (
              /* 추가 요청 항목이 이미 기록에 들어갔고 공유까지 끝났으면 다시 못 누른다 — 이미 끝난 동작이라 비활성 예외 */
              <Button
                design="lineGray"
                size="sm"
                fullWidth
                className={styles.addButton}
                disabled={alreadyAdded && !unshared}
                onClick={() => (alreadyAdded ? setShareOpen(true) : setAddSheetOpen(true))}
              >
                {/* 이 대화가 요청한 그 항목을 입주 기록에 바로 넣고, 넣었으면 임차인에게 보낸다 */}
                {!alreadyAdded ? '해당 항목 기록에 추가하기' : unshared ? '임차인에게 공유하기' : '기록에 추가됨'}
              </Button>
            )}
          </div>
          )}
        </>
      }
      footer={
        <div className={styles.bottom}>
          <div className={styles.inputRow}>
            <Pressable
              feedback="icon"
              onClick={() => toast('사진을 함께 보낼 수 있어요')}
              aria-label="사진 첨부"
            >
              <AssetIcon name="chat-attach" size={38} />
            </Pressable>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
              }}
              placeholder={role === 'tenant' ? '의견을 입력하세요' : '메세지를 입력하세요'}
              aria-label="메시지"
            />
            <Pressable
              feedback="icon"
              className={styles.send}
              onClick={submit}
              disabled={!text.trim()}
              aria-label="보내기"
            >
              <AssetIcon name="arrow-up" size={16} />
            </Pressable>
          </div>
          <div className={styles.homeBar} aria-hidden="true" />
        </div>
      }
    >
      <div className={styles.viewport}>
        <div className={styles.dateSeparator}>
          <span>
            {objection.filedAt} · {contract.tenantName} 님이 이의를 등록했습니다
          </span>
        </div>

        {messages.map((m, i) => {
          /* 화면 주인이 보낸 메시지가 오른쪽에 붙는다 */
          const mine = role === 'tenant' ? m.fromTenant : !m.fromTenant;
          return (
            <Fragment key={i}>
            {i === firstNew && (
              <div className={styles.newDivider} role="separator" data-motion="fade">
                여기부터 새 메시지
              </div>
            )}
            <div
              className={`${styles.group} ${mine ? styles.mine : ''}`}
              data-motion={i >= openedWith.current ? 'reveal' : undefined}
              /* UT 도구용 표식 — 버튼이든 키보드 전송이든 "보낸 메시지"를 똑같이 잡는다 */
              data-ut-chat={m.sentAt}
              data-ut-mine={mine ? '1' : '0'}
            >
              {m.attachment && (
                <Pressable
                  feedback="card"
                  className={styles.attachment}
                  onClick={() => openPhoto(m.attachment!)}
                  aria-label={`${m.room ?? ''} 사진 자세히 보기`.trim()}
                >
                  <img src={photoSrc(m.attachment)} alt="" />
                  {m.room && (
                    <span className={styles.roomChip}>
                      <AssetIcon name="map-pin" size={14} />
                      {m.room}
                    </span>
                  )}
                </Pressable>
              )}
              <span className={styles.bubble}>{m.text}</span>
              {/* 퇴거 정산 공유 — 돌려받을 금액을 먼저, 누르면 정산 화면 */}
              {m.settle && (
                <SettleCard
                  settle={m.settle}
                  tenantView={role === 'tenant'}
                  onOpen={() => navigate(role === 'tenant' ? '/tenant/settle' : '/landlord/settle')}
                />
              )}
              {/* 입주 기록 공유 — 달라진 항목 목록. 누르면 그 항목으로 가면서 바뀐 곳을 표시해 달라고 알린다 */}
              {m.share && m.share.length > 0 && (
                <ShareCard
                  changes={m.share}
                  thumbOf={(c) => {
                    const ref = c.photoRefs?.[0] ?? items.find((i) => i.id === c.id)?.photos[0]?.ref;
                    return ref ? photoSrc(ref) : null;
                  }}
                  onOpen={(c) =>
                    navigate(role === 'tenant' ? `/tenant/items/${c.id}` : `/landlord/records/${c.id}`, {
                      /* 이 이동에만 붙는 표시 정보 — 목록·세입자 카드로 들어오면 없다 (useShareFocus) */
                      state: {
                        shareFocus: {
                          itemId: c.id,
                          kind: c.kind,
                          photoRefs: c.photoRefs ?? [],
                          standardChanged: !!c.standardChanged,
                          detail: c.detail,
                        },
                      },
                    })
                  }
                />
              )}
              <span className={styles.time}>{m.time}</span>
            </div>
            </Fragment>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Figma `2030:5370` — 항목 추가 전에 임차인이 보낸 사진을 먼저 보여주고 확인만 받는다.
          아직 "다른 사진 고르기" 단계는 없어 이의에 첨부된 사진 그대로 추가된다. */}
      {addSheetOpen && (
        <div className={styles.addSheetWrap} role="dialog" aria-modal="true">
          <button
            type="button"
            className={styles.addSheetScrim}
            data-motion="scrim"
            aria-label="닫기"
            onClick={() => setAddSheetOpen(false)}
          />
          <div className={styles.addSheet} data-motion="sheet">
            <span className={styles.addGrabber} />
            <h2 className={styles.addTitle}>임차인 사진으로 항목추가</h2>

            {tenantPhoto?.attachment && (
              <div className={styles.addPhotoRow}>
                <span className={styles.attachment}>
                  <img src={photoSrc(tenantPhoto.attachment)} alt="" />
                  {tenantPhoto.room && (
                    <span className={styles.roomChip}>
                      <AssetIcon name="map-pin" size={14} />
                      {tenantPhoto.room}
                    </span>
                  )}
                </span>
                <span className={styles.addInfo}>
                  <b>{objection.target}</b>
                  <span>{contract.tenantName} 님이 보낸 사진을 이 항목 기록에 추가합니다</span>
                </span>
              </div>
            )}

            <div className={styles.addCta}>
              <Button
                fullWidth
                onClick={() => {
                  setAddSheetOpen(false);
                  /* 요청받은 항목이 기록에 없으면 임차인 사진을 붙여 새로 만든다 */
                  if (!items.some((i) => i.name === objection.target)) {
                    addItem({
                      id: `item-${Date.now()}`,
                      room: objection.room,
                      name: objection.target,
                      photos: [{ ref: tenantPhoto?.attachment ?? objection.photo, pin: null }],
                      standard: lhStandardFor(objection.target),
                      shotAt: TODAY,
                    });
                  }
                  toast('이 항목을 기록에 추가했어요');
                  /* 추가한 김에 바로 임차인에게 — 기록 화면까지 돌아가 공유 버튼을 찾지 않게 */
                  setShareOpen(true);
                }}
              >
                항목 추가할게요
              </Button>
            </div>
          </div>
        </div>
      )}

      {role === 'landlord' && <ShareChangesSheet open={shareOpen} onClose={() => setShareOpen(false)} />}
    </ScreenLayout>
  );
}

/** 한 번에 보여 줄 줄 수 — 넘치면 "나머지 N개" 로 접는다 */
const SHARE_ROWS = 3;

/**
 * 대화방의 입주 기록 공유 카드.
 * 머리줄에 무엇이 몇 개 달라졌는지 한 번만 쓰고, 줄마다는 사진 + 이름 + 한 줄 설명만.
 * 새 항목·수정 항목은 같은 모양(설명 한 줄로만 구분), 삭제는 흐리게 — 줄마다 색 알약을 달지 않는다.
 */
function ShareCard({
  changes,
  thumbOf,
  onOpen,
}: {
  changes: SharedChange[];
  thumbOf: (c: SharedChange) => string | null;
  onOpen: (c: SharedChange) => void;
}) {
  const [all, setAll] = useState(false);
  const count = (k: SharedChange['kind']) => changes.filter((c) => c.kind === k).length;
  const summary = [
    count('added') ? `새 항목 ${count('added')}` : '',
    count('updated') ? `수정 ${count('updated')}` : '',
    count('removed') ? `삭제 ${count('removed')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const shown = all ? changes : changes.slice(0, SHARE_ROWS);
  const rest = changes.length - shown.length;

  return (
    <div className={styles.shareCard}>
      <div className={styles.shareHead}>
        <span>입주 기록</span>
        <b>{summary}</b>
      </div>
      {shown.map((c, i) => {
        const gone = c.kind === 'removed';
        const thumb = gone ? null : thumbOf(c);
        return (
          <Pressable
            key={c.id}
            feedback="dim"
            className={styles.shareRow}
            /* "나머지 N개 보기"로 펼친 줄만 떠오른다 */
            data-motion={i >= SHARE_ROWS ? 'reveal' : undefined}
            disabled={gone}
            onClick={() => onOpen(c)}
            aria-label={gone ? `${c.name} (삭제된 항목)` : `${c.name} 보러 가기`}
          >
            <span className={styles.shareThumb}>{thumb ? <img src={thumb} alt="" /> : null}</span>
            <span className={styles.shareText}>
              <b>{c.name}</b>
              <span>
                {gone ? `삭제됨 · ${c.detail}` : c.kind === 'added' ? `새 항목 · ${c.detail}` : c.detail}
              </span>
            </span>
            {!gone && <Icon name="chevron" size={16} className={styles.shareChevron} />}
          </Pressable>
        );
      })}
      {rest > 0 && (
        <Pressable feedback="dim" className={styles.shareMore} onClick={() => setAll(true)}>
          나머지 {rest}개 보기
        </Pressable>
      )}
    </div>
  );
}

/**
 * 대화방의 퇴거 정산 카드 — 알림톡형 (Figma `2529:4476`).
 * 위는 캐릭터 일러스트 띠(카카오페이 송금 말풍선처럼 "무슨 메시지인지"를 그림으로 먼저),
 * 아래는 제목 + 키:값 세 줄(금액만 굵게) + 카드 안 버튼 하나. 글자·버튼은 앱 공용 스타일(Text · Button).
 */
function SettleCard({
  settle,
  tenantView,
  onOpen,
}: {
  settle: SharedSettle;
  tenantView: boolean;
  onOpen: () => void;
}) {
  const rows: { label: string; value: string; strong?: boolean }[] = [
    { label: tenantView ? '돌려받을 보증금' : '돌려줄 보증금', value: formatWon(settle.returned), strong: true },
    /* 차감이 없으면 "0건 · 0원" 대신 */
    { label: '차감', value: settle.count > 0 ? `${settle.count}건 · ${formatWon(settle.deduction)}` : '없음' },
    /* 차감 한 건마다 퇴실 사진 한 장이 근거로 붙는다 */
    { label: '차감 근거', value: settle.count > 0 ? `사진 ${settle.count}장` : '없음' },
  ];
  return (
    <div className={styles.settleCard}>
      <div className={styles.settleArt}>
        <img src="/images/ui/settle-done.svg" width={209} height={114} alt="" draggable={false} />
      </div>
      <div className={styles.settleBody}>
        <Text variant="T4_B" as="b">
          퇴거 정산이 끝났어요
        </Text>
        <dl className={styles.settleRows}>
          {rows.map((r) => (
            <div key={r.label}>
              <Text variant="B2_R" color="secondary" as="dt">
                {r.label}
              </Text>
              <Text variant={r.strong ? 'B2_B' : 'B2_R'} as="dd">
                {r.value}
              </Text>
            </div>
          ))}
        </dl>
        <Button design="gray" size="sm" fullWidth onClick={onOpen} className={styles.settleCta}>
          정산 내용 확인하기
        </Button>
      </div>
    </div>
  );
}
