import { canVesselDockAtPort } from './dockingManager';
import { BoatSpec, DistressEvent, Locality, PlayerCareerState } from '../types/game';

export interface PortBerthPose {
  berthX: number;
  berthZ: number;
  berthHeading: number;
}

export interface AutoDockTriggerResult {
  shouldTrigger: boolean;
  reason?: string;
  berthX: number;
  berthZ: number;
  berthHeading: number;
}

/**
 * Computes the tidy quay-side mooring berth coordinates & outward departure heading for a given port.
 */
export function getPortBerthPose(port: Locality): PortBerthPose {
  const berthDist = port.portCategory === 'C' ? 4.8 : port.portCategory === 'B' ? 3.8 : 3.2;
  return {
    berthX: port.x + Math.sin(port.harborAngle) * berthDist,
    berthZ: port.z - Math.cos(port.harborAngle) * berthDist,
    berthHeading: port.harborAngle,
  };
}

/**
 * Collects all active destination port IDs where automatic arrival docking should engage.
 */
export function getAutoDockTargetPortIds(
  career: PlayerCareerState,
  activeDistress: DistressEvent | null,
  selectedTargetPortId: string | null
): string[] {
  const targets = new Set<string>();

  for (const m of career.activeMissions) {
    if (m.status !== 'completed' && m.status !== 'failed' && m.targetPortId) {
      targets.add(m.targetPortId);
    }
  }

  for (const order of career.commercialOrders || []) {
    if (order.status !== 'in-transit') continue;
    for (const stop of order.stops) {
      if (!stop.delivered && stop.destinationPortId) {
        targets.add(stop.destinationPortId);
      }
    }
  }

  if (activeDistress && activeDistress.phase === 'player-towing' && activeDistress.nearestPortId) {
    targets.add(activeDistress.nearestPortId);
  }

  if (selectedTargetPortId) {
    targets.add(selectedTargetPortId);
  }

  return Array.from(targets);
}

/**
 * Evaluates whether automatic docking should trigger at a port without false triggers
 * when merely sailing laterally past a harbor or leaving an origin berth.
 */
export function evaluateAutoDockingTrigger(params: {
  playerX: number;
  playerZ: number;
  vx: number;
  vz: number;
  headingRad: number;
  speedKnots: number;
  port: Locality | null;
  boat: BoatSpec;
  targetPortIds: string[];
  isEmergencyTow?: boolean;
  cooldownPortId?: string | null;
}): AutoDockTriggerResult {
  const {
    playerX,
    playerZ,
    vx,
    vz,
    headingRad,
    speedKnots,
    port,
    boat,
    targetPortIds,
    isEmergencyTow = false,
    cooldownPortId = null,
  } = params;

  if (!port) {
    return { shouldTrigger: false, berthX: 0, berthZ: 0, berthHeading: 0 };
  }

  const berth = getPortBerthPose(port);
  const isDestination = targetPortIds.includes(port.id);

  if (!isDestination && !isEmergencyTow) {
    return {
      shouldTrigger: false,
      reason: 'not-destination',
      ...berth,
    };
  }

  if (cooldownPortId === port.id) {
    return {
      shouldTrigger: false,
      reason: 'departure-cooldown',
      ...berth,
    };
  }

  const dockCheck = canVesselDockAtPort(boat, port);
  if (!dockCheck.allowed && !isEmergencyTow) {
    return {
      shouldTrigger: false,
      reason: dockCheck.reason || 'vessel-too-large',
      ...berth,
    };
  }

  const distToCenter = Math.hypot(port.x - playerX, port.z - playerZ);
  const distToBerth = Math.hypot(berth.berthX - playerX, berth.berthZ - playerZ);
  const arrivalRadius = port.dockRadius + 4.5;

  if (Math.min(distToCenter, distToBerth) > arrivalRadius) {
    return {
      shouldTrigger: false,
      reason: 'outside-arrival-zone',
      ...berth,
    };
  }

  // Vector from player toward the quay berth
  const dx = berth.berthX - playerX;
  const dz = berth.berthZ - playerZ;
  const distVec = Math.max(0.001, Math.hypot(dx, dz));
  const toX = dx / distVec;
  const toZ = dz / distVec;

  // Bow orientation in Three.js world space: heading=0 -> -Z, heading=+PI/2 -> +X
  const bowX = Math.sin(headingRad);
  const bowZ = -Math.cos(headingRad);
  const bowDot = bowX * toX + bowZ * toZ;

  // Velocity alignment toward the quay prevents accidental triggers when passing sideways
  const speedMag = Math.hypot(vx, vz);
  const velDot = speedMag > 0.08 ? (vx * toX + vz * toZ) / speedMag : bowDot;

  if (speedKnots > 22) {
    return {
      shouldTrigger: false,
      reason: 'excessive-speed',
      ...berth,
    };
  }

  if (speedKnots > 0.7) {
    const approaching = velDot > 0.2 && bowDot > 0.15;
    if (!approaching) {
      return {
        shouldTrigger: false,
        reason: 'passing-by',
        ...berth,
      };
    }
  } else {
    // Nearly stationary boats only auto-dock if cleanly inside the inner quay and nosing toward it
    const innerBerth = distToBerth <= port.dockRadius * 0.78 && bowDot > 0.35;
    if (!innerBerth) {
      return {
        shouldTrigger: false,
        reason: 'not-advancing-to-quay',
        ...berth,
      };
    }
  }

  return {
    shouldTrigger: true,
    ...berth,
  };
}
