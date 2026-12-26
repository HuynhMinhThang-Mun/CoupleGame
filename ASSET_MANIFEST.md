# ASSET MANIFEST — TOGETHER GARDEN

Tất cả tài nguyên đồ họa 2D đều có nền trong suốt RGBA (`PNG`), không dính nền trắng, được tối ưu kích thước và lưu tại `public/game-assets/`.

## 1. Sprite Sheets Thú Cưng (Có hoạt ảnh)
| Tài sản | Đường dẫn | Kích thước | Số frame | Nguồn | Giấy phép | Scene |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `cat_sheet` (Mèo cam kem) | `public/game-assets/pets/cat_sheet.png` | 640×320 (8 frame 160×160) | 8 (4×2 bottom-aligned) | Antigravity AI (`image-generator`) + xử lý alpha flood-fill | Tự tạo cho dự án (Commercial-safe) | YardScene, HouseScene |
| `dog_sheet` (Chó Shiba kem) | `public/game-assets/pets/dog_sheet.png` | 640×320 (8 frame 160×160) | 8 (4×2 bottom-aligned) | Antigravity AI (`image-generator`) + xử lý alpha flood-fill | Tự tạo cho dự án (Commercial-safe) | YardScene, HouseScene |

## 2. Công trình, Thiên nhiên & Vật nuôi (AI Hand-Painted → Cutout RGBA)
| Tài sản | Đường dẫn | Kích thước | Dung lượng | Nguồn | Scene |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `house_exterior` | `public/game-assets/sprites/house_exterior.png` | 380×363 | 252.0 KB | Antigravity AI (`image-generator`) | YardScene |
| `tree_oak` | `public/game-assets/sprites/tree_oak.png` | 203×230 | 70.4 KB | Antigravity AI (`image-generator`) | YardScene |
| `tree_sakura` | `public/game-assets/sprites/tree_sakura.png` | 212×230 | 72.0 KB | Antigravity AI (`image-generator`) | YardScene |
| `nature_bush` | `public/game-assets/sprites/nature_bush.png` | 93×120 | 14.6 KB | Antigravity AI (`image-generator`) | YardScene |
| `nature_rock` | `public/game-assets/sprites/nature_rock.png` | 120×79 | 18.0 KB | Antigravity AI (`image-generator`) | YardScene |
| `prop_barn` | `public/game-assets/sprites/prop_barn.png` | 260×247 | 118.0 KB | Antigravity AI (`image-generator`) | YardScene |
| `prop_well` | `public/game-assets/sprites/prop_well.png` | 120×165 | 36.9 KB | Antigravity AI (`image-generator`) | YardScene |
| `prop_mailbox` | `public/game-assets/sprites/prop_mailbox.png` | 64×110 | 9.9 KB | Antigravity AI (`image-generator`) | YardScene |
| `prop_fence` | `public/game-assets/sprites/prop_fence.png` | 145×55 | 14.3 KB | Antigravity AI (`image-generator`) | YardScene |
| `animal_chicken` | `public/game-assets/sprites/animal_chicken.png` | 64×78 | 8.7 KB | Antigravity AI (`image-generator`) | YardScene |
| `animal_cow` | `public/game-assets/sprites/animal_cow.png` | 118×98 | 19.1 KB | Antigravity AI (`image-generator`) | YardScene |
| `animal_sheep` | `public/game-assets/sprites/animal_sheep.png` | 96×85 | 13.9 KB | Antigravity AI (`image-generator`) | YardScene |
| `prop_bath` | `public/game-assets/sprites/prop_bath.png` | 118×117 | 28.3 KB | Antigravity AI (`image-generator`) | YardScene |
| `crop_strawberry` | `public/game-assets/sprites/crop_strawberry.png` | 82×69 | 11.8 KB | Antigravity AI (`image-generator`) | YardScene |
| `prop_crate` | `public/game-assets/sprites/prop_crate.png` | 108×102 | 22.4 KB | Antigravity AI (`image-generator`) | YardScene |

## 3. Đạo cụ, Nội thất, Cây trồng & Hạt VFX (Hand-Shaded Pipeline)
*Ghi chú: Hai đợt `image-generator` cuối (`pet_and_yard_props` và `interior_furniture`) gặp lỗi giới hạn hạn ngạch `HTTP 429 RESOURCE_EXHAUSTED`, nên được tạo bằng script tự vẽ Canvas 2D có shading nhiều lớp (`scripts/generate-crafted-props.mjs`), đồng bộ bảng màu viền nâu ấm `#624030` với toàn bộ tài sản AI.*

