import {
  CELL_H,
  CELL_W,
  FACTIONS,
  MOCK_CARDS,
  NEUTRAL_STYLE,
  PIECE_SPECS,
  PLAYABLE_FACTION_IDS,
  TERRITORY_DEFINITIONS,
  TERRITORY_MAP,
  TOTAL_TERRITORIES,
  WORLD_WAR_THRESHOLD,
} from './data';
import type {
  BattleReport,
  CardDrawResult,
  Difficulty,
  FactionId,
  FactionState,
  GameState,
  GridPiece,
  LogEntry,
  PieceCounts,
  PieceType,
  PlayableFactionId,
  Resources,
  TerritoryState,
} from './types';

export const SAVE_STORAGE_KEY = 'campana_2027_save_v5';
const GAME_VERSION = 5;

export function formatAmount(value: number): string {
  const n = Math.round(value);
  const sign = n < 0 ? '-' : '';
  const digits = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${digits}`;
}

export function nextRand(seed: number): [number, number] {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, (seed + 1) | 0];
}

export function getFactionDisplayName(factionId: FactionId): string {
  return factionId === 'neutral' ? NEUTRAL_STYLE.name : FACTIONS[factionId].name;
}

export function getFactionShortName(factionId: FactionId): string {
  return factionId === 'neutral' ? NEUTRAL_STYLE.shortName : FACTIONS[factionId].shortName;
}

export function getFactionColor(factionId: FactionId) {
  return factionId === 'neutral' ? NEUTRAL_STYLE : FACTIONS[factionId];
}

export function isWorldWarUnlocked(state: GameState, faction: PlayableFactionId): boolean {
  return state.factions[faction].territoriesConquered >= WORLD_WAR_THRESHOLD;
}

export function canAttackTarget(
  state: GameState,
  faction: PlayableFactionId,
  targetOwner: FactionId,
): { ok: boolean; reason?: string } {
  if (targetOwner === faction) {
    return { ok: false, reason: 'Usa mover para aliados' };
  }
  if (targetOwner !== 'neutral' && !isWorldWarUnlocked(state, faction)) {
    const done = state.factions[faction].territoriesConquered;
    return {
      ok: false,
      reason: `Conquista ${WORLD_WAR_THRESHOLD} territorios neutrales para iniciar la guerra mundial (${done}/${WORLD_WAR_THRESHOLD}).`,
    };
  }
  return { ok: true };
}

/**
 * Distributes starting pieces onto real interior grid cells of a region so every
 * truck, oil pump, factory, and army flag sits cleanly on the fine campaign grid.
 */
function buildInitialGridPieces(regionId: string, pieces: PieceCounts): GridPiece[] {
  const def = TERRITORY_MAP[regionId];
  const cells = def?.cells ?? [[0, 0]];
  const sorted = [...cells].sort((a, b) => {
    const da = Math.hypot(
      a[0] * CELL_W + CELL_W / 2 - (def?.cx ?? 0),
      a[1] * CELL_H + CELL_H / 2 - (def?.cy ?? 0),
    );
    const db = Math.hypot(
      b[0] * CELL_W + CELL_W / 2 - (def?.cx ?? 0),
      b[1] * CELL_H + CELL_H / 2 - (def?.cy ?? 0),
    );
    return da - db;
  });

  const out: GridPiece[] = [];
  let cursor = 0;

  if (pieces.armies > 0 && sorted.length > 0) {
    const [col, row] = sorted[cursor % sorted.length];
    out.push({ col, row, type: 'army', count: pieces.armies });
    cursor += 1;
  }

  const placeOnePerType = (type: PieceType, count: number) => {
    if (count <= 0 || sorted.length === 0) return;
    const [col, row] = sorted[cursor % sorted.length];
    out.push({ col, row, type, count });
    cursor += 1;
  };

  placeOnePerType('factory', pieces.factories);
  placeOnePerType('truck', pieces.trucks);
  placeOnePerType('oilPump', pieces.oilPumps);
  return out;
}

/** Keeps summary counts in exact sync with gridPieces */
export function syncPieceCountsFromGrid(t: TerritoryState): void {
  let trucks = 0;
  let oilPumps = 0;
  let factories = 0;
  let armies = 0;
  for (const p of t.gridPieces) {
    if (p.type === 'truck') trucks += p.count;
    else if (p.type === 'oilPump') oilPumps += p.count;
    else if (p.type === 'factory') factories += p.count;
    else if (p.type === 'army') armies += p.count;
  }
  t.trucks = trucks;
  t.oilPumps = oilPumps;
  t.factories = factories;
  t.armies = armies;
}

function addPieceToGrid(
  t: TerritoryState,
  type: PieceType,
  quantity: number,
  preferredCell?: [number, number],
): { ok: boolean; reason?: string } {
  const def = TERRITORY_MAP[t.id];
  if (!def) return { ok: false, reason: 'Región inválida' };

  const validCell = (c: number, r: number) => def.cells.some(([dc, dr]) => dc === c && dr === r);

  if (preferredCell) {
    const [col, row] = preferredCell;
    if (!validCell(col, row)) {
      return { ok: false, reason: 'Casilla fuera de esta región' };
    }
    const existing = t.gridPieces.find((p) => p.col === col && p.row === row);
    if (existing) {
      if (existing.type === type) {
        existing.count += quantity;
        syncPieceCountsFromGrid(t);
        return { ok: true };
      }
      if (def.cells.length <= 2) {
        const sameType = t.gridPieces.find((p) => p.type === type);
        if (sameType) sameType.count += quantity;
        else t.gridPieces.push({ col, row, type, count: quantity });
        syncPieceCountsFromGrid(t);
        return { ok: true };
      }
      return { ok: false, reason: 'Casilla ocupada por otra ficha' };
    }
    t.gridPieces.push({ col, row, type, count: quantity });
    syncPieceCountsFromGrid(t);
    return { ok: true };
  }

  if (type === 'army') {
    const existingArmy = t.gridPieces.find((p) => p.type === 'army');
    if (existingArmy) {
      existingArmy.count += quantity;
      syncPieceCountsFromGrid(t);
      return { ok: true };
    }
  }

  const existingSame = t.gridPieces.find((p) => p.type === type);
  if (existingSame && (def.cells.length <= 3 || t.gridPieces.length >= def.cells.length)) {
    existingSame.count += quantity;
    syncPieceCountsFromGrid(t);
    return { ok: true };
  }

  const emptyCell = def.cells.find(
    ([c, r]) => !t.gridPieces.some((p) => p.col === c && p.row === r),
  );
  if (emptyCell) {
    t.gridPieces.push({ col: emptyCell[0], row: emptyCell[1], type, count: quantity });
  } else if (existingSame) {
    existingSame.count += quantity;
  } else {
    const [col, row] = def.cells[0] ?? [0, 0];
    t.gridPieces.push({ col, row, type, count: quantity });
  }
  syncPieceCountsFromGrid(t);
  return { ok: true };
}

function setArmyCountOnGrid(t: TerritoryState, newArmies: number): void {
  const existing = t.gridPieces.find((p) => p.type === 'army');
  if (newArmies <= 0) {
    t.gridPieces = t.gridPieces.filter((p) => p.type !== 'army');
  } else if (existing) {
    existing.count = newArmies;
    t.gridPieces = t.gridPieces.filter((p) => p.type !== 'army' || p === existing);
  } else {
    const def = TERRITORY_MAP[t.id];
    const free = def?.cells.find(
      ([c, r]) => !t.gridPieces.some((p) => p.col === c && p.row === r),
    );
    const [col, row] = free ?? def?.cells[0] ?? [0, 0];
    t.gridPieces.push({ col, row, type: 'army', count: newArmies });
  }
  syncPieceCountsFromGrid(t);
}

export function createInitialGame(
  playerFaction: PlayableFactionId,
  difficulty: Difficulty = 'standard',
  seed = 2027,
): GameState {
  const factions = {} as Record<PlayableFactionId, FactionState>;
  for (const id of PLAYABLE_FACTION_IDS) {
    factions[id] = {
      id,
      resources: { ...FACTIONS[id].startingResources },
      eliminated: false,
      totalIncomeEarned: 0,
      battlesWon: 0,
      battlesLost: 0,
      territoriesConquered: 0,
    };
  }

  const territories: Record<string, TerritoryState> = {};
  for (const def of TERRITORY_DEFINITIONS) {
    territories[def.id] = {
      id: def.id,
      owner: def.initialOwner,
      trucks: def.initialPieces.trucks,
      oilPumps: def.initialPieces.oilPumps,
      factories: def.initialPieces.factories,
      armies: def.initialPieces.armies,
      gridPieces: buildInitialGridPieces(def.id, def.initialPieces),
    };
  }

  let state: GameState = {
    version: GAME_VERSION,
    seed,
    turn: 1,
    phase: 'playing',
    cardDrawnThisTurn: false,
    worldWarAnnounced: false,
    difficulty,
    playerFaction,
    activeFaction: playerFaction,
    factions,
    territories,
    lastBattle: null,
    lastIncome: null,
    lastCard: null,
    logs: [
      {
        id: 1,
        turn: 1,
        faction: playerFaction,
        text: `Campaña iniciada al mando de ${FACTIONS[playerFaction].name}.`,
        kind: 'info',
      },
    ],
    nextLogId: 2,
    nextBattleId: 1,
    aiTurnInProgress: false,
    winner: null,
  };

  // Credit Turn 1 production for every playable faction (exact 1 turn yield: 2.000 of each)
  for (const id of PLAYABLE_FACTION_IDS) {
    const res = applyIncomeForFaction(state, id);
    state = res.state;
    if (id === playerFaction) {
      state.lastIncome = res.gained;
      pushLog(
        state,
        playerFaction,
        `Producción Turno 1: +${formatAmount(res.gained.money)}$, +${formatAmount(res.gained.minerals)} Min, +${formatAmount(res.gained.oil)} Pet.`,
        'income',
      );
    }
  }

  return state;
}

export function cloneState(state: GameState): GameState {
  const factions = {} as Record<PlayableFactionId, FactionState>;
  for (const id of PLAYABLE_FACTION_IDS) {
    const f = state.factions[id];
    factions[id] = { ...f, resources: { ...f.resources } };
  }
  const territories: Record<string, TerritoryState> = {};
  for (const [k, v] of Object.entries(state.territories)) {
    territories[k] = { ...v, gridPieces: v.gridPieces.map((gp) => ({ ...gp })) };
  }
  return {
    ...state,
    factions,
    territories,
    lastBattle: state.lastBattle ? { ...state.lastBattle } : null,
    lastIncome: state.lastIncome ? { ...state.lastIncome } : null,
    lastCard: state.lastCard
      ? { ...state.lastCard, card: { ...state.lastCard.card } }
      : null,
    logs: [...state.logs],
  };
}

function pushLog(
  state: GameState,
  faction: FactionId,
  text: string,
  kind: LogEntry['kind'],
): void {
  state.logs.unshift({
    id: state.nextLogId++,
    turn: state.turn,
    faction,
    text,
    kind,
  });
  if (state.logs.length > 40) state.logs.length = 40;
}

export function getOwnedTerritories(state: GameState, faction: FactionId): TerritoryState[] {
  return Object.values(state.territories).filter((t) => t.owner === faction);
}

export function getTotalPieces(state: GameState, faction: FactionId): PieceCounts {
  return getOwnedTerritories(state, faction).reduce(
    (acc, t) => ({
      trucks: acc.trucks + t.trucks,
      oilPumps: acc.oilPumps + t.oilPumps,
      factories: acc.factories + t.factories,
      armies: acc.armies + t.armies,
    }),
    { trucks: 0, oilPumps: 0, factories: 0, armies: 0 },
  );
}

export function getTotalArmies(state: GameState, faction: FactionId): number {
  return getOwnedTerritories(state, faction).reduce((sum, t) => sum + t.armies, 0);
}

export function getTerritoryPieceIncome(t: TerritoryState): Resources {
  return {
    money: t.factories * PIECE_SPECS.factory.incomeMoney,
    minerals: t.trucks * PIECE_SPECS.truck.incomeMinerals,
    oil: t.oilPumps * PIECE_SPECS.oilPump.incomeOil,
  };
}

export function calculateFactionIncome(state: GameState, faction: PlayableFactionId): Resources {
  const owned = getOwnedTerritories(state, faction);
  if (owned.length === 0) return { money: 0, minerals: 0, oil: 0 };
  const totals: Resources = { money: 0, minerals: 0, oil: 0 };
  for (const t of owned) {
    const inc = getTerritoryPieceIncome(t);
    totals.money += inc.money;
    totals.minerals += inc.minerals;
    totals.oil += inc.oil;
  }
  return totals;
}

export function canAffordCost(resources: Resources, cost: Resources, quantity = 1): boolean {
  return (
    resources.money >= cost.money * quantity &&
    resources.minerals >= cost.minerals * quantity &&
    resources.oil >= cost.oil * quantity
  );
}

export function getPieceCount(t: TerritoryState, piece: PieceType): number {
  if (piece === 'truck') return t.trucks;
  if (piece === 'oilPump') return t.oilPumps;
  if (piece === 'factory') return t.factories;
  return t.armies;
}

export function canBuyPiece(
  state: GameState,
  faction: PlayableFactionId,
  territoryId: string,
  piece: PieceType,
  quantity = 1,
): { ok: boolean; reason?: string } {
  if (quantity <= 0) return { ok: false, reason: 'Cantidad inválida' };
  const t = state.territories[territoryId];
  if (!t) return { ok: false, reason: 'Región no encontrada' };
  if (t.owner !== faction) return { ok: false, reason: 'No controlas esta región' };
  const spec = PIECE_SPECS[piece];
  const currentCount = getPieceCount(t, piece);
  if (spec.maxPerTerritory && currentCount + quantity > spec.maxPerTerritory) {
    return { ok: false, reason: `Máximo ${spec.maxPerTerritory} por región` };
  }
  if (!canAffordCost(state.factions[faction].resources, spec.cost, quantity)) {
    return { ok: false, reason: 'Recursos insuficientes' };
  }
  return { ok: true };
}

export function buyPiece(
  state: GameState,
  faction: PlayableFactionId,
  territoryId: string,
  piece: PieceType,
  quantity = 1,
  cell?: [number, number],
): { state: GameState; ok: boolean; reason?: string } {
  const check = canBuyPiece(state, faction, territoryId, piece, quantity);
  if (!check.ok) return { state, ok: false, reason: check.reason };

  const next = cloneState(state);
  const t = next.territories[territoryId];
  const placement = addPieceToGrid(t, piece, quantity, cell);
  if (!placement.ok) return { state, ok: false, reason: placement.reason };

  const spec = PIECE_SPECS[piece];
  const res = next.factions[faction].resources;
  res.money -= spec.cost.money * quantity;
  res.minerals -= spec.cost.minerals * quantity;
  res.oil -= spec.cost.oil * quantity;

  const regionName = TERRITORY_MAP[territoryId]?.name ?? territoryId;
  pushLog(
    next,
    faction,
    `${getFactionShortName(faction)}: +${quantity} ${spec.name} en ${regionName}.`,
    'build',
  );
  return { state: next, ok: true };
}

export function areNeighbors(a: string, b: string): boolean {
  const def = TERRITORY_MAP[a];
  return def ? def.neighbors.includes(b) : false;
}

export function moveArmy(
  state: GameState,
  faction: PlayableFactionId,
  fromId: string,
  toId: string,
  count: number,
): { state: GameState; ok: boolean; reason?: string } {
  const from = state.territories[fromId];
  const to = state.territories[toId];
  if (!from || !to) return { state, ok: false, reason: 'Región inválida' };
  if (from.owner !== faction || to.owner !== faction) {
    return { state, ok: false, reason: 'Ambas regiones deben ser tuyas' };
  }
  if (!areNeighbors(fromId, toId)) return { state, ok: false, reason: 'Regiones no adyacentes' };
  const send = Math.floor(count);
  if (send < 1 || from.armies - send < 1) {
    return { state, ok: false, reason: 'Debes dejar al menos 1 ejército' };
  }

  const next = cloneState(state);
  setArmyCountOnGrid(next.territories[fromId], next.territories[fromId].armies - send);
  setArmyCountOnGrid(next.territories[toId], next.territories[toId].armies + send);

  next.lastBattle = {
    id: next.nextBattleId++,
    turn: next.turn,
    attackerFaction: faction,
    defenderFaction: faction,
    fromId,
    toId,
    attackersSent: send,
    attackerLosses: 0,
    defenderLosses: 0,
    conquered: false,
    isMove: true,
  };

  pushLog(
    next,
    faction,
    `${getFactionShortName(faction)} movió ${send} ej. de ${TERRITORY_MAP[fromId].shortName} a ${TERRITORY_MAP[toId].shortName}.`,
    'info',
  );
  return { state: next, ok: true };
}

export function estimateWinChance(attackers: number, defenders: number): number {
  if (attackers <= 0) return 0;
  if (defenders <= 0) return 100;
  const effAtk = attackers * 1.05;
  const effDef = defenders * 1.12;
  const ratio = effAtk / (effAtk + effDef);
  const logistic = 1 / (1 + Math.exp(-(ratio - 0.5) * 10));
  return Math.max(5, Math.min(98, Math.round(logistic * 100)));
}

export function resolveCombat(
  attackers: number,
  defenders: number,
  seed: number,
): { attackerLosses: number; defenderLosses: number; conquered: boolean; nextSeed: number } {
  let atk = attackers;
  let def = defenders;
  let curSeed = seed;

  while (atk > 0 && def > 0) {
    let r1: number;
    let r2: number;
    [r1, curSeed] = nextRand(curSeed);
    [r2, curSeed] = nextRand(curSeed);
    const atkPower = (0.58 + r1 * 0.68) * (atk > def ? 1.08 : 1.0);
    const defPower = 0.62 + r2 * 0.68;
    if (atkPower > defPower) def -= 1;
    else if (defPower > atkPower) atk -= 1;
    else {
      atk -= 1;
      def -= 1;
    }
  }

  return {
    attackerLosses: attackers - Math.max(0, atk),
    defenderLosses: defenders - Math.max(0, def),
    conquered: atk > 0 && def <= 0,
    nextSeed: curSeed,
  };
}

export function attackTerritory(
  state: GameState,
  faction: PlayableFactionId,
  fromId: string,
  toId: string,
  count: number,
): { state: GameState; ok: boolean; report?: BattleReport; reason?: string } {
  const from = state.territories[fromId];
  const to = state.territories[toId];
  if (!from || !to) return { state, ok: false, reason: 'Región inválida' };
  if (from.owner !== faction) return { state, ok: false, reason: 'Origen no te pertenece' };

  const targetCheck = canAttackTarget(state, faction, to.owner);
  if (!targetCheck.ok) return { state, ok: false, reason: targetCheck.reason };

  if (!areNeighbors(fromId, toId)) return { state, ok: false, reason: 'Regiones no adyacentes' };

  const send = Math.floor(count);
  if (send < 1 || from.armies - send < 1) {
    return { state, ok: false, reason: 'Debes dejar al menos 1 ejército de guarnición' };
  }

  const next = cloneState(state);
  const nextFrom = next.territories[fromId];
  const nextTo = next.territories[toId];
  const defenderFaction = nextTo.owner;

  const outcome = resolveCombat(send, nextTo.armies, next.seed);
  next.seed = outcome.nextSeed;
  setArmyCountOnGrid(nextFrom, nextFrom.armies - send);

  if (outcome.conquered) {
    const survivors = Math.max(1, send - outcome.attackerLosses);
    nextTo.owner = faction;
    setArmyCountOnGrid(nextTo, survivors);
    if (nextTo.trucks + nextTo.oilPumps + nextTo.factories === 0) {
      addPieceToGrid(nextTo, 'truck', 1);
    }
    next.factions[faction].battlesWon += 1;
    next.factions[faction].territoriesConquered += 1;

    if (defenderFaction !== 'neutral') {
      next.factions[defenderFaction].battlesLost += 1;
      if (getOwnedTerritories(next, defenderFaction).length === 0) {
        next.factions[defenderFaction].eliminated = true;
        pushLog(
          next,
          faction,
          `${getFactionShortName(defenderFaction)} ha sido eliminada del mapa.`,
          'conquest',
        );
      }
    }

    if (
      faction === next.playerFaction &&
      !next.worldWarAnnounced &&
      next.factions[faction].territoriesConquered >= WORLD_WAR_THRESHOLD
    ) {
      next.worldWarAnnounced = true;
      pushLog(
        next,
        faction,
        `¡Guerra Mundial desbloqueada! Ya puedes atacar a otras potencias.`,
        'conquest',
      );
    }
  } else {
    setArmyCountOnGrid(nextTo, Math.max(1, nextTo.armies - outcome.defenderLosses));
    next.factions[faction].battlesLost += 1;
    if (defenderFaction !== 'neutral') {
      next.factions[defenderFaction].battlesWon += 1;
    }
  }

  const report: BattleReport = {
    id: next.nextBattleId++,
    turn: next.turn,
    attackerFaction: faction,
    defenderFaction,
    fromId,
    toId,
    attackersSent: send,
    attackerLosses: outcome.attackerLosses,
    defenderLosses: outcome.defenderLosses,
    conquered: outcome.conquered,
  };
  next.lastBattle = report;

  const fromName = TERRITORY_MAP[fromId].shortName;
  const toName = TERRITORY_MAP[toId].shortName;
  if (outcome.conquered) {
    pushLog(
      next,
      faction,
      `${getFactionShortName(faction)} conquistó ${toName} desde ${fromName} (-${outcome.attackerLosses} ej.).`,
      'conquest',
    );
  } else {
    pushLog(
      next,
      faction,
      `Ataque de ${getFactionShortName(faction)} a ${toName} repelido (-${outcome.attackerLosses} vs -${outcome.defenderLosses}).`,
      'battle',
    );
  }

  return { state: applyVictoryCheck(next), ok: true, report };
}

export function drawMockCard(
  state: GameState,
): { state: GameState; ok: boolean; result?: CardDrawResult; reason?: string } {
  if (state.phase !== 'playing') return { state, ok: false, reason: 'La partida no está activa' };
  if (state.cardDrawnThisTurn) {
    return { state, ok: false, reason: 'Ya tomaste una carta este turno' };
  }

  const next = cloneState(state);
  const [roll, nextSeed] = nextRand(next.seed);
  next.seed = nextSeed;
  const idx = Math.floor(roll * MOCK_CARDS.length) % MOCK_CARDS.length;
  const card = MOCK_CARDS[idx];
  const f = next.factions[next.playerFaction];

  const appliedParts: string[] = [];

  if (card.resourceDelta) {
    if (card.resourceDelta.money) {
      const before = f.resources.money;
      f.resources.money = Math.max(0, before + card.resourceDelta.money);
      const diff = f.resources.money - before;
      appliedParts.push(`${diff >= 0 ? '+' : ''}${formatAmount(diff)}$`);
    }
    if (card.resourceDelta.minerals) {
      const before = f.resources.minerals;
      f.resources.minerals = Math.max(0, before + card.resourceDelta.minerals);
      const diff = f.resources.minerals - before;
      appliedParts.push(`${diff >= 0 ? '+' : ''}${formatAmount(diff)} Min.`);
    }
    if (card.resourceDelta.oil) {
      const before = f.resources.oil;
      f.resources.oil = Math.max(0, before + card.resourceDelta.oil);
      const diff = f.resources.oil - before;
      appliedParts.push(`${diff >= 0 ? '+' : ''}${formatAmount(diff)} Pet.`);
    }
  }

  if (card.bonusArmies && card.bonusArmies > 0) {
    const owned = getOwnedTerritories(next, next.playerFaction);
    const border = owned.find((t) =>
      TERRITORY_MAP[t.id].neighbors.some((n) => next.territories[n].owner !== next.playerFaction),
    );
    const target = border ?? owned[0];
    if (target) {
      addPieceToGrid(target, 'army', card.bonusArmies);
      appliedParts.push(`+${card.bonusArmies} ej. en ${TERRITORY_MAP[target.id].shortName}`);
    }
  }

  const appliedText = appliedParts.length > 0 ? appliedParts.join(', ') : 'Sin cambios';
  const result: CardDrawResult = {
    card: { ...card },
    turn: next.turn,
    appliedText,
  };

  next.cardDrawnThisTurn = true;
  next.lastCard = result;

  pushLog(
    next,
    next.playerFaction,
    `Carta: ${card.title} (${appliedText}).`,
    'card',
  );

  return { state: next, ok: true, result };
}

export function applyIncomeForFaction(
  state: GameState,
  faction: PlayableFactionId,
): { state: GameState; gained: Resources } {
  const next = cloneState(state);
  const f = next.factions[faction];
  if (f.eliminated) return { state: next, gained: { money: 0, minerals: 0, oil: 0 } };
  const inc = calculateFactionIncome(next, faction);
  f.resources.money += inc.money;
  f.resources.minerals += inc.minerals;
  f.resources.oil += inc.oil;
  f.totalIncomeEarned += inc.money;
  return { state: next, gained: inc };
}

export function applyVictoryCheck(state: GameState): GameState {
  const playerCount = getOwnedTerritories(state, state.playerFaction).length;
  if (playerCount === 0) {
    return { ...state, phase: 'defeat', winner: findLeadingFaction(state), aiTurnInProgress: false };
  }
  if (playerCount >= TOTAL_TERRITORIES) {
    return { ...state, phase: 'victory', winner: state.playerFaction, aiTurnInProgress: false };
  }
  return state;
}

export function findLeadingFaction(state: GameState): FactionId {
  let best: FactionId = state.playerFaction;
  let maxCount = -1;
  for (const id of PLAYABLE_FACTION_IDS) {
    const c = getOwnedTerritories(state, id).length;
    if (c > maxCount) {
      maxCount = c;
      best = id;
    }
  }
  return best;
}

export function startNextPlayerTurn(state: GameState): GameState {
  let next = cloneState(state);
  next.turn += 1;
  next.activeFaction = next.playerFaction;
  next.aiTurnInProgress = false;
  next.cardDrawnThisTurn = false;
  next.lastCard = null;

  const incResult = applyIncomeForFaction(next, next.playerFaction);
  next = incResult.state;
  next.lastIncome = incResult.gained;

  pushLog(
    next,
    next.playerFaction,
    `Producción Turno ${next.turn}: +${formatAmount(incResult.gained.money)}$, +${formatAmount(incResult.gained.minerals)} Min, +${formatAmount(incResult.gained.oil)} Pet.`,
    'income',
  );
  return applyVictoryCheck(next);
}

export function saveGameToStorage(state: GameState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (state.phase === 'title') return;
    const payload = { ...state, aiTurnInProgress: false };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function loadGameFromStorage(): GameState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || parsed.version !== GAME_VERSION || !parsed.playerFaction || !parsed.territories) {
      return null;
    }
    if (Object.keys(parsed.territories).length !== TOTAL_TERRITORIES) return null;
    return { ...parsed, phase: 'playing', aiTurnInProgress: false };
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
