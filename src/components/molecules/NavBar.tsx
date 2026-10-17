import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AssetIcon } from '../atoms/AssetIcon';
import styles from './NavBar.module.css';
import { Pressable } from '../atoms/Pressable';
import { Button } from '../atoms/Button';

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
  /** 탭 첫 화면 제목 — 왼쪽 정렬, 뒤로가기 없음 (Figma `2149:3956` 건물 목록) */
  large?: boolean;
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
  large = false,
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
      {back && !large ? (
        <Pressable feedback="icon" className={styles.slot} onClick={goBack} aria-label="뒤로 가기">
          {/* 사진 위에서는 어두운 화살표가 묻힌다 — 사진용 흰 에셋으로 바꿔 단다.
             원본 에셋은 오른쪽을 향하고 있어 180도 돌려 쓴다(사진용은 이미 왼쪽) */}
          {onPhoto ? (
            <AssetIcon name="nav-back-photo" size={31} />
          ) : (
            <AssetIcon name="nav-back" size={44} rotate={180} />
          )}
        </Pressable>
      ) : (
        <span className={styles.slot} />
      )}

      <h1 className={`${styles.title} ${large ? styles.titleLarge : ''}`}>
        {title}
        {sub && <span className={styles.sub}>{sub}</span>}
      </h1>

      {onShare ? (
        /* 따로 그리던 버튼을 공용 Button(lineGray · sm 38)으로 — 굵기가 Bold 로 튀던 것도 같이 맞춰진다 */
        <Button design="lineGray" size="sm" onClick={onShare}>
          <span className={styles.shareIcon} aria-hidden="true">
            <AssetIcon name="share-upload" size={11.25} />
          </span>
          공유
        </Button>
      ) : action ? (
        <Pressable
          feedback="dim"
          className={`${styles.slot} ${styles.slotWide} ${styles.action}`}
          onClick={onAction}
          disabled={actionDisabled}
        >
          {action}
        </Pressable>
      ) : (
        <span className={styles.slot} />
      )}
    </div>
  );
}
