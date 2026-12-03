import { CAPTAINS_ROSTER } from '../captains/captainsData';
import { getBoatById } from '../data/boatsData';
import { getLocalityById, REEF_HAZARDS } from '../data/worldData';
import { GraphicsQuality, NpcBoatState, WeatherState } from '../types/game';
import { KNOTS_TO_UNITS_PER_SEC, sampleOceanHeight } from '../physics/boatPhysics';

export function getActiveNpcLimit(quality: GraphicsQuality): number {
  if (quality === 'bas') return 6;
  if (quality === 'moyen') return 10;
  return CAPTAINS_ROSTER.length;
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

  const limit = Math.max(7, getActiveNpcLimit(quality));
  const selected = ordered.slice(0, Math.min(ordered.length, limit));

  return selected.map((captain, idx) => {
    const startPort = getLocalityById(captain.routePortIds[0]) || getLocalityById(captain.homePortId)!;
    const nextPort = getLocalityById(captain.routePortIds[1 % captain.routePortIds.length]) || startPort;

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

export interface NpcStepCallbacks {
  onNpcDocked?: (npc: NpcBoatState, portId: string) => void;
  onPlayerCollision?: (npc: NpcBoatState) => void;
  onNpcArrivedRescueTarget?: (rescuer: NpcBoatState) => void;
  onNpcCompletedTowPort?: (rescuer: NpcBoatState, portId: string) => void;
}

export function stepNpcNavigation(
  fleet: NpcBoatState[],
  playerPos: { x: number; z: number; heading?: number },
  weather: WeatherState,
  dt: number,
  timeSec: number,
  onNpcDockedOrCallbacks?: ((npc: NpcBoatState, portId: string) => void) | NpcStepCallbacks,
  playerTowingNpcId?: string | null
): void {
  const callbacks: NpcStepCallbacks =
    typeof onNpcDockedOrCallbacks === 'function'
      ? { onNpcDocked: onNpcDockedOrCallbacks }
      : onNpcDockedOrCallbacks || {};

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

    if (playerTowingNpcId && npc.id === playerTowingNpcId) {
      const pHead = playerPos.heading ?? 0;
      const towTargetX = playerPos.x - Math.sin(pHead) * 14;
      const towTargetZ = playerPos.z + Math.cos(pHead) * 14;
      npc.x += (towTargetX - npc.x) * Math.min(1, clampedDt * 3.5);
      npc.z += (towTargetZ - npc.z) * Math.min(1, clampedDt * 3.5);
      npc.heading = Math.atan2(playerPos.x - npc.x, -(playerPos.z - npc.z));
      npc.speed = 4;
      const waveH = sampleOceanHeight(npc.x, npc.z, timeSec, weather.waveHeight);
      npc.pitch = waveH * 0.05;
      npc.roll = Math.cos(timeSec * 2.0 + i) * 0.07 * weather.waveHeight;
      continue;
    }

    if (npc.state === 'distress') {
      npc.speed *= 0.88;
      npc.x += weather.currentX * 0.28 * clampedDt;
      npc.z += weather.currentZ * 0.28 * clampedDt;
      const waveH = sampleOceanHeight(npc.x, npc.z, timeSec, weather.waveHeight);
      npc.pitch = Math.sin(timeSec * 2.4 + i) * 0.06 * weather.waveHeight + waveH * 0.04;
      npc.roll = Math.cos(timeSec * 2.1 + i) * 0.11 * weather.waveHeight;
      continue;
    }

    if (npc.state === 'docked') {
      npc.dockTimer -= clampedDt;
      npc.speed *= 0.85;
      if (npc.dockTimer <= 0) {
        npc.waypointIndex = (npc.waypointIndex + 1) % npc.captain.routePortIds.length;
        npc.state = 'sailing';
      }
      continue;
    }

    let destX: number;
    let destZ: number;
    let arrivalThreshold = 15;
    let targetPortId = npc.captain.routePortIds[npc.waypointIndex];

    if (npc.state === 'rescue-intercept' && npc.rescueTargetPos) {
      const targetNpc = npc.rescueTargetNpcId
        ? fleet.find((f) => f.id === npc.rescueTargetNpcId)
        : null;
      destX = targetNpc ? targetNpc.x : npc.rescueTargetPos.x;
      destZ = targetNpc ? targetNpc.z : npc.rescueTargetPos.z;
      arrivalThreshold = 20;
    } else if (npc.state === 'towing-to-port' && npc.rescuePortId) {
      const port = getLocalityById(npc.rescuePortId);
      if (!port) {
        npc.state = 'sailing';
        continue;
      }
      targetPortId = port.id;
      destX = port.x + Math.sin(port.harborAngle) * 14;
      destZ = port.z - Math.cos(port.harborAngle) * 14;
      arrivalThreshold = 22;
    } else {
      const targetPort = getLocalityById(targetPortId);
      if (!targetPort) continue;

      // Channel-guided harbor entry: first aim for outer entrance buoys along harborAngle,
      // then glide to a deterministic staggered berth slot beside the quay so boats never overlap!
      const berthSlotOffset = ((i % 3) - 1) * 4.5;
      const rightX = Math.cos(targetPort.harborAngle);
      const rightZ = Math.sin(targetPort.harborAngle);
      const berthX = targetPort.x + Math.sin(targetPort.harborAngle) * 12 + rightX * berthSlotOffset;
      const berthZ = targetPort.z - Math.cos(targetPort.harborAngle) * 12 + rightZ * berthSlotOffset;
      const distBerth = Math.hypot(berthX - npc.x, berthZ - npc.z);

      if (distBerth > 36) {
        destX = targetPort.x + Math.sin(targetPort.harborAngle) * 28 + rightX * berthSlotOffset * 0.5;
        destZ = targetPort.z - Math.cos(targetPort.harborAngle) * 28 + rightZ * berthSlotOffset * 0.5;
      } else {
        destX = berthX;
        destZ = berthZ;
      }
    }

    const dx = destX - npc.x;
    const dz = destZ - npc.z;
    const distToTarget = Math.hypot(dx, dz);

    if (distToTarget < arrivalThreshold) {
      if (npc.state === 'rescue-intercept') {
        callbacks.onNpcArrivedRescueTarget?.(npc);
        continue;
      }
      if (npc.state === 'towing-to-port') {
        callbacks.onNpcCompletedTowPort?.(npc, targetPortId);
        npc.state = 'sailing';
        npc.isBusyOnMission = false;
        npc.rescueTargetNpcId = undefined;
        npc.rescueTargetPos = undefined;
        npc.rescuePortId = undefined;
        continue;
      }
      npc.state = 'docked';
      npc.dockTimer = npc.captain.role === 'superstar' ? 5 : 9;
      npc.speed = 0;
      callbacks.onNpcDocked?.(npc, targetPortId);
      continue;
    }

    const boat = getBoatById(npc.captain.boatId);
    const rescueBoost = npc.state === 'rescue-intercept' ? 1.28 : npc.state === 'towing-to-port' ? 0.78 : 1.0;
    const cruiseSpeed =
      boat.maxSpeedKnots *
      KNOTS_TO_UNITS_PER_SEC *
      npc.captain.stats.preferredSpeedFactor *
      0.72 *
      weatherSpeedMult *
      rescueBoost;

    if (npc.state === 'sailing' && distToTarget < 44) {
      npc.state = 'approaching-port';
      npc.targetSpeed = Math.max(1.8, cruiseSpeed * (distToTarget / 44));
    } else if (npc.state === 'approaching-port' && distToTarget >= 44) {
      npc.state = 'sailing';
      npc.targetSpeed = cruiseSpeed;
    } else {
      npc.targetSpeed = cruiseSpeed;
    }

    let steerX = dx / Math.max(0.01, distToTarget);
    let steerZ = dz / Math.max(0.01, distToTarget);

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

    // 2. Ship-to-ship collision avoidance + harbor berth queuing
    for (let j = 0; j < fleet.length; j++) {
      if (i === j) continue;
      const other = fleet[j];
      if (npc.state === 'rescue-intercept' && other.id === npc.rescueTargetNpcId) continue;
      const ox = npc.x - other.x;
      const oz = npc.z - other.z;
      const oDist = Math.hypot(ox, oz);
      if (oDist < 24 && oDist > 0.01) {
        const strength = ((24 - oDist) / 24) * 2.5;
        steerX += (ox / oDist - (oz / oDist) * 0.5) * strength;
        steerZ += (oz / oDist + (ox / oDist) * 0.5) * strength;
        if (npc.state === 'approaching-port' && oDist < 14) {
          npc.targetSpeed = Math.min(npc.targetSpeed, 1.4);
        }
      }
    }

    // 3. Avoid player unless intercepting player for assistance, and detect close physical collision
    const px = npc.x - playerPos.x;
    const pz = npc.z - playerPos.z;
    const pDist = Math.hypot(px, pz);
    if (pDist < 5.5 && npc.state !== 'rescue-intercept') {
      callbacks.onPlayerCollision?.(npc);
    }
    if (pDist < 22 && pDist > 0.01 && npc.rescueTargetNpcId !== 'player') {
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

    if (npc.state === 'towing-to-port' && npc.rescueTargetNpcId && npc.rescueTargetNpcId !== 'player') {
      const towed = fleet.find((f) => f.id === npc.rescueTargetNpcId);
      if (towed) {
        const towX = npc.x - Math.sin(npc.heading) * 14;
        const towZ = npc.z + Math.cos(npc.heading) * 14;
        towed.x += (towX - towed.x) * Math.min(1, clampedDt * 3.5);
        towed.z += (towZ - towed.z) * Math.min(1, clampedDt * 3.5);
        towed.heading = npc.heading;
      }
    }

    if (!npc.simplifiedFar) {
      const waveH = sampleOceanHeight(npc.x, npc.z, timeSec, weather.waveHeight);
      npc.pitch = Math.sin(timeSec * 2.1 + i) * 0.04 * weather.waveHeight + waveH * 0.03;
      npc.roll = Math.cos(timeSec * 1.7 + i * 1.3) * 0.05 * weather.waveHeight;
    }
  }
}
