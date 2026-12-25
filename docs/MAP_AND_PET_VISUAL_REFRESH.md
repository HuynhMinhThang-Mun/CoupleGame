# MAP & PET VISUAL REFRESH — TOGETHER GARDEN v0.8.0

> Hoàn thành nâng cấp toàn diện thế giới 2D `YardScene`, xóa nút Trạm Dụng Cụ trùng lặp, thiết kế lại tuyến đường xe tải giao hàng đi qua cổng chính, nâng cấp 4 sprite công trình hand-painted RGBA, và đồng bộ hoàn toàn hình ảnh thú cưng giữa `YardScene` và `PetsScreen`.

## 1. Tổng hợp thay đổi theo 5 hạng mục

### A. Mở rộng & Thiết kế lại bản đồ `YardScene`
- **Kích thước thế giới**: Mở rộng từ `2000 × 1360` (tài liệu cũ ghi `1600 × 1120`) lên **`2560 × 1760`** (`~1.28× W × 1.29× H`, **`~1.65× diện tích`**).
- **Bảo toàn dữ liệu Production**: Không thay đổi schema database, không tạo migration mới, không ghi đè tọa độ `world_buildings` đã lưu trong Supabase của các tài khoản cũ.
- **Phân khu mới (7 khu vực thông thoáng, ZERO chồng lấn)**:
  - **Khu A — Nhà chính & Sân vườn**: `house_main (690, 425)`, `mailbox_front (922, 446)`, `well_garden (1085, 375)`, `picnic_table (775, 695)`.
  - **Khu B — Sân chơi & Spa thú cưng**: `pet_bath (245, 485)` trên sàn gỗ spa, `scratch_post`, `pet_bed_yard`, `food_bowl`, `water_bowl`, `pet_ball` trên thảm cỏ clover viền mềm.
  - **Khu C — Hồ sen & Bến câu cá**: Hồ mở rộng `YARD_POND { x: 115, y: 815, w: 430, h: 295 }` với bãi cát, sỏi rêu, hoa sen và lau sậy; `FISHING_DOCK (560, 965)`.
  - **Khu D — Khu chuồng trại (4 bãi riêng biệt)**: Khoảng cách ngang `480px` / dọc `272px` giúp nhãn trạng thái vật nuôi không bao giờ đè nhau:
    - `chicken_coop`: `(1440, 304)`
    - `cow_pasture`: `(1920, 304)`
    - `sheep_pasture`: `(1440, 576)`
    - `pig_pasture`: `(1920, 576)`
  - **Khu E — Khu sản xuất thủ công (Artisan Plaza)**: Nền lát đá flagstone bo tròn hữu cơ thay cho hình chữ nhật phẳng cũ:
    - `feed_mill`: `(1440, 864)`
    - `bakery`: `(1696, 864)`
    - `dairy`: `(1952, 864)`
    - `jam`: `(2208, 864)`
  - **Khu F — Ruộng 4×4, Trạm dụng cụ & Kho**:
    - 16 ô đất 4×4: `startX: 1470, startY: 1100, gapX: 122, gapY: 94`.
    - `farm_tool_station`: `(1320, 1215)` — đặt ngay bên trái 16 ô đất với sprite hand-painted mới.
    - `farm_storage` (Silo crate): `(1320, 1355)`.
    - `barn_storage` (Kho Barn đỏ): `(2070, 1215)` — sprite hand-painted mới.
  - **Khu G — Chợ, Bảng Đơn Hàng, Cổng chính & Đường xe tải**:
    - `order_board`: `(815, 1105)` — sprite hand-painted mới.
    - `market_stall`: `(1110, 1105)`.
    - `DELIVERY_TRUCK_SPOT`: `(960, 1272)`.
    - `MAIN_GATE`: `(960, 1485)` với **cổng hoa anh đào** (`deco_arch_flower`) và **2 cánh cổng gỗ mở tự động**.
    - **Đường quốc lộ giao hàng phía Nam**: `y: 1564..1712` chạy xuyên chiều ngang bản đồ, ngăn cách an toàn khỏi sân thú cưng bằng hàng rào phía Nam + collider `south_country_road`.
