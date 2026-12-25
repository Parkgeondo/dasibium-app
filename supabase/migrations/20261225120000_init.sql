-- ============================================================================
-- 다시비움(dasibium-app) 초기 스키마 마이그레이션
-- 핵심 원칙:
--   1) 동의(sign_record)와 정산 확인(confirm_settlement)은 임차인 본인만 서버 시각으로 기록
--   2) 동의가 끝난 입주 기록은 어떤 역할(service_role 포함)로도 수정·삭제·되돌리기 불가
--   3) 한쪽이 탈퇴해도 상대의 계약·기록·정산·채팅이 그대로 남음
--   4) 기본 권한에 기대지 않고 전부 회수 뒤 필요한 권한만 부여 (anon 권한 없음)
--   5) pgcrypto 미사용: 난수는 gen_random_uuid(), 해시는 내장 sha256()
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. 비노출 스키마 private
-- ----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;
grant usage on schema private to authenticated;
-- public 스키마 USAGE는 회수하지 않는다:
-- USAGE만으로는 객체에 접근할 수 없고, PUBLIC에서 회수하면 Supabase 내부 역할까지 영향을 받는다.
-- 대신 아래에서 모든 테이블·함수의 권한을 회수하고 필요한 최소 권한만 부여한다.
grant usage on schema public to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. 테이블 정의
-- ----------------------------------------------------------------------------

-- 사용자 프로필 (한 사람이 임대인이면서 임차인일 수 있으므로 권한은 항상 계약에서 판단)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  phone text,
  -- 시작 화면용 마지막 선택 역할일 뿐, 권한 판단에는 절대 쓰지 않는다.
  last_role text check (last_role in ('landlord', 'tenant')),
  created_at timestamptz not null default now()
);

-- 건물
create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  landlord_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null,
  units integer not null default 1 check (units > 0),
  address text,
  created_at timestamptz not null default now()
);

create index idx_buildings_landlord on public.buildings(landlord_id);

-- 계약 (임대인·임차인 탈퇴 시에도 상대 기록을 지키기 위해 on delete set null)
create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  building_id uuid references public.buildings(id) on delete set null,
  landlord_id uuid default auth.uid() references public.profiles(id) on delete set null,
  tenant_user_id uuid references public.profiles(id) on delete set null,

  tenant_name text not null,
  landlord_name text not null default '',
  unit text not null,
  address text not null,
  occupants integer not null default 1 check (occupants > 0),
  start_date date not null,
  end_date date not null,
  deposit bigint not null check (deposit >= 0),
  monthly_rent bigint not null default 0 check (monthly_rent >= 0),
  pay_day text not null default '매월 1일',

  move_in_recorded_at date,
  move_out_shot_at date,

  -- 3D 방 구조(DrawnRoom JSON)
  room_json jsonb,
  extra_categories text[] not null default '{}',

  -- 서명 전 수정이 일어날 때마다 증가하는 버전 (임차인이 본 화면과 같은지 비교)
  record_revision integer not null default 0 check (record_revision >= 0),

  -- 입주 확인 진행 단계 및 서명 시각
  confirm_stage text not null default 'none' check (confirm_stage in ('none', 'sent', 'done')),
  confirm_sent_at timestamptz,
  signed_at timestamptz,

  -- 임대인 목록에서 숨긴 시각 (삭제할 수 없는 계약을 목록에서 치울 때 사용)
  landlord_hidden_at timestamptz,

  -- 임차인이 탈퇴한 시각 (탈퇴한 계약에 새 임차인 초대 금지)
  tenant_left_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chk_tenants_date_range check (end_date >= start_date),
  constraint chk_tenants_signed_stage check ((confirm_stage = 'done') = (signed_at is not null)),
  constraint chk_tenants_distinct_parties check (landlord_id is null or tenant_user_id is null or landlord_id <> tenant_user_id)
);

create index idx_tenants_building on public.tenants(building_id);
create index idx_tenants_landlord on public.tenants(landlord_id);
create index idx_tenants_user on public.tenants(tenant_user_id);

-- 초대 (원문 대신 해시만 보관, 클라이언트 권한 전혀 없음)
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  token_hash bytea not null unique,
  code_hash bytea not null,
  attempts integer not null default 0 check (attempts >= 0),
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create index idx_invites_tenant on public.invites(tenant_id);
create unique index idx_invites_one_active_per_tenant on public.invites(tenant_id) where redeemed_at is null;

-- 입주 상태 기록 항목
create table public.record_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  room text not null check (room in ('거실', '침실', '주방', '욕실', '베란다')),
  name text not null,
  standard text not null default '',
  shot_at date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, tenant_id)
);

create index idx_record_items_tenant on public.record_items(tenant_id);

-- 입주 상태 기록 사진 (shared_at이 null이면 "방금 추가")
create table public.record_photos (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  storage_path text not null unique,
  room text check (room in ('거실', '침실', '주방', '욕실', '베란다')),
  pin_x numeric,
  pin_y numeric,
  pin_h numeric,
  marks jsonb not null default '[]'::jsonb,
  shared_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, tenant_id),
  foreign key (item_id, tenant_id) references public.record_items(id, tenant_id) on delete cascade
);

create index idx_record_photos_tenant on public.record_photos(tenant_id);
create index idx_record_photos_item on public.record_photos(item_id, tenant_id);

-- 퇴거 파손 판정 핀
create table public.damage_pins (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  item_id uuid not null,
  pin_no integer not null,
  room text not null check (room in ('거실', '침실', '주방', '욕실', '베란다')),
  x numeric not null,
  y numeric not null,
  h numeric,
  before_photo_id uuid,
  after_photo_path text not null,
  memo text not null default '',
  reason text not null default '',
  verdict text not null default 'pending' check (verdict in ('pending', 'damaged', 'no-charge')),
  cost bigint not null default 0 check (cost >= 0),
  judged_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, pin_no),
  foreign key (item_id, tenant_id) references public.record_items(id, tenant_id) on delete cascade,
  foreign key (before_photo_id, tenant_id) references public.record_photos(id, tenant_id) on delete set null (before_photo_id)
);

create index idx_damage_pins_tenant on public.damage_pins(tenant_id);
create index idx_damage_pins_item on public.damage_pins(item_id, tenant_id);
create index idx_damage_pins_before_photo on public.damage_pins(before_photo_id, tenant_id);

-- 임차인 이의
create table public.objections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  item_id uuid,
  before_photo_id uuid,
  objection_no integer not null,
  kind text not null default 'item' check (kind in ('item', 'add')),
  target_name text,
  room text not null check (room in ('거실', '침실', '주방', '욕실', '베란다')),
  x numeric,
  y numeric,
  h numeric,
  photo_path text,
  reason text not null,
  reply text,
  filed_at timestamptz not null default now(),
  replied_at timestamptz,
  unique (tenant_id, objection_no),
  foreign key (item_id, tenant_id) references public.record_items(id, tenant_id) on delete set null (item_id),
  foreign key (before_photo_id, tenant_id) references public.record_photos(id, tenant_id) on delete set null (before_photo_id)
);

create index idx_objections_tenant on public.objections(tenant_id);
create index idx_objections_item on public.objections(item_id, tenant_id);
create index idx_objections_before_photo on public.objections(before_photo_id, tenant_id);

-- 입주 기록 공유 이력 (추가 전용)
create table public.record_shares (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  items jsonb not null,
  added_ids uuid[] not null default '{}',
  shared_at timestamptz not null default now()
);

create index idx_record_shares_tenant_shared on public.record_shares(tenant_id, shared_at desc);

-- 퇴거 정산 버전 이력
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  version integer not null check (version > 0),
  snapshot jsonb not null,
  deposit bigint not null check (deposit >= 0),
  deduction bigint not null check (deduction >= 0),
  returned bigint not null check (returned >= 0),
  sent_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (tenant_id, version)
);

create index idx_settlements_tenant_version on public.settlements(tenant_id, version desc);

-- 1:1 대화 메시지 (일반 메시지 / 공유 카드 / 정산 카드)
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sender_id uuid default auth.uid() references public.profiles(id) on delete set null,
  from_tenant boolean not null,
  body text not null default '' check (char_length(body) <= 2000),
  attachment_paths jsonb not null default '[]'::jsonb,
  pin_no integer,
  objection_no integer,
  card_type text check (card_type in ('share', 'settle')),
  share_id uuid references public.record_shares(id) on delete cascade,
  settlement_id uuid references public.settlements(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (id, tenant_id),
  constraint chk_chat_attachments_array check (
    jsonb_typeof(attachment_paths) = 'array'
    and jsonb_array_length(attachment_paths) <= 10
  ),
  constraint chk_chat_card_ref check (
    (card_type is null and share_id is null and settlement_id is null)
    or (card_type = 'share' and share_id is not null and settlement_id is null)
    or (card_type = 'settle' and settlement_id is not null and share_id is null)
  ),
  constraint chk_chat_non_empty check (
    card_type is not null
    or btrim(body) <> ''
    or jsonb_array_length(attachment_paths) > 0
  )
);

