# PHASE 2 — BÁO CÁO KIỂM THỬ TRỰC QUAN (VISUAL QA)

Ngày thực hiện: `2026-12-29`
Môi trường chụp: Chromium Headless WebGL (`vite preview` bản `dist/`), `?worldTime=day&qa=1`, Desktop `1280×720` & Mobile Portrait `390×844`.
Công cụ chụp chuẩn hóa: `node scripts/phase2-visual-qa.mjs before|after`.

---

## 1. Bảng đối chiếu ảnh Trước / Sau (12 góc kiểm tra)

| # | Góc kiểm tra | Trước (BEFORE) | Sau (AFTER) | Đánh giá thực tế |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Toàn cảnh mặc định (`1280×720`) | `reports/phase2-visual-qa/before/01_default_yard.png` | `reports/phase2-visual-qa/after/01_default_yard.png` | **Cải thiện rõ**: sân đá mịn, bờ ruộng gỗ ấm, khói ống khói đúng vị trí `(584, 108)`, bóng NW→SE đồng nhất, hồ sen có chiều sâu. |
| 2 | Toàn cảnh nông trại (`1280,880, 0.5x`) | `reports/phase2-visual-qa/before/02_overview_yard.png` | `reports/phase2-visual-qa/after/02_overview_yard.png` | Bố cục thoáng, dải AO chân hàng rào Bắc/Nam rõ ràng, không phát sinh lỗi chồng lấp. |
| 3 | Nhà chính, sân & thú cưng | `reports/phase2-visual-qa/before/03_cottage_pets.png` | `reports/phase2-visual-qa/after/03_cottage_pets.png` | Bóng `CoupleAvatarEntity` & `PetEntity` mềm, có AO tiếp xúc chân đế. |
| 4 | Cụm cây NW (sồi, thông, cam) | — *(bản trước chưa có `?qa=1`)* | `reports/phase2-visual-qa/after/04_trees_cluster.png` | Tách thân/tán mượt không có vết cắt; thân đứng vững, tán lá lay theo sóng gió `WindSystem`. |
| 5 | Hồ sen & bến câu cá | `reports/phase2-visual-qa/before/05_pond_dock.png` | `reports/phase2-visual-qa/after/05_pond_dock.png` | Đã thay 2 ellipse/đoạn thẳng cũ bằng 3 gợn sóng, caustics cong, cá vẫy đuôi & cá quẫy. **Đã sửa lỗi cung bọt mép hồ trồi ra ngoài bờ** và xác nhận lại bằng ảnh thật. |
| 6 | Khu ruộng 4×4 & Kho Barn | — | `reports/phase2-visual-qa/after/06_farm_barn.png` | Thanh gỗ viền vườn thay chuỗi hạt đá tròn đều; Barn bám chắc mặt đất với bóng kép (`cast + contact`). |
| 7 | Khu nhà máy & sân đá | — | `reports/phase2-visual-qa/after/07_factories_plaza.png` | Sân đá `rows=8, cols=7` khít và dịu màu, 4 nhà máy nổi bật rõ rệt trên nền đá. |
| 8 | Khu 4 chuồng trại | — | `reports/phase2-visual-qa/after/08_animal_pens.png` | `careStation` tách depth riêng, hàng rào sau/trước đúng thứ tự, nhãn tên không bị che. |
| 9 | **Occlusion:** Nhân vật đi sau cây | — *(hệ thống cũ không tách thân/tán)* | `reports/phase2-visual-qa/after/09_occlusion_tree.png` | **PASS xuất sắc**: thân cây giữ đục tại foot depth, tán cây mờ mượt `alpha=0.56` giúp vẫn nhìn rõ nhân vật phía sau. |
| 10 | **Occlusion:** Nhân vật sau nhà | — | `reports/phase2-visual-qa/after/10_occlusion_house.png` | Nhân vật đứng sau tường/mái nhà bị che tự nhiên đúng quy tắc tường đặc 2D. |
| 11 | Nội thất (`HouseScene`) | `reports/phase2-visual-qa/before/11_house_interior.png` | `reports/phase2-visual-qa/after/11_house_interior.png` | **Hết cháy trắng** trên gạch bếp xanh & thảm tím; bóng nội thất mềm hướng NW→SE; hơi nước bếp dùng `tg_smoke_puff` thay emoji `☁️`. |
| 12 | Mobile Portrait (`390×844`) | `reports/phase2-visual-qa/before/12_mobile_390.png` | `reports/phase2-visual-qa/after/12_mobile_390.png` | Sạch, gọn, không tràn/cắt UI, giữ `100 FPS`, `0` lỗi console/asset. |

---

## 2. Kết quả lỗi trực quan phát hiện & đã xử lý trong quá trình QA
1. **Cung bọt mép hồ hình tròn (`arc`) vượt khỏi biên elip bờ hồ NW** *(phát hiện ở ảnh `after/05_pond_dock.png` lần 1)* → Đã thay bằng đường polyline theo đúng bán kính elip `YARD_POND.w * 0.42 × YARD_POND.h * 0.41`, build lại, chụp lại và xác minh bằng ảnh thật (`05_pond_dock.png`).
2. **Đốt sáng kép tia nắng cửa sổ `HouseScene`** *(phát hiện ở ảnh `before/11_house_interior.png`)* → Đã giảm lớp bake trong `TerrainGenerator` (`tg_house_interior_v4`) và hạ cường độ `windowTintOverlay` (`≤ 0.11`).
3. **Đá sân nhà máy quá to & viền ruộng giống hạt cườm** *(phát hiện ở ảnh `before/01_default_yard.png`)* → Đã tinh chỉnh `createCobblestoneTile()` & thay viền ruộng bằng thanh gỗ sồi cũ + đá nhấn góc.

---

## 3. Hạn chế chưa kiểm thử
- **Chưa chụp ảnh/kiểm thử trực tiếp trên 2 điện thoại vật lý Android/iOS** (đã kiểm thử qua Chromium viewport `390×844` + Playwright projects `mobile-android` & `mobile-ios`).
- **8 ảnh trong `reports/couple-world/`** thuộc thay đổi chưa commit sẵn có của người dùng được bảo toàn nguyên vẹn (`couple-world-immersive.spec.ts` tạm bỏ qua trong lần chạy E2E này để không ghi đè).
