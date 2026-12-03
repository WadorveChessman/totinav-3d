import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Map as MapIcon,
  Navigation,
  Play,
  ShieldCheck,
  Ship,
  TrendingUp,
  Trophy,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { CAPTAINS_ROSTER } from '../captains/captainsData';
import { BOATS_CATALOG, getBoatById } from '../data/boatsData';
import { CAPTAIN_DISTINCTIONS, CAREER_MEDALS } from '../data/economyData';
import {
  EXPLORATION_ZONES,
  FISHING_ZONES,
  GRANDE_TERRE_LOCALITIES,
  LOCALITIES,
  REEF_HAZARDS,
  TORTUGA_LOCALITIES,
  getLocalityById,
} from '../data/worldData';
import {
  getCareerLevelForXp,
  getCareerXpProgressPct,
  getNextCareerLevelDef,
} from '../difficulty/careerProgression';
import { getTotalCargoVolumeM3, getTotalCargoWeightKg } from '../economy/cargoManager';
import { getFinancialSummary } from '../economy/maritimeEconomy';
import { getUiDict } from '../i18n/translations';
import { createStarterCrossingMission, generatePortMissions } from '../missions/missionManager';
import { computeSafeMaritimeRoute, evaluatePreDepartureCheck } from '../navigation/maritimeRouting';
import { canVesselDockAtPort, getPortCategoryLabel } from '../ports/dockingManager';
import { Locality, Mission, PlayerCareerState, WeatherState } from '../types/game';
import { HubTab } from './TitleScreen';

interface CaptainHubModalProps {
  initialTab: HubTab;
  career: PlayerCareerState;
  playerX: number;
  playerZ: number;
  hull: number;
  fuel: number;
  weather: WeatherState;
  nearestPort: Locality | null;
  selectedTargetPortId: string | null;
  npcPositions: Array<{ id: string; x: number; z: number; name: string; role: string }>;
  isPlaying: boolean;
  onClose: () => void;
  onStartSailing: () => void;
  onDelayDeparture: () => void;
  onSelectTargetPort: (portId: string) => void;
  onAcceptMission: (mission: Mission) => void;
  onToggleBeginnerAssist: (enabled: boolean) => void;
  onEquipOwnedBoat: (boatId: string) => void;
  onOpenPassport: () => void;
}

const MAJOR_LABELED_PORT_IDS = new Set([
  'tete-de-l-ile',
  'la-vallee',
  'basse-terre',
  'cayonne',
  'pointe-ouest',
  'mole-saint-nicolas',
  'jean-rabel',
  'port-de-paix',
  'saint-louis-du-nord',
  'anse-a-foleur',
  'borgne',
  'cap-haitien',
]);

