# Reference — Environment Art (Together Garden)

Scope: terrain textures, distant hills, meadows, dirt paths, flagstone plazas, lotus pond shoreline, ground decals, shadows, foliage clusters, and atmospheric cohesion.

## Core Files
- `src/game/world/TerrainGenerator.ts` — Bakes `tg_yard_terrain_v10` (`2560×1760`) once into a `CanvasTexture` using deterministic PRNG (`seed = 9187`) + multi-octave FBM noise.
- `src/game/world/ShadowSystem.ts` — Registers 5 baked soft shadows (`tg_shadow_oval`, `tg_shadow_canopy`, `tg_shadow_building`, `tg_shadow_contact`, `tg_shadow_drop`).
- `src/game/world/FarmTextures.ts` — Soil plots (`tg_plot_dry`, `tg_plot_wet`, `tg_plot_locked`), gate leaves, pond sparkles, butterflies, songbirds, falling leaves, foreground boughs.
- `src/game/core/worldConfig.ts` — Zone bounds (`YARD_WIDTH = 2560`, `YARD_HEIGHT = 1760`, `YARD_POND`, `ANIMAL_PEN_RECT`, `FACTORY_PLAZA_RECT`, `FARM_PLOT_COORDS`, `MAIN_GATE`).

## Visual Architecture Layers
1. **Distant backdrop (outside farm fence):** Low-contrast sage hills and soft rounded treelines — lower saturation than playable ground so focus stays inside the garden.
2. **Playable meadow base:** Multi-octave gradient `#a8d379` (NW sunlit) → `#91c266` → `#81b45a` → `#6fa24d` (SE slightly shaded), broken up with subtle gouache brush strokes (1600+ soft strokes in v10) so camera panning never shows a flat green slab or tiled grid seams.
3. **Paths & plazas:** Feathered variable-width dirt tracks leading between Home Courtyard, Pet Spa, Pond Dock, Market/Truck Gate, Paddocks, Artisan Row, and Crop Bed. Limestone flagstones under factories with mossy crevices.
4. **Water (Lotus Pond):** Organic elliptical shoreline (`YARD_POND`), layered depth ramp (pale jade shallows → muted teal core), wet dark mud rim, scattered shoreline pebbles/reeds, subtle animated sparkles (`tg_pond_sparkle`) and underwater fish shadows at depth `-85`.
5. **Micro-storytelling decals:** Grass tufts, clover patches, fallen oak/sakura leaves beneath matching trees, straw wisps around paddocks, wildflower drifts around perimeter fences.
6. **Foreground framing:** Optional translucent corner boughs (`tg_fg_bough`) for depth without obstructing touch/click targets or HUD.

## Foliage & Natural Asset Rules
- Trees (`tree_oak`, `tree_sakura`, `tree_pine`, `deco_fruit_tree`): build canopies from **3–5 overlapping leafy lobes**, lit NW cream-gold, shaded SE deep olive/plum. Trunk base sits cleanly at `origin (0.5, 0.92)`.
- Bushes & flower clusters (`nature_bush`, `nature_flower_cluster`, `deco_flower_bed`): keep height lower than pets' eyes where near paths so actors aren't obscured.
- Cast canopy shadow with `createDirectionalShadow(..., 'canopy')` at `y - 2` / `y - 6` — dappled multi-lobe silhouette, never a hard black circle.

## Performance & Rendering Rules (Phaser 4.3.0)
- Bake static terrain ONCE into a `CanvasTexture` (`textures.createCanvas` + `tex.refresh()`), then display as a single `Image` at depth `-100`.
- Reuse the 5 shadow textures across every sprite for WebGL batching — avoid per-sprite runtime blur filters.
- Confirm zero pixel gaps/seams when zooming between min zoom and max zoom across `1280×720` and `390×844`.
- Keep deterministic PRNG seeds unchanged unless intentionally regenerating the entire terrain layout, so both co-op partners see identical flowers, pebbles, and paths.

## Environment Asset QA Checklist
- [ ] Palette aligns with `#a8d379`–`#6fa24d` meadow and `#5a3b2c` sepia linework.
- [ ] Distant hills & perimeter trees are lower contrast than interactive props.
- [ ] All shadows lean SE (matching NW morning light).
- [ ] Pond shoreline & main gate driveway align with `YARD_POND`, `TRUCK_OUTBOUND_WAYPOINTS`, and `NavigationGrid`.
- [ ] Zero hard repeating tile seams visible on zoomed-out full-map screenshot.
- [ ] Single-pass `CanvasTexture` bake; zero per-frame terrain redraws.
