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
