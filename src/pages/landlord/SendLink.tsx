import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { ConfirmDialog } from '../../components/molecules/ConfirmDialog';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useToast } from '../../hooks/useToast';
import { activeTenant, tenantById, useAppStore } from '../../store/appStore';
import styles from './SendLink.module.css';

const STEPS = [
  {
    title: '임차인이 사진·기록을 확인해요',
    sub: '항목별로 동의 여부를 남겨요',
    illust: '/images/ui/step-confirm.png',
  },
  { title: '이의가 있으면 채팅으로 조율해나가요', illust: '/images/ui/step-chat.png' },
  { title: '퇴거날 퇴거 사진과 비교하여 비용을 따져봐요', illust: '/images/ui/step-compare.png' },
];

/**
 * Figma `971:3718` 01 확인 요청 보내기.
 * 보내고 나면 세입자 상세의 확인 상태가 "상태 작성 중" 으로 넘어간다 (`900:3115`).
 * 임차인이 확인을 마치면 입주 기록이 잠기므로(`recordLocked`) 보내기 전에 한 번 알린다.
 */
export default function SendLink() {
  const navigate = useNavigate();
  const { tenantId } = useParams();
  const toast = useToast((s) => s.show);
  const tenant = useAppStore((s) => tenantById(s, tenantId) ?? activeTenant(s));
  const setConfirmStage = useAppStore((s) => s.setConfirmStage);
  const { contract } = tenant;
  const [asking, setAsking] = useState(false);

  const send = () => {
    setAsking(false);
    setConfirmStage(tenant.id, 'sent');
    toast('확인 요청을 보냈습니다');
    navigate(-1);
  };

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="확인 요청 보내기" />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={() => setAsking(true)}>
            확인 요청 보내기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.body}>
        <h2 className={styles.lead}>
          <em>{contract.tenantName}</em>님에게
          <br />
          확인 요청을 보내요
        </h2>

        <div className={styles.card}>
          <p className={styles.cardTitle}>이렇게 진행돼요</p>
          <div className={styles.steps}>
            {STEPS.map((s, i) => (
              <div key={s.title} className={styles.step}>
                <span className={styles.indicator}>
                  <span className={styles.circle}>{i + 1}</span>
                  {i < STEPS.length - 1 && <span className={styles.line} />}
                </span>
                <span className={styles.content}>
                  <b>{s.title}</b>
                  {s.sub && <span>{s.sub}</span>}
                  <img className={styles.illust} src={s.illust} alt="" />
                </span>
              </div>
            ))}
          </div>
        </div>
            </div>

      <ConfirmDialog
        open={asking}
        onCancel={() => setAsking(false)}
        onConfirm={send}
        title="확인 요청을 보낼까요?"
        description={
          <>
            임차인이 확인을 마치면 입주 기록을
            <br />더 이상 수정할 수 없습니다.
          </>
        }
        confirmLabel="보내기"
      />
    </ScreenLayout>
  );
}
