# Reference — Pet Characters & Animation (Together Garden)

Scope: animated pet species (`cat`, `dog`, `shiba`, `bunny`, `panda`, `fox`), reference-image consistency, 8-frame sprite sheet creation, accessory anchor alignment, personality tuning, and Phaser 4 + React shared registry integration.

## Core Files
- `src/game/pets/petAssetRegistry.ts` — Single source of truth for **both** Phaser 4 (`PreloadScene`, `PetEntity`) and React (`PetAvatar`, `PetsScreen`).
- `src/game/pets/PetEntity.ts` — Container with `shadow` (`tg_shadow_oval`), animated `sprite`, floating `nameTag`, `stateBubble`, A* path follower, jump/squash-stretch, dust puffs, breathing idle.
- `src/game/pets/PetStateMachine.ts` — Autonomous cozy FSM decisions.
- `scripts/process-game-assets.mjs` — White-bg flood-fill + anti-halo + fixed-cell **bottom-aligned** sheet packer.

## Exact Sprite Sheet Contract (`PET_SHEET_LAYOUT`)
- **Canvas size:** `640 × 320` RGBA PNG
- **Grid:** `4` columns × `2` rows (`8` frames total)
- **Frame size:** `160 × 160` px per cell
- **Anchor:** **Bottom-center** inside each cell (`worldOrigin: { x: 0.5, y: 0.94 }`, `worldScale: 0.6` → ~96×96 px on screen)
- **Facing:** All 8 frames face **right**; Phaser flips horizontally (`flipX`) when walking left.

| Frame | Row, Col | Pose | Used By Clips (`PET_ANIM_CLIPS`) |
| :---: | :---: | :--- | :--- |
| `0` | `(0, 0)` | Idle stand (4 paws planted, warm smile) | `idle`, `walk`, `run`, UI thumbnail |
| `1` | `(0, 1)` | Walk stride A (diagonal paws forward) | `walk`, `run`, `play` |
| `2` | `(0, 2)` | Walk stride B (opposite diagonal paws) | `walk`, `run`, `play` |
| `3` | `(0, 3)` | Sit politely | `sit`, `sad`, `bathe`, `fish` |
| `4` | `(1, 0)` | Sleep curled up (eyes closed) | `sleep` |
| `5` | `(1, 1)` | Eat / sniff (head lowered) | `eat`, `feed` |
| `6` | `(1, 2)` | Jump / Play leap (dynamic, tucked paws) | `jump`, `run`, `play`, `bathe` |
| `7` | `(1, 3)` | Petting / Happy lie (bliss eyes, blush) | `happy`, `petting`, `bathe` |

## Keeping Character Identity Consistent (Reference-Image Pipeline)
Generating 8 poses in one unconstrained prompt causes drifting ears, markings, and proportions. Use this 3-stage pipeline:
1. **Hero Keyframe (`Frame 0`):** Generate a clean single standing 3/4-right character on pure `#FFFFFF` white background until silhouette, markings, eyes, tail, and sepia outline (`#5a3b2c`) match Together Garden.
2. **Locked-Identity Pose Generation (per frame or small 2×2 batch):**
   - Feed `Frame 0` as **Reference Image** via IP-Adapter (`weight 0.70–0.85`) and/or img2img (`denoise 0.45–0.65`) at matching resolution.
   - Guide pose silhouette with **ControlNet** (skeleton/scribble/lineart rough sketch for sit, sleep, eat, jump, stride A/B) to prevent extra limbs or head-size drift.
   - Keep identical **camera angle, lighting (NW→SE), fur hex palette, and outline width** across all 8 poses.
3. **Color Variants (Do NOT repaint 5× sheets):**
   - Keep base sprite neutral-warm cream/natural so Phaser multiplicative tint (`baseTintHex` / `PET_COLOR_VARIANT_LIST`) and matching React CSS filter (`cssFilter`) produce `cream`, `peach`, `cocoa`, `mint`, `lavender`, and `shiba` variants cleanly without losing hand-painted shading!

## Alignment & Packing Pipeline
1. Remove white background with **edge-seeded flood-fill + anti-halo feathering** (`holes: false` for fur/cheeks/belly!).
2. Trim each pose to tight alpha bounds.
3. **Scale consistency:** Normalize poses against **Frame 0 body/head height**, NOT blindly fitting each frame to `160×160`! Otherwise `sleep` (wide, flat) balloons to giant size while `jump` shrinks tiny.
4. Anchor **paw bottom baseline** to `y = cellH - padPx` (`padPx ≈ 6px`) inside every `160×160` cell (for `jump`, allow a modest intentional ground lift OR leave grounded and let `PetEntity` animate the jump arc + shadow squash).
5. Pack left-to-right, top-to-bottom (`0..3` row 0, `4..7` row 1) into `640×320` RGBA PNG.

## Registry & Personality Integration
Add or update the entry in `src/game/pets/petAssetRegistry.ts`:
- `sheetKey` (`'cat_sheet' | 'dog_sheet' | 'bunny_sheet' | 'panda_sheet' | 'fox_sheet'`), `assetPath: './game-assets/pets/<name>_sheet.png'`.
- `accessoryAnchor` (`bow`, `crown`, `scarf` in **% of `160×160` cell**) — verify visually in the React Pet screen AND in Phaser!
- `PET_PERSONALITY`: tune `walkSpeed`, `runSpeed`, `bounceAmp`, `bounceFreq`, `breathAmp`, `tiltAmp` (e.g., bunny bounces higher `11.5`, panda moves heavier `118`, fox sprints briskly `248`).
- `PreloadScene.ts` automatically loads every unique sheet from `getUniquePetSheets()` and registers animations via `registerPetAnimations`.

## Pet Animation QA Checklist
- [ ] Exactly `640×320` PNG, 32-bit RGBA, transparent background, zero halo on grass.
- [ ] Frame 0 white belly/chest/eyes stay 100% opaque.
- [ ] Head size and fur markings stay consistent across all 8 frames (flicker-free!).
- [ ] Playing `walk` (`[1,0,2,0]` @ `6.5 fps`) and `run` (`[1,6,2,0]` @ `10.5 fps`) shows zero horizontal teleport or paw-baseline pop.
- [ ] Playing `sleep` / `eat` / `happy` stays proportionate to `idle` (no giant curled blob!).
- [ ] Shadow (`tg_shadow_oval`) stays centered beneath paws and squashes cleanly on jump.
- [ ] `bow`, `crown`, `scarf` anchors sit accurately on head/neck in React `PetAvatar`.
- [ ] Depth sorting (`this.setDepth(this.y)`) places pets correctly behind/in front of fences, house, trees, and dock.
