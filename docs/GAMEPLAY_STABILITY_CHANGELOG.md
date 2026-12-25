# GAMEPLAY STABILITY CHANGELOG — TOGETHER GARDEN

- **Ngày cập nhật:** `2026-12-26`
- **Branch:** `main`
- **Base commit trước đợt audit:** `bb7babd` (`fix(push): add register_push_subscription RPC for shared-device RLS error`)
- **Database migrations:** Không thêm/sửa migration mới (giữ nguyên toàn bộ 20 migrations hiện có `0001`–`0020`).

---

## Danh sách file đã chỉnh sửa / thêm mới

### Game Engine & Scenes
- `src/game/pets/PetEntity.ts` — Bổ sung safeguard fallback về `idle`/`sleep` nếu arrival callback không đổi anim khỏi `walk`/`run`; thêm `override destroy()` dọn tween trên sprite.
- `src/game/core/placementGrid.ts` — Đồng bộ footprint `BUILDABLE_CATALOG` (`256×160` cho chuồng, `128×96` cho nhà máy) khớp SQL `0013` và `createStarterWorldBuildings()`; bổ sung 9 static exclusions (`mailbox_front`, `well_garden`, `picnic_table`, `farm_storage`, `scratch_post`, `pet_bed_yard`, `food_bowl`, `water_bowl`, `pet_ball`).
- `src/game/scenes/HouseScene.ts` — Giữ `rollbackBase` của save đầu tiên khi người chơi kéo liên tiếp; gọi `pet.setWorldObjects(updatedDefs)` sau rollback; truyền `itemId` cho `feed` trong nhà.
- `src/game/scenes/YardScene.ts` — Chuẩn hóa 3 vị trí raw `${rem}s` sang `formatCountdown(rem)`; guard dung lượng Silo/Barn trước âm thanh & animation thu hoạch lạc quan ở `onPlotTapped`/`syncFarmAnimals`/`syncGroundDrops`; cập nhật vị trí `label`/`badge`/`careStation` khi xoay chuồng 90°/270°; pan camera động theo `getPenBounds()`; chặn stale `fishing:sessionReady` khi `sessionId !== null` & giữ timer chờ khi server chậm; reset anim khi bị chặn tắm & trả thú cưng về đúng `origY` (bỏ `+6px` drift).

### UI, Store & App Shell
- `src/game/ui/GameWorldScreen.tsx` — Bổ sung `'open_storage'` và `'open_farm_station'` trong `handleWheelAction`; sửa stale closure `demoState.pets` bằng `demoStateRef`; guard Demo harvest check chín; áp dụng đúng chỉ số từng món ăn thú cưng ở Demo Mode; bỏ toast tắm trùng ở `YardScene`; thêm `disabled={pendingKeys[...]}` cho `upgrade_factory`, `buy_wb`, `yard_decor`; hiển thị thời gian sản xuất trên thẻ mua vật nuôi.
- `src/stores/useGameStore.ts` — Bổ sung listener Realtime cho bảng `farms` (đồng bộ nâng cấp Silo/Barn giữa 2 máy); thêm in-flight guard theo `pendingKey` trong `runRpc`; xử lý `PGRST301`/`jwt expired` an toàn trong `flushOfflineQueue` (không làm mất thao tác offline).
- `src/components/screens/FarmScreen.tsx` — Hiển thị thời gian sản xuất thực tế trên thẻ mua vật nuôi.
- `src/components/screens/CoupleScreen.tsx` — Quản lý và dọn `flipTimeoutRef` (680ms) khi unmount hoặc bắt đầu ván mới.
- `src/components/screens/PetsScreen.tsx` — Thêm `savingStyle` guard chống double-submit trong modal tùy chỉnh thú cưng.
- `src/components/auth/CoupleLinkScreen.tsx` — Thêm `disabled={genBusy}` cho nút `"Đổi mã mới"`.
- `src/components/auth/SetupGuideScreen.tsx` — Cập nhật mô tả migrations từ `0001–0018` lên `0001–0020`.
- `src/lib/supabase.ts` — Cập nhật thông báo thiếu RPC từ `0018` lên `0020`.
- `src/App.tsx` — Không re-subscribe Realtime khi channel đang ở trạng thái `'joining'`.

### Regression Tests & Tài liệu
- `tests/unit/fullAuditStabilization.test.ts` *(mới)* — 7 unit/regression tests khóa chặt toàn bộ lỗi đã sửa.
- `tests/unit/preMajorAuditRegression.test.ts` — Cập nhật assertion nhãn `0020` và slice window `fishing:cancelRequest`.
- `tests/e2e/gameplay-stabilization.spec.ts` *(mới)* — Kịch bản Playwright E2E kiểm tra countdown tiếng Việt, Silo/Barn modal, hàng đợi nhà máy `1/2 ô`, chuyển cảnh `Yard ↔ House` lặp lại và 0 console/asset errors.
- `docs/COMPREHENSIVE_GAME_AUDIT.md` *(mới)* — Báo cáo kiểm toán kiến trúc & lỗi toàn diện.
- `docs/GAMEPLAY_TEST_REPORT.md` *(mới)* — Ma trận kiểm thử & kết quả verified/blocked.
- `docs/GAMEPLAY_STABILITY_CHANGELOG.md` *(mới)* — Nhật ký thay đổi ổn định hóa gameplay.

---

## Các thay đổi chưa commit sẵn có được giữ nguyên

Toàn bộ 12 file có sẵn trước phiên làm việc (`.gitignore`, `package.json`, `package-lock.json`, `playwright.config.ts`, `tests/unit/supabaseUrl.test.ts`, `.env.staging.example`, `playwright.live.config.ts`, `scripts/staging/*`, `tests/e2e/live-smoke.spec.ts`) **được giữ nguyên 100%** và không đưa vào commit này.

## Các vấn đề còn lại / bước tiếp theo khuyến nghị
1. Chạy kiểm thử Live 2 thiết bị thật (Android + iPhone) trên Staging khi có 2 tài khoản test và cập nhật `scripts/staging/run-local-pg-tests.mjs` từ trần mini-game cũ `5` → `3`.
2. Kiểm thử Web Push nền khi đóng hẳn ứng dụng trên thiết bị thật sau khi hoàn tất VAPID/Vault/`pg_cron`.
3. Nén sprite PNG sang WebP để hạ dung lượng PWA precache từ `5860 KiB / 6144 KiB` (~95.4%).
4. Cân nhắc đồng bộ `package.json` `"version"` từ `"0.5.0"` lên `"0.7.3"` sau khi commit các thay đổi chưa commit hiện có.
