# PROJECT AUDIT — COUPLEGAME (v0.3.0 → v0.4.0)

> Ngày kiểm tra: `2026-12-23` (Cập nhật sau v0.6.0)
> Branch: `feat/v0.6-hayday-overhaul` (từ baseline `main` `7069081`)
> Ghi chú: Toàn bộ 7 lỗ hổng v0.3.0 đã được khắc phục ở v0.4.0–v0.6.0; xem thêm chi tiết kiểm thử v0.6.0 tại `TEST_REPORT.md` và `PROJECT_STATUS.md`.

---

## 1. Tóm tắt phát hiện quan trọng nhất

Codebase hiện tại đã có nền tảng rất tốt: **Phaser 4.3.0** tách biệt khỏi **React 19**, **30 bảng Supabase PostgreSQL (30/30 RLS)**, **25 RPC `SECURITY DEFINER`** (23 ở migration 0003 + 2 ở migration 0005), **IndexedDB Offline Queue**, **Realtime Presence + Broadcast + Postgres Changes**, và **70+ sprite RGBA trong suốt**.

Tuy nhiên, quá trình audit source code thực tế phát hiện **6 lỗ hổng & bug nghiêm trọng** từ bản v0.3.0 cần khắc phục ngay:

1. **[CRITICAL] Nhà máy (`feed_mill`, `bakery`, `dairy`, `jam`), Trang trí sân vườn (`yardDecor`), và Bộ sưu tập cá (`fishCollection`) chỉ lưu ở `localStorage` (`src/game/core/localProgress.ts`)!**
   - Ở chế độ Live (`!demoOnly` trong `GameWorldScreen.tsx`), các hàm `handleBuildFactory`, `handleStartCraft`, `handleCollectFactory`, `handlePlaceYardDecor`, và `fishing:catch` **không hề gọi server RPC**, không trừ xu/nguyên liệu, không cộng thành phẩm, và **hai người yêu nhau không nhìn thấy thay đổi của nhau**.
2. **[BUG] Stale closure trong `YardScene.syncFarmAnimals()` (`src/game/scenes/YardScene.ts:924`)**:
   - Listener `GAMEOBJECT_POINTER_UP` bắt biến `a` của lần spawn đầu tiên. Khi server cập nhật `product_ready_at` sau khi cho ăn/thu hoạch, bấm lại vào vật nuôi vẫn đọc `a.product_ready_at` cũ!
3. **[BUG] `YardScene.renderPlotState()` chỉ nhận diện 4 loại cây và ngưỡng cố định `rem > 12` (`YardScene.ts:851-874`)**:
   - `radish`, `tomato`, `tulip`, `pumpkin` (và các cây mới `corn`, `soybean`, `sugarcane`) đều bị hiển thị sai thành `crop_strawberry`, và giai đoạn sinh trưởng không dựa theo tỉ lệ phần trăm `growth_seconds` thực tế.
4. **[GAP] Thiếu Bảng Đơn Hàng & Xe Tải Giao Hàng tương tác trong `YardScene`**:
   - Bảng `orders` và RPC `fulfill_order` đã có sẵn ở backend, nhưng người chơi đang chơi trong thế giới 2D không có nơi xem/giao đơn trực tiếp, cũng chưa có hoạt ảnh xe tải giao hàng.
5. **[GAP] `market_stall` trong thế giới 2D đang mở tab Decor/Nhà máy thay vì Cửa hàng Nông trại (Mua hạt / Bán nông sản / Mua vật nuôi / Giao đơn)**:
   - Người chơi bấm vào `Quầy Nông Sản` nhưng không mua được hạt giống hoặc bán nông sản ở chế độ Demo lẫn Live 2D.
6. **[GAP] Thiếu cây trồng Hay Day kinh điển (`corn`, `soybean`, `sugarcane`) và vật phẩm nhà máy (`feed_poultry`, `feed_cattle`, `ing_flour`, `craft_cheese`, `craft_butter`, `craft_carrot_juice`, `craft_sugar`) trong Supabase catalog (`20261222000004_seed_catalog.sql`)**.
   - Và **nhà máy chỉ có 1 slot duy nhất**, chưa hỗ trợ hàng đợi sản xuất (production queue).
7. **[GAP] Desktop camera**: Chưa có điều khiển **WASD / mũi tên** trong `YardScene` & `HouseScene`.

---

## 2. Phân loại toàn bộ thành phần

