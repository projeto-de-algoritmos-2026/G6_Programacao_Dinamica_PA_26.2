import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { KnapsackResult } from '@spritebreach/shared';
import { RARITY_COLORS, explainKnapsackCell } from '@spritebreach/shared';
import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';

interface Props {
  result: KnapsackResult;
  itemsInput: Array<{ id: string; name: string; weight: number; value: number; rarity: string }>;
  onClose: () => void;
}

type Mode = 'full' | 'step';

/**
 * Inspector didático da matriz dp[i][w] e reconstrução via backtracking
 * para apresentação acadêmica do algoritmo Knapsack 0/1.
 *
 * Dois modos:
 * - Tabela completa: a matriz pronta, com o caminho de reconstrução destacado.
 * - Passo a passo: preenche a matriz célula a célula (mostrando as duas
 *   células de onde cada valor vem) e depois anima a reconstrução.
 */
export const DpInspectorPanel: React.FC<Props> = ({ result, itemsInput, onClose }) => {
  const { dpTable, capacity, backtrackPath, selectedItems, maxValue, totalWeight } = result;
  const n = dpTable.length - 1;
  const cols = useMemo(() => Array.from({ length: capacity + 1 }, (_, w) => w), [capacity]);

  // Reconstrução na ordem em que acontece: de i = n até 1
  const backtrackOrder = useMemo(
    () => [...backtrackPath].sort((a, b) => b.itemIndex - a.itemIndex),
    [backtrackPath],
  );

  const fillSteps = n * (capacity + 1);
  const totalSteps = fillSteps + backtrackOrder.length;

  const [mode, setMode] = useState<Mode>('full');
  const [step, setStep] = useState(totalSteps);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(8); // passos por segundo
  const [hover, setHover] = useState<{ i: number; w: number } | null>(null);

  const isStep = mode === 'step';
  const shownStep = isStep ? step : totalSteps;

  const goTo = useCallback(
    (s: number) => setStep(Math.max(0, Math.min(totalSteps, s))),
    [totalSteps],
  );

  useEffect(() => {
    if (!playing) return;
    if (step >= totalSteps) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => goTo(step + 1), 1000 / speed);
    return () => window.clearTimeout(id);
  }, [playing, step, speed, totalSteps, goTo]);

  useEffect(() => {
    if (!isStep) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowRight') goTo(step + 1);
      else if (e.code === 'ArrowLeft') goTo(step - 1);
      else return;
      e.preventDefault();
      setPlaying(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isStep, step, goTo]);

  const isFilled = (i: number, w: number) =>
    i === 0 || (i - 1) * (capacity + 1) + w < shownStep;

  // Célula que acabou de ser preenchida (só no modo passo a passo)
  const current =
    isStep && shownStep > 0 && shownStep <= fillSteps
      ? {
          i: Math.floor((shownStep - 1) / (capacity + 1)) + 1,
          w: (shownStep - 1) % (capacity + 1),
        }
      : null;

  const revealedBacktrack = backtrackOrder.slice(0, Math.max(0, shownStep - fillSteps));
  const pathMap = new Map<string, boolean>();
  for (const s of revealedBacktrack) pathMap.set(`${s.itemIndex}:${s.capacity}`, s.taken);
  const lastBacktrack = isStep && revealedBacktrack.length > 0 ? revealedBacktrack[revealedBacktrack.length - 1] : null;
  const fillDone = shownStep >= fillSteps;
  const allDone = shownStep >= totalSteps;

  const focus = hover ?? current;
  const explanation = focus && focus.i > 0 ? explainKnapsackCell(dpTable, itemsInput, focus.i, focus.w) : null;

  const selectedIds = new Set(selectedItems.map((s) => s.id));

  const switchMode = (next: Mode) => {
    setMode(next);
    setPlaying(false);
    setStep(next === 'step' ? 0 : totalSteps);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col clean-surface overflow-hidden text-zinc-100">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-repo text-base font-bold tracking-wider text-emerald-400">
              TABELA DP · KNAPSACK 0/1
            </h2>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Recorrência: dp[i][w] = max(dp[i-1][w], dp[i-1][w-w_i] + v_i) | Complexidade: O(n·W) = O(
              {itemsInput.length}·{capacity})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-md border border-white/12 text-xs">
              <button
                onClick={() => switchMode('full')}
                className={`px-3 py-1 cursor-pointer ${!isStep ? 'bg-emerald-400 text-black font-bold' : 'bg-white/5 text-zinc-300 hover:bg-white/10'}`}
              >
                Tabela completa
              </button>
              <button
                onClick={() => switchMode('step')}
                className={`px-3 py-1 cursor-pointer ${isStep ? 'bg-emerald-400 text-black font-bold' : 'bg-white/5 text-zinc-300 hover:bg-white/10'}`}
              >
                Passo a passo
              </button>
            </div>
            <button
              onClick={onClose}
              className="flex items-center gap-1 rounded-md border border-white/12 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Fechar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-b border-white/10 px-5 py-3 text-xs">
          <div className="clean-subpanel p-2.5">
            <div className="text-zinc-400">Valor Ótimo dp[n][W]</div>
            <div className="text-xl font-bold text-amber-300">{fillDone ? `${maxValue} pts` : '…'}</div>
          </div>
          <div className="clean-subpanel p-2.5">
            <div className="text-zinc-400">Peso Utilizado / Capacidade W</div>
            <div className="text-xl font-bold text-sky-300">
              {allDone ? totalWeight : '…'} / {capacity} kg
            </div>
          </div>
          <div className="clean-subpanel p-2.5">
            <div className="text-zinc-400">Legenda</div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <span className="inline-block w-3 h-3 rounded-sm bg-emerald-400" />
                Levou o item
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <span className="inline-block w-3 h-3 rounded-sm bg-amber-400/20" />
                Pulou o item
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300">
                <span className="inline-block w-3 h-3 ring-2 ring-sky-400" /> pular: dp[i-1][w]
              </span>
              <span className="inline-flex items-center gap-1 text-fuchsia-300">
                <span className="inline-block w-3 h-3 ring-2 ring-fuchsia-400" /> levar: dp[i-1][w-w_i]
              </span>
            </div>
          </div>
        </div>

        {isStep && (
          <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-2 text-xs">
            <div className="flex items-center gap-1">
              <ControlButton label="Início" onClick={() => { setPlaying(false); goTo(0); }}>
                <SkipBack className="w-4 h-4" />
              </ControlButton>
              <ControlButton label="Voltar (←)" onClick={() => { setPlaying(false); goTo(step - 1); }}>
                <ChevronLeft className="w-4 h-4" />
              </ControlButton>
              <ControlButton
                label={playing ? 'Pausar' : 'Reproduzir'}
                onClick={() => {
                  if (step >= totalSteps) goTo(0);
                  setPlaying((p) => !p);
                }}
                primary
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </ControlButton>
              <ControlButton label="Avançar (→)" onClick={() => { setPlaying(false); goTo(step + 1); }}>
                <ChevronRight className="w-4 h-4" />
              </ControlButton>
              <ControlButton label="Fim" onClick={() => { setPlaying(false); goTo(totalSteps); }}>
                <SkipForward className="w-4 h-4" />
              </ControlButton>
            </div>
            <label className="flex items-center gap-2 text-zinc-400">
              Velocidade
              <input
                type="range"
                min={1}
                max={60}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="accent-emerald-500"
              />
              <span className="w-20 whitespace-nowrap tabular-nums text-zinc-300">{speed} passos/s</span>
            </label>
            <input
              type="range"
              min={0}
              max={totalSteps}
              value={step}
              onChange={(e) => { setPlaying(false); goTo(Number(e.target.value)); }}
              className="flex-1 min-w-[160px] accent-emerald-500"
              aria-label="Passo"
            />
            <span className="tabular-nums text-zinc-400">
              {fillDone ? `Reconstrução ${revealedBacktrack.length}/${backtrackOrder.length}` : `Célula ${step}/${fillSteps}`}
            </span>
          </div>
        )}

        <div className="flex-1 overflow-auto p-4 space-y-4">
          {/* Explicação da célula em foco ou do passo da reconstrução */}
          {(isStep || hover) && (
            <div className="min-h-[52px] rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-mono">
              {explanation ? (
                <>
                  <div className="text-zinc-300">
                    dp[{explanation.i}][{explanation.w}] = max(
                    <span className="text-sky-300"> pular: dp[{explanation.i - 1}][{explanation.w}] = {explanation.skip}</span>
                    ,{' '}
                    {explanation.take === null ? (
                      <span className="text-zinc-500">levar: item {explanation.i} pesa {explanation.itemWeight} kg {'>'} {explanation.w} kg, não cabe</span>
                    ) : (
                      <span className="text-fuchsia-300">
                        levar: dp[{explanation.takeFrom!.i}][{explanation.takeFrom!.w}] + {explanation.itemValue} = {explanation.take}
                      </span>
                    )}
                    {' '}) = <strong className="text-amber-300">{explanation.value}</strong>
                  </div>
                  <div className="mt-0.5 text-zinc-400">
                    {explanation.takesItem
                      ? `→ vale mais levar "${itemsInput[explanation.i - 1]?.name}" com capacidade ${explanation.w} kg.`
                      : `→ não compensa levar "${itemsInput[explanation.i - 1]?.name}" com capacidade ${explanation.w} kg.`}
                  </div>
                </>
              ) : lastBacktrack ? (
                <div className={lastBacktrack.taken ? 'text-emerald-300' : 'text-amber-300'}>
                  Reconstrução, item {lastBacktrack.itemIndex} com w = {lastBacktrack.capacity}: dp[{lastBacktrack.itemIndex}][{lastBacktrack.capacity}] ={' '}
                  {dpTable[lastBacktrack.itemIndex][lastBacktrack.capacity]}{' '}
                  {lastBacktrack.taken ? '≠' : '='} dp[{lastBacktrack.itemIndex - 1}][{lastBacktrack.capacity}] ={' '}
                  {dpTable[lastBacktrack.itemIndex - 1][lastBacktrack.capacity]} →{' '}
                  {lastBacktrack.taken
                    ? `LEVOU "${itemsInput[lastBacktrack.itemIndex - 1]?.name}", w ← ${lastBacktrack.capacity} − ${itemsInput[lastBacktrack.itemIndex - 1]?.weight}`
                    : `pulou "${itemsInput[lastBacktrack.itemIndex - 1]?.name}"`}
                </div>
              ) : (
                <div className="text-zinc-500">
                  Linha 0 = caso base (sem itens, valor 0). Aperte ▶ ou → para preencher a tabela.
                </div>
              )}
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full border-collapse text-[11px]" onMouseLeave={() => setHover(null)}>
              <thead>
                <tr className="bg-white/[0.04] text-zinc-400">
                  <th className="sticky left-0 z-10 bg-[#0d0f0e] border border-white/8 px-2.5 py-1.5 text-left min-w-[180px]">
                    Item i (w_i, v_i)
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
                  const isChosen = allDone && item ? selectedIds.has(item.id) : false;
                  return (
                    <tr key={i} className={isChosen ? 'bg-emerald-500/[0.06]' : ''}>
                      <td
                        className={`sticky left-0 z-10 border border-white/8 bg-[#0b0d0c] px-2.5 py-1 ${
                          current?.i === i ? 'outline outline-1 outline-amber-400' : ''
                        }`}
                      >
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
                        const filled = isFilled(i, w);
                        const pathKey = `${i}:${w}`;
                        const inPath = pathMap.has(pathKey);
                        const taken = pathMap.get(pathKey);
                        const isOptimalCorner = fillDone && i === dpTable.length - 1 && w === capacity;
                        const isCurrent = current?.i === i && current?.w === w;
                        const isSkipSrc = explanation && explanation.i - 1 === i && explanation.w === w;
                        const isTakeSrc =
                          explanation?.takeFrom && explanation.takeFrom.i === i && explanation.takeFrom.w === w;

                        let cellClass = 'border border-white/6 px-1.5 py-1 text-center tabular-nums cursor-default ';
                        if (inPath && taken) {
                          cellClass += 'bg-emerald-400 text-black font-bold';
                        } else if (inPath && !taken) {
                          cellClass += 'bg-amber-400/20 text-amber-200';
                        } else if (isCurrent) {
                          cellClass += 'bg-amber-500/30 text-amber-100 font-bold';
                        } else if (isOptimalCorner) {
                          cellClass += 'bg-emerald-500/80 text-black font-bold';
                        } else {
                          cellClass += filled ? 'text-zinc-400' : 'text-zinc-800';
                        }
                        if (isTakeSrc) cellClass += ' ring-2 ring-inset ring-fuchsia-400 text-fuchsia-200';
                        else if (isSkipSrc) cellClass += ' ring-2 ring-inset ring-sky-400 text-sky-200';

                        return (
                          <td
                            key={w}
                            className={cellClass}
                            onMouseEnter={() => (filled && i > 0 ? setHover({ i, w }) : setHover(null))}
                          >
                            {filled ? val : '·'}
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
              <div className="font-bold text-emerald-300 mb-2">
                ITENS ESCOLHIDOS ({allDone ? selectedItems.length : '…'})
              </div>
              {allDone && (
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
              )}
            </div>
            <div className="clean-subpanel p-3.5">
              <div className="font-bold text-zinc-400 mb-2">
                DESCARTADOS ({allDone ? result.rejectedItems.length : '…'})
              </div>
              {allDone && (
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
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const ControlButton: React.FC<{
  label: string;
  onClick: () => void;
  primary?: boolean;
  children: React.ReactNode;
}> = ({ label, onClick, primary, children }) => (
  <button
    onClick={onClick}
    title={label}
    aria-label={label}
    className={`rounded-md border px-2 py-1 cursor-pointer ${
      primary
        ? 'border-emerald-300 bg-emerald-400 text-black hover:bg-emerald-300'
        : 'border-white/12 bg-white/5 text-zinc-300 hover:bg-white/10'
    }`}
  >
    {children}
  </button>
);
