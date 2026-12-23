/**
 * Real PostgreSQL 17 Integration Test for Migration 0015
 * (Notification Engine, Push Outbox, RLS, Permissions & Anti-Spam Cycles).
 *
 * Uses native `initdb`/`pg_ctl` bundled inside `@embedded-postgres` (no Docker/Production needed).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;
const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const PORT = Number(process.env.NOTIF_PG_PORT || 55441);
const DB_NAME = 'tg_notif_test';
const DB_USER = 'postgres';
const DB_PASS = 'tg_notif_local_only';

const IDS = {
  userA: '11111111-1111-4111-8111-111111111111',
  userB: '22222222-2222-4222-8222-222222222222',
  userC: '33333333-3333-4333-8333-333333333333',
};

let failures = 0;
function ok(name, detail = '') {
  console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}
function bad(name, detail = '') {
  failures++;
  console.error(`  FAIL  ${name} — ${detail}`);
}
function assert(cond, name, detail = '') {
  if (cond) ok(name, detail);
  else bad(name, detail || 'assertion failed');
}

async function asUser(client, uid, fn, role = 'authenticated') {
  await client.query('BEGIN');
  try {
    await client.query(`SET LOCAL ROLE ${role}`);
    await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    await client.query(`SELECT set_config('request.jwt.claim.role', $1, true)`, [role]);
    await client.query(`SELECT set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: uid ?? null, role }),
    ]);
    const res = await fn(client);
    await client.query('COMMIT');
    return res;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
}

async function expectError(name, fn, pattern) {
  try {
    await fn();
    bad(name, `expected error matching ${pattern}`);
  } catch (err) {
    const msg = `${err.code || ''} ${err.message || err}`;
    if (!pattern || pattern.test(msg)) ok(name, msg.split('\n')[0].slice(0, 100));
    else bad(name, `expected ${pattern}, got: ${msg}`);
  }
}

const SUPABASE_SHIM_SQL = `
  create schema if not exists extensions;
  create schema if not exists auth;
  create schema if not exists storage;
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
    raw_user_meta_data jsonb default '{}'::jsonb,
    created_at timestamptz default now()
  );

  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  create or replace function auth.role() returns text language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon');
  $$;

  create table if not exists storage.buckets (
    id text primary key,
    name text,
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

  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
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
  alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
  alter default privileges in schema public grant usage, select on sequences to authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant select on storage.buckets to authenticated;
`;

function makeClient(database = DB_NAME) {
  return new Client({ host: '127.0.0.1', port: PORT, user: DB_USER, password: DB_PASS, database });
}

async function main() {
  const runRoot = path.join(os.tmpdir(), `tg-notif-pg-${process.pid}-${Date.now()}`);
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
    const res = spawnSync(bin, args, { stdio: 'ignore' });
    if (res.status !== 0) {
      const tail = fs.existsSync(logFile) ? `\n--- pg.log ---\n${fs.readFileSync(logFile, 'utf8').slice(-2000)}` : '';
      throw new Error(`${label} failed (exit ${res.status})${tail}`);
    }
  };

  console.log(`Starting real PostgreSQL 17 on 127.0.0.1:${PORT} ...`);
  runBin(initdbBin, ['-D', dataDir, '-U', DB_USER, '--encoding=UTF8', '--locale=C', '-A', 'trust'], 'initdb');
  runBin(pgCtlBin, ['-D', dataDir, '-o', `-p ${PORT} -h 127.0.0.1`, '-l', logFile, '-w', 'start'], 'pg_ctl start');

  const stopPg = () => {
    spawnSync(pgCtlBin, ['-D', dataDir, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' });
    fs.rmSync(runRoot, { recursive: true, force: true });
  };

  try {
    const adminRoot = makeClient('postgres');
    await adminRoot.connect();
    await adminRoot.query(`CREATE DATABASE ${DB_NAME} ENCODING 'UTF8'`);
    await adminRoot.end();

    const db = makeClient(DB_NAME);
    const db2 = makeClient(DB_NAME);
    await db.connect();
    await db2.connect();

    try {
      console.log('1. Applying Supabase shims + ALL migrations (0001..0015)...');
      await db.query(SUPABASE_SHIM_SQL);
      const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
      for (const f of files) {
        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8');
        try {
          await db.query(sql);
        } catch (err) {
          throw new Error(`Migration ${f} failed: ${err.message}`);
        }
      }
      ok(`All ${files.length} migrations applied cleanly`);

      // Seed 3 users (A & B form couple1, C is outside)
      await db.query(
        `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
          ($1, 'a@test.local', '{"display_name":"An"}'::jsonb),
          ($2, 'b@test.local', '{"display_name":"Binh"}'::jsonb),
          ($3, 'c@test.local', '{"display_name":"Chi"}'::jsonb)`,
        [IDS.userA, IDS.userB, IDS.userC]
      );

      const c1 = await asUser(db, IDS.userA, async (c) => {
        const r = await c.query(`SELECT public.create_couple_space('Vườn Test', '2025-01-01') AS res`);
        return r.rows[0].res.couple?.id ?? r.rows[0].res.couple_id;
      });
      // Activate B directly in couple1 for fixture speed
      await db.query(
        `INSERT INTO public.couple_members (couple_id, user_id, role, status, owner_confirmed, partner_confirmed)
         VALUES ($1, $2, 'partner', 'active', true, true)`,
        [c1, IDS.userB]
      );
      const c2 = await asUser(db, IDS.userC, async (c) => {
        const r = await c.query(`SELECT public.create_couple_space('Vườn Khác', '2025-02-01') AS res`);
        return r.rows[0].res.couple?.id ?? r.rows[0].res.couple_id;
      });

      console.log('2. Testing love letter notification + outbox skip/pending...');
      const msg1 = await asUser(db, IDS.userA, async (c) => {
        const r = await c.query(
          `INSERT INTO public.messages (couple_id, sender_id, body, stamp) VALUES ($1, $2, 'Nhớ em lắm!', '💕') RETURNING id`,
          [c1, IDS.userA]
        );
        return r.rows[0].id;
      });
      const n1 = await db.query(`SELECT * FROM public.notifications WHERE dedupe_key = $1`, [`msg:${msg1}`]);
      assert(n1.rows.length === 1, 'Love message creates 1 notification');
      assert(n1.rows[0].recipient_id === IDS.userB, 'Love message notifies ONLY partner B (not sender A)');
      assert(n1.rows[0].metadata.route === 'mailbox', 'Love message metadata has route=mailbox');
      assert(n1.rows[0].metadata.message_id === msg1, 'Love message metadata has message_id');

      const d1 = await db.query(`SELECT * FROM public.push_deliveries WHERE notification_id = $1`, [n1.rows[0].id]);
      assert(d1.rows.length === 1 && d1.rows[0].status === 'skipped', 'No subscription → delivery skipped, notification kept');

      // Register 2 active subscriptions for B
      const subB1 = (
        await asUser(db, IDS.userB, (c) =>
          c.query(
            `INSERT INTO public.push_subscriptions (user_id, couple_id, endpoint, p256dh, auth_key, platform, active)
             VALUES ($1, $2, 'https://push.example/b-android', 'k1', 'a1', 'android-pwa', true) RETURNING id`,
            [IDS.userB, c1]
          )
        )
      ).rows[0].id;
      const subB2 = (
        await asUser(db, IDS.userB, (c) =>
          c.query(
            `INSERT INTO public.push_subscriptions (user_id, couple_id, endpoint, p256dh, auth_key, platform, active)
             VALUES ($1, $2, 'https://push.example/b-ios', 'k2', 'a2', 'ios-pwa', true) RETURNING id`,
            [IDS.userB, c1]
          )
        )
      ).rows[0].id;

      const msg2 = await asUser(db, IDS.userA, async (c) => {
        const r = await c.query(
          `INSERT INTO public.messages (couple_id, sender_id, body, stamp) VALUES ($1, $2, 'Ăn cơm chưa?', '🍓') RETURNING id`,
          [c1, IDS.userA]
        );
        return r.rows[0].id;
      });
      const n2 = (await db.query(`SELECT * FROM public.notifications WHERE dedupe_key = $1`, [`msg:${msg2}`])).rows[0];
      const d2 = (await db.query(`SELECT * FROM public.push_deliveries WHERE notification_id = $1`, [n2.id])).rows[0];
      assert(d2.status === 'pending', 'Active subscription → outbox row queued as pending');

      console.log('3. Testing atomic SKIP LOCKED claim, retry backoff & 410 deactivation...');
      const claim1 = (await db.query(`SELECT public._claim_push_deliveries(10, null) AS res`)).rows[0].res;
      const claim2 = (await db2.query(`SELECT public._claim_push_deliveries(10, null) AS res`)).rows[0].res;
      assert(claim1.length === 1 && claim1[0].notification_id === n2.id, 'First worker claims pending delivery');
      assert(claim2.length === 0, 'Concurrent worker cannot double-claim same delivery');

      // Record HTTP 410 for device 2, success for device 1
      await db.query(`SELECT public._record_push_subscription_result($1, false, 410, 'Gone')`, [subB2]);
      await db.query(`SELECT public._record_push_subscription_result($1, true)`, [subB1]);
      const subB2Row = (await db.query(`SELECT active, disabled_reason FROM public.push_subscriptions WHERE id = $1`, [subB2])).rows[0];
      assert(subB2Row.active === false && subB2Row.disabled_reason === 'http_410', 'HTTP 410 auto-disables expired subscription');

      // Simulate retryable failure -> sent
      await db.query(`SELECT public._complete_push_delivery($1, 'failed', 0, 1, 'timeout', 30)`, [claim1[0].delivery_id]);
      let d2After = (await db.query(`SELECT status, attempts, next_attempt_at > now() AS delayed FROM public.push_deliveries WHERE id = $1`, [claim1[0].delivery_id])).rows[0];
      assert(d2After.status === 'failed' && d2After.attempts === 1 && d2After.delayed === true, 'Failure schedules exponential retry backoff');

      await db.query(`UPDATE public.push_deliveries SET next_attempt_at = now() - interval '1 second' WHERE id = $1`, [claim1[0].delivery_id]);
      const retryClaim = (await db.query(`SELECT public._claim_push_deliveries(10, null) AS res`)).rows[0].res;
      assert(retryClaim.length === 1 && retryClaim[0].attempts === 2, 'Retry claim increments attempts');
      await db.query(`SELECT public._complete_push_delivery($1, 'sent', 1, 0, null)`, [retryClaim[0].delivery_id]);
      d2After = (await db.query(`SELECT status, sent_at FROM public.push_deliveries WHERE id = $1`, [retryClaim[0].delivery_id])).rows[0];
      assert(d2After.status === 'sent' && d2After.sent_at !== null, 'Completed delivery marked sent with timestamp');

      console.log('4. Testing Background Engine (no auth.uid()): Pets, Farm, Animals, Factory...');
      // Normalize pre-seeded starter animals/plots/jobs so exact fixture counts are deterministic
      await db.query(`UPDATE public.farm_plots SET crop_id = null, ready_at = null`);
      await db.query(`UPDATE public.farm_animals SET fed_at = null, product_ready_at = null`);
      await db.query(`UPDATE public.factory_jobs SET status = 'collected'`);

      const petId = (
        await db.query(
          `INSERT INTO public.pets (couple_id, species, name, hunger, hygiene, energy, is_sleeping, last_stat_sync_at)
           VALUES ($1, 'shiba', 'Mochi', 20, 80, 15, false, now()) RETURNING id`,
          [c1]
        )
      ).rows[0].id;

      const farmRow = (await db.query(`SELECT id FROM public.farms WHERE couple_id = $1`, [c1])).rows[0];
      await db.query(
        `UPDATE public.farm_plots
         SET is_unlocked = true, crop_id = 'wheat', planted_at = now() - interval '10 minutes', ready_at = now() - interval '1 minute'
         WHERE farm_id = $1 AND plot_index = 0`,
        [farmRow.id]
      );
      await db.query(
        `UPDATE public.farm_plots
         SET is_unlocked = true, crop_id = null, planted_at = null, ready_at = null
         WHERE farm_id = $1 AND plot_index = 1`,
        [farmRow.id]
      );

      const readyAnimalId = (
        await db.query(
          `INSERT INTO public.farm_animals (couple_id, farm_id, species, name, product_item_id, production_seconds, fed_at, product_ready_at)
           VALUES ($1, $2, 'cow', 'Bò Sữa', 'prod_milk', 1800, now() - interval '40 minutes', now() - interval '1 minute') RETURNING id`,
          [c1, farmRow.id]
        )
      ).rows[0].id;
      await db.query(
        `INSERT INTO public.farm_animals (couple_id, farm_id, species, name, product_item_id, production_seconds)
         VALUES ($1, $2, 'chicken', 'Gà Bông', 'prod_egg', 900)`,
        [c1, farmRow.id]
      );

      const readyJobId = (
        await db.query(
          `INSERT INTO public.factory_jobs (couple_id, factory_id, recipe_id, output_item_id, output_qty, status, started_at, ready_at)
           VALUES ($1, 'bakery', 'craft_bread', 'craft_bread', 1, 'queued', now() - interval '1 hour', now() - interval '1 minute') RETURNING id`,
          [c1]
        )
      ).rows[0].id;
      await db.query(
        `INSERT INTO public.factory_jobs (couple_id, factory_id, recipe_id, output_item_id, output_qty, status, started_at, ready_at, collected_at)
           VALUES ($1, 'bakery', 'craft_bread', 'craft_bread', 1, 'collected', now() - interval '2 hours', now() - interval '1 hour', now() - interval '30 minutes')`,
        [c1]
      );

      const bg1 = (await db.query(`SELECT public.run_background_notification_engine() AS res`)).rows[0].res;
      assert(bg1.ok === true, 'Background engine executes without auth.uid()');
      assert(bg1.pets.created === 4, `Hungry + sleepy pet notifies both A & B (got ${bg1.pets.created})`);
      assert(bg1.ready.crops_created === 2, `Only ripe plot notifies both A & B (got ${bg1.ready.crops_created})`);
      assert(bg1.ready.animals_created === 2, `Only ready animal notifies both A & B (got ${bg1.ready.animals_created})`);
      assert(bg1.ready.factories_created === 2, `Only queued ready job notifies both A & B (got ${bg1.ready.factories_created})`);

      const animalNotif = (await db.query(`SELECT metadata FROM public.notifications WHERE kind = 'animal_ready' LIMIT 1`)).rows[0];
      assert(animalNotif.metadata.pen_id === 'cow_pasture' && animalNotif.metadata.animal_id === readyAnimalId, 'Animal notification has route/pen_id/animal_id');
      const factoryNotif = (await db.query(`SELECT metadata FROM public.notifications WHERE kind = 'factory_ready' LIMIT 1`)).rows[0];
      assert(factoryNotif.metadata.factory_id === 'bakery' && factoryNotif.metadata.job_id === readyJobId, 'Factory notification has factory_id/job_id');

      const bg2 = (await db.query(`SELECT public.run_background_notification_engine() AS res`)).rows[0].res;
      assert(bg2.pets.created === 0 && bg2.ready.crops_created === 0 && bg2.ready.animals_created === 0 && bg2.ready.factories_created === 0, 'Immediate re-run creates ZERO duplicate notifications');

      await db.query(`UPDATE public.pets SET hunger = 80, energy = 80, last_stat_sync_at = now() WHERE id = $1`, [petId]);
      await db.query(`SELECT public._sync_pet_care_alerts_internal($1)`, [c1]);
      await db.query(`UPDATE public.pets SET hunger = 18, last_stat_sync_at = now() WHERE id = $1`, [petId]);
      const bg3 = (await db.query(`SELECT public._sync_pet_care_alerts_internal($1) AS res`, [c1])).rows[0].res;
      assert(bg3.created === 2, `Recovered then hungry again notifies both A & B in new cycle (got ${bg3.created})`);

      console.log('5. Testing security & privilege lockdown...');
      await expectError(
        'authenticated cannot call run_background_notification_engine()',
        () => asUser(db, IDS.userA, (c) => c.query(`SELECT public.run_background_notification_engine()`)),
        /permission denied|42501/i
      );
      await expectError(
        'anon cannot call _sync_pet_care_alerts_internal()',
        () => asUser(db, null, (c) => c.query(`SELECT public._sync_pet_care_alerts_internal(null)`), 'anon'),
        /permission denied|42501/i
      );
      await expectError(
        'authenticated cannot read push_deliveries outbox',
        () => asUser(db, IDS.userA, (c) => c.query(`SELECT * FROM public.push_deliveries`)),
        /permission denied|42501/i
      );
      await expectError(
        'authenticated cannot tamper with notification title_vi',
        () => asUser(db, IDS.userB, (c) => c.query(`UPDATE public.notifications SET title_vi = 'HACKED' WHERE id = $1`, [n1.rows[0].id])),
        /NOTIFICATION_IMMUTABLE|42501/i
      );
      await expectError(
        'user A cannot register push_subscription for foreign couple C',
        () =>
          asUser(db, IDS.userA, (c) =>
            c.query(
              `INSERT INTO public.push_subscriptions (user_id, couple_id, endpoint, p256dh, auth_key)
               VALUES ($1, $2, 'https://push.example/spoof', 'k', 'a')`,
              [IDS.userA, c2]
            )
          ),
        /row-level security|42501/i
      );
      await asUser(db, IDS.userB, (c) =>
        c.query(`UPDATE public.notifications SET is_read = true WHERE id = $1`, [n1.rows[0].id])
      );
      ok('recipient B can legitimately mark own notification as read');

      console.log(`\nSummary: ${failures === 0 ? 'ALL PASSED' : `${failures} FAILED`}`);
      if (failures > 0) process.exitCode = 1;
    } finally {
      await db.end().catch(() => {});
      await db2.end().catch(() => {});
    }
  } finally {
    stopPg();
  }
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
