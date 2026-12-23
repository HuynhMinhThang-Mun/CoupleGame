/**
 * Real PostgreSQL 17 Integration Test for Migration 0016:
 *   1. ZERO coins awarded on ALL pet interactions (feed, bathe, play, pet, sleep)
 *   2. leave_couple_space for pending_confirm (cancel) & active partner (leave + owner alert)
 *   3. Re-joining same couple cleanly after leaving/cancelling
 *   4. delete_couple_space security (owner only + 'XOA' confirmation) & atomic cascade
 *      (profiles, auth.users & push_subscriptions preserved, both users can create new couples)
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;
const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const PORT = Number(process.env.M16_PG_PORT || 55443);
const DB_NAME = 'tg_m16_test';
const DB_USER = 'postgres';

const IDS = {
  owner: '11111111-1111-4111-8111-111111111111',
  partner: '22222222-2222-4222-8222-222222222222',
  outsider: '33333333-3333-4333-8333-333333333333',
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
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
  end $$;
  create table if not exists auth.users (id uuid primary key, email text unique, raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now());
  create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid; $$;
  create or replace function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon'); $$;
  create table if not exists storage.buckets (id text primary key, name text, public boolean not null default false, file_size_limit bigint, allowed_mime_types text[]);
  create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text not null, owner uuid, created_at timestamptz not null default timezone('utc', now()));
  alter table storage.objects enable row level security;
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
    select case when name is null or position('/' in name) = 0 then array[]::text[] else string_to_array(regexp_replace(name, '/[^/]*$', ''), '/') end
  $$;
  do $$ begin if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if; end $$;
  grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
  alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
  alter default privileges in schema public grant usage, select on sequences to authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant select on storage.buckets to authenticated;
`;

function makeClient(database = DB_NAME) {
  return new Client({ host: '127.0.0.1', port: PORT, user: DB_USER, database });
}

async function main() {
  const runRoot = path.join(os.tmpdir(), `tg-m16-pg-${process.pid}-${Date.now()}`);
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
      const tail = fs.existsSync(logFile) ? `\n${fs.readFileSync(logFile, 'utf8').slice(-2000)}` : '';
      throw new Error(`${label} failed (${res.status})${tail}`);
    }
  };

  console.log(`Starting PostgreSQL 17 on 127.0.0.1:${PORT} ...`);
  runBin(initdbBin, ['-D', dataDir, '-U', DB_USER, '--encoding=UTF8', '--locale=C', '-A', 'trust'], 'initdb');
  runBin(pgCtlBin, ['-D', dataDir, '-o', `-p ${PORT} -h 127.0.0.1`, '-l', logFile, '-w', 'start'], 'pg_ctl start');

  const stopPg = () => {
    spawnSync(pgCtlBin, ['-D', dataDir, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' });
    fs.rmSync(runRoot, { recursive: true, force: true });
  };

  try {
    const rootClient = makeClient('postgres');
    await rootClient.connect();
    await rootClient.query(`CREATE DATABASE ${DB_NAME} ENCODING 'UTF8'`);
    await rootClient.end();

    const db = makeClient(DB_NAME);
    await db.connect();

    try {
      await db.query(SUPABASE_SHIM_SQL);
      const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
      for (const f of files) {
        await db.query(fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8'));
      }
      ok(`All ${files.length} migrations applied cleanly`);

      // Seed 3 users
      await db.query(
        `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
          ($1, 'owner@test.local', '{"display_name":"Owner"}'::jsonb),
          ($2, 'partner@test.local', '{"display_name":"Partner"}'::jsonb),
          ($3, 'outsider@test.local', '{"display_name":"Outsider"}'::jsonb)`,
        [IDS.owner, IDS.partner, IDS.outsider]
      );

      const coupleId = await asUser(db, IDS.owner, async (c) => {
        const r = await c.query(`SELECT public.create_couple_space('Test M16', '2025-01-01') AS res`);
        return r.rows[0].res.couple?.id ?? r.rows[0].res.couple_id;
      });
      ok('Owner created couple space', coupleId);

      // 1. Test pending join -> cancel -> re-join same couple -> owner confirm
      const inv1 = (await asUser(db, IDS.owner, (c) => c.query(`SELECT public.generate_couple_invite($1) AS res`, [coupleId]))).rows[0].res.code;
      await asUser(db, IDS.partner, (c) => c.query(`SELECT public.join_couple_invite($1)`, [inv1]));
      const cancelRes = (await asUser(db, IDS.partner, (c) => c.query(`SELECT public.leave_couple_space($1) AS res`, [coupleId]))).rows[0].res;
      assert(cancelRes.left === true && cancelRes.previous_status === 'pending_confirm', 'Pending partner can cancel join request');

      const inv2 = (await asUser(db, IDS.owner, (c) => c.query(`SELECT public.generate_couple_invite($1) AS res`, [coupleId]))).rows[0].res.code;
      await asUser(db, IDS.partner, (c) => c.query(`SELECT public.join_couple_invite($1)`, [inv2]));
      ok('Cancelled partner cleanly re-joins same couple with new invite (no 23505 error)');

      await asUser(db, IDS.owner, (c) => c.query(`SELECT public.confirm_couple_member($1, true)`, [coupleId]));
      ok('Owner confirmed partner');

      // 2. Test ZERO coins across ALL pet interactions
      const petRes = (await asUser(db, IDS.owner, (c) =>
        c.query(`SELECT public.adopt_pet($1, 'cat', 'Mochi', 'cream', 'm16-adopt-0001') AS res`, [coupleId])
      )).rows[0].res;
      const petId = petRes.pet.id;

      await db.query(`UPDATE public.couples SET coins = 500, bath_sponge_uses = 5 WHERE id = $1`, [coupleId]);
      await db.query(
        `INSERT INTO public.inventories (couple_id, item_id, quantity) VALUES ($1, 'food_biscuit', 2), ($1, 'food_gourmet', 2), ($1, 'food_milk', 2)
         ON CONFLICT (couple_id, item_id) DO UPDATE SET quantity = 2`,
        [coupleId]
      );
      await db.query(`UPDATE public.pets SET energy = 90, hunger = 50, hygiene = 40, happiness = 50 WHERE id = $1`, [petId]);

      const beforeHearts = Number((await db.query(`SELECT hearts FROM public.couples WHERE id = $1`, [coupleId])).rows[0].hearts);
      for (const [act, item, key] of [
        ['feed', null, 'm16-pet-feed-null'],
        ['feed', 'food_biscuit', 'm16-pet-feed-biscuit'],
        ['feed', 'food_milk', 'm16-pet-feed-milk'],
        ['feed', 'food_gourmet', 'm16-pet-feed-gourmet'],
        ['bathe', null, 'm16-pet-bathe'],
        ['play', null, 'm16-pet-play'],
        ['pet', null, 'm16-pet-pet'],
        ['sleep', null, 'm16-pet-sleep'],
      ]) {
        const res = (await asUser(db, IDS.owner, (c) =>
          c.query(`SELECT public.perform_pet_action($1, $2, $3, $4) AS res`, [petId, act, item, key])
        )).rows[0].res;
        assert(Number(res.couple.coins) === 500 && Number(res.coins_gained) === 0, `Pet action '${act}' (${item ?? 'none'}) awards 0 coins`);
      }

      const afterCouple = (await db.query(`SELECT coins, hearts FROM public.couples WHERE id = $1`, [coupleId])).rows[0];
      assert(Number(afterCouple.coins) === 500, 'Total couple coins unchanged (500) after all 8 pet interactions');
      assert(Number(afterCouple.hearts) > beforeHearts, 'Pet interactions still award hearts');

      const maxCoinsLogged = Number((await db.query(`SELECT max(coins_gained) AS m FROM public.pet_actions WHERE couple_id = $1`, [coupleId])).rows[0].m);
      assert(maxCoinsLogged === 0, 'pet_actions.coins_gained is 0 for every action');

      // 3. Test leave_couple_space security & owner notification
      await expectError(
        'Owner blocked from leave_couple_space',
        () => asUser(db, IDS.owner, (c) => c.query(`SELECT public.leave_couple_space($1)`, [coupleId])),
        /OWNER_MUST_DELETE/i
      );
      await expectError(
        'Outsider blocked from leave_couple_space',
        () => asUser(db, IDS.outsider, (c) => c.query(`SELECT public.leave_couple_space($1)`, [coupleId])),
        /NOT_IN_COUPLE/i
      );
      await expectError(
        'Partner blocked from delete_couple_space',
        () => asUser(db, IDS.partner, (c) => c.query(`SELECT public.delete_couple_space($1, 'XOA')`, [coupleId])),
        /42501|FORBIDDEN/i
      );

      const leaveRes = (await asUser(db, IDS.partner, (c) => c.query(`SELECT public.leave_couple_space($1) AS res`, [coupleId]))).rows[0].res;
      assert(leaveRes.left === true && leaveRes.previous_status === 'active', 'Active partner can leave couple space');
      const leftNotif = await db.query(`SELECT count(*)::int AS cnt FROM public.notifications WHERE couple_id = $1 AND recipient_id = $2 AND kind = 'partner_left'`, [coupleId, IDS.owner]);
      assert(leftNotif.rows[0].cnt === 1, 'Owner receives partner_left notification');

      // 4. Test delete_couple_space security, cascade & account preservation
      await asUser(db, IDS.owner, (c) =>
        c.query(
          `INSERT INTO public.push_subscriptions (user_id, couple_id, endpoint, p256dh, auth_key, active)
           VALUES ($1, $2, 'https://push.example/owner-m16', 'k', 'a', true)`,
          [IDS.owner, coupleId]
        )
      );
      await expectError(
        'Owner delete rejected without XOA confirmation',
        () => asUser(db, IDS.owner, (c) => c.query(`SELECT public.delete_couple_space($1, 'NO')`, [coupleId])),
        /CONFIRM_REQUIRED/i
      );
      await expectError(
        'Outsider blocked from delete_couple_space',
        () => asUser(db, IDS.outsider, (c) => c.query(`SELECT public.delete_couple_space($1, 'XOA')`, [coupleId])),
        /42501|FORBIDDEN/i
      );

      const delRes = (await asUser(db, IDS.owner, (c) => c.query(`SELECT public.delete_couple_space($1, ' xoa ') AS res`, [coupleId]))).rows[0].res;
      assert(delRes.deleted === true, 'Owner deletes couple space cleanly with confirmation XOA');

      const leftoverCouple = (await db.query(`SELECT count(*)::int AS c FROM public.couples WHERE id = $1`, [coupleId])).rows[0].c;
      const leftoverMembers = (await db.query(`SELECT count(*)::int AS c FROM public.couple_members WHERE couple_id = $1`, [coupleId])).rows[0].c;
      const leftoverPets = (await db.query(`SELECT count(*)::int AS c FROM public.pets WHERE couple_id = $1`, [coupleId])).rows[0].c;
      const leftoverNotifs = (await db.query(`SELECT count(*)::int AS c FROM public.notifications WHERE couple_id = $1`, [coupleId])).rows[0].c;
      assert(leftoverCouple === 0 && leftoverMembers === 0 && leftoverPets === 0 && leftoverNotifs === 0, 'Cascade removed couple & all related rows');

      const keptProfiles = (await db.query(`SELECT count(*)::int AS c FROM public.profiles WHERE id = ANY($1::uuid[])`, [[IDS.owner, IDS.partner]])).rows[0].c;
      const keptSub = (await db.query(`SELECT couple_id FROM public.push_subscriptions WHERE user_id = $1`, [IDS.owner])).rows[0];
      assert(keptProfiles === 2 && keptSub?.couple_id === null, 'Profiles preserved & push_subscriptions detached (couple_id = null)');

      // Both former users can immediately create new couple spaces!
      const newOwnerCouple = (await asUser(db, IDS.owner, (c) => c.query(`SELECT public.create_couple_space('New Owner Space', '2026-01-01') AS res`))).rows[0].res.couple.id;
      const newPartnerCouple = (await asUser(db, IDS.partner, (c) => c.query(`SELECT public.create_couple_space('New Partner Space', '2026-01-01') AS res`))).rows[0].res.couple.id;
      assert(Boolean(newOwnerCouple && newPartnerCouple && newOwnerCouple !== newPartnerCouple), 'Both users can immediately create new Couple Spaces');

      // Verify privilege lockdown (anon cannot execute delete/leave)
      await expectError(
        'anon blocked from delete_couple_space',
        () => asUser(db, null, (c) => c.query(`SELECT public.delete_couple_space($1, 'XOA')`, [newOwnerCouple]), 'anon'),
        /permission denied|42501/i
      );

      console.log(`\nSummary: ${failures === 0 ? 'ALL PASSED' : `${failures} FAILED`}`);
      if (failures > 0) process.exitCode = 1;
    } finally {
      await db.end().catch(() => {});
    }
  } finally {
    stopPg();
  }
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
