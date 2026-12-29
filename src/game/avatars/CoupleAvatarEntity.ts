import Phaser from 'phaser';
import type { CoupleEmoteType, FacingDir } from '../core/types';
import type { GridPoint, NavigationGrid } from '../pathfinding/NavigationGrid';
import {
  AVATAR_PALETTES,
  COUPLE_EMOTE_META,
  getAvatarPalette,
  type AvatarPalette,
} from './coupleAvatarCatalog';
import { registerShadowTextures } from '../world/ShadowSystem';

export { AVATAR_PALETTES, COUPLE_EMOTE_META, getAvatarPalette, type AvatarPalette };

export interface AvatarWalkOptions {
  instant?: boolean;
  fromNetwork?: boolean;
  onArrive?: () => void;
}

/**
 * Hand-crafted procedural storybook Chibi 2D player avatar for Together Garden.
 * Upgraded in-place with:
 *   - NavigationGrid A* 8-way pathfinding + safe collision avoidance
 *   - Layered storybook watercolor shading, warm sepia ink (#5a3b2c), soft hair sheen
 *   - Natural periodic blinking, facing direction (left/right/up/down), soft AO contact shadow
 *   - Cozy seated pose (for outdoor tea date co-op!) & held teacup indicator
 *   - Dynamic warm lantern halo that softly illuminates around the avatar at Sunset/Night
 *   - Smooth remote interpolation with distance snap guard (>420px) & throttled dust puffs
 */
export class CoupleAvatarEntity extends Phaser.GameObjects.Container {
  public readonly isPartner: boolean;
  private avatarKey: string;
  private displayName: string;
  private navGrid: NavigationGrid | null = null;
  private shadow!: Phaser.GameObjects.Image;
  private contactShadow!: Phaser.GameObjects.Image;
  private lanternGlow!: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
  private bodyGroup!: Phaser.GameObjects.Container;
  private leftLeg!: Phaser.GameObjects.Ellipse;
  private rightLeg!: Phaser.GameObjects.Ellipse;
  private leftArm!: Phaser.GameObjects.Ellipse;
  private rightArm!: Phaser.GameObjects.Ellipse;
  private charGfx!: Phaser.GameObjects.Graphics;
  private eyesHappy!: Phaser.GameObjects.Graphics;
  private eyesNormal!: Phaser.GameObjects.Graphics;
  private eyesClosed!: Phaser.GameObjects.Graphics;
  private cupBadge!: Phaser.GameObjects.Text;
  private nameplate!: Phaser.GameObjects.Text;
  private emoteBubble!: Phaser.GameObjects.Container;
  private emoteEmoji!: Phaser.GameObjects.Text;
  private emoteTimer?: Phaser.Time.TimerEvent;
  private waypoints: GridPoint[] = [];
  private onArriveCallback: (() => void) | null = null;
  private walkPhase = 0;
  private dustTimer = 0;
  private idlePhase = Math.random() * Math.PI * 2;
  private blinkTimer = 2.2 + Math.random() * 2.8;
  private blinkDuration = 0;
  private moveSpeed = 172;
  private facing: FacingDir = 'down';
  private isEmoting = false;
  private isSeated = false;
  private seatedCupVisible = false;
  private nightGlowAlpha = 0;
  private depthBias = 0;
  private lowPerfMode = false;
  private lastRemoteSeq = -1;
  private lastRemoteTs = 0;

  constructor(
    scene: Phaser.Scene,
    opts: {
      x: number;
      y: number;
      avatarKey?: string | null;
      displayName: string;
      isPartner: boolean;
      navGrid?: NavigationGrid | null;
      onTap?: () => void;
    }
  ) {
    super(scene, opts.x, opts.y);
    this.isPartner = opts.isPartner;
    this.avatarKey = opts.avatarKey ?? (opts.isPartner ? 'bear_honey' : 'bunny_peach');
    this.displayName = opts.displayName;
    this.navGrid = opts.navGrid ?? null;

    this.buildVisuals();
    this.setDepth(opts.y);
    scene.add.existing(this);

    if (opts.onTap) {
      const hitArea = new Phaser.Geom.Circle(0, -26, 30);
      this.setInteractive(hitArea, Phaser.Geom.Circle.Contains);
      this.input!.cursor = 'pointer';
      this.on(
        Phaser.Input.Events.POINTER_UP,
        (
          p: Phaser.Input.Pointer,
          _lx: number,
          _ly: number,
          ev: Phaser.Types.Input.EventData
        ) => {
          if (p.getDistance() > 14) return;
          ev.stopPropagation();
          opts.onTap?.();
        }
      );
    }
  }

