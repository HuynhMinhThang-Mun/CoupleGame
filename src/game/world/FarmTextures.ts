import Phaser from 'phaser';

/**
 * Together Garden v0.9 — Hand-Crafted Painterly Environment Textures
 *
 * Replaces flat vector placeholders with warm watercolor/wood-grain textures:
 *   - Upgraded tilled farm plot soils (tg_plot_dry, tg_plot_wet, tg_plot_locked)
 *   - Handcrafted swinging Main Gate wooden leaves with iron strap hinges
 *   - Hand-painted timber pen fence post + rail segments
 *   - Tiny ambient butterfly & songbird silhouettes for living garden feel
 *   - Subtle sunlit foreground foliage bough for soft edge depth framing
 */
export function registerEnvironmentTextures(scene: Phaser.Scene): void {
  registerSoilPlotTextures(scene);
  registerGateLeafTextures(scene);
  registerAmbientLifeTextures(scene);
  registerForegroundBoughTexture(scene);
}

function registerSoilPlotTextures(scene: Phaser.Scene): void {
  const drawPlot = (key: string, mode: 'dry' | 'wet' | 'locked') => {
    if (scene.textures.exists(key)) return;
    const w = 104;
    const h = 76;
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) return;
    const ctx = tex.context;

    // Seeded pseudo-random for crisp organic soil clods
    let s = mode === 'dry' ? 101 : mode === 'wet' ? 202 : 303;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    // Soft ambient shadow cast slightly SE onto the raised bed earth
    ctx.fillStyle = mode === 'locked' ? 'rgba(66, 56, 40, 0.14)' : 'rgba(66, 44, 24, 0.24)';
    roundRect(ctx, 8, 9, w - 12, h - 10, 14);
    ctx.fill();

    if (mode === 'locked') {
      // Soft overgrown fallow patch waiting to be cleared (blends naturally into garden bed)
      ctx.fillStyle = 'rgba(176, 152, 118, 0.56)';
      roundRect(ctx, 6, 6, w - 12, h - 12, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(124, 102, 74, 0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      roundRect(ctx, 9, 9, w - 18, h - 18, 12);
      ctx.stroke();
      ctx.setLineDash([]);
      // Subtle small mossy weeds & pebbles showing it's untouched earth
      for (let i = 0; i < 12; i++) {
        const gx = 16 + rand() * (w - 32);
        const gy = 16 + rand() * (h - 32);
        ctx.fillStyle = rand() > 0.45 ? 'rgba(126, 162, 86, 0.45)' : 'rgba(148, 128, 102, 0.45)';
        ctx.beginPath();
        ctx.ellipse(gx, gy, 3 + rand() * 3.5, 2 + rand() * 2, rand(), 0, Math.PI * 2);
        ctx.fill();
      }
      tex.refresh();
      return;
    }

    // Outer irregular mounded soil rim
    const baseCol = mode === 'wet' ? '#6c4529' : '#9c6e44';
    const topCol = mode === 'wet' ? '#815536' : '#ba8858';
    const highlightCol = mode === 'wet' ? '#986c4b' : '#cfa070';
    const furrowCol = mode === 'wet' ? '#4a2d18' : '#734b29';

    ctx.fillStyle = baseCol;
    roundRect(ctx, 5, 6, w - 10, h - 10, 14);
    ctx.fill();

    // Inner softly shaded soil mound with top-left sunlight gradient
    const g = ctx.createLinearGradient(8, 6, w - 8, h - 6);
    g.addColorStop(0, highlightCol);
    g.addColorStop(0.5, topCol);
    g.addColorStop(1, baseCol);
    ctx.fillStyle = g;
    roundRect(ctx, 9, 9, w - 18, h - 18, 11);
    ctx.fill();

    // Hand-tilled organic soil furrows (4 ridges with top highlight + lower crease)
    for (let r = 0; r < 4; r++) {
      const fy = 18 + r * 12;
      // Dark furrow shadow trough
      ctx.strokeStyle = furrowCol;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16, fy + 2);
      ctx.quadraticCurveTo(w * 0.5, fy + 1 + (rand() - 0.5) * 2.5, w - 16, fy + 2);
      ctx.stroke();

      // Sunlit ridge crest right above trough
      ctx.strokeStyle = mode === 'wet' ? 'rgba(176, 134, 98, 0.36)' : 'rgba(232, 194, 148, 0.52)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(17, fy - 1.5);
      ctx.quadraticCurveTo(w * 0.5, fy - 2.2 + (rand() - 0.5) * 2, w - 17, fy - 1.5);
      ctx.stroke();
    }

    // Organic soil clods & tiny mineral pebbles
    for (let i = 0; i < 36; i++) {
      const cx = 12 + rand() * (w - 24);
      const cy = 12 + rand() * (h - 24);
      const rad = 1.2 + rand() * 2.2;
      if (rand() > 0.4) {
        ctx.fillStyle = mode === 'wet' ? 'rgba(56, 34, 18, 0.45)' : 'rgba(98, 64, 34, 0.34)';
      } else {
        ctx.fillStyle = mode === 'wet' ? 'rgba(156, 198, 224, 0.25)' : 'rgba(238, 206, 168, 0.38)';
      }
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad * 1.25, rad * 0.8, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wet water sheen glint for freshly watered plots
    if (mode === 'wet') {
      ctx.fillStyle = 'rgba(176, 224, 245, 0.24)';
      ctx.beginPath();
      ctx.ellipse(30, 22, 12, 3.2, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(68, 46, 10, 2.8, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Delicate ink rim matching storybook outlines (never thick harsh cartoon border!)
    ctx.strokeStyle = 'rgba(82, 52, 32, 0.58)';
    ctx.lineWidth = 1.8;
    roundRect(ctx, 5.5, 6.5, w - 11, h - 11, 14);
    ctx.stroke();

    // Two tiny sprouting grass blades hugging bottom-left corner
    ctx.strokeStyle = '#629c46';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, h - 8); ctx.quadraticCurveTo(6, h - 14, 4, h - 17);
    ctx.moveTo(12, h - 7); ctx.quadraticCurveTo(10, h - 12, 9, h - 15);
    ctx.stroke();

    tex.refresh();
  };

  drawPlot('tg_plot_dry', 'dry');
  drawPlot('tg_plot_wet', 'wet');
  drawPlot('tg_plot_locked', 'locked');
}

function registerGateLeafTextures(scene: Phaser.Scene): void {
  const buildLeaf = (key: string, mirror: boolean) => {
    if (scene.textures.exists(key)) return;
    const w = 88;
    const h = 42;
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) return;
    const ctx = tex.context;
    ctx.save();
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }

    // Vertical wooden slats with warm grain & rounded arched top
    const slats = 5;
    const slatW = (w - 10) / slats;
    for (let i = 0; i < slats; i++) {
      const sx = 5 + i * slatW;
      const archLift = Math.sin((i / (slats - 1)) * (Math.PI * 0.5)) * 7;
      const sy = 10 - archLift;
      const sh = h - 10 - sy + 2;
      const g = ctx.createLinearGradient(sx, sy, sx + slatW, sy);
      g.addColorStop(0, '#c8925e');
      g.addColorStop(0.5, '#b67f4d');
      g.addColorStop(1, '#9b683b');
      ctx.fillStyle = g;
      roundRect(ctx, sx + 1, sy, slatW - 2.2, sh, 3);
      ctx.fill();
      ctx.strokeStyle = '#5c3b24';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Horizontal top/bottom cedar rails
    for (const ry of [14, 28]) {
      ctx.fillStyle = '#a87040';
      roundRect(ctx, 2, ry, w - 4, 6.5, 2.5);
      ctx.fill();
      ctx.strokeStyle = '#5a3a22';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Diagonal brace
    ctx.strokeStyle = '#8b5830';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, 30);
    ctx.lineTo(w - 12, 16);
    ctx.stroke();

    // Wrought-iron hinge straps on outer edge
    for (const hy of [16, 30]) {
      ctx.fillStyle = '#4e4844';
      roundRect(ctx, 2, hy - 1.5, 22, 4, 1.5);
      ctx.fill();
      ctx.fillStyle = '#8d847c';
      ctx.beginPath();
      ctx.arc(6, hy + 0.5, 1.4, 0, Math.PI * 2);
      ctx.arc(19, hy + 0.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cute brass ring latch near inner edge
    ctx.strokeStyle = '#c89e48';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w - 11, 22, 3.6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
    tex.refresh();
  };

  buildLeaf('tg_gate_leaf_l', false);
  buildLeaf('tg_gate_leaf_r', true);
}

function registerAmbientLifeTextures(scene: Phaser.Scene): void {
  // Soft pastel butterfly
  if (!scene.textures.exists('tg_butterfly')) {
    const tex = scene.textures.createCanvas('tg_butterfly', 28, 22);
    if (tex) {
      const ctx = tex.context;
      ctx.fillStyle = 'rgba(255, 245, 210, 0.96)';
      ctx.strokeStyle = 'rgba(92, 68, 52, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(9, 8, 6.5, 5, -0.4, 0, Math.PI * 2);
      ctx.ellipse(19, 8, 6.5, 5, 0.4, 0, Math.PI * 2);
      ctx.ellipse(10, 14.5, 4.2, 3.6, 0.35, 0, Math.PI * 2);
      ctx.ellipse(18, 14.5, 4.2, 3.6, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6c4d3a';
      ctx.beginPath();
      ctx.ellipse(14, 11, 1.4, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }

  // Tiny soft white/blue garden bird silhouette for slow sky glides
  if (!scene.textures.exists('tg_songbird')) {
    const tex = scene.textures.createCanvas('tg_songbird', 32, 20);
    if (tex) {
      const ctx = tex.context;
      ctx.strokeStyle = 'rgba(255, 250, 242, 0.92)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, 12);
      ctx.quadraticCurveTo(10, 4, 16, 12);
      ctx.quadraticCurveTo(22, 4, 28, 12);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120, 110, 96, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      tex.refresh();
    }
  }

  // Drifting golden autumn oak leaf
  if (!scene.textures.exists('tg_leaf_oak')) {
    const tex = scene.textures.createCanvas('tg_leaf_oak', 20, 16);
    if (tex) {
      const ctx = tex.context;
      ctx.fillStyle = '#d9a44a';
      ctx.strokeStyle = '#7a5226';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(10, 8, 7, 3.8, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(3, 9);
      ctx.lineTo(17, 7);
      ctx.stroke();
      tex.refresh();
    }
  }
}

function registerForegroundBoughTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists('tg_fg_bough')) return;
  const tex = scene.textures.createCanvas('tg_fg_bough', 220, 160);
  if (!tex) return;
  const ctx = tex.context;

  // Soft sunlit overhanging leafy bough for subtle depth framing in deep map corners
  const puffs: ReadonlyArray<[number, number, number, string]> = [
    [40, 32, 44, '#568541'],
    [92, 24, 38, '#5f9147'],
    [142, 18, 30, '#6a9e4f'],
    [28, 78, 34, '#4c7838'],
    [72, 62, 32, '#6d9f4f'],
    [118, 52, 26, '#7cb058'],
    [48, 38, 22, '#8ac062'],
    [94, 28, 20, '#9ad06c'],
  ];
  for (const [cx, cy, r, col] of puffs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Soft tiny pink blossoms peeking through foreground leaves
  for (const [bx, by] of [[52, 54], [88, 42], [122, 34], [36, 90]]) {
    ctx.fillStyle = 'rgba(255, 208, 222, 0.85)';
    ctx.beginPath();
    ctx.arc(bx!, by!, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe68e';
    ctx.beginPath();
    ctx.arc(bx!, by!, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.refresh();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
