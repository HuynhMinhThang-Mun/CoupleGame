# ASSET PIPELINE — TOGETHER GARDEN (PHASE 2)

Tài liệu quy chuẩn quản lý, kiểm duyệt và tối ưu tài nguyên 2D cho **Together Garden**.
Nguồn dữ liệu thực tế: kết quả chạy `node scripts/audit-assets.mjs` ngày `2026-12-29`.

---

## 1. Tổng quan kho tài nguyên hiện tại

- **Tổng số PNG:** `88` file (`public/game-assets/`), **0 file trùng lặp (SHA-256)**
- **Tổng dung lượng gốc:** `3.36 MB` (`3,520,144` bytes)
- **Kênh Alpha RGBA:** `88 / 88` file đạt chuẩn (`0` file thiếu alpha)
- **Độ đồng nhất mực vẽ:** `80,457` pixel mực nâu ấm (`#624030` / `#5a3b2c`) vs `11` pixel đen thuần (`0.01%`)
- **Sprite sheet thú cưng:** `5` sheet `640×320` (`4×2`, 8 frame `160×160` căn đáy): `cat`, `dog`, `bunny`, `fox`, `panda` (dùng chung qua `src/game/pets/petAssetRegistry.ts`; `shiba` tái sử dụng `dog_sheet.png` với tint `0xffdf9e`).
- **Tài nguyên procedural runtime (0 KB đĩa):**
  - `src/game/world/ShadowSystem.ts`: `tg_shadow_oval`, `tg_shadow_canopy`, `tg_shadow_building`, `tg_shadow_contact`, `tg_shadow_drop`, `tg_soft_glow`
  - `src/game/world/FarmTextures.ts`: `tg_plot_dry/wet/locked`, `tg_gate_leaf_l/r`, `tg_butterfly`, `tg_songbird`, `tg_leaf_oak`, `tg_fg_bough`, `tg_scarecrow`, `tg_cloud_dapple`, cộng thêm texture gió/hạt phấn Phase 2
  - `src/game/core/v07Textures.ts`: `drop_egg`, `drop_duck_egg`, `drop_milk`, `drop_goat_milk`, `drop_wool`, `drop_pork`, `prop_care_station`
  - `src/game/world/TerrainGenerator.ts`: bake 1 lần vào CanvasTexture (`tg_yard_terrain_v12`, `tg_house_interior_v3`)

---

## 2. Quy ước đặt tên (Naming Convention)

Pattern chuẩn: `<prefix>_<name>.png` (chữ thường, snake_case):

| Prefix | Ý nghĩa | Thư mục |
| :--- | :--- | :--- |
| `animal_` | Vật nuôi nông trại | `public/game-assets/sprites/` |
| `crop_` | Cây trồng & giai đoạn mọc | `public/game-assets/sprites/` |
| `deco_` | Vật trang trí vườn | `public/game-assets/sprites/` |
| `factory_` | Nhà máy & phụ kiện (cánh quạt) | `public/game-assets/sprites/` |
| `fish_` | Các loài cá | `public/game-assets/sprites/` |
| `furn_` | Nội thất trong nhà | `public/game-assets/sprites/` |
| `fx_` | Hiệu ứng hạt VFX | `public/game-assets/sprites/` |
| `nature_` | Bụi cây, đá, cụm hoa | `public/game-assets/sprites/` |
| `plot_` | Ô đất dự phòng (fallback) | `public/game-assets/sprites/` |
| `prop_` | Công trình & đạo cụ tương tác | `public/game-assets/sprites/` |
| `tree_` | Cây lớn ngoại cảnh | `public/game-assets/sprites/` |
| `<species>_sheet` | Sprite sheet nhân vật thú `4×2` | `public/game-assets/pets/` |

*Ngoại lệ lịch sử được giữ nguyên (tránh gãy tham chiếu): `house_exterior.png` (có thể giữ alias ở Phase sau nếu refactor).*

---

## 3. Cấu hình Anchor & Metadata chuẩn

