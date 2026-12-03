import { CAREER_MEDALS } from '../data/economyData';
import { EXPLORATION_ZONES, FISHING_ZONES, LOCALITIES, getLocalityById } from '../data/worldData';
import { Mission, PlayerCareerState } from '../types/game';

export function createStarterCrossingMission(originPortId = 'port-de-paix'): Mission {
  const fromBasseTerre = originPortId === 'basse-terre';
  const origin = getLocalityById(fromBasseTerre ? 'basse-terre' : 'port-de-paix') || LOCALITIES[0];
  const dest = getLocalityById(fromBasseTerre ? 'port-de-paix' : 'basse-terre') || LOCALITIES[0];

  return {
    id: `m-starter-${origin.id}-${dest.id}`,
    title: `Livraison de marchandises : ${origin.name} → ${dest.name}`,
    category: 'transport',
    description: `Transportez une cargaison de marchandises de ${origin.name} (${origin.island}) jusqu’au quai de ${dest.name} (${dest.island}).`,
    originPortId: origin.id,
    targetPortId: dest.id,
    passengersCount: 2,
    rewardGourdes: 1450,
    rewardRep: 30,
    estimatedDurationMin: 3,
    difficultyLabel: 'Facile',
    identifiedRisks: ['Courants modérés du Canal de la Tortue', 'Surveiller les chaloupes et le Banc de Sable'],
    navigationSteps: [
      `Dirigez votre bateau vers la passe maritime de ${origin.name}.`,
      'Suivez l’itinéraire vert/doré indiqué sur la carte et le compas.',
      'Évitez les récifs signalés et croisez les autres embarcations prudemment.',
      `À l’approche de ${dest.name}, réduisez votre vitesse sous 6 nds.`,
      `Immobilisez le bateau dans la zone d’accostage et validez la livraison.`,
    ],
    elapsedSec: 0,
    status: 'available',
  };
}

