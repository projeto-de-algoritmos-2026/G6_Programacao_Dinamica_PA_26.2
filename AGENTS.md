---
description: Regras arquiteturais, invariantes de performance Three.js e fluxo de build/testes do SPRITEBREACH.
---

# SPRITEBREACH — Guia Arquitetural para Agentes (Antigravity)

`SPRITEBREACH` é um extraction shooter PvPvE de terror PS1 nas Backrooms (9 zonas, 12 entidades *uncanny*, 16 rádios colecionáveis espaciais 3D) com otimização de mochila via **Programação Dinâmica (Knapsack 0/1)**.

## 1. Arquitetura Monorepo & Ordem Obrigatória de Build
- `shared/`: tipos (`types/game.ts`), catálogo de itens/armas/rádios (`items/catalog.ts`), gerador determinístico de mapa (`world/backroomsGen.ts`), colisão/raycast (`world/collision.ts`) e algoritmo Knapsack 0/1 (`algorithms/knapsack.ts`).
- `server/`: sala Colyseus (`rooms/RaidRoom.ts`), schema de estado (`schema/RaidState.ts`) e IA única por espécie (`ai/EntityManager.ts`).
- `client/`: renderizador PS1 (`engine/PS1Renderer.ts`), construtor de mapa com AO + instancing (`engine/BackroomsBuilder.ts`), áudio espacial 3D (`engine/AudioEngine.ts`), loop principal (`engine/GameEngine.ts`), modelos modularizados (`engine/models/*` re-exportados via `engine/ModelRegistry.ts`) e UI React/Zustand (`ui/*`, `store/gameStore.ts`).

**Regra crítica de build**: `server/` e `client/` consomem `@spritebreach/shared` a partir de `shared/dist/`. Sempre execute **nessa ordem** após qualquer edição:
```bash
npm run build && npm run typecheck && npm test
```

## 2. Princípios de Código (SOLID, DRY, KISS, YAGNI)
- **SRP (Responsabilidade Única)**: mantenha modelos 3D separados em `client/src/engine/models/` (`assetCache.ts`, `spriteRig.ts`, `playerRig.ts`, `radioModels.ts`, `pickupRig.ts`, `entityFeaturedRigs.ts`, `entityAnalogRigs.ts`, `entityRigs.ts`). Não volte a inflar `ModelRegistry.ts`.
- **OCP (Aberto/Fechado)**: adicione novas entidades via mapa `ENTITY_FACTORIES` em `entityRigs.ts` e novos itens/rádios via `LOOT_CATALOG` em `shared/src/items/catalog.ts`.
- **DRY**: reutilize `getCachedPS1Lambert(hex)` de `assetCache.ts`, geometrias compartilhadas e pools de objetos.
- **KISS & YAGNI**: evite abstrações especulativas e remova código/assets não referenciados.

## 3. Invariantes Rígidas de Performance (Three.js / WebGL)
1. **ZERO `PointLight` dinâmicos em entidades ou pickups**: adicionar/remover `PointLight` na cena altera `NUM_POINT_LIGHTS` e força recompilação síncrona de todos os shaders (causando lag spikes de 150–400ms ao matar monstros ou pegar itens). Use sempre a única `accentLight` reutilizável em `GameEngine.ts`.
2. **Zero alocações no loop de 60 FPS**: nunca instancie `new THREE.Vector3()`, `new THREE.Color()`, `Geometry` ou `Material` dentro de `requestAnimationFrame` ou `spawnTracer`/`spawnImpact`. Use scratch fields e pools.
3. **Instancing & Frustum Culling**: toda decoração repetida em `BackroomsBuilder.ts` deve usar `THREE.InstancedMesh` com `computeBoundingSphere()` e `frustumCulled = true`.
4. **GLB compatível com Three.js moderno**: todo `.glb` em `client/public/models/` deve usar `pbrMetallicRoughness` (nunca `KHR_materials_pbrSpecularGlossiness`) e esconder/remover malhas de colisão de debug.
5. **Liberação de VRAM**: qualquer novo recurso WebGL criado por raid deve ser descartado em `dispose()`.

## 4. Invariantes de Áudio & Assets
- Paridade **1:1 obrigatória** entre `ALL_SOUNDS` em `client/src/engine/AudioEngine.ts` e os arquivos `.mp3` em `client/public/audio/`.
- Faixas longas de rádio (`radio_*`) devem permanecer em **lazy-load** (nunca no `preloadAll()`).
- Use exclusivamente áudio **CC0 / Domínio Público** ou composições originais sintetizadas, registrando créditos em `client/public/audio/README.md`.

## 5. Skills Disponíveis no Projeto
Antes de executar qualquer uma das tarefas abaixo, consulte a skill correspondente em `.agents/skills/`:
- **Auditoria de performance & integridade**: `.agents/skills/perf-audit-threejs/SKILL.md`
- **Adicionar novo rádio colecionável uncanny**: `.agents/skills/add-uncanny-radio/SKILL.md`
- **Adicionar nova espécie de entidade**: `.agents/skills/add-entity-species/SKILL.md`
