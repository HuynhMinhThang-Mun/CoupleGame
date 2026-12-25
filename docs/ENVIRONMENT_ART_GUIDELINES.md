# ENVIRONMENT ART GUIDELINES (ART BIBLE) — TOGETHER GARDEN v0.9

## 1. Phong cách cốt lõi
- **Thể loại**: Cozy 2D Farming Simulation — *Hand-painted Watercolor & Soft Colored-Pencil Storybook*.
- **Cấm tuyệt đối**: Pixel art, đổi góc nhìn isometric cứng, hình khối phẳng viền dày kiểu vector icon, photorealistic, hiệu ứng neon/gradient chói.
- **Tham chiếu nguyên tắc mỹ thuật**: Sự phân lớp chiều sâu của *Hay Day*, sắc ấm đồng quê của *FarmVille 2*, sức sống môi trường tự nhiên của *Stardew Valley* (không sao chép tài sản).

## 2. Bảng màu chuẩn (Cozy Sunlit Meadow)
| Vai trò | Mã màu | Ghi chú |
| :--- | :--- | :--- |
| Cỏ nắng ấm (Sunlit grass) | `#c2e28c` / `#b4d97b` | Tập trung quanh nhà chính, sân chơi thú, trung tâm |
| Cỏ trung tính (Base meadow) | `#92c46a` / `#88bc63` | Nền chính dịu mắt, giảm độ chói neon cũ |
| Cỏ râm / rìa rừng (Shade/Moss) | `#6f9e53` / `#5d8a47` | Quanh gốc cây, viền map, bờ hồ, phía sau công trình |
| Cỏ khô / đồng cỏ chuồng | `#b8cf7a` / `#c8be82` | Chuyển màu hữu cơ trong bãi vật nuôi |
| Đất đường sáng (Sunlit path) | `#efe0c2` | Trung tâm lối đi thường xuyên có người bước |
| Đất đường nền (Packed dirt) | `#d9be94` | Thân đường & sân chợ |
| Rìa đất ẩm (Path border/AO) | `#b59a70` / `rgba(92,78,48,0.28)` | Làm mềm biên giao giữa cỏ và đất |
| Đất ruộng khô / ẩm | `#c89a69` / `#7b5336` | Luống đất có vân, bóng khe rãnh |
| Nước hồ nông / sâu | `#8ad8dc` / `#3f95b3` / `#286d8a` | Có vệt phản quang trời ấm & bóng rìa bờ |
| Nét viền ink ấm | `#5a3b2c` (mảnh 1.5–2px) | Đồng bộ `house_exterior` & `factory_*` |
| Bóng đổ ấm (Warm shadow tint) | `#3b3324` (`alpha 0.14–0.28`) | Không dùng đen tuyền `#000000` |

## 3. Ánh sáng & Bóng đổ thống nhất
- **Hướng nắng chính**: Từ **trên bên trái (`NW → SE`)**, góc chiếu ấm buổi sáng muộn.
- **Hướng đổ bóng**: Mọi công trình, cây cối, cột hàng rào, vật nuôi & đạo cụ đều đổ bóng **lệch phải-dưới (`+dx, +dy`)**.
- **2 lớp bóng tiêu chuẩn**:
  1. **Ambient Occlusion (AO)** sát chân đế: đậm hơn, hẹp, bám sát vật thể.
  2. **Directional Soft Cast Shadow**: mềm mờ dần ra mép, lệch nhẹ `(+0.18w, +0.06h)`, sử dụng texture mềm tái sử dụng (`tg_shadow_soft`, `tg_shadow_rect`, `tg_shadow_canopy`) — không tạo filter GPU nặng mỗi frame.

## 4. Tỷ lệ, Góc nhìn & Viền
- Giữ nguyên góc nhìn **3/4 Cozy Top-Down** của `YardScene`.
- Tỷ lệ tham chiếu: Cửa chính nhà ≈ `1.4×` chiều cao thú cưng trưởng thành; cây sồi ≈ `1.6×` mái nhà; hàng rào ≈ `0.55×` thú cưng.
- Nét viền nâu sepia ấm `#5a3b2c`, độ dày tỉ lệ theo kích thước sprite — không viền đen gắt.

