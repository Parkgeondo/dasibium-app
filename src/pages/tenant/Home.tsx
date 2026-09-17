import { useNavigate } from 'react-router-dom';
import { TabBar } from '../../components/molecules/BottomBar';
import { NoticeRow } from '../../components/organisms/Dashboard';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { activeTenant, useAppStore } from '../../store/appStore';
import { formatWon } from '../../utils/format';
import styles from './Home.module.css';

/** Figma `1610:3779` 임차인 02 홈 */
export default function TenantHome() {
  const navigate = useNavigate();
  const contract = useAppStore((s) => activeTenant(s).contract);
  const pins = useAppStore((s) => activeTenant(s).pins);

  return (
    <ScreenLayout
      gutter={false}
      background="quaternary"
      footer={<TabBar role="tenant" active="home" />}
    >
      <div className={styles.screen}>
        <RoomMap
          pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y }))}
          expandable
        />

        <button
          type="button"
          className={styles.contractCard}
          onClick={() => navigate('/tenant/items')}
        >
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
        </button>

        <div className={styles.banner}>
          <NoticeRow
            icon="notice-chat-tenant"
            tinted
            sub="대화 열기"
            onClick={() => navigate('/tenant/chat')}
          >
            임대인이 이의 신청에 답변을 남겼어요
          </NoticeRow>
        </div>
      </div>
    </ScreenLayout>
  );
}