create index idx_chat_messages_tenant_created on public.chat_messages(tenant_id, created_at);
create index idx_chat_messages_sender on public.chat_messages(sender_id);
create index idx_chat_messages_share on public.chat_messages(share_id);
create index idx_chat_messages_settlement on public.chat_messages(settlement_id);

-- 채팅 읽음 시각
create table public.chat_reads (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

create index idx_chat_reads_user on public.chat_reads(user_id);

-- 채팅 차단 (한쪽이라도 차단하면 양쪽 모두 일반 메시지 차단, 카드는 허용)
create table public.chat_blocks (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  blocker_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tenant_id, blocker_id)
);

create index idx_chat_blocks_blocker on public.chat_blocks(blocker_id);

-- 신고
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  reporter_id uuid default auth.uid() references public.profiles(id) on delete set null,
  message_id uuid,
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  created_at timestamptz not null default now(),
  foreign key (message_id, tenant_id) references public.chat_messages(id, tenant_id) on delete set null (message_id)
);

create index idx_reports_tenant on public.reports(tenant_id);
create index idx_reports_reporter on public.reports(reporter_id);
create index idx_reports_message on public.reports(message_id, tenant_id);

-- ----------------------------------------------------------------------------
-- 3. 비노출 도우미 함수 (private.*)
-- ----------------------------------------------------------------------------

create or replace function private.is_tenant_party(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenants t
    where t.id = p_tenant_id
      and (select auth.uid()) is not null
      and (t.landlord_id = (select auth.uid()) or t.tenant_user_id = (select auth.uid()))
  );
$$;

create or replace function private.is_tenant_landlord(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenants t
    where t.id = p_tenant_id
      and (select auth.uid()) is not null
      and t.landlord_id = (select auth.uid())
  );
$$;

create or replace function private.is_tenant_user(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenants t
    where t.id = p_tenant_id
      and (select auth.uid()) is not null
      and t.tenant_user_id = (select auth.uid())
  );
$$;

-- Storage 경로 형식 검사: {tenant_id}/{uuid}.(jpg|jpeg|png|webp)
-- 잘못된 문자열이어도 형 변환 오류(22P02) 대신 null을 돌려준다.
create or replace function private.photo_path_tenant_id(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'
      then split_part(p_name, '/', 1)::uuid
    else null::uuid
  end;
$$;

-- 자료 경로가 허용 형식({tenant_id}/{uuid}.(jpg|jpeg|png|webp))이고 photos 버킷에 이미 올라와 있는지 검사
create or replace function private.assert_photo_uploaded(p_tenant_id uuid, p_path text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_tenant_id is null or p_path is null or btrim(p_path) = '' then
    raise exception 'photo_not_uploaded' using errcode = 'P0001';
  end if;

  if private.photo_path_tenant_id(p_path) is distinct from p_tenant_id then
    raise exception 'photo_not_uploaded' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'photos'
      and o.name = p_path
  ) then
    raise exception 'photo_not_uploaded' using errcode = 'P0001';
  end if;
end;
$$;

-- 같은 계약의 기록·이의·핀·채팅·공유·정산 중 하나라도 해당 경로를 참조하면 true.
-- for share 잠금 뒤 별도 문장에서 최신 스냅샷으로 읽을 수 있도록 volatile로 선언한다.
create or replace function private.photo_is_registered(p_tenant_id uuid, p_path text)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  select p_tenant_id is not null
     and p_path is not null
     and (
       exists (
         select 1
         from public.record_photos rp
         where rp.tenant_id = p_tenant_id
           and rp.storage_path = p_path
       )
       or exists (
         select 1
         from public.objections o
         where o.tenant_id = p_tenant_id
           and o.photo_path = p_path
       )
       or exists (
         select 1
         from public.damage_pins dp
         where dp.tenant_id = p_tenant_id
           and dp.after_photo_path = p_path
       )
       or exists (
         select 1
         from public.chat_messages cm
         cross join lateral jsonb_array_elements(
           case when jsonb_typeof(cm.attachment_paths) = 'array' then cm.attachment_paths else '[]'::jsonb end
         ) as elem
         where cm.tenant_id = p_tenant_id
           and jsonb_typeof(elem) = 'string'
           and (elem #>> '{}') = p_path
       )
       or exists (
         select 1
         from public.record_shares rs
         cross join lateral jsonb_array_elements(
           case when jsonb_typeof(rs.items) = 'array' then rs.items else '[]'::jsonb end
         ) as item
         cross join lateral jsonb_array_elements(
           case when jsonb_typeof(item -> 'photos') = 'array' then item -> 'photos' else '[]'::jsonb end
         ) as photo
         where rs.tenant_id = p_tenant_id
           and (photo ->> 'path') = p_path
       )
       or exists (
         select 1
         from public.settlements s
         cross join lateral jsonb_array_elements(
           case when jsonb_typeof(s.snapshot -> 'pins') = 'array' then s.snapshot -> 'pins' else '[]'::jsonb end
         ) as pin
         where s.tenant_id = p_tenant_id
           and (
             (pin ->> 'before_photo_path') = p_path
             or (pin ->> 'after_photo_path') = p_path
           )
       )
     );
$$;

revoke all on function private.is_tenant_party(uuid) from public, anon, authenticated, service_role;
revoke all on function private.is_tenant_landlord(uuid) from public, anon, authenticated, service_role;
revoke all on function private.is_tenant_user(uuid) from public, anon, authenticated, service_role;
revoke all on function private.photo_path_tenant_id(text) from public, anon, authenticated, service_role;
revoke all on function private.assert_photo_uploaded(uuid, text) from public, anon, authenticated, service_role;
revoke all on function private.photo_is_registered(uuid, text) from public, anon, authenticated, service_role;

grant execute on function private.is_tenant_party(uuid) to authenticated;
grant execute on function private.is_tenant_landlord(uuid) to authenticated;
grant execute on function private.is_tenant_user(uuid) to authenticated;
grant execute on function private.photo_path_tenant_id(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. 무결성·잠금 트리거 함수 (private.trg_*)
-- ----------------------------------------------------------------------------

-- 탈퇴 시: 내 id를 null로 바꾸고, 당사자가 아무도 없는 계약만 삭제한다.
create or replace function private.trg_profiles_before_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tenants
  set landlord_id = null
  where landlord_id = old.id;

  update public.tenants
  set tenant_user_id = null
  where tenant_user_id = old.id;

  delete from public.tenants
  where landlord_id is null
    and tenant_user_id is null;

  return old;
end;
$$;

-- 계약 신규 생성 시 서명 시각·임차인 탈퇴 시각을 미리 채워 넣는 것을 금지
create or replace function private.trg_tenants_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.signed_at is not null or new.tenant_left_at is not null then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- 계약 수정 잠금 및 revision 증가
create or replace function private.trg_tenants_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();

  -- 서명 전·뒤 공통 검사 (잠금 비교보다 먼저 검사)
  -- 1) 서명 뒤 building_id를 값 -> null로 바꾸는 것은 옛 건물이 public.buildings에 이미 없을 때만 허용
  if old.signed_at is not null
     and old.building_id is not null
     and new.building_id is null
     and exists (select 1 from public.buildings b where b.id = old.building_id)
  then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  -- 2) 당사자 id를 값 -> null로 바꾸는 것은 해당 사용자가 auth.users에 이미 없을 때만 허용 (서명 전·뒤 공통)
  if old.landlord_id is not null
     and new.landlord_id is null
     and exists (select 1 from auth.users u where u.id = old.landlord_id)
  then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  if old.tenant_user_id is not null
     and new.tenant_user_id is null
     and exists (select 1 from auth.users u where u.id = old.tenant_user_id)
  then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  -- 3) tenant_left_at 직접 변경 금지 (서명 전·뒤 공통); 임차인 탈퇴(값 -> null) 때만 트리거가 채움
  if new.tenant_left_at is distinct from old.tenant_left_at then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  if old.tenant_user_id is not null and new.tenant_user_id is null then
    new.tenant_left_at := now();
  end if;

  -- 4) signed_at 최초 기록(null -> 값)은 임차인 본인이 서버 시각(now())으로 기록할 때만 허용하며,
  --    confirm_stage, signed_at, updated_at 외의 어떤 열도 함께 바꿀 수 없다.
  if old.signed_at is null and new.signed_at is not null then
    if old.tenant_user_id is null
       or (select auth.uid()) is distinct from old.tenant_user_id
       or new.signed_at is distinct from now()
       or (to_jsonb(new) - array['confirm_stage', 'signed_at', 'updated_at'])
          is distinct from (to_jsonb(old) - array['confirm_stage', 'signed_at', 'updated_at'])
    then
      raise exception 'record_locked' using errcode = 'P0001';
    end if;
  end if;

  if old.signed_at is not null then
    -- 서명 뒤에는 퇴거 촬영일·숨김 시각·updated_at 및 탈퇴/건물삭제로 인한 null 전환만 허용 (service_role 포함)
    if (new.building_id is distinct from old.building_id and new.building_id is not null)
       or (new.landlord_id is distinct from old.landlord_id and new.landlord_id is not null)
       or (new.tenant_user_id is distinct from old.tenant_user_id and new.tenant_user_id is not null)
       or new.tenant_name is distinct from old.tenant_name
       or new.landlord_name is distinct from old.landlord_name
       or new.unit is distinct from old.unit
       or new.address is distinct from old.address
       or new.occupants is distinct from old.occupants
       or new.start_date is distinct from old.start_date
       or new.end_date is distinct from old.end_date
       or new.deposit is distinct from old.deposit
       or new.monthly_rent is distinct from old.monthly_rent
       or new.pay_day is distinct from old.pay_day
       or new.move_in_recorded_at is distinct from old.move_in_recorded_at
       or new.room_json is distinct from old.room_json
       or new.extra_categories is distinct from old.extra_categories
       or new.record_revision is distinct from old.record_revision
       or new.confirm_stage is distinct from old.confirm_stage
       or new.confirm_sent_at is distinct from old.confirm_sent_at
       or new.signed_at is distinct from old.signed_at
       or new.created_at is distinct from old.created_at
    then
      raise exception 'record_locked' using errcode = 'P0001';
    end if;
    return new;
  end if;

  -- 서명 전 계약 내용이나 방 구조가 바뀌면 revision을 올린다.
  if new.building_id is distinct from old.building_id
     or new.tenant_name is distinct from old.tenant_name
     or new.landlord_name is distinct from old.landlord_name
     or new.unit is distinct from old.unit
     or new.address is distinct from old.address
     or new.occupants is distinct from old.occupants
     or new.start_date is distinct from old.start_date
     or new.end_date is distinct from old.end_date
     or new.deposit is distinct from old.deposit
     or new.monthly_rent is distinct from old.monthly_rent
     or new.pay_day is distinct from old.pay_day
     or new.move_in_recorded_at is distinct from old.move_in_recorded_at
     or new.room_json is distinct from old.room_json
     or new.extra_categories is distinct from old.extra_categories
  then
    new.record_revision := old.record_revision + 1;
  end if;

  return new;
