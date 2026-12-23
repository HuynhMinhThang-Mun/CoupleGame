# CHANGELOG — TOGETHER GARDEN

Mọi thay đổi quan trọng của dự án đều được ghi nhận tại đây.

## [0.8.0-alpha] - 2026-12-24 — 2.5D Isometric World Overhaul (`feat/2.5d-isometric-world-overhaul`)

### Kiến trúc 2.5D & Hệ thống tọa độ
- Thêm **`src/game/core/isometricCoords.ts`** (thuần TypeScript, 100% unit-testable): `cartesianToIsometric()`, `isometricToCartesian()`, `worldToScreen()`, `screenToWorld()`, `worldToIsoTile()`, `isoTileToWorld()`, `snapToIsoGrid()`, `computeIsoDepth()`, `isEntityBehindOccluder()`, `DEPTH_LAYERS` và lớp tương thích dữ liệu cũ (`legacyToLogical()` / `logicalToLegacy()`) bảo toàn nguyên vẹn `world_x`/`world_y` trên Supabase.
- Nâng cấp **`src/game/world/TerrainGenerator.ts`**: lưới cỏ Isometric 2:1, bậc đồi phía Bắc, sàn gỗ **Pet Spa Deck** nâng nổi, quảng trường **Artisan Plaza** lát gạch kim cương Isometric, thềm ruộng **Farm Garden Bed Terrace** viền gỗ dày có cọc góc, hồ sen khoét sâu có gờ đất & viền bọt nước, vệt nắng xiên trong `HouseScene`.
- Nâng cấp **`YardScene.ts`**: lưới kim cương Isometric khi bật chế độ `Sắp xếp`, depth sorting theo chân tiếp đất kèm tie-breaker ngang, **occlusion fade** tự động khi thú cưng đi phía sau cây cao/nhà chính/kho/bảng đơn/quầy hàng.

### Tài nguyên vẽ tay 3/4 Isometric (20 assets mới/nâng cấp)
- Tách riêng **`dog_sheet.png`** (cún tai cụp kem-mật mới) và **`shiba_sheet.png`** (Shiba Inu tai nhọn đuôi xoăn) — cả **6 loài** có hình dáng tách biệt hoàn toàn.
- Nâng cấp sprite màu nước 3/4 đồng bộ (`prop_delivery_truck`, `prop_barn_storage`, `plot_dry`, `plot_wet`, `plot_locked`, `prop_order_board`, `prop_farm_tool_station`, `prop_food_bowl`, `prop_water_bowl`, `prop_pet_bed`, `prop_ball`, `prop_scratch_post`, `prop_picnic`, `furn_sofa`, `furn_bed`, `furn_table`, `furn_wardrobe`, `furn_lamp`, `furn_kitchen`).
- Bổ sung script tái tạo **`scripts/process-2.5d-assets.mjs`**.

### Đồng bộ Thú cưng, Phụ kiện & AI tính cách
- Thêm **`src/game/pets/petPersonality.ts`** làm nguồn dữ liệu duy nhất cho cả Phaser 4 và React Studio: sprite sheet, tốc độ, tỷ lệ, điểm neo phụ kiện, bảng màu và trọng số AI riêng cho 6 loài (`dog`, `shiba`, `cat`, `bunny`, `panda`, `fox`).
- Thay thế SVG phẳng trong `PetAvatar` (`GameArt.tsx`) bằng **cùng bộ sprite sheet 2.5D có hoạt ảnh** như trong vườn/nhà.
- Chuyển phụ kiện (`acc_bow_pink`, `acc_scarf_mint`, `acc_crown_gold`) sang vector đồng nhất đa nền tảng trên cả `PetEntity` (Phaser Graphics) và `PetAvatar` (inline SVG).
- Nâng cấp **`PetStateMachine.ts`** với hồ sơ tính cách theo loài, tìm bồn tắm khi bẩn, và phản ứng đi theo người chơi (`follow_player`) đối với `dog`/`shiba`.
- Nâng cấp **`PetsScreen.tsx`** thành khu chăm sóc **Pet Interactive Studio** có đạo cụ tương tác trực tiếp (bát ăn, bóng, bồn tắm, nệm ngủ), xem tính cách loài và chọn phụ kiện trong modal tùy chỉnh.

