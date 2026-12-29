# PHASE 1 — KỊCH BẢN KIỂM THỬ HAI THIẾT BỊ THỰC TẾ (PHYSICAL DEVICE QA)

> **Trạng thái hiện tại:** `NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED`
>
> Các bài kiểm tra tự động (Vitest, Playwright 1-2 browser session mô phỏng, PostgreSQL 17 local) **không thay thế được** kiểm thử trên hai điện thoại vật lý thực tế qua mạng Wi-Fi / 4G / 5G.

## Chuẩn bị chung
- **Thiết bị A:** Điện thoại Android (Chrome, đã cài PWA lên Màn hình chính).
- **Thiết bị B:** Điện thoại Android hoặc iPhone iOS 16.4+ (Safari, đã thêm vào Màn hình chính nếu là iOS).
- **Tài khoản:** Hai tài khoản đã đăng ký độc lập (A và B), cùng thuộc **1 Couple Space** trạng thái `active`.
- **Tài khoản đối chứng (tùy chọn):** Tài khoản C (Couple khác hoặc chưa ghép đôi) để kiểm tra cô lập dữ liệu.
- **Công cụ ghi nhận:** Chụp màn hình / quay video màn hình song song hai máy, ghi giờ thực tế và loại mạng (Wi-Fi / 4G / 5G).

---

## Bảng kịch bản kiểm thử

### 1. Authentication & Session Persistence
| ID | Kịch bản | Chuẩn bị | Các bước thực hiện | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Bằng chứng cần ghi nhận |
|---|---|---|---|---|---|---|---|
| AUTH-01 | Đăng nhập & F5 / đóng mở lại PWA | A & B đã có tài khoản | 1. Đăng nhập trên A và B.<br>2. Đóng hẳn app PWA (swipe kill).<br>3. Mở lại app từ icon MH chính. | Cả hai tự động khôi phục session, không bắt đăng nhập lại, hiển thị đúng số xu/tim/cây. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video mở lại app + screenshot |
| AUTH-02 | Mất mạng khi mở app đã đăng nhập | A đã đăng nhập trước đó | 1. Bật chế độ máy bay trên A.<br>2. Mở app từ MH chính. | Không bị logout, hiển thị dữ liệu cache cục bộ và badge `Ngoại tuyến`. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot badge `Ngoại tuyến` |
| AUTH-03 | Refresh token / session dài hạn | Đợi >= 1 giờ hoặc sau khi khóa máy qua đêm | 1. Mở lại app trên A & B.<br>2. Thực hiện 1 thao tác tưới cây / gửi thư. | Token tự refresh mượt mà, không mất phiên, thao tác thành công. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot thao tác thành công |
| AUTH-04 | Đổi tài khoản trên cùng thiết bị | A có 1 thao tác offline chưa sync | 1. Thử đăng xuất A khi còn hàng đợi offline.<br>2. Đăng nhập B trên cùng máy. | Cảnh báo còn thao tác chờ, không đẩy thao tác của A vào tài khoản B, không hiển thị cache vườn của A cho B. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot cảnh báo & màn hình B |
| AUTH-05 | Cô lập dữ liệu giữa 2 Couple | Có tài khoản C ngoài Couple A-B | 1. Dùng tài khoản C mở app.<br>2. Kiểm tra danh sách thú cưng/thư/nhật ký. | C hoàn toàn không thấy dữ liệu của A-B. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot màn hình C |

