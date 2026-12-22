# BÁO CÁO INDEPENDENT CODE REVIEW REMEDIATION — COUPLEGAME v0.5.1

- **Repository:** `https://github.com/HuynhMinhThang-Mun/CoupleGame`
- **Branch:** `audit/v0.5-stabilization` (base commit: `73f8bc8f0f6bac2316171235ae7ce8b2fbf137c1`)
- **Ngày thực hiện:** `2026-12-23`
- **Môi trường kiểm thử thực tế:** Windows (Node.js, Vitest, Playwright Chromium/WebKit/Android). **KHÔNG có** `psql`, `docker`, `supabase` CLI, `pg_ctl` hay biến môi trường Supabase Staging tách biệt trên máy.
- **Đánh giá trung thực:** **`NOT READY FOR PRODUCTION` (BLOCKED ON STAGING DB VERIFICATION)**

> **Lý do chưa thể kết luận Production-ready:**
> Toàn bộ mã nguồn client và migration vá lỗi additive `supabase/migrations/20261223000010_independent_review_remediation.sql` đã được hoàn thiện và vượt qua `typecheck`, `test:sql` (tĩnh), `vitest` (41/41), `build` và `playwright` (9/9). Tuy nhiên, theo quy định kiểm thử bắt buộc, **các kiểm thử PostgreSQL đồng thời, RLS cross-couple, `has_function_privilege`, fishing/minigame replay trên DB thật đều đang ở trạng thái `BLOCKED` do chưa có môi trường Supabase/PostgreSQL Staging riêng**. Không được coi regex/static test là bằng chứng SQL đã PASS.

---

## 1. Bảng tổng hợp Findings

| Mã | Mức độ | Hạng mục | Trạng thái | Ghi chú kiểm chứng |
| :--- | :---: | :--- | :---: | :--- |
| **REM-P1-01** | **P1** | Decoration concurrency (`place_decoration`, `save_decoration_layout`, `place_yard_decor`) | **FIXED — STAGING TEST BLOCKED** | Đã sửa bằng advisory lock theo slot + idempotency + sorted inventory pair lock trong `0010`. Chưa test 2 kết nối PostgreSQL song song. |
| **REM-P1-02** | **P1** | Fishing security (`record_fish_catch` → server-authoritative sessions & CSPRNG) | **FIXED — STAGING TEST BLOCKED** | Đã thêm `fishing_sessions` + `start_fishing_session` / `reel_fishing_session` / `cancel_fishing_session`; khóa cứng & thu hồi `record_fish_catch`; giữ nguyên bảng cân bằng `FISH_CATALOG`. |
| **REM-P1-03** | **P1** | Mini-game anti-cheat (`submit_minigame_score` → server-owned challenge & daily limit lock) | **FIXED — STAGING TEST BLOCKED** | Đã thêm `minigame_challenges` (RLS deny-all) + `start_minigame_session` / `flip_memory_pair` / `submit_minigame_session`; advisory lock giới hạn 5 lượt/ngày; khóa cứng `submit_minigame_score`. |
| **REM-P1-04** | **P1** | `pending_confirm` security (toàn bộ RPC `0003`–`0009` & RLS bảng riêng tư/storage) | **FIXED — STAGING TEST BLOCKED** | Đã chuyển mọi mutation RPC sang `_assert_active_couple_member`, giới hạn payload `get_couple_bootstrap` cho `pending_confirm`, siết RLS sang `is_active_couple_member` + `_safe_uuid` trên `couple-media`. |
| **REM-P2-01** | **P2** | Persistence (`HouseScene`, `YardScene`, `WorldSnapshot`, `signOut()` offlineQueue) | **VERIFIED (Unit) / PARTIAL (Live reload blocked)** | Đã hydrate & clamp `pos_x/pos_y/flipped` và `world_x/world_y/facing` cho nhà/sân (100% pass unit test). Đã bảo toàn `offlineQueue` tách theo `ownerUserId` khi `signOut()` và thêm cảnh báo UI ở `SettingsModal` & `CoupleLinkScreen`. |
| **REM-P2-02** | **P2** | Database permissions (`PUBLIC`/`anon`/`authenticated` EXECUTE) | **FIXED — STAGING TEST BLOCKED** | Phát hiện lỗi nghiêm trọng: `0003:1810` chỉ `REVOKE FROM anon` mà quên `PUBLIC`, khiến `authenticated` gọi trực tiếp được `_adjust_couple_economy`/`_adjust_inventory`. `0010` thu hồi toàn bộ app functions từ `PUBLIC, anon, authenticated` và chỉ cấp lại allowlist. |
| **REM-P2-03** | **P2** | Trigger bảo vệ `public.messages` | **FIXED — STAGING TEST BLOCKED** | `0009:52-68` thiếu kiểm tra `NEW.id IS DISTINCT FROM OLD.id` và `search_path`. `0010` chặn sửa `id`, `couple_id`, `sender_id`, `created_at` trên mọi UPDATE và chặn partner sửa `body`/`stamp`. |

