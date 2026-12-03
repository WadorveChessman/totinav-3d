import { getProductById } from '../data/economyData';
import { BoatSpec, CargoItem } from '../types/game';

export function getTotalCargoWeightKg(cargo: CargoItem[]): number {
  return Math.round(
    cargo.reduce((sum, item) => {
      const prod = getProductById(item.productId);
      return sum + (prod ? prod.weightKg * item.quantity : 0);
    }, 0) * 10
  ) / 10;
}

export function getTotalCargoVolumeM3(cargo: CargoItem[]): number {
  return Math.round(
    cargo.reduce((sum, item) => {
      const prod = getProductById(item.productId);
      return sum + (prod ? prod.volumeM3 * item.quantity : 0);
    }, 0) * 100
  ) / 100;
}

export function getTotalCargoUnits(cargo: CargoItem[]): number {
  return cargo.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
}

export function getCargoFillRatios(
  cargo: CargoItem[],
  boat: Pick<BoatSpec, 'cargoCapacityKg' | 'cargoVolumeM3'>
): {
  weightKg: number;
  maxWeightKg: number;
  weightPct: number;
  volumeM3: number;
  maxVolumeM3: number;
  volumePct: number;
  limitingPct: number;
} {
  const weightKg = getTotalCargoWeightKg(cargo);
  const volumeM3 = getTotalCargoVolumeM3(cargo);
  const maxWeightKg = Math.max(1, boat.cargoCapacityKg);
  const maxVolumeM3 = Math.max(0.1, boat.cargoVolumeM3);
  const weightPct = Math.round((weightKg / maxWeightKg) * 100);
  const volumePct = Math.round((volumeM3 / maxVolumeM3) * 100);
  return {
    weightKg,
    maxWeightKg,
    weightPct,
    volumeM3,
    maxVolumeM3,
    volumePct,
    limitingPct: Math.max(weightPct, volumePct),
  };
}

export function canFitCargoInBoat(
  existingCargo: CargoItem[],
  additionalWeightKg: number,
  additionalVolumeM3: number,
  boat: Pick<BoatSpec, 'cargoCapacityKg' | 'cargoVolumeM3'>
): { ok: boolean; reason?: string } {
  const currentKg = getTotalCargoWeightKg(existingCargo);
  const currentM3 = getTotalCargoVolumeM3(existingCargo);
  if (currentKg + additionalWeightKg > boat.cargoCapacityKg + 0.01) {
    return {
      ok: false,
      reason: `Poids excessif (${Math.round(currentKg + additionalWeightKg)} / ${boat.cargoCapacityKg} kg).`,
    };
  }
  if (currentM3 + additionalVolumeM3 > boat.cargoVolumeM3 + 0.01) {
    return {
      ok: false,
      reason: `Volume insuffisant (${(currentM3 + additionalVolumeM3).toFixed(2)} / ${boat.cargoVolumeM3} m³).`,
    };
  }
  return { ok: true };
}
