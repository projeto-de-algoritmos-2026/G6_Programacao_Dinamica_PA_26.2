import React, { useMemo, useState } from 'react';
import { solveKnapsack01, solveWeightedIntervalScheduling } from '@spritebreach/shared';
import { RadioTower, RotateCcw, Table2 } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';
import { DpInspectorPanel } from './DpInspectorPanel.js';
import { WisInspectorPanel } from './WisInspectorPanel.js';

interface Props {
  onBackToLobby: () => void;
}

function getGrade(extracted: boolean, efficiencyPct: number): { grade: string; color: string } {
  if (!extracted) return { grade: 'F', color: '#ef4444' };
  if (efficiencyPct >= 98) return { grade: 'S+', color: '#4ade80' };
  if (efficiencyPct >= 85) return { grade: 'A', color: '#a3e635' };
  if (efficiencyPct >= 65) return { grade: 'B', color: '#facc15' };
  return { grade: 'C', color: '#fb923c' };
}

export const PostRaidReport: React.FC<Props> = ({ onBackToLobby }) => {
  const { raidReport } = useGameStore();
  const [showDp, setShowDp] = useState(false);
  const [showWis, setShowWis] = useState(false);

  const signalPlan = useMemo(
    () => (raidReport?.signals ? solveWeightedIntervalScheduling(raidReport.signals.events) : null),
    [raidReport],
  );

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

  const perf = getGrade(raidReport.extracted, raidReport.efficiencyPct);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-5">
      <div className="w-full max-w-xl clean-surface p-7 text-zinc-100 space-y-6">
        {/* Cabeçalho + Nota */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <div className="text-[11px] tracking-[0.2em] text-zinc-500 uppercase">
              {raidReport.durationSec}s · {raidReport.kills} abates
            </div>
            <h1
              className={`font-repo text-2xl font-bold tracking-wide mt-1 ${
                raidReport.extracted ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {raidReport.extracted ? 'EXTRAÇÃO CONCLUÍDA' : 'ELIMINADO'}
            </h1>
          </div>

          <div
            className="w-14 h-14 rounded-lg border flex items-center justify-center font-repo text-2xl font-bold shrink-0"
            style={{ borderColor: `${perf.color}88`, color: perf.color }}
          >
            {perf.grade}
          </div>
        </div>

        {/* 3 números limpos */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="clean-subpanel p-3.5">
            <div className="text-[10px] tracking-widest text-zinc-500 uppercase">Extraído</div>
            <div className="font-repo text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
              ${raidReport.extractedValue}
            </div>
          </div>
          <div className="clean-subpanel p-3.5">
            <div className="text-[10px] tracking-widest text-zinc-500 uppercase">Ótimo (PD)</div>
            <div className="font-repo text-2xl font-bold text-amber-300 mt-1 tabular-nums">
              ${raidReport.optimalValue}
            </div>
          </div>
          <div className="clean-subpanel p-3.5">
            <div className="text-[10px] tracking-widest text-zinc-500 uppercase">Eficiência</div>
            <div className="font-repo text-2xl font-bold text-zinc-100 mt-1 tabular-nums">
              {raidReport.efficiencyPct}%
            </div>
          </div>
        </div>

        {/* Rota de Sinais (Weighted Interval Scheduling) */}
        {raidReport.signals && raidReport.signals.events.length > 0 && (
          <div className="clean-subpanel p-4 text-xs space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] tracking-widest text-violet-300 uppercase">
              <RadioTower className="w-3.5 h-3.5" /> Rota de sinais (Weighted Interval Scheduling)
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-[10px] tracking-widest text-zinc-500 uppercase">Capturado</div>
                <div className="font-repo text-xl font-bold text-cyan-300 mt-1 tabular-nums">
                  {raidReport.signals.capturedValue}
                </div>
              </div>
              <div>
                <div className="text-[10px] tracking-widest text-zinc-500 uppercase">Rota ótima (PD)</div>
                <div className="font-repo text-xl font-bold text-amber-300 mt-1 tabular-nums">
                  {raidReport.signals.optimalValue}
                </div>
              </div>
              <div>
                <div className="text-[10px] tracking-widest text-zinc-500 uppercase">Eficiência</div>
                <div className="font-repo text-xl font-bold text-zinc-100 mt-1 tabular-nums">
                  {raidReport.signals.efficiencyPct}%
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Lista de itens */}
        <div className="clean-subpanel p-4 text-xs space-y-2">
          <div className="text-[11px] tracking-widest text-zinc-400 uppercase">
            Carga ({raidReport.extractedItems.length})
          </div>
          {raidReport.extractedItems.length === 0 ? (
            <p className="text-zinc-600 py-3 text-center">Nenhum item extraído.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
              {raidReport.extractedItems.map((it) => (
                <div
                  key={it.instanceId}
                  className="flex justify-between rounded bg-white/[0.03] px-2.5 py-1.5"
                >
                  <span className="truncate text-zinc-200">{it.name}</span>
                  <span className="text-emerald-400 ml-2 shrink-0 tabular-nums">${it.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2.5 pt-1">
          {signalPlan && (
            <button
              onClick={() => setShowWis(true)}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <RadioTower className="w-3.5 h-3.5 text-violet-300" /> Rota de Sinais (PD)
            </button>
          )}
          {raidReport.discoveredItems.length > 0 && (
            <button
              onClick={() => setShowDp(true)}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5 text-emerald-400" /> Tabela DP
            </button>
          )}
          <button
            onClick={onBackToLobby}
            className="flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-5 py-2 font-repo text-xs font-bold text-black cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" /> VOLTAR AO LOBBY
          </button>
        </div>
      </div>

      {showWis && signalPlan && raidReport.signals && (
        <WisInspectorPanel
          title="ROTA DE SINAIS DA RAID"
          subtitle="Todos os sinais da raid × os que você capturou"
          result={signalPlan}
          capturedIds={raidReport.signals.capturedIds}
          onClose={() => setShowWis(false)}
        />
      )}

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
