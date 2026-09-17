/**
 * 타입이 붙은 토큰 — CSS 변수(tokens.css)와 같은 값을 TS 쪽에서 참조할 때 쓴다.
 * 캔버스(방 구조 그리기)·three.js 처럼 CSS 변수를 못 읽는 곳에서 필요하다.
 * 색을 새로 쓸 일이 생기면 여기가 아니라 Figma 변수부터 확인할 것.
 */

export const color = {
  brandPrimary: '#ff7119',
  brandSecondary: '#fba551',
  brandTertiary: '#f7dcc1',
  brandQuaternary: '#fbefe3',

  textPrimary: '#1e273d',
  textSecondary: '#4f5669',
  textTertiary: '#6b7185',
  textQuaternary: '#ffffff',
  textDisable: '#b9bdc8',

  bgInverse: '#ffffff',
  bgPrimary: '#d4dfe8',
  bgSecondary: '#e0e9f0',
  bgTertiary: '#edf1f4',
  bgQuaternary: '#f4f7f9',
  bgDark: '#111212',

  borderPrimary: '#1e273d',
  borderSecondary: '#ccd4da',
  borderTertiary: '#e0e9ef',

  semanticSuccess: '#00a452',
  semanticWarning: '#f8aa01',
  semanticError: '#e32200',
  semanticInfo: '#005de9',
} as const;

/** 임차인(Prelude) 모드에서 덮어쓰는 브랜드 색 */
export const tenantBrand = {
  brandPrimary: '#1479cc',
  brandSecondary: '#71bbf8',
  brandTertiary: '#c9e3f9',
  brandQuaternary: '#ecf5fd',
} as const;

/** Figma 텍스트 스타일. key 는 Figma 스타일 이름 그대로. */
export const typography = {
  T1_B: { fontSize: 24, fontWeight: 600, lineHeight: 1.4, letterSpacing: -1 },
  T2_B: { fontSize: 20, fontWeight: 700, lineHeight: 1.4, letterSpacing: -1 },
  T3_B: { fontSize: 18, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0 },
  T4_B: { fontSize: 16, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0 },
  T4_M: { fontSize: 16, fontWeight: 500, lineHeight: 1.4, letterSpacing: 0 },
  B1_R: { fontSize: 15, fontWeight: 400, lineHeight: 1.45, letterSpacing: 0 },
  B1_M: { fontSize: 15, fontWeight: 500, lineHeight: 1.45, letterSpacing: 0 },
  B2_R: { fontSize: 14, fontWeight: 400, lineHeight: 1.45, letterSpacing: 0 },
  B2_M: { fontSize: 14, fontWeight: 500, lineHeight: 1.45, letterSpacing: 0 },
  B2_B: { fontSize: 14, fontWeight: 700, lineHeight: 1.45, letterSpacing: 0 },
  B3_R: { fontSize: 12, fontWeight: 400, lineHeight: 1.45, letterSpacing: 0 },
  B3_M: { fontSize: 12, fontWeight: 500, lineHeight: 1.45, letterSpacing: 0 },
  B4_R: { fontSize: 12, fontWeight: 400, lineHeight: 1.45, letterSpacing: 0 },
} as const;

export type TypographyVariant = keyof typeof typography;

export const radius = {
  card: 16,
  button: 12,
  input: 10,
  sheet: 12,
} as const;

export const spacing = {
  gutter: 16,
} as const;