---

## 2. Chi tiết từng Finding (Root Cause → Bản sửa → Test Case → Bằng chứng)

### REM-P1-01 — Decoration Concurrency
1. **Root cause:** `0003:1599-1644`, `0005:72-172`, `0007:624-689` và ngay cả bản đề xuất `0009:78-358` đều dùng `SELECT ... FROM public.decorations WHERE couple_id = ... AND room = ... AND slot_index = ... FOR UPDATE`. Khi **slot đang trống**, PostgreSQL khóa 0 dòng → 2 giao dịch đồng thời đều thấy `NOT FOUND`, cùng trừ kho/xu và lệnh `INSERT ... ON CONFLICT DO UPDATE` sau ghi đè lệnh trước (mất item/double-spend). Ngoài ra `_check_idempotency` chạy trước khi có lock → 2 request cùng `idempotency_key` đồng thời đều thực thi mutation. `save_decoration_layout` còn cho phép `slot_index` 0..11 với `room='garden'` (không khớp `0..7` của `place_yard_decor`) và không chặn `NULL`/`NaN` tọa độ.
2. **File & dòng:** `supabase/migrations/20261223000009_audit_stabilization.sql:78-358`, `0003_game_rpcs.sql:1599-1644`, `0005_world_persistence.sql:72-172`, `0007_hayday_farm_core.sql:624-689`.
3. **Bản sửa:** `supabase/migrations/20261223000010_independent_review_remediation.sql` thêm `_lock_idempotency(user_id, action_key)`, `_lock_decoration_slot(couple_id, room, slot_index)` (dùng `pg_advisory_xact_lock` + `hashtextextended`), `_lock_inventory_pair` (sắp xếp `item_id` chống AB/BA deadlock), validate `slot_index` (`0..7` cho `garden`, `0..11` cho phòng trong nhà), chặn `NULL`/`NaN`, trừ item mới trước rồi hoàn item cũ sau (rollback nguyên tử nếu thiếu kho/xu), trả thêm `refunded_item_id`/`refunded_item_qty` và cập nhật `useGameStore.ts` patch inventory khi nhận hoàn trả.
4. **Test case tái hiện trước sửa:** 2 session đồng thời gọi `place_yard_decor` vào slot trống `3` với 2 món khác nhau → mất 1 món/xu.
5. **Test case xác nhận sau sửa:** `scripts/staging/test_0010_remediation.sql` (Case A & Case B).
6. **Bằng chứng:** Unit check tĩnh PASS (`remediationV051.test.ts`); **PostgreSQL concurrent test: `TEST BLOCKED`** (thiếu Staging DB).

### REM-P1-02 — Fishing Security
1. **Root cause:** `0007:545-622` & `0009:516-603` cho client tự gửi `p_fish_id` & `p_size_cm`; cooldown 4s chỉ giảm tốc độ chứ không ngăn attacker chọn `fish_rong_sakura` 88 cm (+275 xu / +113 XP / achievement huyền thoại). Client (`YardScene.ts:1406`) tự gọi `rollRandomFish()`.
2. **File & dòng:** `0007_hayday_farm_core.sql:545-622`, `0009_audit_stabilization.sql:516-603`, `src/game/scenes/YardScene.ts:1394-1448`, `src/game/ui/GameWorldScreen.tsx:356-384`, `src/stores/useGameStore.ts:1507-1520`.
3. **Bản sửa:** Thêm bảng `public.fishing_sessions` (RLS chỉ user xem phiên của mình) và 3 RPC `start_fishing_session`, `reel_fishing_session`, `cancel_fishing_session` dùng CSPRNG `pgcrypto.gen_random_bytes` (`_csprng_unit()`). Loài cá/size/thưởng **chỉ được quay tại thời điểm reel** nên client không thể đọc trước để reroll; đánh dấu `status='reeled'` trước khi cộng thưởng; giữ nguyên 100% trọng số & thưởng của `FISH_CATALOG` (tổng trọng số x10 = `1013`). Vô hiệu hóa & thu hồi `EXECUTE` trên `record_fish_catch`. Client Live (`YardScene.ts`, `GameWorldScreen.tsx`, `useGameStore.ts`) đã chuyển sang luồng session; Demo giữ local roll.
4. **Test case tái hiện trước sửa:** Gọi `record_fish_catch(couple_id, 'fish_rong_sakura', 88, new_key)` → nhận 275 xu.
5. **Test case xác nhận sau sửa:** `scripts/staging/test_0010_remediation.sql` (Case C) + unit alignment check trong `remediationV051.test.ts`.
6. **Bằng chứng:** Unit check khớp catalog 100% (8 loài, tổng weight 101.3) & client bỏ gọi `record_fish_catch` PASS; **Staging DB replay/parallel test: `TEST BLOCKED`**.

