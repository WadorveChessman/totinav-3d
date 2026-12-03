import React, { useState } from 'react';
import {
  Anchor,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Fish,
  LayoutGrid,
  LifeBuoy,
  Map as MapIcon,
  MessageSquare,
  Navigation,
  Package,
  Pause,
  Radio,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import { getBoatById } from '../data/boatsData';
import { getCareerLevelForXp } from '../difficulty/careerProgression';
import { getCargoFillRatios } from '../economy/cargoManager';
import { HudTelemetrySnapshot } from '../engine/SceneManager';
import { getUiDict } from '../i18n/translations';
import {
  ActiveIncident,
  CameraMode,
  DifficultyTier,
  DistressEvent,
  LoadingProcessState,
  Mission,
  PlayerCareerState,
  VhfRadioLog,
} from '../types/game';
import { MobileControls } from './MobileControls';
import { RadarMinimap } from './RadarMinimap';
import { HubTab } from './TitleScreen';

interface HudOverlayProps {
  hud: HudTelemetrySnapshot;
  career: PlayerCareerState;
  difficultyTier: DifficultyTier;
  activeIncident: ActiveIncident | null;
  activeDistress: DistressEvent | null;
  loadingState?: LoadingProcessState | null;
  vhfLogs: VhfRadioLog[];
  cameraMode: CameraMode;
  muted: boolean;
  onToggleMute: () => void;
  onCycleCamera: (mode?: CameraMode) => void;
  onRecenterCamera: () => void;
  onOpenPort: (portId: string) => void;
  onOpenPassport: () => void;
  onOpenHub: (tab: HubTab) => void;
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
  activeIncident,
  activeDistress,
  loadingState,
  vhfLogs,
  cameraMode,
  muted,
  onToggleMute,
  onCycleCamera,
  onRecenterCamera,
  onOpenPort,
  onOpenPassport,
  onOpenHub,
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
  const [cleanView, setCleanView] = useState(false);
  const [dismissLandscapeHint, setDismissLandscapeHint] = useState(false);
  const [touchPadOverride, setTouchPadOverride] = useState<boolean | null>(null);
  const [viewportInfo, setViewportInfo] = useState(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 720;
    const isCoarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    return {
      narrow: isCoarse || w < 820 || h < 500,
      compactHeight: h < 500,
      portraitPhone: w < 640 && h > w * 1.15,
    };
  });

  React.useEffect(() => {
    const checkViewport = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isCoarse = window.matchMedia('(pointer: coarse)').matches;
      setViewportInfo({
        narrow: isCoarse || w < 820 || h < 500,
        compactHeight: h < 500,
        portraitPhone: w < 640 && h > w * 1.15,
      });
    };
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  const showTouchPad = touchPadOverride ?? viewportInfo.narrow;
  const boat = getBoatById(career.activeBoatId);
  const t = getUiDict(career.language);
  const levelDef = getCareerLevelForXp(career.xp ?? 0);
  const cargoFill = getCargoFillRatios(career.cargo, boat);
  const hullPct = Math.round((hud.hull / Math.max(1, hud.maxHull)) * 100);
  const fuelPct = hud.maxFuel > 0 ? Math.round((hud.fuel / hud.maxFuel) * 100) : 100;

  const nearbyRescueMission = career.activeMissions.find((m) => {
    if (m.category !== 'secours' || !m.targetCoords) return false;
    return Math.hypot(hud.playerX - m.targetCoords.x, hud.playerZ - m.targetCoords.z) < 40;
  });

  const distToVhfVessel = activeDistress
    ? Math.hypot(hud.playerX - activeDistress.x, hud.playerZ - activeDistress.z)
    : Infinity;
  const nearVhfDistress =
    activeDistress &&
    (activeDistress.phase === 'player-en-route' ||
      activeDistress.phase === 'player-on-scene' ||
      activeDistress.phase === 'incoming') &&
    distToVhfVessel <= 36;

  const dangerColor =
    hud.guidance.dangerLevel === 'danger'
      ? 'text-rose-300 border-rose-500/60 bg-rose-950/80'
      : hud.guidance.dangerLevel === 'vigilance'
        ? 'text-amber-300 border-amber-400/55 bg-amber-950/75'
        : 'text-emerald-300 border-emerald-400/40 bg-emerald-950/70';

  const dangerLabel =
    hud.guidance.dangerLevel === 'danger'
      ? t.dangerHigh
      : hud.guidance.dangerLevel === 'vigilance'
        ? t.dangerWatch
        : t.dangerSafe;

  const latestVhf = vhfLogs[0] || null;
  const dockBlocked = Boolean(
    hud.docking && hud.docking.vesselSizeAllowed === false && activeDistress?.phase !== 'player-towing'
  );

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* 3D World Projected Labels (hidden in Vue épurée) */}
      {!cleanView &&
        hud.projectedLabels.map((lbl) => (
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

      {/* Unified Top HUD Container */}
      <div className="fixed top-2 inset-x-2 sm:top-3.5 sm:inset-x-4 z-20 flex flex-col gap-1.5 pointer-events-none">
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left Essential Navigation Telemetry */}
          <div className="flex flex-col gap-1.5 pointer-events-auto shrink-0 max-w-[54vw] sm:max-w-[260px] lg:max-w-[300px]">
            <div className="rounded-xl border border-sky-400/25 bg-[#061826]/90 px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-lg">
              <div className="flex items-center justify-between gap-1.5 text-[10px] text-amber-300/95 mb-1">
                <span className="font-semibold truncate">
                  {/^(cap\.?|capitaine|kapitèn)(\s|$)/i.test(career.captainName.trim())
                    ? career.captainName
                    : `Cap. ${career.captainName}`}{' '}
                  · Niv.{levelDef.level}
                </span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase shrink-0 ${dangerColor}`}>
                  {dangerLabel}
                </span>
              </div>

              <div className="flex items-baseline gap-x-3 sm:gap-x-4 whitespace-nowrap">
                <div>
                  <div className="text-[9px] uppercase tracking-wider text-slate-400">{t.speedLabel}</div>
                  <div className="font-mono-tabular text-base sm:text-xl font-bold text-white leading-tight">
                    {Math.round(hud.speedKnots)} <span className="text-[10px] font-normal text-sky-300">nds</span>
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-wider text-slate-400">{t.headingLabel}</div>
                  <div className="font-mono-tabular text-sm sm:text-lg font-semibold text-sky-200 leading-tight flex items-center gap-1">
                    <Compass className="w-3 h-3 text-amber-300 shrink-0" />
                    {String(hud.headingDeg).padStart(3, '0')}°
                  </div>
                </div>
                <div className="hidden lg:block">
                  <div className="text-[9px] uppercase tracking-wider text-slate-400">Trésor</div>
                  <div className="font-mono-tabular text-xs font-semibold text-amber-300">
                    {career.gourdes.toLocaleString('fr-FR')}
                  </div>
                </div>
              </div>

              {/* Hull & Fuel/Sail Bars */}
              <div className="mt-1 grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <div className="flex justify-between text-slate-300 mb-0.5">
                    <span>{t.hullLabel}</span>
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
                    <span>{hud.maxFuel > 0 ? t.fuelLabel : 'Voilure'}</span>
                    <span className="font-mono-tabular">
                      {hud.maxFuel > 0 ? `${fuelPct}%` : `${Math.round(hud.sailTrim * 100)}%`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        hud.maxFuel > 0 ? (fuelPct < 22 ? 'bg-rose-400' : 'bg-amber-400') : 'bg-sky-400'
                      }`}
                      style={{ width: `${hud.maxFuel > 0 ? fuelPct : Math.round(hud.sailTrim * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {!cleanView && (
                <div className="mt-1 pt-1 border-t border-slate-700/60 flex items-center justify-between gap-1.5 text-[10px] text-slate-300">
                  <span className="inline-flex items-center gap-1 truncate">
                    <span className="font-semibold text-sky-200">{hud.weather.level}</span>
                    <span aria-hidden="true">·</span>
                    <Wind className="w-3 h-3 text-sky-300 shrink-0" />
                    {Math.round(hud.weather.windSpeedKnots)} nds
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 font-mono-tabular text-sky-200 shrink-0">
                    <Package className="w-3 h-3 text-amber-300" />
                    {Math.round(cargoFill.weightKg)}kg·{cargoFill.volumeM3.toFixed(1)}m³
                  </span>
                </div>
              )}
            </div>

            {/* Active VHF Distress Strip */}
            {activeDistress && activeDistress.phase !== 'resolved' && activeDistress.phase !== 'failed' && (
              <button
                type="button"
                onClick={nearVhfDistress ? onOpenRescueOp : onOpenVhfModal}
                className="text-left rounded-lg border border-rose-400/60 bg-[#250b14]/92 hover:bg-[#33101d] px-2.5 py-1.5 text-[11px] text-rose-100 shadow-md cursor-pointer"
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
              </button>
            )}

            {/* Latest VHF Log */}
            {!cleanView && !viewportInfo.compactHeight && latestVhf && (
              <button
                type="button"
                onClick={onOpenAssistance}
                className="hidden md:block text-left rounded-lg border border-sky-400/25 bg-[#051828]/88 hover:bg-[#092740] px-2.5 py-1 text-[10px] text-sky-100 truncate cursor-pointer"
                title={latestVhf.message}
              >
                <span className="text-amber-300 font-semibold">VHF {latestVhf.sender} :</span>{' '}
                {latestVhf.message}
              </button>
            )}
          </div>

          {/* Top-Center Guided Compass + Warnings + Docking + Loading Progress + Toast */}
          <div className="hidden md:flex flex-col items-center gap-1.5 pointer-events-none max-w-[42vw] lg:max-w-md">
            <button
              type="button"
              onClick={() => onOpenHub('carte')}
              data-testid="hud-guidance-bar"
              className="pointer-events-auto rounded-xl border border-teal-400/40 bg-[#051b2a]/92 hover:bg-[#08293f] px-3 py-1.5 shadow-lg flex items-center gap-2.5 text-left cursor-pointer max-w-full"
            >
              <div
                className="w-6 h-6 lg:w-7 lg:h-7 rounded-full border border-emerald-400/60 bg-emerald-950/70 flex items-center justify-center shrink-0 transition-transform"
                style={{ transform: `rotate(${hud.guidance.relativeAngleDeg}deg)` }}
              >
                <Navigation className="w-3.5 h-3.5 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-bold text-emerald-300 truncate">{hud.guidance.destinationName}</span>
                  <span className="font-mono-tabular text-sky-200 font-semibold shrink-0">
                    {hud.guidance.remainingDistanceNm} MN
                  </span>
                </div>
                <div className="hidden lg:block text-[11px] text-slate-200 truncate max-w-[260px]">
                  {hud.guidance.nextAction}
                </div>
              </div>
            </button>

            {hud.autoDocking?.active && (
              <div
                data-testid="hud-autodocking-banner"
                className="w-full max-w-xs rounded-xl border border-emerald-400/70 bg-[#05251e]/95 px-3 py-2 text-[11px] text-emerald-100 shadow-lg"
              >
                <div className="flex items-center justify-between gap-2 font-semibold mb-1">
                  <span className="truncate">Accostage automatique à {hud.autoDocking.portName}...</span>
                  <span className="font-mono-tabular text-emerald-300 shrink-0">
                    {Math.round(hud.autoDocking.progress * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all"
                    style={{ width: `${Math.round(hud.autoDocking.progress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {loadingState?.active && (
              <div className="w-full max-w-xs rounded-xl border border-amber-400/60 bg-[#091e2e]/95 px-3 py-2 text-[11px] text-amber-100 shadow-lg">
                <div className="flex items-center justify-between gap-2 font-semibold mb-1">
                  <span className="truncate">{loadingState.message}</span>
                  <span className="font-mono-tabular text-amber-300 shrink-0">
                    {Math.round(loadingState.progress * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{ width: `${Math.round(loadingState.progress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {hud.guidance.warningText && (
              <div className="rounded-lg border border-amber-400/55 bg-[#231706]/95 px-2.5 py-1 text-[11px] font-semibold text-amber-200 flex items-center gap-1.5 shadow-md text-center">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{hud.guidance.warningText}</span>
              </div>
            )}

            {hud.docking?.inHarborZone && (
              <div
                className={`rounded-xl border px-3 py-1 text-[11px] font-semibold shadow-lg text-center ${
                  dockBlocked
                    ? 'border-rose-400/75 bg-rose-950/95 text-rose-100'
                    : hud.docking.tooFast
                      ? 'border-amber-400/70 bg-[#271804]/95 text-amber-200'
                      : 'border-emerald-400/60 bg-[#05241c]/95 text-emerald-200'
                }`}
              >
                {dockBlocked ? hud.docking.dockingBlockedReason || hud.docking.instruction : hud.docking.instruction}
              </div>
            )}

            {hud.isGrounded && (
              <div className="rounded-lg border border-rose-400/60 bg-rose-950/90 px-3 py-1 text-[11px] font-semibold text-rose-100">
                Attention : Haut-fond / Récif ! Virez de bord !
              </div>
            )}

            {toastMessage && (
              <div className="rounded-xl border border-teal-400/45 bg-[#06222c]/95 px-3 py-1.5 text-xs font-medium text-teal-100 shadow-xl text-center">
                {toastMessage}
              </div>
            )}

            {activeIncident && (
              <div
                data-testid="active-incident-banner"
                className="pointer-events-auto w-full max-w-sm rounded-xl border border-rose-400/65 bg-[#230b12]/95 px-3 py-2 text-xs text-rose-100 shadow-2xl"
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
                <div className="mt-1.5 flex flex-wrap gap-2">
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
                    Assistance VHF
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Top-Right Utility Bar & Minimap */}
          <div className="flex flex-col items-end gap-1.5 pointer-events-auto shrink-0">
            <div className="flex flex-wrap justify-end gap-1 max-w-[40vw] sm:max-w-none">
              <button
                type="button"
                onClick={() => onOpenHub('carriere')}
                aria-label="Menu capitaine (5 piliers)"
                title="Menu Capitaine & Missions"
                className="h-8 sm:h-9 px-2 rounded-lg border border-sky-400/40 bg-[#061c2e]/92 hover:bg-[#0b2f4d] text-sky-100 flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-sky-300" />
                <span className="hidden md:inline">Menu</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenHub('carte')}
                aria-label="Carte maritime"
                title="Carte maritime & 32 localités"
                className="h-8 sm:h-9 px-2 rounded-lg border border-teal-400/40 bg-[#062228]/92 hover:bg-[#0a363f] text-teal-100 flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
              >
                <MapIcon className="w-3.5 h-3.5 text-teal-300" />
                <span className="hidden md:inline">Carte</span>
              </button>
              <button
                type="button"
                onClick={onOpenAssistance}
                aria-label="Assistance VHF"
                title="Demander assistance maritime"
                className="h-8 sm:h-9 px-2 rounded-lg border border-amber-400/45 bg-[#1a1506]/90 hover:bg-[#2a220b] text-amber-200 flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-amber-300" />
              </button>
              <button
                type="button"
                onClick={onUseRepairKit}
                aria-label="Utiliser kit de réparation"
                title="Kit de réparation [F]"
                className="h-8 sm:h-9 px-2 rounded-lg border border-emerald-400/40 bg-[#06221c]/90 hover:bg-[#0b332b] text-emerald-200 flex items-center gap-1 text-[11px] font-mono-tabular font-semibold cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>{career.repairKits}</span>
              </button>
              <button
                type="button"
                onClick={() => setCleanView((v) => !v)}
                aria-label={t.cleanViewToggle}
                title={t.cleanViewToggle}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                  cleanView
                    ? 'border-amber-400/60 bg-amber-900/75 text-amber-200'
                    : 'border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42]'
                }`}
              >
                {cleanView ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setTouchPadOverride(!showTouchPad)}
                aria-label="Afficher les commandes tactiles"
                title="Commandes tactiles"
                className={`hidden lg:flex w-9 h-9 rounded-lg border items-center justify-center cursor-pointer ${
                  showTouchPad
                    ? 'border-teal-400/60 bg-teal-900/80 text-teal-200'
                    : 'border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42]'
                }`}
              >
                <Smartphone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowRadar((s) => !s)}
                aria-label="Afficher ou masquer le radar"
                title="Radar"
                className="hidden lg:flex w-9 h-9 rounded-lg border border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42] items-center justify-center cursor-pointer"
              >
                <Compass className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenPassport}
                aria-label="Passeport maritime"
                title="Passeport"
                className="hidden lg:flex w-9 h-9 rounded-lg border border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42] items-center justify-center cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Activer le son' : 'Couper le son'}
                className="hidden lg:flex w-9 h-9 rounded-lg border border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42] items-center justify-center cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onOpenPause}
                aria-label="Mettre en pause"
                title="Pause [Echap]"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-sky-400/25 bg-[#061826]/88 text-slate-200 hover:bg-[#0b2a42] flex items-center justify-center cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>

            {!cleanView && showRadar && !viewportInfo.compactHeight && (
              <div className="hidden sm:block">
                <RadarMinimap
                  playerX={hud.playerX}
                  playerZ={hud.playerZ}
                  headingDeg={hud.headingDeg}
                  npcPositions={hud.npcPositions}
                  activeMissions={career.activeMissions}
                  activeDistress={activeDistress}
                  routeWaypoints={hud.guidance.route.waypoints}
                />
              </div>
            )}
          </div>
        </div>

        {/* Mobile/Portrait Row 2: Clean Vertical Stack */}
        <div className="flex md:hidden flex-col items-center gap-1.5 pointer-events-none">
          <button
            type="button"
            onClick={() => onOpenHub('carte')}
            className="pointer-events-auto rounded-xl border border-teal-400/40 bg-[#051b2a]/92 px-3 py-1 flex items-center gap-2 text-left shadow-md cursor-pointer max-w-[92vw]"
          >
            <div
              className="w-5 h-5 rounded-full border border-emerald-400/60 bg-emerald-950/70 flex items-center justify-center shrink-0"
              style={{ transform: `rotate(${hud.guidance.relativeAngleDeg}deg)` }}
            >
              <Navigation className="w-3 h-3 text-emerald-300" />
            </div>
            <span className="text-[11px] font-bold text-emerald-300 truncate max-w-[140px]">
              {hud.guidance.destinationName}
            </span>
            <span className="font-mono-tabular text-[11px] text-sky-200 font-semibold">
              {hud.guidance.remainingDistanceNm} MN
            </span>
          </button>

          {hud.autoDocking?.active && (
            <div
              data-testid="hud-autodocking-banner-mobile"
              className="w-[90vw] max-w-xs rounded-xl border border-emerald-400/70 bg-[#05251e]/95 px-3 py-1.5 text-[11px] text-emerald-100 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2 font-semibold mb-1">
                <span className="truncate">Accostage automatique à {hud.autoDocking.portName}...</span>
                <span className="font-mono-tabular text-emerald-300">{Math.round(hud.autoDocking.progress * 100)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-400" style={{ width: `${Math.round(hud.autoDocking.progress * 100)}%` }} />
              </div>
            </div>
          )}

          {loadingState?.active && (
            <div className="w-[90vw] max-w-xs rounded-xl border border-amber-400/60 bg-[#091e2e]/95 px-3 py-1.5 text-[11px] text-amber-100 shadow-lg">
              <div className="flex items-center justify-between gap-2 font-semibold mb-1">
                <span className="truncate">{loadingState.message}</span>
                <span className="font-mono-tabular text-amber-300">{Math.round(loadingState.progress * 100)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${Math.round(loadingState.progress * 100)}%` }} />
              </div>
            </div>
          )}

          {hud.docking?.inHarborZone && (
            <div
              className={`rounded-xl border px-3 py-1 text-[11px] font-semibold shadow-lg text-center max-w-[92vw] ${
                dockBlocked
                  ? 'border-rose-400/75 bg-rose-950/95 text-rose-100'
                  : hud.docking.tooFast
                    ? 'border-amber-400/70 bg-[#271804]/95 text-amber-200'
                    : 'border-emerald-400/60 bg-[#05241c]/95 text-emerald-200'
              }`}
            >
              {dockBlocked ? hud.docking.dockingBlockedReason || hud.docking.instruction : hud.docking.instruction}
            </div>
          )}

          {hud.guidance.warningText && !hud.docking?.inHarborZone && (
            <div className="rounded-lg border border-amber-400/55 bg-[#231706]/95 px-2.5 py-1 text-[11px] font-semibold text-amber-200 flex items-center gap-1.5 shadow-md max-w-[92vw]">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">{hud.guidance.warningText}</span>
            </div>
          )}

          {viewportInfo.portraitPhone && !dismissLandscapeHint && !cleanView && (
            <div className="pointer-events-auto rounded-lg border border-sky-400/40 bg-[#061d2e]/95 px-3 py-1 text-[10px] text-sky-100 flex items-center gap-2 shadow-md max-w-[92vw]">
              <span className="truncate">{t.landscapeHint}</span>
              <button
                type="button"
                onClick={() => setDismissLandscapeHint(true)}
                className="text-amber-300 font-bold shrink-0 cursor-pointer"
              >
                OK
              </button>
            </div>
          )}

          {hud.isGrounded && (
            <div className="rounded-lg border border-rose-400/60 bg-rose-950/90 px-3 py-1 text-[11px] font-semibold text-rose-100">
              Attention : Haut-fond / Récif ! Virez de bord !
            </div>
          )}

          {toastMessage && (
            <div className="rounded-xl border border-teal-400/45 bg-[#06222c]/95 px-3 py-1.5 text-xs font-medium text-teal-100 shadow-xl max-w-[92vw] text-center">
              {toastMessage}
            </div>
          )}

          {activeIncident && (
            <div
              data-testid="active-incident-banner"
              className="pointer-events-auto w-[92vw] max-w-md rounded-xl border border-rose-400/65 bg-[#230b12]/95 px-3 py-2 text-xs text-rose-100 shadow-2xl"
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
              <div className="mt-1.5 flex flex-wrap gap-2">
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
                  Assistance VHF
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Contextual Action Prompts */}
      {(hud.canDockPort || nearVhfDistress || hud.activeFishingZone || nearbyRescueMission || hud.nearbyCaptain) && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 pointer-events-auto z-20 max-w-[92vw] ${
            viewportInfo.portraitPhone && showTouchPad
              ? 'bottom-[205px]'
              : viewportInfo.compactHeight
                ? 'bottom-14'
                : dockCollapsed
                  ? 'bottom-11'
                  : 'bottom-20'
          }`}
        >
          {hud.canDockPort && (
            <button
              type="button"
              onClick={() => onOpenPort(hud.canDockPort!.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-xs sm:text-sm shadow-xl transition-colors whitespace-nowrap cursor-pointer ${
                dockBlocked
                  ? 'bg-rose-700 hover:bg-rose-600 text-rose-100'
                  : hud.docking?.tooFast && hud.speedKnots > 6.8
                    ? 'bg-amber-700 hover:bg-amber-600 text-amber-100'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              <Anchor className="w-4 h-4" />
              {dockBlocked
                ? `Accès bloqué (${hud.canDockPort.name} · Cat. ${hud.canDockPort.portCategory})`
                : activeDistress?.phase === 'player-towing'
                  ? `Mettre en sûreté à ${hud.canDockPort.name}`
                  : hud.docking?.tooFast && hud.speedKnots > 6.8
                    ? `Ralentir (${Math.round(hud.speedKnots)} nds) pour accoster`
                    : `Accoster à ${hud.canDockPort.name}`}
            </button>
          )}

          {nearVhfDistress && activeDistress && (
            <button
              type="button"
              onClick={onOpenRescueOp}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs sm:text-sm shadow-xl whitespace-nowrap cursor-pointer"
            >
              <LifeBuoy className="w-4 h-4" />
              Porter secours ({activeDistress.vesselName})
            </button>
          )}

          {hud.activeFishingZone && (
            <button
              type="button"
              onClick={onFishAction}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs sm:text-sm shadow-xl whitespace-nowrap cursor-pointer"
            >
              <Fish className="w-4 h-4" />
              Pêcher ({hud.activeFishingZone.rareSpecies})
            </button>
          )}

          {nearbyRescueMission && (
            <button
              type="button"
              onClick={() => onRescueAction(nearbyRescueMission)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs sm:text-sm shadow-xl whitespace-nowrap cursor-pointer"
            >
              <LifeBuoy className="w-4 h-4" />
              Secourir l’équipage !
            </button>
          )}

          {hud.nearbyCaptain && (
            <button
              type="button"
              onClick={onHailCaptain}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-sky-300/40 bg-[#062136]/95 hover:bg-[#0a3150] text-sky-100 text-xs font-medium shadow-lg whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
              Saluer {hud.nearbyCaptain.captain.name}
            </button>
          )}
        </div>
      )}

      {/* Mobile Touch Virtual Joystick & Pedals */}
      {showTouchPad && (
        <MobileControls
          propulsion={boat.propulsion}
          onControlChange={onTouchControl}
          onCycleCamera={() => onCycleCamera()}
          onOpenPause={onOpenPause}
          onOpenMap={() => onOpenHub('carte')}
        />
      )}

      {/* Collapsible Unified Bottom Control Dock (hidden on narrow mobile when MobileControls already provides Cam/Carte/Pause) */}
      <div
        className={`${showTouchPad ? 'hidden md:flex' : 'flex'} fixed bottom-1.5 sm:bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex-col items-center pointer-events-auto max-w-[96vw]`}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="mb-1 inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-sky-400/25 bg-[#061826]/90 px-3 py-0.5 text-[10px] text-slate-300 hover:text-white cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          <span>{dockCollapsed ? 'Afficher Commandes' : 'Masquer'}</span>
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-xl border border-sky-400/25 bg-[#061826]/92 px-2.5 sm:px-3 py-1 sm:py-1.5 shadow-xl">
            {(boat.propulsion === 'motor' || boat.propulsion === 'hybrid') && !viewportInfo.compactHeight && (
              <label className={`${showTouchPad ? 'hidden md:flex' : 'flex'} items-center gap-2 text-xs text-slate-200`}>
                <span className="text-[11px] text-slate-400">Moteur</span>
                <input
                  type="range"
                  min={-0.38}
                  max={1}
                  step={0.05}
                  value={hud.throttle}
                  onChange={(e) => onSetThrottle(parseFloat(e.target.value))}
                  className="w-20 sm:w-24 accent-amber-400 cursor-pointer"
                />
              </label>
            )}

            {(boat.propulsion === 'sail' || boat.propulsion === 'hybrid') && !viewportInfo.compactHeight && (
              <label className={`${showTouchPad ? 'hidden md:flex' : 'flex'} items-center gap-2 text-xs text-slate-200`}>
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

            {/* 3 Camera Modes */}
            <div className="flex items-center gap-1 rounded-lg bg-[#092338] p-0.5 border border-slate-700/60">
              <Camera className="w-3.5 h-3.5 text-sky-300 mx-1" />
              {(
                [
                  { id: 'third-person', label: t.camChase },
                  { id: 'onboard', label: t.camOnboard },
                  { id: 'free', label: t.camAerial },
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
          </div>
        )}
      </div>
    </div>
  );
};
