import { getBoatById } from '../data/boatsData';
import { LOCALITIES } from '../data/worldData';
import { getDifficultyProfile } from '../difficulty/difficultySystem';
import {
  DifficultyTier,
  DistressEvent,
  IncidentType,
  NpcBoatState,
  WeatherState,
} from '../types/game';

const NPC_INCIDENT_TEMPLATES: Array<{
  type: IncidentType;
  title: string;
  vhfTemplate: (vessel: string, loc: string) => string;
  creoleTemplate: (loc: string) => string;
  requiresTow: boolean;
}> = [
  {
    type: 'panne-moteur',
    title: 'Panne de moteur en pleine mer',
    vhfTemplate: (v, l) =>
      `« Mayday, Mayday ! Ici ${v} en difficulté près de ${l}. Notre moteur est en panne. Nous demandons assistance immédiatement ! »`,
    creoleTemplate: (l) => `« Nou gen yon pàn motè bò ${l}, vin ede nou souple ! »`,
    requiresTow: true,
  },
  {
    type: 'echouement',
    title: 'Bateau échoué sur un récif',
    vhfTemplate: (v, l) =>
      `« Mayday ! Ici ${v}, nous avons talonné un haut-fond près de ${l} et sommes immobilisés ! »`,
    creoleTemplate: (l) => `« Bato a kole sou resif la tou pre ${l}, nou bezwen remòk ! »`,
    requiresTow: true,
  },
  {
    type: 'voie-eau',
    title: 'Chaloupe prenant l’eau',
    vhfTemplate: (v, l) =>
      `« Urgence Canal 16 ! ${v} signale une voie d’eau au large de ${l}, la cale se remplit rapidement ! »`,
    creoleTemplate: (l) => `« Dlo ap antre nan kannòt la devan ${l}, voye sekou vit ! »`,
    requiresTow: true,
  },
  {
    type: 'manque-carburant',
    title: 'Panne sèche de carburant',
    vhfTemplate: (v, l) =>
      `« Appel général : ${v} à court de carburant à la dérive près de ${l}. Besoin de remorquage ou ravitaillement ! »`,
    creoleTemplate: (l) => `« Nou pa gen gaz ankò nan mitan lanmè bò ${l}. »`,
    requiresTow: true,
  },
  {
    type: 'passager-blesse',
    title: 'Passager blessé — évacuation urgente',
    vhfTemplate: (v, l) =>
      `« Pan-Pan Médical ! Un passager blessé à bord de ${v} près de ${l}. Nous demandons une évacuation vers le port ! »`,
    creoleTemplate: (l) => `« Gen yon pasaje blese abò, nou bezwen transpò rapid nan pò ${l}. »`,
    requiresTow: false,
  },
  {
    type: 'collision',
    title: 'Avarie après collision',
    vhfTemplate: (v, l) =>
      `« Mayday ! ${v} a subi une avarie de coque près de ${l}. Gouvernail bloqué, assistance requise ! »`,
    creoleTemplate: (l) => `« Nou fè kolizyon tou pre ${l}, nou pèdi kontwòl gouvènay la ! »`,
    requiresTow: true,
  },
  {
    type: 'tempete',
    title: 'Immobilisé dans la houle',
    vhfTemplate: (v, l) =>
      `« Mayday ! ${v} pris dans une rafale violente au large de ${l}, impossible de tenir le cap ! »`,
    creoleTemplate: (l) => `« Van an ak lanm yo twò fò bò ${l}, vin soutni nou ! »`,
    requiresTow: false,
  },
];

export function findNearestLocality(x: number, z: number): { id: string; name: string } {
  let best = LOCALITIES[0];
  let bestDist = Infinity;
  for (const loc of LOCALITIES) {
    const d = Math.hypot(loc.x - x, loc.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = loc;
    }
  }
  return { id: best.id, name: best.name };
}

/**
 * Generates a geographically authentic distress call bound to a real NPC vessel currently sailing in the 3D world.
 */
export function generateDistressEventFromFleet(
  fleet: NpcBoatState[],
  weather: WeatherState,
  tier: DifficultyTier,
  preferredLocalityId?: string,
  randSample = Math.random()
): DistressEvent | null {
  // Prefer regional or non-veteran NPCs so Wildin, Willy & Dieudius stay available to assist when possible
  const candidates = fleet.filter(
    (n) =>
      n.state === 'sailing' &&
      n.captain.role !== 'experienced' &&
      !n.distressEventId
  );

  const pool = candidates.length > 0 ? candidates : fleet.filter((n) => n.state === 'sailing' && !n.distressEventId);
  if (pool.length === 0) return null;

  let chosen = pool[Math.floor(randSample * pool.length) % pool.length];
  let distressX = chosen.x;
  let distressZ = chosen.z;
  let locality = findNearestLocality(distressX, distressZ);

  // If a specific locality (e.g. Pointe-Maçon) is requested or NPC happens to be near one, align cleanly
  if (preferredLocalityId) {
    const targetLoc = LOCALITIES.find((l) => l.id === preferredLocalityId);
    if (targetLoc) {
      distressX = targetLoc.x + Math.sin(targetLoc.harborAngle) * 28;
      distressZ = targetLoc.z - Math.cos(targetLoc.harborAngle) * 28;
      chosen.x = distressX;
      chosen.z = distressZ;
      locality = { id: targetLoc.id, name: targetLoc.name };
    }
  }

  const tmplIndex = Math.floor(((randSample * 97) % 1) * NPC_INCIDENT_TEMPLATES.length) % NPC_INCIDENT_TEMPLATES.length;
  const tmpl = NPC_INCIDENT_TEMPLATES[tmplIndex];
  const boatSpec = getBoatById(chosen.captain.boatId);
  const diff = getDifficultyProfile(tier);

  const peopleOnBoard =
    tier === 'debutant'
      ? 2 + Math.floor(randSample * 3)
      : tier === 'intermediaire'
        ? 4 + Math.floor(randSample * 5)
        : 6 + Math.floor(randSample * 8);

  const maxTimeSec =
    tier === 'debutant' ? 165 : tier === 'intermediaire' ? 135 : tier === 'avance' ? 110 : 90;

  const rewardGourdes = Math.round((1350 + peopleOnBoard * 110) * diff.rewardMultiplier);
  const rewardRep = Math.round(36 * diff.rewardMultiplier);

  return {
    id: `distress-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    npcId: chosen.id,
    vesselName: `${boatSpec.creoleName} (${chosen.captain.name})`,
    captainName: chosen.captain.name,
    incidentType: tmpl.type,
    title: tmpl.title,
    vhfMessage: tmpl.vhfTemplate(boatSpec.creoleName, locality.name),
    creoleMessage: tmpl.creoleTemplate(locality.name),
    localityName: locality.name,
    nearestPortId: locality.id,
    x: distressX,
    z: distressZ,
    peopleOnBoard,
    vesselHullPct: tier === 'expert' ? 28 : tier === 'avance' ? 38 : 54,
    weatherLevel: weather.level,
    timeRemainingSec: maxTimeSec,
    maxTimeSec,
    phase: 'incoming',
    rewardGourdes,
    rewardRep,
    difficulty: tier,
    requiresPortReturn: tmpl.requiresTow,
  };
}
