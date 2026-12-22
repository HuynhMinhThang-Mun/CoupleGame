# Rollback Plan — Migration `20261223000010_independent_review_remediation.sql`

> **QUAN TRỌNG:** Migration `0010` là additive & non-destructive (không xóa bảng, không xóa cột, không xóa dòng).
> Luôn tạo **backup database Staging/Production** trước khi apply.

## 1. Khi nào cần rollback?
- Lỗi cú pháp / quyền truy cập khi apply trên Staging.
- Client cũ (v0.5.0 chưa deploy bản v0.5.1) gọi `record_fish_catch` hoặc `submit_minigame_score` gặp lỗi `DEPRECATED_RPC` (vì lý do bảo mật, migration `0010` cố tình khóa 2 RPC cũ này — **cần deploy client v0.5.1 đồng thời hoặc ngay sau khi apply migration `0010`!**).
- Luồng `pending_confirm` bị chặn ngoài ý muốn trên `CoupleLinkScreen`.

## 2. Thứ tự rollback an toàn (KHÔNG xóa dữ liệu người dùng!)

1. **Rollback frontend trước** (Cloudflare Pages rollback về bản deploy trước `v0.5.1` nếu lỗi UI).
2. **Giữ nguyên 2 bảng mới `fishing_sessions` và `minigame_challenges`** để bảo toàn log audit (không `DROP TABLE` trên Production trừ khi DBA xác nhận không còn dữ liệu cần giữ).
3. **Thu hồi RPC mới (tùy chọn):**
   ```sql
   revoke all on function public.start_fishing_session(uuid, text) from public, anon, authenticated;
   revoke all on function public.reel_fishing_session(uuid, text) from public, anon, authenticated;
   revoke all on function public.cancel_fishing_session(uuid) from public, anon, authenticated;
   revoke all on function public.start_minigame_session(uuid, text, text) from public, anon, authenticated;
   revoke all on function public.flip_memory_pair(uuid, integer, integer) from public, anon, authenticated;
   revoke all on function public.submit_minigame_session(uuid, jsonb, text) from public, anon, authenticated;
   ```
4. **Khôi phục định nghĩa RPC/RLS về phiên bản `0009` (CHỈ dùng tạm thời trong sự cố khẩn cấp):**
   - Chạy lại phần cần thiết từ `supabase/migrations/20261223000009_audit_stabilization.sql` (đã giữ nguyên không sửa đổi).
   - **Lưu ý bảo mật:** Sau khi khôi phục tạm, PHẢI chạy ngay lại bước revoke quyền `PUBLIC` trên các helper nội bộ (`_adjust_couple_economy`, `_adjust_inventory`, v.v.) và lên lịch vá lại lỗi `0010`!
5. **Khôi phục policy RLS về `0002` nếu cần (chỉ khi lỗi xác nhận ghép đôi):**
   - Tham khảo định nghĩa gốc trong `supabase/migrations/20261222000002_rls_security.sql`.
6. **Xác minh sau rollback:**
   - Kiểm tra `has_function_privilege('authenticated', 'public._adjust_couple_economy(uuid,uuid,bigint,bigint,bigint,text,text)', 'execute')` trả `false`.
   - Kiểm tra `SELECT count(*) FROM public.couples`, `pets`, `inventories`, `decorations`, `messages`, `diaries` khớp với snapshot trước khi migrate.
