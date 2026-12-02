import React from 'react';
import { BookOpen, Home, Play, Sun, CloudRain } from 'lucide-react';
import { GraphicsQuality, WeatherLevel } from '../types/game';

interface PauseModalProps {
  quality: GraphicsQuality;
  weatherLevel: WeatherLevel;
  timeOfDayHours: number;
  onResume: () => void;
  onOpenPassport: () => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onChangeWeather: (w: WeatherLevel) => void;
  onChangeTimeOfDay: (h: number) => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  quality,
  weatherLevel,
  timeOfDayHours,
  onResume,
  onOpenPassport,
  onChangeQuality,
  onChangeWeather,
  onChangeTimeOfDay,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-2xl border border-sky-400/30 bg-[#071a2b] p-6 text-slate-100 shadow-2xl space-y-5">
        <div>
          <div className="text-xs text-amber-300">TÒTINAV 6.6.6</div>
          <h2 className="font-display text-2xl font-bold text-white">Navigation en Pause</h2>
        </div>

        {/* Graphics Quality */}
        <div>
          <div className="text-xs text-slate-400 mb-1.5">Qualité Graphique 3D</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['bas', 'moyen', 'eleve'] as GraphicsQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChangeQuality(q)}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  quality === q ? 'bg-sky-500 text-slate-950' : 'bg-[#0b2338] text-slate-200 hover:bg-[#10304c]'
                }`}
              >
                {q === 'bas' ? 'Bas (Mobile)' : q === 'moyen' ? 'Moyen' : 'Élevé'}
              </button>
            ))}
          </div>
        </div>

        {/* Weather Forecast Selector */}
        <div>
          <div className="text-xs text-slate-400 mb-1.5 flex items-center gap-1.5">
            <CloudRain className="w-3.5 h-3.5 text-sky-300" />
            Conditions Météo
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['FAVORABLE', 'VARIABLE', 'DÉFAVORABLE', 'DANGEREUX'] as WeatherLevel[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onChangeWeather(w)}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  weatherLevel === w ? 'bg-amber-500 text-slate-950' : 'bg-[#0b2338] text-slate-200 hover:bg-[#10304c]'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {/* Time of Day Selector */}
        <div>
          <div className="text-xs text-slate-400 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-300" />
              Heure du cycle Jour / Nuit
            </span>
            <span className="font-mono-tabular text-sky-200">{Math.floor(timeOfDayHours)}:00</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { label: 'Aube', h: 6.3 },
              { label: 'Midi', h: 12.2 },
              { label: 'Crépuscule', h: 18.2 },
              { label: 'Nuit', h: 23.0 },
            ].map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => onChangeTimeOfDay(t.h)}
                className="py-1.5 rounded-lg bg-[#0b2338] hover:bg-[#10304c] text-xs text-slate-200 cursor-pointer"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 space-y-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            Reprendre la navigation
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenPassport}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0b2338] hover:bg-[#113350] text-slate-100 text-xs font-medium cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-sky-300" />
              Passeport &amp; Sauvegarde
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0b2338] hover:bg-[#113350] text-slate-100 text-xs font-medium cursor-pointer"
            >
              <Home className="w-4 h-4 text-slate-300" />
              Menu Principal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
