# PROJECT STATUS — TOGETHER GARDEN

Cập nhật lần cuối: `2026-12-23` (Phiên bản `0.6.0` — Hay Day Gameplay Overhaul & Free Building Placement)

## 1. Đã hoàn thành trong workspace (v0.6.0 — Branch `feat/v0.6-hayday-overhaul`)

- **P0-A — Sửa triệt để lỗi lưu vị trí nội thất (`HouseScene`)**:
  - Ánh xạ đầy đủ **9/9 món nội thất di chuyển được** (`HOUSE_DB_ITEM_MAP`: sofa, bàn trà, đèn, giường, tủ, bếp, nệm thú cưng, bát ăn, bóng đồ chơi) với `slot_index` duy nhất, không ghi đè nhau.
  - Bổ sung **Xoay (`rotation`), Lật (`flipped`), Khôi phục mặc định**, hoàn tác (rollback) tự động khi server báo lỗi hoặc ngoại tuyến.
  - Chỉ hiện thông báo lưu thành công sau khi server xác nhận (`decoration:saveResult`).
  - Backfill an toàn 9 hàng starter trong SQL `0011` (`ON CONFLICT DO NOTHING`) để kéo thả ngay mà không gặp `INSUFFICIENT_ITEM`.
  - Hỗ trợ lưu bền vững đầy đủ cả trong **Demo Mode**.
- **P0-B — Sửa lỗi pet khi chuyển giữa Nhà và Vườn**:
  - Khắc phục lỗi nghiêm trọng trong **Phaser 4.3.0**: `this.sys.isActive()` trả `false` khi chuyển scene qua `fadeOut` → `this.scene.start(...)`, khiến `applySnapshot()` bỏ qua việc spawn thú cưng (`petsSize: 0` trước reload). Đã thay bằng cờ `isShuttingDown || isTransitioning`.
  - Lưu checkpoint (`world_scene`, `world_x`, `world_y`, `facing`, `current_action`) **trước khi chuyển scene**, định kỳ trong cả `YardScene` lẫn `HouseScene`, và trên `pagehide`/`onShutdown`.
  - `PreloadScene` tự mở đúng scene đã lưu khi tải lại ứng dụng (`resolveInitialWorldScene`).
  - Khôi phục `facing` & `current_action`, chỉ hiển thị pet đúng scene (không nhân đôi, không biến mất).
  - `useGameStore.savePetWorldPosition` cập nhật optimistic & đồng bộ phản hồi server ngay vào `s.pets`.
- **P1-A — Trồng trọt & Thu hoạch bằng kéo thả (Hay Day-style)**:
  - Thanh công cụ `Chọn | Gieo | Gặt | Tưới | Cám gà | Cám bò` hoạt động mượt trên cả chuột Desktop lẫn cảm ứng Mobile, **không xung đột kéo camera / gọi thú cưng**.
  - Kéo qua nhiều ô đất để gieo / gặt / tưới liên tiếp; trừ đúng hạt trong kho và dừng khi hết hạt.
  - Cây lớn theo 3 giai đoạn theo giờ UTC server (`sprout → growing → ripe`), không bao giờ chết khi nghỉ chơi.
  - Thu hoạch hoàn lại **hạt giống + nông sản**, kèm hoạt ảnh **vật phẩm bay vào rổ kho** + sparkle + âm thanh.
- **P1-B — Chăn nuôi với 4 chuồng riêng biệt & kéo thả cho ăn**:
  - Tách riêng 4 khu chuồng có ranh giới, hàng rào, màu nền, nhãn trạng thái (`Trống`, `Đói`, `Đang tạo`, `Sẵn sàng`) và vật nuôi đi dạo đúng khu vực:
    - **Chuồng Gà & Vịt** (`chicken_coop`) → `feed_poultry` → Trứng
    - **Bãi Cỏ Bò Sữa** (`cow_pasture`) → `feed_cattle` → Sữa Bò
    - **Bãi Cỏ Cừu & Dê** (`sheep_pasture`) → `feed_cattle` → Len Cừu / Sữa Dê
    - **Chuồng Heo Hồng** (`pig_pasture`) → `feed_cattle` → **Thịt Heo (`prod_pork`)**
  - Công cụ **Cám gà / Cám bò** kéo thả qua vật nuôi đói để cho ăn liên tiếp; fallback bằng xu nhỏ nếu hết cám để không kẹt gameplay.
