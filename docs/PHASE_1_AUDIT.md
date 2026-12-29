# PHASE 1 — BÁO CÁO KIỂM TOÁN NỀN TẢNG (FOUNDATION AUDIT)

Ngày thực hiện: `2026-12-29`
Nhánh: `main` (giữ nguyên các thay đổi chưa commit của người dùng tại `reports/couple-world/` và `reports.zip`)
Kiến trúc được bảo toàn: **Pure 2D** — Phaser 4.3.0, React 19, TypeScript, Vite 6, Zustand, Supabase, PostgreSQL, IndexedDB, PWA.

---

## 1. Phạm vi 17 hạng mục đã kiểm toán

| # | Hạng mục | Đánh giá | Ghi chú thực tế |
|---|---|---|---|
| 1 | Kiến trúc React – Phaser | Ổn định | Tách biệt rõ qua `eventBus.ts`, giữ WebGL canvas mounted (`pause`/`resume`) tránh mất context khi chuyển tab |
| 2 | Zustand & quản lý trạng thái | Đã gia cố | Đã sửa reset `lastKnownPresence`, `clearLatestWorldSnapshot`, thông báo lỗi đồng bộ queue |
| 3 | EventBus (React ↔ Phaser) | Đã gia cố | Thêm `clearLatestWorldSnapshot()` tránh giữ snapshot couple cũ trong bộ nhớ khi logout/đổi tài khoản |
| 4 | GameEngine lifecycle | Ổn định | Singleton guard (chống React StrictMode mount kép), bắt `webglcontextlost`/`restored`, `touchAction: 'none'` |
| 5 | Supabase client | Ổn định | PKCE, `persistSession`, `autoRefreshToken`, custom safe storage adapter, `normalizeSupabaseUrl`; đã cập nhật thông báo RPC thiếu `0010–0023` |
| 6 | Auth & Session | Ổn định | Khôi phục session sau reload, không logout khi lỗi mạng, hỗ trợ `PASSWORD_RECOVERY`; đã bổ sung `last_user_id` trong `createCoupleSpace`/`joinByInviteCode` |
| 7 | PostgreSQL Schema | Ổn định | 38 bảng, 23 migrations, 0 DDL phá hủy (`DROP`/`TRUNCATE`), khóa ngoại & check constraint đầy đủ |
| 8 | RLS Policies | Ổn định | 38/38 bảng bật RLS; cô lập `pending_confirm` & cross-couple; `push_deliveries` server-only (0 policy + REVOKE ALL) |
| 9 | RPC Functions | Ổn định | `SECURITY DEFINER` đều ghim `search_path`, kiểm tra `_assert_active_couple_member`, `FOR UPDATE`, advisory lock & idempotency; `submit_minigame_score`/`record_fish_catch` bị khóa `42501` |
| 10 | Realtime Broadcast | Đã gia cố | Guard `channelSubscribed` ở `flushTrack()`; `player_pos` throttle `160ms`; `presence:track` throttle `2600ms` |
| 11 | Presence | Đã gia cố | Thêm `partnerStaleTimer` (`45s`) kiểm tra `presenceState()` chống hiển thị online giả khi mất mạng đột ngột |
| 12 | Offline Persistence | Đã gia cố | Phân lập `ownerUserId` & `coupleId`, không sync clock từ cache cũ, báo toast rõ khi đồng bộ thất bại |
| 13 | IndexedDB | Ổn định | Schema `together-garden-db` v1 gồm `snapshots`, `queue` (index `by-created`), `meta` |
| 14 | PWA & Service Worker | Đã gia cố | `injectManifest` (`src/sw.ts`), `registerType: 'prompt'`; **đã giới hạn** `CacheFirst` ảnh theo same-origin |
| 15 | Cloudflare Pages config | Ổn định | `public/_headers` có HSTS/`nosniff`/`DENY`, cache đúng cho `sw.js`/`index.html`/`boot-watchdog.js`/`/assets/*`; **đã siết CSP `script-src 'self'`** (gỡ cả `'unsafe-inline'` & `'unsafe-eval'`, xác minh `0` CSP violations với Phaser 4.3.0) |
| 16 | Error handling & Logging | Đã gia cố | `ErrorBoundary`, `formatErrorVi`, không in secret; `TopHeader` nay hiển thị rõ trạng thái `Lỗi đồng bộ` |
| 17 | Build & Deployment pipeline | Ổn định | `typecheck`, `test:sql`, `test`, `test:pg:local`, `build`, `test:e2e` chạy sạch; không tự deploy Production |

---

## 2. Danh sách lỗi phát hiện (Phân loại theo mức độ nghiêm trọng)

### CRITICAL
- **Không phát hiện lỗi CRITICAL chưa xử lý** trong mã nguồn và schema hiện tại. *(Lưu ý: lỗ hổng `submit_minigame_score` cũ từ migration `0017` đã được khóa ở migration `0018` và xác minh bằng PostgreSQL 17 local.)*

### HIGH

