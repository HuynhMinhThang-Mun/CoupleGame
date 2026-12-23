# Notification Center & Background Push Engine — Together Garden

Tài liệu kỹ thuật cho hệ thống thông báo đẩy & tác vụ nền (Migration `0015`, Edge Function `send-push` v2, Service Worker & Notification Center).

## 1. Kiến trúc tổng thể

```mermaid
flowchart LR
  subgraph Client["PWA Client (Android / iOS 16.4+)"]
    UI["Notification Center & Settings"]
    SW["Service Worker (src/sw.ts)"]
  end

  subgraph DB["Supabase PostgreSQL"]
    Events["Game Events / Messages / Cron"]
    Cron["pg_cron (* * * * *)<br/>run_background_notification_engine()"]
    Notif["public.notifications<br/>(Realtime + metadata)"]
    Outbox["public.push_deliveries<br/>(server-only outbox)"]
    Subs["public.push_subscriptions"]
    Vault["Supabase Vault<br/>(URL + webhook secret)"]
  end

  subgraph Edge["Supabase Edge Function"]
    Fn["send-push v2<br/>(VAPID + retry + 410 cleanup)"]
  end

  Events --> Notif
  Cron --> Notif
  Notif -- "Realtime INSERT/UPDATE" --> UI
  Notif -- "AFTER INSERT trigger" --> Outbox
  Outbox -- "pg_net + x-push-webhook-secret" --> Fn
  Vault --> Outbox
  Fn --> Subs
  Fn -- "Web Push (APNs / FCM)" --> SW
  SW -- "postMessage / openWindow" --> UI
```

## 2. Thành phần đã triển khai

### Database (`supabase/migrations/20261224000015_notification_engine_and_push.sql`)
- **`public.push_deliveries`** (RLS bật, khóa hoàn toàn với `anon`/`authenticated`, chỉ `service_role` truy cập): lưu hàng đợi gửi Push chống trùng (`UNIQUE (notification_id)`), theo dõi `status` (`pending`/`processing`/`sent`/`skipped`/`failed`/`dead`), `attempts`, `max_attempts`, `next_attempt_at`, `sent_at`, `delivered_count`, `expired_count`, `last_error`.
- **Cột bổ sung trên `public.push_subscriptions`**: `platform`, `failure_count`, `last_error`, `disabled_at`, `disabled_reason`.
- **Trigger `tr_notifications_guard_update`**: người dùng chỉ được cập nhật `is_read`, không thể sửa nội dung/người nhận/metadata.
- **Trigger `tr_notifications_enrich_metadata`**: tự chuẩn hóa `metadata.route` & `metadata.tag` cho mọi loại thông báo (`mailbox`, `pet`, `farm_plot`, `animal_pen`, `factory`, `orders`, `world`).
- **Trigger `tr_notifications_enqueue_push`**: tự động tạo dòng trong `push_deliveries` khi có notification mới và kích hoạt `pg_net` gọi `send-push` (nếu đã cấu hình extension `pg_net` + Vault secrets).
- **Hàm nền nội bộ (không cần `auth.uid()`, REVOKE khỏi `PUBLIC`/`anon`/`authenticated`)**:
  - `_sync_pet_care_alerts_internal(p_couple_id default null)` — ngưỡng đói ≤ 25 (reset > 35), vệ sinh ≤ 25 (reset > 35), năng lượng ≤ 20 & không ngủ (reset > 30 hoặc đang ngủ), dùng bộ đếm chu kỳ (`hunger_cycle`, `hygiene_cycle`, `energy_cycle`) để chống spam và vẫn báo lại sau khi hồi phục rồi tái diễn.
  - `_sync_ready_farm_and_factory_alerts_internal(p_couple_id default null)` — phát hiện cây chín (`farm_plots`), sản phẩm chuồng trại (`farm_animals`), và sản phẩm nhà máy (`factory_jobs` còn `queued`). Bỏ qua cây/vật nuôi/job đã thu hoạch.
  - `run_background_notification_engine()` — chạy cả hai bộ kiểm tra và kích hoạt dispatcher nếu có bản ghi outbox đến hạn.
  - `_claim_push_deliveries`, `_complete_push_delivery`, `_record_push_subscription_result`, `_cleanup_old_push_deliveries`.
- **`pg_cron` (tùy điều kiện)**: tự lên lịch `tg-notification-engine` mỗi phút (`* * * * *`) và `tg-push-outbox-cleanup` mỗi ngày lúc `03:17 UTC` nếu extension `pg_cron` đã bật.

### Edge Function (`supabase/functions/send-push/`)
- **Mode A (`mode: "dispatch_outbox"`)**: xác thực nội bộ bằng header `x-push-webhook-secret` (so sánh hằng thời gian `timingSafeEqualStr`). Đọc dữ liệu chuẩn trực tiếp từ DB (`_claim_push_deliveries`), không tin tưởng `recipient_id`/`title`/`body` do client gửi.
- **Mode B (`action: "test_self"`)**: xác thực JWT bằng `SUPABASE_ANON_KEY` (tuyệt đối **không** fallback sang `SUPABASE_SERVICE_ROLE_KEY`). Chỉ cho phép gửi thử đến thiết bị của **chính người gọi**.
- **CORS giới hạn** qua biến `ALLOWED_ORIGINS` (không dùng `*`).
- **Tự vô hiệu hóa** subscription hết hạn (HTTP `404`/`410`).
- **Retry backoff** cho lỗi tạm thời: `30s → 2m → 10m → 30m → 2h` (tối đa 5 lần rồi chuyển `dead`).

