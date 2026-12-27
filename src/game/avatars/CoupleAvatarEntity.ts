import Phaser from 'phaser';
import type { CoupleEmoteType } from '../core/types';
import {
  AVATAR_PALETTES,
  COUPLE_EMOTE_META,
  getAvatarPalette,
  type AvatarPalette,
} from './coupleAvatarCatalog';

export { AVATAR_PALETTES, COUPLE_EMOTE_META, getAvatarPalette, type AvatarPalette };

/**
 * Hand-crafted procedural storybook Chibi 2D player avatar for Together Garden.
 * Supports smooth walking with stride bobbing, facing flip, idle breathing,
 * synchronized emotes, speech bubbles, and interactive taps.
 */
export class CoupleAvatarEntity extends Phaser.GameObjects.Container {
  public readonly isPartner: boolean;
  private avatarKey: string;
  private displayName: string;
  private shadow!: Phaser.GameObjects.Ellipse;
  private bodyGroup!: Phaser.GameObjects.Container;
  private leftLeg!: Phaser.GameObjects.Ellipse;
  private rightLeg!: Phaser.GameObjects.Ellipse;
  private leftArm!: Phaser.GameObjects.Ellipse;
  private rightArm!: Phaser.GameObjects.Ellipse;
  private charGfx!: Phaser.GameObjects.Graphics;
  private eyesHappy!: Phaser.GameObjects.Graphics;
  private eyesNormal!: Phaser.GameObjects.Graphics;
  private nameplate!: Phaser.GameObjects.Text;
  private emoteBubble!: Phaser.GameObjects.Container;
  private emoteEmoji!: Phaser.GameObjects.Text;
  private emoteTimer?: Phaser.Time.TimerEvent;
  private targetPos: { x: number; y: number } | null = null;
  private walkPhase = 0;
  private dustTimer = 0;
  private idlePhase = Math.random() * Math.PI * 2;
  private moveSpeed = 165;
  private isEmoting = false;

