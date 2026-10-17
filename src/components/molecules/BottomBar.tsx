import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AssetIcon, type AssetIconName } from '../atoms/AssetIcon';
import styles from './BottomBar.module.css';
import { Pressable } from '../atoms/Pressable';
import { UnreadDot } from '../atoms/UnreadDot';
import { landlordHasUnread, unreadOf, useChat } from '../../features/chat/useChat';
import { activeTenant, useAppStore } from '../../store/appStore';

/** 아이폰 홈 인디케이터 바. Bottom CTA 아래에 항상 따라붙는다. */
export function HomeBar() {
  return <div className={styles.homeBar} aria-hidden="true" />;
}

/** 하단 고정 CTA (Figma `Bottom CTA`). 버튼 1~2개 + Home Bar. */
/**
 * 하단 CTA. `tabs` 를 주면 버튼 아래에 탭바를 붙인다 — 탭 첫 화면인데 CTA 도 필요할 때(임차인 기록 › 최종 확인하기).
 * 탭 첫 화면엔 뒤로 가기가 없으니 탭바가 빠지면 화면을 벗어날 길이 없다.
 */
export function CtaBar({
  children,
  tabs,
}: {
  children: ReactNode;
  tabs?: { role: 'landlord' | 'tenant'; active: TabKey };
}) {
  if (tabs) {
    return (
      <>
        <div className={`${styles.ctaBar} ${styles.ctaBarAboveTabs}`}>
          <div className={styles.ctaRow}>{children}</div>
        </div>
        <TabBar role={tabs.role} active={tabs.active} />
      </>
    );
  }
  return (
    <div className={styles.ctaBar}>
      <div className={styles.ctaRow}>{children}</div>
      <HomeBar />
    </div>
  );
}

type TabKey = 'home' | 'building' | 'record' | 'chat' | 'more';

interface TabDef {
  key: TabKey;
  label: string;
  icon: AssetIconName;
  activeIcon?: AssetIconName;
  to: string;
}

const landlordTabs: TabDef[] = [
  { key: 'home', label: '홈', icon: 'tab-home', activeIcon: 'tab-home-active', to: '/landlord' },
  {
    key: 'building',
    label: '건물',
    icon: 'tab-building',
    activeIcon: 'tab-building-active',
    to: '/landlord/buildings',
  },
  { key: 'chat', label: '대화', icon: 'tab-chat', activeIcon: 'tab-chat-active', to: '/landlord/chats' },
  { key: 'more', label: '더보기', icon: 'tab-more', activeIcon: 'tab-more-active', to: '/landlord/more' },
];

const tenantTabs: TabDef[] = [
  { key: 'home', label: '홈', icon: 'tab-home', activeIcon: 'tab-home-active', to: '/tenant/home' },
  {
    key: 'record',
    label: '기록',
    icon: 'tab-record',
    activeIcon: 'tab-record-active',
    to: '/tenant/items',
  },
  { key: 'chat', label: '대화', icon: 'tab-chat', activeIcon: 'tab-chat-active', to: '/tenant/chat' },
  { key: 'more', label: '더보기', icon: 'tab-more', activeIcon: 'tab-more-active', to: '/tenant/more' },
];

/** Figma `Bottom navigation bar`(468:338). 현재 탭은 화면이 넘겨주는 `active` 로 정한다(하위 경로에서도 유지). */
export function TabBar({ role, active }: { role: 'landlord' | 'tenant'; active: TabKey }) {
  const navigate = useNavigate();
  const tabs = role === 'tenant' ? tenantTabs : landlordTabs;
  /* 대화 탭 빨간 점 — 임대인은 어느 세입자든, 임차인은 제 대화에 안 본 메시지가 있을 때 */
  const tenantId = useAppStore((s) => activeTenant(s).id);
  const chatUnread = useChat((s) =>
    role === 'tenant' ? unreadOf(s, tenantId, 'tenant') > 0 : landlordHasUnread(s),
  );

  return (
    <>
      <nav className={styles.tabbar} aria-label="주요 메뉴">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <Pressable
              feedback="chip"
              key={t.key}
              className={styles.tab}
              aria-current={on ? 'page' : undefined}
              onClick={() => navigate(t.to, { state: { motion: 'fade' } })}
            >
              <span className={styles.tabIcon}>
                <AssetIcon name={on ? (t.activeIcon ?? t.icon) : t.icon} size={24} />
                {t.key === 'chat' && chatUnread && <UnreadDot className={styles.tabDot} />}
              </span>
              <span>{t.label}</span>
            </Pressable>
          );
        })}
      </nav>
      <div className={styles.homeBar} aria-hidden="true" />
    </>
  );
}
