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
  registerWaterSparkleAndFenceShadow(scene);
}

function registerSoilPlotTextures(scene: Phaser.Scene): void {
  const drawPlot = (key: string, mode: 'dry' | 'wet' | 'locked') => {
    if (scene.textures.exists(key)) return;
    const w = 112;
    const h = 82;
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) return;
    const ctx = tex.context;

    // Seeded pseudo-random for crisp organic soil clods
    let s = mode === 'dry' ? 101 : mode === 'wet' ? 202 : 303;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    // Irregular hand-dug rounded patch silhouette (feels like real garden loam, NOT a UI card!)
    const traceMound = (pad: number, ox = 0, oy = 0) => {
      const rx = w * 0.5 - 6 + pad;
      const ry = h * 0.5 - 7 + pad;
      const cx = w * 0.5 + ox;
      const cy = h * 0.5 + oy;
      ctx.beginPath();
      const k = 0.72;
      ctx.moveTo(cx - rx + 10, cy - ry);
      ctx.quadraticCurveTo(cx, cy - ry - 2.2, cx + rx - 10, cy - ry);
      ctx.bezierCurveTo(cx + rx - 1, cy - ry, cx + rx, cy - ry * k, cx + rx, cy);
      ctx.bezierCurveTo(cx + rx, cy + ry * k, cx + rx - 1, cy + ry, cx + rx - 10, cy + ry);
      ctx.quadraticCurveTo(cx, cy + ry + 2.2, cx - rx + 10, cy + ry);
      ctx.bezierCurveTo(cx - rx + 1, cy + ry, cx - rx, cy + ry * k, cx - rx, cy);
      ctx.bezierCurveTo(cx - rx, cy - ry * k, cx - rx + 1, cy - ry, cx - rx + 10, cy - ry);
      ctx.closePath();
    };

    // Soft ambient SE shadow onto raised bed earth
    ctx.fillStyle = mode === 'locked' ? 'rgba(66, 56, 40, 0.12)' : 'rgba(60, 38, 20, 0.28)';
    traceMound(1, 3, 4);
    ctx.fill();

    if (mode === 'locked') {
      // Soft overgrown fallow patch waiting to be cleared (warm meadow earth blending seamlessly!)
      ctx.fillStyle = 'rgba(166, 146, 112, 0.44)';
      traceMound(-1, 0, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(116, 94, 66, 0.36)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 6]);
      traceMound(-5, 0, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      // Soft tufts of clover, tiny weeds & warm pebbles
      for (let i = 0; i < 16; i++) {
        const gx = 16 + rand() * (w - 32);
        const gy = 16 + rand() * (h - 32);
        ctx.fillStyle = rand() > 0.42 ? 'rgba(114, 152, 74, 0.52)' : 'rgba(142, 122, 96, 0.45)';
        ctx.beginPath();
        ctx.ellipse(gx, gy, 3 + rand() * 4, 2 + rand() * 2.2, rand(), 0, Math.PI * 2);
        ctx.fill();
      }
      tex.refresh();
      return;
    }

    // Outer irregular mounded soil rim (warmer organic hues matching hand-painted crops!)
    const baseCol = mode === 'wet' ? '#664026' : '#96683e';
    const topCol = mode === 'wet' ? '#7c5132' : '#b48252';
    const highlightCol = mode === 'wet' ? '#956848' : '#cda070';
    const furrowCol = mode === 'wet' ? '#462a16' : '#6c4424';

    ctx.fillStyle = baseCol;
    traceMound(0, 0, 0);
    ctx.fill();

    // Softly sunlit mound gradient (NW -> SE)
    const g = ctx.createLinearGradient(10, 8, w - 10, h - 8);
    g.addColorStop(0, highlightCol);
    g.addColorStop(0.52, topCol);
    g.addColorStop(1, baseCol);
    ctx.fillStyle = g;
    traceMound(-4, 0, -1);
    ctx.fill();

    // 4 soft hand-hoed curved soil furrows with highlight crest + deep trough shadow
    for (let r = 0; r < 4; r++) {
      const fy = 20 + r * 13;
      const arch = (rand() - 0.5) * 2.8;
      ctx.strokeStyle = furrowCol;
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16, fy + 2);
      ctx.quadraticCurveTo(w * 0.5, fy + 1 + arch, w - 16, fy + 2);
      ctx.stroke();

      ctx.strokeStyle = mode === 'wet' ? 'rgba(176, 134, 98, 0.34)' : 'rgba(236, 198, 152, 0.56)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(18, fy - 1.6);
      ctx.quadraticCurveTo(w * 0.5, fy - 2.4 + arch * 0.8, w - 18, fy - 1.6);
      ctx.stroke();
    }

    // Organic soil clods & warm mineral pebbles
    for (let i = 0; i < 44; i++) {
      const cx = 13 + rand() * (w - 26);
      const cy = 13 + rand() * (h - 26);
      const rad = 1.2 + rand() * 2.3;
      if (rand() > 0.38) {
        ctx.fillStyle = mode === 'wet' ? 'rgba(50, 30, 16, 0.44)' : 'rgba(92, 60, 30, 0.34)';
      } else {
        ctx.fillStyle = mode === 'wet' ? 'rgba(164, 212, 236, 0.28)' : 'rgba(242, 212, 174, 0.42)';
      }
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad * 1.28, rad * 0.78, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft watery sheen glint on freshly watered plots
    if (mode === 'wet') {
      ctx.fillStyle = 'rgba(182, 228, 248, 0.28)';
      ctx.beginPath();
      ctx.ellipse(32, 24, 14, 3.4, -0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(72, 50, 12, 3.0, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Delicate sepia rim matching storybook art (subtle, zero thick box border!)
    ctx.strokeStyle = 'rgba(78, 48, 28, 0.44)';
    ctx.lineWidth = 1.5;
    traceMound(0, 0, 0);
    ctx.stroke();

    // Sprouting grass wisps hugging bottom-left & top-right edge so soil sits in earth
    ctx.strokeStyle = '#5e9644';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(11, h - 10); ctx.quadraticCurveTo(6, h - 16, 4, h - 20);
    ctx.moveTo(14, h - 9); ctx.quadraticCurveTo(11, h - 14, 9, h - 17);
    ctx.moveTo(w - 12, 16); ctx.quadraticCurveTo(w - 8, 10, w - 5, 7);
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

function registerWaterSparkleAndFenceShadow(scene: Phaser.Scene): void {
  // Subtle diamond sunlit glint for lotus pond shimmering reflections
  if (!scene.textures.exists('tg_pond_sparkle')) {
    const tex = scene.textures.createCanvas('tg_pond_sparkle', 24, 24);
    if (tex) {
      const ctx = tex.context;
      const g = ctx.createRadialGradient(12, 12, 0.5, 12, 12, 11);
      g.addColorStop(0, 'rgba(255, 255, 245, 0.96)');
      g.addColorStop(0.35, 'rgba(220, 248, 255, 0.45)');
      g.addColorStop(1, 'rgba(220, 248, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(12, 12, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.ellipse(12, 12, 9, 1.3, 0, 0, Math.PI * 2);
      ctx.ellipse(12, 12, 1.3, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }

  // Soft directional SE shadow strip grounding perimeter wooden fence segments
  if (!scene.textures.exists('tg_shadow_fence')) {
    const tex = scene.textures.createCanvas('tg_shadow_fence', 160, 26);
    if (tex) {
      const ctx = tex.context;
      const g = ctx.createLinearGradient(0, 2, 0, 24);
      g.addColorStop(0, 'rgba(52, 42, 24, 0.34)');
      g.addColorStop(0.55, 'rgba(56, 46, 26, 0.16)');
      g.addColorStop(1, 'rgba(56, 46, 26, 0)');
      ctx.fillStyle = g;
      roundRect(ctx, 6, 4, 148, 18, 9);
      ctx.fill();
      tex.refresh();
    }
  }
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
