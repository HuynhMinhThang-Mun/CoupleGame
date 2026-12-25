# BÁO CÁO LỖI — TOGETHER GARDEN (Live Gameplay Audit)

- **Ngày kiểm toán:** `2026-12-25`
- **Branch:** `fix/live-gameplay-audit` (tách từ `main` @ `8a6dc20`)

## Tổng hợp theo mức độ

| Mức độ | Tổng | Đã sửa (`FIXED`) | Còn tồn đọng / Lưu ý |
| :--- | :---: | :---: | :---: |
| **P0** | 1 | 1 | 0 |
| **P1** | 6 | 6 | 0 |
| **P2** | 6 | 6 | 0 |
| **P3** | 3 | 0 | 3 (tinh chỉnh UX/giới hạn thiết kế) |

---

## Chi tiết lỗi đã phát hiện & xác minh

### **BUG-LIVE-01 — [P0] Lỗ hổng bảo mật: migration `0017` mở lại quyền `EXECUTE` cho RPC cũ `submit_minigame_score`**
- **Vị trí:** `supabase/migrations/20261224000017_v073_hardcore_orders_and_inputs.sql:558`
- **Cách tái hiện:** Áp dụng toàn bộ 17 migrations lên PostgreSQL 17 local và chạy `npm run test:pg:local`.
- **Bằng chứng trước sửa:**
  - `FAIL Zero unexpected function grants — submit_minigame_score(uuid,text,integer,text)(pub=false,anon=false,auth=true)`
  - Gọi trực tiếp `submit_minigame_score(coupleId, 'memory_match', 999, 'key')` bằng role `authenticated` trả thành công **`coins_awarded: 25`** (gian lận điểm/tự tạo xu!).
- **Nguyên nhân gốc:** Migration `0017` định nghĩa lại `submit_minigame_score` (bản cũ chưa có `DEPRECATED_RPC`) và gọi lại `GRANT EXECUTE ... TO authenticated`, ghi đè lên bản khóa bảo mật của migration `0010`.
- **Trạng thái:** **FIXED** (migration mới additive `20261225000018_live_audit_fixes.sql` + kiểm tra tự động trong `scripts/verify-sql-schema.mjs`). Đã xác minh lại trên PostgreSQL 17: **`42501 permission denied`**, `0 unexpected grants`.
- **Lưu ý quan trọng:** Người dùng cần tự chạy migration `20261225000018_live_audit_fixes.sql` trên Staging/Production nếu `0017` đã được áp dụng!

---

### **BUG-LIVE-02 — [P1] Kéo liềm/giỏ thu hoạch khi Silo/Barn đầy vẫn phát âm thanh & hiệu ứng `+2`/`+1` giả**
- **Vị trí:** `src/game/scenes/YardScene.ts` (`applyFarmBrushAt`)
- **Bước tái hiện:** Làm đầy Silo (`60/60`) hoặc Barn (`50/50`) → dùng Trạm Dụng Cụ kéo liềm qua cây chín hoặc giỏ qua trứng.
- **Nguyên nhân gốc:** `soundEngine.playHarvest()`, `spawnSparkleAt()` và `spawnFlyingItemToCrate()` chạy lạc quan trước khi kiểm tra dung lượng kho.
- **Trạng thái:** **FIXED** (kiểm tra `computeStorageSummary()` trước khi chạy âm thanh/animation bay và báo lỗi đầy kho ngay).

### **BUG-LIVE-03 — [P1] Demo `water` kéo dài thời gian cây đã chín & `fertilize` khi hết phân bón báo thành công giả**
- **Vị trí:** `src/game/ui/GameWorldScreen.tsx` (`plot:interactRequest`)
- **Nguyên nhân gốc:**
  - Nhánh `water` đặt cứng `ready_at = now + 8000ms` kể cả khi cây đã chín hoặc còn `< 8s`.
  - Nhánh `fertilize` không đặt `blockedMsg` khi `fertilizer_organic === 0`, rồi rơi xuống hiện toast **`Đã bón phân hữu cơ!`**.
- **Trạng thái:** **FIXED**.

### **BUG-LIVE-04 — [P1] Race condition câu cá: double-cast & rò rỉ `fishing_session` mồ côi**
- **Vị trí:** `src/game/scenes/YardScene.ts` (`startFishingCommand`, `fishing:sessionReady`)
- **Nguyên nhân gốc:**
  - `startFishingCommand()` không chặn khi `this.fishing.phase !== 'idle'` → click đúp có thể trừ 2 lượt cần câu.
  - `fishing:sessionReady` chỉ `return` khi `phase === 'idle'` thay vì emit `fishing:cancelRequest` để đóng session tạo dở khi RPC về trễ.
- **Trạng thái:** **FIXED**.

### **BUG-LIVE-05 — [P1] Trạm Dụng Cụ ẩn mất 3 loại cây cuối (`tomato`, `tulip`, `pumpkin`) ở Live Mode**
- **Vị trí:** `src/game/ui/GameWorldScreen.tsx` (`activeWorld.crops.slice(0, 8)`)
- **Nguyên nhân gốc:** Cắt cứng mảng ở 8 phần tử trong khi Live Mode có 11 loại cây trồng.
- **Trạng thái:** **FIXED**.

### **BUG-LIVE-06 — [P1] Lệch công thức `xpNeededForLevel()` giữa `economyConfig.ts` và SQL / `serverTime.ts`**
- **Vị trí:** `src/game/core/economyConfig.ts:177`
- **Nguyên nhân gốc:** SQL `_xp_needed_for_level` & `serverTime.ts` dùng `100*lv + 25*(lv-1)^2` (`100, 225, 400`); `economyConfig.ts` dùng `100 + 80*lv + 20*(lv-1)^2` (`180, 280, 420`).
- **Trạng thái:** **FIXED**.

