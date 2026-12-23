# BÁO CÁO KIỂM TOÁN TOÀN DIỆN & ỔN ĐỊNH HỆ THỐNG — COUPLEGAME

- **Repository:** `https://github.com/HuynhMinhThang-Mun/CoupleGame`
- **Branch audit:** `audit/pre-major-update-stabilization` (tách từ `origin/main` @ `6ce931c`)
- **Ngày thực hiện:** `2026-12-23`
- **Vai trò:** Senior QA Engineer, Full-stack Engineer, Game Systems Architect & Supabase Security Auditor
- **Trạng thái kết luận:** **`STABILIZED — READY FOR STAGING / LIVE 2-DEVICE TEST`**

> **Tóm tắt trung thực:**
> Toàn bộ 10 nhóm lỗi **P1/P2** tái hiện được trong mã nguồn, gameplay Demo, đồng bộ Realtime, bảo mật client và E2E đã được khắc phục kèm regression tests. Cả **2 bộ kiểm thử PostgreSQL 17 thật** (`embedded-postgres` local) áp dụng đủ **15/15 migrations** đều **PASS 100%** (zero unexpected grants, 38/38 RLS, concurrency race, fishing/minigame anti-cheat, notification outbox). **Chưa kết luận Web Push Live / Multiplayer 2 điện thoại thật là PASS** do chưa kiểm thử trên Supabase Staging & 2 thiết bị Android/iOS vật lý.

---

## 1. Kết quả kiểm thử trước & sau khi sửa

| Hạng mục | Baseline (`6ce931c`) | Sau ổn định (`audit/pre-major-update-stabilization`) |
| :--- | :--- | :--- |
| `npm run typecheck` | PASS (0 lỗi) | **PASS (0 lỗi)** |
| `npm run test:sql` (static) | PASS (38 bảng, 38 RLS, 15 migrations, 0 leak) | **PASS (38 bảng, 38 RLS, 15 migrations, 0 secret leaks)** |
| `npm run test` (Vitest) | 11 files / 79 tests passed | **12 files / 89 tests passed** (+10 regression tests) |
| `npm run build` (Vite + PWA) | PASS (114 precache, 5838.98 KiB) | **PASS (114 precache, 5845.99 KiB / 6144 KiB = 95.1%)** |
| `npm run test:e2e -- --workers=3` | **FAIL 3 / 18** (`pwa-and-responsive.spec.ts:101`) | **PASS 14 / 14** (4 skipped có chủ đích — chỉ chạy 1 lần ở `desktop-chrome`, 0 lỗi console/asset) |
| Real PG17 Core/Security/Concurrency | PASS (44/44) | **PASS (44/44)** |
| Real PG17 Notification Engine (`0015`) | ALL PASSED | **ALL PASSED** |
| Quét secret `dist/` | — | **0 secret nhạy cảm** (1 JWT duy nhất đã xác minh `role: anon`, `iss: supabase` từ `VITE_SUPABASE_ANON_KEY`) |

> **Ghi chú thay đổi chưa commit sẵn có:** Working tree khi bắt đầu audit có sẵn các file chưa commit của người dùng (`package.json`, `package-lock.json`, `.gitignore`, `playwright.config.ts`, `playwright.live.config.ts`, `.env.staging.example`, `scripts/staging/*`, `tests/e2e/live-smoke.spec.ts`, `src/lib/supabase.ts`, `tests/unit/supabaseUrl.test.ts`). Toàn bộ được giữ nguyên, không xóa hoặc ghi đè.

---

## 2. Kiến trúc & Đánh giá từng phân hệ

- **A. Auth & Couple Linking (PARTIAL — PG17 PASS, Live BLOCKED):**
  - Phát hiện & sửa **BUG-AUD-01 (P1)**: bổ sung đầy đủ luồng **`PASSWORD_RECOVERY`** (`updatePassword` + modal đổi mật khẩu mới trong `App.tsx`).
  - Phát hiện & sửa **BUG-AUD-02 (P1)**: kiểm tra `last_user_id` & `members` trước khi hydrate IndexedDB cache tránh lộ dữ liệu giữa 2 tài khoản trên cùng thiết bị.
  - Đã verify trên PG17: `pending_confirm` bị cô lập dữ liệu và chặn toàn bộ mutation RPC (`42501`).
