import { useCallback, useEffect, useRef, useState } from 'react';
import { getBoatById } from './data/boatsData';
import { TRADE_PRODUCTS } from './data/economyData';
import { EXPLORATION_ZONES, FISHING_ZONES, LOCALITIES, getLocalityById } from './data/worldData';
import {
  PortMarketStock,
  applyNpcTradeImpact,
  buyCargoProduct,
  createInitialMarketStock,
  getTotalCargoWeightKg,
  sellCargoProduct,
} from './economy/marketSystem';
import { HudTelemetrySnapshot, SceneManager } from './engine/SceneManager';
import { evaluateEarnedMedals } from './missions/missionManager';
import {
  createDefaultSave,
  exportSaveAsJson,
  importSaveFromJson,
  loadSaveFromStorage,
  persistSaveToStorage,
} from './storage/saveManager';
import {
  BoatCustomization,
  CameraMode,
  GameScreenState,
  GraphicsQuality,
  Mission,
  NpcBoatState,
  PlayerCareerState,
  SaveFileV6,
  WeatherLevel,
} from './types/game';
import { createInitialWeather } from './weather/weatherSystem';
import { HudOverlay } from './ui/HudOverlay';
import { OfflineIndicator } from './ui/OfflineIndicator';
import { PassportModal } from './ui/PassportModal';
import { PauseModal } from './ui/PauseModal';
import { PortModal } from './ui/PortModal';
import { TitleScreen } from './ui/TitleScreen';

