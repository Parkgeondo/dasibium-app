# Supabase MVP 백엔드 연동 가이드

이 문서는 현재 프론트엔드 프로토타입(`src/store/appStore.ts` + `localStorage`)을 **Supabase(DB + Auth + Storage + Realtime)** 기반 실서비스로 전환하는 설계서입니다.  
전체 SQL DDL과 RLS·트리거·RPC·Storage 정책은 [20261225120000_init.sql](../supabase/migrations/20261225120000_init.sql)에 정의되어 있습니다.

---

## 1. `appStore.ts` 액션 → Supabase 매핑표

핵심 원칙: 동의(`sign_record`)와 정산 확인(`confirm_settlement`)은 임차인 본인만 서버 시각으로 기록하며, 서명이 끝난 입주 기록은 어떤 역할로도 수정·삭제·되돌릴 수 없습니다.

`service_role`은 14개 `public` 테이블에 대해 읽기(`select`) 권한만 가지며 쓰기·삭제·`truncate` 및 RPC 실행 권한이 없습니다. 모든 데이터 변경은 로그인한 사용자 세션(`authenticated`)의 RLS 허용 열 쓰기와 RPC로만 처리하며, 회원 탈퇴는 `auth.users` 사용자 삭제에 따른 `cascade`와 트리거(테이블 주인 권한)로 처리됩니다.

데이터베이스 주인은 트리거를 끌 수 있으므로 이 장치는 실수와 앱 경로를 막는 보호선이며, 백업은 따로 필요합니다.

| 현재 스토어 액션 (`src/store/appStore.ts` / `useChat`) | 전환 후 Supabase 호출 | 비고 |
| :--- | :--- | :--- |
| `addBuilding` | `buildings` `insert` | `landlord_id`는 기본값 `auth.uid()` |
| `removeBuilding` | `rpc('remove_building', { p_building_id })` | 직접 delete 권한 없음. 미서명·미연결 계약은 삭제, 나머지는 숨김 후 건물 삭제 |
| `addTenant` | `tenants` `insert` (`.select()`/`returning`) | `id`는 서버가 생성하므로 직접 넣지 않고 반환받음. `building_id` 필수(본인 건물). 방 구조는 `room_json`, 추가 카테고리는 `extra_categories` |
| `removeTenant` | `rpc('remove_tenant', { p_tenant_id })` | 직접 delete 권한 없음. 미서명·미연결은 `'deleted'`, 나머지는 `'hidden'`(`landlord_hidden_at` 기록) |
| `commitDraft`, `addItem`, `setItemStandard`, `deleteRecordMedia` | `storage.from('photos').upload` 후 `record_items` · `record_photos` CRUD | 사진 선업로드 필수. 서명 뒤 `record_locked`. 수정 시 `record_revision` 자동 증가 |
| `shareRecord` | `rpc('share_record', { p_tenant_id })` | `record_shares` 이력 추가, 사진 `shared_at` 채움, 대화방 `share` 카드 생성 (`revision` 불변) |
| `setConfirmStage(id, 'sent')` | `rpc('request_confirm', { p_tenant_id })` | 미연결이면 `{ token, code, expires_at }` 반환, 연결됨이면 `null` 값 반환 |
| `setConfirmStage(id, 'done')` | `rpc('sign_record', { p_tenant_id, p_seen_revision })` | **임차인 본인만**. 보던 `record_revision`과 다르면 `record_changed` 거부. 서버 시각 `signed_at` 기록 |
| `addPin`, `updatePin`, `setVerdict`, `removePin` | `damage_pins` CRUD | `pin_no`, `judged_at`은 트리거가 자동 기록 (`pending` → `null`, 그 외 → `now()`) |
| `addObjection`, `updateObjection`, `removeObjection`, `requestItem` | `objections` CRUD | 임차인만 작성. `objection_no`, `filed_at`은 트리거가 자동 기록. 서명 뒤 `record_locked` |
| (임대인 이의 답변) | `rpc('reply_objection', { p_objection_id, p_reply })` | `reply`, `replied_at`은 이 RPC로만 변경 가능. 답변 저장 시 `record_revision`이 1 올라가므로 임차인은 동의 화면을 새로 읽어야 함. 서명 뒤 `record_locked` |
| `markSettleSent` | `rpc('send_settlement', { p_tenant_id })` | 서버가 핀에서 금액 직접 계산. `settlements` 버전 추가 + `settle` 카드 생성 |
| `markSettleConfirmed` | `rpc('confirm_settlement', { p_settlement_id })` | **임차인 본인만**. 최신 버전만 확인 가능. 서버 시각 `confirmed_at` 기록 |
| `useChat.send` | `chat_messages` `insert` (`id, tenant_id, body, attachment_paths, pin_no, objection_no`) | `from_tenant`, `created_at`은 서버가 강제. update/delete 권한 없음 |
| `useChat.markRead` | `chat_reads` `insert` / `update` (`last_read_at`) | 당사자만 조회, 본인 행만 기록 |
| (채팅 차단) | `chat_blocks` `insert` / `delete` | 한쪽이라도 차단하면 양쪽 다 일반 메시지 차단(`chat_blocked`). 공유/정산 카드는 허용 |
| (메시지 신고) | `reports` `insert` (`tenant_id, message_id, reason`) | 같은 계약 메시지만 참조 가능. 본인 신고만 조회 |