### REM-P1-03 — Mini-game Anti-cheat
1. **Root cause:** `0003:1732-1780` & `0009:608-661` cho client gửi `p_score` trực tiếp và đếm `v_plays_today` không có lock → request song song vượt quá 5 lượt thưởng/ngày. `CoupleScreen.tsx:57-105` tự xáo bài và tự tính điểm.
2. **File & dòng:** `0003_game_rpcs.sql:1732-1780`, `0009_audit_stabilization.sql:608-661`, `src/components/screens/CoupleScreen.tsx:57-105`, `src/stores/useGameStore.ts:1562-1575`.
3. **Bản sửa:** Thêm bảng `public.minigame_challenges` (RLS **deny-all** `using (false)`, client không đọc được `deck_layout`). Thêm `start_minigame_session` (Fisher-Yates CSPRNG), `flip_memory_pair` (server giữ deck, đếm `moves_count`, tự tính điểm & cộng xu), `submit_minigame_session` (cho `love_quiz` dựa trên `couple_question_answers` thật; `harvest_catch` giới hạn theo thời gian tối thiểu 15s & tốc độ sự kiện — ghi chú: UI 2 game này chưa triển khai). Mọi tính toán lượt thưởng/ngày đều nằm trong `pg_advisory_xact_lock('tg:mg_daily:...')`. Khóa cứng & thu hồi `submit_minigame_score`. Cập nhật `CoupleScreen.tsx` dùng session máy chủ.
4. **Test case tái hiện trước sửa:** Gửi 6 request `submit_minigame_score(couple_id, 'memory_match', 200, key_i)` song song → nhận thưởng >5 lượt mà không chơi.
5. **Test case xác nhận sau sửa:** `scripts/staging/test_0010_remediation.sql` (Case D).
6. **Bằng chứng:** Client bỏ gọi `submit_minigame_score`, `typecheck` + `build` + `vitest` PASS; **Staging concurrent daily-limit test: `TEST BLOCKED`**.

### REM-P1-04 — `pending_confirm` Security (RPC + RLS)
1. **Root cause:** `0003`, `0005`, `0007`, `0008` dùng `_assert_couple_member` (cho phép `pending_confirm`) trên gần như toàn bộ mutation RPC (`buy_item`, `sell_item`, `harvest_plot`, `plant_crop`, `craft_recipe`, `fulfill_order`, `buy_farm_animal`, `interact_farm_animal`, `upgrade_building`, `daily_check_in`, `claim_mission_reward`, factory RPCs, `save_pet_world_position`, `generate_couple_invite`, `confirm_couple_member`, v.v.). Toàn bộ RLS trong `0002`, `0007`, `0008` (gồm `diaries`, `messages`, `pets`, `inventories`, `couple-media`) dùng `is_couple_member` (bao gồm `pending_confirm`).
2. **Phân loại RPC đã rà soát:**
   - **Được phép trước/khi `pending_confirm`:** `create_couple_space`, `join_couple_invite`.
   - **Read-only giới hạn khi `pending_confirm`:** `get_couple_bootstrap` (trả `pending_confirmation: true`, chỉ tên couple & profile tối thiểu `id/display_name/avatar_key`, che toàn bộ `coins/hearts/xp/bio/birthday` và trả `[]` cho mọi bảng riêng tư/gameplay; không gọi `_ensure_missions`/`_ensure_farm_factories`/`_sync_pet_stats_row`).
   - **Chỉ dành cho `active` members:** Toàn bộ 26+ mutation RPC (gồm `generate_couple_invite`, `confirm_couple_member`, `adopt_pet`, `perform_pet_action`, `update_pet_appearance`, `save_pet_world_position`, `unlock_farm_plot`, `plant_crop`, `tend_plot`, `harvest_plot`, `buy_item`, `sell_item`, `craft_recipe`, `fulfill_order`, `buy_farm_animal`, `interact_farm_animal`, `upgrade_building`, `place_decoration`, `save_decoration_layout`, `place_yard_decor`, `build_factory`, `upgrade_factory_slots`, `start_factory_job`, `collect_factory_job`, `daily_check_in`, `claim_mission_reward`, fishing/minigame session RPCs).
   - **Ngoại lệ giữ có chủ đích cho `CoupleLinkScreen`:** `couples` SELECT, `couple_members` SELECT và `profiles` SELECT (`shares_couple_with`) vẫn cho phép `pending_confirm` đọc header để hiển thị màn hình xác nhận ghép đôi.
