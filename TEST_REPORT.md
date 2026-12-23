# TEST REPORT — TOGETHER GARDEN (v0.7.0)

> Ngày kiểm thử: `2026-12-23`
> Branch: `feat/v0.6-hayday-overhaul`

## 1. Automated Verification
| Hạng mục | Lệnh | Kết quả |
| :--- | :--- | :--- |
| TypeScript Strict | `npm.cmd run typecheck` | **PASS** (0 lỗi) |
| SQL & Security Audit (static) | `npm.cmd run test:sql` | **PASS** (`37 tables, 37 RLS-enabled, 12 migrations, 0 secret leaks`) |
| Unit & Simulation Tests | `npm.cmd run test` (Vitest) | **PASS** (`10 test files / 59/59 tests`) |
| Production Build + PWA | `npm.cmd run build` | **PASS** (`dist/sw.js`, `113 precache entries / 5795.91 KiB`) |
| Playwright E2E (3 viewports) | `npx.cmd playwright test --workers=3` | **PASS** (`12/12 tests`, 0 console errors, 0 asset 404s) |

### Chi tiết các bài test Vitest v0.7.0
- `tests/unit/economySimulation.test.ts` (7 tests) — PASS:
  - Thời gian Live Mode cho cả 11 cây trồng (2p → 120p) và 6 loài vật nuôi (15p → 55p).
  - Hoàn đúng 1 hạt giống (chống vòng lặp nhân đôi hạt & không kẹt ở 0 xu).
  - Mô phỏng 24 giờ Early/Mid/Late (lợi nhuận tăng đều, không lạm phát quá nhanh).
  - Đơn hàng NPC theo cấp độ (Early 2, Mid 2–4, Late 3–5), không trùng `item_id`, chỉ item đã mở khóa, thưởng tăng theo độ phức tạp.
  - Phân tách Silo/Barn, giới hạn cần câu (60 xu / +5 lượt / max 20), ngưỡng cảnh báo pet (`hunger≤25`, `hygiene≤25`, `energy≤20`).
  - Kiểm tra tĩnh migration `0012` có đủ `NO_FISHING_ROD`, `buy_fishing_rod`, `BARN_FULL_STORAGE`, `SILO_FULL`, `upgrade_storage`, `sync_pet_care_alerts`, `_generate_balanced_order`, và không có `DROP TABLE` / `TRUNCATE`.
- `tests/unit/serverTime.test.ts` (5 tests) — PASS: chuẩn hóa `formatCountdown` (`45 giây`, `2 phút 15 giây`, `2 phút`, `1 giờ 15 phút`, `2 giờ 30 phút`, `2 giờ`).
- `tests/unit/remediationV051.test.ts` (11 tests) — PASS: cập nhật kiểm tra đồng bộ giá cá với migration `0012`.
- 7 suite còn lại (`placementGrid`, `offlineQueue`, `persistenceOverhaul`, `supabaseUrl`, `gameWorld`, `auditRegression`, `gameArt`) — PASS 100%.

## 2. Playwright E2E (Demo Mode — Chrome, Android, iOS)
Tất cả **12/12 bài test** PASS (`29.0s`):
- `tests/e2e/hayday-overhaul.spec.ts` (3/3):
  - Mở **Trạm Dụng Cụ Nông Trại**, chọn **Liềm** và quét gặt, chọn **hạt lúa mì** và quét gieo, bấm **Xong** quay lại camera & đóng trạm.
  - Kiểm tra hiển thị `Câu cá (5)` và mở modal **Kho Nông Trại & Silo**.
  - Kiểm tra tab Xây dựng, Ghost Placement Preview, `Vào nhà → Bài trí → Reload → Ra vườn`, mobile landscape `844×390`.
- `tests/e2e/pwa-and-responsive.spec.ts` (9/9):
  - PWA manifest, icons, service worker `/sw.js`, Auth/Setup, Order Board truck delivery, Factory queue.

### Lỗi UX phát hiện & đã sửa trong Playwright v0.7
- Trên viewport `mobile-ios`, pill công cụ đang dùng (`Đang kéo... [Xong]`) khi nằm trong `stationTray` góc dưới phải bị nút `Căn giữa thú cưng` (cũng `z-20`) chặn pointer event. Đã chuyển pill lên `top-center` (`fixed top-14 left-1/2 -translate-x-1/2 z-30`) và nâng `stationTray` lên `z-30` → `12/12` PASS sạch!

## 3. Phân biệt rõ phần đã verify vs chưa verify live
- **Đã verify tự động (Demo Mode & Static):** typecheck, SQL static check, 59/59 unit tests, production build + PWA, 12/12 Playwright E2E trên 3 viewport giả lập.
- **Chưa verify Live (cần chạy migration `0012` và test thật):**
  - Hai thiết bị thật (Android/iOS) tương tác đồng thời với Supabase Live (cùng nhìn thấy trứng trên sàn, trừ lượt câu cá chung, đồng bộ thông báo thú cưng).
  - Concurrent PostgreSQL race conditions thực tế trên Supabase Staging/Production (`start_fishing_session`, `interact_farm_animal`, `upgrade_storage`, `fulfill_order`).
  - Mất mạng 4G/Wi-Fi thật và khôi phục.
