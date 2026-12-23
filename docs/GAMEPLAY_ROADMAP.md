# GAMEPLAY ROADMAP — COUPLEGAME (Hay Day-Inspired Couple Farm Simulator)

> Phiên bản hiện tại: **v0.8.0-alpha — 2.5D Isometric World Overhaul** (nhánh `feat/2.5d-isometric-world-overhaul`, xây trên nền `v0.7.3` `8a6dc20`).
> Xem chi tiết kiến trúc và pipeline tại `docs/2.5D_WORLD_ARCHITECTURE.md`, `docs/2.5D_ASSET_PIPELINE.md`, và `docs/2.5D_QA_REPORT.md`.
> Nguyên tắc: Ưu tiên **1 vòng gameplay nông trại hoàn chỉnh, thật sự lưu server & đồng bộ 2 người** thay vì nhiều UI placeholder.

---

## Milestone 1 — Playable Farm Core (Thực hiện ngay trong đợt v0.4.0)

**Mục tiêu:** Mọi vòng lặp cốt lõi (Trồng trọt → Chăn nuôi → Chế biến đa slot → Đơn hàng xe tải → Kho chung → Câu cá → Trang trí sân vườn) chạy **thật 100%** cả trên **Chế độ Supabase Live** lẫn **Chế độ Demo cục bộ**.

### 1.1 Database Additive Migration (`20261223000007_hayday_farm_core.sql`)
- **Không** DROP/TRUNCATE/RESET bảng cũ, **không** sửa migration cũ.
- Bổ sung vào `public.items` & `public.crops`:
  - 3 loại cây Hay Day kinh điển: **Ngô (`corn`)**, **Đậu Nành (`soybean`)**, **Mía (`sugarcane`)** + hạt giống & nông sản tương ứng.
  - Vật phẩm trung gian & thành phẩm nhà máy: `feed_poultry` (Cám Gà), `feed_cattle` (Cám Bò), `ing_flour` (Bột Mì), `craft_sugar` (Đường Mía), `craft_cheese` (Phô Mai), `craft_butter` (Bơ Thơm), `craft_carrot_juice` (Nước Ép Cà Rốt).
  - 5 món decor sân vườn mới trong `items` (`deco_fountain`, `deco_swing`, `deco_tent`, `deco_flower_bed`, `deco_fruit_tree`) để lưu được vào bảng `decorations` hiện có.
  - 8 loài cá (`fish_ro_hong`..`fish_rong_sakura`) trong `items` hoặc bảng sưu tập cá.
- Thêm **2 bảng mới** (100% bật RLS + `is_couple_member` + `supabase_realtime`):
  - `public.farm_factories`: lưu trạng thái xây dựng (`is_built`), cấp độ (`level`), số slot (`slot_count`, mặc định 2, tối đa 5) và tổng sản lượng cho từng `(couple_id, factory_id)`.
  - `public.factory_jobs`: lưu **hàng đợi sản xuất đa slot** (`status`: `queued` | `processing` | `ready` | `collected`, `started_at`, `ready_at`, `output_item_id`, `output_qty`, `coin_bonus`, `xp_reward`) tính hoàn toàn bằng **UTC server time**.
  - `public.fish_collection`: lưu bộ sưu tập cá chung của hai người (`couple_id`, `fish_id`, `catch_count`, `best_cm`, `last_caught_by`).
- Thêm **5 RPC `SECURITY DEFINER`** (row-level `FOR UPDATE` + `idempotency_keys` + UTC time):
  - `build_factory(p_couple_id, p_factory_id, p_idempotency_key)` — kiểm tra đủ xu, trừ xu atomic, mở khóa nhà máy.
  - `start_factory_job(p_couple_id, p_factory_id, p_recipe_id, p_idempotency_key)` — kiểm tra còn slot trống, trừ nguyên liệu atomic trong kho chung, tự nối tiếp `ready_at` từ job cuối cùng trong hàng đợi (Hay Day queue!).
  - `collect_factory_job(p_job_id, p_idempotency_key)` — kiểm tra `now() >= ready_at`, atomic chuyển `collected`, cộng thành phẩm vào kho chung + cộng xu & XP & tiến độ nhiệm vụ.
  - `record_fish_catch(p_couple_id, p_fish_id, p_size_cm, p_idempotency_key)` — **server tự xác thực loài cá & tính phần thưởng xu/XP** (không tin tiền từ client!), lưu vào `fish_collection`.
  - `place_yard_decor(p_couple_id, p_decor_id, p_slot_index, p_idempotency_key)` — mua hoặc đổi đồ trang trí trên 8 ô sân vườn và lưu thẳng vào bảng `decorations (room='garden')`.
- Cập nhật `get_couple_bootstrap` (backward-compatible, chỉ thêm keys mới `factories`, `factory_jobs`, `fish_collection`).
- Cập nhật `fulfill_order` (giữ nguyên chữ ký, nâng cấp sinh đơn hàng mới phong phú hơn gồm cả cây mới, trứng/sữa/len, bánh mì/phô mai/mứt/đường).