### Tối ưu PWA & Kiểm thử
- Loại `game-assets/sprites/**` và `game-assets/pets/**` khỏi install-time precache (`vite.config.ts`), bổ sung runtime `CacheFirst` route `/game-assets/` trong `src/sw.ts` để giữ gói cài đặt nhẹ dưới giới hạn 6 MiB nhưng vẫn lưu offline bền vững sau lần tải đầu.
- Bổ sung bộ test **`tests/unit/isometric25d.test.ts`** (13 tests) và cập nhật `tests/unit/gameArt.test.tsx`.
- Tài liệu mới: `docs/2.5D_WORLD_ARCHITECTURE.md`, `docs/2.5D_ASSET_PIPELINE.md`, `docs/2.5D_QA_REPORT.md`.

## [0.6.0] - 2026-12-23 — Hay Day Gameplay Overhaul (P0–P3)

### P0 — Sửa lỗi lưu vị trí nội thất & thú cưng chuyển scene
- **Nội thất `HouseScene`**: Ánh xạ đầy đủ **9/9 món nội thất di chuyển được** (`HOUSE_DB_ITEM_MAP`) với `slot_index` duy nhất; bổ sung **Lật ngang / Xoay 90° / Khôi phục mặc định**; rollback tự động nếu lưu lỗi; chỉ báo thành công sau khi server xác nhận (`decoration:saveResult`); lưu đầy đủ cả ở Demo Mode.
- **Thú cưng `YardScene ↔ HouseScene`**: Sửa bug nghiêm trọng Phaser 4.3.0 (`this.sys.isActive()` trả `false` khi chuyển scene qua fade khiến `applySnapshot()` bỏ qua spawn thú cưng — thay bằng `isShuttingDown || isTransitioning`). Thêm checkpoint trước khi chuyển scene, định kỳ trong `HouseScene`, trên `pagehide`/`onShutdown`; tự mở lại đúng scene đã lưu khi reload (`resolveInitialWorldScene`).

### P1 — Trồng trọt kéo thả & 4 chuồng chăn nuôi riêng biệt
- **Drag-to-Farm Toolbar** (`Chọn | Gieo | Gặt | Tưới | Cám gà | Cám bò`): kéo thả gieo/gặt/tưới liên tiếp không xung đột kéo camera trên Desktop & Mobile; hiệu ứng vật phẩm bay vào rổ kho; hoàn hạt giống khi thu hoạch chống kẹt game.
- **4 chuồng vật nuôi riêng biệt** (`chicken_coop`, `cow_pasture`, `sheep_pasture`, `pig_pasture`): hàng rào, nền, nhãn trạng thái riêng (`Trống`, `Đói`, `Đang tạo`, `Sẵn sàng`), vật nuôi đi dạo đúng khu vực, kéo thả cho ăn theo đúng loại cám; bổ sung **Thịt Heo (`prod_pork`)**.

### P2 — Hệ thống xây dựng & di chuyển công trình tự do
- Thêm **`src/game/core/placementGrid.ts`** (lưới 32px, xoay footprint, kiểm tra chồng lấn / ngoài map / ao / nhà / ruộng).
- Thêm **tab `Xây dựng` + Kho xây dựng + Ghost Placement Preview** (khung xanh/đỏ, Xoay/Lật/Cất kho/Hủy/Đặt ngay) và chế độ **`Sắp xếp`** cho phép di chuyển mọi chuồng, nhà máy và decor; tự tái tính `NavigationGrid` & dời vật nuôi theo chuồng.

