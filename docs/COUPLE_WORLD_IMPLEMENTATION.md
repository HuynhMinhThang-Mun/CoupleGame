# BÁO CÁO TRIỂN KHAI — COUPLE WORLD IMMERSIVE UPGRADE

> **Ngày hoàn thành:** 2026-12-27  
> **Branch:** `main` (base `d78bad279bd8fd2420e6d98c0d509066e6b1424`)  
> **Kiến trúc:** Giữ nguyên **100% Pure 2D** (`Phaser 4.3.0`, `React 19`, `TypeScript`, `Zustand`, `Supabase Realtime`).  
> **Database / Migration:** **0 migration mới, 0 thay đổi schema/RLS/RPC, 0 ghi tọa độ/thời gian vào PostgreSQL.**

---

## 1. Phân Loại Rõ Ràng Các Hạng Mục

### A. Đã có trước khi thực hiện (Không xây lại)
- `CoupleAvatarEntity` Chibi 2D với 6 palette (`bunny_peach`, `bear_honey`, `cat_cream`, `dog_mochi`, `fox_amber`, `panda_bamboo`), 6 emote đồng bộ (`wave`, `heart`, `hug`, `kiss`, `blossom`, `cheer`), proximity hearts, duo bursts và chuyển đổi điều khiển Chibi/Pet.
- Shared Farm, Shared Pets, Shared Home, Couple Space, Synergy tưới hộ (`coop:synergyBurst`), offline-first IndexedDB, Supabase Realtime channel `couple-world:<coupleId>`.
- Các hiệu ứng Living World: cánh hoa anh đào, lá sồi rơi, bướm bay, chim bay, bóng mây trôi, khói ống khói nhà chính, cánh quạt & khói nhà máy, gợn nước/bóng cá/lấp lánh mặt hồ, ambient motes, bóng đổ định hướng `ShadowSystem.ts`, parallax tán lá tiền cảnh.
- Các bản vá Playtest trước đó (`c9e5c7c`, `7f977f7`, `97d74b1`, `d78bad2`): BUG-01, BUG-02, BUG-03, BUG-04, BUG-05, BUG-06, BUG-07, BUG-09, BUG-10 đã được xử lý sẵn trên HEAD.

### B. Đã có nhưng được cải tiến trực tiếp
1. **`src/game/avatars/CoupleAvatarEntity.ts`**:
   - Tích hợp **A* `NavigationGrid` pathfinding** (`setNavGrid()`, `walkTo()`, `resolveSafePoint()`), chống đi xuyên nhà, hồ sen, hàng rào, nhà máy và nội thất.
   - Bổ sung chớp mắt tự nhiên (`eyesClosed`), highlight vai/tóc hướng NW, viền nâu sepia `#5a3b2c` thống nhất, bóng đổ đôi (mềm + contact AO), tư thế ngồi uống trà (`setSeated`, `cupBadge`), hào quang đèn lồng ấm ban đêm (`setNightGlow` dùng `tg_soft_glow`).
   - Nâng cấp đồng bộ mạng: `acceptRemotePacket(seq, updatedAt)` chặn gói tin cũ/sai thứ tự và tự snap nếu lệch `> 420px`.
2. **`src/game/scenes/YardScene.ts` & `src/game/scenes/HouseScene.ts`**:
   - Nâng cấp `twilightOverlay` + `twilightGlows` + `warmOverlay` thành hệ thống ánh sáng động 4 buổi (`MORNING`, `DAY`, `SUNSET`, `NIGHT`).
   - **Sửa bug tọa độ stale** từ map cũ `2000×1360` sang đúng tọa độ `2560×1760` và gắn quầng sáng động theo **`buildingVisuals`** (nhà máy **đã xây**, `deco_lantern_garden`, `deco_fountain`, `deco_arch_flower`).
   - **Tách hoàn toàn** UI Dark Mode khỏi chu kỳ ngày/đêm trong thế giới 2D.
   - Throttle đồng đều `presence:update` (`450ms`) kèm `seq`, `facing`, `isMoving`, `sittingAt` ở cả Yard và House; giữ nguyên trạng thái khi reconnect.
   - `HouseScene`: thêm tia sáng cửa sổ đổi màu theo thời gian (`windowTintOverlay`), quầng sáng `furn_lamp` mềm (`lampGlowHalo`) di chuyển theo đèn khi bài trí, và hơi nước nhẹ từ quầy bếp (`kitchenSteamTimer`).
   - `YardScene`: thêm gió lay nhẹ cho cây đang lớn (`sprout`/`growing`), phản ứng bụi hoa/bụi cỏ khi avatar bước ngang (`lastFloraRustleAt`, cooldown 2.2s), và chuyển động waddle/thở nhẹ cho vật nuôi trong chuồng.
