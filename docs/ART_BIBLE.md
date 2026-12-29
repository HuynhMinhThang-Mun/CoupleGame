# ART BIBLE — TOGETHER GARDEN (PURE 2D VISUAL DIRECTION)

Phiên bản: `2.0` (Phase 2 — Pure 2D Visual Overhaul)
Định hướng sản phẩm: **"A Cozy Little World for Two."**
Kiến trúc bắt buộc: **100% Pure 2D** trên **Phaser 4.3.0** — tuyệt đối KHÔNG chuyển sang 2.5D, 3D hay Isometric.

---

## B1. Phong cách hình ảnh (Visual Identity)

- **Phong cách chuẩn:** *Cozy 2D Hand-Painted Watercolor & Soft Colored-Pencil Storybook*.
- **Cảm giác chủ đạo:** Ấm áp, bình yên, tự nhiên, mềm mại, dễ thương vừa đủ (không trẻ con quá mức), giàu chi tiết nhưng không rối mắt.
- **Tham chiếu nguyên tắc thiết kế** *(tuyệt đối không sao chép sprite, bản đồ hay nhận diện thương hiệu)*:
  - *Stardew Valley*: sự sống động của môi trường và phản hồi tương tác rõ ràng.
  - *Fae Farm*: sắc màu pastel ấm áp, bo tròn mềm mại và tính thẩm mỹ hài hòa.
  - *Littlewood*: cách tổ chức khu vực 2D rõ ràng, thoáng và dễ đọc.
  - *Garden Paws*: cảm giác thân thiện, nhiều điểm nhấn khám phá nhẹ nhàng.
  - *Cozy Grove*: ánh sáng dịu, lớp không khí thư giãn và texture giấy vẽ tay.
- **Không sử dụng:** Pixel art rời rạc, hình vector phẳng viền đen gắt, màu neon bão hòa cao, bóng đen tuyệt đối `#000000`, texture nhiễu tần số cao làm chìm nhân vật.

---

## B2. Bảng màu chuẩn (Master Color Palette)

### 1. Đường viền & Mực vẽ (Ink — Kiểm chứng thực tế trên 88 PNG + mã nguồn)
Kết quả quét `scripts/audit-assets.mjs` trên 88 file PNG trong `public/game-assets/` cho thấy **`80.457` pixel mực nâu ấm** so với chỉ **`11` pixel đen thuần**.

| Vai trò | Mã màu | Phạm vi sử dụng |
| :--- | :--- | :--- |
| **Primary Warm Ink** | `#624030` | Chuẩn chính cho sprite PNG (`scripts/generate-*.mjs`), `GameArt.tsx`, `PetsScreen.tsx` |
| **Deep Sepia Ink** | `#5a3b2c` | Nét đậm/khe gấp trong procedural runtime (`CoupleAvatarEntity.ts`, `v07Textures.ts`, `FarmTextures.ts`) |
| **Timber Dark Ink** | `#4e321c` | Viền trụ gỗ, hàng rào chuồng và góc khuất |
| **Cấm** | `#000000` | Không dùng viền đen tuyền ở ngoại cảnh/nội thất |

