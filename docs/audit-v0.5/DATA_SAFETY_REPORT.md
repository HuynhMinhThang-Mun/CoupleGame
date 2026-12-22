# DATA SAFETY REPORT — COUPLEGAME v0.5

Cập nhật: `2026-12-23` • Trạng thái backup Production: **CHƯA XÁC MINH (không có quyền truy cập Supabase Dashboard/CLI Production)**

## 1. Bản đồ nơi lưu trữ dữ liệu (Source of Truth)

| Lớp lưu trữ | Nội dung | Vai trò | Ghi chú an toàn |
| :--- | :--- | :--- | :--- |
| **Supabase PostgreSQL (Production)** | 34 bảng chuẩn hóa (Profiles, Couples, Members, Pets, Farms, Plots, Animals, Factories, Factory Jobs, Fish Collection, Shared Memories, Inventories, Ledger, Orders, Buildings, Decorations, Missions, Achievements, Events, Moods, Messages, Diaries, Q&A, Minigames, Notifications, Push Subs, Idempotency Keys) | **Source of Truth chính thức** ở chế độ Live | Bật RLS 34/34 bảng; thao tác kinh tế/nông trại/thú cưng qua RPC `SECURITY DEFINER` + `FOR UPDATE` + `idempotency_keys` |
| **Supabase Storage (`couple-media`)** | Ảnh nhật ký tùy chọn (private bucket, 3MB limit, jpeg/png/webp) | Lưu media riêng tư | Chưa mở nút upload trên UI; RLS theo `couple_id` folder |
| **IndexedDB (`together-garden-db`)** | `snapshots` (cache bootstrap cuối theo `coupleId`), `queue` (hàng đợi mutation ngoại tuyến có `idempotency_key`), `meta` (`last_couple_id`) | Offline-first cache & hàng đợi đồng bộ bù | **Lưu ý:** `signOut()` gọi `resetLocalCache()` sẽ xóa sạch hàng đợi offline chưa đồng bộ mà chưa cảnh báo người dùng |
| **localStorage** | `together-garden-auth-v1` (Supabase session token), `tg-theme-mode` (sáng/tối), `tg-demo-world-v2` (chế độ Demo cục bộ) | Phiên đăng nhập, tùy chọn giao diện & sandbox Demo | Không ảnh hưởng dữ liệu Live; `tg-world-extras-v3:*` trong `localProgress.ts` hiện là mã cũ không còn dùng ở chế độ Live |
| **RAM (`useGameStore` + `serverTime.ts`)** | `serverOffsetMs`, snapshot tạm, `pendingKeys`, `partnerOnline` | State hiển thị tức thời | `serverOffsetMs` chưa lưu bền vững; sau reload offline tạm dùng giờ máy cho hiển thị (server vẫn xác minh khi thực thi RPC) |

## 2. Xác nhận tuân thủ quy tắc bảo vệ dữ liệu trong phiên audit

