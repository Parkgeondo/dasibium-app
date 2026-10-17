import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Button } from '../atoms/Button';
import { Pressable } from '../atoms/Pressable';
import styles from './ConfirmDialog.module.css';

interface ConfirmDialogProps {
  open: boolean;
  /** 취소·바깥 누르기·Esc 모두 여기로 */
  onCancel: () => void;
  onConfirm: () => void;
  title: ReactNode;
  /** 되돌릴 수 없는 결과를 한두 줄로 */
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** 버튼 아래 글자 링크 — 잘못 들어온 사람이 갈 곳(예: 「입주 기록 보기」). 취소와 달리 Esc·바깥 누르기로는 안 불린다 */
  extra?: { label: string; onClick: () => void };
}

/**
 * 되돌릴 수 없는 동작 바로 앞에서 한 번 더 묻는 가운데 팝업 (Figma `Dialog`).
 * 바텀시트가 "무엇을 고를지"를 받는다면, 이건 "정말 할지"만 받는다 — 입력칸을 넣지 않는다.
 * 버튼은 lg(48) 두 개를 나란히: 왼쪽 취소(lineGray) · 오른쪽 실행(brand).
 * 동작(포커스 가두기·Esc·스크린리더)은 바텀시트와 같은 Radix Dialog 가 맡는다.
 */
export function ConfirmDialog({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  confirmLabel = '확인',
  cancelLabel = '취소',
  extra,
}: ConfirmDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onCancel()}>
      {/* 바텀시트처럼 휴대폰 틀 안에 제자리로 그린다 */}
      <div className={styles.wrap}>
        <Dialog.Overlay className={styles.scrim} data-motion="scrim" />
        <Dialog.Content
          role="alertdialog"
          className={styles.dialog}
          data-motion="dialog"
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className={styles.text}>
            <Dialog.Title className={styles.title}>{title}</Dialog.Title>
            {description && (
              <Dialog.Description className={styles.description}>{description}</Dialog.Description>
            )}
          </div>
          <div className={styles.actions}>
            <Button design="lineGray" size="lg" onClick={onCancel}>
              {cancelLabel}
            </Button>
            {/* 열리면 Radix 가 첫 버튼(취소)에 포커스를 둔다 — Enter 를 연타해도 실행되지 않게 */}
            <Button size="lg" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
          {extra && (
            <Pressable feedback="dim" className={styles.extra} onClick={extra.onClick}>
              {extra.label}
            </Pressable>
          )}
        </Dialog.Content>
      </div>
    </Dialog.Root>
  );
}
