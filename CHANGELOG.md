# CHANGELOG — TOGETHER GARDEN

Mọi thay đổi quan trọng của dự án đều được ghi nhận tại đây.

## [0.1.0] - 2026-12-22

### Đã thêm
- Khởi tạo dự án **Together Garden** (React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Zustand + IndexedDB + Workbox PWA).
- Thiết kế toàn bộ cơ sở dữ liệu PostgreSQL trên Supabase gồm 30 bảng chuẩn hóa (`supabase/migrations/20261222000001_core_schema.sql`).
- Bật **Row Level Security (RLS)** cho toàn bộ 30/30 bảng và bucket `couple-media` (`20261222000002_rls_security.sql`).
- Xây dựng 23 PostgreSQL RPC `SECURITY DEFINER` xử lý giao dịch nguyên tử (`FOR UPDATE`), `idempotency_keys`, chống gian lận giờ máy chủ UTC (`20261222000003_game_rpcs.sql`).
- Seed catalog tiếng Việt & bật `supabase_realtime` tối giản (`20261222000004_seed_catalog.sql`).
- Supabase Edge Function gửi thông báo Web Push VAPID (`supabase/functions/send-push/index.ts`).
- Giao diện mobile-first đầy đủ 5 khu vực: Trang chủ, Thú cưng, Nông trại (Trồng trọt / Chuồng trại / Cửa hàng / Đơn hàng / Chế biến), Đôi ta (Tâm trạng / Hộp thư / Nhật ký / Hỏi đáp / Mini-game Lật Thẻ), Nhà chung (Bài trí / Nâng cấp / Kho đồ).
- Hệ thống đồ họa SVG gốc (`GameArt.tsx`) cho 6 loài thú cưng & phụ kiện.
- Hàng đợi ngoại tuyến IndexedDB, tự đồng bộ bù khi có mạng, banner cập nhật phiên bản PWA, hỗ trợ Light/Dark mode.
- Tự động sinh bộ icon PNG PWA (192, 512, maskable 512, apple-touch-icon 180) qua `scripts/generate-icons.mjs`.
- Kiểm thử: SQL security audit (`scripts/verify-sql-schema.mjs`), Vitest unit/integration tests, Playwright mobile/desktop E2E smoke tests.
- Tài liệu tiếng Việt đầy đủ (`README.md`, `PROJECT_STATUS.md`, `docs/DATABASE_ARCHITECTURE.md`, `docs/SETUP_AND_DEPLOY.md`, `docs/INSTALL_ANDROID_IOS.md`).
