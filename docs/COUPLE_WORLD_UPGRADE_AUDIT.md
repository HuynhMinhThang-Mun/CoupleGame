# AUDIT NÂNG CẤP THẾ GIỚI CẶP ĐÔI — TOGETHER GARDEN

> **Ngày audit:** 2026-12-27  
> **Branch / Commit HEAD:** `main` @ `d78bad279bd8fd2420e6d98c0d509066e6b1424` (`fix(world): display all seeds in scrollable grid on farm tool station tray`)  
> **Trạng thái Git ban đầu:** Sạch đối với source tracked; chỉ có 1 file untracked `reports.zip` (giữ nguyên, không chạm).  
> **Ghi chú đối chiếu tài liệu:** `PROJECT_STATUS.md` dừng ở ngày `2026-12-26` (Pure 2D Polish), **cũ hơn** `CHANGELOG.md` (`2026-12-27`) và các commit `c9e5c7c` → `d78bad2`. Mọi kết luận dưới đây đều được xác minh trực tiếp trên source code HEAD hiện tại.

---

## 1. Bảng Audit Hệ Thống & Tính Năng

Quy ước trạng thái:
- **IMPLEMENTED**: Đã triển khai và xác nhận hoạt động trên HEAD.
- **PARTIAL**: Đã có nền tảng nhưng còn thiếu hoặc có lỗi kỹ thuật/trải nghiệm rõ rệt.
- **MISSING**: Chưa tồn tại trong source code.
- **UNVERIFIED**: Chưa đủ bằng chứng kiểm thử runtime/live.

### A. Couple Avatar & Chuyển Động (Phase 1)

| Tính năng | Trạng thái | File & Thành phần | Cách hoạt động hiện tại | Vấn đề thực tế | Hướng cải tiến | Sửa code? |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **Avatar Chibi 2D & 6 Palette** | **IMPLEMENTED** (cải tiến mỹ thuật) | `src/game/avatars/CoupleAvatarEntity.ts`, `src/game/avatars/coupleAvatarCatalog.ts` (`AVATAR_PALETTES`, `COUPLE_EMOTE_META`) | Render bằng Phaser Graphics + ellipses cho 6 loại tai (`bunny`, `bear`, `cat`, `dog`, `fox`, `panda`), khăn cổ, tim ngực, má hồng, nameplate, emote bubble, breathing & walk bobbing. Đã fix crash `nameplate` trước `redrawCharacter` (`6f31fe1`). | Nét viền/ánh sáng còn phẳng nhẹ so với sprite vẽ tay `house_exterior`/pet; chưa có chớp mắt tự nhiên, chưa có hào quang đèn lồng vào ban đêm, chưa có tư thế ngồi (`sit`) khi thưởng trà đôi. | Nâng cấp trực tiếp bên trong `CoupleAvatarEntity` (giữ API/class cũ): thêm chớp mắt tự nhiên, tóc/tai bóng mềm & shading, hào quang đèn lồng ấm vào SUNSET/NIGHT, tư thế ngồi thư giãn (`setSeated`) và tối ưu hiệu ứng bụi bước chân. | Có |
| **A* Pathfinding & Collision cho Avatar** | **MISSING** (di chuyển thẳng) | `CoupleAvatarEntity.ts` (`walkTo`, `tick`), `YardScene.ts` (`setupInput`, `buildCoupleAvatars`), `HouseScene.ts` (`setupInput`), `NavigationGrid.ts` | `walkTo(x, y)` đi theo **đường thẳng** trực tiếp tới đích, chỉ `Clamp` trong biên map. Không dùng `NavigationGrid` có sẵn của `YardScene`/`HouseScene`. | Nhân vật đi xuyên qua nhà chính, hồ sen, hàng rào, chuồng trại, nhà máy, nội thất. | Tích hợp trực tiếp `NavigationGrid.findPath()` (A* 8 hướng đã có sẵn) vào `CoupleAvatarEntity` thông qua `setNavGrid()` + `walkTo()` có fallback ô đi được gần nhất. | Có |
| **Y-based Depth Sorting cho Avatar** | **IMPLEMENTED** | `CoupleAvatarEntity.ts` (`this.setDepth(this.y)`), `YardScene.ts`, `HouseScene.ts` | Depth cập nhật theo tọa độ `y` khi khởi tạo và mỗi frame khi di chuyển. | Cần kiểm tra khi ngồi tại `picnic_table` để avatar hiển thị tự nhiên bên cạnh/sau mặt bàn. | Giữ Y-based depth, hỗ trợ depth offset nhẹ khi ngồi ghế tại bàn trà. | Có (nhẹ) |
| **Đồng bộ Realtime Presence & Emote** | **PARTIAL** | `src/stores/useGameStore.ts` (`broadcastPresence`, `broadcastCoupleEmote`, `subscribeRealtime`), `YardScene.ts`, `HouseScene.ts`, `src/game/core/types.ts` | Kênh `couple-world:<coupleId>` dùng Presence (`key: userId`) và Broadcast (`couple_emote`, `pet_move`). Đã có chuyển đổi điều khiển Chibi/Pet (`986ce50`, `b30eeef`). | `HouseScene.ts` gửi `presence:update` không có throttle; `RemotePresenceState` chưa có `seq` để chặn gói tin đến sai thứ tự; khi partner teleport/xa (>420px) vẫn đi bộ xuyên map; `partnerAvatar` chưa tự pathfind A* khi nhận vị trí mới; `lastKnownPresence` có thể mất state sau reconnect. | Thêm `seq` + `isMoving` + `sittingAt` vào `RemotePresenceState`, throttle đồng đều `450ms` (Yard & House), chặn gói tin cũ (`seq`/`updatedAt`), snap khi khoảng cách >420px và A* khi gần, giữ `lastPresenceRef` khi reconnect. | Có |
| **6 Emote cơ bản (`wave`, `heart`, `hug`, `kiss`, `blossom`, `cheer`) & Proximity Heart** | **IMPLEMENTED** | `CoupleAvatarEntity.ts` (`playEmote`), `coupleAvatarCatalog.ts`, `YardScene.ts`, `HouseScene.ts`, `GameWorldScreen.tsx` | Đã có đủ 6 emote, bong bóng cảm xúc, particle burst, dây tim nối khi đứng gần (`< 125px`), duo burst khi 2 người đồng điệu trong 5s. | Không được xây lại. Chỉ cần đảm bảo giữ nguyên toàn bộ API và hành vi. | Giữ nguyên, kiểm thử regression. | Không |

