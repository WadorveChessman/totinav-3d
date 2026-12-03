import React from 'react';
import { AlertTriangle, Clock, LifeBuoy, Radio, ShieldAlert, Users, X } from 'lucide-react';
import { AssistanceQuote, DistressEvent } from '../types/game';

interface VhfRadioModalProps {
  captainName?: string;
  event: DistressEvent;
  playerGourdes: number;
  distanceNm: number;
  quotes: AssistanceQuote[];
  onIntervenePersonally: () => void;
  onDispatchCaptain: (captainId: string) => void;
  onRefuse: () => void;
  onMinimize: () => void;
}

export const VhfRadioModal: React.FC<VhfRadioModalProps> = ({
  captainName,
  event,
  playerGourdes,
  distanceNm,
  quotes,
  onIntervenePersonally,
  onDispatchCaptain,
  onRefuse,
  onMinimize,
}) => {
  const weatherStyle =
    event.weatherLevel === 'DANGEREUX'
      ? 'text-rose-300 border-rose-500/40 bg-rose-950/50'
      : event.weatherLevel === 'DÉFAVORABLE'
        ? 'text-amber-300 border-amber-500/40 bg-amber-950/50'
        : 'text-sky-300 border-sky-500/40 bg-sky-950/50';

  return (
    <div
      data-testid="vhf-distress-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl border-2 border-rose-500/50 bg-[#071624] text-slate-100 shadow-2xl overflow-hidden">
        {/* Radio Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#1b0b12] border-b border-rose-500/40">
          <div className="flex items-center gap-2.5">
            <Radio className="w-5 h-5 text-rose-400" />
            <div>
              <div className="text-[11px] font-mono-tabular tracking-widest uppercase text-rose-300 font-bold">
                CANAL 16 VHF · DESTINATAIRE : CAP. {(captainName || 'JOUEUR').toUpperCase()}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                RADIO VHF — APPEL DE DÉTRESSE
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Réduire la fenêtre VHF"
            className="p-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 totinav-scroll">
          {/* Distress Message Box (French + Creole) */}
          <div className="rounded-xl border border-rose-400/35 bg-[#0e1f30] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-amber-300">{event.title}</span>
              <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${weatherStyle}`}>
                Météo : {event.weatherLevel}
              </span>
            </div>
            <p className="text-sm text-white leading-relaxed font-medium">{event.vhfMessage}</p>
            <p className="text-xs text-teal-300 italic">{event.creoleMessage}</p>
          </div>

          {/* Vessel & Situation Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-700/70 bg-[#0a2033] p-3">
              <div className="text-slate-400">Navire</div>
              <div className="font-semibold text-white mt-0.5 truncate">{event.vesselName}</div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#0a2033] p-3">
              <div className="text-slate-400">Position</div>
              <div className="font-semibold text-sky-200 mt-0.5">
                {event.localityName} ({distanceNm} MN)
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#0a2033] p-3">
              <div className="text-slate-400 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-amber-300" />
                Personnes à bord
              </div>
              <div className="font-mono-tabular font-bold text-white text-sm mt-0.5">
                {event.peopleOnBoard}
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#0a2033] p-3">
              <div className="text-slate-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-rose-400" />
                Urgence / Coque
              </div>
              <div className="font-mono-tabular font-bold text-rose-300 text-sm mt-0.5">
                {Math.round(event.timeRemainingSec)}s · {Math.round(event.vesselHullPct)}%
              </div>
            </div>
          </div>

          {/* Reward & Stakes */}
          <div className="rounded-xl border border-amber-400/30 bg-[#151d28] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-200">
              Prime de sauvetage estimée :{' '}
              <strong className="text-amber-300 font-mono-tabular">+{event.rewardGourdes} HTG</strong> ·{' '}
              <strong className="text-emerald-300 font-mono-tabular">+{event.rewardRep} Rép.</strong>
            </span>
            <span className="text-slate-400">Niveau : {event.difficulty.toUpperCase()}</span>
          </div>

          {/* 5 Tactical Decision Choices */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Décision du Capitaine
            </div>

            {/* 1. Intervene Personally */}
            <button
              type="button"
              onClick={onIntervenePersonally}
              className="w-full text-left rounded-xl border border-emerald-400/50 bg-emerald-950/60 hover:bg-emerald-900/60 p-3.5 transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <LifeBuoy className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm text-white">1. Intervenir personnellement</div>
                  <div className="text-xs text-emerald-200/90 mt-0.5">
                    Mettez le cap vers {event.localityName} ({distanceNm} MN) et dirigez vous-même le sauvetage en 3D.
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs shrink-0">
                Appareiller
              </span>
            </button>

            {/* 2, 3, 4. Contact Wildin, Willy, Dieudius */}
            {quotes.map((q, idx) => {
              const canAfford = playerGourdes >= q.costGourdes;
              const disabled = !q.available || !canAfford;
              return (
                <button
                  key={q.captainId}
                  type="button"
                  disabled={disabled}
                  onClick={() => onDispatchCaptain(q.captainId)}
                  className={`w-full text-left rounded-xl border p-3 transition-colors flex flex-wrap items-center justify-between gap-2 ${
                    disabled
                      ? 'border-slate-700/70 bg-slate-900/60 opacity-75 cursor-not-allowed'
                      : 'border-sky-400/40 bg-[#0b2338] hover:bg-[#10304c] cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-sm text-white flex items-center gap-2">
                      <span>
                        {idx + 2}. Contacter {q.captainName}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-sky-300">
                        ({q.distanceNm} MN · ETA ~{q.etaSec}s)
                      </span>
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      {q.available
                        ? `${q.specialty} · Succès estimé : ${q.successChancePct}%`
                        : q.unavailableReason}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-xs font-bold text-amber-300">
                      {q.costGourdes} HTG
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {!q.available
                        ? 'Indisponible'
                        : !canAfford
                          ? 'Fonds insuffisants'
                          : 'Dépêcher'}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* 5. Refuse Intervention */}
            <button
              type="button"
              onClick={onRefuse}
              className="w-full text-left rounded-xl border border-slate-700 bg-[#0c1622] hover:bg-rose-950/40 hover:border-rose-500/40 p-3 transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-slate-400" />
                <div>
                  <div className="font-semibold text-sm text-slate-200">5. Refuser l’intervention</div>
                  <div className="text-xs text-slate-400">
                    Poursuivre votre route. Un autre navire tentera peut-être de répondre, sinon la réputation baissera.
                  </div>
                </div>
              </div>
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
