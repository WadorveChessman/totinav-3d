import React from 'react';

interface TotinavLogoProps {
  compact?: boolean;
}

export const TotinavLogo: React.FC<TotinavLogoProps> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="flex items-center gap-2.5 shrink-0">
        <svg viewBox="0 0 64 64" className="w-8 h-8 shrink-0" aria-hidden="true">
          <circle cx="32" cy="32" r="29" fill="#071e31" stroke="#f59e0b" strokeWidth="2.5" />
          <path d="M16 36 Q24 27 32 28 Q40 27 48 36 Z" fill="#0f766e" />
          <path d="M32 13 L32 35 L43 32 Z" fill="#f8fafc" />
          <path d="M30 18 L30 34 L21 33 Z" fill="#bae6fd" />
          <path d="M19 37 L45 37 L41 42 L23 42 Z" fill="#d97706" />
          <path d="M14 47 Q23 43 32 47 T50 47" fill="none" stroke="#2dd4bf" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <span className="font-display text-base font-bold tracking-wide text-slate-50 whitespace-nowrap">
          TÒTINAV 6.6.6
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 112 112" className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 drop-shadow-lg" aria-hidden="true">
        <defs>
          <linearGradient id="totinav-crest-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#071e31" />
            <stop offset="100%" stopColor="#0e4f68" />
          </linearGradient>
        </defs>
        <circle cx="56" cy="56" r="52" fill="url(#totinav-crest-bg)" stroke="#f59e0b" strokeWidth="3" />
        <circle cx="56" cy="56" r="45" fill="none" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.65" />
        <circle cx="56" cy="37" r="11" fill="#fbbf24" opacity="0.9" />
        <path d="M26 62 Q41 48 56 49 Q71 48 86 62 Z" fill="#0f766e" />
        <path d="M56 22 L56 59 L76 54 Z" fill="#f8fafc" />
        <path d="M54 30 L54 58 L38 56 Z" fill="#bae6fd" />
        <path d="M34 61 L78 61 L71 70 L41 70 Z" fill="#d97706" />
        <path d="M22 76 Q34 70 46 76 T70 76 T90 76" fill="none" stroke="#2dd4bf" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M28 85 Q40 80 52 85 T76 85" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
      </svg>
      <div>
        <div className="text-xs font-medium tracking-wide text-amber-300">
          Wout Lanmè Tòti a
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white hud-text-shadow">
          TÒTINAV 6.6.6
        </h1>
        <p className="text-sm text-sky-100/90 mt-1">
          Simulation Maritime 3D · Île de la Tortue &amp; Nord-Ouest d’Haïti
        </p>
      </div>
    </div>
  );
};
