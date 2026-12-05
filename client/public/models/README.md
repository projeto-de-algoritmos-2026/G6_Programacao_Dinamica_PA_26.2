# Modelos 3D `.glb` PS1 (Opcional — Fallback Procedural Já Ativo)

O `ModelRegistry.ts` carrega automaticamente modelos `.glb` colocados nesta pasta. Enquanto um arquivo não existir, o jogo usa o fallback low-poly PS1 gerado em código.

Nomes suportados atualmente:
- `sprite_water.glb` (Sprite de Água)
- `sprite_air.glb` (Sprite de Ar)
- `sprite_light.glb` (Sprite de Luz)
- `sprite_liminal_gold.glb` (Sprite Liminal Mítico)

Recomendação PS1: `300–900` triângulos, textura `128×128` (`NearestFilter` aplicado automaticamente pelo cliente), pivô na base (`y = 0`) e `< 150 KB`.
