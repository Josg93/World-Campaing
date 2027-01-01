/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionPopover } from './components/ActionPopover';
import { CardDrawModal } from './components/CardDrawModal';
import { CommandDock } from './components/CommandDock';
import { HudTopBar } from './components/HudTopBar';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { WorldMap } from './components/WorldMap';
import { runAiFactionTurn } from './game/ai';
import { FACTIONS, PIECE_SPECS, PLAYABLE_FACTION_IDS, TERRITORY_MAP } from './game/data';
import {
  areNeighbors,
  attackTerritory,
  buyPiece,
  calculateFactionIncome,
  canAttackTarget,
  clearSavedGame,
  createInitialGame,
  drawMockCard,
  formatAmount,
  getOwnedTerritories,
  getTotalArmies,
  isWorldWarUnlocked,
  loadGameFromStorage,
  moveArmy,
  saveGameToStorage,
  startNextPlayerTurn,
} from './game/engine';
import type {
  Difficulty,
  GameState,
  PieceType,
  PlayableFactionId,
} from './game/types';

function readAutostartParams(): { autostart: boolean; faction: PlayableFactionId } {
  if (typeof window === 'undefined') return { autostart: false, faction: 'usa' };
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const rawFaction = params.get('faction') as PlayableFactionId | null;
  const faction =
    rawFaction && PLAYABLE_FACTION_IDS.includes(rawFaction) ? rawFaction : 'usa';
  return { autostart, faction };
}

function getHeartlandTerritory(game: GameState, faction: PlayableFactionId): string | null {
  const owned = getOwnedTerritories(game, faction);
  if (owned.length === 0) return null;
  if (owned.length === 1) return owned[0].id;
  // Prefer mainland core region closest to average centroid (avoids corner outliers like Alaska)
  const valid = owned
    .map((t) => ({ id: t.id, def: TERRITORY_MAP[t.id], armies: t.armies }))
    .filter((x) => Boolean(x.def));
  const avgX = valid.reduce((s, x) => s + x.def.cx, 0) / valid.length;
  const avgY = valid.reduce((s, x) => s + x.def.cy, 0) / valid.length;
  valid.sort((a, b) => {
    const da = Math.hypot(a.def.cx - avgX, a.def.cy - avgY);
    const db = Math.hypot(b.def.cx - avgX, b.def.cy - avgY);
    return da - db;
  });
  return valid[0]?.id ?? owned[0].id;
}

