import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../../components/atoms/Icon';
import { Pressable } from '../../components/atoms/Pressable';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { WizardBar } from '../../components/templates/WizardLayout';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { RoomPlanThumb } from '../../components/molecules/RoomPlanThumb';
import { settleDoors, TEMPLATES, toDrawnRoom, totalArea } from '../../features/room-assemble/model';
import styles from './RoomAssemble.module.css';

/** 템플릿 미리보기 — 조립 화면과 같은 전개도 모양(벽·문 틈) */
function TemplateThumb({ build }: { build: () => Parameters<typeof settleDoors>[0] }) {
  const rooms = build();
  return <RoomPlanThumb room={toDrawnRoom({ rooms, doors: settleDoors(rooms) })} />;
}

/**
 * 집 구조 조립 1단계 — 가장 비슷한 구조 고르기.
 * 처음부터 그리게 하면 어려워해서(실사용 관찰), 흔한 한국 주거 구조를 먼저 보여 주고 고른 뒤 고치게 한다.
 * 맞는 게 없으면 맨 아래 "빈 방부터 만들기".
 */
export default function RoomAssemble() {
  const { buildingId = 'b1' } = useParams();
  const navigate = useNavigate();
  const go = (t: string) => navigate(`/landlord/buildings/${buildingId}/tenants/new/room/assemble/edit?t=${t}`);

  return (
    <ScreenLayout gutter={false} header={<NavBar title="방 구조 조립하기" />}>
      <WizardBar step={1} total={4} />
      <div className={styles.screen}>
        <div className={styles.head}>
          <h2>가장 비슷한 구조를 골라주세요</h2>
          <p>고른 뒤에 방 크기와 방문 위치를 맞출 수 있어요.</p>
        </div>

        <h3 className={styles.sectionTitle}>자주 쓰는 구조</h3>
        <div className={styles.grid}>
          {TEMPLATES.map((t) => (
            <Pressable feedback="card" key={t.id} className={styles.card} onClick={() => go(t.id)}>
              <span className={styles.thumbWrap}>
                <TemplateThumb build={t.build} />
              </span>
              <span className={styles.cardText}>
                <b>{t.name}</b>
                <span>
                  {t.sub} · 약 {totalArea(t.build())}㎡
                </span>
              </span>
            </Pressable>
          ))}
        </div>

        <Pressable feedback="card" className={styles.blank} onClick={() => go('blank')}>
          <span className={styles.blankIcon}>
            <Icon name="plus" size={18} />
          </span>
          <span className={styles.cardText}>
            <b>빈 방부터 만들기</b>
            <span>현관·거실에서 시작해 방을 하나씩 붙여요</span>
          </span>
          <AssetIcon name="chevron-right" size={16} rotate={-90} />
        </Pressable>
      </div>
    </ScreenLayout>
  );
}
