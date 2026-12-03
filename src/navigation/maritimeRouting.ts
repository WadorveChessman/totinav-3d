import { LOCALITIES, REEF_HAZARDS, getLocalityById } from '../data/worldData';
import { sampleIslandTerrainHeight } from '../physics/boatPhysics';
import { canVesselDockAtPort } from '../ports/dockingManager';
import {
  BoatSpec,
  DistressEvent,
  DockingEvaluation,
  Locality,
  MaritimeRoute,
  MaritimeWaypoint,
  Mission,
  MissionGuidance,
  PreDepartureCheck,
  ReefHazard,
  WeatherState,
} from '../types/game';

const UNITS_TO_NM = 0.025;

/**
 * Checks whether a straight maritime segment avoids land and reef hazards safely.
 */
export function segmentClearsLandAndReefs(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  reefs: ReefHazard[] = REEF_HAZARDS,
  reefBuffer = 4
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(4, Math.ceil(dist / 7));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (sampleIslandTerrainHeight(x, z) > -0.35) {
      return false;
    }
    for (let r = 0; r < reefs.length; r++) {
      const reef = reefs[r];
      if (Math.hypot(x - reef.x, z - reef.z) < reef.radius + reefBuffer) {
        return false;
      }
    }
  }
  return true;
}

export function getPortChannelEntry(port: Locality): MaritimeWaypoint {
  return {
    x: port.x + Math.sin(port.harborAngle) * 18,
    z: port.z - Math.cos(port.harborAngle) * 18,
    label: `Passe ${port.name}`,
  };
}

// Navigable open-water sea corridor nodes spanning Môle-Saint-Nicolas → Cap-Haïtien & Canal de la Tortue
const OPEN_SEA_NODES: MaritimeWaypoint[] = [
  // Far West Grande Terre (Môle-Saint-Nicolas, Baie-de-Henne, Jean-Rabel)
  { x: -625, z: 112, label: 'Rade Môle-Saint-Nicolas' },
  { x: -555, z: 78, label: 'Cap Foux Ouest' },
  { x: -490, z: 138, label: 'Passe Baie-de-Henne' },
  { x: -445, z: 68, label: 'Large Jean-Rabel Ouest' },
  { x: -375, z: 72, label: 'Rade Jean-Rabel' },
  { x: -290, z: 15, label: 'Passe Pointe-Ouest' },

  // Central Canal de la Tortue highway (between 20 Tortuga points & Port-de-Paix/Saint-Louis)
  { x: -245, z: -22, label: 'Canal Tortue Ouest' },
  { x: -175, z: -18, label: 'Large Tamarin' },
  { x: -116, z: -22, label: 'Large Grand Mahé' },
  { x: -52, z: -18, label: 'Passe Cayonne' },
  { x: -36, z: 32, label: 'Rade Port-de-Paix' },
  { x: 4, z: -16, label: 'Centre Canal' },
  { x: 42, z: -34, label: 'Approche Basse-Terre' },
  { x: 108, z: -34, label: 'Approche Pointe-Maçon' },
  { x: 112, z: 34, label: 'Rade Saint-Louis' },
  { x: 175, z: -18, label: 'Canal Est' },
  { x: 222, z: -35, label: "Passe Tête-de-l'Île" },

  // Eastern Corridor (Anse-à-Foleur, Borgne, Port-Margot, Limbé, Bas-Limbé, Acul-du-Nord, Cap-Haïtien)
  { x: 215, z: 38, label: 'Large Anse-à-Foleur' },
  { x: 295, z: 54, label: 'Large de Borgne' },
  { x: 385, z: 78, label: 'Large Port-Margot' },
  { x: 440, z: 108, label: 'Passe de Limbé' },
  { x: 495, z: 86, label: 'Passe Bas-Limbé' },
  { x: 545, z: 115, label: "Passe Acul-du-Nord" },
  { x: 625, z: 96, label: 'Rade Cap-Haïtien' },

  // Northern Tortuga offshore corridor
  { x: -285, z: -125, label: 'Cap Pointe-Ouest' },
  { x: -175, z: -195, label: 'Large Nord-Ouest' },
  { x: -18, z: -202, label: 'Large Nord Tortue' },
  { x: 145, z: -190, label: 'Large Nord-Est' },
  { x: 248, z: -102, label: "Cap Tête-de-l'Île" },
];

