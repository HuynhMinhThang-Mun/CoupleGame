# NGHIÊN CỨU HAY DAY & THIẾT KẾ LẠI CHO COUPLEGAME

> Ngày nghiên cứu: `2026-12-23` (Cập nhật v0.6.0 — đối chiếu Edit Mode & Free Placement)
> Nguồn tham khảo chính thức:
> - [Supercell — Hay Day](https://supercell.com/en/games/hayday/)
> - [Google Play — Hay Day](https://play.google.com/store/apps/details?id=com.supercell.hayday)
> - [Supercell Support — Hay Day](https://support.supercell.com/hay-day/en/)
> - [Supercell Support — Edit Mode](https://support.supercell.com/hay-day/en/articles/edit-mode.html)
> - [Phaser 4 Docs](https://docs.phaser.io/)
> - [Supabase Docs](https://supabase.com/docs)

### Cập nhật kiểm chứng v0.6.0
- **Edit Mode & Essential Items**: Học hỏi nguyên tắc của Hay Day Edit Mode — các công trình thiết yếu (`chicken_coop`, `feed_mill`) không thể bị xóa/cất kho để tránh kẹt gameplay, còn đồ trang trí và công trình phụ có thể cất vào Kho xây dựng hoặc di chuyển/xoay tự do trên lưới 32px (`world_buildings`).
- **Kéo thả gieo / gặt / tưới / cho ăn**: Đã tách biệt input bằng thanh công cụ (`FarmToolMode`) và `dragDistanceThreshold` để không bao giờ xung đột với kéo camera (theo khuyến nghị Phaser 4 Input docs).
- **Bảo mật & đồng bộ**: Tất cả RPC mới (`buy_world_building`, `place_world_building`, `store_world_building`) dùng transaction-level `pg_advisory_xact_lock`, RLS `is_active_couple_member`, và `REVOKE ALL` từ `PUBLIC/anon/authenticated` trước khi `GRANT` allowlist.

Lưu ý bản quyền: Tài liệu này chỉ phân tích cơ chế gameplay ở mức khái quát để định hướng thiết kế nguyên bản cho **CoupleGame (Together Garden)**. Tuyệt đối **không** sao chép asset, nhân vật, bản đồ, giao diện, âm thanh hay mã nguồn độc quyền của Hay Day.

---

## 1. Phân tích 7 nhóm hệ thống của Hay Day

### A. Farming System (Trồng trọt)
- **Gieo trồng & nhân giống**: Người chơi chạm ô đất, kéo/chọn hạt giống; thu hoạch luôn trả về nhiều hơn số hạt đã gieo (thường x2 trong Hay Day), giúp vòng lặp không bao giờ bị tắc nghẽn vì hết hạt giống.
- **Không bị héo/chết**: Cây không héo dù người chơi nghỉ vài ngày — phù hợp triết lý game thư giãn (cozy) cho hai người bận rộn.
- **Tăng tốc & mở rộng**: Mở rộng số ô đất theo cấp độ. Tưới nước/bón phân giúp giảm thời gian chờ.
- **Áp dụng cho CoupleGame**:
  - Giữ **16 ô đất** trên lưới 4×4 có thể mở khóa dần.
  - Bổ sung bộ cây kinh điển **Lúa mì, Ngô, Cà rốt, Đậu nành, Dâu tây, Mía** (bên cạnh Củ cải, Cà chua, Hướng dương, Tulip, Bí ngô đã có trong DB).
  - Thêm hiệu ứng sinh trưởng rõ rệt: **mầm → đang lớn → chín rực rỡ**, đồng hồ đếm ngược UTC máy chủ, và **tưới nước + bón phân** rút ngắn thời gian trồng.
  - Cả hai người dùng chung 16 ô đất: Người A gieo hạt, Người B tưới nước hoặc thu hoạch khi chín.

### B. Animals & Pets (Vật nuôi & Thú cưng)
- **Phân tách rõ 2 nhóm**:
  - *Vật nuôi sản xuất* (gà, bò, cừu, lợn, vịt, dê): sinh sống trong chuồng/bãi cỏ, cần cho ăn để tạo nguyên liệu (trứng, sữa, len, nấm truffle/thịt...).
  - *Thú cưng* (mèo, chó, thỏ, cáo, gấu trúc): mang giá trị cảm xúc, chạy chơi trong sân, tương tác nhận XP & niềm vui.
- **Áp dụng cho CoupleGame**:
  - Thú cưng chung (Mochi, Bơ, Bông, ...) có **5 sprite sheet hoạt ảnh 8 frame**, AI FSM tự nhiên, **tắm bong bóng, câu cá, vuốt ve, ngủ, chơi bóng**, và `Interaction Wheel`.
  - Vật nuôi sản xuất (gà, bò, cừu, vịt, heo, dê) tự do đi dạo trong bãi cỏ có hàng rào, hiện nhãn `Đói`/`Đang tạo`/`Thu hoạch!` trực quan.

### C. Production System (Hệ thống chế biến)
- **Chuỗi giá trị gia tăng**: Nguyên liệu thô (lúa mì, ngô, sữa, trứng, mía, dâu) → đưa vào **máy chế biến** (Máy Xay Cám, Lò Bánh Mì, Xưởng Sữa, Xưởng Mứt & Đường) → thành phẩm bán giá cao hơn và dùng cho Đơn hàng NPC.
- **Hàng đợi sản xuất (Production Queue)**: Người chơi xếp nhiều món vào hàng đợi để máy chạy lần lượt theo thời gian thực ngay cả khi thoát game.
- **Áp dụng cho CoupleGame**:
  - Nâng cấp 4 nhà máy hiện có (`feed_mill`, `bakery`, `dairy`, `jam`) từ **localStorage 1 slot** lên **server-authoritative PostgreSQL + multi-slot queue (mặc định 2–4 slot)**, tính giờ `ready_at` bằng UTC máy chủ, đồng bộ Realtime cho cả hai tài khoản!

### D. Economy System (Kinh tế & Kho chứa)
- **Tiền tệ kép**: Xu (Coins) kiếm từ trồng trọt/đơn hàng/câu cá/nhiệm vụ; Trái Tim (Hearts — bản sắc CoupleGame thay cho Diamonds trả phí!).
- **Kho chung (Silo/Barn)**: Hay Day tách Silo (cây trồng) và Barn (sản phẩm/đồ nghề) để tạo áp lực quản lý dung lượng. Với CoupleGame 2 người thư giãn, **1 Kho Đồ Chung** có phân tab (`Hạt giống`, `Nông sản`, `Vật nuôi`, `Chế biến`, `Thú cưng`, `Trang trí`) vừa dễ hiểu vừa giữ trọn cảm giác cùng chia sẻ tài sản.
- **XP & Level chung**: Toàn bộ hoạt động nông trại, chế biến, đơn hàng, chăm thú cưng đều cộng XP chung cho cấp độ Couple Space.

### E. Order & Trading System (Đơn hàng & Giao hàng)
- **Bảng đơn hàng NPC + Xe tải giao hàng (Truck Orders)**: Là động lực kinh tế chính trong Hay Day — yêu cầu kết hợp nhiều món (VD: 3 Lúa mì + 2 Trứng + 1 Bánh mì), trả thưởng Xu + XP cao hơn bán lẻ trực tiếp, kèm **hoạt ảnh xe tải chạy đi giao hàng** khi hoàn thành.
- **Roadside Shop / Quầy nông sản**: Mua hạt giống, bán nông sản dư thừa lấy xu ngay lập tức.
- **Áp dụng cho CoupleGame**:
  - Thêm **Bảng Đơn Hàng & Xe Tải Giao Hàng** thực thụ ngay trong `YardScene`!
  - Khi bấm hoàn thành đơn, **chiếc xe tải chạy ngang lối đường nông trại** với khói bụi lấp lánh, âm thanh động cơ vui nhộn, trừ nguyên liệu atomic trên server và sinh đơn mới tự động.
  - Sửa nút `Quầy Nông Sản` (`market_stall`) trong thế giới 2D để mở trực tiếp giao diện **Mua hạt / Bán nông sản / Mua vật nuôi / Decor / Nhà máy / Sổ cá**.

### F. World & Decoration (Bố cục thế giới & Trang trí)
- **Thế giới 2D liền mạch có chiều sâu**: Phân khu rõ ràng (nhà chính, sân thú cưng, hồ sen câu cá, chuồng trại, khu công trình sản xuất, ruộng trồng trọt, lối đi giao hàng).
- **Trang trí cá nhân hóa**: Bố trí đồ nội thất trong nhà (kéo thả tự do) và đồ trang trí sân vườn (8 ô trang trí không chồng lấn + lưu server để cả hai cùng ngắm!).

### G. Cooperative Gameplay (Chơi hợp tác đôi)
- **Khác biệt cốt lõi so với Hay Day**: Hay Day dùng Neighborhood 30 người với farm tách biệt; **CoupleGame** đưa 2 người yêu nhau vào **CÙNG MỘT thế giới duy nhất**.
- Mọi thao tác đều có tác động ngay lập tức đến thế giới chung: người A trồng ngô → người B thấy cây lớn; người A nướng bánh → người B lấy bánh giao đơn hàng; người A đặt cổng hoa → người B thấy cổng hoa xuất hiện Realtime!

---

## 2. Bảng đối chiếu & Ưu tiên triển khai

| Hệ thống Hay Day | Cơ chế gốc | Phiên bản CoupleGame | Độ ưu tiên |
| :--- | :--- | :--- | :--- |
| **Farming Plots & Crops** | Ô đất trồng cây không héo, thu hoạch nhân đôi hạt, nhiều loại cây | 16 ô đất 4×4 trong `YardScene`, thêm Ngô/Đậu nành/Mía, sprite sinh trưởng theo giai đoạn, tưới nước/bón phân tăng tốc, UTC server | **P0 (Bắt buộc)** |
| **Animals & Barns** | Chuồng nuôi gà/bò/cừu/lợn, cho ăn → tạo sản phẩm | Chuồng gà & chuồng bò + bãi cỏ đi dạo tự do, cho ăn & thu hoạch trực tiếp trong `YardScene`, đồng bộ server | **P0 (Bắt buộc)** |
| **Production Machines & Queue** | Máy chế biến nguyên liệu thành thành phẩm, có hàng đợi slot | 4 nhà máy (`feed_mill`, `bakery`, `dairy`, `jam`) lưu trên **PostgreSQL + RPC atomic + queue đa slot + Realtime** | **P0 (Bắt buộc)** |
| **Order Board & Delivery Truck** | Bảng đơn hàng NPC + hoạt ảnh xe tải rời đi | **Bảng Đơn Hàng + Xe tải giao hàng có animation** ngay trong `YardScene`, gắn RPC `fulfill_order` + đơn mới | **P0 (Bắt buộc)** |
| **Shared Storage & Economy** | Silo/Barn, Coins, Diamonds, XP/Level | 1 Kho Đồ Chung phân loại tab, Coins + Hearts + XP/Level chung, Double-entry ledger `inventory_transactions` | **P0 (Bắt buộc)** |
| **Roadside Shop / Market Stall** | Quầy bán lẻ & mua bán tài nguyên | `market_stall` tương tác trong thế giới 2D → Mua hạt giống, bán nông sản, mua vật nuôi, xây nhà máy, mua decor | **P1 (Rất cao)** |
| **Shared Pets** | Thú cưng độc lập với vật nuôi, vuốt ve nhận XP | 5 sprite sheet hoạt ảnh 8 frame, AI FSM, Interaction Wheel, tắm bong bóng, câu cá hồ sen | **P1 (Rất cao)** |
| **Couple Cooperative Features** | Neighborhood/Derby 30 người | Không gian 2 người duy nhất: Nhiệm vụ ngày/tuần/đôi, Tâm trạng, Hộp thư, Nhật ký, Hỏi đáp đôi, Presence + Broadcast | **P1 (Rất cao)** |
| **Garden & House Decoration** | Tự do sắp xếp đồ trang trí và công trình | `HouseScene` kéo-thả tự do + 8 ô decor sân vườn lưu **PostgreSQL `decorations`** đồng bộ 2 người | **P1 (Cao)** |
| **Fishing Pond** | Khu câu cá riêng mở khóa cấp cao | Đã tích hợp sẵn ngay tại hồ sen trong `YardScene`, nâng cấp thêm **lưu server & thưởng xu/XP chuẩn RPC** | **P2 (Trung bình)** |
| **Steamboat / Train / Valley** | Hệ thống tàu thủy, thị trấn, thung lũng sự kiện | Không triển khai vội để giữ vòng gameplay cốt lõi thật sâu, mượt và dễ bảo trì | **Hoãn (P3)** |
