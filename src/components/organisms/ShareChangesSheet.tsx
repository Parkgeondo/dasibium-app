import { Badge } from '../atoms/Badge';
import type { BadgeTone } from '../atoms/Badge';
import { Button } from '../atoms/Button';
import { BottomSheet } from '../molecules/BottomSheet';
import { recordChanges } from '../../data/derive';
import type { ItemChangeKind } from '../../data/derive';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './ShareChangesSheet.module.css';
import { nowKo, useChat } from '../../features/chat/useChat';

const KIND: Record<ItemChangeKind, { label: string; tone: BadgeTone }> = {
  added: { label: '새 항목', tone: 'success' },
  updated: { label: '수정', tone: 'info' },
  removed: { label: '삭제', tone: 'error' },
};

/**
 * Figma `2116:3838` 공유 전 변경 내용 시트.
 * 비어 있던 "변경 내용 카드"(`2116:3845`)는 마지막 공유 이후 달라진 항목을 한 줄씩 채운다.
 */
export function ShareChangesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = useAppStore((s) => activeTenant(s).items);
  const share = useAppStore((s) => activeTenant(s).share);
  const shareRecord = useAppStore((s) => s.shareRecord);
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const sendChat = useChat((s) => s.send);
  const toast = useToast((s) => s.show);

  const changes = recordChanges(items, share?.items);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      variant="info"
      textInset
      title="임차인에게 공유하기"
      description={
        share ? `마지막 공유 ${share.sharedAt} 이후 달라진 점이에요` : '처음 공유하는 입주 기록이에요'
      }
      footer={
        /* 달라진 게 없으면 다시 보내도 임차인이 볼 게 없다 */
        <Button
          fullWidth
          disabled={changes.length === 0}
          onClick={() => {
            shareRecord();
            /* 임차인 대화방에 공유 카드를 보낸다 — 달라진 항목마다 버튼, 누르면 그 항목으로 */
            sendChat(tenantId, {
              fromTenant: false,
              who: '나 (임대인)',
              text: share
                ? `입주 기록을 다시 공유했어요. 달라진 ${changes.length}개 항목을 확인해 주세요.`
                : `입주 기록을 공유했어요. ${changes.length}개 항목을 확인해 주세요.`,
              time: nowKo(),
              share: changes.map((c) => ({
                id: c.id,
                name: c.name,
                kind: c.kind,
                detail: c.details.join(' · '),
                photoRefs: c.addedRefs,
                standardChanged: c.standardChanged,
              })),
            });
            onClose();
            toast('임차인에게 공유했습니다');
          }}
        >
          공유하기
        </Button>
      }
    >
      <div className={styles.card}>
        {changes.length === 0 ? (
          <p className={styles.empty}>
            {share ? '지난 공유 이후 달라진 점이 없어요' : '아직 공유할 사진이 없어요'}
          </p>
        ) : (
          changes.map((c) => (
            <div key={c.id} className={styles.row}>
              <span className={styles.text}>
                <b>{c.name}</b>
                <span>{c.details.join(' · ')}</span>
              </span>
              <Badge tone={KIND[c.kind].tone}>{KIND[c.kind].label}</Badge>
            </div>
          ))
        )}
      </div>

      <p className={styles.note}>
        {share
          ? '임차인에게는 지난번에 본 내용과 달라진 부분이 표시돼요.'
          : '사진을 찍어 둔 항목이 모두 임차인에게 공유돼요.'}
      </p>
    </BottomSheet>
  );
}
