# PRODUCTION LIVE PLAYTEST & QA AUDIT REPORT — Together Garden

> **Ngày kiểm thử:** 2026-12-27 (16:55 – 17:05 +07:00)  
> **Vai trò thực hiện:** Real Player Simulator + Senior QA Engineer + Game Analyst  
> **Môi trường:** Production thực tế — `https://couplegame-82c.pages.dev`  
> **Phạm vi:** Kiểm thử & báo cáo **ONLY** (không sửa source code, không chạy migration/SQL ghi, không deploy, không thay đổi cấu hình Cloudflare/Supabase)

---

## 1. Executive Summary

Together Garden (`v0.7.3`, commit `8875fd7`) đang chạy **ổn định về mặt kỹ thuật** trên Production: tải trang nhanh (~1.2s unauthenticated, ~3.6–3.9s tới sẵn sàng sau đăng nhập), **0 lỗi JavaScript uncaught (`pageerror`)**, **0 lỗi tải asset (`/game-assets/`)**, **0 lỗi Realtime WebSocket**, và **100% thao tác kiểm thử đã được xác minh lưu bền vững trên PostgreSQL Production**. Trải nghiệm nghệ thuật 2D màu nước (Vườn 2D & Nhà 2D) rất ấm áp, có hồn, và tính năng multiplayer Realtime giữa 2 tài khoản (`test1` ↔ `test2`) hoạt động mượt với độ trễ đo được **551 ms** (thư tình) và **856 ms** (tâm trạng).

Tuy nhiên, từ góc nhìn **người chơi thực tế**, game **chưa hoàn toàn sẵn sàng để phát hành rộng rãi / marketing lớn** nếu chưa xử lý các lỗi UI/UX đang lặp lại rõ ràng:

- **Lỗi toast che thanh sub-tab ở mọi màn hình không phải Vườn 2D** (tái hiện 6/6 lần).
- **Nút `Chơi đùa` vẫn bật khi thú cưng còn 0% năng lượng**, bấm vào gây request HTTP 400 (`perform_pet_action`).
- **Phản hồi khả năng chi trả (affordability) kém**: hàng loạt nút nâng cấp / mua nhà máy giá 1000–2000 xu vẫn hiển thị màu hồng rực như có thể bấm khi người chơi chỉ có 290 xu.
- **Lộ nhiều thuật ngữ kỹ thuật (developer jargon)** cho người chơi bình thường (`RLS`, `UTC`, `VAPID`, `SW`, `Capacitor-ready PWA`, `Xác minh máy chủ`, `Live`, `khóa cứng 2 thành viên`).
- **Thiếu đồng nhất giữa hai giao diện Cửa hàng / Nhà** và một số lỗi cắt chữ / chồng lấn HUD nhỏ trên mobile.

**Kết luận sẵn sàng Production:** **Ổn định cho nhóm nhỏ / soft-launch**, nhưng **cần xử lý nhóm `Must Fix` trước đợt update lớn / phát hành rộng rãi**.

---

## 2. Test Environment & Safety Verification

| Hạng mục | Chi tiết xác minh |
| :--- | :--- |
| **Production URL** | `https://couplegame-82c.pages.dev` (Cloudflare Pages, HTTP `200`, `Cache-Control: public, max-age=0, must-revalidate`) |
| **Build / Version** | Bundle `assets/index-CV94JHQ3.js` (`374,588` bytes) chứa marker `0.7.3` và `bottom-24`; Settings hiển thị `Together Garden v0.7.3` |
| **Git Checkpoint** | Branch `main` (clean, đồng bộ `origin/main`), commit `8875fd7` (`fix(ui): relocate in-world toasts, fix mobile card truncation & disabled order CTA`) |
| **Supabase Production** | `ftfdsfxygqdesyfadjib` (`CoupleGame's Project`, Postgres `17.12.0.010`, `ap-southeast-1`, `ACTIVE_HEALTHY`) |
| **Schema & RLS** | `22/22` migrations đã apply (`20261222000001` → `20261226000022`); `38/38` bảng `public` đã bật RLS |
| **Backup / Snapshot** | Có bản read-only snapshot cục bộ tại `backup/backup-2026-12-26_105217/` (tạo 2026-12-26 10:52:17 +07:00 từ commit `af105b9`, 38 bảng, 26,281 dòng). **Lưu ý:** Chưa có bản backup mới riêng cho ngày 2026-12-27; do đó toàn bộ kiểm thử ghi dữ liệu chỉ giới hạn nghiêm ngặt trong cặp đôi QA cô lập. |
| **Tài khoản test (cô lập)** | `test1@togethergarden.local` (owner, `display_name: test1`) và `test2@togethergarden.local` (partner, `display_name: test2`) — chỉ gồm đúng 2 thành viên trong cặp đôi QA `9f08d510-d895-44ac-963d-8a231987cfd1`. `push_subs_count = 0` (không spam push cho bất kỳ ai). *(Không ghi mật khẩu/secret vào báo cáo.)* |
| **Trình duyệt & Thiết bị** | Google Chrome (Playwright Chromium headless, desktop & emulated viewports: `1440×900`, `1280×800`, `768×1024`, `390×844` Android portrait, `360×740` small Android, `844×390` mobile landscape). **Chưa kiểm thử trên thiết bị vật lý Android/iOS Safari WebKit.** |
| **Độ an toàn Production** | Tổng số cặp đôi (`5`) và hồ sơ (`8`) trên toàn hệ thống **không đổi** trước và sau phiên kiểm thử. Không chạy SQL ghi, không xóa dữ liệu người dùng thật, không gửi thông báo push/email. |

---

## 3. Test Coverage

