# TEST REPORT — TOGETHER GARDEN

> Ngày kiểm thử: `2026-12-23`
> Branch: `audit/pre-major-update-stabilization` (base `origin/main` @ `6ce931c`)

## 1. Automated Verification

| Hạng mục | Lệnh | Kết quả |
| :--- | :--- | :--- |
| TypeScript Strict | `npm.cmd run typecheck` | **PASS** (0 lỗi) |
| SQL & Security Audit (static) | `npm.cmd run test:sql` | **PASS** (`38 tables, 38 RLS-enabled, 15 migrations, 0 secret leaks`) |
| Unit & Regression Tests | `npm.cmd run test` (Vitest) | **PASS** (`12 test files / 89/89 tests`, gồm 10 test mới trong `preMajorAuditRegression.test.ts`) |
| Production Build + PWA | `npm.cmd run build` | **PASS** (`dist/sw.js`, `114 precache entries / 5845.99 KiB`) |
| Playwright E2E (3 projects, 10 viewports) | `npm.cmd run test:e2e -- --workers=3` | **PASS** (`14 passed, 4 skipped, 0 failed`, 29.8s, 0 console errors, 0 asset 404s) |
| PostgreSQL 17 Local (Core/Security/Concurrency) | `npm.cmd run test:pg:local` | **PASS** (`44 passed, 0 failed` — toàn bộ 15 migrations) |
| PostgreSQL 17 Local (Notification Engine `0015`) | `node scripts/test-notification-engine-pg.mjs` | **PASS** (`ALL PASSED`) |

## 2. Sửa lỗi hồi quy phát hiện bởi Baseline E2E & Audit

- Baseline Playwright FAIL 3/18 ở `pwa-and-responsive.spec.ts:101` vì v0.7.2 tăng input `mill_chicken_feed` lên `4 wheat + 3 corn` trong khi Demo chỉ cấp `5 wheat` (sau khi giao Order 1 tốn `2 wheat` chỉ còn `3 wheat`). Đã sửa trong `demoWorld.ts` và thêm regression test.
- Chi tiết toàn bộ 10 nhóm lỗi đã sửa & các mục tồn đọng P2/P3 xem tại [docs/audit-pre-major-update/FULL_AUDIT_REPORT.md](docs/audit-pre-major-update/FULL_AUDIT_REPORT.md) và [docs/audit-pre-major-update/BUG_TRACKER.md](docs/audit-pre-major-update/BUG_TRACKER.md).

## 3. Phân biệt rõ phần đã verify vs chưa verify live

- **Đã verify tự động (Demo, Static, Unit, E2E & PG17 Local):** typecheck, SQL static check, 89/89 unit tests, production build + PWA, 14/14 E2E tests (0 fail), và cả 2 bộ PostgreSQL 17 local integration tests.
- **Chưa verify Live (`BLOCKED`):**
  - Hai thiết bị thật (Android/iOS) tương tác đồng thời trên Supabase Staging/Production.
  - Gửi/nhận Web Push nền khi đóng hẳn ứng dụng (yêu cầu Vault secrets, `pg_cron`/`pg_net`, deploy `send-push`, `VITE_VAPID_PUBLIC_KEY`).
  - Mất mạng 4G/Wi-Fi thật và tai thỏ / bàn phím ảo trên phần cứng thật.

Xem checklist kiểm thử thực tế tại [docs/audit-pre-major-update/LIVE_TEST_CHECKLIST.md](docs/audit-pre-major-update/LIVE_TEST_CHECKLIST.md).
