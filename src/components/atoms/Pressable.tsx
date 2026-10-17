import type { ButtonHTMLAttributes, Ref } from 'react';

/**
 * 눌렀을 때의 반응 종류 — 값은 styles/motion.css 의 Press 토큰.
 * button = 0.97 로 줄어듦 (Button · FAB)
 * card   = 0.98 (카드 · 사진 칸처럼 큰 면)
 * chip   = 0.95 (칩 · 탭 · 세그먼트)
 * icon   = 0.88 (뒤로가기 · 닫기 · 셔터)
 * dim    = 크기 대신 흐려짐 (글자 링크 · 목록 줄 · 펼침 제목)
 * none   = 반응 없음 (스크림처럼 보이지 않는 버튼)
 */
export type PressFeedback = 'button' | 'card' | 'chip' | 'icon' | 'dim' | 'none';

export interface PressableProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  feedback?: PressFeedback;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * 누를 수 있는 모든 것의 바탕.
 * 모양은 쓰는 쪽의 className 이, 누름 반응은 여기(data-press)와 motion.css 가 맡는다.
 * 새 버튼·카드를 만들 때 `<button>` 대신 이걸 쓰면 앱의 다른 곳과 같은 손맛이 난다.
 */
export function Pressable({ feedback = 'button', type = 'button', ...rest }: PressableProps) {
  return <button type={type} data-press={feedback === 'none' ? undefined : feedback} {...rest} />;
}
