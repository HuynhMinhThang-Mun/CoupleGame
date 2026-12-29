# CoupleGame — Safe Engineering Workflow & Agent Rules

## Environment Scope
- **Supabase Production:** `ftfdsfxygqdesyfadjib` (`CoupleGame's Project`) — Production database holding real player data. **Never** run migrations or destructive SQL automatically against Production.
- **Supabase Staging:** `eianfzopzfrrbplhjbfr` — Do **not** delete existing Staging projects or data; use only if explicitly instructed.
- **Local Verification DB:** PostgreSQL 17 via `embedded-postgres` (`npm run test:pg:local`, `node scripts/test-notification-engine-pg.mjs`, `node scripts/test-migration-0016-pg.mjs`) — primary safe target for testing SQL migrations, RLS, triggers, and concurrency.
- **Cloudflare Pages:** Production only. Do **not** run manual deploys, create Preview/Staging environments, or alter Production env vars unless explicitly requested. *(Note: pushing to `main` may trigger Cloudflare Pages' Git-connected Production build.)*
- **Git:** Stay on the currently checked-out branch. Do **not** silently switch branches, force-push, run `git reset --hard`, `git clean -fd`, or overwrite/discard uncommitted user changes.

## Architectural Guardrails (Immutable)
Preserve the current architecture unless the user explicitly directs a rewrite:
- **Pure 2D only** — do **not** convert to 2.5D, Isometric, or 3D.
- Keep **Phaser 4.3.0**, **React 19**, **TypeScript**, **Vite 6**, **Zustand**, **Supabase**, **PostgreSQL**, **IndexedDB**, and **PWA**.
- Do **not** replace the Game Engine, rewrite multiplayer from scratch, alter unrelated gameplay, or delete working features/assets.

## Controlled Migration Workflow (6 Steps — NO Auto-Push to Production)
Whenever a **new** SQL migration is required in `supabase/migrations/`:

1. **Create migration:** Never edit previously applied migrations; create a new timestamped `.sql` file.
2. **Local SQL & DB tests:** Run `npm run test:sql`, `npm run test:pg:local`, and any relevant `scripts/test-*-pg.mjs` script on local PostgreSQL 17.
3. **Assess data impact:** Document affected tables, locks, row counts, RLS/grant changes, and whether the migration is purely additive.
4. **Write rollback plan:** Include exact SQL steps to safely revert or disable the change.
5. **Present to user for review:** Share the SQL, verification results, impact, and rollback steps.
6. **User approves & executes:** Only the user (or the agent **after explicit confirmation in the current turn**) may run `supabase db push` or apply SQL on Production (`ftfdsfxygqdesyfadjib`).

*(Note: On Windows PowerShell where `npm.ps1`/`supabase.ps1` may be blocked by execution policy, use `C:\Users\minht\AppData\Local\Programs\nodejs\npm.cmd` / `supabase.cmd`.)*

## Verification & Git Rules
1. Run relevant checks after every code change (`npm run typecheck`, `npm run test:sql`, `npm run test`, `npm run build`, and `npm run test:e2e` as appropriate). Fix root causes before reporting completion.
2. Never modify tests solely to force PASS without fixing the underlying issue.
3. Do **not** auto-commit or auto-push to `main` / Production-connected branches unless explicitly requested by the user.
4. Stage **only** task-related files (never `git add -A` when unrelated uncommitted changes exist).
5. Never skip reporting unverified checks (e.g., physical 2-device tests or live Production checks).

## Mandatory Stop-and-Ask Gates
Always pause and request explicit user confirmation **before** running any of the following:
- Any Production migration (`supabase db push`, SQL Editor writes) or Production deployment.
- `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or bulk `DELETE` / destructive data changes.
- Operations that could lose player progress, assets, currencies, or couple links.
- RLS or grant changes that could widen user data access.
- `supabase migration repair`, `supabase db reset`, `--include-all`, or any history override.
- Any operation whose target project ref or Production impact is uncertain.

## Secrets & Security
- Never hardcode, print, or commit API keys, access tokens, `service_role` keys, database passwords, or VAPID private keys.
- Treat `supabase/.temp/` and `.env*.local` as local-only configuration.
- Frontend (`src/`, `public/`) may only reference `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_VAPID_PUBLIC_KEY`.
