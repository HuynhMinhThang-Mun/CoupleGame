# CHANGELOG — TOGETHER GARDEN

Mọi thay đổi quan trọng của dự án đều được ghi nhận tại đây.

## [Unreleased] - 2026-12-27 — Couple World Immersive Upgrade, Storybook UI Overhaul & Playtest Polish

### Hotfix — Sửa lỗi trượt lia camera trên điện thoại bị biến thành zoom
- **Nguyên nhân gốc (`GameEngine.ts`, `YardScene.ts`, `HouseScene.ts`)**: dùng trực tiếp `this.input.pointer1.isDown && this.input.pointer2.isDown` khiến (1) một pointer bị kẹt sau `touchcancel`/`pointercancel`/`blur`/mở modal, hoặc (2) một ngón tay chạm/giữ nút HUD ghép với ngón trượt trên canvas biến thành **pinch-zoom** dù chỉ có 1 ngón lia; đồng thời `createTogetherGardenGame()` chưa đặt `canvas.style.touchAction = 'none'` ngay lúc khởi tạo ban đầu.
- **Đã sửa**: thêm [TouchGestureTracker.ts](src/game/core/TouchGestureTracker.ts) theo dõi chính xác `pointer.id` bắt đầu trên canvas (bỏ qua chạm HUD), lọc xung đột khoảng cách `< 16px` / spike `> 25%`, bàn giao mượt khi nhấc `2 → 1` ngón không giật camera, dọn touch khi `POINTER_UP_OUTSIDE`/`pointercancel`/`touchcancel`/`blur`/`visibilitychange`/resize; đặt `canvas.style.touchAction = 'none'` ngay khi khởi tạo Phaser.
- **Kiểm thử**: thêm `tests/unit/touchGestureTracker.test.ts` (5 unit tests).

### Hotfix — Sửa gốc lỗi Ngày/Đêm nhảy qua lại liên tục (`-7 giờ` timezone drift)
- **Nguyên nhân gốc đã xác minh (`src/lib/serverTime.ts`, `src/stores/useGameStore.ts`)**: PostgreSQL `timezone('utc', now())` trả `timestamp without time zone` (chuỗi JSON **không có `Z`**), khiến JavaScript `Date.parse()` ở Việt Nam (`UTC+7`) hiểu nhầm thành giờ địa phương và làm `serverOffsetMs` bị lệch **`-7 giờ`** — nhảy liên tục giữa `🌙 Ban đêm (19:20)` và `☀️ Ban ngày (12:20)` mỗi khi RPC trả `timezone('utc', now())` xen kẽ với `v_now timestamptz` (`+00:00`) hoặc khi nạp cache IndexedDB cũ.
- **Đã sửa**:
  - Thêm `parseServerUtcMs()` trong `src/lib/serverTime.ts` ép chuẩn UTC (`Z`) cho mọi chuỗi timestamp không kèm múi giờ.
  - Ngừng gọi `syncServerTime()` khi nạp snapshot cache IndexedDB (`applySnapshotToState(payload, false)`).
  - Khởi tạo `worldTime` trong `GameWorldScreen.tsx` trực tiếp từ `computeWorldLighting()` thay vì hardcode `'day'`.
  - Thêm regression test trong `tests/unit/serverTime.test.ts` chứng minh luân phiên chuỗi không-`Z` và `+00:00` luôn ổn định ở `night` lúc `19:20 VN`.

### Hotfix — Vật nuôi bay lên trời & Đồng bộ giờ thực Việt Nam (`UTC+7`)
- **Sửa lỗi vật nuôi bay lên khỏi màn hình (`YardScene.ts`)**: tách riêng tọa độ mặt đất **`groundX` / `groundY`** trong `AnimalVisual` khỏi offset hoạt ảnh nảy `hopY`, chấm dứt hoàn toàn lỗi cộng dồn `sprite.y -= Math.abs(waddle)` mỗi frame khiến bò/heo/cừu/dê/gà/vịt trôi lên trời; đồng thời cập nhật đúng `groundX`/`groundY` và offset badge khi di chuyển chuồng.
- **Đồng bộ Chu kỳ Ngày/Đêm theo giờ thực Việt Nam (`WorldTimeCycle.ts`)**: thay chu kỳ xoay vòng 24 phút bằng **24 giờ thực Việt Nam (`UTC+7` / `Asia/Ho_Chi_Minh`)** tính xác định từ `getServerNowMs()` (`05:00–08:00` Buổi sáng, `08:00–16:30` Ban ngày, `16:30–18:30` Hoàng hôn, `18:30–05:00` Ban đêm; giữ nguyên `?worldTime=` override và `setWorldTimeSpeedForDev()`). Thêm keyframe `14:30` để ban ngày trong trẻo hoàn toàn (`warm: 0`).
- **Kiểm thử hồi quy**: cập nhật `tests/unit/coupleWorldImmersive.test.ts` khóa chặt mốc `19:07 VN` → `night` và cấm cộng dồn `av.sprite.y`.