- **Checkpoint Git an toàn:** Tạo branch `audit/v0.5-stabilization` từ `main` sạch (`a533932`). Không chạy `git reset --hard`, `git clean -fd`.
- **KHÔNG** kết nối ghi, **KHÔNG** reset, **KHÔNG** truncate, **KHÔNG** chạy seed/demo hoặc giao dịch test trên Production (`https://couplegame-82c.pages.dev/` hoặc Supabase Production).
- **KHÔNG** tiết lộ giá trị secret từ `.env.local` (chỉ kiểm tra tên biến tồn tại: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`, `VITE_APP_VERSION`).
- **Quét secret trên mã nguồn và `dist/`:** `0` phát hiện (`service_role`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, JWT cứng).

## 3. Các rủi ro mất / sai lệch dữ liệu đã phát hiện & xử lý

1. **Mất vật phẩm trang trí khi ghi đè slot (`BUG-SQL-01`, `BUG-SQL-02`):**
   - Trước đây: `save_decoration_layout` và `place_yard_decor` ghi đè `decorations` mà không hoàn trả món cũ vào `inventories`. Ngoài ra `save_decoration_layout` clamp `p_slot_index` sau khi SELECT có thể ghi đè nhầm slot 0/11.
   - Đã khắc phục trong **migration đề xuất `20261223000009_audit_stabilization.sql`** (additive, backward-compatible, tự hoàn trả đồ cũ bằng `refund_replaced_decor` / `refund_yard_decor`).
2. **Đặt nội thất miễn phí vô hạn (`BUG-SQL-01`):**
   - `place_decoration` trong `0003` không trừ kho khi đặt item mới. Đã sửa trong migration đề xuất `0009`.
3. **Mất dữ liệu hàng đợi offline khi đăng xuất:**
   - Chưa sửa để tránh làm sai luồng chuyển tài khoản trên thiết bị dùng chung — cần thêm hộp thoại cảnh báo khi `offlineQueue.length > 0` trước khi `signOut()`.
4. **Mất vị trí kéo thả nội thất trong `HouseScene`:**
   - Do trước đây gửi nhầm `furn_sofa`/`furn_lamp` thay vì `deco_sofa_cloud`/`deco_lamp_moon`. Đã map đúng ID trong `HouseScene.ts`, đồng thời cần bổ sung bước hydrat tọa độ `pos_x`/`pos_y`/`flipped` từ `snap.decorations` khi vào phòng (ghi nhận ở `REMAINING_ISSUES.md`).
5. **Lỗi từ chối `orders` hết hạn:**
   - `orders.expires_at` chưa được kiểm tra/tự thay thế khi hết 24h. Không chặn cứng trong `0009` để tránh phá dữ liệu các đơn hàng cũ đang mở trên Production.

## 4. Migration mới (ĐỀ XUẤT — CHƯA TRIỂN KHAI)

- **File:** [20261223000009_audit_stabilization.sql](file:///d:/Couple/supabase/migrations/20261223000009_audit_stabilization.sql)
- **Tính chất:** 100% **additive & backward-compatible** (`CREATE OR REPLACE FUNCTION`, thêm helper `_assert_active_couple_member`, thêm trigger `tg_guard_partner_message_update`, bổ sung `REVOKE/GRANT`). Không có `DROP TABLE`, `TRUNCATE`, `DELETE FROM`, hay `DROP COLUMN`.
- **Trạng thái:** **CHƯA APPLY LÊN PRODUCTION** (theo đúng quy tắc an toàn).
- **Quy trình bắt buộc trước khi triển khai:**
  1. Tạo backup/snapshot database Production trên Supabase Dashboard.
  2. Chạy toàn bộ 9 migrations theo thứ tự trên dự án Supabase Staging / local PostgreSQL.
  3. Kiểm thử bằng 2 tài khoản test thật: `place_decoration`, `save_decoration_layout`, `place_yard_decor` (kiểm tra hoàn trả đồ cũ), `perform_pet_action` (kiểm tra từ chối item không phải `pet_food`), `record_fish_catch` (kiểm tra cooldown 4s), `pending_confirm` bị chặn thao tác ghi, và partner không sửa được nội dung `messages`.
  4. Xác nhận client v0.5.0 chạy tương thích ngược không lỗi.
  5. Phê duyệt thủ công rồi mới apply lên Production.
- **Kế hoạch rollback:** Có thể `CREATE OR REPLACE` lại định nghĩa function từ các migration `0003`/`0005`/`0007` và `DROP TRIGGER tr_messages_guard_partner_update ON public.messages` mà không ảnh hưởng dữ liệu bảng.

## 5. Giới hạn quyền & các thao tác chưa được phép trên Production

- Chưa kiểm tra trực tiếp dữ liệu thật, số dòng bảng, hoặc trạng thái đã apply của migration `0005`–`0008` trên Supabase Production.
- Chưa tạo backup Production.
- Chưa kiểm thử RLS live giữa 2 cặp đôi khác nhau trên PostgreSQL thật.
