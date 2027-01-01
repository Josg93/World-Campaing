export type PlayableFactionId =
  | 'usa'
  | 'china'
  | 'russia'
  | 'eu'
  | 'latam'
  | 'japan'
  | 'sk'
  | 'india'
  | 'iran'
  | 'israel'
  | 'nk';

export type FactionId = PlayableFactionId | 'neutral';

export type PieceType = 'truck' | 'oilPump' | 'factory' | 'army';

export type Difficulty = 'standard' | 'challenging';

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface Resources {
  money: number;
  minerals: number;
  oil: number;
}

export interface PieceCounts {
  trucks: number;
  oilPumps: number;
  factories: number;
  armies: number;
}

export interface GridPiece {
  col: number;
  row: number;
  type: PieceType;
  count: number;
}

export interface TerritoryDefinition {
  id: string;
  name: string;
  shortName: string;
  continent: string;
  path: string;
  cx: number;
  cy: number;
  cells: Array<[number, number]>;
  neighbors: string[];
  initialOwner: FactionId;
  initialPieces: PieceCounts;
}

export interface TerritoryState {
  id: string;
  owner: FactionId;
  trucks: number;
  oilPumps: number;
  factories: number;
  armies: number;
  gridPieces: GridPiece[];
}

export interface FactionDefinition {
  id: PlayableFactionId;
  name: string;
  shortName: string;
  code: string;
  /** Muted archival paper watercolor fill for territories */
  mapColor: string;
  /** Deep ink border color for territory edges */
  mapStroke: string;
  /** Accent tint for square campaign flags & UI highlights */
  accentColor: string;
  textColor: string;
  startingResources: Resources;
  description: string;
  aiAggression: number;
  aiEconomyFocus: number;
}

export interface FactionState {
  id: PlayableFactionId;
  resources: Resources;
  eliminated: boolean;
  totalIncomeEarned: number;
  battlesWon: number;
  battlesLost: number;
  territoriesConquered: number;
}

export interface PieceSpec {
  type: PieceType;
  name: string;
  shortLabel: string;
  description: string;
  cost: Resources;
  incomeMoney: number;
  incomeMinerals: number;
  incomeOil: number;
  maxPerTerritory?: number;
}

export type CardKind = 'bonus' | 'penalty';

export interface CardDefinition {
  id: string;
  title: string;
  kind: CardKind;
  summary: string;
  description: string;
  resourceDelta?: Partial<Resources>;
  bonusArmies?: number;
  isMock: boolean;
}

export interface CardDrawResult {
  card: CardDefinition;
  turn: number;
  appliedText: string;
}

export interface BattleReport {
  id: number;
  turn: number;
  attackerFaction: FactionId;
  defenderFaction: FactionId;
  fromId: string;
  toId: string;
  attackersSent: number;
  attackerLosses: number;
  defenderLosses: number;
  conquered: boolean;
  isMove?: boolean;
}

export interface LogEntry {
  id: number;
  turn: number;
  faction: FactionId;
  text: string;
  kind: 'info' | 'build' | 'battle' | 'conquest' | 'income' | 'trade' | 'card';
}

export interface GameState {
  version: number;
  seed: number;
  turn: number;
  phase: GamePhase;
  cardDrawnThisTurn: boolean;
  worldWarAnnounced: boolean;
  difficulty: Difficulty;
  playerFaction: PlayableFactionId;
  activeFaction: PlayableFactionId;
  factions: Record<PlayableFactionId, FactionState>;
  territories: Record<string, TerritoryState>;
  lastBattle: BattleReport | null;
  lastIncome: Resources | null;
  lastCard: CardDrawResult | null;
  logs: LogEntry[];
  nextLogId: number;
  nextBattleId: number;
  aiTurnInProgress: boolean;
  winner: FactionId | null;
}

export type GameAction =
  | {
      type: 'BUY_PIECE';
      faction: PlayableFactionId;
      territoryId: string;
      piece: PieceType;
      quantity?: number;
      cell?: [number, number];
    }
  | { type: 'MOVE_ARMY'; faction: PlayableFactionId; fromId: string; toId: string; count: number }
  | { type: 'ATTACK_TERRITORY'; faction: PlayableFactionId; fromId: string; toId: string; count: number }
  | { type: 'DRAW_CARD' }
  | { type: 'END_PLAYER_TURN' };
