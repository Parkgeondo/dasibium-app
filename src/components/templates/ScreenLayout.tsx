import type { ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { StatusBar } from '../atoms/Primitives';
import styles from './ScreenLayout.module.css';

interface ScreenLayoutProps {
  /** NavBar 등 상단 고정 영역 */
  header?: ReactNode;
  /** 스크롤되는 본문 */
  children: ReactNode;
  /** CtaBar 또는 TabBar */
  footer?: ReactNode;
  /** 배경 — 흰색(기본) / 연회색 / 어두운 사진 화면 */
  background?: 'inverse' | 'quaternary' | 'dark';
  /** 본문에 좌우 16px 여백을 줄지. 전폭 리스트면 false. */
  gutter?: boolean;
  /** 상태바 감추기 (카메라 등 전체화면) */
  statusBar?: boolean;
  /** false 면 본문을 스크롤 영역으로 감싸지 않는다 (카메라·사진 뷰어처럼 꽉 찬 화면) */
  scroll?: boolean;
  /** 헤더에 제 배경이 없어 화면 배경이 그대로 비치는 화면 (Figma `995:2058` 처럼) */
  flatHeader?: boolean;
  /** 스크롤과 무관하게 화면에 고정해 띄울 것 (예: 우하단 추가 버튼). 본문 끝에 그만큼 여백이 생긴다 */
  floating?: ReactNode;
}

/**
 * 모든 화면의 뼈대.
 * 상태바 → 헤더(고정) → 본문(스크롤) → 하단(고정) 4단 구조로,
 * Figma 화면 프레임의 구성과 같다.
 */
export function ScreenLayout({
  header,
  children,
  footer,
  background = 'inverse',
  gutter = true,
  statusBar = true,
  scroll = true,
  flatHeader = false,
  floating,
}: ScreenLayoutProps) {
  const dark = background === 'dark';
  /* 앞으로 가면 오른쪽에서, 뒤로 가면 왼쪽에서 들어온다.
     탭 이동·replace 처럼 같은 층에서 바뀌는 것은 페이드만 (TabBar 가 state.motion = 'fade' 를 실어 보낸다) */
  const navType = useNavigationType();
  const { state, key } = useLocation();
  const wantsFade = (state as { motion?: string } | null)?.motion === 'fade';
  const enter =
    key === 'default' /* 앱에 막 들어온 첫 화면 */ || navType === 'REPLACE'
      ? 'fade'
      : navType === 'POP'
        ? 'pop'
        : wantsFade
          ? 'fade'
          : 'push';
  /* 연회색 배경 화면에 흰 헤더(NavBar 등)가 얹히면, 상태바는 화면 배경(연회색)을
     그대로 비쳐서 헤더와 색이 어긋나 보인다 — 헤더가 있을 땐 상태바도 흰색으로
     맞춘다. 헤더가 없는 대시보드류(홈)는 맨 위부터 쭉 연회색이 맞으므로 그대로 둔다.
     헤더까지 배경에 녹는 화면(flatHeader)은 상태바도 같이 비춰 둔다. */
  const statusBarSolid = background === 'quaternary' && !!header && !flatHeader;
  return (
    <div
      data-enter={enter}
      className={[
        styles.screen,
        background === 'quaternary' && styles.quaternary,
        dark && styles.dark,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {statusBar && <StatusBar dark={dark} solid={statusBarSolid} />}
      {flatHeader ? <div className={styles.flatHeader}>{header}</div> : header}
      {scroll ? (
        <main
          className={[styles.scroll, gutter && styles.gutter, floating && styles.withFloating]
            .filter(Boolean)
            .join(' ')}
        >
          {children}
        </main>
      ) : (
        children
      )}
      {floating}
      {footer}
    </div>
  );
}
