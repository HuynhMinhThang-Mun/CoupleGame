# Reference — Buildings, Props, Crops & Furniture (Together Garden)

Scope: exterior buildings (`house_exterior`, `prop_barn*`, `factory_*`), garden decor (`deco_*`), pet care props (`prop_food_bowl`, `prop_pet_bed`, etc.), farm crops (`crop_*`), animal drops (`drop_*`), fish, and `HouseScene` interior furniture (`furn_*`).

## Target Sprite Dimensions (Current Repo Standard)
| Category | Typical Output PNG Size | Origin | Hole Removal (`holes`) |
| :--- | :--- | :--- | :--- |
| Hero house (`house_exterior`) | ~`380×363` (≤260 KB) | `(0.5, 0.92)` | `true` (porch rails/eaves) |
| Barns / Artisan Factories | ~`230–260` px wide | `(0.5, 0.92)` | `true` if open frame |
| Large trees (`tree_*`) | ~`162–212 × 220–248` | `(0.5, 0.92)` | `true` (sky gaps in twigs) |
| Medium props / decor | ~`94–168` px max | `(0.5, 0.92)` | `true` for frames/handles, `false` for solid white items |
| Small bowls / toys | ~`68–96` px | `(0.5, 0.92)` | `false` |
| Mature crops (`crop_*`) | ~`68–96 × 68–108` | `(0.5, 0.92)` | `true` (between leaves/stems) |
| Animal drops (`drop_*`) | ~`40–56` px | `(0.5, 0.85–0.92)` | `false` (eggs, milk, wool!) |
| Furniture (`furn_*`) | ~`102–196` px | `(0.5, 0.92)` / `(0.5, 0.5)` table | `false` for sofa/wardrobe, `true` for bed/table/lamp/kitchen |

## Construction & Perspective Rules
- Draw at **3/4 oblique ~35°–42°** looking slightly down from the south.
- Keep walls vertical, roof ridges parallel to the screen X axis (or slight gentle 2.5D angle matching `house_exterior`), and ground footprints flat.
- Include subtle story details: plank seams, wrought-iron hinges, terracotta pots, hanging flower boxes, tiny roof moss, warm window glow — scaled cleanly so details don't turn noisy at `0.55×` camera zoom.
- **Spinning parts** (like `factory_windmill_sails`): separate the rotating assembly into its own centered square RGBA PNG (`168×168`) with exact geometric pivot at `(0.5, 0.5)` and all gaps punched transparent (`holes: true`).

## ComfyUI Prompt Blueprint (Buildings & Props)
Positive prompt skeleton:
```text
single isolated 2D cozy game asset of [SUBJECT], 3/4 top-down oblique 2.5D farm game view,
hand-painted watercolor and gouache illustration, soft sepia-brown ink lineart #5a3b2c,
warm pastel palette matching cream stucco terracotta roof sage wood,
warm morning sunlight from upper-left, soft shading on lower-right side,
solid pure flat #FFFFFF white background, generous empty white margin on all sides,
centered composition, no ground cast shadow, no grass, no text, no UI, no watermark
```
Negative prompt skeleton:
```text
photorealistic, 3d render, plastic glossy, pure black thick outlines, neon colors,
busy background, grass floor, ground shadow, drop shadow, cropped edges, multiple views,
text, letters, logo, signature, watermark, blurry, jpeg artifacts, isometric 45 degree diamond
```

## RGBA Cutout & Hole Safety Rules
In `scripts/process-v10-overhaul-assets.mjs` (or a new versioned processor script):
- Threshold: `236–240` for edge flood-fill, `soft = 26`, warm de-fringe (`r*0.90, g*0.87, b*0.83`) along the 1px boundary touching alpha `0`.
- `holes: true` only when `holeThreshold` (`240–251`) protects off-white painted highlights (`>=250` pure white check + minimum component area `>=24px`).
- Always test **`drop_milk`, `drop_egg`, `drop_wool`, `animal_duck`, `animal_sheep`, `prop_pet_bed`, `furn_sofa`** with `holes: false` (or inspected high `holeThreshold: 251`) so interiors never turn transparent!

## Integration & Collision Checklist
1. Save PNG to `public/game-assets/sprites/<key>.png`.
2. Add `['<key>', './game-assets/sprites/<key>.png']` in `src/game/scenes/PreloadScene.ts`.
3. Static world objects: update `YARD_OBJECTS` (or house objects) in `src/game/core/worldConfig.ts`:
   - `x, y` = ground anchor point (feet/base).
   - `collider` (`ox, oy, w, h, kind?`) wraps ONLY the solid base footprint — NOT the roof canopy — so pets can naturally walk behind the upper half of tall houses and trees!
   - `interactOffset` sits strictly outside the collider on walkable terrain.
   - `shadow` uses `ShadowSystem.ts` (`rx, ry, oy, alpha`).
4. Movable buildings (`src/game/core/placementGrid.ts`):
   - Footprints align with `PLACEMENT_GRID_SIZE = 32` (`footprintW`, `footprintH` multiples of 32).
   - If adding a permanent exclusion, add it to `getYardStaticExclusions()`.
5. Update `ASSET_MANIFEST.md` with exact dimensions, KB size, source, license, and scene.
6. Verify Y-depth: sprite `depth = y` (dock uses `def.y - 52` so pets stand ON top of the wooden deck).

## Building & Prop QA Checklist
- [ ] Zero white halo or corner pixels on `#88bf68` grass and dark evening overlays.
- [ ] Interior white areas (curtains, milk, wool, cream signs) remain 100% opaque.
- [ ] No baked ground shadow doubling up with `ShadowSystem.ts`.
- [ ] Tall objects let pets pass **behind** the roof (collider covers base only, depth = base `y`).
- [ ] `interactOffset` is walkable and reachable by A* (`NavigationGrid`).
- [ ] Movable placement ghost snaps to 32px grid and shows valid/invalid correctly.
