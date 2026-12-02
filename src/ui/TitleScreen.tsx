import React, { useRef } from 'react';
import { Anchor, BookOpen, Play, Upload } from 'lucide-react';
import { GraphicsQuality } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';
import { TotinavLogo } from './TotinavLogo';

interface TitleScreenProps {
  captainName: string;
  gourdes: number;
  activeBoatName: string;
  quality: GraphicsQuality;
  migrationNotice?: string | null;
  onStart: () => void;
  onOpenPassport: () => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onImportSaveFile: (file: File) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  captainName,
  gourdes,
  activeBoatName,
  quality,
  migrationNotice,
  onStart,
  onOpenPassport,
  onChangeQuality,
  onImportSaveFile,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-10 pointer-events-none">
      {/* Subtle directional gradient scrim over top-left only so the live 3D ocean & boats stay vivid */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(105deg, rgba(5, 19, 32, 0.84) 0%, rgba(5, 19, 32, 0.45) 45%, rgba(5, 19, 32, 0.08) 100%)',
        }}
      />

      {/* Top Region: Official Logo Lockup & Creator Signature */}
      <div className="relative z-10 max-w-xl pointer-events-auto">
        <TotinavLogo />

        <p className="mt-4 font-display italic text-base sm:text-lg text-amber-200/95 hud-text-shadow">
          « Chak vwayaj gen yon istwa, chak kapitèn gen yon misyon. »
        </p>

        <div className="mt-2 text-xs text-sky-200/80">
          Un jeu développé par <span className="font-semibold text-white">ING. Worvensky-Wadson PIERRE</span>
        </div>

        {migrationNotice && (
          <div className="mt-4 rounded-lg border border-teal-400/40 bg-[#072b33]/90 px-3.5 py-2 text-xs text-teal-100">
            {migrationNotice}
          </div>
        )}
      </div>

      {/* Middle-Left Primary Action Zone */}
      <div className="relative z-10 max-w-md my-auto pointer-events-auto">
        <div className="mb-4 text-xs text-slate-200/90 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Capitaine : <strong className="text-white">{captainName}</strong></span>
          <span aria-hidden="true">·</span>
          <span>Navire : <strong className="text-sky-200">{activeBoatName}</strong></span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular text-amber-300">{gourdes.toLocaleString('fr-FR')} HTG</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-base shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            Prendre la Mer
          </button>

          <button
            type="button"
            onClick={onOpenPassport}
            className="inline-flex items-center gap-2 px-4 py-3.5 rounded-xl border border-sky-300/30 bg-[#082236]/90 hover:bg-[#0d304b] text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-sky-300" />
            Passeport &amp; Flotte
          </button>
        </div>

        {/* Graphics Quality & Save Import Row */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-600/50 bg-[#071d2e]/90 p-1">
            <span className="px-2 text-[11px] text-slate-300">Qualité 3D :</span>
            {(['bas', 'moyen', 'eleve'] as GraphicsQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChangeQuality(q)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  quality === q
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {q === 'bas' ? 'Bas' : q === 'moyen' ? 'Moyen' : 'Élevé'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-600/60 bg-[#082236]/85 hover:bg-[#0d304b] text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-teal-300" />
            Restaurer JSON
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

          <PWAInstallButton />
        </div>
      </div>

      {/* Bottom Clean Control Hint */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-200/85 hud-text-shadow">
        <div className="flex items-center gap-2">
          <Anchor className="w-3.5 h-3.5 text-amber-400" />
          <span>12 Localités · 13 Bateaux · Wildin, Willy, Dieudius &amp; SuperStars en mer dès maintenant</span>
        </div>
        <div className="text-slate-300/80">
          Z/W Accélérer · Q/D Direction · E Accoster · C Caméra · P Pause
        </div>
      </div>
    </div>
  );
};
