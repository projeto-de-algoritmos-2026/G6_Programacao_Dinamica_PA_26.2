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
        <div className="w-full max-w-3xl clean-surface overflow-hidden text-zinc-100">
          {/* Topo limpo */}
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div className="flex items-baseline gap-4">
              <h2 className="font-repo text-base font-bold tracking-wider text-zinc-100">
                CARGA · KNAPSACK 0/1
              </h2>
              <span className="font-repo text-lg font-bold text-emerald-400 tabular-nums">
                ${currentValue}
              </span>
              <span className="text-xs text-zinc-400 tabular-nums">
                {currentWeight}/{backpackCapacity} kg
              </span>
            </div>
            <button
              onClick={onClose}
              className="flex items-center gap-1 rounded-md border border-white/12 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> [Tab]
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
            {/* Carga Atual */}
            <div className="clean-subpanel p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] tracking-widest text-zinc-400 uppercase">
                <span>Equipado ({backpack.length})</span>
                <span className="tabular-nums">{currentWeight}/{backpackCapacity} kg</span>
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {backpack.length === 0 && (
                  <p className="text-xs text-zinc-600 py-8 text-center">Carga vazia.</p>
                )}
                {backpack.map((item) => {
                  const keepInOpt = previewSelectedIds.has(item.instanceId);
                  return (
                    <div
                      key={item.instanceId}
                      className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs ${
                        keepInOpt
                          ? 'border-white/10 bg-white/[0.03]'
                          : 'border-rose-500/35 bg-rose-950/20'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: RARITY_COLORS[item.rarity] }}
                          />
                          <span className="font-medium truncate text-zinc-100">{item.name}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                          {item.weight}kg · <span className="text-emerald-400">${item.value}</span>
                          {!keepInOpt && nearbyLootOnly.length > 0 && (
                            <span className="ml-2 text-rose-400">trocar</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {item.category === 'sprite' && (
                          <button
                            onClick={() => onActivateSprite(item.instanceId)}
                            className="rounded border border-amber-400/50 bg-amber-400/15 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-400/25 cursor-pointer flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3" /> Usar
                          </button>
                        )}
                        <button
                          onClick={() => onDropItem(item.instanceId)}
                          title="Soltar"
                          className="rounded border border-white/10 p-1.5 text-zinc-400 hover:text-rose-300 hover:border-rose-400/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Itens próximos */}
            <div className="clean-subpanel p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] tracking-widest text-zinc-400 uppercase">
                <span>Ao Redor ({nearbyLootOnly.length})</span>
                <span>4.5m</span>
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {nearbyLootOnly.length === 0 && (
                  <p className="text-xs text-zinc-600 py-8 text-center">Nenhum item ao alcance.</p>
                )}
                {nearbyLootOnly.map((item) => {
                  const chosen = previewSelectedIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs ${
                        chosen
                          ? 'border-emerald-400/45 bg-emerald-950/25'
                          : 'border-white/8 bg-white/[0.02]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: RARITY_COLORS[item.rarity] }}
                          />
                          <span className="font-medium text-zinc-100">{item.name}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                          {item.weight}kg · <span className="text-emerald-400">${item.value}</span>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold ${
                          chosen ? 'text-emerald-400' : 'text-zinc-600'
                        }`}
                      >
                        {chosen ? 'ÓTIMO' : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Rodapé de ação */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5 text-xs">
            <div className="text-zinc-400 tabular-nums">
              Ótimo: <strong className="text-emerald-400">${previewResult.maxValue}</strong>{' '}
              ({previewResult.totalWeight}/{backpackCapacity}kg)
              {deltaValue > 0 && (
                <span className="ml-2 text-amber-300 font-bold">+${deltaValue}</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setDpInspectorOpen(true)}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
              >
                <Table2 className="w-3.5 h-3.5 text-emerald-400" /> Tabela DP
              </button>
              <button
                onClick={onOptimize}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 px-4 py-2 font-repo text-xs font-bold text-black cursor-pointer transition"
              >
                <Zap className="w-3.5 h-3.5" /> OTIMIZAR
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
