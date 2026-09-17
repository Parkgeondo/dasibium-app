import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AssetIcon } from '../atoms/AssetIcon';
import styles from './NavBar.module.css';

interface NavBarProps {
  title?: ReactNode;
  /** 제목 아래 작은 보조 문구 */
  sub?: ReactNode;
  /** false 면 뒤로가기 버튼을 감춘다 (자리는 남겨 타이틀을 가운데에 둔다) */
  back?: boolean;
  /** 뒤로가기를 직접 처리할 때 (방 구조 그리기의 단계 되돌리기 등) */
  onBack?: () => void;
  /** 오른쪽 텍스트 액션 */
  action?: ReactNode;
  onAction?: () => void;
  actionDisabled?: boolean;
  /** 사진 위에 얹히는 반투명 헤더 */
  onPhoto?: boolean;
  /** 오른쪽에 "공유" 버튼을 둘지 (Figma 「공유버튼」) */
  onShare?: () => void;
}

/** Figma `Title Bar`(922:3071) */
export function NavBar({
  title,
  sub,
  back = true,
  onBack,
  action,
  onAction,
  actionDisabled = false,
  onPhoto = false,
  onShare,
}: NavBarProps) {
  const navigate = useNavigate();
  const { pathname, key } = useLocation();
  /* 새로고침·딥링크 직후엔 앱 안에서 돌아갈 곳이 없다(라우터 초기 진입은 key 가 'default').
     브라우저 히스토리 길이로는 새 탭의 about:blank 를 못 거른다 — 그럴 땐 역할 홈으로 보낸다 */
  const fallback = pathname.startsWith('/tenant') ? '/tenant/home' : '/landlord';
  const goBack =
    onBack ?? (() => (key === 'default' ? navigate(fallback, { replace: true }) : navigate(-1)));

  return (
    <div className={`${styles.navbar} ${onPhoto ? styles.onPhoto : ''}`}>
      {back ? (
        <button type="button" className={styles.slot} onClick={goBack} aria-label="뒤로 가기">
          {/* 원본 에셋은 오른쪽을 향하고 있어 180도 돌려 쓴다 */}
          <AssetIcon name="nav-back" size={44} rotate={180} />
        </button>
      ) : (
        <span className={styles.slot} />
      )}

      <h1 className={styles.title}>
        {title}
        {sub && <span className={styles.sub}>{sub}</span>}
      </h1>

      {onShare ? (
        <button type="button" className={styles.shareButton} onClick={onShare}>
          <span className={styles.shareIcon} aria-hidden="true">
            <AssetIcon name="share-upload" size={11.25} />
          </span>
          공유
        </button>
      ) : action ? (
        <button
          type="button"
          className={`${styles.slot} ${styles.slotWide} ${styles.action}`}
          onClick={onAction}
          disabled={actionDisabled}
        >
          {action}
        </button>
      ) : (
        <span className={styles.slot} />
      )}
    </div>
  );
}
