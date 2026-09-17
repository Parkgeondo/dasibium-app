import { Outlet } from 'react-router-dom';
import { Toast } from './components/atoms/Primitives';
import { useToast } from './hooks/useToast';
import type { Role } from './types/domain';

/**
 * 기기 프레임 + 색상 모드.
 * data-role 이 바뀌면 tokens.css 의 브랜드 변수만 통째로 갈린다
 * (임대인 오렌지 / 임차인 Prelude 파랑) — Figma 의 Color Modes 와 같은 구조.
 */
export function RoleShell({ role }: { role: Role }) {
  const message = useToast((s) => s.message);

  return (
    <div className="device" data-role={role}>
      <Outlet />
      {message && <Toast>{message}</Toast>}
    </div>
  );
}
