# Figma 화면 지도

파일 `oFSpZkLvC32dyUnKwHMVbo` · 임대인 섹션 `1048:3148` 기준 (2026-09-12 확인).

> **주의**: 이 파일은 협업 편집 중이라 node id 가 세션마다 바뀐다.
> 다시 작업할 때는 `get_metadata` 로 먼저 재확인할 것.

각 행의 `→` 는 이 앱에서 대응하는 파일이다.

## 900:1801 건물 추가
| node | 화면 | → |
|---|---|---|
| `900:1893` | 01 건물 목록 - 비어있음 | `pages/landlord/BuildingList.tsx` (빈 상태) |
| `900:1859` | 02 건물 추가 - 정보 입력 | `pages/landlord/BuildingAdd.tsx` |
| `900:1802` | 03 건물 목록 - 등록 후 | `pages/landlord/BuildingList.tsx` |

## 900:1918 계약 추가
| node | 화면 | → |
|---|---|---|
| `900:2043` | 01 세입자 목록 - 비어있음 | `pages/landlord/TenantList.tsx` (빈 상태) |
| `900:1919` | 02 세입자 추가 - 이름·연락처 | `pages/landlord/TenantAddName.tsx` |
| `900:1948` | 03 세입자 추가 - 계약 조건 | `pages/landlord/TenantAddContract.tsx` |
| `900:2009` | 04 세입자 추가 - 방 구조 선택 | `pages/landlord/RoomChoice.tsx` |
| `900:2080` | 05 세입자 목록 - 등록 후 | `pages/landlord/TenantList.tsx` |

## 1337:5028 입주 상태 기록
| node | 화면 | → |
|---|---|---|
| `1337:6448` | 01 상태 기록 - 사진 등록 전 | `pages/landlord/RecordItemDetail.tsx` (빈 상태) |
| `1337:6506` | 02 상태 기록 - 사진 등록 후 | `pages/landlord/RecordItemDetail.tsx` |
| `1374:3286` | 02-1 상태 기록 - LH 표준 설명 시트 | `molecules/StandardNote` + `BottomSheet` |
| `1337:6071` | 03 입주 상태 기록 - 항목 목록 | `pages/landlord/RecordList.tsx` |
| `1337:6617` | 04 사진 기록 - 목록 | `features/photos/PhotoLibraryScreen.tsx` |
| `1337:6661` | 04-1 사진 기록 - 선택 모드 | 같음 (선택 모드) |
| `1032:4986` | 05 사진 자세히 보기 | `features/photos/PhotoDetailScreen.tsx` |
| `1345:7711` | 05-1 사진 자세히 보기 - 위치 카드 열림 | 같음 (미니맵 열림) |

## 900:2617 홈
| node | 화면 | → |
|---|---|---|
| `1879:3439` | 01 홈 - 대시보드 (소제목 그룹핑) | `pages/landlord/Home.tsx` |
| `995:2058` | 02 임차인 대화 목록 | `pages/landlord/ChatList.tsx` |
| `1009:4471` | 03 임차인 이의 상세 - 이의 목록 | `pages/landlord/DisputeDetail.tsx` |
| `1010:4769` | 03-1 임차인 이의 상세 - 계약 정보 펼침 | 같음 (아코디언 열림) |
| `1014:2340` | 04 이의 채팅 (임대인) | `features/chat/ChatScreen.tsx` |

## 900:3079 세입자 상세 화면
| node | 화면 | → |
|---|---|---|
| `900:3080` | 01 세입자 상세 - 입주 사진 전 | `pages/landlord/TenantDetail.tsx` (빈 상태) |
| `900:3115` | 02 세입자 상세 - 입주 사진 후 | `pages/landlord/TenantDetail.tsx` |

## 1332:2938 부분 사진찍는 화면
| node | 화면 | → |
|---|---|---|
| `1332:2939` | 01 촬영 - 카메라 | `pages/landlord/CameraPage.tsx` |
| `1332:3493` | 01-1 촬영 - 카메라 (대안) | 같음 |
| `1332:3579` | 02 강조할 부분 체크 | `pages/landlord/PhotoMark.tsx` |
| `1332:3646` | 02-1 강조할 부분 체크 - 영역 지정 후 | 같음 (표시 있음) |
| `1332:3685` | 03 강조 메모 입력 | `pages/landlord/PhotoMemo.tsx` |
| `1424:3002` | 04 카테고리 선택 | `pages/landlord/CategoryPick.tsx` |
| `1335:4744` | 05 위치 지정 (방 구조) | `pages/landlord/PositionPick.tsx` |
| `1335:4945` | 06 촬영 완료 - 추가됨 | `RecordItemDetail` 복귀 + 토스트 |
| `1337:6944` | 07 사진 기록 - 목록 | `features/photos/PhotoLibraryScreen.tsx` |

