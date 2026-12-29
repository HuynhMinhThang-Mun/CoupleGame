# PHASE 2 — BÁO CÁO KIỂM TOÁN HỆ THỐNG ĐỒ HỌA (VISUAL AUDIT)

Ngày thực hiện: `2026-12-29`
Nhánh: `main` (bảo toàn thay đổi chưa commit sẵn có trong `reports/couple-world/` và `reports.zip`)
Công nghệ: **Pure 2D — Phaser 4.3.0**, React 19, TypeScript, Vite 6.
Bằng chứng thực tế:
- Bộ ảnh **BEFORE** chụp từ build `dist/` nguyên bản tại `reports/phase2-visual-qa/before/` (`?worldTime=day`, `1280×720` desktop & `390×844` mobile).
- Kết quả quét asset tự động từ `scripts/audit-assets.mjs` (`88 PNG`, `3.36 MB`, `0` trùng lặp).
- Số liệu FPS baseline: Desktop `99 FPS` (`10.06 ms`), Overview `99 FPS` (`10.06 ms`), Mobile `100 FPS` (`10.00 ms`), `0` lỗi console/asset.

---

## 1. Phân tích 10 hệ thống đồ họa hiện tại

| # | Hệ thống | File chính | Trạng thái hiện tại |
| :--- | :--- | :--- | :--- |
| 1 | **Địa hình (Terrain)** | `src/game/world/TerrainGenerator.ts` (`2178` dòng) | Bake 1 lần `tg_yard_terrain_v11` (`2560×1760`) & `tg_house_interior_v3` (`1040×760`). Nền cỏ màu nước & hồ sen đẹp, nhưng sân đá nhà máy & viền ruộng 4×4 còn thô/lặp máy móc. |
| 2 | **Cây cối** | `YardScene.ts` (`spawnWorldObject`), `worldConfig.ts` | Sprite `tree_oak`, `tree_sakura`, `tree_pine`, `deco_fruit_tree` đẹp, nhưng render **nguyên 1 ảnh duy nhất** và lắc cả thân cây bằng `this.tweens.add({ angle })`. Không tách thân/tán để che khuất nhân vật. |
| 3 | **Công trình** | `YardScene.ts` (`createBuildingVisual`), `placementGrid.ts` | Tốt về art (`house_exterior`, `factory_*`, `prop_barn*`), nhưng gom `shadow`, `sprite`, `sails`, `careStation`, `label`, `badge` chung 1 `Container` cùng 1 `depth`. |
| 4 | **Sắp xếp Depth & Occlusion** | `YardScene.ts`, `HouseScene.ts`, `CoupleAvatarEntity.ts`, `PetEntity.ts` | Chưa có module depth tập trung (`DEPTH_LAYERS`). Depth bị gán cứng (`worldY - 68` cho pen, `worldY + 18` cho công trình khác); thiếu peek-through occlusion khi đi sau tán cây/cổng hoa. |
| 5 | **Hệ thống bóng đổ** | `src/game/world/ShadowSystem.ts` (`201` dòng) | Đã có 5 texture bóng mềm tái sử dụng (`tg_shadow_*`), nhưng `CoupleAvatarEntity` & `HouseScene` vẫn dùng `Ellipse` phẳng; `PetEntity` thiếu lớp `contact AO`; bóng chưa phản ứng dịu theo `WorldTimeCycle`. |
| 6 | **Quản lý sprite & Asset** | `PreloadScene.ts`, `petAssetRegistry.ts`, `public/game-assets/` | `88` PNG RGBA sạch, `0` duplicate, `80.457` pixel mực nâu ấm (`#624030` / `#5a3b2c`) vs `11` pixel đen. `asset-stats.json` đã lỗi thời (thiếu 16 sprite mới). |
| 7 | **Animation & Môi trường** | `YardScene.ts`, `FarmTextures.ts`, `PetEntity.ts`, `CoupleAvatarEntity.ts` | Gió chỉ là hàng chục tween góc `angle` ngẫu nhiên không đồng bộ pha; gợn nước hồ chỉ có 2 ellipse trắng mảnh + 2 vạch thẳng chớp tắt; chưa có gió tập trung/bụi phấn/cá nhảy. |
| 8 | **Camera** | `YardScene.ts`, `HouseScene.ts`, `GameEngine.ts` | `RESIZE` mode, `zoom 0.42–1.9`, pinch/wheel/WASD mượt. Thiếu culling theo `camera.worldView` cho animation môi trường & vật nuôi ngoài khung hình. |
| 9 | **Texture & Hiệu năng** | `TerrainGenerator.ts`, `FarmTextures.ts`, `v07Textures.ts` | FPS rất cao (`99–100 FPS`). Cần tránh tạo tween/circle mỗi frame (hiện khói ống khói/bụi chân tạo `circle` tạm) và thêm 3 mức hiệu năng `HIGH / MEDIUM / LOW`. |
| 10 | **Nội thất (House)** | `HouseScene.ts` (`1528` dòng) | Bố cục rõ ràng nhưng bị **cháy sáng trắng** trên gạch bếp xanh & thảm tím do tia nắng cửa sổ bị vẽ **2 lần** (bake trong `TerrainGenerator` + `ADD` polygon trong `HouseScene`). |