export default function App() {
  const initialParams = useMemo(() => readAutostartParams(), []);
  const savedOnBoot = useMemo(() => loadGameFromStorage(), []);

  const [menuFaction, setMenuFaction] = useState<PlayableFactionId>(
    savedOnBoot?.playerFaction ?? initialParams.faction,
  );
  const [menuDifficulty, setMenuDifficulty] = useState<Difficulty>(
    savedOnBoot?.difficulty ?? 'standard',
  );
  const [hoveredFaction, setHoveredFaction] = useState<PlayableFactionId | null>(null);

  const [game, setGame] = useState<GameState>(() => {
    if (initialParams.autostart) {
      return createInitialGame(initialParams.faction, 'standard', Date.now() & 0xfffffff);
    }
    const base = createInitialGame(
      savedOnBoot?.playerFaction ?? initialParams.faction,
      savedOnBoot?.difficulty ?? 'standard',
      2027,
    );
    return { ...base, phase: 'title' };
  });

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (!initialParams.autostart) return null;
    return getHeartlandTerritory(game, initialParams.faction);
  });
  const [targetId, setTargetId] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<'attack' | 'buy'>('attack');
  const [placementTool, setPlacementTool] = useState<PieceType | null>(null);
  const [showCardModal, setShowCardModal] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    text: string;
    tone: 'neutral' | 'good' | 'warn';
  } | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<GameState | null>(savedOnBoot);

  const aiTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'neutral' | 'good' | 'warn' = 'neutral') => {
    setToast({ id: Date.now(), text, tone });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    document.body.dataset.state =
      game.phase === 'title'
        ? 'title'
        : game.phase === 'paused'
          ? 'paused'
          : game.phase === 'victory' || game.phase === 'defeat'
            ? 'gameover'
            : 'playing';
  }, [game.phase]);

  useEffect(() => {
    if (game.phase === 'playing') {
      saveGameToStorage(game);
      setSavedSnapshot(game);
    } else if (game.phase === 'victory' || game.phase === 'defeat') {
      clearSavedGame();
      setSavedSnapshot(null);
    }
  }, [game]);

  useEffect(() => {
    return () => {
      clearAiTimer();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, [clearAiTimer]);

  const startNewCampaign = useCallback(
    (faction: PlayableFactionId = menuFaction, diff: Difficulty = menuDifficulty) => {
      clearAiTimer();
      const fresh = createInitialGame(faction, diff, Date.now() & 0xfffffff);
      const heartland = getHeartlandTerritory(fresh, faction);
      setGame(fresh);
      setSelectedId(heartland);
      setTargetId(null);
      setActiveMode('attack');
      setPlacementTool(null);
      setShowCardModal(false);
      setHoveredFaction(null);
      if (fresh.lastIncome) {
        showToast(
          `Producción T1: +${formatAmount(fresh.lastIncome.money)}$ · +${formatAmount(fresh.lastIncome.minerals)}M · +${formatAmount(fresh.lastIncome.oil)}P`,
          'good',
        );
      }
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    },
    [clearAiTimer, menuDifficulty, menuFaction, showToast],
  );

  const resumeSavedCampaign = useCallback(() => {
    if (!savedSnapshot) return;
    clearAiTimer();
    const heartland = getHeartlandTerritory(savedSnapshot, savedSnapshot.playerFaction);
    setGame({ ...savedSnapshot, phase: 'playing', aiTurnInProgress: false });
    setSelectedId(heartland);
    setTargetId(null);
    setActiveMode('attack');
    setPlacementTool(null);
    setShowCardModal(false);
    setHoveredFaction(null);
  }, [clearAiTimer, savedSnapshot]);

  const handleTogglePause = useCallback(() => {
    setGame((prev) => {
      if (prev.phase === 'playing') return { ...prev, phase: 'paused' };
      if (prev.phase === 'paused') return { ...prev, phase: 'playing' };
      return prev;
    });
  }, []);

  const handleReturnTitle = useCallback(() => {
    clearAiTimer();
    setTargetId(null);
    setSelectedId(null);
    setActiveMode('attack');
    setPlacementTool(null);
    setShowCardModal(false);
    setGame((prev) => ({ ...prev, phase: 'title', aiTurnInProgress: false }));
  }, [clearAiTimer]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (game.phase === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startNewCampaign(menuFaction, menuDifficulty);
        }
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        if (game.phase === 'playing' || game.phase === 'paused') {
          startNewCampaign(game.playerFaction, game.difficulty);
        }
      } else if (e.key === 'p' || e.key === 'P') {
        if (game.phase === 'playing' || game.phase === 'paused') handleTogglePause();
      } else if (e.key === 'Escape') {
        if (showCardModal) {
          setShowCardModal(false);
        } else if (placementTool) {
          setPlacementTool(null);
        } else if (targetId) {
          setTargetId(null);
        } else if (activeMode === 'buy') {
          setActiveMode('attack');
        } else if (game.phase === 'playing' || game.phase === 'paused') {
          handleTogglePause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeMode,
    game.difficulty,
    game.phase,
    game.playerFaction,
    handleTogglePause,
    menuDifficulty,
    menuFaction,
    placementTool,
    showCardModal,
    startNewCampaign,
    targetId,
  ]);

  const handleSetMode = useCallback(
    (mode: 'attack' | 'buy') => {
      setActiveMode(mode);
      if (mode === 'buy') {
        setTargetId(null);
        if (!selectedId || game.territories[selectedId]?.owner !== game.playerFaction) {
          const firstOwned = getOwnedTerritories(game, game.playerFaction)[0];
          if (firstOwned) setSelectedId(firstOwned.id);
        }
      } else {
        setPlacementTool(null);
      }
    },
    [game, selectedId],
  );

  const handleSelectTerritory = useCallback(
    (id: string) => {
      if (game.phase !== 'playing' || game.aiTurnInProgress || placementTool) return;
      const clicked = game.territories[id];
      if (!clicked) return;

      if (selectedId === id) {
        setTargetId(null);
        return;
      }

      if (activeMode === 'attack' && selectedId) {
        const origin = game.territories[selectedId];
        if (
          origin &&
          origin.owner === game.playerFaction &&
          origin.armies >= 2 &&
          areNeighbors(selectedId, id)
        ) {
          if (clicked.owner !== game.playerFaction) {
            const check = canAttackTarget(game, game.playerFaction, clicked.owner);
            if (!check.ok) {
              showToast(check.reason ?? 'No puedes atacar esta región aún.', 'warn');
              return;
            }
          }
          setTargetId(id);
          return;
        }
      }

      setTargetId(null);
      setSelectedId(id);
    },
    [activeMode, game, placementTool, selectedId, showToast],
  );

  const handlePlaceAtCell = useCallback(
    (territoryId: string, col: number, row: number) => {
      if (!placementTool || game.phase !== 'playing' || game.aiTurnInProgress) return;
      const res = buyPiece(game, game.playerFaction, territoryId, placementTool, 1, [col, row]);
      if (res.ok) {
        setGame(res.state);
        setSelectedId(territoryId);
        showToast(
          `+1 ${PIECE_SPECS[placementTool].name} en ${TERRITORY_MAP[territoryId].shortName}`,
          'good',
        );
      } else if (res.reason) {
        showToast(res.reason, 'warn');
        if (res.reason === 'Recursos insuficientes') {
          setPlacementTool(null);
        }
      }
    },
    [game, placementTool, showToast],
  );

  const handleBuyQuick = useCallback(
    (piece: PieceType, quantity = 1) => {
      if (game.phase !== 'playing' || game.aiTurnInProgress || !selectedId) return;
      const res = buyPiece(game, game.playerFaction, selectedId, piece, quantity);
      if (res.ok) {
        setGame(res.state);
        showToast(
          `+1 ${PIECE_SPECS[piece].name} en ${TERRITORY_MAP[selectedId].shortName}`,
          'good',
        );
      } else if (res.reason) {
        showToast(res.reason, 'warn');
      }
    },
    [game, selectedId, showToast],
  );

  const handleDrawCard = useCallback(() => {
    const res = drawMockCard(game);
    if (!res.ok || !res.result) {
      if (res.reason) showToast(res.reason, 'warn');
      return;
    }
    setGame(res.state);
    setShowCardModal(true);
  }, [game, showToast]);

  const handleConfirmOrder = useCallback(
    (count: number) => {
      if (!selectedId || !targetId || game.phase !== 'playing' || game.aiTurnInProgress) return;
      const to = game.territories[targetId];
      if (!to) return;

      if (to.owner === game.playerFaction) {
        const res = moveArmy(game, game.playerFaction, selectedId, targetId, count);
        if (res.ok) {
          setGame(res.state);
          setSelectedId(targetId);
          setTargetId(null);
          showToast(`+${count} ejércitos en ${TERRITORY_MAP[targetId].shortName}`, 'neutral');
        } else if (res.reason) {
          showToast(res.reason, 'warn');
        }
      } else {
        const res = attackTerritory(game, game.playerFaction, selectedId, targetId, count);
        if (res.ok && res.report) {
          setGame(res.state);
          if (res.report.conquered) {
            setSelectedId(targetId);
            const wwJustUnlocked =
              !game.worldWarAnnounced && res.state.worldWarAnnounced;
            showToast(
              wwJustUnlocked
                ? `¡${TERRITORY_MAP[targetId].shortName} conquistada! ¡Guerra Mundial desbloqueada!`
                : `¡${TERRITORY_MAP[targetId].shortName} conquistada!`,
              'good',
            );
          } else {
            showToast(
              `Ataque repelido (-${res.report.attackerLosses} vs -${res.report.defenderLosses})`,
              'warn',
            );
          }
          setTargetId(null);
        } else if (res.reason) {
          showToast(res.reason, 'warn');
        }
      }
    },
    [game, selectedId, showToast, targetId],
  );

  const handleEndTurn = useCallback(() => {
    if (game.phase !== 'playing' || game.aiTurnInProgress) return;
    setShowCardModal(false);
    setTargetId(null);
    setPlacementTool(null);

    const aiQueue = PLAYABLE_FACTION_IDS.filter(
      (id) => id !== game.playerFaction && !game.factions[id].eliminated,
    );

    if (aiQueue.length === 0) {
      const next = startNextPlayerTurn(game);
      setGame(next);
      return;
    }

    let working: GameState = { ...game, aiTurnInProgress: true };
    setGame(working);

    let idx = 0;
    const step = () => {
      if (idx >= aiQueue.length || working.phase !== 'playing') {
        const nextTurnState = startNextPlayerTurn(working);
        setGame(nextTurnState);
        if (nextTurnState.lastIncome) {
          showToast(
            `T${nextTurnState.turn} · +${formatAmount(nextTurnState.lastIncome.money)}$ · +${formatAmount(nextTurnState.lastIncome.minerals)}M · +${formatAmount(nextTurnState.lastIncome.oil)}P`,
            'good',
          );
        }
        aiTimerRef.current = null;
        return;
      }

      const aiFaction = aiQueue[idx];
      idx += 1;
      working = runAiFactionTurn(working, aiFaction);
      working.aiTurnInProgress = true;
      setGame(working);

      aiTimerRef.current = window.setTimeout(step, 60);
    };

    aiTimerRef.current = window.setTimeout(step, 50);
  }, [game, showToast]);

  const income = useMemo(() => calculateFactionIncome(game, game.playerFaction), [game]);
  const ownedCount = useMemo(
    () => getOwnedTerritories(game, game.playerFaction).length,
    [game],
  );
  const conqueredCount = game.factions[game.playerFaction].territoriesConquered;
  const worldWarUnlocked = isWorldWarUnlocked(game, game.playerFaction);
  const totalArmies = useMemo(() => getTotalArmies(game, game.playerFaction), [game]);
  const focusRegionId = useMemo(
    () => selectedId ?? getOwnedTerritories(game, game.playerFaction)[0]?.id ?? null,
    [game, selectedId],
  );

  const actionFrom = selectedId ? game.territories[selectedId] : null;
  const actionTo = targetId ? game.territories[targetId] : null;
  const showPopover =
    game.phase === 'playing' &&
    activeMode === 'attack' &&
    !game.aiTurnInProgress &&
    !placementTool &&
    actionFrom &&
    actionTo &&
    actionFrom.owner === game.playerFaction;

  return (
    <main className="relative flex h-dvh w-screen flex-col overflow-hidden bg-[#0d1621]">
      {game.phase !== 'title' && (
        <HudTopBar
          playerFaction={game.playerFaction}
          activeFaction={game.activeFaction}
          turn={game.turn}
          resources={game.factions[game.playerFaction].resources}
          income={income}
          ownedCount={ownedCount}
          conqueredCount={conqueredCount}
          totalArmies={totalArmies}
          aiBusy={game.aiTurnInProgress}
          onPause={handleTogglePause}
          onRestart={() => startNewCampaign(game.playerFaction, game.difficulty)}
        />
      )}

      <div className="relative min-h-0 flex-1 w-full">
        <WorldMap
          territories={game.territories}
          playerFaction={game.phase === 'title' ? menuFaction : game.playerFaction}
          selectedId={game.phase === 'playing' ? selectedId : null}
          targetId={game.phase === 'playing' ? targetId : null}
          hoveredFactionId={game.phase === 'title' ? hoveredFaction : null}
          placementTool={game.phase === 'playing' && activeMode === 'buy' ? placementTool : null}
          lastBattle={game.phase === 'playing' ? game.lastBattle : null}
          interactive={game.phase === 'playing' && !game.aiTurnInProgress}
          isTitle={game.phase === 'title'}
          focusRegionId={focusRegionId}
          worldWarUnlocked={worldWarUnlocked}
          onSelectTerritory={handleSelectTerritory}
          onPlaceAtCell={handlePlaceAtCell}
        />

        {toast && game.phase === 'playing' && (
          <div
            key={toast.id}
            className={`animate-pop-fade pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-lg border px-3.5 py-1.5 font-mono-num text-xs font-bold shadow-lg whitespace-nowrap ${
              toast.tone === 'good'
                ? 'border-emerald-500/60 bg-[#0d1f18] text-emerald-300'
                : toast.tone === 'warn'
                  ? 'border-rose-500/60 bg-[#231215] text-rose-300'
                  : 'border-[#354e6b] bg-[#0d1621] text-slate-100'
            }`}
            role="status"
          >
            {toast.text}
          </div>
        )}
      </div>

      {game.phase !== 'title' && (
        <CommandDock
          state={game}
          selectedId={selectedId}
          activeMode={activeMode}
          placementTool={placementTool}
          aiBusy={game.aiTurnInProgress}
          onSetMode={handleSetMode}
          onSelectTool={(tool) => {
            setTargetId(null);
            setPlacementTool(tool);
          }}
          onBuyQuick={handleBuyQuick}
          onDrawCard={handleDrawCard}
          onOpenLastCard={() => {
            if (game.lastCard) setShowCardModal(true);
          }}
          onEndTurn={handleEndTurn}
        />
      )}

      {showPopover && actionFrom && actionTo && (
        <ActionPopover
          from={actionFrom}
          to={actionTo}
          playerFaction={game.playerFaction}
          onConfirm={handleConfirmOrder}
          onCancel={() => setTargetId(null)}
        />
      )}

      {showCardModal && game.lastCard && (
        <CardDrawModal
          result={game.lastCard}
          onClose={() => setShowCardModal(false)}
          onEndTurn={handleEndTurn}
        />
      )}

      {game.phase === 'title' && (
        <TitleScreen
          selectedFaction={menuFaction}
          difficulty={menuDifficulty}
          hasSavedGame={Boolean(savedSnapshot)}
          savedTurn={savedSnapshot?.turn}
          savedFactionName={
            savedSnapshot ? FACTIONS[savedSnapshot.playerFaction].shortName : undefined
          }
          onSelectFaction={setMenuFaction}
          onHoverFaction={setHoveredFaction}
          onSelectDifficulty={setMenuDifficulty}
          onStartNew={() => startNewCampaign(menuFaction, menuDifficulty)}
          onResumeSaved={resumeSavedCampaign}
        />
      )}

      {(game.phase === 'paused' || game.phase === 'victory' || game.phase === 'defeat') && (
        <StatusModal
          state={game}
          onResume={handleTogglePause}
          onRestart={() => startNewCampaign(game.playerFaction, game.difficulty)}
          onTitle={handleReturnTitle}
        />
      )}
    </main>
  );
}
