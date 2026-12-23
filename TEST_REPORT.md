# TEST REPORT — TOGETHER GARDEN (v0.6.0)

> Ngày kiểm thử: `2026-12-23`
> Branch: `feat/v0.6-hayday-overhaul`

## 1. Automated Verification
| Hạng mục | Lệnh | Kết quả |
| :--- | :--- | :--- |
| TypeScript Strict | `npm.cmd run typecheck` | **PASS** (0 lỗi) |
| SQL & Security Audit (static) | `npm.cmd run test:sql` | **PASS** (`37 tables, 37 RLS-enabled, 11 migrations, 0 secret leaks`) |
| Unit & Simulation Tests | `npm.cmd run test` (Vitest) | **PASS** (`10 test files / 57/57 tests`) |
| Production Build + PWA | `npm.cmd run build` | **PASS** (`dist/sw.js`, `113 precache entries / 5766.32 KiB`) |
| Playwright E2E (3 viewports) | `npx.cmd playwright test --workers=3` | **PASS** (`12/12 tests`, 0 console errors, 0 asset 404s) |

### Chi tiết các test suite Vitest mới & cập nhật
- `tests/unit/economySimulation.test.ts` (5 tests) — PASS: kiểm chứng vòng lặp hoàn hạt giống, phân tầng Early/Mid/Late, biên lợi nhuận đơn hàng xe tải, phân tách 4 chuồng vật nuôi, Silo/Barn storage.
- `tests/unit/placementGrid.test.ts` (3 tests) — PASS: bắt lưới 32px, xoay footprint, zero-overlap trên starter buildings, chặn đặt ngoài map/ao/ruộng/công trình khác.
- `tests/unit/persistenceOverhaul.test.ts` (4 tests) — PASS: ánh xạ đủ 9 nội thất `HouseScene` không trùng slot, hydrate rotation/flip, khôi phục pet `world_scene/x/y/facing/action` & scene khởi tạo khi reload.
- `tests/unit/remediationV051.test.ts` (11 tests) — PASS (đã cập nhật 3 assert shape để kiểm tra thêm `rotation` & `action`).
- `tests/unit/gameWorld.test.ts` (13 tests) — PASS (đã cập nhật kiểm tra zero-overlap cho 4 chuồng & 4 nhà máy).
- Các suite cũ khác (`serverTime`, `offlineQueue`, `supabaseUrl`, `auditRegression`, `gameArt`) — PASS 100%.

## 2. Playwright E2E & Visual QA (Demo Mode — Chrome, Android, iOS)
Tất cả **12/12 bài test** PASS trên `desktop-chrome`, `mobile-android`, `mobile-ios`:
- `tests/e2e/hayday-overhaul.spec.ts` (3/3):
  - Khởi động YardScene với 4 chuồng riêng biệt, nhà máy, thanh công cụ kéo thả, bảng đơn hàng.
  - Quét cọ `Thu hoạch` & `Gieo hạt` trên lưới đất không gây xung đột camera/lỗi console.
  - Mở Shop (`Kho nông sản: 56/60 • Kho thành phẩm: 25/50`) → tab `Xây dựng` → mua `Bồn Hoa Pastel` (70 xu) → vào **Ghost Placement Preview** (lưới 32px + khung đỏ/xanh) → bấm `Hủy` xác nhận vật phẩm còn nguyên trong kho (`Cửa hàng (1)`).
  - Chuyển `Vào nhà` → bật `Bài trí` → reload trang → **tự mở lại đúng `HouseScene`** (vì `pet.world_scene === 'house'`) → quay lại `Ra vườn` → kiểm tra mobile landscape `844×390`.
- `tests/e2e/pwa-and-responsive.spec.ts` (9/9):
  - PWA manifest, icons, service worker `/sw.js`, Auth/Setup screen, Order Board truck delivery, Factory queue `1/2 ô`.

### Lỗi thật đã phát hiện & sửa nhờ kiểm tra screenshot
1. **Phaser 4.3.0 transition pet visibility bug**: Sau khi chuyển `YardScene → HouseScene`, `this.sys.isActive()` vẫn trả `false` bên trong `create()` và callback `scene:changed` đầu tiên, làm `applySnapshot()` bỏ qua spawn thú cưng (`petsSize: 0`). Đã sửa bằng cờ `isShuttingDown || isTransitioning` trong cả `HouseScene.ts` và `YardScene.ts`.
2. **Mobile portrait HUD overlap & clipping**: Đã xếp thanh công cụ nông trại gọn gàng phía trên thanh thú cưng trên màn `<640px`, thu gọn nút top bar để vừa khít `390px`, và wrap tab trong Shop modal.

### Screenshots đã kiểm tra trực quan
- `test-results/v6-desktop-yard.png` (`1280×720`): 4 chuồng riêng biệt (`Bãi Cỏ Cừu & Dê`, `Chuồng Heo Hồng` với heo hồng...), nhà máy gió `Máy Xay Cám (0/2)`, thanh công cụ `Chọn | Gieo | Gặt | Tưới | Cám gà (4) | Cám bò (4)`.
- `test-results/v6-mobile-portrait-yard.png` (`390×844`): Zero overlap, top bar vừa khít 390px.
- `test-results/v6-build-shop.png`: Tab `Xây dựng` hiển thị rõ cấp mở khóa (`Cần cấp 4` cho Chuồng Heo Hồng) & dung lượng kho Silo/Barn.
- `test-results/v6-placement-ghost.png`: Lưới đặt 32px + ghost box **đỏ** khi đè lên ruộng, `71 FPS • WebGL`, badge `Cửa hàng (1)`.
- `test-results/v6-house-edit.png`: **`Mochi` hiển thị đúng tại `(520, 590)`** trong phòng khách cùng đủ 9 món nội thất (`71 FPS • WebGL`).
- `test-results/v6-mobile-landscape-yard.png` (`844×390`): **`Mochi`, `Bơ`, `Bông`** hiển thị đầy đủ sau reload & quay về `YardScene` (`80 FPS • WebGL`).

## 3. Phân biệt rõ phần đã verify vs cần kiểm thử trên Supabase thật
- **Đã verify tự động**: TypeScript strict, SQL static security audit, unit/simulation tests (57/57), production build + PWA, Playwright E2E + visual screenshots trong Demo Mode (3 thiết bị giả lập).
- **Chưa verify live (cần bạn chạy migration `0011` & test thật)**:
  - Concurrent PostgreSQL transactions cho `buy_world_building`, `place_world_building`, `store_world_building`, `save_decoration_layout` (p_rotation), `harvest_plot` (seed return), `interact_farm_animal` (feed).
  - RLS cross-couple isolation & Realtime sync đồng thời trên 2 thiết bị thật (A kéo nội thất / đặt nhà máy → B thấy ngay).
  - Mất mạng 4G/Wi-Fi thật và khôi phục trên điện thoại Android/iOS.