  public setNavGrid(grid: NavigationGrid | null): void {
    this.navGrid = grid;
  }

  public getFacing(): FacingDir {
    return this.facing;
  }

  public getIsSeated(): boolean {
    return this.isSeated;
  }

  public setFacing(dir: FacingDir): void {
    this.facing = dir;
    if (dir === 'left') this.bodyGroup.setScale(-1, 1);
    else if (dir === 'right') this.bodyGroup.setScale(1, 1);
  }

  public setNightGlow(alpha: number): void {
    const clamped = Phaser.Math.Clamp(alpha, 0, 0.5);
    this.nightGlowAlpha = clamped;
    if (this.lanternGlow) {
      this.lanternGlow.setAlpha(clamped);
      this.lanternGlow.setVisible(clamped > 0.01);
    }
  }

  public setDepthBias(bias: number): void {
    this.depthBias = bias;
    this.setDepth(this.y + this.depthBias);
  }

  public setLowPerfMode(enabled: boolean): void {
    this.lowPerfMode = enabled;
  }

  /**
   * Plays a crisp short interaction animation (watering, harvesting, pickup, interact)
   * without shifting the ground anchor or interrupting A* position consistency.
   */
  public playActionAnim(action: 'water' | 'harvest' | 'pickup' | 'interact'): void {
    if (this.isSeated) return;
    this.scene.tweens.killTweensOf(this.bodyGroup);
    this.scene.tweens.killTweensOf(this.rightArm);
    if (action === 'water') {
      this.scene.tweens.add({
        targets: this.rightArm,
        angle: -64,
        duration: 140,
        yoyo: true,
        repeat: 1,
        ease: 'Sine.easeInOut',
        onComplete: () => this.rightArm.setAngle(0),
      });
      this.scene.tweens.add({
        targets: this.bodyGroup,
        y: 3,
        duration: 160,
        yoyo: true,
        ease: 'Quad.easeOut',
        onComplete: () => { if (!this.isWalking()) this.bodyGroup.y = 0; },
      });
    } else if (action === 'harvest' || action === 'pickup') {
      this.scene.tweens.add({
        targets: this.bodyGroup,
        y: -8,
        scaleY: 0.94,
        duration: 120,
        yoyo: true,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.bodyGroup.setScale(this.facing === 'left' ? -1 : 1, 1);
          if (!this.isWalking()) this.bodyGroup.y = 0;
        },
      });
      this.scene.tweens.add({
        targets: [this.leftArm, this.rightArm],
        angle: -38,
        duration: 140,
        yoyo: true,
        ease: 'Back.easeOut',
        onComplete: () => {
          this.leftArm.setAngle(0);
          this.rightArm.setAngle(0);
        },
      });
    } else {
      this.scene.tweens.add({
        targets: this.rightArm,
        angle: -45,
        duration: 150,
        yoyo: true,
        ease: 'Sine.easeOut',
        onComplete: () => this.rightArm.setAngle(0),
      });
    }
  }

  public setSeated(seated: boolean, showCup = false, faceDir?: FacingDir): void {
    this.isSeated = seated;
    this.seatedCupVisible = seated && showCup;
    if (seated) {
      this.waypoints = [];
      this.onArriveCallback = null;
      this.bodyGroup.setY(4);
      this.leftLeg.setPosition(-7, -1).setScale(1.08, 0.8);
      this.rightLeg.setPosition(7, -1).setScale(1.08, 0.8);
      this.leftArm.setAngle(-18);
      this.rightArm.setAngle(showCup ? -42 : 18);
      this.shadow.setDisplaySize(45, 15);
      if (faceDir) this.setFacing(faceDir);
    } else {
      this.bodyGroup.setY(0);
      this.leftLeg.setPosition(-6, -2).setScale(1, 1);
      this.rightLeg.setPosition(6, -2).setScale(1, 1);
      this.leftArm.setAngle(0);
      this.rightArm.setAngle(0);
      this.shadow.setDisplaySize(42, 16);
    }
    this.cupBadge.setVisible(this.seatedCupVisible);
  }

  /**
   * Guards against stale or out-of-order Realtime presence packets.
   * Returns true if packet should be applied.
   */
  public acceptRemotePacket(seq?: number, updatedAt?: number): boolean {
    if (typeof seq === 'number' && Number.isFinite(seq)) {
      if (seq <= this.lastRemoteSeq && updatedAt && updatedAt <= this.lastRemoteTs) {
        return false;
      }
      if (seq === this.lastRemoteSeq) return false;
      if (seq > this.lastRemoteSeq || (updatedAt && updatedAt > this.lastRemoteTs + 4000)) {
        this.lastRemoteSeq = seq;
        this.lastRemoteTs = updatedAt ?? Date.now();
        return true;
      }
      return false;
    }
    if (typeof updatedAt === 'number' && updatedAt < this.lastRemoteTs) {
      return false;
    }
    this.lastRemoteTs = updatedAt ?? Date.now();
    return true;
  }

  public resetRemoteSequence(): void {
    this.lastRemoteSeq = -1;
    this.lastRemoteTs = 0;
  }

  private buildVisuals(): void {
    const pal = getAvatarPalette(this.avatarKey);
    const ink = 0x5a3b2c;

    // Soft warm radial night lantern aura (hidden during bright day, zero hard edge!)
    this.lanternGlow = this.scene.textures.exists('tg_soft_glow')
      ? this.scene.add
          .image(0, -24, 'tg_soft_glow')
          .setDisplaySize(148, 148)
          .setTint(0xffd280)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(this.nightGlowAlpha)
          .setVisible(false)
      : this.scene.add
          .circle(0, -24, 58, 0xffd993, 0.25)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(this.nightGlowAlpha)
          .setVisible(false);
    this.add(this.lanternGlow);

    // Directional soft ground shadow + tight AO contact line (matching ShadowSystem NW -> SE)
    registerShadowTextures(this.scene);
    this.shadow = this.scene.add
      .image(4, 3, 'tg_shadow_oval')
      .setDisplaySize(42, 16)
      .setAlpha(0.28);
    this.contactShadow = this.scene.add
      .image(0, 1, 'tg_shadow_contact')
      .setDisplaySize(28, 7.5)
      .setAlpha(0.28);
    this.add([this.shadow, this.contactShadow]);

    this.bodyGroup = this.scene.add.container(0, 0);

    // Cute tiny shoes / legs
    this.leftLeg = this.scene.add.ellipse(-6, -2, 10, 8, 0x6f4a39, 1).setStrokeStyle(1.8, ink);
    this.rightLeg = this.scene.add.ellipse(6, -2, 10, 8, 0x6f4a39, 1).setStrokeStyle(1.8, ink);
    this.bodyGroup.add([this.leftLeg, this.rightLeg]);

    // Swinging little arms
    this.leftArm = this.scene.add.ellipse(-15, -18, 9, 13, pal.outfit, 1).setStrokeStyle(1.8, ink);
    this.rightArm = this.scene.add.ellipse(15, -18, 9, 13, pal.outfit, 1).setStrokeStyle(1.8, ink);
    this.bodyGroup.add([this.leftArm, this.rightArm]);

    // Rounded storybook chibi body + hood/ears + rosy head
    this.charGfx = this.scene.add.graphics();
    this.bodyGroup.add(this.charGfx);

    // Normal, closed (blink) & happy eyes overlays
    this.eyesNormal = this.scene.add.graphics();
    this.eyesClosed = this.scene.add.graphics().setVisible(false);
    this.eyesHappy = this.scene.add.graphics().setVisible(false);
    this.bodyGroup.add([this.eyesNormal, this.eyesClosed, this.eyesHappy]);

    // Tiny cozy teacup held during Co-op Tea Date
    this.cupBadge = this.scene.add
      .text(17, -18, '🍵', { fontSize: '12px' })
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    this.bodyGroup.add(this.cupBadge);

    this.add(this.bodyGroup);

    // Nameplate pill with soft warm storybook tone
    this.nameplate = this.scene.add
      .text(0, -70, this.formatNameLabel(), {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '10.5px',
        fontStyle: 'bold',
        color: this.isPartner ? '#8f294d' : '#3e2a2c',
        backgroundColor: pal.labelBg,
        padding: { x: 7, y: 2 },
      })
      .setOrigin(0.5, 0.5);
    this.add(this.nameplate);

    this.redrawCharacter();

    // Floating emote bubble (hidden unless emoting)
    const bubbleBg = this.scene.add
      .circle(0, 0, 16, 0xfffdf9, 0.97)
      .setStrokeStyle(2.2, pal.accent, 0.95);
    const bubbleTail = this.scene.add.triangle(0, 16, -5, 0, 5, 0, 0, 7, 0xfffdf9, 0.97);
    this.emoteEmoji = this.scene.add
      .text(0, -1, '💖', { fontSize: '16px' })
      .setOrigin(0.5, 0.5);
    this.emoteBubble = this.scene.add
      .container(0, -98, [bubbleTail, bubbleBg, this.emoteEmoji])
      .setVisible(false);
    this.add(this.emoteBubble);
  }

  private formatNameLabel(): string {
    const base = (this.displayName || (this.isPartner ? 'Người yêu' : 'Bạn')).slice(0, 14);
    return this.isPartner ? `💕 ${base}` : base;
  }

  private redrawCharacter(): void {
    const pal = getAvatarPalette(this.avatarKey);
    const ink = 0x5a3b2c;
    const g = this.charGfx;
    g.clear();

    // Subtle soft torso shading (warm light from NW)
    g.fillStyle(pal.outfit, 1);
    g.lineStyle(2.1, ink, 1);
    g.fillRoundedRect(-14.5, -27.5, 29, 23, 10.5);
    // Soft highlight shoulder patch (NW rim light)
    g.fillStyle(0xffffff, 0.16);
    g.fillEllipse(-6, -21, 10, 6);
    // Soft lower-right crease shadow
    g.fillStyle(0x4a2c20, 0.11);
    g.fillRoundedRect(-12, -11, 24, 6, 4);
    // Re-stroke cleanly over fills
    g.lineStyle(2.1, ink, 1);
    g.strokeRoundedRect(-14.5, -27.5, 29, 23, 10.5);

    // Cozy knitted scarf / collar trim + tiny ribbon tail
    g.fillStyle(pal.outfitTrim, 1);
    g.fillRoundedRect(-11.5, -27.5, 23, 7.5, 4);
    g.lineStyle(1.6, ink, 0.78);
    g.strokeRoundedRect(-11.5, -27.5, 23, 7.5, 4);

    // Small chest heart emblem
    g.fillStyle(pal.accent, 0.92);
    g.fillCircle(-2, -14.5, 2.2);
    g.fillCircle(2, -14.5, 2.2);
    g.fillTriangle(-4.1, -13.5, 4.1, -13.5, 0, -9.6);

    // Tiny apron/hem trim stitch
    g.lineStyle(1.2, pal.outfitTrim, 0.72);
    g.beginPath();
    g.moveTo(-8, -7);
    g.lineTo(8, -7);
    g.strokePath();

    // Species ears behind head
    g.fillStyle(pal.earOuter, 1);
    g.lineStyle(2.1, ink, 1);
    if (pal.earShape === 'bunny') {
      g.fillEllipse(-9.5, -57, 10.5, 23);
      g.strokeEllipse(-9.5, -57, 10.5, 23);
      g.fillEllipse(9.5, -57, 10.5, 23);
      g.strokeEllipse(9.5, -57, 10.5, 23);
      g.fillStyle(pal.earInner, 1);
      g.fillEllipse(-9.5, -56, 5.2, 14.5);
      g.fillEllipse(9.5, -56, 5.2, 14.5);
    } else if (pal.earShape === 'cat' || pal.earShape === 'fox') {
      g.fillTriangle(-17.5, -42, -11, -61, -3, -47);
      g.strokeTriangle(-17.5, -42, -11, -61, -3, -47);
      g.fillTriangle(17.5, -42, 11, -61, 3, -47);
      g.strokeTriangle(17.5, -42, 11, -61, 3, -47);
      g.fillStyle(pal.earInner, 1);
      g.fillTriangle(-14.5, -44, -10.5, -55.5, -5.5, -46.5);
      g.fillTriangle(14.5, -44, 10.5, -55.5, 5.5, -46.5);
    } else if (pal.earShape === 'dog') {
      g.fillEllipse(-17.5, -38, 11.5, 19);
      g.strokeEllipse(-17.5, -38, 11.5, 19);
      g.fillEllipse(17.5, -38, 11.5, 19);
      g.strokeEllipse(17.5, -38, 11.5, 19);
    } else {
      // bear / panda round ears
      g.fillCircle(-13.5, -51.5, 7.8);
      g.strokeCircle(-13.5, -51.5, 7.8);
      g.fillCircle(13.5, -51.5, 7.8);
      g.strokeCircle(13.5, -51.5, 7.8);
      g.fillStyle(pal.earInner, 1);
      g.fillCircle(-13.5, -51.5, 4.2);
      g.fillCircle(13.5, -51.5, 4.2);
    }

    // Chibi Head with soft warm rim highlight
    g.fillStyle(pal.skin, 1);
    g.fillEllipse(0, -39.5, 35, 31);
    g.fillStyle(0xffffff, 0.24);
    g.fillEllipse(-7, -47, 13, 6.5);
    g.lineStyle(2.2, ink, 1);
    g.strokeEllipse(0, -39.5, 35, 31);

    // Soft pastel hair/hood tuft & crown sheen
    g.fillStyle(pal.earOuter, 0.96);
    g.fillEllipse(0, -51.5, 25, 9.5);
    g.fillCircle(-6.5, -49.5, 4.8);
    g.fillCircle(4.5, -49.5, 5.2);
    g.fillStyle(0xffffff, 0.28);
    g.fillEllipse(-4, -53, 8, 2.5);

    // Rosy watercolor cheeks
    g.fillStyle(pal.cheek, 0.56);
    g.fillEllipse(-9.8, -34.2, 7.4, 4.4);
    g.fillEllipse(9.8, -34.2, 7.4, 4.4);

    // Panda subtle eye patches
    if (pal.earShape === 'panda') {
      g.fillStyle(0x453b40, 0.85);
      g.fillEllipse(-6.6, -39.5, 8.8, 7.2);
      g.fillEllipse(6.6, -39.5, 8.8, 7.2);
    }

    // Sweet tiny nose dot + smile mouth
    g.fillStyle(pal.cheek, 0.72);
    g.fillCircle(0, -37.2, 1.3);
    g.lineStyle(1.75, ink, 0.86);
    g.beginPath();
    g.arc(0, -35.8, 3.2, 0.16, Math.PI - 0.16);
    g.strokePath();

    // Normal expressive eyes with double catchlight
    const en = this.eyesNormal;
    en.clear();
    en.fillStyle(pal.earShape === 'panda' ? 0xffffff : ink, 1);
    en.fillCircle(-6.4, -39.8, 2.7);
    en.fillCircle(6.4, -39.8, 2.7);
    en.fillStyle(0xffffff, 1);
    en.fillCircle(-5.5, -40.8, 1.0);
    en.fillCircle(7.3, -40.8, 1.0);
    en.fillCircle(-7.1, -38.9, 0.55);
    en.fillCircle(5.7, -38.9, 0.55);

    // Closed blinking eyes
    const ec = this.eyesClosed;
    ec.clear();
    ec.lineStyle(2.0, pal.earShape === 'panda' ? 0xffffff : ink, 0.95);
    ec.beginPath();
    ec.arc(-6.4, -40.2, 2.8, 0.2, Math.PI - 0.2);
    ec.strokePath();
    ec.beginPath();
    ec.arc(6.4, -40.2, 2.8, 0.2, Math.PI - 0.2);
    ec.strokePath();

    // Happy crescent eyes (during emotes & tea date smiles)
    const eh = this.eyesHappy;
    eh.clear();
    eh.lineStyle(2.2, pal.earShape === 'panda' ? 0xffffff : ink, 1);
    eh.beginPath();
    eh.arc(-6.4, -38.8, 3.2, Math.PI + 0.35, -0.35);
    eh.strokePath();
    eh.beginPath();
    eh.arc(6.4, -38.8, 3.2, Math.PI + 0.35, -0.35);
    eh.strokePath();

    // Update arm tint & nameplate background
    this.leftArm.setFillStyle(pal.outfit, 1);
    this.rightArm.setFillStyle(pal.outfit, 1);
    this.nameplate?.setStyle({ backgroundColor: pal.labelBg });
  }

  public setProfile(displayName: string, avatarKey?: string | null): void {
    const nextKey = avatarKey && AVATAR_PALETTES[avatarKey] ? avatarKey : this.avatarKey;
    const changed = nextKey !== this.avatarKey || displayName !== this.displayName;
    this.avatarKey = nextKey;
    this.displayName = displayName;
    if (changed) {
      this.redrawCharacter();
      this.nameplate.setText(this.formatNameLabel());
    }
  }

  /**
   * Moves avatar toward (x, y) using A* NavigationGrid when available so
   * characters ALWAYS route cleanly around houses, fences, pond & buildings.
   * For huge network jumps (> 420px), snaps cleanly instead of gliding through walls.
   */
  public walkTo(x: number, y: number, instantOrOpts: boolean | AvatarWalkOptions = false): void {
    const opts: AvatarWalkOptions =
      typeof instantOrOpts === 'boolean' ? { instant: instantOrOpts } : instantOrOpts;

    const dist = Math.hypot(x - this.x, y - this.y);
    if (opts.instant || (opts.fromNetwork && dist > 420)) {
      const safe = this.resolveSafePoint(x, y);
      this.setPosition(safe.x, safe.y);
      this.waypoints = [];
      this.onArriveCallback = null;
      this.setDepth(safe.y + this.depthBias);
      return;
    }

    if (this.isSeated) {
      this.setSeated(false);
    }

    this.onArriveCallback = opts.onArrive ?? null;

    if (this.navGrid) {
      const path = this.navGrid.findPath(this.x, this.y, x, y);
      if (path.length > 0) {
        this.waypoints = path;
        return;
      }
      // If start/goal cell unreachable, snap to nearest walkable point only if close
      const safe = this.resolveSafePoint(x, y);
      if (Math.hypot(safe.x - this.x, safe.y - this.y) <= 48) {
        this.waypoints = [safe];
        return;
      }
      this.waypoints = [];
      this.onArriveCallback?.();
      this.onArriveCallback = null;
      return;
    }

    this.waypoints = [{ x, y }];
  }

  public getDestination(): GridPoint | null {
    return this.waypoints.length > 0 ? this.waypoints[this.waypoints.length - 1]! : null;
  }

  private resolveSafePoint(x: number, y: number): GridPoint {
    if (!this.navGrid) return { x, y };
    if (!this.navGrid.isPointBlocked(x, y)) return { x, y };
    const cell = this.navGrid.worldToCell(x, y);
    const nearest = this.navGrid.findNearestWalkableCell(cell.x, cell.y, 10);
    if (nearest) return this.navGrid.cellToWorld(nearest.x, nearest.y);
    return { x: this.x, y: this.y };
  }

  public isWalking(): boolean {
    return this.waypoints.length > 0;
  }

  public playEmote(emote: CoupleEmoteType, durationMs = 2600): void {
    const meta = COUPLE_EMOTE_META[emote];
    this.emoteEmoji.setText(meta.emoji);
    this.emoteBubble.setVisible(true).setScale(0.3).setY(-90);
    this.eyesNormal.setVisible(false);
    this.eyesClosed.setVisible(false);
    this.eyesHappy.setVisible(true);
    this.isEmoting = true;

    this.scene.tweens.killTweensOf(this.emoteBubble);
    this.scene.tweens.add({
      targets: this.emoteBubble,
      scale: 1,
      y: -102,
      duration: 240,
      ease: 'Back.easeOut',
    });

    // Joyful hop (gentle bounce if seated)
    const hopHeight = this.isSeated ? -6 : -14;
    this.scene.tweens.add({
      targets: this.bodyGroup,
      y: this.isSeated ? 4 + hopHeight : hopHeight,
      duration: 180,
      yoyo: true,
      repeat: emote === 'cheer' || emote === 'hug' ? 2 : 1,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!this.isWalking()) this.bodyGroup.y = this.isSeated ? 4 : 0;
      },
    });

    // Rising watercolor emote particles
    const burstCount = emote === 'blossom' || emote === 'hug' ? 7 : 4;
    for (let i = 0; i < burstCount; i++) {
      const symbol =
        emote === 'blossom'
          ? '🌸'
          : emote === 'heart' || emote === 'hug' || emote === 'kiss'
            ? i % 2 === 0
              ? '💕'
              : '✨'
            : emote === 'cheer'
              ? i % 2 === 0
                ? '🎉'
                : '⭐'
              : '✨';
      const p = this.scene.add
        .text(
          this.x + (Math.random() - 0.5) * 32,
          this.y - 44 + (Math.random() - 0.5) * 14,
          symbol,
          { fontSize: `${12 + Math.floor(Math.random() * 5)}px` }
        )
        .setOrigin(0.5, 0.5)
        .setDepth(this.depth + 60);
      this.scene.tweens.add({
        targets: p,
        x: p.x + (Math.random() - 0.5) * 56,
        y: p.y - 44 - Math.random() * 26,
        alpha: { from: 1, to: 0 },
        scale: { from: 0.72, to: 1.2 },
        duration: 920 + Math.random() * 420,
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }

    this.emoteTimer?.remove(false);
    this.emoteTimer = this.scene.time.delayedCall(durationMs, () => {
      if (!this.scene) return;
      this.scene.tweens.add({
        targets: this.emoteBubble,
        scale: 0.2,
        alpha: 0,
        duration: 180,
        onComplete: () => {
          this.emoteBubble.setVisible(false).setAlpha(1);
        },
      });
      this.eyesNormal.setVisible(true);
      this.eyesHappy.setVisible(false);
      this.isEmoting = false;
    });
  }

  public tick(time: number, rawDelta: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDelta / 1000));

    // Gentle periodic eye blinking when not emoting
    if (!this.isEmoting) {
      if (this.blinkDuration > 0) {
        this.blinkDuration -= dt;
        if (this.blinkDuration <= 0) {
          this.eyesNormal.setVisible(true);
          this.eyesClosed.setVisible(false);
          this.blinkTimer = 2.6 + Math.random() * 3.4;
        }
      } else {
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
          this.blinkDuration = 0.13;
          this.eyesNormal.setVisible(false);
          this.eyesClosed.setVisible(true);
        }
      }
    }

    // Soft breathing lantern pulse at night
    if (this.nightGlowAlpha > 0.01 && this.lanternGlow) {
      const pulse = 1 + Math.sin(time * 0.0024 + this.idlePhase) * 0.06;
      this.lanternGlow.setScale(pulse);
    }

    if (this.waypoints.length > 0) {
      const next = this.waypoints[0]!;
      const dx = next.x - this.x;
      const dy = next.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 6) {
        this.setPosition(next.x, next.y);
        this.waypoints.shift();
        if (this.waypoints.length === 0) {
          this.leftLeg.setY(-2);
          this.rightLeg.setY(-2);
          this.leftArm.setAngle(0);
          this.rightArm.setAngle(0);
          this.bodyGroup.setY(0);
          this.shadow.setDisplaySize(42, 16);
          this.contactShadow.setDisplaySize(28, 7.5);
          const cb = this.onArriveCallback;
          this.onArriveCallback = null;
          cb?.();
        }
      } else {
        const step = Math.min(dist, this.moveSpeed * dt);
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
        this.walkPhase += dt * 13;

        // Facing updates smoothly
        if (Math.abs(dx) >= Math.abs(dy) * 0.55 && Math.abs(dx) > 1.2) {
          this.facing = dx < 0 ? 'left' : 'right';
          this.bodyGroup.setScale(dx < 0 ? -1 : 1, 1);
        } else {
          this.facing = dy < 0 ? 'up' : 'down';
        }

        // Bouncy walk stride matched to moveSpeed (zero foot-sliding feel)
        const bob = Math.abs(Math.sin(this.walkPhase)) * 5.2;
        this.bodyGroup.setY(-bob);
        this.leftLeg.setY(-2 + Math.sin(this.walkPhase) * 3.6);
        this.rightLeg.setY(-2 - Math.sin(this.walkPhase) * 3.6);
        this.leftArm.setAngle(Math.sin(this.walkPhase) * 24);
        this.rightArm.setAngle(-Math.sin(this.walkPhase) * 24);
        const shRatio = 1 - bob * 0.025;
        this.shadow.setDisplaySize(42 * shRatio, 16 * shRatio);
        this.contactShadow.setDisplaySize(28 * (1 - bob * 0.04), 7.5);

        // Soft throttled footstep dust puff (uses painterly tg_dust_puff & respects lowPerfMode)
        if (!this.lowPerfMode) {
          this.dustTimer += rawDelta;
          if (this.dustTimer > 280) {
            this.dustTimer = 0;
            const px = this.x + (Math.random() - 0.5) * 10;
            const py = this.y + 2;
            const puff = this.scene.textures.exists('tg_dust_puff')
              ? this.scene.add.image(px, py, 'tg_dust_puff').setDisplaySize(10, 10).setAlpha(0.55).setDepth(this.depth - 2)
              : this.scene.add.circle(px, py, 3.6, 0xf2e4d0, 0.52).setDepth(this.depth - 2);
            this.scene.tweens.add({
              targets: puff,
              y: py - 9,
              scaleX: puff.scaleX * 1.75,
              scaleY: puff.scaleY * 1.55,
              alpha: 0,
              duration: 340,
              onComplete: () => puff.destroy(),
            });
          }
        }
      }
      this.setDepth(this.y + this.depthBias);
    } else if (this.isSeated) {
      // Gentle cozy seated sway (e.g., sipping tea together)
      const sway = Math.sin(time * 0.002 + this.idlePhase);
      this.bodyGroup.setY(4 + sway * 1.1);
      this.leftArm.setAngle(-18 + sway * 3);
      if (this.seatedCupVisible) {
        const sip = Math.max(0, Math.sin(time * 0.0014 + this.idlePhase));
        this.rightArm.setAngle(-42 - sip * 10);
        this.cupBadge.setPosition(16 - sip * 4, -18 - sip * 6);
      } else {
        this.rightArm.setAngle(18 - sway * 3);
      }
      this.setDepth(this.y + this.depthBias);
    } else if (!this.isEmoting) {
      // Gentle idle breathing squash/stretch
      const breath = Math.sin(time * 0.0028 + this.idlePhase);
      this.bodyGroup.setY(breath * 1.35);
      this.leftArm.setAngle(breath * 3.8);
      this.rightArm.setAngle(-breath * 3.8);
      this.shadow.setDisplaySize(42 * (1 + breath * 0.03), 16);
      this.contactShadow.setDisplaySize(28 * (1 + breath * 0.02), 7.5);
    } else {
      // Excited arm wave while emoting
      const wave = Math.sin(time * 0.015) * 32;
      this.rightArm.setAngle(-35 + wave);
      this.leftArm.setAngle(12);
    }
  }

  public override destroy(fromScene?: boolean): void {
    this.emoteTimer?.remove(false);
    super.destroy(fromScene);
  }
}
