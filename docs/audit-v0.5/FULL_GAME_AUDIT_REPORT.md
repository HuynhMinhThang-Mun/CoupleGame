# FULL GAME AUDIT & STABILIZATION REPORT — COUPLEGAME v0.5

- **Repository:** `https://github.com/HuynhMinhThang-Mun/CoupleGame`
- **Production URL:** `https://couplegame-82c.pages.dev/` (KHÔNG dùng để ghi dữ liệu test)
- **Phiên bản kiểm toán:** `together-garden@0.5.0`
- **Branch kiểm toán:** `audit/v0.5-stabilization` (tách từ `main` sạch @ `a533932`)
- **Ngày thực hiện:** `2026-12-23`
- **Kết luận trung thực:** **`READY WITH LIMITATIONS`**

> **Tóm tắt lý do kết luận `READY WITH LIMITATIONS`:**
> Mã nguồn client (React 19 + Phaser 4.3.0 + Zustand + IndexedDB PWA) và các lỗi gameplay/UI/thời gian/kinh tế đã phát hiện đều đã được sửa, có regression test tự động và vượt qua `verify` + Playwright E2E 9/9 trên Desktop/Android/iOS. Tuy nhiên, **chưa có dự án Supabase Staging tách biệt để chạy E2E 2 tài khoản thật & kiểm chứng RLS live**, và **migration sửa lỗi server-side `20261223000009_audit_stabilization.sql` mới ở trạng thái ĐỀ XUẤT (chưa apply lên Production)** nhằm tuân thủ tuyệt đối quy tắc bảo vệ dữ liệu.

---

## 1. Kiến trúc thực tế của dự án

```text
React 19 UI Shell (App.tsx, Home/Pet/Farm/Couple/House screens, GameWorldScreen HUD)
   │  ▲
   │  │ typed eventBus (uiEvents / engineEvents)
   ▼  │
Phaser 4.3.0 Game Engine (BootScene → PreloadScene → YardScene 2000×1360 / HouseScene 1040×760)
   ├── PetEntity (11+ anim states, 5 sprite sheets 4×2) + PetStateMachine (FSM AI)
   ├── NavigationGrid (A* 8 hướng, chống cắt góc, né ellipse/rect)
   ├── SoundEngine (Web Audio API synth) & TerrainGenerator
   ▼
State Management (Zustand: useGameStore.ts + serverTime.ts UTC offset)
   ├── Local Persistence: IndexedDB (together-garden-db: snapshots, offline queue FIFO, meta)
   ├── Demo Sandbox: localStorage (tg-demo-world-v2, tách biệt hoàn toàn Live)
   ▼
Supabase Backend (Auth PKCE + PostgreSQL 34 bảng / 34 RLS / 8 migrations + 1 đề xuất)
   ├── Authoritative RPCs (SECURITY DEFINER + FOR UPDATE + idempotency_keys + UTC server time)
   ├── Realtime (1 channel gộp: 15 bảng postgres_changes + broadcast pet_move + presence)
   └── Edge Function: send-push (Web Push VAPID)
```

---

## 2. Kết quả kiểm thử trước & sau khi sửa

| Hạng mục | Baseline (`main` @ `a533932`) | Sau ổn định (`audit/v0.5-stabilization`) |
| :--- | :--- | :--- |
| `npm run typecheck` | PASS (0 lỗi) | **PASS** (0 lỗi) |
| `npm run test:sql` | PASS (34 bảng, 34 RLS, 8 migrations, 0 leak) | **PASS** (34 bảng, 34 RLS, 9 migrations gồm `0009` đề xuất, 0 secret leaks) |
| `npm run test` (Vitest) | 5 files / 28 tests passed | **6 files / 34 tests passed** (+6 audit regression tests) |
| `npm run build` | PASS (113 precache entries, 5699.13 KiB) | **PASS** (113 precache entries, 5703.38 KiB) |
| `npx playwright test` | 9/9 passed (13.1s) | **9/9 passed** (14.1s — Desktop Chrome, Pixel 7, iPhone 14) |
| Asset integrity (`PreloadScene`) | 85 URL / 0 thiếu (86 files) | **85 URL / 0 thiếu** (0 failed requests trong E2E) |
| Quét secret `dist/` | 0 phát hiện | **0 phát hiện** |

---

## 3. Tình trạng từng phân hệ (Module Audit Summary)

