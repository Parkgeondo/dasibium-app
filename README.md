# Manyfast — 임대인 월세 관리 앱

Figma `oFSpZkLvC32dyUnKwHMVbo`(임대인 섹션 `1048:3148`)의 전체 플로우를
**TypeScript + 아토믹 디자인**으로 옮긴 앱.

```bash
npm run dev        # 개발 서버 (http://localhost:5173)
npm run typecheck  # 타입 검사
npm run check      # 라우트·화면 연결 검사 (죽은 버튼 찾기)
npm run test:db    # Supabase 스키마·RLS·RPC 자동 시험
npm run build      # 배포 번들
```

기본 진입은 `/landlord`(임대인). 임차인 앱은 `/tenant/code` → 코드 `ABC123`.
양쪽 모두 하단 **더보기 → 개발용**에서 역할을 바꿔 가며 볼 수 있다.

---

## 1. 구조

```
src/
  styles/       tokens.css · tokens.ts   ← Figma 변수 1:1
  types/        domain.ts                ← 도메인 타입
  data/         mock.ts · assets.ts      ← 확정 목업 값, 사진 경로
  store/        appStore.ts              ← 앱 상태 (zustand)
  components/
    atoms/      Text Button Chip Badge Field Icon Primitives
    molecules/  NavBar BottomBar Card BuildingCard PhotoGrid
                StandardNote BottomSheet
    organisms/  Dashboard ItemCard PinRow RoomMap CameraView SignaturePad
    templates/  ScreenLayout WizardLayout
  features/     room-draw · photos · chat · tenant-add · more
  pages/        landlord/ · tenant/
```

**규칙**

- 색·폰트 크기는 컴포넌트에 직접 쓰지 않는다. `<Text variant="T4_B">`와 CSS 변수만 쓴다.
- 화면(`pages/`)은 조직체를 조합만 한다. 로직은 훅과 스토어로 뺀다.
- 두 역할이 공유하는 화면은 `features/`에 두고 `role` prop 으로 가른다
  (사진 기록·사진 뷰어·채팅·더보기).

## 2. 디자인 토큰 — 3계층, Figma 변수 컬렉션과 1:1

`src/styles/tokens.css` 는 Figma 변수 컬렉션을 그대로 옮긴 세 층이다. 변수명은 Figma 경로의 케밥케이스.

| 층 | Figma 컬렉션 | CSS 예 |
|---|---|---|
| 1 Primitive | `Corner radius` · `Margin` · `Strock` · `Typography` | `--radius-12` `--margin-16` `--stroke-1` `--font-size-14` |
| 2 Semantic | `Color Modes` (임대인 / Prelude 두 모드) | `--brand-primary` `--text-brand` `--semantic-warning-text` `--label-brand-press` |
| 3 Component | `Component` (alias 만, 값 없음) | `--card-radius` `--button-fill-brand` `--input-height` `--chip-height` `--badge-radius` |

**규칙**
- 컴포넌트 CSS 는 3층(없으면 2층)만 쓴다. 1층 숫자 토큰(`--radius-12`)을 직접 쓰지 않는다.
- 값을 바꿀 땐 Figma 변수부터 바꾸고 코드를 따라 맞춘다. Figma 가 원본이다.
- 3층은 `:root` 와 `[data-role]` 두 곳에 선언돼 있다. `:root` 에만 두면 alias 가 :root 에서 굳어
  임차인 모드에서 `--brand-primary` 를 바꿔도 `--button-fill-brand` 가 오렌지로 남는다(겪은 함정).

**색상 모드** — `<div data-role="landlord|tenant">` 가 브랜드 계열 변수를 통째로 바꾼다.
임대인 오렌지 `#ff7119` / 임차인(Prelude) 파랑 `#1479cc`.

**대비 규칙(결정 8)** — 주황(`#ff7119`) 바탕 + 흰 글자는 브랜드 예외로 유지하고 굵기 700(Bold)으로 보완한다(진한 주황은 갈색으로 보여 채움에는 쓰지 않는다).
흰 배경 위 글자·링크·숫자 강조는 `--text-brand`를 쓴다 — 임대인 `#cc4e00`, 임차인 `#126cb6`(옅은 파랑/회색 배경에서 4.5:1 이상).
옅은 브랜드 바탕(`--brand-quaternary`) 위 글자(선택 칩·세그먼트 라디오 등)는 `--text-brand-on-tint`를 쓴다 — 임대인 `#b84600`(`#fbefe3` 위 4.74:1), 임차인 `var(--text-brand)`(`#126cb6`). 채움색으로는 쓰지 않는다.
어두운 바탕(`--bg-dark`) 위 브랜드 글자(`PhotoDetailScreen` `.memoDelete`, `PhotoMark` `.composerDelete`)는 대비가 높은 `--brand-primary`를 유지한다.
시맨틱 색도 같다 — 채움은 `--semantic-warning`, 글자는 `--semantic-warning-text`. 배지·`<Text color>` 는 이미 글자용을 쓴다.
`--text-disable`은 비활성 버튼(`:disabled`)에만 쓴다 — 읽어야 하는 보조·대기·비선택 글자는 `--text-tertiary`(옅은 바탕이면 `--text-secondary`)를 쓴다.

## 3. 이 앱의 시각 규칙 — Figma 원본에서 읽어온 값