3. **`src/game/world/ShadowSystem.ts`**:
   - Bổ sung texture **`tg_soft_glow`** (radial gradient mềm mịn 256×256 baked 1 lần duy nhất, WebGL-batched) thay thế hoàn toàn vòng tròn `add.circle` cứng cạnh ở mọi đèn lồng, cửa sổ, nhà máy, đèn phòng khách, mặt trăng hồ sen và avatar.
4. **`src/stores/useGameStore.ts`**:
   - Mở rộng **cùng kênh `couple-world:<coupleId>`** (vẫn đúng 1 channel duy nhất!) với event broadcast `coop_activity` và metadata presence (`seq`, `isMoving`, `sittingAt`, `facing`).
5. **`src/components/screens/HouseScreen.tsx` (BUG-13 còn sót)**:
   - Hiển thị rõ badge `Đã có xN` và `Đã đặt (N)` trong modal chọn nội thất bài trí.

### C. Tính năng MỚI thực sự được tạo
1. **`src/game/world/WorldTimeCycle.ts`**:
   - Chu kỳ ngày/đêm 4 giai đoạn **24 phút/vòng**, tính xác định từ `getServerNowMs()` (đồng bộ UTC máy chủ — hai người luôn nhìn thấy cùng một buổi, 0 ghi DB, 0 ảnh hưởng timer trồng trọt/năng lượng/kinh tế).
   - Smoothstep keyframe interpolation cho ánh sáng ambient, quầng ấm, đom đóm, sao, phản chiếu trăng hồ sen, bóng mây và ánh sáng cửa sổ nhà.
   - Hỗ trợ `?worldTime=morning|day|sunset|night` và `setWorldTimeSpeedForDev()` phục vụ kiểm thử/QA.
   - Pill trạng thái nhỏ gọn trên HUD (`data-testid="world-time-badge"`).
2. **Hoạt động Co-op: Tiệc Trà Đôi (`tea_date`) tại `picnic_table`**:
   - Đầy đủ vòng đời: mời (`☕ Rủ người yêu uống trà` từ Interaction Wheel hoặc `💕 Đôi → ☕ Mời trà`) → chấp nhận/từ chối (hết hạn sau 25s) → cả 2 avatar tìm đường A* tới 2 ghế đối diện → ngồi cầm tách trà có hơi nước, aura hồng ấm & tim bay 12s → hoàn tất / rời bàn / tự hủy khi đối phương rời phòng / chống lặp gói tin bằng `seenSessionIds`.
   - Hoạt động mượt cả trên Live Mode (Realtime `coop_activity`) và Demo Mode (partner AI tự đồng ý sau 1.2s).
3. **Âm thanh chuyển buổi & trà chiều (`SoundEngine.ts`)**:
   - Thêm `playTeaChime()` và `playWorldPhaseCue()` nhẹ nhàng bằng Web Audio API.

---

## 2. Danh Sách File Đã Tạo / Sửa

- **Tạo mới:**
  - `src/game/world/WorldTimeCycle.ts`
  - `docs/COUPLE_WORLD_UPGRADE_AUDIT.md`
  - `docs/COUPLE_WORLD_IMPLEMENTATION.md`
  - `tests/unit/coupleWorldImmersive.test.ts`
  - `tests/e2e/couple-world-immersive.spec.ts`
- **Chỉnh sửa:**
  - `src/game/core/types.ts`
  - `src/game/avatars/CoupleAvatarEntity.ts`
  - `src/game/world/ShadowSystem.ts`
  - `src/game/audio/SoundEngine.ts`
  - `src/game/core/worldConfig.ts`
  - `src/game/scenes/YardScene.ts`
  - `src/game/scenes/HouseScene.ts`
  - `src/game/ui/GameWorldScreen.tsx`
  - `src/stores/useGameStore.ts`
  - `src/components/screens/HouseScreen.tsx`
  - `tests/unit/phase2DepthHud.test.ts`
  - Sửa selector nút demo cũ (`Dạo thử khu vườn`) trong 4 E2E spec: `tests/e2e/gameplay-stabilization.spec.ts`, `tests/e2e/hayday-overhaul.spec.ts`, `tests/e2e/pwa-and-responsive.spec.ts`, `tests/e2e/responsive-portrait-landscape.spec.ts`
  - Tài liệu: `PROJECT_STATUS.md`, `CHANGELOG.md`, `ASSET_MANIFEST.md`