### Frontend & Service Worker
- **`src/lib/notifications.ts`**: contract metadata điều hướng, `resolveNotificationTarget`, `buildNotificationUrl`, `parseNotificationUrl`, kiểm tra URL cùng origin (`isSafeSameOriginUrl`), icon/nhãn danh mục & thời gian tương đối tiếng Việt.
- **`src/lib/push.ts`**: chẩn đoán thiết bị Android Chrome & iOS Safari/PWA (`iOS 16.4+` bắt buộc cài ra Màn hình chính), xin quyền đúng trong user gesture, tái sử dụng subscription tránh trùng, **chỉ báo thành công sau khi backend lưu DB**, hỗ trợ hủy đăng ký (`unsubscribeWebPush`) và kiểm thử thiết bị hiện tại (`sendTestPushToSelf`).
- **`src/sw.ts`**: hiển thị Push kèm `icon`, `badge`, `tag` theo nhóm, `renotify`, `timestamp`; khi chạm thông báo kiểm tra cùng origin, gửi `NOTIFICATION_NAVIGATE` + focus cửa sổ nếu app đang mở, hoặc `openWindow` nếu app đã đóng. Giữ nguyên Workbox precache, offline fallback và `SKIP_WAITING`.
- **`SettingsModal.tsx` & `useGameStore.ts` & `App.tsx` & `CoupleScreen.tsx` & `GameWorldScreen.tsx` & `YardScene.ts`**: badge chưa đọc, nút đánh dấu đã đọc tất cả, đồng bộ Realtime `INSERT` (chống trùng) & `UPDATE` (`is_read`), điều hướng sâu tới hộp thư, thú cưng (focus + gợi ý chăm), ô đất, chuồng trại, nhà máy, đơn hàng.

## 3. Hướng dẫn triển khai thủ công (Production / Staging)

### Bước 1 — Bật extension trên Supabase Dashboard
Vào **Database → Extensions** và bật:
- `pg_cron`
- `pg_net`
- `supabase_vault` (Vault — thường đã bật sẵn)

### Bước 2 — Chạy SQL Migration
Backup database trước, sau đó chạy trong **SQL Editor** theo thứ tự các migration còn thiếu đến:
- `supabase/migrations/20261224000015_notification_engine_and_push.sql`

*(Nếu bạn bật `pg_cron` sau khi chạy migration `0015`, hãy chạy lại khối `do $$ ... cron.schedule ... end $$;` ở mục 11 của file `0015`.)*

### Bước 3 — Sinh khóa VAPID & webhook secret
```bash
npx web-push generate-vapid-keys
# Tạo secret ngẫu nhiên 32+ bytes cho webhook nội bộ:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Bước 4 — Lưu secrets vào Supabase Vault (cho `pg_net` trigger/cron)
Chạy trong SQL Editor (thay bằng giá trị thật của bạn, **không commit vào Git**):
```sql
select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'tg_supabase_url');
select vault.create_secret('<PUSH_WEBHOOK_SECRET>', 'tg_push_webhook_secret');
```

### Bước 5 — Thiết lập Edge Function secrets & Deploy
```bash
supabase secrets set \
  VAPID_PUBLIC_KEY="<PUBLIC_KEY>" \
  VAPID_PRIVATE_KEY="<PRIVATE_KEY>" \
  VAPID_SUBJECT="mailto:your-email@example.com" \
  PUSH_WEBHOOK_SECRET="<SAME_PUSH_WEBHOOK_SECRET>" \
  ALLOWED_ORIGINS="https://<YOUR_APP>.pages.dev,http://localhost:5173"

supabase functions deploy send-push --no-verify-jwt
```

> Lưu ý `--no-verify-jwt`: hàm `send-push` tự xác thực chặt chẽ bên trong (`x-push-webhook-secret` cho luồng nội bộ, JWT bằng `SUPABASE_ANON_KEY` cho `test_self`).

### Bước 6 — Cấu hình Frontend (Cloudflare Pages)
Thêm biến môi trường `VITE_VAPID_PUBLIC_KEY=<PUBLIC_KEY>` rồi redeploy frontend.

### Bước 7 — Kiểm tra sau triển khai
```sql
-- Kiểm tra cron job đã lên lịch
select jobname, schedule, active from cron.job where jobname like 'tg-%';

-- Chạy thử engine nền (trên staging)
select public.run_background_notification_engine();

-- Xem trạng thái outbox gửi Push gần đây
select status, count(*) from public.push_deliveries group by status;

-- Kiểm tra subscription đang active
select user_id, platform, active, failure_count, disabled_reason, last_used_at
from public.push_subscriptions
order by updated_at desc;
```
