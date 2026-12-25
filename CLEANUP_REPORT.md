# CLEANUP_REPORT — Together Garden (`CoupleGame`)

**Ngày kiểm toán:** 2026-12-26  
**Thư mục dự án:** `d:\Couple`  
**Repository GitHub:** `https://github.com/HuynhMinhThang-Mun/CoupleGame.git`  
**Backup an toàn (ngoài repository):** `d:\Couple_cleanup_backup_20261226\` (`26` file, `13.29 MB` — không chứa `.env*` hay secret)

---

## 1. Project Overview

| Hạng mục | Giá trị đã xác minh |
| :--- | :--- |
| **Branch hiện tại** | `main` (giữ nguyên, không chuyển branch) |
| **Local HEAD** | `8880fc6` — `fix(placement,decor): update DB bounds to 2560x1760 & fix PC/PWA layout UX` |
| **Remote HEAD (`origin/main`)** | `8880fc67c70a8a19f5463ce718e42cbb705b9996` |
| **Trạng thái đồng bộ Git** | `0 ahead / 0 behind` (`main` khớp hoàn toàn với `origin/main`) |
| **Kiến trúc tổng quan** | React 19 + TypeScript 5.7 + Vite 6 + Tailwind CSS 4 + Phaser 4.3.0 (2D world) + Zustand 5 + IndexedDB (`idb`) + `vite-plugin-pwa` (`injectManifest` với `src/sw.ts`) + Supabase (PostgreSQL, Auth, Realtime, Edge Functions) + Capacitor-ready (`src/platform/adapter.ts`) |
| **Kiểm thử** | Vitest (`tests/unit/`, 13 files / 100 tests), SQL static security check (`scripts/verify-sql-schema.mjs`), Playwright E2E (`tests/e2e/`, 5 spec files) |
| **Worktree phụ (không đụng tới)** | `D:/Couple-2.5d` (`feat/2.5d-isometric-world-overhaul`, commit `ecf188b`) |

### Thống kê cấu trúc ban đầu (trước cleanup)

| Thư mục / Nhóm | Số file | Dung lượng (MB) | Ghi chú |
| :--- | ---: | ---: | :--- |
| `node_modules/` | 23,288 | 441.65 | Giữ nguyên |
| `test-results/` | 20 | 13.28 | Screenshot & artifact Playwright (gitignored) |
| `.git/` | 1,206 | 12.88 | Giữ nguyên |
| `dist/` | 117 | 6.36 | Build output (gitignored, build lại sạch) |
| `public/` | 97 | 3.43 | 84 sprites + 5 pet sheets + icons + headers/redirects + `asset-stats.json` |
| `src/` | 50 | 0.95 | React UI, Phaser scenes/world/pets, stores, lib, sw |
| `supabase/` | 32 | 0.59 | 21 migrations + 1 Edge Function (`send-push`) + `.temp/` |
| `package-lock.json` | 1 | 0.30 | Lockfile (có chỉnh sửa uncommitted của dev) |
| `scripts/` | 17 | 0.24 | Asset pipeline, SQL checks, và `scripts/staging/*` (untracked của dev) |
| `docs/` | 32 | 0.23 | Tài liệu kiến trúc & lịch sử các đợt audit |
| `tests/` | 18 | 0.11 | 13 unit tests + 5 E2E specs |
| Các file root còn lại | 21 | ~0.07 | Config, docs, `.env*` |

- **Kiểm tra file trùng lặp chính xác (SHA-256 trên toàn bộ 288 file ngoài `node_modules/`, `.git/`, `dist/`):** **0 cặp trùng lặp**.

---

## 2. Cleanup Summary

| Chỉ số | Trước cleanup | Sau cleanup* | Thay đổi |
| :--- | ---: | ---: | ---: |
| **Tổng số file** (gồm `node_modules/` & `.git/`) | 24,899 | 24,876 | `-23` |
| **Tổng số thư mục** (gồm `node_modules/` & `.git/`) | 2,822 | 2,820 | `-2` |
| **Project files** (loại trừ `node_modules/` & `.git/`) | 405 | 382 | `-23` |
| **Project dirs** (loại trừ `node_modules/` & `.git/`) | 49 | 47 | `-2` |
| **File trong `dist/`** | 117 | 116 | `-1` (`prop_trough.png`) |
| **File source đã sửa để dọn tham chiếu chết** | — | 1 | `src/game/scenes/PreloadScene.ts` (-1 dòng) |
| **Dependency đã gỡ** | — | **0** | Tất cả 32 deps/devDeps đều đang được sử dụng |
| **Asset trùng lặp SHA-256** | 0 | 0 | Không có asset trùng nội dung |
| **Asset không sử dụng đã xóa** | 1 | 0 | `public/game-assets/sprites/prop_trough.png` |
| **Dung lượng đã giải phóng thực tế** | — | **~13.28 MB** | Chủ yếu từ `test-results/` (`13.28 MB`); `tsconfig.tsbuildinfo` (`1.6 KB`) được tạo lại khi build |
| **Dung lượng backup** | — | **13.29 MB** | `d:\Couple_cleanup_backup_20261226\` (26 file gồm bản sao dự phòng & manifest) |

*\*Số liệu đo trước khi ghi thêm file báo cáo `CLEANUP_REPORT.md` này.*

---

## 3. Deleted Files (GROUP A — Đã sao lưu & xác minh an toàn)

| Đường dẫn | Loại | Dung lượng | Lý do xóa | Bằng chứng xác nhận không sử dụng |
| :--- | :--- | ---: | :--- | :--- |
| `src/game/core/localProgress.ts` | Source (dead code) | 1.5 KB | Mã fallback cũ từ v0.3.0, đã được đánh dấu `BUG-CLEAN-01` trong tài liệu audit | 0 import, 0 reference trong toàn bộ `src/`, `tests/`, `scripts/`, config; unreachable từ `main.tsx` / `sw.ts` / `setup.ts`; đã được xác nhận trong `docs/audit-pre-major-update/BUG_TRACKER.md`, `FULL_AUDIT_REPORT.md`, `DATA_SAFETY_REPORT.md`, `REMAINING_ISSUES.md` |
| `public/game-assets/sprites/prop_trough.png` | Game asset (unused sprite) | 1.2 KB | Sprite máng ăn cũ bị bỏ lại sau v0.6 Hay Day overhaul (`a9bda4a`) | `git grep -n prop_trough` chỉ ra 3 nơi: `PreloadScene.ts:23` (đã xóa dòng preload), `asset-stats.json`, `generate-v3-assets.mjs`. 0 tham chiếu runtime trong scene/config/component/test |
| `test-results/` (20 files, 2 dirs) | Test artifacts (gitignored) | 13.28 MB | Screenshot & `.last-run.json` sinh tự động từ lần chạy Playwright cũ | Gitignored; tái tạo hoàn toàn khi chạy `npm run test:e2e`. *(Cũng đã dọn lại thư mục `test-results/` 13.41 MB sinh ra sau lượt verify E2E)* |
| `tsconfig.tsbuildinfo` | Build cache (gitignored) | 1.6 KB | Cache biên dịch incremental của TypeScript | Gitignored; tự động tái tạo bởi `tsc -b` trong `npm run build` |
| `dist/` (trước khi rebuild) | Build output (gitignored) | 6.36 MB | Dọn output cũ để đảm bảo không sót `prop_trough.png` trước khi build mới | Đã tái tạo hoàn toàn sạch qua `npm run verify` (`116` file, `6.36 MB`) |

**Chỉnh sửa liên quan:**
- `src/game/scenes/PreloadScene.ts`: Xóa 1 dòng dead preload `['prop_trough', './game-assets/sprites/prop_trough.png']` để tránh tải tài nguyên đã xóa (0 lỗi 404).

**Bản sao lưu đầy đủ trước khi xóa:** `d:\Couple_cleanup_backup_20261226\` (gồm `backup-manifest.csv`, `git-status-before.txt`, và `PreloadScene.ts.bak`).

---

## 4. Retained Files (GROUP B / C / D)

### GROUP B — Nghi vấn lỗi thời/ít dùng nhưng giữ lại để an toàn

| Mục | Lý do giữ lại | Khuyến nghị |
| :--- | :--- | :--- |
| `scripts/generate-v3-assets.mjs` | Không có file code nào import, nhưng vẫn là script gốc sinh ~11 sprite đang dùng (`prop_sponge`, `prop_rubber_duck`, `prop_bobber`, `fish_*`, `deco_swing`, `fx_fish_alert`, …) | Giữ làm asset pipeline; có thể tách/ghi chú phần sprite đã thay thế ở lần refactor art |
| `scripts/process-v3-ai-assets.mjs` | Chứa đường dẫn artifact cũ (`C:\Users\minht\.gemini\antigravity\brain\168db19b-...`), không có script nào gọi | Giữ làm tư liệu tái lập pipeline cutout RGBA v0.3.0; cân nhắc chuyển sang nhận CLI arg bắt buộc |
| `scripts/qa-screenshot.mjs` | Script QA thủ công v0.3.0, đã được thay thế phần lớn bởi `tests/e2e/*.spec.ts` nhưng còn tham chiếu trong `CHANGELOG.md` | Giữ lại; cân nhắc gỡ khi xác nhận không ai còn dùng thủ công |
| `public/game-assets/asset-stats.json` | File thống kê **đã cũ** (thiếu asset v0.4–v0.9 và ghi sai kích thước cho asset đã vẽ lại như `prop_picnic`, `deco_fruit_tree`, `factory_windmill_sails`), nhưng còn được 4 script đọc/ghi | Giữ lại để không phá vỡ script; nên cập nhật/regen hoặc chuyển sang `scripts/` thay vì `public/` (để khỏi ship vào `dist/`) |
| Export chưa được gọi bên ngoài trong `src/` | Gồm `getActiveGame` (`GameEngine.ts`), `trySetOrientationLock` (`useViewportLayout.ts`), `FISHING_ROD_ITEM_ID` & `BATH_SPONGE_ITEM_ID` (`economyConfig.ts`), `WorldSceneKey` (`types.ts`), và **`DECORATION_TEXTURE_MAP` (`worldConfig.ts`)** — lưu ý `DECORATION_TEXTURE_MAP` có key `prop_rug_heart` không tồn tại trên đĩa | Giữ để hạn chế chỉnh sửa không cần thiết; đợt refactor tiếp theo có thể dọn `DECORATION_TEXTURE_MAP` và dùng lại `FISHING_ROD_ITEM_ID`/`BATH_SPONGE_ITEM_ID` thay cho string literal |
| Các thư mục lịch sử trong `docs/` (`audit-v0.5/`, `audit-v0.5.1/`, `audit-pre-major-update/`, `qa-live-audit/`, `PROJECT_AUDIT.md`, …) | Hồ sơ kiểm toán & truy vết quyết định cũ, 0 ảnh hưởng runtime | Giữ nguyên |

### GROUP C — Xác nhận đang sử dụng (giữ nguyên)
- **83 sprite PNG** trong `public/game-assets/sprites/` + **5 pet sprite sheet** trong `public/game-assets/pets/`: toàn bộ đều khớp 1-1 với `PreloadScene.ts`, `petAssetRegistry.ts` và đang có tham chiếu runtime (bao gồm fallback `plot_dry`/`plot_wet`/`plot_locked` trong `YardScene.ts`).
- `public/icons/*`, `public/favicon.svg`, `public/_headers`, `public/_redirects`.
- **Dependencies (`package.json`):** Toàn bộ `dependencies` và `devDependencies` đều hợp lệ — `workbox-window` là `peerDependency` bắt buộc của `vite-plugin-pwa` và được Vite bundle thực tế thành `dist/assets/workbox-window.prod.es5-BBnX5xw4.js` (dùng bởi `useRegisterSW` trong `src/components/common/AppChrome.tsx`). `@types/node`, `@types/react`, `@types/react-dom`, `typescript` phục vụ typechecking.
- `vite.config.ts`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `capacitor.config.ts`, và toàn bộ `tests/`.

### GROUP D — Bảo vệ tuyệt đối (không chạm tới)
- `.env.example`, `.env.local`, `.env.staging.example`, `.env.staging.local`.
- Toàn bộ **21 Supabase migrations** (`supabase/migrations/20261222000001` .. `20261226000021`).
- Supabase Edge Function (`supabase/functions/send-push/index.ts`, `helpers.ts`).
- `supabase/.temp/*` (CLI state cục bộ).
- `AGENTS.md`.
- **12 thay đổi local chưa commit của developer** (giữ nguyên 100%, không chỉnh sửa/xóa):
  - Modified: `.gitignore`, `package-lock.json`, `package.json`, `playwright.config.ts`, `tests/unit/supabaseUrl.test.ts`
  - Untracked: `.env.staging.example`, `playwright.live.config.ts`, `scripts/staging/run-local-pg-tests.mjs`, `scripts/staging/run-remote-audit.mjs`, `scripts/staging/run-staging-e2e.mjs`, `scripts/staging/run-staging-full.mjs`, `tests/e2e/live-smoke.spec.ts`
  - *(Các devDeps `pg`, `@types/pg`, `embedded-postgres` phục vụ trực tiếp cho `scripts/staging/*` của dev nên được bảo vệ nguyên vẹn.)*

---

## 5. GitHub Comparison

| Nhánh | Local Commit | Remote Commit | So với `main` (only main / only branch) | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| **`main`** *(active)* | `8880fc6` | `8880fc6` | — | Đồng bộ (`0 ahead / 0 behind`) |
| `audit/pre-major-update-stabilization` | `9760a27` | `9760a27` | `10 / 0` | Đã merge hoàn toàn vào `main` |
| `audit/v0.5-stabilization` | `428c4d0` | `73f8bc8` | `27 / 0` | Local ahead 1 so với remote branch của nó, nhưng `428c4d0` **đã có trong `main`** |
| `backup/pre-phaser-v1` | `4fb8353` | `4fb8353` | `38 / 0` | Đã merge vào `main` |
| `feat/2.5d-isometric-world-overhaul` *(worktree `D:/Couple-2.5d`)* | `ecf188b` | `ecf188b` | `8 / 5` | **5 commit riêng** chưa merge vào `main` |
| `feat/notification-engine-background` | `2a386fc` | `2a386fc` | `13 / 0` | Đã merge vào `main` |
| `feat/phaser-2d-world` | `81ed808` | `81ed808` | `37 / 0` | Đã merge vào `main` |
| `feat/v0.6-hayday-overhaul` | `abcc368` | `abcc368` | `21 / 0` | Đã merge vào `main` |
| `feature/responsive-mobile-portrait-landscape` | `aa0c576` | `aa0c576` | `18 / 0` | Đã merge vào `main` |
| `fix/live-gameplay-audit` | `15e5354` | `15e5354` | `5 / 0` | Đã merge vào `main` |
| `fix/v0.5-audit-remediation` | `7069081` | `7069081` | `26 / 0` | Đã merge vào `main` |

- **File chỉ có ở local (untracked, chưa push):** 7 file staging/live test harness liệt kê ở mục GROUP D + file báo cáo mới `CLEANUP_REPORT.md`.
- **Thay đổi chưa push (working tree):** 5 file modified có sẵn của developer + 3 file tác động bởi cleanup (`localProgress.ts` deleted, `prop_trough.png` deleted, `PreloadScene.ts` modified).
- **File chỉ có trên GitHub:** Không có (`main` và `origin/main` trùng commit `8880fc6`).
- **Nguy cơ xung đột:** Thấp. Không có divergent commit giữa `main` và `origin/main`; cần lưu ý tách riêng commit cleanup và commit bộ công cụ staging/live test khi developer quyết định commit/push.

---

## 6. Verification Results

| Lệnh / Hạng mục kiểm tra | Trạng thái | Chi tiết thực tế |
| :--- | :---: | :--- |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | 0 lỗi TypeScript |
| `npm run test:sql` (`verify-sql-schema.mjs`) | **PASS** | `38 tables, 38 RLS-enabled, 21 migrations, 0 secret leaks` |
| `npm run test` (`vitest run`) | **PASS** | `13 passed (13)` test files, `100 passed (100)` tests |
| `npm run build` (`tsc -b && vite build`) | **PASS** | `1683 modules transformed`, built in `5.03s`, PWA `dist/sw.js` precache `117 entries (6465.75 KiB)` |
| `npm run verify` (chạy tổng hợp 4 lệnh trên) | **PASS** | Exit code `0` (`16s`) |
| `npm run test:e2e` (`playwright test`) | **PASS** | `17 passed, 4 skipped, 0 failed` (`36.6s`) trên `mobile-android`, `mobile-ios`, `desktop-chrome` — 0 lỗi console, manifest/PWA icons hợp lệ, Phaser scenes khởi tạo tốt, Farm/Orders/Truck/Factory/House/Responsive hoạt động ổn định *(4 skip là 2 desktop-only responsive tests được skip chủ đích trên 2 profile mobile)* |
| `npm run test:e2e:live` / staging DB tests | **SKIPPED** | Không chạy để tránh chạm môi trường live/staging/production theo yêu cầu |
| Push GitHub / Deploy / Migration | **SKIPPED** | Không thực hiện theo yêu cầu |

*(Lưu ý không phải lỗi: Vite cảnh báo chunk `phaser` lớn hơn `500 kB` — `1,950.95 kB` / gzip `441.06 kB`, đây là hành vi bình thường đã được tách `manualChunks`.)*

---

## 7. Final Assessment

- **Độ sạch codebase:** Rất tốt. Dự án không có asset trùng lặp SHA-256, không có dependency thừa, không có file tạm/backup trôi nổi trong `src/`, toàn bộ 83 sprite và 5 pet sheet đều được sử dụng thực tế, `typecheck` + `test:sql` + `100/100` unit tests + `build` + `17/17` E2E tests đều **PASS** sau khi dọn dẹp.
- **Vấn đề tồn đọng nhỏ (đề xuất xử lý ở PR riêng):**
  1. `public/game-assets/asset-stats.json` đang lỗi thời và bị đóng gói vào `dist/` (`9.2 KB`) dù chỉ phục vụ script nội bộ — nên chuyển sang `scripts/` hoặc cập nhật tự động.
  2. `DECORATION_TEXTURE_MAP` trong `src/game/core/worldConfig.ts` không còn được dùng và tham chiếu `prop_rug_heart` không tồn tại.
  3. `FISHING_ROD_ITEM_ID` / `BATH_SPONGE_ITEM_ID` trong `economyConfig.ts` đã export nhưng `GameArt.tsx`/`demoWorld.ts` vẫn dùng string literal.
  4. `scripts/process-v3-ai-assets.mjs` có hardcoded đường dẫn artifact cũ.
  5. Khi hoàn tất công việc, developer có thể review và commit riêng bộ local PG/live test harness (`scripts/staging/run-local-pg-tests.mjs`, `scripts/staging/run-remote-audit.mjs`, `playwright.live.config.ts`, `tests/e2e/live-smoke.spec.ts`, `package.json`, `package-lock.json`, `playwright.config.ts`, `.gitignore`, `tests/unit/supabaseUrl.test.ts`) và riêng diff cleanup (`localProgress.ts`, `prop_trough.png`, `PreloadScene.ts`, `CLEANUP_REPORT.md`).

---

## 8. Follow-up Cleanup (Option 1 — Production-Only, 2026-12-26)

Theo xác nhận của chủ dự án (chỉ làm việc trên `main` và Production):

- **Đã sao lưu & xóa 3 file Staging-only** (backup tại `d:\Couple_cleanup_backup_20261226\staging-only\`):
  - `.env.staging.example`
  - `scripts/staging/run-staging-full.mjs`
  - `scripts/staging/run-staging-e2e.mjs`
- **Đã cập nhật `package.json`:** Gỡ 2 script `test:pg:staging` và `test:e2e:staging` (backup tại `package.json.bak`).
- **Đã giữ nguyên:** `tests/unit/supabaseUrl.test.ts`, `.gitignore`, `playwright.config.ts`, `playwright.live.config.ts`, `tests/e2e/live-smoke.spec.ts`, `scripts/staging/run-local-pg-tests.mjs`, `scripts/staging/run-remote-audit.mjs`, và các devDeps `pg`, `@types/pg`, `embedded-postgres` (còn dùng cho test PG local & audit read-only).
- **Không chạm tới:** `.env.staging.local` (gitignored, không đọc nội dung).
