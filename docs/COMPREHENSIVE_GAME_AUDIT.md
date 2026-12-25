# COMPREHENSIVE GAME AUDIT — TOGETHER GARDEN

- **Ngày kiểm toán:** `2026-12-26`
- **Repository:** `https://github.com/HuynhMinhThang-Mun/CoupleGame`
- **Branch làm việc:** `main` (HEAD trước audit: `bb7babd`)
- **Phạm vi:** Kiểm toán toàn bộ kiến trúc & gameplay (Game Engine, Pets & AI, Farming/Livestock/Factories, Economy/Shop, Fishing/Home Customization, Couple Space, Backend/Supabase/Sync, UI/UX/Mobile/Performance) và trực tiếp sửa triệt để nguyên nhân gốc.

---

## 1. Kiến trúc hệ thống thực tế (Đối chiếu code ↔ tài liệu)

| Tầng | Thành phần chính | Trạng thái kiểm toán |
| :--- | :--- | :--- |
| **Game Engine** | Phaser `4.3.0` (`Phaser.AUTO` WebGL/Canvas), singleton `GameEngine.ts`, 4 scenes (`BootScene`, `PreloadScene`, `YardScene`, `HouseScene`), `eventBus.ts` typed emitter | Ổn định; đã sửa thêm các lỗi animation kẹt, drift vị trí tắm, camera pan cứng và rò rỉ tween. |
| **Pathfinding & AI** | `NavigationGrid.ts` (A* 8 hướng chống cắt góc + BFS nearest walkable + smoothing), `PetStateMachine.ts`, `PetEntity.ts` (5 sprite sheets 8-frame, 13 anim states) | Ổn định; đã vá lỗi kẹt anim `walk`/`run` khi arrival callback return sớm và cleanup tween trong `destroy()`. |
| **Farming / Livestock / Factories** | 16 ô đất (11 cây Live / 8 cây Demo), 4 chuồng riêng (`chicken_coop`, `cow_pasture`, `sheep_pasture`, `pig_pasture`), 4 nhà máy đa slot (2–5 ô, 15 công thức đồng bộ SQL `0017`), Silo/Barn storage | Đã đồng bộ footprint `BUILDABLE_CATALOG` khớp SQL `0013`, sửa đầy đủ raw seconds & optimistic harvest sound/flying item khi kho đầy. |
| **Economy & Progression** | `economyConfig.ts`, `catalogV3.ts`, `serverTime.ts`, SQL `0012`–`0018`; v0.7.3 orders trade coins for XP/Hearts (78%–106% raw value), direct sell 100% coins / 0 XP, pet actions 0 coins | Nhất quán giữa frontend, Demo Mode và SQL RPCs. |
| **Fishing & Home** | Limited shared rod (5/20 lượt), server RNG session (`0010`/`0012`), 9/9 nội thất `HouseScene` di chuyển/xoay/lật/rollback | Đã vá stale `sessionReady` race, waiting hold khi mạng chậm, rollback baseline & `itemId` cho `feed` trong nhà. |
| **Backend & Sync** | Supabase PostgreSQL (`38 bảng, 38/38 RLS, 20 migrations` đến `20261226000020_register_push_subscription_rpc.sql`), Realtime Postgres Changes + Broadcast + Presence, IndexedDB offline queue | Đã bổ sung Realtime listener cho `farms`, in-flight guard trong `runRpc`, và bảo vệ offline queue khi JWT hết hạn (`PGRST301`). |
| **UI / Mobile / Push** | React 19 + Tailwind CSS v4 + Zustand + Workbox PWA (`src/sw.ts`) + `send-push` v2 | Responsive portrait/landscape tốt; đã vá double-click guard, leaked flip timeout trong `CoupleScreen`, và label migration `0020`. |

> **Lưu ý đối chiếu tài liệu vs mã nguồn:** `package.json` vẫn ghi `"version": "0.5.0"` (file đang có thay đổi chưa commit sẵn của người dùng nên **giữ nguyên**, không tự sửa), trong khi mã nguồn & tài liệu đang ở `v0.7.3` (20 migrations).

---

## 2. Tổng hợp lỗi phát hiện & đã sửa

