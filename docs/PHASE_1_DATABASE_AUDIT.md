# PHASE 1 — KIỂM TOÁN DATABASE & MIGRATION (DATABASE AUDIT)

Ngày kiểm toán: `2026-12-29`
Nhánh: `main` (HEAD trước Phase 1: `8c576bb`)
Phạm vi: Kiểm toán tĩnh toàn bộ **23 SQL migrations** trong `supabase/migrations/` và kiểm thử thực tế trên **PostgreSQL 17 local (`embedded-postgres`)**.
**KHÔNG** kết nối, **KHÔNG** sửa đổi và **KHÔNG** chạy migration lên Supabase Production (`ftfdsfxygqdesyfadjib`).

---

## 1. Kiểm kê Migrations (Thực tế: 23 files)

| # | File migration | Nội dung chính | Phá hủy dữ liệu (DROP/TRUNCATE)? |
|---|---|---|---|
| 01 | `20261222000001_core_schema.sql` | 30 bảng lõi, indexes, trigger `enforce_max_two_couple_members`, `handle_new_user` | Không |
| 02 | `20261222000002_rls_security.sql` | Bật RLS cho 30 bảng, policies ban đầu, storage bucket `couple-media` | Không |
| 03 | `20261222000003_game_rpcs.sql` | Các RPC gameplay & couple linking có `FOR UPDATE` + idempotency | Không |
| 04 | `20261222000004_seed_catalog.sql` | Seed catalog (`items`, `crops`, `recipes`, `couple_questions`) + bật Realtime 12 bảng | Không |
| 05 | `20261222000005_world_persistence.sql` | Tọa độ thế giới cho pet & decoration | Không |
| 06 | `20261222000006_fix_invite_pgcrypto.sql` | Sửa `search_path` / `pgcrypto` cho tạo/nhập mã ghép đôi | Không |
| 07 | `20261223000007_hayday_farm_core.sql` | 3 bảng `farm_factories`, `factory_jobs`, `fish_collection` + Realtime (`orders`) | Không |
| 08 | `20261223000008_milestone_2_3.sql` | Bảng `shared_memories`, co-op water synergy + Realtime | Không |
| 09 | `20261223000009_audit_stabilization.sql` | Sửa lỗi SQL audit (`record_fish_catch`, `perform_pet_action`, v.v.) | Không |
| 10 | `20261223000010_audit_security_fixes.sql` | 2 bảng `fishing_sessions`, `minigame_challenges`; advisory locks; khóa `pending_confirm`; siết RLS `is_active_couple_member`; khóa `record_fish_catch` & `submit_minigame_score`; trigger `messages` | Không |
| 11 | `20261223000011_hayday_overhaul_freebuild.sql` | Bảng `world_buildings` + Realtime; RPC `buy/place/store_world_building`; starter house decor | Không |
| 12 | `20261224000012_v07_gameplay_refinement.sql` | Silo/Barn capacity, `fishing_rod_uses`, `harvest_plot` hoàn đúng 1 hạt, `sync_pet_care_alerts`, cân bằng đơn hàng | Không |
| 13 | `20261224000013_v071_hardcore_economy_and_bath_sponge.sql` | `bath_sponge_uses`, cám chỉ chế biến ở Máy Xay Cám, nâng giá nâng cấp | Không |
| 14 | `20261224000014_v072_long_craft_timers_and_inputs.sql` | Thời gian nhà máy 20 phút – 2h30 & tăng nguyên liệu | Không |
| 15 | `20261224000015_notification_engine_and_push.sql` | Bảng `push_deliveries` (server-only outbox), background alert engine, metadata enrichment & guard update triggers, conditional `pg_cron`/`pg_net` | Không |
| 16 | `20261224000016_remove_pet_coins_and_delete_couple.sql` | Bỏ thưởng xu từ chăm pet, thêm `delete_couple_space` & `leave_couple_space`, cho phép partner cũ re-join | Không |
| 17 | `20261224000017_v073_hardcore_orders_and_inputs.sql` | Cân bằng kinh tế v0.7.3 *(Lưu ý: vô tình ghi đè `submit_minigame_score`, đã được khóa lại ở `0018`)* | Không |
| 18 | `20261225000018_live_audit_fixes.sql` | **Khóa lại** deprecated `submit_minigame_score`, đồng bộ giới hạn 3 lượt thưởng minigame/ngày (5–25 xu) | Không |
| 19 | `20261226000019_security_search_path_hardening.sql` | Ghim `SET search_path = public` cho 8 hàm non-SECURITY-DEFINER | Không |
| 20 | `20261226000020_register_push_subscription_rpc.sql` | RPC `register_push_subscription` an toàn cho thiết bị dùng chung | Không |
| 21 | `20261226000021_fix_world_bounds_2560x1760.sql` | Cập nhật giới hạn tọa độ `2560x1760` cho `place_world_building`, `save_decoration_layout`, `save_pet_world_position` | Không |
| 22 | `20261226000022_enable_realtime_and_2560_starters.sql` | Thêm `farms`, `diaries`, `couple_question_answers` vào `supabase_realtime`; chỉnh tọa độ starter `world_buildings` chưa đụng tới | Không |
| 23 | `20261228000023_realtime_replica_identity_full.sql` | Bật `REPLICA IDENTITY FULL` cho 5 bảng có filter DELETE (`diaries`, `farm_animals`, `decorations`, `world_buildings`, `couple_members`) | Không |