### 2. Địa hình & Môi trường
| Nhóm | Sáng / Nắng | Trung tính (Base) | Râm / Sâu | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| **Cỏ (Meadow Grass)** | `#c2e28c` / `#b4d97b` | `#92c363` / `#88bc63` | `#6f9e53` / `#5d8a47` | Sáng quanh nhà & lối trung tâm; râm ở rìa rừng & gốc cây |
| **Đồng cỏ chuồng** | `#d2dc92` | `#b8cf7a` | `#9eb464` | Tạo vùng màu ấm tách biệt bãi vật nuôi |
| **Đường đất (Dirt Path)** | `#efe0c2` | `#d4b282` | `#b59a70` | Phải có biên mềm, không cắt cạnh sắc |
| **Đất ruộng (Farm Soil)** | `#cf9b68` (khô) | `#b88250` (khô) / `#7a4d2f` (ẩm) | `#6e4524` (rãnh khô) / `#422512` (rãnh ẩm) | Tăng tương phản rõ khi đã tưới |
| **Đá (Stone & Plaza)** | `#eadcc4` / `#e6d6bc` | `#d8c2a1` / `#c8bca6` | `#a89f8b` / `#928c7c` | Hạn chế độ dày viền để công trình nổi bật |
| **Nước hồ (Lotus Pond)** | `#8ad8dc` / `#7ad0d4` | `#48a6bf` / `#3f95b3` | `#2e7e9d` / `#23617d` | Phản quang NW + bóng bờ ngầm NW |
| **Bóng đổ ấm (Shadows)** | — | `#3b301e` (`alpha 0.14–0.32`) | `#2e2116` (AO chân đế) | Luôn dùng sắc sepia-olive ấm |

### 3. Cây cối, Hoa, Công trình, Nội thất, Nhân vật & Ánh sáng
| Nhóm | Palette chuẩn |
| :--- | :--- |
| **Thân cây & Gỗ** | Highlight `#d9ac7a`, Base `#b67f4d` / `#9b6b3e`, Shade `#7c5030` |
| **Tán lá xanh** | Highlight `#8ac062`, Base `#5f9147`, Shade `#4c7838`, Râm lá `#303e20` (bóng tán) |
| **Hoa & Anh đào** | `#ffc4d6`, `#ffe0ec`, `#ffaec7`, `#fff2a8`, `#e4d0ff`, `#ffdab4` |
| **Mái nhà & Ngói** | Terracotta ấm `#c46c56` / `#9c6758`, Nâu gỗ `#7c5045`, Rêu nhẹ `#85a24a` |
| **Tường & Kem** | Kem ấm `#fff5e4` / `#f5e8d2`, Gạch nhạt `#ebd0a4` |
| **Nội thất** | Gỗ mật ong `#d8ae7c`, Hồng pastel `#f2c6d4`, Oải hương `#dac8ec`, Xanh sage `#8ec09f` |
| **Nhân vật & Thú** | Dùng bảng màu pastel ấm (`coupleAvatarCatalog.ts`, `petAssetRegistry.ts`), má hồng `rgba(240,144,156,0.56)` |
| **Ánh sáng chu kỳ ngày** | Sáng `#ffd6ac` (`0.12`), Ngày `#fff8eb` (`0.00`), Hoàng hôn `#f88a44` (`0.20`), Đêm `#121a44` (`0.40`), Đèn ấm `#ffcf6a` (`ADD`) |

---

## B3. Quy chuẩn hình ảnh & Hệ tọa độ Pure 2D

### 1. Hướng sáng thống nhất (Global NW → SE Sunlight)
- Nguồn sáng chính: **Tây Bắc → Đông Nam (NW → SE)**, góc chiếu trên-trái xuống dưới-phải.
- Bóng đổ định hướng: `offsetX = +0.14..0.22 × rx` (clamp `≤ 22px`), `offsetY = +0.10..0.18 × ry` (clamp `≤ 10px`).
- Mọi bóng đều dùng **2 lớp chuẩn** từ `src/game/world/ShadowSystem.ts`:
  1. **Ambient Occlusion Contact Shadow (`tg_shadow_contact`)**: hẹp, đậm hơn, bám đúng đường chân móng/chân nhân vật.
  2. **Directional Soft Cast Shadow (`tg_shadow_oval`, `tg_shadow_canopy`, `tg_shadow_building`, `tg_shadow_drop`)**: mềm dần ra mép, lệch nhẹ về SE.