- **B. Shared Pets (PARTIAL — Live BLOCKED):**
  - Phát hiện & sửa **BUG-AUD-05 (P1)**: chặn animation/âm thanh tắm giả trong `HouseScene` khi `bath_sponge_uses <= 0`.
  - Công thức suy giảm/hồi phục UTC khớp 100% server.
- **C. Shared Farm (PARTIAL — Live BLOCKED):**
  - Đồng bộ `getPlotUnlockCost` khớp SQL `0010` (`80 + max(0, idx - 3) * 65`).
  - 11/11 cây trồng khớp SQL `0012` (2 phút → 120 phút).
  - Trạm dụng cụ kéo thả & kiểm tra Silo đầy PASS trên 3 viewport E2E.
- **D. Livestock (PARTIAL — Live BLOCKED):**
  - Phát hiện & sửa **BUG-AUD-03 (P1)**: đồng bộ giá 6 loài vật nuôi trong `ANIMAL_META` (`140/220/390/480/520/600`), sửa nhãn `'Cho ăn (5 xu)'` lỗi thời thành `'Cho ăn (Cám Gà/Cám Bò)'`.
  - Phát hiện & sửa **BUG-AUD-04 (P1)**: `YardScene.onShutdown()` thiếu `this.dropVisuals.clear()` khiến mất toàn bộ trứng/sữa/len/thịt heo rơi trên sàn sau khi vào nhà rồi ra lại vườn.
- **E. Factory & Production Queue (PARTIAL — Live BLOCKED):**
  - Đối chiếu **15/15 công thức** giữa `catalogV3.ts` và SQL `0014` (`outputItemId`, `outputQty`, `durationSec` 20p–2h30p, `coinBonus`, `xpReward`, `ingredients`): **100% khớp**.
  - Phát hiện & sửa **BUG-AUD-06 (P1)**: Demo starter thiếu lúa mì khiến E2E FAIL sau v0.7.2.
- **F. Shop, Economy, Orders & Truck (PARTIAL — Live BLOCKED):**
  - Đối chiếu **14/14 công trình** (`0013` vs `placementGrid.ts`) & **8/8 decor sân** (`catalogV3.ts` vs SQL): **100% khớp**.
  - Đồng bộ 9 `DEMO_ITEMS.sell_price` bị lệch so với SQL.
  - PG17 xác minh `buy_item` duplicate `idempotency_key` chỉ trừ tiền đúng 1 lần.
- **G. Fishing (PARTIAL — PG17 PASS, Live BLOCKED):**
  - PG17 xác minh `record_fish_catch` bị khóa (`42501`), `reel_fishing_session` quá sớm bị chặn, song song 2 request chỉ 1 người thắng.
  - Bổ sung hủy phiên câu dở khi rời `YardScene` (`BUG-AUD-04`).
- **H. Home & Free Build (PARTIAL — PG17 PASS, Live BLOCKED):**
  - PG17 xác minh race 2 kết nối cùng đặt slot trống (`place_yard_decor`) bảo toàn tổng vật phẩm (không mất đồ/double-spend).
  - Thêm double-click guards trong `HouseScreen.tsx`.
- **I. Couple Space & Social (PARTIAL — PG17 PASS, Live BLOCKED):**
  - PG17 xác minh `submit_minigame_score` bị khóa, `minigame_challenges` deny-all, giới hạn cứng 5 lượt thưởng/ngày song song, trigger `messages` chặn sửa `id/body/stamp/sender_id/couple_id/created_at`.
  - Bổ sung Realtime `UPDATE` cho `messages`, `DELETE` cho `farm_animals`/`decorations`/`world_buildings`, và subscribe `diaries`/`couple_question_answers` (`BUG-AUD-07`).
- **J. Daily Activities & Time System (PASS unit/static, Live BLOCKED):**
  - `formatRelativeTimeVi` chuyển sang `getServerNowMs()` (`BUG-AUD-10`).
- **K. Offline & Persistence (PARTIAL — Live BLOCKED):**
  - Rollback optimistic cho `markNotificationRead`, `markAllNotificationsRead`, `markMessagesRead` (`BUG-AUD-08`).
