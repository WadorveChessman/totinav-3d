export type AppLanguage = 'fr' | 'ht';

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
  estimatedDurationMin?: number;
  difficultyLabel?: string;
  identifiedRisks?: string[];
  navigationSteps?: string[];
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
  state: 'sailing' | 'approaching-port' | 'docked' | 'distress' | 'rescue-intercept' | 'towing-to-port';
  dockTimer: number;
  pitch: number;
  roll: number;
  cargoValue: number;
  simplifiedFar: boolean;
  distressEventId?: string;
  rescueTargetNpcId?: string;
  rescueTargetPos?: { x: number; z: number };
  rescuePortId?: string;
  isBusyOnMission?: boolean;
  hullHealth?: number; // 0-100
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
  sailTrim: number; // 0 (furled) to 1 (full sail area / voilure)
  sailSheetAngle: number; // -1 to 1 (border / choquer angle trim)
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

export type DifficultyTier = 'debutant' | 'intermediaire' | 'avance' | 'expert';

export type IncidentType =
  | 'panne-moteur'
  | 'manque-carburant'
  | 'coque-endommagee'
  | 'echouement'
  | 'voie-eau'
  | 'perte-stabilite'
  | 'passager-blesse'
  | 'tempete'
  | 'collision'
  | 'perte-controle';

export interface ActiveIncident {
  id: string;
  type: IncidentType;
  title: string;
  description: string;
  severity: 'warning' | 'critical';
  floodLevel: number; // 0 - 100
  engineDisabled: boolean;
  steeringDamaged: boolean;
  timeBeforeWorsenSec: number;
  createdAtSec: number;
}

export type AssistanceServiceType = 'conseils' | 'mecanique' | 'remorquage' | 'sauvetage' | 'escorte';

export interface AssistanceQuote {
  captainId: string;
  captainName: string;
  captainTitle: string;
  specialty: string;
  available: boolean;
  unavailableReason?: string;
  distanceNm: number;
  etaSec: number;
  successChancePct: number;
  costGourdes: number;
  riskWarning: string;
  adviceText: string;
}

export type DistressPhase =
  | 'incoming'
  | 'player-en-route'
  | 'player-on-scene'
  | 'player-towing'
  | 'npc-dispatched'
  | 'resolved'
  | 'failed';

export interface DistressEvent {
  id: string;
  npcId: string;
  vesselName: string;
  captainName: string;
  incidentType: IncidentType;
  title: string;
  vhfMessage: string;
  creoleMessage: string;
  localityName: string;
  nearestPortId: string;
  x: number;
  z: number;
  peopleOnBoard: number;
  vesselHullPct: number;
  weatherLevel: WeatherLevel;
  timeRemainingSec: number;
  maxTimeSec: number;
  phase: DistressPhase;
  assignedCaptainId?: string;
  rescueMethod?: 'remorquage' | 'evacuation' | 'mecanique';
  rewardGourdes: number;
  rewardRep: number;
  difficulty: DifficultyTier;
  requiresPortReturn: boolean;
}

export interface VhfRadioLog {
  id: string;
  channel: string;
  sender: string;
  message: string;
  timestamp: string;
  urgent?: boolean;
}

export interface ShipwreckReport {
  causeTitle: string;
  summary: string;
  weatherLevel: WeatherLevel;
  boatName: string;
  hullAtIncident: number;
  fuelAtIncident: number;
  cargoLostValue: number;
  missionsFailedCount: number;
  repairAndTowCost: number;
  repDelta: number;
  preventionAdvice: string[];
}

export interface LogbookEntry {
  id: string;
  timestamp: string;
  type: 'voyage' | 'trade' | 'mission' | 'rescue' | 'discovery' | 'career' | 'incident';
  summary: string;
  gourdesDelta?: number;
}

export interface MaritimeWaypoint {
  x: number;
  z: number;
  label?: string;
}

export interface MaritimeRoute {
  originLabel: string;
  destinationLabel: string;
  targetPortId?: string;
  waypoints: MaritimeWaypoint[];
  totalDistanceNm: number;
  nearbyHazards: ReefHazard[];
}

export interface MissionGuidance {
  activeLabel: string;
  destinationName: string;
  nextAction: string;
  remainingDistanceNm: number;
  bearingDeg: number;
  relativeAngleDeg: number; // -180..180 (negative = steer left, positive = steer right)
  dangerLevel: 'calme' | 'vigilance' | 'danger';
  warningText: string | null;
  route: MaritimeRoute;
  nextWaypoint: MaritimeWaypoint;
}

export interface DockingEvaluation {
  port: Locality;
  inHarborZone: boolean;
  inDockBerth: boolean;
  recommendedMaxKnots: number;
  tooFast: boolean;
  alignedOk: boolean;
  canDockNow: boolean;
  instruction: string;
}

export interface PreDepartureCheck {
  engineOk: boolean;
  fuelPct: number;
  hullPct: number;
  safetyEquipmentText: string;
  cargoWeightKg: number;
  maxCargoKg: number;
  isOverloaded: boolean;
  weatherLevel: WeatherLevel;
  nextWeatherLevel: WeatherLevel;
  warnings: string[];
  departureRisk: 'sûr' | 'prudence' | 'risqué';
}

export interface PlayerCareerState {
  captainName: string;
  language?: AppLanguage;
  profileCreated?: boolean;
  tutorialCompleted?: boolean;
  beginnerAssist?: boolean;
  gourdes: number;
  reputation: number;
  ownedBoatIds: string[];
  activeBoatId: string;
  boatCustomizations: Record<string, BoatCustomization>;
  cargo: CargoItem[];
  visitedPortIds: string[];
  discoveredZoneIds: string[];
  earnedMedalIds: string[];
  earnedDistinctionIds: string[];
  activeMissions: Mission[];
  completedMissionsCount: number;
  rescuesCount: number;
  failedRescuesCount: number;
  cleanMissionsStreak: number;
  repairKits: number;
  captainTrust: Record<string, number>;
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
  activeDistress?: DistressEvent | null;
}
