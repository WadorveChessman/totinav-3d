import React from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  Award,
  CheckCircle2,
  Coins,
  Compass,
  PackageCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { ArrivalValidationReport } from '../types/game';

interface ArrivalResultModalProps {
  report: ArrivalValidationReport;
  captainName: string;
  currentGourdes: number;
  careerLevel: number;
  onContinue: () => void;
  onOpenPortDetails: () => void;
}

export const ArrivalResultModal: React.FC<ArrivalResultModalProps> = ({
  report,
  captainName,
  currentGourdes,
  careerLevel,
  onContinue,
  onOpenPortDetails,
}) => {
  const isSuccess = report.outcome === 'success';
  const isFailed = report.outcome === 'failed';

  const borderClass = isSuccess
    ? 'border-emerald-400/60'
    : isFailed
      ? 'border-rose-400/65'
      : 'border-sky-400/50';

  const bannerBg = isSuccess
    ? 'bg-gradient-to-r from-emerald-950/90 via-teal-950/85 to-[#062231]'
    : isFailed
      ? 'bg-gradient-to-r from-rose-950/90 via-[#2a0c16] to-[#081b2a]'
      : 'bg-gradient-to-r from-sky-950/90 via-[#072338] to-[#061826]';

  return (
    <div
      data-testid="arrival-result-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
    >
      <div
        className={`w-full max-w-xl max-h-[92vh] flex flex-col rounded-2xl border-2 ${borderClass} bg-[#061826] text-slate-100 shadow-2xl overflow-hidden`}
      >
        {/* Top Arrival Header */}
        <div className={`px-5 py-4 border-b border-slate-700/70 ${bannerBg}`}>
          <div className="flex items-center justify-between gap-2 text-xs text-amber-300 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Anchor className="w-3.5 h-3.5 text-sky-300" />
              {report.arrivalMessage}
            </span>
            <span className="text-slate-300 font-mono-tabular">
              {report.portIsland}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                isSuccess
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                  : isFailed
                    ? 'bg-rose-500/20 border-rose-400/60 text-rose-300'
                    : 'bg-sky-500/20 border-sky-400/50 text-sky-300'
              }`}
            >
              {isSuccess ? (
                <Award className="w-6 h-6" />
              ) : isFailed ? (
                <AlertTriangle className="w-6 h-6" />
              ) : (
                <Compass className="w-6 h-6" />
              )}
            </div>
            <div>
              <h2
                className={`font-display text-xl sm:text-2xl font-extrabold tracking-tight ${
                  isSuccess ? 'text-emerald-300' : isFailed ? 'text-rose-300' : 'text-sky-200'
                }`}
              >
                {report.headline}
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 mt-0.5 leading-snug">
                {/^(cap\.?|capitaine|kapitèn)(\s|$)/i.test(captainName.trim()) ? captainName : `Cap. ${captainName}`} — {report.summary}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Details Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 totinav-scroll">
          {/* Reward / XP / Level KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-slate-700/70 bg-[#092135] p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-amber-300" />
                Gains nets
              </div>
              <div
                className={`font-mono-tabular text-sm sm:text-base font-bold mt-1 whitespace-nowrap ${
                  report.netGourdesDelta >= 0 ? 'text-amber-300' : 'text-rose-300'
                }`}
              >
                {report.netGourdesDelta >= 0 ? '+' : ''}
                {report.netGourdesDelta.toLocaleString('fr-FR')} HTG
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-[#092135] p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-teal-300" />
                Expérience
              </div>
              <div className="font-mono-tabular text-sm sm:text-base font-bold text-teal-300 mt-1 whitespace-nowrap">
                +{report.xpEarned} XP
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-[#092135] p-3">
              <div className="text-[11px] text-slate-400">Réputation</div>
              <div
                className={`font-mono-tabular text-sm sm:text-base font-bold mt-1 whitespace-nowrap ${
                  report.repDelta >= 0 ? 'text-sky-300' : 'text-rose-300'
                }`}
              >
                {report.repDelta >= 0 ? '+' : ''}
                {report.repDelta}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-[#092135] p-3">
              <div className="text-[11px] text-slate-400">Trésorerie</div>
              <div className="font-mono-tabular text-sm sm:text-base font-bold text-white mt-1 whitespace-nowrap">
                {currentGourdes.toLocaleString('fr-FR')} HTG
              </div>
            </div>
          </div>

          {report.leveledUp && (
            <div className="rounded-xl border border-amber-400/60 bg-amber-950/40 px-4 py-2.5 text-xs sm:text-sm text-amber-200 font-semibold flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                Promotion de carrière ! Vous passez au Niveau {careerLevel}/15 !
              </span>
            </div>
          )}

          {/* Failure Explanation Banner */}
          {isFailed && report.failureReason && (
            <div className="rounded-xl border border-rose-500/60 bg-rose-950/45 px-4 py-3 text-xs sm:text-sm text-rose-100">
              <div className="font-bold text-rose-300 mb-1">Raison de l’échec :</div>
              <p className="leading-relaxed">{report.failureReason}</p>
            </div>
          )}

          {/* Automatic Mission Validation Checklist */}
          {report.checklist.length > 0 && (
            <div className="rounded-xl border border-slate-700/70 bg-[#081e30] p-3.5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-sky-300 flex items-center gap-1.5">
                <PackageCheck className="w-4 h-4" />
                Vérification automatique à l’arrivée
              </div>
              <div className="space-y-1.5">
                {report.checklist.map((item, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start gap-2 rounded-lg px-2.5 py-2 text-xs border ${
                      item.passed
                        ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-100'
                        : 'border-rose-500/45 bg-rose-950/35 text-rose-100'
                    }`}
                  >
                    {item.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold">{item.label}</div>
                      <div className="text-[11px] opacity-85">{item.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Delivery & Bonus / Penalty Ledger */}
          {report.deliveryDetails.length > 0 && (
            <div className="rounded-xl border border-slate-700/60 bg-[#081c2d] p-3.5 text-xs space-y-1">
              <div className="font-semibold text-slate-300 mb-1">Détails de l’escale &amp; mouvements</div>
              {report.deliveryDetails.map((line, i) => (
                <div key={i} className="text-slate-200 flex items-center gap-1.5">
                  <span className="text-amber-300">•</span>
                  <span>{line}</span>
                </div>
              ))}
            </div>
          )}

          {/* Next Mission Hint */}
          {report.nextMissionHint && (
            <div className="rounded-xl border border-teal-400/35 bg-teal-950/30 px-3.5 py-2.5 text-xs text-teal-100 flex items-center gap-2">
              <Compass className="w-4 h-4 text-teal-300 shrink-0" />
              <span>{report.nextMissionHint}</span>
            </div>
          )}
        </div>

        {/* Bottom Sticky Actions */}
        <div className="px-5 py-3.5 border-t border-slate-700/70 bg-[#051422] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            data-testid="arrival-open-port-btn"
            onClick={onOpenPortDetails}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-sky-400/45 bg-[#092338] hover:bg-[#0d2f4a] text-sky-100 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Anchor className="w-4 h-4 text-sky-300" />
            <span>Ouvrir le port ({report.portName})</span>
          </button>

          <button
            type="button"
            data-testid="arrival-continue-btn"
            onClick={onContinue}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold shadow-lg cursor-pointer ml-auto"
          >
            <span>CONTINUER</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
