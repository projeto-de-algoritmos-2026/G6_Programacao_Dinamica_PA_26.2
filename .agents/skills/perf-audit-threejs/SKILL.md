---
name: perf-audit-threejs
description: >-
  Runs an automated performance, architecture, GLB material compatibility, and audio parity audit across SPRITEBREACH.
  Use when checking for lag spikes, validating refactors, inspecting GLB models, or verifying repo hygiene before finishing a task.
---

# SPRITEBREACH Performance & Architecture Audit

Executa a auditoria automatizada de invariantes de GPU, arquitetura SOLID, compatibilidade de modelos `.glb` e paridade 1:1 de áudio do projeto.

## Steps

1. Execute o script de auditoria rápida:
   ```bash
   python3 .agents/skills/perf-audit-threejs/scripts/audit.py
   ```
2. Para validação completa (incluindo `build`, `typecheck` e `vitest`), rode:
   ```bash
   python3 .agents/skills/perf-audit-threejs/scripts/audit.py --full
   ```
3. Se qualquer verificação falhar:
   - **`PointLight` fora de `GameEngine.ts`**: remova o `PointLight` do rig/pickup e use emissivo ou a `accentLight` única de `GameEngine.ts`.
   - **`KHR_materials_pbrSpecularGlossiness` em `.glb`**: converta os materiais do GLB para `pbrMetallicRoughness` padrão antes de testar no navegador.
   - **Paridade de áudio (`missing` / `extra`)**: sincronize `ALL_SOUNDS` em `client/src/engine/AudioEngine.ts` com `client/public/audio/*.mp3`.
   - **Arquivo monolítico (`> 1100` linhas)**: avalie extrair responsabilidades por SRP.