| Nhóm | Tài sản | Kích thước | Giấy phép | Scene |
| :--- | :--- | :--- | :--- | :--- |
| Pet Props | `prop_food_bowl`, `prop_water_bowl`, `prop_pet_bed`, `prop_ball`, `prop_scratch_post`, `prop_picnic`, `prop_door_mat` | 68×68 – 164×128 | Tự tạo (MIT/Owner) | YardScene, HouseScene |
| Nội thất | `furn_sofa`, `furn_bed`, `furn_table`, `furn_wardrobe`, `furn_lamp`, `furn_kitchen` | 76×136 – 176×112 | Tự tạo (MIT/Owner) | HouseScene |
| Nông trại | `plot_dry`, `plot_wet`, `plot_locked`, `crop_sprout`, `crop_growing`, `crop_carrot`, `crop_wheat`, `crop_sunflower` | 52×52 – 88×68 | Tự tạo (MIT/Owner) | YardScene |
| VFX Particles | `fx_heart`, `fx_sparkle`, `fx_bubble`, `fx_zzz`, `fx_petal` | 20×16 – 36×28 | Tự tạo (MIT/Owner) | YardScene, HouseScene |

## 4. Địa hình nền & Âm thanh
- **Terrain (`tg_yard_terrain`, `tg_house_interior`)**: Sinh động tại runtime bằng Phaser CanvasTexture (`src/game/world/TerrainGenerator.ts`) — không có gap pixel khi camera di chuyển.
- **Audio (`SoundEngine`)**: Tổng hợp âm thanh cozy nhẹ bằng **Web Audio API** (`src/game/audio/SoundEngine.ts`), 0 tải file mp3 ngoài, mở khóa ngay khi chạm màn hình đầu tiên.

## 6. Tài sản v0.4.0 — Hay Day Farm Core (Hand-Shaded Pipeline)
*Sinh bằng script `scripts/generate-v4-farm-assets.mjs`, đồng bộ nét viền nâu ấm `#624030` và bảng màu pastel với toàn bộ tài sản AI.*

| Tài sản | Đường dẫn | Kích thước | Vai trò | Scene |
| :--- | :--- | :--- | :--- | :--- |
| `prop_order_board` | `public/game-assets/sprites/prop_order_board.png` | 124×132 | Bảng đơn hàng NPC có mái che & ghim phiếu | YardScene |
| `prop_delivery_truck` | `public/game-assets/sprites/prop_delivery_truck.png` | 180×116 | Xe tải giao hàng (animation chạy rời vườn khi giao đơn) | YardScene |
| `crop_corn` | `public/game-assets/sprites/crop_corn.png` | 76×84 | Cây ngô vàng chín | YardScene |
| `crop_soybean` | `public/game-assets/sprites/crop_soybean.png` | 76×70 | Cây đậu nành trĩu quả | YardScene |
| `crop_sugarcane` | `public/game-assets/sprites/crop_sugarcane.png` | 76×86 | Khóm mía ngọt | YardScene |
| `crop_radish` | `public/game-assets/sprites/crop_radish.png` | 72×70 | Củ cải trắng | YardScene |
| `crop_tomato` | `public/game-assets/sprites/crop_tomato.png` | 74×72 | Cà chua chín đỏ | YardScene |
| `crop_tulip` | `public/game-assets/sprites/crop_tulip.png` | 72×74 | Hoa tulip hồng | YardScene |
| `crop_pumpkin` | `public/game-assets/sprites/crop_pumpkin.png` | 76×68 | Bí ngô mùa thu | YardScene |

## 7. Tài sản v0.5.0 — Milestone 3 Animal Pasture Expansion
*Sinh bằng script `scripts/generate-v5-milestone-assets.mjs`, đồng bộ nét viền nâu ấm `#624030`.*

| Tài sản | Đường dẫn | Kích thước | Vai trò | Scene |
| :--- | :--- | :--- | :--- | :--- |
| `animal_duck` | `public/game-assets/sprites/animal_duck.png` | 74×74 | Vịt trắng trong chuồng (tạo Trứng Vịt) | YardScene |
| `animal_pig` | `public/game-assets/sprites/animal_pig.png` | 92×80 | Heo hồng (tạo Nấm Truffle) | YardScene |
| `animal_goat` | `public/game-assets/sprites/animal_goat.png` | 94×88 | Dê mini có chuông vàng (tạo Sữa Dê) | YardScene |
## 8. Tài sản v0.8.0 — Redesigned Hand-Painted Props & Unified Pet Registry
*Cắt nền trong suốt RGBA từ Antigravity AI (`image-generator`) bằng flood-fill + anti-halo feathering, đồng bộ bảng màu viền nâu ấm `#624030` với `house_exterior`, `factory_*` và `deco_arch_flower`.*

