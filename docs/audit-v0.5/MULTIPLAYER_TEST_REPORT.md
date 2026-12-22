# MULTIPLAYER & REALTIME AUDIT REPORT — COUPLEGAME v0.5

Cập nhật: `2026-12-23`

## 1. Giới hạn môi trường kiểm thử

- Workspace hiện có `.env.local` cấu hình biến Supabase, nhưng tuân thủ tuyệt đối **Quy tắc Bảo vệ Dữ liệu (Mục 2.2)**: **không sử dụng Production để ghi dữ liệu thử nghiệm và không dùng tài khoản thật**.
- Do không có dự án Supabase Staging / 2 tài khoản test tách biệt được cung cấp trong môi trường này, toàn bộ kịch bản 2 tài khoản live được phân loại trung thực là **BLOCKED** (đã kiểm toán đầy đủ mã nguồn client + SQL + RLS + Realtime channel lifecycle).

## 2. Ma trận kịch bản Multiplayer & Realtime

| Kịch bản | Cơ chế kiểm tra trong code | Trạng thái | Ghi chú |
| :--- | :--- | :---: | :--- |
| Hai người online thấy cùng trạng thái thế giới | `useGameStore.subscribeRealtime` dùng chung 1 channel `couple-world:${coupleId}` lắng nghe 15 bảng `postgres_changes` + `presence` (`sync`/`join`/`leave`) | **PARTIAL** (chờ live 2 tài khoản) | Đã sửa bug `TOKEN_REFRESHED` tái tạo channel và `setOnline(false)` giữ `partnerOnline: true` |
| Người A trồng cây → Người B thấy | `farm_plots` trong `supabase_realtime` + handler update theo `row.id` | **BLOCKED** (thiếu Staging) | Đã kiểm tra SQL + Store |
| Người A tưới hộ cây Người B gieo (Co-op Synergy) | `0008_milestone_2_3.sql` `tend_plot` kiểm tra `planted_by <> v_uid`, cộng +25% boost, +2 tim, +8 XP, emit `coop_water` | **BLOCKED** (thiếu Staging) | Đã kiểm tra SQL + UI burst |
| Người A thu hoạch → Người B cập nhật kho | `farm_plots` + `inventories` + `couples` đều bật Realtime; `harvest_plot` xóa cây trước khi cộng kho (`FOR UPDATE`) | **BLOCKED** (thiếu Staging) | Có `FOR UPDATE` chống double-harvest |
| Người A cho pet ăn → Người B thấy trạng thái mới | `pets` bật Realtime + `broadcast` `pet_move` (throttled ~6/s) | **PARTIAL** | Đã bổ sung `onPositionBroadcast` còn thiếu trong `HouseScene.ts` |
| Người A sản xuất → Người B thấy queue | `farm_factories` & `factory_jobs` bật Realtime từ migration `0007` | **BLOCKED** (thiếu Staging) | Có `FOR UPDATE` & slot check |
| Người B nhận sản phẩm → Người A không nhận lại được | `collect_factory_job` khóa hàng `FOR UPDATE`, chuyển `status = 'collected'` trước khi cộng kho | **BLOCKED** (thiếu Staging) | Kiểm chứng tĩnh SQL an toàn |
| Con trỏ Presence giữa Sân vườn & Trong nhà | `YardScene` trước đây fallback `partners[0]` vẽ sai vị trí khi đối phương đang ở `HouseScene` | **PASS** (đã sửa) | Đã sửa `YardScene` lọc nghiêm ngặt `x.scene === 'yard'`; heartbeat dùng `lastPresenceRef` |
| Mất mạng tạm thời rồi online lại | `runRpc` đã bọc `try/catch` tự queue offline; `setOnline(true)` flush queue FIFO rồi refresh bootstrap | **PASS** (code + unit test) | Đã sửa lỗi `sb.rpc` throw unhandled |
| Hai người thao tác cùng lúc / race condition | `FOR UPDATE` trên `couples`, `inventories`, `pets`, `farm_plots`, `farm_animals`, `orders`, `farm_factories`, `factory_jobs`, `daily_missions` + `idempotency_keys` | **PARTIAL** (cần stress test live) | Đã sửa thêm thiếu `FOR UPDATE` ở `place_decoration` (`0009`) |
| Cách ly giữa 2 cặp đôi khác nhau (RLS) | 34/34 bảng bật RLS, kiểm tra `is_couple_member(couple_id)` / `shares_couple_with(id)` | **BLOCKED** (thiếu Staging) | **Lưu ý P1:** `pending_confirm` vẫn đọc được dữ liệu trước khi chủ phòng xác nhận (xem `REMAINING_ISSUES.md`) |

## 3. Các cải tiến Realtime/Multiplayer đã áp dụng trong v0.5 audit

1. Không tháo/tạo lại Realtime channel khi `TOKEN_REFRESHED` nếu channel đang ở trạng thái `joined`.
2. Reset `partnerOnline = false` ngay khi mất mạng (`setOnline(false)`) hoặc `unsubscribeRealtime()`.
3. Dùng `lastKnownPresence` / `lastPresenceRef` thay vì hardcode `(665, 575)` khi `SUBSCRIBED` hoặc heartbeat 25s.
4. Debounce `orders` Realtime refresh (400ms) tránh 3 lần gọi `get_couple_bootstrap` liên tiếp sau mỗi lần giao xe tải.
5. Bổ sung `onPositionBroadcast` trong `HouseScene` và sửa bộ lọc scene của `partnerMarker` trong `YardScene`.
6. Chặn gửi `pet:positionCheckpoint` trùng lặp mỗi 8s khi thú cưng đứng yên (giảm tải lớn cho Supabase Free Tier).
7. Đổi `FarmScreen` `selectedPlot` sang `selectedPlotId` để modal ô đất tự cập nhật khi đối phương tưới/thu hoạch Realtime.
