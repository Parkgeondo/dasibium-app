import { useNavigate, useParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { WizardBar } from '../../components/templates/WizardLayout';
import { DEFAULT_ROOM, savedRoomPlans } from '../../data/mock';
import { buildTenant } from '../../features/tenant-add/buildTenant';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';
import { useDragScroll } from '../../hooks/useDragScroll';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import styles from './RoomChoice.module.css';

/** Figma `900:2009` 04 세입자 추가 - 방 구조 선택 */
export default function RoomChoice() {
  const { buildingId = 'b1' } = useParams();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const draft = useTenantDraft((s) => s.draft);
  const update = useTenantDraft((s) => s.update);
  const addTenant = useAppStore((s) => s.addTenant);
  const resetDraft = useTenantDraft((s) => s.reset);
  const savedRow = useDragScroll<HTMLDivElement>();

  const goNext = () =>
    draft.method === 'draw'
      ? navigate(`/landlord/buildings/${buildingId}/tenants/new/room/draw`)
      : navigate('/landlord/records/wall/camera?next=room');

  /* 저장해 둔 방 구조를 고르면 새로 그리거나 찍을 필요 없이 그 구조를 그대로 써서 등록을 끝낸다 */
  const useSavedPlan = () => {
    addTenant(buildTenant(draft, DEFAULT_ROOM, buildingId));
    toast('세입자가 등록되었습니다');
    resetDraft();
    navigate(`/landlord/buildings/${buildingId}`, { replace: true });
  };

  const choices = [
    {
      key: 'draw' as const,
      icon: 'room-draw' as const,
      title: '직접 그리기',
      desc: '방 구조를 손으로 스케치 · 약 2분',
    },
    {
      key: 'photo' as const,
      icon: 'room-photo' as const,
      title: '도면 사진 활용하기',
      desc: '방문 위치를 손으로 스케치 · 약 30초',
    },
  ];

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="세입자 추가하기" />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={goNext}>
            계속하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        <div className={styles.block}>
          <WizardBar step={3} total={3} />

          <div className={styles.titleGroup}>
            <h2 className={styles.title}>
              방의 구조를 대략적으로 파악하려고 해요
              <br />
              어떤 방식으로 작성할까요?
            </h2>

            <div className={styles.choices}>
              {choices.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`${styles.choice} ${draft.method === c.key ? styles.choiceOn : ''}`}
                  onClick={() => update({ method: c.key })}
                  aria-pressed={draft.method === c.key}
                >
                  <span className={styles.choiceIcon}>
                    <AssetIcon name={c.icon} size={36} />
                  </span>
                  <span className={styles.choiceBody}>
                    <b>{c.title}</b>
                    <span>{c.desc}</span>
                  </span>
                  <span
                    className={`${styles.radio} ${draft.method === c.key ? styles.radioOn : ''}`}
                    aria-hidden
                  />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={styles.saved}>
          <h3 className={styles.savedTitle}>만들었던 방 구조</h3>
          <div className={styles.savedRow} ref={savedRow.ref} {...savedRow.dragProps}>
            {savedRoomPlans.map((p) => (
              <button
                key={p.id}
                type="button"
                className={styles.savedCard}
                onClick={useSavedPlan}
              >
                <img src="/images/room-thumb.png" alt="" />
                <span className={styles.savedInfo}>
                  <b>{p.name}</b>
                  <span>{p.usedAt}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </ScreenLayout>
  );
}
