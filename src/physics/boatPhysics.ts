import { BoatSpec, PlayerBoatState, ReefHazard, WeatherState } from '../types/game';
import { LOCALITIES, REEF_HAZARDS } from '../data/worldData';

export const KNOTS_TO_UNITS_PER_SEC = 0.72;

/**
 * Deterministic 4-component swell height matching the OceanSystem GLSL vertex shader 1:1.
 */
export function sampleOceanHeight(x: number, z: number, timeSec: number, waveHeight: number): number {
  const amp = Math.max(0.14, waveHeight * 0.52);
  const storm = Math.max(0, Math.min(1, (waveHeight - 0.9) / 2.2));
  const w1 = Math.sin(x * 0.042 + z * 0.028 + timeSec * 1.48) * amp * 0.48;
  const w2 = Math.cos(x * 0.024 - z * 0.056 + timeSec * 1.18) * amp * 0.27;
  const w3 = Math.sin((x * 0.85 + z * 0.65) * 0.088 - timeSec * 2.15) * amp * (0.14 + storm * 0.08);
  const w4 = Math.cos((x * 0.55 - z * 0.95) * 0.135 + timeSec * 2.85) * amp * (0.06 + storm * 0.12);
  return w1 + w2 + w3 + w4;
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Piecewise coastline latitude Z for Grande Terre from Môle-Saint-Nicolas (West) to Cap-Haïtien (East).
 * Larger Z = further south; smaller Z = further north toward sea.
 */
const GRANDE_TERRE_COAST_POINTS: Array<[number, number]> = [
  [-720, 215],
  [-650, 175],
  [-600, 166], // Môle-Saint-Nicolas
  [-545, 162], // Cap Foux headland
  [-490, 200], // Baie-de-Henne cove
  [-435, 144],
  [-380, 124], // Jean-Rabel
  [-210, 98],
  [-36, 90],   // Port-de-Paix
  [112, 94],   // Saint-Louis-du-Nord
  [205, 116],  // Anse-à-Foleur
  [295, 134],  // Borgne
  [385, 150],  // Port-Margot
  [440, 178],  // Limbé bay
  [495, 146],  // Bas-Limbé
  [545, 180],  // Acul-du-Nord bay
  [625, 160],  // Cap-Haïtien
  [740, 188],
];

export function sampleGrandeTerreShoreZ(x: number): number {
  if (x <= GRANDE_TERRE_COAST_POINTS[0][0]) return GRANDE_TERRE_COAST_POINTS[0][1];
  const last = GRANDE_TERRE_COAST_POINTS[GRANDE_TERRE_COAST_POINTS.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < GRANDE_TERRE_COAST_POINTS.length; i++) {
    const [x0, z0] = GRANDE_TERRE_COAST_POINTS[i - 1];
    const [x1, z1] = GRANDE_TERRE_COAST_POINTS[i];
    if (x <= x1) {
      const t = (x - x0) / (x1 - x0);
      const smooth = t * t * (3 - 2 * t);
      return z0 + (z1 - z0) * smooth;
    }
  }
  return 150;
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

  const boatDirX = Math.sin(heading);
  const boatDirZ = -Math.cos(heading);
  const windDirX = Math.cos(windAngle);
  const windDirZ = Math.sin(windAngle);

  const dot = boatDirX * windDirX + boatDirZ * windDirZ;

  let angleEfficiency: number;
  if (boat.hasVoilier2WindUpgrade) {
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
 * Computes terrain height at (x, z) for Île de la Tortue & Grande Terre so boats smoothly steer/bounce
 * off beaches & cliffs while all 32 ports (20 Tortuga South + 12 Grande Terre) remain deep and accessible.
 * Positive values are land above water; negative values are submerged seabed.
 */
export function sampleIslandTerrainHeight(x: number, z: number): number {
  let h = -8;

  // 1. Île de la Tortue (spans x: -275..+222, south shore along z = -78..-100, north Atlantic shore ~ -172)
  const tortueDx = (x + 26) / 252;
  const tortueDz = (z + 130 + tortueDx * 5) / 46;
  const tortueDist = Math.sqrt(tortueDx * tortueDx + tortueDz * tortueDz);
  if (tortueDist < 1.32) {
    const ridge = Math.max(0, 1 - tortueDist * tortueDist) * 26;
    const detail = Math.sin(x * 0.042) * 1.9 + Math.cos(z * 0.068) * 1.5;
    h = Math.max(h, ridge + detail - 3.6);
  }

  // 2. Grande Terre mainland coast (from Môle-Saint-Nicolas in West to Cap-Haïtien in East)
  const coastCurveZ = sampleGrandeTerreShoreZ(x);
  if (z > coastCurveZ - 16) {
    const inland = z - coastCurveZ;
    const baseSlope = inland * 0.4;
    const hills =
      inland > 6
        ? (Math.sin(x * 0.022) * 0.5 + 0.5) * Math.min(30, inland * 0.28) +
          Math.cos(x * 0.05 + z * 0.04) * 2.4
        : 0;
    h = Math.max(h, baseSlope + hills - 1.4);
  }

  // 3. Carve navigable harbor basins around all 32 ports so piers meet shore while berths & channels stay deep
  for (let i = 0; i < LOCALITIES.length; i++) {
    const port = LOCALITIES[i];
    const dx = x - port.x;
    const dz = z - port.z;
    const dist = Math.hypot(dx, dz);
    const carveR = port.dockRadius * 1.05;
    if (dist < carveR) {
      const carveFactor = Math.max(0, 1 - dist / carveR);
      h = Math.min(h, -2.6 * carveFactor + h * (1 - carveFactor));
    }
    // Also guarantee clear water at seaward channel entrance
    const entryX = port.x + Math.sin(port.harborAngle) * 18;
    const entryZ = port.z - Math.cos(port.harborAngle) * 18;
    const eDist = Math.hypot(x - entryX, z - entryZ);
    if (eDist < 14) {
      const eFactor = 1 - eDist / 14;
      h = Math.min(h, -3.2 * eFactor + h * (1 - eFactor));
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
  cargoVolumeM3?: number;
  towingDragFactor?: number; // 0..0.45 when towing another vessel
  engineDisabled?: boolean;
  steeringDamaged?: boolean;
  floodFactor?: number; // 0..1
  beginnerAssist?: boolean;
  assistTargetAngle?: number | null; // target heading in radians when route is active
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
      const rate = input.throttleDelta > 0 ? 1.08 : 0.95;
      next.throttle = Math.max(-0.38, Math.min(1.0, next.throttle + input.throttleDelta * clampedDt * rate));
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

  // Optional gentle beginner assist: subtle rudder stability & reef buffer ONLY when player isn't actively turning
  let effectiveRudder = input.rudder;
  if (input.beginnerAssist && Math.abs(input.rudder) < 0.08 && state.speedKnots > 1.2) {
    let assistRudder = 0;
    if (typeof input.assistTargetAngle === 'number' && !Number.isNaN(input.assistTargetAngle)) {
      const diff = normalizeAngle(input.assistTargetAngle - next.heading);
      assistRudder += Math.max(-0.14, Math.min(0.14, -diff * 0.35));
    }
    for (const reef of reefs) {
      const dx = next.x - reef.x;
      const dz = next.z - reef.z;
      const dist = Math.hypot(dx, dz);
      const safeBuffer = reef.radius + 16;
      if (dist < safeBuffer && dist > 0.1) {
        const awayHeading = Math.atan2(dx, -dz);
        const awayDiff = normalizeAngle(awayHeading - next.heading);
        assistRudder += Math.max(-0.18, Math.min(0.18, -awayDiff * 0.45));
      }
    }
    effectiveRudder = Math.max(-0.24, Math.min(0.24, assistRudder));
  }
  next.rudder = effectiveRudder;

  // Cargo weight & volume + flooding + towing drag realistically affect inertia, speed, draft & turn rate
  const weightRatio = Math.min(1.35, Math.max(0, input.cargoWeightKg / Math.max(1, boat.cargoCapacityKg)));
  const volumeRatio =
    typeof input.cargoVolumeM3 === 'number' && boat.cargoVolumeM3 > 0
      ? Math.min(1.35, Math.max(0, input.cargoVolumeM3 / boat.cargoVolumeM3))
      : weightRatio * 0.85;
  const loadRatio = Math.max(weightRatio, volumeRatio * 0.9);
  const floodPenalty = (input.floodFactor ?? 0) * 0.42;
  const towPenalty = input.towingDragFactor ?? 0;

  const massFactor = 1 / (1 + loadRatio * 0.32 + floodPenalty + towPenalty);
  const speedCargoPenalty = 1 - Math.min(0.28, loadRatio * 0.22);
  const targetDraftSink = Math.min(0.42, loadRatio * (0.14 + Math.min(0.24, boat.draftMeters * 0.08)));
  next.draftSink = (next.draftSink ?? 0) + (targetDraftSink - (next.draftSink ?? 0)) * Math.min(1, clampedDt * 4);

  // Propulsion thrust (reverse is weaker & more controlled than forward cruise)
  const maxUnitsPerSec = boat.maxSpeedKnots * KNOTS_TO_UNITS_PER_SEC * speedCargoPenalty;
  let thrustUnits = 0;

  if (boat.enginePower > 0 && !input.engineDisabled && (boat.maxFuel === 0 || next.fuel > 0)) {
    const reverseEfficiency = next.throttle < 0 ? 0.68 : 1.0;
    const motorPower = next.throttle * reverseEfficiency * boat.enginePower * maxUnitsPerSec * 1.35;
    thrustUnits += motorPower;

    if (boat.maxFuel > 0 && Math.abs(next.throttle) > 0.03) {
      const cargoFuelMult = 1 + loadRatio * 0.18;
      next.fuel = Math.max(0, next.fuel - boat.fuelBurnPerSec * cargoFuelMult * Math.abs(next.throttle) * clampedDt);
    }
  } else if (boat.maxFuel > 0 && next.fuel <= 0 && !input.engineDisabled && boat.propulsion === 'motor') {
    thrustUnits += next.throttle * maxUnitsPerSec * 0.16;
  }

  if (boat.sailEfficiency > 0) {
    const sheetMatch = 1 - Math.abs((next.sailSheetAngle ?? 0) - 0.15) * 0.22;
    const sailFactor =
      computeSailPropulsionFactor(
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

  // Hydrodynamic hull drag + wave chop resistance (large heavy hulls resist waves better)
  const forwardVel = next.vx * fwdX + next.vz * fwdZ;
  const rightX = Math.cos(next.heading);
  const rightZ = Math.sin(next.heading);
  const lateralVel = next.vx * rightX + next.vz * rightZ;

  const waveResistance =
    Math.max(0, (weather.waveHeight - 0.85) * 0.16) *
    (1.15 - boat.stability * 0.35) *
    (1.15 - (boat.waveResistance ?? 0.6) * 0.35);
  const fwdDrag = (input.brake ? 3.8 : 1.12) + waveResistance + loadRatio * 0.12;
  const dampedFwd = forwardVel * Math.exp(-fwdDrag * clampedDt);
  const dampedLat = lateralVel * Math.exp(-(4.2 + loadRatio * 0.5) * clampedDt);

  next.vx = fwdX * dampedFwd + rightX * dampedLat;
  next.vz = fwdZ * dampedFwd + rightZ * dampedLat;

  const currentSpeed = Math.hypot(next.vx, next.vz);
  const stormCapMult = 1 - Math.max(0, (weather.waveHeight - 1.4) * 0.08 * (1.15 - (boat.waveResistance ?? 0.6) * 0.4));
  const hardCap =
    maxUnitsPerSec * 1.25 * Math.max(0.72, stormCapMult) * (1 - floodPenalty * 0.4 - towPenalty * 0.35);
  if (currentSpeed > hardCap) {
    const scale = hardCap / currentSpeed;
    next.vx *= scale;
    next.vz *= scale;
  }

  // Rudder turning rate slows smoothly when heavily loaded or large vessel
  const speedRatio = Math.min(1, currentSpeed / Math.max(0.5, maxUnitsPerSec * 0.35));
  const reverseSign = dampedFwd < -0.5 ? -1 : 1;
  const steeringMult = (input.steeringDamaged ? 0.42 : 1.0) * (1 - Math.min(0.28, loadRatio * 0.2));
  const targetAngVel = -next.rudder * boat.turnRate * steeringMult * (0.35 + 0.65 * speedRatio) * reverseSign;
  next.angularVelocity += (targetAngVel - next.angularVelocity) * Math.min(1, clampedDt * (6 - Math.min(2.2, loadRatio * 1.4)));
  next.heading = (next.heading + next.angularVelocity * clampedDt) % (Math.PI * 2);

  // Integrate position across the expanded North-West / North Haiti coastline
  const candX = next.x + next.vx * clampedDt;
  const candZ = next.z + next.vz * clampedDt;

  const boundedX = Math.max(-720, Math.min(730, candX));
  const boundedZ = Math.max(-360, Math.min(340, candZ));

  // Coastline collision
  const landH = sampleIslandTerrainHeight(boundedX, boundedZ);
  next.isGrounded = false;
  if (landH > -0.15) {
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

  // Reef collisions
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

  // Wave heave, pitch & roll synced 1:1 with OceanSystem shader + cargo load heel/stability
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

  const cargoRollSensitivity = 1 + Math.max(0, loadRatio - 0.55) * 0.35;
  const stabilityDamp = (1.2 - boat.stability * 0.52) * cargoRollSensitivity;
  const targetPitch = Math.atan2(bowH - sternH, boat.lengthMeters) * stabilityDamp + (currentSpeed / 30) * 0.04;
  const targetRoll =
    Math.atan2(portH - stbdH, boat.beamMeters) * stabilityDamp - next.angularVelocity * (0.14 + loadRatio * 0.06);

  next.heave = centerH - (next.draftSink ?? 0);
  next.pitch += (Math.max(-0.24, Math.min(0.24, targetPitch)) - next.pitch) * Math.min(1, clampedDt * 6);
  next.roll += (Math.max(-0.26, Math.min(0.26, targetRoll)) - next.roll) * Math.min(1, clampedDt * 6);

  next.speedKnots = Math.hypot(next.vx, next.vz) / KNOTS_TO_UNITS_PER_SEC;
  return next;
}