---

## 2. Phân loại vấn đề phát hiện (Có dẫn chứng mã nguồn & ảnh thật)

### A. Vấn đề kiến trúc đồ họa (HIGH)
1. **Gom bóng đổ, trạm chăm sóc & nhãn vào chung `Container` công trình (`YardScene.ts:1002-1165`)**
   - `container.setDepth(isPen ? item.worldY - 68 : item.worldY + 18)`:
     - Bóng đổ nhà máy có thể nằm đè lên thú cưng/nhân vật ở phía sau.
     - `careStation` ở góc dưới-trái chuồng nằm cùng depth `-68` nên luôn bị vẽ dưới vật nuôi đứng sau nó.
     - Nhãn tên công trình bị cây/nhân vật che khi đi ngang qua.
2. **Cây lớn không tách lớp thân/tán & không có peek-occlusion (`YardScene.ts:860-883`)**
   - Nhân vật đi sau `tree_oak`, `tree_sakura`, `tree_pine`, `deco_fruit_tree` hoặc `deco_arch_flower` bị che kín hoặc bật đột ngột từ sau ra trước tại 1 đường Y duy nhất.
3. **Thiếu `WindSystem` tập trung (`YardScene.ts:862-883, 3470-3510`)**
   - Mỗi cây, cụm hoa, ô đất đều tạo tween vô hạn độc lập — không tạo được sóng gió tự nhiên, khó kiểm soát khi giảm hiệu ứng và khó cull ngoài màn hình.

### B. Vấn đề nghệ thuật & địa hình (HIGH / MEDIUM)
4. **Sân đá khu nhà máy (`TerrainGenerator.ts:289-364, 1081-1166`) — thấy rõ ở `01_default_yard.png`**
   - Các viên đá cuội quá to và cách nhau xa như họa tiết chấm bi, làm giảm sự nổi bật của 4 nhà máy màu nước.
5. **Viền ruộng 4×4 (`TerrainGenerator.ts:1283-1395`) — thấy rõ ở `01_default_yard.png`**
   - Hàng đá xám tròn đều tăm tắp bao quanh khu ruộng nhìn giống chuỗi hạt cườm nhân tạo thay vì bờ vườn gỗ/đá rêu tự nhiên.
6. **Cháy sáng kép tia nắng cửa sổ `HouseScene` (`TerrainGenerator.ts:2106-2122` + `HouseScene.ts:635-657`) — thấy rõ ở `11_house_interior.png`**
   - Gạch bếp mint-kem bên trái và góc thảm tím bên phải bị tẩy trắng gắt do cộng dồn 2 lớp sunbeam.
7. **Mặt nước hồ sen quá đơn giản (`YardScene.ts:4800-4830`)**
   - Chỉ có 2 ellipse trắng đồng tâm và 2 đoạn thẳng vàng chớp tắt; thiếu bọt mép bờ nhẹ, caustics mềm và gợn sóng khi cá quẫy.
8. **Hàng rào chu vi thiếu bóng tiếp đất (`TerrainGenerator.ts` tại `y=122` và `y=1485`)**
   - Cột hàng rào bắc/nam nhìn hơi tách khỏi mặt cỏ.
