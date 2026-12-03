import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRANDE_TERRE_LOCALITIES,
  LOCALITIES,
  REEF_HAZARDS,
  TORTUGA_LOCALITIES,
  realNauticalMilesBetween,
  resolvePortIdAlias,
} from '../src/data/worldData';
import { BOATS_CATALOG, getBoatById } from '../src/data/boatsData';
import {
  TRADE_PRODUCTS,
  CAREER_RANKS,
  CAREER_MEDALS,
  CAPTAIN_DISTINCTIONS,
} from '../src/data/economyData';
import { CAPTAINS_ROSTER } from '../src/captains/captainsData';
import {
  CAREER_LEVELS,
  awardCareerXp,
  getCareerLevelForXp,
  getCareerXpProgressPct,
} from '../src/difficulty/careerProgression';
import { getBoatUnlockStatuses, getVesselHealth, updateVesselHealth } from '../src/boats/boatFleetManager';
import { computeCargoVisualLayout } from '../src/boats/CargoVisualSystem';
import { startLoadingProcess, startUnloadingProcess, stepLoadingProcess } from '../src/boats/LoadingSystem';
import { canVesselDockAtPort } from '../src/ports/dockingManager';
import {
  computeSailPropulsionFactor,
  sampleIslandTerrainHeight,
  sampleOceanHeight,
  stepBoatPhysics,
} from '../src/physics/boatPhysics';
import {
  computeMissionGuidance,
  computeSafeMaritimeRoute,
  evaluateDockingApproach,
  evaluatePreDepartureCheck,
  segmentClearsLandAndReefs,
} from '../src/navigation/maritimeRouting';
import { getUiDict } from '../src/i18n/translations';
import { createInitialNpcFleet, stepNpcNavigation } from '../src/ai/npcNavigation';
import { createInitialWeather, pickNextWeatherLevel, computeDayNightParams } from '../src/weather/weatherSystem';
import { canFitCargoInBoat, getTotalCargoVolumeM3, getTotalCargoWeightKg } from '../src/economy/cargoManager';
import { applyExpense, applyRevenue, getFinancialSummary } from '../src/economy/maritimeEconomy';
import {
  buyCargoProduct,
  createInitialMarketStock,
  getPortProductPrice,
  sellCargoProduct,
} from '../src/economy/marketSystem';
import {
  deliverClientStopAtPort,
  generateCommercialOrders,
  getDeliverableStopsAtPort,
  loadCommercialOrderIntoCargo,
  validateOrderAcceptance,
} from '../src/missions/commercialMissionManager';
import { createStarterCrossingMission, evaluateEarnedMedals, generatePortMissions } from '../src/missions/missionManager';
import { validateAndResolvePortArrival } from '../src/missions/arrivalValidation';
import {
  evaluateAutoDockingTrigger,
  getAutoDockTargetPortIds,
  getPortBerthPose,
} from '../src/ports/autoDockingManager';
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
import { CommercialOrder, PlayerBoatState } from '../src/types/game';

function makeBaseBoatState(boatId = 'chaloupe-1'): PlayerBoatState {
  const boat = getBoatById(boatId);
  return {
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
    fuel: boat.maxFuel,
    hull: boat.maxHull,
    pitch: 0,
    roll: 0,
    heave: 0,
    draftSink: 0,
    isGrounded: false,
  };
}