end;
$$;

-- 서명된 계약은 양쪽 모두 탈퇴한 경우(landlord_id, tenant_user_id 모두 null)에만 삭제 허용
create or replace function private.trg_tenants_before_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.signed_at is not null and (old.landlord_id is not null or old.tenant_user_id is not null) then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

-- 기록 항목 수정 잠금 + 부모 계약 revision 증가 (동의와 동시 실행 안전)
create or replace function private.trg_record_items_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant_id uuid;
begin
  -- RLS보다 먼저 도는 트리거가 계약 상태(서명 여부 등)를 노출하지 않도록 INSERT 맨 앞에서 자격 검사
  if tg_op = 'INSERT'
     and (select auth.uid()) is not null
     and not private.is_tenant_landlord(new.tenant_id)
  then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and new.tenant_id is distinct from old.tenant_id then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  v_tenant_id := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;

  update public.tenants
  set record_revision = record_revision + 1
  where id = v_tenant_id
    and signed_at is null;

  if not found then
    -- 부모 계약이 여전히 존재하면 서명된 상태이므로 차단, 없으면 cascade 삭제이므로 통과
    if exists (select 1 from public.tenants where id = v_tenant_id) then
      raise exception 'record_locked' using errcode = 'P0001';
    end if;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- 기록 사진 수정 잠금 + revision 증가 + 경로 업로드 검사
create or replace function private.trg_record_photos_lock_and_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant_id uuid;
  v_signed_at timestamptz;
  v_only_shared_at boolean := false;
begin
  -- RLS보다 먼저 도는 트리거가 계약 상태나 사진 존재 여부를 노출하지 않도록 INSERT 맨 앞에서 자격 검사
  if tg_op = 'INSERT'
     and (select auth.uid()) is not null
     and not private.is_tenant_landlord(new.tenant_id)
  then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if new.tenant_id is distinct from old.tenant_id then
      raise exception 'record_locked' using errcode = 'P0001';
    end if;
    v_only_shared_at :=
      new.shared_at is distinct from old.shared_at
      and new.id is not distinct from old.id
      and new.item_id is not distinct from old.item_id
      and new.storage_path is not distinct from old.storage_path
      and new.room is not distinct from old.room
      and new.pin_x is not distinct from old.pin_x
      and new.pin_y is not distinct from old.pin_y
      and new.pin_h is not distinct from old.pin_h
      and new.marks is not distinct from old.marks
      and new.created_at is not distinct from old.created_at;
  end if;

  v_tenant_id := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;

  if v_only_shared_at then
    -- 공유 시각만 바꾸는 경우: revision은 올리지 않되 서명 뒤에는 차단
    select t.signed_at into v_signed_at
    from public.tenants t
    where t.id = v_tenant_id
    for share;

    if found and v_signed_at is not null then
      raise exception 'record_locked' using errcode = 'P0001';
    end if;
    return new;
  end if;

  update public.tenants
  set record_revision = record_revision + 1
  where id = v_tenant_id
    and signed_at is null;

  if not found then
    if exists (select 1 from public.tenants where id = v_tenant_id) then
      raise exception 'record_locked' using errcode = 'P0001';
    end if;
  end if;

  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.storage_path is distinct from old.storage_path) then
    perform private.assert_photo_uploaded(new.tenant_id, new.storage_path);
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- 파손 핀 번호 자동 채번, 판정 시각 강제, 사진 업로드 검사
create or replace function private.trg_damage_pins_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- RLS보다 먼저 도는 트리거가 계약 상태나 사진 존재 여부를 노출하지 않도록 INSERT 맨 앞에서 자격 검사
    if (select auth.uid()) is not null
       and not private.is_tenant_landlord(new.tenant_id)
    then
      raise exception 'permission_denied' using errcode = '42501';
    end if;

    -- 부모 계약을 잠가 pin_no 충돌을 막는다.
    perform 1 from public.tenants where id = new.tenant_id for update;

    select coalesce(max(p.pin_no), 0) + 1 into new.pin_no
    from public.damage_pins p
    where p.tenant_id = new.tenant_id;

    perform private.assert_photo_uploaded(new.tenant_id, new.after_photo_path);

    if new.verdict = 'pending' then
      new.judged_at := null;
    else
      new.judged_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- 부모 계약을 잠가 정산 전송과 경합하지 않게 한다. 부모가 없으면 cascade 삭제이므로 통과.
    perform 1 from public.tenants where id = old.tenant_id for update;
    return old;
  end if;

  -- UPDATE
  if new.tenant_id is distinct from old.tenant_id or new.pin_no is distinct from old.pin_no then
    raise exception 'pin_immutable' using errcode = 'P0001';
  end if;

  -- 부모 계약을 잠가 정산 전송과 경합하지 않게 한다.
  perform 1 from public.tenants where id = new.tenant_id for update;

  if new.after_photo_path is distinct from old.after_photo_path then
    perform private.assert_photo_uploaded(new.tenant_id, new.after_photo_path);
  end if;

  if new.verdict = 'pending' then
    new.judged_at := null;
  elsif new.verdict is distinct from old.verdict then
    new.judged_at := now();
  else
    new.judged_at := old.judged_at;
  end if;

  return new;
end;
$$;

-- 이의 번호 자동 채번, 서명 뒤 잠금, 답변은 reply_objection RPC만 허용
create or replace function private.trg_objections_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant_id uuid;
  v_signed_at timestamptz;
  v_in_reply_rpc boolean := coalesce(current_setting('app.reply_objection_rpc', true), '') = 'on';
