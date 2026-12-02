import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALITIES, REEF_HAZARDS, realNauticalMilesBetween } from '../src/data/worldData';
import { BOATS_CATALOG, getBoatById } from '../src/data/boatsData';
import {
  TRADE_PRODUCTS,
  CAREER_RANKS,
  CAREER_MEDALS,
  CAPTAIN_DISTINCTIONS,
} from '../src/data/economyData';
import { CAPTAINS_ROSTER } from '../src/captains/captainsData';
import {
  computeSailPropulsionFactor,
  sampleIslandTerrainHeight,
  stepBoatPhysics,
} from '../src/physics/boatPhysics';
import { createInitialNpcFleet, stepNpcNavigation } from '../src/ai/npcNavigation';
import { createInitialWeather, pickNextWeatherLevel, computeDayNightParams } from '../src/weather/weatherSystem';
import {
  buyCargoProduct,
  createInitialMarketStock,
  getPortProductPrice,
  sellCargoProduct,
} from '../src/economy/marketSystem';
import { evaluateEarnedMedals, generatePortMissions } from '../src/missions/missionManager';
import {
  createDefaultSave,
  exportSaveAsJson,
  importSaveFromJson,
  loadSaveFromStorage,
  LEGACY_BACKUP_KEY,
} from '../src/storage/saveManager';
import {
  getCaptainDifficultyTier,
  getDifficultyProfile,
  evaluateEarnedDistinctions,
} from '../src/difficulty/difficultySystem';
import { evaluateAssistanceQuotes, resolveDispatchOutcome } from '../src/rescue/rescueAI';
import { generateDistressEventFromFleet } from '../src/rescue/distressEventManager';
import { applyFieldRepairKit, buildIncident } from '../src/rescue/incidentManager';
import {
  applyRescueFailureConsequences,
  applyRescueSuccessRewards,
  buildShipwreckReport,
} from '../src/rescue/rescueRewards';
import { stepDistressTimer } from '../src/rescue/rescueMissionManager';
import { PlayerBoatState } from '../src/types/game';

test('World catalog contains exact 12 Haitian localities, 13 boats, 15 products, 7 ranks, 9 medals, 5 distinctions', () => {
  assert.equal(LOCALITIES.length, 12);
  const tortue = LOCALITIES.filter((l) => l.island === 'Île de la Tortue');
  const grandeTerre = LOCALITIES.filter((l) => l.island === 'Grande Terre');
  assert.equal(tortue.length, 6);
  assert.equal(grandeTerre.length, 6);

  assert.equal(BOATS_CATALOG.length, 13);
  assert.equal(TRADE_PRODUCTS.length, 15);
  assert.equal(CAREER_RANKS.length, 7);
  assert.equal(CAREER_MEDALS.length, 9);
  assert.equal(CAPTAIN_DISTINCTIONS.length, 5);

  for (const port of LOCALITIES) {
    const h = sampleIslandTerrainHeight(port.x, port.z);
    assert.ok(h < -0.2, `Port ${port.name} should have navigable water depth, got ${h}`);
  }

  const bt = LOCALITIES.find((l) => l.id === 'basse-terre')!;
  const pdp = LOCALITIES.find((l) => l.id === 'port-de-paix')!;
  const nm = realNauticalMilesBetween(bt.lat, bt.lon, pdp.lat, pdp.lon);
  assert.ok(nm > 3 && nm < 8, `Expected ~4.6 NM across Canal de la Tortue, got ${nm}`);
});

test('Experienced captains (Wildin, Willy, Dieudius) and SuperStars (Wadson, Walensky, Wilgens, Wilensky) are present and spawn at sea', () => {
  const names = CAPTAINS_ROSTER.map((c) => c.name);
  assert.ok(names.includes('Capitaine Wildin'));
  assert.ok(names.includes('Capitaine Willy'));
  assert.ok(names.includes('Capitaine Dieudius'));
  assert.ok(names.includes('Wadson'));
  assert.ok(names.includes('Walensky'));
  assert.ok(names.includes('Wilgens'));
  assert.ok(names.includes('Wilensky'));

  const fleet = createInitialNpcFleet('eleve');
  assert.ok(fleet.length >= 7);
  const startPositions = fleet.map((n) => ({ x: n.x, z: n.z }));
  stepNpcNavigation(fleet, { x: 0, z: 0 }, createInitialWeather('FAVORABLE'), 0.05, 10);
  const moved = fleet.some((n, i) => n.x !== startPositions[i].x || n.z !== startPositions[i].z);
  assert.equal(moved, true);
});

