import React from 'react';
import { RARITY_COLORS, WEAPONS } from '@spritebreach/shared';
import { Flashlight, Package, Radio } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';

interface Props {
  onRequestLock: () => void;
  onOpenScanner: () => void;
}

const ZONE_LABELS: Record<number, { name: string; color: string }> = {
  0: { name: 'LEVEL 0 — THE LOBBY', color: 'text-amber-300 border-amber-400/50' },
  1: { name: 'LEVEL 1 — HABITABLE ZONE', color: 'text-zinc-300 border-zinc-400/50' },
  2: { name: 'LEVEL 2 — PIPE DREAMS', color: 'text-orange-300 border-orange-500/50' },
  3: { name: 'LEVEL 37 — THE POOLROOMS', color: 'text-cyan-300 border-cyan-400/50' },
  4: { name: 'LEVEL FUN (=))', color: 'text-pink-300 border-pink-400/60' },
  5: { name: 'LEVEL ! — RUN FOR YOUR LIFE', color: 'text-red-400 border-red-500 animate-pulse' },
};

export const HudOverlay: React.FC<Props> = ({ onRequestLock, onOpenScanner }) => {
  const {
    hp,
    shield,
    stamina,
    weaponId,
    weaponRarity,
    currentZone,
    timeRemaining,
    phase,
    backpack,
    backpackCapacity,
    nearbyLoot,
    nearbyExtraction,
    activeExtractionAlert,
    flashlightOn,
    fps,
    hitmarker,
    pointerLocked,
    scannerOpen,
    toasts,
  } = useGameStore();

  const zoneInfo = ZONE_LABELS[currentZone] || ZONE_LABELS[0];
  const weightUsed = backpack.reduce((acc, i) => acc + i.weight, 0);
  const totalValue = backpack.reduce((acc, i) => acc + i.value, 0);
  const firstSprite = backpack.find((i) => i.category === 'sprite');
  const mins = Math.floor(timeRemaining / 60);
  const secs = String(timeRemaining % 60).padStart(2, '0');

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      <div className="vhs-scanlines fixed inset-0 z-10" />

      {/* Topo: Zona, Timer e Alertas */}
      <div className="relative z-20 flex items-start justify-between gap-4">
        <div className={`border bg-black/70 px-3 py-1.5 text-xs font-bold ${zoneInfo.color}`}>
          <div>{zoneInfo.name}</div>
          <div className="text-[10px] text-zinc-400 font-normal">
            FPS: {fps} | PS1 MODE
          </div>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <div
            className={`border px-4 py-1 text-sm font-bold tracking-widest ${
              phase === 'blackout'
                ? 'border-red-500 bg-red-950/80 text-red-200 animate-pulse'
                : 'border-zinc-700 bg-black/75 text-zinc-100'
            }`}
          >
            {phase === 'blackout' ? 'APAGÃO: ' : 'RAID: '}
            {mins}:{secs}
          </div>
          {activeExtractionAlert && (
            <div className="flex items-center gap-1.5 border border-amber-400 bg-amber-950/90 px-3 py-1 text-xs font-bold text-amber-200">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              {activeExtractionAlert}
            </div>
          )}
        </div>

        <div className="border border-zinc-800 bg-black/70 px-3 py-1.5 text-[11px] text-zinc-300 space-y-0.5 text-right">
          <div>[WASD] Mover · [Shift] Correr · [Space] Pular · [C] Slide</div>
          <div>[E] Coletar/Extrair · [Tab] Scanner PD · [Q] Sprite · [L] Luz</div>
        </div>
      </div>

      {/* Centro: Mira + Prompts de Interação + Clique para travar mouse */}
      <div className="relative z-20 flex flex-col items-center justify-center">
        {!pointerLocked && !scannerOpen && (
          <button
            onClick={onRequestLock}
            className="pointer-events-auto mb-6 border-2 border-amber-400 bg-black/85 px-6 py-3 text-sm font-bold text-amber-300 shadow-lg hover:bg-amber-950/60 cursor-pointer"
          >
            CLIQUE AQUI PARA TRAVAR A MIRA &amp; JOGAR
          </button>
        )}

        {/* Mira */}
        <div className="relative flex items-center justify-center w-6 h-6">
          <div className="w-1.5 h-1.5 rounded-full bg-white/90 shadow" />
          {hitmarker !== 'none' && (
            <div
              className={`absolute inset-0 border-2 rotate-45 ${
                hitmarker === 'player' ? 'border-sky-400' : 'border-amber-300'
              }`}
            />
          )}
        </div>

        {nearbyExtraction && (
          <div className="mt-8 border border-emerald-400 bg-emerald-950/90 px-4 py-1.5 text-xs font-bold text-emerald-200">
            {nearbyExtraction.status === 'idle'
              ? '[E] ATIVAR FENDA DE EXTRAÇÃO (12s — FAZ BARULHO!)'
              : `EXTRAINDO EM ${Math.ceil(nearbyExtraction.countdown)}s — FIQUE NA ZONA!`}
          </div>
        )}

        {!nearbyExtraction && nearbyLoot.length > 0 && (
          <div className="mt-8 border border-zinc-700 bg-black/80 px-3 py-1.5 text-xs">
            [E] Pegar{' '}
            <span className="font-bold" style={{ color: RARITY_COLORS[nearbyLoot[0].rarity] }}>
              {nearbyLoot[0].name}
            </span>
            {nearbyLoot[0].kind === 'loot' && (
              <span className="text-zinc-400">
                {' '}
                ({nearbyLoot[0].weight}kg · {nearbyLoot[0].value} pts)
              </span>
            )}
            {nearbyLoot.length > 1 && (
              <span className="text-sky-300 ml-2">+{nearbyLoot.length - 1} perto [Tab]</span>
            )}
          </div>
        )}
      </div>

      {/* Toasts */}
      <div className="fixed right-4 top-24 z-30 flex flex-col gap-1.5 max-w-xs">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`border px-3 py-2 text-xs shadow-lg ${
              t.type === 'alert'
                ? 'border-red-500 bg-red-950/90 text-red-100'
                : t.type === 'warning'
                  ? 'border-amber-500 bg-amber-950/90 text-amber-100'
                  : 'border-emerald-500 bg-emerald-950/90 text-emerald-100'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* Rodapé: Zero Build Overshield/HP + Arma + Mochila/Sprite */}
      <div className="relative z-20 flex items-end justify-between gap-4">
        {/* Esquerda: Shield + HP + Stamina */}
        <div className="w-72 border border-zinc-800 bg-black/80 p-3 space-y-2">
          <div>
            <div className="flex justify-between text-[11px] text-sky-300 font-bold mb-0.5">
              <span>OVERSHIELD</span>
              <span>{shield} / 50</span>
            </div>
            <div className="h-2.5 w-full bg-zinc-900 border border-sky-900">
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${(shield / 50) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-emerald-300 font-bold mb-0.5">
              <span>VIDA</span>
              <span>{hp} / 100</span>
            </div>
            <div className="h-3 w-full bg-zinc-900 border border-emerald-900">
              <div
                className="h-full bg-emerald-500 transition-all duration-100"
                style={{ width: `${hp}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-amber-300 mb-0.5">
              <span>STAMINA</span>
              <span>{Math.round(stamina)}%</span>
            </div>
            <div className="h-1.5 w-full bg-zinc-900">
              <div
                className="h-full bg-amber-400 transition-all duration-75"
                style={{ width: `${stamina}%` }}
              />
            </div>
          </div>
        </div>

        {/* Direita: Arma, Lanterna, Sprite & Mochila Knapsack */}
        <div className="flex items-end gap-2">
          <div className="border border-zinc-800 bg-black/80 px-3 py-2 text-xs flex items-center gap-2">
            <Flashlight className={`w-4 h-4 ${flashlightOn ? 'text-amber-300' : 'text-zinc-600'}`} />
            <span className="text-zinc-400">[L]</span>
          </div>

          <div className="border border-zinc-800 bg-black/80 px-3 py-2 text-xs min-w-[140px]">
            <div className="text-[10px] text-zinc-400">SPRITE ATIVO [Q]</div>
            {firstSprite ? (
              <div className="font-bold text-amber-300 truncate">{firstSprite.name}</div>
            ) : (
              <div className="text-zinc-500">Nenhum na mochila</div>
            )}
          </div>

          <button
            onClick={onOpenScanner}
            className="pointer-events-auto border border-sky-400/70 bg-black/85 px-3 py-2 text-xs text-left hover:bg-sky-950/50 cursor-pointer"
          >
            <div className="flex items-center gap-1.5 text-sky-300 font-bold">
              <Package className="w-3.5 h-3.5" /> MOCHILA [Tab]
            </div>
            <div className="text-[11px] text-zinc-300">
              {weightUsed}/{backpackCapacity} kg · <span className="text-amber-300">{totalValue} pts</span>
            </div>
          </button>

          <div
            className="border-2 bg-black/85 px-4 py-2 text-right min-w-[155px]"
            style={{ borderColor: RARITY_COLORS[weaponRarity] }}
          >
            <div className="text-[10px] uppercase text-zinc-400">{weaponRarity}</div>
            <div className="text-sm font-bold" style={{ color: RARITY_COLORS[weaponRarity] }}>
              {WEAPONS[weaponId]?.name || 'Pistola'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