### Couple World Immersive Upgrade (Phases 0–6)
- **Audit & Tài liệu**: thêm [docs/COUPLE_WORLD_UPGRADE_AUDIT.md](docs/COUPLE_WORLD_UPGRADE_AUDIT.md) và [docs/COUPLE_WORLD_IMPLEMENTATION.md](docs/COUPLE_WORLD_IMPLEMENTATION.md); cập nhật `PROJECT_STATUS.md` và `ASSET_MANIFEST.md`.
- **Phase 1 — Avatar A* & Visual Polish (`CoupleAvatarEntity.ts`)**: tích hợp `NavigationGrid` A* (không đi xuyên nhà/hồ/hàng rào/nhà máy), chớp mắt tự nhiên, highlight NW & viền sepia `#5a3b2c`, bóng contact AO, tư thế ngồi cầm tách trà (`setSeated`), hào quang đèn lồng đêm mềm, throttle `presence:update` `450ms` kèm `seq` chống gói tin cũ và snap `> 420px`.
- **Phase 2 — Dynamic Day/Night World (`WorldTimeCycle.ts`)**: chu kỳ 4 buổi `MORNING` / `DAY` / `SUNSET` / `NIGHT` đồng bộ theo `getServerNowMs()` (24 phút/vòng, 0 ghi DB, tách biệt hoàn toàn khỏi Dark Mode giao diện). Thay vòng sáng cứng bằng texture radial gradient `tg_soft_glow`, sửa tọa độ glow cũ sang `2560×1760`, gắn glow động theo nhà máy đã xây & đèn lồng sân vườn, thêm đom đóm đêm, phản chiếu trăng hồ sen, tia sáng cửa sổ & glow đèn phòng khách trong `HouseScene`, pill thời gian trên HUD (`world-time-badge`) và `?worldTime=` override dev/QA.
- **Phase 3 — Co-op Tea Date (`coop_activity`)**: hoạt động **Tiệc Trà Đôi** tại `picnic_table` mở rộng trên kênh Realtime `couple-world:<coupleId>` hiện có (0 migration): mời → chấp nhận/từ chối (expire 25s) → A* ngồi đối diện cầm tách trà 12s với hơi nước/tim bay → hủy/disconnect/chống lặp `sessionId`.
- **Phase 4 & 5 — Living World & QA Polish**: gió lay nhẹ cây đang lớn, phản ứng bụi hoa/bụi cỏ khi avatar đi qua (`lastFloraRustleAt`), chuyển động thở/waddle cho vật nuôi, hơi nước bếp trong `HouseScene`, và badge `Đã có`/`Đã đặt` trong modal bài trí `HouseScreen.tsx`.
- **Trạm công cụ (`d78bad2`)**: hiển thị toàn bộ hạt giống trong lưới cuộn tại khay trạm công cụ nông trại.
- **Kiểm thử**: thêm `tests/unit/coupleWorldImmersive.test.ts` (10 tests) và `tests/e2e/couple-world-immersive.spec.ts` (2 browser contexts + 4 pha ngày/đêm + Tiệc Trà Đôi + mobile 390px + Dark UI ban ngày); cập nhật assertion `phase2DepthHud.test.ts` và selector `Dạo thử khu vườn` trong 4 E2E spec. `verify` PASS (`17/17 files, 127/127 tests, 38/38 RLS, 22 migrations, 116 precache`), `test:e2e --workers=3` PASS (`19 passed, 8 skipped, 0 failed`).

