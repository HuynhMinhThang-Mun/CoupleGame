# PHASE 1 — FOUNDATION STABILIZATION CHANGELOG

Ngày thực hiện: `2026-12-29`
Nhánh: `main` (giữ thay đổi local, **không** chạy `supabase db push` / deploy Production / `git push`).

## 1. Sửa lỗi mã nguồn

| File | Mức độ | Thay đổi | Lý do |
|---|---|---|---|
| `src/game/core/eventBus.ts` | HIGH | Thêm `clearLatestWorldSnapshot()` | Tránh giữ snapshot thế giới của couple cũ trong bộ nhớ sau khi đăng xuất, rời hoặc xóa couple. |
| `src/stores/useGameStore.ts` | HIGH | Guard `!channelSubscribed` trong `flushTrack()`; reset `lastKnownPresence` & `lastPosBroadcastAt` khi `unsubscribeRealtime()`; gọi `clearLatestWorldSnapshot()` ở `SIGNED_OUT`, `signOut`, `deleteCoupleSpace`, `leaveCoupleSpace`, `couples` DELETE, `couple_members` self-left | Ngăn gửi `track()` trên kênh chưa subscribe và ngăn rò rỉ vị trí/snapshot giữa 2 tài khoản trên cùng thiết bị. |
| `src/stores/useGameStore.ts` | HIGH | Thêm `partnerStaleTimer` (`45s`) kiểm tra `channel.presenceState()` | Tránh hiển thị `partnerOnline` giả khi mất mạng đột ngột và rớt sự kiện `presence:leave`. |
| `src/stores/useGameStore.ts` | HIGH | Lọc `mut.coupleId !== activeCoupleId` trong `flushOfflineQueue()`; toast & set `syncStatus: 'error'` khi thao tác queue bị server từ chối ngay lần đầu | Cô lập hàng đợi theo cả couple và không ẩn lỗi đồng bộ. |
| `src/stores/useGameStore.ts` | MEDIUM | Lưu kèm `last_user_id` trong `createCoupleSpace()` & `joinByInviteCode()` | Đồng nhất metadata sở hữu cache IndexedDB. |
| `src/stores/useGameStore.ts` | MEDIUM | Thay `Date.parse()` bằng `parseServerUtcMs()` ở sort thông báo Realtime & `startFishingSession` | Tránh lệch -7 giờ với chuỗi UTC naive tại Việt Nam (UTC+7). |
| `src/components/common/AppChrome.tsx` | HIGH | Hiển thị rõ trạng thái `Lỗi đồng bộ` / `X lỗi` khi `syncStatus === 'error'` trong `TopHeader` | Đảm bảo hiển thị trung thực 4 trạng thái: Trực tuyến / Ngoại tuyến / Đang đồng bộ / Lỗi đồng bộ. |
| `src/lib/notifications.ts` | MEDIUM | Thay `Date.parse(iso)` bằng `parseServerUtcMs(iso)` trong `formatRelativeTimeVi()` | Chuẩn hóa hiển thị thời gian tương đối cho timestamp PostgreSQL UTC. |
| `src/components/common/SettingsModal.tsx` | MEDIUM | Thay `Date.parse()` bằng `parseServerUtcMs()` khi sắp xếp thông báo trong `NotificationsModal` | Tránh sai thứ tự khi trộn timestamp có/không có offset. |
| `src/game/core/catalogV3.ts` | MEDIUM | Thay `Date.parse()` bằng `parseServerUtcMs()` trong `buildFactoryRuntimeStates()` | Đảm bảo thứ tự hàng đợi nhà máy chính xác giữa timestamp naive và offset UTC. |
| `src/sw.ts` | MEDIUM | Giới hạn `CacheFirst` ảnh (`tg-images-v1`) chỉ áp dụng cho same-origin (`url.origin === self.location.origin`) | Tránh cache dài hạn ảnh cross-origin riêng tư (ví dụ signed URL Supabase Storage). |
| `src/game/scenes/YardScene.ts` | MEDIUM | Gọi `leaveTeaDate(true)` khi `pagehide` hoặc `onShutdown()` lúc đang `active`/`inviting`, reset trạng thái `teaDate` | Tránh treo buổi tiệc trà đôi trên máy đối phương khi chuyển scene hoặc đóng/background app. |
| `src/lib/supabase.ts` | LOW | Cập nhật gợi ý thiếu RPC từ `0010 – 0020` lên `0010 – 0023` | Khớp đúng 23 migrations hiện có. |
| `src/game/ui/GameWorldScreen.tsx` | MEDIUM | Thêm `aria-label` và `title` cho nút `Tắm` / `Câu cá` ở chế độ mobile hẹp | Sửa lỗi accessibility mobile và làm rõ tên điều khiển (khi chỉ hiển thị icon + số lượt), đồng thời sửa fail E2E `hayday-overhaul.spec.ts` trên Android/iOS. |
| `public/boot-watchdog.js`, `index.html`, `public/_headers` | MEDIUM | Tách inline watchdog script ra file tĩnh `public/boot-watchdog.js` (`Cache-Control: no-cache`) và siết CSP `script-src 'self'` (bỏ `'unsafe-inline'` & `'unsafe-eval'`) | Tăng bảo mật XSS trên Cloudflare Pages; đã xác minh `0` CSP violations với Phaser 4.3.0. |

