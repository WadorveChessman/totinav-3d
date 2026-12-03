import { useCallback, useEffect, useRef, useState } from 'react';
import { getBoatById } from './data/boatsData';
import { TRADE_PRODUCTS } from './data/economyData';
import { EXPLORATION_ZONES, FISHING_ZONES, LOCALITIES, getLocalityById } from './data/worldData';
import {
  getCaptainDifficultyTier,
  evaluateEarnedDistinctions,
  getDifficultyProfile,
} from './difficulty/difficultySystem';
import {
  PortMarketStock,
  applyNpcTradeImpact,
  buyCargoProduct,
  createInitialMarketStock,
  getTotalCargoWeightKg,
  sellCargoProduct,
} from './economy/marketSystem';
import { HudTelemetrySnapshot, SceneManager } from './engine/SceneManager';
import { createStarterCrossingMission, evaluateEarnedMedals } from './missions/missionManager';
import { computeMissionGuidance } from './navigation/maritimeRouting';
import { generateDistressEventFromFleet, findNearestLocality } from './rescue/distressEventManager';
import { applyFieldRepairKit, buildIncident, stepPlayerIncident } from './rescue/incidentManager';
import { evaluateAssistanceQuotes, resolveDispatchOutcome } from './rescue/rescueAI';
import { stepDistressTimer } from './rescue/rescueMissionManager';
import {
  applyRescueFailureConsequences,
  applyRescueSuccessRewards,
  buildShipwreckReport,
} from './rescue/rescueRewards';
import {
  createVhfEntry,
  formatCaptainDispatchTransmission,
  formatRescueCompletionTransmission,
} from './rescue/vhfSystem';
import {
  createDefaultSave,
  exportSaveAsJson,
  importSaveFromJson,
  loadSaveFromStorage,
  persistSaveToStorage,
} from './storage/saveManager';
import {
  ActiveIncident,
  AppLanguage,
  AssistanceQuote,
  AssistanceServiceType,
  BoatCustomization,
  CameraMode,
  DistressEvent,
  GameScreenState,
  GraphicsQuality,
  Mission,
  NpcBoatState,
  PlayerCareerState,
  SaveFileV6,
  ShipwreckReport,
  VhfRadioLog,
  WeatherLevel,
} from './types/game';
import { createInitialWeather } from './weather/weatherSystem';
import { AssistanceModal } from './ui/AssistanceModal';
import { CaptainHubModal } from './ui/CaptainHubModal';
import { HudOverlay } from './ui/HudOverlay';
import { OfflineIndicator } from './ui/OfflineIndicator';
import { PassportModal } from './ui/PassportModal';
import { PauseModal } from './ui/PauseModal';
import { PortModal } from './ui/PortModal';
import { RescueOperationModal } from './ui/RescueOperationModal';
import { ShipwreckReportModal } from './ui/ShipwreckReportModal';
import { HubTab, TitleScreen } from './ui/TitleScreen';
import { TutorialBanner } from './ui/TutorialBanner';
import { VhfRadioModal } from './ui/VhfRadioModal';

function createInitialHud(save: SaveFileV6): HudTelemetrySnapshot {
  const boat = getBoatById(save.career.activeBoatId);
  const weather = createInitialWeather(save.weatherLevel);
  const nearestPort = LOCALITIES.find((l) => l.id === 'port-de-paix') || LOCALITIES[0];
  const guidance = computeMissionGuidance({
    playerX: save.playerPos.x,
    playerZ: save.playerPos.z,
    headingRad: save.playerPos.heading,
    speedKnots: 0,
    fuel: save.playerPos.fuel,
    maxFuel: boat.maxFuel,
    cargoWeightKg: getTotalCargoWeightKg(save.career.cargo),
    maxCargoKg: boat.cargoCapacityKg,
    weather,
    activeMissions: save.career.activeMissions,
    activeDistress: save.activeDistress ?? null,
    selectedTargetPortId: null,
    nearestPort,
  });

  return {
    speedKnots: 0,
    headingDeg: Math.round((save.playerPos.heading * 180) / Math.PI),
    fuel: save.playerPos.fuel,
    maxFuel: boat.maxFuel,
    hull: save.playerPos.hull,
    maxHull: boat.maxHull,
    throttle: 0,
    sailTrim: boat.propulsion === 'sail' || boat.propulsion === 'hybrid' ? 0.75 : 0,
    sailSheetAngle: 0,
    isBraking: false,
    isGrounded: false,
    weather,
    timeOfDayHours: save.timeOfDayHours,
    dayPhaseLabel: 'Matin',
    isNight: false,
    nearestPort,
    nearestPortDistNm: 1.0,
    canDockPort: null,
    activeFishingZone: null,
    activeExplorationZone: null,
    nearbyCaptain: null,
    isTowingNpcId: null,
    nearDistressedNpc: null,
    playerX: save.playerPos.x,
    playerZ: save.playerPos.z,
    npcPositions: [],
    projectedLabels: [],
    guidance,
    docking: null,
    selectedTargetPortId: null,
  };
}

interface PendingPlayerAssist {
  captainId: string;
  captainName: string;
  service: AssistanceServiceType;
  quote: AssistanceQuote;
}