| Module | Tested | Passed | Failed | Blocked | Notes |
|---|---:|---:|---:|---:|---|
| **Authentication** | 8 | 8 | 0 | 0 | Login P1/P2, invalid login (400, thông báo không lộ email), direct route auth-gating (`/farm`, `/pet`, `/house`, `/couple`, `/settings`, `/does-not-exist`), signup tab view (không submit để tránh rác `auth.users`), multi-tab session, logout. |
| **Core Gameplay** | 12 | 9 | 3 | 0 | Free snack, Tắm, Vuốt ve, double-click Vuốt ve, Câu cá, Thu hoạch cà rốt, Gieo hạt cà rốt, Thu trứng Gà Mơ, Mini-game lật thẻ. **Failed:** nút `Chơi đùa` vẫn enabled ở 0% energy (HTTP 400); tab `Chế biến` thiếu tên nhà máy/trạng thái mở khóa/thời gian; nút nâng cấp/mua không phân biệt khả năng chi trả. |
| **Together Garden (2D)** | 11 | 8 | 3 | 0 | Boot canvas (1 canvas duy nhất), idle & drag-pan, zoom out 2560×1760, Kho/Đơn hàng/Cửa hàng (8 tab)/Factory queue, Sắp xếp (Edit mode), Nhà 2D & Bài trí, rapid scene switch `Yard <-> House`. **Failed/Issues:** stale edit-mode toasts chồng sang Nhà 2D; edit/decorate mode thiếu grid/drag handle trực quan; `Xưởng Mứt` bị cắt mép phải ở 1280×800 và doormat lệch ở Nhà 2D. |
| **Multiplayer** | 6 | 6 | 0 | 0 | Online presence (`test2` pill + marker trên sân), thư tình Realtime (551 ms), tâm trạng Realtime (856 ms), gửi thư đồng thời 2 chiều, nhật ký Realtime create + delete, offline 2s → reconnect. **Hạn chế:** chưa kiểm thử 2 người đồng thời tương tác 1 ô đất/vật nuôi trong cùng mili-giây hoặc khi P2 vào Nhà 2D. |
| **Database & Persistence** | 8 | 8 | 0 | 0 | Đối chiếu SQL read-only trước/sau: `hearts` (36→40), `xp` (36→96), `bath_sponge_uses` (5→4), `fishing_rod_uses` (4→3), `messages_count` (8→11), `diaries_count` (0→1→0), `farm_plots[0]` harvest→replant (`crop_carrot` x3, `seed_carrot` hoàn trả đúng), `prod_egg` (+1), `pets` stats đồng bộ chính xác sau reload. |
| **UI/UX & Responsive** | 16 | 10 | 6 | 0 | 0 horizontal overflow trên tất cả 6 viewport; Dark mode đẹp trên các tab form. **Issues:** toast che sub-tab (6 lần), nền landing landscape cắt ngang, cắt chữ `Yêu thươ...`/`Nhớ ngư...` trên 390px, HUD mobile đè `Chuồng Gà & Vịt`/ô đất chín, modal gieo hạt & sổ cá sát mép 800px, icon `Quầy Bếp Bánh Nhỏ` & nút tiết kiệm pin khó hiểu, lộ jargon kỹ thuật. |
| **Performance & Stability** | 6 | 5 | 0 | 1 | Đã đo load timing, transfer KB, FPS idle/pan/HouseScene, JS heap, WS/console/network errors. **Blocked/Limited:** chưa đo trên thiết bị mobile thật (chip yếu, 60Hz/throttled CPU) và chưa soak-test rò rỉ bộ nhớ dài hạn (>15 phút). |

---

## 4. Bug & Issue Report

### A. Lỗi đã tái hiện được (Confirmed Reproducible Bugs)

