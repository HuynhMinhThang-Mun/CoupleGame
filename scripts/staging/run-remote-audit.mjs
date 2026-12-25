/**
 * Strictly READ-ONLY PostgreSQL Security Audit for Staging / Production.
 *
 * Uses `BEGIN READ ONLY` so PostgreSQL itself rejects any accidental write.
 * Env var:
 *   AUDIT_DB_URL  — postgresql://... connection string (use a read-only role on Production!)
 *
 * Optional SSL control:
 *   AUDIT_PG_SSL=disable   (only for local non-TLS test servers)
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;
const dbUrl = process.env.AUDIT_DB_URL;

if (!dbUrl) {
  console.error('Missing AUDIT_DB_URL environment variable.');
  console.error('Example (PowerShell):');
  console.error('  $env:AUDIT_DB_URL="postgresql://user:pass@host:5432/postgres"');
  console.error('  npm.cmd run test:pg:audit');
  process.exit(1);
}

// Identify whether host matches .env.local VITE_SUPABASE_URL (purely for clear logging)
let targetLabel = 'remote';
try {
  const parsed = new URL(dbUrl);
  const envLocalPath = path.join(process.cwd(), '.env.local');
  if (fs.existsSync(envLocalPath)) {
    const line = fs
      .readFileSync(envLocalPath, 'utf8')
      .split(/\r?\n/)
      .find((l) => l.startsWith('VITE_SUPABASE_URL='));
    if (line) {
      const prodHost = new URL(line.slice('VITE_SUPABASE_URL='.length).trim()).hostname;
      const prodRef = prodHost.split('.')[0];
      if (prodRef && (parsed.hostname.includes(prodRef) || (parsed.username && parsed.username.includes(prodRef)))) {
        targetLabel = 'PRODUCTION (matched .env.local ref — READ-ONLY enforced)';
      }
    }
  }
  console.log(`Connecting READ-ONLY to ${parsed.hostname} [${targetLabel}] ...`);
} catch {
  console.error('Invalid AUDIT_DB_URL format.');
  process.exit(1);
}

const client = new Client({
  connectionString: dbUrl,
  ssl: process.env.AUDIT_PG_SSL === 'disable' ? false : { rejectUnauthorized: false },
  statement_timeout: 15000,
});

let failures = 0;

function check(ok, label, detail = '') {
  if (ok) {
    console.log(`  PASS  ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures++;
    console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function run() {
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');

    const ver = await client.query('select version() as v, current_database() as db, current_user as u');
    console.log(`  INFO  ${ver.rows[0].db} as ${ver.rows[0].u} | ${ver.rows[0].v.split(',')[0]}\n`);

    // 1. Function privilege audit
    const privRes = await client.query(`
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
    check(
      privRes.rows.length === 0,
      'Zero unexpected function grants (PUBLIC/anon/internal)',
      privRes.rows.length === 0
        ? '0 rows'
        : privRes.rows.map((r) => `${r.unexpected_grant}`).join(', ')
    );

    // 2. RLS audit
    const rlsRes = await client.query(`
      select tablename
      from pg_tables
      where schemaname = 'public' and rowsecurity = false
      order by 1;
    `);
    check(
      rlsRes.rows.length === 0,
      'All public tables have RLS enabled',
      rlsRes.rows.length === 0 ? '0 disabled' : rlsRes.rows.map((r) => r.tablename).join(', ')
    );

    // 3. Guard trigger
    const tgRes = await client.query(`
      select tgname, tgenabled
      from pg_trigger
      where tgrelid = 'public.messages'::regclass
        and tgname = 'tr_messages_guard_partner_update';
    `);
    check(
      tgRes.rows.length === 1 && tgRes.rows[0].tgenabled === 'O',
      'tr_messages_guard_partner_update enabled'
    );

    // 4. minigame_challenges deny-all policy
    const mgPol = await client.query(`
      select policyname, cmd, qual
      from pg_policies
      where schemaname = 'public' and tablename = 'minigame_challenges';
    `);
    check(
      mgPol.rows.length >= 1 && mgPol.rows.every((r) => String(r.qual).toLowerCase() === 'false'),
      'minigame_challenges deny-all policy',
      JSON.stringify(mgPol.rows)
    );

    // 5. Table count overview (read-only)
    const tblCount = await client.query(`
      select count(*)::int as cnt from pg_tables where schemaname = 'public';
    `);
    console.log(`  INFO  public tables: ${tblCount.rows[0].cnt}`);

    await client.query('ROLLBACK');
    console.log(`\nAudit finished with ${failures} failure(s).`);
    if (failures > 0) process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

run().catch((err) => {
  console.error('Audit failed:', err.message);
  process.exit(1);
});
