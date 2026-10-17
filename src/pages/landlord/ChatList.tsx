import { useNavigate } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { EmptyState } from '../../components/molecules/EmptyState';
import { NavBar } from '../../components/molecules/NavBar';
import { TabBar } from '../../components/molecules/BottomBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import styles from './ChatList.module.css';
import { Pressable } from '../../components/atoms/Pressable';
import { Stagger } from '../../components/molecules/Stagger';
import { unreadOf, useChat } from '../../features/chat/useChat';

/** Figma `995:2058` 02 임차인 대화 목록 — 안 본 메시지가 있는 세입자에만 빨간 숫자 배지가 붙는다 */
export default function ChatList() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const tenants = useAppStore((s) => s.tenants);
  const selectTenant = useAppStore((s) => s.selectTenant);
  const chat = useChat();

  /* 최노은(파손 판정 반박)·박민식(전등 추가 요청) 두 세입자가 이의를 걸어 둔 상태다 */
  const rows = tenants.slice(0, 2).map((t) => ({
    ...t,
    address: t.contract.unit,
    /* 아직 안 본 메시지 수 — 대화를 열면 0 이 되어 배지가 사라진다 */
    unread: unreadOf(chat, t.id, 'landlord'),
    hasThread: true,
  }));

  return (
    <ScreenLayout
      background="quaternary"
      gutter={false}
      /* 제목줄은 흰색 — 회색 목록과 층을 나눠 다른 화면(세입자 상세 등)과 같은 머리를 쓴다 */
      /* 아래 탭(대화)의 첫 화면 — 홈·건물·더보기처럼 뒤로 가기 없음 */
      header={<NavBar title="임차인 대화" large />}
      footer={<TabBar role="landlord" active="chat" />}
    >
      <div className={styles.block}>

        {rows.length === 0 && (
          <div data-motion="fade">
            <EmptyState
              icon="tab-chat"
              title="아직 임차인 이의가 없어요"
              description="임차인이 입주 기록에 이의를 남기면 여기에 대화가 생겨요"
            />
          </div>
        )}

        <Stagger className={styles.list}>
          {rows.map((t) => (
            <Pressable
              feedback="dim"
              key={t.id}
              className={styles.row}
              onClick={() => {
                if (!t.hasThread) {
                  toast('등록된 이의가 없어요');
                  return;
                }
                selectTenant(t.id);
                navigate(`/landlord/chats/${t.id}`);
              }}
            >
              <AssetIcon name="avatar-tenant" size={50} />
              <span className={styles.info}>
                <b>{t.name}</b>
                <span>{t.address}</span>
              </span>
              <span className={styles.trailing}>
                {t.unread > 0 && <span className={styles.unread}>{t.unread}</span>}
                <AssetIcon name="chevron-card" size={31} />
              </span>
            </Pressable>
          ))}
        </Stagger>
      </div>
    </ScreenLayout>
  );
}
