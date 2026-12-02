import { CAPTAINS_ROSTER } from '../captains/captainsData';
import { getBoatById } from '../data/boatsData';
import { getLocalityById, REEF_HAZARDS } from '../data/worldData';
import { GraphicsQuality, NpcBoatState, WeatherState } from '../types/game';
import { KNOTS_TO_UNITS_PER_SEC, sampleOceanHeight } from '../physics/boatPhysics';

export function getActiveNpcLimit(quality: GraphicsQuality): number {
  if (quality === 'bas') return 6; // Includes 3 experienced + 3 SuperStars minimum, or prioritized roster
  if (quality === 'moyen') return 10;
  return CAPTAINS_ROSTER.length; // All 12 captains active on desktop/high
}

/**
 * Prioritize experienced captains (Wildin, Willy, Dieudius) and SuperStars (Wadson, Walensky, Wilgens, Wilensky)
 * so they are ALWAYS present in the world at launch!
 */
export function createInitialNpcFleet(quality: GraphicsQuality): NpcBoatState[] {
  const ordered = [
    ...CAPTAINS_ROSTER.filter((c) => c.role === 'superstar'),
    ...CAPTAINS_ROSTER.filter((c) => c.role === 'experienced'),
    ...CAPTAINS_ROSTER.filter((c) => c.role === 'regional'),
  ];

  const limit = Math.max(7, getActiveNpcLimit(quality)); // Ensure all 3 experienced + 4 SuperStars spawn!
  const selected = ordered.slice(0, Math.min(ordered.length, limit));

  return selected.map((captain, idx) => {
    const startPort = getLocalityById(captain.routePortIds[0]) || getLocalityById(captain.homePortId)!;
    const nextPort = getLocalityById(captain.routePortIds[1 % captain.routePortIds.length]) || startPort;

    // Place NPCs already out along their maritime routes at launch so the sea immediately feels alive!
    const t = 0.18 + ((idx * 0.19) % 0.65);
    const x = startPort.x + (nextPort.x - startPort.x) * t + Math.sin(idx * 2.1) * 14;
    const z = startPort.z + (nextPort.z - startPort.z) * t + Math.cos(idx * 1.7) * 12;
    const heading = Math.atan2(nextPort.x - x, -(nextPort.z - z));

    const boat = getBoatById(captain.boatId);
    const baseSpeed = boat.maxSpeedKnots * KNOTS_TO_UNITS_PER_SEC * captain.stats.preferredSpeedFactor * 0.72;

    return {
      id: captain.id,
      captain,
      x,
      z,
      heading,
      speed: baseSpeed,
      targetSpeed: baseSpeed,
      routeIndex: 0,
      waypointIndex: 1 % captain.routePortIds.length,
      state: 'sailing',
      dockTimer: 0,
      pitch: 0,
      roll: 0,
      cargoValue: 1200 + idx * 450,
      simplifiedFar: false,
    };
  });
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function stepNpcNavigation(
  fleet: NpcBoatState[],
  playerPos: { x: number; z: number },
  weather: WeatherState,
  dt: number,
  timeSec: number,
  onNpcDocked?: (npc: NpcBoatState, portId: string) => void
): void {
  const clampedDt = Math.min(dt, 0.05);
  const weatherSpeedMult =
    weather.level === 'DANGEREUX'
      ? 0.62
      : weather.level === 'DÉFAVORABLE'
        ? 0.78
        : weather.level === 'VARIABLE'
          ? 0.92
          : 1.0;

  for (let i = 0; i < fleet.length; i++) {
    const npc = fleet[i];
    const distToPlayer = Math.hypot(npc.x - playerPos.x, npc.z - playerPos.z);
    npc.simplifiedFar = distToPlayer > 240;

    if (npc.state === 'docked') {
      npc.dockTimer -= clampedDt;
      npc.speed *= 0.85;
      if (npc.dockTimer <= 0) {
        // Depart to next port in captain's route
        npc.waypointIndex = (npc.waypointIndex + 1) % npc.captain.routePortIds.length;
        npc.state = 'sailing';
      }
      continue;
    }

    const targetPortId = npc.captain.routePortIds[npc.waypointIndex];
    const targetPort = getLocalityById(targetPortId);
    if (!targetPort) continue;

    // Steer slightly outside harbor center at approach point first
    const approachX = targetPort.x + Math.sin(targetPort.harborAngle) * 14;
    const approachZ = targetPort.z - Math.cos(targetPort.harborAngle) * 14;

    const dx = approachX - npc.x;
    const dz = approachZ - npc.z;
    const distToTarget = Math.hypot(dx, dz);

    // Check arrival at port
    if (distToTarget < 16) {
      npc.state = 'docked';
      npc.dockTimer = npc.captain.role === 'superstar' ? 5 : 9;
      npc.speed = 0;
      if (onNpcDocked) onNpcDocked(npc, targetPortId);
      continue;
    }

    const boat = getBoatById(npc.captain.boatId);
    const cruiseSpeed = boat.maxSpeedKnots * KNOTS_TO_UNITS_PER_SEC * npc.captain.stats.preferredSpeedFactor * 0.72 * weatherSpeedMult;

    if (distToTarget < 48) {
      npc.state = 'approaching-port';
      npc.targetSpeed = Math.max(2.2, cruiseSpeed * (distToTarget / 48));
    } else {
      npc.state = 'sailing';
      npc.targetSpeed = cruiseSpeed;
    }

    // Desired heading vector toward destination
    let steerX = dx / distToTarget;
    let steerZ = dz / distToTarget;

    // 1. Reef avoidance steering force
    for (let r = 0; r < REEF_HAZARDS.length; r++) {
      const reef = REEF_HAZARDS[r];
      const rx = npc.x - reef.x;
      const rz = npc.z - reef.z;
      const rDist = Math.hypot(rx, rz);
      const safeDist = reef.radius + 18;
      if (rDist < safeDist && rDist > 0.01) {
        const push = ((safeDist - rDist) / safeDist) * 2.2;
        steerX += (rx / rDist) * push;
        steerZ += (rz / rDist) * push;
      }
    }

    // 2. Ship-to-ship collision avoidance (both other NPCs and the player!)
    for (let j = 0; j < fleet.length; j++) {
      if (i === j) continue;
      const other = fleet[j];
      const ox = npc.x - other.x;
      const oz = npc.z - other.z;
      const oDist = Math.hypot(ox, oz);
      if (oDist < 24 && oDist > 0.01) {
        const strength = ((24 - oDist) / 24) * 2.4;
        // Starboard turn bias (COLREGs) + radial separation
        steerX += (ox / oDist - oz / oDist * 0.5) * strength;
        steerZ += (oz / oDist + ox / oDist * 0.5) * strength;
      }
    }

    // Avoid player boat respectfully
    const px = npc.x - playerPos.x;
    const pz = npc.z - playerPos.z;
    const pDist = Math.hypot(px, pz);
    if (pDist < 22 && pDist > 0.01) {
      const strength = ((22 - pDist) / 22) * 2.6;
      steerX += (px / pDist) * strength;
      steerZ += (pz / pDist) * strength;
      npc.targetSpeed *= 0.8;
    }

    const desiredHeading = Math.atan2(steerX, -steerZ);
    const angleDiff = normalizeAngle(desiredHeading - npc.heading);
    const maxTurn = boat.turnRate * 0.9 * clampedDt;
    npc.heading += Math.max(-maxTurn, Math.min(maxTurn, angleDiff));

    npc.speed += (npc.targetSpeed - npc.speed) * Math.min(1, clampedDt * 2.5);
    npc.x += Math.sin(npc.heading) * npc.speed * clampedDt;
    npc.z += -Math.cos(npc.heading) * npc.speed * clampedDt;

    // Simplified pitch/roll animation only when near player camera
    if (!npc.simplifiedFar) {
      const waveH = sampleOceanHeight(npc.x, npc.z, timeSec, weather.waveHeight);
      npc.pitch = Math.sin(timeSec * 2.1 + i) * 0.04 * weather.waveHeight + waveH * 0.03;
      npc.roll = Math.cos(timeSec * 1.7 + i * 1.3) * 0.05 * weather.waveHeight;
    }
  }
}