export default function App() {
  const initialLoad = useRef(
    loadSaveFromStorage(typeof window !== 'undefined' ? window.localStorage : null)
  );
  const initialSave = initialLoad.current.save;

  const [screenState, setScreenState] = useState<GameScreenState>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
      return 'playing';
    }
    return 'title';
  });

  const [career, setCareer] = useState<PlayerCareerState>(initialSave.career);
  const [quality, setQuality] = useState<GraphicsQuality>(initialSave.graphicsQuality);
  const [cameraMode, setCameraMode] = useState<CameraMode>('third-person');
  const [hud, setHud] = useState<HudTelemetrySnapshot>(() => createInitialHud(initialSave));
  const [marketStock, setMarketStock] = useState<PortMarketStock>(() => createInitialMarketStock());
  const [dockedPortId, setDockedPortId] = useState<string | null>(null);
  const [showPassport, setShowPassport] = useState(false);
  const [hubTab, setHubTab] = useState<HubTab | null>(null);
  const [selectedTargetPortId, setSelectedTargetPortId] = useState<string | null>(null);
  const [hasOpenedHubOrMap, setHasOpenedHubOrMap] = useState(false);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [migrationNotice] = useState<string | null>(initialLoad.current.migrationMessage || null);
  const isAutostart = useRef(
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1'
  );

  // Integrated Gameplay Modules States
  const [activeIncident, setActiveIncident] = useState<ActiveIncident | null>(null);
  const [activeDistress, setActiveDistress] = useState<DistressEvent | null>(
    initialSave.activeDistress ?? null
  );
  const [showVhfModal, setShowVhfModal] = useState(false);
  const [showAssistanceModal, setShowAssistanceModal] = useState(false);
  const [showRescueOpModal, setShowRescueOpModal] = useState(false);
  const [vhfLogs, setVhfLogs] = useState<VhfRadioLog[]>([
    createVhfEntry('Station Port-de-Paix', 'Canal 16 actif sur tout le Canal de la Tortue.', false, 'CH 16 · Veille'),
  ]);
  const [shipwreckReport, setShipwreckReport] = useState<ShipwreckReport | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SceneManager | null>(null);
  const toastTimerRef = useRef<number>(0);
  const distressSpawnTimerRef = useRef<number>(0);
  const simElapsedSecRef = useRef<number>(0);
  const pendingPlayerAssistRef = useRef<PendingPlayerAssist | null>(null);
  const distressQuoteMapRef = useRef<Record<string, AssistanceQuote>>({});

  // Latest mutable refs for intervals & 60Hz scene callbacks
  const careerRef = useRef(career);
  careerRef.current = career;
  const screenStateRef = useRef(screenState);
  screenStateRef.current = screenState;
  const qualityRef = useRef(quality);
  qualityRef.current = quality;
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const activeIncidentRef = useRef(activeIncident);
  activeIncidentRef.current = activeIncident;
  const activeDistressRef = useRef(activeDistress);
  activeDistressRef.current = activeDistress;

  const difficultyTier = getCaptainDifficultyTier(career);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const pushVhfLog = useCallback((entry: VhfRadioLog) => {
    setVhfLogs((prev) => [entry, ...prev.slice(0, 14)]);
  }, []);

  const addLog = useCallback(
    (summary: string, type: PlayerCareerState['logbook'][0]['type'], gourdesDelta?: number) => {
      setCareer((prev) => {
        const next: PlayerCareerState = {
          ...prev,
          logbook: [
            {
              id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              timestamp: new Date().toISOString(),
              type,
              summary,
              gourdesDelta,
            },
            ...prev.logbook.slice(0, 49),
          ],
        };
        next.earnedMedalIds = evaluateEarnedMedals(next);
        next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
        return next;
      });
    },
    []
  );

  const saveGameNow = useCallback(
    (
      overrideCareer?: PlayerCareerState,
      overrideQuality?: GraphicsQuality,
      overrideDistress?: DistressEvent | null
    ) => {
      const mgr = sceneRef.current;
      const c = overrideCareer || careerRef.current;
      const q = overrideQuality || qualityRef.current;
      const d = overrideDistress === undefined ? activeDistressRef.current : overrideDistress;
      const snap = mgr
        ? mgr.getPlayerSnapshot()
        : {
            x: hudRef.current.playerX,
            z: hudRef.current.playerZ,
            heading: (hudRef.current.headingDeg * Math.PI) / 180,
            fuel: hudRef.current.fuel,
            hull: hudRef.current.hull,
          };
      const payload: SaveFileV6 = {
        version: '6.6.6',
        savedAt: new Date().toISOString(),
        timeOfDayHours: mgr ? mgr.getTimeOfDay() : hudRef.current.timeOfDayHours,
        weatherLevel: mgr ? mgr.getWeatherLevel() : hudRef.current.weather.level,
        graphicsQuality: q,
        playerPos: snap,
        career: c,
        activeDistress: d ?? null,
      };
      persistSaveToStorage(payload, window.localStorage);
    },
    []
  );

  // Sync document.body.dataset.state & SceneManager screen state
  useEffect(() => {
    document.body.dataset.state = screenState === 'port' ? 'playing' : screenState;
    sceneRef.current?.setScreenState(screenState);
  }, [screenState]);

  // Sync cargo weight to BoatPhysics
  useEffect(() => {
    const weight = getTotalCargoWeightKg(career.cargo);
    sceneRef.current?.setCargoWeight(weight);
  }, [career.cargo]);

  // Sync activeIncident into SceneManager physics
  useEffect(() => {
    sceneRef.current?.setActiveIncident(activeIncident);
  }, [activeIncident]);

  // Sync route guidance & beginner assist into SceneManager
  useEffect(() => {
    sceneRef.current?.setGuidanceContext(
      career.activeMissions,
      activeDistress,
      selectedTargetPortId,
      Boolean(career.beginnerAssist)
    );
  }, [career.activeMissions, activeDistress, selectedTargetPortId, career.beginnerAssist]);

  // Mount Three.js SceneManager ONCE
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let mgr: SceneManager;
    try {
      mgr = new SceneManager(
      container,
      {
        quality: initialSave.graphicsQuality,
        boatId: initialSave.career.activeBoatId,
        customization: initialSave.career.boatCustomizations[initialSave.career.activeBoatId],
        playerPos: initialSave.playerPos,
        timeOfDayHours: initialSave.timeOfDayHours,
        weatherLevel: initialSave.weatherLevel,
      },
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onDistanceTravelled: (deltaNm) => {
          setCareer((prev) => {
            const next = { ...prev, totalDistanceNm: prev.totalDistanceNm + deltaNm };
            next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
            return next;
          });
        },
        onNpcDockedPort: (_npc: NpcBoatState, portId: string) => {
          const prod = TRADE_PRODUCTS[Math.floor(Math.random() * TRADE_PRODUCTS.length)];
          setMarketStock((prev) => applyNpcTradeImpact(prev, portId, prod.id, Math.random() > 0.5 ? 2 : -2));
        },
        onZoneDiscovered: (zoneId: string) => {
          const zone = EXPLORATION_ZONES.find((z) => z.id === zoneId);
          if (!zone) return;
          setCareer((prev) => {
            if (prev.discoveredZoneIds.includes(zoneId)) return prev;
            const next: PlayerCareerState = {
              ...prev,
              discoveredZoneIds: [...prev.discoveredZoneIds, zoneId],
              gourdes: prev.gourdes + zone.rewardGourdes,
              reputation: prev.reputation + zone.rewardRep,
              logbook: [
                {
                  id: `log-exp-${Date.now()}`,
                  timestamp: new Date().toISOString(),
                  type: 'discovery',
                  summary: `Zone explorée : ${zone.name} (+${zone.rewardGourdes} HTG)`,
                  gourdesDelta: zone.rewardGourdes,
                },
                ...prev.logbook.slice(0, 49),
              ],
            };
            const expMission = next.activeMissions.find(
              (m) => m.category === 'exploration' && m.targetZoneName === zone.name
            );
            if (expMission) {
              next.activeMissions = next.activeMissions.filter((m) => m.id !== expMission.id);
              next.completedMissionsCount += 1;
              next.cleanMissionsStreak = (next.cleanMissionsStreak ?? 0) + 1;
              next.gourdes += expMission.rewardGourdes;
              next.reputation += expMission.rewardRep;
            }
            next.earnedMedalIds = evaluateEarnedMedals(next);
            next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
            sceneRef.current?.audio.playChime(true);
            showToast(`Découverte : ${zone.name} (+${zone.rewardGourdes} HTG) !`);
            return next;
          });
        },
        onPlayerNpcCollision: (npc: NpcBoatState) => {
          const colInc = buildIncident('collision', simElapsedSecRef.current);
          setActiveIncident(colInc);
          sceneRef.current?.setActiveIncident(colInc);
          sceneRef.current?.audio.playChime(false);
          showToast(`Collision avec ${npc.captain.name} ! Coque endommagée — utilisez [F] ou réparez.`);
        },
        onNpcArrivedRescueTarget: (rescuer: NpcBoatState) => {
          // Case A: Player had requested assistance for themselves
          const pendingAssist = pendingPlayerAssistRef.current;
          if (pendingAssist && rescuer.id === pendingAssist.captainId && rescuer.rescueTargetNpcId === 'player') {
            pendingPlayerAssistRef.current = null;
            const outcome = resolveDispatchOutcome(pendingAssist.quote);
            if (!outcome.succeeded) {
              sceneRef.current?.releaseNpcCaptain(rescuer.id);
              pushVhfLog(createVhfEntry(rescuer.captain.name, outcome.reason, true, 'CH 16 · Assistance'));
              showToast(outcome.reason);
              return;
            }

            const boat = getBoatById(careerRef.current.activeBoatId);
            const snap = sceneRef.current?.getPlayerSnapshot();
            if (pendingAssist.service === 'mecanique') {
              if (snap) {
                sceneRef.current?.applyExternalHullFuelUpdate(
                  Math.min(boat.maxHull, snap.hull + boat.maxHull * 0.55),
                  boat.maxFuel > 0 ? Math.min(boat.maxFuel, snap.fuel + boat.maxFuel * 0.4) : 0
                );
              }
              setActiveIncident(null);
              sceneRef.current?.releaseNpcCaptain(rescuer.id);
              showToast(`${rescuer.captain.name} a réparé votre embarcation en mer !`);
            } else if (pendingAssist.service === 'sauvetage') {
              if (snap) {
                sceneRef.current?.applyExternalHullFuelUpdate(Math.min(boat.maxHull, snap.hull + boat.maxHull * 0.65));
              }
              setActiveIncident(null);
              sceneRef.current?.releaseNpcCaptain(rescuer.id);
              showToast(`${rescuer.captain.name} a colmaté la voie d’eau et sécurisé votre bord !`);
            } else if (pendingAssist.service === 'escorte') {
              setActiveIncident(null);
              sceneRef.current?.releaseNpcCaptain(rescuer.id);
              showToast(`${rescuer.captain.name} vous escorte sur ce tronçon jusqu’au port voisin.`);
            } else if (pendingAssist.service === 'remorquage') {
              const portId = rescuer.rescuePortId || 'port-de-paix';
              const port = getLocalityById(portId);
              sceneRef.current?.teleportToPort(portId);
              sceneRef.current?.refuelAndRepair(true, true);
              setActiveIncident(null);
              sceneRef.current?.releaseNpcCaptain(rescuer.id);
              showToast(`${rescuer.captain.name} vous a remorqué jusqu’à ${port?.name || 'Port-de-Paix'}.`);
            }

            setCareer((prev) => {
              const nextTrust = { ...(prev.captainTrust || {}) };
              nextTrust[rescuer.id] = Math.min(100, (nextTrust[rescuer.id] ?? 10) + 10);
              const next = { ...prev, captainTrust: nextTrust };
              next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
              return next;
            });
            pushVhfLog(createVhfEntry(rescuer.captain.name, outcome.reason, false, 'CH 16 · Assistance'));
            sceneRef.current?.audio.playChime(true);
            return;
          }

          // Case B: Rescuer dispatched to save a distressed NPC vessel
          const curDistress = activeDistressRef.current;
          if (curDistress && rescuer.rescueTargetNpcId === curDistress.npcId) {
            const quote = distressQuoteMapRef.current[rescuer.id];
            const outcome = quote ? resolveDispatchOutcome(quote) : { succeeded: true, reason: '' };
            if (!outcome.succeeded) {
              sceneRef.current?.releaseNpcCaptain(rescuer.id);
              const reverted: DistressEvent = { ...curDistress, phase: 'player-en-route', assignedCaptainId: undefined };
              setActiveDistress(reverted);
              pushVhfLog(createVhfEntry(rescuer.captain.name, outcome.reason, true, 'CH 16 · Urgence'));
              showToast(outcome.reason);
              return;
            }
            sceneRef.current?.setCaptainTowingToPort(rescuer.id, curDistress.nearestPortId);
            const portName = getLocalityById(curDistress.nearestPortId)?.name || curDistress.localityName;
            pushVhfLog(
              createVhfEntry(
                rescuer.captain.name,
                `« Contact établi avec ${curDistress.vesselName}. Remorquage vers ${portName} en cours ! »`,
                false,
                'CH 16 · Sauvetage'
              )
            );
          }
        },
        onNpcCompletedTowPort: (rescuer: NpcBoatState, portId: string) => {
          const curDistress = activeDistressRef.current;
          if (!curDistress || rescuer.id !== curDistress.assignedCaptainId) return;
          const portName = getLocalityById(portId)?.name || curDistress.localityName;
          sceneRef.current?.clearNpcDistress(curDistress.npcId);
          setActiveDistress(null);
          setCareer((prev) => {
            const next = applyRescueSuccessRewards(prev, curDistress, rescuer.id);
            saveGameNow(next, undefined, null);
            return next;
          });
          pushVhfLog(formatRescueCompletionTransmission(rescuer.captain.name, curDistress, portName, true));
          sceneRef.current?.audio.playChime(true);
          showToast(`${rescuer.captain.name} a ramené ${curDistress.vesselName} sain et sauf à ${portName} !`);
        },
        onHullDestroyed: () => {
          if (screenStateRef.current !== 'playing') return;
          const p = sceneRef.current?.getPlayerSnapshot() || { hull: 0, fuel: 0, x: 0, z: 0, heading: 0 };
          const inc = activeIncidentRef.current;
          const causeTitle = inc ? inc.title : 'Avarie de Coque sur les Récifs';
          const summary = inc
            ? `Votre navire a cédé suite à : ${inc.title}. Les secours du Canal de la Tortue vous ont ramené à Port-de-Paix.`
            : 'Votre embarcation a subi trop d’avaries sur les récifs. Les garde-côtes du Canal de la Tortue vous remorquent jusqu’à Port-de-Paix.';
          const { report, nextCareer } = buildShipwreckReport(
            careerRef.current,
            causeTitle,
            summary,
            hudRef.current.weather.level,
            p.hull,
            p.fuel
          );
          setCareer(nextCareer);
          setShipwreckReport(report);
          setActiveIncident(null);
          sceneRef.current?.setActiveIncident(null);
          sceneRef.current?.setPlayerTowingNpc(null);
          setShowVhfModal(false);
          setShowAssistanceModal(false);
          setShowRescueOpModal(false);
          setScreenState('gameover');
          saveGameNow(nextCareer);
        },
      }
      );
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Contexte WebGL indisponible.');
      return;
    }

    sceneRef.current = mgr;
    if (initialSave.activeDistress && initialSave.activeDistress.phase !== 'resolved' && initialSave.activeDistress.phase !== 'failed') {
      mgr.triggerNpcDistress(initialSave.activeDistress);
      if (initialSave.activeDistress.phase === 'player-towing' && initialSave.activeDistress.rescueMethod === 'remorquage') {
        mgr.setPlayerTowingNpc(initialSave.activeDistress.npcId);
      }
    }
    if (screenStateRef.current === 'playing') {
      mgr.setScreenState('playing');
    }

    const autosaveInterval = window.setInterval(() => {
      if (screenStateRef.current === 'playing') {
        saveGameNow();
      }
    }, 10000);

    return () => {
      window.clearInterval(autosaveInterval);
      mgr.dispose();
      sceneRef.current = null;
    };
  }, [saveGameNow, showToast, pushVhfLog]);

  // 1-Hz Gameplay Supervisor Loop: Player Incidents & Progressive VHF Distress Events
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (screenStateRef.current !== 'playing') return;
      const mgr = sceneRef.current;
      if (!mgr) return;

      simElapsedSecRef.current += 1;
      const curCareer = careerRef.current;
      const tier = getCaptainDifficultyTier(curCareer);
      const diffProfile = getDifficultyProfile(tier);
      const player = mgr.getPlayerBoatState();
      const boat = getBoatById(curCareer.activeBoatId);
      const cargoWeightKg = getTotalCargoWeightKg(curCareer.cargo);

      // 1. Evaluate player incidents realistically
      const incEval = stepPlayerIncident(
        {
          player,
          boat,
          weather: hudRef.current.weather,
          tier,
          cargoWeightKg,
          collidedWithNpc: false,
          elapsedSec: simElapsedSecRef.current,
          activeIncident: activeIncidentRef.current,
        },
        1.0
      );

      if (incEval.incident?.id !== activeIncidentRef.current?.id || incEval.incident?.floodLevel !== activeIncidentRef.current?.floodLevel) {
        setActiveIncident(incEval.incident);
        mgr.setActiveIncident(incEval.incident);
      }
      if (incEval.hullDrain > 0) {
        mgr.applyExternalHullFuelUpdate(player.hull - incEval.hullDrain);
      }
      if (incEval.warningMessage) {
        showToast(incEval.warningMessage);
        if (incEval.incident) mgr.audio.playChime(false);
      }

      // 2. Step or generate VHF Distress calls
      const curDistress = activeDistressRef.current;
      if (curDistress && curDistress.phase !== 'resolved' && curDistress.phase !== 'failed') {
        const { next, timedOut } = stepDistressTimer(curDistress, 1.0);
        if (timedOut) {
          mgr.clearNpcDistress(curDistress.npcId);
          if (curDistress.assignedCaptainId) {
            mgr.releaseNpcCaptain(curDistress.assignedCaptainId);
          }
          mgr.setPlayerTowingNpc(null);
          setActiveDistress(null);
          setShowVhfModal(false);
          setShowRescueOpModal(false);
          if (curDistress.phase !== 'incoming') {
            setCareer((prev) => {
              const penalized = applyRescueFailureConsequences(prev, curDistress);
              saveGameNow(penalized, undefined, null);
              return penalized;
            });
            showToast(`Temps écoulé : le sauvetage de ${curDistress.vesselName} a échoué (-14 Rép.).`);
          } else {
            showToast(`L’appel VHF de ${curDistress.vesselName} s’est éteint dans la houle.`);
          }
          pushVhfLog(formatRescueCompletionTransmission('Canal 16', curDistress, curDistress.localityName, false));
        } else {
          setActiveDistress(next);
        }
      } else if (!curDistress) {
        distressSpawnTimerRef.current += 1;
        if (distressSpawnTimerRef.current >= diffProfile.distressIntervalSec) {
          distressSpawnTimerRef.current = 0;
          const fleet = mgr.getFleetSnapshot();
          const newEvent = generateDistressEventFromFleet(fleet, hudRef.current.weather, tier);
          if (newEvent && mgr.triggerNpcDistress(newEvent)) {
            setActiveDistress(newEvent);
            mgr.audio.playVhfDistressAlert();
            pushVhfLog(createVhfEntry(newEvent.captainName, newEvent.vhfMessage, true));
            setShowVhfModal(true);
            saveGameNow(undefined, undefined, newEvent);
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [pushVhfLog, saveGameNow, showToast]);

  const handleStartGame = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    sceneRef.current?.audio.unlock();
    setHubTab(null);
    setScreenState('playing');
  }, []);

  const handleSaveProfile = useCallback(
    (captainName: string, language: AppLanguage) => {
      setCareer((prev) => {
        const shouldAddStarter = !prev.profileCreated && prev.activeMissions.length === 0;
        const next: PlayerCareerState = {
          ...prev,
          captainName,
          language,
          profileCreated: true,
          activeMissions: shouldAddStarter ? [createStarterCrossingMission()] : prev.activeMissions,
        };
        saveGameNow(next);
        return next;
      });
      showToast(
        language === 'ht'
          ? `Byenveni Kapitèn ${captainName} ! Pwofil ou anrejistre.`
          : `Bienvenue Capitaine ${captainName} ! Profil enregistré.`
      );
    },
    [saveGameNow, showToast]
  );

  const handleOpenHub = useCallback((tab: HubTab) => {
    setHubTab(tab);
    setHasOpenedHubOrMap(true);
  }, []);

  const handleToggleBeginnerAssist = useCallback(
    (enabled: boolean) => {
      setCareer((prev) => {
        const next = { ...prev, beginnerAssist: enabled };
        saveGameNow(next);
        return next;
      });
      showToast(enabled ? 'Aide débutant activée.' : 'Aide débutant désactivée.');
    },
    [saveGameNow, showToast]
  );

  const handleCompleteTutorial = useCallback(() => {
    setCareer((prev) => {
      if (prev.tutorialCompleted) return prev;
      const next = { ...prev, tutorialCompleted: true };
      saveGameNow(next);
      return next;
    });
  }, [saveGameNow]);

  const handleUseRepairKit = useCallback(() => {
    const mgr = sceneRef.current;
    if (!mgr) return;
    const curCareer = careerRef.current;
    if ((curCareer.repairKits ?? 0) <= 0) {
      showToast('Aucun kit de réparation en cale ! Achetez-en au port ou appelez assistance.');
      return;
    }
    const boat = getBoatById(curCareer.activeBoatId);
    const pState = mgr.getPlayerBoatState();
    const res = applyFieldRepairKit(pState, boat, activeIncidentRef.current);
    if (!res.repaired) {
      showToast(res.message);
      return;
    }
    mgr.applyExternalHullFuelUpdate(res.nextPlayer.hull);
    setActiveIncident(res.nextIncident);
    mgr.setActiveIncident(res.nextIncident);
    setCareer((prev) => {
      const next = { ...prev, repairKits: Math.max(0, (prev.repairKits ?? 1) - 1) };
      saveGameNow(next);
      return next;
    });
    mgr.audio.playChime(true);
    showToast(res.message);
  }, [saveGameNow, showToast]);

  const handleOpenPort = useCallback(
    (portId: string) => {
      const port = getLocalityById(portId);
      if (!port) return;
      const curSpeed = hudRef.current.speedKnots;
      if (curSpeed > 6.8 && activeDistressRef.current?.phase !== 'player-towing') {
        showToast(
          `Vitesse excessive (${Math.round(curSpeed)} nds) ! Ralentissez sous 6 nds (Espace / Frein) pour accoster.`
        );
        return;
      }
      sceneRef.current?.audio.playPortBell();

      // If player is returning to port with a towed vessel or evacuated passengers, complete rescue!
      const curDistress = activeDistressRef.current;
      if (curDistress && curDistress.phase === 'player-towing') {
        sceneRef.current?.setPlayerTowingNpc(null);
        sceneRef.current?.clearNpcDistress(curDistress.npcId);
        setActiveDistress(null);
        pushVhfLog(formatRescueCompletionTransmission(careerRef.current.captainName, curDistress, port.name, true));
        setCareer((prev) => {
          const withRescue = applyRescueSuccessRewards(
            { ...prev, cleanMissionsStreak: (prev.cleanMissionsStreak ?? 0) + 1 },
            curDistress
          );
          const visited = withRescue.visitedPortIds.includes(portId)
            ? withRescue.visitedPortIds
            : [...withRescue.visitedPortIds, portId];
          const next = { ...withRescue, visitedPortIds: visited };
          next.earnedMedalIds = evaluateEarnedMedals(next);
          next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
          saveGameNow(next, undefined, null);
          return next;
        });
        sceneRef.current?.audio.playChime(true);
        showToast(`Sauvetage achevé au port de ${port.name} ! +${curDistress.rewardGourdes} HTG`);
      } else {
        setCareer((prev) => {
          const visited = prev.visitedPortIds.includes(portId)
            ? prev.visitedPortIds
            : [...prev.visitedPortIds, portId];
          const next = { ...prev, visitedPortIds: visited };
          next.earnedMedalIds = evaluateEarnedMedals(next);
          next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
          saveGameNow(next);
          return next;
        });
      }

      setDockedPortId(portId);
      setScreenState('port');
    },
    [pushVhfLog, saveGameNow, showToast]
  );

  const handleCycleCamera = useCallback(
    (targetMode?: CameraMode) => {
      const order: CameraMode[] = ['third-person', 'onboard', 'free'];
      const next = targetMode || order[(order.indexOf(cameraMode) + 1) % order.length];
      setCameraMode(next);
      sceneRef.current?.setCameraMode(next);
    },
    [cameraMode]
  );

  // Global keyboard shortcuts (Title Enter/Space, Esc Pause/Close, Dock E, Camera C, Recenter R, Kit F, Mute M)
  // Note: P is reserved exclusively for Sail Trim Increase (augmenter la voilure)!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (screenState === 'title' && !showPassport && !hubTab && career.profileCreated && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStartGame();
        return;
      }

      if (e.code === 'Escape') {
        if (showRescueOpModal) {
          setShowRescueOpModal(false);
        } else if (showAssistanceModal) {
          setShowAssistanceModal(false);
        } else if (showVhfModal) {
          setShowVhfModal(false);
        } else if (showPassport) {
          setShowPassport(false);
        } else if (hubTab) {
          setHubTab(null);
        } else if (screenState === 'port') {
          setDockedPortId(null);
          setScreenState('playing');
        } else if (screenState === 'playing') {
          setScreenState('paused');
        } else if (screenState === 'paused') {
          setScreenState('playing');
        }
        return;
      }

      if (screenState === 'playing') {
        if (e.code === 'KeyE' && hudRef.current.canDockPort) {
          handleOpenPort(hudRef.current.canDockPort.id);
        } else if (e.code === 'KeyC') {
          handleCycleCamera();
        } else if (e.code === 'KeyR') {
          sceneRef.current?.recenterCamera();
          setCameraMode('third-person');
          showToast('Caméra recentrée.');
        } else if (e.code === 'KeyF') {
          handleUseRepairKit();
        } else if (e.code === 'KeyM') {
          const m = sceneRef.current?.audio.toggleMute() ?? false;
          setMuted(m);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screenState,
    showPassport,
    hubTab,
    career.profileCreated,
    showVhfModal,
    showAssistanceModal,
    showRescueOpModal,
    handleStartGame,
    handleOpenPort,
    handleCycleCamera,
    handleUseRepairKit,
    showToast,
  ]);

  // Gameplay Actions
  const handleFishAction = () => {
    const zone = hud.activeFishingZone;
    if (!zone) return;
    const fzData = FISHING_ZONES.find((f) => f.id === zone.id);
    const boat = getBoatById(career.activeBoatId);
    const currentW = getTotalCargoWeightKg(career.cargo);
    const qty = Math.min(4, Math.max(1, career.fishingGearLevel + (boat.category === 'bateau-peche' ? 2 : 0)));
    const addedWeight = qty * 25;
    if (currentW + addedWeight > boat.cargoCapacityKg) {
      showToast('Cale pleine ! Vendez votre poisson au port le plus proche.');
      return;
    }

    const prodId = Math.random() > 0.72 ? 'langouste' : 'poisson';
    const kgCaught = Math.round(qty * 25 * (fzData?.fishYieldMultiplier ?? 1));

    setCareer((prev) => {
      const nextCargo = [...prev.cargo];
      const idx = nextCargo.findIndex((c) => c.productId === prodId);
      if (idx >= 0) {
        nextCargo[idx] = { ...nextCargo[idx], quantity: nextCargo[idx].quantity + qty };
      } else {
        nextCargo.push({ productId: prodId, quantity: qty, avgPurchasePrice: 0 });
      }
      const next: PlayerCareerState = {
        ...prev,
        cargo: nextCargo,
        fishCaughtKg: prev.fishCaughtKg + kgCaught,
        reputation: prev.reputation + 8,
      };
      const fishMission = next.activeMissions.find((m) => m.category === 'peche');
      if (fishMission) {
        next.activeMissions = next.activeMissions.filter((m) => m.id !== fishMission.id);
        next.completedMissionsCount += 1;
        next.cleanMissionsStreak = (next.cleanMissionsStreak ?? 0) + 1;
        next.gourdes += fishMission.rewardGourdes;
        next.reputation += fishMission.rewardRep;
        showToast(`Pêche & Mission réussie : +${kgCaught} kg et +${fishMission.rewardGourdes} HTG !`);
      } else {
        showToast(`Pêche réussie à ${zone.name} : +${kgCaught} kg en cale !`);
      }
      next.earnedMedalIds = evaluateEarnedMedals(next);
      next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
      return next;
    });
    sceneRef.current?.audio.playChime(true);
  };

  const handleRescueAction = (mission: Mission) => {
    setCareer((prev) => {
      const next: PlayerCareerState = {
        ...prev,
        activeMissions: prev.activeMissions.filter((m) => m.id !== mission.id),
        completedMissionsCount: prev.completedMissionsCount + 1,
        rescuesCount: prev.rescuesCount + 1,
        cleanMissionsStreak: (prev.cleanMissionsStreak ?? 0) + 1,
        gourdes: prev.gourdes + mission.rewardGourdes,
        reputation: prev.reputation + mission.rewardRep,
      };
      next.earnedMedalIds = evaluateEarnedMedals(next);
      next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
      return next;
    });
    addLog(`Sauvetage réussi : ${mission.title}`, 'rescue', mission.rewardGourdes);
    sceneRef.current?.audio.playChime(true);
    showToast(`Équipage secouru ! +${mission.rewardGourdes} HTG · +${mission.rewardRep} Rép.`);
  };

  const handleHailCaptain = () => {
    const npc = hud.nearbyCaptain;
    if (!npc) return;
    const line = npc.captain.dialogues[Math.floor(Math.random() * npc.captain.dialogues.length)];
    sceneRef.current?.audio.playPortBell();
    showToast(`${npc.captain.name} : ${line}`);
  };

  // Player Assistance Request Handler (Wildin, Willy, Dieudius)
  const handleRequestAssistance = (service: AssistanceServiceType, quote: AssistanceQuote) => {
    if (service === 'conseils') {
      pushVhfLog(createVhfEntry(quote.captainName, quote.adviceText, false, 'CH 16 · Conseil'));
      showToast(quote.adviceText);
      setCareer((prev) => ({
        ...prev,
        captainTrust: {
          ...(prev.captainTrust || {}),
          [quote.captainId]: Math.min(100, (prev.captainTrust?.[quote.captainId] ?? 10) + 2),
        },
      }));
      setShowAssistanceModal(false);
      return;
    }

    if (!quote.available || career.gourdes < quote.costGourdes) return;
    const mgr = sceneRef.current;
    if (!mgr) return;

    const nearestPort = findNearestLocality(hud.playerX, hud.playerZ);
    const dispatched = mgr.dispatchNpcCaptain(
      quote.captainId,
      'player',
      { x: hud.playerX, z: hud.playerZ },
      nearestPort.id
    );
    if (!dispatched) {
      showToast('Contact radio impossible avec ce capitaine actuellement.');
      return;
    }

    pendingPlayerAssistRef.current = {
      captainId: quote.captainId,
      captainName: quote.captainName,
      service,
      quote,
    };

    const nextCareer = { ...career, gourdes: career.gourdes - quote.costGourdes };
    setCareer(nextCareer);
    saveGameNow(nextCareer);

    const logEntry = formatCaptainDispatchTransmission(quote.captainId, quote.captainName, true, undefined, quote.etaSec);
    pushVhfLog(logEntry);
    mgr.audio.playVhfSquelch();
    setShowAssistanceModal(false);
    showToast(`${quote.captainName} met le cap vers vous (ETA ~${quote.etaSec}s).`);
  };

  // VHF Distress Decisions
  const handleVhfIntervenePersonally = () => {
    if (!activeDistress) return;
    const nextDistress: DistressEvent = { ...activeDistress, phase: 'player-en-route' };
    setActiveDistress(nextDistress);
    setShowVhfModal(false);
    pushVhfLog(
      createVhfEntry(
        career.captainName,
        `« Ici ${career.captainName}, nous arrivons à votre secours vers ${activeDistress.localityName} ! »`,
        false,
        'CH 16 · Secours'
      )
    );
    sceneRef.current?.audio.playVhfSquelch();
    saveGameNow(undefined, undefined, nextDistress);
    showToast(`Cap vers ${activeDistress.localityName} — suivez le repère SOS rouge sur le radar !`);
  };

  const handleVhfDispatchCaptain = (captainId: string) => {
    if (!activeDistress || !sceneRef.current) return;
    const quotes = evaluateAssistanceQuotes(
      sceneRef.current.getFleetSnapshot(),
      { x: activeDistress.x, z: activeDistress.z },
      hud.weather,
      'sauvetage',
      career.captainTrust
    );
    const quote = quotes.find((q) => q.captainId === captainId);
    if (!quote || !quote.available || career.gourdes < quote.costGourdes) return;

    distressQuoteMapRef.current[captainId] = quote;
    const ok = sceneRef.current.dispatchNpcCaptain(
      captainId,
      activeDistress.npcId,
      { x: activeDistress.x, z: activeDistress.z },
      activeDistress.nearestPortId
    );
    if (!ok) return;

    const nextCareer = { ...career, gourdes: career.gourdes - quote.costGourdes };
    const nextDistress: DistressEvent = {
      ...activeDistress,
      phase: 'npc-dispatched',
      assignedCaptainId: captainId,
    };
    setCareer(nextCareer);
    setActiveDistress(nextDistress);
    setShowVhfModal(false);
    pushVhfLog(formatCaptainDispatchTransmission(captainId, quote.captainName, true, undefined, quote.etaSec));
    sceneRef.current.audio.playVhfSquelch();
    saveGameNow(nextCareer, undefined, nextDistress);
    showToast(`${quote.captainName} a pris la mer vers ${activeDistress.localityName} !`);
  };

  const handleVhfRefuse = () => {
    if (!activeDistress) return;
    setShowVhfModal(false);
    const fleet = sceneRef.current?.getFleetSnapshot() || [];
    const quotes = evaluateAssistanceQuotes(
      fleet,
      { x: activeDistress.x, z: activeDistress.z },
      hud.weather,
      'sauvetage',
      career.captainTrust
    );
    const autoResponder = quotes.find((q) => q.available);

    if (autoResponder && sceneRef.current) {
      distressQuoteMapRef.current[autoResponder.captainId] = autoResponder;
      sceneRef.current.dispatchNpcCaptain(
        autoResponder.captainId,
        activeDistress.npcId,
        { x: activeDistress.x, z: activeDistress.z },
        activeDistress.nearestPortId
      );
      const nextDistress: DistressEvent = {
        ...activeDistress,
        phase: 'npc-dispatched',
        assignedCaptainId: autoResponder.captainId,
      };
      setActiveDistress(nextDistress);
      pushVhfLog(
        createVhfEntry(
          autoResponder.captainName,
          `« Puisque vous poursuivez votre route, je me déroute vers ${activeDistress.vesselName}. »`,
          false,
          'CH 16 · Trafic'
        )
      );
      showToast(`Intervention refusée : ${autoResponder.captainName} prend le relais.`);
      return;
    }

    // No captain available -> clear distress with modest reputation impact
    sceneRef.current?.clearNpcDistress(activeDistress.npcId);
    setCareer((prev) => {
      const next = applyRescueFailureConsequences(prev, activeDistress, 8);
      saveGameNow(next, undefined, null);
      return next;
    });
    setActiveDistress(null);
    showToast('Intervention refusée (-8 Rép.).');
  };

  const handleSelectRescueMethod = (method: 'remorquage' | 'evacuation' | 'mecanique') => {
    if (!activeDistress || !sceneRef.current) return;
    setShowRescueOpModal(false);

    if (method === 'mecanique') {
      if ((career.repairKits ?? 0) <= 0) {
        showToast('Vous n’avez pas de kit de réparation !');
        return;
      }
      sceneRef.current.clearNpcDistress(activeDistress.npcId);
      const completed = activeDistress;
      setActiveDistress(null);
      setCareer((prev) => {
        const next = applyRescueSuccessRewards(
          {
            ...prev,
            repairKits: Math.max(0, (prev.repairKits ?? 1) - 1),
            cleanMissionsStreak: (prev.cleanMissionsStreak ?? 0) + 1,
          },
          completed
        );
        saveGameNow(next, undefined, null);
        return next;
      });
      pushVhfLog(formatRescueCompletionTransmission(career.captainName, completed, completed.localityName, true));
      sceneRef.current.audio.playChime(true);
      showToast(`Réparation en mer réussie ! +${completed.rewardGourdes} HTG`);
      return;
    }

    if (method === 'evacuation') {
      sceneRef.current.clearNpcDistress(activeDistress.npcId);
      const nextDistress: DistressEvent = {
        ...activeDistress,
        phase: 'player-towing',
        rescueMethod: 'evacuation',
        timeRemainingSec: Math.max(activeDistress.timeRemainingSec, 110),
      };
      setActiveDistress(nextDistress);
      saveGameNow(undefined, undefined, nextDistress);
      sceneRef.current.audio.playChime(true);
      showToast(`${activeDistress.peopleOnBoard} pers. évacuées à bord ! Accostez au port le plus proche !`);
      return;
    }

    // remorquage physique
    sceneRef.current.setPlayerTowingNpc(activeDistress.npcId);
    const nextDistress: DistressEvent = {
      ...activeDistress,
      phase: 'player-towing',
      rescueMethod: 'remorquage',
      timeRemainingSec: Math.max(activeDistress.timeRemainingSec, 130),
    };
    setActiveDistress(nextDistress);
    saveGameNow(undefined, undefined, nextDistress);
    sceneRef.current.audio.playChime(true);
    showToast(`Remorque amarrée ! Ramenez ${activeDistress.vesselName} vers ${activeDistress.localityName}.`);
  };

  // Port Actions
  const dockedPort = dockedPortId ? getLocalityById(dockedPortId) || null : null;

  const handleBuyCargo = (productId: string, qty: number) => {
    if (!dockedPort) return;
    const boat = getBoatById(career.activeBoatId);
    const res = buyCargoProduct(career, dockedPort, productId, qty, boat.cargoCapacityKg, marketStock);
    if (!res.ok) {
      showToast(res.error || 'Achat impossible');
      return;
    }
    setCareer(res.career);
    setMarketStock(res.marketStock);
    sceneRef.current?.audio.playChime(true);
    saveGameNow(res.career);
  };

  const handleSellCargo = (productId: string, qty: number) => {
    if (!dockedPort) return;
    const res = sellCargoProduct(career, dockedPort, productId, qty, marketStock);
    if (!res.ok) {
      showToast(res.error || 'Vente impossible');
      return;
    }
    res.career.earnedMedalIds = evaluateEarnedMedals(res.career);
    res.career.earnedDistinctionIds = evaluateEarnedDistinctions(res.career);
    setCareer(res.career);
    setMarketStock(res.marketStock);
    sceneRef.current?.audio.playChime(true);
    showToast(`Cargaison vendue (${res.profit >= 0 ? '+' : ''}${res.profit} HTG de marge)`);
    saveGameNow(res.career);
  };

  const handleAcceptMission = (mission: Mission) => {
    setCareer((prev) => {
      if (prev.activeMissions.some((m) => m.id === mission.id)) return prev;
      const next = {
        ...prev,
        activeMissions: [...prev.activeMissions, { ...mission, status: 'active' as const }],
      };
      saveGameNow(next);
      return next;
    });
    sceneRef.current?.audio.playChime(true);
    showToast(`Mission acceptée : ${mission.title}`);
  };

  const handleCompletePortMission = (mission: Mission) => {
    setCareer((prev) => {
      const next: PlayerCareerState = {
        ...prev,
        activeMissions: prev.activeMissions.filter((m) => m.id !== mission.id),
        completedMissionsCount: prev.completedMissionsCount + 1,
        cleanMissionsStreak: (prev.cleanMissionsStreak ?? 0) + 1,
        gourdes: prev.gourdes + mission.rewardGourdes,
        reputation: prev.reputation + mission.rewardRep,
      };
      next.earnedMedalIds = evaluateEarnedMedals(next);
      next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
      saveGameNow(next);
      return next;
    });
    addLog(`Mission accomplie : ${mission.title}`, 'mission', mission.rewardGourdes);
    sceneRef.current?.audio.playChime(true);
    showToast(`Mission accomplie ! +${mission.rewardGourdes} HTG`);
  };

  const handleBuyOrEquipBoat = (boatId: string) => {
    const target = getBoatById(boatId);
    const owned = career.ownedBoatIds.includes(boatId);

    if (owned) {
      const next = { ...career, activeBoatId: boatId };
      setCareer(next);
      sceneRef.current?.rebuildPlayerBoat(boatId, next.boatCustomizations[boatId]);
      sceneRef.current?.refuelAndRepair(true, true);
      saveGameNow(next);
      showToast(`Navire équipé : ${target.name}`);
      return;
    }

    if (career.gourdes < target.price) {
      showToast('Fonds en Gourdes insuffisants.');
      return;
    }

    const next: PlayerCareerState = {
      ...career,
      gourdes: career.gourdes - target.price,
      ownedBoatIds: [...career.ownedBoatIds, boatId],
      activeBoatId: boatId,
    };
    next.earnedMedalIds = evaluateEarnedMedals(next);
    next.earnedDistinctionIds = evaluateEarnedDistinctions(next);
    setCareer(next);
    sceneRef.current?.rebuildPlayerBoat(boatId, next.boatCustomizations[boatId]);
    sceneRef.current?.refuelAndRepair(true, true);
    addLog(`Achat du navire : ${target.name}`, 'career', -target.price);
    sceneRef.current?.audio.playChime(true);
    saveGameNow(next);
    showToast(`Nouveau navire acquis : ${target.name} !`);
  };

  const handleCustomizeBoat = (boatId: string, custom: BoatCustomization) => {
    const next: PlayerCareerState = {
      ...career,
      boatCustomizations: {
        ...career.boatCustomizations,
        [boatId]: custom,
      },
    };
    setCareer(next);
    if (boatId === career.activeBoatId) {
      sceneRef.current?.rebuildPlayerBoat(boatId, custom);
    }
    saveGameNow(next);
    showToast('Personnalisation du navire appliquée.');
  };

  const handleRepairHull = () => {
    const boat = getBoatById(career.activeBoatId);
    const cost = Math.max(0, Math.round((boat.maxHull - hud.hull) * 4.5));
    if (career.gourdes < cost) {
      showToast('Fonds insuffisants pour la réparation.');
      return;
    }
    const next = { ...career, gourdes: career.gourdes - cost };
    setCareer(next);
    setActiveIncident(null);
    sceneRef.current?.setActiveIncident(null);
    sceneRef.current?.refuelAndRepair(false, true);
    saveGameNow(next);
    showToast('Coque réparée à 100%.');
  };

  const handleRefuel = () => {
    const boat = getBoatById(career.activeBoatId);
    const cost = boat.maxFuel > 0 ? Math.max(0, Math.round((boat.maxFuel - hud.fuel) * 3.2)) : 0;
    if (career.gourdes < cost) {
      showToast('Fonds insuffisants pour le ravitaillement.');
      return;
    }
    const next = { ...career, gourdes: career.gourdes - cost };
    setCareer(next);
    if (activeIncident?.type === 'manque-carburant') {
      setActiveIncident(null);
      sceneRef.current?.setActiveIncident(null);
    }
    sceneRef.current?.refuelAndRepair(true, false);
    saveGameNow(next);
    showToast('Réservoir rempli.');
  };

  const handleBuyRepairKit = () => {
    const kitPrice = 280;
    if (career.gourdes < kitPrice) {
      showToast('Fonds insuffisants (280 HTG par kit).');
      return;
    }
    const next = {
      ...career,
      gourdes: career.gourdes - kitPrice,
      repairKits: (career.repairKits ?? 0) + 1,
    };
    setCareer(next);
    sceneRef.current?.audio.playChime(true);
    saveGameNow(next);
    showToast(`+1 Kit de réparation acquis (Total : ${next.repairKits}).`);
  };

  const handleExportSave = () => {
    const snap = sceneRef.current?.getPlayerSnapshot() || initialSave.playerPos;
    const payload: SaveFileV6 = {
      version: '6.6.6',
      savedAt: new Date().toISOString(),
      timeOfDayHours: sceneRef.current?.getTimeOfDay() ?? hud.timeOfDayHours,
      weatherLevel: sceneRef.current?.getWeatherLevel() ?? hud.weather.level,
      graphicsQuality: quality,
      playerPos: snap,
      career,
      activeDistress,
    };
    const blob = new Blob([exportSaveAsJson(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `totinav-666-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Sauvegarde JSON exportée.');
  };

  const handleImportSaveFile = async (file: File) => {
    const text = await file.text();
    const res = importSaveFromJson(text);
    if (!res.ok || !res.save) {
      showToast(res.error || 'Importation impossible.');
      return;
    }
    setCareer(res.save.career);
    setQuality(res.save.graphicsQuality);
    setActiveDistress(res.save.activeDistress ?? null);
    sceneRef.current?.setQuality(res.save.graphicsQuality);
    sceneRef.current?.setWeatherLevel(res.save.weatherLevel);
    sceneRef.current?.setTimeOfDay(res.save.timeOfDayHours);
    sceneRef.current?.rebuildPlayerBoat(
      res.save.career.activeBoatId,
      res.save.career.boatCustomizations[res.save.career.activeBoatId]
    );
    if (res.save.activeDistress) {
      sceneRef.current?.triggerNpcDistress(res.save.activeDistress);
    }
    persistSaveToStorage(res.save, window.localStorage);
    showToast('Sauvegarde restaurée avec succès !');
  };

  const handleResetSave = () => {
    const fresh = createDefaultSave();
    setCareer(fresh.career);
    setQuality(fresh.graphicsQuality);
    setActiveIncident(null);
    setActiveDistress(null);
    sceneRef.current?.setActiveIncident(null);
    sceneRef.current?.setPlayerTowingNpc(null);
    sceneRef.current?.rebuildPlayerBoat(fresh.career.activeBoatId);
    sceneRef.current?.teleportToPort('port-de-paix');
    sceneRef.current?.refuelAndRepair(true, true);
    persistSaveToStorage(fresh, window.localStorage);
    setShowPassport(false);
    showToast('Nouvelle carrière démarrée à Port-de-Paix.');
  };

  const activeBoat = getBoatById(career.activeBoatId);
  const customActiveName = career.boatCustomizations[activeBoat.id]?.customName || activeBoat.name;

  const vhfQuotes =
    activeDistress && sceneRef.current
      ? evaluateAssistanceQuotes(
          sceneRef.current.getFleetSnapshot(),
          { x: activeDistress.x, z: activeDistress.z },
          hud.weather,
          'sauvetage',
          career.captainTrust
        )
      : [];

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#061826]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      <OfflineIndicator />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#061826]/95 p-6 text-slate-100">
          <div className="max-w-md rounded-2xl border border-amber-400/40 bg-[#092136] p-6 space-y-3 text-center">
            <h1 className="font-display text-xl font-bold text-amber-300">
              TÒTINAV 6.6.6 — Rendu 3D indisponible
            </h1>
            <p className="text-sm text-slate-200">
              Votre navigateur mobile n’a pas pu initialiser WebGL ({webglError}).
            </p>
            <p className="text-xs text-slate-400">
              Activez l’accélération matérielle ou ouvrez le jeu dans Chrome / Safari à jour.
            </p>
          </div>
        </div>
      )}

      {screenState === 'title' && (
        <TitleScreen
          career={career}
          activeBoatName={customActiveName}
          quality={quality}
          migrationNotice={migrationNotice}
          onStart={handleStartGame}
          onOpenHub={handleOpenHub}
          onSaveProfile={handleSaveProfile}
          onChangeQuality={(q) => {
            setQuality(q);
            sceneRef.current?.setQuality(q);
            saveGameNow(undefined, q);
          }}
          onImportSaveFile={handleImportSaveFile}
        />
      )}

      {screenState === 'playing' && (
        <HudOverlay
          hud={hud}
          career={career}
          difficultyTier={difficultyTier}
          activeIncident={activeIncident}
          activeDistress={activeDistress}
          vhfLogs={vhfLogs}
          cameraMode={cameraMode}
          muted={muted}
          onToggleMute={() => {
            const m = sceneRef.current?.audio.toggleMute() ?? !muted;
            setMuted(m);
          }}
          onCycleCamera={handleCycleCamera}
          onRecenterCamera={() => {
            sceneRef.current?.recenterCamera();
            setCameraMode('third-person');
            showToast('Caméra recentrée.');
          }}
          onOpenPort={handleOpenPort}
          onOpenPassport={() => setShowPassport(true)}
          onOpenHub={handleOpenHub}
          onOpenPause={() => setScreenState('paused')}
          onUseRepairKit={handleUseRepairKit}
          onOpenAssistance={() => setShowAssistanceModal(true)}
          onOpenVhfModal={() => setShowVhfModal(true)}
          onOpenRescueOp={() => setShowRescueOpModal(true)}
          onFishAction={handleFishAction}
          onRescueAction={handleRescueAction}
          onHailCaptain={handleHailCaptain}
          onTouchControl={(t, r, s, b, sh) => sceneRef.current?.setTouchControls(t, r, s, b, sh)}
          onSetThrottle={(v) => sceneRef.current?.setThrottleDirect(v)}
          onSetSailTrim={(v) => sceneRef.current?.setSailTrimDirect(v)}
          toastMessage={toast}
        />
      )}

      {screenState === 'playing' && !career.tutorialCompleted && !isAutostart.current && !hubTab && !showVhfModal && (
        <TutorialBanner
          language={career.language || 'fr'}
          hud={hud}
          hasOpenedMapOrHub={hasOpenedHubOrMap}
          onOpenMap={() => handleOpenHub('carte')}
          onComplete={handleCompleteTutorial}
        />
      )}

      {screenState === 'playing' && showVhfModal && activeDistress && (
        <VhfRadioModal
          captainName={career.captainName}
          event={activeDistress}
          playerGourdes={career.gourdes}
          distanceNm={Number(
            (Math.hypot(hud.playerX - activeDistress.x, hud.playerZ - activeDistress.z) * 0.025).toFixed(1)
          )}
          quotes={vhfQuotes}
          onIntervenePersonally={handleVhfIntervenePersonally}
          onDispatchCaptain={handleVhfDispatchCaptain}
          onRefuse={handleVhfRefuse}
          onMinimize={() => setShowVhfModal(false)}
        />
      )}

      {screenState === 'playing' && showAssistanceModal && sceneRef.current && (
        <AssistanceModal
          fleet={sceneRef.current.getFleetSnapshot()}
          playerPos={{ x: hud.playerX, z: hud.playerZ }}
          weather={hud.weather}
          playerGourdes={career.gourdes}
          captainTrust={career.captainTrust || {}}
          onClose={() => setShowAssistanceModal(false)}
          onRequestService={handleRequestAssistance}
        />
      )}

      {screenState === 'playing' && showRescueOpModal && activeDistress && (
        <RescueOperationModal
          event={activeDistress}
          repairKits={career.repairKits ?? 0}
          onSelectMethod={handleSelectRescueMethod}
          onClose={() => setShowRescueOpModal(false)}
        />
      )}

      {screenState === 'port' && dockedPort && (
        <PortModal
          port={dockedPort}
          career={career}
          marketStock={marketStock}
          hull={hud.hull}
          fuel={hud.fuel}
          onClose={() => {
            setDockedPortId(null);
            setScreenState('playing');
          }}
          onBuyCargo={handleBuyCargo}
          onSellCargo={handleSellCargo}
          onAcceptMission={handleAcceptMission}
          onCompletePortMission={handleCompletePortMission}
          onBuyOrEquipBoat={handleBuyOrEquipBoat}
          onCustomizeBoat={handleCustomizeBoat}
          onRepairHull={handleRepairHull}
          onRefuel={handleRefuel}
          onBuyRepairKit={handleBuyRepairKit}
          onToggleInsurance={() => {
            if (career.gourdes < 900) {
              showToast('Fonds insuffisants pour l’assurance.');
              return;
            }
            const next = { ...career, gourdes: career.gourdes - 900, hasInsurance: true };
            setCareer(next);
            saveGameNow(next);
            showToast('Assurance maritime activée !');
          }}
          onUpgradeFishingGear={() => {
            const cost = career.fishingGearLevel * 1200;
            if (career.gourdes < cost) {
              showToast('Fonds insuffisants pour améliorer le matériel.');
              return;
            }
            const next = {
              ...career,
              gourdes: career.gourdes - cost,
              fishingGearLevel: Math.min(3, career.fishingGearLevel + 1),
            };
            setCareer(next);
            saveGameNow(next);
            showToast(`Matériel de pêche amélioré au niveau ${next.fishingGearLevel} !`);
          }}
          onSailToPortRoute={(targetId) => {
            const dest = getLocalityById(targetId);
            setSelectedTargetPortId(targetId);
            setDockedPortId(null);
            setScreenState('playing');
            if (dest) {
              showToast(`Cap défini vers ${dest.name} (${dest.island}) — suivez les bouées vertes !`);
            }
          }}
        />
      )}

      {screenState === 'paused' && (
        <PauseModal
          language={career.language || 'fr'}
          quality={quality}
          weatherLevel={hud.weather.level}
          timeOfDayHours={hud.timeOfDayHours}
          beginnerAssist={Boolean(career.beginnerAssist)}
          onResume={() => setScreenState('playing')}
          onOpenHub={() => {
            setScreenState('playing');
            handleOpenHub('carte');
          }}
          onOpenPassport={() => setShowPassport(true)}
          onChangeQuality={(q) => {
            setQuality(q);
            sceneRef.current?.setQuality(q);
            saveGameNow(undefined, q);
          }}
          onChangeWeather={(w: WeatherLevel) => sceneRef.current?.setWeatherLevel(w)}
          onChangeTimeOfDay={(h) => sceneRef.current?.setTimeOfDay(h)}
          onToggleBeginnerAssist={handleToggleBeginnerAssist}
          onReturnTitle={() => {
            saveGameNow();
            setScreenState('title');
          }}
        />
      )}

      {screenState === 'gameover' && shipwreckReport && (
        <ShipwreckReportModal
          captainName={career.captainName}
          report={shipwreckReport}
          totalDistanceNm={career.totalDistanceNm}
          reputation={career.reputation}
          onRestartAtPort={() => {
            setShipwreckReport(null);
            sceneRef.current?.teleportToPort('port-de-paix');
            sceneRef.current?.refuelAndRepair(true, true);
            saveGameNow();
            setScreenState('playing');
          }}
        />
      )}

      {hubTab && (
        <CaptainHubModal
          initialTab={hubTab}
          career={career}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          hull={hud.hull}
          fuel={hud.fuel}
          weather={hud.weather}
          nearestPort={hud.nearestPort}
          selectedTargetPortId={selectedTargetPortId}
          npcPositions={hud.npcPositions}
          isPlaying={screenState === 'playing'}
          onClose={() => setHubTab(null)}
          onStartSailing={handleStartGame}
          onDelayDeparture={() => {
            const nextW = sceneRef.current?.advanceTimeAndWeather(2);
            showToast(
              nextW
                ? `Départ reporté (+2h) · Nouvelle météo : ${nextW.level}.`
                : 'Départ reporté de 2 heures.'
            );
          }}
          onSelectTargetPort={(portId) => {
            setSelectedTargetPortId(portId);
            const p = getLocalityById(portId);
            if (p) showToast(`Itinéraire sûr tracé vers ${p.name}.`);
          }}
          onAcceptMission={handleAcceptMission}
          onToggleBeginnerAssist={handleToggleBeginnerAssist}
          onEquipOwnedBoat={handleBuyOrEquipBoat}
          onOpenPassport={() => {
            setHubTab(null);
            setShowPassport(true);
          }}
        />
      )}

      {showPassport && (
        <PassportModal
          career={career}
          onClose={() => setShowPassport(false)}
          onExportSave={handleExportSave}
          onImportSaveFile={handleImportSaveFile}
          onResetSave={handleResetSave}
          onUpdateCaptainName={(name) => {
            const next = { ...career, captainName: name };
            setCareer(next);
            saveGameNow(next);
          }}
        />
      )}
    </main>
  );
}
