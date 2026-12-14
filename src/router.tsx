import { createBrowserRouter, Navigate } from 'react-router-dom';
import { RoleShell } from './App';

/* 임대인 */
import LandlordHome from './pages/landlord/Home';
import BuildingList from './pages/landlord/BuildingList';
import BuildingAdd from './pages/landlord/BuildingAdd';
import TenantList from './pages/landlord/TenantList';
import TenantAddName from './pages/landlord/TenantAddName';
import TenantAddContract from './pages/landlord/TenantAddContract';
import RoomChoice from './pages/landlord/RoomChoice';
import RoomDrawPage from './pages/landlord/RoomDrawPage';
import RoomAssemble from './pages/landlord/RoomAssemble';
import RoomAssembleEdit from './pages/landlord/RoomAssembleEdit';
import TenantDetail from './pages/landlord/TenantDetail';
import SendLink from './pages/landlord/SendLink';
import RecordList from './pages/landlord/RecordList';
import RecordItemDetail from './pages/landlord/RecordItemDetail';
import { RecordEditGuard } from './pages/landlord/RecordEditGuard';
import CategoryPick from './pages/landlord/CategoryPick';
import CameraPage from './pages/landlord/CameraPage';
import PhotoMark from './pages/landlord/PhotoMark';
import PhotoMemo from './pages/landlord/PhotoMemo';
import PositionPick from './pages/landlord/PositionPick';
import PhotoLibrary from './pages/landlord/PhotoLibrary';
import PhotoDetail from './pages/landlord/PhotoDetail';
import ExitList from './pages/landlord/ExitList';
import ExitItem from './pages/landlord/ExitItem';
import Settle from './pages/landlord/Settle';
import ChatList from './pages/landlord/ChatList';
import DisputeDetail from './pages/landlord/DisputeDetail';
import LandlordChat from './pages/landlord/Chat';
import LandlordMore from './pages/landlord/More';
import MotionGuide from './pages/landlord/MotionGuide';

/* 임차인 */
import TenantCode from './pages/tenant/Code';
import TenantHome from './pages/tenant/Home';
import TenantItems from './pages/tenant/Items';
import TenantItemDetail from './pages/tenant/ItemDetail';
import TenantItemAdd from './pages/tenant/ItemAdd';
import TenantPhotoLibrary from './pages/tenant/PhotoLibrary';
import TenantPhotoDetail from './pages/tenant/PhotoDetail';
import TenantObjection from './pages/tenant/Objection';
import TenantChat from './pages/tenant/Chat';
import TenantSign from './pages/tenant/Sign';
import TenantMore from './pages/tenant/More';

/* 시작 화면 — 역할 고르기 → 역할별 온보딩 */
import { StartShell } from './pages/start/StartShell';
import RoleSelect from './pages/start/RoleSelect';
import Onboarding from './pages/start/Onboarding';