| Phân hệ | Tình trạng mã nguồn | Trạng thái | Ghi chú chính |
| :--- | :--- | :---: | :--- |
| **Game World & Phaser Engine** | Đã triển khai & sửa lỗi input/lifecycle | **PASS** (Demo & code) | Đã sửa click xuyên HUD ở plots/animals/pets/furniture, chặn rời bồn tắm khi đang tắm, thêm delta clamp, tối ưu checkpoint vị trí pet |
| **Pet System** | Đã triển khai đầy đủ (Live & Demo) | **PARTIAL** | Công thức UTC khớp 100% SQL; đã rollback animation khi lỗi; chờ apply `0009` để chặn `feed` bằng vật phẩm không phải `pet_food` |
| **Farming System** | Đã triển khai (11 cây, 16 ô, đồng lòng) | **PARTIAL** | Đã sửa stale modal `selectedPlot`, cảnh báo mis-tap phân bón, kiểm tra hạt Demo; chờ test live 2 tài khoản |
| **Livestock System** | 6 loài vật nuôi đầy đủ sprite | **PARTIAL** | Đã sửa xóa sprite khi animal bị gỡ, sửa âm thanh `feed` vs `collect`, sửa Demo `feed` khởi tạo `product_ready_at`, chặn double-click mua trùng |
| **Factory & Production Queue** | 4 nhà máy, hàng đợi đa slot 2–5 ô UTC | **PARTIAL** | E2E Demo queue `1/2 ô` PASS; chờ test concurrent live 2 tài khoản |
| **Order & Delivery Truck** | Bảng đơn hàng + hoạt ảnh xe tải | **PARTIAL** | E2E giao đơn PASS; đã debounce Realtime `orders`; còn tồn đọng `expires_at` chưa tự xoay đơn & pool đơn Cấp 1 |
| **Fishing & Collection** | 8 loài cá, weighted RNG, sổ cá chung | **PARTIAL** | Đã chờ RPC `recordFishCatch` trước khi mở modal thưởng; migration `0009` thêm cooldown 4s; server RNG để giai đoạn sau |
| **Currency, Inventory & Decor** | Double-entry ledger + RPC nguyên tử | **PARTIAL** | Đã sửa lệch giá 3 món decor giữa `catalogV3.ts` & SQL; migration `0009` sửa đặt miễn phí & hoàn trả đồ cũ |
| **Day Cycle & Missions** | UTC authoritative (`07:00 VN`) | **PASS** (client/unit) | Đã sửa `HomeDashboard` dùng `getServerUtcDateString()` + tick 30s; sửa `CoupleScreen`/`CoupleLinkScreen` dùng ngày local |
| **Offline & Persistence** | IndexedDB snapshot + FIFO queue | **PASS** (unit/code) | Đã bọc `try/catch` quanh `sb.rpc()` trong `runRpc` để tự xếp hàng khi fetch ném exception; xóa `partnerOnline` khi offline |
| **Multiplayer & Realtime** | Presence + Broadcast + Postgres Changes | **BLOCKED** (live 2 acc) | Đã sửa `TOKEN_REFRESHED` teardown channel, lọc đúng scene con trỏ, heartbeat giữ vị trí thật, bổ sung broadcast trong `HouseScene` |
| **Security & RLS** | 34/34 bảng RLS, 0 secret leak | **PARTIAL** | Migration `0009` thêm guard sửa nội dung tin nhắn, chặn điểm âm minigame, thêm `_assert_active_couple_member`; còn cần siết RLS `pending_confirm` |

---

## 4. Trả lời trực tiếp 12 câu hỏi cuối cùng