| ID | Mức độ | Module | Mô tả & Tác động |
| :--- | :---: | :--- | :--- |
| **BUG-01** | **P2** | UI/UX (Global) | **Toast thông báo đè trực tiếp lên thanh sub-tab và nút chọn thú cưng ở mọi tab ngoài Vườn 2D.**<br>• **Repro:** Mở tab `Nông trại` hoặc `Đôi ta` hoặc `Thú cưng`, thực hiện hành động (Vuốt ve, Thu hoạch, Gieo hạt, Thu trứng, Gửi thư, Lưu nhật ký, Chơi khi 0% energy).<br>• **Expected:** Toast xuất hiện gọn ở vị trí không che thanh điều hướng con (`bottom` hoặc góc phải trên dưới header không chồng sub-tab).<br>• **Actual:** Toast neo cố định giữa phía trên ngay trên hàng sub-tab (`Chuồng trại`/`Cửa hàng`/`Đơn hàng`, `Nhật ký`/`Hỏi đáp đôi`, pill `Mochi QA`), khiến người chơi không bấm chuyển tab được trong vài giây.<br>• **Evidence:** [13_tab_farm_plots.png](screenshots/13_tab_farm_plots.png), [21_mp_p2_realtime_couple.png](screenshots/21_mp_p2_realtime_couple.png), [22_tab_couple_diary.png](screenshots/22_tab_couple_diary.png), [49_farm_harvested_carrot.png](screenshots/49_farm_harvested_carrot.png), [51_farm_planted_result.png](screenshots/51_farm_planted_result.png), [52_farm_animal_collected.png](screenshots/52_farm_animal_collected.png), [55_pet_play_at_zero_energy.png](screenshots/55_pet_play_at_zero_energy.png), [56_dark_mode_pets.png](screenshots/56_dark_mode_pets.png). |
| **BUG-02** | **P2** | Core Gameplay / Network | **Nút `Chơi đùa` không bị disable khi năng lượng thú cưng = 0%, gây lỗi HTTP 400 trên RPC `perform_pet_action`.**<br>• **Repro:** Để thú cưng `energy = 0.00` (`Mochi QA`) → vào tab `Thú cưng` → kiểm tra và bấm `Chơi đùa`.<br>• **Expected:** Nút `Chơi đùa` bị vô hiệu hóa trực quan (kèm gợi ý "Bé cần ngủ") để tránh gửi request lỗi.<br>• **Actual:** `disabled = false`; bấm vào gọi `POST /rest/v1/rpc/perform_pet_action` → trả **HTTP 400** (ghi 1 console error `Failed to load resource: 400`). May mắn server chặn đúng và UI hiện toast thân thiện `"Bé đang buồn ngủ, hãy cho bé nghỉ ngơi nhé!"`.<br>• **Evidence:** [55_pet_play_at_zero_energy.png](screenshots/55_pet_play_at_zero_energy.png), log `qa-part4-remaining.mjs`. |
| **BUG-03** | **P2** | Core Gameplay / UI | **Tab `Nông trại → Chế biến` không hiển thị tên nhà máy, trạng thái đã xây/chưa xây, và thời gian chế biến.**<br>• **Repro:** Mở `Nông trại → Chế biến` (đối chiếu với `Vườn 2D → Cửa hàng → Nhà máy`).<br>• **Expected:** Mỗi công thức ghi rõ thuộc nhà máy nào (vd. `Lò Bánh Mì — Chưa xây`), thời gian hoàn thành (`20 phút`, `1 giờ 30 phút`), và dẫn link mở nhanh.<br>• **Actual:** Chỉ hiện tên món, phí bếp, XP và nguyên liệu. Khi `Lò Bánh Mì` / `Xưởng Sữa` / `Xưởng Mứt` chưa xây (1000–2000 xu), tab này khiến người chơi tưởng chỉ cần đủ nguyên liệu là chế biến được.<br>• **Evidence:** [18_tab_farm_factories.png](screenshots/18_tab_farm_factories.png) vs [30_modal_shop_factories.png](screenshots/30_modal_shop_factories.png) & [31_modal_factory_queue.png](screenshots/31_modal_factory_queue.png). |
| **BUG-04** | **P2** | UI/UX / Economy | **Nút mua/nâng cấp không đủ xu vẫn hiển thị màu hồng đậm giống nút đang khả dụng.**<br>• **Repro:** Với số dư `290 xu`, mở `Kho Nông Trại`, `Cửa hàng → Nhà máy`, hoặc `Nhà → Nâng cấp`.<br>• **Expected:** Nút thiếu tiền cần giảm tương phản/muted (giống nút `Chưa đủ nguyên liệu` ở Đơn hàng) và/hoặc hiện thiếu bao nhiêu xu.<br>• **Actual:** Các nút `+30 chỗ (1000 xu)`, `+25 chỗ (1000 xu)`, `Lò Bánh Mì (1000 xu)`, `Xưởng Sữa (1500 xu)`, `Xưởng Mứt & Ép (2000 xu)` và toàn bộ 5 nút `1000 xu` trong `Nhà → Nâng cấp` đều sáng hồng rực.<br>• **Evidence:** [13_farm_plots.png](screenshots/13_farm_plots.png), [30_modal_shop_factories.png](screenshots/30_modal_shop_factories.png), [31_modal_factory_queue.png](screenshots/31_modal_factory_queue.png), [53_tab_house_upgrade.png](screenshots/53_tab_house_upgrade.png). |
| **BUG-05** | **P3** | UI/UX / Responsive | **Nền watercolor của trang đăng nhập bị cắt ngang đột ngột trên Mobile Landscape.**<br>• **Repro:** Truy cập `/` chưa đăng nhập ở kích thước `844×390`, cuộn/chụp toàn trang.<br>• **Expected:** Nền gradient mềm bao phủ liền mạch toàn bộ chiều cao tài liệu.<br>• **Actual:** Vùng gradient hồng/xanh dừng cứng giữa màn hình, phần dưới lộ nền kem phẳng tạo đường cắt rõ.<br>• **Evidence:** [05_landing_mobile_landscape.png](screenshots/05_landing_mobile_landscape.png). |
| **BUG-06** | **P3** | Together Garden / Toast | **Toast chế độ `Sắp xếp` tồn lưu & xếp chồng sang cảnh `Nhà 2D`.**<br>• **Repro:** Trong `Vườn 2D`, bật `Sắp xếp` → tắt `Xong` → bấm ngay `Vào nhà`.<br>• **Expected:** Khi đổi cảnh (`YardScene → HouseScene`), toast cũ của chế độ trước được dọn hoặc thay thế gọn.<br>• **Actual:** Hai toast `"Chế độ sắp xếp: chạm nhà máy..."` và `"Đã khóa bố cục nông trại."` xếp chồng ngay giữa khung tranh trái tim trong phòng.<br>• **Evidence:** [33_house_2d_interior.png](screenshots/33_house_2d_interior.png). |
| **BUG-07** | **P3** | UI/UX / Mobile | **Nhãn cảm xúc trên tab `Đôi ta` vẫn bị cắt chữ (`...`) trên màn hình 390px.**<br>• **Repro:** Mở tab `Đôi ta` ở viewport `390×844`.<br>• **Expected:** Hiển thị đầy đủ tên tâm trạng (đổi sang grid 2 cột hoặc giảm font/cho phép xuống dòng).<br>• **Actual:** `"Yêu thương"` hiển thị **`Yêu thươ...`** và `"Nhớ người yêu"` hiển thị **`Nhớ ngư...`**.<br>• **Evidence:** [45_mobile_couple.png](screenshots/45_mobile_couple.png). |
| **BUG-08** | **P3** | UI/UX / Mobile | **HUD trên `Vườn 2D` che công trình quan trọng ở viewport mobile dọc (`390×844`, `360×740`).**<br>• **Repro:** Mở `Vườn 2D` ở `390×844` hoặc `360×740` (mức zoom mặc định).<br>• **Expected:** Camera khởi tạo căn khung hợp lý hoặc thu gọn thanh công cụ để không đè lên chuồng gà và ô đất chín.<br>• **Actual:** Thanh công cụ phải trên đè nửa trên `Chuồng Gà & Vịt`; cụm nút `+ / - / compass` đè trực tiếp lên ô đất `Thu hoạch`.<br>• **Evidence:** [39_resp_390x844_yard.png](screenshots/39_resp_390x844_yard.png), [40_resp_360x740_yard.png](screenshots/40_resp_360x740_yard.png). |
| **BUG-09** | **P3** | UI/UX / Modals | **Modal `Gieo hạt` và `Sổ cá` kéo dài sát mép trên/dưới ở độ cao 800px, mục cuối bị cắt nửa.**<br>• **Repro:** Trên desktop `1280×800`, mở modal `Ô đất #1` (`Gieo hạt`) hoặc `Cửa hàng → Sổ cá`.<br>• **Expected:** Modal có khoảng đệm `max-h-[85vh]` rõ ràng, phần danh sách cuộn bên trong có thanh cuộn và header/footer tách biệt.<br>• **Actual:** Khung modal chạm sát 0px ở mép trên và dưới màn hình; dòng `Bí Ngô` ở đáy modal gieo hạt bị cắt ngang.<br>• **Evidence:** [50_farm_plant_modal.png](screenshots/50_farm_plant_modal.png), [57_shop_fish_book.png](screenshots/57_shop_fish_book.png). |
| **BUG-10** | **P3** | UI/UX / Icon & Notification | **Thông báo ghép đôi cũ chưa tự xử lý; icon `Quầy Bếp Bánh Nhỏ` và nút tiết kiệm pin khó hiểu.**<br>• `09_notifications_drawer.png`: Thông báo `"Có người muốn ghép đôi! — 1 ngày trước"` vẫn nằm trong danh sách chưa đọc dù cặp đôi đã đủ 2 thành viên active.<br>• `19_tab_house_decorate.png`: Thẻ `Quầy Bếp Bánh Nhỏ` hiển thị icon trông như kính lúp tím thay vì bếp/bánh.<br>• `37_resp_1440x900_yard.png` / `41_resp_844x390_yard.png`: Nút `Chế độ tiết kiệm pin` (giữa Loa và Fullscreen) có biểu tượng giống ký tự `(↳)`/`(4)` khó đoán chức năng nếu không hover tooltip. |
| **BUG-11** | **P4** | UX Copy / Polish | **Lộ thuật ngữ kỹ thuật/developer cho người dùng phổ thông ở 6 màn hình.**<br>• Trang đăng nhập (`01_baseline_landing_desktop.png`): `"Không gian riêng tư khóa cứng 2 thành viên"`, `"Lưu phiên bền vững"`, `"Chơi thử Khu Vườn 2D (Demo cục bộ)"`, placeholder mật khẩu `"Tối thiểu 6 ký tự"` xuất hiện ngay cả ở tab `Đăng nhập`.<br>• Thông báo (`09_notifications_drawer.png`): `"Đồng bộ Realtime... Web Push (VAPID miễn phí)"`.<br>• Thú cưng & Nông trại (`11_tab_pets.png`, `13_tab_farm_plots.png`): `"thời gian UTC máy chủ"`, `"2 phút Live"`.<br>• Hỏi đáp đôi (`23_tab_couple_qa.png`): `"(bảo mật bởi RLS)"`.<br>• Mini-game (`24_tab_couple_minigame.png`): `"Xác minh máy chủ"`.<br>• Cài đặt (`36_settings_modal.png`): `"SW: Sẵn sàng"`, `"VAPID: Đã có"`, `"Chế độ ứng dụng: web"`, `"Capacitor-ready PWA"`. |
| **BUG-12** | **P4** | Art / Dark Mode | **Dark mode chỉ đổi khung HUD, canvas `Vườn 2D` vẫn sáng rực giữa trưa.**<br>• Trong khi tab `Thú cưng` Dark mode ([56_dark_mode_pets.png](screenshots/56_dark_mode_pets.png)) cực kỳ êm mắt, ở `Vườn 2D` ([08_home_dark_mode.png](screenshots/08_home_dark_mode.png)) độ chênh sáng giữa nền cỏ và thanh Espresso rất gắt khi chơi ban đêm. Đề xuất thêm lớp phủ twilight/ấm dịu nhẹ khi bật Dark mode. |
| **BUG-13** | **P4** | World / UX Consistency | **Các điểm thiếu nhất quán UX & thẩm mỹ trong Vườn 2D / Nhà:**<br>• Hai giao diện Cửa hàng khác hẳn nhau: `Nông trại → Cửa hàng` là danh sách phẳng ~30 món không lọc ([16_tab_farm_shop.png](screenshots/16_tab_farm_shop.png)), còn modal `Cửa hàng` ở Vườn 2D chia 8 tab rất gọn ([30_modal_shop_factories.png](screenshots/30_modal_shop_factories.png)).<br>• `Nhà → Bài trí` dùng 6 thẻ emoji chung chung không hiện trạng thái sở hữu/đã đặt ([19_tab_house_decorate.png](screenshots/19_tab_house_decorate.png)), đối lập lớn với `Nhà 2D` ([33_house_2d_interior.png](screenshots/33_house_2d_interior.png)).<br>• `test2` trong sân chỉ là **chấm hồng nhỏ** có chữ `test2` ([07_home_dashboard_desktop.png](screenshots/07_home_dashboard_desktop.png)) thay vì avatar nhân vật 2D.<br>• Nhãn diegetic trong sân hơi nhỏ ở zoom mặc định ([06_demo_mode_entry.png](screenshots/06_demo_mode_entry.png)), `Xưởng Mứt` bị cắt mép phải ở 1280×800 ([07_home_dashboard_desktop.png](screenshots/07_home_dashboard_desktop.png)).<br>• Chế độ `Sắp xếp` / `Bài trí` chưa hiện lưới hoặc viền kéo thả gợi ý ([32_yard_edit_build_mode.png](screenshots/32_yard_edit_build_mode.png), [34_house_2d_decorate_mode.png](screenshots/34_house_2d_decorate_mode.png)).<br>• Khung viền cửa ra vào ở `Nhà 2D` có hình chữ nhật nâu lệch dưới nút `Ra sân vườn` ([33_house_2d_interior.png](screenshots/33_house_2d_interior.png)). |

