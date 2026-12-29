# PROJECT STATUS — TOGETHER GARDEN

Cập nhật lần cuối: `2026-12-29` (Hoàn thiện **Phase 2 — Pure 2D Visual Overhaul** trên nhánh `main`; **KHÔNG** đẩy migration/deploy lên Production)

> **Định hướng cố định:** Giữ vững **100% Pure 2D** (Phaser 4.3.0, React 19, TypeScript) — không dùng 2.5D, 3D hay Isometric. Mọi migration Production tuân theo quy trình 6 bước có người dùng duyệt.

## 0.0a. Đã hoàn thành trong Phase 2 — Pure 2D Visual Overhaul (2026-12-29)

- **Audit, Art Bible & Asset Pipeline**: Tạo [docs/PHASE_2_VISUAL_AUDIT.md](docs/PHASE_2_VISUAL_AUDIT.md), [docs/ART_BIBLE.md](docs/ART_BIBLE.md), [docs/ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md), [docs/PHASE_2_VISUAL_QA.md](docs/PHASE_2_VISUAL_QA.md), [docs/PHASE_2_CHANGELOG.md](docs/PHASE_2_CHANGELOG.md), [docs/PHASE_2_PERFORMANCE_REPORT.md](docs/PHASE_2_PERFORMANCE_REPORT.md) và script `scripts/audit-assets.mjs` (`88 PNG`, `3.36 MB`, `0` trùng lặp, `0` unreferenced, `80.457` pixel mực nâu ấm `#624030`/`#5a3b2c` vs `11` pixel đen).
- **Depth Sorting & Occlusion (`src/game/world/DepthSystem.ts`, `YardScene.ts`)**: Chuẩn hóa `DEPTH_LAYERS`, tách không phá hủy `13` cây lớn thành `trunk` + `canopy` (mờ peek-through `alpha = 0.56` khi nhân vật đi phía sau, áp dụng cho cả cổng hoa `deco_arch_flower`), unbundle `shadow`/`contactShadow`/`careStation`/`label`/`badge` khỏi Container công trình, thêm `camera.worldView` culling.
- **ShadowSystem & Terrain (`ShadowSystem.ts`, `TerrainGenerator.ts`, `HouseScene.ts`)**: Thêm `SUN_LIGHT_DIR` (`NW → SE`), `createGroundedShadowPair()`, `computeDiurnalShadowFactor()`; tinh chỉnh sân đá nhà máy (`rows=8, cols=7`), viền gỗ sồi khu ruộng 4×4, AO chân hàng rào Bắc/Nam (`tg_yard_terrain_v12`); khử cháy sáng kép cửa sổ `HouseScene` (`tg_house_interior_v4`) và thay bóng `Ellipse` phẳng trên nội thất/`CoupleAvatarEntity` bằng texture mềm.
- **Living Environment & Wind (`src/game/world/WindSystem.ts`, `FarmTextures.ts`)**: Bộ điều khiển gió tập trung + 3 mức hiệu năng `HIGH / MEDIUM / LOW` (trần particle `28/14/4`), 4 texture VFX mềm (`tg_pollen_mote`, `tg_water_drop`, `tg_dust_puff`, `tg_smoke_puff`), nâng cấp gợn nước/caustics/cá quẫy hồ sen (bọt mép elip khớp bờ), chỉnh khói ống khói `(584, 108)` và hơi nước bếp nhà.
- **Character, Pet & VFX Polish (`CoupleAvatarEntity.ts`, `PetEntity.ts`, `YardScene.ts`)**: Thêm `playActionAnim('water'|'harvest'|'pickup'|'interact')`, AO contact shadow cho pet & avatar, dọn tint flicker ở `PetEntity`, bụi đất gieo hạt & vòng nước tưới cây.
- **Kiểm thử thực tế (2026-12-29)**:
  - `npm run typecheck`: **PASS (0 lỗi)**.
  - `npm run test:sql`: **PASS (`38 tables, 38 RLS-enabled, 23 migrations, 0 secret leaks`)**.
  - `npm run test`: **PASS (`20 test files / 147/147 passed`, gồm `phase2VisualSystems.test.ts`)**.
  - `npm run build`: **PASS (`117 precache entries / 6689.60 KiB`)**.
  - `node scripts/phase2-visual-qa.mjs before|after`: **0 lỗi**, Desktop `99 FPS` (`10.05 ms`), Overview `99 FPS` (`10.13 ms`), Mobile `390×844` `100 FPS` (`10.00 ms`), `activeTweens: 9–16`.
  - Playwright E2E (4 specs, giữ nguyên `reports/couple-world/`): **17 passed, 4 skipped, 0 failed** (`mobile-android`, `mobile-ios`, `desktop-chrome`).
  - **Chưa kiểm thử:** 2 điện thoại vật lý Android/iOS thực tế và đo GPU VRAM trực tiếp trên máy yếu.