1. **Game hiện tại thực sự hoạt động đến đâu?** Toàn bộ luồng chính (Thế giới 2D Phaser 4.3, thú cưng 5 sprite sheet, 11 loại cây, 6 loài vật nuôi, 4 nhà máy đa slot, đơn hàng + xe tải, câu cá, sổ cá, bài trí, hộp thư/nhật ký/hỏi đáp/mini-game, offline queue, PWA) đều đã triển khai thật và chạy sạch trên trình duyệt.
2. **Những hệ thống nào đã hoàn thiện?** Pathfinding A*, Pet FSM AI, công thức UTC decay/anti-cheat clock, PWA manifest/SW/icons, IndexedDB FIFO queue, Demo 2D world, UI/responsive trên Desktop/Android/iOS, Order Board + Factory Queue (Demo E2E), đồng bộ giá decor client-server.
3. **Những hệ thống nào đang lỗi hoặc chưa hoàn thiện?** Chưa có server RNG câu cá, `orders.expires_at` chưa tự xoay đơn, `HouseScene` chưa hydrate tọa độ `pos_x/pos_y` đã lưu từ DB, chưa có hộp thoại cảnh báo `signOut()` khi còn hàng đợi offline, upload ảnh nhật ký chưa mở trên UI, mini-game 2–3 mới có backend.
4. **Có bug nào làm mất dữ liệu hoặc nhân đôi tài nguyên không?** **CÓ (trước khi vá DB):** `place_decoration` cho đặt 1 món thành nhiều ô không trừ kho (`BUG-SQL-01`); `save_decoration_layout` và `place_yard_decor` xóa mất đồ bị thay thế khi ghi đè slot (`BUG-SQL-02`); `perform_pet_action('feed')` chấp nhận mọi item làm thức ăn (`BUG-SQL-04`); `record_fish_catch` thiếu cooldown (`BUG-SQL-05`); `submit_minigame_score` cộng 10 xu cả khi điểm âm (`BUG-SQL-06`). Toàn bộ đã được khắc phục trong **migration đề xuất `0009`** (chưa apply Production).
5. **Chuyển ngày và reset nhiệm vụ có chính xác không?** Đúng ở backend (UTC idempotent với `unique (couple_id, mission_key, period_key)` — tương ứng **07:00 sáng giờ VN**). Đã sửa bug lệch đồng hồ máy ở `HomeDashboard` và lệch ngày lùi về hôm qua ở `CoupleScreen` / `CoupleLinkScreen`.
6. **Offline progression có hoạt động đúng không?** **Có.** Cây trồng, vật nuôi, hàng đợi nhà máy và suy giảm/hồi phục thú cưng đều tính theo mốc UTC server.
7. **Hai người chơi cùng một thế giới có đồng bộ chính xác không?** Kiến trúc mã nguồn (Realtime gộp + Presence + Broadcast + `FOR UPDATE`) đã sẵn sàng và đã sửa thêm 4 lỗi đồng bộ (`TOKEN_REFRESHED`, lọc scene con trỏ, heartbeat vị trí, broadcast trong nhà), nhưng **chưa thể kết luận PASS live** do bị chặn bởi việc thiếu môi trường Staging 2 tài khoản.
8. **Đã sửa những bug nào?** Đã sửa **19 nhóm bug** phía client/store/engine/UI/docs và tạo bản vá SQL additive cho **6 nhóm bug DB/security**. Chi tiết từng bug xem [BUG_TRACKER.md](file:///d:/Couple/docs/audit-v0.5/BUG_TRACKER.md) và [FIX_CHANGELOG.md](file:///d:/Couple/docs/audit-v0.5/FIX_CHANGELOG.md).
9. **Những bug nào đã được kiểm chứng sau khi sửa?** Các bug client/logic/UI/time/economy/offline đã kiểm chứng qua `typecheck`, `test:sql`, `vitest` (34/34), `build`, và Playwright E2E (9/9). Các bug SQL trong migration `0009` mới kiểm chứng tĩnh/unit test và **chờ chạy trên Staging PostgreSQL**.
10. **Có thay đổi nào ảnh hưởng đến dữ liệu hiện tại không?** **Không.** Chưa ghi bất kỳ thay đổi nào lên Production; migration `0009` là additive & backward-compatible 100%, không xóa bảng/cột/dòng.
11. **Có cần migration hoặc thao tác Production nào không?** **Có.** Sau khi tạo backup Production và kiểm thử trên Staging: (a) xác nhận 8 migrations `0001`–`0008` đã apply đầy đủ, (b) kiểm thử & apply `20261223000009_audit_stabilization.sql`, (c) test E2E 2 tài khoản thật, (d) cân nhắc merge `audit/v0.5-stabilization` vào `main` và deploy Cloudflare Pages.
12. **Phiên bản hiện tại đã đủ ổn định để tiếp tục phát triển gameplay chưa?** **Có — `READY WITH LIMITATIONS`**, với điều kiện ưu tiên hoàn tất bước kiểm thử Staging 2 tài khoản & áp dụng migration `0009` trước khi mở rộng thêm tính năng kinh tế mới.

---

## 5. Danh mục tài liệu bàn giao (`docs/audit-v0.5/`)

1. [FULL_GAME_AUDIT_REPORT.md](file:///d:/Couple/docs/audit-v0.5/FULL_GAME_AUDIT_REPORT.md) — Báo cáo tổng quan & kết luận
2. [BUG_TRACKER.md](file:///d:/Couple/docs/audit-v0.5/BUG_TRACKER.md) — Bảng quản lý toàn bộ lỗi P1–P3
3. [GAMEPLAY_TEST_MATRIX.md](file:///d:/Couple/docs/audit-v0.5/GAMEPLAY_TEST_MATRIX.md) — Ma trận test case từng hệ thống
4. [DATA_SAFETY_REPORT.md](file:///d:/Couple/docs/audit-v0.5/DATA_SAFETY_REPORT.md) — An toàn dữ liệu & kế hoạch migrate
5. [MULTIPLAYER_TEST_REPORT.md](file:///d:/Couple/docs/audit-v0.5/MULTIPLAYER_TEST_REPORT.md) — Báo cáo multiplayer & Realtime
6. [DAY_CYCLE_TEST_REPORT.md](file:///d:/Couple/docs/audit-v0.5/DAY_CYCLE_TEST_REPORT.md) — Báo cáo chuyển ngày, nhiệm vụ & offline
7. [FIX_CHANGELOG.md](file:///d:/Couple/docs/audit-v0.5/FIX_CHANGELOG.md) — Chi tiết các file đã chỉnh sửa
8. [REMAINING_ISSUES.md](file:///d:/Couple/docs/audit-v0.5/REMAINING_ISSUES.md) — Vấn đề chưa sửa & blocker Production
