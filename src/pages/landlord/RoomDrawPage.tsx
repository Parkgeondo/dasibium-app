import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { RoomDrawer } from '../../features/room-draw/RoomDrawer';
import { buildTenant } from '../../features/tenant-add/buildTenant';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import type { DrawnRoom } from '../../types/domain';
import RoomFromPhoto from './RoomFromPhoto';

/**
 * 세입자 추가 마지막 단계.
 * 직접 그리기면 5단계 그리기 화면, 도면 사진 경로면 촬영한 사진으로 확인만 받는다.
 */
export default function RoomDrawPage() {
  const { buildingId = 'b1' } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const addTenant = useAppStore((s) => s.addTenant);
  const draft = useTenantDraft((s) => s.draft);
  const resetDraft = useTenantDraft((s) => s.reset);

  const finish = (room: DrawnRoom | null) => {
    addTenant(buildTenant(draft, room, buildingId));
    toast('세입자가 등록되었습니다');
    resetDraft();
    navigate(`/landlord/buildings/${buildingId}`, { replace: true });
  };

  if (search.get('from') === 'photo') {
    return <RoomFromPhoto onDone={() => finish(null)} />;
  }

  return (
    <RoomDrawer
      onDone={finish}
      onCancel={() => navigate(-1)}
    />
  );
}
