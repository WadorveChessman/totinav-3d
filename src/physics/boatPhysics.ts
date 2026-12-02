import { BoatSpec, PlayerBoatState, ReefHazard, WeatherState } from '../types/game';
import { LOCALITIES, REEF_HAZARDS } from '../data/worldData';

export const KNOTS_TO_UNITS_PER_SEC = 0.72;

/**
 * Deterministic Gerstner-inspired wave height matching the OceanSystem shader.
 */
export function sampleOceanHeight(x: number, z: number, timeSec: number, waveHeight: number): number {
  const amp = Math.max(0.12, waveHeight * 0.45);
  const w1 = Math.sin(x * 0.045 + z * 0.025 + timeSec * 1.45) * amp * 0.55;
  const w2 = Math.cos(x * 0.022 - z * 0.055 + timeSec * 1.1) * amp * 0.3;
  const w3 = Math.sin((x + z) * 0.085 - timeSec * 2.1) * amp * 0.15;
  return w1 + w2 + w3;
}

/**
 * Computes wind propulsion multiplier for sail & hybrid vessels.
 * Voilier 2 carries a special wind propulsion upgrade (hasVoilier2WindUpgrade / sailEfficiency 1.65)
 * giving superior close-hauled performance and broader wind capture.
 */
export function computeSailPropulsionFactor(
  heading: number,
  windAngle: number,
  windSpeedKnots: number,
  sailTrim: number,
  boat: BoatSpec
): number {
  if (boat.sailEfficiency <= 0 || sailTrim <= 0.02) return 0;

  // Angle between boat travel vector (sin(heading), -cos(heading)) and wind vector
  const boatDirX = Math.sin(heading);
  const boatDirZ = -Math.cos(heading);
  const windDirX = Math.cos(windAngle);
  const windDirZ = Math.sin(windAngle);

  // dot = 1 means running dead downwind; dot = -1 means dead into headwind
  const dot = boatDirX * windDirX + boatDirZ * windDirZ;

  // Standard sailboat struggles directly into headwind (dot < -0.65); Voilier 2 tacks closer to the wind
  let angleEfficiency: number;
  if (boat.hasVoilier2WindUpgrade) {
    // Voilier 2 wind upgrade: smooth high lift on beam reach and improved close-hauled tacking
    angleEfficiency = 0.48 + 0.62 * Math.max(0, 1 - Math.abs(dot - 0.15) * 0.65);
    if (dot < -0.82) angleEfficiency *= 0.55;
  } else {
    angleEfficiency = 0.25 + 0.75 * Math.max(0, 1 - Math.abs(dot - 0.25) * 0.8);
    if (dot < -0.68) angleEfficiency *= 0.25;
  }

  const windFactor = Math.min(1.35, windSpeedKnots / 14);
  return angleEfficiency * windFactor * sailTrim * boat.sailEfficiency;
}

/**
 * Computes terrain height at (x, z) for islands so boats smoothly steer/bounce off beaches & cliffs.
 * Positive values are land above water; negative values are submerged seabed.
 */
