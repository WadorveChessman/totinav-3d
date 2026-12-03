import { TORTUGA_LOCALITIES } from '../data/worldData';
import { Locality, PortCategory, VesselSizeClass } from '../types/game';
import { canVesselDockAtPort } from './dockingManager';

/**
 * Gestionnaire des 20 points d'embarquement de la côte sud de l'Île de la Tortue (Est → Ouest).
 */
export function getTortugaPortsOrderedEastToWest(): Locality[] {
  return [...TORTUGA_LOCALITIES].sort((a, b) => a.orderIndex - b.orderIndex);
}

export function getTortugaPortsByCategory(category: PortCategory): Locality[] {
  return TORTUGA_LOCALITIES.filter((p) => p.portCategory === category);
}

export function getAccessibleTortugaPorts(sizeClass: VesselSizeClass): Locality[] {
  return TORTUGA_LOCALITIES.filter((p) => canVesselDockAtPort(sizeClass, p).allowed);
}
