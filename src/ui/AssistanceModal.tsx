import React, { useState } from 'react';
import {
  Anchor,
  Compass,
  LifeBuoy,
  Radio,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { evaluateAssistanceQuotes } from '../rescue/rescueAI';
import {
  AssistanceQuote,
  AssistanceServiceType,
  NpcBoatState,
  WeatherState,
} from '../types/game';

interface AssistanceModalProps {
  fleet: NpcBoatState[];
  playerPos: { x: number; z: number };
  weather: WeatherState;
  playerGourdes: number;
  captainTrust: Record<string, number>;
  onClose: () => void;
  onRequestService: (service: AssistanceServiceType, quote: AssistanceQuote) => void;
}

const SERVICE_TABS: Array<{
  id: AssistanceServiceType;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'conseils',
    label: 'Conseils',
    description: 'Recevez un cap sûr, la météo locale et les zones à éviter.',
    icon: Compass,
  },
  {
    id: 'mecanique',
    label: 'Mécanique',
    description: 'Dépannage moteur / coque en mer sans rentrer au chantier.',
    icon: Wrench,
  },
  {
    id: 'remorquage',
    label: 'Remorquage',
    description: 'Le capitaine rejoint votre position et vous remorque au port.',
    icon: Anchor,
  },
  {
    id: 'sauvetage',
    label: 'Sauvetage',
    description: 'Intervention d’urgence en cas de voie d’eau ou naufrage imminent.',
    icon: LifeBuoy,
  },
  {
    id: 'escorte',
    label: 'Escorte',
    description: 'Un capitaine chevronné navigue à vos côtés jusqu’au port voisin.',
    icon: ShieldCheck,
  },
];

export const AssistanceModal: React.FC<AssistanceModalProps> = ({
  fleet,
  playerPos,
  weather,
  playerGourdes,
  captainTrust,
  onClose,
  onRequestService,
}) => {
  const [service, setService] = useState<AssistanceServiceType>('conseils');
  const quotes = evaluateAssistanceQuotes(fleet, playerPos, weather, service, captainTrust);
  const currentServiceInfo = SERVICE_TABS.find((t) => t.id === service)!;

  return (
    <div
      data-testid="assistance-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-sky-400/35 bg-[#071a2b] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/70 bg-[#051422]">
          <div className="flex items-center gap-3">
            <Radio className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                Demander assistance maritime (VHF)
              </h2>
              <div className="text-xs text-slate-400">
                Contactez Wildin, Willy ou Dieudius · Trésorerie :{' '}
                <span className="font-mono-tabular text-amber-300 font-semibold">
                  {playerGourdes.toLocaleString('fr-FR')} HTG
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d'assistance"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 5 Service Tabs */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 bg-[#092136] border-b border-slate-700/60 overflow-x-auto">
          {SERVICE_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setService(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  service === t.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800/70 text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 totinav-scroll">
          <div className="rounded-xl border border-sky-400/25 bg-[#0a2136] px-4 py-2.5 text-xs text-sky-100">
            {currentServiceInfo.description}
          </div>

          <div className="space-y-3">
            {quotes.map((q) => {
              const canAfford = playerGourdes >= q.costGourdes;
              const disabled = !q.available || !canAfford;
              const trust = captainTrust[q.captainId] ?? 10;

              return (
                <div
                  key={q.captainId}
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    q.available
                      ? 'border-sky-400/35 bg-[#0b243a]'
                      : 'border-slate-700/70 bg-[#081624] opacity-80'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-base text-white">
                          {q.captainName}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-teal-950/80 border border-teal-400/35 text-teal-200">
                          Confiance {trust}/100
                        </span>
                      </div>
                      <div className="text-xs text-amber-300 mt-0.5">{q.specialty}</div>
                    </div>

                    <div className="text-right font-mono-tabular text-xs">
                      <div className="text-sky-200 font-semibold">
                        Distance : {q.distanceNm} MN {q.etaSec > 0 ? `· ETA ${q.etaSec}s` : '· Instantané'}
                      </div>
                      <div className="text-slate-300 mt-0.5">
                        Coût : <strong className="text-amber-300">{q.costGourdes} HTG</strong> · Réussite :{' '}
                        <strong className={q.successChancePct >= 70 ? 'text-emerald-300' : 'text-amber-300'}>
                          {q.successChancePct}%
                        </strong>
                      </div>
                    </div>
                  </div>

                  {service === 'conseils' ? (
                    <div className="rounded-lg bg-[#051422] border border-slate-700/70 px-3 py-2 text-xs text-slate-200 italic">
                      {q.adviceText}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-300">
                      {q.available ? (
                        <span className="text-slate-300">{q.riskWarning}</span>
                      ) : (
                        <span className="text-rose-300 font-medium">Refus : {q.unavailableReason}</span>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onRequestService(service, q)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        disabled
                          ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          : 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                      }`}
                    >
                      {service === 'conseils'
                        ? 'Enregistrer le conseil'
                        : !q.available
                          ? 'Indisponible'
                          : !canAfford
                            ? 'Fonds insuffisants'
                            : `Confirmer (${q.costGourdes} HTG)`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
