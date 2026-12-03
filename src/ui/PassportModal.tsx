import React, { useRef } from 'react';
import { Award, BookOpen, Download, RotateCcw, Shield, TrendingUp, Upload, Users, X } from 'lucide-react';
import { BOATS_CATALOG, getBoatById } from '../data/boatsData';
import { CAPTAIN_DISTINCTIONS, CAREER_MEDALS } from '../data/economyData';
import { GRANDE_TERRE_LOCALITIES, TORTUGA_LOCALITIES } from '../data/worldData';
import {
  getCareerLevelForXp,
  getCareerXpProgressPct,
  getNextCareerLevelDef,
} from '../difficulty/careerProgression';
import { getCaptainDifficultyTier, getDifficultyProfile } from '../difficulty/difficultySystem';
import { getFinancialSummary } from '../economy/maritimeEconomy';
import { PlayerCareerState } from '../types/game';

interface PassportModalProps {
  career: PlayerCareerState;
  onClose: () => void;
  onExportSave: () => void;
  onImportSaveFile: (file: File) => void;
  onResetSave: () => void;
  onUpdateCaptainName: (name: string) => void;
}

export const PassportModal: React.FC<PassportModalProps> = ({
  career,
  onClose,
  onExportSave,
  onImportSaveFile,
  onResetSave,
  onUpdateCaptainName,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const xp = career.xp ?? 0;
  const levelDef = getCareerLevelForXp(xp);
  const nextLevel = getNextCareerLevelDef(levelDef.level);
  const xpPct = getCareerXpProgressPct(xp);
  const fin = getFinancialSummary(career);
  const activeBoat = getBoatById(career.activeBoatId);
  const diffTier = getCaptainDifficultyTier(career);
  const diffProfile = getDifficultyProfile(diffTier);
  const earnedDistinctions = career.earnedDistinctionIds || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-sky-400/30 bg-[#071a2b] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/70 bg-[#051422]">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">Passeport Maritime &amp; Carrière</h2>
              <div className="text-xs text-slate-400">
                Niveau {levelDef.level}/15 : <span className="text-amber-300 font-semibold">{levelDef.title}</span>
                {nextLevel ? ` · Prochain niveau à ${nextLevel.minXp} XP` : ' · Niveau maximal atteint'}
                {' · '}Régime : <span className="text-teal-300 font-semibold">{diffProfile.label}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le passeport maritime"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 totinav-scroll space-y-6">
          {/* XP Progress Bar */}
          <div className="rounded-xl border border-amber-400/30 bg-[#092134] p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="font-semibold text-amber-300">
                Expérience professionnelle : {xp.toLocaleString('fr-FR')} XP ({xpPct}%)
              </span>
              <span className="text-slate-300">{levelDef.unlocksSummary}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${xpPct}%` }} />
            </div>
          </div>

          {/* Captain Identity & Career KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-4">
              <label className="block text-xs text-slate-400 mb-1">Nom du Capitaine</label>
              <input
                type="text"
                maxLength={24}
                value={career.captainName}
                onChange={(e) => onUpdateCaptainName(e.target.value)}
                className="w-full rounded-lg border border-slate-600 bg-[#051422] px-3 py-1.5 text-sm font-semibold text-white"
              />
              <div className="mt-2 text-xs text-slate-300">
                Navire amiral : <strong className="text-sky-200">{activeBoat.name}</strong>
              </div>
              <div className="mt-1 text-[11px] text-teal-300">
                Difficulté : <strong>{diffProfile.label}</strong> ({diffProfile.description})
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-4 grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-slate-400">Distance</div>
                <div className="font-mono-tabular text-base font-bold text-white">{career.totalDistanceNm.toFixed(1)} MN</div>
              </div>
              <div>
                <div className="text-slate-400">Réputation</div>
                <div className="font-mono-tabular text-base font-bold text-amber-300">{career.reputation}</div>
              </div>
              <div>
                <div className="text-slate-400">Missions / Contrats</div>
                <div className="font-mono-tabular text-base font-bold text-emerald-300">
                  {career.completedMissionsCount} ({career.completedCommercialOrders || 0})
                </div>
              </div>
              <div>
                <div className="text-slate-400">Sauvetages</div>
                <div className="font-mono-tabular text-base font-bold text-sky-300">{career.rescuesCount}</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-4 grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-slate-400">Localités visitées</div>
                <div className="font-mono-tabular text-base font-bold text-white">{career.visitedPortIds.length} / 32</div>
              </div>
              <div>
                <div className="text-slate-400">Flotte</div>
                <div className="font-mono-tabular text-base font-bold text-white">
                  {career.ownedBoatIds.length} / {BOATS_CATALOG.length}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Kits Réparation</div>
                <div className="font-mono-tabular text-base font-bold text-emerald-300">{career.repairKits ?? 2}</div>
              </div>
              <div>
                <div className="text-slate-400">Solde net</div>
                <div className="font-mono-tabular text-base font-bold text-amber-300">
                  {(career.totalProfitGourdes - career.totalLossGourdes).toLocaleString('fr-FR')} HTG
                </div>
              </div>
            </div>
          </div>

          {/* Financial Ledger Summary */}
          <div className="rounded-xl border border-sky-400/25 bg-[#081f31] p-4 text-xs">
            <h3 className="text-sm font-semibold text-sky-200 mb-2 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-300" />
              Bilan Financier Maritime
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono-tabular">
              <div className="rounded-lg bg-[#0b253a] p-2.5">
                <div className="text-slate-400 text-[10px]">Revenus</div>
                <div className="text-emerald-300 font-bold">+{fin.totalIncome.toLocaleString('fr-FR')} HTG</div>
              </div>
              <div className="rounded-lg bg-[#0b253a] p-2.5">
                <div className="text-slate-400 text-[10px]">Carburant</div>
                <div className="text-rose-300 font-bold">-{fin.fuelExpenses.toLocaleString('fr-FR')} HTG</div>
              </div>
              <div className="rounded-lg bg-[#0b253a] p-2.5">
                <div className="text-slate-400 text-[10px]">Taxes Portuaires</div>
                <div className="text-rose-300 font-bold">-{fin.portFeeExpenses.toLocaleString('fr-FR')} HTG</div>
              </div>
              <div className="rounded-lg bg-[#0b253a] p-2.5">
                <div className="text-slate-400 text-[10px]">Réparations</div>
                <div className="text-rose-300 font-bold">-{fin.repairExpenses.toLocaleString('fr-FR')} HTG</div>
              </div>
              <div className="rounded-lg bg-[#0b253a] p-2.5">
                <div className="text-slate-400 text-[10px]">Résultat Journal</div>
                <div className={`font-bold ${fin.netBalance >= 0 ? 'text-amber-300' : 'text-rose-300'}`}>
                  {fin.netBalance >= 0 ? '+' : ''}
                  {fin.netBalance.toLocaleString('fr-FR')} HTG
                </div>
              </div>
            </div>
          </div>

          {/* Veteran Captains Trust */}
          <div>
            <h3 className="text-sm font-semibold text-teal-300 mb-2 flex items-center gap-2">
              <Users className="w-4 h-4" />
              Confiance des Capitaines d’Assistance
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {[
                { id: 'cap-wildin', label: 'Capitaine Wildin' },
                { id: 'cap-willy', label: 'Capitaine Willy' },
                { id: 'cap-dieudius', label: 'Capitaine Dieudius' },
              ].map((c) => {
                const val = career.captainTrust?.[c.id] ?? 10;
                return (
                  <div key={c.id} className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-3">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-white">{c.label}</span>
                      <span className="font-mono-tabular text-teal-300">{val}/100</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-teal-400" style={{ width: `${val}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5 Captain Distinctions */}
          <div>
            <h3 className="text-sm font-semibold text-emerald-300 mb-2.5 flex items-center gap-2">
              <Shield className="w-4 h-4" />
              Distinctions de Capitaine ({earnedDistinctions.length} / {CAPTAIN_DISTINCTIONS.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {CAPTAIN_DISTINCTIONS.map((d) => {
                const unlocked = earnedDistinctions.includes(d.id);
                return (
                  <div
                    key={d.id}
                    className={`rounded-xl border p-3 text-xs ${
                      unlocked
                        ? 'border-emerald-400/55 bg-[#082622] text-slate-100'
                        : 'border-slate-800 bg-[#061522] text-slate-500'
                    }`}
                  >
                    <div className="font-semibold text-sm flex items-center justify-between gap-2">
                      <span className={unlocked ? 'text-emerald-300' : 'text-slate-400'}>{d.name}</span>
                      <span>{unlocked ? 'Acquise' : 'À obtenir'}</span>
                    </div>
                    <p className="mt-1">{d.description}</p>
                    <div className="mt-1.5 text-[11px] opacity-80">{d.conditionText}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Official Medals */}
          <div>
            <h3 className="text-sm font-semibold text-amber-300 mb-2.5 flex items-center gap-2">
              <Award className="w-4 h-4" />
              Médailles &amp; Trophées ({career.earnedMedalIds.length} / {CAREER_MEDALS.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {CAREER_MEDALS.map((m) => {
                const unlocked = career.earnedMedalIds.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 text-xs ${
                      unlocked
                        ? 'border-amber-400/50 bg-[#17212b] text-slate-100'
                        : 'border-slate-800 bg-[#061522] text-slate-500'
                    }`}
                  >
                    <div className="font-semibold text-sm flex items-center justify-between">
                      <span className={unlocked ? 'text-amber-300' : 'text-slate-400'}>{m.name}</span>
                      <span>{unlocked ? 'Obtenue' : 'Verrouillée'}</span>
                    </div>
                    <p className="mt-1">{m.description}</p>
                    <div className="mt-1.5 text-[11px] opacity-80">{m.conditionText}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 32 Visited Ports Progress */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-sky-200">
              Tampons des 32 Localités ({career.visitedPortIds.length} / 32)
            </h3>
            <div>
              <div className="text-[11px] text-emerald-300 font-semibold mb-1.5">
                Île de la Tortue — 20 points (Est → Ouest)
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {TORTUGA_LOCALITIES.map((l) => {
                  const visited = career.visitedPortIds.includes(l.id);
                  return (
                    <span
                      key={l.id}
                      className={`px-2 py-0.5 rounded-md border ${
                        visited
                          ? 'border-emerald-400/45 bg-emerald-950/50 text-emerald-200'
                          : 'border-slate-700 bg-slate-900/50 text-slate-500'
                      }`}
                    >
                      {l.name} ({l.portCategory})
                    </span>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-amber-300 font-semibold mb-1.5">
                Grande Terre — 12 destinations (Ouest → Est)
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {GRANDE_TERRE_LOCALITIES.map((l) => {
                  const visited = career.visitedPortIds.includes(l.id);
                  return (
                    <span
                      key={l.id}
                      className={`px-2 py-0.5 rounded-md border ${
                        visited
                          ? 'border-emerald-400/45 bg-emerald-950/50 text-emerald-200'
                          : 'border-slate-700 bg-slate-900/50 text-slate-500'
                      }`}
                    >
                      {l.name} ({l.portCategory})
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Voyage Logbook */}
          <div>
            <h3 className="text-sm font-semibold text-sky-200 mb-2">Carnet de Navigation</h3>
            <div className="rounded-xl border border-slate-700/70 bg-[#051422] divide-y divide-slate-800/70 max-h-44 overflow-y-auto totinav-scroll">
              {career.logbook.slice(0, 20).map((entry) => (
                <div key={entry.id} className="px-3.5 py-2 text-xs flex items-center justify-between gap-3">
                  <span className="text-slate-200">{entry.summary}</span>
                  {entry.gourdesDelta !== undefined && (
                    <span
                      className={`font-mono-tabular whitespace-nowrap ${
                        entry.gourdesDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {entry.gourdesDelta >= 0 ? '+' : ''}
                      {entry.gourdesDelta} HTG
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Save Export / Import / Reset */}
          <div className="rounded-xl border border-slate-700/70 bg-[#0b2338] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              Sauvegarde locale automatique active (compatibilité &amp; migration TÒTINAV 6.6.6).
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportSave}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Exporter JSON
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importer JSON
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportSaveFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={onResetSave}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Nouvelle carrière
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