export function sampleIslandTerrainHeight(x: number, z: number): number {
  let h = -8;

  // Île de la Tortue ridge (roughly East-West elongated island around z = -110, x = -170..+170)
  const tortueDx = (x - 0) / 185;
  const tortueDz = (z + 112) / 42;
  const tortueDist = Math.sqrt(tortueDx * tortueDx + tortueDz * tortueDz);
  if (tortueDist < 1.35) {
    const ridge = Math.max(0, 1 - tortueDist * tortueDist) * 26;
    const detail = Math.sin(x * 0.045) * 2.2 + Math.cos(z * 0.07) * 1.8;
    h = Math.max(h, ridge + detail - 3.5);
  }

  // Grande Terre mainland coast (south of canal, z > +88, extending far south)
  const coastCurveZ =
    82 +
    Math.sin(x * 0.008) * 18 +
    Math.cos(x * 0.018 + 0.7) * 12 +
    (x > 250 ? (x - 250) * 0.26 : 0) +
    (x < -220 ? (-220 - x) * 0.18 : 0);

  if (z > coastCurveZ - 18) {
    const inland = z - coastCurveZ;
    const baseSlope = inland * 0.38;
    const hills =
      inland > 6
        ? (Math.sin(x * 0.025) * 0.5 + 0.5) * Math.min(28, inland * 0.28) +
          Math.cos(x * 0.055 + z * 0.04) * 2.5
        : 0;
    h = Math.max(h, baseSlope + hills - 1.5);
  }

  // Carve navigable harbor basins around all 12 ports so ports are ALWAYS accessible by water!
  for (const port of LOCALITIES) {
    const dx = x - port.x;
    const dz = z - port.z;
    const dist = Math.hypot(dx, dz);
    if (dist < port.dockRadius * 1.15) {
      const carveFactor = Math.max(0, 1 - dist / (port.dockRadius * 1.15));
      h = Math.min(h, -2.5 * carveFactor + h * (1 - carveFactor));
    }
  }

  return h;
}

export interface PhysicsInput {
  throttleDelta: number; // -1..1
  rudder: number; // -1..1
  sailTrimDelta: number; // -1..1 (O / P voilure area)
  sailSheetDelta?: number; // -1..1 (I / U border / choquer sheet angle)
  brake?: boolean; // Space / mobile FREIN gradual hydrodynamic braking
  cargoWeightKg: number;
  towingDragFactor?: number; // 0..0.45 when towing another vessel
  engineDisabled?: boolean;
  steeringDamaged?: boolean;
  floodFactor?: number; // 0..1
}

