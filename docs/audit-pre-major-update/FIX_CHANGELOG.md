# FIX CHANGELOG — COUPLEGAME (Pre-Major Update Stabilization)

- **Branch:** `audit/pre-major-update-stabilization`
- **Base commit:** `6ce931c` (`origin/main`)
- **Nguyên tắc:** Không sửa migration cũ (`0001`–`0015`), không thêm gameplay mới, không phá vỡ thay đổi chưa commit sẵn có trên máy, chỉ sửa lỗi thực chất có kiểm chứng.

## 1. Danh sách file mã nguồn đã chỉnh sửa

| File | Nội dung sửa chữa | Bug liên quan |
| :--- | :--- | :--- |
| `src/stores/useGameStore.ts` | Thêm `passwordRecovery`, `updatePassword()`, `dismissPasswordRecovery()`, lắng nghe `PASSWORD_RECOVERY`. Kiểm tra `last_user_id` & `members` trước khi hydrate IndexedDB snapshot. Bổ sung Realtime `DELETE` (`farm_animals`, `decorations`, `world_buildings`), `messages UPDATE`, `diaries`, `couple_question_answers`. Thêm rollback + toast khi lỗi ở `markMessagesRead`, `markNotificationRead`, `markAllNotificationsRead`. | BUG-AUD-01, BUG-AUD-02, BUG-AUD-07, BUG-AUD-08 |
| `src/App.tsx` | Hiển thị modal **Đặt lại mật khẩu mới** khi `passwordRecovery && session` (tối thiểu 6 ký tự, kiểm tra xác nhận khớp). | BUG-AUD-01 |
| `src/lib/supabase.ts` | Cập nhật thông báo lỗi `isMissingRpcError` nhắc áp dụng đầy đủ migrations `0010–0015` (giữ nguyên toàn bộ cải tiến `formatErrorVi` email rate limit có sẵn). | BUG-AUD-10 |
| `src/lib/notifications.ts` | Đổi default `nowMs` của `formatRelativeTimeVi()` sang `getServerNowMs()`. | BUG-AUD-10 |
| `src/components/illustrations/GameArt.tsx` | Đồng bộ `ANIMAL_META.cost` với `ANIMAL_ECONOMY` & SQL `0012` (`140/220/390/600/480/520`); bổ sung emoji `tool_fishing_rod` & `tool_bath_sponge`. | BUG-AUD-03 |
| `src/game/core/economyConfig.ts` | Đồng bộ `getPlotUnlockCost` với SQL `0010` (`80 + max(0, plotIndex - 3) * 65`). | BUG-AUD-03 |
| `src/game/core/demoWorld.ts` | Tăng nguyên liệu khởi tạo Demo (`crop_wheat: 8`, `crop_corn: 8`, `crop_carrot: 6`, `crop_soybean: 6`) khắc phục lỗi E2E sau v0.7.2; đồng bộ 9 `DEMO_ITEMS.sell_price` với SQL. | BUG-AUD-06 |
| `src/game/scenes/YardScene.ts` | Gọi `this.dropVisuals.clear()` trong `onShutdown()` tránh mất sprite vật phẩm rơi khi quay từ nhà ra vườn; phát `fishing:cancelRequest` và reset state khi rời scene giữa chừng lúc câu cá. | BUG-AUD-04 |
| `src/game/scenes/HouseScene.ts` | Kiểm tra `bath_sponge_uses <= 0` trước khi chạy animation tắm và phát âm thanh nước trong `HouseScene`. | BUG-AUD-05 |
| `src/game/ui/GameWorldScreen.tsx` | Dùng `getPlotUnlockCost` & `ANIMAL_ECONOMY` trong Demo Mode; kiểm tra giới hạn 12 vật nuôi Demo. | BUG-AUD-03 |
| `src/components/screens/FarmScreen.tsx` | Thay `'Cho ăn (5 xu)'` bằng `'Cho ăn (Cám Gà/Cám Bò)'`; dùng `getPlotUnlockCost`; thêm `pendingKeys` guard chống double-click khi bán nông sản và thao tác trong modal ô đất. | BUG-AUD-03, BUG-AUD-09 |
| `src/components/screens/CoupleScreen.tsx` | Thêm guard `sendingMsg` và `savingDiary` chống double-click gửi trùng thư tình / nhật ký. | BUG-AUD-09 |
| `src/components/screens/HouseScreen.tsx` | Thêm `pendingKeys` guard chống double-click khi đặt hoặc mua nội thất trong modal. | BUG-AUD-09 |
| `src/components/screens/PetsScreen.tsx` | Vô hiệu hóa nút mua Bông Tắm khi `pendingKeys['buy:bath_sponge']` đang chạy. | BUG-AUD-09 |
| `src/components/auth/CoupleLinkScreen.tsx` | Thêm `confirmBusy` chống double-click nút Xác nhận / Từ chối ghép đôi. | BUG-AUD-09 |
| `src/components/common/SettingsModal.tsx` | Chặn lưu `display_name` dưới 2 ký tự và thêm `savingProfile` chống double-click. | BUG-AUD-09 |

## 2. Regression Test Mới

- `tests/unit/preMajorAuditRegression.test.ts`: 10 regression tests kiểm chứng đồng bộ kinh tế (`ANIMAL_META` ↔ `ANIMAL_ECONOMY` ↔ SQL `0012`, `getPlotUnlockCost` ↔ SQL `0010`, `DEMO_ITEMS` ↔ SQL, 15/15 công thức nhà máy ↔ SQL `0014`, Demo Order 1 + `mill_chicken_feed`), `ITEM_EMOJI`, `FarmScreen` không còn `'Cho ăn (5 xu)'`, `YardScene.onShutdown()`, `HouseScene` bath guard, `useGameStore` (`PASSWORD_RECOVERY`, `last_user_id`, Realtime, rollback), `formatErrorVi` & `formatRelativeTimeVi`.

## 3. Thay đổi liên quan đến Database

- **Không tạo hoặc chỉnh sửa bất kỳ migration nào.**
- Tất cả 15 migration (`0001`–`0015`) đã được kiểm chứng thực thi sạch trên **PostgreSQL 17 local (`embedded-postgres`)** cùng kiểm tra quyền hàm, RLS, concurrency race và notification engine.
- Các đề xuất additive tương lai (ví dụ RPC `register_push_subscription` cho thiết bị dùng chung 2 tài khoản) được ghi nhận trong `BUG_TRACKER.md` (`BUG-DB-01`).
