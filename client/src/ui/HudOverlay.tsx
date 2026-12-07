import React from 'react';
import { RARITY_COLORS, WEAPONS } from '@spritebreach/shared';
import { Flashlight, Package, Radio, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';
import { EncounterFxOverlay } from './EncounterFxOverlay.js';
import { SignalRadarWidget } from './SignalRadarWidget.js';

interface Props {
  onRequestLock: () => void;
  onOpenScanner: () => void;
  onToggleMute: () => void;
}

const ZONE_LABELS: Record<number, { code: string; name: string }> = {
  0: { code: 'NÍVEL 0', name: 'O Lobby' },
  1: { code: 'NÍVEL 1', name: 'Zona Habitável' },
  2: { code: 'NÍVEL 974', name: 'A Casa do Kitty' },
  3: { code: 'NÍVEL 37', name: 'Poolrooms' },
  4: { code: 'NÍVEL FUN', name: 'Diversão =)' },
  5: { code: 'NÍVEL !', name: 'Corra Pela Sua Vida!' },
  6: { code: 'NÍVEL 94', name: 'Animação (Motion)' },
  7: { code: 'NÍVEL 3999', name: 'O Verdadeiro Fim' },
  8: { code: 'NÍVEL 188', name: 'O Pátio das Janelas' },
  9: { code: 'NÍVEL 4', name: 'Escritório Abandonado' },
  10: { code: 'NÍVEL 5', name: 'Hotel do Terror' },
  11: { code: 'NÍVEL 11', name: 'A Cidade Infinita' },
  12: { code: 'NÍVEL 7', name: 'Talassofobia' },
  13: { code: 'THE END', name: 'O Fim (Biblioteca)' },
  14: { code: 'NÍVEL 9', name: 'Os Subúrbios Noturnos' },
  15: { code: 'NÍVEL 33', name: 'O Shopping Infinito' },
  16: { code: 'NÍVEL 150', name: 'A Estufa Solar' },
};

export const HudOverlay: React.FC<Props> = ({ onRequestLock, onOpenScanner, onToggleMute }) => {
  const {
    hp,
    shield,
    stamina,
    weaponId,
    weaponRarity,
    ammo,
    reserveAmmo,
    maxAmmo,
    reloading,
    crosshairBloom,
    currentZone,
    inStorm,
    stormDistance,
    timeRemaining,
    phase,
    backpack,
    backpackCapacity,
    nearbyLoot,
    nearbyExtraction,
    activeExtractionAlert,
    flashlightOn,
    audioMuted,
    adsActive,
    hitmarker,
    pointerLocked,
    scannerOpen,
    toasts,
  } = useGameStore();

  const zoneInfo = ZONE_LABELS[currentZone] || ZONE_LABELS[0];
  const weightUsed = backpack.reduce((acc, i) => acc + i.weight, 0);
  const overWeight = Math.max(0, weightUsed - backpackCapacity);
  const totalValue = backpack.reduce((acc, i) => acc + i.value, 0);
  const firstSprite =
    backpack.find((i) => i.category === 'sprite' && (i.cooldownRemaining ?? 0) <= 0) ??
    backpack.find((i) => i.category === 'sprite');
  const spriteSleeping = Boolean(firstSprite && (firstSprite.cooldownRemaining ?? 0) > 0);
  const spriteCdSec = firstSprite ? Math.ceil(firstSprite.cooldownRemaining ?? 0) : 0;
  const spriteCdPct =
    firstSprite && (firstSprite.cooldownTotal ?? 0) > 0
      ? Math.max(0, Math.min(100, ((firstSprite.cooldownRemaining ?? 0) / firstSprite.cooldownTotal!) * 100))
      : 0;
  const mins = String(Math.floor(timeRemaining / 60)).padStart(2, '0');
  const secs = String(timeRemaining % 60).padStart(2, '0');
  const hpColor = hp <= 30 ? '#ef4444' : hp <= 60 ? '#facc15' : '#4ade80';
  const visibleToasts = toasts.slice(-2);

  return (
    <>
      <EncounterFxOverlay />
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-6">
      {/* TOPO ULTRA-LIMPO: Setor (esq) · Timer (centro) · $ Valor & Peso R.E.P.O. (dir) */}
      <div className="flex items-start justify-between gap-4">
        {/* Setor discreto flutuante + radar de Sinais Liminais */}
        <div className="flex flex-col gap-2.5">
          <div className="hud-shadow">
            <div className="font-repo text-[10px] tracking-[0.22em] text-zinc-400">
              {zoneInfo.code}
            </div>
            <div className="font-repo text-sm font-bold tracking-wide text-zinc-100">
              {zoneInfo.name}
            </div>
          </div>
          <SignalRadarWidget />
        </div>

        {/* Relógio minimalista */}
        <div className="flex flex-col items-center gap-1.5 hud-shadow">
          <div
            className={`font-repo text-xl font-bold tracking-widest tabular-nums ${
              phase === 'blackout' ? 'text-red-400 animate-pulse' : 'text-zinc-200/90'
            }`}
          >
            {mins}:{secs}
          </div>
          {phase === 'blackout' && (
            <div className="text-[10px] tracking-[0.22em] text-red-400 font-repo font-bold">
              BLACKOUT
            </div>
          )}
          {inStorm && (
            <div className="rounded-full bg-red-950/80 border border-red-500/60 px-3 py-1 text-[11px] font-bold text-red-200 animate-pulse">
              FORA DA ZONA SEGURA · volte {stormDistance} m para o centro
            </div>
          )}
          {activeExtractionAlert && (
            <div className="flex items-center gap-1.5 rounded-full bg-black/65 border border-amber-400/40 px-3 py-1 text-[11px] text-amber-200">
              <Radio className="w-3 h-3 animate-pulse text-amber-300" />
              <span>{activeExtractionAlert}</span>
            </div>
          )}
        </div>

        {/* Display R.E.P.O. limpo: só $valor + peso kg */}
        <button
          onClick={onOpenScanner}
          className="pointer-events-auto text-right hud-shadow hover:opacity-100 opacity-90 transition cursor-pointer"
        >
          <div className="font-repo text-2xl font-bold text-emerald-300 leading-none tabular-nums">
            ${totalValue}
          </div>
          <div
            className={`text-[11px] mt-1 tabular-nums ${
              overWeight > 0
                ? 'text-red-400 font-bold animate-pulse'
                : weightUsed >= backpackCapacity
                  ? 'text-amber-300'
                  : 'text-zinc-400'
            }`}
          >
            {weightUsed}/{backpackCapacity} kg · [Tab]
          </div>
          {overWeight > 0 && (
            <div className="mt-1 inline-block rounded border border-red-500/55 bg-red-950/75 px-2 py-0.5 font-repo text-[10px] font-bold tracking-wider text-red-300 animate-pulse">
              SOBREPESO +{overWeight}kg · BARULHO ALTO
            </div>
          )}
        </button>
      </div>

      {/* CENTRO: Mira limpa + Prompt minimalista */}
      <div className="flex flex-col items-center justify-center">
        {!pointerLocked && !scannerOpen && (
          <button
            onClick={onRequestLock}
            className="pointer-events-auto mb-6 rounded-lg bg-amber-400 hover:bg-amber-300 text-black px-5 py-2.5 font-repo text-xs font-bold tracking-widest shadow-lg transition cursor-pointer"
          >
            CLIQUE PARA JOGAR
          </button>
        )}

        {/* Mira dinâmica limpa por arma (anel na Shotgun, 4 hastes táticas nas demais!) */}
        <div className="relative flex items-center justify-center w-10 h-10">
          {weaponId === 'shotgun' ? (
            <div
              className="rounded-full border border-white/80 transition-all duration-75 shadow-[0_0_4px_rgba(0,0,0,0.85)]"
              style={{
                width: `${Math.round((adsActive ? 20 : 30) + crosshairBloom * 12)}px`,
                height: `${Math.round((adsActive ? 20 : 30) + crosshairBloom * 12)}px`,
              }}
            />
          ) : (
            <>
              <div className="w-1 h-1 rounded-full bg-white/95 shadow-[0_0_3px_rgba(0,0,0,0.95)]" />
              {[0, 90, 180, 270].map((deg) => {
                const gap = (adsActive ? 5 : weaponId === 'smg' ? 9 : 7) + crosshairBloom * 7;
                return (
                  <span
                    key={deg}
                    className="absolute w-[1.5px] h-2 bg-white/85 shadow-[0_0_2px_rgba(0,0,0,0.9)] transition-transform duration-75"
                    style={{
                      transform: `rotate(${deg}deg) translateY(-${gap}px)`,
                    }}
                  />
                );
              })}
            </>
          )}
          {hitmarker !== 'none' && (
            <div
              className={`absolute w-5 h-5 border-2 rotate-45 ${
                hitmarker === 'player' ? 'border-sky-300' : 'border-amber-300'
              }`}
            />
          )}
        </div>

        {/* Prompt de Extração limpo */}
        {nearbyExtraction && (
          <div className="mt-7 rounded-lg bg-black/75 border border-emerald-400/45 px-4 py-1.5 text-xs text-emerald-200 hud-shadow">
            {nearbyExtraction.status === 'idle'
              ? '[E] Extrair (12s)'
              : `Extraindo em ${Math.ceil(nearbyExtraction.countdown)}s`}
          </div>
        )}

        {/* Prompt de Loot minimalista estilo R.E.P.O. */}
        {!nearbyExtraction && nearbyLoot.length > 0 && (
          <div className="mt-7 flex items-center gap-2 rounded-lg bg-black/70 border border-white/12 px-3.5 py-1.5 text-xs">
            <span className="font-repo font-bold text-amber-300">
              {nearbyLoot[0].category === 'sprite' && firstSprite ? '[E] Trocar' : '[E]'}
            </span>
            <span
              className="font-repo font-bold"
              style={{ color: RARITY_COLORS[nearbyLoot[0].rarity] }}
            >
              {nearbyLoot[0].name}
            </span>
            {nearbyLoot[0].kind === 'ammo' && (
              <span className="text-amber-300 font-bold tracking-wider">+MUNIÇÃO</span>
            )}
            {nearbyLoot[0].kind === 'loot' && (
              <span className="text-emerald-300 font-bold tabular-nums">
                ${nearbyLoot[0].value}
                <span className="text-zinc-400 font-normal ml-1.5">{nearbyLoot[0].weight}kg</span>
              </span>
            )}
            {nearbyLoot[0].aiState && nearbyLoot[0].aiState !== 'idle' && (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  nearbyLoot[0].aiState === 'flee'
                    ? 'bg-sky-500/20 text-sky-300'
                    : nearbyLoot[0].aiState === 'attract'
                      ? 'bg-violet-500/20 text-violet-300'
                      : 'bg-indigo-500/20 text-indigo-300'
                }`}
              >
                {nearbyLoot[0].aiState === 'flee'
                  ? 'Fugindo'
                  : nearbyLoot[0].aiState === 'attract'
                    ? 'Atraído'
                    : 'Dormindo'}
              </span>
            )}
            {nearbyLoot.length > 1 && (
              <span className="text-zinc-400">+{nearbyLoot.length - 1}</span>
            )}
          </div>
        )}
      </div>

      {/* Notificações discretas (máx 2 linhas limpas) */}
      {visibleToasts.length > 0 && (
        <div className="fixed right-6 top-24 z-30 flex flex-col items-end gap-1.5 max-w-xs">
          {visibleToasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-md bg-black/75 px-3 py-1.5 text-[11px] backdrop-blur-xs border ${
                t.type === 'alert'
                  ? 'border-red-500/45 text-red-200'
                  : t.type === 'warning'
                    ? 'border-amber-400/35 text-amber-200'
                    : 'border-emerald-400/35 text-emerald-200'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}

      {/* RODAPÉ MINIMALISTA R.E.P.O.: Vitais flutuantes (esq) · Slots limpos (centro) · Arma (dir) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Vitais flutuantes sem caixa pesada */}
        <div className="w-44 space-y-1.5 hud-shadow">
          {shield > 0 && (
            <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${(shield / 50) * 100}%` }}
              />
            </div>
          )}

          <div className="flex items-baseline gap-2.5">
            <span
              className="font-repo text-3xl font-bold leading-none tabular-nums"
              style={{ color: hpColor }}
            >
              {hp}
            </span>
            <div className="flex-1 h-2 rounded-full bg-white/12 overflow-hidden mb-1">
              <div
                className="h-full transition-all duration-100"
                style={{ width: `${hp}%`, backgroundColor: hpColor }}
              />
            </div>
          </div>

          <div className="h-1 w-3/4 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-300/90 transition-all duration-75"
              style={{ width: `${stamina}%` }}
            />
          </div>
        </div>

        {/* Bottom-Center: 4 slots compactos translúcidos estilo R.E.P.O. */}
        <div className="hidden sm:flex items-center gap-1.5">
          <div
            className={`relative overflow-hidden h-10 rounded-lg border px-2.5 flex items-center gap-1.5 text-[11px] bg-black/50 ${
              firstSprite
                ? spriteSleeping
                  ? 'border-indigo-400/50 text-indigo-200'
                  : 'border-amber-400/55 text-amber-200'
                : 'border-white/10 text-zinc-500'
            }`}
            title={
              firstSprite
                ? spriteSleeping
                  ? `${firstSprite.name} dormindo (${spriteCdSec}s)`
                  : `Ativar ${firstSprite.name} [Q]`
                : 'Ativar Sprite [Q]'
            }
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="max-w-[96px] truncate tabular-nums">
              {firstSprite
                ? spriteSleeping
                  ? `Zzz · ${spriteCdSec}s`
                  : firstSprite.name.replace('Sprite ', '')
                : '—'}
            </span>
            <span className="text-[9px] text-zinc-500">Q</span>
            {spriteSleeping && (
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-indigo-400/80 transition-all duration-100"
                style={{ width: `${spriteCdPct}%` }}
              />
            )}
          </div>

          <div
            className={`h-10 w-10 rounded-lg border flex flex-col items-center justify-center bg-black/50 ${
              flashlightOn ? 'border-amber-300/50 text-amber-200' : 'border-white/10 text-zinc-600'
            }`}
            title="Lanterna [L]"
          >
            <Flashlight className="w-3.5 h-3.5" />
            <span className="text-[8px] leading-none mt-0.5 opacity-60">L</span>
          </div>

          <button
            onClick={onOpenScanner}
            title="Scanner PD [Tab]"
            className="pointer-events-auto h-10 w-10 rounded-lg border border-white/12 bg-black/50 hover:border-emerald-400/60 text-emerald-300 flex flex-col items-center justify-center cursor-pointer transition"
          >
            <Package className="w-3.5 h-3.5" />
            <span className="text-[8px] leading-none mt-0.5 opacity-60">TAB</span>
          </button>

          <button
            onClick={onToggleMute}
            title="Áudio [M]"
            className={`pointer-events-auto h-10 w-10 rounded-lg border bg-black/50 flex flex-col items-center justify-center cursor-pointer transition ${
              audioMuted
                ? 'border-rose-500/50 text-rose-400'
                : 'border-white/12 text-zinc-300 hover:border-white/30'
            }`}
          >
            {audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span className="text-[8px] leading-none mt-0.5 opacity-60">M</span>
          </button>
        </div>

        {/* Bottom-Right: Arma + munição limpa flutuante */}
        <div className="text-right hud-shadow">
          <div className="flex items-baseline justify-end gap-2">
            <span
              className={`font-repo text-2xl font-bold leading-none tabular-nums ${
                reloading
                  ? 'text-amber-300 animate-pulse text-sm tracking-widest'
                  : ammo <= Math.ceil(maxAmmo * 0.25)
                    ? 'text-red-400'
                    : 'text-zinc-100'
              }`}
            >
              {reloading ? 'RECARREGANDO' : ammo}
            </span>
            {!reloading && (
              <span
                className={`font-repo text-sm tabular-nums ${
                  reserveAmmo === 0
                    ? 'text-red-400 font-bold'
                    : reserveAmmo <= maxAmmo
                      ? 'text-amber-300'
                      : 'text-zinc-400'
                }`}
              >
                / {reserveAmmo}
              </span>
            )}
          </div>
          <div className="flex items-center justify-end gap-1.5 mt-1">
            <span
              className="inline-block w-2 h-2 rounded-full"
              style={{ backgroundColor: RARITY_COLORS[weaponRarity] }}
            />
            <span className="font-repo text-xs font-bold text-zinc-200">
              {WEAPONS[weaponId]?.name || 'Pistola'}
            </span>
            <span className="text-[9px] uppercase tracking-widest text-zinc-500">
              {weaponRarity} · [R]
            </span>
          </div>
        </div>
      </div>
    </div>
    </>
  );
};
