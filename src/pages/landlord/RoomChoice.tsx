import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Icon } from '../../components/atoms/Icon';
import { Pressable } from '../../components/atoms/Pressable';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { RoomPlanThumb } from '../../components/molecules/RoomPlanThumb';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { WizardBar } from '../../components/templates/WizardLayout';
import { SAVED_PLANS, settleDoors, toDrawnRoom } from '../../features/room-assemble/model';
import { useTenantDraft } from '../../features/tenant-add/useTenantDraft';
import { useDragScroll } from '../../hooks/useDragScroll';
import styles from './RoomChoice.module.css';
import { AssembleArt, ScanArt } from './RoomChoiceArt';

type Pick = 'assemble' | 'photo' | 'blank' | `saved:${string}`;

/**
 * Figma `2331:3813` 04 세입자 추가 - 방 구조 선택 (예전 `900:2009`).
 * 어느 길로 가든 결국 집 구조를 조립·확인하게 되므로, 방법 두 개를 나란히 큰 카드로 두고
 * 그 아래 "빈 방부터 만들기"(바로 이동)와 "만들었던 방 구조"(골라 두고 계속하기)를 둔다.
 * 만들었던 구조도 바로 등록하지 않고 조립 화면에서 먼저 고칠 수 있게 연다.
 */
export default function RoomChoice() {
  const { buildingId = 'b1' } = useParams();
  const navigate = useNavigate();
  const draft = useTenantDraft((s) => s.draft);
  const update = useTenantDraft((s) => s.update);
  const savedRow = useDragScroll<HTMLDivElement>();
  const [pick, setPick] = useState<Pick>(draft.method);
  const base = `/landlord/buildings/${buildingId}/tenants/new/room`;

  const choose = (p: Pick) => {
    setPick(p);
    if (p === 'assemble' || p === 'photo') update({ method: p });
  };

  const goNext = () => {
    if (pick === 'assemble') navigate(`${base}/assemble`);
    else if (pick === 'blank') navigate(`${base}/assemble/edit?t=blank`);
    else if (pick === 'photo') navigate('/landlord/records/wall/camera?next=room');
    else navigate(`${base}/saved/edit?saved=${pick.slice('saved:'.length)}`);
  };

  const methods = [
    {
      key: 'assemble' as const,
      art: <AssembleArt />,
      title: '이미 있는 방 구조로 조립하기',
      desc: '자주 쓰는 구조를 골라 조금만 고쳐요',
    },
    {
      key: 'photo' as const,
      art: <ScanArt />,
      title: '도면 스캔해서 만들기',
      desc: '사진 한 장으로 3D 구조를 자동으로',
    },
  ];

  /* 만들었던 구조는 위에서 내려다본 평면으로 — 카드마다 모양이 달라야 고를 수 있다 */
  const savedThumbs = useMemo(
    () =>
      SAVED_PLANS.map((p) => {
        const rooms = p.build();
        return { ...p, room: toDrawnRoom({ rooms, doors: settleDoors(rooms) }) };
      }),
    [],
  );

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
      {/* 진행바는 스크롤 영역 바로 아래 — 그래야 끝까지 스크롤해도 위에 붙어 있다 */}
      <WizardBar step={3} total={3} />
      <div className={styles.screen}>
        <div className={styles.block}>

          <div className={styles.titleGroup}>
            <h2 className={styles.title}>
              세입자의 방 구조를
              <br />
              만들어 주세요
            </h2>

            {/* 방법 카드 두 장 + 빈 방 줄 — 카드 사이 간격과 같은 간격으로 한 묶음 */}
            <div className={styles.methodGroup}>
            {/* 방법 두 개는 나란히 큰 카드로 — 그림이 먼저 읽히게 */}
            <div className={styles.methods} role="radiogroup" aria-label="방 구조 만드는 방법">
              {methods.map((m) => {
                const on = pick === m.key;
                return (
                  <Pressable
                    feedback="card"
                    key={m.key}
                    role="radio"
                    aria-checked={on}
                    className={`${styles.method} ${on ? styles.methodOn : ''}`}
                    onClick={() => choose(m.key)}
                  >
                    <span className={styles.methodArt}>
                      {m.art}
                      <span className={`${styles.radio} ${styles.radioCorner} ${on ? styles.radioOn : ''}`} aria-hidden />
                    </span>
                    <span className={styles.methodText}>
                      <b>{m.title}</b>
                      <span>{m.desc}</span>
                    </span>
                  </Pressable>
                );
              })}
            </div>

            {/* 맞는 구조가 없을 때 — 가로로 긴 줄. 다른 선택지처럼 골라 두고 계속하기 */}
            <Pressable
              feedback="card"
              role="radio"
              aria-checked={pick === 'blank'}
              className={`${styles.blankRow} ${pick === 'blank' ? styles.methodOn : ''}`}
              onClick={() => {
                setPick('blank');
                update({ method: 'assemble' });
              }}
            >
              <span className={styles.blankIcon}>
                {/* Figma 2335:3940 — 14px 십자, 1.6px 굵기 */}
                <Icon name="plus" size={26} strokeWidth={1.5} />
              </span>
              <span className={styles.blankText}>
                <b>빈 방부터 만들기</b>
                <span>현관·거실에서 시작해 방을 하나씩 붙여요</span>
              </span>
              <span className={`${styles.radio} ${pick === 'blank' ? styles.radioOn : ''}`} aria-hidden />
            </Pressable>
            </div>
          </div>
        </div>

        <div className={styles.saved}>
          <h3 className={styles.savedTitle}>만들었던 방 구조</h3>
          <div className={styles.savedRow} ref={savedRow.ref} {...savedRow.dragProps} role="radiogroup" aria-label="만들었던 방 구조">
            {savedThumbs.map((p) => {
              const on = pick === `saved:${p.id}`;
              return (
                <Pressable
                  feedback="card"
                  key={p.id}
                  role="radio"
                  aria-checked={on}
                  className={`${styles.savedCard} ${on ? styles.savedOn : ''}`}
                  onClick={() => choose(`saved:${p.id}`)}
                >
                  <span className={styles.savedPlan}>
                    <RoomPlanThumb room={p.room} />
                  </span>
                  {/* Figma 2335:3964 — 라디오는 모서리가 아니라 정보 줄 오른쪽 끝 */}
                  <span className={styles.savedInfo}>
                    <span className={styles.savedText}>
                      <b>{p.name}</b>
                      <span>{p.usedAt}</span>
                    </span>
                    <span className={`${styles.radio} ${styles.radioSm} ${on ? styles.radioOn : ''}`} aria-hidden />
                  </span>
                </Pressable>
              );
            })}
          </div>
        </div>
      </div>
    </ScreenLayout>
  );
}