/* 역할별 단독 빌드(VITE_APP_ROLE=landlord|tenant) 지원 — 미지정 시 기존 통합 모드 */
const APP_ROLE = import.meta.env.VITE_APP_ROLE as 'landlord' | 'tenant' | undefined;
const HOME =
  APP_ROLE === 'landlord'
    ? '/landlord'
    : APP_ROLE === 'tenant'
      ? '/tenant/code'
      : import.meta.env.VITE_PORTFOLIO
        ? '/start'
        : '/landlord';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to={HOME} replace /> },

  ...(!APP_ROLE
    ? [
        {
          path: '/start',
          element: <StartShell />,
          children: [
            { index: true, element: <RoleSelect /> },
            { path: ':role', element: <Onboarding /> },
          ],
        },
      ]
    : []),

  ...(APP_ROLE !== 'tenant'
    ? [
        {
          path: '/landlord',
          element: <RoleShell role="landlord" />,
          children: [
      { index: true, element: <LandlordHome /> },

      { path: 'buildings', element: <BuildingList /> },
      { path: 'buildings/new', element: <BuildingAdd /> },
      { path: 'buildings/:buildingId', element: <TenantList /> },
      { path: 'buildings/:buildingId/tenants/new', element: <TenantAddName /> },
      { path: 'buildings/:buildingId/tenants/new/contract', element: <TenantAddContract /> },
      { path: 'buildings/:buildingId/tenants/new/room', element: <RoomChoice /> },
      { path: 'buildings/:buildingId/tenants/new/room/draw', element: <RoomDrawPage /> },
      { path: 'buildings/:buildingId/tenants/new/room/assemble', element: <RoomAssemble /> },
      { path: 'buildings/:buildingId/tenants/new/room/assemble/edit', element: <RoomAssembleEdit /> },
      { path: 'buildings/:buildingId/tenants/new/room/saved/edit', element: <RoomAssembleEdit /> },
      { path: 'buildings/:buildingId/tenants/new/room/photo/edit', element: <RoomAssembleEdit /> },

      { path: 'tenants/:tenantId', element: <TenantDetail /> },
      { path: 'tenants/:tenantId/send-link', element: <SendLink /> },

      { path: 'records', element: <RecordList /> },
      { path: 'records/new', element: <RecordEditGuard><CategoryPick /></RecordEditGuard> },
      { path: 'records/:itemId', element: <RecordItemDetail /> },
      { path: 'records/:itemId/camera', element: <RecordEditGuard><CameraPage /></RecordEditGuard> },
      { path: 'records/:itemId/mark', element: <RecordEditGuard><PhotoMark /></RecordEditGuard> },
      { path: 'records/:itemId/memo', element: <RecordEditGuard><PhotoMemo /></RecordEditGuard> },
      { path: 'records/:itemId/category', element: <RecordEditGuard><CategoryPick /></RecordEditGuard> },
      { path: 'records/:itemId/position', element: <RecordEditGuard><PositionPick /></RecordEditGuard> },

      { path: 'photos', element: <PhotoLibrary /> },
      { path: 'photos/:photoKey', element: <PhotoDetail /> },

      { path: 'exit', element: <ExitList /> },
      { path: 'exit/:itemId', element: <ExitItem /> },
      { path: 'exit/:itemId/camera', element: <CameraPage /> },
      { path: 'exit/:itemId/mark', element: <PhotoMark /> },
      { path: 'settle', element: <Settle /> },

      { path: 'chats', element: <ChatList /> },
      { path: 'chats/:chatId', element: <DisputeDetail /> },
      { path: 'chats/:chatId/thread', element: <LandlordChat /> },

      { path: 'more', element: <LandlordMore /> },
      { path: 'dev/motion', element: <MotionGuide /> },
    ],
  },
      ]
    : []),

  ...(APP_ROLE !== 'landlord'
    ? [
        {
          path: '/tenant',
          element: <RoleShell role="tenant" />,
          children: [
      { index: true, element: <Navigate to="/tenant/code" replace /> },
      { path: 'code', element: <TenantCode /> },
      { path: 'home', element: <TenantHome /> },
      { path: 'items', element: <TenantItems /> },
      { path: 'items/new', element: <TenantItemAdd /> },
      { path: 'items/:itemId', element: <TenantItemDetail /> },
      { path: 'items/:itemId/camera', element: <CameraPage /> },
      { path: 'items/:itemId/mark', element: <PhotoMark /> },
      { path: 'photos', element: <TenantPhotoLibrary /> },
      { path: 'photos/:photoKey', element: <TenantPhotoDetail /> },
      { path: 'objection', element: <TenantObjection /> },
      { path: 'chat', element: <DisputeDetail role="tenant" /> },
      { path: 'chat/thread', element: <TenantChat /> },
      { path: 'sign', element: <TenantSign /> },
      { path: 'settle', element: <Settle role="tenant" /> },
      { path: 'more', element: <TenantMore /> },
    ],
  },
      ]
    : []),

  /* 모션 에디터 — 개발 서버에만 있다 (3D 카메라 움직임을 키프레임으로 고치는 도구) */
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/motion-editor',
          hydrateFallbackElement: <></>,
          lazy: async () => ({ Component: (await import('./pages/dev/MotionEditor')).default }),
        },
      ]
    : []),

  { path: '*', element: <Navigate to={HOME} replace /> },
]);
