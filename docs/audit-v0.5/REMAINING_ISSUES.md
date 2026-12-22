# REMAINING ISSUES & BLOCKERS — COUPLEGAME v0.5

Cập nhật: `2026-12-23`

## 1. Bị chặn bởi môi trường / quyền Production (BLOCKED)

1. **Chưa apply migration `20261223000009_audit_stabilization.sql` lên Supabase Production:**
   - Lý do: Không có quyền backup Production & tuân thủ nghiêm ngặt quy tắc không tự ý migrate Production.
   - Rủi ro khi chưa apply: Các bug server-side `BUG-SQL-01` (`place_decoration` không trừ kho), `BUG-SQL-02` (mất decor bị thay thế / clamp slot), `BUG-SQL-03` (`pending_confirm`), `BUG-SQL-04` (`feed` không check `pet_food`), `BUG-SQL-05` (`record_fish_catch` thiếu cooldown), `BUG-SQL-06` (partner sửa nội dung tin nhắn / điểm âm minigame) vẫn tồn tại trên DB Production cho tới khi bạn backup + test staging + apply.
2. **Chưa kiểm chứng E2E 2 tài khoản thật trên PostgreSQL thật (Live Multiplayer & RLS cross-couple):**
   - Cần một dự án Supabase Staging riêng với 2 cặp đôi (4 tài khoản test) để test concurrent harvest/collect/coop-water/presence/reconnect/RLS isolation.
3. **Chưa kiểm chứng trạng thái Production URL `https://couplegame-82c.pages.dev/` với migration `0005`–`0008`:**
   - Cần xác nhận trên Supabase Dashboard rằng toàn bộ 8 migration cũ đã được chạy thành công trên Production.
4. **Chưa test Web Push nền trên thiết bị iOS Home Screen / Android thật.**

## 2. Vấn đề đã ghi nhận nhưng chưa sửa (để giữ phạm vi an toàn / cần thiết kế thêm)

| Vấn đề | Mức độ | Lý do chưa sửa ngay | Đề xuất hướng xử lý |
| :--- | :---: | :--- | :--- |
| Siết chặt RLS cho `pending_confirm` trên các bảng nhạy cảm (`diaries`, `messages`, `couple-media`, `pets`, `inventories`) và các RPC cũ trong `0003`/`0007` chưa chuyển sang `_assert_active_couple_member` | **P1** | Cần rà soát cùng `CoupleLinkScreen` & test live để tránh khóa nhầm luồng chờ xác nhận | Tạo migration `0010` riêng: chuyển mọi mutation RPC sang `_assert_active_couple_member`, chỉ cho `pending_confirm` đọc `couples(id, name)` + `couple_members` của chính mình |
| Server-side RNG cho câu cá (`record_fish_catch`) & xác minh điểm mini-game (`submit_minigame_score`) | **P2** | Hiện client vẫn chọn loài cá & kích thước; cooldown 4s đã chặn spam tốc độ cao nhưng chưa chống sửa request chọn `fish_rong_sakura` | Thêm RPC `start_fishing_session` / `reel_fishing_session` để server quay RNG loài cá & kích thước |
| `orders.expires_at` chưa tự động hết hạn / thay đơn mới | **P2** | Chặn đơn hết hạn ngay khi chưa có cơ chế auto-replace có thể làm trống bảng đơn của người chơi cũ | Trong `get_couple_bootstrap` hoặc cron Edge Function: tự chuyển đơn quá hạn sang `expired` và sinh đơn mới cân bằng theo cấp độ couple |
| `fulfill_order` random pool có thể yêu cầu `craft_bread`/`craft_strawberry_jam`/`prod_milk` ngay ở Cấp 1 | **P2** | Thay đổi cân bằng kinh tế nên làm cùng đợt chỉnh `orders` | Lọc pool theo `couple.level` và nhà máy `is_built = true` |
| `HouseScene` chưa nạp tọa độ đã lưu (`pos_x`, `pos_y`, `flipped`) của `decorations` & `pets.world_x/y` khi vào phòng | **P2** | Chưa rõ dữ liệu tọa độ hiện có trên Production có khớp map `1040×760` / `2000×1360` hay không | Kiểm tra dữ liệu mẫu trên Staging, sau đó bổ sung hydrate an toàn với clamp trong bounds walkable |
| `signOut()` gọi `resetLocalCache()` xóa luôn `offlineQueue` chưa đồng bộ mà không cảnh báo | **P2** | Thay đổi UX modal cài đặt nên cân nhắc cùng luồng đổi tài khoản | Nếu `offlineQueue.length > 0`, hiện xác nhận `"Còn N thao tác chưa đồng bộ, hãy kết nối mạng trước khi đăng xuất"` |
| `public/_headers` dùng `script-src 'self' 'unsafe-inline' 'unsafe-eval'` | **P3** | Cần test kỹ với Phaser 4 + Vite PWA production build trước khi gỡ `'unsafe-eval'` | Kiểm thử bỏ `'unsafe-eval'` trên Cloudflare Preview deployment |
| `vite.config.ts` PWA precache đang ở `5699.13 KiB / 6144 KiB` (**92.8%** giới hạn 6 MiB) | **P3** | Sắp chạm trần precache khi thêm asset mới | Nén PNG sang WebP / tối ưu sprite hoặc tăng giới hạn có kiểm soát + loại asset không cần precache offline |
| `src/game/core/localProgress.ts` không còn được import ở đâu (dead code từ v0.3.0) | **P3** | Không gây lỗi runtime, không xóa hàng loạt để giữ diff tối thiểu | Dọn ở đợt cleanup riêng sau khi xác nhận không còn tài liệu nào tham chiếu |
| `send-push/index.ts` dùng `SUPABASE_ANON_KEY ?? serviceKey` và `Access-Control-Allow-Origin: '*'` | **P3** | Edge Function chưa triển khai/test live | Bỏ fallback sang `serviceKey`, trả `503` nếu thiếu `SUPABASE_ANON_KEY`, giới hạn CORS origin theo `couplegame-82c.pages.dev` |
| `PROJECT_STATUS.md` & `README.md` chưa cập nhật số liệu v0.5.0 (86 asset, 34 bảng, 9 migrations) | **P3** | Chỉ giữ phạm vi tài liệu audit tại `docs/audit-v0.5/` để dễ review diff | Cập nhật lại `README.md` & `PROJECT_STATUS.md` sau khi merge branch audit |
| `serverOffsetMs` không lưu bền vững khi reload offline | **P3** | Server vẫn xác thực UTC khi có mạng lại | Có thể lưu `last_server_offset_ms` trong `meta` (vẫn chỉ dùng để hiển thị) |
