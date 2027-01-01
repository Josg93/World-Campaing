import { AlertTriangle, Sparkles, X } from 'lucide-react';
import type { CardDrawResult } from '../game/types';

interface CardDrawModalProps {
  result: CardDrawResult;
  onClose: () => void;
  onEndTurn: () => void;
}

export function CardDrawModal({ result, onClose, onEndTurn }: CardDrawModalProps) {
  const { card, appliedText } = result;
  const isBonus = card.kind === 'bonus';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-label={`Carta revelada: ${card.title}`}
      data-testid="card-reveal-modal"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-xl border border-[#354e6b] bg-[#13202f] text-slate-100 shadow-2xl">
        <div
          className={`flex items-center justify-between border-b px-4 py-3 ${
            isBonus
              ? 'border-emerald-500/35 bg-[#0f241c] text-emerald-300'
              : 'border-rose-500/35 bg-[#2a1419] text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
            {isBonus ? <Sparkles size={15} strokeWidth={2.2} /> : <AlertTriangle size={15} strokeWidth={2.2} />}
            <span>{isBonus ? 'Carta de poder' : 'Carta de castigo'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carta"
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X size={16} strokeWidth={2.2} />
          </button>
        </div>

        <div className="px-5 py-5 text-center">
          <h3 className="font-display text-3xl font-bold text-white leading-tight">
            {card.title}
          </h3>
          <p className="mt-2 text-sm text-slate-300">{card.description}</p>

          <div
            className={`mt-4 inline-block rounded-lg border px-4 py-2 font-mono-num text-base font-bold ${
              isBonus
                ? 'border-emerald-500/50 bg-[#0d1f18] text-emerald-300'
                : 'border-rose-500/50 bg-[#231215] text-rose-300'
            }`}
            data-testid="card-applied-effect"
          >
            {appliedText}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#24364a] bg-[#0f1a26] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#354e6b] bg-[#182738] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-400 hover:text-white"
          >
            Seguir jugando
          </button>
          <button
            type="button"
            data-testid="card-end-turn-button"
            onClick={onEndTurn}
            className="rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8]"
          >
            Fin turno
          </button>
        </div>
      </div>
    </div>
  );
}
