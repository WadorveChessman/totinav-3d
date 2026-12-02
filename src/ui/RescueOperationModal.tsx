import React from 'react';
import { Anchor, LifeBuoy, Wrench, X } from 'lucide-react';
import { getAvailableRescueMethods } from '../rescue/rescueMissionManager';
import { DistressEvent } from '../types/game';

interface RescueOperationModalProps {
  event: DistressEvent;
  repairKits: number;
  onSelectMethod: (method: 'remorquage' | 'evacuation' | 'mecanique') => void;
  onClose: () => void;
}

export const RescueOperationModal: React.FC<RescueOperationModalProps> = ({
  event,
  repairKits,
  onSelectMethod,
  onClose,
}) => {
  const methods = getAvailableRescueMethods(event);

  return (
    <div
      data-testid="rescue-operation-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-amber-400/50 bg-[#071a2b] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#051422] border-b border-slate-700/70">
          <div className="flex items-center gap-2.5">
            <LifeBuoy className="w-5 h-5 text-rose-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Opération de Sauvetage sur Zone
              </h2>
              <div className="text-xs text-slate-400">
                {event.vesselName} · {event.peopleOnBoard} pers. · Coque {Math.round(event.vesselHullPct)}%
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de sauvetage"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-slate-300 leading-relaxed">
            Vous êtes à portée de manœuvre de <strong>{event.vesselName}</strong> ({event.title}). Choisissez la méthode de sauvetage adaptée :
          </p>

          {methods.map((opt) => {
            const Icon = opt.id === 'remorquage' ? Anchor : opt.id === 'mecanique' ? Wrench : LifeBuoy;
            const needsKit = opt.id === 'mecanique' && repairKits <= 0;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={needsKit}
                onClick={() => onSelectMethod(opt.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors flex items-start gap-3 ${
                  needsKit
                    ? 'border-slate-700 bg-slate-900/50 opacity-60 cursor-not-allowed'
                    : 'border-sky-400/40 bg-[#0b2338] hover:bg-[#11314d] cursor-pointer'
                }`}
              >
                <Icon className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-sm text-white flex items-center gap-2">
                    <span>{opt.label}</span>
                    {opt.id === 'mecanique' && (
                      <span className="text-[11px] font-mono-tabular text-teal-300">
                        (Kits restants : {repairKits})
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">{opt.description}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
