import { FACTIONS, TERRITORY_MAP } from './data';
import {
  applyIncomeForFaction,
  attackTerritory,
  buyPiece,
  canAttackTarget,
  canBuyPiece,
  getOwnedTerritories,
  moveArmy,
  nextRand,
} from './engine';
import type { GameState, PieceType, PlayableFactionId } from './types';

/**
 * Executes one turn for an AI faction using the exact same economy & rules:
 * - Produces +1.000 per piece starting from Turn 2 (Turn 1 is credited on game creation)
 * - Buys economic pieces (2.000/2.000) to build up toward armies (10.000 each)
 * - Only attacks rival factions once it has conquered 4+ neutral territories
 * - Reinforces frontline regions from interior provinces
 */
export function runAiFactionTurn(state: GameState, faction: PlayableFactionId): GameState {
  if (state.phase !== 'playing') return state;
  if (state.factions[faction].eliminated) return state;

  let cur = state.turn >= 2 ? applyIncomeForFaction(state, faction).state : { ...state };
  cur.activeFaction = faction;
  cur.aiTurnInProgress = true;

  const owned = () => getOwnedTerritories(cur, faction);
  if (owned().length === 0) {
    cur.factions[faction].eliminated = true;
    return cur;
  }

  const profile = FACTIONS[faction];
  const challengeBoost = cur.difficulty === 'challenging' ? 0.12 : 0;

  const isBorder = (id: string) =>
    TERRITORY_MAP[id].neighbors.some((n) => cur.territories[n].owner !== faction);

  // 1. Decide whether to buy an army (1.000 each) or expand economy (2.000/2.000)
  const borders = owned()
    .filter((t) => isBorder(t.id))
    .sort((a, b) => {
      const aThreat = TERRITORY_MAP[a.id].neighbors
        .filter((n) => cur.territories[n].owner !== faction)
        .reduce((s, n) => s + cur.territories[n].armies, 0);
      const bThreat = TERRITORY_MAP[b.id].neighbors
        .filter((n) => cur.territories[n].owner !== faction)
        .reduce((s, n) => s + cur.territories[n].armies, 0);
      return bThreat - b.armies - (aThreat - a.armies);
    });

  let roll: number;
  [roll, cur.seed] = nextRand(cur.seed);
  const preferArmy =
    borders.length > 0 &&
    roll > profile.aiEconomyFocus &&
    canBuyPiece(cur, faction, borders[0].id, 'army', 1).ok;

  if (preferArmy) {
    cur = buyPiece(cur, faction, borders[0].id, 'army', 1).state;
  } else {
    const safeCandidates = owned().sort((a, b) => Number(isBorder(a.id)) - Number(isBorder(b.id)));
    const targetTile = safeCandidates[0];
    if (targetTile) {
      const res = cur.factions[faction].resources;
      const order: PieceType[] =
        res.money <= res.minerals && res.money <= res.oil
          ? ['factory', 'truck', 'oilPump']
          : res.minerals <= res.oil
            ? ['truck', 'factory', 'oilPump']
            : ['oilPump', 'factory', 'truck'];

      for (const piece of order) {
        if (canBuyPiece(cur, faction, targetTile.id, piece, 1).ok) {
          cur = buyPiece(cur, faction, targetTile.id, piece, 1).state;
          break;
        }
      }
    }
  }

  // 2. Measured offensive actions (neutral-only until 4 conquests unlock World War!)
  let attacksDone = 0;
  const maxAttacks = cur.turn <= 2 ? 1 : cur.difficulty === 'challenging' ? 2 : 1;
  const reserve = cur.turn <= 2 ? 3 : 2;

  const attackOptions: Array<{ fromId: string; toId: string; score: number; send: number }> = [];
  for (const t of owned()) {
    if (t.armies < reserve + 2) continue;
    const send = t.armies - reserve;
    for (const nId of TERRITORY_MAP[t.id].neighbors) {
      const target = cur.territories[nId];
      if (!canAttackTarget(cur, faction, target.owner).ok) continue;

      const isNeutral = target.owner === 'neutral';
      const isPlayer = target.owner === cur.playerFaction;
      const ratio = send / Math.max(1, target.armies);

      const requiredRatio = isNeutral
        ? 1.25 - challengeBoost
        : isPlayer && cur.turn <= 3
          ? 2.4
          : Math.max(1.4, 1.75 - (profile.aiAggression + challengeBoost) * 0.3);

      if (ratio >= requiredRatio) {
        const econValue = target.factories + target.oilPumps + target.trucks;
        const neutralBonus = isNeutral ? 1.1 : 0;
        attackOptions.push({
          fromId: t.id,
          toId: nId,
          score: ratio + neutralBonus + econValue * 0.15,
          send,
        });
      }
    }
  }

  attackOptions.sort((a, b) => b.score - a.score);
  for (const opt of attackOptions) {
    if (attacksDone >= maxAttacks || cur.phase !== 'playing') break;
    const from = cur.territories[opt.fromId];
    const target = cur.territories[opt.toId];
    if (!from || !target || !canAttackTarget(cur, faction, target.owner).ok) continue;
    const send = Math.min(opt.send, from.armies - 1);
    if (send < 2) continue;
    const res = attackTerritory(cur, faction, opt.fromId, opt.toId, send);
    if (res.ok) {
      cur = res.state;
      attacksDone += 1;
    }
  }

  // 3. Reinforce frontlines from safe interior provinces
  const safeTiles = owned().filter((t) => !isBorder(t.id) && t.armies >= 2);
  for (const safe of safeTiles) {
    const borderNeighbor = TERRITORY_MAP[safe.id].neighbors.find(
      (n) => cur.territories[n].owner === faction && isBorder(n),
    );
    if (borderNeighbor) {
      cur = moveArmy(cur, faction, safe.id, borderNeighbor, safe.armies - 1).state;
    }
  }

  return cur;
}
