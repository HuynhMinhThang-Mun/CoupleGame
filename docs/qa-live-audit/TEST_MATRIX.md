# MA TRẬN KIỂM THỬ TOÀN DIỆN — TOGETHER GARDEN (Live Gameplay Audit)

- **Ngày thực hiện:** `2026-12-25`
- **Branch kiểm thử:** `fix/live-gameplay-audit` (tạo từ `main` @ `8a6dc20`)
- **Môi trường trình duyệt:** Desktop Chromium (`channel: 'chrome'`, `1280×800`) — 1 môi trường duy nhất
- **Cơ sở dữ liệu kiểm chứng:** PostgreSQL 17 local (`embedded-postgres`) áp dụng đủ **18/18 migrations** (`0001` → `0018`)
- **Quy ước phương thức xác minh:**
  - `LIVE-BROWSER`: Thao tác trực tiếp trên giao diện Chromium thực tế (`http://127.0.0.1:5173`)
  - `PG17`: Xác minh thực tế trên PostgreSQL 17 local (RLS, RPC, privilege, race condition)
  - `UNIT/E2E`: Kiểm tra bằng Vitest / SQL static audit / Playwright `desktop-chrome`
  - `BLOCKED`: Chưa thể chạy live do thiếu tài khoản test staging hoặc không được phép ghi vào Supabase Production

