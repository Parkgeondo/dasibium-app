import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AssetIcon } from '../../components/atoms/AssetIcon';
import { Button } from '../../components/atoms/Button';
import { StatusBar } from '../../components/atoms/Primitives';
import { BottomSheet } from '../../components/molecules/BottomSheet';
import { SpotMarker } from '../../components/molecules/SpotMarker';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { imageOf } from '../../data/assets';
import { useDragScroll } from '../../hooks/useDragScroll';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { activeTenant, useAppStore } from '../../store/appStore';
import type { Role } from '../../types/domain';
import styles from './PhotoDetailScreen.module.css';

/**
 * 목업 사진에 기본으로 얹는 마커 위치 (375×812 프레임 기준 %).
 * Figma `1345:7713` / `1345:7714` 의 좌표를 옮긴 값 —
 * 직접 찍어서 동그라미를 표시한 사진은 그때 찍은 자리를 대신 쓴다.
 */
const MARKERS = [
  { no: 1, x: 67.7, y: 35.1 },
  { no: 2, x: 42.9, y: 58.9 },
];

/**
 * 사진 자세히 보기. Figma `1032:4986` · `1345:7711`.
 * 임차인 화면에서는 "이의 등록하기" CTA 가 붙는다.
 */
export function PhotoDetailScreen({ role }: { role: Role }) {
  const { photoKey } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const items = useAppStore((s) => activeTenant(s).items);
  const contract = useAppStore((s) => activeTenant(s).contract);
  const photoMarks = useAppStore((s) => s.photoMarks);
  const photoSrc = usePhotoSrc();

  const itemPhotos = items.flatMap((i) => i.photos.map((p) => p.ref));
  const current = photoKey ? decodeURIComponent(photoKey) : itemPhotos[0];
  /* 아직 항목에 안 붙은 사진(퇴실 촬영본)이면 필름스트립 맨 앞에 끼워 준다 */
  const strip = itemPhotos.includes(current) ? itemPhotos : [current, ...itemPhotos];
  /* 어느 항목 사진인지 — 항목에 없는 사진은 ?item= 으로 넘겨받는다 */
  const owner =
    items.find((i) => i.photos.some((p) => p.ref === current)) ??
    items.find((i) => i.id === search.get('item')) ??
    items[0];

  /* 촬영할 때 찍어 둔 동그라미가 있으면 그것을, 없으면 목업 좌표를 쓴다 */
  const markers = photoMarks[current] ?? MARKERS;
  /**
   * 방금 찍어서 아직 어느 자리에도 안 붙인 사진은 위치가 없다 —
   * 위치 카드를 띄우면 엉뚱한 자리를 찍은 것처럼 보인다.
   */
  const placed = itemPhotos.includes(current);

  /* 위치 카드는 기본으로 열려 있다 (05-1 상태) */
  const [cardOpen, setCardOpen] = useState(true);
  const [attachOpen, setAttachOpen] = useState(false);
  const filmstripScroll = useDragScroll<HTMLDivElement>();

  const base = role === 'tenant' ? '/tenant' : '/landlord';

  return (
    <ScreenLayout background="dark" scroll={false} statusBar={false}>
      <div className={styles.stage}>
        <img src={photoSrc(current)} alt={owner.name} />
      </div>

      <div className={styles.headerWrap}>
        <StatusBar dark />

        <div className={styles.header}>
          <button
            type="button"
            className={styles.headerSlot}
            onClick={() => navigate(-1)}
            aria-label="뒤로"
          >
            <AssetIcon name="nav-back-photo" size={31} />
          </button>
          <span className={styles.headerTitle}>
            <b>{owner.name}</b>
            <span>{placed ? contract.moveInRecordedAt : '방금 촬영'}</span>
          </span>
          <span className={styles.headerSlot} />
        </div>
      </div>

      {markers.map((m) => (
        <SpotMarker key={m.no} no={m.no} x={m.x} y={m.y} memo />
      ))}

      {placed && cardOpen && (
        <div className={styles.locationCard}>
          <img className={styles.plan} src={imageOf.room3d} alt="집 도면" />
          <span className={styles.roomChip}>
            <AssetIcon name="map-pin" size={14} />
            {owner.room}
          </span>
          <button
            type="button"
            className={styles.closeCard}
            onClick={() => setCardOpen(false)}
            aria-label="위치 카드 닫기"
          >
            <AssetIcon name="close-round" size={24} />
          </button>
          <span className={styles.cardPin} style={{ left: '37%', top: '33%' }}>
            <span className={styles.glyph} />
            <span>1</span>
          </span>
        </div>
      )}

      {placed && !cardOpen && (
        <button
          type="button"
          className={styles.roomToggle}
          onClick={() => setCardOpen(true)}
          aria-label="위치 지도 열기"
        >
          <AssetIcon name="map-pin" size={14} />
          {owner.room}
        </button>
      )}

      <div className={styles.bottom}>
        {/* 아직 어느 자리에도 안 붙인 촬영본은 한 장뿐이라 필름스트립을 접는다 */}
        {placed && (
        <div
          className={styles.filmstrip}
          ref={filmstripScroll.ref}
          {...filmstripScroll.dragProps}
        >
          {strip.map((k) => (
            <img
              key={k}
              src={photoSrc(k)}
              alt=""
              className={`${styles.frame} ${k === current ? styles.frameOn : ''}`}
              onClick={() => navigate(`${base}/photos/${encodeURIComponent(k)}`, { replace: true })}
            />
          ))}
        </div>
        )}

        {role === 'tenant' && (
          <div className={styles.cta}>
            <Button fullWidth onClick={() => setAttachOpen(true)}>
              이의 등록하기
            </Button>
          </div>
        )}

        <div className={styles.homeBar} aria-hidden="true" />
      </div>

      {/* Figma `1723:3430` — 이의를 걸기 전에 사진을 함께 보낼지 먼저 묻는다 */}
      <BottomSheet
        open={attachOpen}
        onClose={() => setAttachOpen(false)}
        title="이의 사진을 첨부할까요?"
        footer={
          <div className={styles.sheetButtons}>
            <Button fullWidth onClick={() => navigate('/tenant/objection')}>
              사진 찍고 등록하기
            </Button>
            <Button
              design="lineGray"
              fullWidth
              onClick={() => navigate('/tenant/objection')}
            >
              사진 없이 등록하기
            </Button>
          </div>
        }
      >
        지금 상태를 촬영해서 함께 보내면 임대인이 이의 내용을 더 정확하게 확인할 수 있어요.
      </BottomSheet>
    </ScreenLayout>
  );
}
