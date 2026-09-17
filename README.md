# Manyfast — 임대인 월세 관리 앱

Figma `oFSpZkLvC32dyUnKwHMVbo`(임대인 섹션 `1048:3148`)의 전체 플로우를
**TypeScript + 아토믹 디자인**으로 옮긴 앱.

```bash
npm run dev        # 개발 서버 (http://localhost:5173)
npm run typecheck  # 타입 검사
npm run check      # 라우트·화면 연결 검사 (죽은 버튼 찾기)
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

**대비 규칙(결정 8)** — 오렌지는 흰 배경에서 2.75:1 이라 **글자로는 쓰지 않는다**.
채움(버튼·FAB·배지 배경)은 `--brand-primary`, 흰 배경 위 글자·링크·숫자 강조는 `--text-brand`(#cc4e00, 4.5:1).
시맨틱 색도 같다 — 채움은 `--semantic-warning`, 글자는 `--semantic-warning-text`. 배지·`<Text color>` 는 이미 글자용을 쓴다.

## 3. 이 앱의 시각 규칙 — Figma 원본에서 읽어온 값

> 이전 판에서는 "그림자·컬러 배지·필 칩을 빼고 구분선으로"라는 미니멀 규칙을 전 화면에 적용했었다.
> 그 피드백은 원래 **차감 근거 리스트 한 곳**에서 나온 것이었는데 앱 전체 규칙으로 확대한 탓에
> 원본과 크게 어긋났다. 지금은 Figma 원본을 기준으로 되돌렸다.

> 2026-09-17~18 다듬기(`D:\월세관리앱\refine\`)에서 아래 규칙을 확정했다. 결정 번호는 `refine/audit-2026-09-17.md` 와 메모리의 것.

**카드** (`molecules/Card`) — radius 는 두 값뿐 (결정 2), 그림자 없음 (결정 7)
- 대시보드·요약·세입자 카드: `--card-radius`(16) — 18 은 폐기
- 목록/항목 카드(`variant="list"`, ItemCard, PinRow, building-status-card): `--card-sm-radius`(12), 보더 `--card-border`
- 계약 만료 임박은 **브랜드 오렌지로 꽉 채운 카드** — 화면당 하나만
- 그림자는 `--shadow-float` 하나뿐이고 떠 있는 것(FAB·시트·토스트)에만 쓴다

**원상 복구 기준** (`molecules/StandardNote`)
- `--bg-quaternary` 틴트 박스, radius `--radius-8`, padding `12 8`
- 타이틀은 `--border-tertiary` 배경의 **알약**, 12 Medium
- 본문 14 Regular **Primary**

**상태 표시** (`atoms/Badge`) — 네 가지뿐 (결정 5). `StatusDot` 은 삭제했다
- Figma `상태 뱃지` Type=Info/Warning/Error/Success 와 1:1. `--badge-radius`(8), padding `4 8`, 12 SemiBold
- 배경은 `--tint-*`, 글자는 `--semantic-*-text` (틴트 위·흰 배경 위 모두 5:1 이상)
- 세입자 카드 D-day 알약은 **만료 30일 이내에만** 뜬다 (`derive.ddayLabel`)

**입력 폼** (`atoms/Field`) — 한 종류 (결정 3). `variant` prop 은 무시된다
- 라벨 14 Medium `--input-label`(Secondary) · gap 8 · 입력칸 `--input-height`(48) · radius 12 · 보더 `--input-border`(Border Secondary)
- 입력 글자는 **16** — iOS 가 16 미만 입력칸을 포커스하면 화면을 확대하기 때문
- 필수 누락은 CTA 를 비활성으로 막지 않는다. CTA 는 항상 눌리고, 누르면 `error` 가 그 필드 아래 뜨고 포커스가 간다
  (`Field` 가 `role="alert"` 와 `aria-describedby` 를 이어 준다)
- 금액은 `type="number"` 대신 `inputMode="numeric" pattern="[0-9]*"` + `affix="만원"`

**칩** (`atoms/Chip`) — 두 종류, 높이 44 (결정 4·9)
- `kind="filter"` = Figma `Tab Button`: 목록을 거르는 단일 선택. 선택 = **브랜드 채움 + 흰 글자** (네이비 채움 폐기)
- `kind="select"` = Figma `Selection Chip`: 값을 고르는 선택지. 기본 글자 Tertiary Bold, 선택 = 브랜드 틴트 + 브랜드 테두리 + `--text-brand`
- 옛 `selection`·`brand` prop 은 `kind="select"` 로 읽힌다

**버튼** (`atoms/Button`) — Figma `Component 3` 과 같은 축
- `design` = brand / gray / lineGray / dashed / ghost. `size` = xl 52 / lg 48 / md 44 / sm 38 (`--button-height-*`). radius 12
- 주 CTA(xl)의 글자는 **16 SemiBold(Title/T4_B)** — 오렌지 위 흰 글자(2.75:1)를 브랜드 예외로 두는 대신 크기로 보완한다 (결정 8)
- 눌림은 `--button-fill-brand-press`(Label Color/Brand/Press), 비활성은 `--button-fill-brand-disabled` + `--button-text-disabled`(#8b91a0)
- 새로 만드는 동작("+ 항목추가")은 lineGray 의 **점선** 변형 `dashed`

**탭 영역과 글자 크기**
- 탭 가능한 것은 `--touch-target`(44) 이상. 보이는 건 작아도 히트 영역을 늘린다(시트 닫기 ✕, PinRow 삭제 ✕, DetailLink, 체크박스 행)
- 본문 글자는 **12 이상** (결정 10). PinRow 라벨 9/10 → 12
- 뒤로가기(`NavBar`)는 라우터 초기 진입(`location.key === 'default'`)이면 역할 홈으로 보낸다 — 딥링크·새로고침 직후 대비
- 목록이 비면 `molecules/EmptyState`(제목 + 설명 + 다음 행동 하나)를 보여준다. 채팅 목록·사진 기록에 붙어 있다

**3D 맵** (`organisms/RoomMap`)
- 345×195 그라디언트 카드(`#e6eff5 → #f4f7f9`, radius 12) 안에 191×168 렌더 이미지
- 핀은 16×20 **오렌지 물방울**, 개수 배지는 25px **어두운 원**(#202024) — 둘은 다른 에셋이다
- 핀 좌표는 `ROOM_COUNT_BADGE` 와 `damagePins` 의 x/y 에 원본 값 그대로 들어 있다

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
| 검색 (건물 목록) | `molecules/BuildingCard.tsx` 의 `SearchBox` | 자리표시. 누르면 안내 문구만 |
| 임차인 서명 패드 | `pages/tenant/Sign.tsx` | 원본(`900:3021`)은 "동의하기"까지만 그려져 있다. 동의 2개를 모두 체크하면 서명 패드가 열리도록 뒀다 |

그 밖에 "아직 준비 중인 화면이에요" 토스트가 뜨는 자리는 원본에서도 더미인 진입점이다
(계약 만료 임박 카드, 박건도 외 세입자 상세 등).

## 8. 남은 것

- 실제 API·인증 연결 (지금은 전부 목업 + localStorage)
- 카메라는 HTTPS(또는 localhost)에서만 열린다. 권한이 막히면 파일 선택으로 대체된다.
- 전 화면 픽셀 대조는 하지 않았다 — 표본으로 홈·상태 기록·퇴거 판정·정산·서명·채팅을 확인했다.
- 이미지는 `public/images/` 의 목업 15장. 실제 사진으로 바꾸려면 같은 파일명으로 덮어쓰면 된다.
