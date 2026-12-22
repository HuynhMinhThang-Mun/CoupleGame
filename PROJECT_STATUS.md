# PROJECT STATUS — TOGETHER GARDEN

Cập nhật lần cuối: `2026-12-22`

## 1. Đã hoàn thành trong workspace

- **Kiến trúc & Dự án**: React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Zustand + IndexedDB (`idb`) + `vite-plugin-pwa` (Workbox `injectManifest`), cấu trúc sẵn sàng đóng gói **Capacitor** (`capacitor.config.ts`, `src/platform/adapter.ts`).
- **Git**: Đã khởi tạo repository độc lập tại `d:\Couple`.
- **Database & Backend (Supabase PostgreSQL)**:
  - `supabase/migrations/20261222000001_core_schema.sql` — 30 bảng chuẩn hóa, index, trigger `updated_at`, trigger khóa cứng tối đa **2 thành viên / Couple Space**.
  - `supabase/migrations/20261222000002_rls_security.sql` — Bật RLS cho 30/30 bảng, cách ly hoàn toàn giữa các cặp đôi, bảo vệ bucket ảnh `couple-media`, giấu câu trả lời đối phương đến khi cả hai cùng trả lời.
  - `supabase/migrations/20261222000003_game_rpcs.sql` — 23 PostgreSQL RPC `SECURITY DEFINER` có khóa dòng `FOR UPDATE`, `idempotency_keys` chống cộng/trừ 2 lần, tính thời gian cây lớn/sản xuất & suy giảm chỉ số thú cưng 100% theo **UTC máy chủ**.
  - `supabase/migrations/20261222000004_seed_catalog.sql` — Dữ liệu catalog tiếng Việt (hạt giống, nông sản, vật nuôi, công thức chế biến, thức ăn, phụ kiện, nội thất, câu hỏi đôi) + cấu hình `supabase_realtime`.
  - `supabase/functions/send-push/index.ts` — Edge Function gửi Web Push VAPID, tự dọn subscription hết hạn (404/410).
- **Frontend PWA đầy đủ**:
  - Màn hình Setup trung thực khi chưa gắn khóa Supabase (không dùng backend giả).
  - Auth (Đăng nhập / Đăng ký / Quên mật khẩu / Hồ sơ cá nhân) & Ghép đôi mã 6 số + xác nhận 2 chiều.
  - Shared Pets (6 loài SVG gốc, màu lông, phụ kiện, 5 thao tác chăm sóc, hiển thị decay UTC).
  - Shared Farm (16 ô đất, 8 loại cây, 6 loài vật nuôi, Cửa hàng Mua/Bán, Đơn hàng NPC, Chế biến).
  - Shared Home (3 phòng bài trí, 5 công trình nâng cấp, Kho đồ chung).
  - Couple Space (Đếm ngày yêu, tâm trạng, hộp thư, nhật ký, hỏi đáp đôi, mini-game Lật Thẻ).
  - Offline Queue (IndexedDB), kênh Realtime gộp duy nhất, Service Worker, PWA Manifest, 4 file PNG icon tạo tự động, Light/Dark mode, thông báo cập nhật phiên bản.
- **Tài liệu**: `README.md`, `CHANGELOG.md`, `docs/DATABASE_ARCHITECTURE.md`, `docs/SETUP_AND_DEPLOY.md`, `docs/INSTALL_ANDROID_IOS.md`.

## 2. Đã kiểm thử tự động thành công

- `npm run typecheck` (`tsc --noEmit`): **0 lỗi**.
- `npm run test:sql` (`scripts/verify-sql-schema.mjs`): **30 bảng, 30/30 bật RLS, 4 migration, 0 rò rỉ secret**.
- `npm run test` (`vitest run`): **3 test files / 11 tests passed** (server UTC clock offset anti-cheat, pet decay/recovery & auto-wake, IndexedDB snapshot cache & FIFO offline queue, idempotency uniqueness, React components).
- `npm run build`: **Pass** — các màn hình tách lazy chunk nhỏ (7.6–16.4 KB raw), `dist/sw.js` & `dist/manifest.webmanifest` sinh thành công (24 precache entries / 785 KiB).
- `npx playwright test`: **6/6 passed** (Android Pixel 7, iOS iPhone 14, Desktop Chrome — 0 lỗi console, 0 tràn ngang, manifest/icon/SW hợp lệ).

## 3. Cần tài khoản hoặc thao tác thủ công của bạn

- Tạo 1 dự án **Supabase Free** (chạy 4 file SQL migration, lấy `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`).
- Tạo 1 project **Cloudflare Pages Free** (kết nối repo Git hoặc upload thư mục `dist/` sau khi điền 2 biến môi trường trên) để nhận link HTTPS công khai.
- (Tùy chọn) Tạo cặp khóa VAPID miễn phí để bật thông báo đẩy nền Web Push (`supabase secrets set` + `supabase functions deploy send-push`).

## 4. Chưa hoàn thành / Hạn chế hiện tại

- **Chưa triển khai URL live công khai** do chưa có tài khoản/khóa Supabase và Cloudflare của bạn.
- **Kiểm thử E2E hai tài khoản thật trên PostgreSQL thật** (chơi đồng thời, RLS cross-couple live, reconnect mạng 4G/Wi-Fi trên thiết bị vật lý, iOS Home Screen push thực tế) chỉ thực hiện được sau khi bạn gắn dự án Supabase thật.
- **Upload ảnh nhật ký** (Storage bucket `couple-media` + RLS đã cấu hình trong SQL, chưa mở nút chọn ảnh trên UI để giữ dung lượng bản v0.1 gọn nhẹ).
- **Mini-game thứ 2 & 3** (`harvest_catch`, `love_quiz`) đã hỗ trợ ở backend RPC, hiện UI đã triển khai trước **Lật Thẻ Khu Vườn (`memory_match`)**.
- **Đóng gói APK/IPA bằng Capacitor**: đã chuẩn bị sẵn `capacitor.config.ts` và adapter layer, chưa sinh project native Android/iOS theo đúng yêu cầu giai đoạn đầu.