| Tài sản | Đường dẫn | Kích thước | Dung lượng | Vai trò | Scene |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `prop_delivery_truck` | `public/game-assets/sprites/prop_delivery_truck.png` | 240×134 | 65.6 KB | Xe tải giao hàng cổ điển xanh mint + tim hồng (spline route qua cổng chính) | YardScene |
| `prop_order_board` | `public/game-assets/sprites/prop_order_board.png` | 137×176 | 43.3 KB | Bảng đơn hàng gỗ có mái sọc hồng kem & dây leo hoa | YardScene |
| `prop_barn_storage` | `public/game-assets/sprites/prop_barn_storage.png` | 230×214 | 99.8 KB | Kho Nông Trại (Barn) gỗ đỏ đất nung & cửa X | YardScene |
| `prop_farm_tool_station` | `public/game-assets/sprites/prop_farm_tool_station.png` | 125×168 | 45.2 KB | Trạm Dụng Cụ Nông Trại mái xanh sage (hạt giống, bình tưới, liềm) | YardScene |

*5 sprite sheet thú cưng dùng chung giữa Phaser 4 và React qua `src/game/pets/petAssetRegistry.ts`:*
- `cat_sheet.png`, `dog_sheet.png` (dùng cho `dog` & `shiba` kèm tone vàng thống nhất), `bunny_sheet.png`, `panda_sheet.png`, `fox_sheet.png` (mỗi file 640×320, 8 frame 160×160 bottom-aligned).

- `scripts/process-game-assets.mjs` — Cắt nền trắng flood-fill + anti-halo feathering + canh đáy bàn chân sprite sheet.
- `scripts/generate-crafted-props.mjs` — Sinh đạo cụ, nội thất, cây trồng & VFX RGBA PNG.

## 9. Tài sản v0.9.0 — Environment Art Overhaul (Hand-Painted Watercolor & Depth)
*Tạo bằng Antigravity AI (`image-generator`), cắt nền trong suốt RGBA bằng flood-fill + khử lỗ nền kín nội bộ (`edge_and_bright_holes`) + anti-halo feathering, đồng bộ tuyệt đối bảng màu nắng ấm trên-trái (`NW → SE`) và nét viền nâu sepia `#5a3b2c`.*

| Tài sản | Đường dẫn | Kích thước | Dung lượng | Vai trò | Scene |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `deco_fruit_tree` | `public/game-assets/sprites/deco_fruit_tree.png` | 198×220 | 77.0 KB | Cây cam ngọt tán nhiều lớp & hoa trắng (thay cây kẹo mút phẳng) | YardScene |
| `prop_picnic` | `public/game-assets/sprites/prop_picnic.png` | 168×111 | 31.7 KB | Bàn trà gỗ tròn, khăn ren, ấm trà hồng & 2 ghế đẩu | YardScene |
| `deco_flower_bed` | `public/game-assets/sprites/deco_flower_bed.png` | 148×119 | 36.0 KB | Bồn hoa gỗ rustic trồng hoa pastel & dây thường xuân | YardScene |
| `prop_hay_bale` | `public/game-assets/sprites/prop_hay_bale.png` | 148×105 | 31.4 KB | Cụm bó rơm tròn & chữ nhật buộc dây gai + cọng rơm rơi | YardScene |
| `factory_windmill_sails` | `public/game-assets/sprites/factory_windmill_sails.png` | 168×168 | 47.4 KB | Cánh quạt cối xay khung gỗ đan & vải bạt kem (cắt lỗ trong suốt, tâm xoay chuẩn) | YardScene |
| `deco_lantern_garden` | `public/game-assets/sprites/deco_lantern_garden.png` | 54×158 | 11.2 KB | Đèn lồng sân vườn cổ điển sắt rèn + dây leo & ánh vàng ấm | YardScene |
| `deco_bench_wood` | `public/game-assets/sprites/deco_bench_wood.png` | 138×131 | 31.5 KB | Ghế gỗ công viên tay sắt uốn & gối hồng pastel | YardScene |
| `nature_flower_cluster` | `public/game-assets/sprites/nature_flower_cluster.png` | 132×105 | 31.1 KB | Cụm hoa dại + dương xỉ + cỏ ba lá (mới, dùng tạo botanical cluster) | YardScene |
| `tree_pine` | `public/game-assets/sprites/tree_pine.png` | 162×248 | 57.3 KB | Cây thông xanh tầng lá rậm (mới, tạo chiều sâu rìa Bắc/Tây) | YardScene |

