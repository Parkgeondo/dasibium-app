import { Stagger } from '../../components/molecules/Stagger';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { Chip } from '../../components/atoms/Chip';
import { Icon } from '../../components/atoms/Icon';
import { CtaBar } from '../../components/molecules/BottomBar';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { EmptyState } from '../../components/molecules/EmptyState';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { useDragScroll } from '../../hooks/useDragScroll';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { recordLocked } from '../../data/derive';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { MapPin, PhotoRef, Role } from '../../types/domain';
import styles from './PhotoLibraryScreen.module.css';
import { Pressable } from '../../components/atoms/Pressable';

/** 목록 한 칸 — 사진과 동영상을 같은 줄에 섞어 보여주려고 한 모양으로 편다 */
interface Media {
  key: PhotoRef;
  /** 어느 카테고리(항목)의 기록인지 — 탭은 이걸로 거른다 */
  itemId: string;
  date: string;
  pin: MapPin | null;
  video: boolean;
  /** 동영상만 — 재생 길이 */
  duration?: string;
  /** 찍힌 방 — 사진에 따로 적혀 있으면 그 방, 아니면 항목의 방 (지도 방 버튼) */
  room: string;
}

/**
 * 사진 기록. Figma `1337:6617`.
 * 임대인·임차인이 같은 화면을 쓰고 하단 CTA만 다르다.
 * 탭은 입주 상태 기록의 카테고리(벽지(도배)·전등…)와 같다 — 사진은 그 카테고리 항목에 붙기 때문.
 * 항목 상세의 "자세히보기"로 들어오면 그 카테고리 탭이 먼저 골라져 있다.
 */