1. **Rò rỉ trạng thái `lastKnownPresence` & snapshot bộ nhớ khi đăng xuất / đổi tài khoản**
   - **File:** `src/stores/useGameStore.ts`, `src/game/core/eventBus.ts`
   - **Nguyên nhân:** `unsubscribeRealtime()` không reset `lastKnownPresence`; `signOut`/`SIGNED_OUT`/`deleteCoupleSpace`/`leaveCoupleSpace` không xóa `cachedSnapshot` trong `eventBus.ts`.
   - **Tác động:** Trên thiết bị dùng chung, tài khoản B có thể gửi nhầm tọa độ/scene của tài khoản A hoặc thoáng thấy snapshot couple cũ khi mở tab thế giới.
   - **Xử lý:** Thêm `clearLatestWorldSnapshot()` và gọi tại mọi điểm reset session/couple; reset `lastKnownPresence`, `lastPosBroadcastAt` trong `unsubscribeRealtime()`.
   - **Kiểm chứng:** `tests/unit/phase1Stabilization.test.ts`.

2. **Thiếu guard `channelSubscribed` trong `flushTrack()` & nguy cơ hiển thị partner online giả**
   - **File:** `src/stores/useGameStore.ts`
   - **Nguyên nhân:** Timer throttle của `broadcastPresence` gọi `curCh.track(...)` mà không kiểm tra `channelSubscribed`; `player_pos` set `partnerOnline: true` không có watchdog hết hạn nếu `presence:leave` bị rơi.
   - **Tác động:** Có thể gọi `track()` trên kênh đã đóng/lỗi hoặc hiển thị đối phương online giả sau khi rớt mạng đột ngột.
   - **Xử lý:** Thêm `!channelSubscribed` guard trong `flushTrack()` và thêm `partnerStaleTimer` (`45s`) kiểm tra lại `channel.presenceState()`.
   - **Kiểm chứng:** `tests/unit/phase1Stabilization.test.ts` (kiểm thử thực tế trên 2 máy cần xem `docs/PHASE_1_DEVICE_QA.md`).

3. **Lệch isolation `coupleId` và thông báo lỗi đồng bộ im lặng trong `flushOfflineQueue()`**
   - **File:** `src/stores/useGameStore.ts`, `src/components/common/AppChrome.tsx`
   - **Nguyên nhân:** `flushOfflineQueue()` chỉ lọc theo `ownerUserId` mà chưa lọc theo `coupleId`; lỗi ở lần retry đầu (`retries === 0`) không toast và `TopHeader` chưa có nhánh hiển thị riêng cho `syncStatus === 'error'`.
   - **Tác động:** Thao tác lỗi từ không gian cũ hoặc lỗi từ chối bởi server bị ẩn khỏi người dùng.
   - **Xử lý:** Bỏ qua mutation có `coupleId` khác `activeCoupleId`, báo toast lỗi ngay lần thất bại đầu, set `syncStatus: 'error'` khi có từ chối, và hiển thị badge `Lỗi đồng bộ` / `X lỗi` trong `TopHeader`.
   - **Kiểm chứng:** `tests/unit/phase1Stabilization.test.ts`.

### MEDIUM

4. **Parse timestamp UTC ngây thơ (naive ISO) bằng `Date.parse()` gây lệch giờ UTC+7**
   - **File:** `src/lib/notifications.ts`, `src/components/common/SettingsModal.tsx`, `src/game/core/catalogV3.ts`, `src/stores/useGameStore.ts`
   - **Nguyên nhân:** `timezone('utc', now())` trong PostgreSQL trả chuỗi không có `Z`/`+00:00`. `Date.parse()` hiểu nhầm là giờ local (UTC+7 tại VN).
   - **Tác động:** Sai thời gian tương đối thông báo (`7 giờ trước`), thứ tự sắp xếp thông báo/job nhà máy và thời gian chờ cá cắn câu (`startFishingSession`).
   - **Xử lý:** Thay toàn bộ bằng `parseServerUtcMs()`.
   - **Kiểm chứng:** `tests/unit/phase1Stabilization.test.ts`.

5. **Service Worker runtime `CacheFirst` ảnh không giới hạn same-origin**
   - **File:** `src/sw.ts`
   - **Nguyên nhân:** Rule `({ request }) => request.destination === 'image'` match cả ảnh cross-origin (ví dụ signed URL riêng tư từ `*.supabase.co`).
   - **Tác động:** Nếu có ảnh riêng tư từ Storage, ảnh có thể bị lưu 30 ngày trong `tg-images-v1` CacheStorage không xác thực.
   - **Xử lý:** Thêm điều kiện `url.origin === self.location.origin`.
   - **Kiểm chứng:** `tests/unit/phase1Stabilization.test.ts` + `npm run build`.

6. **Thiếu cleanup/broadcast rời bàn tiệc trà đôi khi chuyển scene hoặc background trên mobile**
   - **File:** `src/game/scenes/YardScene.ts`
   - **Nguyên nhân:** `onShutdown()` và `onPageHideBound` chưa gửi sự kiện `leave` / reset `teaDate.phase` khi đang `active` hoặc `inviting`.
   - **Tác động:** Đối phương có thể bị kẹt trạng thái chờ/uống trà một mình khi người kia đổi scene hoặc thoát app.
   - **Xử lý:** Gọi `this.leaveTeaDate(true)` trong `onPageHideBound` và `onShutdown()` (hoặc reset về `'idle'`).
   - **Kiểm chứng:** `npm run typecheck` + `npm run test:e2e`.