### B. Twilight & Dynamic Day/Night World (Phase 2)

| Tính năng | Trạng thái | File & Thành phần | Cách hoạt động hiện tại | Vấn đề thực tế | Hướng cải tiến | Sửa code? |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **Twilight Overlay & Glow Points** | **PARTIAL** | `YardScene.ts` (`twilightOverlay`, `buildTwilightGlows`), `HouseScene.ts` (`warmOverlay`), `GameWorldScreen.tsx` (`settings:theme`) | Có 1 lớp phủ màu xanh đậm phủ toàn sân (`2560×1760`) và 7 quầng sáng ấm. | **1.** Chỉ bật khi bật **Dark Mode giao diện** (`settings:theme`), không phải chu kỳ ngày đêm thật.<br>**2.** Tọa độ 7 `glowSpots` trong `YardScene.ts:429-436` bị **lỗi thời** từ bản đồ cũ `2000×1360` (`house_main` ở `588,392` thay vì `690,425`, nhà máy ở `1216..1824,725` thay vì động theo `worldBuildings`). | Nâng cấp `twilightOverlay` + `twilightGlows` + `warmOverlay` thành hệ thống ánh sáng theo **chu kỳ thời gian thực** `MORNING`/`DAY`/`SUNSET`/`NIGHT`. Cập nhật nguồn sáng ấm động theo vị trí thật của `house_main`, `deco_lantern_garden`, `picnic_table`, `market_stall`, `order_board`, **từng `buildingVisuals` nhà máy** và hào quang đèn lồng cạnh avatar. | Có |
| **Chu kỳ Ngày / Đêm 4 giai đoạn (`MORNING`, `DAY`, `SUNSET`, `NIGHT`)** | **MISSING** | Chưa có module thời gian thế giới | Không tồn tại chu kỳ tự động theo thời gian thực đồng bộ. | Hai người dùng giao diện Dark/Light khác nhau thấy 2 môi trường khác nhau; ban ngày luôn tĩnh. | Tạo `src/game/world/WorldTimeCycle.ts` thuần TypeScript, tính xác định từ `getServerNowMs()` (không ghi DB mỗi frame, không ảnh hưởng crop/energy/economy, độc lập với Dark Mode UI). Hỗ trợ override dev/QA (`?worldTime=...`). Thêm đom đóm đêm, phản chiếu trăng/hoàng hôn hồ sen, sao lấp lánh nhẹ, ánh nắng cửa sổ `HouseScene` và âm thanh chuyển buổi dịu. | Có |
| **Độc lập giữa UI Dark Mode và Thời gian thế giới** | **MISSING** | `GameWorldScreen.tsx:415-424`, `YardScene.ts:2380`, `HouseScene.ts:713` | `settings:theme` điều khiển thẳng `twilightOverlay.fillAlpha`. | Vi phạm trải nghiệm: người bật Dark Mode ban ngày thấy sân tối thui, người bật Light Mode ban đêm không bao giờ thấy hoàng hôn/đêm. | Tách hoàn toàn: `WorldTimeCycle` điều khiển ánh sáng môi trường 2D; `settings:theme` chỉ áp dụng tinh chỉnh viền độ dịu rất nhẹ để không chói mắt nếu cần, không ghi đè pha ngày/đêm. | Có |

