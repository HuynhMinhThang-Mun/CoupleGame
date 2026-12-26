---
name: together-garden-art-pipeline
description: Production 2D hand-painted watercolor & sepia-ink game art pipeline for Together Garden (Phaser 4.3.0). Use when creating, editing, cutting out, aligning, integrating, or visually QA-testing environment art, buildings, props, crops, drops, furniture, or animated pet sprite sheets via ComfyUI, post-processing scripts, or Playwright/DevTools Visual QA.
---

# Together Garden — 2D Game Art Pipeline

Read only the reference file matching your current task:
- **Environment, terrain, foliage, shadows, water, sky:** [references/environment-art.md](references/environment-art.md)
- **Buildings, factories, props, crops, drops, furniture:** [references/buildings-and-props.md](references/buildings-and-props.md)
- **Pet characters, multi-pose sheets, animation, accessories:** [references/pets-and-animation.md](references/pets-and-animation.md)
- **ComfyUI workflows (6 GB VRAM), RGBA post-processing, Visual QA:** [references/comfyui-and-visual-qa.md](references/comfyui-and-visual-qa.md)

Pair this skill with the installed **Phaser Agent Skills** (`phaser4-core`, `scenes`, `loading-assets`, `sprites-and-images`, `animations`, `tweens`, `filters-and-postfx`, `cameras`). Never use removed Phaser 3 APIs (e.g. `preFX`/`postFX`) when Phaser 4.3.0 provides the replacement.

---

## 1. Art Direction (Locked)
- **Genre feel:** Cozy storybook hand-painted watercolor & gouache farm (Hay Day layout clarity × Animal Crossing warmth).
- **Linework:** Soft, organic sepia-brown ink outlines (`#5a3b2c` / `#624030`), 1.5–2.5 px effective weight at final displayed size. Never pure `#000000` outlines, neon rims, or thick flat vector strokes.
- **Palette:** Warm sunlit cream highlights (`#fff4d8`), sage/meadow greens (`#a8d379` → `#6fa24d`), terracotta/cedar wood (`#c47855`, `#9e6b48`), dusty pastel pink/lavender/mint accents (`#f7c5be`, `#dac8ec`, `#c5e6d6`), olive-sepia shadows (`#39301e` / `rgba(54,46,28,*)`).
- **Surface texture:** Subtle gouache paper grain, visible soft brush variation, rounded corners, cozy wear (pebbles, moss, clover, straw wisps) — zero plastic gradients or sterile flat color slabs.

## 2. Object Silhouette & Shaping Rules
- Read cleanly at **50% zoom-out** on a `1280×720` viewport and on `390×844` mobile portrait.
- Use slightly chunky, huggable proportions (beveled wood planks, rounded eaves, plump leaves, compact cute animal heads ~1:1.2 body ratio).
- Separate figure from `#91c266` meadow grass using **value contrast + sepia rim + soft SE contact shadow** — do not rely on glowing outlines.
- Keep interior detail low-frequency so sprites do not shimmer when camera zooms (`roundPixels: false`, `antialias: true`).

## 3. 2.5D Perspective Standard
- **Three-quarter top-down oblique (~35°–42° elevation):** front vertical facade visible (~55–65% of height), roof/top plane foreshortened (~35–45%).
- Ground footprint planes (`plot_*`, `prop_door_mat`, shadows, pond rim) flatten to ~**2:1 to 2.2:1 ellipse ratio** (`ry ≈ 0.45–0.5 × rx`).
- Vertical posts, fences, chimneys, and lamp poles remain strictly **plumb (vertical)** — no fish-eye warp or vanishing-point skew so objects can be moved anywhere on the `2560×1760` yard without looking crooked.
- Always render **contact base** flat on ground plane so `originY = 0.92` (`0.94` for pets) plants cleanly on terrain with zero floating gap.

