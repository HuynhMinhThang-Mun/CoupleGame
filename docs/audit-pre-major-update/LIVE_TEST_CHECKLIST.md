# HƯỚNG DẪN KIỂM THỬ THỦ CÔNG TRÊN 2 THIẾT BỊ THẬT (LIVE TEST CHECKLIST)

> **Lưu ý an toàn:** Tuyệt đối thực hiện trên dự án **Supabase Staging** hoặc backup đầy đủ trước khi thử trên môi trường thật. Không dùng dữ liệu sản phẩm thật để test phá hủy.

## 0. Điều kiện tiên quyết (Supabase Dashboard)

- [ ] Xác nhận toàn bộ 15 migration (`0001` → `0015`) đã chạy thành công theo đúng thứ tự trên Staging/Production.
- [ ] Xác nhận extensions `pg_cron`, `pg_net`, `supabase_vault` đã bật.
- [ ] Xác nhận Vault secrets: `tg_supabase_url`, `tg_push_webhook_secret`.
- [ ] Xác nhận Edge Function secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_WEBHOOK_SECRET`, `ALLOWED_ORIGINS`.
- [ ] Xác nhận biến môi trường frontend Cloudflare Pages có `VITE_VAPID_PUBLIC_KEY`.
- [ ] Cài đặt PWA trên cả **Android Chrome** (Cài đặt ứng dụng) và **iPhone iOS 16.4+ Safari** (Chia sẻ → Thêm vào Màn hình chính).

## 1. Authentication, Đặt lại mật khẩu & Ghép đôi (2 tài khoản)

- [ ] Đăng ký tài khoản A và tài khoản B (email khác nhau).
- [ ] Đăng xuất → thử **Quên mật khẩu** → bấm link trong email → xác nhận **modal Đặt lại mật khẩu mới** (`BUG-AUD-01`) hiển thị, đổi mật khẩu thành công và đăng nhập lại bằng mật khẩu mới.
- [ ] Tài khoản A tạo Couple Space → sinh mã mời 6 số.
- [ ] Tài khoản B nhập mã sai nhiều lần (kiểm tra rate limit).
- [ ] Tài khoản B nhập mã đúng → xác nhận B ở trạng thái `pending_confirm`, **không thấy** nhật ký, thư tình, kho đồ hay số dư xu của A.
- [ ] Tài khoản A nhấn **Xác nhận** → cả hai máy tự động vào Khu vườn.
- [ ] Kiểm tra tài khoản thứ 3 không thể tham gia vào Couple Space đã đủ 2 người.
- [ ] Kiểm tra đăng nhập tài khoản khác trên cùng trình duyệt (sau khi session hết hạn) không thấy snapshot cũ của tài khoản trước (`BUG-AUD-02`).

## 2. Thế giới 2D, Thú cưng & Chuyển scene (`YardScene ↔ HouseScene`)

- [ ] A kéo thả nội thất trong nhà, xoay/lật → reload trên B → kiểm tra vị trí khớp chính xác.
- [ ] Khi `bath_sponge_uses = 0`: vào **trong nhà (`HouseScene`)** bấm **Tắm** → xác nhận **không chạy animation tắm giả**, hiện thông báo hết lượt & mở tab Cửa hàng (`BUG-AUD-05`).
- [ ] Cho thú cưng ăn/tắm/chơi/ngủ trên A → xác nhận B thấy thay đổi chỉ số & trạng thái Realtime.
- [ ] Đưa thú cưng vào nhà → reload trang → xác nhận mở lại đúng `HouseScene` và đúng tọa độ.
- [ ] Kiểm tra chuyển `YardScene → HouseScene → YardScene` **khi đang có trứng/sữa/len/thịt heo rơi trên sàn** → xác nhận vật phẩm rơi vẫn hiển thị đầy đủ sau khi quay ra vườn (`BUG-AUD-04`).
- [ ] Kiểm tra Presence online/offline và con trỏ đối phương trượt mượt trên bản đồ đúng scene (`yard` vs `house`).

## 3. Nông trại, Chuồng trại & Nhà máy

- [ ] Mở khóa ô đất mới trên A → đối chiếu giá trừ đúng `80 + max(0, plot_index - 3) * 65`.
- [ ] A gieo cây → B tưới nước giúp → xác nhận hiệu ứng **Đồng Lòng (+25% tốc độ, +2 tim, +8 XP)**.
- [ ] Kiểm tra nút cho vật nuôi ăn trên tab `Nông trại → Chuồng trại` hiển thị đúng `Cám Gà` / `Cám Bò` (`BUG-AUD-03`) và bị chặn khi hết cám.
- [ ] Đổi giờ điện thoại sớm hơn → thử thu hoạch sớm → xác nhận server từ chối `CROP_NOT_READY`.
- [ ] Làm đầy Kho Silo / Kho Nông Trại → thử thu hoạch cây/trứng/nhà máy → xác nhận server chặn và **không mất** nông sản.
- [ ] Hai máy cùng bấm thu 1 `factory_job` đúng lúc → xác nhận chỉ **1** máy nhận thưởng, **không nhân đôi**.

## 4. Cửa hàng, Đơn hàng, Xe tải & Câu cá

- [ ] Kiểm tra giá mua 6 loài vật nuôi trong UI khớp số xu trừ thực tế (`140 / 220 / 390 / 480 / 520 / 600`).
- [ ] Giao đơn hàng → xác nhận xe tải chạy, cộng xu/tim/XP đúng và sinh đơn mới đa điều kiện.
- [ ] Hai máy cùng bấm giao 1 đơn → xác nhận không giao trùng.
- [ ] Kiểm tra câu cá: hết lượt bị chặn; hủy trước khi tạo session / mất mạng không mất lượt; chuyển `YardScene → HouseScene` lúc đang câu tự hủy session (`BUG-AUD-04`).

## 5. Couple Space, Realtime & Offline

- [ ] A gửi thư tình → B nhận Realtime + notification → B mở hộp thư → kiểm tra A thấy trạng thái đã đọc cập nhật Realtime (`BUG-AUD-07`).
- [ ] A viết / xóa nhật ký → B thấy cập nhật Realtime không cần reload (`BUG-AUD-07`).
- [ ] A trả lời câu hỏi đôi → B chưa trả lời thì **không xem được** đáp án của A; sau khi B trả lời thì cả hai thấy đáp án của nhau.
- [ ] Chơi Lật Thẻ Khu Vườn: kiểm tra tối đa 5 lượt thưởng/ngày.
- [ ] Bật chế độ máy bay (Offline) → thực hiện vài thao tác chăm sóc/gieo trồng → reload khi vẫn Offline → tắt chế độ máy bay → xác nhận đồng bộ bù FIFO chính xác, không gửi trùng.

## 6. Web Push & Background Notification Engine (Android & iOS)

- [ ] Bật Push trên **Android PWA** → kiểm tra `Máy chủ: Đã lưu` → bấm **Gửi thử** → nhận thông báo trên thanh trạng thái.
- [ ] Bật Push trên **iPhone (iOS 16.4+ Home Screen PWA)** → bấm **Gửi thử** → nhận thông báo.
- [ ] **Đóng hẳn ứng dụng** trên cả hai máy → A gửi thư tình cho B → B nhận Push nền và chạm vào mở thẳng **Hộp thư**.
- [ ] Đợi cây chín / vật nuôi có sản phẩm / nhà máy xong / thú cưng đói (khi app đóng) → xác nhận cron `tg-notification-engine` gửi Push nền đúng 1 lần (không spam).
- [ ] Thử **Tắt Push** → xác nhận `push_subscriptions.active = false` và không còn nhận Push nền.

## 7. Responsive & Xoay màn hình thiết bị thật

- [ ] Kiểm tra trên điện thoại thật cả **Portrait** và **Landscape**: không bị tai thỏ/Dynamic Island/Home Bar che nút, không tràn ngang, bàn phím ảo không che input hộp thư/nhật ký/auth.
- [ ] Xoay màn hình ngang ↔ dọc liên tục khi đang mở `YardScene`, `HouseScene`, modal Cửa hàng và Trạm Dụng Cụ → xác nhận canvas tự resize mượt, không biến mất nút.