test('32 distinct Haitian localities (20 Tortuga E->W + 12 Grande Terre W->E), 19 boats, 32 products (5 categories), 15 levels', () => {
  assert.equal(LOCALITIES.length, 32);
  assert.equal(TORTUGA_LOCALITIES.length, 20);
  assert.equal(GRANDE_TERRE_LOCALITIES.length, 12);

  // Verify strict East -> West order for Tortuga (descending x)
  assert.equal(TORTUGA_LOCALITIES[0].name, "Tête-de-l'Île");
  assert.equal(TORTUGA_LOCALITIES[TORTUGA_LOCALITIES.length - 1].name, 'Pointe-Ouest');
  for (let i = 1; i < TORTUGA_LOCALITIES.length; i++) {
    assert.ok(
      TORTUGA_LOCALITIES[i].x < TORTUGA_LOCALITIES[i - 1].x,
      `Tortuga point ${TORTUGA_LOCALITIES[i].name} must be west of ${TORTUGA_LOCALITIES[i - 1].name}`
    );
  }

  // Verify strict West -> East order for Grande Terre (ascending x)
  assert.equal(GRANDE_TERRE_LOCALITIES[0].name, 'Môle-Saint-Nicolas');
  assert.equal(GRANDE_TERRE_LOCALITIES[GRANDE_TERRE_LOCALITIES.length - 1].name, 'Cap-Haïtien');
  for (let i = 1; i < GRANDE_TERRE_LOCALITIES.length; i++) {
    assert.ok(
      GRANDE_TERRE_LOCALITIES[i].x > GRANDE_TERRE_LOCALITIES[i - 1].x,
      `Grande Terre port ${GRANDE_TERRE_LOCALITIES[i].name} must be east of ${GRANDE_TERRE_LOCALITIES[i - 1].name}`
    );
  }

  assert.equal(BOATS_CATALOG.length, 19);
  assert.equal(TRADE_PRODUCTS.length, 32);
  const groups = new Set(TRADE_PRODUCTS.map((p) => p.catalogGroup));
  assert.deepEqual(
    ['Alimentaires', 'Cosmétiques', 'Matériaux', 'Commerciaux', 'Agricoles'].every((g) => groups.has(g as never)),
    true
  );

  assert.equal(CAREER_LEVELS.length, 15);
  assert.equal(CAREER_RANKS.length, 15);
  assert.equal(CAREER_LEVELS[0].title, 'Apprenti marin');
  assert.equal(CAREER_LEVELS[14].title, 'Légende maritime');
  assert.equal(CAREER_MEDALS.length, 10);
  assert.equal(CAPTAIN_DISTINCTIONS.length, 5);

  const bt = LOCALITIES.find((l) => l.id === 'basse-terre')!;
  const pdp = LOCALITIES.find((l) => l.id === 'port-de-paix')!;
  const nm = realNauticalMilesBetween(bt.lat, bt.lon, pdp.lat, pdp.lon);
  assert.ok(nm > 3 && nm < 8, `Expected ~4.6 NM across Canal de la Tortue, got ${nm}`);
});

test('ALL 32 ports have verified navigable water depth and collision-free routes before route generation', () => {
  const bt = LOCALITIES.find((l) => l.id === 'basse-terre')!;
  const pdp = LOCALITIES.find((l) => l.id === 'port-de-paix')!;

  for (const port of LOCALITIES) {
    const h = sampleIslandTerrainHeight(port.x, port.z);
    assert.ok(h < -0.2, `Port ${port.name} (${port.x}, ${port.z}) should have navigable water depth, got ${h}`);

    if (port.id !== bt.id) {
      const r1 = computeSafeMaritimeRoute(
        { x: bt.x, z: bt.z, label: bt.name },
        { x: port.x, z: port.z, label: port.name, portId: port.id }
      );
      assert.ok(r1.waypoints.length >= 2);
      for (let i = 1; i < r1.waypoints.length; i++) {
        const a = r1.waypoints[i - 1];
        const b = r1.waypoints[i];
        assert.equal(
          segmentClearsLandAndReefs(a.x, a.z, b.x, b.z, REEF_HAZARDS, 4),
          true,
          `Route Basse-Terre -> ${port.name} segment (${a.x},${a.z})->(${b.x},${b.z}) must clear land/reefs`
        );
      }
    }

    if (port.id !== pdp.id) {
      const r2 = computeSafeMaritimeRoute(
        { x: pdp.x, z: pdp.z, label: pdp.name },
        { x: port.x, z: port.z, label: port.name, portId: port.id }
      );
      assert.ok(r2.waypoints.length >= 2);
      for (let i = 1; i < r2.waypoints.length; i++) {
        const a = r2.waypoints[i - 1];
        const b = r2.waypoints[i];
        assert.equal(
          segmentClearsLandAndReefs(a.x, a.z, b.x, b.z, REEF_HAZARDS, 4),
          true,
          `Route Port-de-Paix -> ${port.name} segment (${a.x},${a.z})->(${b.x},${b.z}) must clear land/reefs`
        );
      }
    }
  }
});

test('Player starts at Basse-Terre with starter mission Basse-Terre -> Port-de-Paix and Level 1 Apprenti marin', () => {
  const save = createDefaultSave();
  const bt = LOCALITIES.find((l) => l.id === 'basse-terre')!;
  assert.ok(Math.hypot(save.playerPos.x - bt.x, save.playerPos.z - bt.z) < 25, 'Default spawn should be at Basse-Terre');
  assert.ok(save.career.visitedPortIds.includes('basse-terre'));
  assert.equal(save.career.careerLevel, 1);
  assert.equal(save.career.xp, 0);

  const starter = createStarterCrossingMission('basse-terre');
  assert.equal(starter.originPortId, 'basse-terre');
  assert.equal(starter.targetPortId, 'port-de-paix');
});