| ID | Mức độ | Phân hệ | Lỗi & Nguyên nhân gốc | Cách sửa | Trạng thái |
| :--- | :---: | :--- | :--- | :--- | :---: |
| **BUG-AUDIT-01** | **P1** | UI / Wheel | `handleWheelAction` trong `GameWorldScreen.tsx` bỏ sót `'open_storage'` và `'open_farm_station'`, khiến chạm `Kho Silo` → chọn `"Quản lý & nâng cấp kho"` không mở modal. | Xử lý `'open_storage'` (`setShowStorageModal(true)`) và `'open_farm_station'` (`setStationTray({ kind: 'farm' })`). | **FIXED** |
| **BUG-AUDIT-02** | **P1** | Farming / Livestock | Chạm trực tiếp ô đất chín (`onPlotTapped`), vật nuôi (`syncFarmAnimals`) hoặc vật phẩm rơi (`syncGroundDrops`) phát âm thanh thu hoạch & bay `+2`/`+1` vào kho **trước** khi kiểm tra dung lượng Silo/Barn. | Kiểm tra `computeStorageSummary()` trước mọi âm thanh/hiệu ứng lạc quan và báo lỗi rõ ràng nếu kho đầy. | **FIXED** |
| **BUG-AUDIT-03** | **P1** | Fishing | Nếu người chơi hủy phiên trước khi RPC trả về rồi thả cần lần 2, `fishing:sessionReady` cũ ghi đè `sessionId` mới; ngoài ra mạng chậm >15s làm kích hoạt `triggerFishBite()` khi `sessionId === null` gây mất lượt. | Bỏ qua/hủy `sessionId` cũ khi `this.fishing.sessionId !== null`, giữ timer chờ khi `awaitingServerSession && !isDemoMode`. | **FIXED** |
| **BUG-AUDIT-04** | **P1** | Pets / Animation | Khi `bathUses <= 0`, `runBathSequence` return sớm khiến thú cưng kẹt ở anim `walk`; khi tắm xong trả về `origY + 6` làm trôi pet xuống dưới dần sau mỗi lần tắm; `PetEntity` chưa fallback `idle` khi arrival callback không đổi anim. | Reset `pet.playAnim(...)` khi bị chặn, trả về đúng `origY`, thêm safeguard trong `PetEntity.update()` và `override destroy()`. | **FIXED** |
| **BUG-AUDIT-05** | **P1** | HouseScene | `pet:command` (`feed`) trong `HouseScene` bỏ mất `itemId` từ Food Picker; rollback `applySaveResult` không cập nhật lại `pet.setWorldObjects(...)`; kéo lần 2 trước khi save lần 1 xong làm mất mốc rollback server. | Truyền `itemId` qua `sendPetToFurn`/`handleArrival`, cập nhật `pet.setWorldObjects(...)` khi rollback, giữ nguyên `rollbackBase` của lần save đầu tiên đang chạy. | **FIXED** |
| **BUG-AUDIT-06** | **P1** | Placement / Parity | `BUILDABLE_CATALOG` dùng kích thước cũ (`280×190`, `260×180`, `140×110`) lệch với SQL `0013` (`256×160`, `128×96`) và `createStarterWorldBuildings()`; `getYardStaticExclusions()` thiếu Silo, giếng, hộp thư, bàn trà, bát ăn, nệm thú cưng, trụ cào, bóng. | Đồng bộ footprint `BUILDABLE_CATALOG` khớp SQL `0013`; bổ sung đầy đủ 9 static exclusions bảo vệ toàn bộ vật thể quan trọng. | **FIXED** |
| **BUG-AUDIT-07** | **P1** | Backend Sync / Offline | `subscribeRealtime` chưa nghe bảng `farms` (đối phương không thấy nâng cấp Silo/Barn realtime); `runRpc` thiếu in-flight guard theo `pendingKey`; `flushOfflineQueue` xóa nhầm thao tác offline khi JWT hết hạn (`PGRST301`). | Đăng ký `postgres_changes` cho `farms`, thêm in-flight guard trong `runRpc`, tự refresh session & giữ lại hàng đợi khi gặp `PGRST301`/`jwt expired`. | **FIXED** |
| **BUG-AUDIT-08** | **P2** | HUD / Timers | `YardScene.ts` còn 3 chỗ hiển thị giây thô (`⏳ ${rem}s`, `còn ${rem}s`) ở badge nhà máy & toast ô đất. | Chuẩn hóa sang `formatCountdown(rem)` trên toàn bộ `YardScene.ts`. | **FIXED** |
| **BUG-AUDIT-09** | **P2** | Free Build / Camera | Xoay chuồng 90°/270° vẽ lại hàng rào nhưng giữ nguyên vị trí `label`, `badge`, `careStation`; `farm:setTool` cho công cụ thu hoạch pan camera tới tọa độ cứng thay vì vị trí chuồng hiện tại. | Tính lại vị trí theo `getRotatedFootprint()` trong `positionBuildingVisual`; pan động theo `getPenBounds()`. | **FIXED** |
| **BUG-AUDIT-10** | **P2** | Demo / Guards | `demoState.pets` stale closure trong interval cảnh báo thú cưng; Demo harvest thiếu check chín; Demo feed cộng phẳng `+28` thay vì chỉ số từng món; duplicate toast khi tắm ở `YardScene`; thiếu `disabled={pendingKeys}` trên nút nâng cấp ô nhà máy, mua công trình, đặt decor; shop vật nuôi thiếu thời gian sản xuất. | Dùng `demoStateRef`, guard `ready_at`, map chỉ số từng món ăn thú cưng, bỏ toast trùng, bổ sung `disabled` guards và hiển thị thời gian sản xuất trên thẻ vật nuôi. | **FIXED** |
| **BUG-AUDIT-11** | **P2** | Couple / Pets / Auth | `CoupleScreen.tsx` không clear `setTimeout` lật lại thẻ sai (680ms) khi unmount/chơi lại; `PetsScreen.tsx` thiếu guard double-submit khi lưu diện mạo; `CoupleLinkScreen.tsx` nút `"Đổi mã mới"` thiếu `disabled={genBusy}`. | Thêm `clearFlipTimer()`, `savingStyle`, và `disabled={genBusy}`. | **FIXED** |
| **BUG-AUDIT-12** | **P2** | App Shell / Labels | `App.tsx` reconnect Realtime cả khi channel đang `'joining'`; `supabase.ts` và `SetupGuideScreen.tsx` vẫn ghi `0018` dù đã có `0019`–`0020`. | Check `chState !== 'joined' && chState !== 'joining'`; cập nhật nhãn thành `0020`. | **FIXED** |

