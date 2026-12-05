import React from 'react';
import { LOOT_CATALOG } from '@spritebreach/shared';
import { Bot, Palette, Play, ShieldAlert, Sliders, Sparkles, Users } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';

const SUIT_PRESETS = [
  { name: 'Hazmat Async', hex: '#eab308' },
  { name: 'Lethal Laranja', hex: '#f97316' },
  { name: 'SWAT Clássico', hex: '#475569' },
  { name: 'Biohazard Verde', hex: '#22c55e' },
  { name: 'Zero Build Azul', hex: '#3b82f6' },
  { name: 'Assalto Vermelho', hex: '#ef4444' },
  { name: 'Liminal Roxo', hex: '#a855f7' },
  { name: 'Ártico Branco', hex: '#e2e8f0' },
];

interface Props {
  onStartRaid: (soloMode: boolean) => void;
  onChangeVideo: (scale: number, vertexSnap: boolean) => void;
}

export const LobbyStashScreen: React.FC<Props> = ({ onStartRaid, onChangeVideo }) => {
  const { stash, setNickname, setSuitColor, connecting, connectionError, ps1Scale, ps1VertexSnap } =
    useGameStore();

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c0b08] text-zinc-100 p-4 overflow-y-auto">
      <div className="vhs-scanlines fixed inset-0 z-10" />
      <div className="relative z-20 w-full max-w-4xl border-2 border-amber-400/60 bg-zinc-950/95 p-6 shadow-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <div className="text-[11px] tracking-[0.25em] text-amber-400 uppercase">
              PA 26.2 · GRUPO 6 · KNAPSACK 0/1 EDITION
            </div>
            <h1 className="text-3xl font-black tracking-wider text-amber-300 mt-1">
              SPRITEBREACH
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              PvPvE Backrooms PS1 Horror Extraction · 3ª Pessoa Zero Build · Sprites-Travesseiro
            </p>
          </div>
          <div className="border border-zinc-800 bg-zinc-900 px-4 py-2 text-right">
            <div className="text-[10px] text-zinc-400">COFRE PERSISTENTE</div>
            <div className="text-xl font-bold text-amber-300">{stash.credits} CR</div>
            <div className="text-[11px] text-emerald-400">{stash.extractedRaids} extrações</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Coluna Esquerda: Entrada & Modo */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1">
                NICKNAME DO EXPLORADOR (sem cadastro)
              </label>
              <input
                type="text"
                maxLength={18}
                value={stash.nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="w-full border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-amber-200 focus:border-amber-400 focus:outline-none"
                placeholder="Ex: Eduardo_G6"
              />
            </div>

            {/* Personalização de cor do traje SWAT */}
            <div className="border border-zinc-800 bg-zinc-900/60 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-zinc-200">
                  <Palette className="w-3.5 h-3.5 text-amber-300" /> COR DO TRAJE SWAT
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
                  <span>Livre:</span>
                  <input
                    type="color"
                    value={stash.suitColor}
                    onChange={(e) => setSuitColor(e.target.value)}
                    className="w-6 h-6 bg-transparent border border-zinc-600 cursor-pointer"
                  />
                </label>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {SUIT_PRESETS.map((preset) => {
                  const active = stash.suitColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setSuitColor(preset.hex)}
                      title={preset.name}
                      className={`flex items-center gap-1.5 border px-2 py-1 text-[10px] truncate cursor-pointer ${
                        active
                          ? 'border-amber-300 bg-zinc-800 text-white font-bold'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-600'
                      }`}
                    >
                      <span
                        className="inline-block w-3 h-3 shrink-0 border border-white/30"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span className="truncate">{preset.name.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {connectionError && (
              <div className="flex items-start gap-2 border border-rose-500 bg-rose-950/60 p-3 text-xs text-rose-200">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{connectionError}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                disabled={connecting}
                onClick={() => onStartRaid(false)}
                className="w-full flex items-center justify-between bg-amber-400 px-4 py-3 text-left text-black font-bold hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-5 h-5" />
                  <div>
                    <div className="text-sm">ENTRAR NA RAID PvPvE ONLINE</div>
                    <div className="text-[11px] font-normal text-zinc-800">
                      Sala multiplayer compartilhada (até 8 jogadores)
                    </div>
                  </div>
                </div>
                <Play className="w-4 h-4" />
              </button>

              <button
                disabled={connecting}
                onClick={() => onStartRaid(true)}
                className="w-full flex items-center justify-between border border-sky-400/70 bg-sky-950/40 px-4 py-3 text-left text-sky-200 font-bold hover:bg-sky-900/50 disabled:opacity-50 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Bot className="w-5 h-5 text-sky-300" />
                  <div>
                    <div className="text-sm">MODO SOLO / TREINO (COM BOTS)</div>
                    <div className="text-[11px] font-normal text-sky-300/80">
                      Ideal para testar Knapsack 0/1, entidades e extração rápido
                    </div>
                  </div>
                </div>
                <Play className="w-4 h-4" />
              </button>
            </div>

            {/* Configurações PS1 */}
            <div className="border border-zinc-800 bg-zinc-900/60 p-3 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-zinc-300">
                <Sliders className="w-3.5 h-3.5 text-amber-300" /> QUALIDADE RETRÔ PS1
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-zinc-400">
                  Escala Interna ({Math.round(ps1Scale * 100)}%)
                </span>
                <input
                  type="range"
                  min={0.25}
                  max={1.0}
                  step={0.05}
                  value={ps1Scale}
                  onChange={(e) => onChangeVideo(Number(e.target.value), ps1VertexSnap)}
                  className="accent-amber-400"
                />
              </div>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-zinc-400">PS1 Vertex Snapping</span>
                <input
                  type="checkbox"
                  checked={ps1VertexSnap}
                  onChange={(e) => onChangeVideo(ps1Scale, e.target.checked)}
                  className="accent-amber-400"
                />
              </label>
            </div>
          </div>

          {/* Coluna Direita: Cofre de Sprites & Histórico PD */}
          <div className="space-y-4">
            <div className="border border-zinc-800 bg-zinc-900/50 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-2">
                <Sparkles className="w-4 h-4" /> SPRITES EXTRAÍDOS NO COFRE
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {['sprite_water', 'sprite_air', 'sprite_light', 'sprite_liminal_gold'].map(
                  (id) => {
                    const entry = LOOT_CATALOG[id];
                    const count = stash.spritesCollected[id] || 0;
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between border border-zinc-800 bg-zinc-950 px-2.5 py-2"
                      >
                        <span style={{ color: entry.color }} className="truncate">
                          {entry.name}
                        </span>
                        <span className="font-bold text-zinc-200 ml-2">×{count}</span>
                      </div>
                    );
                  },
                )}
              </div>
            </div>

            <div className="border border-zinc-800 bg-zinc-900/50 p-3 text-xs">
              <div className="font-bold text-zinc-300 mb-2">
                HISTÓRICO DE EFICIÊNCIA KNAPSACK 0/1
              </div>
              {stash.history.length === 0 ? (
                <p className="text-zinc-500 py-4 text-center">
                  Nenhuma raid concluída ainda. Entre nas Backrooms para coletar Sprites!
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {stash.history.map((h, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between border border-zinc-800 bg-zinc-950 px-2.5 py-1.5"
                    >
                      <span className={h.extracted ? 'text-emerald-400' : 'text-rose-400'}>
                        {h.extracted ? 'EXTRAÍDO' : 'MORREU'} ({h.date})
                      </span>
                      <span className="text-zinc-300">
                        {h.extractedValue}/{h.optimalValue} ({h.efficiencyPct}%)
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
