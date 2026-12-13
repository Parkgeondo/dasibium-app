import { useEffect, useRef } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useAppStore } from '../../store/appStore';
import type { Role } from '../../types/domain';
import styles from './Onboarding.module.css';

interface Slide {
  title: string;
  image: string;
  /** 그림 바깥으로 비는 곳을 그림 배경과 같은 색으로 메운다 (r1 은 위아래로 흰색 → 연회색 그라데이션) */
  wash?: boolean;
}

/** Figma 온보딩 l1–l4 (임대인) · r1–r4 (임차인). 그림은 각 프레임의 `Frame 41` 을 그대로 내보낸 것 */
const SLIDES: Record<Role, Slide[]> = {
  landlord: [
    { title: '퇴거 때마다\n반복되는 실랑이...', image: '/images/onboarding/l1.svg' },
    { title: '방의 상태와 파손 기준을\n입주할 때 미리 합의해 두세요', image: '/images/onboarding/l2.svg' },
    {
      title: '임대가 끝나면 입주 때 기준에 따라\n정당한 청구 근거를 확보해요',
      image: '/images/onboarding/l3.svg',
    },
    { title: '근거를 기반으로 애매한 기준에서\n오는 분쟁을 줄일 수 있어요', image: '/images/onboarding/l4.svg' },
  ],
  tenant: [
    {
      title: '세입자 4명 중 1명은\n억울한 수리비 청구를 막지 못했어요',
      image: '/images/onboarding/r1.svg',
      wash: true,
    },
    {
      title: '함께 확인하는 사진 기록으로\n잘못된 수리비 청구로부터 보호받으세요',
      image: '/images/onboarding/r2.svg',
    },
    {
      title: '임대인이 기록한 내용을 확인하고\n이의가 있거나 빠진 곳은 알려주세요',
      image: '/images/onboarding/r3.svg',
    },
    {
      title: '임대가 끝나면 전과 후 사진을 비교하고\n부당한 청구를 걸러내요',
      image: '/images/onboarding/r4.svg',
    },
  ],
};

const SWIPE = 50;

/**
 * 역할별 온보딩 4장. 몇 번째 장인지는 주소(`?step=`)에 둔다 —
 * 폰의 뒤로 가기가 앞 장으로 돌아가게.
 */
export default function Onboarding() {
  const { role } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const setAuthorized = useAppStore((s) => s.setTenantAuthorized);
  const downX = useRef<number | null>(null);

  const slides = role === 'landlord' || role === 'tenant' ? SLIDES[role] : null;

  /* 다음 장 그림을 미리 받아 둔다 — 넘길 때 빈 칸이 비치지 않게 */
  useEffect(() => {
    slides?.forEach((s) => {
      new Image().src = s.image;
    });
  }, [slides]);

  if (!slides) return <Navigate to="/start" replace />;

  const step = Math.min(Math.max(Number(params.get('step')) || 0, 0), slides.length - 1);
  const slide = slides[step];
  const last = step === slides.length - 1;

  const go = (to: number) => setParams(to ? { step: String(to) } : {});

  const next = () => {
    if (!last) return go(step + 1);
    /* 임차인은 코드 입력을 건너뛴다 — 포트폴리오 보는 사람에겐 받은 코드가 없다 */
    if (role === 'tenant') {
      setAuthorized(true);
      navigate('/tenant/home', { replace: true });
    } else {
      navigate('/landlord', { replace: true });
    }
  };

  return (
    <ScreenLayout
      gutter={false}
      scroll={false}
      footer={
        <CtaBar>
          <Button fullWidth onClick={next}>
            {last ? '시작하기' : '다음으로'}
          </Button>
        </CtaBar>
      }
    >
      <div
        className={styles.body}
        onPointerDown={(e) => {
          downX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (downX.current === null) return;
          const dx = e.clientX - downX.current;
          downX.current = null;
          if (dx < -SWIPE && !last) go(step + 1);
          else if (dx > SWIPE && step > 0) go(step - 1);
        }}
      >
        <div
          className={styles.dots}
          role="img"
          aria-label={`${slides.length}장 중 ${step + 1}번째`}
        >
          {slides.map((s, i) => (
            <span key={s.image} className={i === step ? styles.dotOn : styles.dot} />
          ))}
        </div>

        <div key={step} className={styles.slide}>
          <h1 className={styles.title}>{slide.title}</h1>
          <div className={`${styles.art} ${slide.wash ? styles.wash : ''}`}>
            <img src={slide.image} alt="" draggable={false} />
          </div>
        </div>
      </div>
    </ScreenLayout>
  );
}
