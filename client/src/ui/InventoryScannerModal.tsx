import React, { useMemo } from 'react';
import { RARITY_COLORS, solveKnapsack01, type KnapsackItem } from '@spritebreach/shared';
import { Sparkles, Table2, Trash2, X, Zap } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';
import { DpInspectorPanel } from './DpInspectorPanel.js';

interface Props {
  onOptimize: () => void;
  onDropItem: (instanceId: string) => void;
  onActivateSprite: (instanceId: string) => void;
  onClose: () => void;
}

export const InventoryScannerModal: React.FC<Props> = ({
  onOptimize,
  onDropItem,
  onActivateSprite,
  onClose,
}) => {
  const {
    backpack,
    backpackCapacity,
    nearbyLoot,
    dpInspectorOpen,
    setDpInspectorOpen,
    lastKnapsackResult,
  } = useGameStore();

  const nearbyLootOnly = useMemo(
    () => nearbyLoot.filter((item) => item.kind === 'loot'),
    [nearbyLoot],
  );

  // Pré-visualização instantânea do Knapsack 0/1 combinando mochila + chão
  const candidateItems: KnapsackItem[] = useMemo(() => {
    const bp: KnapsackItem[] = backpack.map((i) => ({
      id: i.instanceId,
      catalogId: i.catalogId,
      name: i.name,
      weight: i.weight,
      value: i.value,
      category: i.category,
      rarity: i.rarity,
      spriteType: i.spriteType,
    }));
    const near: KnapsackItem[] = nearbyLootOnly.map((i) => ({
      id: i.id,
      catalogId: i.catalogId,
      name: i.name,
      weight: i.weight,
      value: i.value,
      category: i.category as KnapsackItem['category'],
      rarity: i.rarity,
      spriteType: i.spriteType as KnapsackItem['spriteType'],
    }));
    return [...bp, ...near];
  }, [backpack, nearbyLootOnly]);

  const previewResult = useMemo(
    () => solveKnapsack01(candidateItems, backpackCapacity),
    [candidateItems, backpackCapacity],
  );

  const currentWeight = backpack.reduce((acc, i) => acc + i.weight, 0);
  const currentValue = backpack.reduce((acc, i) => acc + i.value, 0);
  const deltaValue = previewResult.maxValue - currentValue;
  const previewSelectedIds = new Set(previewResult.selectedItems.map((s) => s.id));

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
        <div className="w-full max-w-4xl border-2 border-sky-400/70 bg-zinc-950/95 text-zinc-100 shadow-2xl">
          <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-3">
            <div>
              <h2 className="text-base font-bold tracking-wider text-sky-300">
                SCANNER TÁTICO — MOCHILA &amp; KNAPSACK 0/1
              </h2>
              <p className="text-xs text-zinc-400">
                Carga Atual: {currentWeight}/{backpackCapacity} kg | Valor Atual: {currentValue} pts
              </p>
            </div>
            <button
              onClick={onClose}
              className="flex items-center gap-1 border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs hover:bg-zinc-700 cursor-pointer"
            >
              <X className="w-4 h-4" /> Voltar ao Jogo [Tab]
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
            {/* Mochila Atual */}
            <div className="border border-zinc-800 bg-zinc-900/40 p-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  Sua Mochila ({backpack.length} itens)
                </h3>
                <span className="text-xs text-sky-300">
                  {currentWeight}/{backpackCapacity} kg
                </span>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {backpack.length === 0 && (
                  <p className="text-xs text-zinc-500 py-6 text-center">Mochila vazia.</p>
                )}
                {backpack.map((item) => {
                  const keepInOpt = previewSelectedIds.has(item.instanceId);
                  return (
                    <div
                      key={item.instanceId}
                      className={`flex items-center justify-between border px-2.5 py-1.5 text-xs ${
                        keepInOpt
                          ? 'border-emerald-500/60 bg-emerald-950/20'
                          : 'border-rose-500/40 bg-rose-950/15'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className="font-semibold truncate"
                          style={{ color: RARITY_COLORS[item.rarity] }}
                        >
                          {item.category === 'sprite' ? '★ ' : ''}
                          {item.name}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {item.weight} kg · <span className="text-amber-300">{item.value} pts</span>
                          {!keepInOpt && nearbyLootOnly.length > 0 && (
                            <span className="ml-2 text-rose-400">(Trocar na PD)</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {item.category === 'sprite' && (
                          <button
                            onClick={() => onActivateSprite(item.instanceId)}
                            title="Ativar habilidade do Sprite"
                            className="border border-amber-400/60 bg-amber-500/20 px-1.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/35 cursor-pointer flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3" /> Usar
                          </button>
                        )}
                        <button
                          onClick={() => onDropItem(item.instanceId)}
                          title="Soltar no chão"
                          className="border border-zinc-700 bg-zinc-800 p-1 text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Itens próximos no chão / corpo */}
            <div className="border border-zinc-800 bg-zinc-900/40 p-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  Loot Detectado ao Redor ({nearbyLootOnly.length})
                </h3>
                <span className="text-[11px] text-zinc-400">Raio 4.5m</span>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {nearbyLootOnly.length === 0 && (
                  <p className="text-xs text-zinc-500 py-6 text-center">
                    Nenhum item ou Sprite ao alcance. Aproxime-se de loot no chão.
                  </p>
                )}
                {nearbyLootOnly.map((item) => {
                  const chosen = previewSelectedIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between border px-2.5 py-1.5 text-xs ${
                        chosen
                          ? 'border-emerald-400 bg-emerald-950/30'
                          : 'border-zinc-800 bg-zinc-950/60'
                      }`}
                    >
                      <div>
                        <div className="font-semibold" style={{ color: RARITY_COLORS[item.rarity] }}>
                          {item.category === 'sprite' ? '★ ' : ''}
                          {item.name}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {item.weight} kg · <span className="text-amber-300">{item.value} pts</span>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 border ${
                          chosen
                            ? 'border-emerald-400 text-emerald-300 bg-emerald-900/40'
                            : 'border-zinc-700 text-zinc-500'
                        }`}
                      >
                        {chosen ? 'ÓTIMO (PD)' : 'IGNORAR'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Barra de ação Knapsack */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-900 px-4 py-3">
            <div className="text-xs">
              <span className="text-zinc-400">Solução Ótima Calculada: </span>
              <strong className="text-emerald-300">{previewResult.maxValue} pts</strong>{' '}
              <span className="text-zinc-400">
                ({previewResult.totalWeight}/{backpackCapacity} kg)
              </span>
              {deltaValue > 0 && (
                <span className="ml-2 text-amber-300 font-bold">(+{deltaValue} pts de ganho!)</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setDpInspectorOpen(true)}
                className="flex items-center gap-1.5 border border-emerald-500/60 bg-zinc-950 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-950/40 cursor-pointer"
              >
                <Table2 className="w-4 h-4" /> Inspector da Tabela DP
              </button>
              <button
                onClick={onOptimize}
                className="flex items-center gap-1.5 bg-emerald-500 px-4 py-2 text-xs font-bold text-black hover:bg-emerald-400 cursor-pointer"
              >
                <Zap className="w-4 h-4" /> Otimizar Mochila (Knapsack 0/1)
              </button>
            </div>
          </div>
        </div>
      </div>

      {dpInspectorOpen && (
        <DpInspectorPanel
          result={lastKnapsackResult && candidateItems.length === 0 ? lastKnapsackResult : previewResult}
          itemsInput={candidateItems.map((i) => ({
            id: i.id,
            name: i.name,
            weight: i.weight,
            value: i.value,
            rarity: i.rarity,
          }))}
          onClose={() => setDpInspectorOpen(false)}
        />
      )}
    </>
  );
};