### 2. Realtime Presence, Movement & Co-op Tea Date
| ID | Kịch bản | Chuẩn bị | Các bước thực hiện | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Bằng chứng cần ghi nhận |
|---|---|---|---|---|---|---|---|
| MP-01 | Hiện diện Online/Offline | A & B đều đang ở tab `Vườn 2D` | 1. Quan sát avatar đối phương.<br>2. B khóa màn hình hoặc đóng tab.<br>3. Đợi 30–60 giây. | Khi B mở, A thấy B online + vị trí mượt mà. Khi B tắt, A không bị kẹt online giả quá 45–60 giây. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video 2 màn hình |
| MP-02 | Di chuyển A* & Emote đôi | A & B cùng ở `YardScene` | 1. A di chuyển quanh sân vườn.<br>2. B gửi emote `Ôm` / `Tim`.<br>3. A gửi lại trong vòng 5 giây. | Vị trí A đồng bộ mượt trên B, không đi xuyên nhà/hồ, emote & duo burst nổ đúng. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video 2 màn hình |
| MP-03 | Tiệc trà đôi (`tea_date`) & ngắt kết nối | A & B cùng ở `YardScene` | 1. A mời B ngồi bàn trà.<br>2. B chấp nhận.<br>3. Khi đang uống trà, A vuốt đóng app hoặc sang tab khác. | B nhận lời mời, 2 avatar ngồi đối diện 12s. Khi A thoát đột ngột, buổi trà trên B được reset gọn gàng (không treo). | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video 2 màn hình |
| MP-04 | Đổi scene `YardScene` ↔ `HouseScene` | A & B cùng online | 1. A đi vào nhà (`HouseScene`).<br>2. B vẫn ở sân vườn (`YardScene`). | Không xuất hiện avatar/pet trùng lặp hoặc sai tọa độ trên cả hai máy. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot 2 máy |

### 3. Đồng bộ tài sản nguyên tử & Xung đột 2 người
| ID | Kịch bản | Chuẩn bị | Các bước thực hiện | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Bằng chứng cần ghi nhận |
|---|---|---|---|---|---|---|---|
| SYNC-01 | Cùng thu hoạch 1 ô đất chín | 1 ô đất đã chín sẵn | 1. A và B nhấn thu hoạch **cùng lúc**. | Chỉ **1** người thành công, người kia nhận lỗi hợp lệ (không nhân đôi nông sản / hạt giống). | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot kho trước/sau |
| SYNC-02 | Cùng tưới 1 ô đất | 1 ô đất vừa trồng chưa tưới | 1. A tưới nước.<br>2. B tưới ngay sau đó hoặc đồng thời. | Không mất dữ liệu, đúng logic đồng lòng hoặc báo đã tưới; timer đồng bộ khớp nhau trên 2 máy. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot timer 2 máy |
| SYNC-03 | Mua / bán / nâng cấp / nhà máy | Đủ xu và nguyên liệu | 1. A mua hạt giống & đặt 1 job nhà máy.<br>2. Quan sát B (không reload). | Số xu, kho đồ và hàng đợi nhà máy trên B cập nhật tự động qua Realtime. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video B tự cập nhật |
| SYNC-04 | Chống double-tap | Kết nối 4G hơi chậm | 1. A bấm liên tục 5 lần vào nút `Giao hàng` hoặc `Mua`. | Chỉ trừ/cộng **1 lần duy nhất** (khóa `pendingKeys` + `idempotency_key`). | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot lịch sử / xu |
| SYNC-05 | Xóa nhật ký / cất công trình live | Có 1 nhật ký và 1 đồ trang trí | 1. A xóa nhật ký hoặc cất công trình.<br>2. Quan sát B (không reload). | Mục đã xóa/cất biến mất ngay trên B (nhờ `REPLICA IDENTITY FULL` migration 0023). | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video 2 màn hình |
| SYNC-06 | Thú cưng & chăm sóc | Có 1 bé thú cưng | 1. A cho ăn / tắm (bông tắm giảm 1 lượt).<br>2. B mở app / đang online kiểm tra chỉ số & lượt bông tắm. | Chỉ số, XP và `bath_sponge_uses` khớp tuyệt đối trên cả hai máy. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot chỉ số 2 máy |
| SYNC-07 | Giờ thế giới Ngày/Đêm đồng nhất | Máy A/B ở VN (UTC+7) | 1. So sánh pha thời gian (`MORNING`/`DAY`/`SUNSET`/`NIGHT`) trên 2 máy. | Cả hai hiển thị cùng pha thời gian, không bị nhảy -7 giờ do parse timestamp UTC. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot 2 máy cạnh nhau |

