/**
 * Real PostgreSQL 17 Local Integration, Security & Concurrency Test Runner.
 *
 * Uses `embedded-postgres` (real native postgres.exe, NO Docker/WSL/Admin required)
 * to apply ALL migrations in supabase/migrations/ with Supabase compatibility shims,
 * then executes:
 *   1. Function privilege audit (PUBLIC / anon / authenticated)
 *   2. RLS enabled audit on every public table
 *   3. Trigger & deny-all policy verification (messages, minigame_challenges)
 *   4. Multi-connection CONCURRENT race tests (real TCP sessions via `pg`):
 *      - Case A: Empty decoration slot race (advisory lock + swap refund)
 *      - Case B: Duplicate idempotency key race (charge once, identical response)
 *      - Case C: Fishing spoof / too-early / parallel reel race
 *      - Case D: Minigame daily limit race (max 3 rewarded plays/day, v0.7.3)
 *      - Case E: pending_confirm isolation (tables + mutation RPCs + bootstrap)
 *      - Case F: Cross-couple RLS isolation
 *      - Case G: messages guard trigger (id/body/stamp/sender_id/couple_id/created_at)
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;
const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const PORT = Number(process.env.LOCAL_PG_PORT || 55439);
const DB_NAME = 'together_garden_test';
const DB_USER = 'postgres';
const DB_PASS = 'tg_local_test_only';

// Fixed deterministic UUIDs for test fixtures
const IDS = {
  ownerA: '11111111-1111-4111-8111-111111111111',
  partnerA: '22222222-2222-4222-8222-222222222222',
  ownerB: '33333333-3333-4333-8333-333333333333',
  pendingA: '44444444-4444-4444-8444-444444444444',
};

const results = [];
let failures = 0;

function pass(name, detail = '') {
  results.push({ ok: true, name, detail });
  console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, detail) {
  failures++;
  results.push({ ok: false, name, detail });
  console.error(`  FAIL  ${name} — ${detail}`);
}

function assert(cond, name, detail = '') {
  if (cond) pass(name, detail);
  else fail(name, detail || 'assertion failed');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function makeClient(database = DB_NAME) {
  return new Client({
    host: '127.0.0.1',
    port: PORT,
    user: DB_USER,
    password: DB_PASS,
    database,
  });
}

async function asUser(client, uid, fn, role = 'authenticated') {
  await client.query('BEGIN');
  try {
    await client.query(`SET LOCAL ROLE ${role}`);
    await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    await client.query(`SELECT set_config('request.jwt.claim.role', $1, true)`, [role]);
    await client.query(
      `SELECT set_config('request.jwt.claims', $1, true)`,
      [JSON.stringify({ sub: uid ?? null, role })]
    );
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
}

async function expectError(name, fn, pattern) {
  try {
    const val = await fn();
    fail(name, `expected error matching ${pattern}, got success: ${JSON.stringify(val)}`);
  } catch (err) {
    const msg = `${err.code || ''} ${err.message || err}`;
    if (!pattern || pattern.test(msg)) {
      pass(name, `${err.code || 'ERR'}: ${err.message.split('\n')[0].slice(0, 90)}`);
    } else {
      fail(name, `expected ${pattern}, got: ${msg}`);
    }
  }
}

const SUPABASE_SHIM_SQL = `
  create schema if not exists extensions;
  create schema if not exists auth;
  create schema if not exists storage;

  -- Supabase Cloud places pgcrypto inside schema "extensions"
  create extension if not exists pgcrypto with schema extensions;

  do $$
  begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
      create role service_role nologin noinherit bypassrls;
    end if;
  end $$;

  create table if not exists auth.users (
    id uuid primary key,
    email text unique,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default timezone('utc', now())
  );

  create or replace function auth.uid()
  returns uuid
  language sql
  stable
  as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')
    )::uuid
  $$;

  create or replace function auth.role()
  returns text
  language sql
  stable
  as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.role', true), ''),
      nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '')
    )
  $$;

  create table if not exists storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );

  create table if not exists storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets(id),
    name text not null,
    owner uuid,
    created_at timestamptz not null default timezone('utc', now())
  );
  alter table storage.objects enable row level security;

  create or replace function storage.foldername(name text)
  returns text[]
  language sql
  immutable
  as $$
    select case
      when name is null or position('/' in name) = 0 then array[]::text[]
      else string_to_array(regexp_replace(name, '/[^/]*$', ''), '/')
    end
  $$;

  do $$
  begin
    if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
      create publication supabase_realtime;
    end if;
  end $$;

  grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant select on storage.buckets to authenticated;
`;

async function run() {
  const runRoot = path.join(os.tmpdir(), `tg-pgtest-${process.pid}-${Date.now()}`);
  const dataDir = path.join(runRoot, 'data');
  const logFile = path.join(runRoot, 'pg.log');
  fs.mkdirSync(runRoot, { recursive: true });

  const binDir = path.join(
    ROOT,
    'node_modules',
    '@embedded-postgres',
    process.platform === 'win32' ? 'windows-x64' : `${process.platform}-${process.arch}`,
    'native',
    'bin'
  );
  const initdbBin = path.join(binDir, process.platform === 'win32' ? 'initdb.exe' : 'initdb');
  const pgCtlBin = path.join(binDir, process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
  const runBin = (bin, args, label) => {
    // Use stdio: 'ignore' so detached child postgres.exe on Windows never holds
    // spawnSync pipes open indefinitely after `pg_ctl start` finishes.
    const res = spawnSync(bin, args, { stdio: 'ignore' });
    if (res.status !== 0) {
      const tail = fs.existsSync(logFile) ? `\n--- pg.log ---\n${fs.readFileSync(logFile, 'utf8').slice(-2000)}` : '';
      throw new Error(`${label} failed (exit ${res.status})${tail}`);
    }
  };

  console.log(`\nStarting real local PostgreSQL 17 on 127.0.0.1:${PORT} ...`);
  runBin(initdbBin, ['-D', dataDir, '-U', DB_USER, '--encoding=UTF8', '--locale=C', '-A', 'trust'], 'initdb');
  runBin(pgCtlBin, ['-D', dataDir, '-o', `-p ${PORT} -h 127.0.0.1`, '-l', logFile, '-w', 'start'], 'pg_ctl start');

  const stopPg = () => {
    spawnSync(pgCtlBin, ['-D', dataDir, '-m', 'fast', '-w', 'stop'], { encoding: 'utf8' });
    fs.rmSync(runRoot, { recursive: true, force: true });
  };

  const bootstrapClient = makeClient('postgres');
  await bootstrapClient.connect();
  try {
    await bootstrapClient.query(`create database ${DB_NAME} encoding 'UTF8'`);
  } finally {
    await bootstrapClient.end().catch(() => {});
  }

  const admin = makeClient();
  await admin.connect();

  try {
    // ------------------------------------------------------------------
    // 0. Apply Supabase compatibility shim & ALL migrations
    // ------------------------------------------------------------------
    console.log('\n[0] Applying Supabase compatibility shims & migrations');
    await admin.query(SUPABASE_SHIM_SQL);

    const migFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of migFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      try {
        await admin.query(sql);
        pass(`Migration ${file}`);
      } catch (err) {
        fail(`Migration ${file}`, `${err.code || 'ERR'}: ${err.message}`);
        throw new Error(`Migration failed at ${file}: ${err.message}`);
      }
    }

    // Match Supabase Cloud default table privileges so RLS policies are exercised for real
    await admin.query(`
      grant select, insert, update, delete on all tables in schema public to authenticated;
    `);

    // ------------------------------------------------------------------
    // 1. Privilege audit (mirrors scripts/staging/test_0010_remediation.sql §1)
    // ------------------------------------------------------------------
    console.log('\n[1] Function privilege audit (PUBLIC / anon / authenticated)');
    const privRes = await admin.query(`
      select p.oid::regprocedure as unexpected_grant,
             has_function_privilege('public', p.oid, 'execute') as pub_exec,
             has_function_privilege('anon', p.oid, 'execute') as anon_exec,
             has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and (
          has_function_privilege('public', p.oid, 'execute')
          or has_function_privilege('anon', p.oid, 'execute')
          or (
            has_function_privilege('authenticated', p.oid, 'execute')
            and (
              (p.proname like '\\_%' escape '\\' and p.proname <> '_safe_uuid')
              or p.proname like 'tg\\_%' escape '\\'
              or p.proname in ('record_fish_catch', 'submit_minigame_score', 'handle_new_user', 'enforce_max_two_couple_members')
            )
          )
        )
        and not exists (
          select 1 from pg_depend d
          where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
        )
      order by 1;
    `);
    assert(
      privRes.rows.length === 0,
      'Zero unexpected function grants',
      privRes.rows.length === 0
        ? '0 rows'
        : `${privRes.rows.length} rows: ${privRes.rows.map((r) => `${r.unexpected_grant}(pub=${r.pub_exec},anon=${r.anon_exec},auth=${r.auth_exec})`).join('; ')}`
    );

    // ------------------------------------------------------------------
    // 2. RLS enabled audit (§2)
    // ------------------------------------------------------------------
    console.log('\n[2] RLS enabled audit');
    const rlsRes = await admin.query(`
      select tablename
      from pg_tables
      where schemaname = 'public' and rowsecurity = false
      order by 1;
    `);
    assert(
      rlsRes.rows.length === 0,
      'All public tables have RLS enabled',
      rlsRes.rows.length === 0 ? '0 disabled' : rlsRes.rows.map((r) => r.tablename).join(', ')
    );

    // ------------------------------------------------------------------
    // 3. Messages guard trigger & minigame_challenges deny-all policy (§3–§4)
    // ------------------------------------------------------------------
    console.log('\n[3] Guard trigger & deny-all policy checks');
    const tgRes = await admin.query(`
      select tgname, tgenabled
      from pg_trigger
      where tgrelid = 'public.messages'::regclass
        and tgname = 'tr_messages_guard_partner_update';
    `);
    assert(tgRes.rows.length === 1 && tgRes.rows[0].tgenabled === 'O', 'tr_messages_guard_partner_update active');

    const mgPol = await admin.query(`
      select policyname, cmd, qual
      from pg_policies
      where schemaname = 'public' and tablename = 'minigame_challenges';
    `);
    assert(
      mgPol.rows.length >= 1 && mgPol.rows.every((r) => String(r.qual).toLowerCase() === 'false'),
      'minigame_challenges deny-all policy',
      JSON.stringify(mgPol.rows)
    );

    // ------------------------------------------------------------------
    // Seed 2 couples + 1 pending_confirm user for live behavioral tests
    // ------------------------------------------------------------------
    console.log('\n[4] Seeding test couples (A: owner+partner, B: isolated, P: pending_confirm)');
    for (const [key, uid] of Object.entries(IDS)) {
      await admin.query(
        `insert into auth.users (id, email, raw_user_meta_data)
         values ($1, $2, jsonb_build_object('display_name', $3::text))`,
        [uid, `${key}@test.local`, key]
      );
    }

    const createCoupleA = await asUser(admin, IDS.ownerA, async (c) => {
      const r = await c.query(`select public.create_couple_space('Couple A', '2025-01-01'::date) as res`);
      return r.rows[0].res;
    });
    const coupleA = createCoupleA.couple_id || createCoupleA.couple?.id;
    assert(!!coupleA, 'Create Couple A via RPC', `coupleA=${coupleA}`);

    // Join partnerA & confirm
    const inviteA = await asUser(admin, IDS.ownerA, async (c) => {
      const r = await c.query(`select public.generate_couple_invite($1) as res`, [coupleA]);
      return r.rows[0].res;
    });
    const inviteCodeA = inviteA.code || inviteA.invite_code;
    assert(!!inviteCodeA, 'Generate invite code for Couple A');

    await asUser(admin, IDS.partnerA, async (c) => {
      await c.query(`select public.join_couple_invite($1)`, [inviteCodeA]);
    });
    await asUser(admin, IDS.ownerA, async (c) => {
      await c.query(`select public.confirm_couple_member($1, true)`, [coupleA]);
    });

    // Couple B (isolated)
    const createCoupleB = await asUser(admin, IDS.ownerB, async (c) => {
      const r = await c.query(`select public.create_couple_space('Couple B', '2025-02-02'::date) as res`);
      return r.rows[0].res;
    });
    const coupleB = createCoupleB.couple_id || createCoupleB.couple?.id;
    assert(!!coupleB && coupleB !== coupleA, 'Create isolated Couple B');

    // Couple P (pending_confirm scenario: ownerB invites pendingA? No, max 2 members per couple.
    // Give Couple B a pending member `pendingA` so we can test pending_confirm isolation!)
    const inviteB = await asUser(admin, IDS.ownerB, async (c) => {
      const r = await c.query(`select public.generate_couple_invite($1) as res`, [coupleB]);
      return r.rows[0].res;
    });
    await asUser(admin, IDS.pendingA, async (c) => {
      await c.query(`select public.join_couple_invite($1)`, [inviteB.code || inviteB.invite_code]);
    });

    // Top up Couple A coins & pick 2 real decor items from items table
    await admin.query(`update public.couples set coins = 50000 where id = $1`, [coupleA]);
    const decorItemsRes = await admin.query(`
      select id, buy_price
      from public.items
      where category in ('decor', 'decoration', 'furniture')
      order by buy_price asc nulls last
      limit 3
    `);
    const itemRows = decorItemsRes.rows;
    const item1 = itemRows[0]?.id;
    const item2 = itemRows[1]?.id || item1;
    assert(!!item1, 'Found decor items in catalog', itemRows.map((r) => `${r.id}(${r.buy_price})`).join(', '));

    // ------------------------------------------------------------------
    // Case A: Empty decoration slot race (2 parallel TCP connections)
    // ------------------------------------------------------------------
    console.log('\n[5] Case A: Concurrent empty decoration slot race');
    await admin.query(
      `insert into public.inventories (couple_id, item_id, quantity) values ($1, $2, 2)
       on conflict (couple_id, item_id) do update set quantity = 2`,
      [coupleA, item1]
    );
    if (item2 !== item1) {
      await admin.query(
        `insert into public.inventories (couple_id, item_id, quantity) values ($1, $2, 2)
         on conflict (couple_id, item_id) do update set quantity = 2`,
        [coupleA, item2]
      );
    }
    const c1 = makeClient();
    const c2 = makeClient();
    await Promise.all([c1.connect(), c2.connect()]);
    try {
      const [r1, r2] = await Promise.all([
        asUser(c1, IDS.ownerA, async (c) =>
          (await c.query(`select public.place_yard_decor($1, $2, 3, $3) as res`, [coupleA, item1, 'race-slot-a1'])).rows[0].res
        ),
        asUser(c2, IDS.partnerA, async (c) =>
          (await c.query(`select public.place_yard_decor($1, $2, 3, $3) as res`, [coupleA, item2, 'race-slot-a2'])).rows[0].res
        ),
      ]);
      const placedRes = await admin.query(
        `select item_id from public.decorations where couple_id = $1 and room = 'garden' and slot_index = 3`,
        [coupleA]
      );
      const invCheck = await admin.query(
        `select item_id, quantity from public.inventories where couple_id = $1 and item_id = any($2::text[])`,
        [coupleA, [item1, item2]]
      );
      const invMap = Object.fromEntries(invCheck.rows.map((r) => [r.item_id, Number(r.quantity)]));
      const placedItem = placedRes.rows[0]?.item_id;
      const expectedTotal = item1 === item2 ? 2 : 4;
      const actualTotal =
        (invMap[item1] || 0) +
        (item2 !== item1 ? invMap[item2] || 0 : 0) +
        (placedItem ? 1 : 0);
      assert(
        r1 && r2 && placedRes.rows.length === 1 && actualTotal === expectedTotal,
        'Concurrent empty slot preserves total items (zero loss/double-spend)',
        `placed=${placedItem}, inv=${JSON.stringify(invMap)}, total=${actualTotal}/${expectedTotal}`
      );
    } finally {
      await Promise.all([c1.end(), c2.end()]);
    }

    // ------------------------------------------------------------------
    // Case B: Duplicate idempotency key race (buy_item)
    // ------------------------------------------------------------------
    console.log('\n[6] Case B: Duplicate idempotency key race (buy_item)');
    const buyItemRes = await admin.query(
      `select id, buy_price from public.items where buy_price > 0 order by buy_price asc limit 1`
    );
    const buyItem = buyItemRes.rows[0];
    if (buyItem) {
      const beforeCoins = Number(
        (await admin.query(`select coins from public.couples where id = $1`, [coupleA])).rows[0].coins
      );
      const beforeQty = Number(
        (
          await admin.query(
            `select coalesce(quantity, 0) as q from public.inventories where couple_id = $1 and item_id = $2`,
            [coupleA, buyItem.id]
          )
        ).rows[0]?.q || 0
      );
      const b1 = makeClient();
      const b2 = makeClient();
      await Promise.all([b1.connect(), b2.connect()]);
      try {
        const key = 'idem-race-buy-001';
        const [br1, br2] = await Promise.all([
          asUser(b1, IDS.ownerA, async (c) =>
            (await c.query(`select public.buy_item($1, $2, 1, $3) as res`, [coupleA, buyItem.id, key])).rows[0].res
          ),
          asUser(b2, IDS.ownerA, async (c) =>
            (await c.query(`select public.buy_item($1, $2, 1, $3) as res`, [coupleA, buyItem.id, key])).rows[0].res
          ),
        ]);
        const afterCoins = Number(
          (await admin.query(`select coins from public.couples where id = $1`, [coupleA])).rows[0].coins
        );
        const afterQty = Number(
          (
            await admin.query(
              `select coalesce(quantity, 0) as q from public.inventories where couple_id = $1 and item_id = $2`,
              [coupleA, buyItem.id]
            )
          ).rows[0]?.q || 0
        );
        assert(
          beforeCoins - afterCoins === Number(buyItem.buy_price) &&
            afterQty - beforeQty === 1 &&
            JSON.stringify(br1) === JSON.stringify(br2),
          'Duplicate idempotency key charges once & returns identical response',
          `item=${buyItem.id}, cost=${beforeCoins - afterCoins}/${buyItem.buy_price}, qtyDelta=${afterQty - beforeQty}`
        );
      } finally {
        await Promise.all([b1.end(), b2.end()]);
      }
    } else {
      fail('Find buyable item for Case B', 'no buyable item found');
    }

    // ------------------------------------------------------------------
    // Case C: Fishing spoof / too-early / parallel reel race
    // ------------------------------------------------------------------
    console.log('\n[7] Case C: Fishing security (deprecated RPC, too-early, parallel reel)');
    await expectError(
      'Deprecated record_fish_catch denied for authenticated',
      () =>
        asUser(admin, IDS.ownerA, (c) =>
          c.query(`select public.record_fish_catch($1, 'fish_rong_sakura', 88, 'spoof-1')`, [coupleA])
        ),
      /42501|permission denied|DEPRECATED_RPC/i
    );

    const fishStart = await asUser(admin, IDS.ownerA, async (c) =>
      (await c.query(`select public.start_fishing_session($1, 'fish-start-1') as res`, [coupleA])).rows[0].res
    );
    const fishSessionId = fishStart.session_id || fishStart.session?.id;
    assert(!!fishSessionId, 'start_fishing_session succeeds', `session=${fishSessionId}`);

    await expectError(
      'reel_fishing_session before bite_ready_at rejected',
      () =>
        asUser(admin, IDS.ownerA, (c) =>
          c.query(`select public.reel_fishing_session($1, 'fish-early-1')`, [fishSessionId])
        ),
      /FISHING_TOO_EARLY/i
    );

    // Move bite_ready_at into the past so we test real parallel reel immediately
    await admin.query(
      `update public.fishing_sessions set bite_ready_at = timezone('utc', now()) - interval '1 second', expires_at = timezone('utc', now()) + interval '2 minutes' where id = $1`,
      [fishSessionId]
    );
    const f1 = makeClient();
    const f2 = makeClient();
    await Promise.all([f1.connect(), f2.connect()]);
    try {
      const fishOutcomes = await Promise.allSettled([
        asUser(f1, IDS.ownerA, async (c) =>
          (await c.query(`select public.reel_fishing_session($1, 'fish-reel-p1') as res`, [fishSessionId])).rows[0].res
        ),
        asUser(f2, IDS.ownerA, async (c) =>
          (await c.query(`select public.reel_fishing_session($1, 'fish-reel-p2') as res`, [fishSessionId])).rows[0].res
        ),
      ]);
      const fulfilled = fishOutcomes.filter((x) => x.status === 'fulfilled');
      const rejected = fishOutcomes.filter((x) => x.status === 'rejected');
      assert(
        fulfilled.length === 1 && rejected.length === 1 && /SESSION_CLOSED|ALREADY/i.test(String(rejected[0].reason)),
        'Parallel reel_fishing_session allows exactly 1 winner',
        `ok=${fulfilled.length}, err=${rejected.map((r) => r.reason?.message).join('|')}`
      );
    } finally {
      await Promise.all([f1.end(), f2.end()]);
    }

    // ------------------------------------------------------------------
    // Case D: Minigame anti-cheat & daily limit race
    // ------------------------------------------------------------------
    console.log('\n[8] Case D: Minigame deprecated RPC & daily limit check');
    await expectError(
      'Deprecated submit_minigame_score denied for authenticated',
      () =>
        asUser(admin, IDS.ownerA, (c) =>
          c.query(`select public.submit_minigame_score($1, 'memory_match', 200, 'mg-spoof-1')`, [coupleA])
        ),
      /42501|permission denied|DEPRECATED_RPC/i
    );

    // Ensure minigame_challenges cannot be read by authenticated
    const leakedChallenges = await asUser(admin, IDS.ownerA, (c) =>
      c.query(`select count(*)::int as cnt from public.minigame_challenges`)
    );
    assert(leakedChallenges.rows[0].cnt === 0, 'minigame_challenges returns 0 rows to authenticated');

    // Start 2 sessions after 2 rewarded plays today (v0.7.3 cap = 3 rewarded plays/day)
    await admin.query(
      `insert into public.minigame_sessions (couple_id, user_id, game_key, score, coins_awarded, created_at)
       select $1, $2, 'memory_match', 100, 10, timezone('utc', now())
       from generate_series(1, 2)`,
      [coupleA, IDS.ownerA]
    );
    const ms1 = await asUser(admin, IDS.ownerA, async (c) =>
      (await c.query(`select public.start_minigame_session($1, 'harvest_catch', 'mg-start-key-0001') as res`, [coupleA])).rows[0].res
    );
    const ms2 = await asUser(admin, IDS.ownerA, async (c) =>
      (await c.query(`select public.start_minigame_session($1, 'harvest_catch', 'mg-start-key-0002') as res`, [coupleA])).rows[0].res
    );
    const s1Id = ms1.session_id || ms1.challenge_id || ms1.id;
    const s2Id = ms2.session_id || ms2.challenge_id || ms2.id;
    if (s1Id && s2Id) {
      await admin.query(
        `update public.minigame_challenges set status = 'active', started_at = timezone('utc', now()) - interval '25 seconds' where id = any($1::uuid[])`,
        [[s1Id, s2Id]]
      );
      const m1 = makeClient();
      const m2 = makeClient();
      await Promise.all([m1.connect(), m2.connect()]);
      try {
        const payload = JSON.stringify({ timestamps_ms: [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000] });
        const [mr1, mr2] = await Promise.allSettled([
          asUser(m1, IDS.ownerA, async (c) =>
            (await c.query(`select public.submit_minigame_session($1, $2::jsonb, 'mg-submit-key-0001') as res`, [s1Id, payload])).rows[0].res
          ),
          asUser(m2, IDS.ownerA, async (c) =>
            (await c.query(`select public.submit_minigame_session($1, $2::jsonb, 'mg-submit-key-0002') as res`, [s2Id, payload])).rows[0].res
          ),
        ]);
        const rewardedTotal = await admin.query(
          `select count(*)::int as cnt from public.minigame_sessions
           where couple_id = $1 and user_id = $2 and coins_awarded > 0
             and created_at >= date_trunc('day', timezone('utc', now()))`,
          [coupleA, IDS.ownerA]
        );
        assert(
          rewardedTotal.rows[0].cnt === 3,
          'Concurrent minigame daily limit strictly caps at 3 rewarded plays',
          `rewarded=${rewardedTotal.rows[0].cnt}, r1=${mr1.status}, r2=${mr2.status}`
        );
      } finally {
        await Promise.all([m1.end(), m2.end()]);
      }
    } else {
      fail('Start minigame sessions for Case D', `ms1=${JSON.stringify(ms1)}`);
    }

    // ------------------------------------------------------------------
    // Case E: pending_confirm isolation
    // ------------------------------------------------------------------
    console.log('\n[9] Case E: pending_confirm isolation');
    await admin.query(
      `insert into public.diaries (couple_id, author_id, title, content) values ($1, $2, 'Secret B', 'Private note')`,
      [coupleB, IDS.ownerB]
    );
    await admin.query(
      `insert into public.messages (couple_id, sender_id, body) values ($1, $2, 'Hello B')`,
      [coupleB, IDS.ownerB]
    );
    const pendingDiaries = await asUser(admin, IDS.pendingA, (c) =>
      c.query(`select count(*)::int as cnt from public.diaries`)
    );
    const pendingMsgs = await asUser(admin, IDS.pendingA, (c) =>
      c.query(`select count(*)::int as cnt from public.messages`)
    );
    const pendingInvs = await asUser(admin, IDS.pendingA, (c) =>
      c.query(`select count(*)::int as cnt from public.inventories`)
    );
    assert(
      pendingDiaries.rows[0].cnt === 0 && pendingMsgs.rows[0].cnt === 0 && pendingInvs.rows[0].cnt === 0,
      'pending_confirm sees 0 rows in diaries/messages/inventories',
      `diaries=${pendingDiaries.rows[0].cnt}, msgs=${pendingMsgs.rows[0].cnt}, inv=${pendingInvs.rows[0].cnt}`
    );

    const pendingBoot = await asUser(admin, IDS.pendingA, async (c) =>
      (await c.query(`select public.get_couple_bootstrap($1) as res`, [coupleB])).rows[0].res
    );
    assert(
      pendingBoot.pending_confirmation === true && (pendingBoot.diaries?.length ?? 0) === 0,
      'pending_confirm bootstrap is restricted',
      `pending_confirmation=${pendingBoot.pending_confirmation}`
    );

    await expectError(
      'pending_confirm blocked from buy_item (42501)',
      () =>
        asUser(admin, IDS.pendingA, (c) =>
          c.query(`select public.buy_item($1, $2, 1, 'pending-buy-key-0001')`, [coupleB, buyItem.id])
        ),
      /42501|not authorized|active/i
    );

    // ------------------------------------------------------------------
    // Case F: Cross-couple RLS isolation
    // ------------------------------------------------------------------
    console.log('\n[10] Case F: Cross-couple RLS isolation');
    const crossRead = await asUser(admin, IDS.ownerB, (c) =>
      c.query(`select count(*)::int as cnt from public.decorations where couple_id = $1`, [coupleA])
    );
    const crossInv = await asUser(admin, IDS.ownerB, (c) =>
      c.query(`select count(*)::int as cnt from public.inventories where couple_id = $1`, [coupleA])
    );
    assert(
      crossRead.rows[0].cnt === 0 && crossInv.rows[0].cnt === 0,
      'ownerB cannot read Couple A decorations/inventories'
    );

    // ------------------------------------------------------------------
    // Case G: messages guard trigger
    // ------------------------------------------------------------------
    console.log('\n[11] Case G: messages guard trigger');
    const msgRow = (
      await admin.query(
        `insert into public.messages (couple_id, sender_id, body, stamp)
         values ($1, $2, 'Love note', 'heart') returning id`,
        [coupleA, IDS.ownerA]
      )
    ).rows[0];

    await asUser(admin, IDS.partnerA, (c) =>
      c.query(`update public.messages set is_read = true, read_at = timezone('utc', now()) where id = $1`, [msgRow.id])
    );
    pass('partnerA can mark message as read');

    for (const [label, sql] of [
      ['id', `update public.messages set id = gen_random_uuid() where id = $1`],
      ['body', `update public.messages set body = 'hack' where id = $1`],
      ['stamp', `update public.messages set stamp = 'x' where id = $1`],
      ['sender_id', `update public.messages set sender_id = '${IDS.partnerA}' where id = $1`],
      ['couple_id', `update public.messages set couple_id = '${coupleB}' where id = $1`],
      ['created_at', `update public.messages set created_at = timezone('utc', now()) + interval '1 day' where id = $1`],
    ]) {
      await expectError(
        `messages trigger blocks partner updating ${label}`,
        () => asUser(admin, IDS.partnerA, (c) => c.query(sql, [msgRow.id])),
        /42501/
      );
    }

    // Also test internal helper blocked for authenticated
    await expectError(
      'authenticated blocked from _adjust_couple_economy',
      () =>
        asUser(admin, IDS.ownerA, (c) =>
          c.query(`select public._adjust_couple_economy($1, $2, 99999, 0, 0, 'hack', 'hack-key-0001')`, [coupleA, IDS.ownerA])
        ),
      /42501|permission denied/i
    );

    console.log(`\n=== SUMMARY: ${results.length - failures} passed, ${failures} failed ===\n`);
    if (failures > 0) process.exitCode = 1;
  } finally {
    await admin.end().catch(() => {});
    stopPg();
  }
}

run().catch((err) => {
  console.error('\nLocal PostgreSQL test runner fatal error:', err);
  process.exitCode = 1;
});