### 2. Tỷ lệ, Điểm neo (Anchor) & Góc nhìn
- Giữ nguyên góc nhìn **3/4 Cozy Top-Down**, thế giới `YardScene: 2560 × 1760`, `HouseScene: 1040 × 760`.
- **Origin chuẩn:**
  - Công trình tĩnh & cây cối: `origin(0.5, 0.92)` tại đường chân tiếp đất (cầu câu cá `origin(0.5, 0.55)`).
  - Cây tách 2 lớp Occlusion: **Thân/gốc (`base`)** giữ `origin(0.5, 0.92)`, **Tán lá (`canopy`)** neo cùng tọa độ gốc nhưng tách depth cao hơn và hỗ trợ **mờ nhẹ (peek occlusion)** khi nhân vật đi phía sau.
  - Thú cưng (`PetEntity`): frame `160×160` bottom-aligned, `origin(0.5, 0.94)`, `worldScale: 0.6`.
  - Vật nuôi nông trại: `origin(0.5, 0.92)`, `scale: 0.76–0.82`.
  - Nhân vật (`CoupleAvatarEntity`): Container neo tại chân `(x, y = 0)`.
- **Độ dày viền tương ứng kích thước:** Sprite nhỏ (`≤ 64px`): `1.4–1.8px`; trung bình (`64–160px`): `1.8–2.2px`; công trình lớn (`> 160px`): `1.5–2.2px` mềm.

### 3. Kiến trúc phân lớp 6 tầng (Z-Depth Stack)
| Tầng | Depth range | Nội dung |
| :--- | :--- | :--- |
| 1. Distant Background | `-120 .. -101` | Đồi xa, dải bóng cây ngoài ranh giới |
| 2. Ground & Terrain | `-100 .. -50` | `tg_yard_terrain_v12`, bóng cá (`-85`), gợn sóng (`-80`), phản chiếu trăng (`-76`), lưới đặt đồ (`-70`), nền chuồng (`-62`), luống ruộng (`coord.y - 45`) |
| 3. Ground Shadows | `footY - 4 .. footY - 2` | Bóng định hướng & AO tiếp đất (**tách khỏi Container công trình** để không bao giờ che nhân vật đứng phía sau) |
| 4. Dynamic Y-Sorted | `footY` | Nhân vật, thú cưng, vật nuôi, vật phẩm rơi, công trình, hàng rào sau/trước, thân cây, trạm chăm sóc (`careStation`) tách rời, và tán cây (`treeY + canopyOffset`) |
| 5. Ambient VFX & Framing | `1650 .. 1950` | Bướm, chim lướt, bụi phấn gió, bóng mây, tán cây tiền cảnh 4 góc (`1880`), đèn ấm (`1924..1925`), đom đóm (`1930`) |
| 6. World Labels & HUD | `objY + 30..2450` + React DOM | Nhãn công trình/badge tách rời khỏi Container sprite, hiệu ứng vật phẩm bay (`2400..2450`), HUD React |

---

## B4. Quy trình kiểm duyệt Asset (QA Checklist)

Mọi asset PNG mới hoặc chỉnh sửa phải đạt **8 tiêu chí** (kiểm tra tự động qua `node scripts/audit-assets.mjs`):
1. Có kênh alpha RGBA sạch (`colorType = 6` hoặc `4`), không có nền trắng kẹt.
2. Không có viền trắng bán trong suốt (white-halo) ở rìa vật thể (trừ `fx_*` phát sáng/bong bóng).
3. Không méo tỷ lệ gốc khi hiển thị trong `YardScene`/`HouseScene`.
4. Không cắt mất bộ phận quan trọng sát mép ảnh (`borderOpaque` thấp).
5. Không vẽ sẵn bóng đổ gắt lệch hướng làm xung đột với `ShadowSystem`.
6. Neo đúng điểm chạm đất (`origin`) — không lệch khỏi collider/hitbox.
7. Nét sắc nét ở tỷ lệ thực tế (zoom `0.5x – 1.9x`), viền nâu ấm `#624030` / `#5a3b2c`.
8. Không trùng lặp file (SHA-256) và đặt tên đúng quy ước trong `ASSET_PIPELINE.md`.
