import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronRight, GraduationCap, X } from 'lucide-react';
import { HudTelemetrySnapshot } from '../engine/SceneManager';
import { getUiDict } from '../i18n/translations';
import { AppLanguage } from '../types/game';

interface TutorialBannerProps {
  language: AppLanguage;
  hud: HudTelemetrySnapshot;
  hasOpenedMapOrHub: boolean;
  onOpenMap: () => void;
  onComplete: () => void;
}

export const TutorialBanner: React.FC<TutorialBannerProps> = ({
  language,
  hud,
  hasOpenedMapOrHub,
  onOpenMap,
  onComplete,
}) => {
  const t = getUiDict(language);
  const [stepIdx, setStepIdx] = useState(0);
  const [isShortViewport, setIsShortViewport] = useState(
    () => typeof window !== 'undefined' && window.innerHeight < 500
  );
  const initialHeadingRef = useRef(hud.headingDeg);
  const hasAcceleratedRef = useRef(false);

  useEffect(() => {
    const onResize = () => setIsShortViewport(window.innerHeight < 500);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const steps = [
    { title: t.tutorialStep1, action: null },
    { title: t.tutorialStep2, action: null },
    { title: t.tutorialStep3, action: null },
    { title: t.tutorialStep4, action: onOpenMap },
    { title: t.tutorialStep5, action: null },
  ];

  useEffect(() => {
    if (stepIdx === 0 && (hud.speedKnots >= 2.5 || Math.abs(hud.throttle) >= 0.18)) {
      hasAcceleratedRef.current = true;
      const timer = window.setTimeout(() => setStepIdx(1), 700);
      return () => window.clearTimeout(timer);
    }
    if (stepIdx === 1) {
      const delta = Math.abs((((hud.headingDeg - initialHeadingRef.current) + 540) % 360) - 180);
      if (delta >= 12) {
        const timer = window.setTimeout(() => setStepIdx(2), 700);
        return () => window.clearTimeout(timer);
      }
    }
    if (stepIdx === 2 && (hud.isBraking || (hasAcceleratedRef.current && hud.speedKnots < 2.2))) {
      const timer = window.setTimeout(() => setStepIdx(3), 700);
      return () => window.clearTimeout(timer);
    }
    if (stepIdx === 3 && hasOpenedMapOrHub) {
      const timer = window.setTimeout(() => setStepIdx(4), 600);
      return () => window.clearTimeout(timer);
    }
    if (stepIdx === 4 && hud.docking?.canDockNow) {
      const timer = window.setTimeout(() => onComplete(), 1200);
      return () => window.clearTimeout(timer);
    }
  }, [stepIdx, hud.speedKnots, hud.throttle, hud.headingDeg, hud.isBraking, hud.docking, hasOpenedMapOrHub, onComplete]);

  const current = steps[stepIdx];

  return (
    <div
      data-testid="tutorial-banner"
      className={`fixed left-1/2 -translate-x-1/2 z-25 rounded-xl border border-teal-400/50 bg-[#051d2b]/95 px-3 py-2 text-xs text-slate-100 shadow-2xl pointer-events-auto ${
        isShortViewport
          ? 'bottom-[54px] w-[340px] max-w-[46vw]'
          : 'bottom-[304px] sm:bottom-32 w-[90vw] max-w-sm md:max-w-md'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-teal-300 font-semibold">
          <GraduationCap className="w-4 h-4 shrink-0" />
          <span>
            {t.tutorialTitle} ({stepIdx + 1}/5)
          </span>
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
        >
          <span>{t.skipTutorial}</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="mt-1 text-xs text-white leading-snug">{current.title}</p>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx < stepIdx ? 'w-4 bg-emerald-400' : idx === stepIdx ? 'w-6 bg-amber-400' : 'w-3 bg-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {current.action && (
            <button
              type="button"
              onClick={current.action}
              className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
            >
              {t.hubMap}
            </button>
          )}
          <button
            type="button"
            onClick={() => (stepIdx >= steps.length - 1 ? onComplete() : setStepIdx((s) => s + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
          >
            {stepIdx >= steps.length - 1 ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t.finishTutorial}</span>
              </>
            ) : (
              <>
                <span>{t.nextStep}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
