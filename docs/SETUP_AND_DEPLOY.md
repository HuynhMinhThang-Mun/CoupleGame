# Hướng Dẫn Thiết Lập Backend & Triển Khai (100% Miễn Phí)

Thời gian thực hiện ước tính: **10–15 phút** (chỉ làm 1 lần).

## Bước 1 — Tạo dự án Supabase miễn phí

1. Truy cập **https://supabase.com** → đăng nhập (GitHub/Google) → bấm **New Project**.
2. Chọn Region gần Việt Nam nhất (ví dụ **Southeast Asia — Singapore**).
3. Đặt mật khẩu Database mạnh và lưu lại cẩn thận.
4. Đợi ~1 phút để dự án khởi tạo xong.

## Bước 2 — Chạy 4 file Migration tạo Database & Bảo mật

Vào **SQL Editor → New Query** trong Supabase Dashboard, lần lượt dán và bấm **Run** theo đúng thứ tự:

1. `supabase/migrations/20261222000001_core_schema.sql`
2. `supabase/migrations/20261222000002_rls_security.sql`
3. `supabase/migrations/20261222000003_game_rpcs.sql`
4. `supabase/migrations/20261222000004_seed_catalog.sql`

> **Mẹo cho cặp đôi riêng tư:** Vào **Authentication → Providers → Email**. Nếu muốn đăng ký xong vào chơi ngay không phải bấm link xác nhận email, bạn có thể tạm tắt **Confirm email** (hoặc giữ bật để tăng bảo mật).

## Bước 3 — Lấy 2 khóa công khai để gắn vào ứng dụng

Vào **Project Settings → API**:

- `Project URL` → dùng cho biến `VITE_SUPABASE_URL`
- `anon` / `public` key → dùng cho biến `VITE_SUPABASE_ANON_KEY`

> **Tuyệt đối không dùng** `service_role` key cho frontend!

### Chạy thử trên máy tính:
Sao chép `.env.example` thành `.env.local`, điền 2 giá trị trên rồi chạy:
```bash
npm run build
npm run preview
```

## Bước 4 — Triển khai lên Cloudflare Pages (miễn phí, có HTTPS)

1. Đẩy mã nguồn thư mục `d:\Couple` lên một repository GitHub **Private**.
2. Đăng nhập **https://dash.cloudflare.com** → **Workers & Pages → Create → Pages → Connect to Git**.
3. Chọn repository GitHub vừa tạo và cấu hình build:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Thêm **Environment variables** (Production):
   - `VITE_SUPABASE_URL` = Project URL của bạn
   - `VITE_SUPABASE_ANON_KEY` = anon public key của bạn
   - `VITE_VAPID_PUBLIC_KEY` = *(tùy chọn, xem Bước 5)*
5. Bấm **Save and Deploy**. Sau ~1 phút bạn sẽ có link HTTPS dạng `https://together-garden.pages.dev`.
6. Quay lại **Supabase → Authentication → URL Configuration**:
   - **Site URL**: điền link Cloudflare Pages của bạn (`https://...pages.dev`)
   - **Redirect URLs**: thêm `https://...pages.dev/**`

## Bước 5 — (Khuyến nghị) Bật thông báo đẩy Web Push & Background Engine

> Xem hướng dẫn đầy đủ và sơ đồ kiến trúc tại [docs/NOTIFICATION_ENGINE.md](NOTIFICATION_ENGINE.md).

1. Bật extensions trong Supabase Dashboard (**Database → Extensions**): `pg_cron`, `pg_net`, `supabase_vault`.
2. Chạy migration `supabase/migrations/20261224000015_notification_engine_and_push.sql` (sau các migration `0001`–`0014`).
3. Sinh cặp khóa VAPID miễn phí và webhook secret nội bộ:
   ```bash
   npx web-push generate-vapid-keys
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Lưu URL + webhook secret vào **Supabase Vault** (SQL Editor, thay bằng giá trị thật, không commit vào Git):
   ```sql
   select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'tg_supabase_url');
   select vault.create_secret('<PUSH_WEBHOOK_SECRET>', 'tg_push_webhook_secret');
   ```
5. Lưu secrets trên server Supabase & deploy Edge Function:
   ```bash
   supabase secrets set \
     VAPID_PUBLIC_KEY=<public> \
     VAPID_PRIVATE_KEY=<private> \
     VAPID_SUBJECT=mailto:ban@email.com \
     PUSH_WEBHOOK_SECRET=<SAME_PUSH_WEBHOOK_SECRET> \
     ALLOWED_ORIGINS=https://<your-app>.pages.dev,http://localhost:5173
   supabase functions deploy send-push --no-verify-jwt
   ```
6. Điền `VITE_VAPID_PUBLIC_KEY=<public>` vào Cloudflare Pages và redeploy.

## Bước 6 — Sao lưu & Khôi phục Database

- **Sao lưu định kỳ**: Supabase Dashboard → Database → Backups (hoặc dùng `pg_dump` miễn phí với chuỗi kết nối PostgreSQL từ Settings → Database).
- **Khôi phục**: Chạy lại 4 file migration trên project mới và import bản dump dữ liệu.
- **Không mất dữ liệu khi cập nhật frontend**: Toàn bộ tiến trình nằm trong PostgreSQL trên Supabase; việc redeploy Cloudflare Pages không ảnh hưởng tới tài khoản, thú cưng hay nông trại.