| Thành phần | Đường dẫn | Phân loại | Lý do & Hành động |
| :--- | :--- | :--- | :--- |
| **GameEngine Singleton** | `src/game/core/GameEngine.ts` | **KEEP** | Chống tạo canvas trùng React 19 StrictMode, pause/resume mượt khi đổi tab, xử lý WebGL context lost tốt. |
| **Typed EventBus** | `src/game/core/eventBus.ts` | **IMPROVE** | Giữ kiến trúc tách biệt Phaser/React; bổ sung event `truck:deliver`, `order:open`, `farmShop:open`, `toast` rõ ràng hơn. |
| **NavigationGrid (A*)** | `src/game/pathfinding/NavigationGrid.ts` | **KEEP** | A* 8 hướng, chống cắt góc, né elip/chữ nhật, line-of-sight smoothing đã có unit test pass. |
| **PetStateMachine** | `src/game/pets/PetStateMachine.ts` | **KEEP** | AI FSM tự nhiên, không ngắt animation tắm/câu cá, đã có unit test. |
| **PetEntity** | `src/game/pets/PetEntity.ts` | **KEEP** | 5 sprite sheet 8 frame, 13 trạng thái anim, squash/stretch & particles mượt mà. |
| **TerrainGenerator** | `src/game/world/TerrainGenerator.ts` | **IMPROVE** | Địa hình đã rất đẹp; thêm lối đường giao hàng & bãi đỗ xe tải phía Nam/Cạnh quầy nông sản. |
| **YardScene** | `src/game/scenes/YardScene.ts` | **IMPROVE** | Sửa bug stale closure `syncFarmAnimals`, sửa hiển thị đa giai đoạn & đa loại cây, thêm **Order Board + Delivery Truck animation**, hỗ trợ queue badge cho nhà máy, thêm WASD camera panning, thêm visual `prop_order_board`/`prop_delivery_truck`. |
| **HouseScene** | `src/game/scenes/HouseScene.ts` | **KEEP** | Kéo-thả nội thất, bật/tắt đèn ấm, cập nhật A* grid khi kéo thả hoạt động ổn. |
| **worldConfig.ts** | `src/game/core/worldConfig.ts` | **IMPROVE** | Thêm vị trí `order_board` & `delivery_truck` không chồng lấn; giữ nguyên nguyên tắc zero-overlap có unit test kiểm chứng. |
| **catalogV3.ts** | `src/game/core/catalogV3.ts` | **IMPROVE** | Nâng cấp `FactoryRuntimeState` hỗ trợ `queue` đa slot (`FactoryJob`), đồng bộ 100% ID item/recipe với Supabase catalog mới (`craft_sugar`, `corn`, `soybean`, `sugarcane`). |
| **localProgress.ts** | `src/game/core/localProgress.ts` | **DEPRECATE (Fallback only)** | Ngừng dùng làm nguồn dữ liệu chính ở chế độ Live! Chế độ Live chuyển sang lưu **Supabase PostgreSQL** (`farm_factories`, `factory_jobs`, `fish_collection`, `decorations`); chỉ giữ fallback an toàn khi offline/migration chưa áp dụng. |
| **demoWorld.ts** | `src/game/core/demoWorld.ts` | **IMPROVE** | Bổ sung `orders`, `factoryJobs`, cây `corn`/`soybean`/`sugarcane`, vật phẩm chế biến đầy đủ để người chơi Demo trải nghiệm trọn vẹn vòng Hay Day core loop. |
| **GameWorldScreen.tsx** | `src/game/ui/GameWorldScreen.tsx` | **REWORK (Focused)** | Chuyển toàn bộ factory/decor/fish/orders live sang **Supabase RPC**; xây **Production Queue modal**, **Order Board modal**, **Unified Farm Shop modal** (Hạt giống / Bán nông sản / Vật nuôi / Nhà máy / Decor / Sổ cá); thêm nút HUD gọn `Đơn hàng` + badge `Partner Online`. |
| **useGameStore.ts** | `src/stores/useGameStore.ts` | **IMPROVE** | Thêm state `factories`, `factoryJobs`, `fishCollection`, Realtime subscriptions cho 3 bảng mới + `orders`, và các action RPC: `buildFactory`, `startFactoryJob`, `collectFactoryJob`, `recordFishCatch`, `placeYardDecor`. |
| **db.ts & Offline Queue** | `src/lib/db.ts`, `src/lib/idempotency.ts` | **KEEP** | IndexedDB cache + idempotency key chống cộng/trừ 2 lần hoạt động chuẩn xác. |
| **serverTime.ts** | `src/lib/serverTime.ts` | **KEEP** | Bù lệch đồng hồ UTC máy chủ chuẩn xác, mirroring `_sync_pet_stats_row`. |
| **Auth / Couple Linking** | `src/components/auth/*` | **KEEP** | Bảo toàn 100% luồng đăng nhập, tạo/ghép đôi 6 số xác nhận 2 chiều, giới hạn 2 người. |
| **Couple Screens** | `HomeDashboard`, `PetsScreen`, `FarmScreen`, `CoupleScreen`, `HouseScreen` | **KEEP / IMPROVE** | Giữ nguyên toàn bộ tính năng Couple; nâng cấp nhẹ `FarmScreen.tsx` để hiển thị thêm cây trồng mới và liên kết với hệ thống nhà máy. |
| **Migrations 0001–0006** | `supabase/migrations/20261222*.sql` | **KEEP (Read-only)** | Không sửa bất kỳ dòng nào trong 6 migration cũ! Chỉ thêm migration additive mới `20261223000007_hayday_farm_core.sql`. |
| **SoundEngine.ts** | `src/game/audio/SoundEngine.ts` | **IMPROVE** | Thêm âm thanh giao hàng xe tải (`playTruckDeliver`) và âm thanh hoàn thành công thức. |
| **GameArt.tsx** | `src/components/illustrations/GameArt.tsx` | **IMPROVE** | Thêm emoji/mapping cho `corn`, `soybean`, `sugarcane`, `craft_sugar` và các loài cá. |
| **Crafted Sprites** | `scripts/generate-crafted-props.mjs` | **IMPROVE** | Bổ sung script sinh sprite PNG RGBA mới: `prop_order_board`, `prop_delivery_truck`, `crop_corn`, `crop_soybean`, `crop_sugarcane`, `animal_pig`. |