### Giao diện Storybook Watercolor & xử lý lỗi Playtest (`0dc16af`, `8875fd7`, `c9e5c7c`, `97d74b1`)
- **Đại tu UI/UX màu nước & giấy da (`StorybookUI.tsx`, `index.css`)**: đồng bộ lại toàn bộ màn đăng nhập/ghép đôi/hướng dẫn cài đặt (`AuthScreen`, `CoupleLinkScreen`, `SetupGuideScreen`), thanh điều hướng/cài đặt (`AppChrome`, `SettingsModal`), các màn `HomeDashboard`, `PetsScreen`, `FarmScreen`, `HouseScreen`, `CoupleScreen` và HUD thế giới 2D (`GameWorldScreen`).
- **Tối ưu Toast, mobile & thẻ trạng thái**:
  - Đặt lại vị trí toast trong thế giới 2D, xử lý cắt chữ thẻ trên mobile và hiển thị nút đơn hàng bị khóa rõ ràng (`8875fd7`).
  - Xử lý nhóm lỗi **Must Fix** từ playtest (`c9e5c7c`): hợp nhất cửa hàng nông trại (`UnifiedFarmShop.tsx`), hoàn thiện chế biến/nút thao tác/toast/năng lượng thú cưng và bổ sung bộ kiểm thử `tests/unit/playtestFixes.test.ts`.
  - Đưa style nền card vào `@layer components` để gradient chế độ ngủ hiển thị đúng trên light mode (`97d74b1`).

### Thế giới 2D Phase 2: Mobile HUD, Twilight & Tool Station (`7f977f7`, `e6908b9`, `11d94a8`, `c3f96b1`, `afdcb9b`)
- **Cải thiện chiều sâu & responsive**: nâng cấp mobile HUD, modal, góc khung camera, drag handle, sprite và lớp phủ twilight trong `YardScene`, `HouseScene`, `TerrainGenerator`, `AuthScreen`, `CoupleScreen`, `GameArt` (`7f977f7`).
- **Sửa lớp phủ twilight (`e6908b9`)**: phủ kín toàn bộ sân vườn bằng `twilightOverlay` và đặt nguồn sáng ấm lên phía trên.
- **Tương tác trạm công cụ (Tool Station)**:
  - Cho phép bấm vào trạm công cụ trên ruộng và các chuồng trại để bật/tắt khay công cụ (`11d94a8`).
  - Tự động tắt công cụ kéo thả (drag-brush) khi đóng khay trạm công cụ (`c3f96b1`).
  - Ngăn biến dạng sprite (squash distortion) khi bấm liên tục vào trạm công cụ (`afdcb9b`).
- **Kiểm thử**: bổ sung và cập nhật `tests/unit/phase2DepthHud.test.ts`.

### Trải nghiệm Đôi ta Phase 3: 2D Chibi Avatars (`49f5a96`, `6f31fe1`, `986ce50`, `b30eeef`)
- **Nhân vật Chibi 2D (`CoupleAvatarEntity.ts`, `coupleAvatarCatalog.ts`)**: bổ sung avatar 2D cho cặp đôi di chuyển trong `YardScene` và `HouseScene`, hiệu ứng tim khi đứng gần (proximity hearts), biểu cảm đồng bộ (synced emotes) và hiệu ứng cặp đôi (duo bursts) (`49f5a96`).
- **Chuyển đổi điều khiển linh hoạt**: cho phép bật/tắt chọn thú cưng để điều khiển độc lập thú cưng hoặc avatar Chibi (`986ce50`).
- **Sửa lỗi ổn định**: khởi tạo nameplate trước `redrawCharacter` để khắc phục lỗi crash khi vào `YardScene`/`HouseScene` (`6f31fe1`); giữ nguyên chế độ điều khiển Chibi sau các lần cập nhật `applySnapshot` (`b30eeef`).
- **Kiểm thử**: bổ sung `tests/unit/phase3CoupleExperience.test.ts`.

### PWA & Báo cáo Kiểm thử Production (`1382529`, `a4f15ac`)
- **Chống treo do Service Worker cũ (`1382529`)**: thêm boot watchdog trong `index.html`/`src/main.tsx` và header `no-cache` cho `index.html` trong `public/_headers`.
- **Báo cáo QA Production (`a4f15ac`)**: thêm `reports/PRODUCTION_LIVE_PLAYTEST_REPORT.md` và 61 ảnh chụp kiểm thử trong `reports/screenshots/`.

