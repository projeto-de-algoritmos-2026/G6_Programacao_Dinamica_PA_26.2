import React, { useState } from 'react';
import { GAME_CONSTANTS, type SignalEventDTO, type WisResult } from '@spritebreach/shared';
import { X } from 'lucide-react';
import { formatRaidTime } from './formatRaidTime.js';

interface Props {
  title: string;
  subtitle?: string;
  result: WisResult<SignalEventDTO>;
  /** Linha vertical do "agora" na timeline (segundos de raid). */
  nowSec?: number;
  /** Sinais efetivamente capturados (relatório pós-raid). */
  capturedIds?: string[];
  onClose: () => void;
}

const RAID = GAME_CONSTANTS.RAID_DURATION_SEC;

/**
 * Inspector didático do Weighted Interval Scheduling: timeline dos intervalos
 * ordenados por término, tabela p(j)/M[j] com as duas opções da recorrência e
 * o caminho de reconstrução.
 */
export const WisInspectorPanel: React.FC<Props> = ({
  title,
  subtitle,
  result,
  nowSec,
  capturedIds,
  onClose,
}) => {
  const { sorted, p, M, maxValue, backtrackPath } = result;
  const n = sorted.length;
  const selectedIds = new Set(result.selected.map((s) => s.id));
  const captured = new Set(capturedIds ?? []);
  const [hoverJ, setHoverJ] = useState<number | null>(null);

  const rowH = 22;
  const labelW = 0; // rótulos ficam dentro das barras
  const chartH = Math.max(1, n) * rowH + 24;
  const x = (sec: number) => labelW + (sec / RAID) * 1000;

  const decisionByJ = new Map(backtrackPath.map((step) => [step.j, step]));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col border-2 border-violet-400/70 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-3">
          <div>
            <h2 className="text-lg font-bold tracking-wider text-violet-300">{title}</h2>
            <p className="text-xs text-zinc-400">
              {subtitle ?? 'Weighted Interval Scheduling'} · M[j] = max(v_j + M[p(j)], M[j−1]) ·
              O(n log n) com n = {n}
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-1 border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs hover:bg-zinc-700 cursor-pointer"
          >
            <X className="w-4 h-4" /> Fechar{nowSec !== undefined ? " [G]" : ""}
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 border-b border-zinc-800 bg-zinc-900/50 px-4 py-3 text-xs">
          <div className="border border-zinc-800 bg-zinc-950 p-2.5">
            <div className="text-zinc-400">Valor ótimo M[n]</div>
            <div className="text-xl font-bold text-amber-300">{maxValue} pts</div>
          </div>
          <div className="border border-zinc-800 bg-zinc-950 p-2.5">
            <div className="text-zinc-400">Sinais na rota ótima</div>
            <div className="text-xl font-bold text-violet-300">
              {result.selected.length} / {n}
            </div>
          </div>
          {capturedIds ? (
            <div className="border border-zinc-800 bg-zinc-950 p-2.5">
              <div className="text-zinc-400">Você capturou</div>
              <div className="text-xl font-bold text-cyan-300">
                {sorted.filter((s) => captured.has(s.id)).reduce((a, s) => a + s.value, 0)} pts
              </div>
            </div>
          ) : (
            <div className="border border-zinc-800 bg-zinc-950 p-2.5">
              <div className="text-zinc-400">Regra de compatibilidade</div>
              <div className="font-bold text-zinc-200 mt-1">f_i ≤ s_j (um termina antes do outro abrir)</div>
            </div>
          )}
          <div className="border border-zinc-800 bg-zinc-950 p-2.5">
            <div className="text-zinc-400">Legenda</div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <span className="inline-block w-3 h-3 bg-emerald-600" /> Na rota ótima
              </span>
              <span className="inline-flex items-center gap-1 text-zinc-400">
                <span className="inline-block w-3 h-3 bg-zinc-700" /> Fora
              </span>
              {capturedIds && (
                <span className="inline-flex items-center gap-1 text-cyan-300">
                  <span className="inline-block w-3 h-3 border-2 border-cyan-300" /> Capturado
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-4">
          {n === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500">
              Nenhum sinal disponível para planejar a partir de agora.
            </p>
          ) : (
            <>
              {/* Timeline (Gantt) dos intervalos na ordem da recorrência */}
              <div className="border border-zinc-800 bg-black/40 p-2">
                <svg viewBox={`0 0 1000 ${chartH}`} className="w-full" style={{ height: chartH }}>
                  {[0, 60, 120, 180, 240, 300, 360].map((t) => (
                    <g key={t}>
                      <line x1={x(t)} x2={x(t)} y1={0} y2={chartH - 16} stroke="#27272a" />
                      <text x={x(t) + 2} y={chartH - 4} fontSize="10" fill="#71717a">
                        {formatRaidTime(t)}
                      </text>
                    </g>
                  ))}
                  {sorted.map((s, idx) => {
                    const j = idx + 1;
                    const y = idx * rowH + 2;
                    const chosen = selectedIds.has(s.id);
                    const pj = p[j];
                    const highlight = hoverJ === j || hoverJ === null;
                    return (
                      <g
                        key={s.id}
                        opacity={highlight ? 1 : 0.35}
                        onMouseEnter={() => setHoverJ(j)}
                        onMouseLeave={() => setHoverJ(null)}
                      >
                        <rect
                          x={x(s.start)}
                          y={y}
                          width={Math.max(2, x(s.end) - x(s.start))}
                          height={rowH - 6}
                          fill={chosen ? '#059669' : '#3f3f46'}
                          stroke={captured.has(s.id) ? '#67e8f9' : 'none'}
                          strokeWidth={2.5}
                        />
                        <text x={x(s.start) + 4} y={y + 12} fontSize="10" fill="#fafafa">
                          {j}. {s.name} · {s.value}
                        </text>
                        {hoverJ === j && pj > 0 && (
                          <line
                            x1={x(sorted[pj - 1].end)}
                            x2={x(s.start)}
                            y1={(pj - 1) * rowH + 10}
                            y2={y + 8}
                            stroke="#fbbf24"
                            strokeDasharray="4 3"
                          />
                        )}
                      </g>
                    );
                  })}
                  {nowSec !== undefined && (
                    <line x1={x(nowSec)} x2={x(nowSec)} y1={0} y2={chartH - 16} stroke="#f59e0b" strokeWidth={2} />
                  )}
                </svg>
                <p className="mt-1 text-[10px] text-zinc-500">
                  Passe o mouse num intervalo para ver p(j), o último intervalo compatível antes dele (linha
                  tracejada).
                </p>
              </div>

              {/* Tabela da PD */}
              <div className="overflow-x-auto border border-zinc-800">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-zinc-900 text-zinc-300">
                      <th className="border border-zinc-800 px-2 py-1.5">j</th>
                      <th className="border border-zinc-800 px-2 py-1.5 text-left">Sinal</th>
                      <th className="border border-zinc-800 px-2 py-1.5">[s_j, f_j)</th>
                      <th className="border border-zinc-800 px-2 py-1.5">v_j</th>
                      <th className="border border-zinc-800 px-2 py-1.5">p(j)</th>
                      <th className="border border-zinc-800 px-2 py-1.5">levar: v_j + M[p(j)]</th>
                      <th className="border border-zinc-800 px-2 py-1.5">pular: M[j−1]</th>
                      <th className="border border-zinc-800 px-2 py-1.5">M[j]</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="text-zinc-500">
                      <td className="border border-zinc-800 px-2 py-1 text-center">0</td>
                      <td className="border border-zinc-800 px-2 py-1" colSpan={6}>
                        caso base
                      </td>
                      <td className="border border-zinc-800 px-2 py-1 text-center">0</td>
                    </tr>
                    {sorted.map((s, idx) => {
                      const j = idx + 1;
                      const take = s.value + M[p[j]];
                      const skip = M[j - 1];
                      const chosen = selectedIds.has(s.id);
                      const visited = decisionByJ.get(j);
                      return (
                        <tr
                          key={s.id}
                          className={`${chosen ? 'bg-emerald-950/30' : ''} ${hoverJ === j ? 'outline outline-1 outline-amber-400' : ''}`}
                          onMouseEnter={() => setHoverJ(j)}
                          onMouseLeave={() => setHoverJ(null)}
                        >
                          <td className="border border-zinc-800 px-2 py-1 text-center tabular-nums">{j}</td>
                          <td className="border border-zinc-800 px-2 py-1">
                            {s.name}
                            {captured.has(s.id) && <span className="ml-1 text-cyan-300">(capturado)</span>}
                          </td>
                          <td className="border border-zinc-800 px-2 py-1 text-center tabular-nums">
                            {formatRaidTime(s.start)} – {formatRaidTime(s.end)}
                          </td>
                          <td className="border border-zinc-800 px-2 py-1 text-center tabular-nums text-amber-300">
                            {s.value}
                          </td>
                          <td className="border border-zinc-800 px-2 py-1 text-center tabular-nums">{p[j]}</td>
                          <td
                            className={`border border-zinc-800 px-2 py-1 text-center tabular-nums ${
                              take >= skip ? 'text-emerald-300 font-bold' : 'text-zinc-500'
                            }`}
                          >
                            {s.value} + {M[p[j]]} = {take}
                          </td>
                          <td
                            className={`border border-zinc-800 px-2 py-1 text-center tabular-nums ${
                              skip > take ? 'text-emerald-300 font-bold' : 'text-zinc-500'
                            }`}
                          >
                            {skip}
                          </td>
                          <td
                            className={`border border-zinc-800 px-2 py-1 text-center tabular-nums font-bold ${
                              j === n ? 'bg-emerald-700 text-white' : visited ? 'text-violet-200' : ''
                            }`}
                          >
                            {M[j]}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Reconstrução */}
              <div className="border border-violet-500/40 bg-violet-950/10 p-3 text-xs">
                <div className="mb-2 font-bold text-violet-300">RECONSTRUÇÃO (de j = n até 0)</div>
                <ol className="space-y-1 font-mono text-[11px]">
                  {backtrackPath.map((step) => (
                    <li key={step.j} className={step.taken ? 'text-emerald-300' : 'text-zinc-400'}>
                      j={step.j}: levar {step.takeValue} vs pular {step.skipValue} →{' '}
                      {step.taken
                        ? `LEVA "${sorted[step.j - 1].name}", vai para p(${step.j}) = ${p[step.j]}`
                        : `pula, vai para j−1 = ${step.j - 1}`}
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
