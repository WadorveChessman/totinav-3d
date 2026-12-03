import {
  ExplorationZone,
  FishingZone,
  Locality,
  PortCategory,
  ReefHazard,
  SeaLane,
  VesselSizeClass,
} from '../types/game';

/**
 * Geographic projection rooted on real North-West & North Haiti coordinates:
 * Reference origin: Canal de la Tortue (lat 19.96°N, lon -72.80°W)
 * East = +X (increasing longitude); South = +Z (decreasing latitude).
 */
export const GEO_ORIGIN = {
  lat: 19.96,
  lon: -72.80,
  scaleX: 1050,
  scaleZ: 1150,
};

export function latLonToWorld(lat: number, lon: number): { x: number; z: number } {
  return {
    x: Math.round((lon - GEO_ORIGIN.lon) * GEO_ORIGIN.scaleX),
    z: Math.round((GEO_ORIGIN.lat - lat) * GEO_ORIGIN.scaleZ),
  };
}

export function realNauticalMilesBetween(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R_NM = 3440.065;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_NM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function defaultDemandsForPort(cat: PortCategory, index: number): Record<string, number> {
  if (cat === 'C') {
    return {
      poisson: 1.24,
      langouste: 1.34,
      cacao: 1.22,
      cafe: 1.18,
      banane: 1.16,
      materiaux: 1.18,
      ciment: 1.2,
    };
  }
  if (cat === 'B') {
    return {
      riz: 1.22,
      farine: 1.2,
      huile_cuisine: 1.18,
      ciment: 1.25,
      savon: 1.18,
    };
  }
  // Cat A small landings rely on everyday food, fuel & hygiene deliveries
  return {
    riz: 1.28,
    farine: 1.25,
    carburant: 1.32,
    savon: 1.22,
    eau_potable: 1.25,
    ...(index % 2 === 0 ? { sucre: 1.2 } : { huile_cuisine: 1.22 }),
  };
}

function defaultSuppliesForPort(island: 'Île de la Tortue' | 'Grande Terre', cat: PortCategory, index: number): Record<string, number> {
  if (island === 'Île de la Tortue') {
    if (cat === 'A') {
      return {
        poisson: 0.76,
        mangue: 0.78,
        banane: 0.82,
        sel: 0.84,
        ...(index % 3 === 0 ? { charbon: 0.8 } : {}),
      };
    }
    return {
      poisson: 0.78,
      mangue: 0.78,
      langouste: 0.8,
      bois: 0.8,
      canne: 0.84,
    };
  }
  return {
    riz: 0.84,
    farine: 0.84,
    ciment: 0.8,
    fer_construction: 0.82,
    carburant: 0.82,
    materiaux: 0.82,
  };
}

function makeTortuePoint(params: {
  id: string;
  name: string;
  orderIndex: number;
  portCategory: PortCategory;
  lat: number;
  lon: number;
  x: number;
  z: number;
  specialty: string;
  description: string;
  hasShipyard?: boolean;
  hasLighthouse?: boolean;
  coordinateStatus?: 'verified' | 'provisional';
  paletteColor?: string;
}): Locality {
  const maxBoatClass: VesselSizeClass =
    params.portCategory === 'C'
      ? 'fret-lourd'
      : params.portCategory === 'B'
        ? 'moyen'
        : 'petit';
  const dockRadius = params.portCategory === 'C' ? 21 : params.portCategory === 'B' ? 16 : 14;
  const portFeeGourdes = params.portCategory === 'C' ? 180 : params.portCategory === 'B' ? 95 : 40;

  return {
    id: params.id,
    name: params.name,
    island: 'Île de la Tortue',
    department: 'Nord-Ouest',
    orderIndex: params.orderIndex,
    portCategory: params.portCategory,
    maxBoatClass,
    portFeeGourdes,
    coordinateStatus: params.coordinateStatus ?? 'provisional',
    lat: params.lat,
    lon: params.lon,
    x: params.x,
    z: params.z,
    dockRadius,
    harborAngle: Math.PI, // All 20 points on Tortuga's SOUTH coast face South (+Z) across Canal de la Tortue
    specialty: params.specialty,
    description: params.description,
    hasShipyard: Boolean(params.hasShipyard),
    hasLighthouse: Boolean(params.hasLighthouse),
    paletteColor: params.paletteColor || (params.portCategory === 'C' ? '#0ea5e9' : params.portCategory === 'B' ? '#14b8a6' : '#22c55e'),
    demandMultipliers: defaultDemandsForPort(params.portCategory, params.orderIndex),
    supplyMultipliers: defaultSuppliesForPort('Île de la Tortue', params.portCategory, params.orderIndex),
  };
}

function makeGrandeTerrePort(params: {
  id: string;
  name: string;
  department: 'Nord-Ouest' | 'Nord';
  orderIndex: number;
  portCategory: PortCategory;
  lat: number;
  lon: number;
  x: number;
  z: number;
  harborAngle: number;
  specialty: string;
  description: string;
  hasShipyard?: boolean;
  hasLighthouse?: boolean;
  coordinateStatus?: 'verified' | 'provisional';
  paletteColor?: string;
  demandOverrides?: Record<string, number>;
  supplyOverrides?: Record<string, number>;
}): Locality {
  const maxBoatClass: VesselSizeClass =
    params.portCategory === 'C'
      ? 'fret-lourd'
      : params.portCategory === 'B'
        ? 'moyen'
        : 'petit';
  const dockRadius = params.portCategory === 'C' ? 28 : params.portCategory === 'B' ? 22 : 18;
  const portFeeGourdes = params.portCategory === 'C' ? 240 : params.portCategory === 'B' ? 120 : 60;

  return {
    id: params.id,
    name: params.name,
    island: 'Grande Terre',
    department: params.department,
    orderIndex: params.orderIndex,
    portCategory: params.portCategory,
    maxBoatClass,
    portFeeGourdes,
    coordinateStatus: params.coordinateStatus ?? 'verified',
    lat: params.lat,
    lon: params.lon,
    x: params.x,
    z: params.z,
    dockRadius,
    harborAngle: params.harborAngle,
    specialty: params.specialty,
    description: params.description,
    hasShipyard: Boolean(params.hasShipyard),
    hasLighthouse: Boolean(params.hasLighthouse),
    paletteColor: params.paletteColor || '#f97316',
    demandMultipliers: { ...defaultDemandsForPort(params.portCategory, params.orderIndex), ...params.demandOverrides },
    supplyMultipliers: { ...defaultSuppliesForPort('Grande Terre', params.portCategory, params.orderIndex), ...params.supplyOverrides },
  };
}

/**
 * 20 points distincts de la côte SUD de l'Île de la Tortue (ordonnés strictement d'Est en Ouest)
 * face à la Grande Terre, avec accès maritime vérifié sur le Canal de la Tortue.
 */
export const TORTUGA_LOCALITIES: Locality[] = [
  makeTortuePoint({
    id: 'tete-de-l-ile',
    name: "Tête-de-l'Île",
    orderIndex: 1,
    portCategory: 'A',
    lat: 20.002,
    lon: -72.602,
    x: 208,
    z: -86,
    specialty: 'Extrémité orientale & Pêche de passe',
    description: "Pointe est de l'Île de la Tortue ouvrant le chenal vers Saint-Louis-du-Nord et le Cap.",
    hasLighthouse: true,
    paletteColor: '#22c55e',
  }),
  makeTortuePoint({
    id: 'coquillage',
    name: 'Coquillage',
    orderIndex: 2,
    portCategory: 'A',
    lat: 20.004,
    lon: -72.624,
    x: 185,
    z: -80,
    specialty: 'Débarcadère sablonneux & Lambis',
    description: 'Anse claire bordée de coquillages servant au ravitaillement des pêcheurs locaux.',
    paletteColor: '#10b981',
  }),
  makeTortuePoint({
    id: 'aux-figuiers',
    name: 'Aux Figuiers',
    orderIndex: 3,
    portCategory: 'A',
    lat: 20.006,
    lon: -72.646,
    x: 162,
    z: -75,
    coordinateStatus: 'verified',
    specialty: 'Village de pêcheurs & Artisanat',
    description: "Petit débarcadère animé de l'est tortugais pour les chaloupes et vivres du jour.",
    paletteColor: '#16a34a',
  }),
  makeTortuePoint({
    id: 'carenage',
    name: 'Carénage',
    orderIndex: 4,
    portCategory: 'A',
    lat: 20.008,
    lon: -72.670,
    x: 136,
    z: -72,
    specialty: 'Crique abritée & Entretien léger',
    description: 'Anse calme utilisée historiquement pour le radoub et le halage des canots.',
    paletteColor: '#059669',
  }),
  makeTortuePoint({
    id: 'pointe-macon',
    name: 'Pointe-Maçon',
    orderIndex: 5,
    portCategory: 'C',
    lat: 20.010,
    lon: -72.697,
    x: 108,
    z: -68,
    coordinateStatus: 'verified',
    specialty: 'Pôle commercial Est & Grand Quai',
    description: 'Port majeur de catégorie C accueillant caboteurs et cargos de matériaux vers Basse-Terre.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#f59e0b',
  }),
  makeTortuePoint({
    id: 'gros-sable',
    name: 'Gros Sable',
    orderIndex: 6,
    portCategory: 'A',
    lat: 20.011,
    lon: -72.726,
    x: 78,
    z: -71,
    specialty: 'Plage de débarquement & Sel marin',
    description: 'Large grève sablonneuse accueillant petites chaloupes et livraisons alimentaires.',
    paletteColor: '#eab308',
  }),
  makeTortuePoint({
    id: 'basse-terre',
    name: 'Basse-Terre',
    orderIndex: 7,
    portCategory: 'C',
    lat: 20.012,
    lon: -72.760,
    x: 42,
    z: -68,
    coordinateStatus: 'verified',
    specialty: 'Chef-lieu maritime & Port principal de la Tortue',
    description: "Cœur économique de l'Île de la Tortue, port profond face à Port-de-Paix et point de départ de votre carrière.",
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#0ea5e9',
  }),
  makeTortuePoint({
    id: 'la-croix',
    name: 'La Croix',
    orderIndex: 8,
    portCategory: 'A',
    lat: 20.014,
    lon: -72.790,
    x: 10,
    z: -71,
    specialty: 'Débarcadère communal & Vivres',
    description: 'Point d’accostage traditionnel à l’ouest immédiat de Basse-Terre.',
    paletteColor: '#0284c7',
  }),
  makeTortuePoint({
    id: 'vieux-fer',
    name: 'Vieux-Fer',
    orderIndex: 9,
    portCategory: 'A',
    lat: 20.015,
    lon: -72.817,
    x: -18,
    z: -73,
    specialty: 'Mouillage côtier & Ferraille marine',
    description: 'Petit point côtier rocailleux desservi par canots et petites chaloupes.',
    paletteColor: '#0369a1',
  }),
  makeTortuePoint({
    id: 'cayonne',
    name: 'Cayonne',
    orderIndex: 10,
    portCategory: 'B',
    lat: 20.017,
    lon: -72.842,
    x: -44,
    z: -74,
    coordinateStatus: 'verified',
    specialty: 'Port local intermédiaire & Fruits tropicaux',
    description: 'Port local actif de la côte sud-ouest réputé pour ses mangues, bananes et poissons.',
    hasShipyard: true,
    paletteColor: '#14b8a6',
  }),
  makeTortuePoint({
    id: 'anse-manchette',
    name: 'Anse-Manchette',
    orderIndex: 11,
    portCategory: 'A',
    lat: 20.018,
    lon: -72.865,
    x: -68,
    z: -76,
    specialty: 'Anse de pêche & Cabotage léger',
    description: 'Anse étroite protégée des alizés, réservée aux petits navires.',
    paletteColor: '#0d9488',
  }),
  makeTortuePoint({
    id: 'pointe-des-oiseaux',
    name: 'Pointe-des-Oiseaux',
    orderIndex: 12,
    portCategory: 'B',
    lat: 20.020,
    lon: -72.888,
    x: -92,
    z: -77,
    specialty: 'Port côtier & Produits agricoles',
    description: 'Cap abrité permettant le transbordement des denrées par bateaux intermédiaires.',
    paletteColor: '#06b6d4',
  }),
  makeTortuePoint({
    id: 'grand-mahe',
    name: 'Grand Mahé',
    orderIndex: 13,
    portCategory: 'B',
    lat: 20.022,
    lon: -72.910,
    x: -116,
    z: -78,
    specialty: 'Port local de Mahé & Langoustes',
    description: 'Mouillage central de l’ouest tortugais pour le fret commercial local.',
    hasLighthouse: true,
    paletteColor: '#0891b2',
  }),
  makeTortuePoint({
    id: 'ti-mahe',
    name: 'Ti Mahé',
    orderIndex: 14,
    portCategory: 'B',
    lat: 20.024,
    lon: -72.931,
    x: -138,
    z: -78,
    specialty: 'Petit port voisin & Quincaillerie côtière',
    description: 'Relais portuaire jumeau de Grand Mahé accueillant les chaloupes de transport.',
    paletteColor: '#38bdf8',
  }),
  makeTortuePoint({
    id: 'monbin',
    name: 'Monbin',
    orderIndex: 15,
    portCategory: 'A',
    lat: 20.026,
    lon: -72.950,
    x: -158,
    z: -80,
    specialty: 'Débarcadère rural & Mangues',
    description: 'Débarcadère agricole au pied des mornes de Monbin.',
    paletteColor: '#6366f1',
  }),
  makeTortuePoint({
    id: 'tamarin',
    name: 'Tamarin',
    orderIndex: 16,
    portCategory: 'B',
    lat: 20.028,
    lon: -72.970,
    x: -178,
    z: -81,
    specialty: 'Port local & Matériaux légers',
    description: 'Point commercial intermédiaire approvisionnant les villages de l’ouest.',
    paletteColor: '#8b5cf6',
  }),
  makeTortuePoint({
    id: 'rosoliere',
    name: 'Rosolière',
    orderIndex: 17,
    portCategory: 'A',
    lat: 20.030,
    lon: -72.989,
    x: -198,
    z: -82,
    specialty: 'Débarcadère de pêche & Artisanat',
    description: 'Crique paisible au bord de la côte sud-ouest accessible par faible tirant d’eau.',
    paletteColor: '#a855f7',
  }),
  makeTortuePoint({
    id: 'la-vallee',
    name: 'La Vallée',
    orderIndex: 18,
    portCategory: 'B',
    lat: 20.032,
    lon: -73.008,
    x: -218,
    z: -83,
    coordinateStatus: 'verified',
    specialty: 'Cabotage, Charpente navale & Chantier',
    description: 'Baie historique de La Vallée où l’on répare les coques et débarque les marchandises.',
    hasShipyard: true,
    paletteColor: '#ec4899',
  }),
  makeTortuePoint({
    id: 'boucan-guepe',
    name: 'Boucan Guêpe',
    orderIndex: 19,
    portCategory: 'A',
    lat: 20.035,
    lon: -73.027,
    x: -238,
    z: -86,
    specialty: 'Crique sauvage & Pêche côtière',
    description: 'Petit débarcadère isolé près de la pointe occidentale de la Tortue.',
    paletteColor: '#f43f5e',
  }),
  makeTortuePoint({
    id: 'pointe-ouest',
    name: 'Pointe-Ouest',
    orderIndex: 20,
    portCategory: 'A',
    lat: 20.039,
    lon: -73.048,
    x: -260,
    z: -92,
    specialty: 'Sentinelle occidentale & Passe du Vent',
    description: 'Dernier point à l’ouest de l’Île de la Tortue face à Jean-Rabel et au Môle.',
    hasLighthouse: true,
    paletteColor: '#fb7185',
  }),
];

/**
 * 12 destinations maritimes de la Grande Terre (ordonnées strictement d'Ouest en Est)
 */
export const GRANDE_TERRE_LOCALITIES: Locality[] = [
  makeGrandeTerrePort({
    id: 'mole-saint-nicolas',
    name: 'Môle-Saint-Nicolas',
    department: 'Nord-Ouest',
    orderIndex: 1,
    portCategory: 'C',
    lat: 19.807,
    lon: -73.376,
    x: -600,
    z: 152,
    harborAngle: -0.32,
    specialty: 'Grande rade naturelle profonde & Phare du Nord-Ouest',
    description: 'Port stratégique profond à l’extrême ouest du Nord-Ouest, ouvert aux grands cargos.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#6366f1',
    demandOverrides: { poisson: 1.25, banane: 1.28, charbon: 1.22 },
    supplyOverrides: { carburant: 0.78, sel: 0.74, ciment: 0.8 },
  }),
  makeGrandeTerrePort({
    id: 'baie-de-henne',
    name: 'Baie-de-Henne',
    department: 'Nord-Ouest',
    orderIndex: 2,
    portCategory: 'B',
    lat: 19.670,
    lon: -73.208,
    x: -490,
    z: 184,
    harborAngle: 0,
    specialty: 'Baie côtière abritée & Échanges vivriers',
    description: 'Baie du littoral sud-ouest du Nord-Ouest reliée par cabotage côtier.',
    paletteColor: '#8b5cf6',
    demandOverrides: { riz: 1.26, ciment: 1.24, fer_construction: 1.25 },
    supplyOverrides: { sel: 0.72, mangue: 0.8, canne: 0.82 },
  }),
  makeGrandeTerrePort({
    id: 'jean-rabel',
    name: 'Jean-Rabel',
    department: 'Nord-Ouest',
    orderIndex: 3,
    portCategory: 'C',
    lat: 19.854,
    lon: -73.191,
    x: -380,
    z: 110,
    harborAngle: 0.12,
    specialty: 'Grand centre ouest, Sel & Vivres',
    description: 'Port majeur de la côte nord-ouest doté d’un quai commercial accueillant le fret lourd.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#a855f7',
    demandOverrides: { bois: 1.28, ciment: 1.22, cafe: 1.2 },
    supplyOverrides: { sel: 0.7, mangue: 0.78, charbon: 0.78 },
  }),
  makeGrandeTerrePort({
    id: 'port-de-paix',
    name: 'Port-de-Paix',
    department: 'Nord-Ouest',
    orderIndex: 4,
    portCategory: 'C',
    lat: 19.939,
    lon: -72.832,
    x: -36,
    z: 76,
    harborAngle: 0,
    specialty: 'Métropole maritime du Nord-Ouest & Chantier naval',
    description: 'Grand pôle logistique face à Basse-Terre, hub central des marchandises et navires lourds.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#f97316',
    demandOverrides: { poisson: 1.26, langouste: 1.35, corail: 1.3, sel: 1.2 },
    supplyOverrides: { riz: 0.8, farine: 0.82, ciment: 0.76, fer_construction: 0.78, carburant: 0.78 },
  }),
  makeGrandeTerrePort({
    id: 'saint-louis-du-nord',
    name: 'Saint-Louis-du-Nord',
    department: 'Nord-Ouest',
    orderIndex: 5,
    portCategory: 'C',
    lat: 19.933,
    lon: -72.696,
    x: 112,
    z: 80,
    harborAngle: 0,
    specialty: 'Café, Cacao & Quai commercial profond',
    description: 'Grand port actif du Nord-Ouest relié directement à Pointe-Maçon et Cap-Haïtien.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#84cc16',
    demandOverrides: { langouste: 1.28, ciment: 1.22, carburant: 1.18 },
    supplyOverrides: { cafe: 0.74, cacao: 0.74, banane: 0.8 },
  }),
  makeGrandeTerrePort({
    id: 'anse-a-foleur',
    name: 'Anse-à-Foleur',
    department: 'Nord-Ouest',
    orderIndex: 6,
    portCategory: 'B',
    lat: 19.887,
    lon: -72.615,
    x: 205,
    z: 102,
    harborAngle: -0.1,
    specialty: 'Cacao fin, Épices & Baie intermédiaire',
    description: 'Port local pittoresque adossé aux montagnes, accessible aux navires petits et moyens.',
    paletteColor: '#ec4899',
    demandOverrides: { farine: 1.24, huile_cuisine: 1.25, savon: 1.22 },
    supplyOverrides: { cacao: 0.7, epice: 0.72, charbon: 0.8 },
  }),
  makeGrandeTerrePort({
    id: 'borgne',
    name: 'Borgne',
    department: 'Nord',
    orderIndex: 7,
    portCategory: 'A',
    lat: 19.845,
    lon: -72.525,
    x: 295,
    z: 120,
    harborAngle: -0.08,
    coordinateStatus: 'provisional',
    specialty: 'Petit port côtier du Nord & Agriculture',
    description: 'Anse côtière du département du Nord ouverte aux embarcations à faible tirant d’eau.',
    paletteColor: '#10b981',
    demandOverrides: { riz: 1.26, ciment: 1.28, savon: 1.24 },
    supplyOverrides: { cacao: 0.76, banane: 0.76, mangue: 0.78 },
  }),
  makeGrandeTerrePort({
    id: 'port-margot',
    name: 'Port-Margot',
    department: 'Nord',
    orderIndex: 8,
    portCategory: 'A',
    lat: 19.778,
    lon: -72.425,
    x: 385,
    z: 136,
    harborAngle: -0.06,
    coordinateStatus: 'provisional',
    specialty: 'Débarcadère agricole & Fruits du Nord',
    description: 'Petit débarcadère traditionnel du Nord desservant la plaine agricole de Margot.',
    paletteColor: '#14b8a6',
    demandOverrides: { carburant: 1.28, farine: 1.24, outil: 1.25 },
    supplyOverrides: { banane: 0.74, canne: 0.76, cafe: 0.78 },
  }),
  makeGrandeTerrePort({
    id: 'limbe',
    name: 'Limbé',
    department: 'Nord',
    orderIndex: 9,
    portCategory: 'B',
    lat: 19.704,
    lon: -72.400,
    x: 440,
    z: 162,
    harborAngle: 0,
    coordinateStatus: 'provisional',
    specialty: 'Baie de Limbé & Commerce régional',
    description: 'Port local du Nord recevant marchandises commerciales et produits agricoles.',
    paletteColor: '#06b6d4',
    demandOverrides: { poisson: 1.24, ciment: 1.22, cos_lotion: 1.2 },
    supplyOverrides: { canne: 0.74, cacao: 0.78, bois: 0.8 },
  }),
  makeGrandeTerrePort({
    id: 'bas-limbe',
    name: 'Bas-Limbé',
    department: 'Nord',
    orderIndex: 10,
    portCategory: 'A',
    lat: 19.782,
    lon: -72.365,
    x: 495,
    z: 132,
    harborAngle: -0.06,
    coordinateStatus: 'provisional',
    specialty: 'Embouchure côtière & Pêche artisanale',
    description: 'Petit débarcadère littoral réservé aux chaloupes et embarcations légères.',
    paletteColor: '#0ea5e9',
    demandOverrides: { riz: 1.26, farine: 1.22, carburant: 1.25 },
    supplyOverrides: { poisson: 0.78, banane: 0.76, mangue: 0.8 },
  }),
  makeGrandeTerrePort({
    id: 'acul-du-nord',
    name: 'Acul-du-Nord',
    department: 'Nord',
    orderIndex: 11,
    portCategory: 'C',
    lat: 19.680,
    lon: -72.318,
    x: 545,
    z: 164,
    harborAngle: 0,
    specialty: 'Baie historique profonde & Grand mouillage',
    description: 'Vaste baie profonde du Nord adaptée aux caboteurs et grands navires commerciaux.',
    hasLighthouse: true,
    paletteColor: '#f59e0b',
    demandOverrides: { langouste: 1.3, ciment: 1.22, tissu: 1.2 },
    supplyOverrides: { cacao: 0.76, cafe: 0.76, rhum: 0.82 },
  }),
  makeGrandeTerrePort({
    id: 'cap-haitien',
    name: 'Cap-Haïtien',
    department: 'Nord',
    orderIndex: 12,
    portCategory: 'C',
    lat: 19.759,
    lon: -72.201,
    x: 625,
    z: 144,
    harborAngle: -0.22,
    specialty: 'Grand Port Historique du Nord, Fret Lourd & Export',
    description: 'Métropole portuaire du Nord dotée de quais profonds pour les plus grands navires de fret.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#ef4444',
    demandOverrides: { langouste: 1.42, poisson: 1.26, cacao: 1.24, cafe: 1.22 },
    supplyOverrides: {
      ciment: 0.72,
      fer_construction: 0.74,
      rhum: 0.74,
      cos_lotion: 0.76,
      materiaux: 0.74,
      carburant: 0.78,
    },
  }),
];

/**
 * Tous les 32 lieux maritimes officiels et distincts de TÒTINAV 6.6.6 (20 Tortue + 12 Grande Terre).
 */
export const LOCALITIES: Locality[] = [...TORTUGA_LOCALITIES, ...GRANDE_TERRE_LOCALITIES];

export const REEF_HAZARDS: ReefHazard[] = [
  { id: 'recif-cayonne', name: 'Récif de Cayonne', x: -62, z: -36, radius: 11, isSandbar: false },
  { id: 'banc-tortue', name: 'Banc de Sable la Tortue', x: -20, z: -34, radius: 11, isSandbar: true },
  { id: 'haut-fond-mahe', name: 'Haut-Fond Nord Tortue', x: -115, z: -186, radius: 14, isSandbar: false },
  { id: 'recif-pointe-macon', name: 'Brisants Pointe-Maçon', x: 122, z: -28, radius: 12, isSandbar: false },
  { id: 'banc-saint-louis', name: 'Banc Saint-Louis', x: 156, z: 42, radius: 13, isSandbar: true },
  { id: 'recif-anse', name: "Récif d'Anse-à-Foleur", x: 252, z: 68, radius: 14, isSandbar: false },
  { id: 'banc-cap', name: 'Passe du Cap-Haïtien', x: 585, z: 98, radius: 15, isSandbar: true },
  { id: 'ecueil-jean-rabel', name: 'Écueils de Jean-Rabel', x: -315, z: 54, radius: 14, isSandbar: false },
  { id: 'recif-baie-henne', name: 'Récif du Môle & Baie-de-Henne', x: -530, z: 108, radius: 14, isSandbar: false },
];

export const FISHING_ZONES: FishingZone[] = [
  { id: 'fz-canal-ouest', name: 'Fosse du Canal Ouest', x: -118, z: 4, radius: 34, fishYieldMultiplier: 1.2, rareSpecies: 'Vivaneau rouge' },
  { id: 'fz-canal-est', name: "Courant d'Aux Figuiers", x: 158, z: -4, radius: 36, fishYieldMultiplier: 1.35, rareSpecies: 'Dorade coryphène' },
  { id: 'fz-nord-tortue', name: 'Grand Large de Tortue', x: -10, z: -215, radius: 40, fishYieldMultiplier: 1.6, rareSpecies: 'Thazard & Langouste royale' },
  { id: 'fz-baie-cap', name: "Baie de l'Acul & Cap", x: 505, z: 72, radius: 38, fishYieldMultiplier: 1.4, rareSpecies: 'Mérou tacheté' },
  { id: 'fz-jean-rabel', name: 'Bancs de Jean-Rabel & Môle', x: -460, z: 32, radius: 36, fishYieldMultiplier: 1.35, rareSpecies: 'Lambis & Vivaneau' },
];

export const EXPLORATION_ZONES: ExplorationZone[] = [
  {
    id: 'exp-grotte-boucanier',
    name: 'Crique des Boucaniers',
    x: -155,
    z: -195,
    radius: 26,
    rewardGourdes: 2400,
    rewardRep: 35,
    story: 'Ancien mouillage secret de la côte nord de la Tortue caché entre deux falaises calcaires.',
  },
  {
    id: 'exp-lagon-emeraude',
    name: "Lagon Émeraude de Tête-de-l'Île",
    x: 245,
    z: -74,
    radius: 26,
    rewardGourdes: 2800,
    rewardRep: 40,
    story: "Eaux cristallines protégées par un cordon corallien à la pointe est de l'Île de la Tortue.",
  },
  {
    id: 'exp-epave-canal',
    name: 'Haut-Fond du Galion',
    x: -225,
    z: 12,
    radius: 25,
    rewardGourdes: 3400,
    rewardRep: 50,
    story: 'Vestiges maritimes reposant sous les eaux turquoise entre Pointe-Ouest et Jean-Rabel.',
  },
  {
    id: 'exp-baie-picolet',
    name: 'Fort Picolet (Cap-Haïtien)',
    x: 650,
    z: 96,
    radius: 28,
    rewardGourdes: 3800,
    rewardRep: 55,
    story: "Sentinelle historique gardant l'entrée de la rade du Cap-Haïtien.",
  },
];

export const SEA_LANES: SeaLane[] = [
  {
    id: 'lane-canal-central',
    fromPortId: 'basse-terre',
    toPortId: 'port-de-paix',
    waypoints: [
      { x: 40, z: -42 },
      { x: 2, z: 0 },
      { x: -34, z: 42 },
    ],
  },
  {
    id: 'lane-pdp-saint-louis',
    fromPortId: 'port-de-paix',
    toPortId: 'saint-louis-du-nord',
    waypoints: [
      { x: 10, z: 38 },
      { x: 65, z: 38 },
      { x: 112, z: 46 },
    ],
  },
  {
    id: 'lane-pdp-jean-rabel',
    fromPortId: 'port-de-paix',
    toPortId: 'jean-rabel',
    waypoints: [
      { x: -120, z: 38 },
      { x: -245, z: 36 },
      { x: -375, z: 76 },
    ],
  },
  {
    id: 'lane-jr-mole',
    fromPortId: 'jean-rabel',
    toPortId: 'mole-saint-nicolas',
    waypoints: [
      { x: -455, z: 75 },
      { x: -555, z: 78 },
      { x: -618, z: 124 },
    ],
  },
  {
    id: 'lane-sl-cap',
    fromPortId: 'saint-louis-du-nord',
    toPortId: 'cap-haitien',
    waypoints: [
      { x: 205, z: 46 },
      { x: 385, z: 72 },
      { x: 545, z: 104 },
      { x: 618, z: 116 },
    ],
  },
];

const LEGACY_PORT_ALIASES: Record<string, string> = {
  mahe: 'grand-mahe',
  'la-pointe': 'saint-louis-du-nord',
};

export function resolvePortIdAlias(id: string): string {
  return LEGACY_PORT_ALIASES[id] || id;
}

export function getLocalityById(id: string): Locality | undefined {
  const resolved = resolvePortIdAlias(id);
  return LOCALITIES.find((l) => l.id === resolved);
}