- **P2 — Cửa hàng & Tự do xây dựng / di chuyển công trình (`world_buildings`)**:
  - Chuyển 4 chuồng, 4 nhà máy và đồ trang trí sân vườn sang hệ thống **`world_buildings`** động (bảng PostgreSQL mới + RLS + Realtime).
  - Mua công trình tại tab **`Xây dựng`** → xuất hiện trong **Kho xây dựng** → kéo thả **Ghost Preview** bắt lưới **32px** (Xanh = hợp lệ, Đỏ = chồng lấn / ngoài bản đồ / ao / nhà / ruộng).
  - Hỗ trợ **Xoay 90°**, **Lật**, **Cất kho** (công trình không thiết yếu), **Hủy** (không mất tiền/vật phẩm), và chế độ **`Sắp xếp`** di chuyển mọi công trình đã đặt + tự cập nhật collision `NavigationGrid` & vị trí vật nuôi trong chuồng!
- **P3 — Cân bằng kinh tế & tiến trình (`src/game/core/economyConfig.ts`)**:
  - Bảng kinh tế 3 giai đoạn **Early (Lv 1–3) / Mid (Lv 4–7) / Late (Lv 8+)** với `xpNeededForLevel`, `getPlotUnlockCost`, `computeOrderReward`, **Silo/Barn storage counters** (`Kho nông sản` / `Kho thành phẩm`).
  - Đã kiểm chứng tự động bằng mô phỏng trong `tests/unit/economySimulation.test.ts`.
- **Database Migration mới (`supabase/migrations/20261223000011_hayday_overhaul_freebuild.sql`)**:
  - **37 bảng / 37 bật RLS / 11 migrations / 0 rò rỉ secret**.
  - Tuân thủ đầy đủ chuẩn bảo mật `0010`: `_assert_active_couple_member`, `_lock_idempotency`, `_lock_world_layout`, `REVOKE PUBLIC/anon/authenticated` + `GRANT` allowlist.

## 2. Đã kiểm thử tự động thành công

- `npm.cmd run typecheck`: **PASS (0 lỗi)**.
- `npm.cmd run test:sql`: **PASS (`37 tables, 37 RLS-enabled, 11 migrations, 0 secret leaks`)**.
- `npm.cmd run test`: **PASS (`10 test files / 57 tests`)**.
- `npm.cmd run build`: **PASS (`113 precache entries / 5766.32 KiB`)**.
- `npx.cmd playwright test --workers=3`: **PASS (`12/12 tests` trên Desktop Chrome, Mobile Android, Mobile iOS — 0 lỗi console, 0 lỗi asset 404, 0 tràn ngang)**.

## 3. Cần thao tác thủ công của bạn

- **Không tự ý chạy migration trên Supabase Production.** Hãy backup & kiểm thử trên Supabase Staging trước khi chạy các migration còn thiếu theo thứ tự: `0009` → `0010` → **`20261223000011_hayday_overhaul_freebuild.sql`**.
- **Kiểm thử Live 2 thiết bị thật trên Supabase Cloud**: kéo thả nội thất/công trình trên máy A → kiểm tra Realtime & reload trên máy B, chuyển pet giữa nhà và vườn, test mất mạng rồi kết nối lại.

## 4. Hạn chế hiện tại

- **Chưa kiểm thử PostgreSQL Staging trực tiếp** (máy hiện không có `psql`/`docker`/Staging DB riêng).
- **Dung lượng precache PWA**: `5766.32 KiB / 6144 KiB` (nên nén PNG sang WebP khi thêm sprite mới).
