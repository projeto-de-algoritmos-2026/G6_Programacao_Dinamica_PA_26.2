import type { WeaponId } from '@spritebreach/shared';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private humGain: GainNode | null = null;
  private muted = false;

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.startBackroomsHum();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private startBackroomsHum(): void {
    if (!this.ctx) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 60;
    osc2.type = 'sine';
    osc2.frequency.value = 120;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 190;

    gain.gain.value = 0.025;
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc1.start();
    osc2.start();
    this.humGain = gain;
  }

  playShot(weaponId: WeaponId): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = weaponId === 'shotgun' ? 'sawtooth' : 'square';

    const startFreq = weaponId === 'smg' ? 320 : weaponId === 'pistol' ? 260 : weaponId === 'shotgun' ? 140 : 210;
    const dur = weaponId === 'shotgun' ? 0.16 : 0.09;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + dur);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  playHitmarker(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250, now);
    osc.frequency.exponentialRampToValueAtTime(750, now + 0.045);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playSpriteChirp(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.16);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  playExtractionBeep(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /**
   * Som macabro de terror analógico (FM dissonante / estática VHS) quando
   * uma entidade bizarra trava a perseguição perto do jogador.
   */
  playHorrorScreech(intensity = 1.0): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const master = this.ctx.createGain();

    carrier.type = 'sawtooth';
    mod.type = 'square';
    carrier.frequency.setValueAtTime(190, now);
    carrier.frequency.exponentialRampToValueAtTime(640, now + 0.14);
    carrier.frequency.exponentialRampToValueAtTime(95, now + 0.55);

    mod.frequency.setValueAtTime(47, now);
    modGain.gain.setValueAtTime(220, now);

    const vol = Math.min(0.14, 0.05 + intensity * 0.09);
    master.gain.setValueAtTime(vol, now);
    master.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(master);
    master.connect(this.ctx.destination);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 0.6);
    mod.stop(now + 0.6);
  }

  dispose(): void {
    if (this.humGain) {
      this.humGain.disconnect();
      this.humGain = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
