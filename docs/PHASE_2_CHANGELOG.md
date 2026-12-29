# PHASE 2 — NHẬT KÝ THAY ĐỔI KỸ THUẬT (CHANGELOG)

Ngày thực hiện: `2026-12-29`
Nhánh: `main` (chưa commit/push, giữ nguyên các thay đổi chưa commit tại `reports/couple-world/` và `reports.zip`)
Kiến trúc được giữ nguyên: **Pure 2D — Phaser 4.3.0**, React 19, TypeScript, Vite 6, Zustand, Supabase (0 thay đổi schema/DB).

---

## Milestone 1 — Visual Foundation (Audit, Art Bible, Depth & Occlusion)
- **Mới:** `src/game/world/DepthSystem.ts`
  - Chuẩn hóa hằng số `DEPTH_LAYERS` (6 tầng semantic từ `-120` đến `2450`), `depthForFootY()`, `depthForShadow()`.
  - Tách **không phá hủy** sprite cây lớn (`tree_oak`, `tree_sakura`, `tree_pine`, `deco_fruit_tree`) thành `trunk` (cắm chặt mặt đất, depth `footY`) và `canopy` (depth `footY + 28`, đường cắt cong mềm, lắc gió độc lập, mờ peek-through `alpha = 0.56` khi nhân vật/thú đi sau tán lá).
  - Thêm `computePeekOcclusionAlpha()` (áp dụng cho cả cổng hoa `deco_arch_flower`) và `isInCameraView()` (culling theo `camera.worldView`).
  - Dùng `import type Phaser` + struct hình chữ nhật thuần để chạy unit test sạch trong Node/jsdom.
- **Sửa:** `src/game/scenes/YardScene.ts`
  - **Tách (unbundle)** `shadow`, `contactShadow`, `careStation`, `label`, `badge` ra khỏi `PlacedBuildingVisual.container`:
    - Bóng đổ luôn nằm dưới nhân vật/thú cưng đứng phía sau công trình.
    - `careStation` tại mỗi chuồng trại sort đúng theo tọa độ chân `item.worldY + fp.h * 0.5 - 16`.
    - `label` & `badge` luôn hiển thị sạch ở layer `WORLD_LABEL_BASE` (`1580..1700`), không bị cây che.
  - Sửa thứ tự câu lệnh trong `positionBuildingVisual()` để giữ nguyên hợp đồng regression `tests/unit/fullAuditStabilization.test.ts`.
  - Thêm hook kiểm thử chỉ đọc `window.__tgDebug` (chỉ bật khi URL có `?qa=1`).
- **Tài liệu mới:** `docs/PHASE_2_VISUAL_AUDIT.md`, `docs/ART_BIBLE.md`, `docs/ASSET_PIPELINE.md`, script `scripts/audit-assets.mjs`.

## Milestone 2 — World Depth (ShadowSystem, Terrain & House Interior)
- **Sửa:** `src/game/world/ShadowSystem.ts`
  - Thêm hằng hướng nắng chuẩn `SUN_LIGHT_DIR` (`NW → SE`), `createGroundedShadowPair()` (bóng định hướng mềm + AO contact strip sát chân đế), `computeDiurnalShadowFactor()` điều tiết độ đậm bóng theo `WorldTimeCycle`.
- **Sửa:** `src/game/world/TerrainGenerator.ts` (`tg_yard_terrain_v12`, `tg_house_interior_v4`)
  - **Artisan Stone Courtyard:** thu nhỏ & khít đá cuội (`rows=8, cols=7`) trên nền vữa cát-rêu dịu, xóa hiệu ứng chấm bi đá nổi.
  - **Khu ruộng 4×4:** thay hàng sỏi xám tròn đều bằng **thanh gỗ sồi cũ viền vườn** + đá nhấn góc & bụi cỏ rêu tự nhiên.
  - **Hàng rào Bắc/Nam:** thêm dải bóng tiếp đất AO mềm dọc chân hàng rào (bỏ qua khe cổng chính).
  - **Nội thất nhà (`tg_house_interior_v4`):** giảm lớp sunbeam bake trùng để chấm dứt lỗi cháy trắng trên gạch bếp xanh & thảm tím.
