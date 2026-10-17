import type { HTMLAttributes } from 'react';
import { useNavigationType } from 'react-router-dom';

/**
 * 목록을 감싸면 자식들이 위에서부터 차례로 떠오른다 (motion.css 의 List 토큰).
 * 뒤로 돌아와 다시 보는 목록은 이미 본 것이라 움직이지 않는다.
 * 모양(gap · padding)은 쓰는 쪽 className 으로 준다.
 */
export function Stagger({ children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const returning = useNavigationType() === 'POP';
  return (
    <div data-stagger={returning ? undefined : ''} {...rest}>
      {children}
    </div>
  );
}