test('Port Categories A/B/C enforce vessel size & draft docking restrictions', () => {
  const catAPort = LOCALITIES.find((l) => l.portCategory === 'A')!;
  const catBPort = LOCALITIES.find((l) => l.portCategory === 'B')!;
  const catCPort = LOCALITIES.find((l) => l.portCategory === 'C')!;

  const smallBoat = getBoatById('chaloupe-1');
  const medBoat = getBoatById('transport-commercial-1');
  const heavyShip = getBoatById('grand-navire-fret-1');

  assert.equal(canVesselDockAtPort(smallBoat, catAPort).allowed, true);
  assert.equal(canVesselDockAtPort(smallBoat, catBPort).allowed, true);
  assert.equal(canVesselDockAtPort(smallBoat, catCPort).allowed, true);

  assert.equal(canVesselDockAtPort(medBoat, catAPort).allowed, false);
  assert.equal(canVesselDockAtPort(medBoat, catBPort).allowed, true);
  assert.equal(canVesselDockAtPort(medBoat, catCPort).allowed, true);

  assert.equal(canVesselDockAtPort(heavyShip, catAPort).allowed, false);
  assert.equal(canVesselDockAtPort(heavyShip, catBPort).allowed, false);
  assert.equal(canVesselDockAtPort(heavyShip, catCPort).allowed, true);

  const blockedEval = evaluateDockingApproach(catAPort.x + 2, catAPort.z + 2, 2.0, 0, catAPort, heavyShip);
  assert.ok(blockedEval);
  assert.equal(blockedEval.vesselSizeAllowed, false);
  assert.equal(blockedEval.canDockNow, false);
});

test('Commercial orders enforce cargo kg/m3 capacity, port compatibility, and multi-client partial unloading', () => {
  const save = createDefaultSave();
  const boat = getBoatById('transport-commercial-1');
  const career = { ...save.career, careerLevel: 5, xp: 1100, activeBoatId: boat.id };

  const orders = generateCommercialOrders('basse-terre', career, boat);
  assert.ok(orders.length >= 3);
  const multi = orders.find((o) => o.isMultiClient && o.stops.length >= 2)!;
  assert.ok(multi, 'Multi-client order should be generated');

  // Verify validation succeeds for compatible medium boat
  const okCheck = validateOrderAcceptance(multi, boat, career);
  assert.equal(okCheck.ok, true);

  // Verify overloaded cargo blocks acceptance
  const overloadedCareer = {
    ...career,
    cargo: [{ productId: 'ciment', quantity: 80, avgPurchasePrice: 500 }],
  };
  const failFit = validateOrderAcceptance(multi, boat, overloadedCareer);
  assert.equal(failFit.ok, false);

  // Load multi-client order -> delivers ONLY client 1 at stop 1, keeping stop 2 cargo onboard
  const loaded = loadCommercialOrderIntoCargo(career, multi);
  const stop1 = multi.stops[0];
  const stop2 = multi.stops[1];
  assert.ok(loaded.cargo.some((c) => c.clientName === stop1.clientName));
  assert.ok(loaded.cargo.some((c) => c.clientName === stop2.clientName));

  const deliverablesAtStop1 = getDeliverableStopsAtPort(loaded, stop1.destinationPortId);
  assert.ok(deliverablesAtStop1.some((d) => d.stop.stopId === stop1.stopId));

  const afterStop1 = deliverClientStopAtPort(loaded, stop1.destinationPortId, multi.id, stop1.stopId);
  assert.equal(afterStop1.ok, true);
  assert.equal(afterStop1.orderCompleted, false);
  assert.ok(!afterStop1.career.cargo.some((c) => c.destinationPortId === stop1.destinationPortId && c.clientName === stop1.clientName));
  assert.ok(afterStop1.career.cargo.some((c) => c.destinationPortId === stop2.destinationPortId && c.clientName === stop2.clientName));

  const afterStop2 = deliverClientStopAtPort(afterStop1.career, stop2.destinationPortId, multi.id, stop2.stopId);
  assert.equal(afterStop2.ok, true);
  assert.equal(afterStop2.orderCompleted, true);
  assert.equal(afterStop2.career.cargo.length, 0);
  assert.ok(afterStop2.career.xp > career.xp);
});

test('3D CargoVisualSystem shows 0 meshes when empty and keeps loaded cargo strictly inside cargoHoldBounds', () => {
  const boat = getBoatById('cargo-cotier-1');
  const emptyLayout = computeCargoVisualLayout([], boat.cargoHoldBounds, 1);
  assert.equal(emptyLayout.length, 0, 'Empty boat deck must have 0 visible cargo blocks');

  const cargo = [
    { productId: 'riz', quantity: 10, avgPurchasePrice: 1100 },
    { productId: 'fer-construction', quantity: 6, avgPurchasePrice: 950 },
    { productId: 'cosmetiques', quantity: 8, avgPurchasePrice: 680 },
  ];
  const fullLayout = computeCargoVisualLayout(cargo, boat.cargoHoldBounds, 1);
  assert.ok(fullLayout.length > 0);
  for (const block of fullLayout) {
    assert.ok(Math.abs(block.x) + block.w * 0.5 <= boat.cargoHoldBounds.width * 0.55);
    assert.ok(Math.abs(block.z - boat.cargoHoldBounds.centerZ) + block.d * 0.5 <= boat.cargoHoldBounds.length * 0.55);
    assert.ok(block.y >= boat.cargoHoldBounds.deckY);
    assert.ok(block.y + block.h * 0.5 <= boat.cargoHoldBounds.deckY + boat.cargoHoldBounds.maxHeight + 0.1);
  }
});