9. **Bóng đổ chưa đồng nhất ở `CoupleAvatarEntity` & `HouseScene` (`CoupleAvatarEntity.ts:215-217`, `HouseScene.ts:248-259`)**
   - Vẫn dùng `Ellipse` phẳng màu nâu thay vì `tg_shadow_oval`, `tg_shadow_building` và `tg_shadow_contact`.

### C. Vấn đề animation & VFX (MEDIUM)
10. **Cây lắc cứng từ gốc (`YardScene.ts:862-871`)**: cả thân gỗ cũng nghiêng theo gió như bìa cứng gắn bản lề.
11. **Thiếu animation hành động cho `CoupleAvatarEntity`**: chưa có cử động tưới nước, thu hoạch, nhặt đồ, tương tác ngắn (`playActionAnim`).
12. **VFX còn dùng hình học thô**: khói ống khói dùng `add.circle`, bụi chân dùng `add.circle`, hơi nước bếp `HouseScene` dùng emoji hệ điều hành `☁️` (`HouseScene.ts:1485`).
13. **Tint flicker nhẹ ở `PetEntity.ts:415-457`**: `clearTint()` được gọi ngay trước `applyColorVariantTint()` khi đổi state.

### D. Vấn đề hiệu năng & asset (LOW / MEDIUM)
14. **Thiếu `camera.worldView` culling** cho cập nhật gió, bướm, bụi phấn và hoạt ảnh vật nuôi ngoài màn hình.
15. **Chế độ tiết kiệm pin (`lowPerfMode`) chỉ có 2 mức (ON/OFF)** thay vì `HIGH / MEDIUM / LOW` có trần particle rõ ràng.
16. **`public/game-assets/asset-stats.json` cũ** (thiếu 16 sprite); 10 sprite có `emptyRatio > 45%` và 10 sprite chạm sát biên (`borderOpaque > 20px`) cần lưu ý khi làm atlas ở Phase sau.

---

## 3. Kế hoạch xử lý theo Milestone (Giữ nguyên 100% Pure 2D & Gameplay)
- **Milestone 1 (Visual Foundation):** Hoàn thành `ART_BIBLE.md`, `ASSET_PIPELINE.md`, `DepthSystem.ts` (layer constants, tách thân/tán cây, peek occlusion, camera culling), unbundle `shadow`/`careStation`/`label` khỏi Container công trình, thêm hook QA chỉ đọc (`?qa=1`).
- **Milestone 2 (World Depth):** Nâng cấp `ShadowSystem.ts` (`createGroundedShadowPair`, `computeDiurnalShadowFactor`), làm lại sân đá nhà máy, bờ ruộng gỗ-rêu, AO chân hàng rào trong `TerrainGenerator.ts` (`tg_yard_terrain_v12`), xóa double sunbeam & mềm bóng nội thất `HouseScene` (`tg_house_interior_v4`).
- **Milestone 3 (Living Environment):** Tạo `WindSystem.ts` tập trung + 3 mức hiệu năng `HIGH/MEDIUM/LOW`, nâng cấp gợn nước/bọt mép/cá quẫy hồ sen, texture VFX mềm (`tg_smoke_puff`, `tg_dust_puff`, `tg_pollen_mote`, `tg_water_drop`), culling ngoài màn hình.
- **Milestone 4 (Character & Pet Polish):** Hoàn thiện bóng mềm & `playActionAnim` cho `CoupleAvatarEntity`, thêm AO contact shadow & dọn tint flicker cho `PetEntity`, thay hơi nước `☁️` trong `HouseScene` bằng `tg_smoke_puff`.
- **Milestone 5 (VFX & Final Polish):** Phản hồi trực quan khi trồng/tưới/thu hoạch/đặt công trình có trần particle tự dọn dẹp.
- **Milestone 6 (Performance & Regression):** Chụp ảnh AFTER đối chiếu cùng góc/zoom/viewport, đo FPS/frame-time/heap/texture/sprite count, chạy `typecheck`, `test:sql`, `test`, `build`, `test:e2e`, cập nhật đầy đủ tài liệu báo cáo.
