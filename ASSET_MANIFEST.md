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

## 5. Scripts Tái tạo Assets
- `scripts/process-game-assets.mjs` — Cắt nền trắng flood-fill + anti-halo feathering + canh đáy bàn chân sprite sheet.
- `scripts/generate-crafted-props.mjs` — Sinh đạo cụ, nội thất, cây trồng & VFX RGBA PNG.