## 0.0. Đã hoàn thành trong Phase 1 — Foundation Stabilization (2026-12-29)

- **Kiểm toán toàn diện 17 hạng mục & 23 migrations**: Tạo [docs/PHASE_1_AUDIT.md](docs/PHASE_1_AUDIT.md), [docs/PHASE_1_DATABASE_AUDIT.md](docs/PHASE_1_DATABASE_AUDIT.md), [docs/PHASE_1_DEVICE_QA.md](docs/PHASE_1_DEVICE_QA.md), [docs/PHASE_1_CHANGELOG.md](docs/PHASE_1_CHANGELOG.md).
- **Gia cố Realtime, Presence & cô lập tài khoản**: Guard `channelSubscribed` trong `flushTrack()`, reset `lastKnownPresence` khi unsubscribe, thêm `clearLatestWorldSnapshot()` khi logout/rời/xóa couple, thêm `partnerStaleTimer` (`45s`) chống online giả, lưu kèm `last_user_id` khi tạo/ghép couple.
- **Gia cố Offline Queue & trạng thái đồng bộ**: Lọc theo `coupleId`, báo toast + set `syncStatus: 'error'` khi thao tác queue thất bại, hiển thị rõ badge `Lỗi đồng bộ` / `X lỗi` trong `TopHeader`.
- **Chuẩn hóa UTC timestamp & Service Worker & CSP & Tea Date**: Thay toàn bộ `Date.parse()` còn sót trên timestamp server bằng `parseServerUtcMs()` (`notifications.ts`, `SettingsModal.tsx`, `catalogV3.ts`, `useGameStore.ts`); giới hạn `CacheFirst` ảnh trong `src/sw.ts` theo same-origin; tách inline script sang `public/boot-watchdog.js` và siết CSP `script-src 'self'`; gửi `leaveTeaDate(true)` khi `pagehide`/`onShutdown()` trong `YardScene.ts`; bổ sung `aria-label` cho nút `Tắm` / `Câu cá` trên mobile (`GameWorldScreen.tsx`); cập nhật gợi ý thiếu RPC lên `0010 – 0023`.
- **Cập nhật `AGENTS.md`**: Chuyển sang quy trình an toàn (không tự ý push migration/deploy Production, không ghi đè thay đổi chưa commit, quy trình migration 6 bước).
- **Kiểm thử thực tế (2026-12-29)**:
  - `npm run typecheck`: **PASS (0 lỗi)**.
  - `npm run test:sql`: **PASS (`38 tables, 38 RLS-enabled, 23 migrations, 0 secret leaks`)**.
  - `npm run test`: **PASS (`19 test files / 142/142 passed`)**.
  - `npm run test:pg:local`: **PASS (`52/52`)** trên PostgreSQL 17 local.
  - `node scripts/test-notification-engine-pg.mjs` & `node scripts/test-migration-0016-pg.mjs`: **PASS (ALL)**.
  - `npm run build`: **PASS (`117 precache entries / 6672.68 KiB`)** + kiểm thử CSP `script-src 'self'` trên Chromium: **`0` violations**.
  - Playwright E2E (4 specs không ghi đè ảnh người dùng): **17 passed, 4 skipped, 0 failed** (`couple-world-immersive.spec.ts` tạm bỏ qua để giữ nguyên 8 ảnh chưa commit trong `reports/couple-world/`).
  - **Live Production Web QA (`npm run test:e2e:live`)** với 2 tài khoản test thật: **3/3 suites PASS (`35/35` bước, `0` lỗi console/page/HTTP/asset/realtime)**.
  - **Kiểm toán chỉ đọc Supabase Production (`ftfdsfxygqdesyfadjib`)**: `23/23` migrations, `38/38` RLS, `0` grant thừa, `21/21` Realtime, `5/5` `REPLICA IDENTITY FULL`, `pg_cron`/`pg_net`/`send-push` ACTIVE (v8), `push_deliveries`: `341` sent / `1185` skipped / `0` failed / `0` dead.
