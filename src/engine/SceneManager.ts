import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioManager } from '../audio/AudioManager';
import { buildBoat3D, BoatMeshHandle, updateBoatVisuals } from '../boats/Boat3D';
import { syncBoatCargoVisuals } from '../boats/CargoVisualSystem';
import { getBoatById } from '../data/boatsData';
import { getTotalCargoVolumeM3, getTotalCargoWeightKg } from '../economy/cargoManager';
import { EXPLORATION_ZONES, FISHING_ZONES, LOCALITIES } from '../data/worldData';
import { createInitialNpcFleet, stepNpcNavigation } from '../ai/npcNavigation';
import { KNOTS_TO_UNITS_PER_SEC, PhysicsInput, sampleOceanHeight, stepBoatPhysics } from '../physics/boatPhysics';
import { IslandEnvironment } from '../world/IslandEnvironment';
import { OceanSystem } from '../ocean/OceanSystem';
import { PortEnvironment } from '../ports/PortEnvironment';
import { LightingSystem } from './LightingSystem';
import { CameraController } from './CameraController';
import { computeMissionGuidance, evaluateDockingApproach } from '../navigation/maritimeRouting';
import { evaluateAutoDockingTrigger } from '../ports/autoDockingManager';
import {
  ActiveIncident,
  AutoDockingProgress,
  BoatCustomization,
  CameraMode,
  CaptainRole,
  CargoItem,
  DistressEvent,
  DockingEvaluation,
  GameScreenState,
  GraphicsQuality,
  LoadingProcessState,
  Locality,
  Mission,
  MissionGuidance,
  NpcBoatState,
  PlayerBoatState,
  WeatherLevel,
  WeatherState,
} from '../types/game';
import {
  createInitialWeather,
  setWeatherLevelImmediate,
  stepWeather,
} from '../weather/weatherSystem';

export interface ProjectedLabel {
  id: string;
  name: string;
  subtitle: string;
  role: CaptainRole | 'port';
  x: number;
  y: number;
  distanceNm: number;
}

export interface HudTelemetrySnapshot {
  speedKnots: number;
  headingDeg: number;
  fuel: number;
  maxFuel: number;
  hull: number;
  maxHull: number;
  throttle: number;
  sailTrim: number;
  sailSheetAngle: number;
  isBraking: boolean;
  isGrounded: boolean;
  weather: WeatherState;
  timeOfDayHours: number;
  dayPhaseLabel: string;
  isNight: boolean;
  nearestPort: Locality | null;
  nearestPortDistNm: number;
  canDockPort: Locality | null;
  activeFishingZone: { id: string; name: string; rareSpecies: string } | null;
  activeExplorationZone: { id: string; name: string } | null;
  nearbyCaptain: NpcBoatState | null;
  isTowingNpcId: string | null;
  nearDistressedNpc: { npcId: string; x: number; z: number; distanceNm: number } | null;
  playerX: number;
  playerZ: number;
  npcPositions: Array<{
    id: string;
    x: number;
    z: number;
    role: CaptainRole;
    name: string;
    state: NpcBoatState['state'];
  }>;
  projectedLabels: ProjectedLabel[];
  guidance: MissionGuidance;
  docking: DockingEvaluation | null;
  autoDocking: AutoDockingProgress | null;
  selectedTargetPortId: string | null;
}

export interface SceneCallbacks {
  onHudUpdate: (snapshot: HudTelemetrySnapshot) => void;
  onDistanceTravelled: (deltaNm: number) => void;
  onNpcDockedPort: (npc: NpcBoatState, portId: string) => void;
  onZoneDiscovered: (zoneId: string) => void;
  onHullDestroyed: () => void;
  onAutoDockCompleted?: (portId: string) => void;
  onPlayerNpcCollision?: (npc: NpcBoatState) => void;
  onNpcArrivedRescueTarget?: (rescuer: NpcBoatState) => void;
  onNpcCompletedTowPort?: (rescuer: NpcBoatState, portId: string) => void;
}

