import {
  castRayGrid,
  resolveCircleGridCollision,
  type BackroomsMap,
  type EntityKind,
} from '@spritebreach/shared';
import { EntitySchema, PlayerSchema, RaidState } from '../schema/RaidState.js';

interface EntityRuntime {
  stunnedUntil: number;
  alertedUntil: number;
  targetX: number;
  targetZ: number;
  attackCooldownUntil: number;
  patrolTimer: number;
}

const ENTITY_CONFIG: Record<
  EntityKind,
  {
    patrolSpeed: number;
    chaseSpeed: number;
    sightRange: number;
    damage: number;
    maxHp: number;
    erraticBurst?: boolean;
  }
> = {
  bacteria: { patrolSpeed: 2.4, chaseSpeed: 6.2, sightRange: 17, damage: 18, maxHp: 110, erraticBurst: true },
  camhead: { patrolSpeed: 2.3, chaseSpeed: 5.8, sightRange: 21, damage: 17, maxHp: 100 },
  watcher: { patrolSpeed: 2.1, chaseSpeed: 5.4, sightRange: 25, damage: 22, maxHp: 95, erraticBurst: true },
  mannequin: { patrolSpeed: 1.8, chaseSpeed: 7.4, sightRange: 16, damage: 22, maxHp: 90, erraticBurst: true },
  partygoer: { patrolSpeed: 2.6, chaseSpeed: 6.3, sightRange: 18, damage: 19, maxHp: 105, erraticBurst: true },
  smiler: { patrolSpeed: 2.5, chaseSpeed: 6.4, sightRange: 21, damage: 28, maxHp: 130 },
  glitch_phantom: { patrolSpeed: 3.1, chaseSpeed: 7.2, sightRange: 22, damage: 25, maxHp: 115, erraticBurst: true },
  whisper_mouth: { patrolSpeed: 2.2, chaseSpeed: 5.9, sightRange: 19, damage: 20, maxHp: 85, erraticBurst: true },
  shadow_crowd: { patrolSpeed: 2.5, chaseSpeed: 6.0, sightRange: 20, damage: 21, maxHp: 105 },
  inverted_crawler: { patrolSpeed: 2.7, chaseSpeed: 7.1, sightRange: 18, damage: 24, maxHp: 100, erraticBurst: true },
};

export class EntityManager {
  private runtime = new Map<string, EntityRuntime>();

  spawnFromMap(state: RaidState, map: BackroomsMap): void {
    map.entitySpawns.forEach((sp, index) => {
      const entity = new EntitySchema();
      entity.id = `ent_${index + 1}`;
      entity.kind = sp.kind;
      entity.x = sp.x;
      entity.z = sp.z;
      entity.yaw = Math.random() * Math.PI * 2;
      entity.state = 'patrol';
      entity.hp = ENTITY_CONFIG[sp.kind].maxHp;
      state.entities.set(entity.id, entity);

      this.runtime.set(entity.id, {
        stunnedUntil: 0,
        alertedUntil: 0,
        targetX: sp.x,
        targetZ: sp.z,
        attackCooldownUntil: 0,
        patrolTimer: 0,
      });
    });
  }

  alertNearby(x: number, z: number, radius: number, now: number, durationMs = 6000): void {
    for (const [id, rt] of this.runtime.entries()) {
      rt.targetX = x;
      rt.targetZ = z;
      if (now < rt.stunnedUntil) continue;
      // A distância é verificada no update ou aqui se passarmos state; mantemos simples:
      rt.alertedUntil = Math.max(rt.alertedUntil, now + durationMs);
      void id;
    }
  }

