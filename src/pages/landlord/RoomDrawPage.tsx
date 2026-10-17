import { useCallback } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import RoomFromPhoto from './RoomFromPhoto';

/**
 * 도면 사진 경로의 분석 단계 — 사진을 분석한 뒤 찾은 구조를 평면 편집(조립 화면)으로 넘긴다.
 * 손으로 그리던 "직접 그리기"는 그리기 어렵고 방 구분이 안 돼서 "집 구조 조립하기"(RoomAssemble)로 바뀌었다.
 * 예전 주소로 들어오면 조립 화면으로 보낸다.
 */
export default function RoomDrawPage() {
  const { buildingId = 'b1' } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const base = `/landlord/buildings/${buildingId}/tenants/new/room`;
  /* 분석이 끝나면 찾은 구조를 평면으로 — 히스토리는 바꿔 끼워 뒤로 가면 촬영으로 */
  const toPlan = useCallback(() => navigate(`${base}/photo/edit`, { replace: true }), [navigate, base]);

  if (search.get('from') !== 'photo') {
    return <Navigate to={`${base}/assemble`} replace />;
  }
  return <RoomFromPhoto onAnalyzed={toPlan} onRetake={() => navigate(-1)} />;
}
