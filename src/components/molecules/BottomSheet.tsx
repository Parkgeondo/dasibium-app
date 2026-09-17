import type { ReactNode } from 'react';
import { useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AssetIcon } from '../atoms/AssetIcon';
import styles from './BottomSheet.module.css';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** 제목 아래 회색 한 줄 (Figma `2116:3843`) */
  description?: ReactNode;
  /** 보이는 제목이 없는 시트(탭으로 시작하는 시트 등)를 스크린리더가 부를 이름 */
  label?: string;
  children?: ReactNode;
  /** 버튼 1~2개 */
  footer?: ReactNode;
  /** 화면 대부분을 차지하는 시트 (카테고리 선택처럼 선택지가 많은 경우) */
  tall?: boolean;
  /** 제목 오른쪽 X 버튼 */
  onCloseButton?: () => void;
  /** 제목 왼쪽 뒤로 가기 — 여러 단계로 이어지는 시트에서만 (Figma `2042:3681` · `2042:3517`) */
  onBack?: () => void;
  /**
   * default = 결정을 받는 기본 시트 (Figma `1723:3621`)
   * info = 읽고 닫는 설명 시트 — 모서리·여백·제목이 더 크다 (Figma `1375:3328`)
   */
  variant?: 'default' | 'info';
}

/**
 * 바텀시트는 "한 가지 결정"만 담는다.
 * 필수 입력이 2개 이상이거나 스크롤이 꼭 필요하면 페이지로 올릴 것.
 *
 * 모양은 이 파일의 CSS 가, 동작(포커스 가두기·닫으면 원래 버튼으로 포커스 복귀·Esc·
 * 바깥 누르면 닫기·스크린리더 이름)은 Radix Dialog 가 맡는다.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  description,
  label,
  children,
  footer,
  tall,
  onCloseButton,
  onBack,
  variant = 'default',
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  /* Radix 는 자기 Dialog.Trigger 로만 포커스를 돌려준다. 이 앱은 일반 버튼으로 시트를 열어서
     열리던 순간 포커스가 있던 요소를 직접 기억했다가 닫힐 때 돌려준다. */
  const returnFocusRef = useRef<HTMLElement | null>(null);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      {/* 휴대폰 틀 안에 떠야 해서 Portal 로 body 에 옮기지 않고 제자리에 그린다 */}
      {open && (
        <div className={styles.wrap}>
          <Dialog.Overlay className={styles.scrim} />
          <Dialog.Content
            ref={sheetRef}
            className={`${styles.sheet} ${tall ? styles.tall : ''} ${variant === 'info' ? styles.info : ''}`}
            /* 설명이 있으면 Radix 가 알아서 연결한다. 없을 때만 연결을 끊어 경고를 막는다 */
            {...(description ? {} : { 'aria-describedby': undefined })}
            /* 열리자마자 첫 입력칸에 포커스가 가면 모바일 키보드가 튀어나온다 — 시트 자체에 둔다 */
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              returnFocusRef.current = document.activeElement as HTMLElement | null;
              sheetRef.current?.focus();
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              /* 닫으면서 다른 화면으로 넘어간 경우엔 돌아갈 버튼이 이미 없다 */
              const el = returnFocusRef.current;
              if (el?.isConnected) el.focus();
            }}
          >
            <span className={styles.grabber} />
            {title ? (
              <div className={styles.header}>
                {onBack && (
                  <button
                    type="button"
                    className={styles.back}
                    onClick={onBack}
                    aria-label="뒤로 가기"
                  >
                    {/* NavBar 와 같은 에셋 — 원본이 오른쪽을 향해 있어 180도 돌려 쓴다 */}
                    <AssetIcon name="nav-back" size={44} rotate={180} />
                  </button>
                )}
                {description ? (
                  <div className={styles.titleGroup}>
                    <Dialog.Title className={styles.title}>{title}</Dialog.Title>
                    <Dialog.Description className={styles.description}>
                      {description}
                    </Dialog.Description>
                  </div>
                ) : (
                  <Dialog.Title className={styles.title}>{title}</Dialog.Title>
                )}
                {onCloseButton && (
                  <button
                    type="button"
                    className={styles.close}
                    onClick={onCloseButton}
                    aria-label="닫기"
                  >
                    ✕
                  </button>
                )}
              </div>
            ) : (
              label && <Dialog.Title className={styles.srOnly}>{label}</Dialog.Title>
            )}
            {children && <div className={styles.body}>{children}</div>}
            {footer && <div className={styles.footer}>{footer}</div>}
          </Dialog.Content>
        </div>
      )}
    </Dialog.Root>
  );
}