## 5. Phân lớp hiển thị 6 Layer (Z-Depth Stack)
1. **Layer 1 — Background Environment (`depth: -120..-101`)**: Đồi cỏ xa, dải bóng cây ngoài ranh giới Bắc/Tây/Đông (màu nhạt hơn, giảm tương phản).
2. **Layer 2 — Ground & Terrain (`depth: -100..-50`)**: Nền cỏ painterly đa biến thể, đường đất hữu cơ, hồ sen, sân đá nhà máy, nền đất/rơm chuồng trại, luống đất ruộng, **ground decals** (cụm cỏ, rêu, lá rụng, sỏi, dấu chân).
3. **Layer 3 — Shadow Plane (`depth: objY - 6` đến `-45`)**: Bóng đổ mềm có hướng cho nhà, cây, chuồng, hàng rào, vật nuôi, thú cưng & đạo cụ.
4. **Layer 4 — Midground & Dynamic Y-Sorted (`depth: footY`)**: Công trình, thân/tán cây, **hàng rào sau (`backY`) vs hàng rào trước (`frontY`)**, vật nuôi, thú cưng, xe tải, nông sản rơi, vật trang trí.
5. **Layer 5 — Foreground Framing & Ambient VFX (`depth: 1650..1950`)**: Nhánh cây/tán hoa sát góc camera (không chắn ô đất/nút HUD), bướm bay, chim nhỏ lướt qua, lá rơi theo gió, bụi phấn nắng, gợn sóng & cá bơi dưới hồ.
6. **Layer 6 — World Labels & React UI (`depth: objY + 35..2200` + DOM HUD)**: Nhãn tên công trình, badge sẵn sàng/đếm ngược, thanh công cụ & nút bấm.

## 6. Quy tắc Y-Sorting
- Mọi thực thể di động (thú cưng, vật nuôi, xe tải) sort theo **tọa độ chân chạm đất (`footY`)**.
- **Chuồng trại (`pen`)**: Tách riêng phần nền đất/rơm (`depth: -62`), hàng rào sau (`depth: penTopY`), nhà trú ẩn (`depth: penTopY + 18`), hàng rào trước & cổng (`depth: penBottomY`), trạm chăm sóc (`depth: careY`) để vật nuôi & thú cưng luôn hiển thị đúng trước/sau!
- **Công trình lớn**: Đặt `origin(0.5, 0.92)` ở đường chân móng tiếp đất; bóng đổ tách rời ở layer thấp hơn để không kéo bóng lên trên vật khác.

## 7. Nguyên tắc bố cục hữu cơ (Organic Composition)
- Trang trí theo **cụm 3–5 vật thể** (cây cao + cây trung bình/bụi hoa + đá rêu + cỏ dại/lá rụng), không rải đều dạng lưới.
- Giữ thoáng toàn bộ **16 ô đất**, **lối đi xe tải**, **bến câu cá**, **sân thú cưng**, và **khe giữa các chuồng**.
- Mỗi khu vực có dấu ấn riêng: Nhà chính (vườn hoa ấm áp), Hồ sen (lau sậy, đá rêu, hoa súng), Chuồng trại (rơm, dấu chân, máng gỗ), Nhà máy (thùng gỗ, bao tải, bồn hoa), Ruộng (đất tơi, giỏ, cây cam).

## 8. Ngân sách hiệu năng & Hoạt ảnh môi trường
- Toàn bộ nền đất & decal tĩnh được bake **1 lần duy nhất** vào CanvasTexture `tg_yard_terrain_v9` khi vào `YardScene`.
- Bóng mềm được cache **1 lần** thành CanvasTexture nhỏ dùng chung qua GPU batching.
- Hoạt ảnh môi trường (tối đa đồng thời: 4 bướm, 2 chim lướt thỉnh thoảng, sóng nước, 1–2 lá rơi nhẹ, đung đưa nhẹ tán cây/cỏ) tự động giảm khi bật `lowPerfMode` và dọn sạch khi shutdown.
