---
name: add-uncanny-radio
description: >-
  Step-by-step workflow to add a new rare collectible uncanny radio with 3D spatial looping audio and a unique 3D PS1 model.
  Use when the user asks to add a new uncanny song, haunted radio, or collectible audio relic to SPRITEBREACH.
---

# Add a Collectible Uncanny Radio

Adiciona um rádio colecionável único com áudio espacial 3D contínuo, modelo 3D exclusivo e balanceamento para o Knapsack 0/1.

## Steps

1. **Masterizar o áudio (`client/public/audio/radio_<id>.mp3`)**:
   - Use apenas gravações **Domínio Público / CC0** ou composição original sintetizada.
   - Gere um loop contínuo de ~20s com crossfade de 1.6s nas pontas, filtro AM (`highpass`/`lowpass`), leve `vibrato`, eco de corredor (`aecho`), chiado sutil e `loudnorm=I=-16:TP=-1.5` (`112k` mono MP3).
   - Registre a fonte em `client/public/audio/README.md`.
2. **Cadastrar no catálogo compartilhado (`shared/src/items/catalog.ts`)**:
   - Adicione `'radio_<id>'` ao union type `RadioTrackId`.
   - Adicione a entrada em `LOOT_CATALOG` com `isRadio: true`, `radioTrack: 'radio_<id>'`, peso (`3–6 kg`) e valor (`235–360`) balanceados para o Knapsack `W = 20`.
3. **Registrar spawn no mapa (`shared/src/world/backroomsGen.ts`)**:
   - Adicione `{ catalogId: 'radio_<id>', preferredZones: [...] }` em `radioCatalogPool`.
4. **Registrar no motor de áudio (`client/src/engine/AudioEngine.ts`)**:
   - Adicione `'radio_<id>'` em `SoundId` e `ALL_SOUNDS` (mantendo o lazy-load automático via `!id.startsWith('radio_')` em `preloadAll`).
5. **Criar modelo 3D único (`client/src/engine/models/radioModels.ts`)**:
   - Adicione um bloco `if (catalogId === 'radio_<id>')` em `buildRadio3D()` usando `getCachedPS1Lambert(...)`.
   - **Nunca** adicione `new THREE.PointLight` no modelo (a `accentLight` única em `GameEngine.ts` cuida do brilho local).
   - Use `spinParts` ou `swingPivot` para animações temáticas leves.
6. **Validar**:
   ```bash
   python3 .agents/skills/perf-audit-threejs/scripts/audit.py --full
   ```