### C. Co-op Gameplay Thực Chất (Phase 3)

| Tính năng | Trạng thái | File & Thành phần | Cách hoạt động hiện tại | Vấn đề thực tế | Hướng cải tiến | Sửa code? |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **Shared Farm, Shared Pets, Shared Home, Couple Space, Synergy tưới cây** | **IMPLEMENTED** | `useGameStore.ts`, `YardScene.ts`, `HouseScene.ts`, `CoupleScreen.tsx`, `GameWorldScreen.tsx` | Đầy đủ CRUD, Realtime Postgres Changes, thưởng đồng lòng khi tưới hộ (`coop:synergyBurst`), sổ cá chung, kho chung, nhiệm vụ đôi, kỷ niệm chung (`shared_memories`). | Không xây lại. | Giữ nguyên và kiểm thử regression. | Không |
| **Hoạt động chung trực tiếp giữa 2 avatar trong thế giới 2D** | **MISSING** | `YardScene.ts` (`picnic_table`), `worldConfig.ts:183-196` | `picnic_table` (`Bàn trà ngoài trời` có ấm trà & 2 ghế đẩu) hiện chỉ cho thú cưng ngồi (`sit_tea`) hoặc mở modal `Đôi ta`. Chưa có hoạt động đôi có mời/chấp nhận/đồng bộ vòng đời. | Hai avatar mới chỉ đi lại và gửi emote rời rạc, chưa có một hoạt động gắn kết ngay tại vật thể trong thế giới. | Xây dựng **Tiệc Trà Đôi (Co-op Tea Date)** tại `picnic_table` sử dụng chính kênh Realtime `couple-world:<coupleId>` (event `coop_activity`, 0 DB table mới, 0 migration): mời → chấp nhận (auto-expire 25s) → 2 avatar A* tới 2 ghế đối diện → ngồi uống trà có hơi nước ấm & tim bay 12s → hoàn tất / hủy giữa chừng / xử lý disconnect / chống trùng lặp `sessionId`. Hỗ trợ mượt ở cả Demo mode (partner AI tự đi lại chấp nhận). | Có |

### D. Living World & Chiều Sâu 2D (Phase 4)

| Tính năng | Trạng thái | File & Thành phần | Cách hoạt động hiện tại | Vấn đề thực tế | Hướng cải tiến | Sửa code? |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **Sakura petals, oak leaves, butterflies, songbird, cloud shadows, smoke, ripples, fish shadows, sunlight glints, ambient motes, windmill sails, directional shadows, foreground boughs parallax** | **IMPLEMENTED** | `YardScene.ts`, `ShadowSystem.ts`, `FarmTextures.ts`, `TerrainGenerator.ts` | Tất cả đã triển khai đầy đủ trong `YardScene.ts` (có `lowPerfMode` guard). | Không thêm trùng lặp. Chỉ cần đồng bộ bóng mây/glints theo chu kỳ ngày đêm (giảm ánh nắng/cloud shadows ban đêm, thêm đom đóm & ánh trăng). | Tối ưu theo pha `WorldTimeCycle`. | Có (tích hợp) |
| **Gió lay cho cây đang lớn (sprout/growing)** | **PARTIAL** | `YardScene.ts:2723-2790` (`renderPlotState`) | Chỉ cây chín (`rem === 0`) mới lắc lư trong gió; cây mầm và cây đang lớn đứng bất động. | Cảm giác cánh đồng còn hơi tĩnh khi chưa có nhiều cây chín. | Thêm chuyển động gió rất nhẹ, lệch pha theo `plot_index` cho cây `growing` (và cực nhẹ cho `sprout`). | Có |
| **Phản ứng môi trường khi avatar đi ngang qua bụi cây / hoa dại / cây trồng** | **MISSING** | `YardScene.ts` (`update`) | Bụi hoa (`nature_bush`, `nature_flower_cluster`) chỉ lắc định kỳ, không phản hồi khi nhân vật đi qua. | Giảm cảm giác vật lý khi di chuyển trong vườn. | Thêm rustle nhẹ (cooldown per-object 1.8s + tối đa 1 lá/cánh hoa nhỏ) khi avatar bước gần `nature_flower_cluster`/`nature_bush`. Không spam particle. | Có |
| **Đa dạng hoạt ảnh sinh hoạt vật nuôi** | **PARTIAL** | `YardScene.ts:4150-4172` (`update`) | Vật nuôi chỉ trượt tuyến tính tới điểm mới rồi đứng im hoàn toàn (`waitMs`). | Hơi cứng, thiếu cảm giác sống động. | Thêm nhịp thở/gật đầu nhẹ khi đứng yên, nhún nhẹ khi bước đi và co giãn bóng đổ tương ứng. | Có |
| **Ánh sáng cửa sổ & hơi nước bếp trong `HouseScene`** | **PARTIAL** | `HouseScene.ts` (`create`, `update`) | `HouseScene` có ảnh nền tia nắng tĩnh & `warmOverlay` phẳng. Chưa có hào quang đèn mặt trăng (`furn_lamp`) động hay hơi nước nhẹ trên bếp (`furn_kitchen`). | Nội thất ban đêm còn hơi phẳng. | Thêm glow halo mềm quanh `furn_lamp` (bật/tắt theo `lampWarm`), tint nắng cửa sổ dịu theo `WorldTimeCycle` và hơi nước nhẹ từ quầy bếp (không spam). | Có |

