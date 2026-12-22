# DAY CYCLE, MISSIONS & OFFLINE PROGRESSION REPORT — COUPLEGAME v0.5

Cập nhật: `2026-12-23`

## 1. Thiết kế nguồn thời gian hiện tại

- **Server authoritative UTC:** Toàn bộ RPC PostgreSQL (`0003`, `0007`, `0008`, `0009`) dùng `timezone('utc', now())` để:
  - Tính `ready_at` cho cây trồng, vật nuôi, và hàng đợi nhà máy (`factory_jobs`).
  - Tính suy giảm/hồi phục chỉ số thú cưng (`_sync_pet_stats_row`).
  - Xác định `period_key` cho nhiệm vụ ngày (`YYYY-MM-DD` UTC) và tuần ISO (`IYYY-"W"IW` UTC).
  - Xác định `today` cho `daily_check_in` (`(timezone('utc', now()))::date`).
  - Xác định mốc reset 5 lượt mini-game có thưởng/ngày (`date_trunc('day', timezone('utc', now()))`).
- **Quy đổi múi giờ Việt Nam (UTC+7):**
  - Mốc chuyển ngày game (reset nhiệm vụ ngày, điểm danh, 5 lượt mini-game) diễn ra lúc **07:00 sáng giờ Việt Nam** (tức `00:00 UTC`).
  - Trước đợt kiểm toán này, `CoupleScreen` (nhật ký) và `CoupleLinkScreen` (ngày bắt đầu yêu) cũng dùng ngày UTC nên từ 00:00–06:59 VN bị lệch về hôm qua. Đã sửa sang `getLocalDateString()` để khớp cảm nhận ngày địa phương, **không tự ý thay đổi timezone chuyển ngày server** để tránh phá vỡ chuỗi streak/nhiệm vụ hiện tại của người chơi!

## 2. Kiểm tra chuyển ngày & nhiệm vụ (New Day Transition)

| Kịch bản | Cơ chế trong mã nguồn | Kết quả |
| :--- | :--- | :---: |
| Reset nhiệm vụ 2 lần khi 2 client cùng mở qua `00:00 UTC` | `_ensure_missions` dùng `unique (couple_id, mission_key, period_key)` + `ON CONFLICT DO NOTHING` | **PASS** (logic SQL idempotent — chờ kiểm chứng live PostgreSQL) |
| Nhận thưởng nhiệm vụ cũ 2 lần | `claim_mission_reward` khóa `FOR UPDATE`, kiểm tra `claimed`, dùng `idempotency_keys` | **PASS** (logic SQL) |
| Chỉnh đồng hồ điện thoại tiến 2 giờ để điểm danh / thu hoạch sớm | `serverTime.ts` tính `serverOffsetMs`; `HomeDashboard` đã sửa sang `getServerUtcDateString()` thay vì `new Date()`; server luôn kiểm tra `now() >= ready_at` | **PASS** (unit test `serverTime.test.ts` + `auditRegression.test.ts`) |
| Mở tab `HomeDashboard` liên tục xuyên qua `00:00 UTC` | Đã bổ sung tick 30s để tự cập nhật `todayUtc`, `loveDays`, `readyCrops`, `readyProducts` | **PASS** (kiểm chứng code & build) |
| Hai người cùng online làm nhiệm vụ đôi | `_progress_mission` tăng `least(target, progress + p_inc)` trên `daily_missions` chung theo `couple_id` | **PARTIAL** (cần test concurrent 2 tài khoản thật) |
| Nhiệm vụ hôm qua đã hoàn thành nhưng quên nhận thưởng | `get_couple_bootstrap` chỉ trả nhiệm vụ của `period_key` hôm nay & tuần này nên nhiệm vụ hôm qua chưa claim không còn hiển thị trên UI (chỉ lưu trong DB) | **PARTIAL** (đúng thiết kế reset ngày, nhưng nên ghi rõ trên UI) |

## 3. Kiểm tra Offline Progression

| Hệ thống | Hành vi khi đóng game / tắt mạng | Đánh giá |
| :--- | :--- | :---: |
| **Cây trồng (`farm_plots`)** | Lưu `ready_at` UTC trên server; khi mở lại tự hiển thị đúng số giây còn lại / sẵn sàng thu hoạch | **PASS** |
| **Vật nuôi (`farm_animals`)** | Lưu `product_ready_at` UTC trên server; không phụ thuộc timer client | **PASS** |
| **Nhà máy đa slot (`factory_jobs`)** | Queue tuần tự nối tiếp `v_start := greatest(v_now, coalesce(v_last_ready, v_now))` hoàn toàn bằng UTC server | **PASS** |
| **Thú cưng (`pets`)** | Lazy calculation (`_sync_pet_stats_row`) tính chính xác theo số giờ thực đã trôi qua (ngủ tự động hồi năng lượng & tự thức khi đạt 100%) | **PASS** (unit test khớp công thức SQL) |
| **Hàng đợi thao tác offline (`IndexedDB`)** | Thao tác `petAction`, `plantCrop`, `tendPlot`, `harvestPlot`, `interactAnimal`, `startFactoryJob`, `collectFactoryJob` có `queueIfOffline: true` + `idempotency_key` gửi bù FIFO khi có mạng lại | **PASS** (`offlineQueue.test.ts`) |
| **Reload khi mất mạng** | `initialize()` khôi phục snapshot cuối từ IndexedDB, không logout người dùng; **tuy nhiên** `serverOffsetMs` quay về `0` cho tới lần sync server tiếp theo | **PARTIAL** |
| **Hạn chế Demo cục bộ** | Ở chế độ Demo, `Date.now()` lưu vào `localStorage` nên người chơi Demo có thể chỉnh giờ thiết bị (không ảnh hưởng chế độ Live) | **EXPECTED** |

## 4. Rủi ro còn tồn tại về thời gian

- `orders.expires_at` được gán `+24 hours` khi tạo nhưng chưa có job hay logic RPC đánh dấu `'expired'` hoặc sinh đơn mới khi đơn quá hạn.
- `daily_check_in` reset theo `UTC` (`07:00 VN`), nên cần ghi rõ chú thích nhỏ trong UI nếu người dùng thắc mắc vì sao 06:00 sáng chưa điểm danh ngày mới được.
- Chưa có E2E live trên PostgreSQL mô phỏng 2 client đồng thời vượt mốc `00:00 UTC`.