**Kết quả kiểm tra trùng lặp/mâu thuẫn/phá hủy:**
- `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`: **0** phát hiện trong toàn bộ 23 migrations.
- **1 lịch sử mâu thuẫn đã được vá:** Migration `0017` từng ghi đè `submit_minigame_score`, nhưng migration `0018` đã vô hiệu hóa và `REVOKE ALL` trở lại. Kiểm thử PostgreSQL 17 local xác nhận `authenticated` bị từ chối với lỗi `42501`.

---

## 2. Kiểm kê Bảng, RLS & Realtime (38 bảng, 38/38 RLS, 21 Realtime)

| Bảng (`public.*`) | RLS | Realtime | Ghi chú bảo mật / Quyền ghi |
|---|---|---|---|
| `achievements` | ON | - | SELECT: `is_active_couple_member`; ghi: RPC |
| `buildings` | ON | - | SELECT: `is_active_couple_member`; ghi: RPC |
| `couple_invites` | ON | - | SELECT: `is_active_couple_member` (`code_hash` SHA-256, không lưu plaintext); ghi: RPC |
| `couple_members` | ON | YES (FULL) | SELECT: `is_couple_member` (cho màn pending); max 2 bằng trigger; ghi: RPC |
| `couple_question_answers` | ON | YES | SELECT fair (chỉ thấy câu trả lời đối phương sau khi mình đã trả lời); INSERT self active |
| `couple_questions` | ON | - | Catalog read-only (`authenticated`) |
| `couples` | ON | YES | SELECT: `is_couple_member`; mọi giao dịch tiền/tài sản qua RPC `FOR UPDATE` |
| `crops` | ON | - | Catalog read-only (`authenticated`) |
| `daily_missions` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `decorations` | ON | YES (FULL) | SELECT: `is_active_couple_member`; ghi: RPC có advisory lock theo slot |
| `diaries` | ON | YES (FULL) | SELECT: active; INSERT/UPDATE/DELETE: `author_id = auth.uid()` + active |
| `factory_jobs` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `farm_animals` | ON | YES (FULL) | SELECT: `is_active_couple_member`; ghi: RPC |
| `farm_factories` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `farm_plots` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `farms` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `fish_collection` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `fishing_sessions` | ON | - | SELECT: `user_id = auth.uid()` + active; CSPRNG phía server tại thời điểm kéo cần |
| `game_events` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC / trigger |
| `idempotency_keys` | ON | - | SELECT: `user_id = auth.uid()`; ghi: RPC nội bộ |
| `inventories` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC (`_adjust_inventory`) |
| `inventory_transactions` | ON | - | Sổ cái kế toán kép; SELECT: active; ghi: RPC nội bộ |
| `invite_rate_limits` | ON | - | Deny-all (`using (false)`); RPC nội bộ chống dò mã |
| `items` | ON | - | Catalog read-only (`authenticated`) |
| `messages` | ON | YES | SELECT: active; INSERT self active; UPDATE chỉ partner & trigger khóa `id/couple_id/sender_id/created_at/body/stamp` |
| `minigame_challenges` | ON | - | Deny-all (`using (false)`); deck & điểm xác minh server-side |
| `minigame_sessions` | ON | - | SELECT: active; ghi: RPC xác minh server-side |
| `moods` | ON | YES | SELECT: active; INSERT/UPDATE: `user_id = auth.uid()` + active |
| `notifications` | ON | YES | SELECT/UPDATE: `recipient_id = auth.uid()`; trigger `tg_notifications_guard_update` chỉ cho sửa `is_read` |
| `orders` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `pet_actions` | ON | - | SELECT: `is_active_couple_member`; ghi: RPC |
| `pets` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `profiles` | ON | - | SELECT: `shares_couple_with(id)`; INSERT/UPDATE: `id = auth.uid()` |
| `push_deliveries` | ON | - | **0 policies + REVOKE ALL** từ `public, anon, authenticated` (server-only outbox) |
| `push_subscriptions` | ON | - | SELECT/manage: `user_id = auth.uid()`, `with check` khóa `couple_id` active; đăng ký qua RPC `0020` |
| `recipes` | ON | - | Catalog read-only (`authenticated`) |
| `shared_memories` | ON | YES | SELECT: `is_active_couple_member`; ghi: RPC |
| `world_buildings` | ON | YES (FULL) | SELECT: `is_active_couple_member`; ghi: RPC có advisory lock `_lock_world_layout` |

