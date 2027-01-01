import assert from 'node:assert/strict';
import test from 'node:test';
import { runAiFactionTurn } from './ai';
import {
  MOCK_CARDS,
  PIECE_SPECS,
  PLAYABLE_FACTION_IDS,
  TERRITORY_DEFINITIONS,
  WORLD_WAR_THRESHOLD,
} from './data';
import {
  attackTerritory,
  buyPiece,
  calculateFactionIncome,
  canAttackTarget,
  createInitialGame,
  drawMockCard,
  getOwnedTerritories,
  getTotalPieces,
  isWorldWarUnlocked,
  moveArmy,
  startNextPlayerTurn,
} from './engine';

test('every playable faction starts with 2/2/2 pieces and automatic Turn 1 production of 2000 each', () => {
  for (const factionId of PLAYABLE_FACTION_IDS) {
    const state = createInitialGame(factionId, 'standard', 100);
    const totals = getTotalPieces(state, factionId);
    assert.equal(totals.trucks, 2, `${factionId} must start with 2 trucks`);
    assert.equal(totals.oilPumps, 2, `${factionId} must start with 2 oilPumps`);
    assert.equal(totals.factories, 2, `${factionId} must start with 2 factories`);
    assert.ok(totals.armies > 0, `${factionId} must start with armies`);

    assert.deepEqual(state.factions[factionId].resources, {
      money: 2000,
      minerals: 2000,
      oil: 2000,
    });
    assert.deepEqual(state.lastIncome, {
      money: 2000,
      minerals: 2000,
      oil: 2000,
    });
    assert.equal(state.cardDrawnThisTurn, false);
  }
});

test('every region has at least 1 piece and symmetric neighbor links', () => {
  const defMap = new Map(TERRITORY_DEFINITIONS.map((d) => [d.id, d]));
  const state = createInitialGame('usa', 'standard', 123);

  for (const def of TERRITORY_DEFINITIONS) {
    assert.ok(def.neighbors.length >= 1, `${def.id} has no neighbors`);
    for (const n of def.neighbors) {
      const target = defMap.get(n);
      assert.ok(target, `${def.id} links to missing region ${n}`);
      assert.ok(target.neighbors.includes(def.id), `link ${def.id} <-> ${n} not symmetric`);
    }
    const t = state.territories[def.id];
    const totalPieces = t.trucks + t.oilPumps + t.factories + t.armies;
    assert.ok(totalPieces >= 1, `${def.id} must have >= 1 piece`);
  }
});

test('production happens automatically at 1000 per piece with no hidden stipends', () => {
  let state = createInitialGame('usa', 'standard', 42);
  assert.deepEqual(calculateFactionIncome(state, 'usa'), {
    money: 2000,
    minerals: 2000,
    oil: 2000,
  });

  // Buy directly without any stage switch
  const buyPump = buyPiece(state, 'usa', 'usa_west', 'oilPump', 1);
  assert.equal(buyPump.ok, true);
  state = buyPump.state;
  assert.deepEqual(state.factions.usa.resources, { money: 0, minerals: 0, oil: 2000 });
  assert.deepEqual(calculateFactionIncome(state, 'usa'), {
    money: 2000,
    minerals: 2000,
    oil: 3000,
  });

  // Next turn automatically credits strictly 2000$ / 2000Min / 3000Oil
  state = startNextPlayerTurn(state);
  assert.equal(state.turn, 2);
  assert.deepEqual(state.factions.usa.resources, {
    money: 2000,
    minerals: 2000,
    oil: 5000,
  });
});

test('exact purchase costs for oilPump, truck, factory, and army', () => {
  assert.deepEqual(PIECE_SPECS.oilPump.cost, { money: 2000, minerals: 2000, oil: 0 });
  assert.deepEqual(PIECE_SPECS.truck.cost, { money: 2000, minerals: 0, oil: 2000 });
  assert.deepEqual(PIECE_SPECS.factory.cost, { money: 0, minerals: 2000, oil: 2000 });
  assert.deepEqual(PIECE_SPECS.army.cost, { money: 1000, minerals: 1000, oil: 1000 });

  let state = createInitialGame('china', 'standard', 1);

  state.factions.china.resources = { money: 999, minerals: 1000, oil: 1000 };
  assert.equal(buyPiece(state, 'china', 'china_east', 'army', 1).ok, false);

  state.factions.china.resources = { money: 1000, minerals: 1000, oil: 1000 };
  const armyBuy = buyPiece(state, 'china', 'china_east', 'army', 1);
  assert.equal(armyBuy.ok, true);
  assert.deepEqual(armyBuy.state.factions.china.resources, { money: 0, minerals: 0, oil: 0 });

  state = armyBuy.state;
  state.factions.china.resources = { money: 0, minerals: 2000, oil: 2000 };
  const facBuy = buyPiece(state, 'china', 'china_east', 'factory', 1);
  assert.equal(facBuy.ok, true);
  assert.deepEqual(facBuy.state.factions.china.resources, { money: 0, minerals: 0, oil: 0 });

  state = facBuy.state;
  state.factions.china.resources = { money: 2000, minerals: 0, oil: 2000 };
  const truckBuy = buyPiece(state, 'china', 'china_east', 'truck', 1);
  assert.equal(truckBuy.ok, true);
  assert.deepEqual(truckBuy.state.factions.china.resources, { money: 0, minerals: 0, oil: 0 });
});

