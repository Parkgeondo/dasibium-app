import type { SVGProps } from 'react';

/**
 * 아이콘 세트. 전부 24×24 stroke 기반이라 currentColor 를 그대로 따른다.
 * 새 아이콘이 필요하면 Figma 에 있는지 먼저 확인할 것 — 이 파일엔 chevron 류가
 * 컴포넌트로 없어서 직접 그린 것들이 섞여 있다.
 */
const paths = {
  back: { d: <path d="M15 19 8 12l7-7" />, size: 24, width: 2 },
  chevron: { d: <path d="m9 5 7 7-7 7" />, size: 18, width: 2 },
  chevronDown: { d: <path d="m6 9 6 6 6-6" />, size: 18, width: 2 },
  chevronUp: { d: <path d="m6 15 6-6 6 6" />, size: 18, width: 2 },
  close: { d: <path d="M18 6 6 18M6 6l12 12" />, size: 20, width: 2 },
  camera: {
    d: (
      <>
        <path d="M3 8.5A2 2 0 0 1 5 6.5h2l1.2-2h7.6L17 6.5h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
        <circle cx="12" cy="13" r="3.4" />
      </>
    ),
    size: 24,
    width: 1.8,
  },
  bell: {
    d: (
      <>
        <path d="M18 8.5a6 6 0 1 0-12 0c0 6-2 7.5-2 7.5h16s-2-1.5-2-7.5Z" />
        <path d="M13.7 19.5a2 2 0 0 1-3.4 0" />
      </>
    ),
    size: 24,
    width: 1.8,
  },
  home: {
    d: <path d="M3.5 10.5 12 3.8l8.5 6.7V19a1.6 1.6 0 0 1-1.6 1.6H5.1A1.6 1.6 0 0 1 3.5 19Z" />,
    size: 24,
    width: 1.8,
  },
  building: {
    d: (
      <>
        <rect x="4.5" y="3.5" width="15" height="17" rx="1.6" />
        <path d="M9 8h2M13 8h2M9 12h2M13 12h2M10.5 20.5v-4h3v4" />
      </>
    ),
    size: 24,
    width: 1.8,
  },
  chat: {
    d: (
      <path d="M20.5 12.2c0 4-3.8 7.2-8.5 7.2a10 10 0 0 1-2.6-.33L4.5 20.5l1.3-3.4A6.9 6.9 0 0 1 3.5 12.2C3.5 8.2 7.3 5 12 5s8.5 3.2 8.5 7.2Z" />
    ),
    size: 24,
    width: 1.8,
  },
  more: {
    d: (
      <>
        <circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      </>
    ),
    size: 24,
    width: 1.8,
  },
  doc: {
    d: (
      <>
        <path d="M14 3.5H7a1.6 1.6 0 0 0-1.6 1.6v13.8A1.6 1.6 0 0 0 7 20.5h10a1.6 1.6 0 0 0 1.6-1.6V8.1Z" />
        <path d="M14 3.5V8h4.6" />
      </>
    ),
    size: 24,
    width: 1.8,
  },
  share: {
    d: (
      <>
        <path d="M12 15.5V4m0 0L8.2 7.8M12 4l3.8 3.8" />
        <path d="M5 13.5v5.4a1.6 1.6 0 0 0 1.6 1.6h10.8a1.6 1.6 0 0 0 1.6-1.6v-5.4" />
      </>
    ),
    size: 18,
    width: 1.8,
  },
  pin: {
    d: (
      <>
        <path d="M12 21s6.4-6 6.4-10.4A6.4 6.4 0 0 0 5.6 10.6C5.6 15 12 21 12 21Z" />
        <circle cx="12" cy="10.4" r="2.2" />
      </>
    ),
    size: 14,
    width: 1.8,
  },
  info: {
    d: (
      <>
        <circle cx="12" cy="12" r="8.4" />
        <path d="M12 11v5M12 8.2v.2" />
      </>
    ),
    size: 14,
    width: 1.8,
  },
  check: { d: <path d="m5 12.6 4.4 4.4L19 7.4" />, size: 16, width: 2.4 },
  checkCircle: {
    d: (
      <>
        <circle cx="12" cy="12" r="9" fill="currentColor" stroke="none" />
        <path d="m8.2 12.3 2.6 2.6 5-5.4" stroke="#fff" strokeWidth="2" />
      </>
    ),
    size: 24,
    width: 1.8,
  },
  plus: { d: <path d="M12 5.5v13M5.5 12h13" />, size: 18, width: 2 },
  send: { d: <path d="M20 12 5 5l2.6 7L5 19Z" />, size: 18, width: 1.8 },
  image: {
    d: (
      <>
        <rect x="3.5" y="5" width="17" height="14" rx="2" />
        <circle cx="9" cy="10" r="1.6" />
        <path d="m4.5 17 4.6-4.4 3.2 3 2.8-2.4 4.4 4" />
      </>
    ),
    size: 22,
    width: 1.8,
  },
  coin: {
    d: (
      <>
        <circle cx="12" cy="12" r="8.4" />
        <path d="M14.4 9.4a3 3 0 1 0 0 5.2" />
      </>
    ),
    size: 16,
    width: 1.8,
  },
  user: {
    d: (
      <>
        <circle cx="12" cy="8.4" r="3.6" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </>
    ),
    size: 16,
    width: 1.8,
  },
  key: {
    d: (
      <>
        <circle cx="8.4" cy="12" r="3.4" />
        <path d="M11.8 12H20l-1.8 2.4M16 12v2.6" />
      </>
    ),
    size: 16,
    width: 1.8,
  },
  play: { d: <path d="M9 6.5 18 12l-9 5.5Z" fill="currentColor" stroke="none" />, size: 14, width: 1.8 },
  refresh: {
    d: (
      <>
        <path d="M20 11.5a8 8 0 1 0-.9 4.8" />
        <path d="M20 5.5v6h-6" />
      </>
    ),
    size: 16,
    width: 1.8,
  },
  pen: { d: <path d="m4 20 1-4.2L16.2 4.6a2 2 0 0 1 2.8 2.8L7.8 18.6Z" />, size: 16, width: 1.8 },
  trash: {
    d: (
      <>
        <path d="M4.5 6.5h15M9.5 6.5V4.8h5v1.7" />
        <path d="M6.5 6.5 7.4 19a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5l.9-12.5" />
      </>
    ),
    size: 20,
    width: 1.8,
  },
  eraser: {
    d: (
      <>
        <path d="m4.5 15.5 7-7a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8l-5 5h-5l-3-3a2 2 0 0 1 0-1Z" />
        <path d="M20 20.5h-9" />
      </>
    ),
    size: 20,
    width: 1.8,
  },
  undo: {
    d: (
      <>
        <path d="M4 11.5a8 8 0 1 1 .9 4.8" />
        <path d="M4 5.5v6h6" />
      </>
    ),
    size: 20,
    width: 1.8,
  },
  search: {
    d: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    size: 20,
    width: 1.8,
  },
} as const;

export type IconName = keyof typeof paths;

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  /** 기본값은 아이콘마다 정해진 크기 */
  size?: number;
  strokeWidth?: number;
}

export function Icon({ name, size, strokeWidth, ...rest }: IconProps) {
  const spec = paths[name];
  const px = size ?? spec.size;
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth ?? spec.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {spec.d}
    </svg>
  );
}