- **Lưu ý còn lại**: Bật `auth_leaked_password_protection` trên Supabase Dashboard (nếu gói hỗ trợ); kiểm thử 2 điện thoại vật lý Android/iOS (`docs/PHASE_1_DEVICE_QA.md`) thực hiện sau khi người dùng muốn.

## 0.1. Đã hoàn thành trong Couple World Immersive Upgrade (2026-12-27)

- **Audit & Đồng bộ tài liệu**: Thêm [docs/COUPLE_WORLD_UPGRADE_AUDIT.md](docs/COUPLE_WORLD_UPGRADE_AUDIT.md) và [docs/COUPLE_WORLD_IMPLEMENTATION.md](docs/COUPLE_WORLD_IMPLEMENTATION.md), đối chiếu chính xác HEAD `d78bad2` + báo cáo playtest Production.
- **Phase 1 — Avatar & A* Movement (`CoupleAvatarEntity.ts`)**: tích hợp `NavigationGrid` A* (không đi xuyên nhà/hồ/rào/nhà máy), chớp mắt tự nhiên, shading NW/sepia, tư thế ngồi cầm tách trà, hào quang đèn lồng đêm mềm, throttle `presence:update` `450ms` kèm `seq` chống gói cũ & snap `> 420px`.
- **Phase 2 — Dynamic Day/Night World (`WorldTimeCycle.ts`)**: chu kỳ 4 buổi `MORNING` / `DAY` / `SUNSET` / `NIGHT` đồng bộ theo `getServerNowMs()` (24 phút/vòng, 0 ghi DB, **tách biệt hoàn toàn khỏi UI Dark Mode**); thay quầng sáng cứng bằng **`tg_soft_glow` radial gradient**, sửa tọa độ glow lỗi thời, gắn glow động theo nhà máy đã xây & đèn sân vườn, thêm đom đóm đêm, phản chiếu trăng hồ sen, tia sáng cửa sổ & glow đèn phòng khách trong `HouseScene`.
- **Phase 3 — Co-op Tea Date (`coop_activity`)**: hoạt động **Tiệc Trà Đôi** tại `picnic_table` trên kênh Realtime `couple-world:<coupleId>` hiện có (0 migration): mời → chấp nhận/từ chối → A* ngồi đối diện 12s với hơi nước/tim bay → rời bàn / xử lý disconnect / chống trùng lặp `sessionId`.
- **Phase 4 & 5 — Living World & QA Polish**: gió lay nhẹ cây đang lớn, phản ứng bụi hoa/bụi cỏ khi avatar đi qua, waddle/thở nhẹ cho vật nuôi, hơi nước bếp `HouseScene`, và badge `Đã có`/`Đã đặt` trong `HouseScreen.tsx` (BUG-13).
- **Kiểm thử**: `npm run verify` PASS (0 lỗi typecheck, `38/38 RLS`, `22 migrations`, `17 files / 127/127 unit tests`, `116 precache`), `npm run test:e2e -- --workers=3` PASS (`19 passed, 8 skipped, 0 failed`), kèm 8 ảnh nghiệm thu tại `reports/couple-world/`.

## 0.2. Đã hoàn thành trong Storybook UI, Playtest Fixes & Phases 2–3 (2026-12-27)