test('LoadingSystem state machine advances loading and unloading progressively from 0 to 100%', () => {
  const dummyOrder: CommercialOrder = {
    id: 'ord-test',
    title: 'Test Livraison',
    originPortId: 'basse-terre',
    originPortName: 'Basse-Terre',
    stops: [
      {
        stopId: 's1',
        clientId: 'c1',
        clientName: 'Client A',
        destinationPortId: 'port-de-paix',
        destinationPortName: 'Port-de-Paix',
        items: [{ productId: 'riz', quantity: 4 }],
        payoutGourdes: 800,
        delivered: false,
      },
    ],
    isMultiClient: false,
    requiredLevel: 1,
    totalWeightKg: 200,
    totalVolumeM3: 0.4,
    estimatedFuelCost: 80,
    estimatedPortFees: 90,
    totalRewardGourdes: 800,
    rewardXp: 90,
    rewardRep: 20,
    elapsedSec: 0,
    status: 'available',
    loadedAtOrigin: false,
    riskLabel: 'Standard',
  };

  let proc = startLoadingProcess(dummyOrder, 'basse-terre');
  assert.equal(proc.active, true);
  assert.ok(proc.progress < 0.2);

  for (let i = 0; i < 30; i++) {
    proc = stepLoadingProcess(proc, 0.1, 2.0);
  }
  assert.equal(proc.active, false);
  assert.equal(proc.progress, 1);
  assert.equal(proc.completedItems, proc.totalItems);

  let unload = startUnloadingProcess('ord-test', 'port-de-paix', 'Client A', 4);
  assert.equal(unload.mode, 'unloading');
  for (let i = 0; i < 25; i++) unload = stepLoadingProcess(unload, 0.1, 2.0);
  assert.equal(unload.active, false);
});

