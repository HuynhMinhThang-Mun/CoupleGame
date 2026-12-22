# PROJECT STATUS — TOGETHER GARDEN

Cập nhật lần cuối: `2026-12-23` (Phiên bản `0.4.0` — Hay Day-Inspired Cooperative Farm Core)

## 1. Đã hoàn thành trong workspace (v0.4.0)

- **Tài liệu nghiên cứu & audit**: `docs/HAYDAY_RESEARCH.md`, `docs/GAMEPLAY_ROADMAP.md`, `docs/PROJECT_AUDIT.md`.
- **Database Migration Additive (`supabase/migrations/20261223000007_hayday_farm_core.sql`)**:
  - **33 bảng / 33 bật RLS / 7 migrations** (giữ nguyên 100% 6 migration & dữ liệu cũ).
  - Bổ sung cây trồng **Ngô, Đậu nành, Mía**, thành phẩm nhà máy, decor sân vườn.
  - Thêm `farm_factories`, `factory_jobs` (queue đa slot UTC server), `fish_collection` + 6 RPC `SECURITY DEFINER` (`FOR UPDATE`, `idempotency_keys`).
  - Bật Realtime cho `farm_factories`, `factory_jobs`, `fish_collection`, `orders`.
- **Game World 2D Phaser (`YardScene` + `GameWorldScreen`)**:
  - 9 sprite mới (`prop_order_board`, `prop_delivery_truck`, `crop_corn`, `crop_soybean`, `crop_sugarcane`, `crop_radish`, `crop_tomato`, `crop_tulip`, `crop_pumpkin`).
  - **Bảng Đơn Hàng & Xe Tải Giao Hàng** có hoạt ảnh rời nông trại + còi xe.
  - **Hàng đợi sản xuất đa slot (2–5 ô)** đồng bộ Supabase RPC & Realtime (sửa triệt để lỗi lưu localStorage của v0.3.0).
  - Sửa bug stale closure `syncFarmAnimals`, hiển thị 11 loại cây theo % sinh trưởng, hỗ trợ camera **WASD / mũi tên**.
  - Hợp nhất **Cửa hàng & Mở rộng** 6 tab (`Hạt giống`, `Bán hàng`, `Vật nuôi`, `Nhà máy`, `Decor`, `Sổ cá`), Seed Picker mua hạt nhanh, badge `Đối phương Online`.

## 1b. Đã hoàn thành từ v0.2.0 – v0.3.0

- **Game Engine 2D thực sự (Phaser 4.3.0)**:
  - `src/game/core/` — Kiến trúc lõi (`GameEngine.ts` singleton chống tạo canvas trùng, `eventBus.ts` tách biệt Phaser/React, `worldConfig.ts`, `demoWorld.ts`, `types.ts`).
  - `src/game/scenes/` — `BootScene`, `PreloadScene`, `YardScene` (`1600×1120`), `HouseScene` (`1040×760`).
  - `src/game/pets/` — `PetEntity.ts` (11 trạng thái animation, sprite sheet 8 frame, shadow squash/stretch, particles, throttled broadcast) + `PetStateMachine.ts` (AI FSM tự nhiên).
  - `src/game/pathfinding/` — `NavigationGrid.ts` (A* 8 hướng, chống cắt góc, né elip/chữ nhật, line-of-sight smoothing).
  - `src/game/world/TerrainGenerator.ts` — Địa hình cỏ, đường cong liền mạch, ao nước hoa sen, nền gỗ/gạch nội thất.
  - `src/game/audio/SoundEngine.ts` — Âm thanh cozy Web Audio API.
  - `src/game/ui/GameWorldScreen.tsx` — React HUD nổi gọn, Interaction Wheel, chọn hạt giống/thức ăn, chuyển scene, chế độ Bài trí, âm thanh, chế độ tiết kiệm pin, zoom +/-.
- **Tài nguyên đồ họa 2D (`public/game-assets/`)**: 43 file PNG RGBA trong suốt (17 sprite AI hand-painted + 26 sprite đạo cụ/nội thất/cây trồng/VFX), ghi đầy đủ tại `ASSET_MANIFEST.md`.
- **Database & Backend (Supabase PostgreSQL)**:
  - Bảo toàn 100% 4 migration cũ (30 bảng, 30/30 RLS, 23 RPC `SECURITY DEFINER`, `idempotency_keys`, UTC server time).
  - Thêm migration bổ sung an toàn `supabase/migrations/20261222000005_world_persistence.sql` (cột `world_scene`, `world_x`, `world_y`, `facing`, `current_action` cho `pets`; `pos_x`, `pos_y`, `rotation`, `flipped` cho `decorations`; 2 RPC `save_pet_world_position`, `save_decoration_layout`).
- **Tài liệu mới & cập nhật**: `GAME_DESIGN.md`, `ASSET_MANIFEST.md`, `TEST_REPORT.md`, `CHANGELOG.md`, `README.md`, `PROJECT_STATUS.md`.
- **Bảo toàn ứng dụng cũ**: Toàn bộ màn hình Auth, Couple Link, Tổng quan, Thú cưng, Nông trại, Đôi ta, Nhà chung, Offline Queue, PWA Service Worker vẫn hoạt động nguyên vẹn.

## 2. Đã kiểm thử tự động thành công

- `npm run typecheck`: **0 lỗi**.
- `npm run test:sql`: **30 bảng, 30/30 bật RLS, 5 migrations, 0 rò rỉ secret**.
- `npm run test`: **5 test files / 22 tests passed**.
- `npm run build`: **Pass** (71 precache entries / 4089.55 KiB).
- `node scripts/qa-screenshot.mjs`: **Pass** (Desktop `1280×720`, HouseScene, Edit Mode, Mobile Portrait `390×844`, Mobile Landscape `844×390` — 0 lỗi console, ~78–80 FPS WebGL).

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