### B. Vấn đề nghi ngờ / Chưa tái hiện chắc chắn
- **Hành động `Ngủ` nhanh trên thanh Vườn 2D:** Đã bấm `Ngủ` trong lượt kiểm thử Part 2b khi `energy = 0%`, nhưng sau đó có chuyển tab và bấm `Câu cá` trong Part 3 nên trạng thái cuối cùng trên DB là `is_sleeping = false`, `energy = 0.00`. Cần test cô lập riêng thao tác `Ngủ` → reload → xác nhận hồi năng lượng để kết luận chắc chắn.
- **Đỉnh bộ nhớ sau reload (`93.96 MB` vs `48.54 MB` trước reload):** Chỉ đo 1 lần ngay sau reload (~2s, trước chu kỳ GC). Cần kiểm tra lặp 5–10 lần reload/chuyển scene để phân biệt peak cache texture tạm thời với memory leak thực sự.

### C. Hạn chế môi trường kiểm thử
- Không test trên **iOS Safari thật** hoặc **Android Chrome thật** (touch pinch-zoom, safe-area tai thỏ, Web Push thực tế, khóa màn hình và mở lại PWA).
- Không chạy kiểm thử tải cao hoặc mất mạng kéo dài > 2 phút với hàng đợi offline nhiều mutation.

---

## 5. Gameplay Experience Review (Góc nhìn Người chơi thật)