begin
  -- RLS보다 먼저 도는 트리거가 계약 상태를 노출하지 않도록 INSERT 맨 앞에서 자격 검사
  if tg_op = 'INSERT'
     and (select auth.uid()) is not null
     and not private.is_tenant_user(new.tenant_id)
  then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and new.tenant_id is distinct from old.tenant_id then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  v_tenant_id := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;

  if tg_op = 'INSERT' then
    select t.signed_at into v_signed_at
    from public.tenants t
    where t.id = v_tenant_id
    for update;
  else
    select t.signed_at into v_signed_at
    from public.tenants t
    where t.id = v_tenant_id
    for no key update;
  end if;

  -- 부모 계약이 없으면 탈퇴/삭제 cascade이므로 통과
  if not found then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  -- 서명 뒤 잠금 (계약 삭제 cascade는 앞의 not found 분기로 통과, 서명 뒤에는 항목·사진이 따로 지워질 수 없음)
  if v_signed_at is not null then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'INSERT' then
    select coalesce(max(o.objection_no), 0) + 1 into new.objection_no
    from public.objections o
    where o.tenant_id = new.tenant_id;

    new.filed_at := now();
    new.reply := null;
    new.replied_at := null;

    if new.photo_path is not null then
      perform private.assert_photo_uploaded(new.tenant_id, new.photo_path);
    end if;
    return new;
  end if;

  -- UPDATE
  if new.objection_no is distinct from old.objection_no or new.filed_at is distinct from old.filed_at then
    raise exception 'objection_immutable' using errcode = 'P0001';
  end if;

  if (new.reply is distinct from old.reply or new.replied_at is distinct from old.replied_at)
     and not v_in_reply_rpc
  then
    raise exception 'reply_via_rpc_only' using errcode = 'P0001';
  end if;

  if new.photo_path is distinct from old.photo_path and new.photo_path is not null then
    perform private.assert_photo_uploaded(new.tenant_id, new.photo_path);
  end if;

  return new;
end;
$$;

-- 공유 이력은 추가 전용 (수정 전면 금지, 부모 계약이 남아 있으면 삭제도 금지)
create or replace function private.trg_record_shares_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.tenants t where t.id = old.tenant_id) then
      return old;
    end if;
    raise exception 'record_share_immutable' using errcode = 'P0001';
  end if;

  raise exception 'record_share_immutable' using errcode = 'P0001';
end;
$$;

-- 정산은 생성 시 미확인(confirmed_at is null)이어야 하며,
-- confirmed_at을 임차인 본인이 서버 시각(now())으로 최초 기록하는 것 외의 수정과
-- 부모 계약이 남아 있는 상태에서의 삭제를 금지한다.
create or replace function private.trg_settlements_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant_user_id uuid;
begin
  if tg_op = 'INSERT' then
    if new.confirmed_at is not null then
      raise exception 'settlement_locked' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if exists (select 1 from public.tenants t where t.id = old.tenant_id) then
      raise exception 'settlement_locked' using errcode = 'P0001';
    end if;
    return old;
  end if;

  -- UPDATE: 임차인 본인이 서버 시각(now())으로 confirmed_at을 최초 기록할 때만 허용
  if old.confirmed_at is null
     and new.confirmed_at is not null
     and new.confirmed_at = now()
     and new.id is not distinct from old.id
     and new.tenant_id is not distinct from old.tenant_id
     and new.version is not distinct from old.version
     and new.snapshot is not distinct from old.snapshot
     and new.deposit is not distinct from old.deposit
     and new.deduction is not distinct from old.deduction
     and new.returned is not distinct from old.returned
     and new.sent_at is not distinct from old.sent_at
  then
    select t.tenant_user_id into v_tenant_user_id
    from public.tenants t
    where t.id = old.tenant_id;

    if v_tenant_user_id is not null
       and (select auth.uid()) = v_tenant_user_id
    then
      return new;
    end if;
  end if;

  raise exception 'settlement_locked' using errcode = 'P0001';
end;
$$;

-- 증거 사진 원본 보존 및 등록 경로 재사용 금지:
--   - INSERT: 새 경로의 계약이 존재하고 이미 등록된 경로이면 photo_locked (미등록 새 경로는 서명 뒤에도 통과).
--             실제로 RLS가 적용되는 요청 역할(anon, authenticated)이면서 계약 당사자가 아닐 때만
--             상태를 노출하지 않고 return new로 넘겨 RLS 42501 처리.
--   - DELETE: 계약이 서명되었거나 등록된 경로이면 photo_locked.
--   - UPDATE: 옛 객체가 서명됨/등록됨이고 name/bucket_id/version/metadata가 바뀌면 photo_locked;
--             name/bucket_id 변경으로 등록된 경로로 옮겨도 photo_locked(옛 객체가 미등록이거나 다른 버킷이어도).
--             옛·새 계약이 다르면 id 오름차순으로 두 계약을 for share 잠근다.
create or replace function private.trg_storage_objects_protect_photos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_tenant_id uuid;
  v_new_tenant_id uuid;
  v_old_found boolean := false;
  v_new_found boolean := false;
  v_old_signed_at timestamptz;
  v_old_referenced boolean := false;
  v_dest_changed boolean := false;
begin
  if tg_op = 'INSERT' then
    if new.bucket_id is distinct from 'photos' then
      return new;
    end if;

    v_new_tenant_id := private.photo_path_tenant_id(new.name);
    if v_new_tenant_id is null then
      return new;
    end if;

    -- 실제로 RLS가 적용되는 요청 역할(anon, authenticated)이면서 계약 당사자가 아닐 때만
    -- 계약·경로 등록 상태를 노출하지 않도록 조기 반환해 RLS(42501)로 넘긴다.
    -- security definer 안에서는 current_user가 함수 주인이므로 current_setting('role', true)로 요청 역할을 본다.
    -- anon은 uid가 없어 is_tenant_party가 false이므로 RLS(42501)로 넘어가고,
    -- service_role과 테이블 주인은 uid가 무엇이든 아래 등록 여부 검사를 받는다.
    if coalesce(current_setting('role', true), '') in ('anon', 'authenticated')
       and not private.is_tenant_party(v_new_tenant_id)
    then
      return new;
    end if;

    perform 1
    from public.tenants t
    where t.id = v_new_tenant_id
    for share;

    if found then
      if private.photo_is_registered(v_new_tenant_id, new.name) then
        raise exception 'photo_locked' using errcode = 'P0001';
      end if;
    end if;

    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.bucket_id is distinct from 'photos' then
      return old;
    end if;

    v_old_tenant_id := private.photo_path_tenant_id(old.name);
    if v_old_tenant_id is null then
      return old;
    end if;

    -- 서명·사진 등록과 직렬화하기 위해 계약 행을 공유 잠금(for share)한다.
    select t.signed_at into v_old_signed_at
    from public.tenants t
    where t.id = v_old_tenant_id
    for share;

    -- 이미 지워진 계약의 사진은 탈퇴 뒤 저장소 정리 작업을 위해 통과
    if not found then
      return old;
    end if;

    -- 계약 잠금 다음에 별도 문장으로 등록 여부를 검사한다.
    if v_old_signed_at is null then
      v_old_referenced := private.photo_is_registered(v_old_tenant_id, old.name);
    end if;

    if v_old_signed_at is not null or v_old_referenced then
      raise exception 'photo_locked' using errcode = 'P0001';
    end if;

    return old;
  end if;

  -- UPDATE
  v_dest_changed := (new.name is distinct from old.name or new.bucket_id is distinct from old.bucket_id);
  v_old_tenant_id := case when old.bucket_id = 'photos' then private.photo_path_tenant_id(old.name) else null end;
  v_new_tenant_id := case when v_dest_changed and new.bucket_id = 'photos' then private.photo_path_tenant_id(new.name) else null end;

  if v_old_tenant_id is null and v_new_tenant_id is null then
    return new;
  end if;

  -- 옛·새 계약이 다르면 교착 방지를 위해 id 오름차순으로 잠근다.
  if v_old_tenant_id is not null and v_new_tenant_id is not null and v_old_tenant_id <> v_new_tenant_id then
    if v_old_tenant_id < v_new_tenant_id then
      select t.signed_at into v_old_signed_at
      from public.tenants t
      where t.id = v_old_tenant_id
      for share;
      v_old_found := found;

      perform 1
      from public.tenants t
      where t.id = v_new_tenant_id
      for share;
      v_new_found := found;
    else
      perform 1
      from public.tenants t
      where t.id = v_new_tenant_id
      for share;
      v_new_found := found;

      select t.signed_at into v_old_signed_at
      from public.tenants t
      where t.id = v_old_tenant_id
      for share;
      v_old_found := found;
    end if;
  elsif v_old_tenant_id is not null then
    select t.signed_at into v_old_signed_at
    from public.tenants t
    where t.id = v_old_tenant_id
    for share;
    v_old_found := found;
    if v_new_tenant_id = v_old_tenant_id then
      v_new_found := v_old_found;
    end if;
  else
    perform 1
    from public.tenants t
    where t.id = v_new_tenant_id
    for share;
    v_new_found := found;
  end if;

  -- 계약 잠금 다음에 별도 문장으로 등록 여부를 검사한다.
  if v_old_found then
    if v_old_signed_at is null then
      v_old_referenced := private.photo_is_registered(v_old_tenant_id, old.name);
    end if;

    if (v_old_signed_at is not null or v_old_referenced)
       and (
         v_dest_changed
         or (to_jsonb(new) -> 'version') is distinct from (to_jsonb(old) -> 'version')
         or (to_jsonb(new) -> 'metadata') is distinct from (to_jsonb(old) -> 'metadata')
       )
    then
      raise exception 'photo_locked' using errcode = 'P0001';
    end if;
  end if;

  if v_new_found then
    if private.photo_is_registered(v_new_tenant_id, new.name) then
      raise exception 'photo_locked' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