### 1.2 Thế giới 2D Phaser (`YardScene` & `WorldConfig`)
- Thêm **Bảng Đơn Hàng (`order_board`)** & **Xe Tải Giao Hàng (`delivery_truck`)** ở khu giao hàng phía Nam / cạnh Quầy Nông Sản.
- Khi hoàn thành đơn hàng (`engineEvents.emit('truck:deliver')`), **xe tải lăn bánh ra cổng** với khói bụi + tiếng động cơ + cộng tiền bay lên + quay về đón đơn mới!
- Bổ sung sprite hand-shaded mới khớp nét viền `#624030`: `prop_order_board`, `prop_delivery_truck`, `crop_corn`, `crop_soybean`, `crop_sugarcane`, `animal_pig`.
- Sửa `renderPlotState` để hiển thị đủ sprite riêng cho 8+ loại cây (gồm **ngô, đậu nành, mía**) + tiến trình 3 giai đoạn (`mầm → đang lớn → chín`) theo **tỉ lệ phần trăm thời gian sinh trưởng thực tế**.
- Sửa `syncFactories` để hiển thị rõ:
  - Số món đang chờ trong hàng đợi (`2/3`).
  - Trạng thái `Xây`, `Chế biến`, `⏳ 14s`, `Nhận ngay! ✨`.
- Sửa `syncFarmAnimals` để cập nhật chính xác trạng thái hiện tại của `a` (tránh stale closure bug cũ trong callback `GAMEOBJECT_POINTER_UP`!).
- Nâng cấp điều khiển Desktop: hỗ trợ phím **WASD / mũi tên** để lia camera mượt mà ngoài chuột/scroll.

### 1.3 Giao diện HUD & Modals (`GameWorldScreen.tsx` & `FarmScreen.tsx`)
- Đưa toàn bộ vòng lặp farm vào **tầm tay ngay trên màn hình 2D** mà vẫn gọn gàng trên điện thoại:
  - Nút **Đơn hàng (Truck)** kèm badge số đơn có thể giao ngay.
  - Nút **Quầy / Mua sắm** mở modal đa năng: `Cửa hàng hạt`, `Bán nông sản`, `Chuồng trại`, `Đơn hàng`, `Nhà máy`, `Decor vườn`, `Sổ cá`.
  - Khi bấm **Máy sản xuất**: hiển thị **Hàng đợi sản xuất (Queue Slots)** trực quan, nút `Thu hoạch tất cả` khi có món chín, và kiểm tra nguyên liệu thật cả trong chế độ Live.
  - Khi bấm **Ô đất trống**: **Seed Picker** có icon, giá bán, thời gian trồng, số hạt hiện có + nút **Mua nhanh** khi hết hạt!
  - Badge **Đối phương Online / Offline** tinh tế ở HUD.

---

## Milestone 2 — Couple Cooperative World (Tích hợp sâu trong v0.4.x)
- Hai người cùng nhìn thấy thay đổi của `farm_factories`, `factory_jobs`, `fish_collection`, `decorations` Realtime.
- Nhật ký/thông báo khi đối phương vừa giao đơn hàng, thu hoạch cây, xây nhà máy mới hoặc câu được cá hiếm.
- Bổ sung nhiệm vụ nông trại đôi trong `daily_missions` (`fulfill_order`, `craft_factory`, `fish_catch`).
- Giữ trọn vẹn toàn bộ tính năng Couple: Tâm trạng, Hộp thư, Nhật ký, Hỏi đáp đôi, Mini-game Lật Thẻ, Đếm ngày yêu.

---

## Milestone 3 — Farm Expansion (Định hướng tiếp theo)
- Mở rộng thêm vật nuôi **Heo (`pig`)**, **Vịt (`duck`)**, **Dê (`goat`)** xuất hiện trong chuồng 2D với sprite riêng.
- Thêm nâng cấp slot nhà máy bằng Trái Tim (Hearts) hoặc Xu (Coins) — **không pay-to-win**.
- Mở rộng khu vực phía Đông (Mảnh đất vườn hoa/cây ăn trái).
- Thêm bảng kỷ niệm chung (`Shared Memories`) tự động ghi cột mốc (Xây Lò Bánh Mì, Giao 50 Đơn Hàng, Câu Cá Rồng Anh Đào).

---

## Milestone 4 — Polish & Optimization
- Hiệu ứng khói nhà máy, hạt nước khi tưới, bụi đất khi trồng, xu bay + âm thanh hoàn thành đơn hàng.
- Tối ưu texture, pause Phaser loop khi chuyển tab (đã có), hỗ trợ Low Perf Mode cho máy yếu.
- Kiểm thử toàn bộ Desktop Chrome, Mobile Portrait/Landscape, unit test, SQL audit, và Playwright E2E.
