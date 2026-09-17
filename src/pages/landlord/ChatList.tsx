import { useNavigate } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { EmptyState } from '../../components/molecules/EmptyState';
import { NavBar } from '../../components/molecules/NavBar';
import { TabBar } from '../../components/molecules/BottomBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import styles from './ChatList.module.css';

/** Figma `995:2058` 02 임차인 대화 목록 — 여기 뜨는 세입자는 전부 이의를 건 상태라 항상 안 읽음 배지가 붙는다 */
export default function ChatList() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const tenants = useAppStore((s) => s.tenants);
  const selectTenant = useAppStore((s) => s.selectTenant);

  /* 이의 스레드 목업은 첫 세입자(박건도) 것 하나뿐이라, 둘째 줄은 눌러도 안내만 띄운다 */
  const rows = tenants.slice(0, 2).map((t, i) => ({
    ...t,
    address: t.contract.unit,
    unread: i === 0 ? 1 : 2,
    hasThread: i === 0,
  }));

  return (
    <ScreenLayout
      background="quaternary"
      gutter={false}
      flatHeader
      header={<NavBar title="임차인 대화" />}
      footer={<TabBar role="landlord" active="chat" />}
    >
      <div className={styles.block}>
        <h1 className={styles.title}>임차인 이의 {rows.length}건</h1>

        {rows.length === 0 && (
          <EmptyState
            icon="tab-chat"
            title="아직 임차인 이의가 없어요"
            description="임차인이 입주 기록에 이의를 남기면 여기에 대화가 생겨요"
          />
        )}

        <div className={styles.list}>
          {rows.map((t) => (
            <button
              key={t.id}
              type="button"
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
                <span className={styles.unread}>{t.unread}</span>
                <AssetIcon name="chevron-card" size={31} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </ScreenLayout>
  );
}