- **Hệ thống đường 4 cấp**:
  1. Đường giao hàng quốc lộ 2 làn phía Nam (có vạch đứt, vết bánh xe nhẹ, sỏi viền).
  2. Đường lái xe nội bộ uốn cong nối liền bãi đỗ ↔ cổng chính ↔ quốc lộ với vòng xoay cỏ nhỏ.
  3. Đường đất chính uốn lượn tự nhiên bằng đường cong Bezier kết nối toàn bộ khu vực (thay thế hoàn toàn kiểu nan hoa thẳng cũ).
  4. Đá bước dạo phẳng viền rêu dẫn vào sàn gỗ spa, bến câu cá và giếng nước.
- **Tối ưu camera & zoom**:
  - `minZoom = Math.max(w / YARD_WIDTH, h / YARD_HEIGHT, 0.42)`, `maxZoom = 1.9`.
  - `getIdealZoom()` điều chỉnh tự nhiên (`0.62` portrait / `0.72` landscape) để thao tác trên điện thoại vẫn dễ chạm.

### B. Xóa nút Trạm Dụng Cụ Nông Trại dư thừa
- Đã gỡ bỏ hoàn toàn **2 nút HUD trùng lặp** trong `src/game/ui/GameWorldScreen.tsx` (cả bản Landscape phải và bản Portrait/Desktop dưới).
- Giữ nguyên 100%:
  - Đối tượng `farm_tool_station` trong thế giới 2D bên trái 16 ô đất (được nâng cấp sprite mới).
  - Tương tác chạm/click mở `stationTray` qua sự kiện `station:open`.
  - Toàn bộ `FarmToolMode`, chọn hạt giống, liềm thu hoạch, bình tưới, kéo thả cọ brush và chống xung đột camera.

### C. Thiết kế lại tuyến đường & hoạt ảnh xe tải giao hàng
- Thay thế Tween chạy ngang `x` đơn điệu bằng **`Phaser.Curves.Spline`** bám theo 2 mảng waypoint có thứ tự:
  - `TRUCK_OUTBOUND_WAYPOINTS`: Bãi đỗ `(960, 1272)` → đường nội bộ cong phía Đông → đi qua **cổng chính đang mở** `(988, 1492)` → nhập làn Đông trên quốc lộ → rời khỏi màn hình `(2760, 1602)`.
  - `TRUCK_RETURN_WAYPOINTS`: Quay đầu tự nhiên ngoài màn hình → nhập làn Tây `(2760, 1672)` → đi qua **cổng chính đang mở** `(928, 1492)` → vòng đường nội bộ phía Tây → giảm tốc mượt về bãi đỗ `(960, 1272)` quay mũi sang phải.
- **Hoạt ảnh & hiệu ứng**:
  - Hai cánh cổng gỗ tự động mở (`setGateOpenAmount`) khi xe tải lại gần cổng `< 175px` và khép lại sau khi xe đi qua.
  - Xe tự đổi hướng (`flipX`) và nghiêng góc nhẹ (`±10°`) theo tiếp tuyến đường cong — không bao giờ lật ngược hoặc giật tức thời.
  - Hiệu ứng nhún nhẹ khi khởi hành + khói bụi mờ phía sau bánh xe.
- **Bảo toàn giao dịch & chống spam**:
  - Khóa `truckBusy` + cleanup `truckRouteTween` / `truckWaitTimer` đầy đủ trong `onShutdown()`.
  - Vẫn chỉ kích hoạt sau khi `fulfill_order` (hoặc giao dịch demo) thành công một lần duy nhất.

### D. Shared Pet Asset Registry & Đồng bộ Tab Thú Cưng
- Tạo module dùng chung: **`src/game/pets/petAssetRegistry.ts`**.
- Quản lý duy nhất cho cả **Phaser 4** (`PreloadScene`, `PetEntity`, `YardScene`, `HouseScene`) và **React** (`GameArt.tsx`, `PetsScreen.tsx`):
  - Sprite sheet 4×2 (8 frame, `160×160` căn đáy, `640×320` RGBA).
  - Map đủ 6 loài: `cat`, `dog`, `shiba`, `bunny`, `panda`, `fox`.
  - Đồng bộ `PET_ANIM_CLIPS`, `PET_STAGE_ACTION_CLIPS`, màu lông (`tintHex` ↔ `cssFilter`), thumbnail và anchor phụ kiện (`acc_bow_pink`, `acc_crown_gold`, `acc_scarf_mint`).