export function PhotoLibraryScreen({ role }: { role: Role }) {
  const navigate = useNavigate();
  const items = useAppStore((s) => activeTenant(s).items);
  const photoMarks = useAppStore((s) => s.photoMarks);
  const photoSrc = usePhotoSrc();

  const [params] = useSearchParams();
  const fromItem = items.find((it) => it.id === params.get('item'));

  const [filter, setFilter] = useState<string>(fromItem?.id ?? '전체');
  const filterRow = useDragScroll<HTMLDivElement>();
  /* 임차인은 남의 기록을 못 지우고, 임대인도 임차인 확인이 끝난 뒤로는 보기만 한다 */
  const locked = useAppStore((s) => recordLocked(activeTenant(s)));
  const canEdit = role === 'landlord' && !locked;
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<PhotoRef[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [confirmCount, setConfirmCount] = useState(0);
  const deleteRecordMedia = useAppStore((s) => s.deleteRecordMedia);
  const toast = useToast((s) => s.show);

  /* 사진 뒤에 동영상 — 항목 안에서 찍은 순서대로 */
  const all: Media[] = items.flatMap((it) => [
    ...it.photos.map((p) => ({
      key: p.ref,
      itemId: it.id,
      date: it.shotAt,
      pin: p.pin,
      video: false,
      room: p.room ?? it.room,
    })),
    ...(it.videos ?? []).map((v) => ({
      key: v.ref,
      itemId: it.id,
      date: it.shotAt,
      pin: v.pin,
      video: true,
      duration: v.duration,
      room: it.room,
    })),
  ]);
  const shown = filter === '전체' ? all : all.filter((m) => m.itemId === filter);

  /* 찍은 날짜별로 묶고 최근 날짜부터 */
  const groups = [...new Set(shown.map((m) => m.date))]
    .sort((a, b) => (a < b ? 1 : -1))
    .map((date) => ({ date, list: shown.filter((m) => m.date === date) }));

  /* 탭 = 기록이 한 장이라도 있는 카테고리. 순서는 입주 상태 기록 목록과 같다 */
  const chips: Array<{ id: string; name: string; count: number }> = [
    { id: '전체', name: '전체', count: all.length },
    ...items.map((it) => ({
      id: it.id,
      name: it.name,
      count: all.filter((m) => m.itemId === it.id).length,
    })),
  ].filter((c) => c.count > 0);

  const base = role === 'tenant' ? '/tenant' : '/landlord';

  const toggle = (key: PhotoRef) =>
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const confirmDelete = () => {
    /* 고른 사진을 기록에서 실제로 뺀다 — 전에는 선택 모드만 닫혀 지워지지 않았다 */
    deleteRecordMedia(selected);
    setConfirming(false);
    toast(`${selected.length}개를 삭제했어요`);
    setSelectMode(false);
    setSelected([]);
    /* 지금 탭의 사진이 다 사라졌으면 전체로 */
    if (
      filter !== '전체' &&
      all.filter((m) => m.itemId === filter && !selected.includes(m.key)).length === 0
    )
      setFilter('전체');
  };

  return (
    <ScreenLayout
      gutter={false}
      header={
        <NavBar
          title="사진 기록"
          /* 임차인은 남의 기록을 지울 수 없으니 선택 모드가 없다 (Figma `1722:3200`) */
          /* 고르는 목적이 지우기뿐이라 버튼 이름도 '삭제' — 누르면 지울 사진을 고르는 모드 */
          action={canEdit ? (selectMode ? '취소' : '삭제') : undefined}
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
                setConfirmCount(selected.length);
                setConfirming(true);
              }}
            >
              {selected.length}개 삭제
            </Button>
          </CtaBar>
        ) : canEdit ? (
          <CtaBar>
            <Button fullWidth onClick={() => navigate(`/landlord/records/${fromItem?.id ?? 'new'}/camera`)}>
              촬영하기
            </Button>
          </CtaBar>
        ) : undefined
      }
    >
      <div className={styles.screen}>
        {/* 3D 지도는 뺐다(2026-10-15) — 이 화면은 사진을 훑어보는 곳이라 탭 + 사진 목록만. 자리는 항목 상세 지도에서 본다 */}
        <div className={styles.filters} ref={filterRow.ref} {...filterRow.dragProps}>
          {chips.map((c) => (
            <Chip
              key={c.id}
              selected={filter === c.id}
              count={c.count}
              onClick={() => {
                if (selectMode) setSelected([]);
                setFilter(c.id);
              }}
            >
              {c.name}
            </Chip>
          ))}
        </div>

        {groups.length === 0 && (
          <div data-motion="fade" key={`empty-${filter}`}>
            <EmptyState
              icon="add-image"
              title={
                filter === '전체'
                  ? '아직 찍은 사진이 없어요'
                  : `${items.find((it) => it.id === filter)?.name ?? ''} 사진이 아직 없어요`
              }
              description="아래 촬영하기를 누르면 이 항목에 사진이 쌓여요"
              compact
            />
          </div>
        )}

        {/* 필터를 바꾸면 key 가 바뀌어 사진 묶음이 다시 차례로 떠오른다 */}
        <Stagger key={filter} className={styles.groups}>
          {groups.map((g) => {
            const videos = g.list.filter((m) => m.video).length;
            const photos = g.list.length - videos;
            return (
              <div key={g.date} className={styles.group}>
                <div className={styles.groupHead}>
                  <span className={styles.date}>{g.date}</span>
                  <span className={styles.summary}>
                    {photos > 0 && <>사진 {photos}장</>}
                    {photos > 0 && videos > 0 && <i className={styles.dot} />}
                    {videos > 0 && <>동영상 {videos}장</>}
                  </span>
                </div>

                <div className={styles.grid}>
                  {g.list.map((m) => {
                    const on = selected.includes(m.key);
                    /* 메모는 사진에만 붙고, 임차인에게는 보이지 않는다 */
                    const memos = m.video ? 0 : (photoMarks[m.key]?.length ?? 0);
                    const showMemo = role === 'landlord' && memos > 0;
                    /* 배지가 하나도 없는 사진은 딤드 없이 사진만 */
                    const tagged = showMemo || m.video;
                    return (
                      <Pressable
                        feedback="card"
                        key={m.key}
                        className={`${styles.cell} ${on ? styles.selected : ''}`}
                        onClick={() =>
                          selectMode
                            ? toggle(m.key)
                            : navigate(`${base}/photos/${encodeURIComponent(m.key)}?item=${m.itemId}`)
                        }
                      >
                        <img className={styles.photo} src={photoSrc(m.key)} alt="" loading="lazy" />
                        {tagged && <span className={styles.scrim} />}
                        {m.video && <AssetIcon name="play" size={32} className={styles.play} />}
                        {tagged && (
                          <span className={styles.tags}>
                            {showMemo && <span className={styles.tag}>메모 {memos}</span>}
                            {m.video && <span className={styles.tag}>{m.duration}</span>}
                          </span>
                        )}
                        {selectMode && (
                          <span className={styles.check}>
                            <Icon name="check" size={13} />
                          </span>
                        )}
                      </Pressable>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </Stagger>
      </div>

      <BottomSheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`기록 ${confirmCount}개를 삭제할까요?`}
        footer={
          <>
            <Button design="lineGray" onClick={() => setConfirming(false)}>
              취소
            </Button>
            <Button className={styles.danger} onClick={confirmDelete}>
              삭제하기
            </Button>
          </>
        }
      >
        <p className={styles.sheetText}>
          사진에 남긴 표시와 메모도 함께 지워져요. 되돌릴 수 없어요.
        </p>
      </BottomSheet>
    </ScreenLayout>
  );
}
