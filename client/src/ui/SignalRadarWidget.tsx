import React, { useMemo } from 'react';
import { GAME_CONSTANTS, planRemainingSignalRoute } from '@spritebreach/shared';
import { Navigation2, RadioTower } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';

/** Mini-radar no HUD: próximos Sinais Liminais, rota ótima (★) e progresso da sintonia. */
export const SignalRadarWidget: React.FC = () => {
  const { signals, elapsedSec, tunedSignalId, signalProgress } = useGameStore();

  // Recalcular a rota a cada mudança de status/sintonia já basta (não a cada frame).
  const statusKey = signals.map((s) => s.status).join(',');
  const plan = useMemo(
    () => planRemainingSignalRoute(signals, elapsedSec, tunedSignalId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statusKey, tunedSignalId, signals.length, Math.floor(elapsedSec / 5)],
  );
  const planIds = new Set(plan.selected.map((s) => s.id));

  const upcoming = signals
    .filter((s) => s.status !== 'done')
    .sort((a, b) => a.start - b.start)
    .slice(0, 4);
  const tuned = signals.find((s) => s.id === tunedSignalId);

  if (signals.length === 0) return null;

  return (
    <div className="w-72 rounded-lg border border-white/10 bg-black/60 px-2.5 py-2 text-[11px] hud-shadow">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="flex items-center gap-1 font-repo text-[10px] font-bold tracking-[0.22em] text-violet-300">
          <RadioTower className="w-3.5 h-3.5" /> SINAIS LIMINAIS
        </span>
        <span className="text-zinc-500">[G] radar PD</span>
      </div>

      {tuned && (
        <div className="mb-1.5 rounded-md border border-cyan-400/40 bg-cyan-950/40 p-1.5">
          <div className="flex justify-between text-cyan-200">
            <span className="truncate">Sintonizado: {tuned.name}</span>
            <span>{Math.round(signalProgress * 100)}%</span>
          </div>
          <div className="relative mt-1 h-1.5 rounded-full bg-zinc-900">
            <div className="h-full rounded-full bg-cyan-400" style={{ width: `${signalProgress * 100}%` }} />
            <div
              className="absolute top-[-2px] h-2.5 w-0.5 bg-amber-300"
              style={{ left: `${GAME_CONSTANTS.SIGNAL_CAPTURE_RATIO * 100}%` }}
              title="mínimo para capturar"
            />
          </div>
          {tuned.status === 'scheduled' && (
            <div className="mt-0.5 text-cyan-300/80">
              Abre em {Math.ceil(tuned.start - elapsedSec)}s. Fique no raio.
            </div>
          )}
        </div>
      )}

      <ul className="space-y-1">
        {upcoming.map((s) => {
          const opensIn = Math.ceil(s.start - elapsedSec);
          const closesIn = Math.ceil(s.end - elapsedSec);
          const inPlan = planIds.has(s.id);
          return (
            <li
              key={s.id}
              className={`flex items-center gap-1.5 ${
                s.id === tunedSignalId ? 'text-cyan-200' : inPlan ? 'text-zinc-100' : 'text-zinc-500'
              }`}
            >
              <span className={`w-3 ${inPlan ? 'text-amber-300' : ''}`}>{inPlan ? '★' : '·'}</span>
              <span className="flex-1 truncate">{s.name}</span>
              <span className="tabular-nums text-amber-300/90">{s.value}</span>
              <span className="w-14 text-right tabular-nums">
                {s.status === 'active' ? `no ar ${closesIn}s` : `em ${opensIn}s`}
              </span>
              <span className="flex w-12 items-center justify-end gap-0.5 tabular-nums text-zinc-400">
                <Navigation2
                  className="w-3 h-3"
                  style={{ transform: `rotate(${s.bearing}rad)` }}
                />
                {Math.round(s.distance)}m
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-1.5 text-[10px] text-zinc-500">
        ★ = rota ótima restante ({plan.maxValue} pts). Sintonize até {GAME_CONSTANTS.SIGNAL_TUNE_LEAD_SEC}s
        antes de abrir.
      </div>
    </div>
  );
};
