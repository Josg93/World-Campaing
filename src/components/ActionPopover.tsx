import { useEffect, useState } from 'react';
import { ArrowRight, Swords, X } from 'lucide-react';
import { TERRITORY_MAP } from '../game/data';
import { estimateWinChance, getFactionShortName } from '../game/engine';
import type { PlayableFactionId, TerritoryState } from '../game/types';

interface ActionPopoverProps {
  from: TerritoryState;
  to: TerritoryState;
  playerFaction: PlayableFactionId;
  onConfirm: (count: number) => void;
  onCancel: () => void;
}

export function ActionPopover({
  from,
  to,
  playerFaction,
  onConfirm,
  onCancel,
}: ActionPopoverProps) {
  const maxSend = Math.max(1, from.armies - 1);
  const [count, setCount] = useState(maxSend);

  useEffect(() => {
    setCount(Math.max(1, from.armies - 1));
  }, [from.id, to.id, from.armies]);

  const fromDef = TERRITORY_MAP[from.id];
  const toDef = TERRITORY_MAP[to.id];
  const isFriendly = to.owner === playerFaction;
  const winChance = isFriendly ? 100 : estimateWinChance(count, to.armies);

  return (
    <div
      className="fixed bottom-16 left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-xl border border-[#354e6b] bg-[#13202f] p-4 text-slate-100 shadow-2xl"
      role="dialog"
      aria-label={isFriendly ? 'Mover ejércitos' : 'Confirmar ataque'}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            {isFriendly ? (
              <ArrowRight size={16} className="text-sky-400" />
            ) : (
              <Swords size={16} className="text-rose-400" />
            )}
            <span>{isFriendly ? 'Reforzar región' : 'Orden de ataque'}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
            <span>{fromDef.shortName}</span>
            <ArrowRight size={12} />
            <span className="font-semibold text-slate-100">{toDef.name}</span>
            <span className="text-slate-600">·</span>
            <span>{getFactionShortName(to.owner)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancelar orden"
          className="rounded p-1 text-slate-400 hover:bg-[#1f3247] hover:text-white"
        >
          <X size={16} />
        </button>
      </div>

      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-slate-400">Ejércitos a enviar</span>
          <span className="font-mono-num text-base font-bold text-white">
            {count} <span className="text-xs font-medium text-slate-400">/ {maxSend}</span>
          </span>
        </div>
        <input
          type="range"
          min={1}
          max={maxSend}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          aria-label="Cantidad de ejércitos a enviar"
          className="tactical-range w-full"
        />
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
          <span>
            Defensores:{' '}
            <strong className="font-mono-num text-sm font-bold text-white">{to.armies}</strong>
          </span>
          {!isFriendly && (
            <span>
              Probabilidad:{' '}
              <strong
                className={`font-mono-num text-sm font-bold ${
                  winChance >= 65
                    ? 'text-emerald-400'
                    : winChance >= 40
                      ? 'text-amber-300'
                      : 'text-rose-400'
                }`}
              >
                {winChance}%
              </strong>
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCount(Math.max(1, Math.floor(maxSend / 2)))}
            className="rounded border border-[#2d445e] bg-[#1a2b3e] px-2.5 py-1.5 font-mono-num text-xs font-bold text-slate-200 hover:bg-[#243b54]"
          >
            50%
          </button>
          <button
            type="button"
            onClick={() => setCount(maxSend)}
            className="rounded border border-[#2d445e] bg-[#1a2b3e] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-[#243b54]"
          >
            Máx
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#2d445e] bg-[#1a2b3e] px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-[#243b54] hover:text-white"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-testid="confirm-order-button"
            onClick={() => onConfirm(count)}
            className={`rounded-lg px-4 py-1.5 font-mono-num text-xs font-bold text-white transition-colors ${
              isFriendly
                ? 'bg-[#2563eb] hover:bg-[#3b82f6]'
                : 'bg-[#b91c1c] hover:bg-[#dc2626]'
            }`}
          >
            {isFriendly ? `Mover ${count}` : `Atacar (${count})`}
          </button>
        </div>
      </div>
    </div>
  );
}