test('Voilier 2 retains superior wind propulsion across angles compared to standard Voilier 1', () => {
  const v1 = getBoatById('voilier-1');
  const v2 = getBoatById('voilier-2');
  assert.equal(v2.hasVoilier2WindUpgrade, true);
  assert.ok(v2.sailEfficiency > v1.sailEfficiency);

  const p1 = computeSailPropulsionFactor(0, -Math.PI * 0.65, 14, 1, v1);
  const p2 = computeSailPropulsionFactor(0, -Math.PI * 0.65, 14, 1, v2);
  assert.ok(p2 > p1 * 1.2, `Voilier 2 (${p2}) should outperform Voilier 1 (${p1}) under wind`);
});

test('Boat physics supports inertia, reverse steering, gradual brake, sail sheet/area (I/U & O/P), and reef bounce', () => {
  const boat = getBoatById('chaloupe-1');
  const weather = createInitialWeather('FAVORABLE');
  let state: PlayerBoatState = {
    boatId: boat.id,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    heading: 0,
    angularVelocity: 0,
    throttle: 0.8,
    rudder: 0,
    sailTrim: 0,
    sailSheetAngle: 0,
    speedKnots: 0,
    fuel: boat.maxFuel,
    hull: boat.maxHull,
    pitch: 0,
    roll: 0,
    heave: 0,
    isGrounded: false,
  };

  for (let i = 0; i < 30; i++) {
    state = stepBoatPhysics(state, boat, weather, { throttleDelta: 0, rudder: 0, sailTrimDelta: 0, cargoWeightKg: 100 }, 0.05, i * 0.05);
  }
  assert.ok(state.z < -2, 'Boat heading 0 should move north (-Z)');
  assert.ok(state.speedKnots > 3, 'Boat should build speed');
  assert.ok(state.fuel < boat.maxFuel, 'Motor boat should consume fuel');

  // Gradual braking slows without instant artificial stop on frame 1
  const braked1 = stepBoatPhysics(state, boat, weather, { throttleDelta: 0, rudder: 0, sailTrimDelta: 0, brake: true, cargoWeightKg: 100 }, 0.05, 2.0);
  assert.ok(braked1.speedKnots < state.speedKnots && braked1.speedKnots > 0.5, 'Brake should decelerate smoothly, not teleport speed to 0');

  // Sailboat O/P voilure & I/U sheet angle
  const sailBoat = getBoatById('voilier-2');
  const sailStart: PlayerBoatState = {
    ...state,
    boatId: sailBoat.id,
    throttle: 0,
    sailTrim: 0.5,
    sailSheetAngle: 0,
  };
  const sailAdjusted = stepBoatPhysics(
    sailStart,
    sailBoat,
    weather,
    { throttleDelta: 0, rudder: 0.5, sailTrimDelta: 1, sailSheetDelta: 1, cargoWeightKg: 0 },
    0.05,
    2.1
  );
  assert.ok(sailAdjusted.sailTrim > 0.5, 'O/P increases sail area');
  assert.ok(sailAdjusted.sailSheetAngle > 0, 'I/U trims sail sheet');

  // Reef collision keeps boat outside reef radius
  const reef = REEF_HAZARDS[0];
  const nearReef: PlayerBoatState = { ...state, x: reef.x + 1, z: reef.z + 1, vx: 6, vz: 0 };
  const pushed = stepBoatPhysics(nearReef, boat, weather, { throttleDelta: 0, rudder: 0, sailTrimDelta: 0, cargoWeightKg: 0 }, 0.05, 1);
  assert.equal(pushed.isGrounded, true);
  assert.ok(Math.hypot(pushed.x - reef.x, pushed.z - reef.z) >= reef.radius);
});