### **BUG-LIVE-07 (xếp P1 theo mức ảnh hưởng gameplay thực tế) — Nút `CÁ CẮN CÂU! Kéo cần ngay!` nhảy liên tục (`animate-bounce`) làm trượt click & mất cá**
- **Vị trí:** `src/game/ui/GameWorldScreen.tsx` (`fishingPhase === 'bite'`)
- **Bằng chứng live:** Tái hiện trực tiếp trên Desktop Chromium — Playwright báo `element is not stable` và sau 4.6 giây cá thoát (`element was detached from the DOM`).
- **Nguyên nhân gốc:** Gắn class `animate-bounce` lên chính nút tương tác có thời gian phản ứng ngắn.
- **Trạng thái:** **FIXED** (đổi sang `animate-pulse ring-2`, đã xác minh bắt được `Cá Mè Xanh` live!).

---

### **BUG-LIVE-08 — [P2] Modal Nhà máy & Chọn hạt giống hiển thị giây thô (`1200s`, `9000s`)**
- **Vị trí:** `src/game/ui/GameWorldScreen.tsx` (Factory modal + Seed Picker), `src/components/screens/FarmScreen.tsx` (Plot Seed Picker)
- **Bằng chứng live:** Ảnh chụp `12_factory_feed_mill.png` hiển thị `1200s`, `2400s`, `3000s`, `5400s`, `1500s`.
- **Trạng thái:** **FIXED** (chuẩn hóa sang `formatCountdown()`; đã xác minh live `20 phút`..`1 giờ 30 phút`).

### **BUG-LIVE-09 — [P2] Thanh 8 tab Cửa Hàng bị cắt ngang trên Desktop `1280×800`**
- **Vị trí:** `src/game/ui/GameWorldScreen.tsx` (`showShopModal`)
- **Bằng chứng live:** Ảnh chụp `08_shop_seeds.png` cắt cụt `N...`, ẩn 3 tab cuối (`Nhà máy`, `Decor`, `Sổ cá`, `Dụng cụ`).
- **Trạng thái:** **FIXED** (`max-w-lg` + `sm:flex-wrap`; đã xác minh live hiện đủ 8/8 tab).

### **BUG-LIVE-10 — [P2] Giới hạn lượt thưởng mini-game lệch giữa v0.7.3 (`3 lượt/ngày`) và code cũ (`5 lượt/ngày`)**
- **Vị trí:** `src/components/screens/CoupleScreen.tsx` + `start_minigame_session` / `flip_memory_pair` / `submit_minigame_session`
- **Trạng thái:** **FIXED** (đồng bộ cả migration `0018` lẫn UI `CoupleScreen.tsx`).
- **Lưu ý về file untracked sẵn có:** `scripts/staging/run-local-pg-tests.mjs` vẫn đang hardcode seed `4` lượt và assert trần `5` lượt trước v0.7.3; không tự sửa file chưa commit sẵn có của người dùng.

### **BUG-LIVE-11 — [P2] Thiếu `pendingKeys` guard chống double-click trong `GameWorldScreen.tsx` & `PetsScreen.tsx`**
- **Vị trí:** `src/game/ui/GameWorldScreen.tsx`, `src/components/screens/PetsScreen.tsx`
- **Trạng thái:** **FIXED**.

### **BUG-LIVE-12 — [P2] `CoupleLinkScreen.tsx` thiếu validation tên >= 2 ký tự, guard `genBusy` & thông báo lỗi copy clipboard**
- **Vị trí:** `src/components/auth/CoupleLinkScreen.tsx`
- **Trạng thái:** **FIXED**.

### **BUG-LIVE-13 — [P2] `FarmScreen.tsx`, `SettingsModal.tsx`, `SetupGuideScreen.tsx`, `supabase.ts` lệch thông tin/nhãn**
- Thiếu `+XP` trên thẻ Đơn hàng (`FarmScreen.tsx`), chưa disable nút mua vật nuôi khi chuồng đầy (`FarmScreen.tsx`), fallback version cũ `0.7.2` (`SettingsModal.tsx`), câu chữ cũ `8 file SQL` (`SetupGuideScreen.tsx`), thông báo lỗi migration cũ `0017` (`supabase.ts`).
- **Trạng thái:** **FIXED**.

---

## Ghi nhận P3 (không cản gameplay — giữ diff tối thiểu)
1. **BUG-P3-01 — Trùng danh mục `Xây dựng` vs `Nhà máy` / `Decor` trong Shop Modal:** Các công trình `cow_pasture`, `bakery`, `dairy`, `jam` đã đặt sẵn trên bản đồ vẫn xuất hiện cho mua thêm ở tab `Xây dựng`; 8 món decor xuất hiện cả ở tab `Xây dựng` (đặt tự do) và tab `Decor` (gán theo slot 1..8).
2. **BUG-P3-02 — Chưa có tính năng chỉnh sửa bài Nhật ký:** `CoupleScreen.tsx` chỉ hỗ trợ tạo và xóa bài nhật ký.
3. **BUG-P3-03 — Ngân sách PWA Precache sát ngưỡng 6 MiB:** Hiện `5855.52 KiB / 6144 KiB` (`95.3%`). Nên nén sprite PNG sang WebP trước khi thêm asset mới.