- Đại tu giao diện Storybook Watercolor (`c9e5c7c`, `97d74b1`), hợp nhất `UnifiedFarmShop.tsx`, xử lý BUG-01 → BUG-11 (`tests/unit/playtestFixes.test.ts`).
- Mobile HUD, modal `max-h-[85vh]`, lưới sắp xếp, trạm công cụ bật/tắt & lưới cuộn toàn bộ hạt giống (`7f977f7`, `11d94a8`, `c3f96b1`, `afdcb9b`, `d78bad2`).
- Nền tảng `CoupleAvatarEntity`, 6 emote, proximity heart, duo burst & chuyển đổi điều khiển Chibi/Pet (`49f5a96`, `6f31fe1`, `986ce50`, `b30eeef`).
- Chống treo Service Worker cũ bằng boot watchdog (`1382529`) và báo cáo live playtest (`a4f15ac`).

## 0. Đã hoàn thành trong Pure 2D Polish (2026-12-26)

- **Đồ họa môi trường & nội thất thuần 2D**: `TerrainGenerator.ts` (`tg_yard_terrain_v10`, `tg_house_interior_v2`), nâng cấp 12 sprite nội thất/đạo cụ thú cưng (`scripts/upgrade-2d-cozy-sprites.mjs`), sửa dải viền rừng, đường đất ấm, bãi đỗ sỏi dưới xe tải, sân nhà máy hữu cơ, bờ hồ sen và khoảng hở giữa ruộng 4×4 với hàng rào phía nam.
- **Sửa lỗi bố cục & tương tác**: giới hạn vật nuôi/sản phẩm rơi ở bãi cỏ trước chuồng tránh đè lên cửa chuồng, đồng bộ `ANIMAL_PEN_CATALOG` với `createStarterWorldBuildings()`, pan camera động theo tâm ruộng/chuồng, chặn toast đè thanh đặt công trình, chặn `POINTER_WHEEL` zoom khi trỏ trên modal.
- **Animation & sự sống thế giới**: nhịp thở thú cưng (`sit`/`sad`/`fish`), bóng đổ co giãn theo bước chân, khói ống khói nhà chính, ánh nắng lấp lánh hồ sen, gió lay cây chín, hover highlight toàn cảnh.
- **Kiểm thử tự động & trực quan**: `npm run verify` PASS (100/100 unit tests, 38/38 RLS, 0 secret leaks, production build), `npm run test:e2e -- --workers=3` PASS (17 passed, 4 skipped), `scripts/qa-screenshot.mjs` PASS (0 console/asset error).

## 1. Đã hoàn thành trong v0.7.0 (Branch `feat/v0.6-hayday-overhaul`)

1. **Tăng độ khó & Cân bằng kinh tế (`src/game/core/economyConfig.ts`, `src/lib/serverTime.ts`, SQL `0012`)**:
   - **Thời gian cây trồng Live Mode (UTC server):** Lúa mì 2 phút, Ngô 5 phút, Cà rốt 8 phút, Củ cải 10 phút, Đậu nành 12 phút, Dâu tây 20 phút, Mía 30 phút, Cà chua 40 phút, Hướng dương 60 phút, Tulip 90 phút, Bí ngô 120 phút.
   - **Thời gian vật nuôi Live Mode:** Gà 15 phút, Vịt 20 phút, Bò 30 phút, Cừu 40 phút, Dê 45 phút, Heo 55 phút.
   - **Chống vòng lặp kiếm tiền dễ:** `harvest_plot` chỉ hoàn **đúng 1 hạt giống** (không nhân đôi hạt, không kẹt ở 0 xu) và bỏ thưởng xu miễn phí khi thu hoạch. Giảm giá bán nông sản thô, cân bằng giá mua công trình/vật nuôi/hạt giống/cám fallback.
   - **Chuẩn hóa hiển thị thời gian:** `formatCountdown()` thống nhất trên toàn app (`45 giây`, `2 phút 15 giây`, `1 giờ 15 phút`, `2 giờ 30 phút`).
   - Đã chạy mô phỏng 24 giờ Early/Mid/Late trong `tests/unit/economySimulation.test.ts`.