- Thiết kế lại `PetAvatar` trong `src/components/illustrations/GameArt.tsx`:
  - Loại bỏ hoàn toàn khối hình SVG placeholder.
  - Hiển thị trực tiếp frame thật từ sprite sheet RGBA gốc kèm hoạt ảnh frame (`idle`, `pet`, `feed`, `bathe`, `play`, `sleep`) và bóng tiếp đất giống `YardScene`.
- Nâng cấp `src/components/screens/PetsScreen.tsx`:
  - Sân khấu thú cưng lớn hơn (`196px`), bệ cỏ pastel hài hòa, thẻ chọn loài và thanh chuyển thú cưng dùng chính `PetAvatar` thật thay vì emoji.
  - Giữ nguyên toàn bộ tên, cấp độ, XP, chỉ số UTC server, màu lông, phụ kiện và dữ liệu chăm sóc.

## 2. Tài nguyên đồ họa hand-painted mới (RGBA)
| File | Kích thước | Dung lượng | Thay thế |
| :--- | :--- | :--- | :--- |
| `public/game-assets/sprites/prop_delivery_truck.png` | `240×134` | `65.6 KB` | Vector xe tải phẳng cũ |
| `public/game-assets/sprites/prop_order_board.png` | `137×176` | `43.3 KB` | Vector bảng đơn hàng phẳng cũ |
| `public/game-assets/sprites/prop_barn_storage.png` | `230×214` | `99.8 KB` | Procedural Graphics `prop_barn_storage` |
| `public/game-assets/sprites/prop_farm_tool_station.png` | `125×168` | `45.2 KB` | Procedural Graphics `prop_farm_tool_station` |

## 3. Danh sách file đã tạo/sửa
- **Tạo mới**:
  - `src/game/pets/petAssetRegistry.ts`
  - `docs/MAP_AND_PET_VISUAL_REFRESH.md`
  - 4 PNG RGBA tại `public/game-assets/sprites/`
- **Chỉnh sửa**:
  - `src/game/core/worldConfig.ts`
  - `src/game/core/placementGrid.ts`
  - `src/game/core/catalogV3.ts`
  - `src/game/world/TerrainGenerator.ts`
  - `src/game/scenes/YardScene.ts`
  - `src/game/scenes/HouseScene.ts`
  - `src/game/scenes/PreloadScene.ts`
  - `src/game/pets/PetEntity.ts`
  - `src/game/ui/GameWorldScreen.tsx`
  - `src/components/illustrations/GameArt.tsx`
  - `src/components/screens/PetsScreen.tsx`
  - `tests/unit/gameArt.test.tsx`
  - `tests/unit/placementGrid.test.ts`
  - `tests/e2e/hayday-overhaul.spec.ts`
  - `tests/e2e/responsive-portrait-landscape.spec.ts`
  - `ASSET_MANIFEST.md`

## 4. Kết quả kiểm thử
- `npm run typecheck`: **PASS** (`0` errors).
- `npm run test:sql`: **PASS** (`38 tables, 38 RLS-enabled, 20 migrations, 0 secret leaks`).
- `npm run test`: **PASS** (`13 test files, 99/99 tests passed`).
- `npm run build`: **PASS** (Vite + TypeScript + PWA precache 116 entries).
- Live Playwright visual verification trên `dist/`:
  - Duplicate `"Trạm dụng cụ"` HUD button count: **`0`**.
  - Viewport overflow (`390×844`, `844×390`, `768×1024`): **`false / false / false`**.
  - Console errors / Page errors / Asset 4xx-5xx: **`0 / 0 / 0`**.
  - Xe tải giao hàng đã kiểm chứng qua 6 ảnh chụp liên tiếp (rời bãi đỗ → cổng mở & đi qua cổng hoa → chạy làn Đông quốc lộ → quay lại làn Tây → qua cổng hoa về bãi đỗ).
- *Ghi chú trung thực*:
  - Không chạy `test:pg:local` / SQL migration vì đợt nâng cấp này thuần client rendering & assets, không thay đổi schema/RPC.
  - Ở tài khoản Live đang liên kết 2 thiết bị, các `world_buildings` cũ đã lưu tọa độ trong DB sẽ tiếp tục giữ nguyên (an toàn tuyệt đối, không chồng lấn lên nhà/ao/ruộng/đường xe tải).
  - Giao diện `PetsScreen` thực tế được kiểm chứng bằng unit test (`gameArt.test.tsx`) + render trực quan 6 loài từ cùng sprite sheet `dist/game-assets/pets/`; chưa đăng nhập tài khoản Live để chụp `PetsScreen` authenticated.