> 이전 판에서는 "그림자·컬러 배지·필 칩을 빼고 구분선으로"라는 미니멀 규칙을 전 화면에 적용했었다.
> 그 피드백은 원래 **차감 근거 리스트 한 곳**에서 나온 것이었는데 앱 전체 규칙으로 확대한 탓에
> 원본과 크게 어긋났다. 지금은 Figma 원본을 기준으로 되돌렸다.

> 2026-09-17~18 다듬기(`D:\월세관리앱\refine\`)에서 아래 규칙을 확정했다. 결정 번호는 `refine/audit-2026-09-17.md` 와 메모리의 것.

**카드** (`molecules/Card`) — radius 는 두 값뿐 (결정 2), 그림자 없음 (결정 7)
- 대시보드·요약·세입자 카드: `--card-radius`(16) — 18 은 폐기
- 목록/항목 카드(`variant="list"`, ItemCard, PinRow, building-status-card): `--card-sm-radius`(12), 보더 `--card-border`
- 계약 만료 임박 카드(`.expiry`)는 다른 카드와 같은 흰 바탕(`--card-bg`) + 진한 이름(`--text-primary`)·보조 날짜(`--text-secondary`). 임대인 홈의 「새 입주 기록 시작하기」(`.start`)만 브랜드 주황 채움(`--brand-primary`) + 흰 글자로 강조한다
- 그림자는 `--shadow-float` 하나뿐이고 떠 있는 것(FAB·시트·토스트)에만 쓴다

**원상 복구 기준** (`molecules/StandardNote`)
- `--bg-quaternary` 틴트 박스, radius `--radius-8`, padding `12 8`
- 타이틀은 `--border-tertiary` 배경의 **알약**, 12 SemiBold
- 본문 14 Regular **Primary**

**상태 표시** (`atoms/Badge`) — 네 가지뿐 (결정 5). `StatusDot` 은 삭제했다
- Figma `상태 뱃지` Type=Info/Warning/Error/Success 와 1:1. `--badge-radius`(8), padding `4 8`, 12 SemiBold
- 배경은 `--tint-*`, 글자는 `--semantic-*-text` (틴트 위·흰 배경 위 모두 5:1 이상)
- 세입자 카드 D-day 알약은 **만료 30일 이내에만** 뜬다 (`derive.ddayLabel`)

**입력 폼** (`atoms/Field`) — 한 종류 (결정 3). `variant` prop 은 무시된다
- 라벨 14 SemiBold `--input-label`(Secondary) · gap 8 · 입력칸 `--input-height`(48) · radius 12 · 보더 `--input-border`(Border Secondary)
- 입력 글자는 **16** — iOS 가 16 미만 입력칸을 포커스하면 화면을 확대하기 때문
- 필수 누락은 CTA 를 비활성으로 막지 않는다. CTA 는 항상 눌리고, 누르면 `error` 가 그 필드 아래 뜨고 포커스가 간다
  (`Field` 가 `role="alert"` 와 `aria-describedby` 를 이어 준다)
- 금액은 `type="number"` 대신 `inputMode="numeric" pattern="[0-9]*"` + `affix="만원"`

**칩** (`atoms/Chip`) — 두 종류, 높이 44 (결정 4·9)
- `kind="filter"` = Figma `Tab Button`: 목록을 거르는 단일 선택. 선택 = **브랜드 채움 + 흰 글자** (네이비 채움 폐기)
- `kind="select"` = Figma `Selection Chip`: 값을 고르는 선택지. 기본 글자 Tertiary Bold, 선택 = 브랜드 틴트 + 브랜드 테두리 + `--text-brand-on-tint`
- 옛 `selection`·`brand` prop 은 `kind="select"` 로 읽힌다

**버튼** (`atoms/Button`) — Figma `Component 3` 과 같은 축
- `design` = brand / gray / lineGray / dashed / ghost. `size` = xl 52 / lg 48 / md 44 / sm 38 (`--button-height-*`). radius 12
- 브랜드 채움 버튼(`.brand`)·필터 선택 칩(`.filterOn`)·추가 버튼(`.fabLabel`)의 흰 글자는 크기와 무관하게 **굵기 700(Bold)** 으로 보완한다 (결정 8)
- 주 CTA(xl)는 글자 크기 **16**, 브랜드 채움이면 굵기 **700**
- 눌림은 `--button-fill-brand-press`(Label Color/Brand/Press), 비활성은 `--button-fill-brand-disabled` + `--button-text-disabled`(#8b91a0)
- 새로 만드는 동작("+ 항목추가")은 lineGray 의 **점선** 변형 `dashed`
- **크기는 자리로 정한다 (2026-09-27 정리)** — 같은 역할인데 크기가 제각각이던 곳을 이 표로 맞췄다
  | 자리 | 크기 | 예 |
  |---|---|---|
  | 하단 CTA 바 · 바텀시트 footer | xl 52 | 촬영하기, 다음으로, 메모 작성 "완료" |
  | 본문 섹션 안 전체폭 보조 | lg 48 (lineGray) | 입주 기록 확인하기, 사진찍고 작성하기 |
  | 확인 팝업(`ConfirmDialog`) | lg 48 두 개 | 취소 · 보내기 |
  | 헤더·인라인 작은 동작 | sm 38 | 공유, 편집/초기화/완료, 이의 채팅 "항목 추가하기" |
  | 빈 상태 가운데 한 개 | md 44 | EmptyState |
  - 버튼처럼 생긴 것을 `Pressable` 로 따로 그리지 말 것 — 공유 버튼이 그래서 Bold·36px 로 혼자 달랐다 (Figma `Title Bar` 도 같이 고침)
  - 지도 위 토글 칩(방 이름·방 고르기·층)은 버튼이 아니라 칩: `--chip-overlay-height` 32 한 값

**입력이 덜 됐다고 버튼을 막지 않는다 (2026-09-27)** — 누르면 빠진 자리에 빨간 인라인 오류 + 그 자리로 스크롤·포커스.
오류는 한 번 눌러 본 뒤에만 보이고 고치면 사라진다. 버튼 위 회색 안내(helper)는 폐기. 예: 임차인 최종 확인(`Sign.tsx`) 동의 체크박스
(`Checkbox invalid` → 테두리 `--input-border-error`, 문구 `--semantic-error-text`), Figma `08-1 … 동의 누락 안내` `2360:4167`.
예외: 권한·로딩·잠김·이미 보냄처럼 입력과 무관하게 못 하는 경우, 고를 게 0개인 "0개 삭제".
적용한 곳: 임차인 코드 입력(빈 칸만 오류색) · 항목 추가 요청 · 최종 확인 동의 · 이의 등록 시트 / 임대인 파손 판정 시트(사유·위치) · 퇴거 항목 저장(파손 확인인데 사진 0장) ·
카테고리 선택 · 위치 선택 · 새 항목/카테고리 만들기. 입력칸이 아닌 곳의 오류는 `InlineError`(atoms/Field) 한 줄.

**확인 팝업** (`molecules/ConfirmDialog`, Figma `Dialog` `2357:4090`) — 되돌릴 수 없는 동작 바로 앞에서만.
입력칸 없이 제목 16 + 설명 14 + 버튼 두 개. 열리면 포커스는 "취소"에 간다. 값은 `--dialog-*` 토큰.

**탭 영역과 글자 크기**
- 탭 가능한 것은 `--touch-target`(44) 이상. 보이는 건 작아도 히트 영역을 늘린다(시트 닫기 ✕, PinRow 삭제 ✕, DetailLink, 체크박스 행)
- 본문 글자는 **12 이상** (결정 10). PinRow 라벨 9/10 → 12
- 글자 단계는 크기 **5단계**·굵기 **3단계**만 쓴다(`src/styles/tokens.css`, `tokens.ts`, `Text.module.css`). 중첩 `b`/`strong` 의 900 굵기는 `global.css` 에서 `700` 으로 막는다.

  | 구분 | 허용 값 |
  |---|---|
  | 크기 (`--font-size-*`) | `12` · `14` · `16` · `20` · `32` |
  | 굵기 (`--font-weight-*`) | `400`(regular) · `600`(semibold) · `700`(bold) |
- 뒤로가기(`NavBar`)는 라우터 초기 진입(`location.key === 'default'`)이면 역할 홈으로 보낸다 — 딥링크·새로고침 직후 대비
- 목록이 비면 `molecules/EmptyState`(제목 + 설명 + 다음 행동 하나)를 보여준다. 채팅 목록·사진 기록에 붙어 있다

**3D 맵** (`organisms/RoomMap`)
- 345×195 그라디언트 카드(`#e6eff5 → #f4f7f9`, radius 12) 안에 191×168 렌더 이미지
- 핀은 16×20 **오렌지 물방울**이고, 방별 핀 개수는 방 이름표 옆 숫자로 표시한다(개수가 붙은 이름표는 불투명 `--bg-inverse` 바탕)
- `RoomToolsMap` 전체 보기에서 `steps`가 아니고 방 구획(`pieces`)이 있으며 번호 핀(`!dot`)이 **6개를 넘으면** 간추린 보기로 전환한다. 도면에는 파손·점·선택 핀만 띄우고, 방 이름표 옆에 번호 핀 개수(`count` 별도 필드)를 함께 표시한다. 아래 사진 줄(`RoomPinBar`)과 탭 개수는 전체 그대로이고, 사진 줄에서 고르면 그 핀이 도면에 나타나 펼쳐진다.

**타이틀 바** (`molecules/NavBar`)
- 좌우 슬롯 44×44(비어 있어도 자리 유지), 타이틀은 가운데 절대 배치 16 SemiBold
- 오른쪽 텍스트 동작("삭제"·"선택")은 14 Bold `--text-brand`. 공유 버튼은 Button sm(38)·lineGray 규격

**그 밖에 유지되는 원칙**
- 바텀시트는 "한 가지 결정"만. 필수 입력이 2개 이상이거나 스크롤이 필수면 페이지로 올린다
  (임차인 "이의 등록"이 그래서 시트가 아니라 페이지다).
- 파손 판정 단위는 항목이 아니라 **핀(위치)** 이다. 핀은 파손이 확인된 자리에만 존재한다.

**아이콘은 직접 그리지 않는다.** `public/icons/` 에 Figma 에서 내보낸 SVG 가 커밋돼 있고
`atoms/AssetIcon` 으로 쓴다. 새 아이콘이 필요하면 `get_design_context` 의 에셋 URL 에서 받아올 것.

## 4. 방 구조 그리기

`src/features/room-draw/` — `D:\월세관리앱\prototype\index.html` 의 알고리즘을 TS 로 옮긴 것.

```
geometry.ts  rdp → orthogonalize → quantize → cleanPolyline → processSketch
edit.ts      꼭짓점/변 잡기, ㄷ자 요철 만들기, 직교 유지 이동
render2d.ts  손그림·도면 캔버스 렌더
scene3d.ts   three.js — 바닥/벽/입구 쐐기/그림자/OrbitControls
RoomDrawer   5단계: 그리기 → 정리 → 다듬기 → 입구 → 3D
```

- three.js 는 **3D 단계에서만 lazy 로드**된다(별도 청크 ~590KB).
- 어떻게 그려도 막히지 않는다 — 면적이 안 나오면 `defaultPlan()` 기본 사각형으로 넘어간다.
- 모든 단계에서 헤더 뒤로가기가 **이전 단계**로 간다.

## 5. 목업 데이터

`src/data/mock.ts` 한 곳만 고치면 전 화면에 반영된다.
숫자가 서로 맞물려 있으니 한 곳만 고치지 말 것:

```
핀 단가 120,000 × 핀 3개 = 항목 합계 360,000 = 정산 차감액
보증금 50,000,000 − 360,000 = 반환 49,640,000
항목 3개 = 거실 2(사진 5) + 침실 1(사진 4) = 사진 9장
대시보드 22가구 · 수납률 91%
```

## 5-1. Figma 전수 대조 진행 상황

`docs/figma-map.md` 에 화면 55개의 node id 와 대응 파일이 있다.
아래는 **원본 코드를 `get_design_context` 로 읽어 값을 맞춘** 화면이다.

| 상태 | 화면 |
|---|---|
| ✅ | 01 홈 - 대시보드 `1879:3439` |
| ✅ | 03 입주 상태 기록 - 항목 목록 `1337:6071` |
| ✅ | 02 상태 기록 - 사진 등록 후 `1337:6506` |
| ✅ | 04 사진 기록 - 목록 / 선택 모드 `1337:6617` `1337:6661` |
| ✅ | 05 사진 자세히 보기 / 위치 카드 열림 `1032:4986` `1345:7711` |
| ✅ | 01 촬영 - 카메라 `1332:2939` |
| ✅ | 02 강조할 부분 체크 / 지정 후 `1332:3579` `1332:3646` |
| ✅ | 03 강조 메모 입력 `1332:3685` |
| ✅ | 06 퇴거 비교 - 항목 목록 `900:3444` |
| ✅ | 05 항목 상세 - 파손 판정 `1525:3879` |
| ✅ | 08 퇴거 정산 결과 · 공유 `1610:3297` |
| ✅ | 01/03 건물 목록 - 비어있음 / 등록 후 `900:1893` `900:1802` |
| ✅ | 02 건물 추가 - 정보 입력 `900:1859` |
| ✅ | 02 세입자 추가 - 이름·연락처 `900:1919` |
| ✅ | 03 세입자 추가 - 계약 조건 `900:1948` |
| ✅ | 04 세입자 추가 - 방 구조 선택 `900:2009` |
| ✅ | 05 세입자 목록 - 등록 후 `900:2080` |
| ✅ | 02 세입자 상세 - 입주 사진 후 `2088:3663`(요청 전) `900:3115`(작성 중) `2082:3431`(확인 완료) |
| ✅ | 01 확인 요청 보내기 `971:3718` |
| ✅ | 02 상태 기록 - 사진 등록 전 `1337:6448` |
| ✅ | 02-1 LH 표준 설명 시트 `1374:3286` `1375:3328` |
| ✅ | 03-1 카테고리 선택 `1424:3002` |
| ✅ | 04 위치 지정 / 촬영 완료 `1335:4744` `1335:4945` |
| ✅ | 05 위치 확인 시트 `1521:3298` |
| ✅ | 06 퇴거 비교 - 퇴실 사진 전 `900:3459` |
| ✅ | 05 세입자 목록 - 비어있음 `900:2043` |
| ✅ | 02 세입자 상세 - 입주 사진 전 `900:3080` |
| ✅ | 임차인 01 코드 입력 `900:2716` |
| ✅ | 임차인 02 홈 `1610:3779` |
| ✅ | 임차인 03 상태 기록 - 항목 목록 `1646:4149` |
| ✅ | 임차인 03-1 항목 추가 `989:2531` |
| ✅ | 임차인 04 항목 상세 / 이의 등록 후 `900:2847` `1695:3813` |
| ✅ | 임차인 05 이의 등록 `1689:3293` |
| ✅ | 임차인 07 사진 기록 / 자세히 보기 `1722:3195` `1722:3243` |
| ✅ | 임차인 07-1 이의 사진 첨부 시트 `1723:3430` |
| ✅ | 임차인 08 최종 확인 · 서명 `900:3021` |
| ✅ | 이의 대화 목록 / 상세 / 채팅 `995:2058` `1009:4471` `1014:2340` `1020:8183` |

사진 기록 화면은 4개 프레임(`1337:6617` `1037:10584` `1722:3195` `1337:6944`)이
같은 컴포넌트를 쓰므로 한 번에 반영된다.

남은 프레임은 `1845:5041`(최종 확인)처럼 **원본이 빈 더미**이거나,
이미 대조한 화면의 같은 상태를 다른 각도에서 그린 것이다.

### 원본이 서로 안 맞아 한쪽으로 통일한 곳

| 어디 | 원본 | 이 앱 |
|---|---|---|
| 퇴거 비교 항목 목록 | `900:3459`(전)엔 3D 맵이 있고 `900:3444`(후)엔 없다 | 다른 상태 기록 화면과 맞춰 **항상 표시** |
| 세입자 목록 탭바 | 3탭 / 4탭이 섞여 있다 | **4탭**으로 통일 |
| 세입자 목록 "등록 후" | 추가 버튼이 없어 흐름이 막힌다 | 목록 끝에 **점선 추가 카드** |
| LH 표준 배지 | 채운 브랜드+i / 틴트 배경 두 가지 | **채운 브랜드 + i**(3개 중 2개) |
| 위치 지정 시트 | 안내 문구 없음 | 원본대로 **문구 없음** |
| 입주 기록 요약 | 세 상태 프레임 모두 기록 일시·사진 수 두 줄뿐 | "기록 상태 · 기록 완료" 알약을 **뺐다**(확인 상태 블록과 역할이 겹친다) |

### 임차인 확인 상태는 세 단계다

세입자 상세 아래쪽 "임차인 확인 상태" 블록 하나가 단계에 따라 세 모습으로 바뀐다
(`Tenant.confirm.stage`, `store/appStore.ts` 의 `setConfirmStage`).

| 단계 | Figma | 화면 | 어떻게 넘어가나 |
|---|---|---|---|
| `none` 요청 전 | `2088:3663` | 배지·날짜 없음, "확인 요청 보내기" 열림 | **세입자는 전부 여기서 시작**한다 (`newConfirm()`) |
| `sent` 작성 중 | `900:3115` | 파란 "상태 작성 중" + "…에 링크를 보냈어요" | 확인 요청 보내기(`971:3718`)의 CTA |
| `done` 확인 완료 | `2082:3431` | 초록 "확인 완료" + "…에 확인을 마쳤어요", 버튼 잠김 | 임차인 앱 최종 확인(`pages/tenant/Sign.tsx`)의 "동의하기" |

**임차인 이의 화면 (`DisputeDetail`, 2026-09-27 다듬음)** — 지도·계약 정보 아래 요약 한 줄("이의 3건" / "항목 추가 요청 1건", 금액은 빼기로 함), 방마다 흰 카드 한 장 + 1px 구분선 행(사진 52 · 항목명 · 판정 사유 2줄 · 날짜, 금액 없음), 건수는 회색 알약 대신 "2건" 글자, 안 읽음은 `UnreadDot`. 예전 시연용 가짜 4번 핀은 뺐다. `ReasonCard` 는 정산 화면 전용으로 남김.

**퇴거 정산 공유 → 임차인 (2026-09-27)** — 정산 화면 "임차인에게 내용 공유하기" → 공유하기 누르면 대화방에 정산 카드(`ChatMessage.settle`: 보증금·차감·돌려받을 금액·건수). 카드 → 임차인 `/tenant/settle`(같은 `Settle` 화면을 `role="tenant"` 로 — "돌려받을 보증금", 하단 문의하기·확인했어요), 임대인 쪽 카드 → `/landlord/settle`.

**입주 기록 공유 → 표시 (2026-09-27)**
- 공유할 때 항목마다 새로 들어온 사진(`addedRefs`)·기준 변경 여부를 채팅 공유 카드에 싣고, `RecordShare.addedIds` 에 이번에 처음 보낸 항목을 남긴다.
- **공유 카드에서 항목을 눌러 들어올 때만** 라우터 state(`shareFocus`, `hooks/useShareFocus`)로 바뀐 사진에 브랜드 테두리·앞으로 당김, 기준이 바뀌었으면 기준 블록 테두리, 도면은 바뀐 자리만 또렷하게. 헤더 아래 안내 줄은 두지 않는다(사용자 결정). **새로 공유된 항목도 수정 항목과 같은 테두리**(사진 전부)로 통일 — 이때는 N 을 빼서 표시가 겹치지 않게. 목록·세입자 카드로 들어오면 state 가 없어 표시 없음.
- **3D 도면의 핀·점은 허공에 뜨지 않는다** (`RoomScene` `snapToSurface`): 가까운 벽(1.6칸 이내)의 **기본 시점(`viewFace`, 현관 정면)에서 보이는 쪽 면**에 붙이고(높이 유지), 벽에서 멀거나 낮으면 바닥(h=0). 이름표·2층(h>1)은 그대로.
- **새로 들어온 사진 표시** (`atoms/NewDot` — 안 읽음 점과 같은 빨간 6px + 흰 2px 점 — 썸네일·핀 모서리와 **카드 이름 글씨 오른쪽 위**(글자 대신, 뜻은 aria-label), 규칙 `freshPhotoRefs`, 사진 단위): 임대인은 **앱에서 직접 찍어 추가했고 아직 공유 안 한 사진만**(`Tenant.freshPhotos`, `commitDraft` 가 쌓고 `shareRecord` 가 비움) → 점 뜻 "기록 추가한 항목". 임차인은 최근 공유에서 처음 받은 항목의 사진 → "새로 공유됨". 썸네일·번호 핀 오른쪽 위 점, 도면 점은 링. "N" 배지는 촌스럽다는 의견으로 폐기(Mobbin: Shazam "Recently found" 글자, eBay "added" 한 줄 — 배지 대신 글자·점).
- 공유 카드는 줄마다 색 알약 대신 머리줄 요약("새 항목 4 · 수정 2") + 항목 사진 40px + 한 줄 설명(새 항목은 "새 항목 · 사진 4장"), 3줄 넘으면 "나머지 N개 보기".

**임차인이 확인을 마치면(`done`) 입주 기록이 잠긴다** (`recordLocked` in `data/derive.ts` = `confirm.stage === 'done'`).
확인 대기(`sent`) 중에는 아직 고칠 수 있다. 확인 요청을 보낼 때 `ConfirmDialog` 로 "임차인이 확인을 마치면 입주 기록을 더 이상 수정할 수 없습니다" 를 미리 알린다.
잠기면 기록 목록·항목 상세·사진 기록이 읽기 전용이 된다(안내 띠는 두지 않는다 — 사용자 결정) — 항목 추가 FAB·촬영·＋칸·기준 편집·사진 선택 삭제가 사라지고
"사진찍고 작성하기" 는 비활성. 편집 화면 라우트(records/new·camera·mark·memo·category·position)는 `RecordEditGuard` 가 목록으로 돌려보낸다.
Figma: `01-1 … 잠금 확인 팝업` `2357:4123` · `03-2 … 잠김 (임차인 확인 완료 후)` `2357:4305` · `02-3 … 잠김 (임차인 확인 완료 후)` `2357:4550`.
목업에서 확인 완료 상태인 세입자는 t4 — 잠긴 모습은 그 세입자로 본다.

UT 때 단계만 따로 옮겨 보려면 **더보기 → 개발용 → "임차인 확인 상태 넘기기"** 를 누른다
(요청 전 → 작성 중 → 확인 완료 → 다시 요청 전 로 순환).
목업 세입자는 저장하지 않으므로(5. 목업 데이터) **새로고침하면 요청 전으로 돌아간다.**

## 5-2. 3D 맵은 그림이 아니라 진짜 3D다

화면마다 붙는 345×195 맵은 Figma 의 렌더 PNG 가 아니라 **three.js 로 세운 도면**이다
(`components/organisms/RoomMap.tsx` → `RoomScene.tsx` → `features/room-draw/scene3d.ts`).

- **끌면 돌아간다.** 작은 카드라 확대·이동은 막고 회전만 연다.
- **핀은 도면의 좌표에 붙어 있다.** 매 프레임 three.js 가 핀의 화면 좌표를 알려주고,
  DOM 마커가 그 자리로 옮겨 간다. 그래서 돌려도 핀이 벽을 따라 같이 움직인다.
  (마커를 3D 안에 넣지 않은 건 브랜드 색·글꼴을 CSS 로 그대로 쓰기 위해서다)
- **three.js 는 초기 번들에 없다.** `RoomMap` 이 lazy 로 불러오며, 받아 오는 동안에는
  기존 렌더 PNG 를 그대로 보여준다. WebGL 을 못 쓰는 환경에서도 PNG 로 남는다.
- **가만히 있으면 그리지 않는다.** 돌리는 동안과 크기가 바뀔 때만 렌더한다.
- 방 모양은 `mock.ts` 의 `DEFAULT_ROOM` 이고, 사용자가 직접 그린 방(`drawnRoom`)이
  있으면 그쪽을 쓴다. 방 구조 그리기 5단계의 3D 확인과 **같은 씬 코드**를 공유하며,
  `preset`(`'card'` / `'editor'`)으로 밝기·바닥 무늬·조작 범위만 나눈다.

핀 좌표는 Figma 가 카드(345×195) 기준 %로 찍어 둔 값이라, 렌더 이미지가 차지하던
191×168 영역을 거쳐 도면 좌표로 환산한다(`RoomMap.tsx` 의 `toPlanFraction`).

### 방 도구(RoomToolsMap)의 방 버튼
- 항목 화면(임대인 기록 상세·임차인 상태 확인·퇴실 항목)은 **그 항목 핀이 있는 방만** 버튼으로 보여 준다. 퇴실 항목의 '자리 고르기' 탭만 집 전체 방(`roomSource="house"`).
- 방 버튼은 하나씩 떨어진 흰 알약으로 지도 오른쪽에 세로로 쌓는다. 넘치면 세로 스크롤(목록 높이는 지도 카드 높이를 따라가 카드를 늘이면 더 보이고 흐림도 다시 잰다) — 손가락·휠·마우스 끌기 모두 되고, 가려진 쪽(위/아래) 끝은 버튼이 투명해지며 흐려진다.

## 6. 데이터에 대하여

**이 앱의 목적은 디자인 재현이므로 데이터는 더미다.** 문구·금액·날짜는 Figma 에 적힌 값을
그대로 옮겨 두었고, 숫자끼리 아귀가 맞는지는 따지지 않는다(원본에도 안 맞는 곳이 있다).
바꾸고 싶으면 `src/data/mock.ts` 한 파일만 고치면 전 화면에 반영된다.

한 군데만 예외로 색을 다르게 뒀다.

| 어디 | 원본 | 이 앱 | 왜 |
|---|---|---|---|
| 건물 추가 화면 버튼 색 | 파랑 | **오렌지** | 임대인 전용 화면인데 임차인(Prelude) 모드 색이 새어 든 것으로 보인다. 이 앱은 역할별로 브랜드 색을 관리하므로 임대인 화면은 오렌지로 둔다 |

> 참고: Figma 파일의 **입주 상태 기록·퇴거 정산 섹션도 변수 모드가 Prelude(파랑)** 라서
> `get_design_context` 로 읽으면 브랜드 색이 `#1479cc` 로 나온다. 색상값이 아니라
> **브랜드 변수**로 받아 `data-role` 이 정하게 했으므로 임대인 화면은 오렌지로 렌더링된다.

## 7. Figma 가 아직 없어서 임시로 만든 화면

직접 보고 고칠 수 있게 최소 구성으로만 만들어 뒀다.

| 화면 | 파일 | 상태 |
|---|---|---|
| 더보기 (임대인·임차인) | `features/more/MoreScreen.tsx` | 원본 없음. 프로필 + 설정 목록 + 개발용(역할 전환·임차인 확인 상태 넘기기·초기화) |
| 방 구조 확인(도면 사진 경로) | `pages/landlord/RoomFromPhoto.tsx` | 촬영한 사진 확인만. 도면 인식은 없음 |
| 검색 (건물 목록·세입자 목록) | `molecules/SearchBox.tsx` · `utils/search.ts` · `hooks/useSearchQuery.ts` | 원본은 자리표시만. 치는 대로 목록을 거른다 — 건물 목록은 건물 이름 + 세입자 이름·호수(세입자는 건물별로 묶음), 세입자 목록은 이름·호수(칩과 함께 걸림). 초성 검색 가능, 검색어는 `?q=` 에 남아 뒤로 와도 유지 |
| 모션 가이드 (개발용) | `pages/landlord/MotionGuide.tsx` | 원본 없음. 움직임 설정값 표 + 눌러 보기. 9절 참고 |
| 임차인 서명 패드 | `pages/tenant/Sign.tsx` | 원본(`900:3021`)은 "동의하기"까지만 그려져 있다. 동의 2개를 모두 체크하면 서명 패드가 열리도록 뒀다 |

그 밖에 "아직 준비 중인 화면이에요" 토스트가 뜨는 자리는 원본에서도 더미인 진입점이다
(계약 만료 임박 카드, 박민식 외 세입자 상세 등).

## 8. 남은 것

- 실제 API·인증 연결 (지금은 전부 목업 + localStorage)
- 카메라는 HTTPS(또는 localhost)에서만 열린다. 권한이 막히면 파일 선택으로 대체된다.
- 전 화면 픽셀 대조는 하지 않았다 — 표본으로 홈·상태 기록·퇴거 판정·정산·서명·채팅을 확인했다.
- 이미지는 `public/images/` — 목업 사진은 `photos/<항목>/in-N·out-N.jpg`, 화면 그림은 `ui/`. 같은 이름으로 덮어쓰면 바뀐다. 자리별로 무엇을 찍어야 하는지·지금 사진의 문제는 `public/images/README.md`.

## 9. 모션 — 움직임 설정값은 `src/styles/motion.css` 한 곳

**눈으로 보면서 고치기**: 더보기 → 개발용 → **모션 가이드** (`/landlord/dev/motion`).
실제 값을 CSS 에서 읽어 보여 주고, 누름·화면 전환·시트·토스트·목록을 눌러서 확인할 수 있다. "느리게 보기 ×5" 로 천천히 볼 수 있다.
`motion.css` 를 고치고 저장하면 그 화면의 숫자와 움직임이 바로 바뀐다.

### 구조 — 누가 무엇을 맡나

| 맡는 것 | 파일 | 쓰는 법 |
|---|---|---|
| 설정값(토큰) · 키프레임 · 움직임 규칙 전부 | `styles/motion.css` | 값은 여기서만 고친다 |
| 누름 반응 | `atoms/Pressable` | `<button>` 대신 `<Pressable feedback="card">`. Button·Chip 도 안에서 이걸 쓴다 |
| 목록 차례 등장 | `molecules/Stagger` | 목록을 `<Stagger className={styles.list}>` 로 감싼다. 뒤로 돌아왔을 땐 안 움직인다 |
| 화면 전환 | `templates/ScreenLayout` | 자동. 앞으로=오른쪽에서, 뒤로=왼쪽에서, 탭 이동·첫 화면·replace=페이드 |
| 바텀시트 오르내림 | `molecules/BottomSheet` | 자동. 닫힐 때도 내려가는 움직임이 끝난 뒤에 사라진다 |
| 토스트 | `atoms/Primitives` 의 `Toast` | 자동 |
| 토큰 설명 목록(가이드 화면용) | `styles/motion.ts` | 토큰을 더하면 여기도 한 줄 |

컴포넌트는 **data 속성만 붙이고**(`data-press` · `data-stagger` · `data-enter` · `data-motion`), 움직임 규칙은 전부 `motion.css` 에 있다.

화면 안에서 새로 생기는 것에 붙이는 `data-motion` 값 (2026-10-09 추가):

| 값 | 움직임 | 어디에 |
|---|---|---|
| `reveal` | 8px 아래에서 떠오름 (`--reveal-duration` base 180) | 선택하면 열리는 칸(4명 이상 → 몇 명인가요?), 입력 오류 문구(Field·InlineError 자동), 아코디언 본문, 파손·이의 블록, 새 채팅 메시지 |
| `fade` | 제자리 페이드 | 검색 지우기(×), 새 메시지 구분선, 빈 화면 안내, "위치 보기" 칩 |
| `pop` | 0.96 → 1 커지며 페이드 | 메모 말풍선·메모 입력창, 선택 모드 체크 동그라미 |
| `grow` | 왼쪽부터 차오름 (`--progress-duration`) | 건물 카드 점유 막대 |

- 펼침 화살표는 아이콘을 바꾸지 말고 `AssetIcon rotate` 로 돌린다 — AssetIcon 에 transform 전환이 있다.
- 사용자가 지금 누른 반응(아코디언 펼침)은 `<Stagger>`(뒤로 온 화면에선 안 움직임) 대신 `data-stagger=""` 를 직접 붙인다.
- `prefers-reduced-motion` 이면 시간뿐 아니라 지연·반복도 없앤다 (motion.css 맨 끝).
`*.module.css` 안에서 공용 키프레임 이름을 부르면 CSS Modules 가 이름을 바꿔 버려 조용히 안 돈다 — 그래서 한 곳에 모았다.

### 3계층 (tokens.css 와 같은 방식)

- **1층 Primitive** — `--duration-80/120/180/240/320`, `--easing-standard/decelerate/accelerate/sheet`, `--distance-8/24`
- **2층 Semantic** — 앱 전체 빠르기·느낌. 여기 한 줄을 바꾸면 그걸 쓰는 움직임이 다 같이 바뀐다
- **3층 Component** — 컴포넌트별 값. 한 가지 움직임만 바꾸고 싶을 때

| 2층 | 값 | 어디에 |
|---|---|---|
| `--motion-instant` | 80ms | 손가락에 바로 붙는 반응 (눌림) |
| `--motion-fast` | 120ms | 색·테두리 상태 변화, 입력칸 포커스 |
| `--motion-base` | 180ms | 페이드, 스크림, 작은 요소 등장 |
| `--motion-slow` | 240ms | 화면 전환, 눌림 복귀, 토스트, 목록, 시트 닫힘, 진행 막대 |
| `--motion-slower` | 320ms | 바텀시트 열림 |
| `--motion-ease-move` | `cubic-bezier(0.2, 0, 0, 1)` | 화면 안에서 자리를 옮길 때 |
| `--motion-ease-enter` | `cubic-bezier(0, 0, 0, 1)` | 들어올 때 |
| `--motion-ease-exit` | `cubic-bezier(0.3, 0, 1, 1)` | 나갈 때 |
| `--motion-ease-sheet` | `cubic-bezier(0.32, 0.72, 0, 1)` | 시트 열림 |

| 3층 | 값 | 설명 |
|---|---|---|
| `--press-in-duration` / `--press-out-duration` | instant 80 / slow 240 | 누르면 빨리 줄고, 떼면 천천히 돌아온다 |
| `--press-scale-button` | 0.97 | Button · FAB · 공유 |
| `--press-scale-card` | 0.98 | 건물·세입자·항목 카드, 사진 칸 (클수록 덜 줄인다) |
| `--press-scale-chip` | 0.95 | 칩 · 하단 탭 · 세그먼트 |
| `--press-scale-icon` | 0.88 | 뒤로가기 · 닫기 · 셔터 · 핀 |
| `--press-dim-opacity` | 0.55 | 글자 링크 · 목록 줄 · 펼침 제목은 크기 대신 흐려진다 |
| `--state-duration` | fast 120 | 누름·선택으로 색/테두리가 바뀌는 시간 |
| `--screen-duration` / `--screen-shift` | slow 240 / 24px | 화면이 옆에서 밀려 들어오는 시간·거리 |
| `--screen-fade-duration` | base 180 | 탭 이동·첫 화면의 페이드 |
| `--sheet-in-duration` / `--sheet-out-duration` | slower 320 / slow 240 | 시트 열림 / 닫힘 |
| `--scrim-duration` | base 180 | 시트 뒤가 어두워지는 시간 |
| `--toast-duration` / `--toast-shift` | slow 240 / 8px | 토스트가 위에서 내려오는 시간·거리 |
| `--list-duration` / `--list-shift` / `--list-step` | slow 240 / 8px / 40ms | 목록 한 줄이 떠오르는 시간·거리, 줄마다 늦어지는 간격(7번째부터는 같이) |
| `--compare-in-duration` / `--compare-out-duration` / `--compare-step` / `--compare-scale-from` | slow 240 / fast 120 / 80ms / 0.6 | 위치 표시 핀 후보: 고르면 선 → 화살촉 → 지금 사진 순서로 나타나고, 풀면 바로 사라진다 |
| `--cta-reveal-duration` / `--cta-reveal-ease` | slow 240 / enter | 보는 도중 아래 버튼이 새로 생길 때(파손·이의를 처음 적었을 때) 아래에서 살짝 떠오른다 |
| `--field-focus-duration` | fast 120 | 입력칸·검색창 포커스 링 |
| `--progress-duration` | slow 240 | 진행 막대 |

### 알아 둘 것

- 누름은 `transform` 이 아니라 **`scale` 속성**으로 준다 — translate 로 자리를 잡은 요소(핀, FAB 메뉴)와 부딪히지 않게.
- 자기 `transition` 을 따로 가진 컴포넌트(Button · Chip · FAB 메뉴)는 끝에 `var(--press-transition)` 을 덧붙여야 누름이 부드럽다.
- "동작 줄이기"(prefers-reduced-motion)를 켠 기기에서는 `global.css` 가 모든 움직임을 사실상 끈다.
- 아직 토큰으로 안 옮긴 곳: 사진 표시 화면의 확대(`PhotoMark.module.css`), 버튼 로딩 점(`Button.module.css`). 화면마다 하나뿐인 움직임이라 그대로 뒀다.
