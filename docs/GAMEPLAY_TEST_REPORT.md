# GAMEPLAY TEST REPORT — TOGETHER GARDEN

- **Ngày kiểm thử:** `2026-12-26`
- **Branch:** `main`
- **Môi trường:** Windows / Vitest / Playwright (Chromium Desktop, Mobile Android, Mobile iOS) / PostgreSQL 17 local (`embedded-postgres`)

---

## 1. Kết quả tổng hợp Quality Gate

| Kiểm thử | Lệnh | Kết quả |
| :--- | :--- | :--- |
| TypeScript Strict | `npm.cmd run typecheck` | **PASS** (0 lỗi) |
| SQL & Security Audit (static) | `npm.cmd run test:sql` | **PASS** (`38 tables, 38 RLS-enabled, 20 migrations, 0 secret leaks`) |
| Unit & Regression Tests | `npm.cmd run test` | **PASS** (`13 test files / 99/99 tests`) |
| Production Build + PWA | `npm.cmd run build` | **PASS** (`dist/sw.js`, `114 precache entries / 5860.40 KiB`) |
| Playwright E2E (3 projects) | `npm.cmd run test:e2e -- --workers=3` | **PASS** (`17 passed, 4 skipped, 0 failed`, 44.1s, 0 console/page/asset errors) |
| PostgreSQL 17 Local (0016 couple/pets) | `node scripts/test-migration-0016-pg.mjs` | **PASS** (`ALL PASSED`, 20 migrations applied) |
| PostgreSQL 17 Local (Notification Engine) | `node scripts/test-notification-engine-pg.mjs` | **PASS** (`ALL PASSED`, 20 migrations applied) |
| Live 2-Device Supabase Staging E2E | `npm.cmd run test:e2e:live` | **BLOCKED** (chưa có 2 tài khoản Staging test trong môi trường; không dùng dữ liệu người chơi thật trên Production) |
| Web Push nền khi đóng hẳn ứng dụng | Thiết bị thật Android/iOS | **BLOCKED** (yêu cầu kiểm thử trên phần cứng thật với VAPID/Vault/pg_cron đã cấu hình) |

*(4 test Playwright skipped là 2 test responsive chuyên desktop `responsive-portrait-landscape.spec.ts` được bỏ qua có chủ đích trên project `mobile-android` và `mobile-ios`, đã chạy PASS đầy đủ trên `desktop-chrome`.)*

---

## 2. Ma trận kiểm thử theo tính năng