function createInitialHud(save: SaveFileV6): HudTelemetrySnapshot {
  const boat = getBoatById(save.career.activeBoatId);
  return {
    speedKnots: 0,
    headingDeg: Math.round((save.playerPos.heading * 180) / Math.PI),
    fuel: save.playerPos.fuel,
    maxFuel: boat.maxFuel,
    hull: save.playerPos.hull,
    maxHull: boat.maxHull,
    throttle: 0,
    sailTrim: boat.propulsion === 'sail' || boat.propulsion === 'hybrid' ? 0.75 : 0,
    isGrounded: false,
    weather: createInitialWeather(save.weatherLevel),
    timeOfDayHours: save.timeOfDayHours,
    dayPhaseLabel: 'Matin',
    isNight: false,
    nearestPort: LOCALITIES.find((l) => l.id === 'port-de-paix') || LOCALITIES[0],
    nearestPortDistNm: 1.0,
    canDockPort: null,
    activeFishingZone: null,
    activeExplorationZone: null,
    nearbyCaptain: null,
    playerX: save.playerPos.x,
    playerZ: save.playerPos.z,
    npcPositions: [],
    projectedLabels: [],
  };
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
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [migrationNotice] = useState<string | null>(initialLoad.current.migrationMessage || null);

  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SceneManager | null>(null);
  const toastTimerRef = useRef<number>(0);

  // Latest mutable refs for 60Hz scene callbacks without re-mounting WebGL
  const careerRef = useRef(career);
  careerRef.current = career;
  const screenStateRef = useRef(screenState);
  screenStateRef.current = screenState;
  const qualityRef = useRef(quality);
  qualityRef.current = quality;
  const hudRef = useRef(hud);
  hudRef.current = hud;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const addLog = useCallback((summary: string, type: PlayerCareerState['logbook'][0]['type'], gourdesDelta?: number) => {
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
      return next;
    });
  }, []);

  const saveGameNow = useCallback((overrideCareer?: PlayerCareerState, overrideQuality?: GraphicsQuality) => {
    const mgr = sceneRef.current;
    const c = overrideCareer || careerRef.current;
    const q = overrideQuality || qualityRef.current;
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
    };
    persistSaveToStorage(payload, window.localStorage);
  }, []);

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

  // Mount Three.js SceneManager ONCE
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const mgr = new SceneManager(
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
          setCareer((prev) => ({
            ...prev,
            totalDistanceNm: prev.totalDistanceNm + deltaNm,
          }));
        },
        onNpcDockedPort: (_npc: NpcBoatState, portId: string) => {
          // NPCs gently participate in port supply/demand economy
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
            // Complete active exploration mission if matching
            const expMission = next.activeMissions.find(
              (m) => m.category === 'exploration' && m.targetZoneName === zone.name
            );
            if (expMission) {
              next.activeMissions = next.activeMissions.filter((m) => m.id !== expMission.id);
              next.completedMissionsCount += 1;
              next.gourdes += expMission.rewardGourdes;
              next.reputation += expMission.rewardRep;
            }
            next.earnedMedalIds = evaluateEarnedMedals(next);
            sceneRef.current?.audio.playChime(true);
            showToast(`Découverte : ${zone.name} (+${zone.rewardGourdes} HTG) !`);
            return next;
          });
        },
        onHullDestroyed: () => {
          setScreenState('gameover');
        },
      }
    );

    sceneRef.current = mgr;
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
  }, [saveGameNow, showToast]);

  const handleStartGame = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    sceneRef.current?.audio.unlock();
    setScreenState('playing');
  }, []);

  const handleOpenPort = useCallback(
    (portId: string) => {
      const port = getLocalityById(portId);
      if (!port) return;
      sceneRef.current?.audio.playPortBell();
      setDockedPortId(portId);
      setScreenState('port');
      setCareer((prev) => {
        const visited = prev.visitedPortIds.includes(portId)
          ? prev.visitedPortIds
          : [...prev.visitedPortIds, portId];
        const next = { ...prev, visitedPortIds: visited };
        next.earnedMedalIds = evaluateEarnedMedals(next);
        saveGameNow(next);
        return next;
      });
    },
    [saveGameNow]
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

  // Global keyboard shortcuts (Title Enter/Space, Pause Esc/P, Dock E, Camera C, Mute M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (screenState === 'title' && !showPassport && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStartGame();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (showPassport) {
          setShowPassport(false);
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
        } else if (e.code === 'KeyM') {
          const m = sceneRef.current?.audio.toggleMute() ?? false;
          setMuted(m);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screenState, showPassport, handleStartGame, handleOpenPort, handleCycleCamera]);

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
      // Complete active fishing mission if any
      const fishMission = next.activeMissions.find((m) => m.category === 'peche');
      if (fishMission) {
        next.activeMissions = next.activeMissions.filter((m) => m.id !== fishMission.id);
        next.completedMissionsCount += 1;
        next.gourdes += fishMission.rewardGourdes;
        next.reputation += fishMission.rewardRep;
        showToast(`Pêche & Mission réussie : +${kgCaught} kg et +${fishMission.rewardGourdes} HTG !`);
      } else {
        showToast(`Pêche réussie à ${zone.name} : +${kgCaught} kg en cale !`);
      }
      next.earnedMedalIds = evaluateEarnedMedals(next);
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
        gourdes: prev.gourdes + mission.rewardGourdes,
        reputation: prev.reputation + mission.rewardRep,
      };
      next.earnedMedalIds = evaluateEarnedMedals(next);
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
        gourdes: prev.gourdes + mission.rewardGourdes,
        reputation: prev.reputation + mission.rewardRep,
      };
      next.earnedMedalIds = evaluateEarnedMedals(next);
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
    sceneRef.current?.refuelAndRepair(true, false);
    saveGameNow(next);
    showToast('Réservoir rempli.');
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
    sceneRef.current?.setQuality(res.save.graphicsQuality);
    sceneRef.current?.setWeatherLevel(res.save.weatherLevel);
    sceneRef.current?.setTimeOfDay(res.save.timeOfDayHours);
    sceneRef.current?.rebuildPlayerBoat(
      res.save.career.activeBoatId,
      res.save.career.boatCustomizations[res.save.career.activeBoatId]
    );
    persistSaveToStorage(res.save, window.localStorage);
    showToast('Sauvegarde restaurée avec succès !');
  };

  const handleResetSave = () => {
    const fresh = createDefaultSave();
    setCareer(fresh.career);
    setQuality(fresh.graphicsQuality);
    sceneRef.current?.rebuildPlayerBoat(fresh.career.activeBoatId);
    sceneRef.current?.teleportToPort('port-de-paix');
    sceneRef.current?.refuelAndRepair(true, true);
    persistSaveToStorage(fresh, window.localStorage);
    setShowPassport(false);
    showToast('Nouvelle carrière démarrée à Port-de-Paix.');
  };

  const activeBoat = getBoatById(career.activeBoatId);
  const customActiveName = career.boatCustomizations[activeBoat.id]?.customName || activeBoat.name;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#061826]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      <OfflineIndicator />

      {screenState === 'title' && (
        <TitleScreen
          captainName={career.captainName}
          gourdes={career.gourdes}
          activeBoatName={customActiveName}
          quality={quality}
          migrationNotice={migrationNotice}
          onStart={handleStartGame}
          onOpenPassport={() => setShowPassport(true)}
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
          cameraMode={cameraMode}
          muted={muted}
          onToggleMute={() => {
            const m = sceneRef.current?.audio.toggleMute() ?? !muted;
            setMuted(m);
          }}
          onCycleCamera={handleCycleCamera}
          onOpenPort={handleOpenPort}
          onOpenPassport={() => setShowPassport(true)}
          onOpenPause={() => setScreenState('paused')}
          onFishAction={handleFishAction}
          onRescueAction={handleRescueAction}
          onHailCaptain={handleHailCaptain}
          onTouchControl={(t, r, s) => sceneRef.current?.setTouchControls(t, r, s)}
          onSetThrottle={(v) => sceneRef.current?.setThrottleDirect(v)}
          onSetSailTrim={(v) => sceneRef.current?.setSailTrimDirect(v)}
          toastMessage={toast}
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
            setDockedPortId(null);
            setScreenState('playing');
            if (dest) {
              showToast(`Cap défini vers ${dest.name} (${dest.island}) — bon vent !`);
            }
          }}
        />
      )}

      {screenState === 'paused' && (
        <PauseModal
          quality={quality}
          weatherLevel={hud.weather.level}
          timeOfDayHours={hud.timeOfDayHours}
          onResume={() => setScreenState('playing')}
          onOpenPassport={() => setShowPassport(true)}
          onChangeQuality={(q) => {
            setQuality(q);
            sceneRef.current?.setQuality(q);
            saveGameNow(undefined, q);
          }}
          onChangeWeather={(w: WeatherLevel) => sceneRef.current?.setWeatherLevel(w)}
          onChangeTimeOfDay={(h) => sceneRef.current?.setTimeOfDay(h)}
          onReturnTitle={() => {
            saveGameNow();
            setScreenState('title');
          }}
        />
      )}

      {screenState === 'gameover' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#0b1824] p-6 text-slate-100 shadow-2xl space-y-4">
            <h2 className="font-display text-2xl font-bold text-rose-300">Avarie de Coque</h2>
            <p className="text-sm text-slate-300">
              Votre embarcation a subi trop de chocs sur les récifs. Les garde-côtes du Canal de la Tortue vous remorquent jusqu’à Port-de-Paix.
            </p>
            <div className="rounded-xl border border-slate-700 bg-[#06131e] p-3 text-xs font-mono-tabular space-y-1">
              <div>Distance totale : {career.totalDistanceNm.toFixed(1)} MN</div>
              <div>
                Frais de remorquage :{' '}
                {career.hasInsurance ? '0 HTG (Assuré)' : `${Math.min(career.gourdes, 450)} HTG`}
              </div>
            </div>
            <button
              type="button"
              data-start="true"
              onClick={() => {
                const fee = career.hasInsurance ? 0 : Math.min(career.gourdes, 450);
                const next = { ...career, gourdes: career.gourdes - fee };
                setCareer(next);
                sceneRef.current?.teleportToPort('port-de-paix');
                sceneRef.current?.refuelAndRepair(true, true);
                saveGameNow(next);
                setScreenState('playing');
              }}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              Reprendre la mer à Port-de-Paix
            </button>
          </div>
        </div>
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