/**
 * Computes a collision-free maritime route avoiding islands and reef hazards via Dijkstra over sea nodes.
 */
export function computeSafeMaritimeRoute(
  origin: { x: number; z: number; label?: string },
  destination: { x: number; z: number; label: string; portId?: string }
): MaritimeRoute {
  const destPort = destination.portId ? getLocalityById(destination.portId) : undefined;
  const destEntry = destPort ? getPortChannelEntry(destPort) : null;
  const firstGoal = destEntry ?? { x: destination.x, z: destination.z, label: destination.label };

  const nodes: MaritimeWaypoint[] = [
    { x: origin.x, z: origin.z, label: origin.label || 'Position' },
    ...OPEN_SEA_NODES,
    ...LOCALITIES.map((p) => getPortChannelEntry(p)),
    { x: destination.x, z: destination.z, label: destination.label },
  ];

  const startIdx = 0;
  const endIdx = nodes.length - 1;
  const n = nodes.length;

  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const visited = new Array<boolean>(n).fill(false);
  dist[startIdx] = 0;

  for (let step = 0; step < n; step++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === endIdx) break;
    visited[u] = true;

    for (let v = 0; v < n; v++) {
      if (visited[v] || u === v) continue;
      if (destPort && v === endIdx) {
        const dPort = Math.hypot(nodes[u].x - destPort.x, nodes[u].z - destPort.z);
        if (dPort > 46) continue;
      }
      const segLen = Math.hypot(nodes[v].x - nodes[u].x, nodes[v].z - nodes[u].z);
      if (segLen > 220 && !(u === startIdx && segLen <= 280)) continue;
      if (!segmentClearsLandAndReefs(nodes[u].x, nodes[u].z, nodes[v].x, nodes[v].z)) continue;
      const alt = dist[u] + segLen;
      if (alt < dist[v]) {
        dist[v] = alt;
        prev[v] = u;
      }
    }
  }

  const rawWaypoints: MaritimeWaypoint[] = [];
  if (prev[endIdx] !== -1) {
    let cur = endIdx;
    while (cur !== -1) {
      rawWaypoints.unshift(nodes[cur]);
      cur = prev[cur];
    }
  } else if (segmentClearsLandAndReefs(origin.x, origin.z, firstGoal.x, firstGoal.z)) {
    rawWaypoints.push(nodes[0], firstGoal);
    if (destEntry) rawWaypoints.push({ x: destination.x, z: destination.z, label: destination.label });
  } else {
    rawWaypoints.push(
      nodes[0],
      { x: 4, z: -16, label: 'Centre Canal' },
      firstGoal,
      { x: destination.x, z: destination.z, label: destination.label }
    );
  }

  const waypoints: MaritimeWaypoint[] = [];
  for (let i = 0; i < rawWaypoints.length; i++) {
    const wp = rawWaypoints[i];
    const last = waypoints[waypoints.length - 1];
    const isLast = i === rawWaypoints.length - 1;
    if (!last || isLast || Math.hypot(wp.x - last.x, wp.z - last.z) >= 8) {
      waypoints.push(wp);
    }
  }

  let totalUnits = 0;
  for (let i = 1; i < waypoints.length; i++) {
    totalUnits += Math.hypot(waypoints[i].x - waypoints[i - 1].x, waypoints[i].z - waypoints[i - 1].z);
  }

  const nearbyHazards = REEF_HAZARDS.filter((reef) =>
    waypoints.some((wp, idx) => {
      if (idx === 0) return Math.hypot(wp.x - reef.x, wp.z - reef.z) < 42;
      const prevWp = waypoints[idx - 1];
      const midX = (prevWp.x + wp.x) * 0.5;
      const midZ = (prevWp.z + wp.z) * 0.5;
      return (
        Math.hypot(wp.x - reef.x, wp.z - reef.z) < 42 ||
        Math.hypot(midX - reef.x, midZ - reef.z) < 42
      );
    })
  );

  return {
    originLabel: origin.label || 'Position actuelle',
    destinationLabel: destination.label,
    targetPortId: destination.portId,
    waypoints,
    totalDistanceNm: Number((totalUnits * UNITS_TO_NM).toFixed(1)),
    nearbyHazards,
  };
}

