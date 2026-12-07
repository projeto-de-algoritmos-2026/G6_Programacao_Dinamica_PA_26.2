import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LOOT_CATALOG,
  RARITY_COLORS,
  type EntityKind,
  type LootCatalogEntry,
} from '@spritebreach/shared';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Grid,
  Grid3X3,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
  Skull,
  Sparkles,
  Square,
  Volume2,
  Eye,
} from 'lucide-react';
import {
  DEFAULT_ENEMY_SPEEDS,
  DebugShowcaseEngine,
  type DebugCategory,
  type DebugEnemyState,
  type DebugSpriteState,
  type DebugViewMode,
} from '../engine/DebugShowcaseEngine.js';
import { ALL_ENTITY_KINDS } from '../engine/ModelRegistry.js';
import { ENTITY_VOCAL_CFG } from '../engine/entityAudioCatalog.js';

interface Props {
  onClose: () => void;
}

interface DebugItemMeta {
  id: string;
  label: string;
  subtitle: string;
  rarityHex?: string;
  catalog?: LootCatalogEntry;
}

const ENEMY_STATES: DebugEnemyState[] = [
  'patrol',
  'stalk',
  'windup',
  'chase',
  'lunge',
  'attack',
  'flee',
  'stunned',
  'submerged',
  'death',
];

const SPRITE_STATES: DebugSpriteState[] = ['idle', 'curious', 'happy', 'flee', 'sleeping'];