### 4. Offline Persistence, Reconnect & Conflict
| ID | Kịch bản | Chuẩn bị | Các bước thực hiện | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Bằng chứng cần ghi nhận |
|---|---|---|---|---|---|---|---|
| OFF-01 | Đang online mất mạng -> thao tác -> có mạng lại | A online, có 1 ô đất chín | 1. Bật chế độ máy bay trên A.<br>2. Thu hoạch ô đất.<br>3. Kiểm tra badge `1 chờ`.<br>4. Tắt chế độ máy bay. | Khi offline báo `Ngoại tuyến` / `1 chờ`. Khi có mạng tự đồng bộ bù, báo thành công, số lượng kho đúng. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video quy trình offline → online |
| OFF-02 | Offline thao tác -> đóng app -> mở lại khi có mạng | A offline | 1. A cho pet ăn khi offline.<br>2. Vuốt tắt hẳn app.<br>3. Bật mạng rồi mở lại app. | Hàng đợi IndexedDB không mất sau khi kill app; tự gửi lại và đồng bộ bù khi mở app có mạng. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video + screenshot |
| OFF-03 | Xung đột offline (B làm trước khi A reconnect) | 1 ô đất chín | 1. A bật chế độ máy bay rồi thu hoạch ô đất.<br>2. B (online) thu hoạch cùng ô đất đó.<br>3. A tắt chế độ máy bay. | Server từ chối thao tác trùng của A (không nhân đôi nông sản), A nhận toast báo lỗi đồng bộ rõ ràng và dữ liệu cập nhật khớp server. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot toast lỗi + kho thực tế |

### 5. PWA, Push Notification & Mobile UX
| ID | Kịch bản | Chuẩn bị | Các bước thực hiện | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Bằng chứng cần ghi nhận |
|---|---|---|---|---|---|---|---|
| MOB-01 | Cài đặt PWA & mở từ MH chính | Android Chrome / iOS Safari | 1. Cài app ra MH chính.<br>2. Mở app. | Hiển thị `standalone`, không thanh địa chỉ trình duyệt, tôn trọng notch/safe-area. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot toàn màn hình |
| MOB-02 | Touch control & pinch-zoom | Đang ở `YardScene` | 1. Kéo 1 ngón pan camera.<br>2. Zoom 2 ngón.<br>3. Chọn hạt giống trên thanh công cụ. | Pan 1 ngón không kích hoạt nhầm pinch-zoom; thanh công cụ điện thoại tự thu gọn khi chọn hạt; không trễ/đơ cảm ứng. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video thao tác |
| MOB-03 | Background / khóa màn hình / mở lại | A đang mở `Vườn 2D` | 1. Khóa màn hình 5 phút.<br>2. Mở khóa hoặc chuyển từ Zalo/TikTok quay lại. | WebGL context không đen màn hình, canvas tự resize đúng, dữ liệu tự reconcile lại với server. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Video quay lại app |
| MOB-04 | Cập nhật phiên bản SW mới | Có bản build mới deploy | 1. Mở app đang chạy SW cũ. | Hiện banner `Có phiên bản mới`, bấm cập nhật không mất session/hàng đợi offline. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot banner |
| MOB-05 | Web Push nền (nếu đã cấu hình VAPID) | Cả 2 máy đã bật Push | 1. A đóng hẳn app.<br>2. B gửi 1 thư tình mới. | A nhận push notification, chạm vào mở thẳng Hộp thư. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot thanh thông báo |
| MOB-06 | Hiệu năng máy cấu hình thấp | Thiết bị Android tầm trung/cũ | 1. Mở `?debug=1`.<br>2. Quan sát FPS khi pan/zoom và ở chế độ có nhiều cây chín. | Ghi nhận FPS trung bình, độ mượt, không crash/OOM. | NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED | ⬜ | Screenshot FPS debug |

---

## Hướng dẫn điền kết quả
1. Với mỗi dòng, thay `NOT VERIFIED – PHYSICAL DEVICE TEST REQUIRED` bằng kết quả thực tế đo được.
2. Đánh dấu `PASS` / `FAIL` kèm đường dẫn ảnh/video minh chứng (lưu ngoài Git hoặc trong thư mục báo cáo được chỉ định).
3. Mọi trường hợp `FAIL` ở nhóm `AUTH`, `MP`, `SYNC`, `OFF` phải được xử lý trước khi công bố multiplayer ổn định hoàn toàn trên thiết bị thật.