- **L. Notification & Web Push (PARTIAL — PG17 PASS, Live Push BLOCKED):**
  - PG17 xác minh đầy đủ migration `0015` (outbox `push_deliveries` server-only, `SKIP LOCKED`, exponential retry, HTTP `410` auto-disable, chu kỳ reset cảnh báo pet, farm/animal/factory alerts không cần `auth.uid()`, quyền `EXECUTE` chặt chẽ).
  - **Chưa kiểm chứng gửi/nhận Push thật trên Android/iOS** (cần Vault secrets + `pg_cron`/`pg_net` + deploy `send-push` + thiết bị thật).
  - Ghi nhận **BUG-DB-01 (P2)**: nếu 2 tài khoản dùng chung 1 trình duyệt và bật Push không tắt trước khi đăng xuất, `upsert(..., { onConflict: 'endpoint' })` có thể đụng RLS của `push_subscriptions`.
- **M. UI, Responsive & PWA (PASS E2E 10 kích thước, thiết bị thật BLOCKED):**
  - Playwright E2E xác minh toàn bộ **10 kích thước** (`360×640`, `375×667`, `390×844`, `393×852`, `412×915`, `640×360`, `667×375`, `844×390`, `915×412`, `1280×800`), zero overflow, zero scroll trap, 1 canvas duy nhất, manifest/icons/SW hợp lệ.

---

## 3. Supabase Security & Migration Audit

- **38/38 bảng** trong schema `public` đều bật **Row Level Security (RLS)**.
- **0 hàm `SECURITY DEFINER` đang hoạt động** thiếu `SET search_path`.
- **0 unexpected function grants** cho `PUBLIC`, `anon`, `authenticated` (đã xác minh trực tiếp bằng PG17 `has_function_privilege`).
- **0 secret leak** trong `src/`, `public/`, và `dist/`.
- **Lưu ý timestamp migrations `0012–0015` (`20261224*`):** dù ngày audit là `2026-12-23`, thứ tự từ điển hoàn toàn chính xác (`0011 < 0012 < 0013 < 0014 < 0015`) và toàn bộ 15 file chạy sạch từ đầu trên PostgreSQL 17. **Không đổi tên file migration cũ đã phát hành.**

---

## 4. Rủi ro còn tồn đọng & Đề xuất trước đợt cập nhật lớn

1. **PWA Precache gần chạm trần 6 MiB (`BUG-PERF-01` — P3):** hiện `5845.99 KiB / 6144 KiB` (**95.1%**). Cần nén sprite PNG sang WebP trước khi thêm asset mới.
2. **Push trên thiết bị dùng chung 2 tài khoản (`BUG-DB-01` — P2):** nên bổ sung RPC additive hoặc tự deactivate endpoint khi đăng xuất.
3. **Kiểm thử Live trên Staging & 2 điện thoại thật:** thực hiện theo [LIVE_TEST_CHECKLIST.md](file:///d:/Couple/docs/audit-pre-major-update/LIVE_TEST_CHECKLIST.md).
4. **Dọn dead code (`BUG-CLEAN-01` — P3):** `src/game/core/localProgress.ts` không còn được import.
5. **CSP `'unsafe-eval'` (`BUG-SEC-01` — P3):** kiểm thử bỏ trên Cloudflare Pages Preview trước khi áp dụng chính thức.

---

## 5. Tài liệu bàn giao

- [FULL_AUDIT_REPORT.md](file:///d:/Couple/docs/audit-pre-major-update/FULL_AUDIT_REPORT.md)
- [BUG_TRACKER.md](file:///d:/Couple/docs/audit-pre-major-update/BUG_TRACKER.md)
- [TEST_MATRIX.md](file:///d:/Couple/docs/audit-pre-major-update/TEST_MATRIX.md)
- [FIX_CHANGELOG.md](file:///d:/Couple/docs/audit-pre-major-update/FIX_CHANGELOG.md)
- [LIVE_TEST_CHECKLIST.md](file:///d:/Couple/docs/audit-pre-major-update/LIVE_TEST_CHECKLIST.md)
