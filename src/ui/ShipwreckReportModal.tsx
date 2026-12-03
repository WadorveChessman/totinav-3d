import React from 'react';
import { AlertTriangle, Anchor, ShieldCheck } from 'lucide-react';
import { ShipwreckReport } from '../types/game';

interface ShipwreckReportModalProps {
  captainName?: string;
  report: ShipwreckReport;
  totalDistanceNm: number;
  reputation: number;
  onRestartAtPort: () => void;
}

export const ShipwreckReportModal: React.FC<ShipwreckReportModalProps> = ({
  captainName,
  report,
  totalDistanceNm,
  reputation,
  onRestartAtPort,
}) => {
  return (
    <div
      data-testid="shipwreck-report-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-2xl border border-rose-500/45 bg-[#091521] text-slate-100 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#1a0c12] border-b border-rose-500/40 flex items-center gap-3">
          <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0" />
          <div>
            <div className="text-[11px] uppercase tracking-wider text-rose-300 font-semibold">
              Rapport d’Accident Maritime{captainName ? ` · Cap. ${captainName}` : ''}
            </div>
            <h2 className="font-display text-xl font-bold text-white">{report.causeTitle}</h2>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 totinav-scroll text-xs sm:text-sm">
          <p className="text-slate-300 leading-relaxed">{report.summary}</p>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-700/70 bg-[#0b1f30] p-3">
              <div className="text-slate-400">Navire / Météo</div>
              <div className="font-semibold text-white mt-0.5">
                {report.boatName} · {report.weatherLevel}
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#0b1f30] p-3">
              <div className="text-slate-400">Cargaison perdue</div>
              <div className="font-mono-tabular font-bold text-rose-300 mt-0.5">
                {report.cargoLostValue.toLocaleString('fr-FR')} HTG
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#0b1f30] p-3">
              <div className="text-slate-400">Frais de remorquage</div>
              <div className="font-mono-tabular font-bold text-amber-300 mt-0.5">
                {report.repairAndTowCost} HTG
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#0b1f30] p-3">
              <div className="text-slate-400">Réputation / Contrats</div>
              <div className="font-mono-tabular font-bold text-slate-200 mt-0.5">
                {report.repDelta} Rép. ({reputation}) · {report.missionsFailedCount} contrat(s) annulé(s)
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-teal-500/35 bg-[#07202b] p-3.5 space-y-1.5 text-xs">
            <div className="font-semibold text-teal-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Conseils du port pour la prochaine traversée
            </div>
            <ul className="list-disc pl-4 space-y-1 text-slate-200">
              {report.preventionAdvice.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>

          <div className="text-[11px] text-slate-400">
            Progression permanente conservée : rangs, médailles, distinctions, ports visités et navires acquis ({totalDistanceNm.toFixed(1)} MN parcourues).
          </div>
        </div>

        <div className="p-4 border-t border-slate-800 bg-[#06121d]">
          <button
            type="button"
            data-start="true"
            onClick={onRestartAtPort}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Anchor className="w-4 h-4" />
            Reprendre la mer à Port-de-Paix
          </button>
        </div>
      </div>
    </div>
  );
};