export function stepBoatPhysics(
  state: PlayerBoatState,
  boat: BoatSpec,
  weather: WeatherState,
  input: PhysicsInput,
  dt: number,
  timeSec: number,
  reefs: ReefHazard[] = REEF_HAZARDS
): PlayerBoatState {
  const next = { ...state };
  const clampedDt = Math.min(dt, 0.05);

  // Update throttle smoothly; Space/Frein eases throttle down without instant teleport stop
  if (boat.propulsion === 'motor' || boat.propulsion === 'hybrid') {
    if (input.brake) {
      next.throttle *= Math.exp(-4.5 * clampedDt);
      if (Math.abs(next.throttle) < 0.02) next.throttle = 0;
    } else if (Math.abs(input.throttleDelta) > 0.01) {
      next.throttle = Math.max(-0.45, Math.min(1.0, next.throttle + input.throttleDelta * clampedDt * 1.1));
    }
  } else {
    next.throttle = 0;
  }

  // Update sail area (voilure O / P) and sail sheet trim (border / choquer I / U)
  if (boat.propulsion === 'sail' || boat.propulsion === 'hybrid') {
    if (Math.abs(input.sailTrimDelta) > 0.01) {
      next.sailTrim = Math.max(0, Math.min(1, next.sailTrim + input.sailTrimDelta * clampedDt * 0.9));
    }
    if (input.sailSheetDelta && Math.abs(input.sailSheetDelta) > 0.01) {
      const curSheet = next.sailSheetAngle ?? 0;
      next.sailSheetAngle = Math.max(-1, Math.min(1, curSheet + input.sailSheetDelta * clampedDt * 1.15));
    }
  } else {
    next.sailTrim = 0;
    next.sailSheetAngle = 0;
  }

  next.rudder = input.rudder;

  // Cargo weight + flooding + towing drag affect acceleration realistically
  const loadRatio = Math.min(1.2, input.cargoWeightKg / Math.max(1, boat.cargoCapacityKg));
  const floodPenalty = (input.floodFactor ?? 0) * 0.42;
  const towPenalty = input.towingDragFactor ?? 0;
  const massFactor = 1 / (1 + loadRatio * 0.25 + floodPenalty + towPenalty);

  // Propulsion thrust
  const maxUnitsPerSec = boat.maxSpeedKnots * KNOTS_TO_UNITS_PER_SEC;
  let thrustUnits = 0;

  // Motor contribution (respecting engine failure incident)
  if (boat.enginePower > 0 && !input.engineDisabled && (boat.maxFuel === 0 || next.fuel > 0)) {
    const motorPower = next.throttle * boat.enginePower * maxUnitsPerSec * 1.35;
    thrustUnits += motorPower;

    // Fuel burn proportional to throttle magnitude
    if (boat.maxFuel > 0 && Math.abs(next.throttle) > 0.03) {
      next.fuel = Math.max(0, next.fuel - boat.fuelBurnPerSec * Math.abs(next.throttle) * clampedDt);
    }
  } else if (boat.maxFuel > 0 && next.fuel <= 0 && !input.engineDisabled && boat.propulsion === 'motor') {
    // Low-power reserve scull/limp only when tank hits 0 without mechanical breakdown
    thrustUnits += next.throttle * maxUnitsPerSec * 0.16;
  }

  // Sail contribution (affected by both voilure and sheet angle relative to wind)
  if (boat.sailEfficiency > 0) {
    const sheetMatch = 1 - Math.abs((next.sailSheetAngle ?? 0) - 0.15) * 0.22;
    const sailFactor = computeSailPropulsionFactor(
      next.heading,
      weather.windAngle,
      weather.windSpeedKnots,
      next.sailTrim,
      boat
    ) * Math.max(0.65, sheetMatch);
    thrustUnits += sailFactor * maxUnitsPerSec * 0.95;
  }

  const fwdX = Math.sin(next.heading);
  const fwdZ = -Math.cos(next.heading);

  // Apply thrust + ocean current + mild leeway drift
  const accel = thrustUnits * massFactor * 1.65;
  next.vx += (fwdX * accel + weather.currentX * 0.65) * clampedDt;
  next.vz += (fwdZ * accel + weather.currentZ * 0.65) * clampedDt;

  // Hydrodynamic hull drag (stronger when emergency brake is held, smooth inertia otherwise)
  const forwardVel = next.vx * fwdX + next.vz * fwdZ;
  const rightX = Math.cos(next.heading);
  const rightZ = Math.sin(next.heading);
  const lateralVel = next.vx * rightX + next.vz * rightZ;

  const fwdDrag = input.brake ? 3.8 : 1.12;
  const dampedFwd = forwardVel * Math.exp(-fwdDrag * clampedDt);
  const dampedLat = lateralVel * Math.exp(-4.2 * clampedDt);

  next.vx = fwdX * dampedFwd + rightX * dampedLat;
  next.vz = fwdZ * dampedFwd + rightZ * dampedLat;

  // Cap top speed slightly above boat spec (downwind surge allowed, reduced if flooded/towing)
  const currentSpeed = Math.hypot(next.vx, next.vz);
  const hardCap = maxUnitsPerSec * 1.25 * (1 - floodPenalty * 0.4 - towPenalty * 0.35);
  if (currentSpeed > hardCap) {
    const scale = hardCap / currentSpeed;
    next.vx *= scale;
    next.vz *= scale;
  }

  // Rudder turning rate scales gently with forward speed + minimum authority at rest (reduced if steering damaged)
  const speedRatio = Math.min(1, currentSpeed / (maxUnitsPerSec * 0.35));
  const reverseSign = dampedFwd < -0.5 ? -1 : 1;
  const steeringMult = input.steeringDamaged ? 0.42 : 1.0;
  const targetAngVel = -next.rudder * boat.turnRate * steeringMult * (0.35 + 0.65 * speedRatio) * reverseSign;
  next.angularVelocity += (targetAngVel - next.angularVelocity) * Math.min(1, clampedDt * 6);
  next.heading = (next.heading + next.angularVelocity * clampedDt) % (Math.PI * 2);

  // Integrate position
  const candX = next.x + next.vx * clampedDt;
  const candZ = next.z + next.vz * clampedDt;

  // World bounds (-650..720 X, -360..320 Z)
  const boundedX = Math.max(-620, Math.min(680, candX));
  const boundedZ = Math.max(-340, Math.min(300, candZ));

  // Check coastline collision
  const landH = sampleIslandTerrainHeight(boundedX, boundedZ);
  next.isGrounded = false;
  if (landH > -0.15) {
    // Push back softly along gradient & apply minor scrape damage only at high speed
    const gx = sampleIslandTerrainHeight(boundedX + 2, boundedZ) - sampleIslandTerrainHeight(boundedX - 2, boundedZ);
    const gz = sampleIslandTerrainHeight(boundedX, boundedZ + 2) - sampleIslandTerrainHeight(boundedX, boundedZ - 2);
    const gLen = Math.hypot(gx, gz) || 1;
    next.x = boundedX - (gx / gLen) * 1.4;
    next.z = boundedZ - (gz / gLen) * 1.4;
    next.vx *= -0.25;
    next.vz *= -0.25;
    next.isGrounded = true;
    if (currentSpeed > 5) {
      next.hull = Math.max(0, next.hull - currentSpeed * 0.35);
    }
  } else {
    next.x = boundedX;
    next.z = boundedZ;
  }

  // Check reef collisions
  for (const reef of reefs) {
    const dx = next.x - reef.x;
    const dz = next.z - reef.z;
    const dist = Math.hypot(dx, dz);
    if (dist < reef.radius) {
      const nx = dist > 0.01 ? dx / dist : 1;
      const nz = dist > 0.01 ? dz / dist : 0;
      next.x = reef.x + nx * (reef.radius + 0.5);
      next.z = reef.z + nz * (reef.radius + 0.5);
      next.vx *= 0.25;
      next.vz *= 0.25;
      next.isGrounded = true;
      if (currentSpeed > 3.5) {
        next.hull = Math.max(0, next.hull - (reef.isSandbar ? 1.5 : 4.5));
      }
    }
  }

  // Compute wave heave, pitch & roll (never capsizes unreasonably!)
  const bowX = next.x + fwdX * (boat.lengthMeters * 0.35);
  const bowZ = next.z + fwdZ * (boat.lengthMeters * 0.35);
  const sternX = next.x - fwdX * (boat.lengthMeters * 0.35);
  const sternZ = next.z - fwdZ * (boat.lengthMeters * 0.35);
  const portX = next.x - rightX * (boat.beamMeters * 0.45);
  const portZ = next.z - rightZ * (boat.beamMeters * 0.45);
  const stbdX = next.x + rightX * (boat.beamMeters * 0.45);
  const stbdZ = next.z + rightZ * (boat.beamMeters * 0.45);

  const centerH = sampleOceanHeight(next.x, next.z, timeSec, weather.waveHeight);
  const bowH = sampleOceanHeight(bowX, bowZ, timeSec, weather.waveHeight);
  const sternH = sampleOceanHeight(sternX, sternZ, timeSec, weather.waveHeight);
  const portH = sampleOceanHeight(portX, portZ, timeSec, weather.waveHeight);
  const stbdH = sampleOceanHeight(stbdX, stbdZ, timeSec, weather.waveHeight);

  const stabilityDamp = 1.15 - boat.stability * 0.55;
  const targetPitch = Math.atan2(bowH - sternH, boat.lengthMeters) * stabilityDamp + (currentSpeed / 30) * 0.04;
  const targetRoll =
    Math.atan2(portH - stbdH, boat.beamMeters) * stabilityDamp - next.angularVelocity * 0.14;

  next.heave = centerH;
  next.pitch += (Math.max(-0.22, Math.min(0.22, targetPitch)) - next.pitch) * Math.min(1, clampedDt * 6);
  next.roll += (Math.max(-0.24, Math.min(0.24, targetRoll)) - next.roll) * Math.min(1, clampedDt * 6);

  next.speedKnots = Math.hypot(next.vx, next.vz) / KNOTS_TO_UNITS_PER_SEC;
  return next;
}