## 900:3443 퇴거 비교 및 정산
| node | 화면 | → |
|---|---|---|
| `900:3459` | 01 퇴거 비교 - 항목 목록 (퇴실 사진 전) | `pages/landlord/ExitList.tsx` |
| `1370:8498` | 02 항목 상세 - 구버전 (항목 단위 판정) | (폐기 · 참고용) |
| `1521:2955` | 03 항목 상세 - 파손 판정 전 (핀 미확인) | `pages/landlord/ExitItem.tsx` |
| `1521:3298` | 04 항목 상세 - 위치 확인 시트 열림 | 같음 (바텀시트) |
| `1525:3879` | 05 항목 상세 - 파손 판정 완료 | 같음 (판정 후) |
| `900:3444` | 06 퇴거 비교 - 항목 목록 (퇴실 사진 후) | `pages/landlord/ExitList.tsx` |
| `1037:10584` | 07 사진 기록 - 목록 | `features/photos/PhotoLibraryScreen.tsx` |
| `1037:10629` | 07-1 사진 기록 - 선택 삭제 | 같음 (선택 모드) |
| `1610:3297` | 08 퇴거 정산 결과 · 공유 | `pages/landlord/Settle.tsx` |

## 971:3717 임차인 확인 요청
| node | 화면 | → |
|---|---|---|
| `971:3718` | 01 임차인 확인 링크 보내기 | `pages/landlord/SendLink.tsx` |

## 900:2715 임차인 (세입자) 플로우
| node | 화면 | → |
|---|---|---|
| `900:2716` | 01 코드 입력 | `pages/tenant/Code.tsx` |
| `1610:3779` | 02 홈 | `pages/tenant/Home.tsx` |
| `1646:4149` | 03 상태 기록 - 항목 목록 | `pages/tenant/Items.tsx` |
| `989:2531` | 03-1 상태 기록 - 항목 추가 | `pages/tenant/Items.tsx` (추가 요청) |
| `900:2847` | 04 상태 확인 - 항목 상세 | `pages/tenant/ItemDetail.tsx` |
| `1689:3293` | 05 이의 등록 | `pages/tenant/Objection.tsx` |
| `1695:3813` | 06 상태 확인 - 이의 등록 후 | `pages/tenant/ItemDetail.tsx` (이의 후) |
| `1722:3195` | 07 사진 기록 - 목록 | `features/photos/PhotoLibraryScreen.tsx` |
| `900:3021` · `1845:5041` | 08 최종 확인 · 서명 | `pages/tenant/Sign.tsx` |
| `1020:8183` | 09 이의 채팅 | `features/chat/ChatScreen.tsx` |
| `1722:3243` | 10 사진 자세히 보기 | `features/photos/PhotoDetailScreen.tsx` |
| `1723:3430` | 10-1 사진 자세히 보기 - 이의 사진 첨부 시트 | 같음 (시트 열림) |

## 이 앱에만 있고 Figma 에 없는 화면
`features/more/MoreScreen.tsx`(더보기) · `pages/landlord/RoomFromPhoto.tsx`(도면 사진 확인) ·
`features/room-draw/`(방 구조 그리기 5단계 — `D:\월세관리앱\prototype` 기반).

---

## 2026-09-17 재확인 (다듬기 작업 0단계)

`get_metadata`로 임대인 섹션 `1048:3148`을 다시 읽은 결과. 위 표의 node id는 전부 아직 유효했고,
아래는 **09-12 이후 Figma 에 새로 생긴 프레임**과 디자이너가 캔버스에 남긴 메모다.
전체 목록 원본: `D:\월세관리앱\refine\figma-landlord-map-2026-09-17.txt`.

### 새 프레임 (앱에 대응 화면이 있는지 1단계 감사에서 확인)
| node | 섹션 | 화면 | 메모 |
|---|---|---|---|
| `2089:3757` | 입주 상태 기록 | 02-2 상태 기록 - 공유 시트 (변경 내용 요약) | `organisms/ShareChangesSheet` 대응 추정 |
| `2042:3681` | 퇴거 비교 | 03 파손 사유 입력 시트 | 판정 입력이 시트로 분리됨 |
| `2042:3517` | 퇴거 비교 | 04 파손 위치 표시 시트 | |
| `2061:3474` | 퇴거 비교 | 02-2 파손 사진 촬영 - 강조 표시 | `PhotoMark` 퇴거용 |
| `2061:3491` | 퇴거 비교 | 07-2 사진 자세히 보기 (항목 썸네일·판정 시트에서 진입) | |
| `1931:3816` | 임차인 | 10 퇴거 정산결과 | **앱에 없음** — 임차인 쪽 정산 결과 화면 |
| `1931:3960` | (섹션 밖, 임차인 플로우 옆) | 08 퇴거 정산 결과 · 공유 | `1610:3297` 복제본으로 보임, 섹션 밖이라 파랑 모드 주의 |
| `2030:5066` | 홈 | 04 이의 채팅 (임대인) | `1014:2340` 복제본 |
| `2088:3663` `2082:3431` | 세입자 상세 | 02 세입자 상세 (요청 전 / 확인 완료) | README 5-1 에 이미 반영됨 |

