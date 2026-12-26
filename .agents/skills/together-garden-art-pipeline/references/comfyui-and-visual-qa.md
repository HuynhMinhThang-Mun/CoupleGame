# Reference — ComfyUI Setup (Low-VRAM) & Visual QA

## 1. Local Hardware Profile (Audited)
- **GPU:** NVIDIA GeForce RTX 4050 Laptop GPU — **6141 MiB VRAM (~6 GB)** (`~4.5 GB` free idle)
- **RAM:** 16 GB system RAM
- **Disk:** `D:` >300 GB free, `C:` >180 GB free (install ComfyUI workspace on `D:\ComfyUI` to keep `C:` lean)
- **Constraint:** Do **NOT** auto-download huge models (>6–10 GB) or duplicate checkpoints; do **NOT** call paid cloud APIs without explicit user approval.

## 2. Recommended ComfyUI Low-VRAM Configuration (6 GB)
When installing/launching ComfyUI locally:
- **CLI workspace path:** `comfy set-default "D:\ComfyUI"` (after installing via `comfy install` or Desktop/Portable release).
- **Recommended launch flags for RTX 4050 6 GB:**
  ```powershell
  comfy launch -- --lowvram --preview-method auto
  ```
  - Use `--lowvram` for SDXL / Flux-FP8 quantized / ControlNet + IP-Adapter stacks.
  - Use `--fp8_e4m3fn-unet` or **SD 1.5** (`512×512` → `768×768`) for fast iteration on small props, crops, drops, and 2×2 grids.
  - Always generate **1 image per queue (`batch_size = 1`)** when ControlNet + IP-Adapter are active.
- **Model budget rule:**
  - Keep **1** primary stylized painterly/watercolor checkpoint + **1** optional sepia/cozy LoRA.
  - Add IP-Adapter + 1 lightweight ControlNet (Lineart or Canny) only when generating multi-pose pet sheets.
  - Reuse existing downloaded models — verify `models/checkpoints/` before downloading anything new.
- **Cloud fallback:** If local VRAM/RAM stalls on heavy multi-ControlNet or Flux jobs, report the bottleneck and ask the user before proposing Comfy Cloud MCP or any paid GPU endpoint.

## 3. Comfy MCP Safety Workflow
- Check MCP status & available tools before queueing jobs.
- Keep workflow JSON templates version-controlled (e.g. under `scripts/comfy-workflows/`) with **clean `#FFFFFF` background**, fixed seed for reproducibility, and local output directory pointing to a staging folder (never directly overwriting `public/game-assets/` before inspection!).
- After generation, verify the agent can actually **read and visually inspect** the returned PNG via `read_file` before post-processing.

## 4. Cutout & Post-Processing Scripts (Already in Repo)
- `scripts/process-v10-overhaul-assets.mjs` — Cuts 2×2 watercolor grids into RGBA PNGs using headless Chromium Canvas (`edge-seeded flood-fill`, optional protected `holes`, warm anti-halo de-fringe, tight trim + 4px margin, progressive downscale).
- `scripts/process-game-assets.mjs` — Cuts static sheets and bottom-align packs animated pet sheets using `scripts/asset-sources.json`.
- Always check outputs against **both** transparency checkerboard and `#88bf68` meadow background.

## 5. Visual QA Workflow (Before / After)
Tools available (do not install duplicates):
- **Repo E2E & QA script:** `scripts/qa-screenshot.mjs` + `@playwright/test` (`channel: 'chrome'`, zero extra browser download required).
- **Playwright MCP / Chrome DevTools MCP:** Live interactive inspection, clicking HUD buttons, zooming, console/network error capture, and screenshot capture.

### Standard Before/After Procedure
1. Create capture folders (git-ignored under `test-results/`):
   - `test-results/visual-qa/before/`
   - `test-results/visual-qa/after/`
2. Capture **identical states** before and after edits:
   - `yard-default-1280x720.png` (home courtyard, pets, shadow direction)
   - `yard-overview-1280x720.png` (zoomed out to catch gaps, overlaps, tile seams)
   - `yard-target-closeup.png` (zoomed directly onto modified asset/zone/pet)
   - `house-1280x720.png` (if interior/furniture/pet changed)
   - `yard-mobile-390x844.png` (portrait responsive HUD & touch clearance)
3. Run project gates:
   ```powershell
   npm.cmd run typecheck; npm.cmd run build
   ```
4. Inspect **every Before & After PNG directly** via `read_file` and verify:
   - Zero white halos / jagged edges / stray dust pixels
   - Zero lost white highlights inside fur/eggs/milk/wool
   - Consistent NW→SE cast shadows (`ShadowSystem.ts`)
   - Correct ground anchor (`0.92` / `0.94`) — zero floating or buried bases
   - Clean Y-depth sorting around fences, pens, house eaves, dock, and pets
   - Zero overlap regressions or blocked walkways (`NavigationGrid`)
   - Zero uncaught `pageerror` or `console.error`
5. Record final asset specs (dimensions, KB, source, license, scene) in `ASSET_MANIFEST.md`.