1. **Người chơi mới có dễ hiểu không?**  
   **Khá dễ hiểu ở bề mặt, hơi rối ở lớp sâu.** Vào lần đầu gặp ngay màn đăng nhập ấm áp có nút `Chơi thử Khu Vườn 2D` không cần tài khoản — điểm cộng lớn! Tuy nhiên khi vào game, cùng một việc *mở cửa hàng*, *xem đơn hàng*, *chế biến*, *bài trí nhà* lại tồn tại song song ở cả thanh bottom nav (`Nông trại`, `Nhà`) lẫn nút nổi trong `Vườn 2D` với bố cục khác hẳn nhau. Người mới sẽ mất chút thời gian nhận ra `Cửa hàng` trong `Vườn 2D` xịn hơn nhiều so với `Nông trại → Cửa hàng`.
2. **Gameplay có đủ hấp dẫn để tiếp tục chơi không?**  
   **Có vòng lặp cốt lõi tốt (Hay Day thu nhỏ cho cặp đôi):** trồng trọt → nuôi vật nuôi → chế biến → giao đơn xe tải → nâng cấp → chăm thú cưng → câu cá → làm nhiệm vụ ngày/tuần → viết thư & nhật ký. Tuy nhiên đầu game kinh tế khá *khắt khe* (chỉ có 290 xu nhưng mở thêm chuồng/nhà máy/kho đều đòi 1000–2000 xu), có thể tạo cảm giác chững lại ở Lv.2 nếu không cân đối phần thưởng nhiệm vụ.
3. **Các hành động có phản hồi tự nhiên và thỏa mãn không?**  
   **Rất tốt trong Vườn 2D!** Bấm `Tắm` là thấy bé thỏ Mochi QA chạy lon ton ra bồn gỗ tắm bọt; bấm `Câu cá` là thấy bé chạy ra bến gỗ kèm pill `Bé đang chạy ra bến câu cá... [Hủy]`; thu hoạch cà rốt cộng ngay `+3 nông sản`, `+1 hạt`, tăng tim & nhiệm vụ. Điểm trừ lớn nhất là **toast chặn ngang thanh sub-tab** và **nút `Chơi đùa` không khóa khi hết sức** làm đứt mạch cảm xúc.
4. **Thế giới game có cảm giác sống động không?**  
   **Có!** Tông màu nước pastel, hoa anh đào, hồ sen, cối xay gió, bồn tắm, nhà gỗ mái ngói, gà trắng, xe tải chở nông sản, bóng nước & đường đất uốn lượn mang lại cảm giác storybook rất dễ thương — là điểm mạnh nhất của sản phẩm.
5. **Multiplayer có thực sự tạo ra trải nghiệm chơi cùng nhau không?**  
   **Mạnh về tương tác tình cảm, còn mỏng về hiện diện trong thế giới.** Thư tình, tâm trạng và nhật ký đồng bộ gần như tức thì (0.55–0.85s), badge đỏ & toast nhắc nhở rõ ràng. Nhưng trên sân vườn 2D, người yêu hiện chỉ là **một chấm tròn hồng nhỏ có chữ** thay vì một nhân vật đáng yêu có thể đi dạo/vẫy tay cùng mình.
6. **Những điểm nào gây khó chịu hoặc làm gián đoạn trải nghiệm?**  
   Toast đè thanh sub-tab; bấm nút không đủ xu hay `Chơi đùa` lúc 0% energy mới biết lỗi; tab `Chế biến` không ghi rõ cần xây nhà máy nào; thuật ngữ `RLS`/`VAPID`/`SW`/`UTC` kéo tụt cảm xúc lãng mạn.
7. **Tính năng nào có vẻ hoàn thành nhưng thực tế chưa mang lại giá trị tương xứng?**  
   Tab `Nhà → Bài trí` (chỉ là 6 ô emoji tĩnh, thua xa `Nhà 2D`) và `Nông trại → Cửa hàng` (danh sách phẳng 30 món bị trùng lặp với Shop modal 8 tab xịn hơn).
8. **Những vấn đề nào cần ưu tiên trước đợt update lớn?**  
   Đưa Toast ra vị trí an toàn; disable nút `Chơi đùa` ở 0% energy & nút thiếu xu; đồng bộ thông tin nhà máy/thời gian ở tab `Chế biến`; hợp nhất trải nghiệm Shop/Decor; dọn toàn bộ thuật ngữ kỹ thuật.
9. **Nếu đây là sản phẩm thương mại, có sẵn sàng giới thiệu cho người khác không?**  
   **Chưa ở thời điểm hiện tại — nhưng rất gần (khoảng 1 bản polish ngắn).** Phần hồn nghệ thuật, kiến trúc Realtime/DB và cảm giác ấm cúng đã đạt chuẩn indie đáng yêu; chỉ cần 1–2 tuần dọn UX/copy/affordability và thêm avatar nhân vật cho 2 người là hoàn toàn đủ tự tin giới thiệu cho các cặp đôi thật!

---

## 6. Performance & Stability

*Số liệu dưới đây **đều đo trực tiếp** bằng Playwright Chromium headless trên Production `https://couplegame-82c.pages.dev` (không suy đoán). Lưu ý: headless Chrome chạy timer `requestAnimationFrame` ở ~100 Hz; con số FPS chỉ phản ánh headroom mượt trên desktop, không đại diện FPS trên điện thoại tầm trung.*

