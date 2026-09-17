/**
 * Figma 에서 내보낸 아이콘.
 * 직접 그린 SVG 가 아니라 원본 벡터를 그대로 쓴다 — `public/icons/` 에 커밋돼 있다.
 * (손으로 path 를 다시 그리면 원본과 달라지므로 금지)
 */
export type AssetIconName =
  | 'notice-agree'
  | 'notice-chat'
  | 'chevron-right'
  | 'chevron-row'
  | 'chevron-card'
  | 'nav-back'
  | 'pin-large'
  | 'pin-small'
  | 'share-upload'
  | 'info-circle'
  | 'play'
  | 'chevron-up-sm'
  | 'chevron-down-sm'
  | 'spot-glow'
  | 'spot-badge'
  | 'spot-ring'
  | 'memo-bubble'
  | 'map-pin'
  | 'close-round'
  | 'nav-back-photo'
  | 'dot-rented'
  | 'dot-expiring'
  | 'dot-vacant'
  | 'search'
  | 'more-dots'
  | 'add-house'
  | 'add-plus'
  /* 사진 추가 칸의 얇은 십자 — `add-plus`(9px 원본) 와 굵기·길이가 달라 따로 둔다 */
  | 'photo-add'
  | 'add-image'
  | 'arrow-compare'
  | 'shutter'
  | 'room-draw'
  | 'room-photo'
  | 'check-round'
  | 'chat-attach'
  | 'arrow-up'
  | 'avatar-tenant'
  | 'chevron-card-down'
  | 'chevron-card-up'
  /* 브랜드 색이 벡터에 박혀 있어 임차인(파랑) 모드용 사본을 따로 둔다 */
  | 'notice-chat-tenant'
  | 'expiry-dots'
  | 'stat-rented'
  | 'stat-tenants'
  | 'stat-deposit'
  | 'stat-income'
  | 'statusbar-right'
  | 'tab-home'
  | 'tab-home-active'
  | 'tab-building'
  | 'tab-building-active'
  | 'tab-chat'
  | 'tab-chat-active'
  | 'tab-more'
  | 'tab-more-active'
  | 'fab-item'
  | 'fab-building'
  | 'fab-tenant';

interface AssetIconProps {
  name: AssetIconName;
  /** 정사각형이 아닌 아이콘은 width/height 를 따로 준다 */
  size?: number;
  width?: number;
  height?: number;
  /** Figma 에서 같은 벡터를 돌려 쓰는 경우가 있다 (chevron 은 아래 방향이 원본) */
  rotate?: number;
  className?: string;
}

export function AssetIcon({ name, size = 24, width, height, rotate, className }: AssetIconProps) {
  const w = width ?? size;
  const h = height ?? size;
  return (
    <span
      className={className}
      style={{
        display: 'inline-block',
        width: w,
        height: h,
        flex: '0 0 auto',
        overflow: 'hidden',
        transform: rotate ? `rotate(${rotate}deg)` : undefined,
      }}
    >
      <img
        src={`/icons/${name}.svg`}
        alt=""
        width={w}
        height={h}
        draggable={false}
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
    </span>
  );
}