  alertInRadius(state: RaidState, x: number, z: number, radius: number, now: number): void {
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt || now < rt.stunnedUntil) return;
      const dist = Math.hypot(entity.x - x, entity.z - z);
      if (dist <= radius) {
        rt.targetX = x;
        rt.targetZ = z;
        rt.alertedUntil = now + 7000;
        entity.state = 'chase';
      }
    });
  }

  stunInRadius(state: RaidState, x: number, z: number, radius: number, now: number, stunMs = 5000): number {
    let stunnedCount = 0;
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt) return;
      const dist = Math.hypot(entity.x - x, entity.z - z);
      if (dist <= radius) {
        rt.stunnedUntil = now + stunMs;
        entity.state = 'stunned';
        stunnedCount++;
      }
    });
    return stunnedCount;
  }

  update(
    state: RaidState,
    map: BackroomsMap,
    dtSec: number,
    now: number,
    onDamagePlayer: (player: PlayerSchema, damage: number, sourceLabel: string) => void,
  ): void {
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt || entity.hp <= 0) return;

      const cfg = ENTITY_CONFIG[(entity.kind as EntityKind) || 'bacteria'] ?? ENTITY_CONFIG.bacteria;

      if (now < rt.stunnedUntil) {
        entity.state = 'stunned';
        return;
      }

      // Buscar jogador vivo mais próximo visível ou carregando Sprite brilhante
      let nearestPlayer: PlayerSchema | null = null;
      let nearestDist = Infinity;

      state.players.forEach((p) => {
        if (!p.alive || p.extracted) return;
        const dist = Math.hypot(p.x - entity.x, p.z - entity.z);
        const spriteBonus = p.carriedSpriteType ? 6 : 0;
        const effectiveSight = cfg.sightRange + spriteBonus;
        if (dist <= effectiveSight && dist < nearestDist) {
          const dx = (p.x - entity.x) / Math.max(0.001, dist);
          const dz = (p.z - entity.z) / Math.max(0.001, dist);
          const ray = castRayGrid(map, entity.x, entity.z, dx, dz, dist, 0.35);
          if (!ray.hit || dist < 3.5) {
            nearestDist = dist;
            nearestPlayer = p;
          }
        }
      });

      let speed = cfg.patrolSpeed;
      if (nearestPlayer) {
        const target = nearestPlayer as PlayerSchema;
        rt.targetX = target.x;
        rt.targetZ = target.z;
        entity.state = 'chase';
        // Movimento errático de terror (pausas congeladas + investidas súbitas estilo stop-motion!)
        if (cfg.erraticBurst) {
          const pulse = Math.sin(now * 0.0065 + id.length * 1.7);
          speed = pulse < -0.55 ? cfg.chaseSpeed * 0.12 : cfg.chaseSpeed * 1.18;
        } else {
          speed = cfg.chaseSpeed;
        }

        if (nearestDist <= 1.7 && now >= rt.attackCooldownUntil) {
          rt.attackCooldownUntil = now + 1150;
          onDamagePlayer(target, cfg.damage, entity.kind);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        speed = cfg.chaseSpeed * 0.9;
      } else {
        entity.state = 'patrol';
        rt.patrolTimer -= dtSec;
        const distToPatrol = Math.hypot(rt.targetX - entity.x, rt.targetZ - entity.z);
        if (rt.patrolTimer <= 0 || distToPatrol < 1.0) {
          rt.patrolTimer = 2.5 + Math.random() * 3.0;
          const angle = Math.random() * Math.PI * 2;
          const step = 6 + Math.random() * 8;
          rt.targetX = entity.x + Math.cos(angle) * step;
          rt.targetZ = entity.z + Math.sin(angle) * step;
        }
      }

      const dx = rt.targetX - entity.x;
      const dz = rt.targetZ - entity.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.25) {
        const nx = dx / dist;
        const nz = dz / dist;
        entity.yaw = Math.atan2(nx, nz);

        const next = resolveCircleGridCollision(
          map,
          entity.x + nx * speed * dtSec,
          entity.z + nz * speed * dtSec,
          0.45,
        );
        // Se travar em parede durante patrulha, sorteia nova direção
        if (Math.hypot(next.x - entity.x, next.z - entity.z) < 0.01 && entity.state === 'patrol') {
          rt.patrolTimer = 0;
        }
        entity.x = next.x;
        entity.z = next.z;
      }
    });
  }
}