### E. Rà Soát Lỗi QA Từ `PRODUCTION_LIVE_PLAYTEST_REPORT.md` (Phase 5)

| BUG ID | Mức độ | Trạng thái trên HEAD `d78bad2` | Bằng chứng trong Source Code | Hành động |
| :--- | :---: | :---: | :--- | :--- |
| **BUG-01** | P2 | **IMPLEMENTED (Đã fix)** | `src/index.css` (`.tg-toast-offset` dùng `bottom: calc(var(--tg-nav-h)...)`), verified by `tests/unit/playtestFixes.test.ts`. | Giữ nguyên & kiểm chứng E2E. |
| **BUG-02** | P2 | **IMPLEMENTED (Đã fix)** | `PetsScreen.tsx:219,628`, `GameWorldScreen.tsx` (`isPetTired`), `YardScene.ts` & `HouseScene.ts` (`computeDisplayPetStats(snapPet).energy < PET_PLAY_MIN_ENERGY`). | Giữ nguyên & kiểm chứng E2E. |
| **BUG-03** | P2 | **IMPLEMENTED (Đã fix)** | `FarmScreen.tsx:560,585,681` hiển thị `FACTORY_CATALOG`, `Chưa xây ({factory.buildCost} xu)`, `formatCountdown(rec.durationSec)`. | Giữ nguyên. |
| **BUG-04** | P2 | **IMPLEMENTED (Đã fix)** | `AffordButton` + `getAffordability()` đã dùng trên `UnifiedFarmShop.tsx`, `HouseScreen.tsx`, `FarmScreen.tsx`, `GameWorldScreen.tsx`. | Giữ nguyên. |
| **BUG-05** | P3 | **IMPLEMENTED (Đã fix)** | `AuthScreen.tsx:82` dùng `radial-gradient(ellipse 90% 80%...)` phủ toàn chiều cao, verified by `phase2DepthHud.test.ts`. | Giữ nguyên. |
| **BUG-06** | P3 | **IMPLEMENTED (Đã fix)** | `GameWorldScreen.tsx:643` gọi `clearToasts()` khi đổi scene; `YardScene`/`HouseScene` dùng `replaceKey: 'mode_edit'`. | Giữ nguyên. |
| **BUG-07** | P3 | **IMPLEMENTED (Đã fix)** | `CoupleScreen.tsx` dùng `grid-cols-2 sm:grid-cols-4` và `w-full text-center leading-tight`. | Giữ nguyên. |
| **BUG-08** | P3 | **PARTIAL / UNVERIFIED** | `YardScene.ts:3972` chỉnh `getIdealZoom()` portrait `0.49`, desktop `0.52`/`0.58`; cần kiểm chứng trực quan trên `390×844` và `360×740` sau nâng cấp. | Kiểm chứng Playwright screenshot. |
| **BUG-09** | P3 | **IMPLEMENTED (Đã fix)** | `src/index.css` giới hạn modal `max-height: min(85vh / 85dvh)` với padding thoáng (`phase2DepthHud.test.ts`). | Giữ nguyên & kiểm chứng screenshot. |
| **BUG-10** | P3 | **IMPLEMENTED (Đã fix)** | `AppChrome.tsx:38` & `SettingsModal.tsx:45` lọc `partner_join_requested` khi couple hoàn chỉnh; `GameArt.tsx` đổi `deco_kitchen_mini: '🧁'`; `GameWorldScreen.tsx` đổi eco button sang `<Leaf />`. | Giữ nguyên. |
| **BUG-11** | P4 | **PARTIAL** | Đã gỡ `RLS`, `UTC máy chủ`, `Xác minh máy chủ`, `khóa cứng 2 thành viên`, `Demo cục bộ`, `Capacitor-ready PWA` trên các màn người chơi; còn kiểm tra nhanh dòng comment/copy ẩn nếu có. | Giữ nguyên, double-check bằng test & grep. |
| **BUG-12** | P4 | **PARTIAL** | Đã có `twilightOverlay` gắn với Dark Mode, nhưng tọa độ `glowSpots` cũ bị lệch và thiếu chu kỳ Ngày/Đêm độc lập. | Xử lý triệt để trong **Phase 2**. |
| **BUG-13** | P4 | **PARTIAL** | Shop đã hợp nhất qua `UnifiedFarmShopContent`; lưới & corner handles đã có trong edit mode; thảm cửa `door_exit` đã căn `y: 704`; nhưng `HouseScreen.tsx` (tab Bài trí) còn kiểm tra trạng thái `Đã có`/`Đã đặt` và `partnerAvatar` cần nâng cấp mỹ thuật + A*. | Xử lý `HouseScreen` badge sở hữu + avatar trong Phase 1 & Phase 5. |

