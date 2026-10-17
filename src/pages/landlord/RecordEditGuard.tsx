import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { recordLocked } from '../../data/derive';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';

/**
 * 입주 기록을 고치는 화면(항목 추가·촬영·강조·메모·분류·위치) 앞의 문지기.
 * 임차인이 확인을 마친 세입자면 화면에 들어오지 않고 기록 목록으로 돌아간다 —
 * 버튼은 이미 숨겼지만 홈의 "항목 추가"·뒤로 가기·주소 직접 입력으로도 들어올 수 있어서.
 */
export function RecordEditGuard({ children }: { children: ReactNode }) {
  const locked = useAppStore((s) => recordLocked(activeTenant(s)));
  const toast = useToast((s) => s.show);

  useEffect(() => {
    if (locked) toast('임차인이 확인을 마쳐 수정할 수 없어요');
  }, [locked, toast]);

  return locked ? <Navigate to="/landlord/records" replace /> : <>{children}</>;
}