### P3 — Cân bằng kinh tế & tiến trình + Migration 0011
- Thêm **`src/game/core/economyConfig.ts`** cân bằng 3 giai đoạn Early (Lv 1–3) / Mid (Lv 4–7) / Late (Lv 8+), thêm chỉ số **Kho nông sản (Silo) / Kho thành phẩm (Barn)**.
- Thêm migration additive **`supabase/migrations/20261223000011_hayday_overhaul_freebuild.sql`** (37 bảng / 37 RLS / 11 migrations): bảng `world_buildings`, starter house decor backfill (`ON CONFLICT DO NOTHING`), `prod_pork`, RPC `buy_world_building` / `place_world_building` / `store_world_building`, nâng cấp `save_decoration_layout` (thêm `p_rotation`), `harvest_plot` (hoàn hạt giống), `interact_farm_animal` (cám gia cầm/gia súc), `get_couple_bootstrap` và thu hồi/cấp lại `EXECUTE` theo allowlist chuẩn `0010`.

### Kiểm thử & Responsive
- Sửa tràn top bar & chồng lấn bottom bar trên Mobile Portrait (`390×844`), wrap tab Shop modal.
- `typecheck` (0 lỗi), `test:sql` (37/37 RLS, 0 secret leaks), `vitest` (10 files / **57/57 tests**), `build` (113 precache / 5766.32 KiB), `playwright --workers=3` (**12/12 tests**).

## [0.5.0] - 2026-12-23 — Presence Fix + Milestone 2 & 3 (Co-op Synergy, Memories & Full Pasture)

### Đã sửa lỗi nghiêm trọng
- **Sửa lỗi "Đợi người yêu" khi cả hai cùng mở tab Khu vườn**:
  - Nguyên nhân gốc: `useGameStore.subscribeRealtime()` chưa bao giờ gọi `channel.track(...)` (`broadcastPresence`) sau khi `SUBSCRIBED`, chưa truyền `config: { presence: { key: userId } }`, và `GameWorldScreen` chưa gửi heartbeat presence.
  - Khắc phục: Gọi `broadcastPresence` ngay khi `SUBSCRIBED`, đồng bộ đầy đủ sự kiện `sync`/`join`/`leave`, gửi cập nhật khi vào khu vườn / đổi scene / mở lại tab / heartbeat 25s và gửi tọa độ thao tác để con trỏ đối phương **trượt mượt Realtime** trên bản đồ.

### Milestone 2 — Couple Cooperative World
- **Migration additive an toàn `supabase/migrations/20261223000008_milestone_2_3.sql`** (**34 bảng / 34 RLS / 8 migrations**):
  - Thêm bảng `public.shared_memories` (bật RLS, `SELECT`-only, Realtime) tự động ghi nhận cột mốc chung qua trigger nhẹ: *Khởi đầu khu vườn, Mùa gặt đầu tiên, Xưởng thủ công, Chuyến xe giao hàng đầu, Bạn nhỏ về nhà, Đồng lòng chăm vườn, Câu cá đầu tiên, Cá Rồng Anh Đào, Cấp 5, Cấp 10*.
  - Nâng cấp `tend_plot`: **Thưởng Đồng Lòng (Couple Synergy)** — khi Người B tưới giúp ô cây do Người A gieo, nhận **+25% tốc độ mọc, +2 Tim & +8 XP** kèm hiệu ứng tim bay ngay trên ô đất (`coop:synergyBurst`).
  - Mở rộng `get_couple_bootstrap` (additive): trả về `shared_memories` và `recent_events`.
- **Modal Hợp Tác Đôi Ta trong thế giới 2D** (mở ngay khi chạm badge **`<Tên> online`**): 3 tab `Hoạt động` (timeline Realtime), `Nhiệm vụ` (nhận thưởng 1 chạm ngay trong game), `Kỷ niệm` (cột mốc chung).

### Milestone 3 — Farm Pasture Expansion & Polish
- Bổ sung 3 sprite động vật mới (`animal_duck.png`, `animal_pig.png`, `animal_goat.png`) vào `PreloadScene` & `YardScene` — toàn bộ 6 loài vật nuôi giờ có sprite riêng khi mua và dạo chơi trong bãi cỏ!
- Bổ sung hạt sáng đom đóm / phấn hoa ấm áp lơ lửng trong `YardScene` (tự tắt khi bật chế độ tiết kiệm pin).

## [0.4.0] - 2026-12-23 — Hay Day-Inspired Cooperative Farm Core

