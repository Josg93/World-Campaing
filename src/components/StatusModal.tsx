import { TOTAL_TERRITORIES } from '../game/data';
import { getOwnedTerritories } from '../game/engine';
import type { GameState } from '../game/types';

interface StatusModalProps {
  state: GameState;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function StatusModal({ state, onResume, onRestart, onTitle }: StatusModalProps) {
  const player = state.factions[state.playerFaction];
  const ownedCount = getOwnedTerritories(state, state.playerFaction).length;

  const isPause = state.phase === 'paused';
  const isVictory = state.phase === 'victory';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isPause ? 'Juego en pausa' : isVictory ? 'Victoria mundial' : 'Derrota'}
    >
      <div className="w-full max-w-md rounded-xl border border-[#354e6b] bg-[#13202f] p-6 text-slate-100 shadow-2xl">
        <h2 className="font-display text-4xl font-bold tracking-wide text-white">
          {isPause ? 'Pausa' : isVictory ? 'Victoria mundial' : 'Campaña perdida'}
        </h2>
        <p className="mt-1 text-sm text-slate-300">
          {isPause
            ? 'Tu progreso está guardado automáticamente en este navegador.'
            : isVictory
              ? `Has conquistado las ${TOTAL_TERRITORIES} regiones del mundo en ${state.turn} turnos.`
              : 'Has perdido el control de todos tus territorios.'}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2.5 border-y border-[#24364a] py-4 text-center">
          <div>
            <div className="font-mono-num text-3xl font-bold text-white">{state.turn}</div>
            <div className="text-[11px] font-semibold text-slate-400">Turnos</div>
          </div>
          <div>
            <div className="font-mono-num text-3xl font-bold text-sky-400">
              {ownedCount}/{TOTAL_TERRITORIES}
            </div>
            <div className="text-[11px] font-semibold text-slate-400">Regiones</div>
          </div>
          <div>
            <div className="font-mono-num text-3xl font-bold text-amber-400">
              {player.battlesWon}
            </div>
            <div className="text-[11px] font-semibold text-slate-400">Victorias</div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {isPause ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full rounded-lg bg-[#2563eb] py-2.5 text-sm font-bold text-white hover:bg-[#1d4ed8]"
            >
              Reanudar campaña
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full rounded-lg bg-[#2563eb] py-2.5 text-sm font-bold text-white hover:bg-[#1d4ed8]"
            >
              Nueva campaña
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            {isPause && (
              <button
                type="button"
                onClick={onRestart}
                className="rounded-lg border border-[#354e6b] bg-[#182738] py-2 text-xs font-semibold text-slate-200 hover:border-slate-400 hover:text-white"
              >
                Reiniciar
              </button>
            )}
            <button
              type="button"
              onClick={onTitle}
              className={`rounded-lg border border-[#354e6b] bg-[#182738] py-2 text-xs font-semibold text-slate-200 hover:border-slate-400 hover:text-white ${
                isPause ? '' : 'col-span-2'
              }`}
            >
              Menú principal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