| Chỉ số | Phương pháp đo | Giá trị thực tế |
| :--- | :--- | :--- |
| **Landing Load (unauth)** | `navigation` timing & wall-clock (`networkidle`) | Wall: `1,183 ms` • DCL: `352 ms` • Load: `606 ms` • `8` resources • `195 KB` transfer |
| **Login → Ready** | Wall-clock từ mở trang → đăng nhập → ẩn auth | P1: `3,578–3,902 ms` • P2: `3,576–3,848 ms` |
| **YardScene FPS (Idle)** | `requestAnimationFrame` 2.5s (1280×800) | `99.2 FPS` • avg `10.08 ms` • p95 `10.2 ms` • max `19.8 ms` • `0` jank frames (>33.4 ms) |
| **YardScene FPS (Drag-Pan)** | `requestAnimationFrame` 1.8s khi kéo camera | `100.0 FPS` • avg `10.00 ms` • p95 `10.2 ms` • max `10.3 ms` • `0` jank frames |
| **HouseScene FPS** | `requestAnimationFrame` 1.5s | `100.0 FPS` • avg `10.00 ms` • p95 `10.2 ms` • max `10.3 ms` • `0` jank frames |
| **JS Heap (Chromium)** | `performance.memory` | Landing: `3.64 MB` • Sau login: `47.94 MB` • Trong Yard: `48.54 MB` • Ngay sau reload: `93.96 MB` |
| **Realtime Sync Latency** | Wall-clock P1 gửi → P2 render (không reload) | Thư tình: `551 ms` (echo P1 `344 ms`) • Tâm trạng: `856 ms` |
| **Console / Page / Network Errors** | Event listeners trong phiên Part 2b (3 context) | `0` console error • `0` console warning • `0` page error • `0` HTTP ≥400 • `0` asset 404 • `0` Realtime error |
| **Expected/Repro HTTP 400** | Part 1 & Part 4 (cố tình test biên) | Part 1: invalid login `POST /auth/v1/token` (400). Part 4: `Chơi đùa` ở 0% energy `POST /rpc/perform_pet_action` (400 — **BUG-02**). |

---

## 7. Screenshots & Snapshots

Toàn bộ ảnh chụp được lưu tại `reports/screenshots/`:

### A. Baseline, Auth & Demo Mode
- [01_baseline_landing_desktop.png](screenshots/01_baseline_landing_desktop.png) — Trang đăng nhập desktop baseline (1280×800)
- [02_auth_signup_tab.png](screenshots/02_auth_signup_tab.png) — Giao diện chuyển sang tab Tạo tài khoản (không submit)
- [03_auth_invalid_login.png](screenshots/03_auth_invalid_login.png) — Phản hồi lỗi đăng nhập sai an toàn
- [04_landing_mobile_portrait.png](screenshots/04_landing_mobile_portrait.png) — Trang đăng nhập mobile dọc (390×844)
- [05_landing_mobile_landscape.png](screenshots/05_landing_mobile_landscape.png) — **BUG-05:** Nền gradient cắt ngang trên landscape
- [06_demo_mode_entry.png](screenshots/06_demo_mode_entry.png) — Vào thẳng Vườn 2D ở chế độ Demo cục bộ

### B. Authenticated Desktop, Dark Mode & Notifications
- [07_home_dashboard_desktop.png](screenshots/07_home_dashboard_desktop.png) — Trạng thái mặc định Vườn 2D sau đăng nhập (`test2` online, dot hồng)
- [08_home_dark_mode.png](screenshots/08_home_dark_mode.png) — **BUG-12:** Dark mode HUD tối nhưng canvas sân vườn sáng gắt
- [09_notifications_drawer.png](screenshots/09_notifications_drawer.png) — **BUG-10/11:** Drawer thông báo (ghép đôi cũ, copy VAPID/Realtime)
- [10_tab_home_dashboard.png](screenshots/10_tab_home_dashboard.png) — Tab `Tổng quan` (ngày bên nhau, XP, nhiệm vụ, thành tích)
- [11_tab_pets.png](screenshots/11_tab_pets.png) — Tab `Thú cưng` (`Mochi QA`, năng lượng 0%, copy UTC)
- [12_pets_after_care.png](screenshots/12_pets_after_care.png) — Thú cưng chạy tới bồn gỗ tắm trong Vườn 2D
- [13_farm_plots.png](screenshots/13_farm_plots.png) — **BUG-04:** Modal `Kho Nông Trại & Silo` (nút 1000 xu vẫn sáng hồng)
- [13_tab_farm_plots.png](screenshots/13_tab_farm_plots.png) — **BUG-01:** Toast đè sub-tab Nông trại
- [15_tab_farm_animals.png](screenshots/15_tab_farm_animals.png) — Tab `Chuồng trại` (`Gà Mơ` sẵn sàng thu trứng)
- [16_tab_farm_shop.png](screenshots/16_tab_farm_shop.png) — **BUG-13:** Danh sách phẳng `Nông trại → Cửa hàng`
- [17_tab_farm_orders.png](screenshots/17_tab_farm_orders.png) — Tab `Đơn hàng` (CTA disabled `Chưa đủ nguyên liệu` đã gọn đẹp)
- [18_tab_farm_factories.png](screenshots/18_tab_farm_factories.png) — **BUG-03:** Tab `Chế biến` thiếu tên nhà máy/trạng thái mở/thời gian
- [19_tab_house_decorate.png](screenshots/19_tab_house_decorate.png) — **BUG-10/13:** Tab `Nhà → Bài trí` (emoji chung chung, `Quầy Bếp Bánh Nhỏ` lệch icon)
- [20_tab_couple_mood_letters.png](screenshots/20_tab_couple_mood_letters.png) — Tab `Đôi ta` (tâm trạng & thư tình)
- [21_mp_p2_realtime_couple.png](screenshots/21_mp_p2_realtime_couple.png) — **PASS MP / BUG-01:** P2 nhận thư & mood Realtime, toast đè sub-tab
- [22_tab_couple_diary.png](screenshots/22_tab_couple_diary.png) — **PASS MP / BUG-01:** Nhật ký tạo & đồng bộ P2, toast đè sub-tab
- [23_tab_couple_qa.png](screenshots/23_tab_couple_qa.png) — **BUG-11:** Hỏi đáp đôi lộ thuật ngữ `RLS`
- [24_tab_couple_minigame.png](screenshots/24_tab_couple_minigame.png) — **BUG-11:** Mini-game lật thẻ lộ `Xác minh máy chủ`

