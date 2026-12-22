# GAME DESIGN DOCUMENT — TOGETHER GARDEN (2D Interactive Edition)

## 1. Tầm nhìn & Thể loại
**Together Garden** là trò chơi mô phỏng 2D tương tác thực sự dành riêng cho hai người yêu nhau, kết hợp:
- **Couple Simulation**: Không gian chung riêng tư (tối đa 2 tài khoản/couple), đếm ngày yêu, tâm trạng, hộp thư, nhật ký và hỏi đáp đôi.
- **Pet Simulation**: Nuôi dưỡng thú cưng có sprite sheet 8 frame riêng (Mèo **Mochi**, Chó Shiba **Bơ**, mở rộng tới Thỏ/Gấu trúc/Cáo/Hamster), 11 trạng thái animation, AI hành vi tự nhiên (FSM) và đồng bộ 2 người.
- **Cozy Farming (Hay Day-Inspired)**: 16 ô đất trồng trọt (11 loại cây gồm **Ngô, Đậu nành, Mía**), tưới nước, bón phân, thu hoạch chống gian lận giờ máy chủ UTC, chuồng vật nuôi (gà, bò, cừu) tự di chuyển, **4 nhà máy chế biến đa slot (2–5 ô)**, **Bảng Đơn Hàng NPC & Xe Tải Giao Hàng có hoạt ảnh**, **8 ô decor sân vườn** và **hồ sen câu cá**.
- **House Customization**: Scene nội thất ấm áp với phòng khách, phòng ngủ, bếp, đèn mặt trăng tương tác, và chế độ kéo-thả bài trí lưu bền vững trên máy chủ.

## 2. Công nghệ & Kiến trúc
- **Game Engine**: **Phaser 4.3.0** (`Phaser.AUTO` WebGL + automatic Canvas fallback).
- **Application Shell**: React 19 + TypeScript (strict) + Vite 6 + Tailwind CSS v4 + Zustand + IndexedDB PWA.
- **Backend & Realtime**: Supabase PostgreSQL (30 bảng, 30/30 RLS, 23+ RPC `SECURITY DEFINER`, UTC server time, `idempotency_keys`), Realtime **Broadcast** (chuyển động thú cưng throttled ~6 lần/giây) và **Presence** (trạng thái online/vị trí đối phương).
- **Phân tách trách nhiệm**:
  - **Phaser** quản lý rendering, camera, pathfinding A*, collision, animation, sprites, VFX, drag-and-drop nội thất và gameplay loop.
  - **React** quản lý Auth, Couple Linking, HUD nổi gọn, modal chọn hạt/thức ăn, Interaction Wheel, Cài đặt và các màn hình quản lý chi tiết.

## 3. Các Scene Chính
1. `BootScene`: Tắt context menu chuột phải, chuyển sang Preload.
2. `PreloadScene`: Tải 41 sprite PNG + 2 sprite sheet thú cưng (`cat_sheet`, `dog_sheet`, 160×160 bottom-aligned), phát tiến trình về React overlay, đăng ký animations.
3. `YardScene` (`1600×1120`): Sân vườn chính gồm ngôi nhà nhỏ, hộp thư, giếng nước, chuồng động vật + rào gỗ, 16 ô đất nông trại, rổ kho đồ, bàn trà ngoài trời, ao nước có gợn sóng & hoa sen, cây sồi, cây anh đào (rơi cánh hoa), bụi hoa, đá rêu, bát thức ăn, bát nước, nệm ngủ thú cưng, bóng đồ chơi, trụ cào móng, bồn tắm bong bóng.
4. `HouseScene` (`1040×760`): Nội thất gỗ ấm áp gồm phòng khách, phòng ngủ, bếp gạch caro pastel, đèn mặt trăng bật/tắt ánh sáng ấm, sofa, bàn trà, tủ quần áo, giường đôi, nệm thú cưng, bát ăn trong nhà, bóng đồ chơi, thảm cửa ra sân vườn. Hỗ trợ **Chế độ Bài trí** kéo thả tự do đồ nội thất & tự cập nhật lưới va chạm A*.

## 4. Điều khiển (Mobile & Desktop)
| Thao tác | Mobile | Desktop |
| :--- | :--- | :--- |
| Gọi thú cưng di chuyển | Chạm mặt đất | Click trái mặt đất |
| Mở menu tương tác | Chạm thú cưng / vật thể | Click trái thú cưng / vật thể |
| Lia camera | Kéo 1 ngón trên vùng trống | Kéo chuột trái trên vùng trống hoặc phím **WASD / mũi tên** |
| Phóng to / Thu nhỏ | Chụm/mở 2 ngón (Pinch) | Cuộn con lăn chuột hoặc nút +/- |
| Sắp xếp nội thất | Bật **Bài trí** → kéo thả | Bật **Bài trí** → kéo thả |

## 5. Hệ thống Animation Thú Cưng (11 trạng thái)
Sử dụng sprite sheet 4×2 (8 frame 160×160) kết hợp squash/stretch tween & bóng đổ động:
`idle`, `walk`, `run`, `sit`, `sleep`, `eat`, `play`, `happy`, `sad`, `petting`, `jump`.

## 6. Pathfinding & AI (Finite State Machine)
- `NavigationGrid` (A* 8 hướng, chống cắt góc, padding an toàn, BFS nearest-walkable fallback, line-of-sight smoothing).
- Va chạm riêng biệt với hình ảnh (hình chữ nhật cho tường/nhà/rào, hình elip cho ao nước/giếng/bồn tắm/bàn trà/cây).
- Autonomous AI `decideNextPetBehavior`: tự đi dạo, ngồi nghỉ, đi ngủ khi `energy < 22`, tìm bát ăn khi `hunger < 28`, buồn khi `happiness < 28`, thỉnh thoảng chơi bóng/uống nước/nhảy vui vẻ.
