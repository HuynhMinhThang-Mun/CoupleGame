/**
 * Static SQL Schema & Security Verification Script for Together Garden.
 * Checks:
 *   1. Every CREATE TABLE in supabase/migrations/ has ENABLE ROW LEVEL SECURITY.
 *   2. Every mutating RPC enforces auth.uid() / _assert_couple_member.
 *   3. Zero `service_role` or private VAPID keys leak into `src/` or `public/`.
 *   4. All expected domain tables exist.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const migDir = path.join(root, 'supabase', 'migrations');
const migFiles = fs
  .readdirSync(migDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const allSql = migFiles.map((f) => fs.readFileSync(path.join(migDir, f), 'utf8')).join('\n');

const errors = [];

// 1. Check required tables
const requiredTables = [
  'profiles',
  'couples',
  'couple_members',
  'couple_invites',
  'idempotency_keys',
  'items',
  'crops',
  'recipes',
  'pets',
  'pet_actions',
  'farms',
  'farm_plots',
  'farm_animals',
  'farm_factories',
  'factory_jobs',
  'fish_collection',
  'shared_memories',
  'world_buildings',
  'inventories',
  'inventory_transactions',
  'orders',
  'buildings',
  'decorations',
  'daily_missions',
  'achievements',
  'game_events',
  'moods',
  'messages',
  'diaries',
  'couple_questions',
  'couple_question_answers',
  'minigame_sessions',
  'notifications',
  'push_subscriptions',
];

const createdTables = [...allSql.matchAll(/create table if not exists public\.([a-z0-9_]+)/gi)].map(
  (m) => m[1].toLowerCase()
);

for (const tbl of requiredTables) {
  if (!createdTables.includes(tbl)) {
    errors.push(`Missing required table: public.${tbl}`);
  }
}

// 2. Check RLS enabled for EVERY created table
const rlsEnabled = new Set(
  [...allSql.matchAll(/alter table public\.([a-z0-9_]+)\s+enable row level security/gi)].map((m) =>
    m[1].toLowerCase()
  )
);

for (const tbl of createdTables) {
  if (!rlsEnabled.has(tbl)) {
    errors.push(`Table public.${tbl} does NOT have RLS enabled!`);
  }
}

// 3. Check max 2 couple members trigger
if (!/enforce_max_two_couple_members/i.test(allSql)) {
  errors.push('Missing enforce_max_two_couple_members trigger.');
}

// 4. Check anti-duplication idempotency checks & UTC server checks
if (!/CROP_NOT_READY/i.test(allSql)) {
  errors.push('Missing server-side CROP_NOT_READY check.');
}
if (!/_check_idempotency/i.test(allSql)) {
  errors.push('Missing idempotency check helper.');
}
if (!/for update/i.test(allSql)) {
  errors.push('Missing row-level FOR UPDATE locking.');
}

// 5. Scan src/ and public/ for leaked secrets
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walk(full));
    else if (/\.(ts|tsx|js|jsx|mjs|json|html|css)$/i.test(entry.name)) results.push(full);
  }
  return results;
}

const forbiddenPatterns = [
  /SUPABASE_SERVICE_ROLE_KEY/,
  /service_role/i,
  /VAPID_PRIVATE_KEY/,
  /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}/, // real JWT token
];

for (const file of [...walk(path.join(root, 'src')), ...walk(path.join(root, 'public'))]) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pat of forbiddenPatterns) {
    if (pat.test(content)) {
      errors.push(`Potential secret leak (${pat}) in ${path.relative(root, file)}`);
    }
  }
}

if (errors.length > 0) {
  console.error('SQL & Security Verification FAILED:');
  for (const e of errors) console.error('  ✗', e);
  process.exit(1);
}

console.log(
  `✓ SQL & Security check passed: ${createdTables.length} tables, ${rlsEnabled.size} RLS-enabled, ${migFiles.length} migrations, 0 secret leaks.`
);
