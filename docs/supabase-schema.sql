-- ============================================================================
-- 다시비움(dasibium-app) Supabase MVP 스키마 · RLS 정책 · 타임스탬프 트리거
-- 대상: src/types/domain.ts 기준 1:1 매핑
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. 사용자 프로필 (Supabase Auth auth.users 확장)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('landlord', 'tenant')),
  name text not null,
  phone text,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. 건물 (Building)
-- ----------------------------------------------------------------------------
create table if not exists public.buildings (
  id uuid primary key default gen_random_uuid(),
  landlord_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  units integer not null default 1 check (units > 0),
  address text,
  created_at timestamptz not null default now()
);

create index if not exists idx_buildings_landlord on public.buildings(landlord_id);

-- ----------------------------------------------------------------------------
-- 3. 세입자 계약 (Tenant + Contract + Confirm + DrawnRoom + Share/Settle 스냅샷)
-- ----------------------------------------------------------------------------
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.buildings(id) on delete cascade,
  landlord_id uuid not null references public.profiles(id) on delete cascade,
  tenant_user_id uuid references public.profiles(id) on delete set null,

  tenant_name text not null,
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

  -- 입주 확인 요청 및 최종 동의(서명)
  confirm_stage text not null default 'none' check (confirm_stage in ('none', 'sent', 'done')),
  confirm_sent_at timestamptz,
  signed_at timestamptz, -- 서버 트리거가 기록하는 최종 동의 시각

  -- 입주 기록 공유 스냅샷 & 퇴거 정산 공유/확인 스냅샷
  record_share_snapshot jsonb,
  settle_sent_snapshot jsonb,
  settle_sent_at timestamptz,
  settle_confirmed_at timestamptz, -- 서버 트리거가 기록하는 정산 동의 시각

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tenants_building on public.tenants(building_id);
create index if not exists idx_tenants_landlord on public.tenants(landlord_id);
create index if not exists idx_tenants_user on public.tenants(tenant_user_id);

