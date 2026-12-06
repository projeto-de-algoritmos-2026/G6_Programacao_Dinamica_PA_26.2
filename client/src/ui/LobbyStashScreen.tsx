import React from 'react';
import { LOOT_CATALOG } from '@spritebreach/shared';
import { Bot, Play, ShieldAlert, Users, Volume2, VolumeX } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';

const SUIT_PRESETS = [
  { name: 'Amarelo', hex: '#eab308' },
  { name: 'Laranja', hex: '#f97316' },
  { name: 'Grafite', hex: '#475569' },
  { name: 'Lima', hex: '#22c55e' },
  { name: 'Ciano', hex: '#38bdf8' },
  { name: 'Vermelho', hex: '#ef4444' },
  { name: 'Roxo', hex: '#a855f7' },
  { name: 'Branco', hex: '#e2e8f0' },
];

interface Props {
  onStartRaid: (soloMode: boolean) => void;
  onChangeVideo: (scale: number, vertexSnap: boolean) => void;
  onChangeAudio: (volume: number, muted: boolean) => void;
}

export const LobbyStashScreen: React.FC<Props> = ({
  onStartRaid,
  onChangeVideo,
  onChangeAudio,
}) => {
  const {
    stash,
    setNickname,
    setSuitColor,
    connecting,
    connectionError,
    ps1Scale,
    ps1VertexSnap,
    masterVolume,
    audioMuted,
  } = useGameStore();

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#080908] text-zinc-100 p-5 overflow-y-auto">
      <div className="crt-subtle fixed inset-0 z-10" />

      <div className="relative z-20 w-full max-w-4xl clean-surface p-7 sm:p-8 space-y-7">
        {/* Cabeçalho limpo */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <div className="text-[11px] tracking-[0.22em] text-zinc-500 uppercase">
              BACKROOMS EXTRACTION · KNAPSACK 0/1
              <span className="crt-cursor text-amber-400 ml-1">_</span>
            </div>
            <h1 className="font-repo text-4xl font-bold tracking-wider text-zinc-100 mt-1 leading-none">
              SPRITE<span className="text-amber-400">BREACH</span>
            </h1>
          </div>

          <div className="text-right">
            <div className="font-repo text-3xl font-bold text-emerald-400 leading-none tabular-nums">
              ${stash.credits.toLocaleString('en-US')}
            </div>
            <div className="text-[11px] text-zinc-500 mt-1">
              {stash.extractedRaids} extrações
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
          {/* Esquerda: Operador, Cor & Início */}
          <div className="md:col-span-7 space-y-5">
            {/* Nickname */}
            <div className="space-y-1.5">
              <label className="block text-[11px] tracking-widest text-zinc-400 uppercase">
                Operador
              </label>
              <input
                type="text"
                maxLength={18}
                value={stash.nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="w-full rounded-lg border border-white/12 bg-black/60 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-400/70 focus:outline-none"
                placeholder="Semibot_G6"
              />
            </div>

            {/* Cor do traje (dots limpos sem texto poluindo) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] tracking-widest text-zinc-400 uppercase">
                <span>Traje</span>
                <label className="flex items-center gap-2 cursor-pointer text-zinc-500 normal-case tracking-normal">
                  <span>Custom</span>
                  <input
                    type="color"
                    value={stash.suitColor}
                    onChange={(e) => setSuitColor(e.target.value)}
                    className="w-5 h-5 bg-transparent border border-white/20 rounded cursor-pointer"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {SUIT_PRESETS.map((preset) => {
                  const active = stash.suitColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setSuitColor(preset.hex)}
                      title={preset.name}
                      className={`w-8 h-8 rounded-lg border transition cursor-pointer ${
                        active
                          ? 'border-white scale-105 ring-2 ring-amber-400/60'
                          : 'border-white/15 opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {connectionError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/35 p-3 text-xs text-red-200">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{connectionError}</span>
              </div>
            )}

            {/* Botões de ação */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                disabled={connecting}
                onClick={() => onStartRaid(false)}
                className="flex items-center justify-between rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-3 text-black font-repo text-sm font-bold tracking-wide disabled:opacity-50 cursor-pointer transition"
              >
                <span className="flex items-center gap-2">
                  <Users className="w-4 h-4" /> JOGAR ONLINE
                </span>
                <Play className="w-4 h-4" />
              </button>

              <button
                disabled={connecting}
                onClick={() => onStartRaid(true)}
                className="flex items-center justify-between rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-3 text-zinc-100 font-repo text-sm font-bold tracking-wide disabled:opacity-50 cursor-pointer transition"
              >
                <span className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-emerald-400" /> SOLO / BOTS
                </span>
                <Play className="w-4 h-4 text-zinc-400" />
              </button>
            </div>

            {/* Ajustes compactos */}
            <div className="clean-subpanel p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between text-zinc-400">
                  <span>Escala PS1</span>
                  <span className="text-zinc-200 tabular-nums">{Math.round(ps1Scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1.0}
                  step={0.05}
                  value={ps1Scale}
                  onChange={(e) => onChangeVideo(Number(e.target.value), ps1VertexSnap)}
                  className="w-full accent-amber-400"
                />
                <label className="flex items-center justify-between text-[11px] text-zinc-500 cursor-pointer pt-0.5">
                  <span>Vertex Snapping</span>
                  <input
                    type="checkbox"
                    checked={ps1VertexSnap}
                    onChange={(e) => onChangeVideo(ps1Scale, e.target.checked)}
                    className="accent-amber-400"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Áudio</span>
                  <button
                    type="button"
                    onClick={() => onChangeAudio(masterVolume, !audioMuted)}
                    className="flex items-center gap-1 text-zinc-300 hover:text-amber-300 cursor-pointer"
                  >
                    {audioMuted ? (
                      <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span className="tabular-nums">
                      {audioMuted ? 'Mudo' : `${Math.round(masterVolume * 100)}%`}
                    </span>
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioMuted ? 0 : masterVolume}
                  onChange={(e) => onChangeAudio(Number(e.target.value), false)}
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>
          </div>

          {/* Direita: Cofre & Histórico */}
          <div className="md:col-span-5 space-y-4">
            <div className="clean-subpanel p-4 space-y-3">
              <div className="text-[11px] tracking-widest text-zinc-400 uppercase">
                Sprites Extraídos
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                {[
                  'sprite_hazmat',
                  'sprite_neru',
                  'sprite_pipe',
                  'sprite_water',
                  'sprite_party',
                  'sprite_air',
                  'sprite_scarecrow',
                  'sprite_light',
                  'sprite_liminal_gold',
                ].map((id) => {
                  const entry = LOOT_CATALOG[id];
                  const count = stash.spritesCollected[id] || 0;
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between rounded-md bg-white/[0.03] px-2 py-1.5"
                      title={entry.description}
                    >
                      <span className="flex items-center gap-1.5 truncate text-zinc-300">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: entry.color }}
                        />
                        <span className="truncate">{entry.name.replace('Sprite ', '')}</span>
                      </span>
                      <span className="font-bold text-zinc-200 tabular-nums ml-1">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="clean-subpanel p-4 space-y-2.5 text-xs">
              <div className="text-[11px] tracking-widest text-zinc-400 uppercase">
                Histórico Knapsack
              </div>
              {stash.history.length === 0 ? (
                <p className="text-zinc-600 py-6 text-center">Nenhuma raid registrada.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {stash.history.map((h, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-md bg-white/[0.03] px-2.5 py-1.5"
                    >
                      <span className={h.extracted ? 'text-emerald-400' : 'text-rose-400'}>
                        {h.extracted ? 'Extraído' : 'MIA'}
                        <span className="text-zinc-600 ml-1.5">{h.date}</span>
                      </span>
                      <span className="text-zinc-300 tabular-nums">
                        ${h.extractedValue}/${h.optimalValue}{' '}
                        <span className="text-zinc-500">({h.efficiencyPct}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
