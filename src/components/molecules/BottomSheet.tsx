import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AssetIcon } from '../atoms/AssetIcon';
import styles from './BottomSheet.module.css';
import { Pressable } from '../atoms/Pressable';

/** 이보다 작게 바뀐 높이는 애니메이션 없이 따라간다(px) — 지도 카드가 스스로 늘어나는 매 프레임 */
const SHEET_RESIZE_MIN = 16;

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** 제목 아래 회색 한 줄 (Figma `2116:3843`) */
  description?: ReactNode;
  /** 그래버와 제목 사이 가운데 일러스트 — 마무리 확인처럼 감정을 실어 줄 시트에서만 (Figma `2705:5028`) */
  illustration?: string;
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
  /**
   * 본문이 틴트 박스·카드로 시작하는 시트에서, 제목·설명만 왼쪽으로 4px 밀어 박스 모서리와
   * 눈으로 맞춘다 (`--optical-text-inset`). 박스가 없는 시트에는 쓰지 않는다.
   */
  textInset?: boolean;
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
  illustration,
  label,
  children,
  footer,
  tall,
  onCloseButton,
  onBack,
  variant = 'default',
  textInset = false,
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  /* Radix 는 자기 Dialog.Trigger 로만 포커스를 돌려준다. 이 앱은 일반 버튼으로 시트를 열어서
     열리던 순간 포커스가 있던 요소를 직접 기억했다가 닫힐 때 돌려준다. */
  const returnFocusRef = useRef<HTMLElement | null>(null);

  /* 열린 채로 내용이 바뀌어 높이가 달라지면(탭 전환 · 단계 이동) 뚝 바뀌지 않고 늘었다 줄었다 한다.
     ResizeObserver 는 그리기 전에 불리므로, 바뀐 높이를 보자마자 이전 높이로 묶었다가 새 높이로 옮긴다.
     작게 조금씩 바뀌는 것(지도 카드가 스스로 늘어나는 중)은 이미 부드러워서 따라가기만 한다 */
  useEffect(() => {
    const el = sheetRef.current;
    if (!open || !el || tall || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let last = el.offsetHeight;
    let animating = false;
    const animate = (from: number, to: number) => {
      animating = true;
      el.style.transition = 'none';
      el.style.height = `${from}px`;
      void el.offsetHeight;
      el.style.transition = 'height var(--sheet-resize-duration) var(--sheet-resize-ease)';
      el.style.height = `${to}px`;
    };
    const onEnd = (e: TransitionEvent) => {
      if (e.target !== el || e.propertyName !== 'height') return;
      el.style.transition = '';
      el.style.height = '';
      const now = el.offsetHeight;
      /* 움직이는 동안 내용이 또 바뀌었으면 거기서 이어 간다 */
      if (Math.abs(now - last) > SHEET_RESIZE_MIN) animate(last, now);
      else animating = false;
      last = now;
    };
    const ro = new ResizeObserver(() => {
      if (animating) return;
      const now = el.offsetHeight;
      if (Math.abs(now - last) > SHEET_RESIZE_MIN) animate(last, now);
      last = now;
    });
    ro.observe(el);
    el.addEventListener('transitionend', onEnd);
    return () => {
      ro.disconnect();
      el.removeEventListener('transitionend', onEnd);
      el.style.transition = '';
      el.style.height = '';
    };
  }, [open, tall]);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      {/* 휴대폰 틀 안에 떠야 해서 Portal 로 body 에 옮기지 않고 제자리에 그린다 */}
      {/* 틀은 늘 그려 둔다 — Overlay·Content 는 Radix 가 닫히는 애니메이션이 끝난 뒤에 뗀다 */}
      <div className={styles.wrap}>
        <Dialog.Overlay className={styles.scrim} data-motion="scrim" />
        <Dialog.Content
          ref={sheetRef}
          data-motion="sheet"
          className={`${styles.sheet} ${tall ? styles.tall : ''} ${variant === 'info' ? styles.info : ''} ${illustration ? styles.illustrated : ''}`}
          /* 설명이 있으면 Radix 가 알아서 연결한다. 없을 때만 연결을 끊어 경고를 막는다 */
          {...(description ? {} : { 'aria-describedby': undefined })}
          /* 열리자마자 첫 입력칸에 포커스가 가면 모바일 키보드가 튀어나온다 — 시트 자체에 둔다 */
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            returnFocusRef.current = document.activeElement as HTMLElement | null;
            /* 시트는 화면 아래 밖에서 올라오기 시작한다 — 그냥 focus() 하면 브라우저가 그걸 보여 주려고
               화면을 통째로 밀어 올렸다가 되돌린다 (열 때 튕기는 느낌의 원인이었다) */
            sheetRef.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            /* 닫으면서 다른 화면으로 넘어간 경우엔 돌아갈 버튼이 이미 없다 */
            const el = returnFocusRef.current;
            if (el?.isConnected) el.focus({ preventScroll: true });
          }}
        >
          <span className={styles.grabber} />
          {/* 시트가 거의 다 올라온 뒤 살짝 커지며 나타난다 */}
          {illustration && (
            <span className={styles.illustration} data-motion="pop">
              <img src={illustration} alt="" />
            </span>
          )}
          {title ? (
            <div className={styles.header}>
              {onBack && (
                <Pressable
                  feedback="icon"
                  className={styles.back}
                  onClick={onBack}
                  aria-label="뒤로 가기"
                >
                  {/* NavBar 와 같은 에셋 — 원본이 오른쪽을 향해 있어 180도 돌려 쓴다 */}
                  <AssetIcon name="nav-back" size={44} rotate={180} />
                </Pressable>
              )}
              {description ? (
                <div className={[styles.titleGroup, textInset && styles.inset].filter(Boolean).join(' ')}>
                  <Dialog.Title className={styles.title}>{title}</Dialog.Title>
                  <Dialog.Description className={styles.description}>
                    {description}
                  </Dialog.Description>
                </div>
              ) : (
                <Dialog.Title className={styles.title}>{title}</Dialog.Title>
              )}
              {onCloseButton && (
                <Pressable
                  feedback="icon"
                  className={styles.close}
                  onClick={onCloseButton}
                  aria-label="닫기"
                >
                  ✕
                </Pressable>
              )}
            </div>
          ) : (
            label && <Dialog.Title className={styles.srOnly}>{label}</Dialog.Title>
          )}
          {children && <div className={styles.body}>{children}</div>}
          {footer && <div className={styles.footer}>{footer}</div>}
        </Dialog.Content>
      </div>
    </Dialog.Root>
  );
}