| ID | Nhóm | Tính năng / Thao tác chi tiết | Trạng thái | Phương thức xác minh | Ghi chú thực tế |
| :--- | :--- | :--- | :---: | :--- | :--- |
| A-01 | Auth | Mở app khi chưa đăng nhập (`AuthScreen`) | **PASS** | `LIVE-BROWSER` | Render đúng, 0 lỗi console/HTTP |
| A-02 | Auth | Validation email rỗng | **PASS** | `LIVE-BROWSER` | Hiển thị `Vui lòng nhập địa chỉ email của bạn.` |
| A-03 | Auth | Validation định dạng email sai | **PASS** | `LIVE-BROWSER` | Hiển thị `Email chưa đúng định dạng.` |
| A-04 | Auth | Validation mật khẩu < 6 ký tự | **PASS** | `LIVE-BROWSER` | Hiển thị `Mật khẩu cần tối thiểu 6 ký tự.` |
| A-05 | Auth | Hiện/ẩn mật khẩu | **PASS** | `LIVE-BROWSER` | Chuyển `password` ↔ `text` chuẩn |
| A-06 | Auth | Tab Đăng ký: validation tên < 2 ký tự & chọn avatar | **PASS** | `LIVE-BROWSER` | Hoạt động đúng |
| A-07 | Auth | Chuyển qua lại Quên mật khẩu | **PASS** | `LIVE-BROWSER` | Chuyển UI sạch |
| A-08 | Auth | Đăng ký / đăng nhập / reload session / quên mật khẩu thật trên Supabase | **BLOCKED** | — | Chưa có tài khoản test (`LIVE_E2E_EMAIL`/`PASSWORD` trống) |
| A-09 | Couple Linking | Validation tên khu vườn, guard double-click sinh mã, báo lỗi clipboard | **FIXED** | `UNIT/CODE` | `CoupleLinkScreen.tsx` (`BUG-LIVE-11`); Live 2 tài khoản: `BLOCKED` |
| A-10 | Couple Linking | Tạo space, mã mời 6 số, giới hạn 2 người, xác nhận 2 chiều, xóa/rời couple | **PASS** | `PG17` | `test-migration-0016-pg.mjs` ALL PASSED; `pending_confirm` cô lập |
| B-01 | World | Khởi tạo Phaser 4.3.0, loading assets, 1 canvas duy nhất | **PASS** | `LIVE-BROWSER` | `count=1`, `1280×800`, 0 overflow, WebGL 90+ FPS |
| B-02 | World | Zoom +/- / Reset camera / Wheel zoom / Kéo pan | **PASS** | `LIVE-BROWSER` | Phản hồi mượt, 0 lỗi |
| B-03 | World | Bật/tắt âm thanh & Chế độ tiết kiệm pin | **PASS** | `LIVE-BROWSER` | Hoạt động đúng |
| B-04 | World | Chuyển `YardScene ↔ HouseScene` & chuyển nhanh 3 lần liên tiếp | **PASS** | `LIVE-BROWSER` | Luôn giữ đúng 1 canvas, không treo |
| B-05 | World | Chế độ Bài trí trong nhà (bật/tắt) | **PASS** | `LIVE-BROWSER` | Hoạt động sạch |
| B-06 | World | Kiểm tra toàn bộ thao tác click/drag trên map, hitbox & đối tượng | **PASS** | `LIVE-BROWSER` / `UNIT/E2E` | Chưa phát hiện kẹt click; 0 lỗi console |
| C-01 | Pets | Cho ăn nhanh (pet chạy tới bát ăn, tăng độ no) | **PASS** | `LIVE-BROWSER` | Mochi `68 -> 84` |
| C-02 | Pets | Tắm bong bóng (trừ 1 lượt bông tắm, sạch 100%) | **PASS** | `LIVE-BROWSER` | Bông tắm `5 -> 4`, sạch `100` |
| C-03 | Pets | Chơi bóng (tăng vui vẻ, giảm năng lượng) | **PASS** | `LIVE-BROWSER` | Vui `100`, NL `74` |
| C-04 | Pets | Bật/tắt đi ngủ | **PASS** | `LIVE-BROWSER` | `sleep=true` → `wake=false` |
| C-05 | Pets | Đổi thú cưng đang chọn (`Mochi` → `Bơ`) | **PASS** | `LIVE-BROWSER` | Highlight và action chuyển đúng |
| C-06 | Pets | Mọi tương tác thú cưng thưởng 0 xu (`0016`) | **PASS** | `LIVE-BROWSER` + `PG17` | `coins` giữ nguyên `680`; PG17 verified cả 8 loại action |
| C-07 | Pets | Chống double-click cho ăn / mua đồ ăn / đeo phụ kiện (`PetsScreen`) | **FIXED** | `UNIT/CODE` | `BUG-LIVE-10` — bổ sung `pendingKeys` guards |
| C-08 | Pets | Đồng bộ chỉ số thú cưng Realtime giữa 2 tài khoản | **BLOCKED** | — | Cần 2 tài khoản test staging |
| D-01 | Farm | Mở Trạm Dụng Cụ, chọn Liềm / Tưới, hủy qua nút `Xong` & đóng trạm | **PASS** | `LIVE-BROWSER` | Banner hiện/ẩn chuẩn |
| D-02 | Farm | Trạm Dụng Cụ hiển thị đủ 11 loại cây (sửa lỗi `.slice(0, 8)`) | **FIXED** | `UNIT/CODE` | `BUG-LIVE-05` — đã bỏ cắt 8 cây |
| D-03 | Farm | Demo tưới nước không đẩy lùi cây đã chín về `+8s`; bón phân khi hết báo lỗi thật | **FIXED** | `UNIT/CODE` | `BUG-LIVE-03` — đã sửa cả 2 nhánh |
| D-04 | Farm | Kéo liềm/giỏ khi Silo/Barn đầy không chạy âm thanh/animation `+2` giả | **FIXED** | `UNIT/CODE` | `BUG-LIVE-02` — kiểm tra dung lượng trước hiệu ứng |
| D-05 | Farm | Thời gian trong Seed Picker dùng `formatCountdown()` tiếng Việt | **FIXED** | `UNIT/CODE` | `BUG-LIVE-07` (`GameWorldScreen` + `FarmScreen`) |
| D-06 | Farm | Bảo vệ thu hoạch sớm (`CROP_NOT_READY`) & giá mở ô đất SQL | **PASS** | `UNIT/E2E` + `PG17` | Khớp `80 + max(0, idx-3) * 65` |
| E-01 | Storage | Modal `Kho Nông Trại & Silo` hiển thị dung lượng & chặn nâng cấp khi thiếu xu | **PASS** | `LIVE-BROWSER` | Toast `Cần 1000 xu` khi có `680 xu` |
| E-02 | Storage | Chặn mua hạt khi Silo đầy `60/60`, giữ nguyên số xu | **PASS** | `LIVE-BROWSER` | `648 -> 648`, hiện toast đầy kho |
| E-03 | Storage | Kiểm tra Silo/Barn đầy phía server (`SILO_FULL`, `BARN_FULL_STORAGE`) | **PASS** | `PG17` / `UNIT` | Không xóa cây/sản phẩm khi kho đầy |
| E-04 | Livestock | Chặn mua thêm vật nuôi khi đầy chuồng trên `FarmScreen` | **FIXED** | `UNIT/CODE` | `BUG-LIVE-12` — thêm `disabled` theo `barn_capacity` |
| F-01 | Factory | Thời gian chế biến Máy Xay Cám hiển thị tiếng Việt (`20 phút`..`1 giờ 30 phút`) | **FIXED** | `LIVE-BROWSER` | Trước sửa: `1200s`..`5400s`; sau sửa: PASS (có screenshot) |
| F-02 | Factory | Xếp hàng đợi `Cám Gà Hạt Vàng` trừ đúng `6 lúa mì + 5 ngô` | **PASS** | `LIVE-BROWSER` | `jobs=1`, lúa mì `9->3`, ngô `6->1` |
| F-03 | Factory | Chống double-click xây/nâng cấp/chế biến/thu hoạch nhà máy | **FIXED** | `UNIT/CODE` | `BUG-LIVE-10` — nối `pendingKeys` |
| F-04 | Factory | Khớp 15/15 công thức `catalogV3.ts` với SQL `0017` | **PASS** | `UNIT/E2E` | `preMajorAuditRegression.test.ts` PASS |
| G-01 | Shop | Mua 1 hạt lúa mì (`-8 xu`, `+1` hạt) | **PASS** | `LIVE-BROWSER` | `680 -> 672`, hạt `6 -> 7` |
| G-02 | Shop | Bán 1 lúa mì (`+6 xu`, `+0 XP` theo v0.7.3) | **PASS** | `LIVE-BROWSER` | `672 -> 678`, XP giữ `145` |
| G-03 | Shop | Giá 6 loài vật nuôi khớp SQL `0012` (`140/220/390/480/520/600`) | **PASS** | `LIVE-BROWSER` | PASS cả UI lẫn regression test |
| G-04 | Shop | Mua Gà (`-140 xu`, `+1` vật nuôi) | **PASS** | `LIVE-BROWSER` | `678 -> 538`, đàn `4 -> 5` |
| G-05 | Shop | Tab `Xây dựng` hiển thị công trình & khóa cấp độ | **PASS** | `LIVE-BROWSER` | Có ghi nhận chồng lặp UX với `Nhà máy` (P3) |
| G-06 | Shop | Tab `Decor` hiển thị 8 vị trí & 8 vật phẩm | **PASS** | `LIVE-BROWSER` | Hoạt động bình thường |
| G-07 | Shop | Tab `Sổ cá` hiển thị lượt cần câu & 8 loài cá | **PASS** | `LIVE-BROWSER` | Hoạt động bình thường |
| G-08 | Shop | Tab `Dụng cụ`: mua Bông Tắm (`-120 xu`, `+5` lượt) | **PASS** | `LIVE-BROWSER` | `538 -> 418`, lượt `4 -> 9` |
| G-09 | Orders | Giao đơn NPC (`+xu`, `+tim`, `+XP`, thay đơn mới) | **PASS** | `LIVE-BROWSER` | `418 -> 485`, đơn luôn `3` |
| G-10 | Shop | 8 tab Cửa hàng hiển thị đủ trên Desktop (sửa cắt ngang `N...`) | **FIXED** | `LIVE-BROWSER` | `BUG-LIVE-08` — `max-w-lg` + `sm:flex-wrap` (có screenshot) |
| G-11 | Economy | `xpNeededForLevel()` trong `economyConfig.ts` khớp SQL & `serverTime.ts` | **FIXED** | `UNIT/CODE` | `BUG-LIVE-06` — sửa thành `100*lv + 25*(lv-1)^2` |
| G-12 | Orders | Hiển thị `+XP` trên tab Đơn hàng của `FarmScreen.tsx` | **FIXED** | `UNIT/CODE` | `BUG-LIVE-12` |
| H-01 | Fishing | Hủy câu cá khi đang đi tới bến giữ nguyên lượt cần câu | **PASS** | `LIVE-BROWSER` | `rod 5 -> 5` |
| H-02 | Fishing | Câu cá trọn vòng: nút `CÁ CẮN CÂU` đứng yên dễ bấm, bắt được cá & cập nhật Sổ cá | **FIXED** | `LIVE-BROWSER` | Trước sửa: `animate-bounce` làm trượt click & mất cá; sau sửa: bắt `Cá Mè Xanh`, `rod 5->4` |
| H-03 | Fishing | Chống double-click thả cần & tự hủy session mồ côi khi rời scene lúc RPC đang chạy | **FIXED** | `UNIT/CODE` | `BUG-LIVE-04` |
| H-04 | Fishing | Bảo mật server: chặn `record_fish_catch`, kéo sớm, kéo song song | **PASS** | `PG17` | `test:pg:local` Case C PASS |
| I-01 | FreeBuild | Bật/tắt chế độ `Sắp xếp` hiện lưới 32px trên sân vườn | **PASS** | `LIVE-BROWSER` | Hoạt động sạch |
| I-02 | FreeBuild | Race condition 2 người đặt slot trống (`place_yard_decor`) bảo toàn đồ | **PASS** | `PG17` | `total=4/4` |
| J-01 | Couple | Modal `Không Gian Hợp Tác Đôi Ta` mở/chuyển 3 tab/đóng | **PASS** | `LIVE-BROWSER` | Hoạt động sạch |
| J-02 | Minigame | Lỗ hổng P0: `submit_minigame_score` bị mở lại ở `0017` → khóa lại ở `0018` | **FIXED** | `PG17` | Trước: `auth=true` & trả `25 xu`; sau: `42501 permission denied` |
| J-03 | Minigame | Đồng bộ giới hạn `3 lượt thưởng/ngày` (`5..25 xu`) giữa `0018` và `CoupleScreen.tsx` | **FIXED** | `PG17` + `UNIT` | `BUG-LIVE-09` |
| J-04 | Couple | Chỉnh sửa bài Nhật ký đã tạo | **NOT TESTED** | — | Chức năng edit nhật ký chưa tồn tại trong `CoupleScreen.tsx` (chỉ có tạo/xóa) |
| J-05 | Couple | Hộp thư, Nhật ký, Hỏi đáp đôi Live 2 tài khoản | **BLOCKED** | — | Chưa có tài khoản test staging |
| K-01 | Daily | Điểm danh, streak, nhiệm vụ ngày/tuần/đôi, thành tích | **BLOCKED** | — | Live Supabase cần tài khoản test |
| L-01 | Persistence | Reload giữ nguyên xu, hạt, cá, thú nuôi, nhà máy (Demo) | **PASS** | `LIVE-BROWSER` | `coins 503==503`, `animals=5`, `fish=1` |
| L-02 | Offline | Offline Queue idempotency & đồng bộ bù khi có mạng lại | **PASS** | `UNIT/E2E` | `offlineQueue.test.ts` + `test:pg:local` Case B; Live ngắt mạng Supabase: `BLOCKED` |
| L-03 | Realtime | Realtime 2 trình duyệt (`messages`, `diaries`, `presence`, `pets`, `farm`) | **BLOCKED** | — | Chưa có 2 tài khoản test staging |
| M-01 | Notifications | Engine thông báo `0015` (outbox, `SKIP LOCKED`, retry, HTTP 410, background alerts) | **PASS** | `PG17` | `test-notification-engine-pg.mjs` ALL PASSED |
| M-02 | Push | Gửi/nhận Web Push nền thật khi đóng app | **BLOCKED** | — | Thiếu `VITE_VAPID_PUBLIC_KEY` & chưa deploy/cấu hình secrets thật |
| M-03 | Docs/UI | Cập nhật số phiên bản mặc định `0.7.3` & gợi ý migration `0010–0018` | **FIXED** | `UNIT/CODE` | `BUG-LIVE-13` |
| SYS-01 | Runtime | Zero browser console errors | **PASS** | `LIVE-BROWSER` | `[]` |
| SYS-02 | Runtime | Zero uncaught page errors | **PASS** | `LIVE-BROWSER` | `[]` |
| SYS-03 | Runtime | Zero failed HTTP requests (`>= 400`) | **PASS** | `LIVE-BROWSER` | `[]` |
