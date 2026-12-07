import type { BackroomsMap } from '@spritebreach/shared';
import type { AudioEngine } from './AudioEngine.js';

/**
 * Ambiência sutil de passos distantes ao fundo (sem alucinações visuais ou sustos falsos na nuca).
 * Apenas passos abafados bem ao longe nos corredores para manter a sensação de que o lugar não está vazio.
 * ZERO PointLights dinâmicos e ZERO alocações no loop de 60 FPS!
 */
export class PsychologicalHorrorDirector {
  private distantStepsRemaining = 0;
  private distantStepNextAt = 0;
  private stepX = 0;
  private stepZ = 0;
  private stepDirX = 0;
  private stepDirZ = 1;
  private nextEventAt = 0;
  private disposed = false;

  update(
    nowMs: number,
    _dtSec: number,
    _timeSec: number,
    _map: BackroomsMap,
    audio: AudioEngine,
    playerX: number,
    playerZ: number,
    closestAggressiveDist: number,
  ): void {
    if (this.disposed) return;

    if (this.nextEventAt === 0) {
      this.nextEventAt = nowMs + 28000 + Math.random() * 20000;
      return;
    }

    if (this.distantStepsRemaining > 0 && nowMs >= this.distantStepNextAt) {
      this.stepX += this.stepDirX * 1.4;
      this.stepZ += this.stepDirZ * 1.4;
      audio.playPsychologicalSpatial(
        'fx_stalker_steps',
        this.stepX,
        0.35,
        this.stepZ,
        0.16,
        0.92,
      );
      this.distantStepsRemaining--;
      this.distantStepNextAt = nowMs + 420 + Math.random() * 140;
    }

    if (closestAggressiveDist < 16) return;

    if (nowMs >= this.nextEventAt && this.distantStepsRemaining === 0) {
      this.nextEventAt = nowMs + 36000 + Math.random() * 26000;
      // Origem bem distante nos corredores (16m..24m) caminhando de passagem ao fundo
      const ang = Math.random() * Math.PI * 2;
      const dist = 16 + Math.random() * 8;
      this.stepX = playerX + Math.cos(ang) * dist;
      this.stepZ = playerZ + Math.sin(ang) * dist;
      const walkAng = ang + (Math.random() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5);
      this.stepDirX = Math.cos(walkAng);
      this.stepDirZ = Math.sin(walkAng);
      this.distantStepsRemaining = 3;
      this.distantStepNextAt = nowMs;
    }
  }

  dispose(): void {
    this.disposed = true;
  }
}