test('Weather transitions coherently and day/night lighting varies smoothly', () => {
  assert.notEqual(pickNextWeatherLevel('FAVORABLE', 0.99), 'DANGEREUX');
  const noon = computeDayNightParams(12.5, 'FAVORABLE');
  const night = computeDayNightParams(23.0, 'FAVORABLE');
  assert.equal(noon.isNight, false);
  assert.equal(night.isNight, true);
  assert.ok(noon.sunIntensity > night.sunIntensity);
  assert.ok(night.harborLightsIntensity > noon.harborLightsIntensity);
});

test('Market supply/demand pricing, cargo buy/sell, missions, and medals work end-to-end', () => {
  const save = createDefaultSave();
  const stock = createInitialMarketStock();
  const portA = LOCALITIES.find((l) => l.id === 'basse-terre')!;
  const portB = LOCALITIES.find((l) => l.id === 'port-de-paix')!;

  const fishAtBas = getPortProductPrice(portA, 'poisson', stock);
  const fishAtPdp = getPortProductPrice(portB, 'poisson', stock);
  assert.ok(fishAtPdp.sellPrice > fishAtBas.buyPrice, 'Arbitrage should be profitable from Basse-Terre to Port-de-Paix');

  const bought = buyCargoProduct(save.career, portA, 'poisson', 5, 550, stock);
  assert.equal(bought.ok, true);
  assert.equal(bought.career.cargo[0].quantity, 5);

  const sold = sellCargoProduct(bought.career, portB, 'poisson', 5, bought.marketStock);
  assert.equal(sold.ok, true);
  assert.ok(sold.profit > 0);
  assert.equal(sold.career.cargo.length, 0);

  const missions = generatePortMissions('port-de-paix', sold.career);
  assert.equal(missions.length, 5);
  assert.deepEqual(
    missions.map((m) => m.category),
    ['transport', 'transport', 'secours', 'peche', 'exploration']
  );

  const medals = evaluateEarnedMedals({
    ...sold.career,
    visitedPortIds: ['port-de-paix', 'basse-terre'],
    rescuesCount: 3,
  });
  assert.ok(medals.includes('medal-premiere-traversee'));
  assert.ok(medals.includes('medal-sauveteur'));
});

test('Progressive difficulty tiers and 5 Captain Distinctions scale with player career', () => {
  const save = createDefaultSave();
  assert.equal(getCaptainDifficultyTier(save.career), 'debutant');
  assert.equal(getCaptainDifficultyTier({ ...save.career, reputation: 150 }), 'intermediaire');
  assert.equal(getCaptainDifficultyTier({ ...save.career, reputation: 450 }), 'avance');
  assert.equal(getCaptainDifficultyTier({ ...save.career, reputation: 950 }), 'expert');

  const expertProfile = getDifficultyProfile('expert');
  assert.ok(expertProfile.rewardMultiplier > getDifficultyProfile('debutant').rewardMultiplier);

  const distinctions = evaluateEarnedDistinctions({
    ...save.career,
    cleanMissionsStreak: 4,
    rescuesCount: 6,
    totalDistanceNm: 45,
    visitedPortIds: LOCALITIES.slice(0, 8).map((l) => l.id),
    captainTrust: { 'cap-wildin': 45, 'cap-willy': 40, 'cap-dieudius': 50 },
    reputation: 450,
  });
  assert.equal(distinctions.length, 5);
});

test('Maritime assistance quotes reflect live NPC distance, busy refusals, and non-automatic storm failure rolls', () => {
  const fleet = createInitialNpcFleet('eleve');
  const weatherCalm = createInitialWeather('FAVORABLE');

  // Make Willy busy on mission -> must refuse non-advice assistance
  const willy = fleet.find((n) => n.id === 'cap-willy')!;
  willy.state = 'rescue-intercept';
  willy.isBusyOnMission = true;

  const quotes = evaluateAssistanceQuotes(fleet, { x: 0, z: 20 }, weatherCalm, 'remorquage');
  const qWilly = quotes.find((q) => q.captainId === 'cap-willy')!;
  const qWildin = quotes.find((q) => q.captainId === 'cap-wildin')!;
  assert.equal(qWilly.available, false);
  assert.ok(qWilly.unavailableReason && qWilly.unavailableReason.length > 5);
  assert.equal(qWildin.available, true);
  assert.ok(qWildin.costGourdes > 0 && qWildin.successChancePct > 40);

  // Outcome roll can fail when random sample exceeds success chance
  const failOutcome = resolveDispatchOutcome(qWildin, 0.99);
  assert.equal(failOutcome.succeeded, false);
  const okOutcome = resolveDispatchOutcome(qWildin, 0.1);
  assert.equal(okOutcome.succeeded, true);
});

