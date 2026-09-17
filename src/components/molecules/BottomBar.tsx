import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AssetIcon, type AssetIconName } from '../atoms/AssetIcon';
import styles from './BottomBar.module.css';

/** 아이폰 홈 인디케이터 바. Bottom CTA 아래에 항상 따라붙는다. */
export function HomeBar() {
  return <div className={styles.homeBar} aria-hidden="true" />;
}

/** 하단 고정 CTA (Figma `Bottom CTA`). 버튼 1~2개 + 선택적 보조 문구 + Home Bar. */
export function CtaBar({ children, helper }: { children: ReactNode; helper?: ReactNode }) {
  return (
    <div className={styles.ctaBar}>
      {helper && <span className={styles.helper}>{helper}</span>}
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
    icon: 'tab-building',
    activeIcon: 'tab-building-active',
    to: '/tenant/items',
  },
  { key: 'chat', label: '대화', icon: 'tab-chat', activeIcon: 'tab-chat-active', to: '/tenant/chat' },
  { key: 'more', label: '더보기', icon: 'tab-more', activeIcon: 'tab-more-active', to: '/tenant/more' },
];

/** Figma `Bottom navigation bar`(468:338). 현재 탭은 화면이 넘겨주는 `active` 로 정한다(하위 경로에서도 유지). */
export function TabBar({ role, active }: { role: 'landlord' | 'tenant'; active: TabKey }) {
  const navigate = useNavigate();
  const tabs = role === 'tenant' ? tenantTabs : landlordTabs;

  return (
    <>
      <nav className={styles.tabbar} aria-label="주요 메뉴">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <button
              key={t.key}
              type="button"
              className={styles.tab}
              aria-current={on ? 'page' : undefined}
              onClick={() => navigate(t.to)}
            >
              <AssetIcon name={on ? (t.activeIcon ?? t.icon) : t.icon} size={24} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>
      <div className={styles.homeBar} aria-hidden="true" />
    </>
  );
}
