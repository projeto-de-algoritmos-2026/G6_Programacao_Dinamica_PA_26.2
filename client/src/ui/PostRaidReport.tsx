import React, { useMemo, useState } from 'react';
import { solveKnapsack01 } from '@spritebreach/shared';
import { Award, RotateCcw, Skull, Table2 } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';
import { DpInspectorPanel } from './DpInspectorPanel.js';

interface Props {
  onBackToLobby: () => void;
}

export const PostRaidReport: React.FC<Props> = ({ onBackToLobby }) => {
  const { raidReport } = useGameStore();
  const [showDp, setShowDp] = useState(false);

  const optimalSummary = useMemo(() => {
    if (!raidReport) return null;
    const items = raidReport.discoveredItems.map((i) => ({
      id: i.instanceId,
      catalogId: i.catalogId,
      name: i.name,
      weight: i.weight,
      value: i.value,
      category: i.category,
      rarity: i.rarity,
      spriteType: i.spriteType,
    }));
    return solveKnapsack01(items, raidReport.capacity);
  }, [raidReport]);

  if (!raidReport || !optimalSummary) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4">
      <div className="w-full max-w-2xl border-2 border-zinc-700 bg-zinc-950 p-6 text-zinc-100 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            {raidReport.extracted ? (
              <Award className="w-9 h-9 text-emerald-400" />
            ) : (
              <Skull className="w-9 h-9 text-rose-500" />
            )}
            <div>
              <h1
                className={`text-2xl font-bold tracking-wider ${
                  raidReport.extracted ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {raidReport.extracted ? 'EXTRAÇÃO BEM-SUCEDIDA!' : 'ELIMINADO NAS BACKROOMS'}
              </h1>
              <p className="text-xs text-zinc-400">
                Duração: {raidReport.durationSec}s · Abates: {raidReport.kills}
              </p>
            </div>
          </div>
        </div>

        {/* Comparativo Knapsack 0/1 */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="border border-zinc-800 bg-zinc-900 p-3">
            <div className="text-[11px] text-zinc-400">SEU VALOR EXTRAÍDO</div>
            <div className="text-2xl font-bold text-amber-300">{raidReport.extractedValue}</div>
          </div>
          <div className="border border-zinc-800 bg-zinc-900 p-3">
            <div className="text-[11px] text-zinc-400">ÓTIMO TEÓRICO (PD)</div>
            <div className="text-2xl font-bold text-emerald-300">{raidReport.optimalValue}</div>
          </div>
          <div className="border border-zinc-800 bg-zinc-900 p-3">
            <div className="text-[11px] text-zinc-400">EFICIÊNCIA KNAPSACK</div>
            <div className="text-2xl font-bold text-sky-300">{raidReport.efficiencyPct}%</div>
          </div>
        </div>

        <div className="border border-zinc-800 bg-zinc-900/50 p-3 text-xs">
          <div className="font-bold text-zinc-300 mb-2">
            ITENS TRAZIDOS NA MOCHILA ({raidReport.extractedItems.length})
          </div>
          {raidReport.extractedItems.length === 0 ? (
            <p className="text-zinc-500">Nenhum item extraído nesta raid.</p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
              {raidReport.extractedItems.map((it) => (
                <div
                  key={it.instanceId}
                  className="flex justify-between border border-zinc-800 bg-zinc-950 px-2 py-1"
                >
                  <span className="truncate">{it.name}</span>
                  <span className="text-amber-300 shrink-0 ml-2">{it.value} pts</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          {raidReport.discoveredItems.length > 0 && (
            <button
              onClick={() => setShowDp(true)}
              className="flex items-center gap-2 border border-emerald-500/70 bg-emerald-950/40 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-900/50 cursor-pointer"
            >
              <Table2 className="w-4 h-4" /> Ver Tabela DP da Raid
            </button>
          )}
          <button
            onClick={onBackToLobby}
            className="flex items-center gap-2 bg-amber-400 px-5 py-2 text-xs font-bold text-black hover:bg-amber-300 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Voltar ao Cofre / Lobby
          </button>
        </div>
      </div>

      {showDp && (
        <DpInspectorPanel
          result={optimalSummary}
          itemsInput={raidReport.discoveredItems.map((i) => ({
            id: i.instanceId,
            name: i.name,
            weight: i.weight,
            value: i.value,
            rarity: i.rarity,
          }))}
          onClose={() => setShowDp(false)}
        />
      )}
    </div>
  );
};