function formatEntityLabel(kind: EntityKind): string {
  return kind
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export const DebugShowcaseScreen: React.FC<Props> = ({ onClose }) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DebugShowcaseEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<DebugCategory>('enemies');
  const [viewMode, setViewMode] = useState<DebugViewMode>('single');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('malo_entity');

  // Controles interativos
  const [enemyState, setEnemyState] = useState<DebugEnemyState>('stalk');
  const [enemySpeed, setEnemySpeed] = useState<number>(DEFAULT_ENEMY_SPEEDS.stalk);
  const [enemyDist, setEnemyDist] = useState<number>(5.0);
  const [spriteState, setSpriteState] = useState<DebugSpriteState>('idle');
  const [spriteEquipped, setSpriteEquipped] = useState<boolean>(false);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  const allByCategory = useMemo<Record<DebugCategory, DebugItemMeta[]>>(() => {
    const enemies: DebugItemMeta[] = ALL_ENTITY_KINDS.map((kind) => ({
      id: kind,
      label: formatEntityLabel(kind),
      subtitle: kind,
    }));

    const sprites: DebugItemMeta[] = Object.values(LOOT_CATALOG)
      .filter((it) => it.category === 'sprite')
      .map((it) => ({
        id: it.catalogId,
        label: it.name,
        subtitle: `${it.spriteType ?? it.catalogId} · ${it.weight}kg · $${it.value}`,
        rarityHex: RARITY_COLORS[it.rarity],
        catalog: it,
      }));

    const radios: DebugItemMeta[] = Object.values(LOOT_CATALOG)
      .filter((it) => it.catalogId.startsWith('radio_'))
      .map((it) => ({
        id: it.catalogId,
        label: it.name,
        subtitle: `${it.radioTrack ?? it.catalogId} · ${it.weight}kg · $${it.value}`,
        rarityHex: RARITY_COLORS[it.rarity],
        catalog: it,
      }));

    return { enemies, sprites, radios };
  }, []);

  const filteredItems = useMemo(() => {
    const list = allByCategory[category];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (it) =>
        it.id.toLowerCase().includes(q) ||
        it.label.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q),
    );
  }, [allByCategory, category, search]);

  const activeMeta = useMemo(
    () => allByCategory[category].find((it) => it.id === selectedId) ?? allByCategory[category][0],
    [allByCategory, category, selectedId],
  );

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingAudioId(null);
  };

  const togglePlayAudio = (soundId: string, loop: boolean) => {
    if (playingAudioId === soundId) {
      stopAudio();
      return;
    }
    stopAudio();
    const audio = new Audio(`/audio/${soundId}.mp3`);
    audio.loop = loop;
    audio.volume = 0.65;
    audio.onended = () => {
      if (!loop) setPlayingAudioId(null);
    };
    audio.onerror = () => {
      setPlayingAudioId(null);
    };
    audioRef.current = audio;
    setPlayingAudioId(soundId);
    void audio.play().catch(() => {
      setPlayingAudioId(null);
    });
  };

  // Inicializa estúdio 3D + pré-carrega modelos GLB
  useEffect(() => {
    if (!canvasHostRef.current) return;
    const engine = new DebugShowcaseEngine(canvasHostRef.current);
    engineRef.current = engine;
    let alive = true;

    void engine.initAssets().then(() => {
      if (!alive) return;
      setLoading(false);
    });

    return () => {
      alive = false;
      stopAudio();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincroniza categoria, seleção e modo de visão
  useEffect(() => {
    if (loading || !engineRef.current) return;
    engineRef.current.setCategoryAndSelection(category, selectedId, viewMode);
  }, [loading, category, selectedId, viewMode]);

  // Sincroniza controles de animação
  useEffect(() => {
    engineRef.current?.setEnemyControls(enemyState, enemySpeed, enemyDist);
  }, [enemyState, enemySpeed, enemyDist]);

  useEffect(() => {
    engineRef.current?.setSpriteControls(spriteState, spriteEquipped);
  }, [spriteState, spriteEquipped]);

  useEffect(() => {
    engineRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    engineRef.current?.setShowGrid(showGrid);
  }, [showGrid]);

  // Navegação rápida pelo teclado (ESC sai, Setas trocam item)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.code === 'Escape') {
        stopAudio();
        onClose();
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
        e.preventDefault();
        stepSelection(1);
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
        e.preventDefault();
        stepSelection(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleCategoryChange = (nextCat: DebugCategory) => {
    stopAudio();
    setCategory(nextCat);
    setSearch('');
    const first = allByCategory[nextCat][0];
    if (first) setSelectedId(first.id);
  };

  const stepSelection = (delta: number) => {
    const list = filteredItems.length > 0 ? filteredItems : allByCategory[category];
    if (list.length === 0) return;
    const idx = list.findIndex((it) => it.id === selectedId);
    const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
    setSelectedId(list[nextIdx].id);
  };

  const handleSelectEnemyState = (nextState: DebugEnemyState) => {
    setEnemyState(nextState);
    setEnemySpeed(DEFAULT_ENEMY_SPEEDS[nextState]);
  };

  const currentEnemyVocal =
    category === 'enemies'
      ? ENTITY_VOCAL_CFG[selectedId as EntityKind]?.sounds?.[0] ?? null
      : null;

  const currentRadioTrack =
    category === 'radios' ? activeMeta?.catalog?.radioTrack ?? selectedId : null;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#101218] text-zinc-100 select-none">
      {/* Canvas 3D em tela cheia ao fundo */}
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Overlay de carregamento dos GLBs */}
      {loading && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/75">
          <div className="rounded-xl border border-amber-400/35 bg-zinc-950/90 px-6 py-4 text-center space-y-2">
            <div className="font-repo text-sm tracking-widest text-amber-400 uppercase">
              CARREGANDO MODELOS 3D...
            </div>
            <div className="text-xs text-zinc-400">
              Preparando todos os inimigos, sprites e rádios
            </div>
          </div>
        </div>
      )}

      {/* Barra Superior */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-zinc-950/85 backdrop-blur-md px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Lobby (ESC)
          </button>

          <div className="hidden sm:block">
            <div className="font-repo text-sm font-bold tracking-wider text-amber-400 leading-none">
              MODO DEBUG · SHOWCASE 3D
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">
              Arrastar: girar · Shift/Dir.: mover · Scroll: zoom · WASD: passear
            </div>
          </div>
        </div>

        {/* Abas de categoria */}
        <div className="flex items-center gap-1.5 rounded-lg bg-black/50 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => handleCategoryChange('enemies')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
              category === 'enemies'
                ? 'bg-amber-400 text-black'
                : 'text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Skull className="w-3.5 h-3.5" /> Inimigos ({allByCategory.enemies.length})
          </button>
          <button
            type="button"
            onClick={() => handleCategoryChange('sprites')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
              category === 'sprites'
                ? 'bg-emerald-400 text-black'
                : 'text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Sprites ({allByCategory.sprites.length})
          </button>
          <button
            type="button"
            onClick={() => handleCategoryChange('radios')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
              category === 'radios'
                ? 'bg-sky-400 text-black'
                : 'text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Radio className="w-3.5 h-3.5" /> Rádios ({allByCategory.radios.length})
          </button>
        </div>

        {/* Modos de visualização & câmera */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'single' ? 'gallery' : 'single'))}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition ${
              viewMode === 'gallery'
                ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
                : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
            }`}
            title="Alternar entre inspeção individual ou todos juntos na sala"
          >
            {viewMode === 'gallery' ? <Grid3X3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {viewMode === 'gallery' ? 'Ver Todos (Galeria)' : 'Individual'}
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className={`rounded-lg border p-1.5 cursor-pointer transition ${
              autoRotate
                ? 'border-amber-400/60 bg-amber-400/20 text-amber-300'
                : 'border-white/15 bg-white/5 text-zinc-300 hover:bg-white/10'
            }`}
            title="Auto-girar câmera"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={`rounded-lg border p-1.5 cursor-pointer transition ${
              showGrid
                ? 'border-white/25 bg-white/10 text-zinc-100'
                : 'border-white/10 bg-white/5 text-zinc-500'
            }`}
            title="Mostrar/ocultar piso e grade de altura"
          >
            <Grid className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.resetCamera()}
            className="rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 p-1.5 text-zinc-300 cursor-pointer transition"
            title="Resetar câmera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Área central: sidebar flutuante à esquerda */}
      <div className="relative z-20 flex-1 flex pointer-events-none overflow-hidden">
        <aside className="pointer-events-auto w-64 sm:w-72 flex flex-col border-r border-white/10 bg-zinc-950/80 backdrop-blur-md">
          {/* Busca + prev/next */}
          <div className="p-2.5 border-b border-white/10 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filtrar ${category}...`}
                className="w-full rounded-md border border-white/12 bg-black/60 pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => stepSelection(-1)}
                className="flex-1 flex items-center justify-center gap-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/10 py-1 text-[11px] text-zinc-300 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Anterior
              </button>
              <button
                type="button"
                onClick={() => stepSelection(1)}
                className="flex-1 flex items-center justify-center gap-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/10 py-1 text-[11px] text-zinc-300 cursor-pointer"
              >
                Próximo <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Lista clicável */}
          <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
            {filteredItems.map((it) => {
              const active = it.id === selectedId;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setSelectedId(it.id)}
                  className={`w-full text-left rounded-md px-2.5 py-2 transition cursor-pointer border ${
                    active
                      ? 'bg-amber-400/18 border-amber-400/50 text-amber-100'
                      : 'bg-transparent border-transparent text-zinc-300 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{it.label}</span>
                    {it.rarityHex && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: it.rarityHex }}
                      />
                    )}
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate mt-0.5">{it.subtitle}</div>
                </button>
              );
            })}
            {filteredItems.length === 0 && (
              <div className="py-8 text-center text-xs text-zinc-500">Nenhum item encontrado.</div>
            )}
          </div>
        </aside>
      </div>

      {/* Barra Inferior de Controles do Item Selecionado */}
      <div className="relative z-20 border-t border-white/10 bg-zinc-950/88 backdrop-blur-md px-4 py-3">
        {category === 'enemies' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-amber-300 font-repo tracking-wide">
                {activeMeta?.label ?? selectedId}
              </div>
              <div className="text-[10px] text-zinc-500 font-mono">{selectedId}</div>
            </div>

            {/* Estados de animação do inimigo */}
            <div className="flex flex-wrap items-center gap-1">
              {ENEMY_STATES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleSelectEnemyState(st)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide cursor-pointer transition border ${
                    enemyState === st
                      ? st === 'death'
                        ? 'bg-red-500/80 border-red-400 text-white'
                        : 'bg-amber-400 border-amber-300 text-black'
                      : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  {st}
                </button>
              ))}
              {enemyState === 'death' && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.replayDeath()}
                  className="rounded-md px-2.5 py-1 text-[11px] font-semibold bg-red-950/80 border border-red-400/50 text-red-200 hover:bg-red-900/80 cursor-pointer"
                >
                  Repetir Morte
                </button>
              )}
            </div>

            {/* Velocidade, distância & vocal */}
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <label className="flex items-center gap-2 text-zinc-400">
                <span>Vel: {enemySpeed.toFixed(1)}</span>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={0.2}
                  value={enemySpeed}
                  onChange={(e) => setEnemySpeed(Number(e.target.value))}
                  className="w-24 accent-amber-400"
                />
              </label>

              <label className="flex items-center gap-2 text-zinc-400">
                <span>Dist: {enemyDist.toFixed(0)}m</span>
                <input
                  type="range"
                  min={1}
                  max={25}
                  step={1}
                  value={enemyDist}
                  onChange={(e) => setEnemyDist(Number(e.target.value))}
                  className="w-20 accent-amber-400"
                />
              </label>

              {currentEnemyVocal && (
                <button
                  type="button"
                  onClick={() => togglePlayAudio(currentEnemyVocal, false)}
                  className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
                    playingAudioId === currentEnemyVocal
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                  }`}
                >
                  {playingAudioId === currentEnemyVocal ? (
                    <Square className="w-3 h-3" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  Áudio
                </button>
              )}
            </div>
          </div>
        )}

        {category === 'sprites' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-md">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-emerald-300 font-repo">
                  {activeMeta?.label}
                </span>
                {activeMeta?.catalog && (
                  <span className="text-[10px] text-zinc-400">
                    {activeMeta.catalog.weight}kg · ${activeMeta.catalog.value} ·{' '}
                    {activeMeta.catalog.rarity.toUpperCase()}
                  </span>
                )}
              </div>
              {activeMeta?.catalog?.description && (
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                  {activeMeta.catalog.description}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {SPRITE_STATES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSpriteState(st)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase cursor-pointer transition border ${
                    spriteState === st
                      ? 'bg-emerald-400 border-emerald-300 text-black'
                      : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  {st}
                </button>
              ))}
              <label className="flex items-center gap-1.5 ml-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={spriteEquipped}
                  onChange={(e) => setSpriteEquipped(e.target.checked)}
                  className="accent-emerald-400"
                />
                Modo Ombro
              </label>
            </div>
          </div>
        )}

        {category === 'radios' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-xl">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-sky-300 font-repo">
                  {activeMeta?.label}
                </span>
                {activeMeta?.catalog && (
                  <span className="text-[10px] text-zinc-400">
                    {activeMeta.catalog.weight}kg · ${activeMeta.catalog.value} ·{' '}
                    {activeMeta.catalog.rarity.toUpperCase()}
                  </span>
                )}
              </div>
              {activeMeta?.catalog?.description && (
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                  {activeMeta.catalog.description}
                </div>
              )}
            </div>

            {currentRadioTrack && (
              <button
                type="button"
                onClick={() => togglePlayAudio(currentRadioTrack, true)}
                className={`flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition ${
                  playingAudioId === currentRadioTrack
                    ? 'border-sky-400 bg-sky-400/20 text-sky-200'
                    : 'border-white/15 bg-white/5 text-zinc-100 hover:bg-white/10'
                }`}
              >
                {playingAudioId === currentRadioTrack ? (
                  <>
                    <Square className="w-3.5 h-3.5" /> Parar Faixa ({currentRadioTrack}.mp3)
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" /> Tocar Faixa ({currentRadioTrack}.mp3)
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