- **Sửa:** `src/game/scenes/HouseScene.ts`
  - Thay `Ellipse` bóng phẳng trên nội thất bằng `tg_shadow_building` / `tg_shadow_oval` + `tg_shadow_contact` định hướng `NW → SE` (cập nhật đồng bộ khi xoay/kéo thả).
  - Hạ cường độ `windowTintOverlay` tối đa `0.11` để giữ màu gạch/thảm giàu sắc.

## Milestone 3 — Living Environment (WindSystem, Pond Water, Ambient VFX)
- **Mới:** `src/game/world/WindSystem.ts`
  - Bộ điều khiển gió môi trường tập trung (`dirX`, `dirY`, `strength`, `driftSpeedX`), sóng không gian mượt (`getSwayAngle`), nhịp thở tán lá (`getCanopyScalePulse`), 3 mức hiệu năng `HIGH / MEDIUM / LOW` với trần particle (`28 / 14 / 4`).
- **Sửa:** `src/game/world/FarmTextures.ts`
  - Thêm 4 texture watercolor mềm dùng chung: `tg_pollen_mote`, `tg_water_drop`, `tg_dust_puff`, `tg_smoke_puff`.
- **Sửa:** `src/game/scenes/YardScene.ts`
  - Thay hàng chục tween vô hạn độc lập trên cây/hoa/bụi/ô đất bằng `WindSystem` có **camera.worldView culling**.
  - Nâng cấp mặt nước hồ sen: 3 lớp gợn sóng mở rộng, caustics cong mềm, bọt mép hồ hình elip (đã sửa lỗi cung tròn trồi ra ngoài bờ sau khi kiểm tra ảnh `05_pond_dock.png`), đuôi cá vẫy dưới nước, và vòng sóng cá quẫy định kỳ.
  - Thêm hạt phấn nắng trôi theo gió, chỉnh tọa độ khói ống khói nhà chính về `(584, 108)` khớp đúng miệng ống khói.
  - Dọn dẹp đầy đủ toàn bộ mảng/trạng thái mới trong `onShutdown()`.
- **Sửa:** `src/game/core/types.ts`, `src/game/ui/GameWorldScreen.tsx`
  - Mở rộng `settings:perf` hỗ trợ `tier?: 'high' | 'medium' | 'low'` (tương thích ngược `lowPerfMode: boolean`); nút `Leaf` chuyển đổi mượt `HIGH → MEDIUM → LOW → HIGH`.

## Milestone 4 — Character, Pet & House Polish
- **Sửa:** `src/game/avatars/CoupleAvatarEntity.ts`
  - Thay `Ellipse` bóng phẳng bằng `tg_shadow_oval` + `tg_shadow_contact` từ `ShadowSystem`.
  - Thêm `playActionAnim('water' | 'harvest' | 'pickup' | 'interact')` mượt mà không trượt chân/lệch anchor.
  - Thay bụi chân `circle` bằng `tg_dust_puff` và tôn trọng `lowPerfMode`.
- **Sửa:** `src/game/pets/PetEntity.ts`
  - Bổ sung `tg_shadow_contact` AO strip bám sát chân thú cưng (co giãn theo cú nhảy/bước chạy).
  - Loại bỏ lệnh `clearTint()` thừa gây nhấp nháy tint trước `applyColorVariantTint()`.
- **Sửa:** `src/game/scenes/HouseScene.ts`
  - Thay emoji `☁️` hơi nước bếp bằng `tg_smoke_puff` mềm và thêm bụi sáng bay nhẹ trong luồng nắng cửa sổ (tôn trọng `lowPerfMode`).

## Milestone 5 — Interaction VFX & Final Polish
- Thêm `spawnPlantPuff()` (bụi đất mềm khi gieo hạt), nâng cấp `spawnWaterAt()` (vòng cung giọt `tg_water_drop` + gợn nước thấm đất), giới hạn số particle theo `perfTier`, gọi `myAvatar.playActionAnim(...)` khi trồng/tưới/thu hoạch.
- Sửa `scripts/audit-assets.mjs` để nhận diện thêm `petAssetRegistry.ts` (`0` unreferenced, `0` duplicate, `88/88` RGBA).

## Milestone 6 — Verification & Tooling
- **Mới:** `scripts/phase2-visual-qa.mjs`, `tests/unit/phase2VisualSystems.test.ts` (5 unit tests).
- **Tài liệu mới:** `docs/PHASE_2_VISUAL_QA.md`, `docs/PHASE_2_PERFORMANCE_REPORT.md`, cập nhật `PROJECT_STATUS.md`.