## 4. Lighting & Shading Standard
- **Single global light source:** Warm morning sunlight from **upper-left (NW)**.
- **Lit faces:** Top planes & left/NW edges receive warm cream bounce (`#fff2cf` / low-alpha additive feel).
- **Shadow faces:** Right/SE sides shift slightly cooler-olive-brown (never gray/black multiply sludge).
- **Baked vs runtime shadows:** Do **not** bake cast ground shadows inside sprite PNGs. Render cast shadows in Phaser using `src/game/world/ShadowSystem.ts` (`tg_shadow_oval`, `tg_shadow_canopy`, `tg_shadow_building`, `tg_shadow_contact`, `tg_shadow_drop`), offset SE automatically.

## 5. Transparent PNG RGBA Standard
- All runtime sprites live under `public/game-assets/sprites/*.png` or `public/game-assets/pets/*.png`.
- Must be **32-bit RGBA PNG** with true `alpha = 0` exterior background, zero white halo fringe, and zero opaque corner boxes.
- **Trimming:** Static sprites use tight alpha trim + `4px` safety margin. Pet frames are placed in fixed `160×160` cells with **bottom-center foot baseline padding** (never randomly centered).
- **Enclosed white-hole rule:** Flood-fill from image edges first. Punch internal white holes **only** for open silhouettes (fences, swing frame, windmill sails, ladders, plant stems, wheelbarrow handles, dock pilings). Keep `holes: false` for white fur, sheep wool, ducks, eggs, milk bottles, and cream pillows.
- **Downscaling:** Progressive multi-step downscale (2× steps) before final write to preserve crisp sepia-ink linework without aliasing.

## 6. ComfyUI Generation Workflow
See [references/comfyui-and-visual-qa.md](references/comfyui-and-visual-qa.md) for RTX 4050 (6 GB VRAM) launch flags and workflow specs.
1. Generate on a **clean solid `#FFFFFF` (pure white) background** (never busy grass or shadows) to guarantee clean RGBA cutout.
2. Specify explicit framing: `isolated single game asset, centered with generous white margin, 3/4 top-down oblique cozy 2.5D view, hand-painted watercolor gouache, soft sepia-brown ink outline #5a3b2c, warm upper-left morning sunlight, no ground shadow, no text, no watermark`.
3. For 2×2 batch sheets, enforce wide white gutters and identical view angle/scale across all 4 quadrants.
4. Keep model choice lightweight for 6 GB VRAM (SD 1.5 / quantized FP8 / LCM / Turbo) — never auto-download multi-GB checkpoints without approval and never invoke paid cloud APIs without explicit confirmation.

## 7. Character Consistency with Reference Images
1. Lock a **canonical hero portrait** (front-3/4 standing pose on white) before generating extra poses.
2. Feed the canonical image into every subsequent pose/asset via **img2img (denoise 0.45–0.65) + IP-Adapter (weight 0.65–0.85)** and/or **ControlNet OpenPose/Lineart/Canny** (full recipe in [references/pets-and-animation.md](references/pets-and-animation.md)).
3. Match muzzle shape, ear-to-head ratio, tail curl, fur markings, eye size, and exact sepia line weight across all 8 frames and all species.

## 8. Multi-Pose Pet Generation Summary
- Target layout: **`640×320` PNG**, **`4×2` grid**, **`8` frames**, each **`160×160`**, **bottom-aligned** at the paws.
- Slot contract: `0` Idle stand, `1` Walk stride A, `2` Walk stride B, `3` Sit, `4` Sleep curled, `5` Eat lowered head, `6` Jump/Play, `7` Petting/Happy lie.
- Every frame faces **right** by default (Phaser flips horizontally via `flipX`).
- Register in `src/game/pets/petAssetRegistry.ts` (never duplicate paths in React or scenes).