-- ----------------------------------------------------------------------------
-- 4. 임차인 6자리 초대 코드 (Invite Codes)
-- ----------------------------------------------------------------------------
create table if not exists public.invite_codes (
  code char(6) primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  redeemed_by uuid references public.profiles(id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. 입주 상태 기록 항목 (RecordItem) & 사진/마킹 (RecordPhoto)
-- ----------------------------------------------------------------------------
create table if not exists public.record_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  room text not null check (room in ('거실', '침실', '주방', '욕실', '베란다')),
  name text not null,
  standard text not null default '',
  shot_at date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_record_items_tenant on public.record_items(tenant_id);

create table if not exists public.record_photos (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.record_items(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  storage_path text not null,
  room text check (room in ('거실', '침실', '주방', '욕실', '베란다')),
  pin_x numeric,
  pin_y numeric,
  pin_h numeric,
  marks jsonb not null default '[]'::jsonb,
  is_fresh_for_tenant boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_record_photos_item on public.record_photos(item_id);

-- ----------------------------------------------------------------------------
-- 6. 퇴거 파손 판정 핀 (DamagePin)
-- ----------------------------------------------------------------------------
create table if not exists public.damage_pins (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  item_id uuid not null references public.record_items(id) on delete cascade,
  pin_no integer not null,
  room text not null check (room in ('거실', '침실', '주방', '욕실', '베란다')),
  x numeric not null,
  y numeric not null,
  h numeric,
  before_photo_path text,
  after_photo_path text not null,
  memo text not null default '',
  reason text not null default '',
  verdict text not null default 'pending' check (verdict in ('pending', 'damaged', 'no-charge')),
  cost bigint not null default 0 check (cost >= 0),
  judged_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, pin_no)
);

create index if not exists idx_damage_pins_tenant on public.damage_pins(tenant_id);

-- ----------------------------------------------------------------------------
-- 7. 임차인 이의 (ObjectionPin)
-- ----------------------------------------------------------------------------
create table if not exists public.objections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  item_id uuid references public.record_items(id) on delete set null,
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
  unique (tenant_id, objection_no)
);

create index if not exists idx_objections_tenant on public.objections(tenant_id);

-- ----------------------------------------------------------------------------
-- 8. 1:1 대화 메시지 (ChatMessage — 일반 메시지 / 입주 공유 카드 / 정산 카드)
-- ----------------------------------------------------------------------------
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  from_tenant boolean not null,
  body text not null,
  attachment_paths jsonb not null default '[]'::jsonb,
  pin_no integer,
  objection_no integer,
  card_type text check (card_type in ('share', 'settle')),
  card_payload jsonb,
  read_by_landlord boolean not null default false,
  read_by_tenant boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_tenant_created on public.chat_messages(tenant_id, created_at);

-- ----------------------------------------------------------------------------
-- 9. 서버 타임스탬프 · 잠금 무결성 트리거
-- ----------------------------------------------------------------------------
create or replace function public.enforce_tenant_timestamps()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();

  -- 최종 동의 시 서버 시각 강제 기록
  if new.confirm_stage = 'done' and old.confirm_stage is distinct from 'done' then
    new.signed_at := coalesce(new.signed_at, now());
  end if;

  -- 정산 재전송 시 기존 확인 초기화
  if new.settle_sent_at is distinct from old.settle_sent_at then
    new.settle_confirmed_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_tenants_timestamps on public.tenants;
create trigger trg_tenants_timestamps
  before update on public.tenants
  for each row execute function public.enforce_tenant_timestamps();

-- ----------------------------------------------------------------------------
-- 10. RLS (Row Level Security) — 임대인은 자기 건물만, 임차인은 본인 계약 1건만
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.buildings enable row level security;
alter table public.tenants enable row level security;
alter table public.invite_codes enable row level security;
alter table public.record_items enable row level security;
alter table public.record_photos enable row level security;
alter table public.damage_pins enable row level security;
alter table public.objections enable row level security;
alter table public.chat_messages enable row level security;

create policy "profiles_self" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "buildings_owner" on public.buildings
  for all using (auth.uid() = landlord_id) with check (auth.uid() = landlord_id);

create policy "tenants_access" on public.tenants
  for select using (auth.uid() = landlord_id or auth.uid() = tenant_user_id);

create policy "tenants_landlord_write" on public.tenants
  for insert with check (auth.uid() = landlord_id);

create policy "tenants_update_role_scoped" on public.tenants
  for update using (auth.uid() = landlord_id or auth.uid() = tenant_user_id);

create policy "invite_codes_landlord" on public.invite_codes
  for all using (
    exists (
      select 1 from public.tenants t
      where t.id = invite_codes.tenant_id and t.landlord_id = auth.uid()
    )
  );

-- 하위 테이블 접근 helper
create or replace function public.can_access_tenant(target_tenant_id uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1 from public.tenants t
    where t.id = target_tenant_id
      and (t.landlord_id = auth.uid() or t.tenant_user_id = auth.uid())
  );
$$;

create policy "record_items_rw" on public.record_items
  for all using (public.can_access_tenant(tenant_id))
  with check (
    exists (
      select 1 from public.tenants t
      where t.id = record_items.tenant_id
        and t.landlord_id = auth.uid()
        and t.confirm_stage <> 'done'
    )
  );

create policy "record_photos_rw" on public.record_photos
  for all using (public.can_access_tenant(tenant_id))
  with check (
    exists (
      select 1 from public.tenants t
      where t.id = record_photos.tenant_id
        and t.landlord_id = auth.uid()
        and t.confirm_stage <> 'done'
    )
  );

create policy "damage_pins_read" on public.damage_pins
  for select using (public.can_access_tenant(tenant_id));

create policy "damage_pins_landlord_write" on public.damage_pins
  for all using (
    exists (
      select 1 from public.tenants t
      where t.id = damage_pins.tenant_id and t.landlord_id = auth.uid()
    )
  );

create policy "objections_read" on public.objections
  for select using (public.can_access_tenant(tenant_id));

create policy "objections_tenant_write_unlocked" on public.objections
  for all using (
    exists (
      select 1 from public.tenants t
      where t.id = objections.tenant_id
        and t.tenant_user_id = auth.uid()
        and t.confirm_stage <> 'done'
    )
  );

create policy "chat_messages_rw" on public.chat_messages
  for all using (public.can_access_tenant(tenant_id))
  with check (public.can_access_tenant(tenant_id) and auth.uid() = sender_id);

-- ----------------------------------------------------------------------------
-- 11. Storage 버킷 (photos)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

create policy "photos_tenant_scoped_read" on storage.objects
  for select using (
    bucket_id = 'photos'
    and public.can_access_tenant((storage.foldername(name))[1]::uuid)
  );

create policy "photos_tenant_scoped_insert" on storage.objects
  for insert with check (
    bucket_id = 'photos'
    and public.can_access_tenant((storage.foldername(name))[1]::uuid)
  );
