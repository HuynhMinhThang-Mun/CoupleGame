# GAME DESIGN DOCUMENT — TOGETHER GARDEN (v0.6.0 Hay Day-Inspired Edition)

## 1. Tầm nhìn & Thể loại
**Together Garden** là trò chơi mô phỏng 2D tương tác thực sự dành riêng cho hai người yêu nhau, kết hợp:
- **Couple Simulation**: Không gian chung riêng tư (tối đa 2 tài khoản/couple), đếm ngày yêu, tâm trạng, hộp thư, nhật ký và hỏi đáp đôi.
- **Pet Simulation**: Nuôi dưỡng thú cưng có 5 sprite sheet 8 frame riêng (Mèo **Mochi**, Chó Shiba **Bơ**, Thỏ **Bông**, Gấu trúc, Cáo), 13 trạng thái animation, AI hành vi tự nhiên (FSM), tắm bồn bong bóng, câu cá hồ sen và lưu bền vững `world_scene`/`world_x`/`world_y`/`facing`/`current_action`.
- **Cozy Farming (Hay Day-Inspired)**: 16 ô đất trồng trọt (11 loại cây), **kéo thả gieo hạt / thu hoạch / tưới nước** không xung đột camera, **4 chuồng vật nuôi riêng biệt** (`chicken_coop`, `cow_pasture`, `sheep_pasture`, `pig_pasture`), **kéo thả cho ăn**, **4 nhà máy chế biến đa slot (2–5 ô)**, **Bảng Đơn Hàng NPC & Xe Tải Giao Hàng có hoạt ảnh**, và **hệ thống xây dựng / di chuyển / xoay tự do** trên lưới 32px (`world_buildings`).
- **House Customization**: Scene nội thất ấm áp với **9 món nội thất có thể kéo thả, lật ngang, xoay 90°**, lưu bền vững trên máy chủ có xác nhận & rollback.

## 2. Công nghệ & Kiến trúc
- **Game Engine**: **Phaser 4.3.0** (`Phaser.AUTO` WebGL + automatic Canvas fallback).
- **Application Shell**: React 19 + TypeScript (strict) + Vite 6 + Tailwind CSS v4 + Zustand + IndexedDB PWA.
- **Backend & Realtime**: Supabase PostgreSQL (**37 bảng, 37/37 RLS, 11 migrations**, advisory locks, `idempotency_keys`, UTC server time), Realtime **Broadcast**, **Presence** và **Postgres Changes**.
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
