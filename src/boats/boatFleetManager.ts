import { BOATS_CATALOG, getBoatById } from '../data/boatsData';
import { getCareerLevelForXp } from '../difficulty/careerProgression';
import { BoatSpec, FleetVesselHealth, PlayerCareerState } from '../types/game';

export interface BoatUnlockStatus {
  boat: BoatSpec;
  owned: boolean;
  isActive: boolean;
  unlockedByLevel: boolean;
  affordable: boolean;
  canBuy: boolean;
  reason?: string;
}

export function getBoatUnlockStatuses(career: PlayerCareerState): BoatUnlockStatus[] {
  const level = career.careerLevel || getCareerLevelForXp(career.xp ?? 0).level;
  return BOATS_CATALOG.map((boat) => {
    const owned = career.ownedBoatIds.includes(boat.id);
    const isActive = career.activeBoatId === boat.id;
    const unlockedByLevel = level >= boat.requiredLevel;
    const affordable = career.gourdes >= boat.price;
    const canBuy = !owned && unlockedByLevel && affordable;
    let reason: string | undefined;
    if (!owned) {
      if (!unlockedByLevel) reason = `Niveau ${boat.requiredLevel} requis`;
      else if (!affordable) reason = `${boat.price.toLocaleString('fr-FR')} HTG requis`;
    }
    return { boat, owned, isActive, unlockedByLevel, affordable, canBuy, reason };
  });
}

export function getVesselHealth(career: PlayerCareerState, boatId: string): FleetVesselHealth {
  const spec = getBoatById(boatId);
  const stored = career.fleetHealth?.[boatId];
  if (stored) return stored;
  return {
    hull: spec.maxHull,
    fuel: spec.maxFuel,
    wearPct: 0,
  };
}

export function updateVesselHealth(
  career: PlayerCareerState,
  boatId: string,
  hull: number,
  fuel: number
): PlayerCareerState {
  const spec = getBoatById(boatId);
  const clampedHull = Math.max(0, Math.min(spec.maxHull, hull));
  const clampedFuel = Math.max(0, Math.min(spec.maxFuel, fuel));
  const wearPct = Math.round((1 - clampedHull / Math.max(1, spec.maxHull)) * 100);
  return {
    ...career,
    fleetHealth: {
      ...(career.fleetHealth || {}),
      [boatId]: {
        hull: clampedHull,
        fuel: clampedFuel,
        wearPct,
      },
    },
  };
}