3. **Bản sửa:** Trong `0010`, cập nhật toàn bộ RPC trên sang `_assert_active_couple_member` và chuyển toàn bộ RLS policy bảng riêng tư/gameplay + `storage.objects` (`couple-media` với `_safe_uuid`) sang `is_active_couple_member`.
4. **Test case xác nhận:** `scripts/staging/test_0010_remediation.sql` (Case E & Case F).
5. **Bằng chứng:** Static `test:sql` 36/36 bảng có RLS PASS; **Staging RLS/pending test: `TEST BLOCKED`**.

### REM-P2-01 — Persistence (`HouseScene`, `YardScene`, `signOut()`)
1. **Root cause:**
   - `HouseScene.ts` bỏ qua `decorations.pos_x/pos_y/flipped` và `pets.world_x/world_y/facing` khi tạo scene.
   - `YardScene.ts` bỏ qua `pets.world_x/world_y/facing`.
   - `src/types/game.ts` thiếu các trường spatial trên `Pet` & `Decoration`.
   - `useGameStore.ts:signOut()` gọi `resetLocalCache()` xóa luôn `offlineQueue` chưa đồng bộ mà không cảnh báo người dùng; `OfflineMutation` không gắn `ownerUserId` nên nếu giữ queue trên thiết bị dùng chung sẽ bị flush chéo tài khoản.
2. **Bản sửa:**
   - Thêm helper thuần `src/game/core/worldPersistence.ts` (`resolveFurniturePosition`, `resolvePetSpawnPosition`) với bounds clamping và fallback an toàn cho dữ liệu cũ (`null`/`undefined`/`NaN`).
   - Cập nhật `src/types/game.ts`, `HouseScene.ts`, `YardScene.ts`.
   - Cập nhật `src/lib/db.ts` (`clearSnapshotsAndMeta`, `clearOfflineQueueForUser`), `src/stores/useGameStore.ts` (gắn `ownerUserId`/`coupleId`, bỏ qua mutation của user khác trong `flushOfflineQueue`, bảo toàn `offlineQueue` khi `signOut()`).
   - Cập nhật `SettingsModal.tsx` & `CoupleLinkScreen.tsx` hiển thị cảnh báo/tùy chọn đồng bộ hoặc giữ hàng đợi trước khi đăng xuất.
3. **Bằng chứng:** 5 unit tests mới trong `tests/unit/remediationV051.test.ts` **PASS** (hydrate, clamp out-of-bounds, fallback legacy `null/NaN`, mismatch scene, `signOut()` giữ queue & xóa snapshot, cách ly theo `ownerUserId`). Kiểm thử reload trên DB Live: **`TEST BLOCKED`**.

