import Phaser from 'phaser';

/**
 * Generates crisp, cozy pastel 2D procedural sprites for Together Garden v0.7
 * so new buildings, stations, and ground animal drops match the hand-painted
 * aesthetic with ZERO external paid assets.
 */
export function registerV07ProceduralTextures(scene: Phaser.Scene): void {
  // 1. drop_egg — Chicken egg nest (golden-cream speckled egg in warm straw)
  if (!scene.textures.exists('drop_egg')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    // Nest straw
    g.fillStyle(0xc59a55, 1);
    g.fillEllipse(20, 26, 32, 14);
    g.fillStyle(0xe5c17c, 1);
    g.fillEllipse(20, 24, 26, 10);
    // Nest inner shadow
    g.fillStyle(0x9a7138, 0.55);
    g.fillEllipse(20, 24, 18, 7);
    // Egg body
    g.fillStyle(0xfff5dc, 1);
    g.fillEllipse(20, 17, 16, 20);
    g.lineStyle(2, 0xc79e65, 1);
    g.strokeEllipse(20, 17, 16, 20);
    // Highlight
    g.fillStyle(0xffffff, 0.85);
    g.fillEllipse(16, 12, 4, 6);
    // Soft speckles
    g.fillStyle(0xd9b382, 0.7);
    g.fillCircle(23, 18, 1.5);
    g.fillCircle(21, 22, 1.2);
    g.generateTexture('drop_egg', 40, 36);
    g.destroy();
  }

  // 2. drop_duck_egg — Pale teal-cream duck egg in straw nest
  if (!scene.textures.exists('drop_duck_egg')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xb99153, 1);
    g.fillEllipse(20, 26, 34, 14);
    g.fillStyle(0xe0be7d, 1);
    g.fillEllipse(20, 24, 27, 10);
    g.fillStyle(0xe6f6f2, 1);
    g.fillEllipse(20, 16, 18, 22);
    g.lineStyle(2, 0x7cb0a6, 1);
    g.strokeEllipse(20, 16, 18, 22);
    g.fillStyle(0xffffff, 0.85);
    g.fillEllipse(16, 11, 4, 6);
    g.generateTexture('drop_duck_egg', 40, 36);
    g.destroy();
  }

  // 3. drop_milk — Cozy glass milk bottle with sky-blue cap
  if (!scene.textures.exists('drop_milk')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    // Shadow
    g.fillStyle(0x3a2a1d, 0.2);
    g.fillEllipse(18, 36, 22, 7);
    // Bottle base
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(9, 14, 18, 22, 6);
    g.fillRect(13, 8, 10, 8);
    // Milk tint band
    g.fillStyle(0xdef1fc, 0.9);
    g.fillRoundedRect(10, 22, 16, 9, 3);
    // Heart label dot
    g.fillStyle(0x63a6d8, 1);
    g.fillCircle(18, 26, 3);
    // Cap
    g.fillStyle(0xe55e82, 1);
    g.fillRoundedRect(11, 4, 14, 6, 3);
    // Outline
    g.lineStyle(2, 0x5c7c94, 0.95);
    g.strokeRoundedRect(9, 14, 18, 22, 6);
    g.strokeRoundedRect(11, 4, 14, 6, 3);
    // Shine
    g.fillStyle(0xffffff, 0.9);
    g.fillRect(12, 17, 2.5, 11);
    g.generateTexture('drop_milk', 36, 40);
    g.destroy();
  }

  // 4. drop_goat_milk — Cream jug with sage ribbon
  if (!scene.textures.exists('drop_goat_milk')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x3a2a1d, 0.2);
    g.fillEllipse(18, 36, 22, 7);
    g.fillStyle(0xfff9ea, 1);
    g.fillRoundedRect(9, 14, 18, 22, 6);
    g.fillRect(13, 8, 10, 8);
    g.fillStyle(0x74b887, 1);
    g.fillRect(10, 21, 16, 5);
    g.fillStyle(0x528f64, 1);
    g.fillRoundedRect(11, 4, 14, 6, 3);
    g.lineStyle(2, 0x59735e, 0.95);
    g.strokeRoundedRect(9, 14, 18, 22, 6);
    g.generateTexture('drop_goat_milk', 36, 40);
    g.destroy();
  }

  // 5. drop_wool — Fluffy white wool bundle with pastel pink ribbon
  if (!scene.textures.exists('drop_wool')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x3a2a1d, 0.18);
    g.fillEllipse(21, 31, 30, 9);
    // Fluffy puffs
    g.fillStyle(0xfdfbf7, 1);
    g.fillCircle(14, 21, 9);
    g.fillCircle(28, 21, 9);
    g.fillCircle(21, 14, 10);
    g.fillCircle(21, 23, 9);
    g.lineStyle(2, 0xc9bfb5, 0.9);
    g.strokeCircle(14, 21, 9);
    g.strokeCircle(28, 21, 9);
    g.strokeCircle(21, 14, 10);
    // Pink ribbon tie
    g.fillStyle(0xee7c9c, 1);
    g.fillRoundedRect(11, 19, 20, 4, 2);
    g.fillCircle(21, 21, 3.5);
    g.generateTexture('drop_wool', 42, 36);
    g.destroy();
  }

  // 6. drop_pork — Cute cartoon ham on fresh green leaf plate
  if (!scene.textures.exists('drop_pork')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x3a2a1d, 0.18);
    g.fillEllipse(21, 32, 30, 9);
    // Green leaf base
    g.fillStyle(0x7ac26b, 1);
    g.fillEllipse(21, 26, 30, 12);
    g.lineStyle(1.5, 0x4b8740, 1);
    g.strokeEllipse(21, 26, 30, 12);
    // Cartoon pink roast ham
    g.fillStyle(0xf498a8, 1);
    g.fillEllipse(20, 19, 22, 16);
    g.lineStyle(2, 0xb85869, 1);
    g.strokeEllipse(20, 19, 22, 16);
    // Bone tip
    g.fillStyle(0xfff5e4, 1);
    g.fillRoundedRect(28, 16, 8, 6, 3);
    g.lineStyle(1.5, 0xc9b498, 1);
    g.strokeRoundedRect(28, 16, 8, 6, 3);
    // Swirl face slice
    g.fillStyle(0xfcd0d8, 1);
    g.fillEllipse(13, 19, 8, 10);
    g.fillStyle(0xfff5e4, 1);
    g.fillCircle(13, 19, 2.5);
    g.generateTexture('drop_pork', 42, 36);
    g.destroy();
  }

  // 7. prop_barn_storage — Distinct cozy red-cream Barn Storage (Kho Nông Trại)
  if (!scene.textures.exists('prop_barn_storage')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    // Shadow base
    g.fillStyle(0x3a2a1d, 0.2);
    g.fillEllipse(64, 106, 114, 22);
    // Stone foundation
    g.fillStyle(0xb9aea2, 1);
    g.fillRoundedRect(14, 92, 100, 14, 4);
    // Main timber body (warm terracotta red)
    g.fillStyle(0xd96b6b, 1);
    g.fillRoundedRect(16, 46, 96, 50, 4);
    // Plank stripes
    g.fillStyle(0xc45858, 0.5);
    for (let x = 24; x < 108; x += 12) {
      g.fillRect(x, 48, 2, 46);
    }
    // Cream corner trim
    g.fillStyle(0xfff5e4, 1);
    g.fillRect(16, 46, 6, 50);
    g.fillRect(106, 46, 6, 50);
    // Gabled Gambrel roof
    g.fillStyle(0x7c5045, 1);
    g.fillTriangle(4, 52, 64, 8, 124, 52);
    g.fillStyle(0x9c6758, 1);
    g.fillTriangle(12, 50, 64, 14, 116, 50);
    // Cream roof trim
    g.lineStyle(4, 0xfff5e4, 1);
    g.beginPath();
    g.moveTo(6, 52);
    g.lineTo(64, 10);
    g.lineTo(122, 52);
    g.strokePath();
    // Loft hay window
    g.fillStyle(0x52372e, 1);
    g.fillRoundedRect(51, 28, 26, 18, 4);
    g.lineStyle(2.5, 0xfff5e4, 1);
    g.strokeRoundedRect(51, 28, 26, 18, 4);
    g.fillStyle(0xf2cb6c, 1);
    g.fillRect(54, 38, 20, 6);
    // Big X double barn doors
    g.fillStyle(0xa64242, 1);
    g.fillRoundedRect(38, 56, 52, 40, 3);
    g.lineStyle(3, 0xfff5e4, 1);
    g.strokeRoundedRect(38, 56, 52, 40, 3);
    g.beginPath();
    g.moveTo(64, 56);
    g.lineTo(64, 96);
    g.moveTo(38, 56);
    g.lineTo(64, 96);
    g.moveTo(64, 56);
    g.lineTo(38, 96);
    g.moveTo(64, 56);
    g.lineTo(90, 96);
    g.moveTo(90, 56);
    g.lineTo(64, 96);
    g.strokePath();
    // Little pink heart emblem over door
    g.fillStyle(0xffc2d4, 1);
    g.fillCircle(61, 50, 4);
    g.fillCircle(67, 50, 4);
    g.fillTriangle(57, 51, 71, 51, 64, 58);
    // Outer outline
    g.lineStyle(2, 0x5c362c, 0.85);
    g.strokeRoundedRect(16, 46, 96, 50, 4);
    g.generateTexture('prop_barn_storage', 128, 118);
    g.destroy();
  }

  // 8. prop_care_station — Hand-shaded cozy wooden Animal Care Station kiosk (matches sepia ink #5a3b2c)
  if (!scene.textures.exists('prop_care_station')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    // Soft warm ground contact shadow (offset slightly SE)
    g.fillStyle(0x3a301e, 0.22);
    g.fillEllipse(35, 62, 52, 14);
    // Warm oak posts with left sunlight bevel
    g.fillStyle(0x8e613b, 1);
    g.fillRoundedRect(12, 20, 6, 41, 2);
    g.fillRoundedRect(46, 20, 6, 41, 2);
    g.fillStyle(0xba8858, 0.75);
    g.fillRect(13, 21, 2, 38);
    g.fillRect(47, 21, 2, 38);
    // Cross back brace
    g.fillStyle(0x7c5330, 1);
    g.fillRect(16, 30, 32, 3);
    // Shelf plank with grain bevel
    g.fillStyle(0xb98552, 1);
    g.fillRoundedRect(7, 40, 50, 8, 3);
    g.fillStyle(0xd9ac7a, 0.7);
    g.fillRoundedRect(8, 41, 48, 2.5, 1.5);
    g.lineStyle(1.4, 0x5a3b2c, 0.85);
    g.strokeRoundedRect(7, 40, 50, 8, 3);
    // Scalloped cozy coral-cream fabric awning
    g.fillStyle(0xd87b86, 1);
    g.fillRoundedRect(5, 10, 54, 15, 5);
    g.fillStyle(0xfff4e4, 0.96);
    for (let x = 11; x < 54; x += 12) {
      g.fillRect(x, 10, 6, 14);
    }
    // Soft underside awning shadow
    g.fillStyle(0x75423c, 0.28);
    g.fillRect(6, 21, 52, 4);
    // Cute scalloped trim along bottom of awning
    for (let sx = 9; sx <= 55; sx += 9) {
      const isCream = ((sx - 9) / 9) % 2 === 1;
      g.fillStyle(isCream ? 0xfff4e4 : 0xd87b86, 1);
      g.fillCircle(sx, 25, 4.5);
    }
    g.lineStyle(1.5, 0x5a3b2c, 0.85);
    g.strokeRoundedRect(5, 10, 54, 15, 5);
    // Burlap feed sack on shelf left
    g.fillStyle(0xe5c176, 1);
    g.fillRoundedRect(13, 27, 15, 14, 5);
    g.fillStyle(0xf5dc9c, 0.65);
    g.fillRoundedRect(15, 29, 6, 8, 3);
    g.lineStyle(1.2, 0x6e4e2a, 0.85);
    g.strokeRoundedRect(13, 27, 15, 14, 5);
    g.lineStyle(1.4, 0x8a5e32, 0.9);
    g.lineBetween(15, 31, 26, 31);
    // Woven straw basket on shelf right
    g.fillStyle(0xcf9658, 1);
    g.fillRoundedRect(33, 30, 17, 11, 4);
    g.fillStyle(0xebb87b, 0.6);
    g.fillRect(35, 32, 13, 2.5);
    g.lineStyle(1.2, 0x5a3b2c, 0.85);
    g.strokeRoundedRect(33, 30, 17, 11, 4);
    g.beginPath();
    g.arc(41.5, 30, 6.2, Math.PI, 0, false);
    g.strokePath();
    // Little tin pail beside right post
    g.fillStyle(0x9fb5be, 1);
    g.fillRoundedRect(24, 51, 10, 10, 2);
    g.fillStyle(0xd2e2e8, 0.7);
    g.fillRect(25, 52, 3, 8);
    g.lineStyle(1.2, 0x4e5c64, 0.85);
    g.strokeRoundedRect(24, 51, 10, 10, 2);
    g.generateTexture('prop_care_station', 64, 68);
    g.destroy();
  }

  // 9. prop_farm_tool_station — Cozy Farm Tool Station (seed rack + sickle + watering can)
  if (!scene.textures.exists('prop_farm_tool_station')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x3a2a1d, 0.22);
    g.fillEllipse(42, 74, 72, 16);
    // Timber bench/stand
    g.fillStyle(0x8e6239, 1);
    g.fillRect(14, 24, 6, 48);
    g.fillRect(64, 24, 6, 48);
    g.fillStyle(0xc5935f, 1);
    g.fillRoundedRect(10, 48, 64, 9, 3);
    g.fillRoundedRect(12, 30, 60, 7, 3);
    g.lineStyle(1.5, 0x5c3c21, 1);
    g.strokeRoundedRect(10, 48, 64, 9, 3);
    // Awning (fresh sage green stripes)
    g.fillStyle(0x5ca674, 1);
    g.fillRoundedRect(6, 10, 72, 16, 6);
    g.fillStyle(0xf6fbf5, 1);
    for (let x = 14; x < 72; x += 14) {
      g.fillRect(x, 10, 7, 15);
    }
    g.lineStyle(2, 0x356947, 1);
    g.strokeRoundedRect(6, 10, 72, 16, 6);
    // Seed packets on top shelf
    const colors = [0xf46c8e, 0xf5924c, 0xe8b948];
    colors.forEach((col, i) => {
      g.fillStyle(col, 1);
      g.fillRoundedRect(17 + i * 16, 20, 12, 12, 2);
      g.lineStyle(1, 0xffffff, 0.85);
      g.strokeRoundedRect(17 + i * 16, 20, 12, 12, 2);
    });
    // Blue watering can on lower shelf
    g.fillStyle(0x63b3e6, 1);
    g.fillRoundedRect(18, 36, 17, 13, 3);
    g.lineStyle(2, 0x2c6f9c, 1);
    g.strokeRoundedRect(18, 36, 17, 13, 3);
    g.fillStyle(0x63b3e6, 1);
    g.fillRect(34, 40, 8, 4);
    // Golden sickle on right
    g.lineStyle(3, 0xd8dee6, 1);
    g.beginPath();
    g.arc(58, 43, 8, Math.PI * 0.9, Math.PI * 2.1, false);
    g.strokePath();
    g.fillStyle(0x8a5430, 1);
    g.fillRect(50, 42, 4, 10);
    // Base planter crate
    g.fillStyle(0xa87644, 1);
    g.fillRoundedRect(20, 58, 44, 15, 3);
    g.lineStyle(1.5, 0x5c3c21, 1);
    g.strokeRoundedRect(20, 58, 44, 15, 3);
    g.generateTexture('prop_farm_tool_station', 84, 80);
    g.destroy();
  }
}
