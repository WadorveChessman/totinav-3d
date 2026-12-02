import { getBoatById } from '../data/boatsData';
import { LOCALITIES } from '../data/worldData';
import {
  AssistanceQuote,
  AssistanceServiceType,
  NpcBoatState,
  WeatherState,
} from '../types/game';

const VETERAN_IDS = ['cap-wildin', 'cap-willy', 'cap-dieudius'];

export function getCaptainSpecialtyLabel(captainId: string): string {
  switch (captainId) {
    case 'cap-wildin':
      return 'Expert mers difficiles, courants & escortes tempête';
    case 'cap-willy':
      return 'Spécialiste traversées, voile & remorquage rapide';
    case 'cap-dieudius':
      return 'Pilote haute mer, secours d’urgence & évacuations';
    default:
      return 'Navigateur côtier expérimenté';
  }
}

export function getNavigationAdvice(
  captainId: string,
  playerPos: { x: number; z: number },
  weather: WeatherState
): string {
  let nearest = LOCALITIES[0];
  let bestDist = Infinity;
  for (const loc of LOCALITIES) {
    const d = Math.hypot(loc.x - playerPos.x, loc.z - playerPos.z);
    if (d < bestDist) {
      bestDist = d;
      nearest = loc;
    }
  }
  const distNm = (bestDist * 0.025).toFixed(1);
  const bearing = (((Math.round((Math.atan2(nearest.x - playerPos.x, -(nearest.z - playerPos.z)) * 180) / Math.PI) % 360) + 360) % 360);

  if (captainId === 'cap-wildin') {
    return weather.level === 'DANGEREUX' || weather.level === 'DÉFAVORABLE'
      ? `Wildin (VHF) : « Réduis les gaz dans le clapot et mets le cap au ${String(bearing).padStart(3, '0')}° vers ${nearest.name} (${distNm} MN). Évite les récifs au sud de Cayonne ! »`
      : `Wildin (VHF) : « Cap recommandé ${String(bearing).padStart(3, '0')}° vers ${nearest.name} (${distNm} MN). La brise porte bien sur le canal. »`;
  }
  if (captainId === 'cap-willy') {
    return `Willy (VHF) : « Pour rejoindre ${nearest.name} (${distNm} MN), garde le cap ${String(bearing).padStart(3, '0')}° et ajuste ta voilure au vent avec I/U et O/P ! »`;
  }
  return `Dieudius (VHF) : « Abris les plus sûrs : ${nearest.name} au cap ${String(bearing).padStart(3, '0')}° (${distNm} MN). Surveille ta jauge carburant et ta coque. »`;
}

/**
 * Evaluates live assistance quotes for Wildin, Willy and Dieudius based on actual 3D positions,
 * boat hull health, current mission busy state, weather, and service complexity.
 */