### C. Vườn 2D, Nhà 2D, Modals & Edge Cases
- [26_yard_2d_panned.png](screenshots/26_yard_2d_panned.png) — Kéo pan camera trong Vườn 2D
- [27_yard_2d_zoomout_full.png](screenshots/27_yard_2d_zoomout_full.png) — Toàn cảnh 2560×1760 (4 nhà máy thẳng hàng, hồ sen, nhà gỗ, barn)
- [29_modal_orders.png](screenshots/29_modal_orders.png) — Modal Bảng Đơn Hàng Xe Tải
- [30_modal_shop_factories.png](screenshots/30_modal_shop_factories.png) — **BUG-04:** Shop 8 tab → Nhà máy (1000–2000 xu vẫn hồng rực)
- [31_modal_factory_queue.png](screenshots/31_modal_factory_queue.png) — Queue Máy Xay Cám (thời gian định dạng sạch `20 phút`, `1 giờ 30 phút`)
- [32_yard_edit_build_mode.png](screenshots/32_yard_edit_build_mode.png) — Chế độ Sắp xếp nông trại
- [33_house_2d_interior.png](screenshots/33_house_2d_interior.png) — **BUG-06/13:** Nhà 2D (toast cũ xếp chồng từ Vườn 2D + thảm cửa lệch)
- [34_house_2d_decorate_mode.png](screenshots/34_house_2d_decorate_mode.png) — Chế độ Bài trí trong Nhà 2D
- [35_edge_p2_offline.png](screenshots/35_edge_p2_offline.png) — Trạng thái `Offline` màu hổ phách rõ ràng, cache còn nguyên
- [36_settings_modal.png](screenshots/36_settings_modal.png) — **BUG-11:** Cài đặt `v0.7.3` (lộ `SW`, `VAPID`, `Capacitor-ready PWA`)
- [47_logout_result.png](screenshots/47_logout_result.png) — Đăng xuất sạch về màn hình Auth

### D. Gameplay Actions & Persistence Proof
- [48_yard_fishing_action.png](screenshots/48_yard_fishing_action.png) — Bé chạy ra bến câu cá (`Câu cá (3)`)
- [49_farm_harvested_carrot.png](screenshots/49_farm_harvested_carrot.png) — **BUG-01:** Thu hoạch `+3 nông sản!`, toast đè sub-tab
- [50_farm_plant_modal.png](screenshots/50_farm_plant_modal.png) — **BUG-09:** Modal gieo hạt chạm sát mép 800px, `Bí Ngô` bị cắt
- [51_farm_planted_result.png](screenshots/51_farm_planted_result.png) — Đã gieo Cà Rốt (`8 phút`)
- [52_farm_animal_collected.png](screenshots/52_farm_animal_collected.png) — Đã thu trứng `Gà Mơ` → chuyển sang `Đang đói — cần cho ăn`
- [53_tab_house_upgrade.png](screenshots/53_tab_house_upgrade.png) — **BUG-04:** 5 nút nâng cấp `1000 xu` sáng hồng khi chỉ có `290 xu`
- [54_tab_house_inventory.png](screenshots/54_tab_house_inventory.png) — Kho vật phẩm chung (6 món khớp DB)
- [55_pet_play_at_zero_energy.png](screenshots/55_pet_play_at_zero_energy.png) — **BUG-02/01:** Bấm `Chơi đùa` ở 0% energy → HTTP 400 + toast đè selector
- [56_dark_mode_pets.png](screenshots/56_dark_mode_pets.png) — Dark mode tab Thú cưng rất đẹp (nhưng toast đè selector)
- [57_shop_fish_book.png](screenshots/57_shop_fish_book.png) — **BUG-09:** Modal `Sổ cá` chạm mép 800px
- [58_shop_tools.png](screenshots/58_shop_tools.png) — Shop `Dụng cụ` rõ ràng (`4/20`, `3/20`)
- [59_yard_after_gameplay_reload.png](screenshots/59_yard_after_gameplay_reload.png) — Sau reload: `hearts 40`, `Kho 9/50`, `Tắm (4)`, `Câu cá (3)`, `7 phút 42 giây` còn nguyên

### E. Responsive Matrix
- [37_resp_1440x900_yard.png](screenshots/37_resp_1440x900_yard.png) — Desktop `1440×900` (thấy đủ 4 nhà máy)
- [38_resp_768x1024_yard.png](screenshots/38_resp_768x1024_yard.png) — Tablet `768×1024`
- [39_resp_390x844_yard.png](screenshots/39_resp_390x844_yard.png) — **BUG-08:** Mobile Android `390×844` (HUD đè chuồng gà & ô đất chín)
- [40_resp_360x740_yard.png](screenshots/40_resp_360x740_yard.png) — Small Android `360×740` (0 overflow, toolbar thu gọn tốt)
- [41_resp_844x390_yard.png](screenshots/41_resp_844x390_yard.png) — Mobile landscape `844×390`
- [42_mobile_home.png](screenshots/42_mobile_home.png) — Mobile `Tổng quan`
- [43_mobile_pets.png](screenshots/43_mobile_pets.png) — Mobile `Thú cưng`
- [44_mobile_farm.png](screenshots/44_mobile_farm.png) — Mobile `Nông trại`
- [45_mobile_couple.png](screenshots/45_mobile_couple.png) — **BUG-07:** Mobile `Đôi ta` cắt chữ `Yêu thươ...`, `Nhớ ngư...`
- [46_mobile_landscape_farm.png](screenshots/46_mobile_landscape_farm.png) — Mobile landscape `Nông trại`

---

## 8. Improvement Recommendations

### Must Fix (Bắt buộc trước đợt update lớn / phát hành rộng rãi)
1. **Dời vị trí Toast toàn cục (BUG-01 & BUG-06):** Chuyển toast trên các tab thường xuống ngay trên thanh bottom nav (hoặc góc phải dưới header không đè `main`), đồng thời tự clear/thay thế toast chế độ khi chuyển `YardScene <-> HouseScene`.
2. **Disable `Chơi đùa` khi thú cưng 0% năng lượng (BUG-02):** Khóa nút trên UI kèm micro-copy `"Bé mệt rồi, cho bé ngủ nhé"` để chặn request HTTP 400 vô ích.
3. **Đồng bộ phản hồi khả năng chi trả (BUG-04):** Áp dụng style muted/disabled + ghi chú `"Thiếu X xu"` cho mọi nút không đủ xu (`Kho`, `Cửa hàng`, `Nhà → Nâng cấp`, `Vật nuôi`).
4. **Bổ sung ngữ cảnh cho `Nông trại → Chế biến` (BUG-03):** Hiện tên nhà máy, badge `Chưa xây (1000 xu)` dẫn tới Shop, và thời gian chế biến (`20 phút`, `1 giờ 30 phút`).
5. **Dọn thuật ngữ kỹ thuật (BUG-11):** Thay `RLS`, `VAPID`, `SW`, `UTC`, `Capacitor-ready PWA`, `Xác minh máy chủ`, `khóa cứng 2 thành viên` bằng lời thoại ấm áp cho cặp đôi (ẩn thông tin debug kỹ thuật vào mục "Thông tin nâng cao").

