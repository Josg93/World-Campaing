import { FACTIONS, PLAYABLE_FACTION_IDS, TERRITORY_DEFINITIONS, TOTAL_TERRITORIES } from '../game/data';
import type { Difficulty, PlayableFactionId } from '../game/types';
import { CompassEmblem, FactoryIcon, FlagIcon, OilPumpIcon, TruckIcon } from './Icons';

interface TitleScreenProps {
  selectedFaction: PlayableFactionId;
  difficulty: Difficulty;
  hasSavedGame: boolean;
  savedTurn?: number;
  savedFactionName?: string;
  onSelectFaction: (id: PlayableFactionId) => void;
  onHoverFaction: (id: PlayableFactionId | null) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onStartNew: () => void;
  onResumeSaved: () => void;
}

export function TitleScreen({
  selectedFaction,
  difficulty,
  hasSavedGame,
  savedTurn,
  savedFactionName,
  onSelectFaction,
  onHoverFaction,
  onSelectDifficulty,
  onStartNew,
  onResumeSaved,
}: TitleScreenProps) {
  const currentFaction = FACTIONS[selectedFaction];
  const initialCount = TERRITORY_DEFINITIONS.filter((t) => t.initialOwner === selectedFaction).length;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-[#070e17]/70"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[#2c435c] bg-[#0f1924] shadow-2xl overflow-hidden text-slate-100">
        {/* Header Lockup */}
        <div className="flex flex-col items-start justify-between gap-4 border-b border-[#24364a] bg-[#0b131d] px-6 py-5 sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-4">
            <CompassEmblem size={46} />
            <div>
              <h1 className="font-display text-4xl font-bold tracking-wide text-white leading-none sm:text-5xl">
                Campaña 2027
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Mapa estratégico por turnos ·{' '}
                <span className="font-mono-num font-bold text-slate-200">{TOTAL_TERRITORIES}</span>{' '}
                regiones ·{' '}
                <span className="font-mono-num font-bold text-sky-300">{PLAYABLE_FACTION_IDS.length}</span>{' '}
                potencias
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-medium text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <TruckIcon size={15} color="#e2e8f0" />
              Minerales
            </span>
            <span className="inline-flex items-center gap-1.5">
              <OilPumpIcon size={15} color="#38bdf8" />
              Petróleo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FactoryIcon size={15} color="#fbbf24" />
              Dinero
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FlagIcon size={17} faction={selectedFaction} />
              Ejércitos
            </span>
          </div>
        </div>

        {/* Faction Selection Grid */}
        <div className="px-6 py-5 sm:px-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-200">
              Elige tu potencia
            </h2>

            <div className="flex items-center gap-1 rounded-lg border border-[#24364a] bg-[#0a121c] p-1">
              <button
                type="button"
                onClick={() => onSelectDifficulty('standard')}
                className={`rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                  difficulty === 'standard'
                    ? 'bg-[#2563eb] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Estándar
              </button>
              <button
                type="button"
                onClick={() => onSelectDifficulty('challenging')}
                className={`rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                  difficulty === 'challenging'
                    ? 'bg-[#2563eb] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Desafiante
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {PLAYABLE_FACTION_IDS.map((id) => {
              const f = FACTIONS[id];
              const isSelected = selectedFaction === id;
              const startRegions = TERRITORY_DEFINITIONS.filter((t) => t.initialOwner === id).length;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectFaction(id)}
                  onMouseEnter={() => onHoverFaction(id)}
                  onMouseLeave={() => onHoverFaction(null)}
                  aria-pressed={isSelected}
                  className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    isSelected
                      ? 'border-sky-400 bg-[#182e46] text-white'
                      : 'border-[#24364a] bg-[#13202f] text-slate-200 hover:border-[#3c5c7e] hover:bg-[#192b3f]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-bold text-sm truncate">
                      <FlagIcon size={18} faction={id} />
                      <span className="truncate">{f.shortName}</span>
                    </span>
                    <span className="font-mono-num text-xs font-bold text-sky-300 shrink-0">
                      {startRegions}r
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-400 line-clamp-2">
                    {f.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Summary & Actions */}
          <div className="mt-5 flex flex-col items-stretch justify-between gap-4 border-t border-[#24364a] pt-4 sm:flex-row sm:items-center">
            <div className="text-xs text-slate-300">
              <div className="font-bold text-white">
                {currentFaction.name} ·{' '}
                <span className="font-mono-num text-sky-300">{initialCount}</span>{' '}
                {initialCount === 1 ? 'región inicial' : 'regiones iniciales'}
              </div>
              <div className="mt-0.5 font-mono-num font-semibold text-slate-300">
                Inicio:{' '}
                <span className="text-amber-300">2.000$</span> ·{' '}
                <span className="text-white">2.000 Min</span> ·{' '}
                <span className="text-sky-300">2.000 Pet</span>
                <span className="text-slate-500"> (producción automática)</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
              {hasSavedGame && (
                <button
                  type="button"
                  onClick={onResumeSaved}
                  className="rounded-lg border border-[#354e6b] bg-[#1a2b3e] px-5 py-2.5 text-sm font-semibold text-slate-100 whitespace-nowrap transition-colors hover:bg-[#243b54]"
                >
                  Continuar {savedFactionName ? `(${savedFactionName} · T${savedTurn})` : 'partida'}
                </button>
              )}
              <button
                type="button"
                data-start="true"
                onClick={onStartNew}
                className="rounded-lg bg-[#2563eb] px-6 py-2.5 text-sm font-bold text-white whitespace-nowrap shadow-sm transition-colors hover:bg-[#3b82f6] focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                Iniciar campaña
              </button>
            </div>
          </div>

          <div className="mt-3 text-center text-[11.5px] text-slate-400">
            Turnos libres: ataca, compra o toma carta en cualquier orden · P pausa · R reiniciar
          </div>
        </div>
      </div>
    </div>
  );
}
