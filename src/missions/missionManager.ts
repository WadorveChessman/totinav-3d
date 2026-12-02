import { CAREER_MEDALS } from '../data/economyData';
import { EXPLORATION_ZONES, FISHING_ZONES, LOCALITIES, getLocalityById } from '../data/worldData';
import { Mission, PlayerCareerState } from '../types/game';

export function generatePortMissions(portId: string, career: PlayerCareerState): Mission[] {
  const origin = getLocalityById(portId) || LOCALITIES[0];
  const others = LOCALITIES.filter((l) => l.id !== origin.id);

  // Pick deterministic destination choices based on port index so missions feel structured and reliable
  const originIdx = LOCALITIES.findIndex((l) => l.id === origin.id);
  const destA = others[(originIdx * 3 + 1) % others.length];
  const destB = others[(originIdx * 5 + 4) % others.length];
  const nearestFishing = FISHING_ZONES[originIdx % FISHING_ZONES.length];
  const undiscovered = EXPLORATION_ZONES.find((z) => !career.discoveredZoneIds.includes(z.id)) || EXPLORATION_ZONES[0];

  const distA = Math.hypot(destA.x - origin.x, destA.z - origin.z);
  const distB = Math.hypot(destB.x - origin.x, destB.z - origin.z);

  const missions: Mission[] = [
    {
      id: `m-trans-${origin.id}-${destA.id}`,
      title: `Passagers vers ${destA.name}`,
      category: 'transport',
      description: `Embarquez des passagers de ${origin.name} jusqu’au quai de ${destA.name} (${destA.island}).`,
      originPortId: origin.id,
      targetPortId: destA.id,
      passengersCount: 4,
      rewardGourdes: Math.round(950 + distA * 5.2),
      rewardRep: 22,
      elapsedSec: 0,
      status: 'available',
    },
    {
      id: `m-urgent-${origin.id}-${destB.id}`,
      title: `Livraison urgente à ${destB.name}`,
      category: 'transport',
      description: `Acheminez du ravitaillement prioritaire vers ${destB.name} avant la fin du délai.`,
      originPortId: origin.id,
      targetPortId: destB.id,
      isUrgent: true,
      deadlineSec: Math.round(90 + distB * 0.55),
      rewardGourdes: Math.round(1650 + distB * 6.8),
      rewardRep: 35,
      elapsedSec: 0,
      status: 'available',
    },
    {
      id: `m-secours-${origin.id}`,
      title: `Secours en mer près de ${nearestFishing.name}`,
      category: 'secours',
      description: `Une embarcation signale une panne moteur vers ${nearestFishing.name}. Rejoignez la zone pour porter assistance !`,
      originPortId: origin.id,
      targetCoords: { x: nearestFishing.x + 12, z: nearestFishing.z - 10 },
      targetZoneName: nearestFishing.name,
      rewardGourdes: 2200,
      rewardRep: 48,
      elapsedSec: 0,
      status: 'available',
    },
    {
      id: `m-peche-${origin.id}`,
      title: `Campagne de pêche : ${nearestFishing.rareSpecies}`,
      category: 'peche',
      description: `Naviguez jusqu’à ${nearestFishing.name}, pêchez en pleine mer et vendez vos prises au port.`,
      originPortId: origin.id,
      targetCoords: { x: nearestFishing.x, z: nearestFishing.z },
      targetZoneName: nearestFishing.name,
      rewardGourdes: 1450,
      rewardRep: 26,
      elapsedSec: 0,
      status: 'available',
    },
    {
      id: `m-explo-${undiscovered.id}`,
      title: `Reconnaissance : ${undiscovered.name}`,
      category: 'exploration',
      description: `Explorez ${undiscovered.name} et cartographiez la passe pour le carnet maritime.`,
      originPortId: origin.id,
      targetCoords: { x: undiscovered.x, z: undiscovered.z },
      targetZoneName: undiscovered.name,
      rewardGourdes: undiscovered.rewardGourdes,
      rewardRep: undiscovered.rewardRep,
      elapsedSec: 0,
      status: 'available',
    },
  ];

  return missions;
}

export function evaluateEarnedMedals(career: PlayerCareerState): string[] {
  const earned = new Set(career.earnedMedalIds);

  const hasTortue = career.visitedPortIds.some((id) => getLocalityById(id)?.island === 'Île de la Tortue');
  const hasGrandeTerre = career.visitedPortIds.some((id) => getLocalityById(id)?.island === 'Grande Terre');
  if (hasTortue && hasGrandeTerre) earned.add('medal-premiere-traversee');

  if (career.visitedPortIds.length >= 12) earned.add('medal-explorateur-12');
  if (career.totalProfitGourdes >= 15000) earned.add('medal-commercant');
  if (career.rescuesCount >= 3) earned.add('medal-sauveteur');
  if (career.fishCaughtKg >= 300) earned.add('medal-pecheur');
  if (career.ownedBoatIds.length >= 4) earned.add('medal-armateur');
  if (career.ownedBoatIds.includes('voilier-2') && career.totalDistanceNm >= 15) earned.add('medal-voile-pure');
  if (career.discoveredZoneIds.length >= EXPLORATION_ZONES.length) earned.add('medal-decouvreur');
  if (career.completedMissionsCount >= 10 && career.reputation >= 550) earned.add('medal-legende');

  return CAREER_MEDALS.map((m) => m.id).filter((id) => earned.has(id));
}