  constructor(
    scene: Phaser.Scene,
    opts: {
      x: number;
      y: number;
      avatarKey?: string | null;
      displayName: string;
      isPartner: boolean;
      onTap?: () => void;
    }
  ) {
    super(scene, opts.x, opts.y);
    this.isPartner = opts.isPartner;
    this.avatarKey = opts.avatarKey ?? (opts.isPartner ? 'bear_honey' : 'bunny_peach');
    this.displayName = opts.displayName;

    this.buildVisuals();
    this.setDepth(opts.y);
    scene.add.existing(this);

    if (opts.onTap) {
      const hitArea = new Phaser.Geom.Circle(0, -24, 28);
      this.setInteractive(hitArea, Phaser.Geom.Circle.Contains);
      this.input!.cursor = 'pointer';
      this.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        if (p.getDistance() > 14) return;
        ev.stopPropagation();
        opts.onTap?.();
      });
    }
  }

  private buildVisuals(): void {
    const pal = getAvatarPalette(this.avatarKey);
    const ink = 0x52352c;

    this.shadow = this.scene.add.ellipse(0, 3, 30, 11, 0x3b261d, 0.24);
    this.add(this.shadow);

    this.bodyGroup = this.scene.add.container(0, 0);

    // Cute tiny shoes / legs
    this.leftLeg = this.scene.add.ellipse(-6, -2, 10, 8, 0x6b4738, 1).setStrokeStyle(2, ink);
    this.rightLeg = this.scene.add.ellipse(6, -2, 10, 8, 0x6b4738, 1).setStrokeStyle(2, ink);
    this.bodyGroup.add([this.leftLeg, this.rightLeg]);

    // Swinging little arms
    this.leftArm = this.scene.add.ellipse(-15, -18, 9, 13, pal.outfit, 1).setStrokeStyle(2, ink);
    this.rightArm = this.scene.add.ellipse(15, -18, 9, 13, pal.outfit, 1).setStrokeStyle(2, ink);
    this.bodyGroup.add([this.leftArm, this.rightArm]);

    // Rounded storybook chibi body + hood/ears + rosy head
    this.charGfx = this.scene.add.graphics();
    this.bodyGroup.add(this.charGfx);

    // Normal & happy eyes overlays
    this.eyesNormal = this.scene.add.graphics();
    this.eyesHappy = this.scene.add.graphics().setVisible(false);
    this.bodyGroup.add([this.eyesNormal, this.eyesHappy]);

    this.add(this.bodyGroup);

    // Nameplate pill with soft warm tone
    this.nameplate = this.scene.add
      .text(0, -68, this.formatNameLabel(), {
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
    const bubbleBg = this.scene.add.circle(0, 0, 16, 0xffffff, 0.96).setStrokeStyle(2.2, pal.accent, 0.95);
    const bubbleTail = this.scene.add.triangle(0, 16, -5, 0, 5, 0, 0, 7, 0xffffff, 0.96);
    this.emoteEmoji = this.scene.add.text(0, -1, '💖', { fontSize: '16px' }).setOrigin(0.5, 0.5);
    this.emoteBubble = this.scene.add.container(0, -96, [bubbleTail, bubbleBg, this.emoteEmoji]).setVisible(false);
    this.add(this.emoteBubble);
  }

  private formatNameLabel(): string {
    const base = (this.displayName || (this.isPartner ? 'Người yêu' : 'Bạn')).slice(0, 14);
    return this.isPartner ? `💕 ${base}` : base;
  }

  private redrawCharacter(): void {
    const pal = getAvatarPalette(this.avatarKey);
    const ink = 0x52352c;
    const g = this.charGfx;
    g.clear();

    // Body hoodie/dress torso
    g.fillStyle(pal.outfit, 1);
    g.lineStyle(2.2, ink, 1);
    g.fillRoundedRect(-14, -27, 28, 22, 10);
    g.strokeRoundedRect(-14, -27, 28, 22, 10);

    // Cozy collar scarf trim
    g.fillStyle(pal.outfitTrim, 1);
    g.fillRoundedRect(-11, -27, 22, 7, 4);
    g.lineStyle(1.6, ink, 0.7);
    g.strokeRoundedRect(-11, -27, 22, 7, 4);

    // Small chest heart emblem
    g.fillStyle(pal.accent, 0.9);
    g.fillCircle(-2, -14, 2.2);
    g.fillCircle(2, -14, 2.2);
    g.fillTriangle(-4.1, -13, 4.1, -13, 0, -9.2);

    // Species ears behind head
    g.fillStyle(pal.earOuter, 1);
    g.lineStyle(2.2, ink, 1);
    if (pal.earShape === 'bunny') {
      g.fillEllipse(-9, -56, 10, 22);
      g.strokeEllipse(-9, -56, 10, 22);
      g.fillEllipse(9, -56, 10, 22);
      g.strokeEllipse(9, -56, 10, 22);
      g.fillStyle(pal.earInner, 1);
      g.fillEllipse(-9, -55, 5, 14);
      g.fillEllipse(9, -55, 5, 14);
    } else if (pal.earShape === 'cat' || pal.earShape === 'fox') {
      g.fillTriangle(-17, -42, -11, -60, -3, -47);
      g.strokeTriangle(-17, -42, -11, -60, -3, -47);
      g.fillTriangle(17, -42, 11, -60, 3, -47);
      g.strokeTriangle(17, -42, 11, -60, 3, -47);
      g.fillStyle(pal.earInner, 1);
      g.fillTriangle(-14, -44, -10.5, -55, -5.5, -46);
      g.fillTriangle(14, -44, 10.5, -55, 5.5, -46);
    } else if (pal.earShape === 'dog') {
      g.fillEllipse(-17, -38, 11, 18);
      g.strokeEllipse(-17, -38, 11, 18);
      g.fillEllipse(17, -38, 11, 18);
      g.strokeEllipse(17, -38, 11, 18);
    } else {
      // bear / panda round ears
      g.fillCircle(-13, -51, 7.5);
      g.strokeCircle(-13, -51, 7.5);
      g.fillCircle(13, -51, 7.5);
      g.strokeCircle(13, -51, 7.5);
      g.fillStyle(pal.earInner, 1);
      g.fillCircle(-13, -51, 4);
      g.fillCircle(13, -51, 4);
    }

    // Chibi Head
    g.fillStyle(pal.skin, 1);
    g.lineStyle(2.4, ink, 1);
    g.fillEllipse(0, -39, 34, 30);
    g.strokeEllipse(0, -39, 34, 30);

    // Soft pastel hair tuft/bangs on crown
    g.fillStyle(pal.earOuter, 0.92);
    g.fillEllipse(0, -51, 24, 9);
    g.fillCircle(-6, -49, 4.5);
    g.fillCircle(4, -49, 5);

    // Rosy cheeks
    g.fillStyle(pal.cheek, 0.55);
    g.fillEllipse(-9.5, -34, 7, 4.2);
    g.fillEllipse(9.5, -34, 7, 4.2);

    // Panda subtle eye patches
    if (pal.earShape === 'panda') {
      g.fillStyle(0x453b40, 0.85);
      g.fillEllipse(-6.5, -39, 8.5, 7);
      g.fillEllipse(6.5, -39, 8.5, 7);
    }

    // Smile mouth
    g.lineStyle(1.8, ink, 0.85);
    g.beginPath();
    g.arc(0, -36, 3.2, 0.15, Math.PI - 0.15);
    g.strokePath();

    // Normal eyes
    const en = this.eyesNormal;
    en.clear();
    en.fillStyle(pal.earShape === 'panda' ? 0xffffff : ink, 1);
    en.fillCircle(-6.2, -39.5, 2.5);
    en.fillCircle(6.2, -39.5, 2.5);
    en.fillStyle(0xffffff, 1);
    en.fillCircle(-5.4, -40.4, 0.9);
    en.fillCircle(7.0, -40.4, 0.9);

    // Happy crescent eyes (during emotes)
    const eh = this.eyesHappy;
    eh.clear();
    eh.lineStyle(2.2, pal.earShape === 'panda' ? 0xffffff : ink, 1);
    eh.beginPath();
    eh.arc(-6.2, -38.5, 3.2, Math.PI + 0.35, -0.35);
    eh.strokePath();
    eh.beginPath();
    eh.arc(6.2, -38.5, 3.2, Math.PI + 0.35, -0.35);
    eh.strokePath();

    // Update arm tint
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

  public walkTo(x: number, y: number, instant = false): void {
    if (instant) {
      this.setPosition(x, y);
      this.targetPos = null;
      this.setDepth(y);
      return;
    }
    this.targetPos = { x, y };
  }

  public isWalking(): boolean {
    return this.targetPos !== null;
  }

  public playEmote(emote: CoupleEmoteType, durationMs = 2600): void {
    const meta = COUPLE_EMOTE_META[emote];
    this.emoteEmoji.setText(meta.emoji);
    this.emoteBubble.setVisible(true).setScale(0.3).setY(-88);
    this.eyesNormal.setVisible(false);
    this.eyesHappy.setVisible(true);
    this.isEmoting = true;

    this.scene.tweens.killTweensOf(this.emoteBubble);
    this.scene.tweens.add({
      targets: this.emoteBubble,
      scale: 1,
      y: -100,
      duration: 240,
      ease: 'Back.easeOut',
    });

    // Joyful hop!
    this.scene.tweens.add({
      targets: this.bodyGroup,
      y: -14,
      duration: 180,
      yoyo: true,
      repeat: emote === 'cheer' || emote === 'hug' ? 2 : 1,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!this.isWalking()) this.bodyGroup.y = 0;
      },
    });

    // Rising watercolor emote particles
    const burstCount = emote === 'blossom' || emote === 'hug' ? 8 : 5;
    for (let i = 0; i < burstCount; i++) {
      const symbol =
        emote === 'blossom'
          ? '🌸'
          : emote === 'heart' || emote === 'hug' || emote === 'kiss'
            ? i % 2 === 0 ? '💕' : '✨'
            : emote === 'cheer'
              ? i % 2 === 0 ? '🎉' : '⭐'
              : '✨';
      const p = this.scene.add
        .text(
          this.x + (Math.random() - 0.5) * 32,
          this.y - 42 + (Math.random() - 0.5) * 14,
          symbol,
          { fontSize: `${12 + Math.floor(Math.random() * 5)}px` }
        )
        .setOrigin(0.5, 0.5)
        .setDepth(this.depth + 60);
      this.scene.tweens.add({
        targets: p,
        x: p.x + (Math.random() - 0.5) * 58,
        y: p.y - 46 - Math.random() * 28,
        alpha: { from: 1, to: 0 },
        scale: { from: 0.7, to: 1.25 },
        duration: 950 + Math.random() * 450,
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
    if (this.targetPos) {
      const dx = this.targetPos.x - this.x;
      const dy = this.targetPos.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 4) {
        this.setPosition(this.targetPos.x, this.targetPos.y);
        this.targetPos = null;
        this.leftLeg.setY(-2);
        this.rightLeg.setY(-2);
        this.leftArm.setAngle(0);
        this.rightArm.setAngle(0);
      } else {
        const step = Math.min(dist, this.moveSpeed * dt);
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
        this.walkPhase += dt * 13;

        // Subtle horizontal facing lean
        if (Math.abs(dx) > 1.5) {
          this.bodyGroup.setScale(dx < 0 ? -1 : 1, 1);
        }

        // Bouncy walk stride!
        const bob = Math.abs(Math.sin(this.walkPhase)) * 5.5;
        this.bodyGroup.setY(-bob);
        this.leftLeg.setY(-2 + Math.sin(this.walkPhase) * 3.5);
        this.rightLeg.setY(-2 - Math.sin(this.walkPhase) * 3.5);
        this.leftArm.setAngle(Math.sin(this.walkPhase) * 24);
        this.rightArm.setAngle(-Math.sin(this.walkPhase) * 24);
        this.shadow.setScale(1 - bob * 0.022, 1);

        // Soft footstep dust puff
        this.dustTimer += rawDelta;
        if (this.dustTimer > 220) {
          this.dustTimer = 0;
          const puff = this.scene.add.circle(this.x + (Math.random() - 0.5) * 10, this.y + 2, 3.8, 0xf2e4d0, 0.55).setDepth(this.depth - 2);
          this.scene.tweens.add({
            targets: puff,
            y: puff.y - 8,
            scale: 1.9,
            alpha: 0,
            duration: 340,
            onComplete: () => puff.destroy(),
          });
        }
      }
      this.setDepth(this.y);
    } else if (!this.isEmoting) {
      // Gentle idle breathing squash/stretch
      const breath = Math.sin(time * 0.0028 + this.idlePhase);
      this.bodyGroup.setY(breath * 1.4);
      this.leftArm.setAngle(breath * 4);
      this.rightArm.setAngle(-breath * 4);
      this.shadow.setScale(1 + breath * 0.03, 1);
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
