# CoupleGame — Production-Only Workflow & Auto-Push Migrations

## Environment Scope
- **Supabase Production:** `ftfdsfxygqdesyfadjib` (`CoupleGame's Project`) — the **only** database target for development, migrations, and verification.
- **Supabase Staging:** `eianfzopzfrrbplhjbfr` — do **not** use for development, testing, or migrations. Do **not** delete existing Staging projects or data.
- **Cloudflare Pages:** Production only. Do **not** create or deploy Preview/Staging environments, do **not** alter Production env vars, and do **not** run manual Cloudflare Production deploys unless explicitly requested. *(Note: pushing directly to `main` may trigger Cloudflare Pages' Git-connected Production build if enabled.)*
- **Git:** Stay on whichever branch is currently checked out (feature branch or `main`). Do **not** silently switch branches, merge into `main`, or overwrite unrelated uncommitted changes.

## Automatic Migration Push to Production
Whenever a **new** SQL migration is created in `supabase/migrations/`, automatically push it to Supabase Production (`ftfdsfxygqdesyfadjib`) using this exact sequence:

1. Never edit previously applied migrations; always create a new timestamped migration file.
2. Verify target project ref is strictly `ftfdsfxygqdesyfadjib` (never rely blindly on linked defaults if uncertain; pass `--remote=ftfdsfxygqdesyfadjib`).
3. Run static check: `node scripts/verify-sql-schema.mjs`.
4. Run dry-run: `supabase.cmd db push --remote=ftfdsfxygqdesyfadjib --dry-run` and confirm only the expected new migration(s) are queued.
5. Apply: `supabase.cmd db push --remote=ftfdsfxygqdesyfadjib --yes`.
6. Verify directly on Production via SQL: migration recorded in `supabase_migrations.schema_migrations`, RLS enabled on all `public` tables, zero unexpected function grants, deprecated `submit_minigame_score` remains revoked for `anon`/`authenticated`, and existing user/couple row counts are intact.
7. Commit and push only the new migration (and related task changes) to the active branch.

*(Note: On Windows PowerShell where `supabase.ps1`/`npm.ps1` are blocked by execution policy, invoke `C:\Users\minht\AppData\Local\Programs\nodejs\supabase.cmd` / `npm.cmd`.)*

## Automatic Commit & Push to GitHub
Whenever source code changes are made on the active branch (feature branch or `main`), automatically commit and push them to GitHub:

1. Run relevant verification first (`typecheck`, `test`, `test:sql`, and/or `build` as appropriate) — fix errors before pushing.
2. Stage **only** the files modified/created for the current task (never `git add -A` if unrelated uncommitted changes exist).
3. Double-check no secrets (`.env*.local`, `supabase/.temp/`, API/service_role/private keys) are staged.
4. Commit with a concise conventional commit message and run `git push origin <current-branch>` (never `--force` / `--force-with-lease`).
5. Report the resulting commit SHA and branch name/URL.

## Mandatory Stop-and-Ask Gates
Always pause and request explicit user confirmation **before** running any of the following on Production:
- `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or bulk `DELETE` / destructive data changes.
- Changes that could lose player progress, assets, or couple links.
- RLS or grant changes that could widen user data access.
- `supabase migration repair`, `supabase db reset`, `--include-all`, or any non-reversible history override.
- Any operation whose target project ref or Production impact is uncertain.

## Secrets & Security
- Never hardcode, print, or commit API keys, `service_role` keys, database passwords, or VAPID private keys.
- Treat `supabase/.temp/` and `.env*.local` as local-only configuration.