-- 핵심 기록·저장소 테이블의 TRUNCATE 전면 차단
create or replace function private.trg_block_truncate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'truncate_blocked' using errcode = 'P0001';
end;
$$;

-- 채팅 메시지 작성 검증: from_tenant/created_at 강제, 차단 검사, 첨부 경로 검사
create or replace function private.trg_chat_messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_landlord_id uuid;
  v_tenant_user_id uuid;
  v_elem jsonb;
begin
  -- RLS보다 먼저 도는 트리거가 계약 상태·차단 여부를 노출하지 않도록 INSERT 맨 앞에서 자격 검사
  if (select auth.uid()) is not null
     and not private.is_tenant_party(new.tenant_id)
  then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  new.created_at := now();

  select t.landlord_id, t.tenant_user_id
    into v_landlord_id, v_tenant_user_id
  from public.tenants t
  where t.id = new.tenant_id
  for no key update;

  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if new.card_type is null then
    -- 일반 메시지: 발신자 기반 from_tenant 강제
    if new.sender_id is not null and new.sender_id = v_tenant_user_id then
      new.from_tenant := true;
    elsif new.sender_id is not null and new.sender_id = v_landlord_id then
      new.from_tenant := false;
    else
      raise exception 'not_found' using errcode = 'P0001';
    end if;

    -- 한쪽이라도 차단하면 양쪽 다 일반 메시지 차단
    if exists (
      select 1 from public.chat_blocks cb where cb.tenant_id = new.tenant_id
    ) then
      raise exception 'chat_blocked' using errcode = 'P0001';
    end if;
  else
    -- 공유/정산 카드는 임대인이 보내며 차단 중에도 허용된다.
    new.from_tenant := false;
  end if;

  -- 첨부 파일은 최대 10개의 문자열 배열이며, 모두 해당 계약 폴더에 올라와 있어야 함
  for v_elem in select * from jsonb_array_elements(coalesce(new.attachment_paths, '[]'::jsonb))
  loop
    if jsonb_typeof(v_elem) <> 'string' then
      raise exception 'photo_not_uploaded' using errcode = 'P0001';
    end if;
    perform private.assert_photo_uploaded(new.tenant_id, v_elem #>> '{}');
  end loop;

  return new;
end;
$$;

-- 모든 트리거 함수는 public, anon, authenticated, service_role에서 execute 회수
revoke all on function private.trg_profiles_before_delete() from public, anon, authenticated, service_role;
revoke all on function private.trg_tenants_before_insert() from public, anon, authenticated, service_role;
revoke all on function private.trg_tenants_before_update() from public, anon, authenticated, service_role;
revoke all on function private.trg_tenants_before_delete() from public, anon, authenticated, service_role;
revoke all on function private.trg_record_items_lock() from public, anon, authenticated, service_role;
revoke all on function private.trg_record_photos_lock_and_validate() from public, anon, authenticated, service_role;
revoke all on function private.trg_damage_pins_before_write() from public, anon, authenticated, service_role;
revoke all on function private.trg_objections_before_write() from public, anon, authenticated, service_role;
revoke all on function private.trg_record_shares_before_write() from public, anon, authenticated, service_role;
revoke all on function private.trg_settlements_before_write() from public, anon, authenticated, service_role;
revoke all on function private.trg_chat_messages_before_insert() from public, anon, authenticated, service_role;
revoke all on function private.trg_storage_objects_protect_photos() from public, anon, authenticated, service_role;
revoke all on function private.trg_block_truncate() from public, anon, authenticated, service_role;

-- 트리거 부착
create trigger trg_profiles_before_delete
  before delete on public.profiles
  for each row execute function private.trg_profiles_before_delete();

create trigger trg_tenants_before_insert
  before insert on public.tenants
  for each row execute function private.trg_tenants_before_insert();

create trigger trg_tenants_before_update
  before update on public.tenants
  for each row execute function private.trg_tenants_before_update();

create trigger trg_tenants_before_delete
  before delete on public.tenants
  for each row execute function private.trg_tenants_before_delete();

create trigger trg_record_items_lock
  before insert or update or delete on public.record_items
  for each row execute function private.trg_record_items_lock();

create trigger trg_record_photos_lock_and_validate
  before insert or update or delete on public.record_photos
  for each row execute function private.trg_record_photos_lock_and_validate();

create trigger trg_damage_pins_before_write
  before insert or update or delete on public.damage_pins
  for each row execute function private.trg_damage_pins_before_write();

create trigger trg_objections_before_write
  before insert or update or delete on public.objections
  for each row execute function private.trg_objections_before_write();

create trigger trg_record_shares_before_write
  before update or delete on public.record_shares
  for each row execute function private.trg_record_shares_before_write();

create trigger trg_settlements_before_write
  before insert or update or delete on public.settlements
  for each row execute function private.trg_settlements_before_write();

create trigger trg_chat_messages_before_insert
  before insert on public.chat_messages
  for each row execute function private.trg_chat_messages_before_insert();

create trigger trg_tenants_block_truncate
  before truncate on public.tenants
  for each statement execute function private.trg_block_truncate();

create trigger trg_record_items_block_truncate
  before truncate on public.record_items
  for each statement execute function private.trg_block_truncate();

create trigger trg_record_photos_block_truncate
  before truncate on public.record_photos
  for each statement execute function private.trg_block_truncate();

create trigger trg_damage_pins_block_truncate
  before truncate on public.damage_pins
  for each statement execute function private.trg_block_truncate();

create trigger trg_objections_block_truncate
  before truncate on public.objections
  for each statement execute function private.trg_block_truncate();

create trigger trg_record_shares_block_truncate
  before truncate on public.record_shares
  for each statement execute function private.trg_block_truncate();

create trigger trg_settlements_block_truncate
  before truncate on public.settlements
  for each statement execute function private.trg_block_truncate();

create trigger trg_chat_messages_block_truncate
  before truncate on public.chat_messages
  for each statement execute function private.trg_block_truncate();

-- ----------------------------------------------------------------------------
-- 5. 기본 권한 회수 및 최소 권한 부여 (anon 권한 없음, truncate 금지)
-- ----------------------------------------------------------------------------

revoke all on table public.profiles from public, anon, authenticated, service_role;
revoke all on table public.buildings from public, anon, authenticated, service_role;
revoke all on table public.tenants from public, anon, authenticated, service_role;
revoke all on table public.invites from public, anon, authenticated, service_role;
revoke all on table public.record_items from public, anon, authenticated, service_role;
revoke all on table public.record_photos from public, anon, authenticated, service_role;
revoke all on table public.damage_pins from public, anon, authenticated, service_role;
revoke all on table public.objections from public, anon, authenticated, service_role;
revoke all on table public.record_shares from public, anon, authenticated, service_role;
revoke all on table public.settlements from public, anon, authenticated, service_role;
revoke all on table public.chat_messages from public, anon, authenticated, service_role;
revoke all on table public.chat_reads from public, anon, authenticated, service_role;
revoke all on table public.chat_blocks from public, anon, authenticated, service_role;
revoke all on table public.reports from public, anon, authenticated, service_role;

-- service_role은 읽기(select) 전용이다.
-- 탈퇴는 auth.users 삭제에 따른 cascade(테이블 주인 권한)로 처리되므로 service_role의 쓰기 권한이 필요 없다.
grant select on table public.profiles to service_role;
grant select on table public.buildings to service_role;
grant select on table public.tenants to service_role;
grant select on table public.invites to service_role;
grant select on table public.record_items to service_role;
grant select on table public.record_photos to service_role;
grant select on table public.damage_pins to service_role;
grant select on table public.objections to service_role;
grant select on table public.record_shares to service_role;
grant select on table public.settlements to service_role;
grant select on table public.chat_messages to service_role;
grant select on table public.chat_reads to service_role;
grant select on table public.chat_blocks to service_role;
grant select on table public.reports to service_role;

-- profiles: 본인만 select/insert/update
grant select on table public.profiles to authenticated;
grant insert (id, name, phone, last_role) on table public.profiles to authenticated;
grant update (name, phone, last_role) on table public.profiles to authenticated;

-- buildings: 임대인 select/insert/update (삭제는 RPC만)
grant select on table public.buildings to authenticated;
grant insert (id, name, units, address) on table public.buildings to authenticated;
grant update (name, units, address) on table public.buildings to authenticated;

-- tenants: 당사자 select, 임대인만 계약 내용 insert/update (상태·시각·revision·삭제 금지)
-- 양쪽 탈퇴로 지워진 계약의 id를 다시 써서 남은 사진을 보는 구멍을 막기 위해 id는 서버가 만든다.
grant select on table public.tenants to authenticated;
grant insert (
  building_id, tenant_name, landlord_name, unit, address,
  occupants, start_date, end_date, deposit, monthly_rent, pay_day,
  move_in_recorded_at, move_out_shot_at, room_json, extra_categories
) on table public.tenants to authenticated;
grant update (
  building_id, tenant_name, landlord_name, unit, address,
  occupants, start_date, end_date, deposit, monthly_rent, pay_day,
  move_in_recorded_at, move_out_shot_at, room_json, extra_categories
) on table public.tenants to authenticated;

-- invites: 클라이언트 권한 전혀 없음

-- record_items
grant select, delete on table public.record_items to authenticated;
grant insert (id, tenant_id, room, name, standard, shot_at, sort_order) on table public.record_items to authenticated;
grant update (room, name, standard, shot_at, sort_order) on table public.record_items to authenticated;

-- record_photos (shared_at은 share_record RPC만 변경)
grant select, delete on table public.record_photos to authenticated;
grant insert (id, item_id, tenant_id, storage_path, room, pin_x, pin_y, pin_h, marks) on table public.record_photos to authenticated;
grant update (item_id, storage_path, room, pin_x, pin_y, pin_h, marks) on table public.record_photos to authenticated;

-- damage_pins (pin_no, judged_at은 트리거가 결정)
grant select, delete on table public.damage_pins to authenticated;
grant insert (
  id, tenant_id, item_id, room, x, y, h,
  before_photo_id, after_photo_path, memo, reason, verdict, cost
) on table public.damage_pins to authenticated;
grant update (
  item_id, room, x, y, h,
  before_photo_id, after_photo_path, memo, reason, verdict, cost
) on table public.damage_pins to authenticated;

-- objections (objection_no, filed_at, reply, replied_at은 서버/RPC가 결정)
grant select, delete on table public.objections to authenticated;
grant insert (
  id, tenant_id, item_id, before_photo_id, kind, target_name,
  room, x, y, h, photo_path, reason
) on table public.objections to authenticated;
grant update (
  item_id, before_photo_id, kind, target_name,
  room, x, y, h, photo_path, reason
) on table public.objections to authenticated;

-- record_shares, settlements: 클라이언트는 select만
grant select on table public.record_shares to authenticated;
grant select on table public.settlements to authenticated;

-- chat_messages: select + 지정된 열만 insert (update/delete 없음)
grant select on table public.chat_messages to authenticated;
grant insert (id, tenant_id, body, attachment_paths, pin_no, objection_no) on table public.chat_messages to authenticated;

-- chat_reads: 당사자 select, 자기 행 insert/update
grant select on table public.chat_reads to authenticated;
grant insert (tenant_id, last_read_at) on table public.chat_reads to authenticated;
grant update (last_read_at) on table public.chat_reads to authenticated;

-- chat_blocks: 자기 행 select/insert/delete
grant select, delete on table public.chat_blocks to authenticated;
grant insert (tenant_id) on table public.chat_blocks to authenticated;

-- reports: 자기 것 select/insert
grant select on table public.reports to authenticated;
grant insert (id, tenant_id, message_id, reason) on table public.reports to authenticated;

-- ----------------------------------------------------------------------------
-- 6. RLS 활성화 및 명령별 정책 (to authenticated, (select auth.uid()), for all 금지)
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.buildings enable row level security;
alter table public.tenants enable row level security;
alter table public.invites enable row level security;
alter table public.record_items enable row level security;
alter table public.record_photos enable row level security;
alter table public.damage_pins enable row level security;
alter table public.objections enable row level security;
alter table public.record_shares enable row level security;
alter table public.settlements enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;
alter table public.chat_blocks enable row level security;
alter table public.reports enable row level security;

-- profiles
create policy "profiles_select_self" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles_insert_self" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- buildings
create policy "buildings_select_owner" on public.buildings
  for select to authenticated
  using (landlord_id = (select auth.uid()));
create policy "buildings_insert_owner" on public.buildings
  for insert to authenticated
  with check (landlord_id = (select auth.uid()));
create policy "buildings_update_owner" on public.buildings
  for update to authenticated
  using (landlord_id = (select auth.uid()))
  with check (landlord_id = (select auth.uid()));

-- tenants
create policy "tenants_select_party" on public.tenants
  for select to authenticated
  using (landlord_id = (select auth.uid()) or tenant_user_id = (select auth.uid()));
create policy "tenants_insert_landlord" on public.tenants
  for insert to authenticated
  with check (
    landlord_id = (select auth.uid())
    and building_id is not null
    and exists (
      select 1 from public.buildings b
      where b.id = tenants.building_id and b.landlord_id = (select auth.uid())
    )
  );
create policy "tenants_update_landlord" on public.tenants
  for update to authenticated
  using (landlord_id = (select auth.uid()))
  with check (
    landlord_id = (select auth.uid())
    and (
      building_id is null
      or exists (
        select 1 from public.buildings b
        where b.id = tenants.building_id and b.landlord_id = (select auth.uid())
      )
    )
  );

-- record_items
create policy "record_items_select_party" on public.record_items
  for select to authenticated
  using (private.is_tenant_party(tenant_id));
create policy "record_items_insert_landlord" on public.record_items
  for insert to authenticated
  with check (private.is_tenant_landlord(tenant_id));
create policy "record_items_update_landlord" on public.record_items
  for update to authenticated
  using (private.is_tenant_landlord(tenant_id))
  with check (private.is_tenant_landlord(tenant_id));
create policy "record_items_delete_landlord" on public.record_items
  for delete to authenticated
  using (private.is_tenant_landlord(tenant_id));

-- record_photos
create policy "record_photos_select_party" on public.record_photos
  for select to authenticated
  using (private.is_tenant_party(tenant_id));
create policy "record_photos_insert_landlord" on public.record_photos
  for insert to authenticated
  with check (private.is_tenant_landlord(tenant_id));
create policy "record_photos_update_landlord" on public.record_photos
  for update to authenticated
  using (private.is_tenant_landlord(tenant_id))
  with check (private.is_tenant_landlord(tenant_id));
create policy "record_photos_delete_landlord" on public.record_photos
  for delete to authenticated
  using (private.is_tenant_landlord(tenant_id));

-- damage_pins
create policy "damage_pins_select_party" on public.damage_pins
  for select to authenticated
  using (private.is_tenant_party(tenant_id));
create policy "damage_pins_insert_landlord" on public.damage_pins
  for insert to authenticated
  with check (private.is_tenant_landlord(tenant_id));
create policy "damage_pins_update_landlord" on public.damage_pins
  for update to authenticated
  using (private.is_tenant_landlord(tenant_id))
  with check (private.is_tenant_landlord(tenant_id));
create policy "damage_pins_delete_landlord" on public.damage_pins
  for delete to authenticated
  using (private.is_tenant_landlord(tenant_id));

-- objections
create policy "objections_select_party" on public.objections
  for select to authenticated
  using (private.is_tenant_party(tenant_id));
create policy "objections_insert_tenant" on public.objections
  for insert to authenticated
  with check (private.is_tenant_user(tenant_id));
create policy "objections_update_tenant" on public.objections
  for update to authenticated
  using (private.is_tenant_user(tenant_id))
  with check (private.is_tenant_user(tenant_id));
create policy "objections_delete_tenant" on public.objections
  for delete to authenticated
  using (private.is_tenant_user(tenant_id));

-- record_shares
create policy "record_shares_select_party" on public.record_shares
  for select to authenticated
  using (private.is_tenant_party(tenant_id));

-- settlements
create policy "settlements_select_party" on public.settlements
  for select to authenticated
  using (private.is_tenant_party(tenant_id));

-- chat_messages
create policy "chat_messages_select_party" on public.chat_messages
  for select to authenticated
  using (private.is_tenant_party(tenant_id));
create policy "chat_messages_insert_party" on public.chat_messages
  for insert to authenticated
  with check (
    private.is_tenant_party(tenant_id)
    and sender_id = (select auth.uid())
    and card_type is null
  );

-- chat_reads
create policy "chat_reads_select_party" on public.chat_reads
  for select to authenticated
  using (private.is_tenant_party(tenant_id));
create policy "chat_reads_insert_self" on public.chat_reads
  for insert to authenticated
  with check (private.is_tenant_party(tenant_id) and user_id = (select auth.uid()));
create policy "chat_reads_update_self" on public.chat_reads
  for update to authenticated
  using (private.is_tenant_party(tenant_id) and user_id = (select auth.uid()))
  with check (private.is_tenant_party(tenant_id) and user_id = (select auth.uid()));

-- chat_blocks
create policy "chat_blocks_select_self" on public.chat_blocks
  for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy "chat_blocks_insert_self" on public.chat_blocks
  for insert to authenticated
  with check (private.is_tenant_party(tenant_id) and blocker_id = (select auth.uid()));
create policy "chat_blocks_delete_self" on public.chat_blocks
  for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- reports
create policy "reports_select_self" on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()));
create policy "reports_insert_self" on public.reports
  for insert to authenticated
  with check (private.is_tenant_party(tenant_id) and reporter_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 7. RPC 함수 (security definer, authenticated에만 execute)
-- ----------------------------------------------------------------------------

-- 1) 확인 요청 및 초대 발급 (임대인)
create or replace function public.request_confirm(p_tenant_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant public.tenants%rowtype;
  v_token text;
  v_code text := '';
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_entropy bytea;
  v_idx integer := 0;
  v_byte integer;
  v_expires_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into v_tenant
  from public.tenants
  where id = p_tenant_id
  for update;

  if not found or v_tenant.landlord_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if v_tenant.tenant_left_at is not null then
    raise exception 'tenant_left' using errcode = 'P0001';
  end if;

  if v_tenant.signed_at is not null then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.record_photos where tenant_id = p_tenant_id) then
    raise exception 'record_empty' using errcode = 'P0001';
  end if;

  update public.tenants
  set confirm_stage = case when confirm_stage = 'none' then 'sent' else confirm_stage end,
      confirm_sent_at = coalesce(confirm_sent_at, now())
  where id = p_tenant_id;

  if v_tenant.tenant_user_id is not null then
    return jsonb_build_object('token', null, 'code', null, 'expires_at', null);
  end if;

  -- 기존 미사용 초대 제거 (잠금 순서: tenants -> invites)
  delete from public.invites
  where tenant_id = p_tenant_id
    and redeemed_at is null;

  -- 난수 토큰 (64자 hex, pgcrypto 미사용)
  v_token := encode(
    sha256(convert_to(gen_random_uuid()::text || ':' || gen_random_uuid()::text, 'UTF8')),
    'hex'
  );

  -- 헷갈리는 글자(0, O, 1, I, L)를 뺀 31자 알파벳에서 기각 표집으로 편향 없이 6자 생성
  v_entropy := sha256(convert_to(gen_random_uuid()::text || ':' || gen_random_uuid()::text, 'UTF8'));
  while char_length(v_code) < 6 loop
    if v_idx >= octet_length(v_entropy) then
      v_entropy := sha256(v_entropy || convert_to(gen_random_uuid()::text, 'UTF8'));
      v_idx := 0;
    end if;
    v_byte := get_byte(v_entropy, v_idx);
    v_idx := v_idx + 1;
    if v_byte < 248 then
      v_code := v_code || substr(v_alphabet, (v_byte % 31) + 1, 1);
    end if;
  end loop;

  v_expires_at := now() + interval '7 days';

  insert into public.invites (tenant_id, token_hash, code_hash, expires_at)
  values (
    p_tenant_id,
    sha256(convert_to(v_token, 'UTF8')),
    sha256(convert_to(v_token || ':' || v_code, 'UTF8')),
    v_expires_at
  );

  return jsonb_build_object(
    'token', v_token,
    'code', v_code,
    'expires_at', v_expires_at
  );
