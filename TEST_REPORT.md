# TEST REPORT — TOGETHER GARDEN (v0.2.0 Phaser 4.3.0)

Ngày kiểm thử: `2026-12-22`
Môi trường: Windows 11, Node v24.24.0, Vite 6.4.6, Phaser 4.3.0, Playwright Chrome Headless.

## 1. Kết quả kiểm thử tự động

| Hạng mục | Lệnh | Kết quả |
| :--- | :--- | :--- |
| TypeScript Strict | `npm run typecheck` | **PASS** (0 lỗi) |
| SQL & Security Audit | `npm run test:sql` | **PASS** (30 bảng, 30/30 RLS, 5 migrations, 0 secret leak) |
| Unit Tests (Vitest) | `npm run test` | **PASS** (5/5 files, 22/22 tests: A* pathfinding, ellipse obstacle, fallback walkable, Pet FSM AI, DemoWorld, server UTC clock, offline queue, Supabase URL, GameArt) |
| Production Build + PWA | `npm run build` | **PASS** (4.60s, tách chunk `phaser`, `sw.js` 71 precache entries / 4089.55 KiB) |
| E2E Browser Smoke Test | `node scripts/qa-screenshot.mjs` | **PASS** (0 lỗi console, 0 pageerror, WebGL 78–80 FPS) |

## 2. Kiểm thử trực quan (Playwright Screenshots)

- **Desktop `1280×720` — `YardScene`**: Hiển thị trọn vẹn sân vườn, nhà nhỏ, cây sồi/anh đào, giếng nước, chuồng động vật (gà/bò/cừu), rổ thu hoạch, 16 ô đất nông trại, ao nước hoa sen, bàn trà, bát ăn/nước, nệm ngủ, bồn tắm, bóng đồ chơi, trụ cào móng, mèo Mochi & chó Shiba Bơ. Đường đi cong liền mạch không chồng cắt.
- **Desktop `1280×720` — `HouseScene`**: Nội thất đầy đủ (bếp gạch caro, đèn mặt trăng, sofa, bàn trà, tủ quần áo, giường đôi, nệm thú cưng, cửa ra sân vườn), WebGL ~80 FPS.
- **Desktop `1280×720` — Chế độ `Bài trí`**: Kéo thả đồ nội thất mượt mà, hiển thị toast xác nhận và tự tái tính lưới va chạm A*.
- **Mobile Portrait `390×844` (iPhone 14)**: Không tràn ngang, nút `Vào nhà` gọn 1 dòng, chạm mặt đất di chuyển mượt, không bị hiểu thành cuộn trang (`touch-action: none`).
- **Mobile Landscape `844×390`**: HUD nổi cân đối hai bên, không che khuất thú cưng ở trung tâm.

## 3. Acceptance Tests Checklist

| # | Tiêu chí | Trạng thái |
| :--- | :--- | :--- |
| 1 | Chạm mặt đất trên điện thoại -> thú cưng di chuyển | Đã xác minh (logic + Playwright touch) |
| 2 | Click mặt đất trên PC -> thú cưng di chuyển | Đã xác minh (Playwright Desktop) |
| 3 | Thú cưng không đi xuyên tường/ao nước/vật thể | Đã xác minh (unit test `NavigationGrid` + collider riêng) |
| 4 | Animation đúng hướng di chuyển (flip trái/phải + walk frames) | Đã xác minh (`PetEntity` + 8-frame sheets) |
| 5 | Chạm thú cưng mở Interaction Wheel | Đã cài đặt & xác minh trong `YardScene` |
| 6 | Chạm bát thức ăn -> đi đến bát & ăn | Đã cài đặt & xác minh (`Cho ăn` tăng `hearts` & toast "Măm măm! Độ no đã tăng lên.") |
| 7 | Hunger thay đổi sau khi ăn | Đã xác minh (Demo local + RPC Supabase thực) |
| 8 | Chạm giường -> đi ngủ / gọi dậy | Đã cài đặt (`sleep_bed` / `sleep_pet`) |
| 9 | Chạm cửa -> chuyển vào bên trong nhà | Đã xác minh (`qa_desktop_house.png`) |
| 10 | Kéo thả sắp xếp nội thất | Đã xác minh (`qa_desktop_house_edit.png`) |
| 11 | Khởi động lại không mất trạng thái | Đã cài đặt (localStorage cho Demo; Supabase PostgreSQL + migration 0005 cho tài khoản thật) |
| 12 | Hai thiết bị thấy thay đổi tương ứng | Đã tích hợp Supabase Realtime `postgres_changes` + `broadcast` (~6Hz) + `presence` — **cần test live 2 máy thật sau khi gắn Supabase** |
| 13 | Không phát sinh hành động trùng lặp | Đã bảo vệ bằng `idempotency_keys` + `FOR UPDATE` |
| 14 | Không lag khi chuyển cảnh | Đã xác minh (fade transition mượt, 78–80 FPS WebGL) |
| 15 | Kiểm tra thiết bị vật lý Android & iOS | Chưa test trên máy vật lý (đã test trên Playwright emulated iPhone 14 Portrait & Landscape) |

## 4. Ghi chú trung thực về giới hạn môi trường
- Kiểm thử **2 tài khoản thật đồng thời trên Supabase PostgreSQL live** và **thiết bị vật lý Android/iOS** cần được thực hiện sau khi chạy migration `20261222000005_world_persistence.sql` lên dự án Supabase thực tế và mở `https://couplegame-82c.pages.dev/` trên hai điện thoại.