test('VHF distress events, field repair kits, rescue rewards/consequences, and ShipwreckReport work cohesively', () => {
  const fleet = createInitialNpcFleet('eleve');
  const weather = createInitialWeather('DÉFAVORABLE');
  const event = generateDistressEventFromFleet(fleet, weather, 'avance', 'pointe-macon', 0.2);
  assert.ok(event);
  assert.equal(event.localityName, 'Pointe-Maçon');
  assert.ok(event.peopleOnBoard >= 4);

  const timerRes = stepDistressTimer(event, 10);
  assert.ok(timerRes.next.timeRemainingSec < event.timeRemainingSec);

  const save = createDefaultSave();
  const rewarded = applyRescueSuccessRewards(save.career, event);
  assert.equal(rewarded.rescuesCount, 1);
  assert.ok(rewarded.gourdes > save.career.gourdes);

  const penalized = applyRescueFailureConsequences(rewarded, event, 15);
  assert.equal(penalized.failedRescuesCount, 1);
  assert.equal(penalized.reputation, rewarded.reputation - 15);

  // Repair kit resolves active incident and boosts hull
  const boat = getBoatById('chaloupe-1');
  const inc = buildIncident('voie-eau', 20);
  const brokenBoat: PlayerBoatState = {
    boatId: boat.id,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    heading: 0,
    angularVelocity: 0,
    throttle: 0,
    rudder: 0,
    sailTrim: 0,
    sailSheetAngle: 0,
    speedKnots: 0,
    fuel: 60,
    hull: 40,
    pitch: 0,
    roll: 0,
    heave: 0,
    isGrounded: false,
  };
  const fixed = applyFieldRepairKit(brokenBoat, boat, inc);
  assert.equal(fixed.repaired, true);
  assert.equal(fixed.nextIncident, null);
  assert.ok(fixed.nextPlayer.hull > brokenBoat.hull);

  // Shipwreck report retains permanent career progress (visited ports & boats)
  const { report, nextCareer } = buildShipwreckReport(
    { ...rewarded, visitedPortIds: ['port-de-paix', 'basse-terre', 'cayonne'] },
    'Voie d’eau non colmatée',
    'La cale a pris trop d’eau.',
    'DANGEREUX',
    0,
    12
  );
  assert.ok(report.preventionAdvice.length >= 1);
  assert.equal(nextCareer.visitedPortIds.length, 3);
  assert.equal(nextCareer.ownedBoatIds.length, save.career.ownedBoatIds.length);
});

test('Save export/import (including activeDistress) and non-destructive legacy migration preserve original data', () => {
  const save = createDefaultSave();
  const fleet = createInitialNpcFleet('eleve');
  const distress = generateDistressEventFromFleet(fleet, createInitialWeather('VARIABLE'), 'debutant', 'pointe-macon');
  save.career.gourdes = 9876;
  save.activeDistress = distress;

  const json = exportSaveAsJson(save);
  const imported = importSaveFromJson(json);
  assert.equal(imported.ok, true);
  assert.equal(imported.save?.career.gourdes, 9876);
  assert.equal(imported.save?.activeDistress?.localityName, 'Pointe-Maçon');

  const store = new Map<string, string>();
  const legacyRaw = JSON.stringify({ captainName: 'Jean-Baptiste', argent: 7777, xp: 210, activeBoatId: 'voilier-2' });
  store.set('totinav_save', legacyRaw);
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const loaded = loadSaveFromStorage(mockStorage);
  assert.equal(loaded.save.version, '6.6.6');
  assert.equal(loaded.save.career.captainName, 'Jean-Baptiste');
  assert.equal(loaded.save.career.gourdes, 7777);
  assert.equal(loaded.save.career.activeBoatId, 'voilier-2');
  assert.equal(store.get('totinav_save'), legacyRaw, 'Original legacy save must never be erased');
  assert.equal(store.get(LEGACY_BACKUP_KEY), legacyRaw, 'Backup of legacy save must be saved');
});
