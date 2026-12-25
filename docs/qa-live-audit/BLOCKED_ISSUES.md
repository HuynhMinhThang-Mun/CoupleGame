# CÁC HẠNG MỤC BỊ CHẶN (`BLOCKED`) — TOGETHER GARDEN

- **Ngày kiểm toán:** `2026-12-25`
- **Branch:** `fix/live-gameplay-audit`

## 1. Hạng mục không thể kiểm thử Live trên Supabase do thiếu tài khoản test / giới hạn an toàn

| Phân hệ | Lý do BLOCKED | Mức độ thay thế đã xác minh |
| :--- | :--- | :--- |
| **Auth Live & Session Recovery** (Đăng ký, đăng nhập sai/đúng, quên mật khẩu gửi email thật, hết hạn session) | `.env.local` trỏ tới dự án Supabase thật (`ftfdsfxygqdesyfadjib.supabase.co`), `.env.staging.local` chưa điền `LIVE_E2E_EMAIL`/`LIVE_E2E_PASSWORD`. Không tạo user rác hoặc sửa dữ liệu thật trên Production. | Đã test live validation/UI trên `AuthScreen`; đã kiểm tra logic `PASSWORD_RECOVERY` qua unit test. |
| **Ghép đôi 2 tài khoản thật** (`CoupleLinkScreen` 2 phiên trình duyệt song song) | Cần 2 tài khoản test đã xác nhận email trên Staging. | Đã xác minh đầy đủ logic DB trên PostgreSQL 17 local (`test-migration-0016-pg.mjs` & `test:pg:local` Case E). |
| **Gameplay Live Supabase & Realtime 2 thành viên** (Pets, Farm, Livestock, Factories, Orders, Fishing, Couple Space, Daily Check-in, Offline sync bù thật) | Cần 2 tài khoản test đã ghép đôi trên Staging đã áp dụng đủ migrations `0001` → `0018`. | Đã test live toàn diện trên Desktop Chromium (Demo Mode) + xác minh RLS/concurrency/idempotency trên PostgreSQL 17 local. |
| **Web Push nền khi đóng hẳn ứng dụng** | `VITE_VAPID_PUBLIC_KEY` trong `.env.local` đang để trống; cần cấu hình VAPID keys, Vault secrets (`tg_supabase_url`, `tg_push_webhook_secret`), `pg_cron`/`pg_net` và deploy Edge Function `send-push`. | Đã xác minh outbox `push_deliveries`, `SKIP LOCKED`, retry backoff, HTTP `410` auto-disable & trigger background trên PostgreSQL 17 local (`test-notification-engine-pg.mjs` ALL PASSED). |

## 2. Migration SQL cần người dùng tự áp dụng (KHÔNG tự chạy trên Production)

Hãy sao lưu và áp dụng thử trên **Staging** trước, sau đó mới áp dụng lên **Production**:

- **`supabase/migrations/20261225000018_live_audit_fixes.sql`** *(QUAN TRỌNG — vá lỗ hổng bảo mật P0 của `0017`)*:
  1. Khóa lại hoàn toàn `public.submit_minigame_score` (trả `42501 DEPRECATED_RPC` và `REVOKE ALL FROM public, anon, authenticated`).
  2. Đồng bộ `start_minigame_session`, `flip_memory_pair`, `submit_minigame_session` sang giới hạn **v0.7.3**: tối đa `3 lượt thưởng/ngày`, `5..25 xu`.

*(Đảm bảo các migration trước đó `0016` và `0017` đã được áp dụng trước khi chạy `0018`.)*

## 3. Lưu ý về thay đổi chưa commit sẵn có của người dùng

Trong working tree trước khi bắt đầu audit đã có 12 file sửa/mới chưa commit (`.gitignore`, `package.json`, `package-lock.json`, `playwright.config.ts`, `tests/unit/supabaseUrl.test.ts`, `.env.staging.example`, `playwright.live.config.ts`, `scripts/staging/*`, `tests/e2e/live-smoke.spec.ts`).
- Toàn bộ được **giữ nguyên**, không bị xóa, ghi đè hay đưa vào commit của branch `fix/live-gameplay-audit`.
- Riêng `scripts/staging/run-local-pg-tests.mjs` (Case D) còn kỳ vọng giới hạn mini-game cũ là `5` lượt (trước v0.7.3). Sau khi áp dụng `0018`, bạn chỉ cần cập nhật số seed và kỳ vọng từ `5` → `3` khi commit bộ staging scripts.