*Làm sạch lỗi alpha trên tài sản hiện có:*
- `prop_fishing_dock.png` (`210×143`, `46.1 KB`): Xóa mảng nền trắng kẹt giữa các thanh gỗ/cọc dưới cầu.
- `nature_bush.png` (`93×74`, `14.1 KB`): Xóa pixel rác mép trên và trim sát khung thực.

*Texture môi trường & bóng đổ sinh tại runtime (1 lần duy nhất, WebGL-batched):*
- `src/game/world/ShadowSystem.ts` — 5 texture bóng đổ mềm hướng `NW → SE` (`tg_shadow_oval`, `tg_shadow_canopy`, `tg_shadow_building`, `tg_shadow_contact`, `tg_shadow_drop`).
- `src/game/world/FarmTextures.ts` — Luống đất cày chi tiết (`tg_plot_dry`, `tg_plot_wet`, `tg_plot_locked`), cánh cổng gỗ bản lề sắt (`tg_gate_leaf_l/r`), bướm/chim/lá sồi (`tg_butterfly`, `tg_songbird`, `tg_leaf_oak`), tán lá tiền cảnh (`tg_fg_bough`).
- `src/game/core/v07Textures.ts` — Nâng cấp `prop_care_station` tông gỗ/bạt sọc hồng kem viền sepia mảnh.
- `src/game/world/TerrainGenerator.ts` — Nền cỏ đa tầng FBM, đường đất mềm, sân đá nhà máy, hồ sen hữu cơ & decal kể chuyện môi trường (`tg_yard_terrain_v10`).

## 10. Tài sản v1.0 — Full World Art Overhaul (39 Hand-Painted Watercolor RGBA Sprites)
*Xử lý qua `scripts/process-v10-overhaul-assets.mjs` (flood-fill + khử lỗ nền kín nội bộ + anti-halo feathering + progressive downscale), đồng bộ tuyệt đối bảng màu nắng ấm `NW → SE` và nét viền sepia `#5a3b2c` với `house_exterior` & `factory_*`.*

| Nhóm | Tài sản mới / vẽ lại | Ghi chú |
| :--- | :--- | :--- |
| Vật nuôi (3/3 còn lại) | `animal_pig`, `animal_duck`, `animal_goat` | Đồng bộ 6/6 vật nuôi sản xuất vẽ tay |
| Khu thú cưng (6) | `prop_food_bowl`, `prop_water_bowl`, `prop_pet_bed`, `prop_ball`, `prop_scratch_post`, `prop_door_mat` | Thay toàn bộ icon vector viền dày cũ |
| Đạo cụ & Decor mới (6) | `prop_care_station`, `deco_swing`, `deco_barrel_cluster`, `deco_wheelbarrow`, `deco_herb_pots`, `deco_signpost` | Thay `prop_care_station` procedural & thêm vignette sống động |
| Cây trồng (12/12 còn lại) | `crop_sprout`, `crop_growing`, `crop_wheat`, `crop_corn`, `crop_carrot`, `crop_soybean`, `crop_sugarcane`, `crop_radish`, `crop_tomato`, `crop_tulip`, `crop_pumpkin`, `crop_sunflower` | Đồng bộ 13/13 cây trồng (kèm `crop_strawberry`) |
| Sản phẩm rơi (6) | `drop_egg`, `drop_duck_egg`, `drop_milk`, `drop_goat_milk`, `drop_wool`, `drop_pork` | Thay toàn bộ sprite `Graphics` trong `v07Textures.ts` |
| Nội thất nhà (6) | `furn_sofa`, `furn_bed`, `furn_table`, `furn_wardrobe`, `furn_lamp`, `furn_kitchen` | Đồng bộ hoàn toàn `HouseScene` với `YardScene` |

*Hệ thống môi trường & hoạt ảnh thú cưng nâng cấp:*
- `src/game/world/TerrainGenerator.ts` (`tg_yard_terrain_v10`): Nền cỏ gouache 1600+ nét cọ, đồi hậu cảnh & viền rừng hữu cơ, vòng đá cuội quanh Đài Phun Nước Tim, đường đồng cỏ uốn nhẹ & bóng nền hàng rào phía Nam.
- `src/game/world/FarmTextures.ts`: Nâng cấp luống đất cày hữu cơ (`tg_plot_dry/wet/locked`), thêm `tg_pond_sparkle` & `tg_shadow_fence`.
- `src/game/pets/petAssetRegistry.ts`, `PetStateMachine.ts`, `PetEntity.ts`: Hồ sơ tốc độ/bước nhảy theo từng loài, tăng/giảm tốc mượt, nhảy 3 pha, idle thở + ngó nghiêng lệch pha, chạy tung bụi mờ, bảo vệ hành động đang tương tác.