*Lưu ý:* Storage bucket `couple-media` là private (`public = false`) và policies dùng `is_active_couple_member` theo thư mục `<couple_id>/...`.

---

## 3. Kiểm thử Database Local (PostgreSQL 17 `embedded-postgres`)

| Script | Kết quả | Chi tiết xác minh |
|---|---|---|
| `npm run test:sql` | **PASS** | `38 tables, 38 RLS-enabled, 23 migrations, 0 secret leaks` |
| `npm run test:pg:local` | **PASS (52/52)** | Áp dụng sạch 23/23 migrations, 0 function grant thừa, 0 bảng thiếu RLS, race slot trang trí, idempotency trùng, bảo mật câu cá/minigame, cô lập `pending_confirm` & cross-couple, trigger `messages` |
| `node scripts/test-notification-engine-pg.mjs` | **PASS (ALL)** | Outbox skip/pending, `SKIP LOCKED`, exponential backoff, HTTP 410 auto-disable, background engine không cần `auth.uid()`, khóa quyền `push_deliveries` & internal functions |
| `node scripts/test-migration-0016-pg.mjs` | **PASS (ALL)** | 0 coin từ mọi hành động pet, `leave_couple_space`, `delete_couple_space` (xác nhận `XOA`), re-join partner cũ, chặn outsider/anon |

