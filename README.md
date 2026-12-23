# 🌱 Together Garden — Trò Chơi Mô Phỏng 2D Cho Cặp Đôi (Phaser 4.3.0 + PWA)

Trò chơi mô phỏng 2D tương tác dành riêng cho **hai người yêu nhau** với hai tài khoản độc lập, cùng chăm sóc thú cưng hoạt ảnh thật (Mèo **Mochi**, Chó Shiba **Bơ**), làm nông trại, bài trí nhà cửa và lưu giữ kỷ niệm.

- **Game Engine**: **Phaser 4.3.0** (`Phaser.AUTO` WebGL + Canvas fallback), thế giới **2.5D Isometric 3/4** (sprite màu nước RGBA, 6 sprite sheet thú cưng tách biệt gồm `dog` & `shiba`, pathfinding A*, occlusion fade, camera pinch/wheel zoom, âm thanh Web Audio cozy).
- **Application Shell**: React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Zustand + IndexedDB PWA (giữ nguyên toàn bộ tính năng Auth, Couple Linking, Quản lý, Hộp thư, Nhật ký, Nhiệm vụ).
- **Nền tảng**: Progressive Web App (PWA) cài trực tiếp lên **Android** và **iPhone**. Kiến trúc sẵn sàng đóng gói **Capacitor** (`capacitor.config.ts`).
- **Backend**: **Supabase Free Tier** (Auth + PostgreSQL 38 bảng/38 RLS + 15 migrations + Realtime Postgres Changes, Broadcast & Presence + Edge Functions).
- **Hosting**: **Cloudflare Pages** (`https://couplegame-82c.pages.dev/`).

---

## ✨ Tính năng đã hoàn thiện trong mã nguồn

| Phân hệ | Chi tiết |
| :--- | :--- |
| **Auth & Couple Linking** | Đăng ký, đăng nhập, quên mật khẩu, lưu phiên bền vững (`persistSession` + `autoRefreshToken`), không logout khi rớt mạng tạm thời. Ghép đôi bằng mã **6 chữ số** hết hạn sau 15 phút, giới hạn tốc độ chống dò mã, **xác nhận hai chiều**, khóa cứng tối đa **2 thành viên / Couple Space** bằng DB trigger. |
| **Shared Pets** | Nhận nuôi (Cún, Mèo, Thỏ, Gấu trúc, Cáo, Shiba; bé đầu miễn phí), tùy chỉnh tên & màu lông, phụ kiện mở khóa theo cấp. Cho ăn, tắm, chơi đùa, vuốt ve, ngủ/thức. Chỉ số suy giảm/hồi phục tính bằng **thời gian UTC máy chủ**. |
| **Shared Farm** | 16 ô đất (4 mở sẵn), 11 loại cây trồng (gồm **Ngô, Đậu nành, Mía**), tưới nước & bón phân rút ngắn thời gian, thu hoạch chống gian lận giờ máy (`now() >= ready_at`), 6 loài vật nuôi, **4 nhà máy sản xuất hàng đợi đa slot (`Máy Xay Cám`, `Lò Bánh Mì`, `Xưởng Sữa`, `Xưởng Mứt & Đường`)**, Cửa hàng Mua/Bán, **Bảng Đơn Hàng & Xe Tải Giao Hàng có animation**, Câu cá hồ sen + Sổ cá chung. |
| **Shared Home** | 3 phòng bài trí nội thất/đồ trang trí, 5 công trình nâng cấp (`Nhà chính`, `Phòng thú cưng`, `Chuồng trại +2 chỗ`, `Nhà kính -5% thời gian trồng`, `Bếp bánh`), Kho đồ chung. |
| **Couple Space** | Đếm ngày yêu, chia sẻ tâm trạng hai chiều, hộp thư tình yêu, nhật ký chung, hỏi đáp đôi (chỉ mở khóa câu trả lời đối phương sau khi bạn trả lời — bảo vệ bằng RLS!), mini-game **Lật Thẻ Khu Vườn** có thưởng xu. |
| **Daily Activities** | Điểm danh chuỗi ngày (streak), nhiệm vụ Ngày / Tuần / Đôi, thành tích chung. |
| **Offline-first & Sync** | IndexedDB cache & hàng đợi thao tác ngoại tuyến (`idempotency_key` chống cộng/trừ 2 lần), kênh Realtime gộp duy nhất cho mỗi cặp đôi, tự động đồng bộ bù khi có mạng lại. |
| **Web Push** | Service Worker (`src/sw.ts`) + Supabase Edge Function (`supabase/functions/send-push/index.ts`) hỗ trợ Android PWA & iOS Home Screen PWA. |

---

## 🚀 Chạy nhanh trên máy local

```bash
# 1. Cài dependencies
npm install

# 2. Tạo file biến môi trường từ mẫu
cp .env.example .env.local
# Điền VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY (xem docs/SETUP_AND_DEPLOY.md)

# 3. Chạy dev server
npm run dev

# 4. Kiểm tra toàn bộ (Typecheck + SQL Security Audit + Unit Tests + Production Build)
npm run verify

# 5. Kiểm thử giao diện đa thiết bị bằng Playwright
npm run test:e2e
```

---

## 📚 Tài liệu đi kèm

- [docs/HAYDAY_RESEARCH.md](docs/HAYDAY_RESEARCH.md) — Nghiên cứu cơ chế Hay Day & đối chiếu thiết kế cho CoupleGame.
- [docs/GAMEPLAY_ROADMAP.md](docs/GAMEPLAY_ROADMAP.md) — Lộ trình triển khai gameplay v0.4.0+.
- [docs/PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md) — Kiểm toán kiến trúc & lỗi thực tế của codebase.
- [docs/DATABASE_ARCHITECTURE.md](docs/DATABASE_ARCHITECTURE.md) — Sơ đồ bảng, quan hệ, RLS & cơ chế chống gian lận/chống trùng lặp.
- [docs/audit-pre-major-update/FULL_AUDIT_REPORT.md](docs/audit-pre-major-update/FULL_AUDIT_REPORT.md) — Báo cáo kiểm toán toàn diện & ổn định trước bản cập nhật lớn.
- [docs/SETUP_AND_DEPLOY.md](docs/SETUP_AND_DEPLOY.md) — Hướng dẫn từng bước tạo Supabase miễn phí, chạy migration, bật Push & triển khai lên Cloudflare Pages.
- [docs/NOTIFICATION_ENGINE.md](docs/NOTIFICATION_ENGINE.md) — Kiến trúc Notification Center, Push Outbox, Background Engine (`pg_cron` + `pg_net`), Edge Function `send-push` v2 & hướng dẫn triển khai.
- [docs/INSTALL_ANDROID_IOS.md](docs/INSTALL_ANDROID_IOS.md) — Hướng dẫn cài app lên Android, iPhone & cách xử lý khi cập nhật phiên bản.
- [PROJECT_STATUS.md](PROJECT_STATUS.md) — Trạng thái chi tiết từng hạng mục.
- [CHANGELOG.md](CHANGELOG.md) — Nhật ký thay đổi.

> **Lưu ý bảo mật:** Không bao giờ đưa `SUPABASE_SERVICE_ROLE_KEY` hoặc `VAPID_PRIVATE_KEY` vào `.env.local` hay Git. Frontend chỉ dùng khóa công khai `VITE_SUPABASE_ANON_KEY`.
"# CoupleGame" 
