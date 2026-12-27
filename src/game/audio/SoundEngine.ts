/**
 * Cozy Web Audio API sound synthesizer — zero external audio file downloads,
 * instant mobile unlock on first pointer gesture, soft pastel sound palette.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(val: boolean): void {
    this.enabled = val;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume = 0.08,
    type: OscillatorType = 'sine',
    delay = 0
  ): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  playTap(): void {
    this.tone(520, 680, 0.07, 0.04, 'triangle');
  }

  playStep(): void {
    this.tone(170 + Math.random() * 40, 110, 0.045, 0.02, 'sine');
  }

  playMeow(): void {
    this.tone(620, 860, 0.14, 0.07, 'triangle', 0);
    this.tone(860, 560, 0.22, 0.06, 'sine', 0.13);
  }

  playBark(): void {
    this.tone(360, 520, 0.08, 0.08, 'triangle', 0);
    this.tone(520, 290, 0.09, 0.06, 'triangle', 0.07);
  }

  playEat(): void {
    for (let i = 0; i < 3; i++) {
      this.tone(280 + i * 25, 190, 0.06, 0.05, 'triangle', i * 0.11);
    }
  }

  playHeart(): void {
    this.tone(523.25, 659.25, 0.14, 0.06, 'sine', 0);
    this.tone(659.25, 783.99, 0.18, 0.06, 'sine', 0.09);
    this.tone(783.99, 1046.5, 0.24, 0.05, 'sine', 0.18);
  }

  playWater(): void {
    this.tone(420, 740, 0.12, 0.05, 'sine', 0);
    this.tone(620, 920, 0.1, 0.04, 'sine', 0.08);
    this.tone(510, 820, 0.12, 0.035, 'sine', 0.16);
  }

  playHarvest(): void {
    this.tone(440, 554.37, 0.1, 0.06, 'triangle', 0);
    this.tone(554.37, 659.25, 0.1, 0.06, 'triangle', 0.07);
    this.tone(659.25, 880, 0.2, 0.07, 'sine', 0.14);
  }

  playDoor(): void {
    this.tone(220, 180, 0.14, 0.06, 'triangle', 0);
    this.tone(330, 290, 0.16, 0.04, 'sine', 0.06);
  }

  playSleep(): void {
    this.tone(392, 349.23, 0.25, 0.04, 'sine', 0);
    this.tone(329.63, 261.63, 0.32, 0.04, 'sine', 0.22);
  }

  playBounce(): void {
    this.tone(240, 580, 0.12, 0.06, 'sine', 0);
  }

  playPlace(): void {
    this.tone(300, 460, 0.09, 0.06, 'triangle', 0);
  }

  playBubble(): void {
    const base = 480 + Math.random() * 260;
    this.tone(base, base * 1.45, 0.09, 0.045, 'sine', 0);
  }

  playScrub(): void {
    this.tone(240, 380, 0.055, 0.03, 'triangle', 0);
    this.tone(360, 260, 0.055, 0.025, 'triangle', 0.06);
  }

  playFishCast(): void {
    this.tone(320, 620, 0.14, 0.045, 'sine', 0);
    this.tone(620, 210, 0.16, 0.04, 'triangle', 0.12);
    this.tone(180, 120, 0.12, 0.05, 'sine', 0.25);
  }

  playFishBite(): void {
    this.tone(660, 880, 0.08, 0.07, 'square', 0);
    this.tone(880, 1100, 0.12, 0.06, 'triangle', 0.09);
  }

  playFishCatch(): void {
    this.tone(523.25, 659.25, 0.09, 0.07, 'triangle', 0);
    this.tone(659.25, 783.99, 0.09, 0.07, 'triangle', 0.09);
    this.tone(783.99, 1046.5, 0.22, 0.08, 'sine', 0.18);
  }

  playFactoryBuild(): void {
    this.tone(260, 330, 0.1, 0.06, 'triangle', 0);
    this.tone(330, 440, 0.1, 0.06, 'triangle', 0.09);
    this.tone(440, 587.33, 0.18, 0.07, 'sine', 0.18);
  }

  playTruckDeliver(): void {
    // Cheerful horn beep-beep + ascending chime
    this.tone(392, 415, 0.1, 0.06, 'triangle', 0);
    this.tone(523.25, 540, 0.12, 0.06, 'triangle', 0.14);
    this.tone(659.25, 783.99, 0.16, 0.07, 'sine', 0.3);
    this.tone(783.99, 1046.5, 0.22, 0.08, 'sine', 0.42);
  }

  playTeaChime(): void {
    // Warm cozy ceramic cup clink + gentle harp harmonic
    this.tone(659.25, 659.25, 0.18, 0.045, 'sine', 0);
    this.tone(987.77, 987.77, 0.26, 0.035, 'triangle', 0.09);
  }

  playWorldPhaseCue(phase: 'morning' | 'day' | 'sunset' | 'night'): void {
    if (phase === 'night') {
      this.tone(440, 392, 0.45, 0.025, 'sine', 0);
      this.tone(329.63, 293.66, 0.55, 0.022, 'sine', 0.2);
    } else if (phase === 'sunset') {
      this.tone(523.25, 493.88, 0.38, 0.025, 'sine', 0);
      this.tone(392, 392, 0.48, 0.022, 'sine', 0.18);
    } else if (phase === 'morning') {
      this.tone(523.25, 659.25, 0.28, 0.028, 'sine', 0);
      this.tone(783.99, 783.99, 0.34, 0.022, 'sine', 0.14);
    }
  }
}

export const soundEngine = new SoundEngine();
