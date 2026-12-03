import React, { useRef, useState } from 'react';
import { Anchor, Compass, Edit3, Globe, Map as MapIcon, Play, ShieldCheck, Upload, UserCheck } from 'lucide-react';
import { BOATS_CATALOG } from '../data/boatsData';
import { getCareerLevelForXp } from '../difficulty/careerProgression';
import { getUiDict } from '../i18n/translations';
import { AppLanguage, GraphicsQuality, PlayerCareerState } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';
import { TotinavLogo } from './TotinavLogo';

export type HubTab = 'carriere' | 'missions' | 'bateau' | 'carte' | 'depart';

interface TitleScreenProps {
  career: PlayerCareerState;
  activeBoatName: string;
  quality: GraphicsQuality;
  migrationNotice?: string | null;
  onStart: () => void;
  onOpenHub: (tab: HubTab) => void;
  onSaveProfile: (captainName: string, language: AppLanguage) => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onImportSaveFile: (file: File) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  career,
  activeBoatName,
  quality,
  migrationNotice,
  onStart,
  onOpenHub,
  onSaveProfile,
  onChangeQuality,
  onImportSaveFile,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [editingProfile, setEditingProfile] = useState(!career.profileCreated);
  const [nameInput, setNameInput] = useState(career.captainName || '');
  const [langInput, setLangInput] = useState<AppLanguage>(career.language || 'fr');
  const [nameError, setNameError] = useState<string | null>(null);

  const t = getUiDict(editingProfile ? langInput : career.language);
  const levelDef = getCareerLevelForXp(career.xp ?? 0);

