import { GRANDE_TERRE_LOCALITIES } from '../data/worldData';
import { Locality, PortCategory, VesselSizeClass } from '../types/game';
import { canVesselDockAtPort } from './dockingManager';

/**
 * Gestionnaire des 12 destinations maritimes de la Grande Terre (Ouest → Est).
 */
export function getMainlandPortsOrderedWestToEast(): Locality[] {
  return [...GRANDE_TERRE_LOCALITIES].sort((a, b) => a.orderIndex - b.orderIndex);
}

export function getMainlandPortsByCategory(category: PortCategory): Locality[] {
  return GRANDE_TERRE_LOCALITIES.filter((p) => p.portCategory === category);
}

export function getAccessibleMainlandPorts(sizeClass: VesselSizeClass): Locality[] {
  return GRANDE_TERRE_LOCALITIES.filter((p) => canVesselDockAtPort(sizeClass, p).allowed);
}
