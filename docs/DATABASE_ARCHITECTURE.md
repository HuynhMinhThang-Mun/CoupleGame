# Kiến Trúc Cơ Sở Dữ Liệu — Together Garden

Database chạy trên **Supabase PostgreSQL**, được quản lý 100% bằng migration trong `supabase/migrations/`.

## 1. Tổng quan các nhóm bảng (34 bảng — 100% bật RLS)

| Nhóm | Bảng | Vai trò chính |
| :--- | :--- | :--- |
| **Tài khoản & Cặp đôi** | `profiles`, `couples`, `couple_members`, `couple_invites`, `invite_rate_limits` | Hồ sơ riêng từng người, ví xu/trái tim/cấp/streak chung, giới hạn cứng **tối đa 2 thành viên / Couple Space**, mã mời 6 số lưu **SHA-256 hash** có TTL 15 phút & chống brute-force. |
| **Chống trùng lặp** | `idempotency_keys` | Lưu kết quả mọi hành động theo `(user_id, action_key)` để khi mạng chập chờn hoặc 2 lần bấm gần nhau không bao giờ cộng/trừ 2 lần. |
| **Catalog** | `items`, `crops`, `recipes`, `couple_questions` | Dữ liệu chuẩn chỉ đọc (`SELECT` cho user đã đăng nhập). |
| **Shared Pets** | `pets`, `pet_actions` | Chỉ số `hunger`, `happiness`, `hygiene`, `energy` + mốc `last_stat_sync_at` (UTC). Công thức suy giảm/hồi phục chạy hoàn toàn trên server, không phụ thuộc app có mở hay không. |
| **Shared Farm** | `farms`, `farm_plots`, `farm_animals`, `farm_factories`, `factory_jobs`, `fish_collection` | 16 ô đất gieo trồng với `ready_at` tính theo UTC máy chủ; đàn vật nuôi có `product_ready_at`; **4 nhà máy sản xuất + hàng đợi đa slot (`factory_jobs`)** & bộ sưu tập cá chung (`fish_collection`). |
| **Kinh tế & Kho** | `inventories`, `inventory_transactions`, `orders` | Sổ cái giao dịch kép bất biến (`quantity_delta`, `coins_delta`, `hearts_delta`), chặn số lượng âm bằng `CHECK (quantity >= 0)`. |
| **Shared Home** | `buildings`, `decorations` | 5 công trình nâng cấp (`house`, `pet_room`, `barn`, `greenhouse`, `kitchen`) và vị trí nội thất theo `(couple_id, room, slot_index)`. |
| **Hoạt động & Sự kiện** | `daily_missions`, `achievements`, `game_events` | Nhiệm vụ theo `period_key` UTC (ngày/tuần), thành tích mở khóa 1 lần, luồng sự kiện Realtime nhẹ. |
| **Couple Space** | `moods`, `messages`, `diaries`, `couple_question_answers`, `minigame_sessions` | Tâm trạng, hộp thư, nhật ký, hỏi đáp công bằng (RLS ẩn đáp án đối phương cho tới khi bạn trả lời), điểm mini-game (giới hạn 5 lần nhận thưởng/ngày). |
| **Thông báo** | `notifications`, `push_subscriptions` | Thông báo trong app chống trùng bằng `dedupe_key`; lưu Web Push endpoint theo từng thiết bị. |

## 2. Cơ chế Bảo mật & Đồng bộ

1. **RLS tuyệt đối**: Hàm `is_couple_member(couple_id)` (`STABLE SECURITY DEFINER`) được gắn trên mọi bảng riêng tư. Người dùng thuộc Couple A hoàn toàn không thể đọc/ghi dữ liệu Couple B.
2. **Không cho client tự sửa tài sản**: Các bảng `couples`, `pets`, `farm_plots`, `farm_animals`, `inventories`, `buildings`, `daily_missions` **chỉ cấp quyền `SELECT`**. Mọi thay đổi bắt buộc đi qua PostgreSQL RPC `SECURITY DEFINER`.
3. **Đồng bộ atomic (Concurrent-safe)**: Mỗi RPC đều khóa hàng (`SELECT ... FOR UPDATE`), kiểm tra `idempotency_key`, xác thực `auth.uid()` thuộc cặp đôi rồi mới cập nhật tiền/kho/đất/thú cưng trong cùng một transaction.
4. **Chống gian lận đồng hồ máy**: RPC `harvest_plot` và `interact_farm_animal` từ chối mọi yêu cầu nếu `timezone('utc', now()) < ready_at` / `product_ready_at`. Client chỉ giữ `serverOffsetMs` để hiển thị đếm ngược chính xác.
5. **Realtime tối giản**: Chỉ bật `supabase_realtime` trên 16 bảng cần thiết (gồm `farm_factories`, `factory_jobs`, `fish_collection`, `orders`) và app mở **duy nhất 1 channel** lọc `couple_id=eq.<id>`.

## 3. Migration bổ sung v0.4.0 (`20261223000007_hayday_farm_core.sql`)
- Hoàn toàn **additive** (không DROP/TRUNCATE/RESET, không sửa 6 migration cũ).
- Bổ sung 3 cây trồng (**Ngô**, **Đậu nành**, **Mía**), thành phẩm nhà máy (`feed_poultry`, `feed_cattle`, `ing_flour`, `craft_sugar`, `craft_cheese`, `craft_butter`, `craft_carrot_juice`) và 5 đồ decor sân vườn.
- Bổ sung 6 RPC `SECURITY DEFINER` (`FOR UPDATE` + `idempotency_keys` + UTC server time): `build_factory`, `upgrade_factory_slots`, `start_factory_job`, `collect_factory_job`, `record_fish_catch`, `place_yard_decor`.

## 4. Migration bổ sung v0.5.0 (`20261223000008_milestone_2_3.sql`)
- Hoàn toàn **additive** (không DROP/TRUNCATE/RESET, không sửa 7 migration cũ).
- Thêm bảng `public.shared_memories` (bật RLS `is_couple_member`, `SELECT`-only, bật Realtime).
- Nâng cấp `tend_plot` với **Couple Synergy watering boost** (+25% tốc độ mọc, +2 Tim, +8 XP khi tưới giúp ô cây đối phương gieo).
- Trigger tự động ghi nhận kỷ niệm chung từ `game_events`, `fish_collection`, và `couples.level`.
- Mở rộng `get_couple_bootstrap` (additive): thêm `shared_memories` & `recent_events`.
