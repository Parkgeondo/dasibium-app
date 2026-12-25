// 주의: PGlite는 연결이 하나뿐이라 동시 실행(경합)은 이 시험에서 검증할 수 없다.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migrationPath = join(root, 'supabase', 'migrations', '20261225120000_init.sql');
const migrationSql = readFileSync(migrationPath, 'utf8');

const RESULTS = [];

function record(name, ok, err) {
  RESULTS.push({ name, ok, err });
  if (ok) {
    console.log(`PASS ${name}`);
  } else {
    console.error(`FAIL ${name}: ${err?.message ?? err}`);
  }
}

async function runTest(name, fn) {
  try {
    await fn();
    record(name, true);
  } catch (err) {
    record(name, false, err);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEqual(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg} (expected ${b}, got ${a})`);
}

async function expectError(fn, { code, message } = {}) {
  let caught = null;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  assert(caught !== null, `예외가 나야 함 (기대 code=${code}, message=${message})`);
  if (code) {
    assert(
      caught.code === code,
      `오류 코드 불일치: 기대=${code}, 실제=${caught.code}, msg=${caught.message}`,
    );
  }
  if (message) {
    assert(
      String(caught.message ?? '').includes(message),
      `오류 메시지 불일치: 기대 포함="${message}", 실제="${caught.message}"`,
    );
  }
  return caught;
}

/** Supabase 흉내 환경을 만들고 마이그레이션을 그대로 실행한다. */
async function createTestDb({ revokePublicUsage = false } = {}) {
  const db = new PGlite();

  await db.exec(`
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin bypassrls;
      end if;
    end $$;

    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key default gen_random_uuid(),
      email text,
      created_at timestamptz not null default now()
    );
    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;

    create schema if not exists storage;
    create table if not exists storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[],
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    create table if not exists storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text references storage.buckets(id),
      name text,
      owner uuid,
      owner_id text,
      version text,
      metadata jsonb,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (bucket_id, name)
    );
    alter table storage.objects enable row level security;

    create or replace function storage.foldername(name text)
    returns text[]
    language sql
    immutable
    as $$
      select case
        when array_length(string_to_array(name, '/'), 1) > 1
          then (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1]
        else '{}'::text[]
      end;
    $$;

    grant usage on schema storage to anon, authenticated, service_role;
    grant select on storage.buckets to anon, authenticated, service_role;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant all on storage.buckets, storage.objects to service_role;
    grant execute on function storage.foldername(text) to anon, authenticated, service_role;

    -- 최악의 기본 권한(예전 Supabase 기본값): 마이그레이션이 스스로 회수하는지 확인
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    ${revokePublicUsage
      ? 'revoke usage on schema public from public, anon, authenticated, service_role;'
      : 'grant usage on schema public to public;'}
  `);

  await db.exec(migrationSql);
  return db;
}

/**
 * 역할을 바꿔 트랜잭션 안에서 실행한다.
 * 실패 시 ROLLBACK 해 이후 시험에 오염을 남기지 않는다.
 */
async function asRole(db, role, userId, fn) {
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
    await db.exec(`set local role ${role}`);
    const result = await fn(db);
    await db.exec('commit');
    return result;
  } catch (err) {
    try {
      await db.exec('rollback');
    } catch {
      // 이미 롤백된 상태 무시
    }
    throw err;
  }
}

const asUser = (db, userId, fn) => asRole(db, 'authenticated', userId, fn);
const asAnon = (db, fn) => asRole(db, 'anon', null, fn);
const asService = (db, fn) => asRole(db, 'service_role', null, fn);
const asServiceWithUid = (db, userId, fn) => asRole(db, 'service_role', userId, fn);

/** authenticated 역할로 실행한 뒤 항상 ROLLBACK 하여 시험 상태를 오염시키지 않는다. */
async function asUserRollback(db, userId, fn) {
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
    await db.exec('set local role authenticated');
    return await fn(db);
  } finally {
    try {
      await db.exec('rollback');
    } catch {
      // 이미 롤백된 상태 무시
    }
  }
}

/** 테이블 주인 역할로 트랜잭션 안에서 실행한다 (트리거 자체 검증용). */
async function asOwner(db, fn) {
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', '', true)`);
    const result = await fn(db);
    await db.exec('commit');
    return result;
  } catch (err) {
    try {
      await db.exec('rollback');
    } catch {
      // 이미 롤백된 상태 무시
    }
    throw err;
  }
}

/** auth.uid()만 지정하고 테이블 주인 역할로 트랜잭션 안에서 실행한다 (트리거의 UID/now() 검사 검증용). */
async function asOwnerWithUid(db, userId, fn) {
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
    const result = await fn(db);
    await db.exec('commit');
    return result;
  } catch (err) {
    try {
      await db.exec('rollback');
    } catch {
      // 이미 롤백된 상태 무시
    }
    throw err;
  }
}

/** 계약 관련 핵심 7개 테이블 전체 행을 to_jsonb로 읽어 비교용 스냅샷을 만든다. */
async function snapshotContract(db, tenantId) {
  const res = await db.query(
    `select jsonb_build_object(
       'tenants', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.tenants t where t.id = $1), '[]'::jsonb),
       'record_items', coalesce((select jsonb_agg(to_jsonb(ri) order by ri.id) from public.record_items ri where ri.tenant_id = $1), '[]'::jsonb),
       'record_photos', coalesce((select jsonb_agg(to_jsonb(rp) order by rp.id) from public.record_photos rp where rp.tenant_id = $1), '[]'::jsonb),
       'objections', coalesce((select jsonb_agg(to_jsonb(o) order by o.id) from public.objections o where o.tenant_id = $1), '[]'::jsonb),
       'record_shares', coalesce((select jsonb_agg(to_jsonb(rs) order by rs.id) from public.record_shares rs where rs.tenant_id = $1), '[]'::jsonb),
       'settlements', coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from public.settlements s where s.tenant_id = $1), '[]'::jsonb),
       'chat_messages', coalesce((select jsonb_agg(to_jsonb(cm) order by cm.id) from public.chat_messages cm where cm.tenant_id = $1), '[]'::jsonb)
     ) as snap`,
    [tenantId],
  );
  return res.rows[0].snap;
}

/** 거부돼야 하는 작업 전후로 계약 7개 테이블 전체 행이 완전히 똑같은지 비교한다. */
async function expectRejectedPreserving(db, tenantId, fn, expectedErr, label) {
  const before = await snapshotContract(db, tenantId);
  const caught = await expectError(fn, expectedErr);
  const after = await snapshotContract(db, tenantId);
  assertEqual(after, before, `${label}: 거부 전후 데이터 보존 실패`);
  return caught;
}

function makePhotoPath(tenantId, ext = 'jpg') {
  return `${tenantId}/${randomUUID()}.${ext}`;
}

