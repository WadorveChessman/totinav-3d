import { BoatSpec, Locality, PortCategory, VesselSizeClass } from '../types/game';

const SIZE_ORDER: Record<VesselSizeClass, number> = {
  petit: 1,
  moyen: 2,
  grand: 3,
  'fret-lourd': 4,
};

export function compareVesselSize(a: VesselSizeClass, b: VesselSizeClass): number {
  return SIZE_ORDER[a] - SIZE_ORDER[b];
}

export function getPortCategoryLabel(category: PortCategory): string {
  switch (category) {
    case 'A':
      return 'Catégorie A · Petit débarcadère';
    case 'B':
      return 'Catégorie B · Port local intermédiaire';
    case 'C':
      return 'Catégorie C · Grand port commercial';
  }
}

export function canVesselDockAtPort(
  vesselOrClass: BoatSpec | VesselSizeClass,
  port: Locality
): { allowed: boolean; reason?: string } {
  const vesselClass: VesselSizeClass =
    typeof vesselOrClass === 'string' ? vesselOrClass : vesselOrClass.sizeClass;

  if (SIZE_ORDER[vesselClass] <= SIZE_ORDER[port.maxBoatClass]) {
    return { allowed: true };
  }

  const portLabel = getPortCategoryLabel(port.portCategory);
  return {
    allowed: false,
    reason: `Tirant d'eau trop élevé pour ${port.name} (${portLabel}). Navire plus léger requis.`,
  };
}