### 업무 오류 코드표 (`errcode = 'P0001'` / `'42501'`)

| 코드 (`message`) | 발생 조건 |
| :--- | :--- |
| `permission_denied` (`42501`) | 쓰기 자격이 없는 사용자가 `record_items`·`record_photos`·`damage_pins`·`objections`·`chat_messages`에 INSERT 시도 (계약 상태 노출 방지) |
| `not_authenticated` | 로그인 세션 없음 (`auth.uid()` is null) |
| `not_found` | 없는 계약·건물·이의·정산이거나 당사자/권한이 아님 (존재 여부 노출 방지) |
| `profile_required` | `redeem_invite` 호출 시 `profiles` 행이 없음 |
| `tenant_left` | 임차인이 탈퇴한 계약(`tenant_left_at` 기록됨)에 `request_confirm` 호출 (새 임차인은 새 계약 생성 필요) |
| `record_locked` | 서명 완료 뒤 기록·계약 내용·이의 수정/삭제/되돌리기 시도 |
| `record_empty` | 사진(또는 항목)이 0개인 상태에서 확인 요청/공유 시도 |
| `not_requested` | `confirm_stage`가 `'sent'`가 아닌데 `sign_record` 호출 |
| `already_signed` | 이미 서명된 계약에 `sign_record` 재호출 |
| `record_changed` | `sign_record`의 `p_seen_revision`이 현재 `record_revision`과 다름 |
| `reply_empty` | `reply_objection` 답변이 비어 있음 |
| `tenant_not_joined` | 임차인이 연결되지 않은 계약에 정산 전송 시도 |
| `pins_pending` | `verdict = 'pending'` 핀이 남아 있는데 정산 전송 시도 |
| `settlement_unchanged` | 직전 정산과 `snapshot`이 완전히 동일함 |
| `settlement_outdated` | 최신 버전이 아닌 이전 정산에 확인 시도 |
| `already_confirmed` | 이미 확인된 정산에 재확인 시도 |
| `settlement_locked` | `confirmed_at`이 채워진 INSERT, 임차인 본인의 서버 시각 최초 확인(`null → now()`) 외의 수정, 부모 계약이 남아 있는 상태의 삭제 시도 |
| `record_share_immutable` | `record_shares` 행 수정 또는 부모 계약이 남아 있는 상태의 삭제 시도 |
| `pin_immutable` | `damage_pins`의 `tenant_id`, `pin_no` 변경 시도 |
| `objection_immutable` | `objections`의 `objection_no`, `filed_at` 변경 시도 |
| `reply_via_rpc_only` | `reply_objection` RPC 밖에서 `reply`/`replied_at` 변경 시도 |
| `photo_not_uploaded` | 허용 경로 형식(`{tenant_id}/{uuid}.(jpg\|jpeg\|png\|webp)`)과 다르거나 `storage.objects`에 아직 안 올라온 사진 참조 |
| `photo_locked` | 서명된 계약이거나 `record_photos`·`objections`·`damage_pins`·`chat_messages`·`record_shares`·`settlements`에 등록된 사진(`photos` 버킷)을 삭제·이름/버킷 변경·덮어쓰기(`version`/`metadata` 변경)하거나, 이미 등록된 경로로 다시 업로드·이동 시도 |
| `photo_missing` | `sign_record` 호출 시 `record_photos`에 등록된 사진 가운데 `storage.objects`(`photos` 버킷)에 없는 파일이 하나라도 있음 |
| `truncate_blocked` | 핵심 기록 테이블(`tenants`, `record_items`, `record_photos`, `damage_pins`, `objections`, `record_shares`, `settlements`, `chat_messages`) 또는 `storage.objects`에 `TRUNCATE` 시도 |
| `chat_blocked` | 한쪽이 차단한 상태에서 일반 채팅 메시지 전송 시도 |

### `redeem_invite` 실패 사유 (`{ ok: false, reason, attempts_left }`)

틀린 코드를 던지면 시도 횟수 증가가 롤백되므로 예외 대신 JSON 결과를 돌려줍니다.

