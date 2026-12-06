---
name: add-entity-species
description: >-
  End-to-end procedure for adding a new uncanny Backrooms monster species with unique AI, 3D rig, and spatial audio.
  Use when the user asks to add, replace, or overhaul an enemy entity in SPRITEBREACH.
---

# Add an Uncanny Entity Species

Guia completo para adicionar uma nova criatura com IA própria, rig 3D otimizado e passos/vocalizações 3D espaciais.

## Steps

1. **Tipo compartilhado (`shared/src/types/game.ts`)**:
   - Adicione o identificador em `EntityKind`.
2. **Spawn espaçado (`shared/src/world/backroomsGen.ts`)**:
   - Use `addSpacedEntities(zone, '<kind>', count, minDistGlobal)` mantendo distância global mínima (`>= 9–11` células) para encontros isolados e imponentes.
3. **IA única no servidor (`server/src/ai/EntityManager.ts`)**:
   - Adicione os stats em `ENTITY_CONFIG`.
   - Implemente comportamento único no `switch (kind)` usando `hasLineOfSight()` (sempre respeitando paredes) e `playerLookDot()` se depender de contato visual.
4. **Modelo 3D & Rig (`client/src/engine/models/`)**:
   - Se usar `.glb` em `client/public/models/`, valide que não usa `KHR_materials_pbrSpecularGlossiness` e que malhas de colisão estão ocultas/removidas.
   - Implemente `create<Name>Rig()` em `entityFeaturedRigs.ts` (ou `entityAnalogRigs.ts`) **sem `PointLight` dinâmico** e com `frustumCulled = false` em `SkinnedMesh`es.
   - Registre em `ENTITY_FACTORIES` em `client/src/engine/models/entityRigs.ts`.
   - Se adicionar novo `.glb`, inclua a chave em `preloadAllModels()` em `client/src/engine/models/assetCache.ts`.
5. **Áudio 3D espacial (`client/src/engine/AudioEngine.ts` e `GameEngine.ts`)**:
   - Configure vocalização em `playEntityVocal()` e perfil de passos em `playEntityFootstep()` (com `stride` proporcional em `GameEngine.ts`).
6. **Validar**:
   ```bash
   python3 .agents/skills/perf-audit-threejs/scripts/audit.py --full
   ```