---

## 3. Asset Pipeline
- Không thêm file PNG ngoài mới; bổ sung 1 texture runtime duy nhất `tg_soft_glow` (`256×256` RGBA radial gradient, baked 1 lần trong `src/game/world/ShadowSystem.ts`).

---

## 4. Kết Quả Kiểm Thử Thực Tế

| Kiểm tra | Lệnh | Kết quả |
| :--- | :--- | :--- |
| TypeScript Strict | `npm run typecheck` | **PASS** (0 lỗi) |
| SQL & Security Audit | `npm run test:sql` | **PASS** (`38 tables, 38 RLS-enabled, 22 migrations, 0 secret leaks`) |
| Unit & Regression Tests | `npm run test` | **PASS** (`17 test files / 127/127 tests`, gồm 10 test mới trong `coupleWorldImmersive.test.ts`) |
| Production Build + PWA | `npm run build` | **PASS** (`116 precache entries / 6663.85 KiB`) |
| Playwright E2E Suite | `npm run test:e2e -- --workers=3` | **PASS** (`19 passed, 8 skipped, 0 failed` trên `desktop-chrome`, `mobile-android`, `mobile-ios`) |

### Regression Phát Hiện & Đã Khắc Phục Trong Quá Trình Kiểm Thử
1. `tests/unit/phase2DepthHud.test.ts` còn assertion cũ `0x1e2144` → cập nhật sang `initLighting.ambientColor`.
2. 4 E2E spec cũ còn tìm nhãn nút `Chơi thử|Demo|2D` đã được đổi ở BUG-11 thành **`Dạo thử khu vườn`** → cập nhật selector giúp toàn bộ 19/19 E2E pass.
3. Kiểm tra ảnh chụp ban đầu phát hiện quầng sáng `add.circle` có viền tròn cứng và chiếu sáng cả nhà máy chưa xây → thay bằng **`tg_soft_glow` radial gradient** và chỉ bật glow cho nhà máy `st?.isBuilt === true`.

---

## 5. Bằng Chứng Trực Quan

Tất cả ảnh chụp kiểm thử lưu tại `reports/couple-world/`:
- `morning_yard_desktop.png` — Ánh sáng bình minh đào vàng dịu nhẹ.
- `day_yard_desktop.png` — Ban ngày sáng rõ tự nhiên.
- `sunset_yard_desktop.png` — Hoàng hôn vàng cam ấm áp, đèn bắt đầu nổi bật.
- `night_yard_desktop.png` — Ban đêm xanh chàm dịu, đèn lồng/cửa sổ/máy xay cám đã xây tỏa sáng mềm mại, đom đóm & mặt trăng hồ sen rõ nét.
- `tea_date_active_sunset.png` — Hai avatar ngồi đối diện tại bàn trà ngoài trời cầm tách trà cùng aura hồng & banner `Đang thưởng trà cùng Người yêu • 10s [Rời bàn]`.
- `house_dark_ui_sunset.png` — Nội thất nhà hoàng hôn với tia sáng cửa sổ & quầng đèn mặt trăng mềm.
- `night_yard_mobile_390.png` — Giao diện mobile dọc `390×844` gọn gàng, 0 chồng lấn.
- `day_world_with_dark_ui.png` — Chứng minh Dark Mode giao diện độc lập hoàn toàn với ban ngày trong thế giới game.

---

## 6. Giới Hạn Chưa Kiểm Thử
- **Không có thiết bị vật lý Android/iOS** để kiểm chứng touch pinch, nhiệt độ/pin, Web Push nền hoặc độ trễ mạng 4G thực tế.
- **Không chạy kiểm thử ghi dữ liệu trên Supabase Production** theo quy tắc an toàn của `AGENTS.md` (chỉ kiểm thử tự động trong Demo Mode và 2 browser contexts cô lập trên local preview).
- **Hiệu năng FPS:** Chưa chạy benchmark so sánh cùng điều kiện trên điện thoại tầm trung; toàn bộ glow dùng 1 texture `tg_soft_glow` batched và tự tắt đom đóm/mây/bụi lá khi bật chế độ tiết kiệm pin (`lowPerfMode`).
