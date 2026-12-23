# GAME DESIGN DOCUMENT — TOGETHER GARDEN (v0.7.0 Gameplay Refinement Edition)

## 1. Tầm nhìn & Thể loại
**Together Garden** là trò chơi mô phỏng 2D tương tác thực sự dành riêng cho hai người yêu nhau, kết hợp:
- **Couple Simulation**: Không gian chung riêng tư (tối đa 2 tài khoản/couple), đếm ngày yêu, tâm trạng, hộp thư, nhật ký và hỏi đáp đôi.
- **Pet Simulation**: Nuôi dưỡng thú cưng có 5 sprite sheet 8 frame riêng (Mèo **Mochi**, Chó Shiba **Bơ**, Thỏ **Bông**, Gấu trúc, Cáo), 13 trạng thái animation, AI hành vi tự nhiên (FSM), tắm bồn bong bóng, câu cá hồ sen và lưu bền vững `world_scene`/`world_x`/`world_y`/`facing`/`current_action`.
- **Cozy Farming (Hay Day-Inspired v0.7)**: 16 ô đất trồng trọt (11 loại cây, Live Mode **2–120 phút**), **Trạm Dụng Cụ Nông Trại** (kéo thả gieo hạt / liềm gặt / bình tưới), **4 chuồng vật nuôi riêng biệt** (Live Mode **15–55 phút**) có **Trạm Chăm Sóc** tại cổng từng chuồng, **sản phẩm rơi trực tiếp trên sàn chuồng** (trứng, sữa, len, thịt heo) thu hoạch bằng dụng cụ dùng nhiều lần, **Kho Nông Trại (Barn)** & **Silo** tách biệt có nâng cấp bằng Xu, **4 nhà máy chế biến đa slot (2–5 ô)**, **cần câu cá giới hạn lượt dùng chung** (60 Xu / 5 lượt), **đơn hàng NPC đa điều kiện theo cấp độ** (Early 2, Mid 2–4, Late 3–5), và **cảnh báo chăm sóc thú cưng chống spam** kèm focus camera.
- **House Customization**: Scene nội thất ấm áp với **9 món nội thất có thể kéo thả, lật ngang, xoay 90°**, lưu bền vững trên máy chủ có xác nhận & rollback.

## 2. Công nghệ & Kiến trúc
- **Game Engine**: **Phaser 4.3.0** (`Phaser.AUTO` WebGL + automatic Canvas fallback).
- **Application Shell**: React 19 + TypeScript (strict) + Vite 6 + Tailwind CSS v4 + Zustand + IndexedDB PWA.
- **Backend & Realtime**: Supabase PostgreSQL (**37 bảng, 37/37 RLS, 12 migrations**, advisory locks, `idempotency_keys`, UTC server time), Realtime **Broadcast**, **Presence** và **Postgres Changes**.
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