- Toàn bộ sprite tĩnh và công trình trong `YardScene` tuân theo `WORLD_OBJECTS` (`src/game/core/worldConfig.ts`) với `origin(0.5, 0.92)` và bóng `shadow: { rx, ry, oy, alpha }`.
- Sprite sheet thú cưng dùng **Single Source of Truth** tại `src/game/pets/petAssetRegistry.ts` (`PET_SHEET_LAYOUT`, `PET_ANIM_CLIPS`, `PET_ASSET_REGISTRY`, `PET_COLOR_VARIANT_LIST`).
- **Tài nguyên lệch đồng bộ:** `public/game-assets/asset-stats.json` hiện chỉ liệt kê `72` sprite cũ (thiếu `16` sprite mới như `tree_pine`, `nature_flower_cluster`, `prop_order_board`, `prop_delivery_truck`, `prop_barn_storage`, `prop_farm_tool_station`, `animal_duck/goat/pig`, `crop_*` mới). Sử dụng `scripts/audit-assets.mjs` làm công cụ kiểm tra chính xác nhất.

---

## 4. Các phát hiện kỹ thuật từ Audit (Không xóa asset cũ trong Phase 2)

### A. Chạm mép ảnh (Border-touch `> 20` opaque px)
Nên thêm margin `4–6px` trong đợt vẽ lại atlas sau này:
- `deco_fountain.png` (75 px), `factory_feed_mill.png` (46 px), `prop_market_stall.png` (34 px), `deco_flower_bed.png` (29 px), `deco_arch_flower.png` (27 px), `factory_dairy.png` (27 px), `prop_cow_barn.png` (27 px), `factory_jam.png` (25 px), `prop_fishing_dock.png` (22 px), `deco_tent.png` (21 px).

### B. Dư thừa viền trong suốt (`emptyRatio > 45%`)
Không ảnh hưởng chất lượng hiển thị nhưng có thể trim khi đóng gói Texture Atlas:
- `fx_heart.png` (`73.6%`), `crop_carrot.png` (`59.7%`), `crop_growing.png` (`58.5%`), `prop_water_bowl.png` (`57.1%`), `crop_sprout.png` (`55.0%`), `fx_zzz.png` (`52.8%`), `crop_wheat.png` (`50.3%`), `fx_petal.png` (`50.0%`), `prop_ball.png` (`45.9%`), `prop_food_bowl.png` (`45.1%`).

### C. White-halo check
- `fx_bubble.png` (`0.176`), `fx_zzz.png` (`0.1329`): là hiệu ứng bong bóng/mây trắng cố ý nên hợp lệ.
- `prop_sponge.png` (`0.0243`), `prop_bobber.png` (`0.0161`): bọt/phản quang trắng nhẹ, có thể làm sạch nếu cần khi refactor texture.

---

## 5. Lộ trình tối ưu Texture Atlas & Asset Backlog (Không giả tạo asset)

Môi trường hiện tại không sử dụng họa sĩ ngoài để vẽ lại bộ spritesheet PNG gốc; Phase 2 tập trung hoàn thiện **lighting, shadow, terrain, wind, occlusion, depth, VFX, animation & procedural support** trên bộ asset hand-painted hiện có. Danh sách nâng cấp mỹ thuật cho đợt vẽ lại tiếp theo:
1. **Đóng gói 2 Texture Atlas (`sprites_yard.png/.json`, `sprites_interior.png/.json`)** bằng Free Texture Packer / TexturePacker sau khi trim viền trống → giảm HTTP requests từ ~83 xuống ~3 và tăng WebGL batching.
2. **Chuyển đổi WebP lossless/near-lossless** (kiểm tra hỗ trợ Safari iOS PWA & Workbox precache) — dự kiến giảm precache ảnh từ `3.36 MB` xuống `~1.6–2.0 MB`.
3. **Vẽ tay lại các asset ưu tiên thấp hơn (nếu có đội art):** `furn_sofa.png`, `furn_bed.png`, `furn_wardrobe.png`, `furn_table.png`, `furn_kitchen.png` (để ngang chất lượng màu nước của `house_exterior.png`), cùng `animal_pig.png` và các sprite cây tách sẵn `trunk` + `canopy` gốc.
4. **Hàng rào dọc (`prop_fence_v.png`) & cột góc** nếu muốn thay phần vẽ procedural timber của chuồng trại.

---

## 6. Lệnh kiểm tra tự động

```bash
node scripts/audit-assets.mjs
```

Script không sửa/xóa bất kỳ file asset nào; chỉ xuất báo cáo JSON kiểm tra: tổng file, trùng lặp SHA-256, alpha channel, margin trống, chạm viền, tỷ lệ mực nâu ấm và danh sách file lớn nhất.
