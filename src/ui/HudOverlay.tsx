import React, { useState } from 'react';
import {
  Anchor,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Fish,
  LifeBuoy,
  Map as MapIcon,
  MessageSquare,
  Pause,
  Radio,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import { getBoatById } from '../data/boatsData';
import { getDifficultyProfile } from '../difficulty/difficultySystem';
import { HudTelemetrySnapshot } from '../engine/SceneManager';
import {
  ActiveIncident,
  CameraMode,
  DifficultyTier,
  DistressEvent,
  Mission,
  PlayerCareerState,
  VhfRadioLog,
} from '../types/game';
import { MobileControls } from './MobileControls';
import { RadarMinimap } from './RadarMinimap';

interface HudOverlayProps {
  hud: HudTelemetrySnapshot;
  career: PlayerCareerState;
  difficultyTier: DifficultyTier;
  activeIncident: ActiveIncident | null;
  activeDistress: DistressEvent | null;
  vhfLogs: VhfRadioLog[];
  cameraMode: CameraMode;
  muted: boolean;
  onToggleMute: () => void;
  onCycleCamera: (mode?: CameraMode) => void;
  onRecenterCamera: () => void;
  onOpenPort: (portId: string) => void;
  onOpenPassport: () => void;
  onOpenPause: () => void;
  onUseRepairKit: () => void;
  onOpenAssistance: () => void;
  onOpenVhfModal: () => void;
  onOpenRescueOp: () => void;
  onFishAction: () => void;
  onRescueAction: (mission: Mission) => void;
  onHailCaptain: () => void;
  onTouchControl: (
    throttle: number,
    rudder: number,
    sailTrimDelta: number,
    brake?: boolean,
    sailSheetDelta?: number
  ) => void;
  onSetThrottle: (v: number) => void;
  onSetSailTrim: (v: number) => void;
  toastMessage: string | null;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  career,
  difficultyTier,
  activeIncident,
  activeDistress,
  vhfLogs,
  cameraMode,
  muted,
  onToggleMute,
  onCycleCamera,
  onRecenterCamera,
  onOpenPort,
  onOpenPassport,
  onOpenPause,
  onUseRepairKit,
  onOpenAssistance,
  onOpenVhfModal,
  onOpenRescueOp,
  onFishAction,
  onRescueAction,
  onHailCaptain,
  onTouchControl,
  onSetThrottle,
  onSetSailTrim,
  toastMessage,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showRadar, setShowRadar] = useState(true);
  const [touchPadOverride, setTouchPadOverride] = useState<boolean | null>(null);
  const [isNarrowViewport, setIsNarrowViewport] = useState(
    typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820)
  );

  React.useEffect(() => {
    const checkViewport = () => {
      setIsNarrowViewport(window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820);
    };
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  const showTouchPad = touchPadOverride ?? isNarrowViewport;
  const boat = getBoatById(career.activeBoatId);
  const diffProfile = getDifficultyProfile(difficultyTier);
  const hullPct = Math.round((hud.hull / Math.max(1, hud.maxHull)) * 100);
  const fuelPct = hud.maxFuel > 0 ? Math.round((hud.fuel / hud.maxFuel) * 100) : 100;

  const formatClock = (h: number) => {
    const hrs = Math.floor(h);
    const mins = Math.floor((h - hrs) * 60);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  };

  // Check if player is near an active port rescue mission target
  const nearbyRescueMission = career.activeMissions.find((m) => {
    if (m.category !== 'secours' || !m.targetCoords) return false;
    return Math.hypot(hud.playerX - m.targetCoords.x, hud.playerZ - m.targetCoords.z) < 40;
  });

  // Check if player is near an active VHF Distress Event vessel in the 3D world
  const distToVhfVessel = activeDistress
    ? Math.hypot(hud.playerX - activeDistress.x, hud.playerZ - activeDistress.z)
    : Infinity;
  const nearVhfDistress =
    activeDistress &&
    (activeDistress.phase === 'player-en-route' ||
      activeDistress.phase === 'player-on-scene' ||
      activeDistress.phase === 'incoming') &&
    distToVhfVessel <= 36;

  const weatherBadgeColor =
    hud.weather.level === 'FAVORABLE'
      ? 'text-emerald-300'
      : hud.weather.level === 'VARIABLE'
        ? 'text-sky-300'
        : hud.weather.level === 'DÉFAVORABLE'
          ? 'text-amber-300'
          : 'text-rose-400';

  const latestVhf = vhfLogs[0] || null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* 3D World Projected Floating Labels for Nearby Captains, SuperStars & Ports */}
      {hud.projectedLabels.map((lbl) => (
        <div
          key={lbl.id}
          style={{ transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0) translate(-50%, -100%)` }}
          className="absolute top-0 left-0 pointer-events-none whitespace-nowrap"
        >
          <div
            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border shadow-sm ${
              lbl.role === 'superstar'
                ? 'bg-[#1a1304]/90 border-amber-400/70 text-amber-200'
                : lbl.role === 'experienced'
                  ? 'bg-[#041d29]/90 border-teal-400/60 text-teal-200'
                  : lbl.role === 'port'
                    ? 'bg-[#051828]/85 border-sky-400/40 text-sky-100'
                    : 'bg-[#051828]/80 border-slate-500/40 text-slate-200'
            }`}
          >
            <span>{lbl.name}</span>
            <span className="mx-1 opacity-60">·</span>
            <span className="font-mono-tabular text-[10px] opacity-85">{lbl.distanceNm} MN</span>
          </div>
        </div>
      ))}

      {/* Unified Top HUD Header Row */}
      <div className="absolute top-2.5 inset-x-2.5 sm:top-4 sm:inset-x-4 flex items-start justify-between gap-2 pointer-events-none">
        {/* Top-Left Navigation Telemetry & Active Alerts */}
        <div className="flex flex-col gap-1.5 pointer-events-auto min-w-0 max-w-[66vw] sm:max-w-sm">
          <div className="rounded-xl border border-sky-400/25 bg-[#061826]/90 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-lg">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 sm:gap-x-4">
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">Vitesse</div>
                <div className="font-mono-tabular text-lg sm:text-2xl font-bold text-white leading-tight">
                  {Math.round(hud.speedKnots)} <span className="text-[11px] sm:text-xs font-normal text-sky-300">nds</span>
                </div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">Cap</div>
                <div className="font-mono-tabular text-base sm:text-xl font-semibold text-sky-200 leading-tight flex items-center gap-1">
                  <Compass className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" />
                  {String(hud.headingDeg).padStart(3, '0')}°
                </div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">Trésorerie</div>
                <div className="font-mono-tabular text-sm sm:text-base font-semibold text-amber-300 leading-tight whitespace-nowrap">
                  {career.gourdes.toLocaleString('fr-FR')} HTG
                </div>
              </div>
            </div>

            {/* Hull & Fuel/Sail Bars */}
            <div className="mt-1.5 sm:mt-2 grid grid-cols-2 gap-2 sm:gap-2.5 text-[10px] sm:text-[11px]">
              <div>
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>Coque</span>
                  <span className="font-mono-tabular">{hullPct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${hullPct < 30 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                    style={{ width: `${hullPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>{hud.maxFuel > 0 ? 'Carburant' : 'Voilure'}</span>
                  <span className="font-mono-tabular">
                    {hud.maxFuel > 0 ? `${fuelPct}%` : `${Math.round(hud.sailTrim * 100)}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${hud.maxFuel > 0 ? 'bg-amber-400' : 'bg-sky-400'}`}
                    style={{ width: `${hud.maxFuel > 0 ? fuelPct : Math.round(hud.sailTrim * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-1.5 pt-1.5 border-t border-slate-700/60 flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-300">
              <span className={`font-semibold ${weatherBadgeColor}`}>{hud.weather.level}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Wind className="w-3 h-3 text-sky-300" />
                {Math.round(hud.weather.windSpeedKnots)} nds
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{formatClock(hud.timeOfDayHours)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-teal-300 font-medium">{diffProfile.label}</span>
            </div>
          </div>

          {/* Active Mission Compact Reminder */}
          {career.activeMissions.length > 0 && (
            <div className="rounded-lg border border-amber-400/30 bg-[#171206]/90 px-2.5 py-1.5 text-[11px] sm:text-xs text-amber-100">
              <span className="font-semibold text-amber-300">Mission :</span>{' '}
              {career.activeMissions[0].title}
            </div>
          )}

          {/* Active VHF Distress Status Strip */}
          {activeDistress && activeDistress.phase !== 'resolved' && activeDistress.phase !== 'failed' && (
            <button
              type="button"
              onClick={nearVhfDistress ? onOpenRescueOp : onOpenVhfModal}
              className="text-left rounded-lg border border-rose-400/60 bg-[#250b14]/92 hover:bg-[#33101d] px-2.5 py-1.5 text-[11px] text-rose-100 shadow-md transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-rose-300 flex items-center gap-1">
                  <Radio className="w-3.5 h-3.5" />
                  SOS · {activeDistress.localityName}
                </span>
                <span className="font-mono-tabular font-semibold text-amber-300">
                  {Math.round(activeDistress.timeRemainingSec)}s
                </span>
              </div>
              <div className="text-[10px] text-slate-200 mt-0.5 truncate">
                {activeDistress.phase === 'player-towing'
                  ? `Remorquage en cours → rejoignez un port (${activeDistress.localityName})`
                  : activeDistress.phase === 'npc-dispatched'
                    ? `Secours engagé · ${activeDistress.vesselName}`
                    : `${activeDistress.vesselName} (${(distToVhfVessel * 0.025).toFixed(1)} MN)`}
              </div>
            </button>
          )}

          {/* Latest VHF Radio Log Line */}
          {latestVhf && (
            <button
              type="button"
              onClick={onOpenAssistance}
              className="hidden sm:block text-left rounded-lg border border-sky-400/25 bg-[#051828]/88 hover:bg-[#092740] px-2.5 py-1 text-[10px] text-sky-100 truncate cursor-pointer"
              title={latestVhf.message}
            >
              <span className="text-amber-300 font-semibold">VHF {latestVhf.sender} :</span>{' '}
              {latestVhf.message}
            </button>
          )}
        </div>

        {/* Top-Right Compact Utility Toolbar & Minimap */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto shrink-0">
          <div className="flex flex-wrap justify-end gap-1 sm:gap-1.5 max-w-[34vw] sm:max-w-none">
            <button
              type="button"
              onClick={onOpenAssistance}
              aria-label="Demander assistance maritime"
              title="Demander assistance maritime (Wildin, Willy, Dieudius)"
              className="h-8 sm:h-10 px-2 sm:px-2.5 rounded-lg border border-amber-400/50 bg-[#1a1506]/90 hover:bg-[#2a220b] text-amber-200 flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden md:inline">Assistance</span>
            </button>
            <button
              type="button"
              onClick={onUseRepairKit}
              aria-label="Utiliser un kit de réparation"
              title="Kit de réparation [F]"
              className="h-8 sm:h-10 px-2 rounded-lg border border-emerald-400/40 bg-[#06221c]/90 hover:bg-[#0b332b] text-emerald-200 flex items-center gap-1 text-[11px] font-mono-tabular font-semibold transition-colors cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>{career.repairKits}</span>
            </button>
            <button
              type="button"
              onClick={() => setTouchPadOverride(!showTouchPad)}
              aria-label="Afficher les commandes tactiles"
              title="Commandes tactiles"
              className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                showTouchPad
                  ? 'border-teal-400/60 bg-teal-900/80 text-teal-200'
                  : 'border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowRadar((s) => !s)}
              aria-label="Afficher ou masquer le radar"
              title="Carte Radar"
              className="hidden sm:flex w-10 h-10 rounded-lg border border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42] items-center justify-center transition-colors cursor-pointer"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenPassport}
              aria-label="Ouvrir le passeport maritime"
              title="Passeport Maritime"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg border border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42] flex items-center justify-center transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Activer le son' : 'Couper le son'}
              title={muted ? 'Activer le son [M]' : 'Couper le son [M]'}
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg border border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42] flex items-center justify-center transition-colors cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-300" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenPause}
              aria-label="Mettre en pause"
              title="Pause [Echap]"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg border border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          {showRadar && (
            <div className="hidden sm:block">
              <RadarMinimap
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                headingDeg={hud.headingDeg}
                npcPositions={hud.npcPositions}
                activeMissions={career.activeMissions}
                activeDistress={activeDistress}
              />
            </div>
          )}
        </div>
      </div>

      {/* Active Incident Alert Banner (Non-blocking, offers immediate Kit [F] & VHF Assistance) */}
      {activeIncident && (
        <div
          data-testid="active-incident-banner"
          className="fixed top-28 sm:top-24 left-1/2 -translate-x-1/2 z-30 w-[92vw] max-w-md rounded-xl border border-rose-400/65 bg-[#230b12]/95 px-3.5 py-2.5 text-xs text-rose-100 shadow-2xl pointer-events-auto"
        >
          <div className="flex items-center justify-between gap-2">
            <strong className="text-rose-300">{activeIncident.title}</strong>
            {activeIncident.floodLevel > 0 && (
              <span className="font-mono-tabular text-amber-300">
                Eau : {Math.round(activeIncident.floodLevel)}%
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-200 mt-0.5">{activeIncident.description}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {career.repairKits > 0 && activeIncident.type !== 'manque-carburant' && (
              <button
                type="button"
                onClick={onUseRepairKit}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
              >
                Réparer [F] ({career.repairKits})
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAssistance}
              className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-[11px] cursor-pointer"
            >
              Demander assistance maritime
            </button>
          </div>
        </div>
      )}

      {/* Contextual Action Prompts (Dock at Port, Fish, VHF Rescue, Port Mission Rescue, Hail Captain) */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 pointer-events-auto z-20 max-w-[92vw] ${
          dockCollapsed ? 'bottom-12' : showTouchPad ? 'bottom-52 sm:bottom-24' : 'bottom-24'
        }`}
      >
        {hud.canDockPort && (
          <button
            type="button"
            onClick={() => onOpenPort(hud.canDockPort!.id)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm shadow-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <Anchor className="w-4 h-4" />
            {activeDistress?.phase === 'player-towing'
              ? `Mettre en sûreté à ${hud.canDockPort.name} [E]`
              : `Accoster à ${hud.canDockPort.name} [E]`}
          </button>
        )}

        {nearVhfDistress && activeDistress && (
          <button
            type="button"
            onClick={onOpenRescueOp}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm shadow-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <LifeBuoy className="w-4 h-4" />
            Porter secours ({activeDistress.vesselName})
          </button>
        )}

        {hud.activeFishingZone && (
          <button
            type="button"
            onClick={onFishAction}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm shadow-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <Fish className="w-4 h-4" />
            Pêcher ({hud.activeFishingZone.rareSpecies})
          </button>
        )}

        {nearbyRescueMission && (
          <button
            type="button"
            onClick={() => onRescueAction(nearbyRescueMission)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm shadow-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <LifeBuoy className="w-4 h-4" />
            Secourir l’équipage !
          </button>
        )}

        {hud.nearbyCaptain && (
          <button
            type="button"
            onClick={onHailCaptain}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-sky-300/40 bg-[#062136]/95 hover:bg-[#0a3150] text-sky-100 text-xs font-medium shadow-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
            Saluer {hud.nearbyCaptain.captain.name}
          </button>
        )}
      </div>

      {/* Transient Event Toast */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 rounded-xl border border-teal-400/45 bg-[#06222c]/95 px-4 py-2 text-xs sm:text-sm font-medium text-teal-100 shadow-xl pointer-events-none max-w-[90vw] text-center">
          {toastMessage}
        </div>
      )}

      {/* Grounded Warning */}
      {hud.isGrounded && (
        <div className="fixed top-36 sm:top-32 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-rose-400/60 bg-rose-950/90 px-3.5 py-1.5 text-xs font-semibold text-rose-100 pointer-events-none">
          Attention : Haut-fond / Récif ! Virez de bord !
        </div>
      )}

      {/* Mobile Touch Virtual Joystick & Pedals */}
      {showTouchPad && (
        <MobileControls
          propulsion={boat.propulsion}
          onControlChange={onTouchControl}
          onCycleCamera={() => onCycleCamera()}
          onOpenPause={onOpenPause}
        />
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="fixed bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-auto max-w-[96vw]">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="mb-1 inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-sky-400/25 bg-[#061826]/90 px-3 py-0.5 text-[11px] text-slate-300 hover:text-white cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{dockCollapsed ? 'Afficher Commandes' : 'Masquer'}</span>
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-xl border border-sky-400/25 bg-[#061826]/92 px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-xl">
            {(boat.propulsion === 'motor' || boat.propulsion === 'hybrid') && (
              <label className={`${showTouchPad ? 'hidden sm:flex' : 'flex'} items-center gap-2 text-xs text-slate-200`}>
                <span className="text-[11px] text-slate-400">Moteur</span>
                <input
                  type="range"
                  min={-0.4}
                  max={1}
                  step={0.05}
                  value={hud.throttle}
                  onChange={(e) => onSetThrottle(parseFloat(e.target.value))}
                  className="w-20 sm:w-24 accent-amber-400 cursor-pointer"
                />
              </label>
            )}

            {(boat.propulsion === 'sail' || boat.propulsion === 'hybrid') && (
              <label className={`${showTouchPad ? 'hidden sm:flex' : 'flex'} items-center gap-2 text-xs text-slate-200`}>
                <span className="text-[11px] text-slate-400">Voilure [O/P]</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={hud.sailTrim}
                  onChange={(e) => onSetSailTrim(parseFloat(e.target.value))}
                  className="w-20 sm:w-24 accent-sky-400 cursor-pointer"
                />
              </label>
            )}

            {/* 3 Camera Modes + Recenter [R] */}
            <div className="flex items-center gap-1 rounded-lg bg-[#092338] p-0.5 border border-slate-700/60">
              <Camera className="w-3.5 h-3.5 text-sky-300 mx-1 sm:mx-1.5" />
              {(
                [
                  { id: 'third-person', label: '3e Pers.' },
                  { id: 'onboard', label: 'À Bord' },
                  { id: 'free', label: 'Libre' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onCycleCamera(cam.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    cameraMode === cam.id
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                onClick={onRecenterCamera}
                title="Recentrer la caméra [R]"
                aria-label="Recentrer la caméra"
                className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-slate-700/60 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {hud.nearestPort && (
              <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-300 pl-1 border-l border-slate-700">
                <span>Port :</span>
                <strong className="text-sky-200">{hud.nearestPort.name}</strong>
                <span className="font-mono-tabular text-slate-400">({hud.nearestPortDistNm} MN)</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