function normalizeSignedDeg(deg: number): number {
  let d = ((deg % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

/**
 * Evaluates current docking zone, speed limit, alignment, vessel size/draft compatibility, and prompts.
 */
export function evaluateDockingApproach(
  playerX: number,
  playerZ: number,
  speedKnots: number,
  headingRad: number,
  nearestPort: Locality | null,
  activeBoat?: BoatSpec
): DockingEvaluation | null {
  if (!nearestPort) return null;
  const dist = Math.hypot(playerX - nearestPort.x, playerZ - nearestPort.z);
  const harborRadius = nearestPort.dockRadius + 20;
  if (dist > harborRadius) return null;

  const inDockBerth = dist <= nearestPort.dockRadius + 5;
  const recommendedMaxKnots = inDockBerth ? 5.5 : 8.5;
  const tooFast = speedKnots > recommendedMaxKnots;

  const toPortAngle = Math.atan2(nearestPort.x - playerX, -(nearestPort.z - playerZ));
  const diff = Math.abs(normalizeSignedDeg(((toPortAngle - headingRad) * 180) / Math.PI));
  const alignedOk = diff < 115 || speedKnots < 2.2;

  const sizeCheck = activeBoat ? canVesselDockAtPort(activeBoat, nearestPort) : { allowed: true };
  const vesselSizeAllowed = sizeCheck.allowed;
  const canDockNow = inDockBerth && speedKnots <= 6.8 && vesselSizeAllowed;

  let instruction: string;
  if (!vesselSizeAllowed && sizeCheck.reason) {
    instruction = sizeCheck.reason;
  } else if (inDockBerth) {
    instruction = tooFast
      ? `Trop rapide (${Math.round(speedKnots)} nds) — Ralentissez sous ${recommendedMaxKnots} nds vers le quai.`
      : `Zone d'arrivée de ${nearestPort.name} — Approchez le quai pour l'accostage automatique.`;
  } else {
    instruction = tooFast
      ? `Zone portuaire : ralentissez sous ${recommendedMaxKnots} nds !`
      : `Zone portuaire de ${nearestPort.name} — Rejoignez le quai illuminé.`;
  }

  return {
    port: nearestPort,
    inHarborZone: true,
    inDockBerth,
    recommendedMaxKnots,
    tooFast,
    alignedOk,
    vesselSizeAllowed,
    dockingBlockedReason: sizeCheck.reason,
    canDockNow,
    instruction,
  };
}

/**
 * Builds step-by-step live guidance for active distress rescues, active missions, or selected port route.
 */
export function computeMissionGuidance(params: {
  playerX: number;
  playerZ: number;
  headingRad: number;
  speedKnots: number;
  fuel: number;
  maxFuel: number;
  cargoWeightKg: number;
  maxCargoKg: number;
  weather: WeatherState;
  activeMissions: Mission[];
  activeDistress: DistressEvent | null;
  selectedTargetPortId?: string | null;
  nearestPort: Locality | null;
  activeBoat?: BoatSpec;
}): MissionGuidance {
  const {
    playerX,
    playerZ,
    headingRad,
    speedKnots,
    fuel,
    maxFuel,
    cargoWeightKg,
    maxCargoKg,
    weather,
    activeMissions,
    activeDistress,
    selectedTargetPortId,
    nearestPort,
    activeBoat,
  } = params;

  let activeLabel = 'Navigation libre';
  let dest: { x: number; z: number; label: string; portId?: string };

  if (activeDistress && activeDistress.phase === 'player-towing') {
    const port = getLocalityById(activeDistress.nearestPortId) || LOCALITIES[0];
    activeLabel = `Remorquage SOS → ${port.name}`;
    dest = { x: port.x, z: port.z, label: port.name, portId: port.id };
  } else if (
    activeDistress &&
    (activeDistress.phase === 'player-en-route' || activeDistress.phase === 'incoming')
  ) {
    activeLabel = `Urgence SOS · ${activeDistress.vesselName}`;
    dest = { x: activeDistress.x, z: activeDistress.z, label: `SOS ${activeDistress.localityName}` };
  } else if (selectedTargetPortId) {
    const port = getLocalityById(selectedTargetPortId) || LOCALITIES[0];
    activeLabel = `Cap vers ${port.name}`;
    dest = { x: port.x, z: port.z, label: port.name, portId: port.id };
  } else if (activeMissions.length > 0) {
    const m = activeMissions[0];
    activeLabel = m.title;
    if (m.targetPortId) {
      const p = getLocalityById(m.targetPortId) || LOCALITIES[0];
      dest = { x: p.x, z: p.z, label: p.name, portId: p.id };
    } else if (m.targetCoords) {
      dest = { x: m.targetCoords.x, z: m.targetCoords.z, label: m.targetZoneName || m.title };
    } else {
      const fallback = nearestPort || LOCALITIES[0];
      dest = { x: fallback.x, z: fallback.z, label: fallback.name, portId: fallback.id };
    }
  } else {
    const bt = getLocalityById('basse-terre') || LOCALITIES[0];
    const pdp = getLocalityById('port-de-paix') || LOCALITIES[0];
    const defaultPort = nearestPort?.id === bt.id ? pdp : bt;
    activeLabel = `Traversée vers ${defaultPort.name}`;
    dest = { x: defaultPort.x, z: defaultPort.z, label: defaultPort.name, portId: defaultPort.id };
  }

  const route = computeSafeMaritimeRoute({ x: playerX, z: playerZ, label: 'Navire' }, dest);
  const nextWaypoint = route.waypoints[1] || route.waypoints[0] || { x: dest.x, z: dest.z, label: dest.label };
  const bearingRad = Math.atan2(nextWaypoint.x - playerX, -(nextWaypoint.z - playerZ));
  const bearingDeg = (((Math.round((bearingRad * 180) / Math.PI) % 360) + 360) % 360);
  const headingDeg = (((Math.round((headingRad * 180) / Math.PI) % 360) + 360) % 360);
  const relativeAngleDeg = normalizeSignedDeg(bearingDeg - headingDeg);

  let closestReef: ReefHazard | null = null;
  let minReefGap = Infinity;
  for (const r of REEF_HAZARDS) {
    const gap = Math.hypot(playerX - r.x, playerZ - r.z) - r.radius;
    if (gap < minReefGap) {
      minReefGap = gap;
      closestReef = r;
    }
  }

  const docking = evaluateDockingApproach(playerX, playerZ, speedKnots, headingRad, nearestPort, activeBoat);

  let dangerLevel: MissionGuidance['dangerLevel'] = 'calme';
  let warningText: string | null = null;

  if (minReefGap < 18 && closestReef) {
    dangerLevel = 'danger';
    warningText = `Danger : récif détecté à proximité (${closestReef.name}) !`;
  } else if (weather.level === 'DANGEREUX') {
    dangerLevel = 'danger';
    warningText = 'Alerte : tempête et vagues importantes sur votre itinéraire.';
  } else if (docking && !docking.vesselSizeAllowed) {
    dangerLevel = 'danger';
    warningText = docking.dockingBlockedReason || 'Port trop peu profond pour ce navire.';
  } else if (docking && docking.tooFast) {
    dangerLevel = 'vigilance';
    warningText = 'Attention : vitesse excessive dans la zone portuaire.';
  } else if (cargoWeightKg > maxCargoKg * 0.92) {
    dangerLevel = 'vigilance';
    warningText = 'Attention : votre bateau est fortement chargé.';
  } else if (maxFuel > 0 && fuel / maxFuel < 0.22) {
    dangerLevel = 'vigilance';
    warningText = "Votre niveau de carburant risque d'être insuffisant pour cette traversée.";
  } else if (weather.level === 'DÉFAVORABLE') {
    dangerLevel = 'vigilance';
    warningText = 'Alerte : vagues importantes sur votre itinéraire.';
  }

  let nextAction: string;
  if (docking && docking.port.id === dest.portId) {
    nextAction = docking.instruction;
  } else if (route.totalDistanceNm < 0.35 && !dest.portId) {
    nextAction = `Vous arrivez sur zone (${dest.label}) — ralentissez.`;
  } else if (Math.abs(relativeAngleDeg) > 25) {
    nextAction =
      relativeAngleDeg > 0
        ? `Virez à droite vers ${nextWaypoint.label || dest.label}`
        : `Virez à gauche vers ${nextWaypoint.label || dest.label}`;
  } else {
    nextAction = `Maintenez le cap vers ${nextWaypoint.label || dest.label} (${route.totalDistanceNm} MN)`;
  }

  return {
    activeLabel,
    destinationName: dest.label,
    nextAction,
    remainingDistanceNm: route.totalDistanceNm,
    bearingDeg,
    relativeAngleDeg,
    dangerLevel,
    warningText,
    route,
    nextWaypoint,
  };
}

/**
 * Evaluates safety readiness before leaving port or starting a crossing.
 */
export function evaluatePreDepartureCheck(params: {
  boat: BoatSpec;
  hull: number;
  fuel: number;
  cargoWeightKg: number;
  cargoVolumeM3?: number;
  repairKits: number;
  hasInsurance: boolean;
  weather: WeatherState;
  plannedDistanceNm?: number;
}): PreDepartureCheck {
  const {
    boat,
    hull,
    fuel,
    cargoWeightKg,
    cargoVolumeM3 = 0,
    repairKits,
    hasInsurance,
    weather,
    plannedDistanceNm = 4.6,
  } = params;
  const hullPct = Math.round((hull / Math.max(1, boat.maxHull)) * 100);
  const fuelPct = boat.maxFuel > 0 ? Math.round((fuel / boat.maxFuel) * 100) : 100;
  const isOverloaded =
    cargoWeightKg > boat.cargoCapacityKg * 0.95 ||
    (boat.cargoVolumeM3 > 0 && cargoVolumeM3 > boat.cargoVolumeM3 * 0.95);
  const engineOk = hullPct >= 30 && (boat.maxFuel === 0 || fuelPct >= 15);

  const warnings: string[] = [];
  if (isOverloaded) warnings.push('Attention : votre bateau est proche de la surcharge maximale.');
  if (hullPct < 55) warnings.push('Coque fragilisée : réparez au port avant d’affronter la houle.');
  if (boat.maxFuel > 0 && fuelPct < Math.min(45, plannedDistanceNm * 5)) {
    warnings.push("Votre niveau de carburant risque d'être insuffisant pour cette traversée.");
  }
  if (repairKits <= 0) warnings.push('Aucun kit de réparation à bord pour colmater une avarie.');
  if (weather.level === 'DANGEREUX') {
    warnings.push('Tempête annoncée : il est conseillé de reporter la traversée ou de rester prudent.');
  } else if (weather.level === 'DÉFAVORABLE') {
    warnings.push('Alerte : vagues importantes et vent soutenu sur le canal.');
  }

  const departureRisk: PreDepartureCheck['departureRisk'] =
    weather.level === 'DANGEREUX' || hullPct < 35 || (boat.maxFuel > 0 && fuelPct < 18)
      ? 'risqué'
      : warnings.length > 0
        ? 'prudence'
        : 'sûr';

  return {
    engineOk,
    fuelPct,
    hullPct,
    safetyEquipmentText: `${repairKits} kit(s) de réparation · ${hasInsurance ? 'Assuré' : 'Sans assurance'}`,
    cargoWeightKg,
    maxCargoKg: boat.cargoCapacityKg,
    cargoVolumeM3: Number(cargoVolumeM3.toFixed(1)),
    maxVolumeM3: boat.cargoVolumeM3,
    isOverloaded,
    weatherLevel: weather.level,
    nextWeatherLevel: weather.nextLevel,
    warnings,
    departureRisk,
  };
}