end;
$$;

-- 2) 초대 수락 (로그인한 사용자, 실패 횟수를 저장하기 위해 예외 대신 jsonb 반환)
create or replace function public.redeem_invite(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_token_hash bytea;
  v_invite_tenant_id uuid;
  v_tenant public.tenants%rowtype;
  v_invite public.invites%rowtype;
  v_norm_code text;
  v_code_hash bytea;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'profile_required' using errcode = 'P0001';
  end if;

  if p_token is null or btrim(p_token) = '' then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'attempts_left', 0);
  end if;

  v_token_hash := sha256(convert_to(btrim(p_token), 'UTF8'));

  -- 잠금 순서: tenants -> invites (request_confirm과 동일하게 교착 방지)
  select i.tenant_id into v_invite_tenant_id
  from public.invites i
  where i.token_hash = v_token_hash;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'attempts_left', 0);
  end if;

  select * into v_tenant
  from public.tenants t
  where t.id = v_invite_tenant_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'attempts_left', 0);
  end if;

  select * into v_invite
  from public.invites i
  where i.token_hash = v_token_hash
    and i.tenant_id = v_invite_tenant_id
  for update;

  if not found
     or v_invite.redeemed_at is not null
     or v_invite.expires_at <= now()
     or v_invite.attempts >= 5
     or v_tenant.tenant_user_id is not null
     or v_tenant.tenant_left_at is not null
  then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'attempts_left', 0);
  end if;

  if v_tenant.landlord_id = v_uid then
    return jsonb_build_object(
      'ok', false,
      'reason', 'own_contract',
      'attempts_left', greatest(0, 5 - v_invite.attempts)
    );
  end if;

  v_norm_code := upper(btrim(coalesce(p_code, '')));
  v_code_hash := sha256(convert_to(btrim(p_token) || ':' || v_norm_code, 'UTF8'));

  if v_code_hash is distinct from v_invite.code_hash then
    update public.invites
    set attempts = attempts + 1
    where id = v_invite.id;

    return jsonb_build_object(
      'ok', false,
      'reason', 'wrong_code',
      'attempts_left', greatest(0, 5 - (v_invite.attempts + 1))
    );
  end if;

  update public.tenants
  set tenant_user_id = v_uid
  where id = v_tenant.id;

  update public.invites
  set redeemed_at = now()
  where id = v_invite.id;

  return jsonb_build_object('ok', true, 'tenant_id', v_tenant.id);