| `reason` | 의미 |
| :--- | :--- |
| `invalid` | 초대 없음, 만료(7일 경과), 이미 사용, 계약에 임차인 이미 연결, 임차인 탈퇴 계약(`tenant_left_at` 기록됨), 5회 시도 초과 |
| `wrong_code` | 코드 불일치 (`attempts` 증가, 남은 횟수는 `attempts_left`) |
| `own_contract` | 임대인이 본인 계약에 입장 시도 |

---

## 2. 사진 업로드 전 브라우저 압축 및 자료 저장 규칙

모바일 카메라 원본(5~10MB)을 그대로 Storage에 올리면 트래픽·용량 비용이 급증하므로, `CameraView` 촬영 직후 `canvas`로 리사이즈·압축한 Blob(`200~400KB`)을 업로드합니다.

```ts
export async function compressPhoto(dataUrl: string, maxEdge = 1280, quality = 0.8): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
  const width = Math.round(img.width * scale);
  const height = Math.round(img.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Compression failed'))),
      'image/jpeg',
      quality,
    );
  });
}
```

- **버킷 설정**: 비공개 버킷 `photos`, 파일 최대 `5MB` (`5242880` bytes), 허용 MIME `image/jpeg`, `image/png`, `image/webp`.
- **경로 규칙**: `{tenant_id}/{uuid}.(jpg|jpeg|png|webp)` 형식만 허용합니다. 잘못된 UUID 문자열은 형 변환 오류 없이 RLS에서 거부됩니다.
- **선업로드 필수**: `record_photos.storage_path`, `damage_pins.after_photo_path`, `objections.photo_path`, `chat_messages.attachment_paths`에 경로를 넣기 전에 반드시 Storage 업로드를 마쳐야 합니다. 안 올렸거나 허용 경로 형식(`{tenant_id}/{uuid}.(jpg|jpeg|png|webp)`)과 다르면 `photo_not_uploaded` 오류가 납니다.
- **수정·삭제 금지**: `storage.objects`에는 `update`/`delete` 정책을 두지 않고 보호 트리거도 함께 둡니다. 기록·이의·핀·채팅 첨부·공유 이력·정산 스냅샷에 등록된 경로는 서명 전이라도 지우거나 덮어쓰거나 같은 경로로 다시 업로드·이동할 수 없습니다(서명 뒤 미등록 새 경로 업로드는 허용). 바꾸려면 새 이름으로 올리고 기록의 사진을 지운 뒤 다시 등록합니다. 서명된 계약의 사진은 서비스 키로도 지우거나 덮어쓸 수 없고, 계약이 지워진 뒤에만 정리할 수 있습니다.

---

## 3. 초대 코드 흐름 (RPC: `request_confirm` → `redeem_invite`)

Edge Function 대신 `public` 스키마의 `security definer` RPC 두 개로 초대를 발급·검증합니다. `invites` 테이블은 클라이언트 권한이 전혀 없고 원문 대신 `sha256()` 해시만 저장합니다.

1. 임대인이 `rpc('request_confirm', { p_tenant_id })`를 호출
   - 기존 미사용 초대를 지우고 새 초대를 발급 (만료 7일, 계약당 미사용 초대 1개)
   - 반환: `{ token, code, expires_at }` (이미 임차인이 연결됐으면 모두 `null`)
   - `token`은 64자 16진수, `code`는 헷갈리는 글자(`0`, `O`, `1`, `I`, `L`)를 뺀 대문자+숫자 6자리
2. 임차인이 로그인하고 `profiles` 행을 만든 뒤 `rpc('redeem_invite', { p_token, p_code })`를 호출
   - 코드는 앞뒤 공백 제거 후 대문자로 비교
   - 틀린 코드가 5회에 이르면 해당 초대는 무효(`invalid`)
   - 성공하면 `tenants.tenant_user_id`를 설정하고 `invites.redeemed_at`을 기록하며 `{ ok: true, tenant_id }`를 반환

---

## 4. 상용 출시(토스 미니앱 · 구글 플레이스토어) 전 최종 체크리스트

- [ ] **환경변수 분리**: `.env.landlord` / `.env.tenant`에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 추가
- [ ] **약관 · 개인정보처리방침**: `MoreScreen.tsx`의 `이용약관 · 개인정보 처리방침` 행에 실제 정적 페이지 또는 외부 링크 연결 (스토어 심사 필수)
- [ ] **준비 중 메뉴 정리**: `MoreScreen.tsx`의 미구현 `알림 설정` / 프로필 편집을 구현하거나 심사 전 숨김 처리
- [ ] **공유 브리지 연결**: `SendLink.tsx` 및 `ExitItem.tsx`의 링크/내용 복사를 `navigator.share` 또는 토스 미니앱 공유 API와 연동
- [ ] **법적 고지 문구**: 서비스 내 안내에 "당사자 간 입·퇴거 상태 합의 기록 보조 도구"임을 명시