### Should Improve (Nên cải thiện để nâng chất lượng sản phẩm)
1. **Sửa Responsive & Layout nhỏ (BUG-05, BUG-07, BUG-08, BUG-09, BUG-10):**
   - Kéo dài nền gradient trang đăng nhập theo `min-h-full` / `background-attachment: fixed`.
   - Grid tâm trạng 2 cột hoặc bỏ `truncate` trên 390px mobile để đọc trọn `"Yêu thương"`, `"Nhớ người yêu"`.
   - Thêm `max-h-[85vh]` + scroll nội bộ cho modal `Gieo hạt` và `Sổ cá`.
   - Đổi icon `Quầy Bếp Bánh Nhỏ` và nút `Chế độ tiết kiệm pin` cho rõ nghĩa; tự đánh dấu đã đọc/xóa thông báo `Có người muốn ghép đôi!` sau khi cặp đôi đã active.
2. **Hợp nhất UX `Cửa hàng` & `Nhà` (BUG-13):** Tái sử dụng component Shop 8 tab thay cho danh sách phẳng 30 món trong `Nông trại → Cửa hàng`; thêm badge `Đã có` / `Đã đặt` và ảnh sprite thật vào `Nhà → Bài trí`.
3. **Cải thiện phản hồi `Sắp xếp` / `Bài trí`:** Hiện lưới mảnh / viền nét đứt hoặc icon kéo/xoay khi bật edit mode.
4. **Kiểm tra bộ nhớ & thiết bị thật:** Soak-test đỉnh JS heap (`93.96 MB` sau reload) và playtest trên iOS Safari + Android Chrome vật lý.

### Future Development (Ý tưởng nâng chiều sâu gameplay & giữ chân người chơi)
1. **Avatar 2D thật cho cả hai người chơi trong sân & trong nhà:** Thay chấm tròn hồng `test2` bằng nhân vật chibi dễ thương (tùy biến tóc/áo/màu) đi dạo, tưới cây hoặc vẫy tay khi cả hai cùng online.
2. **Lớp phủ ánh sáng Dark Mode / Twilight:** Khi bật Dark mode, thêm ánh hoàng hôn/đêm dịu kèm đèn lồng, cửa sổ nhà tỏa sáng ấm — tăng mạnh cảm xúc thư giãn buổi tối cho các cặp đôi.
3. **Cân bằng kinh tế đầu game (Lv.1–Lv.4):** Mở khóa 1 nhà máy hoặc giảm nhẹ chi phí mở rộng ban đầu / tăng thưởng nhiệm vụ đầu để người chơi có cột mốc phấn khởi ngay ngày đầu.
4. **Hoạt động Co-op thực thụ trong Vườn 2D:** Minigame câu cá đôi, cùng trồng 1 cây kỷ niệm, hoặc chăm thú cưng chung có combo tăng tim khi cả hai online cùng lúc.

---

## 9. Final Verdict

| Tiêu chí | Điểm (/10) | Lý do ngắn gọn |
| :--- | :---: | :--- |
| **Gameplay** | **7.5 / 10** | Vòng lặp cốt lõi phong phú, có chiều sâu (farm, pet, fishing, factory, orders, couple hub); trừ điểm vì tab `Chế biến` thiếu thông tin, `Chơi đùa` lỗi 400 ở 0% energy và pacing xu đầu game hơi gắt. |
| **UI/UX** | **7.0 / 10** | Mỹ thuật màu nước xuất sắc, Dark mode form đẹp; trừ điểm rõ vì toast đè sub-tab 6/6 lần, nút không đủ tiền sáng rực, lộ jargon kỹ thuật và cắt chữ mobile. |
| **Stability** | **8.8 / 10** | 0 uncaught error, 0 asset 404, 100% persistence xác minh qua Postgres Production; chỉ ghi nhận 1 HTTP 400 do client không disable nút `Chơi đùa`. |
| **Multiplayer** | **8.2 / 10** | Realtime cực nhạy (0.55–0.85s), đồng bộ đồng thời & offline/reconnect rất tốt; trừ điểm vì nhân vật partner trên sân chỉ là chấm tròn hồng. |
| **Performance** | **8.5 / 10** | Tải rất nhẹ (`195 KB`), 99–100 FPS trên desktop headless, 0 jank; cần đo thêm trên thiết bị mobile thật và theo dõi đỉnh heap sau reload (`93.96 MB`). |
| **Overall Experience** | **7.8 / 10** | Một game đôi đầy tâm huyết với nền kỹ thuật và phần hồn mỹ thuật rất đáng khen, chỉ thiếu một đợt đánh bóng UX gọn gàng trước khi bùng nổ. |

### Trả lời trực tiếp 4 câu hỏi kết luận
1. **Production có ổn định không?** — **Có.** 0 lỗi crash, 0 mất dữ liệu, 38/38 bảng RLS bật đầy đủ, Realtime hoạt động mượt.
2. **Có lỗi nghiêm trọng (P0/P1) không?** — **Không phát hiện lỗi P0/P1** trong phạm vi đã kiểm thử (tuy nhiên vẫn còn giới hạn chưa test trên thiết bị iOS/Android vật lý và chưa test conflict đồng thời lên cùng 1 ô đất).
3. **Game đã đủ tốt để phát hành rộng rãi chưa?** — **Chưa hoàn toàn.** Đủ tốt cho nhóm chơi kín / beta, nhưng chưa nên đẩy quảng bá rộng cho tới khi sửa xong nhóm `Must Fix`.
4. **Những vấn đề nào bắt buộc xử lý trước tiên?** — (1) Dời toast khỏi vùng sub-tab & clear khi chuyển cảnh; (2) Disable nút `Chơi đùa` khi 0% năng lượng; (3) Làm rõ trạng thái thiếu xu cho các nút mua/nâng cấp; (4) Hiện tên nhà máy/trạng thái mở khóa/thời gian trên tab `Chế biến`; (5) Loại bỏ thuật ngữ kỹ thuật (`RLS`, `VAPID`, `SW`, `UTC`, `Capacitor-ready PWA`, `Xác minh máy chủ`).