## [0.7.4] - 2026-12-26 — Pure 2D Complete Polish & Storybook Art Upgrade

### Nâng cấp đồ họa thuần 2D (giữ nguyên Phaser 4.3.0, không 2.5D/3D/Isometric)
- **Địa hình sân vườn `TerrainGenerator.ts` (`tg_yard_terrain_v10`)**:
  - Loại bỏ dải bong bóng lặp đều ở viền trái/phải, thay bằng đổ bóng khí quyển và bụi cây thưa tự nhiên.
  - Đổi bảng màu đường đất sang tông đất vàng nâu ấm (`#ba9666` / `#d3b282` / `#e8d2ac`), uốn lượn mềm khu chuồng trại, bỏ vết loang tròn cứng dưới Bảng Đơn Hàng.
  - Bổ sung **bãi đỗ sỏi riêng dưới Xe Tải Giao Hàng (`960, 1272`)** nối mượt với vòng xoay cổng chính.
  - Thiết kế lại **sân nhà máy thủ công** thành nền đá cát/terracotta hữu cơ có rêu và cỏ len viền (bỏ khung bo tròn xám đều).
  - Nâng cấp bờ hồ sen với cụm cỏ rủ tự nhiên và ánh nắng lấp lánh trên mặt nước; thu gọn khung ruộng `4×4` tách rõ khỏi hàng rào phía nam (`FARM_PLOT_COORDS`: `startY = 1072, gapY = 86`).
- **Nội thất `HouseScene` (`tg_house_interior_v2`) & nâng cấp 12 sprite 2D (`scripts/upgrade-2d-cozy-sprites.mjs`)**:
  - Bổ sung vân gỗ sồi, nẹp chân tường, **tia nắng sớm chiếu chéo qua 2 cửa sổ**, thảm oval viền khâu, thảm phòng ngủ tua rua, kệ cây xanh treo tường.
  - Vẽ lại 12 sprite nội thất & đạo cụ thú cưng (`furn_sofa`, `furn_bed`, `furn_table`, `furn_wardrobe`, `furn_lamp`, `furn_kitchen`, `prop_door_mat`, `prop_food_bowl`, `prop_water_bowl`, `prop_pet_bed`, `prop_ball`, `prop_scratch_post`) với nét nâu sepia mỏng đồng bộ sprite vẽ tay.

### Sửa lỗi gameplay, bố cục & animation
- **Sửa đè hình vật nuôi trong chuồng**: đẩy nhà trú ẩn về nửa sau chuồng và giới hạn `randomPointInPen()` / `getStableDropPosition()` trong bãi cỏ trước chuồng.
- **Đồng bộ tọa độ & camera**: cập nhật `ANIMAL_PEN_CATALOG` khớp `createStarterWorldBuildings()`; camera pan động theo tâm ruộng/chuồng khi chọn công cụ; thêm nhãn `🌾 Silo` cho `prop_crate`; bổ sung cây/đá/bó rơm cân bằng bố cục góc NE và bờ hồ.
- **Sửa UX thanh đặt công trình**: ẩn toast tạm khi đang mở thanh `Xoay / Lật / Cất kho / Hủy / Đặt ngay` và bỏ fade mờ gây khó bấm; chặn cuộn chuột zoom bản đồ khi trỏ trên modal (`POINTER_WHEEL`).
- **Sống động hóa animation**: `PetEntity.ts` dùng `assetEntry.worldScale` thống nhất, bổ sung nhịp thở cho `sit`/`sad`/`fish`, bóng đổ co giãn theo nhịp bước đi `walk`/`run` và highlight khi hover; thêm khói ống khói nhà chính, gió lay cây chín (`renderPlotState`), ánh nắng gợn nước hồ sen và hover feedback cho công trình/vật nuôi/nội thất.
- **Bảo trì**: dọn mục `prop_trough` lỗi thời khỏi `asset-stats.json`, cập nhật `scripts/qa-screenshot.mjs` chạy ổn định cho toàn bộ cảnh 2D.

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