test('Career progression (15 levels), boat fleet unlocks, per-vessel health, and financial ledger operate cohesively', () => {
  const save = createDefaultSave();
  assert.equal(getCareerLevelForXp(0).level, 1);
  assert.equal(getCareerLevelForXp(14500).level, 15);
  assert.ok(getCareerXpProgressPct(75) > 0 && getCareerXpProgressPct(75) < 100);

  const xpUp = awardCareerXp(save.career, 1600);
  assert.equal(xpUp.leveledUp, true);
  assert.equal(xpUp.newLevel.level, 6);

  const fleet = getBoatUnlockStatuses({ ...xpUp.career, gourdes: 200000 });
  const grandShip = fleet.find((f) => f.boat.id === 'grand-navire-fret-1')!;
  assert.equal(grandShip.unlockedByLevel, false);

  const healthUpdated = updateVesselHealth(save.career, 'chaloupe-1', 60, 45);
  assert.equal(getVesselHealth(healthUpdated, 'chaloupe-1').hull, 60);

  let ledgerCareer = applyRevenue(save.career, 'revenue', 2400, 'Contrat Port-de-Paix', 'ord-1');
  const fuelExp = applyExpense(ledgerCareer, 'fuel', 320, 'Plein carburant');
  assert.equal(fuelExp.ok, true);
  ledgerCareer = applyExpense(fuelExp.career, 'port-fee', 150, 'Taxe portuaire').career;
  const summary = getFinancialSummary(ledgerCareer);
  assert.equal(summary.totalIncome, 2400);
  assert.equal(summary.fuelExpenses, 320);
  assert.equal(summary.portFeeExpenses, 150);
  assert.equal(summary.netBalance, 2400 - 470);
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

test('Boat physics supports cargo weight/volume sinkage, waveResistance, gradual brake, sail trim, and reef bounce', () => {
  const boat = getBoatById('chaloupe-1');
  const weather = createInitialWeather('FAVORABLE');
  let state: PlayerBoatState = { ...makeBaseBoatState(boat.id), throttle: 0.8 };

  for (let i = 0; i < 30; i++) {
    state = stepBoatPhysics(
      state,
      boat,
      weather,
      { throttleDelta: 0, rudder: 0, sailTrimDelta: 0, cargoWeightKg: 100, cargoVolumeM3: 0.5 },
      0.05,
      i * 0.05
    );
  }
  assert.ok(state.z < -2, 'Boat heading 0 should move north (-Z)');
  assert.ok(state.speedKnots > 3, 'Boat should build speed');
  assert.ok(state.fuel < boat.maxFuel, 'Motor boat should consume fuel');
  assert.ok(state.draftSink > 0, 'Cargo weight should increase draftSink');

  // Heavy cargo slows acceleration compared to empty hold
  let emptyState = { ...makeBaseBoatState('cargo-cotier-1'), throttle: 1 };
  let heavyState = { ...makeBaseBoatState('cargo-cotier-1'), throttle: 1 };
  const cargoShip = getBoatById('cargo-cotier-1');
  for (let i = 0; i < 20; i++) {
    emptyState = stepBoatPhysics(emptyState, cargoShip, weather, { throttleDelta: 0, rudder: 0, sailTrimDelta: 0, cargoWeightKg: 0, cargoVolumeM3: 0 }, 0.05, i * 0.05);
    heavyState = stepBoatPhysics(heavyState, cargoShip, weather, { throttleDelta: 0, rudder: 0, sailTrimDelta: 0, cargoWeightKg: cargoShip.cargoCapacityKg, cargoVolumeM3: cargoShip.cargoVolumeM3 }, 0.05, i * 0.05);
  }
  assert.ok(emptyState.speedKnots > heavyState.speedKnots, 'Loaded cargo should reduce acceleration/speed');
  assert.ok(heavyState.draftSink > emptyState.draftSink, 'Loaded cargo should sink hull further into water');

  // Gradual braking slows without instant artificial stop on frame 1
  const braked1 = stepBoatPhysics(state, boat, weather, { throttleDelta: 0, rudder: 0, sailTrimDelta: 0, brake: true, cargoWeightKg: 100 }, 0.05, 2.0);
  assert.ok(braked1.speedKnots < state.speedKnots && braked1.speedKnots > 0.5);

  // Sailboat O/P voilure & I/U sheet angle
  const sailBoat = getBoatById('voilier-2');
  const sailStart: PlayerBoatState = { ...state, boatId: sailBoat.id, throttle: 0, sailTrim: 0.5, sailSheetAngle: 0 };
  const sailAdjusted = stepBoatPhysics(
    sailStart,
    sailBoat,
    weather,
    { throttleDelta: 0, rudder: 0.5, sailTrimDelta: 1, sailSheetDelta: 1, cargoWeightKg: 0 },
    0.05,
    2.1
  );
  assert.ok(sailAdjusted.sailTrim > 0.5);
  assert.ok(sailAdjusted.sailSheetAngle > 0);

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

test('Market supply/demand pricing, cargo kg+m3 buy/sell, classic missions, and medals work end-to-end', () => {
  const save = createDefaultSave();
  const stock = createInitialMarketStock();
  const portA = LOCALITIES.find((l) => l.id === 'basse-terre')!;
  const portB = LOCALITIES.find((l) => l.id === 'port-de-paix')!;

  const fishAtBas = getPortProductPrice(portA, 'poisson', stock);
  const fishAtPdp = getPortProductPrice(portB, 'poisson', stock);
  assert.ok(fishAtPdp.sellPrice > fishAtBas.buyPrice);

  const bought = buyCargoProduct(save.career, portA, 'poisson', 5, 550, stock, 2.2);
  assert.equal(bought.ok, true);
  assert.equal(bought.career.cargo[0].quantity, 5);
  assert.ok(getTotalCargoWeightKg(bought.career.cargo) > 0);
  assert.ok(getTotalCargoVolumeM3(bought.career.cargo) > 0);

  // Volume capacity check rejects excessive volume
  const smallBoat = getBoatById('pirogue-1');
  assert.equal(canFitCargoInBoat([], 50, smallBoat.cargoVolumeM3 + 2, smallBoat).ok, false);

  const sold = sellCargoProduct(bought.career, portB, 'poisson', 5, bought.marketStock);
  assert.equal(sold.ok, true);
  assert.ok(sold.profit > 0);
  assert.equal(sold.career.cargo.length, 0);

  const missions = generatePortMissions('port-de-paix', sold.career);
  assert.equal(missions.length, 5);
  assert.deepEqual(missions.map((m) => m.category), ['transport', 'transport', 'secours', 'peche', 'exploration']);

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

test('Maritime assistance quotes reflect live NPC distance, busy refusals, and storm failure rolls', () => {
  const fleet = createInitialNpcFleet('eleve');
  const weatherCalm = createInitialWeather('FAVORABLE');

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

  assert.equal(resolveDispatchOutcome(qWildin, 0.99).succeeded, false);
  assert.equal(resolveDispatchOutcome(qWildin, 0.1).succeeded, true);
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

  const boat = getBoatById('chaloupe-1');
  const inc = buildIncident('voie-eau', 20);
  const brokenBoat: PlayerBoatState = { ...makeBaseBoatState(boat.id), fuel: 60, hull: 40 };
  const fixed = applyFieldRepairKit(brokenBoat, boat, inc);
  assert.equal(fixed.repaired, true);
  assert.equal(fixed.nextIncident, null);
  assert.ok(fixed.nextPlayer.hull > brokenBoat.hull);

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

test('Save export/import, legacy port aliases (mahe/la-pointe), and non-destructive migration preserve original data', () => {
  assert.equal(resolvePortIdAlias('mahe'), 'grand-mahe');
  assert.equal(resolvePortIdAlias('la-pointe'), 'saint-louis-du-nord');

  const save = createDefaultSave();
  const fleet = createInitialNpcFleet('eleve');
  const distress = generateDistressEventFromFleet(fleet, createInitialWeather('VARIABLE'), 'debutant', 'pointe-macon');
  save.career.gourdes = 9876;
  save.career.xp = 850;
  save.career.careerLevel = 4;
  save.activeDistress = distress;

  const json = exportSaveAsJson(save);
  const imported = importSaveFromJson(json);
  assert.equal(imported.ok, true);
  assert.equal(imported.save?.career.gourdes, 9876);
  assert.equal(imported.save?.career.xp, 850);
  assert.equal(imported.save?.activeDistress?.localityName, 'Pointe-Maçon');

  const store = new Map<string, string>();
  const legacyRaw = JSON.stringify({
    captainName: 'Jean-Baptiste',
    argent: 7777,
    xp: 420,
    activeBoatId: 'voilier-2',
    visitedPortIds: ['mahe', 'la-pointe', 'basse-terre'],
  });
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
  assert.equal(loaded.save.career.profileCreated, true);
  assert.ok(loaded.save.career.visitedPortIds.includes('grand-mahe'));
  assert.ok(loaded.save.career.visitedPortIds.includes('saint-louis-du-nord'));
  assert.equal(store.get('totinav_save'), legacyRaw, 'Original legacy save must never be erased');
  assert.equal(store.get(LEGACY_BACKUP_KEY), legacyRaw, 'Backup of legacy save must be saved');
});

test('Bilingual FR/HT dictionaries, docking speed rules, pre-departure check, wave scaling, and beginner assist', () => {
  const fr = getUiDict('fr');
  const ht = getUiDict('ht');
  assert.ok(fr.welcomeTitle.includes('TÒTINAV'));
  assert.ok(ht.createProfileBtn.length > 5);

  const pdp = LOCALITIES.find((l) => l.id === 'port-de-paix')!;
  const dockTooFast = evaluateDockingApproach(pdp.x + 5, pdp.z - 5, 14, 0, pdp);
  assert.ok(dockTooFast);
  assert.equal(dockTooFast.tooFast, true);
  assert.equal(dockTooFast.canDockNow, false);

  const dockSafe = evaluateDockingApproach(pdp.x + 5, pdp.z - 5, 3.2, 0, pdp);
  assert.ok(dockSafe);
  assert.equal(dockSafe.tooFast, false);
  assert.equal(dockSafe.canDockNow, true);

  const boat = getBoatById('chaloupe-1');
  const storm = createInitialWeather('DANGEREUX');
  const unsafeCheck = evaluatePreDepartureCheck({
    boat,
    hull: boat.maxHull * 0.4,
    fuel: boat.maxFuel * 0.12,
    cargoWeightKg: boat.cargoCapacityKg,
    cargoVolumeM3: boat.cargoVolumeM3,
    repairKits: 0,
    hasInsurance: false,
    weather: storm,
  });
  assert.equal(unsafeCheck.departureRisk, 'risqué');
  assert.ok(unsafeCheck.warnings.length >= 3);

  const bt = LOCALITIES.find((l) => l.id === 'basse-terre')!;
  const starter = createStarterCrossingMission('basse-terre');
  const guidance = computeMissionGuidance({
    playerX: bt.x,
    playerZ: bt.z,
    headingRad: 0,
    speedKnots: 6,
    fuel: 80,
    maxFuel: 100,
    cargoWeightKg: 100,
    maxCargoKg: 500,
    weather: storm,
    activeMissions: [starter],
    activeDistress: null,
    selectedTargetPortId: null,
    nearestPort: bt,
  });
  assert.equal(guidance.dangerLevel, 'danger');
  assert.ok(guidance.remainingDistanceNm > 0);

  let maxCalm = 0;
  let maxStorm = 0;
  for (let t = 0; t < 6; t += 0.2) {
    maxCalm = Math.max(maxCalm, Math.abs(sampleOceanHeight(15, -20, t, 0.5)));
    maxStorm = Math.max(maxStorm, Math.abs(sampleOceanHeight(15, -20, t, 3.0)));
  }
  assert.ok(maxStorm > maxCalm * 3.2);

  const calmWeather = createInitialWeather('FAVORABLE');
  const baseState: PlayerBoatState = { ...makeBaseBoatState(boat.id), vz: -6, throttle: 0.6, speedKnots: 8 };
  const assisted = stepBoatPhysics(
    baseState,
    boat,
    calmWeather,
    {
      throttleDelta: 0,
      rudder: 0,
      sailTrimDelta: 0,
      cargoWeightKg: 0,
      beginnerAssist: true,
      assistTargetAngle: 0.5,
    },
    0.05,
    1.0
  );
  assert.ok(Math.abs(assisted.rudder) > 0);
});

test('Automatic docking triggers only when approaching a target port toward its quay (no lateral pass-by or departure loop)', () => {
  const pdp = LOCALITIES.find((l) => l.id === 'port-de-paix')!;
  const bt = LOCALITIES.find((l) => l.id === 'basse-terre')!;
  const smallBoat = getBoatById('chaloupe-1');
  const heavyShip = getBoatById('grand-navire-fret-1');
  const save = createDefaultSave();
  const starter = { ...createStarterCrossingMission('basse-terre'), status: 'active' as const };
  const careerWithStarter = { ...save.career, activeMissions: [starter] };

  const targets = getAutoDockTargetPortIds(careerWithStarter, null, null);
  assert.deepEqual(targets, ['port-de-paix']);

  const berth = getPortBerthPose(pdp);
  // Position boat 4 units outside berth facing directly toward the berth
  const approachDx = berth.berthX - pdp.x;
  const approachDz = berth.berthZ - pdp.z;
  const norm = Math.max(0.001, Math.hypot(approachDx, approachDz));
  const startX = berth.berthX + (approachDx / norm) * 4;
  const startZ = berth.berthZ + (approachDz / norm) * 4;
  const toBerthX = (berth.berthX - startX) / 4;
  const toBerthZ = (berth.berthZ - startZ) / 4;
  const headingToBerth = Math.atan2(toBerthX, -toBerthZ);

  const triggered = evaluateAutoDockingTrigger({
    playerX: startX,
    playerZ: startZ,
    vx: toBerthX * 4,
    vz: toBerthZ * 4,
    headingRad: headingToBerth,
    speedKnots: 6,
    port: pdp,
    boat: smallBoat,
    targetPortIds: targets,
  });
  assert.equal(triggered.shouldTrigger, true);

  // Passing laterally sideways (perpendicular velocity & bow) should NOT trigger
  const passingSideways = evaluateAutoDockingTrigger({
    playerX: startX,
    playerZ: startZ,
    vx: -toBerthZ * 6,
    vz: toBerthX * 6,
    headingRad: headingToBerth + Math.PI * 0.55,
    speedKnots: 9,
    port: pdp,
    boat: smallBoat,
    targetPortIds: targets,
  });
  assert.equal(passingSideways.shouldTrigger, false);
  assert.equal(passingSideways.reason, 'passing-by');

  // Non-destination port should NOT trigger
  const wrongPort = evaluateAutoDockingTrigger({
    playerX: bt.x,
    playerZ: bt.z,
    vx: 0,
    vz: 3,
    headingRad: Math.PI,
    speedKnots: 5,
    port: bt,
    boat: smallBoat,
    targetPortIds: targets,
  });
  assert.equal(wrongPort.shouldTrigger, false);
  assert.equal(wrongPort.reason, 'not-destination');

  // Cooldown port prevents immediate re-dock right after departing
  const cooldownBlocked = evaluateAutoDockingTrigger({
    playerX: startX,
    playerZ: startZ,
    vx: toBerthX * 4,
    vz: toBerthZ * 4,
    headingRad: headingToBerth,
    speedKnots: 6,
    port: pdp,
    boat: smallBoat,
    targetPortIds: targets,
    cooldownPortId: 'port-de-paix',
  });
  assert.equal(cooldownBlocked.shouldTrigger, false);
  assert.equal(cooldownBlocked.reason, 'departure-cooldown');

  // Category A tiny harbor rejects grand-navire-fret-1
  const catAPort = LOCALITIES.find((l) => l.portCategory === 'A')!;
  const oversized = evaluateAutoDockingTrigger({
    playerX: catAPort.x,
    playerZ: catAPort.z,
    vx: 0,
    vz: -3,
    headingRad: 0,
    speedKnots: 4,
    port: catAPort,
    boat: heavyShip,
    targetPortIds: [catAPort.id],
  });
  assert.equal(oversized.shouldTrigger, false);
});

test('Automatic arrival validation rewards compliant missions/orders and fails missing cargo or expired deadlines', () => {
  const save = createDefaultSave();
  const boat = getBoatById('chaloupe-1');
  const pdp = LOCALITIES.find((l) => l.id === 'port-de-paix')!;
  const starter = { ...createStarterCrossingMission('basse-terre'), status: 'active' as const };

  // 1. Starter crossing success at Port-de-Paix with intact hull -> bonus + XP + money
  const okOutcome = validateAndResolvePortArrival({
    career: { ...save.career, activeMissions: [starter] },
    port: pdp,
    boat,
    hull: boat.maxHull,
    activeDistress: null,
  });
  assert.equal(okOutcome.report.outcome, 'success');
  assert.equal(okOutcome.report.headline, 'MISSION RÉUSSIE !');
  assert.equal(okOutcome.report.arrivalMessage, 'Vous êtes arrivé à Port-de-Paix. Accostage terminé !');
  assert.ok(okOutcome.report.bonusGourdes >= 150);
  assert.ok(okOutcome.report.xpEarned > 0);
  assert.ok(okOutcome.career.gourdes > save.career.gourdes);
  assert.equal(okOutcome.career.activeMissions.length, 0);
  assert.equal(okOutcome.career.completedMissionsCount, 1);

  // 2. Classic transport mission requiring 3x banane: fails when missing, succeeds when in hold
  const cargoMission = {
    ...starter,
    id: 'm-req-bananes',
    title: 'Ravitaillement express : Basse-Terre → Port-de-Paix',
    requiredProductId: 'banane',
    requiredQuantity: 3,
    deadlineSec: 300,
    elapsedSec: 90,
  };
  const missingCargoOutcome = validateAndResolvePortArrival({
    career: { ...save.career, activeMissions: [cargoMission], cargo: [] },
    port: pdp,
    boat,
    hull: boat.maxHull,
    activeDistress: null,
  });
  assert.equal(missingCargoOutcome.report.outcome, 'failed');
  assert.equal(missingCargoOutcome.report.headline, 'MISSION ÉCHOUÉE');
  assert.ok(missingCargoOutcome.report.failureReason?.includes('Bananes'));
  assert.ok(missingCargoOutcome.report.penaltyGourdes > 0);
  assert.ok(missingCargoOutcome.career.reputation < save.career.reputation);

  const loadedCargoOutcome = validateAndResolvePortArrival({
    career: {
      ...save.career,
      activeMissions: [cargoMission],
      cargo: [{ productId: 'banane', quantity: 4, avgPurchasePrice: 200 }],
    },
    port: pdp,
    boat,
    hull: boat.maxHull,
    activeDistress: null,
  });
  assert.equal(loadedCargoOutcome.report.outcome, 'success');
  assert.equal(loadedCargoOutcome.career.cargo[0].quantity, 1);

  // 3. Commercial order: succeeds when loaded in transit within deadline, fails on expired deadline
  const order: CommercialOrder = {
    id: 'ord-auto-1',
    title: 'Contrat Port-de-Paix',
    originPortId: 'basse-terre',
    originPortName: 'Basse-Terre',
    stops: [
      {
        stopId: 'stop-1',
        clientId: 'client-1',
        clientName: 'Marché Nord-Ouest',
        destinationPortId: 'port-de-paix',
        destinationPortName: 'Port-de-Paix',
        items: [{ productId: 'riz', quantity: 3 }],
        payoutGourdes: 900,
        delivered: false,
      },
    ],
    isMultiClient: false,
    requiredLevel: 1,
    totalWeightKg: 150,
    totalVolumeM3: 0.3,
    estimatedFuelCost: 60,
    estimatedPortFees: 90,
    totalRewardGourdes: 900,
    rewardXp: 80,
    rewardRep: 18,
    deadlineSec: 200,
    elapsedSec: 120,
    status: 'in-transit',
    loadedAtOrigin: true,
    riskLabel: 'Standard',
  };
  const loadedCareer = loadCommercialOrderIntoCargo(save.career, order);
  const commSuccess = validateAndResolvePortArrival({
    career: loadedCareer,
    port: pdp,
    boat,
    hull: boat.maxHull,
    activeDistress: null,
  });
  assert.equal(commSuccess.report.outcome, 'success');
  assert.equal(commSuccess.report.bonusGourdes, 90);
  assert.equal(commSuccess.career.cargo.length, 0);

  const expiredCareer = {
    ...loadedCareer,
    commercialOrders: loadedCareer.commercialOrders.map((o) => ({ ...o, elapsedSec: 260 })),
  };
  const commExpired = validateAndResolvePortArrival({
    career: expiredCareer,
    port: pdp,
    boat,
    hull: boat.maxHull,
    activeDistress: null,
  });
  assert.equal(commExpired.report.outcome, 'failed');
  assert.equal(commExpired.report.headline, 'MISSION ÉCHOUÉE');
  assert.ok(commExpired.report.failureReason?.includes('Délai'));
});
