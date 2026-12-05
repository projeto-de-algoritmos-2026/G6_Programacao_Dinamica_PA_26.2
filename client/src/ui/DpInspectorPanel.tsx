import React from 'react';
import type { KnapsackResult } from '@spritebreach/shared';
import { RARITY_COLORS } from '@spritebreach/shared';
import { X } from 'lucide-react';

interface Props {
  result: KnapsackResult;
  itemsInput: Array<{ id: string; name: string; weight: number; value: number; rarity: string }>;
  onClose: () => void;
}

/**
 * Inspector didático da matriz dp[i][w] e reconstrução via backtracking
 * para apresentação acadêmica do algoritmo Knapsack 0/1.
 */
export const DpInspectorPanel: React.FC<Props> = ({ result, itemsInput, onClose }) => {
  const { dpTable, capacity, backtrackPath, selectedItems, maxValue, totalWeight } = result;

  // Mapa rápido (itemIndex, capacity) -> taken para destacar o caminho de reconstrução
  const pathMap = new Map<string, boolean>();
  for (const step of backtrackPath) {
    pathMap.set(`${step.itemIndex}:${step.capacity}`, step.taken);
  }

  const selectedIds = new Set(selectedItems.map((s) => s.id));
  const cols = Array.from({ length: capacity + 1 }, (_, w) => w);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-6xl max-h-[90vh] flex flex-col border-2 border-emerald-400/70 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-3">
          <div>
            <h2 className="text-lg font-bold tracking-wider text-emerald-400">
              INSPECTOR DP — KNAPSACK 0/1
            </h2>
            <p className="text-xs text-zinc-400">
              Recorrência: dp[i][w] = max(dp[i-1][w], dp[i-1][w-w_i] + v_i) | Complexidade: O(n·W) = O(
              {itemsInput.length}·{capacity})
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-1 border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs hover:bg-zinc-700 cursor-pointer"
          >
            <X className="w-4 h-4" /> Fechar
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-b border-zinc-800 bg-zinc-900/50 px-4 py-3 text-xs">
          <div className="border border-zinc-800 bg-zinc-950 p-2.5">
            <div className="text-zinc-400">Valor Ótimo dp[n][W]</div>
            <div className="text-xl font-bold text-amber-300">{maxValue} pts</div>
          </div>
          <div className="border border-zinc-800 bg-zinc-950 p-2.5">
            <div className="text-zinc-400">Peso Utilizado / Capacidade W</div>
            <div className="text-xl font-bold text-sky-300">
              {totalWeight} / {capacity} kg
            </div>
          </div>
          <div className="border border-zinc-800 bg-zinc-950 p-2.5">
            <div className="text-zinc-400">Legenda de Reconstrução</div>
            <div className="mt-1 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <span className="inline-block w-3 h-3 bg-emerald-600 border border-emerald-300" />
                Item Selecionado
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <span className="inline-block w-3 h-3 border border-dashed border-amber-400" />
                Item Pulado
              </span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-4">
          <div className="overflow-x-auto border border-zinc-800">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-zinc-900 text-zinc-300">
                  <th className="sticky left-0 z-10 bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-left min-w-[180px]">
                    Item i (w_i, v_i)
                  </th>
                  {cols.map((w) => (
                    <th key={w} className="border border-zinc-800 px-1.5 py-1 text-center min-w-[34px]">
                      {w}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dpTable.map((row, i) => {
                  const item = i > 0 ? itemsInput[i - 1] : null;
                  const isChosen = item ? selectedIds.has(item.id) : false;
                  return (
                    <tr key={i} className={isChosen ? 'bg-emerald-950/20' : ''}>
                      <td className="sticky left-0 z-10 border border-zinc-800 bg-zinc-950 px-2 py-1 font-medium">
                        {i === 0 ? (
                          <span className="text-zinc-500">0 (Base vazia)</span>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span
                              style={{
                                color:
                                  RARITY_COLORS[item!.rarity as keyof typeof RARITY_COLORS] || '#e4e4e7',
                              }}
                              className="truncate max-w-[125px]"
                              title={item!.name}
                            >
                              {i}. {item!.name}
                            </span>
                            <span className="text-zinc-400 shrink-0">
                              ({item!.weight}kg, {item!.value})
                            </span>
                          </div>
                        )}
                      </td>
                      {row.map((val, w) => {
                        const pathKey = `${i}:${w}`;
                        const inPath = pathMap.has(pathKey);
                        const taken = pathMap.get(pathKey);
                        const isOptimalCorner = i === dpTable.length - 1 && w === capacity;

                        let cellClass = 'border border-zinc-800/80 px-1.5 py-1 text-center tabular-nums ';
                        if (inPath && taken) {
                          cellClass += 'bg-emerald-600/80 text-white font-bold ring-1 ring-emerald-300';
                        } else if (inPath && !taken) {
                          cellClass += 'bg-amber-900/40 text-amber-200 border-dashed border-amber-400';
                        } else if (isOptimalCorner) {
                          cellClass += 'bg-emerald-700 text-white font-bold';
                        } else {
                          cellClass += 'text-zinc-400';
                        }

                        return (
                          <td key={w} className={cellClass}>
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="border border-emerald-500/40 bg-emerald-950/15 p-3">
              <div className="font-bold text-emerald-300 mb-2">
                ITENS ESCOLHIDOS ({selectedItems.length})
              </div>
              <ul className="space-y-1">
                {selectedItems.map((it) => (
                  <li key={it.id} className="flex justify-between">
                    <span>{it.name}</span>
                    <span className="text-zinc-300">
                      {it.weight}kg → <strong className="text-amber-300">{it.value}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="border border-zinc-700 bg-zinc-900/40 p-3">
              <div className="font-bold text-zinc-400 mb-2">
                DESCARTADOS ({result.rejectedItems.length})
              </div>
              <ul className="space-y-1 text-zinc-400">
                {result.rejectedItems.map((it) => (
                  <li key={it.id} className="flex justify-between">
                    <span>{it.name}</span>
                    <span>
                      {it.weight}kg → {it.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