## 2. Kiểm thử bổ sung & cập nhật
- **Mới:** `tests/unit/phase1Stabilization.test.ts` (9 unit tests bao phủ `clearLatestWorldSnapshot`, `parseServerUtcMs` cho notification/factory queue, IndexedDB `ownerUserId`/`coupleId`/`lastError`, `formatErrorVi` `0023`, SW same-origin cache, guard `useGameStore`, `TopHeader` `Lỗi đồng bộ`, và CSP `script-src 'self'` + `boot-watchdog.js`).
- **Cập nhật:** `tests/unit/preMajorAuditRegression.test.ts` — cập nhật assertion từ `0020` lên `0023` cho khớp thông báo mới trong `src/lib/supabase.ts`.
- **Đã chạy live Production QA (`npm run test:e2e:live`):** **3/3 suites PASS** (`35/35` bước) với 2 tài khoản test thật, `0` lỗi console/page/HTTP/asset/realtime.
- **Đã kiểm toán chỉ đọc Supabase Production (`ftfdsfxygqdesyfadjib`):** `23/23` migrations, `38/38` RLS, `0` grant thừa, `21/21` Realtime, `5/5` `REPLICA IDENTITY FULL`, `pg_cron`/`pg_net`/`send-push` ACTIVE, `push_deliveries`: `sent=341`, `skipped=1185`, `failed=0`, `dead=0`.

## 3. Tài liệu đã chuẩn hóa / tạo mới
- Cập nhật `AGENTS.md` (chuyển sang quy trình an toàn, **không** auto-push Production, quy trình migration 6 bước).
- Cập nhật `PROJECT_STATUS.md`.
- Tạo mới:
  - `docs/PHASE_1_AUDIT.md`
  - `docs/PHASE_1_DATABASE_AUDIT.md`
  - `docs/PHASE_1_DEVICE_QA.md`
  - `docs/PHASE_1_CHANGELOG.md`

## 4. Thay đổi KHÔNG thực hiện (bảo toàn phạm vi & an toàn)
- Không chạy migration, không sửa dữ liệu, không deploy lên Supabase Production hay Cloudflare Pages.
- Không thay đổi kiến trúc Pure 2D / Phaser 4.3.0 / React 19 / Zustand / IndexedDB / PWA.
- Không chạm vào 8 ảnh đã sửa trong `reports/couple-world/` và file `reports.zip`.
- Không tự ý commit hoặc push GitHub.
