export type GameScreenState = 'title' | 'playing' | 'paused' | 'port' | 'gameover';

export type GraphicsQuality = 'bas' | 'moyen' | 'eleve';

export type CameraMode = 'third-person' | 'onboard' | 'free';

export type WeatherLevel = 'FAVORABLE' | 'VARIABLE' | 'DÉFAVORABLE' | 'DANGEREUX';

export type BoatCategory =
  | 'chaloupe-motorisee'
  | 'chaloupe-commerciale'
  | 'vedette-rapide'
  | 'bateau-peche'
  | 'bateau-transport'
  | 'grand-caboteur'
  | 'kanot-vwal'
  | 'voilier-plaisance'
  | 'voilier-transport'
  | 'voilier-sportif'
  | 'catamaran'
  | 'voilier-croisiere';

export type PropulsionType = 'motor' | 'sail' | 'hybrid';

export interface BoatSpec {
  id: string;
  name: string;
  creoleName: string;
  category: BoatCategory;
  propulsion: PropulsionType;
  price: number;
  maxSpeedKnots: number;
  enginePower: number; // 0 for pure sail
  sailEfficiency: number; // Voilier 2 has enhanced wind propulsion
  stability: number; // 0.4 - 1.0
  turnRate: number; // rad/s base
  cargoCapacityKg: number;
  passengerCapacity: number;
  maxFuel: number; // liters
  fuelBurnPerSec: number;
  maxHull: number;
  lengthMeters: number;
  beamMeters: number;
  defaultHullColor: string;
  defaultTrimColor: string;
  description: string;
  hasVoilier2WindUpgrade?: boolean;
}

export interface BoatCustomization {
  customName?: string;
  hullColor?: string;
  trimColor?: string;
}

export type IslandGroup = 'Île de la Tortue' | 'Grande Terre';

export interface Locality {
  id: string;
  name: string;
  island: IslandGroup;
  lat: number;
  lon: number;
  x: number;
  z: number;
  dockRadius: number;
  harborAngle: number; // radians facing open water
  specialty: string;
  description: string;
  hasShipyard: boolean;
  hasLighthouse: boolean;
  paletteColor: string;
  demandMultipliers: Record<string, number>;
  supplyMultipliers: Record<string, number>;
}

export interface ReefHazard {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  isSandbar: boolean;
}

export interface FishingZone {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  fishYieldMultiplier: number;
  rareSpecies: string;
}

export interface ExplorationZone {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  rewardGourdes: number;
  rewardRep: number;
  story: string;
}

export interface SeaLane {
  id: string;
  fromPortId: string;
  toPortId: string;
  waypoints: Array<{ x: number; z: number }>;
}

export interface TradeProduct {
  id: string;
  name: string;
  unit: string;
  weightKg: number;
  basePrice: number;
  isRare?: boolean;
  category: 'Vivres' | 'Pêche' | 'Artisanat' | 'Matériaux' | 'Précieux';
}

export interface CargoItem {
  productId: string;
  quantity: number;
  avgPurchasePrice: number;
}

export type MissionCategory = 'transport' | 'secours' | 'peche' | 'exploration';

export interface Mission {
  id: string;
  title: string;
  category: MissionCategory;
  description: string;
  originPortId: string;
  targetPortId?: string;
  targetCoords?: { x: number; z: number };
  targetZoneName?: string;
  requiredProductId?: string;
  requiredQuantity?: number;
  passengersCount?: number;
  rewardGourdes: number;
  rewardRep: number;
  deadlineSec?: number;
  elapsedSec: number;
  isUrgent?: boolean;
  status: 'available' | 'active' | 'completed' | 'failed';
}

export type CaptainRole = 'experienced' | 'superstar' | 'regional';

export interface CaptainProfile {
  id: string;
  name: string;
  title: string;
  role: CaptainRole;
  boatId: string;
  homePortId: string;
  routePortIds: string[];
  experienceYears: number;
  reputation: number;
  personality: string;
  hullColor: string;
  trimColor: string;
  dialogues: string[];
  stats: {
    crossings: number;
    rescues: number;
    preferredSpeedFactor: number;
  };
}

export interface NpcBoatState {
  id: string;
  captain: CaptainProfile;
  x: number;
  z: number;
  heading: number; // radians, 0 = -Z (North), PI/2 = +X (East)
  speed: number; // m/s simulation units
  targetSpeed: number;
  routeIndex: number;
  waypointIndex: number;
  state: 'sailing' | 'approaching-port' | 'docked';
  dockTimer: number;
  pitch: number;
  roll: number;
  cargoValue: number;
  simplifiedFar: boolean;
}

export interface PlayerBoatState {
  boatId: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number; // radians
  angularVelocity: number;
  throttle: number; // -0.5 to 1.0
  rudder: number; // -1 to 1
  sailTrim: number; // 0 (furled) to 1 (full sail)
  speedKnots: number;
  fuel: number;
  hull: number;
  pitch: number;
  roll: number;
  heave: number;
  isGrounded: boolean;
}

export interface WeatherState {
  level: WeatherLevel;
  windAngle: number; // direction wind blows TO (radians)
  windSpeedKnots: number;
  waveHeight: number; // meters
  rainIntensity: number; // 0 - 1
  fogDensity: number; // 0 - 1
  lightningFlash: number; // 0 - 1
  currentX: number;
  currentZ: number;
  forecastTimer: number;
  nextLevel: WeatherLevel;
}

export interface RankDef {
  level: number;
  title: string;
  minRep: number;
}

export interface MedalDef {
  id: string;
  name: string;
  description: string;
  conditionText: string;
}

export interface LogbookEntry {
  id: string;
  timestamp: string;
  type: 'voyage' | 'trade' | 'mission' | 'rescue' | 'discovery' | 'career';
  summary: string;
  gourdesDelta?: number;
}

export interface PlayerCareerState {
  captainName: string;
  gourdes: number;
  reputation: number;
  ownedBoatIds: string[];
  activeBoatId: string;
  boatCustomizations: Record<string, BoatCustomization>;
  cargo: CargoItem[];
  visitedPortIds: string[];
  discoveredZoneIds: string[];
  earnedMedalIds: string[];
  activeMissions: Mission[];
  completedMissionsCount: number;
  rescuesCount: number;
  fishCaughtKg: number;
  totalDistanceNm: number;
  totalProfitGourdes: number;
  totalLossGourdes: number;
  hasInsurance: boolean;
  fishingGearLevel: number; // 1 to 3
  logbook: LogbookEntry[];
}

export interface SaveFileV6 {
  version: '6.6.6';
  savedAt: string;
  timeOfDayHours: number; // 0 - 24
  weatherLevel: WeatherLevel;
  graphicsQuality: GraphicsQuality;
  playerPos: { x: number; z: number; heading: number; fuel: number; hull: number };
  career: PlayerCareerState;
}