end;
$$;

-- 3) 입주 기록 공유 (임대인)
create or replace function public.share_record(p_tenant_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant public.tenants%rowtype;
  v_item_count integer;
  v_items jsonb;
  v_prev_ids uuid[];
  v_added_ids uuid[];
  v_share_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into v_tenant
  from public.tenants
  where id = p_tenant_id
  for update;

  if not found or v_tenant.landlord_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if v_tenant.signed_at is not null then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  select count(*) into v_item_count
  from public.record_items
  where tenant_id = p_tenant_id;

  if v_item_count = 0 then
    raise exception 'record_empty' using errcode = 'P0001';
  end if;

  -- 고정 순서 스냅샷 생성
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', ri.id,
        'name', ri.name,
        'room', ri.room,
        'standard', ri.standard,
        'photos', coalesce((
          select jsonb_agg(
            jsonb_build_object('id', rp.id, 'path', rp.storage_path)
            order by rp.created_at, rp.id
          )
          from public.record_photos rp
          where rp.item_id = ri.id
            and rp.tenant_id = p_tenant_id
        ), '[]'::jsonb)
      )
      order by ri.sort_order, ri.created_at, ri.id
    ),
    '[]'::jsonb
  ) into v_items
  from public.record_items ri
  where ri.tenant_id = p_tenant_id;

  select coalesce(array_agg((elem ->> 'id')::uuid), '{}'::uuid[])
    into v_prev_ids
  from public.record_shares rs
  cross join lateral jsonb_array_elements(rs.items) as elem
  where rs.id = (
    select id from public.record_shares
    where tenant_id = p_tenant_id
    order by shared_at desc, id desc
    limit 1
  );

  select coalesce(array_agg(ri.id order by ri.sort_order, ri.created_at, ri.id), '{}'::uuid[])
    into v_added_ids
  from public.record_items ri
  where ri.tenant_id = p_tenant_id
    and not (ri.id = any(v_prev_ids));

  -- shared_at만 갱신 (트리거가 revision은 올리지 않음)
  update public.record_photos
  set shared_at = coalesce(shared_at, now())
  where tenant_id = p_tenant_id
    and shared_at is null;

  insert into public.record_shares (tenant_id, items, added_ids)
  values (p_tenant_id, v_items, v_added_ids)
  returning id into v_share_id;

  insert into public.chat_messages (tenant_id, sender_id, body, card_type, share_id)
  values (p_tenant_id, v_uid, '입주 기록을 공유했어요.', 'share', v_share_id);

  return v_share_id;
end;
$$;