test('actions work freely in any order during the same turn (no forced stages)', () => {
  let state = createInitialGame('eu', 'standard', 77);

  // 1. Draw card first
  const cardRes = drawMockCard(state);
  assert.equal(cardRes.ok, true);
  state = cardRes.state;
  assert.equal(state.cardDrawnThisTurn, true);

  // 2. Attack neutral region right after drawing card
  const atkRes = attackTerritory(state, 'eu', 'eu_west', 'uk_ireland', 2);
  assert.equal(atkRes.ok, true);
  state = atkRes.state;

  // 3. Buy a factory right after attacking
  state.factions.eu.resources = { money: 2000, minerals: 2000, oil: 2000 };
  const buyRes = buyPiece(state, 'eu', 'eu_west', 'factory', 1);
  assert.equal(buyRes.ok, true);
  state = buyRes.state;

  // 4. Move troops right after buying
  const moveRes = moveArmy(state, 'eu', 'eu_west', 'eu_central', 1);
  assert.equal(moveRes.ok, true);
  state = moveRes.state;

  // 5. Ending turn resets cardDrawnThisTurn and auto-produces next turn
  state = startNextPlayerTurn(state);
  assert.equal(state.turn, 2);
  assert.equal(state.cardDrawnThisTurn, false);
});

test('cannot attack other playable factions until 4 neutral territories are conquered', () => {
  let state = createInitialGame('usa', 'standard', 99);

  assert.equal(isWorldWarUnlocked(state, 'usa'), false);
  assert.equal(canAttackTarget(state, 'usa', 'neutral').ok, true);
  assert.equal(canAttackTarget(state, 'usa', 'latam').ok, false);

  const blocked = attackTerritory(state, 'usa', 'usa_west', 'mexico', 3);
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason ?? '', /4 territorios/);

  const neutralAtk = attackTerritory(state, 'usa', 'usa_central', 'canada_west', 3);
  assert.equal(neutralAtk.ok, true);

  state.factions.usa.territoriesConquered = WORLD_WAR_THRESHOLD - 1;
  assert.equal(isWorldWarUnlocked(state, 'usa'), false);
  assert.equal(attackTerritory(state, 'usa', 'usa_west', 'mexico', 3).ok, false);

  state.factions.usa.territoriesConquered = WORLD_WAR_THRESHOLD;
  assert.equal(isWorldWarUnlocked(state, 'usa'), true);
  const worldWarAtk = attackTerritory(state, 'usa', 'usa_west', 'mexico', 3);
  assert.equal(worldWarAtk.ok, true);
});

test('mock deck has 4 cards and drawMockCard applies cleanly without negative resources', () => {
  assert.equal(MOCK_CARDS.length, 4);

  const state = createInitialGame('iran', 'standard', 1);
  state.factions.iran.resources = { money: 0, minerals: 0, oil: 0 };

  const seenIds = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const testState = { ...state, seed, cardDrawnThisTurn: false, lastCard: null };
    const res = drawMockCard(testState);
    assert.equal(res.ok, true);
    assert.ok(res.result);
    assert.equal(res.state.cardDrawnThisTurn, true);
    assert.ok(res.state.factions.iran.resources.money >= 0);
    assert.ok(res.state.factions.iran.resources.minerals >= 0);
    assert.ok(res.state.factions.iran.resources.oil >= 0);
    seenIds.add(res.result.card.id);

    assert.equal(drawMockCard(res.state).ok, false);
  }
  assert.equal(seenIds.size, 4, 'all 4 mock cards should be reachable');
});

test('AI turns execute cleanly and respect the neutral-only lock before 4 conquests', () => {
  let state = createInitialGame('usa', 'standard', 2027);
  state = startNextPlayerTurn(state);
  const beforeUsaRegions = getOwnedTerritories(state, 'usa').length;

  for (const ai of PLAYABLE_FACTION_IDS) {
    if (ai === 'usa') continue;
    state = runAiFactionTurn(state, ai);
    state.aiTurnInProgress = false;
  }

  assert.equal(getOwnedTerritories(state, 'usa').length, beforeUsaRegions);
  for (const t of Object.values(state.territories)) {
    assert.ok(t.armies >= 1, `${t.id} should keep >= 1 army`);
  }
});