async function createUser(db, name, { withProfile = true, lastRole = null } = {}) {
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.test`]);
  if (withProfile) {
    await asUser(db, id, async (tx) => {
      await tx.query(
        `insert into public.profiles (id, name, phone, last_role) values ($1, $2, $3, $4)`,
        [id, name, '010-0000-0000', lastRole],
      );
    });
  }
  return id;
}

async function createBuilding(db, landlordId, name = '테스트빌딩', units = 10) {
  return asUser(db, landlordId, async (tx) => {
    const res = await tx.query(
      `insert into public.buildings (name, units, address) values ($1, $2, $3) returning id`,
      [name, units, '서울시 강남구'],
    );
    return res.rows[0].id;
  });
}

async function createTenant(db, landlordId, buildingId, opts = {}) {
  return asUser(db, landlordId, async (tx) => {
    const res = await tx.query(
      `insert into public.tenants (
         building_id, tenant_name, landlord_name, unit, address,
         occupants, start_date, end_date, deposit, monthly_rent, pay_day
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       returning id`,
      [
        buildingId,
        opts.tenantName ?? '임차인A',
        opts.landlordName ?? '임대인A',
        opts.unit ?? '101호',
        opts.address ?? '서울시 강남구 1',
        opts.occupants ?? 1,
        opts.startDate ?? '2026-01-01',
        opts.endDate ?? '2027-01-01',
        opts.deposit ?? 50000000,
        opts.monthlyRent ?? 850000,
        opts.payDay ?? '매월 1일',
      ],
    );
    return res.rows[0].id;
  });
}

async function uploadPhoto(db, userId, path, mime = 'image/jpeg') {
  return asUser(db, userId, async (tx) => {
    const res = await tx.query(
      `insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
       values ('photos', $1, $2::uuid, $2::text, jsonb_build_object('mimetype', $3::text))
       returning id`,
      [path, userId, mime],
    );
    return res.rows[0].id;
  });
}

async function createItem(db, landlordId, tenantId, { room = '거실', name = '벽지(도배)', standard = '변색 없음' } = {}) {
  return asUser(db, landlordId, async (tx) => {
    const res = await tx.query(
      `insert into public.record_items (tenant_id, room, name, standard)
       values ($1, $2, $3, $4) returning id`,
      [tenantId, room, name, standard],
    );
    return res.rows[0].id;
  });
}

async function createRecordPhoto(db, landlordId, tenantId, itemId, path = null) {
  const storagePath = path ?? makePhotoPath(tenantId);
  if (!path) {
    await uploadPhoto(db, landlordId, storagePath);
  }
  return asUser(db, landlordId, async (tx) => {
    const res = await tx.query(
      `insert into public.record_photos (item_id, tenant_id, storage_path, room, pin_x, pin_y, pin_h)
       values ($1, $2, $3, '거실', 40, 50, 0.5) returning id, storage_path`,
      [itemId, tenantId, storagePath],
    );
    return res.rows[0];
  });
}

/** 기본 계약(건물+항목+사진+초대 수락까지)을 만든다. */
async function setupJoinedContract(db, { signed = false } = {}) {
  const landlordId = await createUser(db, '임대인', { lastRole: 'landlord' });
  const tenantIdUser = await createUser(db, '임차인', { lastRole: 'tenant' });
  const buildingId = await createBuilding(db, landlordId);
  const tenantId = await createTenant(db, landlordId, buildingId);
  const itemId = await createItem(db, landlordId, tenantId);
  const photo = await createRecordPhoto(db, landlordId, tenantId, itemId);

  const invite = await asUser(db, landlordId, async (tx) => {
    const res = await tx.query(`select public.request_confirm($1) as data`, [tenantId]);
    return res.rows[0].data;
  });

  const redeem = await asUser(db, tenantIdUser, async (tx) => {
    const res = await tx.query(`select public.redeem_invite($1, $2) as data`, [invite.token, invite.code]);
    return res.rows[0].data;
  });
  assertEqual(redeem.ok, true, '초대 수락 성공해야 함');

  let signedAt = null;
  if (signed) {
    const revRes = await db.query(`select record_revision from public.tenants where id = $1`, [tenantId]);
    const rev = revRes.rows[0].record_revision;
    signedAt = await asUser(db, tenantIdUser, async (tx) => {
      const res = await tx.query(`select public.sign_record($1, $2) as ts`, [tenantId, rev]);
      return res.rows[0].ts;
    });
  }

  return { landlordId, tenantIdUser, buildingId, tenantId, itemId, photo, invite, signedAt };
}

async function main() {
  const db = await createTestDb();

  // --------------------------------------------------------------------------
  // A. 초안의 일곱 구멍이 모두 막힘
  // --------------------------------------------------------------------------
  await runTest('[A] 초안의 일곱 구멍 차단', async () => {
    const ctx = await setupJoinedContract(db, { signed: false });

    // 구멍 1: 임대인이 임차인 대신 입주 동의
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.tenants set confirm_stage = 'done', signed_at = now() where id = $1`, [ctx.tenantId])),
      { code: '42501' },
    );
    const revRow = await db.query(`select record_revision from public.tenants where id = $1`, [ctx.tenantId]);
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`select public.sign_record($1, $2)`, [ctx.tenantId, revRow.rows[0].record_revision])),
      { code: 'P0001', message: 'not_found' },
    );
    let t = (await db.query(`select confirm_stage, signed_at, deposit from public.tenants where id = $1`, [ctx.tenantId])).rows[0];
    assertEqual(t.confirm_stage, 'sent', '임대인 동의 시도가 반영되지 않아야 함');
    assert(t.signed_at === null, 'signed_at이 여전히 null이어야 함');

    // 정식 서명 후 정산 생성
    await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`select public.sign_record($1, $2)`, [ctx.tenantId, revRow.rows[0].record_revision]));
    const settleId = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`select public.send_settlement($1) as id`, [ctx.tenantId]))).rows[0].id;

    // 구멍 2: 임대인이 임차인 대신 정산 확인
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.settlements set confirmed_at = now() where id = $1`, [settleId])),
      { code: '42501' },
    );
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`select public.confirm_settlement($1)`, [settleId])),
      { code: 'P0001', message: 'not_found' },
    );
    let s = (await db.query(`select confirmed_at from public.settlements where id = $1`, [settleId])).rows[0];
    assert(s.confirmed_at === null, '임대인 정산 확인 시도가 반영되지 않아야 함');

    // 구멍 3: 임차인이 보증금 수정
    const depUpdate = await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`update public.tenants set deposit = 0 where id = $1`, [ctx.tenantId]));
    assertEqual(depUpdate.affectedRows, 0, '임차인의 보증금 수정은 0행이어야 함');
    t = (await db.query(`select deposit from public.tenants where id = $1`, [ctx.tenantId])).rows[0];
    assertEqual(Number(t.deposit), 50000000, '보증금이 바뀌면 안 됨');

    // 구멍 4: 동의 뒤 기록 삭제
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`delete from public.record_items where id = $1`, [ctx.itemId])),
      { code: 'P0001', message: 'record_locked' },
    );
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`delete from public.record_photos where id = $1`, [ctx.photo.id])),
      { code: 'P0001', message: 'record_locked' },
    );
    const tenantDelItem = await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`delete from public.record_items where id = $1`, [ctx.itemId]));
    assertEqual(tenantDelItem.affectedRows, 0, '임차인의 항목 삭제는 0행이어야 함');
    assertEqual(
      Number((await db.query(`select count(*) as c from public.record_items where id = $1`, [ctx.itemId])).rows[0].c),
      1,
      '항목이 그대로 남아야 함',
    );
    assertEqual(
      Number((await db.query(`select count(*) as c from public.record_photos where id = $1`, [ctx.photo.id])).rows[0].c),
      1,
      '사진이 그대로 남아야 함',
    );

    // 구멍 5: 동의 되돌리기 (일반 역할 + service_role + 테이블 주인)
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.tenants set confirm_stage = 'sent', signed_at = null where id = $1`, [ctx.tenantId])),
      { code: '42501' },
    );
    await expectError(
      () => asService(db, (tx) =>
        tx.query(`update public.tenants set confirm_stage = 'sent', signed_at = null where id = $1`, [ctx.tenantId])),
      { code: '42501' },
    );
    await expectError(
      () => asOwner(db, (tx) =>
        tx.query(`update public.tenants set confirm_stage = 'sent', signed_at = null where id = $1`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
    );
    t = (await db.query(`select confirm_stage, signed_at from public.tenants where id = $1`, [ctx.tenantId])).rows[0];
    assertEqual(t.confirm_stage, 'done', 'confirm_stage가 done이어야 함');
    assert(t.signed_at !== null, 'signed_at이 유지돼야 함');

    // 구멍 6: 상대 메시지 수정·삭제
    const tenantMsgId = (await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(
        `insert into public.chat_messages (tenant_id, body) values ($1, '임차인 메시지') returning id`,
        [ctx.tenantId],
      ))).rows[0].id;
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.chat_messages set body = '변조' where id = $1`, [tenantMsgId])),
      { code: '42501' },
    );
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`delete from public.chat_messages where id = $1`, [tenantMsgId])),
      { code: '42501' },
    );
    const msgBody = (await db.query(`select body from public.chat_messages where id = $1`, [tenantMsgId])).rows[0].body;
    assertEqual(msgBody, '임차인 메시지', '상대 메시지가 그대로여야 함');

    // 구멍 7: 임대인 탈퇴 시 임차인 계약·기록·정산·채팅 유지
    await db.query(`delete from auth.users where id = $1`, [ctx.landlordId]);
    const survived = await asUser(db, ctx.tenantIdUser, async (tx) => {
      const tt = (await tx.query(`select landlord_id, building_id, confirm_stage from public.tenants where id = $1`, [ctx.tenantId])).rows;
      const ii = (await tx.query(`select count(*) as c from public.record_items where tenant_id = $1`, [ctx.tenantId])).rows[0].c;
      const pp = (await tx.query(`select count(*) as c from public.record_photos where tenant_id = $1`, [ctx.tenantId])).rows[0].c;
      const ss = (await tx.query(`select count(*) as c from public.settlements where tenant_id = $1`, [ctx.tenantId])).rows[0].c;
      const cc = (await tx.query(`select count(*) as c from public.chat_messages where tenant_id = $1`, [ctx.tenantId])).rows[0].c;
      return { tt, ii: Number(ii), pp: Number(pp), ss: Number(ss), cc: Number(cc) };
    });
    assertEqual(survived.tt.length, 1, '계약이 남아야 함');
    assertEqual(survived.tt[0].landlord_id, null, 'landlord_id는 null이어야 함');
    assertEqual(survived.tt[0].building_id, null, 'building_id는 null이어야 함');
    assertEqual(survived.ii, 1, '항목이 남아야 함');
    assertEqual(survived.pp, 1, '사진이 남아야 함');
    assertEqual(survived.ss, 1, '정산이 남아야 함');
    assert(survived.cc >= 2, '정산 카드와 채팅 메시지가 남아야 함');
  });

  // --------------------------------------------------------------------------
  // B. 정상 전체 흐름
  // --------------------------------------------------------------------------
  await runTest('[B] 정상 전체 흐름', async () => {
    const landlordId = await createUser(db, '임대인B', { lastRole: 'landlord' });
    const tenantIdUser = await createUser(db, '임차인B', { lastRole: 'tenant' });
    const buildingId = await createBuilding(db, landlordId, '행복빌라', 8);
    const tenantId = await createTenant(db, landlordId, buildingId, { deposit: 10000000 });
    const itemId = await createItem(db, landlordId, tenantId, { room: '거실', name: '벽지(도배)', standard: '오염 없음' });
    const photo = await createRecordPhoto(db, landlordId, tenantId, itemId);

    // 초대 발급 및 입장 (공백·소문자 포함)
    const invite = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.request_confirm($1) as d`, [tenantId]))).rows[0].d;
    const redeem = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.redeem_invite($1, $2) as d`, [invite.token, `  ${invite.code.toLowerCase()} `]))).rows[0].d;
    assertEqual(redeem.ok, true, '공백/소문자 코드 입장 성공');
    assertEqual(redeem.tenant_id, tenantId, '올바른 tenant_id 반환');

    // 공유
    const shareId = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.share_record($1) as id`, [tenantId]))).rows[0].id;
    const shareRow = (await db.query(`select items, added_ids from public.record_shares where id = $1`, [shareId])).rows[0];
    assertEqual(shareRow.added_ids, [itemId], '첫 공유 added_ids에 항목이 포함돼야 함');
    const sharedPhoto = (await db.query(`select shared_at from public.record_photos where id = $1`, [photo.id])).rows[0];
    assert(sharedPhoto.shared_at !== null, '공유 후 shared_at이 채워져야 함');
    const shareCards = (await db.query(
      `select card_type, share_id, from_tenant from public.chat_messages where tenant_id = $1 and card_type = 'share'`,
      [tenantId],
    )).rows;
    assertEqual(shareCards.length, 1, '공유 카드 1건 생성');
    assertEqual(shareCards[0].share_id, shareId, 'share_id 연결 확인');
    assertEqual(shareCards[0].from_tenant, false, '카드는 임대인 발신');

    // 이의 등록 & 답변
    const objPhotoPath = makePhotoPath(tenantId, 'png');
    await uploadPhoto(db, tenantIdUser, objPhotoPath, 'image/png');
    const objRow = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(
        `insert into public.objections (tenant_id, item_id, before_photo_id, kind, room, x, y, photo_path, reason)
         values ($1, $2, $3, 'item', '거실', 10, 20, $4, '원래 있던 흠집입니다')
         returning id, objection_no`,
        [tenantId, itemId, photo.id, objPhotoPath],
      ))).rows[0];
    assertEqual(objRow.objection_no, 1, '첫 이의 번호는 1');

    await expectError(
      () => asUser(db, landlordId, (tx) => tx.query(`select public.reply_objection($1, '   ')`, [objRow.id])),
      { code: 'P0001', message: 'reply_empty' },
    );
    await asUser(db, landlordId, (tx) =>
      tx.query(`select public.reply_objection($1, '확인했습니다')`, [objRow.id]));
    const replied = (await db.query(`select reply, replied_at from public.objections where id = $1`, [objRow.id])).rows[0];
    assertEqual(replied.reply, '확인했습니다', '답변 저장 확인');
    assert(replied.replied_at !== null, 'replied_at 서버 시각 기록');

    // 최종 동의
    const rev = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    const signedAt = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.sign_record($1, $2) as ts`, [tenantId, rev]))).rows[0].ts;
    assert(signedAt !== null, 'signed_at 반환');

    // 퇴거 핀(pending → send_settlement 거부 → damaged → judged_at 기록)
    const afterPath = makePhotoPath(tenantId, 'webp');
    await uploadPhoto(db, landlordId, afterPath, 'image/webp');
    const pinRow = (await asUser(db, landlordId, (tx) =>
      tx.query(
        `insert into public.damage_pins (tenant_id, item_id, room, x, y, before_photo_id, after_photo_path, memo, reason, verdict, cost)
         values ($1, $2, '거실', 40, 50, $3, $4, '찢어짐', '입주 후 파손', 'pending', 300000)
         returning id, pin_no, judged_at`,
        [tenantId, itemId, photo.id, afterPath],
      ))).rows[0];
    assertEqual(pinRow.pin_no, 1, '첫 핀 번호는 1');
    assert(pinRow.judged_at === null, 'pending일 때 judged_at은 null');

    await expectError(
      () => asUser(db, landlordId, (tx) => tx.query(`select public.send_settlement($1)`, [tenantId])),
      { code: 'P0001', message: 'pins_pending' },
    );

    await asUser(db, landlordId, (tx) =>
      tx.query(`update public.damage_pins set verdict = 'damaged', cost = 300000 where id = $1`, [pinRow.id]));
    const judged = (await db.query(`select judged_at from public.damage_pins where id = $1`, [pinRow.id])).rows[0];
    assert(judged.judged_at !== null, 'damaged 전환 시 judged_at 자동 기록');

    // 정산 v1
    const s1Id = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.send_settlement($1) as id`, [tenantId]))).rows[0].id;
    const s1 = (await db.query(`select version, deposit, deduction, returned, snapshot from public.settlements where id = $1`, [s1Id])).rows[0];
    assertEqual(s1.version, 1, '첫 정산 version = 1');
    assertEqual(Number(s1.deposit), 10000000, 'deposit 일치');
    assertEqual(Number(s1.deduction), 300000, 'deduction 일치');
    assertEqual(Number(s1.returned), 9700000, 'returned 일치');
    assertEqual(s1.snapshot.pins.length, 1, 'snapshot pins 포함');

    await expectError(
      () => asUser(db, landlordId, (tx) => tx.query(`select public.send_settlement($1)`, [tenantId])),
      { code: 'P0001', message: 'settlement_unchanged' },
    );

    // 정산 v1 확인
    const c1 = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.confirm_settlement($1) as ts`, [s1Id]))).rows[0].ts;
    assert(c1 !== null, '정산 v1 확인 시각 반환');
    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.confirm_settlement($1)`, [s1Id])),
      { code: 'P0001', message: 'already_confirmed' },
    );

    // 재정산 v2 & 재확인
    await asUser(db, landlordId, (tx) =>
      tx.query(`update public.damage_pins set cost = 200000 where id = $1`, [pinRow.id]));
    const s2Id = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.send_settlement($1) as id`, [tenantId]))).rows[0].id;
    const s1After = (await db.query(`select confirmed_at from public.settlements where id = $1`, [s1Id])).rows[0];
    const s2 = (await db.query(`select version, deduction, returned, confirmed_at from public.settlements where id = $1`, [s2Id])).rows[0];
    assert(s1After.confirmed_at !== null, 'v1 확인 상태가 유지돼야 함');
    assertEqual(s2.version, 2, '두 번째 정산 version = 2');
    assertEqual(Number(s2.deduction), 200000, 'v2 deduction = 200000');
    assertEqual(Number(s2.returned), 9800000, 'v2 returned = 9800000');
    assert(s2.confirmed_at === null, 'v2는 아직 미확인');

    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.confirm_settlement($1)`, [s1Id])),
      { code: 'P0001', message: 'settlement_outdated' },
    );
    const c2 = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.confirm_settlement($1) as ts`, [s2Id]))).rows[0].ts;
    assert(c2 !== null, '정산 v2 재확인 성공');
  });

  // --------------------------------------------------------------------------
  // C. 제3자와 anon 차단 (카탈로그 기반 전체 테이블 검사)
  // --------------------------------------------------------------------------
  await runTest('[C] 제3자와 anon 차단', async () => {
    // 서명 전 계약과 서명 뒤 계약을 둘 다 준비하고, 14개 테이블 모두에 실제 행을 넣는다.
    const unsignedCtx = await setupJoinedContract(db, { signed: false });
    const unsignedObjPhoto = makePhotoPath(unsignedCtx.tenantId);
    await uploadPhoto(db, unsignedCtx.tenantIdUser, unsignedObjPhoto);
    const unsignedObjId = (await asUser(db, unsignedCtx.tenantIdUser, (tx) =>
      tx.query(
        `insert into public.objections (tenant_id, item_id, before_photo_id, room, photo_path, reason)
         values ($1, $2, $3, '거실', $4, '서명 전 이의') returning id`,
        [unsignedCtx.tenantId, unsignedCtx.itemId, unsignedCtx.photo.id, unsignedObjPhoto],
      ))).rows[0].id;

    const ctx = await setupJoinedContract(db, { signed: false });
    const outsiderId = await createUser(db, '제3자');
    await asUser(db, ctx.landlordId, (tx) => tx.query(`select public.share_record($1)`, [ctx.tenantId]));
    const signedObjPhoto = makePhotoPath(ctx.tenantId);
    await uploadPhoto(db, ctx.tenantIdUser, signedObjPhoto);
    const signedObjId = (await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(
        `insert into public.objections (tenant_id, item_id, before_photo_id, room, photo_path, reason)
         values ($1, $2, $3, '거실', $4, '서명 대상 이의') returning id`,
        [ctx.tenantId, ctx.itemId, ctx.photo.id, signedObjPhoto],
      ))).rows[0].id;

    const revRow = (await db.query(`select record_revision from public.tenants where id = $1`, [ctx.tenantId])).rows[0];
    await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`select public.sign_record($1, $2)`, [ctx.tenantId, revRow.record_revision]));

    const afterPath = makePhotoPath(ctx.tenantId);
    await uploadPhoto(db, ctx.landlordId, afterPath);
    const pinId = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(
        `insert into public.damage_pins (tenant_id, item_id, room, x, y, before_photo_id, after_photo_path, memo, reason, verdict, cost)
         values ($1, $2, '거실', 10, 20, $3, $4, '기스', '파손', 'damaged', 100000) returning id`,
        [ctx.tenantId, ctx.itemId, ctx.photo.id, afterPath],
      ))).rows[0].id;

    const settleId = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`select public.send_settlement($1) as id`, [ctx.tenantId]))).rows[0].id;
    const chatMsgId = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, '정상 메시지') returning id`, [ctx.tenantId]))).rows[0].id;
    await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`insert into public.chat_reads (tenant_id, last_read_at) values ($1, now())`, [ctx.tenantId]));
    const reportId = (await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`insert into public.reports (tenant_id, message_id, reason) values ($1, $2, '신고') returning id`, [ctx.tenantId, chatMsgId]))).rows[0].id;
    await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`insert into public.chat_blocks (tenant_id) values ($1)`, [ctx.tenantId]));
    const shareId = (await db.query(`select id from public.record_shares where tenant_id = $1 limit 1`, [ctx.tenantId])).rows[0].id;
    const inviteId = (await db.query(`select id from public.invites where tenant_id = $1 limit 1`, [ctx.tenantId])).rows[0].id;

    // public 스키마 모든 테이블 목록을 카탈로그에서 읽고, 14개 모두 실제 행이 있음을 단언한다.
    const tables = (await db.query(
      `select tablename from pg_tables where schemaname = 'public' order by tablename`,
    )).rows.map((r) => r.tablename);
    assertEqual(tables.length, 14, `public 테이블은 14개여야 함 (실제 ${tables.length})`);
    for (const table of tables) {
      const cnt = Number((await db.query(`select count(*) as c from public."${table}"`)).rows[0].c);
      assert(cnt >= 1, `public.${table}에 실제 시험 행이 있어야 함 (현재 ${cnt})`);
    }

    // anon: 모든 테이블 SELECT 거부
    for (const table of tables) {
      await expectError(
        () => asAnon(db, (tx) => tx.query(`select * from public."${table}"`)),
        { code: '42501' },
      );
    }

    // anon: 모든 RPC 실행 거부
    const rpcCalls = [
      [`select public.request_confirm($1)`, [ctx.tenantId]],
      [`select public.redeem_invite($1, $2)`, [ctx.invite.token, ctx.invite.code]],
      [`select public.share_record($1)`, [ctx.tenantId]],
      [`select public.sign_record($1, 0)`, [ctx.tenantId]],
      [`select public.reply_objection($1, 'hi')`, [signedObjId]],
      [`select public.send_settlement($1)`, [ctx.tenantId]],
      [`select public.confirm_settlement($1)`, [settleId]],
      [`select public.remove_tenant($1)`, [ctx.tenantId]],
      [`select public.remove_building($1)`, [ctx.buildingId]],
    ];
    for (const [sql, params] of rpcCalls) {
      await expectError(() => asAnon(db, (tx) => tx.query(sql, params)), { code: '42501' });
    }

    // 제3자: invites는 권한 오류, 나머지는 0행 (profiles는 본인 1행만)
    for (const table of tables) {
      if (table === 'invites') {
        await expectError(
          () => asUser(db, outsiderId, (tx) => tx.query(`select * from public.invites`)),
          { code: '42501' },
        );
        continue;
      }
      const rows = (await asUser(db, outsiderId, (tx) => tx.query(`select * from public."${table}"`))).rows;
      if (table === 'profiles') {
        assertEqual(rows.length, 1, '제3자는 본인 프로필 1행만 봐야 함');
        assertEqual(rows[0].id, outsiderId, '본인 프로필 id여야 함');
      } else {
        assertEqual(rows.length, 0, `제3자가 public.${table}에서 남의 데이터를 보면 안 됨`);
      }
    }

    // 제3자: 14개 모든 테이블에 INSERT (모두 42501)
    const outsiderPhoto = makePhotoPath(ctx.tenantId);
    const insertAttempts = {
      profiles: [`insert into public.profiles (id, name) values ($1, '침입')`, [ctx.landlordId]],
      buildings: [`insert into public.buildings (landlord_id, name, units) values ($1, '침입', 1)`, [ctx.landlordId]],
      tenants: [
        `insert into public.tenants (building_id, tenant_name, unit, address, start_date, end_date, deposit)
         values ($1, '침입', '999호', '침입', '2026-01-01', '2027-01-01', 1000)`,
        [ctx.buildingId],
      ],
      invites: [
        `insert into public.invites (tenant_id, token_hash, code_hash) values ($1, '\\x01'::bytea, '\\x02'::bytea)`,
        [ctx.tenantId],
      ],
      record_items: [`insert into public.record_items (tenant_id, room, name) values ($1, '거실', '침입')`, [unsignedCtx.tenantId]],
      record_photos: [`insert into public.record_photos (item_id, tenant_id, storage_path) values ($1, $2, $3)`, [unsignedCtx.itemId, unsignedCtx.tenantId, outsiderPhoto]],
      damage_pins: [`insert into public.damage_pins (tenant_id, item_id, room, x, y, after_photo_path) values ($1, $2, '거실', 0, 0, $3)`, [ctx.tenantId, ctx.itemId, outsiderPhoto]],
      objections: [`insert into public.objections (tenant_id, room, reason) values ($1, '거실', '침입')`, [unsignedCtx.tenantId]],
      record_shares: [`insert into public.record_shares (tenant_id, items) values ($1, '[]'::jsonb)`, [ctx.tenantId]],
      settlements: [`insert into public.settlements (tenant_id, version, snapshot, deposit, deduction, returned) values ($1, 99, '{}'::jsonb, 0, 0, 0)`, [ctx.tenantId]],
      chat_messages: [`insert into public.chat_messages (tenant_id, body) values ($1, '침입')`, [ctx.tenantId]],
      chat_reads: [`insert into public.chat_reads (tenant_id, last_read_at) values ($1, now())`, [ctx.tenantId]],
      chat_blocks: [`insert into public.chat_blocks (tenant_id) values ($1)`, [ctx.tenantId]],
      reports: [`insert into public.reports (tenant_id, message_id, reason) values ($1, $2, '침입')`, [ctx.tenantId, chatMsgId]],
    };
    assertEqual(Object.keys(insertAttempts).sort(), tables, '14개 테이블 INSERT 시도 목록 누락');
    for (const table of tables) {
      const [sql, params] = insertAttempts[table];
      await expectError(() => asUser(db, outsiderId, (tx) => tx.query(sql, params)), { code: '42501' });
    }

    // 제3자: 14개 모든 테이블에 UPDATE/DELETE (42501이거나 0행이고 값이 그대로)
    const mutateAttempts = {
      profiles: {
        snap: [`select to_jsonb(t) as r from public.profiles t where id = $1`, [ctx.landlordId]],
        upd: [`update public.profiles set name = '변조' where id = $1`, [ctx.landlordId]],
        del: [`delete from public.profiles where id = $1`, [ctx.landlordId]],
      },
      buildings: {
        snap: [`select to_jsonb(t) as r from public.buildings t where id = $1`, [ctx.buildingId]],
        upd: [`update public.buildings set name = '변조' where id = $1`, [ctx.buildingId]],
        del: [`delete from public.buildings where id = $1`, [ctx.buildingId]],
      },
      tenants: {
        snap: [`select to_jsonb(t) as r from public.tenants t where id = $1`, [unsignedCtx.tenantId]],
        upd: [`update public.tenants set deposit = 0 where id = $1`, [unsignedCtx.tenantId]],
        del: [`delete from public.tenants where id = $1`, [unsignedCtx.tenantId]],
      },
      invites: {
        snap: [`select to_jsonb(t) as r from public.invites t where id = $1`, [inviteId]],
        upd: [`update public.invites set attempts = 0 where id = $1`, [inviteId]],
        del: [`delete from public.invites where id = $1`, [inviteId]],
      },
      record_items: {
        snap: [`select to_jsonb(t) as r from public.record_items t where id = $1`, [unsignedCtx.itemId]],
        upd: [`update public.record_items set name = '변조' where id = $1`, [unsignedCtx.itemId]],
        del: [`delete from public.record_items where id = $1`, [unsignedCtx.itemId]],
      },
      record_photos: {
        snap: [`select to_jsonb(t) as r from public.record_photos t where id = $1`, [unsignedCtx.photo.id]],
        upd: [`update public.record_photos set room = '주방' where id = $1`, [unsignedCtx.photo.id]],
        del: [`delete from public.record_photos where id = $1`, [unsignedCtx.photo.id]],
      },
      damage_pins: {
        snap: [`select to_jsonb(t) as r from public.damage_pins t where id = $1`, [pinId]],
        upd: [`update public.damage_pins set cost = 0 where id = $1`, [pinId]],
        del: [`delete from public.damage_pins where id = $1`, [pinId]],
      },
      objections: {
        snap: [`select to_jsonb(t) as r from public.objections t where id = $1`, [unsignedObjId]],
        upd: [`update public.objections set reason = '변조' where id = $1`, [unsignedObjId]],
        del: [`delete from public.objections where id = $1`, [unsignedObjId]],
      },
      record_shares: {
        snap: [`select to_jsonb(t) as r from public.record_shares t where id = $1`, [shareId]],
        upd: [`update public.record_shares set items = '[]'::jsonb where id = $1`, [shareId]],
        del: [`delete from public.record_shares where id = $1`, [shareId]],
      },
      settlements: {
        snap: [`select to_jsonb(t) as r from public.settlements t where id = $1`, [settleId]],
        upd: [`update public.settlements set deduction = 0 where id = $1`, [settleId]],
        del: [`delete from public.settlements where id = $1`, [settleId]],
      },
      chat_messages: {
        snap: [`select to_jsonb(t) as r from public.chat_messages t where id = $1`, [chatMsgId]],
        upd: [`update public.chat_messages set body = '변조' where id = $1`, [chatMsgId]],
        del: [`delete from public.chat_messages where id = $1`, [chatMsgId]],
      },
      chat_reads: {
        snap: [`select to_jsonb(t) as r from public.chat_reads t where tenant_id = $1`, [ctx.tenantId]],
        upd: [`update public.chat_reads set last_read_at = '2000-01-01'::timestamptz where tenant_id = $1`, [ctx.tenantId]],
        del: [`delete from public.chat_reads where tenant_id = $1`, [ctx.tenantId]],
      },
      chat_blocks: {
        snap: [`select to_jsonb(t) as r from public.chat_blocks t where tenant_id = $1`, [ctx.tenantId]],
        upd: [`update public.chat_blocks set created_at = '2000-01-01'::timestamptz where tenant_id = $1`, [ctx.tenantId]],
        del: [`delete from public.chat_blocks where tenant_id = $1`, [ctx.tenantId]],
      },
      reports: {
        snap: [`select to_jsonb(t) as r from public.reports t where id = $1`, [reportId]],
        upd: [`update public.reports set reason = '변조' where id = $1`, [reportId]],
        del: [`delete from public.reports where id = $1`, [reportId]],
      },
    };
    assertEqual(Object.keys(mutateAttempts).sort(), tables, '14개 테이블 UPDATE/DELETE 시도 목록 누락');
    for (const table of tables) {
      const { snap, upd, del } = mutateAttempts[table];
      const before = (await db.query(snap[0], snap[1])).rows.map((row) => row.r);
      assert(before.length >= 1, `public.${table} 대상 행이 있어야 함`);
      for (const [op, [sql, params]] of [['UPDATE', upd], ['DELETE', del]]) {
        let caught = null;
        let res = null;
        try {
          res = await asUser(db, outsiderId, (tx) => tx.query(sql, params));
        } catch (err) {
          caught = err;
        }
        if (caught) {
          assertEqual(caught.code, '42501', `제3자 ${table} ${op} 오류 코드는 42501이어야 함 (msg=${caught.message})`);
        } else {
          assertEqual(res.affectedRows, 0, `제3자 ${table} ${op}는 0행이어야 함`);
        }
        const after = (await db.query(snap[0], snap[1])).rows.map((row) => row.r);
        assertEqual(after, before, `제3자 ${table} ${op} 후 값이 바뀌면 안 됨`);
      }
    }

    // 서명 전·서명 뒤·없는 계약에 대한 제3자 INSERT 오류 코드와 메시지가 완전히 같음
    const missingId = randomUUID();
    const probeBuilders = {
      record_items: (tid) => [`insert into public.record_items (tenant_id, room, name) values ($1, '거실', '탐지')`, [tid]],
      record_photos: (tid) => [`insert into public.record_photos (item_id, tenant_id, storage_path) values ($1, $2, $3)`, [randomUUID(), tid, makePhotoPath(tid)]],
      damage_pins: (tid) => [`insert into public.damage_pins (tenant_id, item_id, room, x, y, after_photo_path) values ($1, $2, '거실', 0, 0, $3)`, [tid, randomUUID(), makePhotoPath(tid)]],
      objections: (tid) => [`insert into public.objections (tenant_id, room, reason) values ($1, '거실', '탐지')`, [tid]],
      chat_messages: (tid) => [`insert into public.chat_messages (tenant_id, body) values ($1, '탐지')`, [tid]],
      chat_reads: (tid) => [`insert into public.chat_reads (tenant_id, last_read_at) values ($1, now())`, [tid]],
      chat_blocks: (tid) => [`insert into public.chat_blocks (tenant_id) values ($1)`, [tid]],
      reports: (tid) => [`insert into public.reports (tenant_id, reason) values ($1, '탐지')`, [tid]],
    };
    for (const [table, build] of Object.entries(probeBuilders)) {
      const errs = [];
      for (const tid of [unsignedCtx.tenantId, ctx.tenantId, missingId]) {
        const [sql, params] = build(tid);
        errs.push(await expectError(() => asUser(db, outsiderId, (tx) => tx.query(sql, params)), { code: '42501' }));
      }
      assertEqual(errs[1].code, errs[0].code, `${table}: 서명 전/뒤 code 동일해야 함`);
      assertEqual(errs[2].code, errs[0].code, `${table}: 서명 전/없는 계약 code 동일해야 함`);
      assertEqual(errs[1].message, errs[0].message, `${table}: 서명 전/뒤 message 동일해야 함`);
      assertEqual(errs[2].message, errs[0].message, `${table}: 서명 전/없는 계약 message 동일해야 함`);
    }

    // 제3자: 모든 계약/건물 RPC에서 실제 있는 id로도 not_found (존재 여부 노출 금지)
    const outsiderRpcs = [
      [`select public.request_confirm($1)`, [unsignedCtx.tenantId]],
      [`select public.request_confirm($1)`, [ctx.tenantId]],
      [`select public.share_record($1)`, [unsignedCtx.tenantId]],
      [`select public.share_record($1)`, [ctx.tenantId]],
      [`select public.sign_record($1, 0)`, [unsignedCtx.tenantId]],
      [`select public.sign_record($1, 0)`, [ctx.tenantId]],
      [`select public.reply_objection($1, 'hi')`, [unsignedObjId]],
      [`select public.reply_objection($1, 'hi')`, [signedObjId]],
      [`select public.send_settlement($1)`, [ctx.tenantId]],
      [`select public.confirm_settlement($1)`, [settleId]],
      [`select public.remove_tenant($1)`, [ctx.tenantId]],
      [`select public.remove_building($1)`, [ctx.buildingId]],
    ];
    for (const [sql, params] of outsiderRpcs) {
      await expectError(
        () => asUser(db, outsiderId, (tx) => tx.query(sql, params)),
        { code: 'P0001', message: 'not_found' },
      );
    }
  });

  // --------------------------------------------------------------------------
  // D. 초대 규칙
  // --------------------------------------------------------------------------
  await runTest('[D] 초대 규칙 (시도 5회, 만료, 재발급, 재사용, 본인 계약)', async () => {
    const landlordId = await createUser(db, '임대인D');
    const tenantIdUser = await createUser(db, '임차인D');
    const noProfileUser = await createUser(db, '무프로필', { withProfile: false });
    const buildingId = await createBuilding(db, landlordId);
    const tenantId = await createTenant(db, landlordId, buildingId);

    // 사진 없으면 record_empty
    await expectError(
      () => asUser(db, landlordId, (tx) => tx.query(`select public.request_confirm($1)`, [tenantId])),
      { code: 'P0001', message: 'record_empty' },
    );

    const itemId = await createItem(db, landlordId, tenantId);
    await createRecordPhoto(db, landlordId, tenantId, itemId);

    // 첫 초대 발급 + 형식/해시 확인
    const inv1 = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.request_confirm($1) as d`, [tenantId]))).rows[0].d;
    assert(typeof inv1.token === 'string' && inv1.token.length >= 32, 'token 32자 이상 hex');
    assert(/^[0-9a-f]+$/.test(inv1.token), 'token은 소문자 hex');
    assert(/^[A-HJ-KM-NP-Z2-9]{6}$/.test(inv1.code), `code 형식 오류: ${inv1.code}`);
    assert(!/[0O1IL]/.test(inv1.code), '헷갈리는 글자 제외');

    const stored1 = (await db.query(`select id, token_hash, code_hash, attempts from public.invites where tenant_id = $1`, [tenantId])).rows[0];
    const expectedTokenHash = createHash('sha256').update(inv1.token, 'utf8').digest();
    const expectedCodeHash = createHash('sha256').update(`${inv1.token}:${inv1.code}`, 'utf8').digest();
    assert(Buffer.from(stored1.token_hash).equals(expectedTokenHash), '저장된 token_hash 바이트가 SHA-256 해시와 일치해야 함');
    assert(Buffer.from(stored1.code_hash).equals(expectedCodeHash), '저장된 code_hash 바이트가 SHA-256 해시와 일치해야 함');

    const sentAt1 = (await db.query(`select confirm_sent_at from public.tenants where id = $1`, [tenantId])).rows[0].confirm_sent_at;

    // 프로필 없는 유저 → profile_required
    await expectError(
      () => asUser(db, noProfileUser, (tx) => tx.query(`select public.redeem_invite($1, $2)`, [inv1.token, inv1.code])),
      { code: 'P0001', message: 'profile_required' },
    );

    // 임대인 본인 계약 → own_contract
    const own = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.redeem_invite($1, $2) as d`, [inv1.token, inv1.code]))).rows[0].d;
    assertEqual(own.ok, false, '본인 계약 입장 거부');
    assertEqual(own.reason, 'own_contract', 'reason=own_contract');

    // 아직 유효한(실패 0회) 초대를 재발급한 직후 옛 초대 무효 + confirm_sent_at 유지
    const inv2 = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.request_confirm($1) as d`, [tenantId]))).rows[0].d;
    const sentAt2 = (await db.query(`select confirm_sent_at from public.tenants where id = $1`, [tenantId])).rows[0].confirm_sent_at;
    assertEqual(new Date(sentAt2).getTime(), new Date(sentAt1).getTime(), 'confirm_sent_at은 처음 값 유지');
    const oldTry = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.redeem_invite($1, $2) as d`, [inv1.token, inv1.code]))).rows[0].d;
    assertEqual(oldTry.ok, false, '재발급 직후 유효했던 옛 초대도 실패해야 함');
    assertEqual(oldTry.reason, 'invalid', '재발급 후 옛 초대 무효');

    const stored2 = (await db.query(`select id from public.invites where tenant_id = $1`, [tenantId])).rows[0];

    // 틀린 코드 5회 → 시도 횟수 실제로 저장됨
    const wrongCode = inv2.code === 'AAAAAA' ? 'BBBBBB' : 'AAAAAA';
    for (let i = 1; i <= 5; i++) {
      const res = (await asUser(db, tenantIdUser, (tx) =>
        tx.query(`select public.redeem_invite($1, $2) as d`, [inv2.token, wrongCode]))).rows[0].d;
      assertEqual(res.ok, false, `${i}회차 실패해야 함`);
      assertEqual(res.reason, 'wrong_code', `${i}회차 reason=wrong_code`);
      assertEqual(res.attempts_left, 5 - i, `${i}회차 attempts_left=${5 - i}`);
      const att = (await db.query(`select attempts from public.invites where id = $1`, [stored2.id])).rows[0].attempts;
      assertEqual(att, i, `${i}회차 DB attempts 실제 저장 확인`);
    }
    // 6회차에는 맞는 코드도 invalid
    const sixth = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.redeem_invite($1, $2) as d`, [inv2.token, inv2.code]))).rows[0].d;
    assertEqual(sixth.ok, false, '5회 초과 후 맞는 코드도 실패');
    assertEqual(sixth.reason, 'invalid', 'reason=invalid');

    // 만료 시 invalid
    const inv3 = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.request_confirm($1) as d`, [tenantId]))).rows[0].d;
    await db.query(`update public.invites set expires_at = now() - interval '1 minute' where tenant_id = $1`, [tenantId]);
    const expiredTry = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.redeem_invite($1, $2) as d`, [inv3.token, inv3.code]))).rows[0].d;
    assertEqual(expiredTry.reason, 'invalid', '만료 초대 invalid');

    // 재발급 후 정상 사용 → 재사용 불가
    const inv4 = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.request_confirm($1) as d`, [tenantId]))).rows[0].d;
    const okTry = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.redeem_invite($1, $2) as d`, [inv4.token, inv4.code]))).rows[0].d;
    assertEqual(okTry.ok, true, '정상 초대 입장 성공');
    const reuse = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.redeem_invite($1, $2) as d`, [inv4.token, inv4.code]))).rows[0].d;
    assertEqual(reuse.reason, 'invalid', '사용 완료 초대 재사용 불가');

    // 이미 연결된 뒤 request_confirm은 null 토큰 반환
    const invAfter = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.request_confirm($1) as d`, [tenantId]))).rows[0].d;
    assertEqual(invAfter.token, null, '이미 연결된 계약은 token=null');
    assertEqual(invAfter.code, null, '이미 연결된 계약은 code=null');
    assertEqual(invAfter.expires_at, null, '이미 연결된 계약은 expires_at=null');

    // 임차인이 탈퇴한 미서명 계약에 재초대 금지 (request_confirm → tenant_left, redeem_invite → invalid)
    const leftCtx = await setupJoinedContract(db, { signed: false });
    const newTenantUser = await createUser(db, '새임차인D');
    await db.query(`delete from auth.users where id = $1`, [leftCtx.tenantIdUser]);
    const leftRow = (await db.query(
      `select tenant_user_id, tenant_left_at from public.tenants where id = $1`,
      [leftCtx.tenantId],
    )).rows[0];
    assertEqual(leftRow.tenant_user_id, null, '탈퇴 후 tenant_user_id null');
    assert(leftRow.tenant_left_at !== null, '탈퇴 후 tenant_left_at 기록');
    await expectError(
      () => asUser(db, leftCtx.landlordId, (tx) => tx.query(`select public.request_confirm($1)`, [leftCtx.tenantId])),
      { code: 'P0001', message: 'tenant_left' },
    );
    const dummyToken = 'a'.repeat(64);
    const dummyCode = 'ABCDEF';
    await asOwner(db, (tx) =>
      tx.query(
        `insert into public.invites (tenant_id, token_hash, code_hash) values ($1, $2, $3)`,
        [
          leftCtx.tenantId,
          createHash('sha256').update(dummyToken, 'utf8').digest(),
          createHash('sha256').update(`${dummyToken}:${dummyCode}`, 'utf8').digest(),
        ],
      ));
    const leftRedeem = (await asUser(db, newTenantUser, (tx) =>
      tx.query(`select public.redeem_invite($1, $2) as d`, [dummyToken, dummyCode]))).rows[0].d;
    assertEqual(leftRedeem.ok, false, '임차인 탈퇴 계약에 새 임차인 입장 거부');
    assertEqual(leftRedeem.reason, 'invalid', 'reason=invalid');

    // 서명 뒤 임차인이 탈퇴한 계약의 request_confirm도 tenant_left
    const signedLeftCtx = await setupJoinedContract(db, { signed: true });
    await db.query(`delete from auth.users where id = $1`, [signedLeftCtx.tenantIdUser]);
    const signedLeftRow = (await db.query(
      `select tenant_user_id, tenant_left_at, signed_at from public.tenants where id = $1`,
      [signedLeftCtx.tenantId],
    )).rows[0];
    assertEqual(signedLeftRow.tenant_user_id, null, '서명 뒤 탈퇴 후 tenant_user_id null');
    assert(signedLeftRow.tenant_left_at !== null, '서명 뒤 탈퇴 후 tenant_left_at 기록');
    assert(signedLeftRow.signed_at !== null, '서명 뒤 탈퇴 후 signed_at 유지');
    await expectError(
      () => asUser(db, signedLeftCtx.landlordId, (tx) => tx.query(`select public.request_confirm($1)`, [signedLeftCtx.tenantId])),
      { code: 'P0001', message: 'tenant_left' },
    );
  });

  // --------------------------------------------------------------------------
  // E. 보던 revision과 다르면 동의 거부
  // --------------------------------------------------------------------------
  await runTest('[E] revision 불일치 동의 거부', async () => {
    const landlordId = await createUser(db, '임대인E');
    const tenantIdUser = await createUser(db, '임차인E');
    const buildingId = await createBuilding(db, landlordId);
    const tenantId = await createTenant(db, landlordId, buildingId);
    const itemId = await createItem(db, landlordId, tenantId);
    const photo = await createRecordPhoto(db, landlordId, tenantId, itemId);

    // 요청 전 sign_record → not_requested (우선 임차인 연결된 상태 확인 위해 request_confirm 전 호출)
    const rev0 = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    const inv = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.request_confirm($1) as d`, [tenantId]))).rows[0].d;
    await asUser(db, tenantIdUser, (tx) =>
      tx.query(`select public.redeem_invite($1, $2)`, [inv.token, inv.code]));

    // 임시로 confirm_stage를 none으로 돌려 not_requested 검증
    await db.query(`update public.tenants set confirm_stage = 'none' where id = $1`, [tenantId]);
    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [tenantId, rev0])),
      { code: 'P0001', message: 'not_requested' },
    );
    await db.query(`update public.tenants set confirm_stage = 'sent' where id = $1`, [tenantId]);

    // share_record는 shared_at만 바꾸므로 revision을 올리지 않음
    await asUser(db, landlordId, (tx) => tx.query(`select public.share_record($1)`, [tenantId]));
    const revAfterShare = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assertEqual(revAfterShare, rev0, 'shared_at 변경만으로는 revision이 오르지 않아야 함');

    // 항목/계약/room_json 수정 시 revision 증가
    await asUser(db, landlordId, (tx) =>
      tx.query(`update public.record_items set standard = '변경된 기준' where id = $1`, [itemId]));
    const rev1 = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assert(rev1 > rev0, '항목 수정 시 revision 증가');

    await asUser(db, landlordId, (tx) =>
      tx.query(`update public.tenants set deposit = 55000000 where id = $1`, [tenantId]));
    const rev2 = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assert(rev2 > rev1, '계약 내용 수정 시 revision 증가');

    await asUser(db, landlordId, (tx) =>
      tx.query(`update public.tenants set room_json = '{"ok":true}'::jsonb where id = $1`, [tenantId]));
    const rev3 = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assert(rev3 > rev2, 'room_json 수정 시 revision 증가');

    // 이전 revision으로 동의 거부
    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [tenantId, rev0])),
      { code: 'P0001', message: 'record_changed' },
    );

    // move_in_recorded_at 변경 시 revision 증가 → 직전 revision으로 동의 거부
    await asUser(db, landlordId, (tx) =>
      tx.query(`update public.tenants set move_in_recorded_at = '2026-01-02' where id = $1`, [tenantId]));
    const rev4 = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assert(rev4 > rev3, 'move_in_recorded_at 수정 시 revision 증가');
    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [tenantId, rev3])),
      { code: 'P0001', message: 'record_changed' },
    );

    // extra_categories 변경 시 revision 증가 → 직전 revision으로 동의 거부
    await asUser(db, landlordId, (tx) =>
      tx.query(`update public.tenants set extra_categories = array['붙박이장'] where id = $1`, [tenantId]));
    const rev5 = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assert(rev5 > rev4, 'extra_categories 수정 시 revision 증가');
    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [tenantId, rev4])),
      { code: 'P0001', message: 'record_changed' },
    );

    // 이의 답변 뒤 revision이 정확히 1 증가 → 직전 revision으로 동의 거부
    const objId = (await asUser(db, tenantIdUser, (tx) =>
      tx.query(
        `insert into public.objections (tenant_id, item_id, room, reason) values ($1, $2, '거실', '확인 요청') returning id`,
        [tenantId, itemId],
      ))).rows[0].id;
    const revBeforeReply = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    await asUser(db, landlordId, (tx) =>
      tx.query(`select public.reply_objection($1, '답변합니다')`, [objId]));
    const rev6 = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assertEqual(rev6, revBeforeReply + 1, 'reply_objection 뒤 revision은 정확히 1 증가해야 함');
    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [tenantId, revBeforeReply])),
      { code: 'P0001', message: 'record_changed' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) => tx.query(`select public.reply_objection($1, '없는 이의')`, [randomUUID()])),
      { code: 'P0001', message: 'not_found' },
    );
    const revAfterMissingReply = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assertEqual(revAfterMissingReply, rev6, '없는 이의 답변 시도 후 revision은 변하지 않아야 함');

    // move_out_shot_at 변경은 revision을 올리지 않음
    await asUser(db, landlordId, (tx) =>
      tx.query(`update public.tenants set move_out_shot_at = '2026-12-20' where id = $1`, [tenantId]));
    const revAfterShot = (await db.query(`select record_revision from public.tenants where id = $1`, [tenantId])).rows[0].record_revision;
    assertEqual(revAfterShot, rev6, 'move_out_shot_at 변경은 revision을 올리지 않아야 함');

    const tCheck = (await db.query(`select confirm_stage, signed_at from public.tenants where id = $1`, [tenantId])).rows[0];
    assertEqual(tCheck.confirm_stage, 'sent', '거부 후에도 sent 유지');
    assert(tCheck.signed_at === null, '거부 후에도 signed_at null');

    // 등록된 사진 원본이 없는 상태에서 서명 시도 → photo_missing (시험 안에서만 보호 트리거 일시 해제)
    await db.exec('alter table storage.objects disable trigger trg_storage_objects_protect_photos');
    try {
      await asOwner(db, (tx) =>
        tx.query(`delete from storage.objects where bucket_id = 'photos' and name = $1`, [photo.storage_path]));
    } finally {
      await db.exec('alter table storage.objects enable trigger trg_storage_objects_protect_photos');
    }
    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [tenantId, rev6])),
      { code: 'P0001', message: 'photo_missing' },
    );
    const tAfterMissing = (await db.query(`select confirm_stage, signed_at from public.tenants where id = $1`, [tenantId])).rows[0];
    assertEqual(tAfterMissing.confirm_stage, 'sent', 'photo_missing 거부 후에도 sent 유지');
    assert(tAfterMissing.signed_at === null, 'photo_missing 거부 후에도 signed_at null');
    // 등록된 경로는 원본이 지워진 상태에서도 재업로드 차단 (photo_locked)
    await expectError(
      () => uploadPhoto(db, landlordId, photo.storage_path),
      { code: 'P0001', message: 'photo_locked' },
    );
    // 뒤의 최신 revision sign_record 검증을 위해 트리거를 잠시 꺼 원본 복구 후 다시 켬
    await db.exec('alter table storage.objects disable trigger trg_storage_objects_protect_photos');
    try {
      await asOwner(db, (tx) =>
        tx.query(
          `insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
           values ('photos', $1, $2::uuid, $2::text, '{"mimetype":"image/jpeg"}'::jsonb)`,
          [photo.storage_path, landlordId],
        ));
    } finally {
      await db.exec('alter table storage.objects enable trigger trg_storage_objects_protect_photos');
    }

    // 최신 revision으로 성공
    await asUser(db, tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [tenantId, rev6]));
    await expectError(
      () => asUser(db, tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [tenantId, rev6])),
      { code: 'P0001', message: 'already_signed' },
    );
  });

  // --------------------------------------------------------------------------
  // F. 서명 뒤 모든 쓰기 경로 거부 (service_role 포함)
  // --------------------------------------------------------------------------
  await runTest('[F] 서명 뒤 모든 쓰기 거부 (service_role 읽기 전용 + 트리거 검증)', async () => {
    const ctx = await setupJoinedContract(db, { signed: false });
    const shareId = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`select public.share_record($1) as id`, [ctx.tenantId]))).rows[0].id;
    const objPhoto = makePhotoPath(ctx.tenantId);
    await uploadPhoto(db, ctx.tenantIdUser, objPhoto);
    const objId = (await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(
        `insert into public.objections (tenant_id, item_id, before_photo_id, room, photo_path, reason)
         values ($1, $2, $3, '거실', $4, '사전 이의') returning id`,
        [ctx.tenantId, ctx.itemId, ctx.photo.id, objPhoto],
      ))).rows[0].id;

    const rev = (await db.query(`select record_revision from public.tenants where id = $1`, [ctx.tenantId])).rows[0].record_revision;
    await asUser(db, ctx.tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [ctx.tenantId, rev]));
    const settleId = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`select public.send_settlement($1) as id`, [ctx.tenantId]))).rows[0].id;

    // 미확인 정산: 테이블 주인으로 confirmed_at 직접 기록(과거/now()) 및 확인된 채로 INSERT 거부
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asOwner(db, (tx) =>
        tx.query(`update public.settlements set confirmed_at = '2020-01-01'::timestamptz where id = $1`, [settleId])),
      { code: 'P0001', message: 'settlement_locked' },
      'owner settlement confirmed_at backdate',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asOwner(db, (tx) =>
        tx.query(`update public.settlements set confirmed_at = now() where id = $1`, [settleId])),
      { code: 'P0001', message: 'settlement_locked' },
      'owner settlement confirmed_at now',
    );
    // auth.uid()를 임차인으로 설정해도 now()가 아니면 거부 (now() 비교 제거 시 실패)
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asOwnerWithUid(db, ctx.tenantIdUser, (tx) =>
        tx.query(`update public.settlements set confirmed_at = '2000-01-01'::timestamptz where id = $1`, [settleId])),
      { code: 'P0001', message: 'settlement_locked' },
      'owner(uid=tenant) settlement confirmed_at backdate',
    );
    // auth.uid()가 임대인이면 now()여도 거부
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asOwnerWithUid(db, ctx.landlordId, (tx) =>
        tx.query(`update public.settlements set confirmed_at = now() where id = $1`, [settleId])),
      { code: 'P0001', message: 'settlement_locked' },
      'owner(uid=landlord) settlement confirmed_at now',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asOwner(db, (tx) =>
        tx.query(
          `insert into public.settlements (tenant_id, version, snapshot, deposit, deduction, returned, confirmed_at)
           values ($1, 99, '{}'::jsonb, 0, 0, 0, now())`,
          [ctx.tenantId],
        )),
      { code: 'P0001', message: 'settlement_locked' },
      'owner insert confirmed settlement',
    );

    await asUser(db, ctx.tenantIdUser, (tx) => tx.query(`select public.confirm_settlement($1)`, [settleId]));

    // 스냅샷 비교에 공유/정산 채팅 카드가 실제로 포함되는지 확인
    const cardTypes = (await db.query(
      `select card_type from public.chat_messages where tenant_id = $1 and card_type is not null order by card_type`,
      [ctx.tenantId],
    )).rows.map((r) => r.card_type);
    assertEqual(cardTypes, ['settle', 'share'], '시험 F 계약에 정산·공유 카드가 모두 존재해야 함');

    // service_role 카탈로그 권한 확인: 14개 테이블 모두 select만 허용, 쓰기/truncate/references/trigger 금지
    const srTables = (await db.query(`
      select c.relname,
             has_table_privilege('service_role', c.oid, 'SELECT') as can_select,
             has_table_privilege('service_role', c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as can_write
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname
    `)).rows;
    assertEqual(srTables.length, 14, 'service_role 검사 테이블 수는 14개');
    for (const t of srTables) {
      assertEqual(t.can_select, true, `public.${t.relname}: service_role SELECT 허용`);
      assertEqual(t.can_write, false, `public.${t.relname}: service_role 쓰기/TRUNCATE 금지`);
    }

    // record_items (임대인)
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into public.record_items (tenant_id, room, name) values ($1, '거실', '추가')`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'record_items insert',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.record_items set name = '변경' where id = $1`, [ctx.itemId])),
      { code: 'P0001', message: 'record_locked' },
      'record_items update',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`delete from public.record_items where id = $1`, [ctx.itemId])),
      { code: 'P0001', message: 'record_locked' },
      'record_items delete',
    );

    // record_photos
    const p2 = makePhotoPath(ctx.tenantId);
    await uploadPhoto(db, ctx.landlordId, p2);
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into public.record_photos (item_id, tenant_id, storage_path) values ($1, $2, $3)`, [ctx.itemId, ctx.tenantId, p2])),
      { code: 'P0001', message: 'record_locked' },
      'record_photos insert',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`delete from public.record_photos where id = $1`, [ctx.photo.id])),
      { code: 'P0001', message: 'record_locked' },
      'record_photos delete',
    );

    // objections (서명 뒤 item_id/before_photo_id null 변경 포함)
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.tenantIdUser, (tx) =>
        tx.query(`insert into public.objections (tenant_id, room, reason) values ($1, '거실', '서명 후 이의')`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'objections insert',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.tenantIdUser, (tx) =>
        tx.query(`update public.objections set reason = '수정' where id = $1`, [objId])),
      { code: 'P0001', message: 'record_locked' },
      'objections update reason',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.tenantIdUser, (tx) =>
        tx.query(`update public.objections set item_id = null, before_photo_id = null where id = $1`, [objId])),
      { code: 'P0001', message: 'record_locked' },
      'objections nullify links',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.tenantIdUser, (tx) =>
        tx.query(`delete from public.objections where id = $1`, [objId])),
      { code: 'P0001', message: 'record_locked' },
      'objections delete',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`select public.reply_objection($1, '늦은 답변')`, [objId])),
      { code: 'P0001', message: 'record_locked' },
      'reply_objection after sign',
    );

    // RPC 잠금
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) => tx.query(`select public.request_confirm($1)`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'request_confirm after sign',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) => tx.query(`select public.share_record($1)`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'share_record after sign',
    );

    // tenants 계약 내용, building_id=null, room_json, extra_categories (임대인)
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.tenants set building_id = null where id = $1`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'landlord set building_id null after sign',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.tenants set deposit = 1 where id = $1`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'tenants update deposit',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.tenants set room_json = '{}'::jsonb where id = $1`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'tenants update room_json',
    );
    await expectRejectedPreserving(
      db, ctx.tenantId,
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`update public.tenants set extra_categories = array['베란다창고'] where id = $1`, [ctx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'tenants update extra_categories',
    );

    // service_role 실제 쓰기/삭제/truncate 시도 (모두 42501 + 값 보존)
    const serviceAttacks = [
      ['service signed_at backdate', `update public.tenants set signed_at = '2000-01-01'::timestamptz where id = $1`, [ctx.tenantId]],
      ['service revert sign', `update public.tenants set confirm_stage = 'sent', signed_at = null where id = $1`, [ctx.tenantId]],
      ['service confirmed_at backdate', `update public.settlements set confirmed_at = '2000-01-01'::timestamptz where id = $1`, [settleId]],
      ['service null parties', `update public.tenants set landlord_id = null, tenant_user_id = null where id = $1`, [ctx.tenantId]],
      ['service truncate tenants', `truncate table public.tenants cascade`, []],
      ['service truncate record_items', `truncate table public.record_items cascade`, []],
      ['service delete record_shares', `delete from public.record_shares where id = $1`, [shareId]],
      ['service delete settlements', `delete from public.settlements where id = $1`, [settleId]],
      ['service delete tenants', `delete from public.tenants where id = $1`, [ctx.tenantId]],
    ];
    for (const [label, sql, params] of serviceAttacks) {
      await expectRejectedPreserving(
        db, ctx.tenantId,
        () => asService(db, (tx) => tx.query(sql, params)),
        { code: '42501' },
        label,
      );
    }

    // 트리거 자체(두 번째 방어선): 테이블 주인 역할로 서명 뒤 수정/삭제 시도
    const ownerAttacks = [
      ['owner set building_id null', `update public.tenants set building_id = null where id = $1`, [ctx.tenantId], 'record_locked'],
      ['owner set landlord_id null while alive', `update public.tenants set landlord_id = null where id = $1`, [ctx.tenantId], 'record_locked'],
      ['owner set tenant_user_id null while alive', `update public.tenants set tenant_user_id = null where id = $1`, [ctx.tenantId], 'record_locked'],
      ['owner revert sign', `update public.tenants set confirm_stage = 'sent', signed_at = null where id = $1`, [ctx.tenantId], 'record_locked'],
      ['owner signed_at backdate', `update public.tenants set signed_at = '2000-01-01'::timestamptz where id = $1`, [ctx.tenantId], 'record_locked'],
      ['owner tenant_left_at only', `update public.tenants set tenant_left_at = now() where id = $1`, [ctx.tenantId], 'record_locked'],
      ['owner delete tenant', `delete from public.tenants where id = $1`, [ctx.tenantId], 'record_locked'],
      ['owner delete record_items', `delete from public.record_items where id = $1`, [ctx.itemId], 'record_locked'],
      ['owner update photo shared_at', `update public.record_photos set shared_at = now() where id = $1`, [ctx.photo.id], 'record_locked'],
      ['owner delete record_photos', `delete from public.record_photos where id = $1`, [ctx.photo.id], 'record_locked'],
      ['owner nullify objection links', `update public.objections set item_id = null, before_photo_id = null where id = $1`, [objId], 'record_locked'],
      ['owner update record_shares', `update public.record_shares set items = '[]'::jsonb where id = $1`, [shareId], 'record_share_immutable'],
      ['owner delete record_shares', `delete from public.record_shares where id = $1`, [shareId], 'record_share_immutable'],
      ['owner update settlement deduction', `update public.settlements set deduction = 999 where id = $1`, [settleId], 'settlement_locked'],
      ['owner clear settlement confirmed_at', `update public.settlements set confirmed_at = null where id = $1`, [settleId], 'settlement_locked'],
      ['owner delete settlements', `delete from public.settlements where id = $1`, [settleId], 'settlement_locked'],
    ];
    for (const [label, sql, params, msg] of ownerAttacks) {
      await expectRejectedPreserving(
        db, ctx.tenantId,
        () => asOwner(db, (tx) => tx.query(sql, params)),
        { code: 'P0001', message: msg },
        label,
      );
    }

    // 미서명 계약에 대한 테이블 주인 직접 위조 시도 (서명 전 공통 방어선)
    const unsignedCtx = await setupJoinedContract(db, { signed: false });
    const unsignedOwnerAttacks = [
      ['owner unsigned signed_at backdate', `update public.tenants set confirm_stage = 'done', signed_at = '2020-01-01'::timestamptz where id = $1`, [unsignedCtx.tenantId]],
      ['owner unsigned signed_at now', `update public.tenants set confirm_stage = 'done', signed_at = now() where id = $1`, [unsignedCtx.tenantId]],
      ['owner unsigned landlord_id null while alive', `update public.tenants set landlord_id = null where id = $1`, [unsignedCtx.tenantId]],
      ['owner unsigned tenant_user_id null while alive', `update public.tenants set tenant_user_id = null where id = $1`, [unsignedCtx.tenantId]],
      ['owner unsigned tenant_left_at direct', `update public.tenants set tenant_left_at = now() where id = $1`, [unsignedCtx.tenantId]],
    ];
    for (const [label, sql, params] of unsignedOwnerAttacks) {
      await expectRejectedPreserving(
        db, unsignedCtx.tenantId,
        () => asOwner(db, (tx) => tx.query(sql, params)),
        { code: 'P0001', message: 'record_locked' },
        label,
      );
    }
    // auth.uid()를 임차인으로 설정해도 now()가 아니면 거부 (now() 비교 제거 시 실패)
    await expectRejectedPreserving(
      db, unsignedCtx.tenantId,
      () => asOwnerWithUid(db, unsignedCtx.tenantIdUser, (tx) =>
        tx.query(`update public.tenants set confirm_stage = 'done', signed_at = '2000-01-01'::timestamptz where id = $1`, [unsignedCtx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'owner(uid=tenant) unsigned signed_at backdate',
    );
    // auth.uid()가 임대인이면 now()여도 거부
    await expectRejectedPreserving(
      db, unsignedCtx.tenantId,
      () => asOwnerWithUid(db, unsignedCtx.landlordId, (tx) =>
        tx.query(`update public.tenants set confirm_stage = 'done', signed_at = now() where id = $1`, [unsignedCtx.tenantId])),
      { code: 'P0001', message: 'record_locked' },
      'owner(uid=landlord) unsigned signed_at now',
    );
    // auth.uid()가 임차인이고 signed_at=now(), confirm_stage='done'이어도 다른 열(tenant_user_id/deposit)을 함께 바꾸면 거부
    const otherTenantUserF = await createUser(db, '다른임차인F');
    await expectRejectedPreserving(
      db, unsignedCtx.tenantId,
      () => asOwnerWithUid(db, unsignedCtx.tenantIdUser, (tx) =>
        tx.query(
          `update public.tenants set confirm_stage = 'done', signed_at = now(), tenant_user_id = $2 where id = $1`,
          [unsignedCtx.tenantId, otherTenantUserF],
        )),
      { code: 'P0001', message: 'record_locked' },
      'owner(uid=tenant) sign + change tenant_user_id',
    );
    await expectRejectedPreserving(
      db, unsignedCtx.tenantId,
      () => asOwnerWithUid(db, unsignedCtx.tenantIdUser, (tx) =>
        tx.query(
          `update public.tenants set confirm_stage = 'done', signed_at = now(), deposit = 1 where id = $1`,
          [unsignedCtx.tenantId],
        )),
      { code: 'P0001', message: 'record_locked' },
      'owner(uid=tenant) sign + change deposit',
    );

    // 테이블 주인으로 서명된 채 / tenant_left_at 채운 채 INSERT 거부
    const forgedSignedId = randomUUID();
    await expectError(
      () => asOwner(db, (tx) =>
        tx.query(
          `insert into public.tenants (
             id, building_id, landlord_id, tenant_user_id, tenant_name, unit, address,
             start_date, end_date, deposit, confirm_stage, signed_at
           ) values ($1, $2, $3, $4, '위조서명', '901호', '서울', '2026-01-01', '2027-01-01', 1000, 'done', now())`,
          [forgedSignedId, ctx.buildingId, ctx.landlordId, ctx.tenantIdUser],
        )),
      { code: 'P0001', message: 'record_locked' },
    );
    assertEqual(
      Number((await db.query(`select count(*) as c from public.tenants where id = $1`, [forgedSignedId])).rows[0].c),
      0,
      '서명된 채 INSERT된 계약이 남아 있으면 안 됨',
    );
    const forgedLeftId = randomUUID();
    await expectError(
      () => asOwner(db, (tx) =>
        tx.query(
          `insert into public.tenants (
             id, building_id, landlord_id, tenant_name, unit, address,
             start_date, end_date, deposit, tenant_left_at
           ) values ($1, $2, $3, '위조탈퇴', '902호', '서울', '2026-01-01', '2027-01-01', 1000, now())`,
          [forgedLeftId, ctx.buildingId, ctx.landlordId],
        )),
      { code: 'P0001', message: 'record_locked' },
    );
    assertEqual(
      Number((await db.query(`select count(*) as c from public.tenants where id = $1`, [forgedLeftId])).rows[0].c),
      0,
      'tenant_left_at 채운 채 INSERT된 계약이 남아 있으면 안 됨',
    );

    // 서명 뒤에도 move_out_shot_at은 수정 가능
    await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`update public.tenants set move_out_shot_at = '2026-12-20' where id = $1`, [ctx.tenantId]));
    const shotAt = (await db.query(`select move_out_shot_at::text as d from public.tenants where id = $1`, [ctx.tenantId])).rows[0].d;
    assertEqual(shotAt, '2026-12-20', '서명 뒤 move_out_shot_at 수정은 허용');

    // 테이블 주인으로 핵심 8개 테이블 각각 TRUNCATE CASCADE 시도 → truncate_blocked + 값 보존
    const truncateProtectedTables = [
      'tenants',
      'record_items',
      'record_photos',
      'damage_pins',
      'objections',
      'record_shares',
      'settlements',
      'chat_messages',
    ];
    for (const table of truncateProtectedTables) {
      const beforeRows = (await db.query(
        `select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) as rows from public."${table}" t`,
      )).rows[0].rows;
      assert(beforeRows.length >= 1, `TRUNCATE 검사 대상 public.${table}에 행이 있어야 함`);
      await expectRejectedPreserving(
        db, ctx.tenantId,
        () => asOwner(db, (tx) => tx.query(`truncate table public."${table}" cascade`)),
        { code: 'P0001', message: 'truncate_blocked' },
        `owner truncate ${table}`,
      );
      const afterRows = (await db.query(
        `select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) as rows from public."${table}" t`,
      )).rows[0].rows;
      assertEqual(afterRows, beforeRows, `owner truncate ${table}: 거부 전후 테이블 전체 값 보존 실패`);
    }

    // 실제 건물 삭제(remove_building) 시에는 building_id가 null이 되고 기록은 그대로 유지
    const snapBeforeRemove = await snapshotContract(db, ctx.tenantId);
    await asUser(db, ctx.landlordId, (tx) => tx.query(`select public.remove_building($1)`, [ctx.buildingId]));
    const snapAfterRemove = await snapshotContract(db, ctx.tenantId);
    assertEqual(
      Number((await db.query(`select count(*) as c from public.buildings where id = $1`, [ctx.buildingId])).rows[0].c),
      0,
      '건물이 실제로 삭제돼야 함',
    );
    const tenantAfterRemove = snapAfterRemove.tenants[0];
    assertEqual(tenantAfterRemove.building_id, null, '건물 삭제 후 building_id는 null');
    assert(tenantAfterRemove.landlord_hidden_at !== null, '건물 삭제 후 landlord_hidden_at 기록');
    const stripChanging = (t) => {
      const { building_id, landlord_hidden_at, updated_at, ...rest } = t;
      return rest;
    };
    assertEqual(stripChanging(tenantAfterRemove), stripChanging(snapBeforeRemove.tenants[0]), '건물 삭제 후 계약 기록 열 보존');
    for (const key of ['record_items', 'record_photos', 'objections', 'record_shares', 'settlements', 'chat_messages']) {
      assertEqual(snapAfterRemove[key], snapBeforeRemove[key], `건물 삭제 후 ${key} 보존`);
    }
  });

  // --------------------------------------------------------------------------
  // G. 다른 계약의 항목/사진/경로 끼워 넣기 & 미업로드 사진 거부
  // --------------------------------------------------------------------------
  await runTest('[G] 교차 계약 끼워 넣기 & 미업로드 사진 거부', async () => {
    const landlordId = await createUser(db, '임대인G');
    const otherLandlordId = await createUser(db, '타임대인G');
    const b1 = await createBuilding(db, landlordId, '내건물');
    const bOther = await createBuilding(db, otherLandlordId, '남건물');
    const tA = await createTenant(db, landlordId, b1, { unit: '101호' });
    const tB = await createTenant(db, landlordId, b1, { unit: '102호' });
    const itemA = await createItem(db, landlordId, tA);
    const itemB = await createItem(db, landlordId, tB);
    const photoA = await createRecordPhoto(db, landlordId, tA, itemA);
    const photoB = await createRecordPhoto(db, landlordId, tB, itemB);

    // 계약 생성 시 id 직접 지정 거부, building_id 누락/null 거부
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(
          `insert into public.tenants (id, building_id, tenant_name, unit, address, start_date, end_date, deposit)
           values ($1, $2, '직접ID', '103호', '서울', '2026-01-01', '2027-01-01', 1000)`,
          [randomUUID(), b1],
        )),
      { code: '42501' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(
          `insert into public.tenants (tenant_name, unit, address, start_date, end_date, deposit)
           values ('건물없음', '104호', '서울', '2026-01-01', '2027-01-01', 1000)`,
        )),
      { code: '42501' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(
          `insert into public.tenants (building_id, tenant_name, unit, address, start_date, end_date, deposit)
           values (null, '건물null', '105호', '서울', '2026-01-01', '2027-01-01', 1000)`,
        )),
      { code: '42501' },
    );

    // 남의 건물로 계약 생성/수정 거부
    await expectError(
      () => createTenant(db, landlordId, bOther),
      { code: '42501' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(`update public.tenants set building_id = $1 where id = $2`, [bOther, tA])),
      { code: '42501' },
    );

    // record_photos: 타 계약 item_id (복합 FK)
    const pA2 = makePhotoPath(tA);
    await uploadPhoto(db, landlordId, pA2);
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(`insert into public.record_photos (item_id, tenant_id, storage_path) values ($1, $2, $3)`, [itemB, tA, pA2])),
      { code: '23503' },
    );

    // record_photos: 타 계약 storage_path / 미업로드 경로
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(`insert into public.record_photos (item_id, tenant_id, storage_path) values ($1, $2, $3)`, [itemA, tA, photoB.storage_path])),
      { code: 'P0001', message: 'photo_not_uploaded' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(`insert into public.record_photos (item_id, tenant_id, storage_path) values ($1, $2, $3)`, [itemA, tA, makePhotoPath(tA)])),
      { code: 'P0001', message: 'photo_not_uploaded' },
    );

    // damage_pins: 타 계약 item_id / before_photo_id / 미업로드 after_photo_path
    const pinAfterA = makePhotoPath(tA);
    await uploadPhoto(db, landlordId, pinAfterA);
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(
          `insert into public.damage_pins (tenant_id, item_id, room, x, y, after_photo_path) values ($1, $2, '거실', 1, 1, $3)`,
          [tA, itemB, pinAfterA],
        )),
      { code: '23503' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(
          `insert into public.damage_pins (tenant_id, item_id, room, x, y, before_photo_id, after_photo_path) values ($1, $2, '거실', 1, 1, $3, $4)`,
          [tA, itemA, photoB.id, pinAfterA],
        )),
      { code: '23503' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(
          `insert into public.damage_pins (tenant_id, item_id, room, x, y, before_photo_id, after_photo_path) values ($1, $2, '거실', 1, 1, $3, $4)`,
          [tA, itemA, photoA.id, makePhotoPath(tA)],
        )),
      { code: 'P0001', message: 'photo_not_uploaded' },
    );

    // objections: 타 계약 item_id / before_photo_id / photo_path
    const tenantAUser = await createUser(db, '임차인A');
    const invA = (await asUser(db, landlordId, (tx) => tx.query(`select public.request_confirm($1) as d`, [tA]))).rows[0].d;
    await asUser(db, tenantAUser, (tx) => tx.query(`select public.redeem_invite($1, $2)`, [invA.token, invA.code]));
    await expectError(
      () => asUser(db, tenantAUser, (tx) =>
        tx.query(`insert into public.objections (tenant_id, item_id, room, reason) values ($1, $2, '거실', 'x')`, [tA, itemB])),
      { code: '23503' },
    );
    await expectError(
      () => asUser(db, tenantAUser, (tx) =>
        tx.query(`insert into public.objections (tenant_id, item_id, before_photo_id, room, reason) values ($1, $2, $3, '거실', 'x')`, [tA, itemA, photoB.id])),
      { code: '23503' },
    );
    await expectError(
      () => asUser(db, tenantAUser, (tx) =>
        tx.query(`insert into public.objections (tenant_id, room, photo_path, reason) values ($1, '거실', $2, 'x')`, [tA, photoB.storage_path])),
      { code: 'P0001', message: 'photo_not_uploaded' },
    );

    // chat_messages 첨부: 타 계약 경로 / 미업로드 경로 거부
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(`insert into public.chat_messages (tenant_id, body, attachment_paths) values ($1, '사진', $2::jsonb)`, [tA, JSON.stringify([photoB.storage_path])])),
      { code: 'P0001', message: 'photo_not_uploaded' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) =>
        tx.query(`insert into public.chat_messages (tenant_id, body, attachment_paths) values ($1, '사진', $2::jsonb)`, [tA, JSON.stringify([makePhotoPath(tA)])])),
      { code: 'P0001', message: 'photo_not_uploaded' },
    );

    // reports: 타 계약 message_id 거부
    const msgB = (await asUser(db, landlordId, (tx) =>
      tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, 'B 메시지') returning id`, [tB]))).rows[0].id;
    await expectError(
      () => asUser(db, tenantAUser, (tx) =>
        tx.query(`insert into public.reports (tenant_id, message_id, reason) values ($1, $2, '신고')`, [tA, msgB])),
      { code: '23503' },
    );
  });

  // --------------------------------------------------------------------------
  // H. 임대인 탈퇴, 임차인 탈퇴, 둘 다 탈퇴
  // --------------------------------------------------------------------------
  await runTest('[H] 임대인/임차인/양쪽 모두 탈퇴', async () => {
    // 1) 임대인만 탈퇴 (서명 전 이의도 포함)
    const c1 = await setupJoinedContract(db, { signed: false });
    await asUser(db, c1.tenantIdUser, (tx) =>
      tx.query(`insert into public.objections (tenant_id, item_id, before_photo_id, room, reason) values ($1, $2, $3, '거실', '사전 이의')`, [c1.tenantId, c1.itemId, c1.photo.id]));
    const rev1 = (await db.query(`select record_revision from public.tenants where id = $1`, [c1.tenantId])).rows[0].record_revision;
    await asUser(db, c1.tenantIdUser, (tx) =>
      tx.query(`select public.sign_record($1, $2)`, [c1.tenantId, rev1]));
    await asUser(db, c1.landlordId, (tx) =>
      tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, '인사')`, [c1.tenantId]));
    await asUser(db, c1.landlordId, (tx) =>
      tx.query(`select public.send_settlement($1)`, [c1.tenantId]));
    await db.query(`delete from auth.users where id = $1`, [c1.landlordId]);
    const r1 = (await db.query(`select landlord_id, tenant_user_id, building_id from public.tenants where id = $1`, [c1.tenantId])).rows;
    assertEqual(r1.length, 1, '임대인 탈퇴 후 계약 유지');
    assertEqual(r1[0].landlord_id, null, 'landlord_id null');
    assertEqual(r1[0].building_id, null, 'building_id null');
    assertEqual(r1[0].tenant_user_id, c1.tenantIdUser, 'tenant_user_id 유지');

    // 2) 임차인만 탈퇴
    const c2 = await setupJoinedContract(db, { signed: true });
    await db.query(`delete from auth.users where id = $1`, [c2.tenantIdUser]);
    const r2 = (await db.query(`select landlord_id, tenant_user_id, tenant_left_at from public.tenants where id = $1`, [c2.tenantId])).rows;
    assertEqual(r2.length, 1, '임차인 탈퇴 후 계약 유지');
    assertEqual(r2[0].landlord_id, c2.landlordId, 'landlord_id 유지');
    assertEqual(r2[0].tenant_user_id, null, 'tenant_user_id null');
    assert(r2[0].tenant_left_at !== null, '임차인 탈퇴 후 tenant_left_at 기록');
    const items2 = Number((await db.query(`select count(*) as c from public.record_items where tenant_id = $1`, [c2.tenantId])).rows[0].c);
    assertEqual(items2, 1, '임차인 탈퇴 후에도 기록 유지');

    // 3) 둘 다 탈퇴 → 서명된 계약과 하위 행(이의 포함) 모두 오류 없이 삭제
    await db.query(`delete from auth.users where id = $1`, [c1.tenantIdUser]);
    await db.query(`delete from auth.users where id = $1`, [c2.landlordId]);
    const left1 = Number((await db.query(`select count(*) as c from public.tenants where id = $1`, [c1.tenantId])).rows[0].c);
    const left2 = Number((await db.query(`select count(*) as c from public.tenants where id = $1`, [c2.tenantId])).rows[0].c);
    assertEqual(left1, 0, '양쪽 탈퇴 후 계약1 삭제');
    assertEqual(left2, 0, '양쪽 탈퇴 후 계약2 삭제');

    // 삭제된 계약의 사진 객체가 남아 있어도 다른 임대인이 볼 수 없고 같은 id로 계약을 만들 수 없음
    const otherLandlord = await createUser(db, '다른임대인H');
    const otherBuilding = await createBuilding(db, otherLandlord, '다른건물H');
    const objExists = Number((await db.query(`select count(*) as c from storage.objects where bucket_id = 'photos' and name = $1`, [c1.photo.storage_path])).rows[0].c);
    assertEqual(objExists, 1, '삭제된 계약의 사진 객체가 storage.objects에 남아 있음');
    const seenByOther = (await asUser(db, otherLandlord, (tx) =>
      tx.query(`select name from storage.objects where bucket_id = 'photos' and name = $1`, [c1.photo.storage_path]))).rows;
    assertEqual(seenByOther.length, 0, '다른 임대인은 삭제된 계약의 남은 사진을 볼 수 없음');
    await expectError(
      () => asUser(db, otherLandlord, (tx) =>
        tx.query(
          `insert into public.tenants (id, building_id, tenant_name, unit, address, start_date, end_date, deposit)
           values ($1, $2, '재사용시도', '101호', '서울', '2026-01-01', '2027-01-01', 1000)`,
          [c1.tenantId, otherBuilding],
        )),
      { code: '42501' },
    );
  });

  // --------------------------------------------------------------------------
  // I. 차단 중 일반 메시지 거부, 카드는 됨, 상대 메시지 수정·삭제 거부, from_tenant 위조 불가
  // --------------------------------------------------------------------------
  await runTest('[I] 채팅 차단·위조·권한·읽음·신고', async () => {
    const ctx = await setupJoinedContract(db, { signed: false });

    // from_tenant 직접 지정 위조 거부 (열 단위 권한 없음)
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into public.chat_messages (tenant_id, body, from_tenant) values ($1, '위조', true)`, [ctx.tenantId])),
      { code: '42501' },
    );

    // 정상 메시지의 from_tenant는 서버가 강제
    const mL = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, '임대인말') returning id, from_tenant`, [ctx.tenantId]))).rows[0];
    const mT = (await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, '임차인말') returning id, from_tenant`, [ctx.tenantId]))).rows[0];
    assertEqual(mL.from_tenant, false, '임대인 메시지는 from_tenant=false');
    assertEqual(mT.from_tenant, true, '임차인 메시지는 from_tenant=true');

    // 빈 메시지 / 2001자 / 첨부 11개 거부
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, '   ')`, [ctx.tenantId])),
      { code: '23514' },
    );
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, $2)`, [ctx.tenantId, '가'.repeat(2001)])),
      { code: '23514' },
    );
    const elevenPaths = Array.from({ length: 11 }, () => makePhotoPath(ctx.tenantId));
    for (const p of elevenPaths) {
      await uploadPhoto(db, ctx.landlordId, p);
    }
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into public.chat_messages (tenant_id, body, attachment_paths) values ($1, '많은첨부', $2::jsonb)`, [
          ctx.tenantId,
          JSON.stringify(elevenPaths),
        ])),
      { code: '23514' },
    );

    // 상대 메시지 수정·삭제 거부
    await expectError(
      () => asUser(db, ctx.tenantIdUser, (tx) =>
        tx.query(`update public.chat_messages set body = '변조' where id = $1`, [mL.id])),
      { code: '42501' },
    );
    await expectError(
      () => asUser(db, ctx.tenantIdUser, (tx) =>
        tx.query(`delete from public.chat_messages where id = $1`, [mL.id])),
      { code: '42501' },
    );

    // 한쪽 차단 시 양쪽 다 일반 메시지 차단
    await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`insert into public.chat_blocks (tenant_id) values ($1)`, [ctx.tenantId]));
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, '차단중임대인')`, [ctx.tenantId])),
      { code: 'P0001', message: 'chat_blocked' },
    );
    await expectError(
      () => asUser(db, ctx.tenantIdUser, (tx) =>
        tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, '차단중임차인')`, [ctx.tenantId])),
      { code: 'P0001', message: 'chat_blocked' },
    );

    // 남의 차단 행 조회·삭제 불가
    const landlordSeesBlock = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`select * from public.chat_blocks where tenant_id = $1`, [ctx.tenantId]))).rows;
    assertEqual(landlordSeesBlock.length, 0, '남의 chat_blocks 행을 보면 안 됨');
    const landlordDelBlock = await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`delete from public.chat_blocks where tenant_id = $1`, [ctx.tenantId]));
    assertEqual(landlordDelBlock.affectedRows, 0, '남의 차단을 풀 수 없어야 함');

    // 차단 중에도 share/settle 카드는 전송 가능
    await asUser(db, ctx.landlordId, (tx) => tx.query(`select public.share_record($1)`, [ctx.tenantId]));
    const rev = (await db.query(`select record_revision from public.tenants where id = $1`, [ctx.tenantId])).rows[0].record_revision;
    await asUser(db, ctx.tenantIdUser, (tx) => tx.query(`select public.sign_record($1, $2)`, [ctx.tenantId, rev]));
    await asUser(db, ctx.landlordId, (tx) => tx.query(`select public.send_settlement($1)`, [ctx.tenantId]));
    const cards = (await db.query(
      `select card_type from public.chat_messages where tenant_id = $1 and card_type is not null order by created_at`,
      [ctx.tenantId],
    )).rows.map((r) => r.card_type);
    assertEqual(cards, ['share', 'settle'], '차단 중에도 공유/정산 카드가 모두 저장돼야 함');

    // 차단 해제 후 다시 전송 가능
    await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`delete from public.chat_blocks where tenant_id = $1`, [ctx.tenantId]));
    await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`insert into public.chat_messages (tenant_id, body) values ($1, '재개')`, [ctx.tenantId]));

    // chat_reads & reports 자기 것 권한
    await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`insert into public.chat_reads (tenant_id, last_read_at) values ($1, now())`, [ctx.tenantId]));
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into public.chat_reads (tenant_id, user_id, last_read_at) values ($1, $2, now())`, [ctx.tenantId, ctx.tenantIdUser])),
      { code: '42501' },
    );
    await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`insert into public.reports (tenant_id, message_id, reason) values ($1, $2, '불편한 메시지')`, [ctx.tenantId, mL.id]));
    const landlordSeesReports = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`select * from public.reports where tenant_id = $1`, [ctx.tenantId]))).rows;
    assertEqual(landlordSeesReports.length, 0, 'reports는 본인 것만 조회 가능');
  });

  // --------------------------------------------------------------------------
  // J. Storage 정책
  // --------------------------------------------------------------------------
  await runTest('[J] Storage 버킷 설정·권한·경로 검사', async () => {
    const ctx = await setupJoinedContract(db, { signed: false });
    const outsiderId = await createUser(db, '제3자J');

    // 버킷 설정 확인
    const bucket = (await db.query(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'photos'`,
    )).rows[0];
    assertEqual(bucket.public, false, 'photos 버킷은 비공개');
    assertEqual(Number(bucket.file_size_limit), 5 * 1024 * 1024, '최대 5MB');
    assertEqual(bucket.allowed_mime_types, ['image/jpeg', 'image/png', 'image/webp'], '허용 MIME 제한');

    // 당사자 업로드/조회 가능
    const validPath = makePhotoPath(ctx.tenantId, 'jpeg');
    await uploadPhoto(db, ctx.tenantIdUser, validPath, 'image/jpeg');
    const seenByLandlord = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`select name from storage.objects where bucket_id = 'photos' and name = $1`, [validPath]))).rows;
    assertEqual(seenByLandlord.length, 1, '임대인이 임차인 업로드 사진 조회 가능');

    // 제3자·anon 읽기(0행)/올리기(42501) 거부
    const seenByOutsider = (await asUser(db, outsiderId, (tx) =>
      tx.query(`select name from storage.objects where bucket_id = 'photos' and name = $1`, [validPath]))).rows;
    assertEqual(seenByOutsider.length, 0, '제3자는 사진 조회 불가');
    const seenByAnon = (await asAnon(db, (tx) =>
      tx.query(`select name from storage.objects where bucket_id = 'photos' and name = $1`, [validPath]))).rows;
    assertEqual(seenByAnon.length, 0, 'anon은 사진 조회 불가');
    await expectError(
      () => uploadPhoto(db, outsiderId, makePhotoPath(ctx.tenantId)),
      { code: '42501' },
    );
    // returning 없이 올려 select 정책이 아니라 insert 정책이 막는지 확인
    await expectError(
      () => asUser(db, outsiderId, (tx) =>
        tx.query(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [makePhotoPath(ctx.tenantId)])),
      { code: '42501' },
    );
    await expectError(
      () => asAnon(db, (tx) =>
        tx.query(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [makePhotoPath(ctx.tenantId)])),
      { code: '42501' },
    );

    // 덮어쓰기/삭제 불가 (update/delete 정책 없음)
    const upd = await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`update storage.objects set metadata = '{"x":1}'::jsonb where bucket_id = 'photos' and name = $1`, [validPath]));
    assertEqual(upd.affectedRows, 0, 'update 정책 없음 (0행)');
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [validPath])),
      { code: '23505' },
    );
    const del = await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`delete from storage.objects where bucket_id = 'photos' and name = $1`, [validPath]));
    assertEqual(del.affectedRows, 0, 'delete 정책 없음 (0행)');
    const stillThere = (await db.query(`select count(*) as c from storage.objects where bucket_id = 'photos' and name = $1`, [validPath])).rows[0].c;
    assertEqual(Number(stillThere), 1, '증거 사진은 삭제되지 않아야 함');

    // 이상한 경로는 형 변환 오류(22P02) 없이 RLS(42501)로 거부
    const badPaths = [
      `not-a-uuid/${randomUUID()}.jpg`,
      `${ctx.tenantId}/not-a-uuid.jpg`,
      `${ctx.tenantId}/${randomUUID()}.gif`,
      `${ctx.tenantId}/sub/${randomUUID()}.jpg`,
      `../${ctx.tenantId}/${randomUUID()}.jpg`,
    ];
    for (const bad of badPaths) {
      await expectError(
        () => uploadPhoto(db, ctx.landlordId, bad),
        { code: '42501' },
      );
    }

    // 증거 사진 원본 보존 트리거 검증 (service_role bypassrls + 테이블 주인)
    await asOwner(db, (tx) =>
      tx.query(`insert into storage.buckets (id, name, public) values ('other', 'other', false) on conflict (id) do nothing`));

    // 서명 전이라도 record_photos에 등록된 사진은 삭제·이름변경·version/metadata/버킷 변경 불가
    const unsignedRegPath = makePhotoPath(ctx.tenantId, 'jpg');
    await asOwner(db, (tx) =>
      tx.query(
        `insert into storage.objects (bucket_id, name, owner, owner_id, version, metadata)
         values ('photos', $1, $2::uuid, $2::text, 'v1', '{"mimetype":"image/jpeg"}'::jsonb)`,
        [unsignedRegPath, ctx.landlordId],
      ));
    const unsignedRegPhoto = await createRecordPhoto(db, ctx.landlordId, ctx.tenantId, ctx.itemId, unsignedRegPath);
    const unsignedRenamedPath = makePhotoPath(ctx.tenantId, 'jpg');
    const unsignedPhotoAttacks = [
      ['delete unsigned registered photo', `delete from storage.objects where bucket_id = 'photos' and name = $1`, [unsignedRegPath]],
      ['rename unsigned registered photo', `update storage.objects set name = $2 where bucket_id = 'photos' and name = $1`, [unsignedRegPath, unsignedRenamedPath]],
      ['change unsigned registered photo version', `update storage.objects set version = 'v2' where bucket_id = 'photos' and name = $1`, [unsignedRegPath]],
      ['change unsigned registered photo metadata', `update storage.objects set metadata = '{"mimetype":"image/png"}'::jsonb where bucket_id = 'photos' and name = $1`, [unsignedRegPath]],
      ['move unsigned registered photo bucket', `update storage.objects set bucket_id = 'other' where bucket_id = 'photos' and name = $1`, [unsignedRegPath]],
    ];
    for (const [roleName, runner] of [['service_role', asService], ['owner', asOwner]]) {
      for (const [label, sql, params] of unsignedPhotoAttacks) {
        const beforeObj = (await db.query(
          `select to_jsonb(o) as r from storage.objects o where bucket_id = 'photos' and name = $1`,
          [unsignedRegPath],
        )).rows[0].r;
        await expectError(
          () => runner(db, (tx) => tx.query(sql, params)),
          { code: 'P0001', message: 'photo_locked' },
        );
        const afterObj = (await db.query(
          `select to_jsonb(o) as r from storage.objects o where bucket_id = 'photos' and name = $1`,
          [unsignedRegPath],
        )).rows[0].r;
        assertEqual(afterObj, beforeObj, `${roleName} ${label}: 거부 전후 객체 보존 실패`);
      }
    }

    // 등록을 지운(record_photos 행 삭제) 미서명 객체는 삭제 가능
    await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`delete from public.record_photos where id = $1`, [unsignedRegPhoto.id]));
    const unregDel = await asService(db, (tx) =>
      tx.query(`delete from storage.objects where bucket_id = 'photos' and name = $1`, [unsignedRegPath]));
    assertEqual(unregDel.affectedRows, 1, '등록을 지운 객체는 service_role로 삭제 가능');

    // 허용 형식({tenant_id}/{uuid}.ext)이 아닌 이름은 storage에 직접 넣어도 record_photos 등록 거부
    const oldNamePath = `${ctx.tenantId}/oldname.jpg`;
    await asOwner(db, (tx) =>
      tx.query(
        `insert into storage.objects (bucket_id, name, owner, owner_id, version, metadata)
         values ('photos', $1, $2::uuid, $2::text, 'v1', '{"mimetype":"image/jpeg"}'::jsonb)`,
        [oldNamePath, ctx.landlordId],
      ));
    await expectError(
      () => asUser(db, ctx.landlordId, (tx) =>
        tx.query(
          `insert into public.record_photos (item_id, tenant_id, storage_path) values ($1, $2, $3)`,
          [ctx.itemId, ctx.tenantId, oldNamePath],
        )),
      { code: 'P0001', message: 'photo_not_uploaded' },
    );

    // storage.objects TRUNCATE 차단 (owner, service_role)
    const beforeStorageRows = (await db.query(
      `select coalesce(jsonb_agg(to_jsonb(o) order by o.id), '[]'::jsonb) as rows from storage.objects o`,
    )).rows[0].rows;
    assert(beforeStorageRows.length >= 1, 'storage.objects TRUNCATE 검사 전 행이 있어야 함');
    for (const [roleName, runner] of [['owner', asOwner], ['service_role', asService]]) {
      await expectError(
        () => runner(db, (tx) => tx.query(`truncate table storage.objects cascade`)),
        { code: 'P0001', message: 'truncate_blocked' },
      );
      const afterStorageRows = (await db.query(
        `select coalesce(jsonb_agg(to_jsonb(o) order by o.id), '[]'::jsonb) as rows from storage.objects o`,
      )).rows[0].rows;
      assertEqual(afterStorageRows, beforeStorageRows, `${roleName} storage.objects TRUNCATE 거부 전후 보존 실패`);
    }

    const signedCtx = await setupJoinedContract(db, { signed: false });
    const signedPhotoPath = makePhotoPath(signedCtx.tenantId, 'jpg');
    await asOwner(db, (tx) =>
      tx.query(
        `insert into storage.objects (bucket_id, name, owner, owner_id, version, metadata)
         values ('photos', $1, $2::uuid, $2::text, 'v1', '{"mimetype":"image/jpeg"}'::jsonb)`,
        [signedPhotoPath, signedCtx.landlordId],
      ));
    // 다른 버킷에도 같은 경로 형식으로 객체 생성
    await asOwner(db, (tx) =>
      tx.query(
        `insert into storage.objects (bucket_id, name, owner, owner_id, version, metadata)
         values ('other', $1, $2::uuid, $2::text, 'v1', '{"mimetype":"image/jpeg"}'::jsonb)`,
        [signedPhotoPath, signedCtx.landlordId],
      ));

    const signedRev = (await db.query(`select record_revision from public.tenants where id = $1`, [signedCtx.tenantId])).rows[0].record_revision;
    await asUser(db, signedCtx.tenantIdUser, (tx) =>
      tx.query(`select public.sign_record($1, $2)`, [signedCtx.tenantId, signedRev]));

    const renamedPath = makePhotoPath(signedCtx.tenantId, 'jpg');
    const photoAttacks = [
      ['delete photo', `delete from storage.objects where bucket_id = 'photos' and name = $1`, [signedPhotoPath]],
      ['rename photo', `update storage.objects set name = $2 where bucket_id = 'photos' and name = $1`, [signedPhotoPath, renamedPath]],
      ['change photo version', `update storage.objects set version = 'v2' where bucket_id = 'photos' and name = $1`, [signedPhotoPath]],
      ['change photo metadata', `update storage.objects set metadata = '{"mimetype":"image/png"}'::jsonb where bucket_id = 'photos' and name = $1`, [signedPhotoPath]],
      ['move photo bucket', `update storage.objects set bucket_id = 'other' where bucket_id = 'photos' and name = $1`, [signedPhotoPath]],
    ];
    for (const [roleName, runner] of [['service_role', asService], ['owner', asOwner]]) {
      for (const [label, sql, params] of photoAttacks) {
        const beforeObj = (await db.query(
          `select to_jsonb(o) as r from storage.objects o where bucket_id = 'photos' and name = $1`,
          [signedPhotoPath],
        )).rows[0].r;
        await expectError(
          () => runner(db, (tx) => tx.query(sql, params)),
          { code: 'P0001', message: 'photo_locked' },
        );
        const afterObj = (await db.query(
          `select to_jsonb(o) as r from storage.objects o where bucket_id = 'photos' and name = $1`,
          [signedPhotoPath],
        )).rows[0].r;
        assertEqual(afterObj, beforeObj, `${roleName} ${label}: 거부 전후 객체 보존 실패`);
      }
    }

    // updated_at만 바꾸는 UPDATE는 통과
    const updAtRes = await asService(db, (tx) =>
      tx.query(`update storage.objects set updated_at = now() + interval '1 second' where bucket_id = 'photos' and name = $1`, [signedPhotoPath]));
    assertEqual(updAtRes.affectedRows, 1, 'name/bucket_id/version/metadata 외 열만 변경하면 통과');

    // 서명 안 된 계약 사진은 service_role로 삭제 가능
    const unsignedDel = await asService(db, (tx) =>
      tx.query(`delete from storage.objects where bucket_id = 'photos' and name = $1`, [validPath]));
    assertEqual(unsignedDel.affectedRows, 1, '서명 안 된 계약 사진은 service_role로 삭제 가능');

    // 다른 버킷 객체는 계약이 서명됐어도 service_role로 삭제 가능
    const otherDel = await asService(db, (tx) =>
      tx.query(`delete from storage.objects where bucket_id = 'other' and name = $1`, [signedPhotoPath]));
    assertEqual(otherDel.affectedRows, 1, '다른 버킷 객체는 service_role로 삭제 가능');

    // 양쪽 탈퇴로 계약이 지워진 뒤에는 서명됐던 사진도 service_role로 정리 삭제 가능
    await db.query(`delete from auth.users where id = $1`, [signedCtx.landlordId]);
    await db.query(`delete from auth.users where id = $1`, [signedCtx.tenantIdUser]);
    const deletedTenantCnt = Number((await db.query(`select count(*) as c from public.tenants where id = $1`, [signedCtx.tenantId])).rows[0].c);
    assertEqual(deletedTenantCnt, 0, '양쪽 탈퇴로 계약이 지워져야 함');
    const orphanDel = await asService(db, (tx) =>
      tx.query(`delete from storage.objects where bucket_id = 'photos' and name = $1`, [signedPhotoPath]));
    assertEqual(orphanDel.affectedRows, 1, '계약이 지워진 뒤에는 사진 정리 삭제 가능');

    // ------------------------------------------------------------------------
    // 등록된 경로 재업로드·이동 차단 (서명 전/서명 뒤, 임대인/service_role/주인)
    // 및 제3자 상태 비노출(동일 42501 오류 코드·메시지) 검증
    // ------------------------------------------------------------------------
    async function forceDeleteStoragePhoto(path) {
      await db.exec('alter table storage.objects disable trigger trg_storage_objects_protect_photos');
      try {
        await asOwner(db, (tx) =>
          tx.query(`delete from storage.objects where bucket_id = 'photos' and name = $1`, [path]));
      } finally {
        await db.exec('alter table storage.objects enable trigger trg_storage_objects_protect_photos');
      }
    }

    async function assertRegisteredPathCannotBeReused(targetCtx, targetPath, unregSources, labelPrefix) {
      await forceDeleteStoragePhoto(targetPath);

      // 임대인 / service_role / 주인 INSERT 모두 photo_locked
      await expectError(
        () => uploadPhoto(db, targetCtx.landlordId, targetPath),
        { code: 'P0001', message: 'photo_locked' },
      );
      for (const [roleName, runner] of [
        ['service_role', asService],
        ['owner', asOwner],
        ['service_role(uid=outsider)', (d, fn) => asServiceWithUid(d, outsiderId, fn)],
        ['owner(uid=outsider)', (d, fn) => asOwnerWithUid(d, outsiderId, fn)],
      ]) {
        await expectError(
          () => runner(db, (tx) =>
            tx.query(
              `insert into storage.objects (bucket_id, name, owner, owner_id, version, metadata)
               values ('photos', $1, $2::uuid, $2::text, 'v2', '{"mimetype":"image/jpeg"}'::jsonb)`,
              [targetPath, targetCtx.landlordId],
            )),
          { code: 'P0001', message: 'photo_locked' },
        );
        if (roleName !== 'service_role' && roleName !== 'owner') {
          continue;
        }
        for (const [srcLabel, srcBucket, srcName] of unregSources) {
          const beforeObj = (await db.query(
            `select to_jsonb(o) as r from storage.objects o where bucket_id = $1 and name = $2`,
            [srcBucket, srcName],
          )).rows[0].r;
          await expectError(
            () => runner(db, (tx) =>
              tx.query(
                `update storage.objects set bucket_id = 'photos', name = $3 where bucket_id = $1 and name = $2`,
                [srcBucket, srcName, targetPath],
              )),
            { code: 'P0001', message: 'photo_locked' },
          );
          const afterObj = (await db.query(
            `select to_jsonb(o) as r from storage.objects o where bucket_id = $1 and name = $2`,
            [srcBucket, srcName],
          )).rows[0].r;
          assertEqual(afterObj, beforeObj, `${labelPrefix} ${roleName} rename(${srcLabel}): 거부 전후 객체 보존 실패`);
        }
      }
      const reusedCnt = Number((await db.query(
        `select count(*) as c from storage.objects where bucket_id = 'photos' and name = $1`,
        [targetPath],
      )).rows[0].c);
      assertEqual(reusedCnt, 0, `${labelPrefix}: 등록된 경로가 다시 채워지면 안 됨`);
    }

    const otherCtxJ = await setupJoinedContract(db, { signed: false });
    const unsignedReuseCtx = await setupJoinedContract(db, { signed: false });
    const unregSameUnsigned = makePhotoPath(unsignedReuseCtx.tenantId, 'jpg');
    const unregOtherBucketUnsigned = makePhotoPath(unsignedReuseCtx.tenantId, 'jpg');
    const unregDiffTenantUnsigned = makePhotoPath(otherCtxJ.tenantId, 'jpg');
    await uploadPhoto(db, unsignedReuseCtx.landlordId, unregSameUnsigned);
    await asOwner(db, (tx) =>
      tx.query(
        `insert into storage.objects (bucket_id, name, owner, owner_id, version, metadata)
         values ('other', $1, $2::uuid, $2::text, 'v1', '{"mimetype":"image/jpeg"}'::jsonb)`,
        [unregOtherBucketUnsigned, unsignedReuseCtx.landlordId],
      ));
    await uploadPhoto(db, otherCtxJ.landlordId, unregDiffTenantUnsigned);

    await assertRegisteredPathCannotBeReused(
      unsignedReuseCtx,
      unsignedReuseCtx.photo.storage_path,
      [
        ['same-tenant-unreg', 'photos', unregSameUnsigned],
        ['other-bucket', 'other', unregOtherBucketUnsigned],
        ['diff-tenant-unreg', 'photos', unregDiffTenantUnsigned],
      ],
      'unsigned registered',
    );

    // 서명 뒤 계약: 등록된 경로 재업로드/이동 차단 + 새 경로 업로드는 성공
    const signedReuseCtx = await setupJoinedContract(db, { signed: true });
    const unregSameSigned = makePhotoPath(signedReuseCtx.tenantId, 'jpg');
    const unregOtherBucketSigned = makePhotoPath(signedReuseCtx.tenantId, 'jpg');
    const unregDiffTenantSigned = makePhotoPath(otherCtxJ.tenantId, 'jpg');
    await uploadPhoto(db, signedReuseCtx.landlordId, unregSameSigned);
    await uploadPhoto(db, signedReuseCtx.tenantIdUser, makePhotoPath(signedReuseCtx.tenantId, 'jpg'));
    await asOwner(db, (tx) =>
      tx.query(
        `insert into storage.objects (bucket_id, name, owner, owner_id, version, metadata)
         values ('other', $1, $2::uuid, $2::text, 'v1', '{"mimetype":"image/jpeg"}'::jsonb)`,
        [unregOtherBucketSigned, signedReuseCtx.landlordId],
      ));
    await uploadPhoto(db, otherCtxJ.landlordId, unregDiffTenantSigned);

    await assertRegisteredPathCannotBeReused(
      signedReuseCtx,
      signedReuseCtx.photo.storage_path,
      [
        ['other-bucket', 'other', unregOtherBucketSigned],
        ['diff-tenant-unreg', 'photos', unregDiffTenantSigned],
      ],
      'signed registered',
    );

    // 제3자가 등록된 경로(원본 삭제/존재)·서명 뒤 새 경로·없는 계약 경로로 올릴 때 오류 코드와 메시지가 모두 같음
    const outsiderProbePaths = [
      ['deleted-registered-unsigned', unsignedReuseCtx.photo.storage_path],
      ['deleted-registered-signed', signedReuseCtx.photo.storage_path],
      ['existing-registered', otherCtxJ.photo.storage_path],
      ['new-path-signed', makePhotoPath(signedReuseCtx.tenantId, 'jpg')],
      ['missing-contract', makePhotoPath(randomUUID(), 'jpg')],
    ];
    const outsiderErrs = [];
    for (const [probeLabel, probePath] of outsiderProbePaths) {
      const err = await expectError(
        () => uploadPhoto(db, outsiderId, probePath),
        { code: '42501' },
      );
      outsiderErrs.push({ probeLabel, code: err.code, message: err.message });
    }
    for (const entry of outsiderErrs.slice(1)) {
      assertEqual(entry.code, outsiderErrs[0].code, `제3자 업로드(${entry.probeLabel}) 오류 코드 동일해야 함`);
      assertEqual(entry.message, outsiderErrs[0].message, `제3자 업로드(${entry.probeLabel}) 오류 메시지 동일해야 함`);
    }

    // anon: storage.objects INSERT 테이블 권한이 있는 상태에서 등록/새/없는 계약 경로 모두 동일한 RLS 42501
    const anonCanInsertStorage = (await db.query(
      `select has_table_privilege('anon', 'storage.objects', 'INSERT') as ok`,
    )).rows[0].ok;
    assertEqual(anonCanInsertStorage, true, 'anon에게 storage.objects INSERT 테이블 권한이 있어야 RLS까지 도달함');

    const anonProbePaths = [
      ['deleted-registered-unsigned', unsignedReuseCtx.photo.storage_path],
      ['deleted-registered-signed', signedReuseCtx.photo.storage_path],
      ['existing-registered', otherCtxJ.photo.storage_path],
      ['new-path-unsigned', makePhotoPath(unsignedReuseCtx.tenantId, 'jpg')],
      ['new-path-signed', makePhotoPath(signedReuseCtx.tenantId, 'jpg')],
      ['missing-contract', makePhotoPath(randomUUID(), 'jpg')],
    ];
    const anonErrs = [];
    for (const [probeLabel, probePath] of anonProbePaths) {
      const err = await expectError(
        () => asAnon(db, (tx) =>
          tx.query(
            `insert into storage.objects (bucket_id, name, version, metadata)
             values ('photos', $1, 'v1', '{"mimetype":"image/jpeg"}'::jsonb)`,
            [probePath],
          )),
        { code: '42501' },
      );
      anonErrs.push({ probeLabel, code: err.code, message: err.message });
    }
    assert(
      String(anonErrs[0].message ?? '').includes('row-level security'),
      `anon storage.objects INSERT 오류는 RLS 거부여야 함 (실제: ${anonErrs[0].message})`,
    );
    for (const entry of anonErrs.slice(1)) {
      assertEqual(entry.code, anonErrs[0].code, `anon 업로드(${entry.probeLabel}) 오류 코드 동일해야 함`);
      assertEqual(entry.message, anonErrs[0].message, `anon 업로드(${entry.probeLabel}) 오류 메시지 동일해야 함`);
    }

    // ------------------------------------------------------------------------
    // 이의, 핀, 채팅 첨부, 공유 이력, 정산 스냅샷에만 남은 경로도 photo_locked
    // (미서명 계약으로 검증하여 signed_at이 아닌 photo_is_registered만으로 잠기는지 확인)
    // ------------------------------------------------------------------------
    const refCtx = await setupJoinedContract(db, { signed: false });
    const refUnregPath = makePhotoPath(refCtx.tenantId, 'jpg');
    await uploadPhoto(db, refCtx.landlordId, refUnregPath);

    async function assertOnlyRefLocked(targetPath, label) {
      for (const [roleName, runner] of [['service_role', asService], ['owner', asOwner]]) {
        await expectError(
          () => runner(db, (tx) =>
            tx.query(`delete from storage.objects where bucket_id = 'photos' and name = $1`, [targetPath])),
          { code: 'P0001', message: 'photo_locked' },
        );
      }
      await assertRegisteredPathCannotBeReused(
        refCtx,
        targetPath,
        [['ref-unreg', 'photos', refUnregPath]],
        label,
      );
    }

    // 1) 이의(objections.photo_path)에만 있는 경로
    const objOnlyPath = makePhotoPath(refCtx.tenantId, 'jpg');
    await uploadPhoto(db, refCtx.tenantIdUser, objOnlyPath);
    await asUser(db, refCtx.tenantIdUser, (tx) =>
      tx.query(
        `insert into public.objections (tenant_id, item_id, room, photo_path, reason)
         values ($1, $2, '거실', $3, '이의 전용 사진')`,
        [refCtx.tenantId, refCtx.itemId, objOnlyPath],
      ));
    await assertOnlyRefLocked(objOnlyPath, 'objection-only');

    // 2) 핀(damage_pins.after_photo_path)에만 있는 경로 (정산 진행을 위해 no-charge로 판정)
    const pinOnlyPath = makePhotoPath(refCtx.tenantId, 'jpg');
    await uploadPhoto(db, refCtx.landlordId, pinOnlyPath);
    await asUser(db, refCtx.landlordId, (tx) =>
      tx.query(
        `insert into public.damage_pins (tenant_id, item_id, room, x, y, after_photo_path, verdict, cost)
         values ($1, $2, '거실', 10, 20, $3, 'no-charge', 0)`,
        [refCtx.tenantId, refCtx.itemId, pinOnlyPath],
      ));
    await assertOnlyRefLocked(pinOnlyPath, 'pin-only');

    // 3) 채팅 첨부(chat_messages.attachment_paths)에만 있는 경로
    const chatOnlyPath = makePhotoPath(refCtx.tenantId, 'jpg');
    await uploadPhoto(db, refCtx.landlordId, chatOnlyPath);
    await asUser(db, refCtx.landlordId, (tx) =>
      tx.query(
        `insert into public.chat_messages (tenant_id, body, attachment_paths)
         values ($1, '첨부 전용', $2::jsonb)`,
        [refCtx.tenantId, JSON.stringify([chatOnlyPath])],
      ));
    await assertOnlyRefLocked(chatOnlyPath, 'chat-only');

    // 4) 공유 이력(record_shares.items[].photos[].path)에만 남은 경로
    const shareOnlyPhoto = await createRecordPhoto(db, refCtx.landlordId, refCtx.tenantId, refCtx.itemId);
    await asUser(db, refCtx.landlordId, (tx) => tx.query(`select public.share_record($1)`, [refCtx.tenantId]));
    await asUser(db, refCtx.landlordId, (tx) =>
      tx.query(`delete from public.record_photos where id = $1`, [shareOnlyPhoto.id]));
    assertEqual(
      Number((await db.query(`select count(*) as c from public.record_photos where storage_path = $1`, [shareOnlyPhoto.storage_path])).rows[0].c),
      0,
      'shareOnlyPhoto는 record_photos에서 지워져야 함',
    );
    await assertOnlyRefLocked(shareOnlyPhoto.storage_path, 'share-only');

    // 5) 정산 스냅샷(settlements.snapshot.pins[].before_photo_path / after_photo_path)에만 남은 경로
    const settleBeforePhoto = await createRecordPhoto(db, refCtx.landlordId, refCtx.tenantId, refCtx.itemId);
    const settleAfterPath = makePhotoPath(refCtx.tenantId, 'jpg');
    await uploadPhoto(db, refCtx.landlordId, settleAfterPath);
    const settlePinId = (await asUser(db, refCtx.landlordId, (tx) =>
      tx.query(
        `insert into public.damage_pins (tenant_id, item_id, room, x, y, before_photo_id, after_photo_path, verdict, cost)
         values ($1, $2, '거실', 30, 40, $3, $4, 'damaged', 50000) returning id`,
        [refCtx.tenantId, refCtx.itemId, settleBeforePhoto.id, settleAfterPath],
      ))).rows[0].id;
    await asUser(db, refCtx.landlordId, (tx) => tx.query(`select public.send_settlement($1)`, [refCtx.tenantId]));
    await asUser(db, refCtx.landlordId, (tx) => tx.query(`delete from public.damage_pins where id = $1`, [settlePinId]));
    await asUser(db, refCtx.landlordId, (tx) => tx.query(`delete from public.record_photos where id = $1`, [settleBeforePhoto.id]));
    assertEqual(
      Number((await db.query(`select count(*) as c from public.record_photos where storage_path = $1`, [settleBeforePhoto.storage_path])).rows[0].c),
      0,
      'settleBeforePhoto는 record_photos에서 지워져야 함',
    );
    assertEqual(
      Number((await db.query(`select count(*) as c from public.damage_pins where after_photo_path = $1`, [settleAfterPath])).rows[0].c),
      0,
      'settleAfterPath는 damage_pins에서 지워져야 함',
    );
    await assertOnlyRefLocked(settleBeforePhoto.storage_path, 'settlement-before-only');
    await assertOnlyRefLocked(settleAfterPath, 'settlement-after-only');
  });

  // --------------------------------------------------------------------------
  // K. 카탈로그 보안 검사
  // --------------------------------------------------------------------------
  await runTest('[K] 카탈로그 보안 검사 (search_path, execute 회수, RLS, 트리거, 두 환경)', async () => {
    // private 스키마 usage는 anon/service_role에 주지 않음
    const privUsage = (await db.query(`
      select has_schema_privilege('anon', 'private', 'USAGE') as anon_u,
             has_schema_privilege('service_role', 'private', 'USAGE') as service_u
    `)).rows[0];
    assertEqual(privUsage.anon_u, false, 'private 스키마: anon USAGE 금지');
    assertEqual(privUsage.service_u, false, 'private 스키마: service_role USAGE 금지');

    // public 스키마 usage: authenticated, service_role 허용 (anon/PUBLIC USAGE는 Supabase 호환상 회수하지 않음)
    const pubUsage = (await db.query(`
      select has_schema_privilege('authenticated', 'public', 'USAGE') as auth_u,
             has_schema_privilege('service_role', 'public', 'USAGE') as service_u
    `)).rows[0];
    assertEqual(pubUsage.auth_u, true, 'public 스키마: authenticated USAGE 허용');
    assertEqual(pubUsage.service_u, true, 'public 스키마: service_role USAGE 허용');

    // public·private 스키마의 테이블, 열, 시퀀스, 함수에 anon과 PUBLIC 권한이 하나도 없음을 카탈로그로 확인
    const badTableAcls = (await db.query(`
      select n.nspname || '.' || c.relname as obj, a.grantee::text as grantee, a.privilege_type
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
      where n.nspname in ('public', 'private')
        and c.relkind in ('r', 'p', 'v', 'm', 'f')
        and a.grantee in (0::oid, 'anon'::regrole::oid)
    `)).rows;
    assertEqual(badTableAcls, [], 'public/private 테이블에 anon/PUBLIC ACL 권한이 없어야 함');

    const badTablePrivs = (await db.query(`
      select n.nspname || '.' || c.relname as obj
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('public', 'private')
        and c.relkind in ('r', 'p', 'v', 'm', 'f')
        and has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    `)).rows;
    assertEqual(badTablePrivs, [], 'public/private 테이블에 anon 권한이 없어야 함');

    const colCheck = (await db.query(`
      select count(*)::int as total
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('public', 'private')
        and c.relkind in ('r', 'p', 'v', 'm', 'f')
        and a.attnum > 0
        and not a.attisdropped
    `)).rows[0].total;
    assert(colCheck >= 1, '검사 대상 열 수가 1 이상이어야 함');

    const badColAcls = (await db.query(`
      select n.nspname || '.' || c.relname || '.' || a.attname as obj, ac.grantee::text as grantee, ac.privilege_type
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(a.attacl) ac
      where n.nspname in ('public', 'private')
        and c.relkind in ('r', 'p', 'v', 'm', 'f')
        and a.attnum > 0
        and not a.attisdropped
        and a.attacl is not null
        and ac.grantee in (0::oid, 'anon'::regrole::oid)
    `)).rows;
    assertEqual(badColAcls, [], 'public/private 열에 anon/PUBLIC ACL 권한이 없어야 함');

    const badColPrivs = (await db.query(`
      select n.nspname || '.' || c.relname || '.' || a.attname as obj
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('public', 'private')
        and c.relkind in ('r', 'p', 'v', 'm', 'f')
        and a.attnum > 0
        and not a.attisdropped
        and has_column_privilege('anon', c.oid, a.attnum, 'SELECT,INSERT,UPDATE,REFERENCES')
    `)).rows;
    assertEqual(badColPrivs, [], 'public/private 열에 anon 권한이 없어야 함');

    const badSeqAcls = (await db.query(`
      select n.nspname || '.' || c.relname as obj, a.grantee::text as grantee, a.privilege_type
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(coalesce(c.relacl, acldefault('S', c.relowner))) a
      where n.nspname in ('public', 'private')
        and c.relkind = 'S'
        and a.grantee in (0::oid, 'anon'::regrole::oid)
    `)).rows;
    assertEqual(badSeqAcls, [], 'public/private 시퀀스에 anon/PUBLIC ACL 권한이 없어야 함');

    const badSeqPrivs = (await db.query(`
      select n.nspname || '.' || c.relname as obj
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('public', 'private')
        and c.relkind = 'S'
        and case when c.relkind = 'S' then has_sequence_privilege('anon', c.oid, 'USAGE,SELECT,UPDATE') else false end
    `)).rows;
    assertEqual(badSeqPrivs, [], 'public/private 시퀀스에 anon 권한이 없어야 함');

    const totalFuncs = (await db.query(`
      select count(*)::int as total
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
    `)).rows[0].total;
    assert(totalFuncs >= 25, `검사 대상 함수 수가 너무 적음: ${totalFuncs}`);

    const badFuncAcls = (await db.query(`
      select n.nspname || '.' || p.proname as obj, a.grantee::text as grantee, a.privilege_type
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where n.nspname in ('public', 'private')
        and a.grantee in (0::oid, 'anon'::regrole::oid)
    `)).rows;
    assertEqual(badFuncAcls, [], 'public/private 모든 함수에 anon/PUBLIC ACL 권한이 없어야 함');

    const badFuncPrivs = (await db.query(`
      select n.nspname || '.' || p.proname as obj
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and has_function_privilege('anon', p.oid, 'EXECUTE')
    `)).rows;
    assertEqual(badFuncPrivs, [], 'public/private 모든 함수에 anon EXECUTE 권한이 없어야 함');

    // 모든 security definer 함수 (public, private)
    const defFuncs = (await db.query(`
      select n.nspname, p.proname, p.proconfig,
             pg_get_function_identity_arguments(p.oid) as args,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
             has_function_privilege('service_role', p.oid, 'EXECUTE') as service_exec,
             (
               select exists (
                 select 1
                 from unnest(coalesce(p.proacl, array[]::aclitem[])) a
                 where a::text like '=X%'
               )
             ) as public_exec,
             p.proacl is null as acl_is_null
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and p.prosecdef = true
      order by n.nspname, p.proname
    `)).rows;
    assert(defFuncs.length >= 16, `security definer 함수 수가 너무 적음: ${defFuncs.length}`);
    const requiredTrigFuncs = [
      'private.trg_tenants_before_insert',
      'private.trg_record_shares_before_write',
      'private.trg_settlements_before_write',
      'private.trg_storage_objects_protect_photos',
    ];
    const requiredDefFuncs = [
      ...requiredTrigFuncs,
      'private.photo_is_registered',
    ];
    const defFuncNames = defFuncs.map((f) => `${f.nspname}.${f.proname}`);
    for (const req of requiredDefFuncs) {
      assert(defFuncNames.includes(req), `security definer 검사 대상 누락: ${req}`);
    }
    for (const f of defFuncs) {
      const cfg = f.proconfig ?? [];
      assert(cfg.includes('search_path=""') || cfg.includes('search_path='), `${f.nspname}.${f.proname}: search_path='' 고정 누락 (${JSON.stringify(cfg)})`);
      assertEqual(f.anon_exec, false, `${f.nspname}.${f.proname}: anon EXECUTE 금지`);
      assertEqual(f.service_exec, false, `${f.nspname}.${f.proname}: service_role EXECUTE 금지`);
      assertEqual(f.public_exec, false, `${f.nspname}.${f.proname}: PUBLIC EXECUTE 금지`);
      assertEqual(f.acl_is_null, false, `${f.nspname}.${f.proname}: 기본 ACL(null) 남음`);
    }

    // 모든 트리거 함수: PUBLIC/anon/authenticated/service_role EXECUTE 금지
    const trigFuncs = (await db.query(`
      select n.nspname, p.proname,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
             has_function_privilege('service_role', p.oid, 'EXECUTE') as service_exec
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      join pg_type t on t.oid = p.prorettype
      where n.nspname in ('public', 'private')
        and t.typname = 'trigger'
    `)).rows;
    assert(trigFuncs.length >= 12, `트리거 함수 수 확인: ${trigFuncs.length}`);
    const trigFuncNames = trigFuncs.map((f) => `${f.nspname}.${f.proname}`);
    for (const req of requiredTrigFuncs) {
      assert(trigFuncNames.includes(req), `트리거 함수 execute 회수 검사 대상 누락: ${req}`);
    }
    for (const f of trigFuncs) {
      assertEqual(f.anon_exec, false, `${f.nspname}.${f.proname}: 트리거 anon EXECUTE 금지`);
      assertEqual(f.auth_exec, false, `${f.nspname}.${f.proname}: 트리거 authenticated EXECUTE 금지`);
      assertEqual(f.service_exec, false, `${f.nspname}.${f.proname}: 트리거 service_role EXECUTE 금지`);
    }

    // 8개 증거 테이블과 storage.objects 각각에 활성화된 BEFORE TRUNCATE 문장 트리거가 있는지 tgtype 비트로 확인
    // tgtype: 1=ROW(0이면 STATEMENT), 2=BEFORE, 32=TRUNCATE, 64=INSTEAD OF
    const truncTrigRows = (await db.query(`
      select n.nspname || '.' || c.relname as tbl, count(*)::int as cnt
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where not t.tgisinternal
        and t.tgenabled in ('O', 'A')
        and (t.tgtype & 1) = 0
        and (t.tgtype & 2) <> 0
        and (t.tgtype & 32) <> 0
        and (t.tgtype & 64) = 0
      group by n.nspname, c.relname
    `)).rows;
    const truncTrigMap = new Map(truncTrigRows.map((r) => [r.tbl, r.cnt]));
    const requiredTruncTables = [
      'public.tenants',
      'public.record_items',
      'public.record_photos',
      'public.damage_pins',
      'public.objections',
      'public.record_shares',
      'public.settlements',
      'public.chat_messages',
      'storage.objects',
    ];
    for (const tbl of requiredTruncTables) {
      assert((truncTrigMap.get(tbl) ?? 0) >= 1, `${tbl}: 활성화된 BEFORE TRUNCATE 문장 트리거 누락`);
    }

    // 모든 public 테이블: RLS 켜짐, anon 권한 전무, authenticated TRUNCATE 금지, service_role 쓰기/TRUNCATE 금지
    const pubTables = (await db.query(`
      select c.relname, c.relrowsecurity,
             has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon_any,
             has_table_privilege('authenticated', c.oid, 'TRUNCATE') as auth_trunc,
             has_table_privilege('service_role', c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as service_write
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname
    `)).rows;
    for (const t of pubTables) {
      assertEqual(t.relrowsecurity, true, `public.${t.relname}: RLS가 켜져 있어야 함`);
      assertEqual(t.anon_any, false, `public.${t.relname}: anon 권한이 없어야 함`);
      assertEqual(t.auth_trunc, false, `public.${t.relname}: authenticated TRUNCATE 금지`);
      assertEqual(t.service_write, false, `public.${t.relname}: service_role 쓰기/TRUNCATE 금지`);
    }

    // 두 가지 환경 각각에 새 PGlite를 만들어 마이그레이션 적용 후 anon 14테이블/9RPC 42501, 당사자/service_role 조회 성공 확인
    for (const [envName, revokePublicUsage] of [
      ['(가) public 기본 USAGE 있음', false],
      ['(나) public USAGE 회수됨', true],
    ]) {
      const envDb = await createTestDb({ revokePublicUsage });
      try {
        const envCtx = await setupJoinedContract(envDb, { signed: false });
        const envTables = (await envDb.query(
          `select tablename from pg_tables where schemaname = 'public' order by tablename`,
        )).rows.map((r) => r.tablename);
        assertEqual(envTables.length, 14, `${envName}: public 테이블은 14개여야 함`);

        for (const table of envTables) {
          await expectError(
            () => asAnon(envDb, (tx) => tx.query(`select * from public."${table}"`)),
            { code: '42501' },
          );
        }

        const envRpcCalls = [
          [`select public.request_confirm($1)`, [envCtx.tenantId]],
          [`select public.redeem_invite($1, $2)`, [envCtx.invite.token, envCtx.invite.code]],
          [`select public.share_record($1)`, [envCtx.tenantId]],
          [`select public.sign_record($1, 0)`, [envCtx.tenantId]],
          [`select public.reply_objection($1, 'hi')`, [randomUUID()]],
          [`select public.send_settlement($1)`, [envCtx.tenantId]],
          [`select public.confirm_settlement($1)`, [randomUUID()]],
          [`select public.remove_tenant($1)`, [envCtx.tenantId]],
          [`select public.remove_building($1)`, [envCtx.buildingId]],
        ];
        for (const [sql, params] of envRpcCalls) {
          await expectError(() => asAnon(envDb, (tx) => tx.query(sql, params)), { code: '42501' });
        }

        const landlordRows = (await asUser(envDb, envCtx.landlordId, (tx) =>
          tx.query(`select id from public.tenants where id = $1`, [envCtx.tenantId]))).rows;
        assertEqual(landlordRows.length, 1, `${envName}: 임대인 조회 성공해야 함`);
        const tenantRows = (await asUser(envDb, envCtx.tenantIdUser, (tx) =>
          tx.query(`select id from public.tenants where id = $1`, [envCtx.tenantId]))).rows;
        assertEqual(tenantRows.length, 1, `${envName}: 임차인 조회 성공해야 함`);
        const serviceRows = (await asService(envDb, (tx) =>
          tx.query(`select id from public.tenants where id = $1`, [envCtx.tenantId]))).rows;
        assertEqual(serviceRows.length, 1, `${envName}: service_role 조회 성공해야 함`);
      } finally {
        await envDb.close();
      }
    }
  });

  // --------------------------------------------------------------------------
  // L. 건물/계약 지우기 규칙
  // --------------------------------------------------------------------------
  await runTest('[L] 건물/계약 지우기 규칙', async () => {
    const landlordId = await createUser(db, '임대인L');
    const tenantUser1 = await createUser(db, '임차인L1');
    const tenantUser2 = await createUser(db, '임차인L2');
    const b1 = await createBuilding(db, landlordId, '건물1');
    const b2 = await createBuilding(db, landlordId, '건물2');

    // 직접 DELETE 거부
    const tDirect = await createTenant(db, landlordId, b1, { unit: '101호' });
    await expectError(
      () => asUser(db, landlordId, (tx) => tx.query(`delete from public.tenants where id = $1`, [tDirect])),
      { code: '42501' },
    );
    await expectError(
      () => asUser(db, landlordId, (tx) => tx.query(`delete from public.buildings where id = $1`, [b1])),
      { code: '42501' },
    );

    // 1) 미서명·미연결 계약 → 실제 삭제 ('deleted')
    const rDel = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.remove_tenant($1) as r`, [tDirect]))).rows[0].r;
    assertEqual(rDel, 'deleted', '미서명·미연결은 deleted');
    assertEqual(Number((await db.query(`select count(*) as c from public.tenants where id = $1`, [tDirect])).rows[0].c), 0, '실제 삭제됨');

    // 2) 미서명·연결 계약 → 숨김 ('hidden')
    const tJoined = await createTenant(db, landlordId, b1, { unit: '102호' });
    const itemJ = await createItem(db, landlordId, tJoined);
    await createRecordPhoto(db, landlordId, tJoined, itemJ);
    const invJ = (await asUser(db, landlordId, (tx) => tx.query(`select public.request_confirm($1) as d`, [tJoined]))).rows[0].d;
    await asUser(db, tenantUser1, (tx) => tx.query(`select public.redeem_invite($1, $2)`, [invJ.token, invJ.code]));
    const rHid = (await asUser(db, landlordId, (tx) =>
      tx.query(`select public.remove_tenant($1) as r`, [tJoined]))).rows[0].r;
    assertEqual(rHid, 'hidden', '연결된 계약은 hidden');
    const hidRow = (await db.query(`select landlord_hidden_at from public.tenants where id = $1`, [tJoined])).rows[0];
    assert(hidRow.landlord_hidden_at !== null, 'landlord_hidden_at 기록');

    // 3) 건물 삭제: 딸린 미서명·미연결 계약은 삭제, 서명 계약은 hidden + building_id null
    const tDraft = await createTenant(db, landlordId, b2, { unit: '201호' });
    const tSigned = await createTenant(db, landlordId, b2, { unit: '202호' });
    const itemS = await createItem(db, landlordId, tSigned);
    await createRecordPhoto(db, landlordId, tSigned, itemS);
    const invS = (await asUser(db, landlordId, (tx) => tx.query(`select public.request_confirm($1) as d`, [tSigned]))).rows[0].d;
    await asUser(db, tenantUser2, (tx) => tx.query(`select public.redeem_invite($1, $2)`, [invS.token, invS.code]));
    const revS = (await db.query(`select record_revision from public.tenants where id = $1`, [tSigned])).rows[0].record_revision;
    await asUser(db, tenantUser2, (tx) => tx.query(`select public.sign_record($1, $2)`, [tSigned, revS]));

    await asUser(db, landlordId, (tx) => tx.query(`select public.remove_building($1)`, [b2]));
    assertEqual(Number((await db.query(`select count(*) as c from public.buildings where id = $1`, [b2])).rows[0].c), 0, '건물 삭제됨');
    assertEqual(Number((await db.query(`select count(*) as c from public.tenants where id = $1`, [tDraft])).rows[0].c), 0, '미서명·미연결 계약 삭제됨');
    const sAfter = (await db.query(`select building_id, landlord_hidden_at from public.tenants where id = $1`, [tSigned])).rows[0];
    assertEqual(sAfter.building_id, null, '서명 계약의 building_id는 null');
    assert(sAfter.landlord_hidden_at !== null, '서명 계약의 landlord_hidden_at 기록됨');
  });

  // --------------------------------------------------------------------------
  // M. 당사자끼리 서로의 자료를 못 고침
  // --------------------------------------------------------------------------
  await runTest('[M] 당사자끼리 서로의 자료를 못 고침', async () => {
    const ctx = await setupJoinedContract(db, { signed: false });
    const pinAfterPath = makePhotoPath(ctx.tenantId, 'jpg');
    await uploadPhoto(db, ctx.landlordId, pinAfterPath);
    const pinId = (await asUser(db, ctx.landlordId, (tx) =>
      tx.query(
        `insert into public.damage_pins (tenant_id, item_id, room, x, y, before_photo_id, after_photo_path, memo, reason, verdict, cost)
         values ($1, $2, '거실', 10, 20, $3, $4, '흠집', '파손', 'damaged', 50000) returning id`,
        [ctx.tenantId, ctx.itemId, ctx.photo.id, pinAfterPath],
      ))).rows[0].id;

    const objId = (await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(
        `insert into public.objections (tenant_id, item_id, before_photo_id, room, reason)
         values ($1, $2, $3, '거실', '기존 흠집') returning id`,
        [ctx.tenantId, ctx.itemId, ctx.photo.id],
      ))).rows[0].id;

    await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`insert into public.chat_reads (tenant_id, last_read_at) values ($1, now())`, [ctx.tenantId]));
    await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`insert into public.chat_reads (tenant_id, last_read_at) values ($1, now())`, [ctx.tenantId]));

    await asUser(db, ctx.landlordId, (tx) =>
      tx.query(`insert into public.chat_blocks (tenant_id) values ($1)`, [ctx.tenantId]));
    await asUser(db, ctx.tenantIdUser, (tx) =>
      tx.query(`insert into public.chat_blocks (tenant_id) values ($1)`, [ctx.tenantId]));

    const tenantUploadedPath = makePhotoPath(ctx.tenantId, 'jpg');
    await uploadPhoto(db, ctx.tenantIdUser, tenantUploadedPath);

    async function snapshotPartyState() {
      const res = await db.query(
        `select jsonb_build_object(
           'tenants', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.tenants t where t.id = $1), '[]'::jsonb),
           'record_items', coalesce((select jsonb_agg(to_jsonb(ri) order by ri.id) from public.record_items ri where ri.tenant_id = $1), '[]'::jsonb),
           'record_photos', coalesce((select jsonb_agg(to_jsonb(rp) order by rp.id) from public.record_photos rp where rp.tenant_id = $1), '[]'::jsonb),
           'damage_pins', coalesce((select jsonb_agg(to_jsonb(dp) order by dp.id) from public.damage_pins dp where dp.tenant_id = $1), '[]'::jsonb),
           'objections', coalesce((select jsonb_agg(to_jsonb(o) order by o.id) from public.objections o where o.tenant_id = $1), '[]'::jsonb),
           'chat_reads', coalesce((select jsonb_agg(to_jsonb(cr) order by cr.tenant_id, cr.user_id) from public.chat_reads cr where cr.tenant_id = $1), '[]'::jsonb),
           'chat_blocks', coalesce((select jsonb_agg(to_jsonb(cb) order by cb.tenant_id, cb.blocker_id) from public.chat_blocks cb where cb.tenant_id = $1), '[]'::jsonb),
           'profiles', coalesce((select jsonb_agg(to_jsonb(p) order by p.id) from public.profiles p where p.id in ($2, $3)), '[]'::jsonb)
         ) as snap`,
        [ctx.tenantId, ctx.landlordId, ctx.tenantIdUser],
      );
      return res.rows[0].snap;
    }

    async function assertCrossPartyMutationBlocked({ label, ownerId, attackerId, sql, params, zeroRowsOnly = false }) {
      const beforeOwner = await snapshotPartyState();
      const ownerRes = await asUserRollback(db, ownerId, (tx) => tx.query(sql, params));
      assertEqual(ownerRes.affectedRows, 1, `${label}: 주인 당사자는 같은 문장으로 1행이 바뀌어야 함`);
      const afterOwner = await snapshotPartyState();
      assertEqual(afterOwner, beforeOwner, `${label}: 주인 확인 롤백 후 전체 행이 같아야 함`);

      const before = await snapshotPartyState();
      let caught = null;
      let attackRes = null;
      try {
        attackRes = await asUser(db, attackerId, (tx) => tx.query(sql, params));
      } catch (err) {
        caught = err;
      }
      if (zeroRowsOnly) {
        assert(caught === null, `${label}: 예외 없이 0행이어야 함 (실제 code=${caught?.code}, msg=${caught?.message})`);
        assertEqual(attackRes.affectedRows, 0, `${label}: 0행이어야 함`);
      } else if (caught) {
        assertEqual(caught.code, '42501', `${label}: 오류 코드는 42501이어야 함 (msg=${caught.message})`);
      } else {
        assertEqual(attackRes.affectedRows, 0, `${label}: 0행이어야 함`);
      }
      const after = await snapshotPartyState();
      assertEqual(after, before, `${label}: 시도 전후 전체 행이 그대로여야 함`);
    }

    const mutationCases = [
      {
        label: '임차인 record_items update',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `update public.record_items set name = '변조항목' where id = $1`,
        params: [ctx.itemId],
      },
      {
        label: '임차인 record_items delete',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `delete from public.record_items where id = $1`,
        params: [ctx.itemId],
      },
      {
        label: '임차인 record_photos update',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `update public.record_photos set room = '주방' where id = $1`,
        params: [ctx.photo.id],
      },
      {
        label: '임차인 record_photos delete',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `delete from public.record_photos where id = $1`,
        params: [ctx.photo.id],
      },
      {
        label: '임차인 damage_pins update',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `update public.damage_pins set cost = 12345 where id = $1`,
        params: [pinId],
      },
      {
        label: '임차인 damage_pins delete',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `delete from public.damage_pins where id = $1`,
        params: [pinId],
      },
      {
        label: '임차인 tenants update',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `update public.tenants set deposit = 1 where id = $1`,
        params: [ctx.tenantId],
      },
      {
        label: '임대인 objections update(reason)',
        ownerId: ctx.tenantIdUser,
        attackerId: ctx.landlordId,
        sql: `update public.objections set reason = '임대인변조' where id = $1`,
        params: [objId],
      },
      {
        label: '임대인 objections delete',
        ownerId: ctx.tenantIdUser,
        attackerId: ctx.landlordId,
        sql: `delete from public.objections where id = $1`,
        params: [objId],
      },
      {
        label: '임대인→임차인 chat_reads update',
        ownerId: ctx.tenantIdUser,
        attackerId: ctx.landlordId,
        sql: `update public.chat_reads set last_read_at = '2000-01-01'::timestamptz where tenant_id = $1 and user_id = $2`,
        params: [ctx.tenantId, ctx.tenantIdUser],
        zeroRowsOnly: true,
      },
      {
        label: '임차인→임대인 chat_reads update',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `update public.chat_reads set last_read_at = '2000-01-01'::timestamptz where tenant_id = $1 and user_id = $2`,
        params: [ctx.tenantId, ctx.landlordId],
        zeroRowsOnly: true,
      },
      {
        label: '임대인→임차인 chat_blocks delete',
        ownerId: ctx.tenantIdUser,
        attackerId: ctx.landlordId,
        sql: `delete from public.chat_blocks where tenant_id = $1 and blocker_id = $2`,
        params: [ctx.tenantId, ctx.tenantIdUser],
        zeroRowsOnly: true,
      },
      {
        label: '임차인→임대인 chat_blocks delete',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `delete from public.chat_blocks where tenant_id = $1 and blocker_id = $2`,
        params: [ctx.tenantId, ctx.landlordId],
        zeroRowsOnly: true,
      },
      {
        label: '임대인→임차인 profiles update',
        ownerId: ctx.tenantIdUser,
        attackerId: ctx.landlordId,
        sql: `update public.profiles set name = '변경이름' where id = $1`,
        params: [ctx.tenantIdUser],
        zeroRowsOnly: true,
      },
      {
        label: '임차인→임대인 profiles update',
        ownerId: ctx.landlordId,
        attackerId: ctx.tenantIdUser,
        sql: `update public.profiles set name = '변경이름' where id = $1`,
        params: [ctx.landlordId],
        zeroRowsOnly: true,
      },
    ];
    for (const c of mutationCases) {
      await assertCrossPartyMutationBlocked(c);
    }

    // 상대 전용 테이블 INSERT 거부 (42501 + 전체 행 불변)
    const insertCases = [
      [
        '임대인 objections insert',
        ctx.landlordId,
        `insert into public.objections (tenant_id, item_id, room, reason) values ($1, $2, '거실', '임대인의 이의')`,
        [ctx.tenantId, ctx.itemId],
      ],
      [
        '임차인 record_items insert',
        ctx.tenantIdUser,
        `insert into public.record_items (tenant_id, room, name) values ($1, '거실', '임차인 항목')`,
        [ctx.tenantId],
      ],
      [
        '임차인 record_photos insert',
        ctx.tenantIdUser,
        `insert into public.record_photos (item_id, tenant_id, storage_path) values ($1, $2, $3)`,
        [ctx.itemId, ctx.tenantId, tenantUploadedPath],
      ],
      [
        '임차인 damage_pins insert',
        ctx.tenantIdUser,
        `insert into public.damage_pins (tenant_id, item_id, room, x, y, after_photo_path) values ($1, $2, '거실', 1, 2, $3)`,
        [ctx.tenantId, ctx.itemId, tenantUploadedPath],
      ],
    ];
    for (const [label, attackerId, sql, params] of insertCases) {
      const before = await snapshotPartyState();
      await expectError(
        () => asUser(db, attackerId, (tx) => tx.query(sql, params)),
        { code: '42501' },
      );
      const after = await snapshotPartyState();
      assertEqual(after, before, `${label}: 거부 전후 전체 행이 그대로여야 함`);
    }
  });

  await db.close();

  const failed = RESULTS.filter((r) => !r.ok);
  console.log(`\n결과: ${RESULTS.length - failed.length}/${RESULTS.length} 통과`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
