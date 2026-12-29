# PHASE 2 — BÁO CÁO HIỆU NĂNG (PERFORMANCE REPORT)

Ngày đo: `2026-12-29`
Môi trường đo đồng nhất: Chromium Headless WebGL, `vite preview` bản production `dist/`, `?worldTime=day&qa=1`.
Script đo: `node scripts/phase2-visual-qa.mjs before` & `node scripts/phase2-visual-qa.mjs after`.

---

## 1. Bảng so sánh TRƯỚC vs SAU (cùng môi trường & viewport)

| Kịch bản | Chỉ số | BEFORE (Baseline) | AFTER (Phase 2) | Chênh lệch |
| :--- | :--- | ---: | ---: | :--- |
| **Desktop Default (`1280×720`)** | FPS (`rAF`) | `99 FPS` | `99 FPS` | Ngang nhau (ổn định) |
| | Avg Frame Time | `10.06 ms` | `10.05 ms` | `-0.01 ms` |
| | p95 Frame Time | `10.30 ms` | `10.40 ms` | `+0.10 ms` |
| | JS Heap | `48.7 MB` | `52.5 MB` | `+3.8 MB` *(split tree textures + wind state)* |
| **Desktop Overview (`0.5x`)** | FPS (`rAF`) | `99 FPS` | `99 FPS` | Ngang nhau (ổn định) |
| | Avg Frame Time | `10.06 ms` | `10.13 ms` | `+0.07 ms` |
| | p95 Frame Time | `10.30 ms` | `10.30 ms` | `0.00 ms` |
| | JS Heap | `48.5 MB` | `55.7 MB` | `+7.2 MB` |
| **Mobile Portrait (`390×844`)** | FPS (`rAF`) | `100 FPS` | `100 FPS` | Ngang nhau (ổn định) |
| | Avg Frame Time | `10.00 ms` | `10.00 ms` | `0.00 ms` |
| | p95 Frame Time | `10.10 ms` | `10.30 ms` | `+0.20 ms` |
| | JS Heap | `52.6 MB` | `54.4 MB` | `+1.8 MB` |

*(Ghi chú: `window.__tgDebug.getStats()` được gắn ở bản AFTER, nên giá trị `dbg` ở bản BEFORE là `null`.)*

## 2. Chỉ số nội bộ Phaser 4.3.0 WebGL (bản AFTER)

| Kịch bản | Display Children | Textures | Active Tweens | Trees (split) | Flora Swayers | Ambient Particles | Perf Tier |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| Desktop Default | `421` | `192` | `12` | `13` | `13` | `6` *(trần 28)* | `high` |
| Desktop Overview | `422` | `192` | `16` | `13` | `13` | `6` *(trần 28)* | `high` |
| Mobile Portrait (`390×844`) | `418` | `192` | `9` | `13` | `13` | `3` *(trần 28)* | `high` |

*Điểm tối ưu quan trọng:* Nhờ thay toàn bộ tween góc vô hạn trên `13` cây + `13` cụm hoa/bụi + tối đa `16` ô đất trồng bằng **`WindSystem` tập trung**, số `activeTweens` giảm về chỉ **`9–16`** tween ngắn hạn!

## 3. Kích thước Production Bundle & Precache

| Hạng mục | Phase 1 (Trước) | Phase 2 (Sau) | Chênh lệch |
| :--- | ---: | ---: | :--- |
| `dist/assets/phaser-*.js` | `1,951.34 kB` (`441.32 kB` gzip) | `1,951.34 kB` (`441.32 kB` gzip) | `0 kB` |
| `dist/assets/GameWorldScreen-*.js` | `~352 kB` | `361.08 kB` (`101.99 kB` gzip) | Nhỏ (`DepthSystem` + `WindSystem` + VFX) |
| PWA Precache | `117 entries (6672.68 KiB)` | `117 entries (6689.60 KiB)` | `+16.92 KiB` (`+0.25%`) |
| Ảnh PNG gốc | `88 files / 3.36 MB` | `88 files / 3.36 MB` | `0` byte (không thêm ảnh trùng) |

## 4. Cơ chế 3 mức hiệu năng (`HIGH / MEDIUM / LOW`)
- **`HIGH`:** đầy đủ sóng gió, bóng mây, đom đóm, bướm, chim lướt, phấn nắng, trần `28` ambient particles.
- **`MEDIUM`:** giảm biên độ gió `0.65×`, giãn tần suất lá/phấn, trần `14` ambient particles.
- **`LOW`:** dừng hoạt ảnh môi trường không thiết yếu, ẩn bóng mây/đom đóm, trần `4` particles; giữ lại chuyển động thú cưng, nhân vật và phản hồi gameplay.

## 5. Đánh giá mục tiêu & lưu ý
- Desktop & Mobile viewport giả lập đều duy trì **`99–100 FPS`** (`~10.0 ms/frame`), không suy giảm hiệu năng dù tăng đáng kể chiều sâu hình ảnh, occlusion và sức sống môi trường.
- **Chưa đo trực tiếp** trên thiết bị điện thoại yếu vật lý (chip tầm thấp / WebGL mobile thực tế) và chưa đo GPU VRAM Texture memory độc lập.