export function evaluateAssistanceQuotes(
  fleet: NpcBoatState[],
  targetPos: { x: number; z: number },
  weather: WeatherState,
  service: AssistanceServiceType,
  playerTrust: Record<string, number> = {}
): AssistanceQuote[] {
  return VETERAN_IDS.map((capId) => {
    const npc = fleet.find((n) => n.id === capId);
    if (!npc) {
      return {
        captainId: capId,
        captainName: capId === 'cap-wildin' ? 'Capitaine Wildin' : capId === 'cap-willy' ? 'Capitaine Willy' : 'Capitaine Dieudius',
        captainTitle: 'Capitaine expérimenté',
        specialty: getCaptainSpecialtyLabel(capId),
        available: false,
        unavailableReason: 'Hors zone radio VHF actuellement.',
        distanceNm: 9.9,
        etaSec: 999,
        successChancePct: 0,
        costGourdes: 0,
        riskWarning: 'Signal radio perdu.',
        adviceText: 'Aucun contact radio établi.',
      };
    }

    const boat = getBoatById(npc.captain.boatId);
    const rawDist = Math.hypot(npc.x - targetPos.x, npc.z - targetPos.z);
    const distanceNm = Number((rawDist * 0.025).toFixed(1));
    const speed = Math.max(4.5, npc.speed || boat.maxSpeedKnots * 0.55);
    const etaSec = service === 'conseils' ? 0 : Math.max(8, Math.round(rawDist / speed));

    const hullHealth = npc.hullHealth ?? 100;
    const isBusy =
      npc.state === 'distress' ||
      npc.state === 'rescue-intercept' ||
      npc.state === 'towing-to-port' ||
      Boolean(npc.isBusyOnMission);

    // Non-automatic refusal rules
    let available = true;
    let unavailableReason: string | undefined;

    if (service !== 'conseils') {
      if (isBusy) {
        available = false;
        unavailableReason = 'Déjà engagé dans une autre opération en mer.';
      } else if (hullHealth < 45) {
        available = false;
        unavailableReason = 'Son propre navire nécessite des réparations au port.';
      } else if (weather.level === 'DANGEREUX' && capId === 'cap-willy' && distanceNm > 5.5) {
        available = false;
        unavailableReason = 'Trop éloigné pour sortir son voilier dans cette tempête.';
      } else if (distanceNm > 12.5) {
        available = false;
        unavailableReason = `Trop éloigné (${distanceNm} MN) pour arriver à temps.`;
      }
    }

    // Success probability influenced by captain specialty, weather, distance & trust
    let baseSuccess = 86;
    if (capId === 'cap-wildin' && (weather.level === 'DANGEREUX' || weather.level === 'DÉFAVORABLE' || service === 'escorte')) {
      baseSuccess += 10;
    }
    if (capId === 'cap-willy' && (service === 'remorquage' || service === 'conseils')) {
      baseSuccess += 8;
    }
    if (capId === 'cap-dieudius' && (service === 'sauvetage' || service === 'mecanique')) {
      baseSuccess += 11;
    }
    if (weather.level === 'DANGEREUX') baseSuccess -= 26;
    else if (weather.level === 'DÉFAVORABLE') baseSuccess -= 12;

    baseSuccess -= Math.round(distanceNm * 2.4);
    const trustBonus = Math.min(8, Math.round((playerTrust[capId] ?? 10) * 0.12));
    const successChancePct = available ? Math.max(32, Math.min(98, baseSuccess + trustBonus)) : 0;

    const baseCost =
      service === 'conseils'
        ? 0
        : service === 'mecanique'
          ? 420
          : service === 'escorte'
            ? 520
            : service === 'remorquage'
              ? 680
              : 750;
    const costGourdes = service === 'conseils' ? 0 : Math.round(baseCost + distanceNm * 55);

    const riskWarning =
      weather.level === 'DANGEREUX'
        ? 'Mer démontée : risque réel d’échec ou de retard important.'
        : weather.level === 'DÉFAVORABLE'
          ? 'Houle soutenue : manœuvre délicate à l’approche.'
          : 'Conditions favorables pour une assistance rapide.';

    return {
      captainId: capId,
      captainName: npc.captain.name,
      captainTitle: npc.captain.title,
      specialty: getCaptainSpecialtyLabel(capId),
      available,
      unavailableReason,
      distanceNm,
      etaSec,
      successChancePct,
      costGourdes,
      riskWarning,
      adviceText: getNavigationAdvice(capId, targetPos, weather),
    };
  });
}

export function resolveDispatchOutcome(
  quote: AssistanceQuote,
  randSample = Math.random()
): { succeeded: boolean; reason: string } {
  if (!quote.available) {
    return {
      succeeded: false,
      reason: quote.unavailableReason || `${quote.captainName} est indisponible.`,
    };
  }
  const roll = randSample * 100;
  if (roll <= quote.successChancePct) {
    return {
      succeeded: true,
      reason: `${quote.captainName} a mené l’intervention avec succès !`,
    };
  }
  return {
    succeeded: false,
    reason: `La mer démontée a empêché ${quote.captainName} de finaliser la manœuvre à temps.`,
  };
}
