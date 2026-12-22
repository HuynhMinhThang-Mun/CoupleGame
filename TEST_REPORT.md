# TEST REPORT — COUPLEGAME (v0.4.0)

> Ngày kiểm thử: `2026-12-23`
> Branch: `main`

## 1. Automated Verification (`npm run verify`)
| Hạng mục | Lệnh | Kết quả |
| :--- | :--- | :--- |
| TypeScript Strict | `npm run typecheck` | **PASS** (0 lỗi) |
| SQL & Security Audit | `npm run test:sql` | **PASS** (33 bảng, **33/33 bật RLS**, 7 migrations, **0 rò rỉ secret**) |
| Unit & Integration Tests | `npm run test` (Vitest) | **PASS** (5 test files / **28/28 tests**) |
| Production Build + PWA | `npm run build` | **PASS** (`dist/sw.js`, 110 precache entries / 5675.06 KiB) |

### Chi tiết các test suite Vitest
- `tests/unit/serverTime.test.ts` (5 tests) — PASS
- `tests/unit/offlineQueue.test.ts` (4 tests) — PASS
- `tests/unit/supabaseUrl.test.ts` (4 tests) — PASS
- `tests/unit/gameWorld.test.ts` (13 tests — bao gồm test mới v0.4.0: `corn`/`soybean`/`sugarcane`, multi-slot factory queue sorting, order board & delivery truck zero-overlap) — PASS
- `tests/unit/gameArt.test.tsx` (2 tests) — PASS

## 2. Playwright E2E & Responsive Checks (`npm run test:e2e`)
Chạy trên cả 3 thiết bị: `desktop-chrome`, `mobile-android`, `mobile-ios`:
- PWA Manifest & PNG icons & Service Worker (`/sw.js`): **PASS (3/3)**
- Auth/Setup screen render, 0 horizontal overflow, 0 console/page errors: **PASS (3/3)** (sau khi sửa selector `button[type="submit"]` tương thích khi `.env.local` đã gắn Supabase)
- Interactive 2D Farm World (mở thế giới 2D → kiểm tra asset load → mở Bảng Đơn Hàng Xe Tải → giao đơn hàng & cộng xu/tim → mở Cửa Hàng & Nhà Máy → mở Máy Xay Cám → xếp hàng sản xuất `1/2 ô`): **PASS (3/3)**, 0 console errors, 0 failed asset URLs!

## 3. Visual QA Screenshots (Đã kiểm tra trực quan)
- `test-results/v4-desktop-world.png` (`1280×720`): Nhà, thú cưng (`Mochi`, `Bơ`, `Bông`), hồ sen + bến câu, **Bảng Đơn Hàng (`3 sẵn sàng!`)**, **Cửa hàng**, **Máy Xay Cám (`Chế biến 0/2`)**, **Lò Bánh Mì**, **Ruộng ngô/dâu chín (`Thu hoạch!`)** hiển thị sắc nét, không chồng lấn, **60 FPS • WebGL**.
- `test-results/v4-mobile-world.png` (`390×844`): Responsive gọn gàng, 0 tràn màn hình, HUD nổi rõ ràng, xe tải giao hàng hiển thị ở phía Nam.
- `test-results/v4-orders-modal.png` & `test-results/v4-factory-queue.png`: Xu tăng từ **680 → 775 (+95)**, tim tăng **48 → 52 (+4)** ngay sau khi bấm giao đơn hàng bằng xe tải!

## 4. Hạn chế kiểm thử (Báo cáo trung thực)
- **Migration `20261223000007_hayday_farm_core.sql`** đã vượt qua kiểm tra tĩnh SQL & Security Audit (33/33 bảng bật RLS, `FOR UPDATE`, `idempotency_keys`, UTC server time), **chưa được áp dụng trực tiếp lên Supabase Production** vì không có quyền `psql`/backup DB production trong môi trường này.
- **Kiểm thử multiplayer hai tài khoản thật song song trên Supabase Cloud** (A trồng ngô → B thấy Realtime, race condition đồng thời hai trình duyệt thật) cần thực hiện sau khi bạn chạy migration `0007` trên Supabase SQL Editor.