---

## 2. Kết Luận & Kế Hoạch Thực Thi An Toàn

- **Không tạo hệ thống song song**: Nâng cấp trực tiếp `CoupleAvatarEntity.ts`, `twilightOverlay`/`twilightGlows`/`warmOverlay`, kênh Realtime `couple-world:<coupleId>`, và `YardScene.ts`/`HouseScene.ts`.
- **Không migration DB**: Toàn bộ chu kỳ ngày/đêm (`WorldTimeCycle`) và hoạt động Tiệc Trà Đôi (`coop_activity`) hoạt động trên `getServerNowMs()` + Supabase Realtime Broadcast/Presence hiện có (0 bảng mới, 0 RLS thay đổi, 0 tác động kinh tế).
- **Trình tự thực thi**:
  1. **Phase 1**: Nâng cấp `CoupleAvatarEntity.ts` (A* `NavigationGrid`, chớp mắt, shading, lantern glow, pose ngồi, remote `seq`/snap/interpolation) + throttle `presence:update` ở `HouseScene.ts` + đồng bộ profile/disconnect.
  2. **Phase 2**: Thêm `src/game/world/WorldTimeCycle.ts` (`MORNING`, `DAY`, `SUNSET`, `NIGHT` đồng bộ server UTC) + nâng cấp ánh sáng động trên `YardScene.ts` (sửa tọa độ `glowSpots`, gắn glow theo `buildingVisuals` nhà máy & `deco_lantern_garden`, đom đóm đêm, phản chiếu trăng hồ sen, sao nhẹ, lantern quanh avatar) & `HouseScene.ts` (ánh sáng cửa sổ + glow đèn mặt trăng + hơi nước bếp) + badge thời gian nhỏ gọn trong HUD + tách bạch Dark Mode.
  3. **Phase 3**: Triển khai **Tiệc Trà Đôi (`coop_activity`)** tại `picnic_table` có đầy đủ vòng đời mời/chấp nhận/ngồi đôi A*/hơi nước & tim bay/hủy/disconnect/chống trùng lặp trên cả Live và Demo mode.
  4. **Phase 4**: Bổ sung gió lay cây đang lớn, phản ứng bụi hoa/cỏ khi avatar đi qua, nhịp thở/bước đi sinh động cho vật nuôi, kiểm tra depth sorting.
  5. **Phase 5**: Bổ sung badge `Đã có`/`Đang đặt` trong `HouseScreen.tsx` (BUG-13 còn sót) và double-check BUG-08/09/11.
  6. **Phase 6**: Viết unit tests, E2E tests (bao gồm **2 browser contexts** kiểm thử multiplayer/co-op/day-night), chụp ảnh trước/sau, chạy `typecheck`, `test`, `test:sql`, `build`, cập nhật toàn bộ tài liệu, commit & push.