## 9. Sprite Sheet Inspection & Post-Processing Checklist
- Run `node scripts/process-v10-overhaul-assets.mjs` (static 2×2 watercolor grids) or `node scripts/process-game-assets.mjs <artifact-dir>` (white-bg flood-fill + anti-halo + bottom-align sheet packer).
- Visually inspect every output PNG on a **checkerboard** AND over **`#88bf68` meadow green** to catch white halos, missing white highlights (over-punched wool/eyes), clipped ears/tails, and stray dust pixels.
- Verify pet frames share identical **scale**, **paw baseline Y**, and **head centroid** so `walk` / `run` clips never bob or jitter horizontally.
- Confirm file size stays mobile/PWA friendly (typically `8–120 KB` props, `<260 KB` hero house, `<180 KB` pet sheets).

## 10. Phaser 4.3.0 Integration Workflow
1. Store PNG in `public/game-assets/sprites/` or `public/game-assets/pets/`.
2. Register static images in `SPRITE_ASSETS` inside `src/game/scenes/PreloadScene.ts` using relative `./game-assets/...` paths.
3. Register pet sheets via `PET_ASSET_REGISTRY` in `src/game/pets/petAssetRegistry.ts` (`PreloadScene` consumes `getUniquePetSheets()` and calls `registerPetAnimations`).
4. Update `ASSET_MANIFEST.md` with exact dimensions, file size, source, license, and scene.
5. Do **not** use Phaser 3 `preFX`/`postFX`, `GameObjects.Graphics` heavy per-frame redraws, or deprecated shader pipelines. Check `phaser` plugin skills for v4.3 APIs.

## 11. Depth, Anchor & Collision Verification
- **Depth sorting (Y-sorted world):**
  - `-100`: terrain canvas (`tg_yard_terrain_v10` / house bg)
  - `-85 / -80`: pond fish shadows & ripples
  - `-70 / -62`: placement grid overlay / pen ground pads
  - `y - 2` (or `y - 6` fences): ground cast shadows (`ShadowSystem.ts`)
  - `y`: objects, fences, crops, truck, animals, `PetEntity` (`this.setDepth(this.y)`)
  - `y - 68`: pen containers (so animals & pets render in front of back fence and behind `frontFenceGfx` at `worldY + fp.h * 0.5`)
  - `y + 20 .. y + 40`: name tags, badges, interaction VFX
  - `1500+ / 2100+ / 2600`: house foreground, overlays, placement ghost
- **Anchor (`origin`) standard:**
  - World buildings, props, trees, crops, animals: `(0.5, 0.92)` (`prop_fence` `(0.5, 0.9)`, `fishing_dock` `(0.5, 0.55)`, ground tiles/plots `(0.5, 0.5)`).
  - Pets (`PetEntity`): `(0.5, 0.94)`.
- **Collision & Placement:**
  - Static interactive objects define `collider` + `interactOffset` in `src/game/core/worldConfig.ts`.
  - Movable buildings snap to `PLACEMENT_GRID_SIZE = 32` via `src/game/core/placementGrid.ts` and must never overlap `getYardStaticExclusions()`.
  - Verify `NavigationGrid` walkability so pets reach `interactOffset` without clipping through walls or getting stuck on fences.

## 12. Visual QA Workflow
1. Capture baseline **Before** screenshots using Playwright (`scripts/qa-screenshot.mjs`), Playwright MCP, or `chrome-devtools` MCP (`1280×720` default yard, zoomed-out full map, house interior, `390×844` mobile portrait).
2. Apply asset/integration changes; run `npm.cmd run typecheck` and `npm.cmd run build`.
3. Capture **After** screenshots at identical viewports/camera positions into `test-results/visual-qa/before/` and `test-results/visual-qa/after/`.
4. Compare side-by-side: check zero white halos, consistent NW→SE shadow direction, no floating anchors, clean Y-depth overlap around fences/dock/pets, zero clipped UI/HUD, and zero console/page errors.
5. Do not report done without inspecting the actual rendered images.