2. **Cần câu cá có giới hạn lượt dùng (Shared Couple Fishing Rod)**:
   - Thêm `couples.fishing_rod_uses` (mặc định 5, tối đa 20), RPC `buy_fishing_rod` (60 Xu / +5 lượt), kiểm tra & trừ atomic phía server trong `start_fishing_session` dưới advisory lock `tg:fish_couple:<couple_id>`.
   - Hết lượt chặn bắt đầu phiên câu cả ở client lẫn server (`NO_FISHING_ROD`).
   - Đã thả cần dù cá chạy mất vẫn trừ lượt; hủy trước khi server tạo session hoặc lỗi mạng không trừ lượt.
   - Hiển thị số lượt rõ ràng trên nút `🎣 Câu cá (X)` và tab `Sổ cá` trong Cửa hàng.
3. **Thiết kế lại UX chuồng trại, nông trại & Kho Nông Trại (Barn Storage)**:
   - **Procedural pastel 2D assets (`src/game/core/v07Textures.ts`)** (0 chi phí trả phí): `drop_egg`, `drop_duck_egg`, `drop_milk`, `drop_goat_milk`, `drop_wool`, `drop_pork`, `prop_barn_storage`, `prop_care_station`, `prop_farm_tool_station`.
   - **Trạm Chăm Sóc Chuồng Trại (`Animal Care Station`)**: đặt ngay cổng mỗi chuồng, mở khay dụng cụ nổi gọn gàng (kệ thức ăn + dụng cụ thu hoạch dùng nhiều lần: Giỏ trứng, Xô sữa, Kéo cắt len, Khay thu hoạch).
   - **Vật phẩm rơi trực tiếp trên sàn chuồng**: trứng/sữa/len/thịt heo có tọa độ **ổn định theo hash `animal.id + product_ready_at`**, chống chồng lấn, đồng bộ 2 máy, reload không mất/không nhân đôi, thu hoạch bay về Kho Nông Trại.
   - **Trạm Dụng Cụ Nông Trại (`Farm Tool Station`)**: kệ hạt giống, liềm thu hoạch, bình tưới tích hợp `FarmToolMode`, pill trạng thái công cụ chuyển lên `top-center` (`z-30`) không đè nút zoom hay mục tiêu kéo thả trên Mobile.
   - **Kho Nông Trại (`Barn Storage`) & Silo**: công trình 2D riêng trong sân vườn, modal quản lý dung lượng + danh sách vật phẩm + nâng cấp bằng Xu (`upgrade_storage`). Kiểm tra sức chứa phía server (`SILO_FULL`, `BARN_FULL_STORAGE`) **trước khi** xóa cây/sản phẩm/job — kho đầy thì trứng & nông sản vẫn nằm nguyên!
4. **Thông báo tình trạng thú cưng chống spam (`sync_pet_care_alerts`)**:
   - Ngưỡng: Đói ≤ 25, Bẩn ≤ 25, Buồn ngủ ≤ 20 (reset cờ khi hồi phục > ngưỡng + 10).
   - Gửi cho **cả hai thành viên** qua bảng `notifications` kèm `dedupe_key` và `metadata` (`pet_id`, `care_action`).
   - Chạm thông báo trong `NotificationsModal` tự chuyển sang `YardScene`, focus camera vào thú cưng và thực hiện hành động chăm sóc tương ứng.
   - Phân biệt rõ thông báo trong app (Realtime) và Web Push nền khi đóng hẳn ứng dụng.
5. **Nâng cấp đơn hàng NPC đa điều kiện**:
   - **Early (Lv 1–3):** 2 loại | **Mid (Lv 4–7):** 2–4 loại | **Late (Lv 8+):** 3–5 loại.
   - Chỉ chọn vật phẩm đã mở khóa có thật trong catalog, không trùng `item_id`, không chọn `feed_`/`ing_`, thưởng tính server-side theo tổng `sell_price * qty` × hệ số độ phức tạp.

## 2. Đã kiểm thử tự động thành công (Demo Mode & Static)