### Nghiên cứu & Audit
- Thêm [docs/HAYDAY_RESEARCH.md](docs/HAYDAY_RESEARCH.md), [docs/GAMEPLAY_ROADMAP.md](docs/GAMEPLAY_ROADMAP.md), và [docs/PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md) sau khi nghiên cứu Hay Day chính thức & kiểm tra trực tiếp toàn bộ source code v0.3.0.

### Đã sửa lỗi nghiêm trọng & nâng cấp
- **Khắc phục lỗi lưu `localStorage` ở chế độ Live**: Nhà máy sản xuất (`farm_factories`), hàng đợi chế biến đa slot (`factory_jobs`), bộ sưu tập cá (`fish_collection`) và đồ trang trí sân vườn (`decorations` room `garden`) nay đi qua **Supabase PostgreSQL + 6 RPC `SECURITY DEFINER` + Realtime Sync** thay vì chỉ lưu tạm cục bộ.
- **Migration additive an toàn `supabase/migrations/20261223000007_hayday_farm_core.sql`**:
  - Giữ nguyên 100% 30 bảng, 6 migration cũ và dữ liệu người dùng.
  - Thêm 3 cây trồng kinh điển Hay Day (**Ngô**, **Đậu nành**, **Mía**), thành phẩm nhà máy (`feed_poultry`, `feed_cattle`, `ing_flour`, `craft_sugar`, `craft_cheese`, `craft_butter`, `craft_carrot_juice`) và 5 đồ decor sân vườn.
  - Thêm 3 bảng mới bật RLS 100%: `farm_factories`, `factory_jobs`, `fish_collection` (tổng **33 bảng / 33 RLS**).
  - Thêm 6 RPC nguyên tử (`FOR UPDATE` + `idempotency_keys` + UTC server time): `build_factory`, `upgrade_factory_slots`, `start_factory_job`, `collect_factory_job`, `record_fish_catch`, `place_yard_decor`.
  - Mở rộng `fulfill_order` (đơn hàng đa dạng hơn + tiến độ nhiệm vụ đôi) và `_ensure_missions` (`fulfill_order`, `craft_factory`, `fish_catch`).
- **Thế giới 2D `YardScene` & Sprite mới**:
  - Sinh thêm 9 sprite RGBA hand-shaded (`prop_order_board`, `prop_delivery_truck`, `crop_corn`, `crop_soybean`, `crop_sugarcane`, `crop_radish`, `crop_tomato`, `crop_tulip`, `crop_pumpkin`).
  - Thêm **Bảng Đơn Hàng NPC & Xe Tải Giao Hàng có hoạt ảnh rời nông trại** + âm thanh còi xe (`playTruckDeliver`).
  - Sửa bug stale closure trong `syncFarmAnimals` (luôn đọc trạng thái mới nhất từ `latestSnapshot`).
  - Sửa `renderPlotState` hỗ trợ đủ 11 loại cây & giai đoạn sinh trưởng theo % thời gian thực.
  - Hỗ trợ phím **WASD / mũi tên** di chuyển camera trên Desktop.
- **HUD & Modals (`GameWorldScreen.tsx`)**:
  - Thêm nút **Đơn hàng (Truck)** kèm badge số đơn sẵn sàng & badge **Đối phương Online/Offline**.
  - Hợp nhất **Cửa hàng & Mở rộng** gồm 6 tab: `Hạt giống`, `Bán hàng`, `Vật nuôi`, `Nhà máy`, `Decor`, `Sổ cá`.
  - Nâng cấp **Modal Nhà máy** hỗ trợ **hàng đợi đa slot (2–5 ô)**, mở thêm ô sản xuất, kiểm tra nguyên liệu thật cả ở Live & Demo.
  - Nâng cấp **Seed Picker** có icon, tồn kho, thời gian lớn & nút mua hạt nhanh khi hết hạt.
- **Kiểm thử**: `npm run verify` pass (33/33 RLS, 28/28 unit tests, production build 110 precache entries), cập nhật E2E `tests/e2e/pwa-and-responsive.spec.ts` kiểm thử cả vòng lặp nông trại 2D trên Desktop/Android/iOS.

