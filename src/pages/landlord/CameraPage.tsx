import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { NavBar } from '../../components/molecules/NavBar';
import { CameraView } from '../../components/organisms/CameraView';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { imageOf } from '../../data/assets';
import { cameraShots, exitCameraShots } from '../../data/mock';
import { exitShotKey, flowOf, newRequestShotKey, objectionShotKey } from '../../data/photoKeys';
import { useAppStore } from '../../store/appStore';

/**
 * 촬영 화면. 임대인·임차인이 같이 쓴다.
 * ?next=room 이면 방 구조(도면 사진 활용) 경로로, ?next=exit 이면 퇴거 파손 판정,
 * ?next=objection 이면 임차인 이의 등록으로, ?next=request 면 임차인 항목 추가 요청으로,
 * 기본은 강조 표시 단계로 넘어간다.
 */
export default function CameraPage() {
  const { itemId = 'wall' } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const addPhoto = useAppStore((s) => s.addPhoto);
  const startDraft = useAppStore((s) => s.startDraft);
  const lastShot = useAppStore((s) => s.capturedPhotos.draft);

  const { pathname } = useLocation();
  /* ?next 가 없으면(UT 결과의 화면 재생처럼 주소만으로 다시 연 경우) 경로로 짐작한다 — 퇴거면 깨진 전등 사진이 떠야 한다 */
  const next = search.get('next') ?? flowOf(pathname);
  /* 그 항목에 어울리는 사진을 렌즈에 띄운다 — 퇴거면 상한 뒤 사진, 아니면 평소 사진.
     정해 둔 게 없으면 기본 목업(창틀)이라 창문·창틀 항목은 예전 그대로다 */
  const shotKey =
    next === 'room'
      ? 'floorPlanShot'
      : ((next === 'exit' ? exitCameraShots[itemId] : undefined) ?? cameraShots[itemId]);
  const mockShot = shotKey ? imageOf[shotKey] : undefined;
  /* 퇴거 파손·임차인 이의는 항목 화면을 이 카메라로 바꿔 들어온다(replace) — 취소하면 그 항목으로 되돌려 놓는다 */
  const backToItem =
    next === 'exit'
      ? () => navigate(`/landlord/exit/${itemId}`, { replace: true })
      : next === 'objection'
        ? () => navigate(`/tenant/items/${itemId}`, { replace: true })
        : undefined;

  return (
    <ScreenLayout background="dark" scroll={false} header={<NavBar onPhoto onBack={backToItem} />}>
      <CameraView
        lastShot={lastShot}
        src={mockShot}
        onCapture={(dataUrl) => {
          addPhoto('draft', dataUrl);
          if (next === 'room') {
            navigate('/landlord/buildings/b1/tenants/new/room/draw?from=photo');
          } else if (next === 'exit') {
            /* 퇴실 사진은 항목에 붙이지 않고 핀 하나로 들어간다 — 판정 시트에서 마무리.
               그 전에 입주 기록과 똑같이 동그라미로 강조할 곳을 찍는다. */
            addPhoto(exitShotKey(itemId), dataUrl);
            startDraft(dataUrl);
            /* 사진 자세히 보기의 「이 자리 파손 남기기」로 왔으면 그 자리(spot)를 판정 시트까지 넘긴다 */
            const spot = search.get('spot');
            navigate(`/landlord/exit/${itemId}/mark?next=exit${spot ? `&spot=${spot}` : ''}`, { replace: true });
          } else if (next === 'request') {
            /* 임차인이 "이 항목도 넣어 달라"며 보낼 사진 — 임대인 촬영과 같은 강조 표시 단계를 거친다 */
            const key = newRequestShotKey();
            addPhoto(key, dataUrl);
            startDraft(dataUrl);
            navigate(`/tenant/items/new/mark?next=request&key=${encodeURIComponent(key)}`, {
              replace: true,
            });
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