7. **CSP chứa `'unsafe-inline'` và `'unsafe-eval'` (`public/_headers`)**
   - **Trạng thái:** **ĐÃ SỬA & XÁC MINH**
   - **Nguyên nhân:** `index.html` có script inline watchdog khôi phục cache SW và `script-src` còn `'unsafe-eval'`.
   - **Xử lý:** Tách inline script sang `public/boot-watchdog.js`, cập nhật `index.html` dùng `./boot-watchdog.js`, thêm header `no-cache` cho `/boot-watchdog.js`, và siết `script-src 'self'`.
   - **Kiểm chứng:** Build production (`117` precache entries) + kiểm thử Chromium thật với header CSP trích trực tiếp từ `public/_headers`: `{ booted: true, cspViolations: [], consoleErrors: [], pageErrors: [] }`.

8. **Thiếu `last_user_id` khi tạo/ghép couple mới**
   - **File:** `src/stores/useGameStore.ts`
   - **Nguyên nhân:** `createCoupleSpace` và `joinByInviteCode` chỉ lưu `setMeta('last_couple_id', ...)`.
   - **Xử lý:** Lưu đồng thời `last_couple_id` và `last_user_id`.

9. **Bundle `phaser` lớn (`~1.95 MB` minified / `~441 kB` gzip) và `precache` `6.67 MiB`**
   - **Trạng thái:** **CHƯA THAY ĐỔI** (theo đúng nguyên tắc không tùy tiện cắt giảm đồ họa/chất lượng hoặc đổi engine; có thể tối ưu lazy-load/asset webp ở Phase 2).

10. **Thiếu `aria-label` trên nút `Tắm` và `Câu cá` ở chế độ mobile hẹp**
    - **File:** `src/game/ui/GameWorldScreen.tsx`
    - **Nguyên nhân:** Khi `isNarrow` là `true`, text nút rút gọn thành `🫧 5` / `🎣 5` nhưng thiếu `aria-label`.
    - **Tác động:** Giảm khả năng truy cập trên mobile và làm `hayday-overhaul.spec.ts` fail trên `mobile-android` & `mobile-ios`.
    - **Xử lý:** Bổ sung `aria-label` và `title` đầy đủ cho cả hai nút.
    - **Kiểm chứng:** `hayday-overhaul.spec.ts` PASS 3/3 (`mobile-android`, `mobile-ios`, `desktop-chrome`).

### LOW

10. **Thông báo lỗi thiếu RPC cũ ghi `0010 – 0020`** (`src/lib/supabase.ts`) → Đã cập nhật thành `0010 – 0023`.
11. **Phaser 4 `fps.target: 60` (`src/game/core/GameEngine.ts`)**: Theo tài liệu Phaser 4, `fps.target` không giới hạn FPS thực tế (cần `fps.limit` nếu muốn ép trần). Hiện không gây lỗi nên giữ nguyên để mượt trên màn 90/120Hz.
12. **Lệch số liệu giữa tài liệu cũ (`README.md`, `PROJECT_STATUS.md`, `AGENTS.md`) và thực tế repo** → Đã cập nhật `AGENTS.md`, `PROJECT_STATUS.md`, và bổ sung bộ tài liệu Phase 1.

---

## 3. Kết quả kiểm chứng bổ sung & rủi ro còn lại
- **Supabase Production (`ftfdsfxygqdesyfadjib`) — ĐÃ KIỂM TOÁN CHỈ ĐỌC (2026-12-29):** `23/23` migrations khớp repo, `38/38` bảng bật RLS, `0` function grant thừa (`submit_minigame_score`/`record_fish_catch` đã khóa), `21/21` bảng Realtime, `5/5` bảng `REPLICA IDENTITY FULL`, `pg_cron` + `pg_net` đang chạy, `send-push` ACTIVE (v8), `push_deliveries`: `sent=341`, `skipped=1185`, `failed=0`, `dead=0`.
- **Live Web Production QA (`npm run test:e2e:live`) — PASS (2026-12-29):** 2 tài khoản test thật, **3/3 suites PASS** (`35/35` bước), `0` lỗi console/page/HTTP/asset/realtime, đồng bộ Realtime 2 chiều (tin nhắn, tâm trạng, nhật ký create/delete) `<12s`.
- **Rủi ro / lưu ý còn lại:**
  - `auth_leaked_password_protection` đang tắt theo Supabase Security Advisor — người dùng cân nhắc bật trong Dashboard Supabase (Auth → Password Security, tùy gói).
  - Kiểm thử trên **2 điện thoại vật lý** Android/iOS (`docs/PHASE_1_DEVICE_QA.md`) chưa thực hiện (đã thay thế theo yêu cầu bằng live web Production QA 2 tài khoản).
  - **`reports.zip` và 8 ảnh trong `reports/couple-world/`** là thay đổi chưa commit sẵn có của người dùng — được giữ nguyên hoàn toàn.