| Phân hệ | Hạng mục kiểm thử | Trạng thái | Ghi chú / Bằng chứng |
| :--- | :--- | :---: | :--- |
| **Game Engine & Scenes** | Phaser singleton, 1 canvas duy nhất khi chuyển `YardScene ↔ HouseScene` lặp lại | **PASS** | `gameplay-stabilization.spec.ts` + `hayday-overhaul.spec.ts` |
| **Camera & Responsive** | Portrait, Landscape, Desktop, zero overflow, zero clipping | **PASS** | `responsive-portrait-landscape.spec.ts` (Desktop PASS 12.2s) |
| **Pets & AI** | FSM không ngắt khi tắm/câu, không kẹt `walk`, không trôi `Y` khi tắm, cleanup tween | **PASS** | `gameWorld.test.ts` + `fullAuditStabilization.test.ts` |
| **Pets Care (Live DB)** | Toàn bộ pet action thưởng 0 xu, giữ tim, delete/leave couple space | **PASS** | `test-migration-0016-pg.mjs` ALL PASSED |
| **Farming & Storage** | Guard Silo/Barn trước âm thanh/animation thu hoạch lạc quan, Demo harvest check chín | **PASS** | `fullAuditStabilization.test.ts` + `preMajorAuditRegression.test.ts` |
| **Free Placement & Collisions** | Footprint `BUILDABLE_CATALOG` khớp SQL `0013`, static exclusions bảo vệ Silo/giếng/bát ăn, xoay chuồng cập nhật nhãn & trạm chăm sóc | **PASS** | `placementGrid.test.ts` + `fullAuditStabilization.test.ts` |
| **Factories & Orders** | 15 công thức đồng bộ SQL `0017`, hàng đợi đa slot, đơn hàng v0.7.3, countdown tiếng Việt (không raw `1200s`) | **PASS** | `preMajorAuditRegression.test.ts` + `gameplay-stabilization.spec.ts` |
| **Fishing** | Guard double-cast, hủy session cũ đến trễ (`sessionId !== null`), giữ timer chờ khi RPC chậm | **PASS** | `fullAuditStabilization.test.ts` + `preMajorAuditRegression.test.ts` |
| **House Customization** | 9/9 món nội thất map DB unique slot, rollback giữ mốc server & cập nhật `pet.setWorldObjects`, truyền `itemId` khi cho ăn trong nhà | **PASS** | `persistenceOverhaul.test.ts` + `fullAuditStabilization.test.ts` |
| **Couple Space & Mini-game** | `submit_minigame_score` bị khóa (`0018`), cap 3 lượt/ngày, clear timeout lật thẻ sai, guard double-submit | **PASS** | `preMajorAuditRegression.test.ts` + `fullAuditStabilization.test.ts` |
| **Notification Engine & Push** | Outbox `SKIP LOCKED`, retry backoff, HTTP `410` auto-disable, trigger background pets/farm/animals/factory, `register_push_subscription` (`0020`) | **PASS** | `test-notification-engine-pg.mjs` ALL PASSED |
| **Realtime Sync & Offline Queue** | Subscribe `farms`, `runRpc` in-flight guard, giữ hàng đợi khi `PGRST301`/`JWT expired`, tránh reconnect churn khi channel `'joining'` | **PASS** | `offlineQueue.test.ts` + `fullAuditStabilization.test.ts` |
| **Live 2-Account Gameplay (Real Network)** | Hai điện thoại thật tương tác đồng thời trên Supabase | **BLOCKED** | Cần 2 tài khoản test trên thiết bị vật lý |
| **Background Web Push (Closed App)** | Android Chrome PWA & iOS 16.4+ Home Screen PWA | **BLOCKED** | Cần kiểm thử trên thiết bị thật |

---

## 3. Regression Tests mới đã bổ sung

1. **`tests/unit/fullAuditStabilization.test.ts` (7 tests mới)**:
   - Đồng bộ `BUILDABLE_CATALOG` ↔ SQL `0013` (`buy_world_building`) ↔ `createStarterWorldBuildings()`.
   - Kiểm tra 18 static exclusions trong `getYardStaticExclusions()` (chặn đặt công trình lên Silo & bát ăn).
   - Kiểm tra `YardScene.ts` sạch raw `${rem}s`, guard Silo trước âm thanh thu hoạch, reset anim & không trôi `+6px` khi tắm, stale fishing session guard, xoay chuồng & pan camera động.
   - Kiểm tra `PetEntity.ts` fallback anim & `destroy()` tween cleanup.
   - Kiểm tra `HouseScene.ts` giữ `rollbackBase`, cập nhật `pet.setWorldObjects` khi rollback, truyền `itemId` cho `feed`.
   - Kiểm tra `GameWorldScreen.tsx` (`open_storage`, `open_farm_station`, `demoStateRef`, Demo harvest check chín, per-item food boost, double-click guards).
   - Kiểm tra `useGameStore.ts` (`farms` realtime, `runRpc` in-flight guard, `PGRST301`/`jwt expired`), `App.tsx`, `CoupleScreen.tsx`, `PetsScreen.tsx`, `CoupleLinkScreen.tsx`.
2. **`tests/e2e/gameplay-stabilization.spec.ts` (3 runs trên Desktop/Android/iOS)**:
   - Kịch bản Daily Gameplay: mở Kho Silo/Barn, kiểm tra shop vật nuôi & Máy Xay Cám hiển thị countdown tiếng Việt (không raw `1200s`), xếp hàng đợi `1/2 ô`, chuyển cảnh `YardScene ↔ HouseScene` liên tiếp 2 vòng (xác nhận chỉ có 1 `<canvas>`), 0 console/page/asset errors.
3. **Cập nhật `tests/unit/preMajorAuditRegression.test.ts`**:
   - Cập nhật assertion thông báo migration `0018` → `0020` và nới slice window kiểm tra `fishing:cancelRequest`.