## [0.2.0] - 2026-12-22 — Major 2D Game Transformation (Phaser 4.3.0)

### Đã nâng cấp & thêm mới
- Tích hợp **Phaser 4.3.0** (`Phaser.AUTO` WebGL + fallback Canvas) làm game engine 2D thực sự tách biệt khỏi React shell (`src/game/`).
- Xây dựng **Asset Pipeline** hoàn chỉnh (`public/game-assets/` — 43 file PNG RGBA trong suốt, 0 dính nền trắng):
  - **17 sprite AI hand-painted**: nhà nhỏ ấm cúng, cây sồi, cây anh đào, bụi hoa, đá rêu, chuồng động vật, giếng nước, hộp thư, hàng rào gỗ, gà, bò sữa, cừu bông, bồn tắm bong bóng, bụi dâu tây chín, thùng thu hoạch, **sprite sheet Mèo cam kem (8 frame 160×160)** & **Chó Shiba (8 frame 160×160)**.
  - **26 sprite đạo cụ/nội thất/cây trồng/VFX**: bát ăn, bát nước, nệm ngủ, bóng đồ chơi, trụ cào móng, bàn trà ngoài trời, sofa đám mây, giường đôi, bàn trà gỗ, tủ quần áo, đèn mặt trăng, quầy bếp, thảm cửa, ô đất (khô/ướt/khóa), giai đoạn cây lớn, hạt VFX (heart, sparkle, bubble, zzz, sakura petal).
- **YardScene (`1600×1120`)**: Thế giới sân vườn 2D tương tác, depth-sorting theo Y, bóng đổ động, ao nước gợn sóng + hoa sen, hoa anh đào rơi nhẹ, 16 ô đất nông trại tương tác, 3 vật nuôi tự đi dạo trong chuồng.
- **HouseScene (`1040×760`)**: Nội thất ngôi nhà ấm áp (phòng khách, phòng ngủ, bếp, đèn bật/tắt ánh sáng), **chế độ Bài trí** kéo thả tự do đồ nội thất & tự tái tính A* collision grid.
- **Pet Control & AI**: 11 trạng thái animation, điều khiển thống nhất Mobile & Desktop (tap/click di chuyển, drag/swipe camera, pinch zoom 2 ngón, mouse wheel zoom), **Interaction Wheel** khi chạm thú cưng/vật thể, AI tự nhiên bằng Finite State Machine (`PetStateMachine.ts`).
- **A* Pathfinding & Collision (`NavigationGrid.ts`)**: Tìm đường 8 hướng chống cắt góc, né vật cản chữ nhật & hình elip (ao nước), fallback ô gần nhất, làm mượt đường đi.
- **Web Audio Sound Engine (`SoundEngine.ts`)**: Âm thanh cozy tổng hợp không cần tải file ngoài, nút bật/tắt tiếng.
- **Realtime 2 người**: Tích hợp Supabase Realtime **Broadcast** (chuyển động thú cưng throttled ~6 lần/giây) và **Presence** (con trỏ online đối phương).
- **Migration an toàn `20261222000005_world_persistence.sql`**: Bổ sung cột vị trí thú cưng & tọa độ nội thất (additive, giữ nguyên 100% dữ liệu cũ) + RPC `save_pet_world_position` & `save_decoration_layout`.
- **Chế độ chơi thử Demo cục bộ**: Cho phép trải nghiệm ngay thế giới 2D từ `SetupGuideScreen`/`AuthScreen` khi chưa gắn khóa Supabase (hiển thị rõ badge `DEMO CỤC BỘ`, lưu tạm localStorage).
- Kiểm thử: `tests/unit/gameWorld.test.ts` (7 tests mới → tổng 22 unit tests pass), `scripts/qa-screenshot.mjs` (0 lỗi console trên Desktop, Mobile Portrait, Mobile Landscape).
- Tài liệu mới: `GAME_DESIGN.md`, `ASSET_MANIFEST.md`, `TEST_REPORT.md`.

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
