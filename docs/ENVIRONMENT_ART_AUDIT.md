# ENVIRONMENT ART AUDIT — TOGETHER GARDEN v0.8.x (BASELINE)

> Kiểm toán trực quan toàn diện cho `YardScene` (`2560 × 1760`) dựa trên ảnh chụp thực tế tại viewport `1280 × 720` (`dist/` build từ commit `84102b2`).
> *Ghi chú: Không có ảnh đính kèm trong yêu cầu của người dùng, do đó bộ ảnh Baseline dưới đây được chụp trực tiếp từ game đang chạy (toàn cảnh + 7 phân khu chi tiết, FPS đo được: `93–101 FPS` trên Chromium WebGL).*

## 1. Ảnh chụp Baseline (Trước cải tiến)
- `baseline_01_default.png` — Khung hình mặc định khi vào game.
- `baseline_02_overview.png` — Toàn cảnh khu vườn `2560 × 1760`.
- `baseline_03_home.png` — Khu nhà chính, hộp thư, bàn trà & bồn hoa.
- `baseline_04_pet_pond.png` — Khu sân chơi thú cưng & lối xuống hồ.
- `baseline_05_pond.png` — Hồ sen, bến câu cá, bảng đơn hàng.
- `baseline_06_gate_market.png` — Chợ, bảng đơn hàng, xe tải & cổng chính.
- `baseline_07_farm_barn.png` — Ruộng 4×4, trạm dụng cụ & kho Barn.
- `baseline_08_factories.png` — Khu nhà máy thủ công (Artisan Plaza).
- `baseline_09_pens.png` — Khu 4 chuồng trại vật nuôi.

## 2. Phân loại chất lượng tài nguyên PNG hiện tại

### A. Nhóm ĐẠT CHUẨN CAO (Giữ nguyên 100%, chỉ nâng cấp bóng đổ & bố cục)
| Tài sản | Đánh giá mỹ thuật | Hành động |
| :--- | :--- | :--- |
| `house_exterior.png` | Minh họa màu nước/bút chì thủ công xuất sắc, ngói có rêu, gỗ có vân, nắng ấm trên-trái, viền sepia mỏng | Giữ nguyên, thêm bóng đổ hướng + cụm hoa/bụi quanh chân móng |
| `factory_feed_mill.png`, `factory_bakery.png`, `factory_dairy.png`, `factory_jam.png` | Đồng nhất 100% nét vẽ, ánh sáng, chất liệu gỗ/đá/ngói | Giữ nguyên, nâng cấp nền sân đá + đạo cụ + bóng đổ |
| `prop_barn.png`, `prop_cow_barn.png`, `prop_coop.png`, `prop_barn_storage.png` | Chi tiết cao, phối cảnh 3/4 nhất quán | Giữ nguyên, thay hàng rào hộp phẳng quanh chuồng |
| `prop_market_stall.png`, `prop_order_board.png`, `prop_delivery_truck.png`, `prop_farm_tool_station.png`, `prop_well.png`, `prop_mailbox.png`, `prop_crate.png`, `prop_bath.png`, `deco_fountain.png`, `deco_arch_flower.png`, `deco_tent.png` | Đẹp, ấm áp, đúng Art Direction | Giữ nguyên, thêm bóng tiếp xúc + decal đất quanh chân đế |
| `tree_oak.png`, `tree_sakura.png`, `nature_rock.png`, `prop_fence.png` | Tán nhiều lớp, thân gỗ rõ, đá có rêu hoa | Giữ nguyên, bổ sung cây thông/cụm hoa mới để tránh lặp |
| `animal_chicken.png`, `animal_cow.png`, `animal_sheep.png`, `cat/dog/bunny/fox/panda_sheet.png` | Dễ thương, đồng bộ nét màu nước | Giữ nguyên |

### B. Nhóm LỖI KỸ THUẬT ALPHA (Cần làm sạch)
| Tài sản | Lỗi phát hiện | Hành động |
| :--- | :--- | :--- |
| `prop_fishing_dock.png` | Còn mảng nền trắng bị kẹt giữa các thanh gỗ/cọc dưới cầu (thấy rõ ở `baseline_05_pond.png`) | Flood-fill/clean alpha trong suốt vùng kín dưới gầm cầu |
| `nature_bush.png` | Dính 2 pixel lạc ở mép trên gây khoảng trắng thừa quá lớn | Trim lại sát bounding box thực |