### REM-P2-02 — Database Permissions (`PUBLIC` vs `anon` vs `authenticated`)
1. **Root cause:** `0003:1810` chỉ chạy `revoke all on all functions in schema public from anon;` — **bỏ sót `PUBLIC`**. Trong PostgreSQL, `authenticated` kế thừa quyền `EXECUTE` từ `PUBLIC` nên có thể gọi trực tiếp `public._adjust_couple_economy(...)` hoặc `public._adjust_inventory(...)` qua REST RPC! `0005` & `0008` thiếu REVOKE/GRANT; `0009:671-675` GRANT mà không REVOKE `PUBLIC, anon`.
2. **Bản sửa:** `0010` chạy vòng lặp `DO $$ ... $$` thu hồi `EXECUTE` từ `public, anon, authenticated` trên **tất cả hàm do app tạo trong `public`** (loại trừ hàm thuộc extension `deptype='e'`), đặt `alter default privileges in schema public revoke execute on functions from public, anon;`, rồi chỉ `GRANT EXECUTE ... TO authenticated` cho allowlist chính xác (client RPCs + 4 RLS predicate helpers `is_couple_member`, `is_active_couple_member`, `shares_couple_with`, `_safe_uuid`).
3. **Bằng chứng:** Script kiểm chứng `has_function_privilege` đã sẵn sàng tại `scripts/staging/test_0010_remediation.sql` (§1). **Chạy live trên Staging: `TEST BLOCKED`**.

### REM-P2-03 — `messages` Guard Trigger
1. **Root cause:** `0009:52-68` (`tg_guard_partner_message_update`) thiếu kiểm tra `new.id is distinct from old.id` và thiếu `set search_path = public`.
2. **Bản sửa:** `0010` chặn thay đổi `id`, `couple_id`, `sender_id`, `created_at` trên mọi UPDATE, và chặn partner thay đổi `body`/`stamp` (chỉ cho phép cập nhật trạng thái đọc `is_read`, `read_at`).
3. **Bằng chứng:** `scripts/staging/test_0010_remediation.sql` (Case G). **Chạy live trên Staging: `TEST BLOCKED`**.

---

## 3. Kết quả kiểm thử thực tế (Output Terminal)

| Lệnh | Kết quả | Chi tiết |
| :--- | :---: | :--- |
| `npm.cmd run typecheck` | **PASS** | 0 lỗi TypeScript |
| `npm.cmd run test:sql` | **PASS (static)** | `36 tables, 36 RLS-enabled, 10 migrations, 0 secret leaks` |
| `npm.cmd run test` (Vitest) | **PASS** | `7 passed (7)`, `41 passed (41)` (gồm 7 test mới trong `remediationV051.test.ts`) |
| `npm.cmd run build` | **PASS** | `1675 modules`, PWA precache `113 entries (5714.13 KiB)` |
| `npx.cmd playwright test` | **PASS** | `9 passed (8.9s)` (Desktop Chrome, Pixel 7 Android, iPhone 14 iOS) |
| Secret scan `dist/` | **PASS** | `0 hits` |
| PostgreSQL Staging Suite (`scripts/staging/test_0010_remediation.sql`) | **TEST BLOCKED** | Chưa có `psql`/`docker`/`supabase` CLI hoặc Staging DB riêng |

### Ảnh chụp UI kiểm chứng (Playwright Demo Mode)
- `test-results/v4-desktop-world.png` (`822,899 bytes`)
- `test-results/v4-mobile-world.png` (`1,388,050 bytes`)
- `test-results/v4-orders-modal.png` (`682,828 bytes`)
- `test-results/v4-factory-queue.png` (`677,577 bytes`)

---

## 4. Rollback Plan & Bước tiếp theo bắt buộc trước Production

1. Xem kế hoạch rollback chi tiết tại [ROLLBACK_0010.md](file:///d:/Couple/docs/audit-v0.5.1/ROLLBACK_0010.md).
2. **Quan trọng:** Migration `0010` cố ý khóa 2 RPC cũ `record_fish_catch` và `submit_minigame_score`. Khi triển khai, **phải deploy client v0.5.1 đồng thời hoặc ngay sau migration `0010`**.
3. **Danh sách việc cần làm trên Staging trước khi đánh giá Production-ready:**
   - Khởi tạo dự án Supabase Staging riêng (không dùng dữ liệu Production).
   - Chạy migrations `0001`–`0010` trên Staging sạch.
   - Chạy toàn bộ truy vấn & test concurrent/security/RLS trong `scripts/staging/test_0010_remediation.sql` (2 cặp đôi / 4 tài khoản thật).
   - Xác minh kết quả `has_function_privilege` trả **0 dòng vi phạm**.
   - Kiểm thử reload `HouseScene`/`YardScene` sau khi kéo thả nội thất và di chuyển thú cưng trên DB thật.
   - Kiểm thử `ROLLBACK_0010.md` trên Staging.
