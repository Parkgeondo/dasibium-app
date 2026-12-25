/**
 * 타입이 붙은 토큰 — CSS 변수(tokens.css)와 같은 값을 TS 쪽에서 참조할 때 쓴다.
 * 캔버스(방 구조 그리기)·three.js 처럼 CSS 변수를 못 읽는 곳에서 필요하다.
 * 색을 새로 쓸 일이 생기면 여기가 아니라 Figma 변수부터 확인할 것.
 * 구조는 tokens.css 와 같다: primitive → semantic → component.
 */

/* ── 2. Semantic (Figma Color Modes · 임대인 모드) ───────────────────── */
export const color = {
  brandPrimary: '#ff7119',
  brandSecondary: '#fba551',
  brandTertiary: '#f7dcc1',
  brandQuaternary: '#fbefe3',

  textPrimary: '#1e273d',
  textSecondary: '#4f5669',
  textTertiary: '#6b7185',
  textQuaternary: '#ffffff',
  textDisable: '#8b91a0',
  textPlaceholder: '#b9bdc8',
  /** 흰 배경 위 글자용 브랜드 색 (4.5:1) — 채움엔 brandPrimary */
  textBrand: '#cc4e00',
  /** 옅은 브랜드 바탕(brandQuaternary) 위 글자용 브랜드 색 — 채움엔 쓰지 않는다 */
  textBrandOnTint: '#b84600',

  iconPrimary: '#313147',
  iconSecondary: '#4b4b58',
  iconTertiary: '#747683',
  iconDisable: '#bbbbc9',
  iconInverse: '#ffffff',
  iconBrand: '#e67e22',

  bgInverse: '#ffffff',
  bgPrimary: '#d4dfe8',
  bgSecondary: '#e0e9f0',
  bgTertiary: '#edf1f4',
  bgQuaternary: '#f4f7f9',
  bgDark: '#111212',

  borderPrimary: '#1e273d',
  borderSecondary: '#ccd4da',
  borderTertiary: '#e0e9ef',

  labelFocus: '#ff7119',
  labelBorder: '#8b96a4',
  labelBrandPress: '#b8651b',
  labelBrandDisabled: '#d1dbe9',
  labelGray: '#f1f1f5',

  semanticSuccess: '#00a452',
  semanticWarning: '#f8aa01',
  semanticError: '#e32200',
  semanticInfo: '#005de9',
  tintSuccess: '#e0f4ea',
  tintWarning: '#fef5e1',
  tintError: '#fce4e0',
  tintInfo: '#e0ecfc',
  semanticSuccessText: '#00763b',
  semanticWarningText: '#8b5f01',
  semanticErrorText: '#bf1d00',
  semanticInfoText: '#0058db',
} as const;

/** 임차인(Prelude) 모드에서 덮어쓰는 값 */
export const tenantBrand = {
  brandPrimary: '#1479cc',
  brandSecondary: '#71bbf8',
  brandTertiary: '#c9e3f9',
  brandQuaternary: '#ecf5fd',
  textBrand: '#126cb6',
  textBrandOnTint: '#126cb6',
  iconBrand: '#1479cc',
  labelFocus: '#2185ff',
  labelBrandPress: '#1061a4',
} as const;

/** Figma 텍스트 스타일. key 는 Figma 스타일 이름 그대로 (크기 12/14/16/20, 굵기 400/600/700 단계로 정리). */
export const typography = {
  T1_B: { fontSize: 20, fontWeight: 600, lineHeight: 1.4, letterSpacing: -0.2 },
  T2_B: { fontSize: 20, fontWeight: 700, lineHeight: 1.4, letterSpacing: -0.2 },
  T3_B: { fontSize: 16, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0 },
  T4_B: { fontSize: 16, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0 },
  T4_M: { fontSize: 16, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0 },
  B1_R: { fontSize: 14, fontWeight: 400, lineHeight: 1.45, letterSpacing: 0 },
  B1_M: { fontSize: 14, fontWeight: 600, lineHeight: 1.45, letterSpacing: 0 },
  B2_R: { fontSize: 14, fontWeight: 400, lineHeight: 1.45, letterSpacing: 0 },
  B2_M: { fontSize: 14, fontWeight: 600, lineHeight: 1.45, letterSpacing: 0 },
  B2_B: { fontSize: 14, fontWeight: 700, lineHeight: 1.45, letterSpacing: 0 },
  B3_R: { fontSize: 12, fontWeight: 400, lineHeight: 1.45, letterSpacing: 0 },
  B3_M: { fontSize: 12, fontWeight: 600, lineHeight: 1.45, letterSpacing: 0 },
  B4_R: { fontSize: 12, fontWeight: 400, lineHeight: 1.45, letterSpacing: 0 },
} as const;

export type TypographyVariant = keyof typeof typography;

/* ── 1. Primitive (Figma Corner radius · Margin) ─────────────────────── */
export const radiusScale = {
  0: 0, 4: 4, 6: 6, 8: 8, 10: 10, 12: 12, 16: 16, 20: 20, 24: 24, pill: 9999,
} as const;
export const marginScale = {
  2: 2, 4: 4, 6: 6, 8: 8, 10: 10, 12: 12, 14: 14, 16: 16, 20: 20, 24: 24,
  28: 28, 32: 32, 36: 36, 40: 40, 48: 48, 56: 56, 60: 60, 70: 70, 80: 80,
  90: 90, 100: 100, 110: 110, 120: 120,
} as const;

/* ── 3. Component (alias) ──────────────────────────────────────────────── */
export const radius = {
  card: radiusScale[16],
  cardSm: radiusScale[12],
  button: radiusScale[12],
  input: radiusScale[12],
  chip: radiusScale.pill,
  badge: radiusScale[8],
  sheet: radiusScale[16],
  thumb: radiusScale[8],
} as const;

export const size = {
  buttonXl: 52,
  buttonLg: 48,
  buttonMd: 44,
  buttonSm: 38,
  input: marginScale[48],
  chip: 44,
  touchTarget: 44,
} as const;

export const spacing = {
  gutter: marginScale[16],
  cardPadding: marginScale[16],
  sectionGap: marginScale[20],
} as const;
