# MA TRẬN KIỂM THỬ TOÀN DIỆN — COUPLEGAME

- **Ngày thực hiện:** `2026-12-23`
- **Branch:** `audit/pre-major-update-stabilization`
- **Chú thích trạng thái:** `PASS` (đã xác minh bằng chạy thật) • `PARTIAL` (đã xác minh Demo/Unit/PG17 local, chưa test Live 2 thiết bị) • `BLOCKED` (chưa có Supabase Staging / 2 điện thoại thật) • `NOT TESTED` (chưa thực hiện trực tiếp)

| Phân hệ | Hạng mục kiểm thử | Demo / E2E | Unit / Static | PG17 Local (Real DB) | Live 2 thiết bị thật | Kết luận |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **A. Auth & Couple Linking** | Đăng ký / đăng nhập / đăng xuất / quên mật khẩu | PASS (UI) | PASS | N/A | BLOCKED | PARTIAL |
| | Đặt lại mật khẩu mới (`PASSWORD_RECOVERY`) | N/A | PASS (regression) | N/A | BLOCKED | PARTIAL |
| | Tạo Couple Space, mã mời 6 số, join, confirm 2 chiều | N/A | PASS | PASS (PG17) | BLOCKED | PARTIAL |
| | `pending_confirm` cô lập dữ liệu & chặn mutation RPC | N/A | PASS | PASS (PG17 Case E) | BLOCKED | PARTIAL |
| | Chống lộ IndexedDB cache khi đổi tài khoản trên cùng máy | N/A | PASS (regression) | N/A | BLOCKED | PARTIAL |
| **B. Shared Pets** | Nhận nuôi, đổi tên/màu/phụ kiện, chăm sóc 5 hành động | PASS (Demo) | PASS | N/A | BLOCKED | PARTIAL |
| | Công thức suy giảm/hồi phục theo UTC server | PASS (Demo) | PASS | PASS (PG17 Notif) | BLOCKED | PARTIAL |
| | Kiểm tra `bath_sponge_uses` trước khi play anim ở `YardScene` & `HouseScene` | PASS (code) | PASS (regression) | N/A | BLOCKED | PARTIAL |
| | Chuyển `YardScene ↔ HouseScene` & reload giữ scene/tọa độ | PASS (E2E x3) | PASS | N/A | BLOCKED | PARTIAL |
| **C. Shared Farm** | 16 ô đất, mở khóa khớp giá SQL (`80 + max(0, i-3)*65`) | PASS (E2E) | PASS (regression) | N/A | BLOCKED | PARTIAL |
| | Trạm dụng cụ kéo thả (Liềm / Hạt giống / Tưới nước) | PASS (E2E x3) | PASS | N/A | BLOCKED | PARTIAL |
| | Đồng bộ 11 cây trồng & chống chỉnh giờ máy (`CROP_NOT_READY`) | N/A | PASS | PASS (SQL static) | BLOCKED | PARTIAL |
| | Kiểm tra kho Silo đầy không mất nông sản | PASS (Demo) | PASS | N/A | BLOCKED | PARTIAL |
| **D. Livestock** | Giá mua 6 loài khớp SQL `0012` (`140..600`) | PASS | PASS (regression) | N/A | BLOCKED | PARTIAL |
| | Bắt buộc Cám chế biến (không còn text `'Cho ăn (5 xu)'`) | PASS | PASS (regression) | N/A | BLOCKED | PARTIAL |
| | Giữ nguyên trứng/sữa/len/thịt rơi trên sàn khi quay từ nhà ra vườn | PASS (code) | PASS (regression) | N/A | BLOCKED | PARTIAL |
| | Kiểm tra kho Barn đầy giữ nguyên sản phẩm | PASS (Demo) | PASS | N/A | BLOCKED | PARTIAL |
| **E. Factory & Queue** | 4 nhà máy, 15/15 công thức khớp SQL `0014` (20p–2h30p) | PASS (E2E x3) | PASS (regression) | N/A | BLOCKED | PARTIAL |
| | Khởi tạo Demo đủ nguyên liệu giao Order 1 + làm cám | PASS (E2E x3) | PASS (regression) | N/A | N/A | PASS |
| | Thu hoạch đồng thời từ 2 tài khoản không nhân đôi | N/A | PASS (SQL static) | NOT TESTED (dedicated race) | BLOCKED | BLOCKED |
| **F. Shop, Economy & Orders** | Đồng bộ `DEMO_ITEMS` sell_price, `YARD_DECOR_CATALOG`, `world_buildings` | PASS | PASS (regression) | N/A | BLOCKED | PARTIAL |
| | Đơn hàng NPC đa điều kiện + animation xe tải | PASS (E2E x3) | PASS | N/A | BLOCKED | PARTIAL |
| | Duplicate `idempotency_key` race (`buy_item`) | N/A | PASS | PASS (PG17 Case B) | BLOCKED | PARTIAL |
| **G. Fishing** | Cần câu giới hạn 5/20 lượt & khóa `record_fish_catch` | PASS (E2E) | PASS | PASS (PG17 Case C) | BLOCKED | PARTIAL |
| | `reel_fishing_session` quá sớm bị chặn & song song chỉ 1 người thắng | N/A | PASS | PASS (PG17 Case C) | BLOCKED | PARTIAL |
| | Hủy phiên câu đang mở khi rời `YardScene` | PASS (code) | PASS (regression) | N/A | BLOCKED | PARTIAL |
| **H. Home & Free Build** | Ghost Placement Preview, xoay/lật, cất kho, hủy không mất tiền | PASS (E2E x3) | PASS | N/A | BLOCKED | PARTIAL |
| | Race đặt đồng thời slot trống (`place_yard_decor`) | N/A | PASS | PASS (PG17 Case A) | BLOCKED | PARTIAL |
| **I. Couple Space** | Hộp thư, nhật ký, hỏi đáp, guard sửa tin nhắn | N/A | PASS | PASS (PG17 Case G) | BLOCKED | PARTIAL |
| | Mini-game Lật Thẻ giới hạn 5 lượt thưởng/ngày song song | N/A | PASS | PASS (PG17 Case D) | BLOCKED | PARTIAL |
| | Realtime `DELETE`, `messages UPDATE`, `diaries`, `couple_question_answers` | N/A | PASS (regression) | N/A | BLOCKED | PARTIAL |
| **J. Daily & Time** | UTC rollover (`07:00 VN`), `formatCountdown`, `formatRelativeTimeVi` | PASS | PASS (regression) | N/A | BLOCKED | PARTIAL |
| **K. Offline & Persistence** | IndexedDB snapshot, FIFO queue, `signOut()` giữ queue theo user | N/A | PASS | N/A | BLOCKED | PARTIAL |
| **L. Notification & Push** | Outbox `push_deliveries`, `SKIP LOCKED`, retry, HTTP 410 disable | N/A | PASS | PASS (PG17 Notif) | BLOCKED | PARTIAL |
| | Background engine (pet cycles, crop, animal, factory) không cần `auth.uid()` | N/A | PASS | PASS (PG17 Notif) | BLOCKED | PARTIAL |
| | Security lockdown (`run_background_notification_engine`, `push_deliveries`, immutability) | N/A | PASS | PASS (PG17 Notif) | BLOCKED | PARTIAL |
| | Gửi/nhận Web Push thật trên Android/iOS khi đóng app | N/A | PASS (helpers) | N/A | BLOCKED | BLOCKED |
| **M. UI, Responsive & PWA** | 10 kích thước (`360×640` → `1280×800`), Portrait & Landscape | PASS (E2E) | N/A | N/A | BLOCKED (real device notch/keyboard) | PARTIAL |
| | Manifest, icons PNG, `/sw.js`, không có nested scroll trap | PASS (E2E x3) | N/A | N/A | BLOCKED | PARTIAL |
| **Security & RLS (DB)** | 38/38 bảng bật RLS, 0 unexpected function grants, 0 `SECURITY DEFINER` thiếu `search_path`, cross-couple RLS | N/A | PASS (`test:sql`) | PASS (PG17 44/44) | BLOCKED | PARTIAL |