export function generatePortMissions(portId: string, career: PlayerCareerState): Mission[] {
  const origin = getLocalityById(portId) || LOCALITIES[0];
  const others = LOCALITIES.filter((l) => l.id !== origin.id);

  // Pick deterministic destination choices based on port index so missions feel structured and reliable
  const originIdx = LOCALITIES.findIndex((l) => l.id === origin.id);
  const destA =
    origin.id === 'basse-terre'
      ? getLocalityById('port-de-paix')!
      : origin.id === 'port-de-paix'
        ? getLocalityById('basse-terre')!
        : others[(originIdx * 3 + 1) % others.length];
  const destB = others[(originIdx * 5 + 4) % others.length];
  const nearestFishing = FISHING_ZONES[originIdx % FISHING_ZONES.length];
  const undiscovered = EXPLORATION_ZONES.find((z) => !career.discoveredZoneIds.includes(z.id)) || EXPLORATION_ZONES[0];

  const distA = Math.hypot(destA.x - origin.x, destA.z - origin.z);
  const distB = Math.hypot(destB.x - origin.x, destB.z - origin.z);

  const missions: Mission[] = [
    {
      id: `m-trans-${origin.id}-${destA.id}`,
      title: `Livraison & Passagers : ${origin.name} → ${destA.name}`,
      category: 'transport',
      description: `Transportez des marchandises et des passagers de ${origin.name} jusqu’au quai de ${destA.name} (${destA.island}).`,
      originPortId: origin.id,
      targetPortId: destA.id,
      passengersCount: 4,
      rewardGourdes: Math.round(950 + distA * 5.2),
      rewardRep: 22,
      estimatedDurationMin: Math.max(2, Math.round(distA / 45)),
      difficultyLabel: distA > 220 ? 'Moyen' : 'Facile',
      identifiedRisks:
        distA > 220
          ? ['Longue traversée côtière', 'Surveiller la jauge de carburant']
          : ['Trafic maritime dans le canal', 'Ralentir à l’entrée du port'],
      navigationSteps: [
        `Quittez le port de ${origin.name} par le chenal balisé.`,
        `Suivez l’itinéraire maritime sécurisé vers ${destA.name}.`,
        `Évitez les récifs et maintenez une vitesse adaptée à la houle.`,
        `Approchez ${destA.name}, entrez dans la zone d’accostage et validez.`,
      ],
      elapsedSec: 0,
      status: 'available',
    },
    {
      id: `m-urgent-${origin.id}-${destB.id}`,
      title: `Livraison urgente à ${destB.name}`,
      category: 'transport',
      description: `Chargez 3× ${originIdx % 2 === 0 ? 'Bananes plantains' : 'Poisson frais'} au marché de ${origin.name} et livrez-les à ${destB.name} avant la fin du délai.`,
      originPortId: origin.id,
      targetPortId: destB.id,
      requiredProductId: originIdx % 2 === 0 ? 'banane' : 'poisson',
      requiredQuantity: 3,
      isUrgent: true,
      deadlineSec: Math.round(110 + distB * 0.6),
      rewardGourdes: Math.round(1650 + distB * 6.8),
      rewardRep: 35,
      estimatedDurationMin: Math.max(2, Math.round(distB / 40)),
      difficultyLabel: 'Exigeant',
      identifiedRisks: ['Délai serré', 'Cargaison vérifiée automatiquement à l’arrivée'],
      navigationSteps: [
        `Chargez 3× ${originIdx % 2 === 0 ? 'Bananes plantains' : 'Poisson frais'} au Marché du port de ${origin.name}.`,
        `Appareillez immédiatement vers la passe de ${origin.name}.`,
        `Maintenez un cap régulier en suivant les bouées du trajet vers ${destB.name}.`,
        `Entrez face au quai de ${destB.name} : l’accostage et la validation sont automatiques.`,
      ],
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
      estimatedDurationMin: 3,
      difficultyLabel: 'Moyen',
      identifiedRisks: ['Houle du large', 'Manœuvre de rapprochement délicate'],
      navigationSteps: [
        `Prenez le large en direction de ${nearestFishing.name}.`,
        'Surveillez le repère rouge sur votre radar.',
        'Approchez doucement de l’embarcation et lancez le secours.',
      ],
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
      estimatedDurationMin: 3,
      difficultyLabel: 'Facile',
      identifiedRisks: ['Poids supplémentaire en cale', 'Vérifier la météo avant le départ'],
      navigationSteps: [
        `Suivez le cap vers la zone de pêche ${nearestFishing.name}.`,
        'Ralentissez sur le banc poissonneux et cliquez sur Pêcher.',
        'Ramenez vos caisses au port pour les vendre au meilleur prix.',
      ],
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
      estimatedDurationMin: 4,
      difficultyLabel: 'Moyen',
      identifiedRisks: ['Récifs côtiers peu profonds', 'Courants autour des caps'],
      navigationSteps: [
        `Tracez votre cap sur la carte maritime jusqu’à ${undiscovered.name}.`,
        'Naviguez prudemment en contournant les hauts-fonds rouges.',
        'Entrez dans la crique pour enregistrer la découverte.',
      ],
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
  if (career.visitedPortIds.length >= LOCALITIES.length) earned.add('medal-explorateur-32');
  if (career.totalProfitGourdes >= 15000) earned.add('medal-commercant');
  if (career.rescuesCount >= 3) earned.add('medal-sauveteur');
  if (career.fishCaughtKg >= 300) earned.add('medal-pecheur');
  if (career.ownedBoatIds.length >= 4) earned.add('medal-armateur');
  if (career.ownedBoatIds.includes('voilier-2') && career.totalDistanceNm >= 15) earned.add('medal-voile-pure');
  if (career.discoveredZoneIds.length >= EXPLORATION_ZONES.length) earned.add('medal-decouvreur');
  if (career.completedMissionsCount >= 10 && (career.careerLevel >= 8 || career.reputation >= 550)) {
    earned.add('medal-legende');
  }

  return CAREER_MEDALS.map((m) => m.id).filter((id) => earned.has(id));
}
