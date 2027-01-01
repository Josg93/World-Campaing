import {
  ChevronRight,
  Crosshair,
  Layers,
  ShoppingCart,
  Swords,
  X,
} from 'lucide-react';
import { PIECE_SPECS, TERRITORY_MAP, WORLD_WAR_THRESHOLD } from '../game/data';
import {
  canAffordCost,
  canBuyPiece,
  formatAmount,
  getFactionShortName,
  getTerritoryPieceIncome,
  isWorldWarUnlocked,
} from '../game/engine';
import type { GameState, PieceType } from '../game/types';
import { FactoryIcon, FlagIcon, OilPumpIcon, TruckIcon } from './Icons';

interface CommandDockProps {
  state: GameState;
  selectedId: string | null;
  activeMode: 'attack' | 'buy';
  placementTool: PieceType | null;
  aiBusy: boolean;
  onSetMode: (mode: 'attack' | 'buy') => void;
  onSelectTool: (tool: PieceType | null) => void;
  onBuyQuick: (piece: PieceType, quantity?: number) => void;
  onDrawCard: () => void;
  onOpenLastCard: () => void;
  onEndTurn: () => void;
}

export function CommandDock({
  state,
  selectedId,
  activeMode,
  placementTool,
  aiBusy,
  onSetMode,
  onSelectTool,
  onBuyQuick,
  onDrawCard,
  onOpenLastCard,
  onEndTurn,
}: CommandDockProps) {
  const player = state.playerFaction;
  const resources = state.factions[player].resources;
  const selected = selectedId ? state.territories[selectedId] : null;
  const selectedDef = selectedId ? TERRITORY_MAP[selectedId] : null;
  const isOwned = selected?.owner === player;
  const conquered = state.factions[player].territoriesConquered;
  const worldWar = isWorldWarUnlocked(state, player);
  const tileIncome = selected ? getTerritoryPieceIncome(selected) : null;

  const renderPieceIcon = (piece: PieceType, size = 16) => {
    if (piece === 'truck') return <TruckIcon size={size} color="#e2e8f0" />;
    if (piece === 'oilPump') return <OilPumpIcon size={size} color="#38bdf8" />;
    if (piece === 'factory') return <FactoryIcon size={size} color="#fbbf24" />;
    return <FlagIcon size={size} faction={player} />;
  };

  const formatCost = (piece: PieceType) => {
    const c = PIECE_SPECS[piece].cost;
    const parts: string[] = [];
    if (c.money > 0) parts.push(`${formatAmount(c.money)}$`);
    if (c.minerals > 0) parts.push(`${formatAmount(c.minerals)}M`);
    if (c.oil > 0) parts.push(`${formatAmount(c.oil)}P`);
    return parts.join(' · ');
  };

  return (
    <div className="relative z-20 shrink-0">
      {/* Compact Dark Buy Tray */}
      {activeMode === 'buy' && (
        <div
          className="border-t border-[#24364a] bg-[#111c29] px-3 py-2 sm:px-5"
          data-testid="buy-tray"
        >
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:justify-center sm:pb-0">
            {(['truck', 'oilPump', 'factory', 'army'] as PieceType[]).map((piece) => {
              const spec = PIECE_SPECS[piece];
              const affordable = !aiBusy && canAffordCost(resources, spec.cost, 1);
              const quickCheck =
                selected && isOwned && !aiBusy
                  ? canBuyPiece(state, player, selected.id, piece, 1)
                  : { ok: false };
              const isToolActive = placementTool === piece;
              const currentCount = selected
                ? piece === 'truck'
                  ? selected.trucks
                  : piece === 'oilPump'
                    ? selected.oilPumps
                    : piece === 'factory'
                      ? selected.factories
                      : selected.armies
                : 0;

              return (
                <div
                  key={piece}
                  className={`flex shrink-0 items-center rounded-lg border transition-colors ${
                    isToolActive
                      ? 'border-sky-400 bg-[#1a334d]'
                      : affordable
                        ? 'border-[#2c435c] bg-[#162434] hover:border-[#3e5e80]'
                        : 'border-[#1f3042] bg-[#101a26] opacity-50'
                  }`}
                >
                  <button
                    type="button"
                    disabled={!affordable}
                    onClick={() => onSelectTool(isToolActive ? null : piece)}
                    title={`Colocar ${spec.name} en una casilla (${spec.description})`}
                    aria-pressed={isToolActive}
                    data-testid={`tool-${piece}`}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-left"
                  >
                    {renderPieceIcon(piece, 17)}
                    <div className="leading-tight">
                      <div className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-slate-100">
                        <span>
                          {piece === 'oilPump'
                            ? 'Bomba'
                            : piece === 'truck'
                              ? 'Camión'
                              : spec.name}
                        </span>
                        {selected && (
                          <span className="font-mono-num text-xs font-bold text-sky-300">
                            ×{currentCount}
                          </span>
                        )}
                        {isToolActive && <Crosshair size={11} className="text-sky-300" />}
                      </div>
                      <div className="font-mono-num text-[11px] font-bold text-amber-300/90 whitespace-nowrap">
                        {formatCost(piece)}
                      </div>
                    </div>
                  </button>
                  {selected && isOwned && (
                    <button
                      type="button"
                      disabled={!quickCheck.ok}
                      onClick={() => onBuyQuick(piece, 1)}
                      data-testid={`buy-${piece}`}
                      aria-label={`Comprar ${spec.name} en ${selectedDef?.shortName}`}
                      title={`Añadir +1 ${spec.name} en ${selectedDef?.name}`}
                      className={`self-stretch rounded-r-lg border-l border-[#294058] px-2.5 font-mono-num text-sm font-bold transition-colors ${
                        quickCheck.ok
                          ? 'text-sky-300 hover:bg-[#223b57] hover:text-white'
                          : 'cursor-not-allowed text-slate-600'
                      }`}
                    >
                      +1
                    </button>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => {
                onSelectTool(null);
                onSetMode('attack');
              }}
              aria-label="Cerrar panel de compra"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#2d435c] bg-[#162434] text-slate-300 hover:bg-[#21354c] hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Single Compact Dark Bottom Action Bar */}
      <section
        className="flex h-auto items-center justify-center gap-2 border-t border-[#24364a] bg-[#0d1621] px-2.5 py-2 text-slate-100 sm:h-13 sm:justify-between sm:px-5 sm:py-0"
        aria-label="Acciones del turno"
      >
        {/* Selected Region Summary */}
        <div className="hidden min-w-0 overflow-hidden sm:flex sm:max-w-[340px]">
          {selected && selectedDef ? (
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="truncate text-xs font-bold text-white sm:text-sm"
                data-testid="selected-region-name"
              >
                {selectedDef.shortName}
              </span>
              {getFactionShortName(selected.owner) !== selectedDef.shortName && (
                <span className="text-[11px] font-medium text-slate-400 shrink-0">
                  {getFactionShortName(selected.owner)}
                </span>
              )}
              {tileIncome && (
                <span className="hidden md:inline font-mono-num text-xs font-bold whitespace-nowrap">
                  <span className="text-amber-300">+{formatAmount(tileIncome.money)}$</span>{' '}
                  <span className="text-slate-200">+{formatAmount(tileIncome.minerals)}M</span>{' '}
                  <span className="text-sky-300">+{formatAmount(tileIncome.oil)}P</span>
                </span>
              )}
            </div>
          ) : (
            <span className="text-xs text-slate-400 truncate">
              {worldWar
                ? 'Guerra mundial activa'
                : `Neutrales: ${conquered}/${WORLD_WAR_THRESHOLD} para guerra mundial`}
            </span>
          )}
        </div>

        {/* Small Compact Free-Order Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => {
              onSelectTool(null);
              onSetMode('attack');
            }}
            data-testid="mode-attack-button"
            aria-pressed={activeMode === 'attack'}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeMode === 'attack'
                ? 'border-rose-400/70 bg-rose-950/75 text-rose-200'
                : 'border-[#2a3f57] bg-[#13202f] text-slate-300 hover:bg-[#1f3247] hover:text-white'
            }`}
          >
            <Swords size={13} />
            <span>Atacar</span>
          </button>

          <button
            type="button"
            disabled={aiBusy}
            onClick={() => {
              if (activeMode === 'buy') {
                onSelectTool(null);
                onSetMode('attack');
              } else {
                onSetMode('buy');
              }
            }}
            data-testid="mode-buy-button"
            aria-pressed={activeMode === 'buy'}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeMode === 'buy'
                ? 'border-sky-400/70 bg-sky-950/75 text-sky-200'
                : 'border-[#2a3f57] bg-[#13202f] text-slate-300 hover:bg-[#1f3247] hover:text-white'
            }`}
          >
            <ShoppingCart size={13} />
            <span>Comprar</span>
          </button>

          <button
            type="button"
            disabled={aiBusy}
            onClick={state.cardDrawnThisTurn ? onOpenLastCard : onDrawCard}
            data-testid="draw-card-button"
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              state.cardDrawnThisTurn
                ? 'border-[#24364a] bg-[#0f1a26] text-slate-400 hover:text-slate-200'
                : 'border-amber-400/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
            }`}
          >
            <Layers size={13} />
            <span>{state.cardDrawnThisTurn ? 'Ver carta' : 'Carta'}</span>
          </button>

          <button
            type="button"
            disabled={aiBusy}
            onClick={onEndTurn}
            data-testid="end-turn-button"
            className={`inline-flex h-8 items-center gap-1 rounded-md px-3 text-xs font-bold whitespace-nowrap transition-colors ${
              aiBusy
                ? 'cursor-wait bg-[#1e3044] text-slate-400'
                : 'bg-[#2563eb] text-white hover:bg-[#3b82f6]'
            }`}
          >
            <span>{aiBusy ? 'IA…' : 'Fin turno'}</span>
            {!aiBusy && <ChevronRight size={14} />}
          </button>
        </div>
      </section>
    </div>
  );
}
