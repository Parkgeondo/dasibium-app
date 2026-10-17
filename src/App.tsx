import { useLayoutEffect, useRef } from 'react';
import { Outlet } from 'react-router-dom';
import { Toast } from './components/atoms/Primitives';
import { useCaptureShortcut } from './hooks/useCaptureShortcut';
import { useToast } from './hooks/useToast';
import { useChat } from './features/chat/useChat';
import { useAppStore } from './store/appStore';
import type { Role } from './types/domain';

/**
 * 기기 프레임 + 색상 모드.
 * data-role 이 바뀌면 tokens.css 의 브랜드 변수만 통째로 갈린다
 * (임대인 오렌지 / 임차인 Prelude 파랑) — Figma 의 Color Modes 와 같은 구조.
 */
export function RoleShell({ role }: { role: Role }) {
  const message = useToast((s) => s.message);
  const tone = useToast((s) => s.tone);
  const device = useRef<HTMLDivElement>(null);
  useCaptureShortcut(device);
  /* 임차인 화면은 늘 t1(최노은)의 입주 확인 단계로 — 처음 바꿀 땐 대화도 그 단계로 다시 깐다.
     그리기 전에 바꿔서 퇴거 데이터(이의 3건)가 한 번 비치지 않게 */
  useLayoutEffect(() => {
    if (role === 'tenant' && useAppStore.getState().enterTenantView()) useChat.getState().reset();
  }, [role]);
  /* UT 결과의 화면 재생 — 주소만으로 다시 띄운 화면을 참가자가 보던 세입자로 (?ut-tenant=t4) */
  useLayoutEffect(() => {
    const id = new URLSearchParams(location.search).get('ut-tenant');
    if (id && role === 'landlord') useAppStore.getState().selectTenant(id);
  }, [role]);

  return (
    <div className="device" data-role={role} ref={device}>
      <Outlet />
      {message && <Toast tone={tone}>{message}</Toast>}
    </div>
  );
}
