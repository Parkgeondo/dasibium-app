import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { Icon } from '../../components/atoms/Icon';
import { CtaBar } from '../../components/molecules/BottomBar';
import { EmptyState } from '../../components/molecules/EmptyState';
import { NavBar } from '../../components/molecules/NavBar';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { photoPins } from '../../data/derive';
import { useDragScroll } from '../../hooks/useDragScroll';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { PhotoRef, Role, RoomName } from '../../types/domain';
import styles from './PhotoLibraryScreen.module.css';

const ROOMS: RoomName[] = ['거실', '침실', '주방', '욕실'];

/** 3번째마다 동영상으로 취급한다 (원본도 같은 리듬으로 그려져 있다) */
const isVideo = (index: number) => index % 3 === 2;

/**
 * 사진 기록. Figma `1337:6617`.
 * 임대인·임차인이 같은 화면을 쓰고 하단 CTA만 다르다.
 */
export function PhotoLibraryScreen({ role }: { role: Role }) {
  const navigate = useNavigate();
  const items = useAppStore((s) => activeTenant(s).items);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const photoMarks = useAppStore((s) => s.photoMarks);
  const photoSrc = usePhotoSrc();

  /* 항목 상세의 "자세히보기"로 들어오면 그 항목에 저장된 사진만 실제 값으로 보여준다.
     그냥 들어오면 Figma 재현용 묶음(동영상·메모 표시 포함)을 그대로 쓴다. */
  const [params] = useSearchParams();
  const scoped = items.find((it) => it.id === params.get('item'));

  const [filter, setFilter] = useState<RoomName | '전체'>(scoped ? '전체' : '거실');
  const filterRow = useDragScroll<HTMLDivElement>();
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<PhotoRef[]>([]);

  const all = items.flatMap((it) => it.photos.map((p) => ({ key: p.ref, room: it.room })));
  const shown = filter === '전체' ? all : all.filter((p) => p.room === filter);

  const groups = (
    scoped
      ? [{ date: scoped.shotAt, list: scoped.photos.map((p) => ({ key: p.ref, room: scoped.room })) }]
      : [
          { date: contract.moveOutShotAt, list: shown.slice(0, 4) },
          { date: contract.moveInRecordedAt, list: shown.slice(4) },
        ]
  ).filter((g) => g.list.length > 0);

  const mapPins = scoped
    ? photoPins([scoped]).map((p) => ({ no: p.no, x: p.x, y: p.y, h: p.h }))
    : pins.map((p) => ({ no: p.no, x: p.x, y: p.y }));

  /* 해당 방에 사진이 없으면 칩 자체를 숨긴다 */
  const chips: Array<{ name: RoomName | '전체'; count: number }> = [
    { name: '전체' as const, count: all.length },
    ...ROOMS.map((r) => ({ name: r, count: all.filter((p) => p.room === r).length })),
  ].filter((c) => c.count > 0);

  const base = role === 'tenant' ? '/tenant' : '/landlord';

  const toggle = (key: PhotoRef) =>
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  return (
    <ScreenLayout
      gutter={false}
      header={
        <NavBar
          title="사진 기록"
          /* 임차인은 남의 기록을 지울 수 없으니 선택 모드가 없다 (Figma `1722:3200`) */
          action={role === 'landlord' ? (selectMode ? '취소' : '선택') : undefined}
          onAction={() => {
            setSelectMode((v) => !v);
            setSelected([]);
          }}
        />
      }
      footer={
        selectMode ? (
          <CtaBar>
            <Button
              design="brand"
              fullWidth
              disabled={selected.length === 0}
              onClick={() => {
                setSelectMode(false);
                setSelected([]);
              }}
            >
              {selected.length}개 삭제
            </Button>
          </CtaBar>
        ) : role === 'landlord' ? (
          <CtaBar>
            <Button
              fullWidth
              onClick={() => navigate(`/landlord/records/${scoped?.id ?? 'wall'}/camera`)}
            >
              촬영하기
            </Button>
          </CtaBar>
        ) : undefined
      }
    >
      <div className={styles.screen}>
        <RoomMap pins={mapPins} expandable />

        {/* 한 항목만 볼 때는 방이 하나뿐이라 칩으로 거를 게 없다 */}
        {!scoped && (
          <div className={styles.filters} ref={filterRow.ref} {...filterRow.dragProps}>
            {chips.map((c) => (
              <Chip
                key={c.name}
                selected={filter === c.name}
                count={c.count}
                onClick={() => setFilter(c.name)}
              >
                {c.name}
              </Chip>
            ))}
          </div>
        )}

        {groups.length === 0 && (
          <EmptyState
            icon="add-image"
            title={filter === '전체' ? '아직 찍은 사진이 없어요' : `${filter} 사진이 아직 없어요`}
            description="아래 촬영하기를 누르면 이 항목에 사진이 쌓여요"
            compact
          />
        )}

        <div className={styles.groups}>
          {groups.map((g) => {
            const videos = scoped ? 0 : g.list.filter((_, i) => isVideo(i)).length;
            return (
              <div key={g.date} className={styles.group}>
                <div className={styles.groupHead}>
                  <span className={styles.date}>{g.date}</span>
                  <span className={styles.summary}>
                    사진 {g.list.length - videos}장
                    {videos > 0 && (
                      <>
                        <i className={styles.dot} />
                        동영상 {videos}장
                      </>
                    )}
                  </span>
                </div>

                <div className={styles.grid}>
                  {g.list.map((p, i) => {
                    const video = !scoped && isVideo(i);
                    const on = selected.includes(p.key);
                    const memos = scoped ? (photoMarks[p.key]?.length ?? 0) : 3;
                    return (
                      <button
                        key={`${p.key}-${i}`}
                        type="button"
                        className={`${styles.cell} ${on ? styles.selected : ''}`}
                        onClick={() =>
                          selectMode
                            ? toggle(p.key)
                            : navigate(`${base}/photos/${encodeURIComponent(p.key)}`)
                        }
                      >
                        <img className={styles.photo} src={photoSrc(p.key)} alt="" loading="lazy" />
                        <span className={styles.scrim} />
                        {video && <AssetIcon name="play" size={32} className={styles.play} />}
                        <span className={styles.tags}>
                          {role === 'landlord' && memos > 0 && (
                            <span className={styles.tag}>메모 {memos}</span>
                          )}
                          {video && <span className={styles.tag}>0:32</span>}
                        </span>
                        {selectMode && (
                          <span className={styles.check}>
                            <Icon name="check" size={13} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ScreenLayout>
  );
}
