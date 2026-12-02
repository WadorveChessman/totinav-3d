import { ExplorationZone, FishingZone, Locality, ReefHazard, SeaLane } from '../types/game';

/**
 * Geographic projection rooted on real North-West Haiti coordinates:
 * Reference origin: Canal de la Tortue (lat 19.96°N, lon -72.80°W)
 * Note: East (+X) corresponds to increasing longitude; South (+Z) corresponds to decreasing latitude.
 */
export const GEO_ORIGIN = {
  lat: 19.96,
  lon: -72.80,
  scaleX: 1100, // units per degree lon (~104 km/deg scaled cleanly for 3D playability)
  scaleZ: 1200, // units per degree lat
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

export const LOCALITIES: Locality[] = [
  // ÎLE DE LA TORTUE (6 localités)
  {
    id: 'basse-terre',
    name: 'Basse-Terre',
    island: 'Île de la Tortue',
    lat: 20.008,
    lon: -72.796,
    x: 4,
    z: -74,
    dockRadius: 28,
    harborAngle: Math.PI, // faces South across Canal de la Tortue
    specialty: 'Port historique & Traversée vers Port-de-Paix',
    description: 'Chef-lieu maritime de l’Île de la Tortue, animé par les chaloupes et les échanges quotidiens.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#0ea5e9',
    demandMultipliers: { riz: 1.25, farine: 1.2, carburant: 1.3, materiaux: 1.25 },
    supplyMultipliers: { poisson: 0.8, mangue: 0.78, canne: 0.85, sel: 0.85 },
  },
  {
    id: 'cayonne',
    name: 'Cayonne',
    island: 'Île de la Tortue',
    lat: 20.025,
    lon: -72.845,
    x: -55,
    z: -86,
    dockRadius: 24,
    harborAngle: Math.PI * 0.85,
    specialty: 'Pêche côtière & Fruits tropicaux',
    description: 'Anse abritée à l’ouest de Basse-Terre, réputée pour ses pirogues et ses mangues.',
    hasShipyard: false,
    hasLighthouse: false,
    paletteColor: '#14b8a6',
    demandMultipliers: { outil: 1.25, glace: 1.3, tissu: 1.15 },
    supplyMultipliers: { poisson: 0.75, langouste: 0.78, banane: 0.82 },
  },
  {
    id: 'la-vallee',
    name: 'La Vallée',
    island: 'Île de la Tortue',
    lat: 20.042,
    lon: -72.742,
    x: 68,
    z: -95,
    dockRadius: 24,
    harborAngle: Math.PI * 0.9,
    specialty: 'Cabotage & Bois de marine',
    description: 'Baie verdoyante entourée de mornes escarpés où l’on répare les coques traditionnelles.',
    hasShipyard: true,
    hasLighthouse: false,
    paletteColor: '#10b981',
    demandMultipliers: { riz: 1.2, huile: 1.25, epice: 1.15 },
    supplyMultipliers: { bois: 0.72, charbon: 0.78, cacao: 0.85 },
  },
  {
    id: 'mahe',
    name: 'Mahé',
    island: 'Île de la Tortue',
    lat: 20.072,
    lon: -72.815,
    x: -18,
    z: -148,
    dockRadius: 24,
    harborAngle: 0, // north coast facing Atlantic
    specialty: 'Crique sauvage & Langoustes de récif',
    description: 'Mouillage du versant nord exposé à la houle atlantique, prisé des pêcheurs hardis.',
    hasShipyard: false,
    hasLighthouse: true,
    paletteColor: '#06b6d4',
    demandMultipliers: { carburant: 1.35, riz: 1.28, glace: 1.32 },
    supplyMultipliers: { langouste: 0.7, poisson: 0.76, corail: 0.78 },
  },
  {
    id: 'pointe-macon',
    name: 'Pointe-Maçon',
    island: 'Île de la Tortue',
    lat: 20.015,
    lon: -72.935,
    x: -158,
    z: -78,
    dockRadius: 25,
    harborAngle: -Math.PI * 0.65,
    specialty: 'Phare occidental & Sel marin',
    description: 'Cap rocheux à l’extrême ouest de la Tortue guidant les navires venant de Jean-Rabel.',
    hasShipyard: false,
    hasLighthouse: true,
    paletteColor: '#f59e0b',
    demandMultipliers: { cafe: 1.25, tissu: 1.2, bois: 1.2 },
    supplyMultipliers: { sel: 0.7, poisson: 0.8, rhum: 0.88 },
  },
  {
    id: 'aux-figuiers',
    name: 'Aux Figuiers',
    island: 'Île de la Tortue',
    lat: 20.004,
    lon: -72.658,
    x: 158,
    z: -72,
    dockRadius: 24,
    harborAngle: Math.PI * 0.65,
    specialty: 'Village de pêcheurs & Artisanat',
    description: 'Pointe orientale de l’île, carrefour vers Saint-Louis-du-Nord et Cap-Haïtien.',
    hasShipyard: false,
    hasLighthouse: false,
    paletteColor: '#22c55e',
    demandMultipliers: { farine: 1.22, carburant: 1.28, materiaux: 1.2 },
    supplyMultipliers: { mangue: 0.74, poisson: 0.78, artisanat: 0.8 },
  },

  // GRANDE TERRE (6 localités)
  {
    id: 'port-de-paix',
    name: 'Port-de-Paix',
    island: 'Grande Terre',
    lat: 19.939,
    lon: -72.832,
    x: -36,
    z: 74,
    dockRadius: 34,
    harborAngle: 0, // faces North toward Tortuga
    specialty: 'Grand centre commercial & Chantier naval',
    description: 'Métropole maritime du Nord-Ouest et port d’attache principal face à l’Île de la Tortue.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#f97316',
    demandMultipliers: { poisson: 1.22, langouste: 1.32, corail: 1.3, sel: 1.18 },
    supplyMultipliers: { riz: 0.82, farine: 0.84, carburant: 0.82, outil: 0.8, glace: 0.78 },
  },
  {
    id: 'la-pointe',
    name: 'La Pointe',
    island: 'Grande Terre',
    lat: 19.946,
    lon: -72.748,
    x: 58,
    z: 66,
    dockRadius: 25,
    harborAngle: 0,
    specialty: 'Bananes, Canne à sucre & Embarcadère',
    description: 'Anse active à l’est de Port-de-Paix réputée pour les départs rapides de chaloupes.',
    hasShipyard: false,
    hasLighthouse: false,
    paletteColor: '#eab308',
    demandMultipliers: { glace: 1.22, sel: 1.18, bois: 1.15 },
    supplyMultipliers: { banane: 0.74, canne: 0.76, mangue: 0.8 },
  },
  {
    id: 'saint-louis-du-nord',
    name: 'Saint-Louis-du-Nord',
    island: 'Grande Terre',
    lat: 19.933,
    lon: -72.696,
    x: 118,
    z: 78,
    dockRadius: 28,
    harborAngle: 0,
    specialty: 'Café, Cacao & Quai de cabotage',
    description: 'Port dynamique bordé de plages dorées, plaque tournante des produits agricoles.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#84cc16',
    demandMultipliers: { langouste: 1.26, artisanat: 1.2, carburant: 1.15 },
    supplyMultipliers: { cafe: 0.76, cacao: 0.75, banane: 0.82 },
  },
  {
    id: 'anse-a-foleur',
    name: 'Anse-à-Foleur',
    island: 'Grande Terre',
    lat: 19.887,
    lon: -72.615,
    x: 210,
    z: 108,
    dockRadius: 26,
    harborAngle: -Math.PI * 0.15,
    specialty: 'Cacao fin, Épices & Baie pittoresque',
    description: 'Anse tranquille adossée aux montagnes verdoyantes, riche en cacao et épices.',
    hasShipyard: false,
    hasLighthouse: false,
    paletteColor: '#ec4899',
    demandMultipliers: { outil: 1.24, farine: 1.22, glace: 1.26 },
    supplyMultipliers: { cacao: 0.72, epice: 0.74, charbon: 0.82 },
  },
  {
    id: 'jean-rabel',
    name: 'Jean-Rabel',
    island: 'Grande Terre',
    lat: 19.854,
    lon: -73.191,
    x: -360,
    z: 118,
    dockRadius: 28,
    harborAngle: Math.PI * 0.15,
    specialty: 'Sel, Vivres & Pêche du couchant',
    description: 'Port occidental authentique aux falaises calcaires, étape clé vers le Mole.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#8b5cf6',
    demandMultipliers: { bois: 1.28, tissu: 1.24, cafe: 1.22 },
    supplyMultipliers: { sel: 0.72, mangue: 0.8, charbon: 0.78, poisson: 0.84 },
  },
  {
    id: 'cap-haitien',
    name: 'Cap-Haïtien',
    island: 'Grande Terre',
    lat: 19.759,
    lon: -72.201,
    x: 470,
    z: 165,
    dockRadius: 36,
    harborAngle: -Math.PI * 0.2,
    specialty: 'Grand Port Historique, Rhum & Export',
    description: 'Capitale maritime du Nord, grand port profond accueillant caboteurs et voiliers de croisière.',
    hasShipyard: true,
    hasLighthouse: true,
    paletteColor: '#ef4444',
    demandMultipliers: { langouste: 1.4, corail: 1.38, poisson: 1.25, cacao: 1.22 },
    supplyMultipliers: { rhum: 0.74, tissu: 0.76, materiaux: 0.78, carburant: 0.8, outil: 0.78 },
  },
];

export const REEF_HAZARDS: ReefHazard[] = [
  { id: 'recif-cayonne', name: 'Récif de Cayonne', x: -85, z: -48, radius: 14, isSandbar: false },
  { id: 'banc-tortue', name: 'Banc de Sable la Tortue', x: 35, z: -46, radius: 16, isSandbar: true },
  { id: 'haut-fond-mahe', name: 'Haut-Fond de Mahé', x: 52, z: -162, radius: 15, isSandbar: false },
  { id: 'recif-pointe-macon', name: 'Brisants Pointe-Maçon', x: -195, z: -56, radius: 16, isSandbar: false },
  { id: 'banc-saint-louis', name: 'Banc Saint-Louis', x: 148, z: 32, radius: 15, isSandbar: true },
  { id: 'recif-anse', name: 'Récif d’Anse-à-Foleur', x: 255, z: 68, radius: 17, isSandbar: false },
  { id: 'banc-cap', name: 'Passe du Cap-Haïtien', x: 412, z: 112, radius: 18, isSandbar: true },
  { id: 'ecueil-jean-rabel', name: 'Écueils de Jean-Rabel', x: -280, z: 54, radius: 16, isSandbar: false },
];

export const FISHING_ZONES: FishingZone[] = [
  { id: 'fz-canal-ouest', name: 'Fosse du Canal Ouest', x: -110, z: 4, radius: 34, fishYieldMultiplier: 1.2, rareSpecies: 'Vivaneau rouge' },
  { id: 'fz-canal-est', name: 'Courant d’Aux Figuiers', x: 145, z: -12, radius: 36, fishYieldMultiplier: 1.35, rareSpecies: 'Dorade coryphène' },
  { id: 'fz-nord-tortue', name: 'Grand Large de Mahé', x: -10, z: -215, radius: 40, fishYieldMultiplier: 1.6, rareSpecies: 'Thazard & Langouste royale' },
  { id: 'fz-baie-cap', name: 'Baie de l’Acul & Cap', x: 345, z: 65, radius: 38, fishYieldMultiplier: 1.4, rareSpecies: 'Mérou tacheté' },
  { id: 'fz-jean-rabel', name: 'Bancs de Jean-Rabel', x: -290, z: -20, radius: 36, fishYieldMultiplier: 1.3, rareSpecies: 'Lambis & Vivaneau' },
];

export const EXPLORATION_ZONES: ExplorationZone[] = [
  {
    id: 'exp-grotte-boucanier',
    name: 'Crique des Boucaniers',
    x: -115,
    z: -135,
    radius: 26,
    rewardGourdes: 2400,
    rewardRep: 35,
    story: 'Ancien mouillage secret de la côte nord de la Tortue caché entre deux falaises calcaires.',
  },
  {
    id: 'exp-lagon-emeraude',
    name: 'Lagon Émeraude d’Aux Figuiers',
    x: 215,
    z: -62,
    radius: 26,
    rewardGourdes: 2800,
    rewardRep: 40,
    story: 'Eaux cristallines protégées par un cordon corallien à l’est de l’Île de la Tortue.',
  },
  {
    id: 'exp-epave-canal',
    name: 'Haut-Fond du Galion',
    x: -210,
    z: 12,
    radius: 25,
    rewardGourdes: 3400,
    rewardRep: 50,
    story: 'Vestiges maritimes reposant sous les eaux turquoise entre Pointe-Maçon et Jean-Rabel.',
  },
  {
    id: 'exp-baie-picolet',
    name: 'Fort Picolet (Cap-Haïtien)',
    x: 495,
    z: 118,
    radius: 28,
    rewardGourdes: 3800,
    rewardRep: 55,
    story: 'Sentinelle historique gardant l’entrée de la rade du Cap-Haïtien.',
  },
];

export const SEA_LANES: SeaLane[] = [
  {
    id: 'lane-canal-central',
    fromPortId: 'port-de-paix',
    toPortId: 'basse-terre',
    waypoints: [
      { x: -32, z: 42 },
      { x: -16, z: 0 },
      { x: 2, z: -42 },
    ],
  },
  {
    id: 'lane-pdp-cayonne',
    fromPortId: 'port-de-paix',
    toPortId: 'cayonne',
    waypoints: [
      { x: -45, z: 32 },
      { x: -55, z: -10 },
      { x: -56, z: -55 },
    ],
  },
  {
    id: 'lane-pdp-saint-louis',
    fromPortId: 'port-de-paix',
    toPortId: 'saint-louis-du-nord',
    waypoints: [
      { x: 10, z: 35 },
      { x: 65, z: 34 },
      { x: 112, z: 45 },
    ],
  },
  {
    id: 'lane-pdp-jean-rabel',
    fromPortId: 'port-de-paix',
    toPortId: 'jean-rabel',
    waypoints: [
      { x: -120, z: 38 },
      { x: -230, z: 34 },
      { x: -340, z: 75 },
    ],
  },
  {
    id: 'lane-sl-cap',
    fromPortId: 'saint-louis-du-nord',
    toPortId: 'cap-haitien',
    waypoints: [
      { x: 195, z: 42 },
      { x: 310, z: 58 },
      { x: 440, z: 115 },
    ],
  },
  {
    id: 'lane-tortue-tour',
    fromPortId: 'aux-figuiers',
    toPortId: 'pointe-macon',
    waypoints: [
      { x: 190, z: -120 },
      { x: 60, z: -195 },
      { x: -120, z: -185 },
      { x: -200, z: -100 },
    ],
  },
];

export function getLocalityById(id: string): Locality | undefined {
  return LOCALITIES.find((l) => l.id === id);
}