---

## 3. Các ghi nhận còn tồn tại / chưa thể can thiệp tự động

1. **Demo Mode có 8 loại cây so với 11 loại cây ở Live Mode** (thiếu `tomato`, `tulip`, `pumpkin` trong `DEMO_ITEMS`/`DEMO_CROPS`). Không gây crash, giữ nguyên để không làm nặng payload Demo.
2. **Trùng lặp khái niệm giữa tab `Xây dựng` (free placement) và tab `Decor` / `Nhà máy` trong Shop Modal** (ghi nhận P3 từ đợt trước).
3. **`public.buy_farm_animal` SQL (`0012`) chưa enforce `unlock_level`** dù `ANIMAL_ECONOMY` có khai báo cấp mở khóa. Hiện chưa thêm khóa phía client để giữ hành vi nhất quán với server (không thay đổi migration/schema không cần thiết).
4. **Ngân sách PWA precache cao** (`~5856 KiB / 6144 KiB`, ~95.3%). Khuyến nghị nén PNG sprite sang WebP ở đợt tối ưu asset riêng.
5. **`package.json` version** vẫn là `"0.5.0"` (không chỉnh sửa vì đang có uncommitted changes sẵn của người dùng).
6. **`scripts/staging/run-local-pg-tests.mjs`** (file untracked sẵn của người dùng) vẫn còn seed giới hạn mini-game cũ là 5 lượt trước v0.7.3 — giữ nguyên không ghi đè.
7. **Kiểm thử Live 2 tài khoản thật & Web Push nền thực tế** (Android/iOS vật lý, mạng 4G/Wi-Fi chập chờn thật) vẫn `BLOCKED` do không có tài khoản Staging test trong môi trường này và tuyệt đối không stress-test trên dữ liệu người chơi Production.