  const handleConfirmProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (cleaned.length < 2) {
      setNameError(
        langInput === 'ht'
          ? 'Tanpri ekri non kapitèn ou (omwen 2 lèt).'
          : 'Veuillez saisir un nom de capitaine (au moins 2 caractères).'
      );
      return;
    }
    setNameError(null);
    onSaveProfile(cleaned, langInput);
    setEditingProfile(false);
  };

  const qualityLabels: Record<GraphicsQuality, string> = {
    bas: t.qualityEco,
    moyen: t.qualityBalanced,
    eleve: t.qualityHigh,
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 overflow-y-auto totinav-scroll pointer-events-none">
      {/* Directional gradient scrim keeping the live 3D Tortuga sea clearly visible */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(105deg, rgba(5, 19, 32, 0.88) 0%, rgba(5, 19, 32, 0.52) 52%, rgba(5, 19, 32, 0.14) 100%)',
        }}
      />

      {/* Top Region: Logo + Welcome + Creator */}
      <div className="relative z-10 max-w-2xl pointer-events-auto">
        <TotinavLogo />
        <h1 className="mt-2.5 font-display text-lg sm:text-xl font-bold text-amber-200 hud-text-shadow">
          {t.welcomeTitle}
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-200/95 max-w-xl leading-relaxed hud-text-shadow">
          {t.welcomeSubtitle}
        </p>
        <div className="mt-1.5 text-[11px] text-sky-200/85">
          {t.creatorCredit} : <span className="font-semibold text-white">ING. Worvensky-Wadson PIERRE</span>
        </div>

        {migrationNotice && (
          <div className="mt-3 rounded-lg border border-teal-400/40 bg-[#072b33]/90 px-3 py-1.5 text-xs text-teal-100">
            {migrationNotice}
          </div>
        )}
      </div>

      {/* Main Profile Creation OR Career Launch Zone */}
      <div className="relative z-10 max-w-xl my-4 pointer-events-auto">
        {editingProfile ? (
          <form
            onSubmit={handleConfirmProfile}
            data-testid="profile-creation-form"
            className="rounded-2xl border border-sky-400/35 bg-[#061826]/95 p-4 sm:p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
                <UserCheck className="w-4 h-4" />
                <span>{career.profileCreated ? t.editProfileBtn : t.profileTitle}</span>
              </div>
              {career.profileCreated && (
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  {t.close}
                </button>
              )}
            </div>

            <div>
              <label htmlFor="captain-name-input" className="block text-xs text-slate-300 mb-1">
                {t.captainLabel}
              </label>
              <input
                id="captain-name-input"
                type="text"
                maxLength={28}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={t.captainPlaceholder}
                className="w-full rounded-xl border border-slate-600 bg-[#04111c] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
              {nameError && <p className="mt-1 text-xs text-rose-400">{nameError}</p>}
            </div>

            <div>
              <div className="text-xs text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-sky-300" />
                <span>{t.languageLabel}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'fr', label: 'Français' },
                    { id: 'ht', label: 'Kreyòl Ayisyen' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLangInput(l.id)}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      langInput === l.id
                        ? 'border-amber-400 bg-amber-500 text-slate-950'
                        : 'border-slate-700 bg-[#0a2236] text-slate-200 hover:bg-[#0e2d47]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-teal-400/25 bg-[#082133] p-3 space-y-1">
              <div className="text-[11px] font-semibold text-teal-300">{t.rulesTitle}</div>
              <ul className="text-[11px] text-slate-300 space-y-0.5 list-disc pl-4">
                <li>{t.rule1}</li>
                <li>{t.rule2}</li>
                <li>{t.rule3}</li>
              </ul>
            </div>

            <button
              type="submit"
              data-testid="create-profile-submit"
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg transition-colors cursor-pointer"
            >
              {career.profileCreated ? t.saveProfileBtn : t.createProfileBtn}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Captain Summary Card */}
            <div className="rounded-2xl border border-sky-400/30 bg-[#061826]/92 p-4 shadow-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-sky-300 uppercase tracking-wider">
                    Niveau {levelDef.level}/15 · {levelDef.title}
                  </div>
                  <div className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <span>{career.captainName}</span>
                    <span className="text-xs font-normal text-amber-300 font-mono-tabular">
                      · {career.gourdes.toLocaleString('fr-FR')} HTG
                    </span>
                  </div>
                  <div className="text-xs text-slate-300">
                    {activeBoatName} · {career.visitedPortIds.length}/32 localités · {career.xp ?? 0} XP
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(career.captainName);
                    setLangInput(career.language || 'fr');
                    setEditingProfile(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 bg-[#0b253a] hover:bg-[#103452] text-xs text-slate-200 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-amber-300" />
                  <span>{t.editProfileBtn}</span>
                </button>
              </div>

              {/* Primary Play & Pre-Departure Controls */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-start="true"
                  onClick={onStart}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm sm:text-base shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  {t.continueCareerBtn}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenHub('depart')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-teal-400/50 bg-[#072636]/95 hover:bg-[#0b374d] text-teal-100 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-teal-300" />
                  {t.preDepartureCheckBtn}
                </button>
              </div>

              {/* 5 Simple Hub Pillars Quick Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1">
                {(
                  [
                    { id: 'carriere', label: t.hubCareer },
                    { id: 'missions', label: t.hubMissions },
                    { id: 'bateau', label: t.hubBoat },
                    { id: 'carte', label: t.hubMap },
                    { id: 'depart', label: t.hubDepart },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenHub(item.id)}
                    className="px-2.5 py-2 rounded-lg border border-sky-400/25 bg-[#092134] hover:bg-[#0f314c] text-slate-100 text-[11px] font-medium text-center transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Graphics Quality Presets (Économique / Équilibré / Élevé) & Save Import */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1 rounded-xl border border-slate-600/60 bg-[#071d2e]/92 p-1">
                <span className="px-2 text-[11px] text-slate-300">{t.qualityLabel} :</span>
                {(['bas', 'moyen', 'eleve'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChangeQuality(q)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      quality === q
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {qualityLabels[q]}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-600/60 bg-[#082236]/90 hover:bg-[#0d304b] text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-teal-300" />
                {t.restoreJson}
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
                onClick={() => onOpenHub('carte')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-400/35 bg-[#082236]/90 hover:bg-[#0d304b] text-sky-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MapIcon className="w-3.5 h-3.5" />
                {t.hubMap}
              </button>

              <PWAInstallButton />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Clean World Summary */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200/85 hud-text-shadow">
        <div className="flex items-center gap-2">
          <Anchor className="w-3.5 h-3.5 text-amber-400" />
          <span>32 Localités (20 Tortue · 12 Grande Terre) · {BOATS_CATALOG.length} Bateaux · 5 Catégories</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-300/90">
          <Compass className="w-3.5 h-3.5 text-sky-300" />
          <span>Z/W Accélérer · Q/D Direction · Espace Freiner · C Caméra · Accostage auto</span>
        </div>
      </div>
    </div>
  );
};
