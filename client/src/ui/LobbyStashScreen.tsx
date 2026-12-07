import React, { useEffect, useRef, useState } from 'react';
import { LOOT_CATALOG } from '@spritebreach/shared';
import {
  Bot,
  Camera,
  Play,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  LobbyPanoramaEngine,
  type PanoramaShotInfo,
} from '../engine/LobbyPanoramaEngine.js';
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

const SPRITE_IDS = [
  'sprite_lobby',
  'sprite_warehouse',
  'sprite_kitty',
  'sprite_pool',
  'sprite_fun',
  'sprite_run',
  'sprite_motion',
  'sprite_arcade',
  'sprite_window',
  'sprite_office',
  'sprite_hotel',
  'sprite_metro',
  'sprite_abyss',
  'sprite_end',
  'sprite_suburb',
  'sprite_mall',
  'sprite_sunroom',
] as const;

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
    setEquippedSpriteId,
    connecting,
    connectionError,
    ps1Scale,
    ps1VertexSnap,
    masterVolume,
    audioMuted,
  } = useGameStore();

  const panoHostRef = useRef<HTMLDivElement | null>(null);
  const panoRef = useRef<LobbyPanoramaEngine | null>(null);
  const fadeLayerRef = useRef<HTMLDivElement | null>(null);
  const [shotInfo, setShotInfo] = useState<PanoramaShotInfo>({
    zone: 0,
    code: 'NÍVEL 0',
    name: 'O Lobby',
    camNumber: 1,
  });
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'sprites' | 'settings'>('none');

  const equippedEntry = stash.equippedSpriteId ? LOOT_CATALOG[stash.equippedSpriteId] : undefined;

  useEffect(() => {
    if (!panoHostRef.current) return;
    let lastZone = -1;
    const pano = new LobbyPanoramaEngine(
      panoHostRef.current,
      ps1Scale,
      ps1VertexSnap,
      (shot, fadeBlack) => {
        if (fadeLayerRef.current) {
          fadeLayerRef.current.style.opacity = String(Math.max(0, Math.min(1, fadeBlack)));
        }
        if (shot.zone !== lastZone) {
          lastZone = shot.zone;
          setShotInfo(shot);
        }
      },
    );
    panoRef.current = pano;
    return () => {
      pano.dispose();
      panoRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    panoRef.current?.applyVideoSettings(ps1Scale, ps1VertexSnap);
  }, [ps1Scale, ps1VertexSnap]);

  return (
    <div className="fixed inset-0 z-30 overflow-hidden bg-black text-zinc-100 select-none">
      {/* Panorama 3D ao vivo percorrendo diferentes áreas reais das Backrooms */}
      <div ref={panoHostRef} className="absolute inset-0 w-full h-full" />

      {/* Crossfade suave entre câmeras de áreas */}
      <div
        ref={fadeLayerRef}
        className="pointer-events-none absolute inset-0 bg-black transition-opacity duration-75"
        style={{ opacity: 0 }}
      />

      {/* Vinheta lateral cinematográfica (menu limpo à esquerda, vista aberta à direita) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(6,7,9,0.92) 0%, rgba(6,7,9,0.74) 36%, rgba(6,7,9,0.18) 72%, rgba(6,7,9,0.38) 100%)',
        }}
      />
      <div className="crt-subtle pointer-events-none fixed inset-0 z-10 opacity-65" />

      {/* Menu principal coeso à esquerda */}
      <div className="relative z-20 h-full flex flex-col justify-between p-7 sm:p-11 max-w-[460px]">
        {/* Cabeçalho minimalista */}
        <div className="space-y-2">
          <div className="text-[10px] tracking-[0.28em] text-amber-400/80 uppercase font-mono">
            BACKROOMS EXTRACTION
            <span className="crt-cursor ml-1">_</span>
          </div>
          <h1 className="font-repo text-5xl sm:text-[54px] font-bold tracking-wider text-zinc-100 leading-none drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]">
            SPRITE<span className="text-amber-400">BREACH</span>
          </h1>
          <div className="flex items-center gap-3 pt-1 text-xs text-zinc-400">
            <span className="font-repo text-emerald-400 font-bold tabular-nums">
              ${stash.credits.toLocaleString('en-US')}
            </span>
            <span className="text-zinc-600">·</span>
            <span>{stash.extractedRaids} extrações</span>
            {equippedEntry && (
              <>
                <span className="text-zinc-600">·</span>
                <span className="flex items-center gap-1.5 text-amber-200/90">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: equippedEntry.color }}
                  />
                  {equippedEntry.name.replace('Sprite ', '')}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Bloco central de ação */}
        <div className="space-y-5 my-auto py-4">
          {/* Operador + cor em linha limpa */}
          <div className="space-y-2.5">
            <input
              type="text"
              maxLength={18}
              value={stash.nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/55 backdrop-blur-md px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/75 focus:outline-none"
              placeholder="Nome do operador..."
            />
            <div className="flex items-center gap-1.5">
              {SUIT_PRESETS.map((preset) => {
                const active = stash.suitColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setSuitColor(preset.hex)}
                    title={preset.name}
                    className={`w-6 h-6 rounded-md border transition cursor-pointer ${
                      active
                        ? 'border-white scale-110 ring-2 ring-amber-400/70'
                        : 'border-white/20 opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  />
                );
              })}
              <label
                title="Cor personalizada"
                className="ml-auto flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer hover:text-zinc-200"
              >
                <input
                  type="color"
                  value={stash.suitColor}
                  onChange={(e) => setSuitColor(e.target.value)}
                  className="w-6 h-6 bg-transparent border border-white/20 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>

          {connectionError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/55 backdrop-blur-md p-3 text-xs text-red-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{connectionError}</span>
            </div>
          )}

          {/* Ações principais */}
          <div className="space-y-2.5">
            <button
              disabled={connecting}
              onClick={() => onStartRaid(false)}
              className="w-full flex items-center justify-between rounded-lg bg-amber-400 hover:bg-amber-300 px-5 py-3.5 text-black font-repo text-sm font-bold tracking-wider shadow-[0_8px_28px_rgba(251,191,36,0.22)] disabled:opacity-50 cursor-pointer transition"
            >
              <span className="flex items-center gap-2.5">
                <Users className="w-4 h-4" /> JOGAR ONLINE
              </span>
              <Play className="w-4 h-4" />
            </button>

            <button
              disabled={connecting}
              onClick={() => onStartRaid(true)}
              className="w-full flex items-center justify-between rounded-lg border border-white/18 bg-black/55 hover:bg-white/12 backdrop-blur-md px-5 py-3 text-zinc-100 font-repo text-sm font-bold tracking-wider disabled:opacity-50 cursor-pointer transition"
            >
              <span className="flex items-center gap-2.5">
                <Bot className="w-4 h-4 text-emerald-400" /> SOLO / BOTS
              </span>
              <Play className="w-4 h-4 text-zinc-400" />
            </button>
          </div>

          {/* Gavetas secundárias compactas (Sprites e Opções) */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'sprites' ? 'none' : 'sprites'))}
              className={`flex-1 flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium backdrop-blur-md cursor-pointer transition ${
                activeDrawer === 'sprites'
                  ? 'border-amber-400/65 bg-amber-400/15 text-amber-200'
                  : 'border-white/12 bg-black/45 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Sprite Inicial
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'settings' ? 'none' : 'settings'))}
              className={`flex-1 flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium backdrop-blur-md cursor-pointer transition ${
                activeDrawer === 'settings'
                  ? 'border-amber-400/65 bg-amber-400/15 text-amber-200'
                  : 'border-white/12 bg-black/45 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-300" />
              Opções
            </button>
          </div>

          {/* Drawer: Sprite Inicial (sem poluição de comportamentos) */}
          {activeDrawer === 'sprites' && (
            <div className="rounded-xl border border-white/12 bg-black/75 backdrop-blur-md p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="uppercase tracking-widest">Equipar nas costas [Q]</span>
                {equippedEntry && (
                  <button
                    type="button"
                    onClick={() => setEquippedSpriteId(null)}
                    className="text-amber-300 hover:underline cursor-pointer"
                  >
                    Remover
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                {SPRITE_IDS.map((id) => {
                  const entry = LOOT_CATALOG[id];
                  const equipped = stash.equippedSpriteId === id;
                  const role = entry.spriteRole;
                  const roleTag = role === 'pvp' ? 'PvP' : role === 'pve' ? 'PvE' : 'SOBR';
                  const roleCls =
                    role === 'pvp'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                      : role === 'pve'
                        ? 'bg-violet-500/20 text-violet-300 border-violet-500/35'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35';
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setEquippedSpriteId(equipped ? null : id)}
                      className={`flex items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-[11px] transition cursor-pointer ${
                        equipped
                          ? 'border-amber-400/80 bg-amber-400/18 text-amber-100'
                          : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/25'
                      }`}
                      title={entry.description}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: entry.color }}
                        />
                        <span className="truncate">{entry.name.replace('Sprite ', '').replace(/\s*\([^)]*\)/, '')}</span>
                      </span>
                      <span className={`shrink-0 rounded border px-1 py-0.2 text-[9px] font-bold tracking-wider ${roleCls}`}>
                        {roleTag}
                      </span>
                    </button>
                  );
                })}
              </div>
              {equippedEntry && (
                <p className="text-[11px] text-zinc-400 leading-snug border-t border-white/8 pt-2">
                  <span className="text-amber-200 font-medium">{equippedEntry.name}:</span>{' '}
                  {equippedEntry.description}
                </p>
              )}
            </div>
          )}

          {/* Drawer: Vídeo & Áudio */}
          {activeDrawer === 'settings' && (
            <div className="rounded-xl border border-white/12 bg-black/75 backdrop-blur-md p-4 space-y-3.5 text-xs">
              <div className="space-y-1.5">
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
                <label className="flex items-center justify-between text-[11px] text-zinc-400 cursor-pointer pt-0.5">
                  <span>Vertex Snapping PS1</span>
                  <input
                    type="checkbox"
                    checked={ps1VertexSnap}
                    onChange={(e) => onChangeVideo(ps1Scale, e.target.checked)}
                    className="accent-amber-400"
                  />
                </label>
              </div>

              <div className="space-y-1.5 border-t border-white/8 pt-3">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Volume Geral</span>
                  <button
                    type="button"
                    onClick={() => onChangeAudio(masterVolume, !audioMuted)}
                    className="flex items-center gap-1 text-zinc-200 hover:text-amber-300 cursor-pointer"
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
          )}
        </div>

        {/* Rodapé discreto */}
        <div className="text-[10px] tracking-[0.18em] text-zinc-500 uppercase font-mono">
          WASD · SHIFT · V CÂMERA · F LANTERNA · TAB MOCHILA · Q SPRITE
        </div>
      </div>

      {/* Carimbo de câmera de vigilância das áreas ao vivo (canto inferior direito) */}
      <button
        type="button"
        onClick={() => panoRef.current?.nextShot()}
        title="Próxima área das Backrooms"
        className="fixed bottom-6 right-7 z-20 flex items-center gap-2.5 rounded-lg border border-white/12 bg-black/55 hover:bg-black/75 backdrop-blur-md px-3.5 py-2 text-right cursor-pointer transition"
      >
        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
        <div className="font-mono leading-tight">
          <div className="text-[10px] tracking-[0.2em] text-zinc-400">
            CAM 0{shotInfo.camNumber} · {shotInfo.code}
          </div>
          <div className="text-xs font-semibold text-zinc-100">{shotInfo.name}</div>
        </div>
        <Camera className="w-3.5 h-3.5 text-zinc-400 ml-1" />
      </button>
    </div>
  );
};
