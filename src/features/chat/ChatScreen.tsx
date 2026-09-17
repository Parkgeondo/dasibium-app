import { useEffect, useRef, useState } from 'react';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { imageOf } from '../../data/assets';
import { objection } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { Role } from '../../types/domain';
import { nowKo, useChat } from './useChat';
import styles from './ChatScreen.module.css';

/**
 * 이의 채팅. Figma `1014:2340`(임대인) · `1020:8183`(임차인).
 * 두 역할이 같은 스레드를 보고, 보내는 쪽만 달라진다.
 */
export function ChatScreen({ role }: { role: Role }) {
  const toast = useToast((s) => s.show);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const messages = useChat((s) => s.messages);
  const send = useChat((s) => s.send);

  const [text, setText] = useState('');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  /* 항목 추가 시트에 미리보기로 띄울 사진 — 임차인이 이의를 걸며 보낸 그 사진이다 */
  const tenantPhoto = messages.find((m) => m.fromTenant && m.attachment);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const submit = () => {
    const v = text.trim();
    if (!v) return;
    send({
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
          <NavBar title={objection.target} />
          <div className={styles.headerBlock}>
            <div className={styles.noticeCard}>
              <img src={imageOf.w1} alt="" />
              <span className={styles.noticeText}>
                {/* 임대인은 "무엇을 추가하려는지", 임차인은 "무엇에 대한 이의인지"를 먼저 본다 */}
                <b>{role === 'landlord' ? `${objection.target} 추가` : '이의 내용'}</b>
                <span>{role === 'landlord' ? objection.reason : objection.summary}</span>
              </span>
            </div>
            {role === 'landlord' && (
              <Button design="lineGray" size="md" fullWidth onClick={() => setAddSheetOpen(true)}>
                임차인 사진으로 항목 추가하기
              </Button>
            )}
          </div>
        </>
      }
      footer={
        <div className={styles.bottom}>
          <div className={styles.inputRow}>
            <button
              type="button"
              onClick={() => toast('사진을 함께 보낼 수 있어요')}
              aria-label="사진 첨부"
            >
              <AssetIcon name="chat-attach" size={38} />
            </button>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
              }}
              placeholder={role === 'tenant' ? '의견을 입력하세요' : '메세지를 입력하세요'}
              aria-label="메시지"
            />
            <button
              type="button"
              className={styles.send}
              onClick={submit}
              disabled={!text.trim()}
              aria-label="보내기"
            >
              <AssetIcon name="arrow-up" size={16} />
            </button>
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
            <div key={i} className={`${styles.group} ${mine ? styles.mine : ''}`}>
              <span className={styles.who}>{m.who}</span>
              {m.attachment && (
                <span className={styles.attachment}>
                  <img src={imageOf[m.attachment]} alt="" />
                  {m.room && (
                    <span className={styles.roomChip}>
                      <AssetIcon name="map-pin" size={12} />
                      {m.room}
                    </span>
                  )}
                </span>
              )}
              <span className={styles.bubble}>{m.text}</span>
              <span className={styles.time}>{m.time}</span>
            </div>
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
            aria-label="닫기"
            onClick={() => setAddSheetOpen(false)}
          />
          <div className={styles.addSheet}>
            <span className={styles.addGrabber} />
            <h2 className={styles.addTitle}>임차인 사진으로 항목추가</h2>

            {tenantPhoto?.attachment && (
              <div className={styles.addPhotoRow}>
                <span className={styles.attachment}>
                  <img src={imageOf[tenantPhoto.attachment]} alt="" />
                  {tenantPhoto.room && (
                    <span className={styles.roomChip}>
                      <AssetIcon name="map-pin" size={12} />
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
                  toast('이 항목을 기록에 추가했어요');
                }}
              >
                항목 추가할께요
              </Button>
            </div>
          </div>
        </div>
      )}
    </ScreenLayout>
  );
}
