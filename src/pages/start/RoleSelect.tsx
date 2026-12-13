import { useNavigate, useOutletContext } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Pressable } from '../../components/atoms/Pressable';
import { CtaBar } from '../../components/molecules/BottomBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useToast } from '../../hooks/useToast';
import type { Role } from '../../types/domain';
import type { StartContext } from './StartShell';
import styles from './RoleSelect.module.css';

const ROLES: { role: Role; label: string; title: string; desc: string; image: string }[] = [
  {
    role: 'landlord',
    label: '임대인',
    title: '집을 빌려주고 있어요',
    desc: '입주 때 방 상태를 기록하고\n퇴거 때 비교해 정산해요',
    image: '/images/onboarding/role-landlord.svg',
  },
  {
    role: 'tenant',
    label: '임차인',
    title: '집을 빌려 살고 있어요',
    desc: '임대인이 남긴 기록을 확인하고\n이의가 있으면 알려요',
    image: '/images/onboarding/role-tenant.svg',
  },
];

/** 앱 저장 키 — store/appStore.ts 의 persist name */
const STORE_KEY = 'manyfast-app';

/**
 * 시작 화면 — 임대인·임차인 중 하나를 고르면 그 역할의 온보딩으로 간다.
 * 고른 카드의 색으로 화면 전체(CTA 포함)가 바뀐다.
 */
export default function RoleSelect() {
  const navigate = useNavigate();
  const { picked, setPicked } = useOutletContext<StartContext>();
  const toastError = useToast((s) => s.error);

  /* 버튼은 막지 않는다 — 고르지 않고 누르면 무엇을 해야 하는지 알려 준다 */
  const next = () => {
    if (!picked) return toastError('임대인·임차인 중 하나를 골라 주세요');
    navigate(`/start/${picked}`);
  };

  /* 둘러보며 추가한 세입자·건물, 임차인 인증까지 지우고 처음 모습으로 */
  const reset = () => {
    try {
      localStorage.removeItem(STORE_KEY);
      sessionStorage.clear();
    } catch {
      /* 저장소를 못 쓰는 브라우저 — 새로고침만 해도 처음 상태다 */
    }
    location.reload();
  };

  return (
    <ScreenLayout
      footer={
        <CtaBar>
          <Button fullWidth onClick={next}>
            다음으로
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.head}>
        <h1 className={styles.title}>어떤 분이신가요?</h1>
        <p className={styles.sub}>고른 역할에 맞춰 앱을 보여 드릴게요</p>
      </div>

      <div className={styles.cards} role="radiogroup" aria-label="역할">
        {ROLES.map((r) => {
          const on = picked === r.role;
          return (
            <Pressable
              key={r.role}
              feedback="card"
              role="radio"
              aria-checked={on}
              data-role={r.role}
              className={`${styles.card} ${on ? styles.on : ''}`}
              onClick={() => setPicked(r.role)}
            >
              <span className={styles.text}>
                <span className={styles.label}>{r.label}</span>
                <strong className={styles.cardTitle}>{r.title}</strong>
                <span className={styles.desc}>{r.desc}</span>
              </span>
              <span className={styles.thumb}>
                <img src={r.image} alt="" />
              </span>
            </Pressable>
          );
        })}
      </div>

      <p className={styles.resetRow}>
        <Pressable feedback="dim" className={styles.reset} onClick={reset}>
          처음 상태로 되돌리기
        </Pressable>
      </p>
    </ScreenLayout>
  );
}