### 디자이너 메모 (캔버스 텍스트 노드) — 감사 입력값
- 계약 추가 섹션: "🟡 도면 그리기 단계 과다 … 이전 단계로 되돌아가는 UI가 보이지 않음. 뒤로가기 또는 단계 표시기 추가 권장"
  → 앱은 이미 헤더 뒤로가기가 이전 단계로 감(README 4). Figma 쪽이 낡음.
- 계약 추가 섹션 우측: 세입자 카드 **상태 뱃지 5단계** 정의 — 입주 기록 없음 / 있음 / 확인 요청 보냄 / 임차인이 받음 / 퇴거일 지남
  (뱃지 인스턴스: 상태 작성 중 · 임차인 확인 대기 · 임차인 이의 대기 · 임차인 확인 완료 · 비교 정산 대기 · 비교 정산 완료)
- 입주 상태 기록: "사진을 어떻게 찍어야 한다라는 안내문이 필요", "핀 눌렀을 때 해당 항목 뜨기"
- 세입자 상세: "퇴거일이 되지 않았는데 퇴거 비교·정산을 시작할 건지 물어보는 모달" (앱에 없음)
- 임차인 홈: "임대인이 사진을 찍어줬어요"

### 2026-09-18 — Figma 쪽에 반영한 것 (5단계)
- 변수: `Text Color/Brand(txt)` 임대인 #e67e22→**#cc4e00**, `Text Color/Disable(txt)` **#8b91a0**, 신규 `Text Color/Placeholder(txt)`,
  신규 컬렉션 **`Component`**(`VariableCollectionId:2127:3636`, 56개 alias 변수 — Layout/Card/Button/Input/Chip/Badge/Sheet/Thumbnail).
- 컴포넌트 바인딩(값이 아니라 Component 변수로): `Component 3` 버튼 64변형(radius·fill·stroke·글자, XL 글자 Title/T4_B, Small 38),
  `Input` 18변형, `Selection Chip` Outline 4변형, `Tab Button` 2변형(**높이 32→44**, Filled 채움 네이비→브랜드),
  `상태 뱃지` 4변형(padding 4/8, 글자 Semantic */* Text), `Title Bar` 액션 텍스트 13→14 + Text Color/Brand,
  카드 컴포넌트 5개(세입자 카드·Category Progress Row 18→16, Damage Assessment·building-status 12).
- 화면 프레임은 손대지 않았다 — 위 컴포넌트의 인스턴스를 쓰는 화면은 자동으로 따라온다. 분리(detach)된 사본은 따라오지 않으니 다음에 화면을 만지면 확인할 것.
- 문서 프레임 `Component Tokens`(`2138:3639`, Design System 페이지 x=5620) — Component 변수 56개와 alias 대상 목록.
- 메인 페이지의 분리된 `Input` 프레임 34개는 radius·stroke 를 `Component/Input/*` 에 바인딩함. 나머지 컴포넌트는 전부 인스턴스라 자동 반영.
- 안 한 것: `Selection Chip` Filled 변형 삭제(폐기 후보로만 표시), `정보 카드`(radius 0 — 카드가 아니라 행).

### Design System 페이지(`431:497`)에 이미 있는 컴포넌트 세트 — 3단계 정규화 때 코드가 맞춰야 할 기준
| Figma | 변형 | 코드 대응 |
|---|---|---|
| `466:315` Component 3 (버튼) | Size XL52/L48/M44/S38 × State Default/Hover/Focus/Press/Disabled/Loading × Design BG_Brand/Gray/Line_Gray | `atoms/Button` |
| `946:209` Input | Size XL54/L48/M44 × State Default/Hover/Focus/Active/Completion/Disabled | `atoms/Field` (결정 3: L48 기준) |
| `963:3733` Selection Chip | Type Outline/Filled × State | `atoms/Chip` selection |
| `1034:2397` Tab Button | Style Filled/Outlined | `atoms/Chip` 기본(필터) |
| `1602:3012` 상태 뱃지 | Type Info/Warning/Error/Success + `2103:3702` 상태 작성 중 | `atoms/Badge` 4톤 + `neutral`(기록 전) |
| `1444:3084` Status Badge | State Damage/None | `atoms/Badge` 파손용 |
| `922:3071` Title Bar | | `molecules/NavBar` |
| `1027:2436` Bottom CTA | Type Single/Type3/Double | `molecules/BottomBar`·고정 CTA |
| `468:338` Bottom navigation bar | | `molecules/BottomBar` |
| `889:2308` Component 4 (라디오) | | `molecules/SegmentedRadio` |
| 카드: `973:1989` 방 카드 · `989:2743` 세입자 카드 · `489:1911` Damage Assessment Card · `915:3018` building-status-card · `420:600` Category Progress Row · `1915:3340` 정보 카드 | | `molecules/Card`·`TenantCard`·`BuildingCard`·`organisms/ItemCard` |
| `1002:3396` 사진 썸네일 · `1037:10476` Icon Container · `988:2000/2020` 핀 넘버 · `1941:3264` 3D 맵 | | `PhotoGrid`·`SpotMarker`·`RoomMap` |
