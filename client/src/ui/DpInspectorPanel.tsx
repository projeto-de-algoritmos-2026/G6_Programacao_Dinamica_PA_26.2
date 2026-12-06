import React from 'react';
import type { KnapsackResult } from '@spritebreach/shared';
import { RARITY_COLORS } from '@spritebreach/shared';
import { X } from 'lucide-react';

interface Props {
  result: KnapsackResult;
  itemsInput: Array<{ id: string; name: string; weight: number; value: number; rarity: string }>;
  onClose: () => void;
}

export const DpInspectorPanel: React.FC<Props> = ({ result, itemsInput, onClose }) => {
  const { dpTable, capacity, backtrackPath, selectedItems, maxValue, totalWeight } = result;

  const pathMap = new Map<string, boolean>();
  for (const step of backtrackPath) {
    pathMap.set(`${step.itemIndex}:${step.capacity}`, step.taken);
  }

  const selectedIds = new Set(selectedItems.map((s) => s.id));
  const cols = Array.from({ length: capacity + 1 }, (_, w) => w);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-6xl max-h-[88vh] flex flex-col clean-surface overflow-hidden text-zinc-100">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-repo text-base font-bold tracking-wider text-emerald-400">
              TABELA DP · KNAPSACK 0/1
            </h2>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              dp[i][w] = max(dp[i-1][w], dp[i-1][w-w_i] + v_i) · O({itemsInput.length}·{capacity})
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="text-emerald-400 font-bold tabular-nums">${maxValue}</span>
            <span className="text-zinc-400 tabular-nums">
              {totalWeight}/{capacity} kg
            </span>
            <button
              onClick={onClose}
              className="flex items-center gap-1 rounded-md border border-white/12 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Fechar
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5 space-y-4">
          <div className="overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-white/[0.04] text-zinc-400">
                  <th className="sticky left-0 z-10 bg-[#0d0f0e] border border-white/8 px-2.5 py-1.5 text-left min-w-[180px]">
                    Item i (w, v)
                  </th>
                  {cols.map((w) => (
                    <th key={w} className="border border-white/8 px-1.5 py-1 text-center min-w-[32px]">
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
                    <tr key={i} className={isChosen ? 'bg-emerald-500/[0.06]' : ''}>
                      <td className="sticky left-0 z-10 border border-white/8 bg-[#0b0d0c] px-2.5 py-1">
                        {i === 0 ? (
                          <span className="text-zinc-600">0 (Base)</span>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span
                              style={{
                                color:
                                  RARITY_COLORS[item!.rarity as keyof typeof RARITY_COLORS] || '#e4e4e7',
                              }}
                              className="truncate max-w-[120px]"
                              title={item!.name}
                            >
                              {i}. {item!.name}
                            </span>
                            <span className="text-zinc-500 shrink-0 tabular-nums">
                              {item!.weight}kg · ${item!.value}
                            </span>
                          </div>
                        )}
                      </td>
                      {row.map((val, w) => {
                        const pathKey = `${i}:${w}`;
                        const inPath = pathMap.has(pathKey);
                        const taken = pathMap.get(pathKey);
                        const isOptimalCorner = i === dpTable.length - 1 && w === capacity;

                        let cellClass = 'border border-white/6 px-1.5 py-1 text-center tabular-nums ';
                        if (inPath && taken) {
                          cellClass += 'bg-emerald-400 text-black font-bold';
                        } else if (inPath && !taken) {
                          cellClass += 'bg-amber-400/20 text-amber-200';
                        } else if (isOptimalCorner) {
                          cellClass += 'bg-emerald-500/80 text-black font-bold';
                        } else {
                          cellClass += 'text-zinc-500';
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
            <div className="clean-subpanel p-3.5">
              <div className="text-[11px] tracking-widest text-emerald-400 uppercase mb-2">
                Selecionados ({selectedItems.length})
              </div>
              <ul className="space-y-1">
                {selectedItems.map((it) => (
                  <li key={it.id} className="flex justify-between text-zinc-200">
                    <span>{it.name}</span>
                    <span className="tabular-nums text-emerald-400">
                      {it.weight}kg · ${it.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="clean-subpanel p-3.5">
              <div className="text-[11px] tracking-widest text-zinc-500 uppercase mb-2">
                Descartados ({result.rejectedItems.length})
              </div>
              <ul className="space-y-1 text-zinc-500">
                {result.rejectedItems.map((it) => (
                  <li key={it.id} className="flex justify-between">
                    <span>{it.name}</span>
                    <span className="tabular-nums">
                      {it.weight}kg · ${it.value}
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
