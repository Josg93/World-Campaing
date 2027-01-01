import { Pause, RotateCcw } from 'lucide-react';
import { FACTIONS, TOTAL_TERRITORIES, WORLD_WAR_THRESHOLD } from '../game/data';
import { formatAmount } from '../game/engine';
import type { PlayableFactionId, Resources } from '../game/types';
import { FactoryIcon, FlagIcon, OilPumpIcon, TruckIcon } from './Icons';

interface HudTopBarProps {
  playerFaction: PlayableFactionId;
  activeFaction: PlayableFactionId;
  turn: number;
  resources: Resources;
  income: Resources;
  ownedCount: number;
  conqueredCount: number;
  totalArmies: number;
  aiBusy: boolean;
  onPause: () => void;
  onRestart: () => void;
}

export function HudTopBar({
  playerFaction,
  activeFaction,
  turn,
  resources,
  income,
  ownedCount,
  conqueredCount,
  totalArmies,
  aiBusy,
  onPause,
  onRestart,
}: HudTopBarProps) {
  const faction = FACTIONS[playerFaction];
  const active = FACTIONS[activeFaction];
  const worldWar = conqueredCount >= WORLD_WAR_THRESHOLD;

  return (
    <header
      className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-[#24364a] bg-[#0d1621] px-3 py-2 text-slate-100 sm:h-14 sm:flex-nowrap sm:px-5 sm:py-0"
      aria-label="Panel superior de recursos"
    >
      {/* Faction Flag & Turn */}
      <div className="flex items-center gap-2 shrink-0">
        <FlagIcon size={22} faction={playerFaction} />
        <div className="flex items-baseline gap-2">
          <span className="font-display text-lg font-bold tracking-wide text-white leading-none whitespace-nowrap sm:text-xl">
            {faction.shortName}
          </span>
          <span
            className="font-mono-num rounded border border-[#2d455f] bg-[#13202f] px-1.5 py-0.5 text-sm font-bold text-sky-300 leading-none whitespace-nowrap"
            data-testid="hud-turn"
          >
            T{turn}
          </span>
          <span className="font-mono-num text-xs font-semibold text-slate-300 whitespace-nowrap lg:hidden">
            {ownedCount}/{TOTAL_TERRITORIES}
          </span>
        </div>
        {aiBusy && (
          <span className="hidden md:inline text-xs font-semibold text-amber-300 whitespace-nowrap">
            Turno de {active.shortName}…
          </span>
        )}
      </div>

      {/* Prominent Live Resource Numbers */}
      <div className="order-3 flex w-full items-center justify-between gap-2 border-t border-[#1e3044] pt-1.5 sm:order-none sm:w-auto sm:justify-center sm:gap-5 sm:border-t-0 sm:pt-0">
        <div
          className="flex items-center gap-1.5 shrink-0"
          title="Dólares totales y producción automática por turno"
        >
          <FactoryIcon size={17} color="#fbbf24" />
          <span
            className="font-mono-num text-sm font-bold text-amber-300 tracking-tight sm:text-base"
            data-testid="hud-money"
          >
            {formatAmount(resources.money)}$
          </span>
          <span className="font-mono-num text-[11px] font-semibold text-amber-200/75 sm:text-xs">
            +{formatAmount(income.money)}
          </span>
        </div>

        <div
          className="flex items-center gap-1.5 shrink-0"
          title="Minerales totales y producción automática por turno"
        >
          <TruckIcon size={17} color="#e2e8f0" />
          <span
            className="font-mono-num text-sm font-bold text-white tracking-tight sm:text-base"
            data-testid="hud-minerals"
          >
            {formatAmount(resources.minerals)}
          </span>
          <span className="font-mono-num text-[11px] font-semibold text-slate-400 sm:text-xs">
            +{formatAmount(income.minerals)}
          </span>
        </div>

        <div
          className="flex items-center gap-1.5 shrink-0"
          title="Petróleo total y producción automática por turno"
        >
          <OilPumpIcon size={17} color="#38bdf8" />
          <span
            className="font-mono-num text-sm font-bold text-sky-300 tracking-tight sm:text-base"
            data-testid="hud-oil"
          >
            {formatAmount(resources.oil)}
          </span>
          <span className="font-mono-num text-[11px] font-semibold text-sky-300/75 sm:text-xs">
            +{formatAmount(income.oil)}
          </span>
        </div>

        <div
          className="hidden items-center gap-1.5 shrink-0 md:flex border-l border-[#24364a] pl-4"
          title="Ejércitos totales desplegados"
        >
          <FlagIcon size={18} faction={playerFaction} />
          <span
            className="font-mono-num text-base font-bold text-white"
            data-testid="hud-armies"
          >
            {totalArmies}
          </span>
        </div>

        <div
          className="hidden items-center gap-1.5 shrink-0 lg:flex text-xs text-slate-400"
          data-testid="hud-conquests"
          title="Conquista 4 territorios neutrales para desbloquear ataques contra otras potencias"
        >
          <span className={worldWar ? 'font-bold text-rose-400' : 'text-slate-400'}>
            {worldWar ? 'Guerra mundial' : 'Conq.'}
          </span>
          {!worldWar && (
            <span className="font-mono-num text-sm font-bold text-amber-300">
              {conqueredCount}/{WORLD_WAR_THRESHOLD}
            </span>
          )}
        </div>

        <div
          className="hidden items-center gap-1.5 shrink-0 xl:flex text-xs text-slate-400"
          data-testid="hud-regions"
        >
          <span>Reg.</span>
          <span className="font-mono-num text-sm font-bold text-white">
            {ownedCount}/{TOTAL_TERRITORIES}
          </span>
        </div>
      </div>

      {/* Utility Buttons */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          aria-label="Reiniciar campaña"
          title="Reiniciar campaña (R)"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#2a3f57] bg-[#13202f] text-slate-300 transition-colors hover:bg-[#1f3247] hover:text-white"
        >
          <RotateCcw size={15} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          aria-label="Pausar juego"
          title="Pausa (P / Esc)"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#2a3f57] bg-[#13202f] text-slate-300 transition-colors hover:bg-[#1f3247] hover:text-white"
        >
          <Pause size={15} />
        </button>
      </div>
    </header>
  );
}
