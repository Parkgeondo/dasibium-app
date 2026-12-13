import { useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Toast } from '../../components/atoms/Primitives';
import { useCaptureShortcut } from '../../hooks/useCaptureShortcut';
import { useToast } from '../../hooks/useToast';
import type { Role } from '../../types/domain';

export interface StartContext {
  picked: Role | null;
  setPicked: (role: Role) => void;
}

/**
 * 시작 화면(역할 고르기 → 온보딩)의 기기 프레임.
 * RoleShell 과 달리 앱 데이터를 건드리지 않고 색만 바꾼다 —
 * 고르는 중엔 고른 역할 색, 온보딩에선 주소의 역할 색(임대인 오렌지 / 임차인 파랑).
 */
export function StartShell() {
  const { pathname } = useLocation();
  const [picked, setPicked] = useState<Role | null>(null);
  const message = useToast((s) => s.message);
  const tone = useToast((s) => s.tone);
  const device = useRef<HTMLDivElement>(null);
  useCaptureShortcut(device);

  const role: Role = pathname.startsWith('/start/tenant')
    ? 'tenant'
    : pathname.startsWith('/start/landlord')
      ? 'landlord'
      : (picked ?? 'landlord');

  return (
    <div className="device" data-role={role} ref={device}>
      <Outlet context={{ picked, setPicked } satisfies StartContext} />
      {message && <Toast tone={tone}>{message}</Toast>}
    </div>
  );
}