-- 4) 입주 기록 최종 동의/서명 (임차인 본인만)
create or replace function public.sign_record(p_tenant_id uuid, p_seen_revision integer)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant public.tenants%rowtype;
  v_signed_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into v_tenant
  from public.tenants
  where id = p_tenant_id
  for update;

  if not found or v_tenant.tenant_user_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if v_tenant.signed_at is not null then
    raise exception 'already_signed' using errcode = 'P0001';
  end if;

  if v_tenant.confirm_stage <> 'sent' then
    raise exception 'not_requested' using errcode = 'P0001';
  end if;

  if p_seen_revision is distinct from v_tenant.record_revision then
    raise exception 'record_changed' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.record_photos rp
    where rp.tenant_id = p_tenant_id
      and not exists (
        select 1
        from storage.objects o
        where o.bucket_id = 'photos'
          and o.name = rp.storage_path
      )
  ) then
    raise exception 'photo_missing' using errcode = 'P0001';
  end if;

  v_signed_at := now();

  update public.tenants
  set confirm_stage = 'done',
      signed_at = v_signed_at
  where id = p_tenant_id;

  return v_signed_at;
end;
$$;

-- 5) 이의 답변 (임대인)
create or replace function public.reply_objection(p_objection_id uuid, p_reply text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant_id uuid;
  v_tenant public.tenants%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select o.tenant_id into v_tenant_id
  from public.objections o
  where o.id = p_objection_id;

  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  select * into v_tenant
  from public.tenants t
  where t.id = v_tenant_id
  for update;

  if not found or v_tenant.landlord_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if v_tenant.signed_at is not null then
    raise exception 'record_locked' using errcode = 'P0001';
  end if;

  if p_reply is null or btrim(p_reply) = '' then
    raise exception 'reply_empty' using errcode = 'P0001';
  end if;

  perform set_config('app.reply_objection_rpc', 'on', true);

  update public.objections
  set reply = btrim(p_reply),
      replied_at = now()
  where id = p_objection_id
    and tenant_id = v_tenant_id;

  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  update public.tenants
  set record_revision = record_revision + 1
  where id = v_tenant_id;
end;
$$;

-- 6) 퇴거 정산 전송 (임대인, 서버가 핀에서 직접 계산)
create or replace function public.send_settlement(p_tenant_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant public.tenants%rowtype;
  v_pending_count bigint;
  v_deduction bigint;
  v_returned bigint;
  v_pins jsonb;
  v_snapshot jsonb;
  v_last_version integer;
  v_last_snapshot jsonb;
  v_settlement_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into v_tenant
  from public.tenants
  where id = p_tenant_id
  for update;

  if not found or v_tenant.landlord_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if v_tenant.tenant_user_id is null then
    raise exception 'tenant_not_joined' using errcode = 'P0001';
  end if;

  select count(*) filter (where dp.verdict = 'pending'),
         coalesce(sum(dp.cost) filter (where dp.verdict = 'damaged'), 0)::bigint,
         coalesce(
           jsonb_agg(
             jsonb_build_object(
               'pin_no', dp.pin_no,
               'item_id', dp.item_id,
               'item_name', ri.name,
               'room', dp.room,
               'x', dp.x,
               'y', dp.y,
               'h', dp.h,
               'before_photo_path', rp.storage_path,
               'after_photo_path', dp.after_photo_path,
               'memo', dp.memo,
               'reason', dp.reason,
               'verdict', dp.verdict,
               'cost', dp.cost
             )
             order by dp.pin_no
           ),
           '[]'::jsonb
         )
    into v_pending_count, v_deduction, v_pins
  from public.damage_pins dp
  join public.record_items ri on ri.id = dp.item_id and ri.tenant_id = dp.tenant_id
  left join public.record_photos rp on rp.id = dp.before_photo_id and rp.tenant_id = dp.tenant_id
  where dp.tenant_id = p_tenant_id;

  if v_pending_count > 0 then
    raise exception 'pins_pending' using errcode = 'P0001';
  end if;

  v_returned := greatest(0, v_tenant.deposit - v_deduction);

  v_snapshot := jsonb_build_object(
    'deposit', v_tenant.deposit,
    'deduction', v_deduction,
    'returned', v_returned,
    'pins', v_pins
  );

  select s.version, s.snapshot
    into v_last_version, v_last_snapshot
  from public.settlements s
  where s.tenant_id = p_tenant_id
  order by s.version desc
  limit 1;

  if v_last_snapshot is not null and v_last_snapshot = v_snapshot then
    raise exception 'settlement_unchanged' using errcode = 'P0001';
  end if;

  insert into public.settlements (
    tenant_id, version, snapshot, deposit, deduction, returned
  ) values (
    p_tenant_id, coalesce(v_last_version, 0) + 1, v_snapshot,
    v_tenant.deposit, v_deduction, v_returned
  )
  returning id into v_settlement_id;

  insert into public.chat_messages (tenant_id, sender_id, body, card_type, settlement_id)
  values (p_tenant_id, v_uid, '퇴거 정산 내역을 보냈어요.', 'settle', v_settlement_id);

  return v_settlement_id;
end;
$$;

-- 7) 퇴거 정산 확인 (임차인 본인만)
create or replace function public.confirm_settlement(p_settlement_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_settlement public.settlements%rowtype;
  v_tenant public.tenants%rowtype;
  v_max_version integer;
  v_confirmed_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into v_settlement
  from public.settlements
  where id = p_settlement_id;

  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  select * into v_tenant
  from public.tenants
  where id = v_settlement.tenant_id
  for update;

  if not found or v_tenant.tenant_user_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  select * into v_settlement
  from public.settlements
  where id = p_settlement_id
  for update;

  select max(version) into v_max_version
  from public.settlements
  where tenant_id = v_tenant.id;

  if v_settlement.version is distinct from v_max_version then
    raise exception 'settlement_outdated' using errcode = 'P0001';
  end if;

  if v_settlement.confirmed_at is not null then
    raise exception 'already_confirmed' using errcode = 'P0001';
  end if;

  v_confirmed_at := now();

  update public.settlements
  set confirmed_at = v_confirmed_at
  where id = p_settlement_id;

  return v_confirmed_at;
end;
$$;

-- 8) 계약 삭제/숨김 (임대인)
create or replace function public.remove_tenant(p_tenant_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant public.tenants%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into v_tenant
  from public.tenants
  where id = p_tenant_id
  for update;

  if not found or v_tenant.landlord_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if v_tenant.signed_at is null and v_tenant.tenant_user_id is null then
    delete from public.tenants where id = p_tenant_id;
    return 'deleted';
  end if;

  update public.tenants
  set landlord_hidden_at = coalesce(landlord_hidden_at, now())
  where id = p_tenant_id;

  return 'hidden';
end;
$$;

-- 9) 건물 삭제 (딸린 계약마다 remove_tenant 규칙 적용 후 삭제)
create or replace function public.remove_building(p_building_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_building public.buildings%rowtype;
  v_tid uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into v_building
  from public.buildings
  where id = p_building_id
  for update;

  if not found or v_building.landlord_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  for v_tid in
    select id from public.tenants where building_id = p_building_id order by id
  loop
    perform public.remove_tenant(v_tid);
  end loop;

  delete from public.buildings where id = p_building_id;
end;
$$;

-- 모든 RPC: public, anon, authenticated, service_role에서 회수 후 authenticated에만 execute 부여
revoke all on function public.request_confirm(uuid) from public, anon, authenticated, service_role;
revoke all on function public.redeem_invite(text, text) from public, anon, authenticated, service_role;
revoke all on function public.share_record(uuid) from public, anon, authenticated, service_role;
revoke all on function public.sign_record(uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.reply_objection(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.send_settlement(uuid) from public, anon, authenticated, service_role;
revoke all on function public.confirm_settlement(uuid) from public, anon, authenticated, service_role;
revoke all on function public.remove_tenant(uuid) from public, anon, authenticated, service_role;
revoke all on function public.remove_building(uuid) from public, anon, authenticated, service_role;

grant execute on function public.request_confirm(uuid) to authenticated;
grant execute on function public.redeem_invite(text, text) to authenticated;
grant execute on function public.share_record(uuid) to authenticated;
grant execute on function public.sign_record(uuid, integer) to authenticated;
grant execute on function public.reply_objection(uuid, text) to authenticated;
grant execute on function public.send_settlement(uuid) to authenticated;
grant execute on function public.confirm_settlement(uuid) to authenticated;
grant execute on function public.remove_tenant(uuid) to authenticated;
grant execute on function public.remove_building(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 8. Storage 버킷(photos) 및 정책 (update/delete 정책 없음)
--    storage.objects의 RLS는 Supabase가 이미 켜 두므로 alter table 하지 않는다.
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "photos_party_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos'
    and private.is_tenant_party(private.photo_path_tenant_id(name))
  );

create policy "photos_party_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and private.is_tenant_party(private.photo_path_tenant_id(name))
  );

create trigger trg_storage_objects_protect_photos
  before insert or update or delete on storage.objects
  for each row execute function private.trg_storage_objects_protect_photos();

create trigger trg_storage_objects_block_truncate
  before truncate on storage.objects
  for each statement execute function private.trg_block_truncate();