export const CaptainHubModal: React.FC<CaptainHubModalProps> = ({
  initialTab,
  career,
  playerX,
  playerZ,
  hull,
  fuel,
  weather,
  nearestPort,
  selectedTargetPortId,
  npcPositions,
  isPlaying,
  onClose,
  onStartSailing,
  onDelayDeparture,
  onSelectTargetPort,
  onAcceptMission,
  onToggleBeginnerAssist,
  onEquipOwnedBoat,
  onOpenPassport,
}) => {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [hoveredPortId, setHoveredPortId] = useState<string | null>(null);
  const t = getUiDict(career.language);
  const activeBoat = getBoatById(career.activeBoatId);
  const cargoWeightKg = getTotalCargoWeightKg(career.cargo);
  const cargoVolumeM3 = getTotalCargoVolumeM3(career.cargo);
  const xp = career.xp ?? 0;
  const levelDef = getCareerLevelForXp(xp);
  const nextLevelDef = getNextCareerLevelDef(levelDef.level);
  const xpPct = getCareerXpProgressPct(xp);
  const fin = getFinancialSummary(career);

  const getMissionMeta = (m: Mission) => {
    const originPort = getLocalityById(m.originPortId);
    const destPort = m.targetPortId ? getLocalityById(m.targetPortId) : undefined;
    const tx = destPort?.x ?? m.targetCoords?.x ?? originPort?.x ?? 0;
    const tz = destPort?.z ?? m.targetCoords?.z ?? originPort?.z ?? 0;
    const ox = originPort?.x ?? 0;
    const oz = originPort?.z ?? 0;
    const distNm = Number(Math.max(0.8, Math.hypot(tx - ox, tz - oz) * 0.025).toFixed(1));
    return {
      originName: originPort?.name || nearestPort?.name || 'Mer',
      targetName: destPort?.name || m.targetZoneName || 'Zone maritime',
      distNm,
      estMin: m.estimatedDurationMin || Math.max(2, Math.round(distNm * 1.4)),
    };
  };

  const targetPort =
    (selectedTargetPortId ? getLocalityById(selectedTargetPortId) : null) ||
    (career.activeMissions[0]?.targetPortId ? getLocalityById(career.activeMissions[0].targetPortId) : null) ||
    getLocalityById(nearestPort?.id === 'basse-terre' ? 'port-de-paix' : 'basse-terre') ||
    LOCALITIES[0];

  const targetDockCompat = canVesselDockAtPort(activeBoat.sizeClass, targetPort);

  const routePreview = useMemo(
    () =>
      computeSafeMaritimeRoute(
        { x: playerX, z: playerZ, label: nearestPort?.name || 'Position' },
        { x: targetPort.x, z: targetPort.z, label: targetPort.name, portId: targetPort.id }
      ),
    [playerX, playerZ, nearestPort?.name, targetPort.x, targetPort.z, targetPort.name, targetPort.id]
  );

  const preCheck = useMemo(
    () =>
      evaluatePreDepartureCheck({
        boat: activeBoat,
        hull,
        fuel,
        cargoWeightKg,
        cargoVolumeM3,
        repairKits: career.repairKits,
        hasInsurance: career.hasInsurance,
        weather,
        plannedDistanceNm: routePreview.totalDistanceNm,
      }),
    [
      activeBoat,
      hull,
      fuel,
      cargoWeightKg,
      cargoVolumeM3,
      career.repairKits,
      career.hasInsurance,
      weather,
      routePreview.totalDistanceNm,
    ]
  );

  const availableMissions = useMemo(
    () => generatePortMissions(nearestPort?.id || 'basse-terre', career),
    [nearestPort?.id, career]
  );

  const starterMission = useMemo(
    () => createStarterCrossingMission(nearestPort?.id || 'basse-terre'),
    [nearestPort?.id]
  );

  // Leaderboard combining player + named experienced/SuperStar captains
  const leaderboard = useMemo(() => {
    const npcEntries = CAPTAINS_ROSTER.slice(0, 7).map((c) => ({
      id: c.id,
      name: c.name,
      title: c.title,
      score: Math.round(c.stats.crossings * 4 + c.experienceYears * 45 + c.stats.rescues * 15),
      isPlayer: false,
    }));
    const playerScore = Math.round(
      career.reputation +
        (career.xp ?? 0) * 0.4 +
        career.completedMissionsCount * 35 +
        career.rescuesCount * 60 +
        career.totalDistanceNm * 3
    );
    return [
      ...npcEntries,
      {
        id: 'player',
        name: `${career.captainName} (Vous)`,
        title: `Niv.${levelDef.level} · ${levelDef.title}`,
        score: playerScore,
        isPlayer: true,
      },
    ].sort((a, b) => b.score - a.score);
  }, [
    career.captainName,
    career.reputation,
    career.xp,
    career.completedMissionsCount,
    career.rescuesCount,
    career.totalDistanceNm,
    levelDef.level,
    levelDef.title,
  ]);

  // Expanded Map projection covering Môle-Saint-Nicolas (-600) to Cap-Haïtien (+625)
  const mapW = 720;
  const mapH = 360;
  const toSvgX = (wx: number) => ((wx + 660) / 1350) * mapW;
  const toSvgY = (wz: number) => ((wz + 220) / 440) * mapH;
  const routePolyline = routePreview.waypoints.map((w) => `${toSvgX(w.x).toFixed(1)},${toSvgY(w.z).toFixed(1)}`).join(' ');

  const grandeTerreShorePath = `M 0 ${mapH} L 0 ${toSvgY(128).toFixed(1)} L ${toSvgX(-600).toFixed(1)} ${toSvgY(118).toFixed(1)} L ${toSvgX(-475).toFixed(1)} ${toSvgY(104).toFixed(1)} L ${toSvgX(-375).toFixed(1)} ${toSvgY(92).toFixed(1)} L ${toSvgX(-180).toFixed(1)} ${toSvgY(74).toFixed(1)} L ${toSvgX(-35).toFixed(1)} ${toSvgY(58).toFixed(1)} L ${toSvgX(115).toFixed(1)} ${toSvgY(72).toFixed(1)} L ${toSvgX(225).toFixed(1)} ${toSvgY(86).toFixed(1)} L ${toSvgX(415).toFixed(1)} ${toSvgY(118).toFixed(1)} L ${toSvgX(625).toFixed(1)} ${toSvgY(146).toFixed(1)} L ${mapW} ${toSvgY(156).toFixed(1)} L ${mapW} ${mapH} Z`;

  return (
    <div
      data-testid="captain-hub-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2.5 sm:p-5"
    >
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-sky-400/35 bg-[#061826] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#04121d] border-b border-slate-700/70">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
              TÒTINAV 6.6.6 · {career.captainName} · Niveau {levelDef.level}/15
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              {levelDef.title} · {career.gourdes.toLocaleString('fr-FR')} HTG
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onStartSailing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950" />
              <span>{isPlaying ? t.resumeSeaBtn : t.departSeaBtn}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 5 Simple Main Tabs */}
        <div className="flex items-center gap-1.5 px-4 sm:px-6 py-2.5 bg-[#082033] border-b border-slate-700/60 overflow-x-auto">
          {(
            [
              { id: 'carriere', label: t.hubCareer, icon: User },
              { id: 'missions', label: t.hubMissions, icon: Compass },
              { id: 'bateau', label: t.hubBoat, icon: Ship },
              { id: 'carte', label: `${t.hubMap} (32)`, icon: MapIcon },
              { id: 'depart', label: t.hubDepart, icon: ShieldCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 totinav-scroll space-y-5">
          {/* 1. MA CARRIÈRE */}
          {tab === 'carriere' && (
            <div className="space-y-5">
              {/* XP Progression Banner */}
              <div className="rounded-xl border border-amber-400/35 bg-[#092134] p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-amber-300 font-bold">
                      Niveau {levelDef.level}/15 · {levelDef.title}
                    </span>
                    <span className="text-slate-300 ml-2">({xp.toLocaleString('fr-FR')} XP)</span>
                  </div>
                  <div className="text-sky-200">
                    {nextLevelDef
                      ? `Prochain : Niv.${nextLevelDef.level} (${nextLevelDef.title}) à ${nextLevelDef.minXp} XP`
                      : 'Rang suprême atteint'}
                  </div>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-amber-400 transition-all" style={{ width: `${xpPct}%` }} />
                </div>
                <div className="text-[11px] text-slate-300">
                  Débloqué : <strong className="text-emerald-300">{levelDef.unlocksSummary}</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border border-slate-700/70 bg-[#092134] p-3">
                  <div className="text-slate-400">Capitaine</div>
                  <div className="text-sm font-bold text-white mt-0.5">{career.captainName}</div>
                  <div className="text-[11px] text-amber-300 mt-0.5">{levelDef.title}</div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-[#092134] p-3">
                  <div className="text-slate-400">Réputation / Contrats</div>
                  <div className="font-mono-tabular text-lg font-bold text-emerald-300 mt-0.5">
                    {career.reputation} · {career.completedCommercialOrders || 0}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-[#092134] p-3">
                  <div className="text-slate-400">Missions / Secours</div>
                  <div className="font-mono-tabular text-lg font-bold text-sky-200 mt-0.5">
                    {career.completedMissionsCount} / {career.rescuesCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-[#092134] p-3">
                  <div className="text-slate-400">Distance / Localités</div>
                  <div className="font-mono-tabular text-lg font-bold text-white mt-0.5">
                    {career.totalDistanceNm.toFixed(1)} MN · {career.visitedPortIds.length}/32
                  </div>
                </div>
              </div>

              {/* Financial Summary */}
              <div className="rounded-xl border border-sky-400/25 bg-[#081f31] p-4 text-xs">
                <h3 className="text-sm font-semibold text-emerald-300 mb-2 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  Bilan Financier (Revenus, Carburant, Taxes &amp; Réparations)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono-tabular">
                  <div className="rounded-lg bg-[#0b273d] p-2.5">
                    <div className="text-[10px] text-slate-400">Revenus</div>
                    <div className="text-emerald-300 font-bold">+{fin.totalIncome.toLocaleString('fr-FR')} HTG</div>
                  </div>
                  <div className="rounded-lg bg-[#0b273d] p-2.5">
                    <div className="text-[10px] text-slate-400">Carburant</div>
                    <div className="text-rose-300 font-bold">-{fin.fuelExpenses.toLocaleString('fr-FR')} HTG</div>
                  </div>
                  <div className="rounded-lg bg-[#0b273d] p-2.5">
                    <div className="text-[10px] text-slate-400">Taxes Port</div>
                    <div className="text-rose-300 font-bold">-{fin.portFeeExpenses.toLocaleString('fr-FR')} HTG</div>
                  </div>
                  <div className="rounded-lg bg-[#0b273d] p-2.5">
                    <div className="text-[10px] text-slate-400">Réparations</div>
                    <div className="text-rose-300 font-bold">-{fin.repairExpenses.toLocaleString('fr-FR')} HTG</div>
                  </div>
                  <div className="rounded-lg bg-[#0b273d] p-2.5">
                    <div className="text-[10px] text-slate-400">Solde Net</div>
                    <div className={`font-bold ${fin.netBalance >= 0 ? 'text-amber-300' : 'text-rose-300'}`}>
                      {fin.netBalance >= 0 ? '+' : ''}
                      {fin.netBalance.toLocaleString('fr-FR')} HTG
                    </div>
                  </div>
                </div>
              </div>

              {/* Leaderboard */}
              <div className="rounded-xl border border-sky-400/25 bg-[#081f31] p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
                    <Trophy className="w-4 h-4" />
                    Classement des Capitaines du Canal de la Tortue
                  </h3>
                  <button
                    type="button"
                    onClick={onOpenPassport}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-sky-200 cursor-pointer"
                  >
                    Passeport &amp; JSON
                  </button>
                </div>
                <div className="space-y-1.5">
                  {leaderboard.map((row, idx) => (
                    <div
                      key={row.id}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs ${
                        row.isPlayer
                          ? 'border border-amber-400/60 bg-amber-950/35 text-white font-semibold'
                          : 'bg-[#0b273d]/70 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-tabular w-5 text-amber-300">#{idx + 1}</span>
                        <span>{row.name}</span>
                        <span className="text-[10px] text-slate-400 hidden sm:inline">· {row.title}</span>
                      </div>
                      <span className="font-mono-tabular text-sky-300">{row.score} pts</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Medals & Distinctions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-700/70 bg-[#092134] p-3.5">
                  <div className="font-semibold text-amber-300 mb-2 flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    Médailles ({career.earnedMedalIds.length}/{CAREER_MEDALS.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CAREER_MEDALS.map((m) => {
                      const earned = career.earnedMedalIds.includes(m.id);
                      return (
                        <span
                          key={m.id}
                          className={`px-2 py-1 rounded-md border text-[11px] ${
                            earned
                              ? 'border-amber-400/60 bg-amber-950/40 text-amber-200'
                              : 'border-slate-700 bg-slate-900/50 text-slate-500'
                          }`}
                        >
                          {m.name}
                        </span>
                      );
                    })}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-[#092134] p-3.5">
                  <div className="font-semibold text-teal-300 mb-2">
                    Distinctions ({career.earnedDistinctionIds?.length || 0}/{CAPTAIN_DISTINCTIONS.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CAPTAIN_DISTINCTIONS.map((d) => {
                      const earned = (career.earnedDistinctionIds || []).includes(d.id);
                      return (
                        <span
                          key={d.id}
                          className={`px-2 py-1 rounded-md border text-[11px] ${
                            earned
                              ? 'border-teal-400/60 bg-teal-950/40 text-teal-200'
                              : 'border-slate-700 bg-slate-900/50 text-slate-500'
                          }`}
                        >
                          {d.name}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. MES MISSIONS */}
          {tab === 'missions' && (
            <div className="space-y-5">
              {/* Active Commercial Contracts Summary */}
              {career.commercialOrders && career.commercialOrders.some((o) => o.status === 'in-transit') && (
                <div>
                  <h3 className="text-sm font-semibold text-emerald-300 mb-2">
                    Commandes commerciales en transit (
                    {career.commercialOrders.filter((o) => o.status === 'in-transit').length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {career.commercialOrders
                      .filter((o) => o.status === 'in-transit')
                      .map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-xl border border-emerald-400/45 bg-[#092624] p-3.5 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-white">{ord.title}</span>
                            <span className="font-mono-tabular text-amber-300">
                              +{ord.totalRewardGourdes} HTG
                            </span>
                          </div>
                          <div className="space-y-1">
                            {ord.stops.map((s) => (
                              <div
                                key={s.stopId}
                                className={`flex items-center justify-between px-2 py-1 rounded ${
                                  s.delivered ? 'bg-emerald-950/70 text-emerald-300' : 'bg-[#071c29] text-slate-200'
                                }`}
                              >
                                <span>
                                  {s.clientName} → <strong>{s.destinationPortName}</strong>
                                </span>
                                <span>{s.delivered ? 'Livré' : `${s.payoutGourdes} HTG`}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Active Classic Missions */}
              <div>
                <h3 className="text-sm font-semibold text-amber-300 mb-2">
                  Missions en cours ({career.activeMissions.length})
                </h3>
                {career.activeMissions.length === 0 ? (
                  <div className="rounded-xl border border-sky-400/35 bg-[#092134] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs space-y-1">
                      <div className="font-semibold text-white">Aucune mission active actuellement</div>
                      <div className="text-slate-300">
                        Démarrez avec la traversée guidée : {starterMission.title} (+{starterMission.rewardGourdes} HTG)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAcceptMission(starterMission)}
                      className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Accepter la traversée
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {career.activeMissions.map((m) => {
                      const meta = getMissionMeta(m);
                      return (
                        <div key={m.id} className="rounded-xl border border-amber-400/45 bg-[#111e2d] p-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="uppercase text-amber-300 font-bold">{m.category}</span>
                            <span className="font-mono-tabular text-emerald-300 font-semibold">
                              +{m.rewardGourdes} HTG · +{m.rewardRep} Rép.
                            </span>
                          </div>
                          <div className="text-sm font-bold text-white">{m.title}</div>
                          <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-300 bg-[#091521] rounded-lg p-2">
                            <div>Départ : <strong className="text-white">{meta.originName}</strong></div>
                            <div>Arrivée : <strong className="text-sky-200">{meta.targetName}</strong></div>
                            <div>Distance : <strong className="text-white">{meta.distNm} MN</strong></div>
                            <div>Durée est. : <strong className="text-white">~{meta.estMin} min</strong></div>
                            <div className="col-span-2">Difficulté : <strong className="text-amber-300">{m.difficultyLabel || 'Standard'}</strong></div>
                          </div>
                          {m.identifiedRisks && m.identifiedRisks.length > 0 && (
                            <div className="text-[11px] text-rose-200 bg-rose-950/35 rounded-lg p-2">
                              <strong>Risques :</strong> {m.identifiedRisks.join(' · ')}
                            </div>
                          )}
                          {m.navigationSteps && m.navigationSteps.length > 0 && (
                            <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-300">
                              {m.navigationSteps.map((st, idx) => (
                                <li key={idx}>{st}</li>
                              ))}
                            </ol>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Available Contracts near nearest port */}
              <div>
                <h3 className="text-sm font-semibold text-sky-200 mb-2">
                  Missions disponibles près de {nearestPort?.name || 'Basse-Terre'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {availableMissions.map((m) => {
                    const already = career.activeMissions.some((am) => am.id === m.id);
                    const meta = getMissionMeta(m);
                    return (
                      <div key={m.id} className="rounded-xl border border-slate-700/70 bg-[#092134] p-3.5 flex flex-col justify-between gap-2 text-xs">
                        <div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span className="uppercase text-sky-300 font-semibold">{m.category} · {m.difficultyLabel || 'Normal'}</span>
                            <span>{meta.distNm} MN · ~{meta.estMin} min</span>
                          </div>
                          <div className="font-bold text-white text-sm mt-1">{m.title}</div>
                          <p className="text-slate-300 mt-1">{m.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-700/60">
                          <span className="font-mono-tabular text-amber-300 font-semibold">
                            +{m.rewardGourdes} HTG · +{m.rewardRep} Rép.
                          </span>
                          <button
                            type="button"
                            disabled={already}
                            onClick={() => onAcceptMission(m)}
                            className={`px-3 py-1.5 rounded-lg font-semibold text-xs cursor-pointer ${
                              already ? 'bg-slate-700 text-slate-400 cursor-not-allowed' : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                            }`}
                          >
                            {already ? 'En cours' : 'Accepter'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 3. MON BATEAU */}
          {tab === 'bateau' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-sky-400/35 bg-[#092134] p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-sky-300">
                    {activeBoat.creoleName} · Gabarit <span className="uppercase font-bold text-amber-300">{activeBoat.sizeClass}</span>
                  </div>
                  <h3 className="text-lg font-bold text-white">{activeBoat.name}</h3>
                  <p className="text-xs text-slate-300 mt-0.5">{activeBoat.description}</p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs font-mono-tabular text-slate-200">
                    <span>Vitesse max : {activeBoat.maxSpeedKnots} nds</span>
                    <span>Poids : {cargoWeightKg}/{activeBoat.cargoCapacityKg} kg</span>
                    <span>Volume : {cargoVolumeM3}/{activeBoat.cargoVolumeM3} m³</span>
                    <span>Tirant : {activeBoat.draftMeters} m</span>
                    <span>Coque : {Math.round(hull)}/{activeBoat.maxHull}</span>
                    <span>Kits [F] : {career.repairKits}</span>
                  </div>
                </div>

                {/* Beginner Assist Toggle */}
                <div className="rounded-xl border border-teal-400/35 bg-[#061c29] p-3 max-w-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-teal-200">{t.beginnerAssistLabel}</span>
                    <button
                      type="button"
                      onClick={() => onToggleBeginnerAssist(!career.beginnerAssist)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        career.beginnerAssist
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-700 text-slate-200'
                      }`}
                    >
                      {career.beginnerAssist ? 'Activée' : 'Désactivée'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">{t.beginnerAssistDesc}</p>
                </div>
              </div>

              {/* Owned Fleet Switcher */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Votre flotte ({career.ownedBoatIds.length}/{BOATS_CATALOG.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {BOATS_CATALOG.filter((b) => career.ownedBoatIds.includes(b.id)).map((b) => {
                    const equipped = b.id === career.activeBoatId;
                    return (
                      <div
                        key={b.id}
                        className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                          equipped ? 'border-amber-400 bg-[#0d273d]' : 'border-slate-700 bg-[#092033]'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold text-white">{b.name}</div>
                          <div className="text-[11px] text-slate-400 font-mono-tabular">
                            {b.maxSpeedKnots} nds · {b.cargoCapacityKg} kg · {b.cargoVolumeM3} m³ ({b.sizeClass})
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={equipped}
                          onClick={() => onEquipOwnedBoat(b.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            equipped
                              ? 'bg-emerald-500/25 text-emerald-200 cursor-default'
                              : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                          }`}
                        >
                          {equipped ? 'À la barre' : 'Prendre'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 4. CARTE MARITIME INTERACTIVE (32 LOCALITÉS) */}
          {tab === 'carte' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-slate-200">
                  Destination : <strong className="text-emerald-300">{targetPort.name}</strong> ({targetPort.island} ·{' '}
                  {getPortCategoryLabel(targetPort.portCategory)} · {routePreview.totalDistanceNm} MN)
                </div>
                <div className={`text-[11px] font-semibold ${targetDockCompat.allowed ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {targetDockCompat.allowed
                    ? `Compatible avec ${activeBoat.name}`
                    : targetDockCompat.reason}
                </div>
              </div>

              <div className="rounded-xl border border-sky-400/35 bg-[#051e33] p-2 overflow-hidden">
                <svg viewBox={`0 0 ${mapW} ${mapH}`} className="w-full h-auto rounded-lg bg-[#062a47]">
                  {/* Île de la Tortue */}
                  <ellipse
                    cx={toSvgX(-26)}
                    cy={toSvgY(-130)}
                    rx={(255 / 1350) * mapW}
                    ry={(44 / 440) * mapH}
                    fill="#1f5c43"
                    stroke="#34d399"
                    strokeOpacity="0.35"
                  />
                  <text x={toSvgX(-26)} y={toSvgY(-138)} textAnchor="middle" fill="#a7f3d0" fontSize="11" fontWeight="bold">
                    ÎLE DE LA TORTUE (20 POINTS EST → OUEST)
                  </text>

                  {/* Grande Terre coast (Môle-Saint-Nicolas -> Cap-Haïtien) */}
                  <path d={grandeTerreShorePath} fill="#224f38" />
                  <text x={toSvgX(-20)} y={toSvgY(152)} textAnchor="middle" fill="#bbf7d0" fontSize="11" fontWeight="bold">
                    GRANDE TERRE — CÔTE NORD-OUEST &amp; NORD (12 PORTS OUEST → EST)
                  </text>

                  {/* Safe Dijkstra Sea Route */}
                  <polyline
                    points={routePolyline}
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="2.6"
                    strokeDasharray="6 4"
                  />

                  {/* Reefs & Sandbars */}
                  {REEF_HAZARDS.map((r) => (
                    <g key={r.id} className="pointer-events-none">
                      <circle
                        cx={toSvgX(r.x)}
                        cy={toSvgY(r.z)}
                        r={Math.max(5, (r.radius / 1350) * mapW)}
                        fill={r.isSandbar ? 'rgba(251,191,36,0.28)' : 'rgba(244,63,94,0.32)'}
                        stroke={r.isSandbar ? '#fbbf24' : '#fb7185'}
                        strokeWidth="1.1"
                      />
                    </g>
                  ))}

                  {/* Fishing & Exploration Zones */}
                  {FISHING_ZONES.map((f) => (
                    <circle
                      key={f.id}
                      cx={toSvgX(f.x)}
                      cy={toSvgY(f.z)}
                      r={6}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="0.9"
                      strokeDasharray="2 2"
                    />
                  ))}
                  {EXPLORATION_ZONES.map((ez) => (
                    <circle
                      key={ez.id}
                      cx={toSvgX(ez.x)}
                      cy={toSvgY(ez.z)}
                      r={5}
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="0.9"
                    />
                  ))}

                  {/* NPC Ships */}
                  {npcPositions.map((n) => (
                    <circle key={n.id} cx={toSvgX(n.x)} cy={toSvgY(n.z)} r={2.8} fill="#93c5fd" opacity="0.85" />
                  ))}

                  {/* 32 Clickable Localities */}
                  {LOCALITIES.map((p) => {
                    const isSelected = p.id === targetPort.id;
                    const isHovered = p.id === hoveredPortId;
                    const compat = canVesselDockAtPort(activeBoat.sizeClass, p).allowed;
                    const showLabel = isSelected || isHovered || MAJOR_LABELED_PORT_IDS.has(p.id);
                    const labelAbove = p.island === 'Île de la Tortue';

                    return (
                      <g
                        key={p.id}
                        onClick={() => onSelectTargetPort(p.id)}
                        onMouseEnter={() => setHoveredPortId(p.id)}
                        onMouseLeave={() => setHoveredPortId(null)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle
                            cx={toSvgX(p.x)}
                            cy={toSvgY(p.z)}
                            r={10}
                            fill="rgba(34,211,238,0.22)"
                            stroke="#22d3ee"
                            strokeWidth="2"
                          />
                        )}
                        {!compat && (
                          <circle
                            cx={toSvgX(p.x)}
                            cy={toSvgY(p.z)}
                            r={6.5}
                            fill="none"
                            stroke="#fb7185"
                            strokeWidth="1.2"
                          />
                        )}
                        <circle
                          cx={toSvgX(p.x)}
                          cy={toSvgY(p.z)}
                          r={isSelected ? 5 : p.portCategory === 'C' ? 4.1 : p.portCategory === 'B' ? 3.4 : 2.7}
                          fill={
                            isSelected
                              ? '#22d3ee'
                              : !compat
                                ? '#fda4af'
                                : p.portCategory === 'C'
                                  ? '#34d399'
                                  : p.portCategory === 'B'
                                    ? '#f8fafc'
                                    : '#7dd3fc'
                          }
                          stroke="#061826"
                          strokeWidth="1"
                        />
                        {showLabel && (
                          <text
                            x={toSvgX(p.x)}
                            y={toSvgY(p.z) + (labelAbove ? -8 : 12)}
                            textAnchor="middle"
                            fill={isSelected ? '#67e8f9' : isHovered ? '#fde68a' : '#e2e8f0'}
                            fontSize={isSelected || isHovered ? '8.5' : '7.4'}
                            fontWeight={isSelected || isHovered ? 'bold' : 'normal'}
                          >
                            {p.name}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Player Vessel */}
                  <circle cx={toSvgX(playerX)} cy={toSvgY(playerZ)} r={5.5} fill="#fbbf24" stroke="#ffffff" strokeWidth="1.6" />
                </svg>
              </div>

              {/* 32 Localities Quick Selector Directory */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-700/70 bg-[#081f31] p-3 space-y-2">
                  <div className="font-semibold text-emerald-300">
                    Île de la Tortue — 20 points (Est → Ouest)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TORTUGA_LOCALITIES.map((p, idx) => {
                      const selected = p.id === targetPort.id;
                      const compat = canVesselDockAtPort(activeBoat.sizeClass, p).allowed;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectTargetPort(p.id)}
                          className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${
                            selected
                              ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200 font-semibold'
                              : compat
                                ? 'border-slate-700 bg-[#0b273d] text-slate-200 hover:border-sky-400/50'
                                : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                          }`}
                        >
                          {idx + 1}. {p.name} ({p.portCategory})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-700/70 bg-[#081f31] p-3 space-y-2">
                  <div className="font-semibold text-amber-300">
                    Grande Terre — 12 destinations (Ouest → Est)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {GRANDE_TERRE_LOCALITIES.map((p, idx) => {
                      const selected = p.id === targetPort.id;
                      const compat = canVesselDockAtPort(activeBoat.sizeClass, p).allowed;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectTargetPort(p.id)}
                          className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${
                            selected
                              ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200 font-semibold'
                              : compat
                                ? 'border-slate-700 bg-[#0b273d] text-slate-200 hover:border-sky-400/50'
                                : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                          }`}
                        >
                          {idx + 1}. {p.name} ({p.portCategory})
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Nearby Hazards & Waypoints Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <div>
                  Points de passage :{' '}
                  <span className="text-emerald-300">
                    {routePreview.waypoints.map((w) => w.label || 'Point').join(' → ')}
                  </span>
                </div>
                {routePreview.nearbyHazards.length > 0 && (
                  <div className="text-amber-300">
                    Vigilance récifs : {routePreview.nearbyHazards.map((h) => h.name).join(', ')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. PRENDRE LA MER — CONTRÔLE DE SÉCURITÉ */}
          {tab === 'depart' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-sky-400/35 bg-[#092134] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-sky-300 font-semibold uppercase">
                    {t.safetyCheckTitle}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">
                    Itinéraire prévu : {nearestPort?.name || 'Position'} → {targetPort.name} ({routePreview.totalDistanceNm} MN)
                  </h3>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-bold uppercase ${
                    preCheck.departureRisk === 'sûr'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                      : preCheck.departureRisk === 'prudence'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-400/50'
                  }`}
                >
                  Départ : {preCheck.departureRisk}
                </span>
              </div>

              {!targetDockCompat.allowed && (
                <div className="rounded-xl border border-rose-500/60 bg-rose-950/50 p-3 text-xs text-rose-200">
                  <strong>Alerte tirant d’eau :</strong> {targetDockCompat.reason}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-slate-700/70 bg-[#081f31] p-3.5">
                  <div className="text-slate-400 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-sky-300" />
                    État moteur &amp; coque
                  </div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-white">
                    {preCheck.engineOk ? 'Opérationnel' : 'À vérifier'} · Coque {preCheck.hullPct}%
                  </div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-[#081f31] p-3.5">
                  <div className="text-slate-400">Niveau de carburant</div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-amber-300">
                    {activeBoat.maxFuel > 0 ? `${preCheck.fuelPct}%` : 'Voile (Illimité)'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-[#081f31] p-3.5">
                  <div className="text-slate-400">Équipements de sécurité</div>
                  <div className="mt-1 font-semibold text-emerald-300">{preCheck.safetyEquipmentText}</div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-[#081f31] p-3.5">
                  <div className="text-slate-400">Poids &amp; Volume en cale</div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-white">
                    {preCheck.cargoWeightKg} / {preCheck.maxCargoKg} kg · {cargoVolumeM3}/{activeBoat.cargoVolumeM3} m³
                  </div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-[#081f31] p-3.5 sm:col-span-2">
                  <div className="text-slate-400">Météo &amp; Prévision</div>
                  <div className="mt-1 font-semibold text-white">
                    Actuelle : <span className="text-amber-300">{preCheck.weatherLevel}</span> ({Math.round(weather.windSpeedKnots)} nds) ·{' '}
                    Évolution prévue : <span className="text-sky-300">{preCheck.nextWeatherLevel}</span>
                  </div>
                </div>
              </div>

              {preCheck.warnings.length > 0 ? (
                <div className="rounded-xl border border-amber-400/50 bg-[#211608] p-3.5 space-y-1.5 text-xs text-amber-100">
                  <div className="font-bold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    Recommandations avant départ
                  </div>
                  <ul className="list-disc pl-4 space-y-1">
                    {preCheck.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/35 p-3.5 flex items-center gap-2 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Tous les contrôles sont au vert. Le navire est prêt pour la traversée !</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                {(preCheck.weatherLevel === 'DANGEREUX' || preCheck.weatherLevel === 'DÉFAVORABLE') && (
                  <button
                    type="button"
                    onClick={onDelayDeparture}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-sky-400/50 bg-[#0a273d] hover:bg-[#0e3654] text-sky-100 text-xs font-semibold cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-sky-300" />
                    {t.delayDepartureBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onStartSailing}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  <Navigation className="w-4 h-4" />
                  {isPlaying ? t.resumeSeaBtn : t.departSeaBtn}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
