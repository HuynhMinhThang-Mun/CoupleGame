# NHẬT KÝ SỬA LỖI — TOGETHER GARDEN (Live Gameplay Audit)

- **Ngày thực hiện:** `2026-12-25`
- **Branch:** `fix/live-gameplay-audit` (tạo từ `main` @ `8a6dc20`)
- **Nguyên tắc:** Thay đổi tối thiểu, sửa đúng nguyên nhân gốc, không ẩn nút/xóa tính năng, không chạm vào 12 file chưa commit sẵn có của người dùng.

| STT | File đã sửa / tạo | Nội dung thay đổi | Lý do / Mã lỗi | Kiểm chứng |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `supabase/migrations/20261225000018_live_audit_fixes.sql` *(mới)* | Khóa lại `submit_minigame_score` (`DEPRECATED_RPC` + `REVOKE ALL FROM public, anon, authenticated`); đồng bộ `start_minigame_session`, `flip_memory_pair`, `submit_minigame_session` sang v0.7.3 (`3 lượt/ngày`, `5..25 xu`). | `BUG-LIVE-01` (P0), `BUG-LIVE-10` (P2) | PG17 `test:pg:local`: `0 unexpected grants`, `42501 permission denied`; `test-migration-0016-pg.mjs` & `test-notification-engine-pg.mjs` ALL PASSED |
| 2 | `scripts/verify-sql-schema.mjs` | Thêm rule #8 kiểm tra trạng thái cuối cùng của `submit_minigame_score` không bao giờ còn `GRANT EXECUTE` cho `authenticated`. | Phòng hồi quy `BUG-LIVE-01` | `npm run test:sql` PASS (`38/38 RLS, 18 migrations, 0 secret leaks`) |
| 3 | `src/game/scenes/YardScene.ts` | Import `computeStorageSummary`; chặn âm thanh/hiệu ứng `+2`/`+1` giả khi Silo/Barn đầy trong `applyFarmBrushAt`; chặn double-cast `if (this.fishing.phase !== 'idle') return;`; tự emit `fishing:cancelRequest` khi `fishing:sessionReady` về trễ lúc `phase === 'idle'`. | `BUG-LIVE-02` (P1), `BUG-LIVE-04` (P1) | `preMajorAuditRegression.test.ts`, `typecheck`, `build`, Live Chromium |
| 4 | `src/game/ui/GameWorldScreen.tsx` | Đổi `animate-bounce` → `animate-pulse ring-2` trên nút `CÁ CẮN CÂU`; bỏ `.slice(0, 8)` ở Trạm Dụng Cụ; sửa Demo `water` (không reset cây đã chín) & `fertilize` (báo lỗi thật khi hết phân); dùng `formatCountdown()` ở modal Nhà máy & Seed Picker; mở rộng Shop modal (`max-w-lg` + `sm:flex-wrap`); gắn `pendingKeys` guards cho Live mutations. | `BUG-LIVE-03` (P1), `BUG-LIVE-05` (P1), `BUG-LIVE-07` (P1), `BUG-LIVE-08` (P2), `BUG-LIVE-09` (P2), `BUG-LIVE-11` (P2) | Live Chromium `43/43` + `10/10` PASS; ảnh trước/sau `08_shop_seeds.png`, `12_factory_feed_mill.png`, `18_fishing_catch.png` |
| 5 | `src/game/core/economyConfig.ts` | Sửa `xpNeededForLevel()` từ `100 + 80*lv + 20*(lv-1)^2` → `100 * lv + 25 * (lv - 1)^2` khớp SQL `_xp_needed_for_level` & `serverTime.ts`. | `BUG-LIVE-06` (P1) | `economySimulation.test.ts`, `preMajorAuditRegression.test.ts` |
| 6 | `src/components/screens/CoupleScreen.tsx` | Cập nhật text `5 lượt thưởng` → `3 lượt thưởng` khớp v0.7.3 & migration `0018`. | `BUG-LIVE-10` (P2) | `preMajorAuditRegression.test.ts`, `typecheck`, `build` |
| 7 | `src/components/screens/FarmScreen.tsx` | Hiển thị `+${order.reward_xp} XP` ở tab Đơn hàng; dùng `formatCountdown()` ở Seed Picker; disable nút mua vật nuôi khi `animals.length >= barn_capacity`. | `BUG-LIVE-08`, `BUG-LIVE-13` (P2) | `typecheck`, `build` |
| 8 | `src/components/screens/PetsScreen.tsx` | Bổ sung `disabled={Boolean(pendingKeys[...])}` cho nút cho ăn, mua thức ăn, ăn nhẹ miễn phí và đeo phụ kiện. | `BUG-LIVE-11` (P2) | `typecheck`, `build` |
| 9 | `src/components/auth/CoupleLinkScreen.tsx` | Trim-validate tên khu vườn `>= 2` ký tự; thêm `genBusy` chống double-click sinh mã mời; báo lỗi rõ nếu clipboard copy thất bại. | `BUG-LIVE-12` (P2) | `typecheck`, `build` |
| 10 | `src/components/common/SettingsModal.tsx` | Đổi fallback version `'0.7.2'` → `'0.7.3'`. | `BUG-LIVE-13` (P2) | `typecheck`, `build` |
| 11 | `src/components/auth/SetupGuideScreen.tsx` | Cập nhật hướng dẫn `8 file SQL` → `các file SQL (0001–0018)`. | `BUG-LIVE-13` (P2) | `typecheck`, `build` |
| 12 | `src/lib/supabase.ts` | Cập nhật thông báo lỗi thiếu RPC từ `0017` → `0018`. | `BUG-LIVE-13` (P2) | `preMajorAuditRegression.test.ts` |
| 13 | `tests/unit/preMajorAuditRegression.test.ts` | Cập nhật assertion `0018` và thêm 2 regression tests mới (khóa `submit_minigame_score`, parity `xpNeededForLevel` & mini-game, guards `YardScene`/`GameWorldScreen`). | Regression coverage | `npm run test` (**12 files / 92 passed**) |
