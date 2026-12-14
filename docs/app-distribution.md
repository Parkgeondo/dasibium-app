# 임대인 · 임차인 앱 분리 빌드 및 스토어/미니앱 배포 가이드

단일 저장소에서 공통 컴포넌트(`src/components`, `src/features`), 디자인 토큰(`src/styles/tokens.css`), 도메인 타입(`src/types/domain.ts`)을 공유하면서 **임대인용 / 임차인용 앱을 각각 빌드**할 수 있습니다.

## 1. 빌드 명령어

| 빌드 대상 | 명령어 | 출력 폴더 | 시작 경로 |
| :--- | :--- | :--- | :--- |
| 통합 (기존 자동 배포 · UT용) | `npm run build` | `dist/` | `/landlord` (또는 `VITE_PORTFOLIO=1` 시 `/start`) |
| **임대인 전용 앱** | `npm run build:landlord` | `dist/landlord/` | `/landlord` |
| **임차인 전용 앱** | `npm run build:tenant` | `dist/tenant/` | `/tenant/code` |

- `.env.landlord` (`VITE_APP_ROLE=landlord`, `VITE_APP_TITLE=다시비움 임대인`)
- `.env.tenant` (`VITE_APP_ROLE=tenant`, `VITE_APP_TITLE=다시비움 임차인`)

역할별 빌드에서는 `src/router.tsx`가 해당 역할의 라우트만 남기므로, 상대 역할 화면이 번들에 섞이지 않고 URL 직접 입력으로 넘어갈 수도 없습니다.

---

## 2. 토스 미니앱 (앱인토스) 연동 포인트

1. **WebView 정적 번들**: `npm run build:landlord` 또는 `npm run build:tenant` 결과물(`dist/landlord`, `dist/tenant`)을 각각 미니앱 프로젝트의 웹 빌드 산출물로 연결합니다.
2. **Safe-Area 적용 완료**: `index.html`에 `viewport-fit=cover`가 포함되어 `tokens.css`의 `--safe-top`, `--safe-bottom`이 상·하단 노치/내비게이션 바에 맞게 동작합니다.
3. **추가 연동 시 확인 사항**:
   - 토스 미니앱 SDK(`@apps-in-toss/web-framework` 등)를 붙일 때는 `src/pages/landlord/CameraPage.tsx`의 카메라 촬영 및 `SendLink.tsx`의 링크 공유를 네이티브 브리지로 연결하면 UX가 더 매끄럽습니다.
   - SPA 라우팅(`BrowserRouter`)을 쓰므로 미니앱 호스팅에서 모든 경로를 `index.html`로 fallback하도록 설정합니다.

---

## 3. 구글 플레이스토어 (Android) 배포 방법

### 방법 A. TWA (Trusted Web Activity / Bubblewrap) — 웹 배포가 이미 있을 때 가장 빠름
- 임대인용 도메인(예: `landlord.dasibium.app`)과 임차인용 도메인(예: `tenant.dasibium.app`)에 각각 `dist/landlord`, `dist/tenant`를 배포합니다.
- 각 도메인에 `manifest.webmanifest`와 `.well-known/assetlinks.json`을 두고 Bubblewrap으로 AAB를 생성해 서로 다른 패키지명(예: `com.dasibium.landlord`, `com.dasibium.tenant`)으로 플레이스토어에 등록합니다.

### 방법 B. Capacitor (네이티브 WebView 래핑) — 오프라인/카메라 권한 제어가 필요할 때
- `@capacitor/core`, `@capacitor/android`를 설치한 뒤 `capacitor.config.ts`에서 빌드 대상에 따라 `webDir`을 `'dist/landlord'` 또는 `'dist/tenant'`, `appId`를 각각 지정해 Android Studio에서 서명된 AAB를 빌드합니다.
