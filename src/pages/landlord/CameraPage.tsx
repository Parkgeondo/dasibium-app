import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { NavBar } from '../../components/molecules/NavBar';
import { CameraView } from '../../components/organisms/CameraView';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { exitShotKey, objectionShotKey } from '../../data/photoKeys';
import { useAppStore } from '../../store/appStore';

/**
 * 촬영 화면. 임대인·임차인이 같이 쓴다.
 * ?next=room 이면 방 구조(도면 사진 활용) 경로로, ?next=exit 이면 퇴거 파손 판정,
 * ?next=objection 이면 임차인 이의 등록으로, 기본은 강조 표시 단계로 넘어간다.
 */
export default function CameraPage() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const addPhoto = useAppStore((s) => s.addPhoto);
  const startDraft = useAppStore((s) => s.startDraft);
  const lastShot = useAppStore((s) => s.capturedPhotos.draft);

  const next = search.get('next');

  return (
    <ScreenLayout background="dark" scroll={false} header={<NavBar onPhoto />}>
      <CameraView
        lastShot={lastShot}
        onCapture={(dataUrl) => {
          addPhoto('draft', dataUrl);
          if (next === 'room') {
            navigate('/landlord/buildings/b1/tenants/new/room/draw?from=photo');
          } else if (next === 'exit') {
            /* 퇴실 사진은 항목에 붙이지 않고 핀 하나로 들어간다 — 판정 시트에서 마무리.
               그 전에 입주 기록과 똑같이 동그라미로 강조할 곳을 찍는다. */
            addPhoto(exitShotKey(itemId), dataUrl);
            startDraft(dataUrl);
            navigate(`/landlord/exit/${itemId}/mark?next=exit`, { replace: true });
          } else if (next === 'objection') {
            /* 임차인 이의도 같은 흐름 — 강조 표시를 거쳐 이의 시트로 */
            addPhoto(objectionShotKey(itemId), dataUrl);
            startDraft(dataUrl);
            navigate(`/tenant/items/${itemId}/mark?next=objection`, { replace: true });
          } else {
            startDraft(dataUrl);
            /* 촬영→강조→카테고리→위치는 히스토리 한 칸으로 접는다 — 끝나고 뒤로 가면 기록 목록 */
            navigate(`/landlord/records/${itemId}/mark`, { replace: true });
          }
        }}
      />
    </ScreenLayout>
  );
}