const _projVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SceneManager {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private readonly ocean: OceanSystem;
  private readonly islands: IslandEnvironment;
  private readonly ports: PortEnvironment;
  private readonly lighting: LightingSystem;
  public readonly cameraController: CameraController;
  public readonly audio: AudioManager;

  private quality: GraphicsQuality;
  private screenState: GameScreenState = 'title';
  private playerBoatState: PlayerBoatState;
  private playerMesh!: BoatMeshHandle;
  private npcFleet: NpcBoatState[] = [];
  private npcMeshes = new Map<string, BoatMeshHandle>();
  private weatherState: WeatherState;
  private timeOfDayHours: number;
  private elapsedSec = 0;
  private lastTimeMs = 0;
  private frameId = 0;
  private isDisposed = false;
  private hudEmitAccum = 0;
  private callbacks: SceneCallbacks;
  private activeCustomization?: BoatCustomization;
  private currentCargoItems: CargoItem[] = [];
  private currentCargoWeightKg = 0;
  private currentCargoVolumeM3 = 0;
  private cargoVisualVisibleRatio = 1;
  private pendingDistanceNm = 0;
  private activeIncident: ActiveIncident | null = null;
  private playerTowingNpcId: string | null = null;
  private collisionCooldownSec = 0;

  // Guidance & 3D Route Beacons
  private activeMissions: Mission[] = [];
  private activeDistressEvent: DistressEvent | null = null;
  private selectedTargetPortId: string | null = null;
  private autoDockTargetPortIds: string[] = [];
  private autoDockCooldownPortId: string | null = null;
  private autoDockState: {
    port: Locality;
    startX: number;
    startZ: number;
    startHeading: number;
    startSpeedKnots: number;
    berthX: number;
    berthZ: number;
    berthHeading: number;
    progress: number;
    durationSec: number;
  } | null = null;
  private beginnerAssist = false;
  private lastAssistTargetAngle: number | null = null;
  private routeBuoyPool: THREE.Mesh[] = [];
  private destBeaconMesh!: THREE.Mesh;

  // Input state
  private keys = new Set<string>();
  private keyChars = new Set<string>();
  private touchControls = { throttle: 0, rudder: 0, sailTrimDelta: 0, brake: false, sailSheetDelta: 0 };

  constructor(
    container: HTMLElement,
    initial: {
      quality: GraphicsQuality;
      boatId: string;
      customization?: BoatCustomization;
      playerPos: { x: number; z: number; heading: number; fuel: number; hull: number };
      timeOfDayHours: number;
      weatherLevel: WeatherLevel;
    },
    callbacks: SceneCallbacks
  ) {
    this.container = container;
    this.quality = initial.quality;
    this.callbacks = callbacks;
    this.activeCustomization = initial.customization;
    this.timeOfDayHours = initial.timeOfDayHours;
    this.weatherState = createInitialWeather(initial.weatherLevel);
    this.isSoftwareGl = detectSoftwareGl();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, initial.quality === 'bas' ? 1 : 2)
    );
    this.renderer.setSize(width, height);
    const enableShadows = !this.isSoftwareGl && initial.quality !== 'bas';
    this.renderer.shadowMap.enabled = enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'totinav-webgl-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio environment reflection on GPU; skip costly PMREM bake on software GL for instant frame 0
    if (!this.isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.3, 2200);
    this.cameraController = new CameraController(this.renderer.domElement);
    this.audio = new AudioManager();

    this.lighting = new LightingSystem(this.scene, initial.quality, enableShadows);
    this.ocean = new OceanSystem(initial.quality);
    this.scene.add(this.ocean.mesh);

    this.islands = new IslandEnvironment(initial.quality, enableShadows);
    this.scene.add(this.islands.group);

    this.ports = new PortEnvironment(initial.quality, enableShadows);
    this.scene.add(this.ports.group);

    // Pooled 3D route guidance buoys & destination column halo (0 per-frame allocations)
    const buoyGeo = new THREE.SphereGeometry(0.95, 10, 8);
    const buoyMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(buoyGeo, buoyMat);
      m.visible = false;
      this.scene.add(m);
      this.routeBuoyPool.push(m);
    }
    const beaconGeo = new THREE.CylinderGeometry(1.1, 1.8, 16, 12, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.destBeaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    this.destBeaconMesh.visible = false;
    this.scene.add(this.destBeaconMesh);

    const spec = getBoatById(initial.boatId);
    this.playerBoatState = {
      boatId: spec.id,
      x: initial.playerPos.x,
      z: initial.playerPos.z,
      vx: 0,
      vz: 0,
      heading: initial.playerPos.heading,
      angularVelocity: 0,
      throttle: 0,
      rudder: 0,
      sailTrim: spec.propulsion === 'sail' || spec.propulsion === 'hybrid' ? 0.75 : 0,
      sailSheetAngle: 0,
      speedKnots: 0,
      fuel: Math.min(spec.maxFuel, initial.playerPos.fuel),
      hull: Math.min(spec.maxHull, Math.max(10, initial.playerPos.hull)),
      pitch: 0,
      roll: 0,
      heave: 0,
      draftSink: 0,
      isGrounded: false,
    };

    this.rebuildPlayerBoat(spec.id, initial.customization);
    this.rebuildNpcFleet();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.cameraController.updateTitleFlyover(this.camera, 0, 0.016);
    this.bindEvents();
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.clearInputs);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    // Ignore typing in input fields
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.keys.add(e.code);
    if (e.key) this.keyChars.add(e.key.toLowerCase());
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.key) this.keyChars.delete(e.key.toLowerCase());
  };

  public clearInputs = (): void => {
    this.keys.clear();
    this.keyChars.clear();
    this.touchControls = { throttle: 0, rudder: 0, sailTrimDelta: 0, brake: false, sailSheetDelta: 0 };
  };

  public setTouchControls(
    throttle: number,
    rudder: number,
    sailTrimDelta = 0,
    brake = false,
    sailSheetDelta = 0
  ): void {
    this.touchControls.throttle = throttle;
    this.touchControls.rudder = rudder;
    this.touchControls.sailTrimDelta = sailTrimDelta;
    this.touchControls.brake = brake;
    this.touchControls.sailSheetDelta = sailSheetDelta;
  }

  public setScreenState(next: GameScreenState): void {
    const prev = this.screenState;
    this.screenState = next;
    if (next === 'playing' && prev === 'title') {
      this.cameraController.snapToGameplay(this.camera, {
        x: this.playerBoatState.x,
        y: this.playerBoatState.heave,
        z: this.playerBoatState.z,
        heading: this.playerBoatState.heading,
      });
    }
    if (next !== 'playing') {
      this.clearInputs();
    }
  }

  public setCallbacks(cb: SceneCallbacks): void {
    this.callbacks = cb;
  }

  public setCargoWeight(weightKg: number): void {
    this.currentCargoWeightKg = weightKg;
  }

  public setCargoState(cargo: CargoItem[], visibleRatio = 1): void {
    this.currentCargoItems = cargo;
    this.currentCargoWeightKg = getTotalCargoWeightKg(cargo);
    this.currentCargoVolumeM3 = getTotalCargoVolumeM3(cargo);
    this.cargoVisualVisibleRatio = visibleRatio;
    if (this.playerMesh) {
      syncBoatCargoVisuals(this.playerMesh, this.currentCargoItems, this.cargoVisualVisibleRatio);
    }
  }

  public setLoadingActivity(loading: LoadingProcessState | null): void {
    this.ports.setLoadingActivity(loading);
    if (loading && loading.active) {
      this.cargoVisualVisibleRatio = loading.mode === 'loading' ? loading.progress : 1 - loading.progress;
    } else {
      this.cargoVisualVisibleRatio = 1;
    }
    if (this.playerMesh) {
      syncBoatCargoVisuals(this.playerMesh, this.currentCargoItems, this.cargoVisualVisibleRatio);
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraController.setMode(mode);
  }

  public setWeatherLevel(level: WeatherLevel): void {
    this.weatherState = setWeatherLevelImmediate(this.weatherState, level);
  }

  public getWeatherState(): WeatherState {
    return { ...this.weatherState };
  }

  public advanceTimeAndWeather(hoursDelta: number): WeatherState {
    this.timeOfDayHours = (((this.timeOfDayHours + hoursDelta) % 24) + 24) % 24;
    // Rotate forecast if storm was active or simulate 2 hours passing safely
    this.weatherState = stepWeather({ ...this.weatherState, forecastTimer: 0.01 }, 0.1, this.elapsedSec + hoursDelta * 60);
    return { ...this.weatherState };
  }

  public setGuidanceContext(
    missions: Mission[],
    distress: DistressEvent | null,
    targetPortId: string | null,
    beginnerAssist: boolean,
    autoDockTargetPortIds?: string[]
  ): void {
    this.activeMissions = missions;
    this.activeDistressEvent = distress;
    this.selectedTargetPortId = targetPortId;
    this.beginnerAssist = beginnerAssist;
    if (autoDockTargetPortIds) {
      this.autoDockTargetPortIds = autoDockTargetPortIds;
    }
  }

  public setAutoDockCooldownPort(portId: string | null): void {
    this.autoDockCooldownPortId = portId;
    this.autoDockState = null;
  }

  public setTimeOfDay(hours: number): void {
    this.timeOfDayHours = ((hours % 24) + 24) % 24;
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, quality === 'bas' ? 1 : 2)
    );
    this.rebuildNpcFleet();
  }

  public rebuildPlayerBoat(boatId: string, customization?: BoatCustomization): void {
    if (this.playerMesh) {
      this.scene.remove(this.playerMesh.root);
    }
    this.activeCustomization = customization;
    const spec = getBoatById(boatId);
    const enableShadows = !this.isSoftwareGl && this.quality !== 'bas';
    this.playerMesh = buildBoat3D(spec, customization, enableShadows);
    this.scene.add(this.playerMesh.root);
    syncBoatCargoVisuals(this.playerMesh, this.currentCargoItems, this.cargoVisualVisibleRatio);

    this.playerBoatState.boatId = spec.id;
    this.playerBoatState.fuel = Math.min(spec.maxFuel, this.playerBoatState.fuel || spec.maxFuel);
    this.playerBoatState.hull = Math.min(spec.maxHull, this.playerBoatState.hull || spec.maxHull);
    if (spec.propulsion === 'sail' || spec.propulsion === 'hybrid') {
      this.playerBoatState.sailTrim = Math.max(0.6, this.playerBoatState.sailTrim);
    }
  }

  public refuelAndRepair(refuel: boolean, repair: boolean): void {
    const spec = getBoatById(this.playerBoatState.boatId);
    if (refuel) this.playerBoatState.fuel = spec.maxFuel;
    if (repair) this.playerBoatState.hull = spec.maxHull;
  }

  public teleportToPort(portId: string): void {
    const port = LOCALITIES.find((l) => l.id === portId);
    if (!port) return;
    const outX = Math.sin(port.harborAngle) * 16;
    const outZ = -Math.cos(port.harborAngle) * 16;
    this.autoDockState = null;
    this.autoDockCooldownPortId = portId;
    this.playerBoatState.x = port.x + outX;
    this.playerBoatState.z = port.z + outZ;
    this.playerBoatState.vx = 0;
    this.playerBoatState.vz = 0;
    this.playerBoatState.throttle = 0;
    this.playerBoatState.speedKnots = 0;
    this.playerBoatState.heading = port.harborAngle;
    this.cameraController.snapToGameplay(this.camera, {
      x: this.playerBoatState.x,
      y: 0,
      z: this.playerBoatState.z,
      heading: this.playerBoatState.heading,
    });
  }

  public setSailTrimDirect(val: number): void {
    this.playerBoatState.sailTrim = Math.max(0, Math.min(1, val));
  }

  public setThrottleDirect(val: number): void {
    this.playerBoatState.throttle = Math.max(-0.45, Math.min(1, val));
  }

  public getPlayerSnapshot(): { x: number; z: number; heading: number; fuel: number; hull: number } {
    return {
      x: this.playerBoatState.x,
      z: this.playerBoatState.z,
      heading: this.playerBoatState.heading,
      fuel: this.playerBoatState.fuel,
      hull: this.playerBoatState.hull,
    };
  }

  public recenterCamera(): void {
    this.cameraController.recenter(this.camera, {
      x: this.playerBoatState.x,
      y: this.playerBoatState.heave,
      z: this.playerBoatState.z,
      heading: this.playerBoatState.heading,
    });
  }

  public getPlayerBoatState(): PlayerBoatState {
    return { ...this.playerBoatState };
  }

  public applyExternalHullFuelUpdate(hull?: number, fuel?: number): void {
    const spec = getBoatById(this.playerBoatState.boatId);
    if (typeof hull === 'number') {
      this.playerBoatState.hull = Math.max(0, Math.min(spec.maxHull, hull));
    }
    if (typeof fuel === 'number') {
      this.playerBoatState.fuel = Math.max(0, Math.min(spec.maxFuel, fuel));
    }
  }

  public setActiveIncident(inc: ActiveIncident | null): void {
    this.activeIncident = inc;
  }

  public setPlayerTowingNpc(npcId: string | null): void {
    this.playerTowingNpcId = npcId;
  }

  public getFleetSnapshot(): NpcBoatState[] {
    return this.npcFleet.map((n) => ({ ...n }));
  }

  public triggerNpcDistress(event: DistressEvent): boolean {
    const npc = this.npcFleet.find((n) => n.id === event.npcId);
    if (!npc) return false;
    npc.x = event.x;
    npc.z = event.z;
    npc.state = 'distress';
    npc.distressEventId = event.id;
    npc.hullHealth = event.vesselHullPct;
    npc.isBusyOnMission = true;
    return true;
  }

  public clearNpcDistress(npcId: string): void {
    const npc = this.npcFleet.find((n) => n.id === npcId);
    if (!npc) return;
    npc.state = 'sailing';
    npc.distressEventId = undefined;
    npc.hullHealth = 100;
    npc.isBusyOnMission = false;
    npc.rescueTargetNpcId = undefined;
    npc.rescueTargetPos = undefined;
    npc.rescuePortId = undefined;
    if (this.playerTowingNpcId === npcId) {
      this.playerTowingNpcId = null;
    }
  }

  public dispatchNpcCaptain(
    captainId: string,
    targetNpcId: string,
    targetPos: { x: number; z: number },
    portId: string
  ): boolean {
    const captainNpc = this.npcFleet.find((n) => n.id === captainId);
    if (!captainNpc) return false;
    captainNpc.state = 'rescue-intercept';
    captainNpc.rescueTargetNpcId = targetNpcId;
    captainNpc.rescueTargetPos = { ...targetPos };
    captainNpc.rescuePortId = portId;
    captainNpc.isBusyOnMission = true;
    return true;
  }

  public setCaptainTowingToPort(captainId: string, portId: string): void {
    const captainNpc = this.npcFleet.find((n) => n.id === captainId);
    if (!captainNpc) return;
    captainNpc.state = 'towing-to-port';
    captainNpc.rescuePortId = portId;
  }

  public releaseNpcCaptain(captainId: string): void {
    const captainNpc = this.npcFleet.find((n) => n.id === captainId);
    if (!captainNpc) return;
    captainNpc.state = 'sailing';
    captainNpc.isBusyOnMission = false;
    captainNpc.rescueTargetNpcId = undefined;
    captainNpc.rescueTargetPos = undefined;
    captainNpc.rescuePortId = undefined;
  }

  public getWeatherLevel(): WeatherLevel {
    return this.weatherState.level;
  }

  public getTimeOfDay(): number {
    return this.timeOfDayHours;
  }

  private rebuildNpcFleet(): void {
    for (const handle of this.npcMeshes.values()) {
      this.scene.remove(handle.root);
    }
    this.npcMeshes.clear();

    this.npcFleet = createInitialNpcFleet(this.quality);
    const enableShadows = !this.isSoftwareGl && this.quality !== 'bas';
    for (const npc of this.npcFleet) {
      const spec = getBoatById(npc.captain.boatId);
      const handle = buildBoat3D(
        spec,
        { hullColor: npc.captain.hullColor, trimColor: npc.captain.trimColor },
        enableShadows
      );
      this.scene.add(handle.root);
      this.npcMeshes.set(npc.id, handle);
    }
  }

  private gatherInput(): PhysicsInput {
    let throttleDelta = this.touchControls.throttle;
    let rudder = this.touchControls.rudder;
    let sailTrimDelta = this.touchControls.sailTrimDelta;
    let sailSheetDelta = this.touchControls.sailSheetDelta;
    const brake = this.touchControls.brake || this.keys.has('Space');

    // Desktop steering & throttle supporting both QWERTY (WASD) and French AZERTY (ZQSD) + Arrow keys
    const accelPressed = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.keyChars.has('z');
    const reversePressed = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const leftPressed = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.keyChars.has('q');
    const rightPressed = this.keys.has('KeyD') || this.keys.has('ArrowRight');

    if (accelPressed) throttleDelta += 1;
    if (reversePressed) throttleDelta -= 1;
    if (leftPressed) rudder -= 1;
    if (rightPressed) rudder += 1;

    // Sailboat controls: I / U (border & choquer la voile), O / P (réduire & augmenter la voilure)
    if (this.keys.has('KeyP') || this.keys.has('BracketRight')) sailTrimDelta += 1;
    if (this.keys.has('KeyO') || this.keys.has('BracketLeft')) sailTrimDelta -= 1;
    if (this.keys.has('KeyI')) sailSheetDelta += 1;
    if (this.keys.has('KeyU')) sailSheetDelta -= 1;

    // For pure sailboats, Up/W/Z also assists sail trim if player doesn't touch O/P
    const spec = getBoatById(this.playerBoatState.boatId);
    if (spec.propulsion === 'sail') {
      if (accelPressed) sailTrimDelta += 0.75;
      if (reversePressed) sailTrimDelta -= 0.75;
    }

    return {
      throttleDelta: Math.max(-1, Math.min(1, throttleDelta)),
      rudder: Math.max(-1, Math.min(1, rudder)),
      sailTrimDelta: Math.max(-1, Math.min(1, sailTrimDelta)),
      sailSheetDelta: Math.max(-1, Math.min(1, sailSheetDelta)),
      brake,
      cargoWeightKg: this.currentCargoWeightKg,
      cargoVolumeM3: this.currentCargoVolumeM3,
      towingDragFactor: this.playerTowingNpcId ? 0.28 : 0,
      engineDisabled: this.activeIncident?.engineDisabled,
      steeringDamaged: this.activeIncident?.steeringDamaged,
      floodFactor: this.activeIncident ? this.activeIncident.floodLevel / 100 : 0,
      beginnerAssist: this.beginnerAssist,
      assistTargetAngle: this.lastAssistTargetAngle,
    };
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = requestAnimationFrame(cb);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.isDisposed) return;

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    const isPaused = this.screenState === 'paused' || this.screenState === 'port' || this.screenState === 'gameover';
    if (!isPaused) {
      this.elapsedSec += dt;
      // Gentle 24-hour cycle (~12 minutes per full 24h cycle)
      this.timeOfDayHours = (this.timeOfDayHours + dt * (24 / 720)) % 24;
      this.weatherState = stepWeather(this.weatherState, dt, this.elapsedSec);
    }

    const dayParams = this.lighting.update(dt, this.timeOfDayHours, this.weatherState, {
      x: this.playerBoatState.x,
      z: this.playerBoatState.z,
    });
    this.scene.environmentIntensity = dayParams.isNight
      ? 0.14
      : dayParams.phaseLabel === 'Aube' || dayParams.phaseLabel === 'Crépuscule'
        ? 0.48
        : 0.85;

    this.ocean.update(
      this.elapsedSec,
      this.weatherState.waveHeight,
      this.lighting.sunDir,
      this.lighting.sunColor,
      this.lighting.skyColor,
      this.lighting.fogColor,
      0.0011 + this.weatherState.fogDensity * 0.0034 + (dayParams.isNight ? 0.001 : 0),
      dayParams.isNight
    );
    this.islands.update(this.elapsedSec, this.weatherState.waveHeight);
    this.ports.update(this.elapsedSec, this.weatherState.waveHeight, dayParams.harborLightsIntensity);

    // Subtle floating bob for active 3D route buoys
    for (let i = 0; i < this.routeBuoyPool.length; i++) {
      const m = this.routeBuoyPool[i];
      if (m.visible) {
        m.position.y = 1.15 + Math.sin(this.elapsedSec * 2.5 + i) * 0.35;
      }
    }

    // Step player & NPCs when not paused
    const spec = getBoatById(this.playerBoatState.boatId);
    if (!isPaused) {
      if (this.screenState === 'playing') {
        if (this.autoDockState) {
          // Smooth automatic quay deceleration & mooring alignment glide (real-time bounded so low-FPS devices finish cleanly)
          const animDt = Math.min(Math.max(rawDt, 0.001), 0.25);
          this.autoDockState.progress = Math.min(
            1,
            this.autoDockState.progress + animDt / this.autoDockState.durationSec
          );
          const t = this.autoDockState.progress;
          const ease = 1 - Math.pow(1 - t, 3);
          const st = this.autoDockState;
          this.playerBoatState.x = st.startX + (st.berthX - st.startX) * ease;
          this.playerBoatState.z = st.startZ + (st.berthZ - st.startZ) * ease;
          const headingDiff =
            (((st.berthHeading - st.startHeading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          this.playerBoatState.heading = st.startHeading + headingDiff * ease;
          this.playerBoatState.speedKnots = Math.max(0, st.startSpeedKnots * (1 - ease));
          this.playerBoatState.throttle = 0;
          this.playerBoatState.vx = 0;
          this.playerBoatState.vz = 0;
          this.playerBoatState.angularVelocity = 0;
          this.playerBoatState.heave = sampleOceanHeight(
            this.playerBoatState.x,
            this.playerBoatState.z,
            this.elapsedSec,
            this.weatherState.waveHeight
          );
          this.playerBoatState.pitch *= Math.exp(-5 * dt);
          this.playerBoatState.roll *= Math.exp(-5 * dt);

          if (t >= 1) {
            const completedPortId = st.port.id;
            this.autoDockCooldownPortId = completedPortId;
            this.autoDockState = null;
            this.clearInputs();
            this.callbacks.onAutoDockCompleted?.(completedPortId);
          }
        } else {
          const prevX = this.playerBoatState.x;
          const prevZ = this.playerBoatState.z;
          const input = this.gatherInput();
          this.playerBoatState = stepBoatPhysics(
            this.playerBoatState,
            spec,
            this.weatherState,
            input,
            dt,
            this.elapsedSec
          );
          const stepDist = Math.hypot(this.playerBoatState.x - prevX, this.playerBoatState.z - prevZ);
          if (stepDist > 0.002) {
            this.pendingDistanceNm += stepDist * 0.025;
          }
          if (this.playerBoatState.hull <= 0) {
            this.callbacks.onHullDestroyed();
          } else {
            // Clear departure cooldown once boat sails out of harbor zone
            if (this.autoDockCooldownPortId) {
              const cdPort = LOCALITIES.find((l) => l.id === this.autoDockCooldownPortId);
              if (
                !cdPort ||
                Math.hypot(cdPort.x - this.playerBoatState.x, cdPort.z - this.playerBoatState.z) >
                  cdPort.dockRadius + 18
              ) {
                this.autoDockCooldownPortId = null;
              }
            }

            // Evaluate automatic arrival docking for active destination ports
            let nearestArrivalPort: Locality | null = null;
            let nearestArrivalDist = Infinity;
            for (const p of LOCALITIES) {
              const d = Math.hypot(p.x - this.playerBoatState.x, p.z - this.playerBoatState.z);
              if (d < nearestArrivalDist) {
                nearestArrivalDist = d;
                nearestArrivalPort = p;
              }
            }
            const trigger = evaluateAutoDockingTrigger({
              playerX: this.playerBoatState.x,
              playerZ: this.playerBoatState.z,
              vx: this.playerBoatState.vx,
              vz: this.playerBoatState.vz,
              headingRad: this.playerBoatState.heading,
              speedKnots: this.playerBoatState.speedKnots,
              port: nearestArrivalPort,
              boat: spec,
              targetPortIds: this.autoDockTargetPortIds,
              isEmergencyTow: this.activeDistressEvent?.phase === 'player-towing',
              cooldownPortId: this.autoDockCooldownPortId,
            });
            if (trigger.shouldTrigger && nearestArrivalPort) {
              this.autoDockState = {
                port: nearestArrivalPort,
                startX: this.playerBoatState.x,
                startZ: this.playerBoatState.z,
                startHeading: this.playerBoatState.heading,
                startSpeedKnots: this.playerBoatState.speedKnots,
                berthX: trigger.berthX,
                berthZ: trigger.berthZ,
                berthHeading: trigger.berthHeading,
                progress: 0,
                durationSec: 1.45,
              };
              this.clearInputs();
              this.audio.playPortBell();
            }
          }
        }
      } else {
        // Gentle idle bob on title screen
        this.playerBoatState.heave = sampleOceanHeight(
          this.playerBoatState.x,
          this.playerBoatState.z,
          this.elapsedSec,
          this.weatherState.waveHeight
        );
      }

      if (this.collisionCooldownSec > 0) {
        this.collisionCooldownSec = Math.max(0, this.collisionCooldownSec - dt);
      }

      // Autonomous NPC traffic ALWAYS sails in both Title and Playing modes!
      stepNpcNavigation(
        this.npcFleet,
        {
          x: this.playerBoatState.x,
          z: this.playerBoatState.z,
          heading: this.playerBoatState.heading,
        },
        this.weatherState,
        dt,
        this.elapsedSec,
        {
          onNpcDocked: (npc, portId) => this.callbacks.onNpcDockedPort(npc, portId),
          onPlayerCollision: (npc) => {
            if (this.screenState === 'playing' && this.collisionCooldownSec <= 0) {
              this.collisionCooldownSec = 6;
              this.playerBoatState.hull = Math.max(0, this.playerBoatState.hull - 8);
              this.callbacks.onPlayerNpcCollision?.(npc);
            }
          },
          onNpcArrivedRescueTarget: (rescuer) => {
            this.callbacks.onNpcArrivedRescueTarget?.(rescuer);
          },
          onNpcCompletedTowPort: (rescuer, portId) => {
            this.callbacks.onNpcCompletedTowPort?.(rescuer, portId);
          },
        },
        this.playerTowingNpcId
      );
    }

    // Sync player 3D mesh
    this.playerMesh.root.position.set(this.playerBoatState.x, this.playerBoatState.heave, this.playerBoatState.z);
    this.playerMesh.root.rotation.y = -this.playerBoatState.heading;
    this.playerMesh.hullGroup.rotation.x = this.playerBoatState.pitch;
    this.playerMesh.hullGroup.rotation.z = this.playerBoatState.roll;
    updateBoatVisuals(
      this.playerMesh,
      this.playerBoatState.speedKnots / spec.maxSpeedKnots,
      this.playerBoatState.sailTrim,
      this.weatherState.windAngle,
      this.playerBoatState.heading,
      dayParams.isNight,
      this.elapsedSec,
      this.playerBoatState.sailSheetAngle,
      Boolean(this.activeIncident && this.activeIncident.severity === 'critical')
    );

    // Sync NPC 3D meshes
    for (const npc of this.npcFleet) {
      const mesh = this.npcMeshes.get(npc.id);
      if (!mesh) continue;
      const npcY = npc.simplifiedFar
        ? 0
        : sampleOceanHeight(npc.x, npc.z, this.elapsedSec, this.weatherState.waveHeight);
      mesh.root.position.set(npc.x, npcY, npc.z);
      mesh.root.rotation.y = -npc.heading;
      mesh.hullGroup.rotation.x = npc.pitch;
      mesh.hullGroup.rotation.z = npc.roll;
      const npcSpec = getBoatById(npc.captain.boatId);
      updateBoatVisuals(
        mesh,
        npc.speed / (npcSpec.maxSpeedKnots * KNOTS_TO_UNITS_PER_SEC),
        0.85,
        this.weatherState.windAngle,
        npc.heading,
        dayParams.isNight,
        this.elapsedSec,
        0,
        npc.state === 'distress'
      );
    }

    // Update Camera
    if (this.screenState === 'title') {
      this.cameraController.updateTitleFlyover(this.camera, this.elapsedSec, dt);
    } else {
      this.cameraController.updateGameplay(
        this.camera,
        {
          x: this.playerBoatState.x,
          y: this.playerBoatState.heave,
          z: this.playerBoatState.z,
          heading: this.playerBoatState.heading,
          lengthMeters: spec.lengthMeters,
          speedKnots: this.playerBoatState.speedKnots,
        },
        dt
      );
    }

    // Update audio
    this.audio.update(
      dt,
      this.playerBoatState.throttle,
      spec.enginePower > 0,
      this.playerBoatState.speedKnots,
      this.weatherState.level,
      this.weatherState.rainIntensity,
      this.screenState === 'playing'
    );

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // Emit HUD snapshot at ~8 Hz to decouple React from 60Hz loop
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.12) {
      this.hudEmitAccum = 0;
      if (this.pendingDistanceNm > 0) {
        this.callbacks.onDistanceTravelled(this.pendingDistanceNm);
        this.pendingDistanceNm = 0;
      }
      this.emitHudSnapshot(dayParams);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private emitHudSnapshot(dayParams: { phaseLabel: string; isNight: boolean }): void {
    const spec = getBoatById(this.playerBoatState.boatId);
    const px = this.playerBoatState.x;
    const pz = this.playerBoatState.z;

    let nearestPort: Locality | null = null;
    let nearestPortDist = Infinity;
    let canDockPort: Locality | null = null;

    for (const port of LOCALITIES) {
      const d = Math.hypot(port.x - px, port.z - pz);
      if (d < nearestPortDist) {
        nearestPortDist = d;
        nearestPort = port;
      }
      if (d <= port.dockRadius + 6) {
        canDockPort = port;
      }
    }

    const activeFishing = FISHING_ZONES.find((f) => Math.hypot(f.x - px, f.z - pz) <= f.radius) || null;
    const activeExp = EXPLORATION_ZONES.find((z) => Math.hypot(z.x - px, z.z - pz) <= z.radius) || null;
    if (activeExp && this.screenState === 'playing') {
      this.callbacks.onZoneDiscovered(activeExp.id);
    }

    let nearbyCaptain: NpcBoatState | null = null;
    let minCapDist = 36;
    for (const npc of this.npcFleet) {
      const d = Math.hypot(npc.x - px, npc.z - pz);
      if (d < minCapDist) {
        minCapDist = d;
        nearbyCaptain = npc;
      }
    }

    // Project 3D labels for nearby NPCs, SuperStars & Ports (with strict v.z >= -1 && v.z <= 1 guard)
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const projectedLabels: ProjectedLabel[] = [];

    for (const npc of this.npcFleet) {
      const d = Math.hypot(npc.x - px, npc.z - pz);
      const maxRange = npc.captain.role === 'superstar' ? 190 : 125;
      if (d > maxRange) continue;
      _projVec.set(npc.x, 5.2, npc.z);
      _projVec.project(this.camera);
      if (_projVec.z >= -1 && _projVec.z <= 1) {
        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = ((-_projVec.y + 1) / 2) * h;
        if (sx > 40 && sx < w - 40 && sy > 40 && sy < h - 80) {
          projectedLabels.push({
            id: npc.id,
            name: npc.captain.name,
            subtitle: npc.captain.role === 'superstar' ? 'SuperStar' : npc.captain.title,
            role: npc.captain.role,
            x: sx,
            y: sy,
            distanceNm: Number((d * 0.025).toFixed(1)),
          });
        }
      }
    }

    for (const port of LOCALITIES) {
      const d = Math.hypot(port.x - px, port.z - pz);
      if (d > 210) continue;
      _projVec.set(port.x, 9.5, port.z);
      _projVec.project(this.camera);
      if (_projVec.z >= -1 && _projVec.z <= 1) {
        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = ((-_projVec.y + 1) / 2) * h;
        if (sx > 50 && sx < w - 50 && sy > 50 && sy < h - 90) {
          projectedLabels.push({
            id: port.id,
            name: port.name,
            subtitle: port.island,
            role: 'port',
            x: sx,
            y: sy,
            distanceNm: Number((d * 0.025).toFixed(1)),
          });
        }
      }
    }

    const distressedNpc = this.npcFleet.find((n) => n.state === 'distress');
    const nearDistressedNpc = distressedNpc
      ? (() => {
          const d = Math.hypot(distressedNpc.x - px, distressedNpc.z - pz);
          return {
            npcId: distressedNpc.id,
            x: distressedNpc.x,
            z: distressedNpc.z,
            distanceNm: Number((d * 0.025).toFixed(2)),
          };
        })()
      : null;

    const headingDeg = (((Math.round((this.playerBoatState.heading * 180) / Math.PI) % 360) + 360) % 360);

    const docking = evaluateDockingApproach(
      px,
      pz,
      this.playerBoatState.speedKnots,
      this.playerBoatState.heading,
      nearestPort,
      spec
    );

    const guidance = computeMissionGuidance({
      playerX: px,
      playerZ: pz,
      headingRad: this.playerBoatState.heading,
      speedKnots: this.playerBoatState.speedKnots,
      fuel: this.playerBoatState.fuel,
      maxFuel: spec.maxFuel,
      cargoWeightKg: this.currentCargoWeightKg,
      maxCargoKg: spec.cargoCapacityKg,
      weather: this.weatherState,
      activeMissions: this.activeMissions,
      activeDistress: this.activeDistressEvent,
      selectedTargetPortId: this.selectedTargetPortId,
      nearestPort,
    });

    this.lastAssistTargetAngle = (guidance.bearingDeg * Math.PI) / 180;

    // Update 3D guidance buoys along safe sea route
    const showMarkers = this.screenState === 'playing';
    const intermediateWps = guidance.route.waypoints.slice(1, -1);
    for (let i = 0; i < this.routeBuoyPool.length; i++) {
      const buoy = this.routeBuoyPool[i];
      if (showMarkers && i < intermediateWps.length) {
        buoy.visible = true;
        buoy.position.set(intermediateWps[i].x, 1.15, intermediateWps[i].z);
      } else {
        buoy.visible = false;
      }
    }
    const finalWp = guidance.route.waypoints[guidance.route.waypoints.length - 1];
    if (showMarkers && finalWp) {
      this.destBeaconMesh.visible = true;
      this.destBeaconMesh.position.set(finalWp.x, 8, finalWp.z);
    } else {
      this.destBeaconMesh.visible = false;
    }

    this.ports.setHighlightedPort(
      guidance.route.targetPortId || canDockPort?.id || null,
      Boolean(docking?.canDockNow),
      !docking?.tooFast
    );

    this.callbacks.onHudUpdate({
      speedKnots: this.playerBoatState.speedKnots,
      headingDeg,
      fuel: this.playerBoatState.fuel,
      maxFuel: spec.maxFuel,
      hull: this.playerBoatState.hull,
      maxHull: spec.maxHull,
      throttle: this.playerBoatState.throttle,
      sailTrim: this.playerBoatState.sailTrim,
      sailSheetAngle: this.playerBoatState.sailSheetAngle,
      isBraking: this.touchControls.brake || this.keys.has('Space'),
      isGrounded: this.playerBoatState.isGrounded,
      weather: { ...this.weatherState },
      timeOfDayHours: this.timeOfDayHours,
      dayPhaseLabel: dayParams.phaseLabel,
      isNight: dayParams.isNight,
      nearestPort,
      nearestPortDistNm: Number((nearestPortDist * 0.025).toFixed(1)),
      canDockPort,
      activeFishingZone: activeFishing
        ? { id: activeFishing.id, name: activeFishing.name, rareSpecies: activeFishing.rareSpecies }
        : null,
      activeExplorationZone: activeExp ? { id: activeExp.id, name: activeExp.name } : null,
      nearbyCaptain,
      isTowingNpcId: this.playerTowingNpcId,
      nearDistressedNpc,
      playerX: px,
      playerZ: pz,
      npcPositions: this.npcFleet.map((n) => ({
        id: n.id,
        x: n.x,
        z: n.z,
        role: n.captain.role,
        name: n.captain.name,
        state: n.state,
      })),
      projectedLabels: projectedLabels.slice(0, 8),
      guidance,
      docking,
      autoDocking: this.autoDockState
        ? {
            active: true,
            portId: this.autoDockState.port.id,
            portName: this.autoDockState.port.name,
            progress: this.autoDockState.progress,
          }
        : null,
      selectedTargetPortId: this.selectedTargetPortId,
    });
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.clearInputs);

    for (const buoy of this.routeBuoyPool) {
      buoy.geometry.dispose();
      (buoy.material as THREE.Material).dispose();
    }
    if (this.destBeaconMesh) {
      this.destBeaconMesh.geometry.dispose();
      (this.destBeaconMesh.material as THREE.Material).dispose();
    }

    this.cameraController.dispose();
    this.audio.dispose();
    this.ocean.dispose();
    this.islands.dispose();
    this.ports.dispose();
    this.lighting.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
