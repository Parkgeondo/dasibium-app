# Supabase MVP 백엔드 연동 가이드

이 문서는 현재 프론트엔드 프로토타입(`src/store/appStore.ts` + `localStorage`)을 **Supabase(DB + Auth + Storage + Realtime)** 기반 실서비스로 전환하는 단계별 설계서입니다.  
전체 SQL DDL과 RLS 정책은 [supabase-schema.sql](file:///C:/Users/User/dasibium-app/docs/supabase-schema.sql)에 정의되어 있습니다.

---

## 1. `appStore.ts` 액션 → Supabase 매핑표

| 현재 스토어 액션 (`src/store/appStore.ts`) | 전환 후 Supabase 호출 | 비고 |
| :--- | :--- | :--- |
| `addBuilding`, `removeBuilding` | `buildings` `insert` / `delete` | `landlord_id = auth.uid()` |
| `addTenant`, `removeTenant` | `tenants` `insert` / `delete` + `invite_codes` 생성 | 방 구조는 `room_json` 컬럼 저장 |
| `commitDraft`, `addItem`, `setItemStandard`, `deleteRecordMedia` | `record_items` · `record_photos` CRUD + `storage.from('photos').upload` | `confirm_stage = 'done'` 이후 RLS로 차단 |
| `addPin`, `updatePin`, `setVerdict`, `removePin` | `damage_pins` `upsert` / `delete` | `judged_at = now()` 서버 시각 기록 |
| `addObjection`, `updateObjection`, `removeObjection`, `requestItem` | `objections` CRUD | 서명 완료(`done`) 이후 RLS로 쓰기 차단 |
| `setConfirmStage(id, 'done')` | `tenants` `update({ confirm_stage: 'done' })` | 트리거가 `signed_at = now()` 강제 기록 |
| `markSettleSent(at, sig, snapshot)` | `tenants` `update({ settle_sent_snapshot, settle_sent_at: now() })` | 임차인 화면은 스냅샷 우선 렌더링 |
| `markSettleConfirmed()` | `tenants` `update({ settle_confirmed_at: now() })` | 정산 동의 시각 DB 영구 저장 |
| `useChat.send` | `chat_messages` `insert` + Realtime 구독 | `postgres_changes`로 즉시 수신 |

---

## 2. 사진 업로드 전 브라우저 압축 패턴 (필수)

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

- Storage 경로 규칙: `photos/{tenant_id}/{item_or_pin_uuid}.jpg`  
  (위 경로 첫 폴더 `{tenant_id}`를 RLS `storage.foldername(name)[1]`이 검사하므로 임대인/해당 임차인만 접근 가능)

---

## 3. 초대 코드 검증 Edge Function (`redeem-invite`)

임차인은 `Code.tsx`에서 6자리 코드를 입력할 때 직접 `tenants` 테이블을 조회하지 않고, Edge Function 1개만 호출해 안전하게 계약을 연결합니다.

1. 임차인 앱이 익명 또는 소셜/토스 로그인으로 Supabase 세션을 획득
2. `POST /functions/v1/redeem-invite` (`{ code }`) 호출
3. Edge Function(Service Role)이 `invite_codes`에서 만료 전·미사용 코드를 확인 후:
   - `tenants.tenant_user_id = callerUid` 업데이트
   - `invite_codes.redeemed_by = callerUid`, `redeemed_at = now()` 기록
   - `{ tenantId }` 반환 → 클라이언트는 `setTenantAuthorized(true)` 후 `/tenant/home` 진입

---

## 4. 상용 출시(토스 미니앱 · 구글 플레이스토어) 전 최종 체크리스트

- [ ] **환경변수 분리**: `.env.landlord` / `.env.tenant`에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 추가
- [ ] **약관 · 개인정보처리방침**: `MoreScreen.tsx`의 `이용약관 · 개인정보 처리방침` 행에 실제 정적 페이지 또는 외부 링크 연결 (스토어 심사 필수)
- [ ] **준비 중 메뉴 정리**: `MoreScreen.tsx`의 미구현 `알림 설정` / 프로필 편집을 구현하거나 심사 전 숨김 처리
- [ ] **공유 브리지 연결**: `SendLink.tsx` 및 `ExitItem.tsx`의 링크/내용 복사를 `navigator.share` 또는 토스 미니앱 공유 API와 연동
- [ ] **법적 고지 문구**: 서비스 내 안내에 "당사자 간 입·퇴거 상태 합의 기록 보조 도구"임을 명시