- `npm.cmd run typecheck`: **PASS (0 lỗi)**.
- `npm.cmd run test:sql`: **PASS (`38 tables, 38 RLS-enabled, 15 migrations, 0 secret leaks`)**.
- `npm.cmd run test`: **PASS (`12 test files / 89/89 tests`)**.
- `npm.cmd run build`: **PASS (`114 precache entries / 5845.99 KiB`)**.
- `npm.cmd run test:e2e -- --workers=3`: **PASS (`14 passed, 4 skipped, 0 failed` trên Desktop Chrome, Mobile Android, Mobile iOS — 0 lỗi console, 0 lỗi asset 404)**.
- **PostgreSQL 17 local (`embedded-postgres`)**: `test:pg:local` (**44/44 PASS**) & `test-notification-engine-pg.mjs` (**ALL PASSED**).

Xem báo cáo đầy đủ tại [docs/audit-pre-major-update/FULL_AUDIT_REPORT.md](docs/audit-pre-major-update/FULL_AUDIT_REPORT.md).

## 3. Lưu ý migration Production (KHÔNG tự chạy)

Danh sách đầy đủ 23 migrations (`0001`–`0023`) và câu lệnh kiểm tra chỉ đọc nằm tại [docs/PHASE_1_DATABASE_AUDIT.md](docs/PHASE_1_DATABASE_AUDIT.md). Chỉ triển khai lên Production (`ftfdsfxygqdesyfadjib`) sau khi kiểm tra danh sách `schema_migrations` thực tế và được người dùng phê duyệt.

## 4. Hạn chế chưa kiểm thử

- Chưa kiểm thử đồng bộ Realtime thực tế trên 2 điện thoại vật lý (Android/iOS) — xem [docs/PHASE_1_DEVICE_QA.md](docs/PHASE_1_DEVICE_QA.md). (Đã thay thế tạm bằng live web Production QA 2 tài khoản thật.)
- Supabase Production đã bật `pg_cron`, `pg_net` và Edge Function `send-push` (v8); chỉ còn khuyến nghị bật `auth_leaked_password_protection` trên Dashboard (xem [docs/PHASE_1_DATABASE_AUDIT.md](docs/PHASE_1_DATABASE_AUDIT.md)).

## 5. Cập nhật branch `feat/notification-engine-background`

- **Migration `0015` (`supabase/migrations/20261224000015_notification_engine_and_push.sql`)**: thêm bảng outbox `public.push_deliveries` (RLS server-only), trigger `AFTER INSERT ON public.notifications` tự enqueue & gọi `pg_net`, trigger chuẩn hóa metadata điều hướng & guard update (`is_read`-only), background engine không cần `auth.uid()` cho thú cưng (chu kỳ reset `hunger_cycle`/`hygiene_cycle`/`energy_cycle`), cây chín, vật nuôi có sản phẩm và nhà máy hoàn thành, kèm `pg_cron` có điều kiện và `REVOKE`/`GRANT` chặt chẽ.
- **Edge Function `send-push` v2**: bỏ fallback `SUPABASE_ANON_KEY → SERVICE_ROLE_KEY`, xác thực nội bộ bằng `x-push-webhook-secret` (constant-time), CORS giới hạn theo `ALLOWED_ORIGINS`, retry exponential backoff, tự vô hiệu hóa subscription HTTP `404`/`410`, và mode `test_self` chỉ gửi tới thiết bị của chính người gọi.
- **Notification Center, SW & Push Settings**: `src/lib/notifications.ts`, `src/lib/push.ts`, `src/sw.ts`, `SettingsModal.tsx`, `useGameStore.ts`, `App.tsx`, `CoupleScreen.tsx`, `GameWorldScreen.tsx`, `YardScene.ts` — hỗ trợ Android PWA & iOS 16.4+ Home Screen PWA, đồng bộ Realtime `INSERT`/`UPDATE`, hủy đăng ký, gửi thử, và điều hướng sâu tới hộp thư / thú cưng / ô đất / chuồng trại / nhà máy / đơn hàng.