### C. Nhóm CHẤT LƯỢNG THẤP / LỆCH PHONG CÁCH (Viền dày phẳng vector Canvas2D — CẦN NÂNG CẤP)
| Tài sản | Vấn đề | Hành động |
| :--- | :--- | :--- |
| `factory_windmill_sails.png` | Cánh quạt phẳng viền nâu dày đặt trên cối xay đá màu nước (`baseline_08_factories.png`) | Vẽ lại hand-painted gỗ & vải bạt |
| `prop_picnic.png` | Bàn tròn phẳng viền dày lạc tông bên cạnh Mochi/Bơ/House (`baseline_03_home.png`) | Vẽ lại hand-painted bàn trà gỗ + khăn ren + ấm trà |
| `deco_flower_bed.png` | Hộp chữ nhật nâu phẳng với vòng tròn màu (`baseline_03_home.png`) | Vẽ lại hand-painted bồn hoa gỗ + hoa nhiều lớp |
| `deco_fruit_tree.png` | Cây kẹo mút hình học phẳng (`baseline_02_overview.png`) | Vẽ lại hand-painted cây cam tán lá nhiều lớp |
| `prop_hay_bale.png` | Hình trụ vàng phẳng, bị che khuất trong chuồng cừu (`baseline_09_pens.png`) | Vẽ lại hand-painted bó rơm buộc dây + dụng cụ |
| `prop_care_station` (procedural) | Quầy nhỏ vẽ bằng `Graphics` phẳng trong cả 4 chuồng (`baseline_09_pens.png`) | Vẽ lại hand-painted trạm chăm sóc thú nuôi |
| `deco_bench_wood.png`, `deco_lantern_garden.png`, `deco_swing.png` | Hình khối phẳng viền dày | Vẽ lại hand-painted đồng bộ |
| `animal_pig.png` | Heo phẳng viền đen/nâu dày cạnh cừu/bò/gà vẽ tay (`baseline_09_pens.png`) | Vẽ lại hand-painted heo hồng ấm áp |
| `plot_dry.png`, `plot_wet.png`, `plot_locked.png` | Ô vuông nâu trơn giống thẻ nút UI (`baseline_07_farm_barn.png`) | Nâng cấp texture đất cày nhiều lớp luống, ẩm/khô tự nhiên |

### D. Nhóm TÀI NGUYÊN MỚI ĐỂ TĂNG CHIỀU SÂU & ĐA DẠNG
- `tree_pine.png` — Cây thông/tùng tầng lá tạo đường chân trời & cụm cây 3–5 vật thể phía Bắc/viền map.
- `nature_flower_cluster.png` — Cụm hoa dại + dương xỉ vẽ tay dùng tạo cluster trang trí tự nhiên.
- Ground decals & Contact Shadow textures (tạo sẵn 1 lần bằng Canvas2D offscreen painterly): cụm cỏ, rêu, lá rụng sồi/anh đào, sỏi, vệt đất giẫm, bóng tán cây, bóng công trình nhiều lớp.

## 3. Các vấn đề dựng cảnh (Environment & Technical Issues)

1. **Nền cỏ phẳng (`TerrainGenerator.ts`)**: Một gradient xanh gần như đồng nhất + các nét chữ V rời rạc. Thiếu mảng sáng-tối tự nhiên (sunlit yellow-green vs cool moss olive), thiếu thảm cỏ ba lá, lá rụng, vệt mòn quanh công trình và chiều sâu vùng biên.
2. **Đường đất cứng nhắc**: Vẽ bằng các đường `quadraticCurveTo` độ rộng cố định, tạo cảm giác "ống spaghetti", giao lộ cắt vuông cứng gần giếng, và hình oval lớn trống trải ở khu chợ/bảng đơn hàng.
3. **Chuồng trại dạng bảng chữ nhật (`drawPenHabitat`)**: Dùng `fillRoundedRect` + 2 nét viền + chấm tròn góc. Toàn bộ `fenceGfx` nằm cố định ở `depth = -60` nên thú cưng/vật nuôi không bao giờ đi phía sau hàng rào trước.
4. **Hồ sen hình oval cơ học**: Biên dạng elip hoàn hảo thiếu sỏi rêu bờ nước, vệt đất ẩm, gợn sóng nhiều lớp và độ chuyển sắc tự nhiên; dưới cầu gỗ còn mảng trắng do alpha PNG.
5. **Ruộng 4×4 & Sân đá nhà máy**: Hai hình chữ nhật bo góc quá phẳng, cứng cạnh, thiếu cỏ len mép, sỏi chuyển tiếp và đạo cụ nhỏ framing.
6. **Hệ thống bóng đổ chưa đúng**: Tất cả đối tượng dùng chung `ellipse` xám phẳng đặt gần chính giữa chân đế, chưa lệch nhẹ theo hướng nắng từ **trên bên trái xuống dưới bên phải**.
7. **Depth sorting trong `Container`**: Mỗi công trình/chuồng gom chung `shadow`, `sprite`, `careStation`, `label`, `badge` trong một `Container` cùng một `depth` — khi thú đi sát mép chuồng hoặc trạm dụng cụ có thể bị che khuất sai thứ tự.
8. **Ranh giới map & Cổng chính**: Viền trái/phải chỉ là hình oval xanh lặp lại; hai cánh cổng gỗ (`gateLeftLeaf`, `gateRightLeaf`) là 2 hình chữ nhật `Phaser.GameObjects.Rectangle` phẳng.
9. **Thiếu sức sống môi trường**: Mới chỉ có vài chấm sáng & 1 cánh hoa rơi ở 1 cây anh đào; thiếu bướm bay quanh bồn hoa/hồ, chim nhỏ lướt qua, lá sồi/anh đào rơi đa điểm, cỏ hoa đung đưa nhẹ và gợn sóng ánh nước.

## 4. Mục tiêu bảo toàn gameplay
- Giữ nguyên kích thước `2560 × 1760`, 16 ô đất 4×4 (`FARM_PLOT_COORDS`), vùng câu cá, collision/navGrid, `worldBuildings` placement grid, tuyến spline xe tải qua cổng chính, Pet AI, và toàn bộ database/RPC/Supabase schema.