**Kiểm toán chỉ đọc trực tiếp Supabase Production (`ftfdsfxygqdesyfadjib`, 2026-12-29):**
- **Migrations:** **23/23** đã áp dụng (`20261222000001` – `20261228000023`), khớp 100% với repository.
- **RLS:** **38/38** bảng bật RLS (`rls_disabled_tables = 0`).
- **Quyền hàm:** **0** grant thừa cho `PUBLIC`/`anon`/hàm nội bộ; `submit_minigame_score` & `record_fish_catch` = **0** quyền cho `PUBLIC`/`anon`/`authenticated`.
- **Realtime & REPLICA IDENTITY:** **21/21** bảng subscribe nằm trong `supabase_realtime`; đủ **5/5** bảng DELETE filtered (`couple_members`, `decorations`, `diaries`, `farm_animals`, `world_buildings`) có `relreplident = 'f'` (`FULL`).
- **Background Engine & Push:** `pg_cron = true` (`tg-notification-engine` `* * * * *`, `tg-push-outbox-cleanup` `17 3 * * *`), `pg_net = true`, Edge Function `send-push` **`ACTIVE` v8** (`verify_jwt: false`), `push_deliveries`: `sent = 341`, `skipped = 1185`, **`failed = 0`, `dead = 0`**.
- **Supabase Security Advisor:**
  - `INFO` — `public.push_deliveries` không có policy (chủ đích: bảng server-only, đã `REVOKE ALL`).
  - `WARN` — `48` hàm `SECURITY DEFINER` cho `authenticated` (chủ đích kiến trúc, kiểm tra `_assert_active_couple_member`, `FOR UPDATE`, `search_path = public`).
  - `WARN` — `auth_leaked_password_protection` đang tắt (người dùng cân nhắc bật trên Supabase Dashboard → Auth → Password Security nếu gói hỗ trợ; tài liệu: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

---

## 4. Đồng bộ mâu thuẫn tài liệu đã phát hiện

| Tài liệu | Giá trị cũ / lệch | Thực tế repo (2026-12-29) |
|---|---|---|
| `README.md` | `15 migrations` | **23 migrations** (`0001`–`0023`) |
| `PROJECT_STATUS.md` | `2026-12-27`, `22 migrations`, `17 files / 127 tests`, hướng dẫn cũ liệt kê `0009..0012` cần chạy tay | **23 migrations**, **19 test files / 142 unit tests**, **52/52 PG local** |
| `AGENTS.md` | Có quy tắc cũ *"Automatic Migration Push to Production"* và *"Automatic Commit & Push"* | Đã cập nhật sang **quy trình 6 bước có kiểm duyệt thủ công** (không auto-push Production) |
| `src/lib/supabase.ts` | Gợi ý lỗi thiếu RPC ghi `0010 – 0020` | Đã sửa thành `0010 – 0023` |

---

## 5. Quy trình Migration chuẩn (6 bước) & Mẫu Rollback

1. Tạo file migration mới có timestamp trong `supabase/migrations/` (không sửa file đã áp dụng).
2. Chạy kiểm tra local: `npm run test:sql`, `npm run test:pg:local`, `node scripts/test-notification-engine-pg.mjs`, `node scripts/test-migration-0016-pg.mjs`.
3. Đánh giá tác động dữ liệu (bảng ảnh hưởng, lock, tương thích ngược, RLS/grant).
4. Viết kế hoạch rollback rõ ràng.
5. Trình bày SQL + kết quả test + tác động + rollback cho người dùng duyệt.
6. Chỉ người dùng (hoặc sau khi người dùng xác nhận rõ ràng) mới triển khai lên Production.

### Truy vấn chỉ đọc gợi ý cho người dùng tự kiểm tra Production
```sql
-- 1. Kiểm tra danh sách migrations đã áp dụng (kỳ vọng tới 20261228000023)
select version, name from supabase_migrations.schema_migrations order by version desc limit 10;

-- 2. Kiểm tra mọi bảng public đều bật RLS
select tablename, rowsecurity from pg_tables where schemaname = 'public' and rowsecurity = false;

-- 3. Kiểm tra deprecated submit_minigame_score không còn quyền authenticated/anon
select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in ('submit_minigame_score', 'record_fish_catch')
  and grantee in ('PUBLIC', 'anon', 'authenticated');

-- 4. Kiểm tra REPLICA IDENTITY FULL trên 5 bảng DELETE filtered
select relname, relreplident
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and relname in ('diaries','farm_animals','decorations','world_buildings','couple_members');
-- Kỳ vọng: relreplident = 'f' (FULL)
```
