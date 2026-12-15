import { useNavigate } from 'react-router-dom';
import { TabBar } from '../../components/molecules/BottomBar';
import { DashboardGroup, DashboardRow, Greeting, LogoBar, NoticeRow } from '../../components/organisms/Dashboard';
import { RecordRoomMap } from '../../components/organisms/RecordRoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { freshPhotoRefs, photoPins } from '../../data/derive';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, useAppStore } from '../../store/appStore';
import { formatWon } from '../../utils/format';
import styles from './Home.module.css';
import { unreadOf, useChat } from '../../features/chat/useChat';

/** Figma `2477:4709` 임차인 홈 (2026-10-09) — 인사 → 내 방 → 계약 → 확인이 필요한 항목. 임대인 홈과 같은 인사 줄 */
export default function TenantHome() {
  const navigate = useNavigate();
  const tenant = useAppStore((s) => activeTenant(s));
  const { contract, items } = tenant;
  /* 홈 도면 = 입주 사진 전체 (상태 기록 목록과 같은 번호) */
  const pins = photoPins(items);
  const fresh = freshPhotoRefs(tenant, 'tenant');
  const photoSrc = usePhotoSrc();
  /* 임대인 답변을 아직 안 봤으면 알림 줄에 빨간 점 — 대화를 열면 사라진다 */
  const chatUnread = useChat((s) => unreadOf(s, tenant.id, 'tenant') > 0);
  /* 임대인이 아직 답하기 전(UT 임차인 1·2번 과제)이면 알림 줄 자체를 숨긴다 */
  const replied = useAppStore((s) => s.landlordReplied);
  /* 답변 뒤 기록까지 다시 공유했으면(UT 임차인 3번 과제) 알림 문구도 그쪽으로 */
  const reshared = useAppStore((s) => s.moveInFlow && s.landlordReshared);
  /* 정산 공유/확인 상태 */
  const settleSent = useAppStore((s) => activeTenant(s).settleSent);
  const settleConfirmed = useAppStore((s) => activeTenant(s).settleConfirmed);

  return (
    <ScreenLayout
      gutter={false}
      background="quaternary"
      footer={<TabBar role="tenant" active="home" />}
    >
      {/* 임대인 홈과 같은 로고 줄 · 인사 (Figma `2477:4712` 로고 · 30 · 인사 — 임대인 홈처럼 16 으로 좁힘) */}
      <LogoBar />
      <div style={{ height: 16 }} />
      <Greeting
        compact
        title={
          <>
            <strong>안녕하세요,</strong>
            <br />
            {tenant.name} 임차인님
          </>
        }
      />

      {/* 소제목 없이 도면 → 계약 카드, 사이 10 (Figma `2477:4710` 묶음 간격) */}
      <div>
        {/* 상태 기록(기록 탭)과 같은 지도 — 방을 누르거나 방 버튼을 고르면 그 방 사진 자리가 번호 핀이 되고,
            핀 → 썸네일 → 사진 자세히보기. UT(2026-10-10)에서 사진 위치를 찾던 임차인 10명 중 8명이 여기를 눌렀다 */}
        <RecordRoomMap
          items={items}
          pins={pins}
          photoSrc={photoSrc}
          fresh={fresh}
          onOpen={(pin) => navigate(`/tenant/photos/${encodeURIComponent(pin.ref)}?item=${pin.itemId}`)}
        />
      </div>

      {/* 소제목 없이 카드만 — 방·주소·임대인이 카드 안에 있어 제목이 없어도 뭔지 읽힌다 */}
      <div className={styles.contract}>
        {/* 계약 정보는 보기만 — 누를 수 없는 카드 (상태 기록은 아래 탭 '기록'으로 간다) */}
        <div className={styles.contractCard}>
          <span className={styles.contractHead}>
            <b>{contract.unit}</b>
            <span>{contract.address}</span>
          </span>

          <span className={styles.rows}>
            <span className={styles.row}>
              <span>임대인</span>
              <span>{contract.landlordName}</span>
            </span>
            <span className={styles.row}>
              <span>계약 기간</span>
              <span>
                {contract.startDate} – {contract.endDate}
              </span>
            </span>
            <span className={styles.row}>
              <span>월세</span>
              <span>{formatWon(contract.monthlyRent)}</span>
            </span>
            <span className={styles.row}>
              <span>정기납부일</span>
              <span>{contract.payDay}</span>
            </span>
          </span>
        </div>
      </div>

      {/* 확인이 필요한 항목 — 임대인이 한 일. 누르면 그 내용으로 바로 간다 */}
      {(replied || settleSent) && (
        <DashboardGroup title="확인이 필요한 항목">
          {replied && (
            <DashboardRow>
              {/* 임대인 홈의 이의 알림(Figma `2231:3647`)과 같은 모양 — 틴트 박스 없이 짙은 말풍선만 */}
              <NoticeRow icon="notice-chat" unread={chatUnread} onClick={() => navigate('/tenant/chat/thread')}>
                {reshared ? '임대인이 답변하고 입주 기록을 다시 공유했어요' : '임대인이 이의 신청에 답변을 남겼어요'}
              </NoticeRow>
            </DashboardRow>
          )}
          {settleSent && (
            <DashboardRow>
              <NoticeRow icon="notice-agree" unread={!settleConfirmed} onClick={() => navigate('/tenant/settle')}>
                {settleConfirmed
                  ? `퇴거 정산 내역을 확인했어요 (${settleConfirmed})`
                  : '퇴거 정산 내역이 도착했어요'}
              </NoticeRow>
            </DashboardRow>
          )}
        </DashboardGroup>
      )}

      <div style={{ height: 24 }} />
    </ScreenLayout>
  );
}
