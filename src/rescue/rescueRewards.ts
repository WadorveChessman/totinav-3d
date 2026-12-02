import { getBoatById } from '../data/boatsData';
import { TRADE_PRODUCTS } from '../data/economyData';
import { evaluateEarnedMedals } from '../missions/missionManager';
import { evaluateEarnedDistinctions } from '../difficulty/difficultySystem';
import {
  DistressEvent,
  PlayerCareerState,
  ShipwreckReport,
  WeatherLevel,
} from '../types/game';

export function applyRescueSuccessRewards(
  career: PlayerCareerState,
  event: DistressEvent,
  captainId?: string
): PlayerCareerState {
  const nextTrust = { ...(career.captainTrust || {}) };
  if (captainId && nextTrust[captainId] !== undefined) {
    nextTrust[captainId] = Math.min(100, nextTrust[captainId] + 15);
  } else {
    // Player intervened personally -> earns respect across all 3 veteran captains
    nextTrust['cap-wildin'] = Math.min(100, (nextTrust['cap-wildin'] ?? 10) + 8);
    nextTrust['cap-willy'] = Math.min(100, (nextTrust['cap-willy'] ?? 10) + 8);
    nextTrust['cap-dieudius'] = Math.min(100, (nextTrust['cap-dieudius'] ?? 10) + 10);
  }

  const next: PlayerCareerState = {
    ...career,
    gourdes: career.gourdes + event.rewardGourdes,
    reputation: career.reputation + event.rewardRep,
    rescuesCount: career.rescuesCount + 1,
    totalProfitGourdes: career.totalProfitGourdes + event.rewardGourdes,
    captainTrust: nextTrust,
    logbook: [
      {
        id: `log-rescue-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'rescue',
        summary: `Sauvetage réussi : ${event.vesselName} près de ${event.localityName} (+${event.rewardGourdes} HTG)`,
        gourdesDelta: event.rewardGourdes,
      },
      ...career.logbook.slice(0, 49),
    ],
  };

  next.earnedMedalIds = evaluateEarnedMedals(next);
  next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
  return next;
}

export function applyRescueFailureConsequences(
  career: PlayerCareerState,
  event: DistressEvent,
  repPenalty = 14
): PlayerCareerState {
  return {
    ...career,
    reputation: Math.max(0, career.reputation - repPenalty),
    failedRescuesCount: (career.failedRescuesCount ?? 0) + 1,
    cleanMissionsStreak: 0,
    logbook: [
      {
        id: `log-rescue-fail-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'incident',
        summary: `Échec du sauvetage pour ${event.vesselName} (${event.localityName}) · -${repPenalty} Rép.`,
      },
      ...career.logbook.slice(0, 49),
    ],
  };
}

export function buildShipwreckReport(
  career: PlayerCareerState,
  causeTitle: string,
  summary: string,
  weatherLevel: WeatherLevel,
  hullAtIncident: number,
  fuelAtIncident: number
): {
  report: ShipwreckReport;
  nextCareer: PlayerCareerState;
} {
  const boat = getBoatById(career.activeBoatId);
  const cargoValue = career.cargo.reduce((acc, item) => {
    const prod = TRADE_PRODUCTS.find((p) => p.id === item.productId);
    return acc + item.quantity * (item.avgPurchasePrice || prod?.basePrice || 350);
  }, 0);

  const failedMissionsCount = career.activeMissions.length;
  const baseTowCost = Math.round(350 + boat.price * 0.04);
  const repairAndTowCost = career.hasInsurance ? 0 : Math.min(career.gourdes, baseTowCost);
  const repDelta = -Math.min(career.reputation, 25 + failedMissionsCount * 8);

  const advice: string[] = [];
  if (weatherLevel === 'DANGEREUX' || weatherLevel === 'DÉFAVORABLE') {
    advice.push('Évitez de prendre le large par avis de tempête ou demandez une escorte à Wildin.');
  }
  if (hullAtIncident < boat.maxHull * 0.35) {
    advice.push('Utilisez un kit de réparation [F] dès que la coque passe sous 40% ou réparez au port.');
  }
  if (fuelAtIncident <= 1 && boat.maxFuel > 0) {
    advice.push('Surveillez la jauge de carburant avant chaque traversée vers Île de la Tortue.');
  }
  if (!career.hasInsurance) {
    advice.push('Souscrivez l’assurance maritime au port (900 HTG) pour couvrir les frais de remorquage.');
  }
  if (advice.length === 0) {
    advice.push('Demandez assistance maritime à Wildin, Willy ou Dieudius dès les premiers signes de voie d’eau.');
  }

  // Preserve permanent captain progression (ranks, visited ports, medals, distinctions, owned boats)!
  const nextCareer: PlayerCareerState = {
    ...career,
    gourdes: Math.max(0, career.gourdes - repairAndTowCost),
    reputation: Math.max(0, career.reputation + repDelta),
    cargo: [],
    activeMissions: [],
    cleanMissionsStreak: 0,
    totalLossGourdes: career.totalLossGourdes + cargoValue + repairAndTowCost,
    logbook: [
      {
        id: `log-wreck-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'incident',
        summary: `Avarie / Naufrage (${causeTitle}) — remorquage vers Port-de-Paix.`,
        gourdesDelta: repairAndTowCost > 0 ? -repairAndTowCost : 0,
      },
      ...career.logbook.slice(0, 49),
    ],
  };

  return {
    report: {
      causeTitle,
      summary,
      weatherLevel,
      boatName: boat.name,
      hullAtIncident: Math.round(hullAtIncident),
      fuelAtIncident: Math.round(fuelAtIncident),
      cargoLostValue: Math.round(cargoValue),
      missionsFailedCount: failedMissionsCount,
      repairAndTowCost,
      repDelta,
      preventionAdvice: advice,
    },
    nextCareer,
  };
}
