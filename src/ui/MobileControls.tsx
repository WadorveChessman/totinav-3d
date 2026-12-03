import React, { useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronUp, Map as MapIcon, OctagonAlert, Pause, Wind } from 'lucide-react';
import { PropulsionType } from '../types/game';

interface MobileControlsProps {
  propulsion: PropulsionType;
  onControlChange: (
    throttle: number,
    rudder: number,
    sailTrimDelta: number,
    brake?: boolean,
    sailSheetDelta?: number
  ) => void;
  onCycleCamera: () => void;
  onOpenPause: () => void;
  onOpenMap: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  propulsion,
  onControlChange,
  onCycleCamera,
  onOpenPause,
  onOpenMap,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointer = useRef<number | null>(null);
  const thrustRef = useRef(0);
  const rudderRef = useRef(0);
  const joyYRef = useRef(0);
  const sailRef = useRef(0);
  const sheetRef = useRef(0);
  const brakeRef = useRef(false);

  const emit = () => {
    const combinedThrottle = Math.max(-1, Math.min(1, thrustRef.current - joyYRef.current));
    onControlChange(
      combinedThrottle,
      rudderRef.current,
      sailRef.current,
      brakeRef.current,
      sheetRef.current
    );
  };

  const updateStick = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    rudderRef.current = dx / maxR;
    joyYRef.current = dy / maxR;
    emit();
  };

  const resetStick = () => {
    activePointer.current = null;
    setKnob({ x: 0, y: 0 });
    rudderRef.current = 0;
    joyYRef.current = 0;
    emit();
  };

  return (
    <div
      data-testid="mobile-touch-controls"
      className="fixed inset-x-0 bottom-[66px] sm:bottom-3 z-20 flex items-end justify-between px-3 sm:px-5 pointer-events-none"
    >
      {/* Left Virtual Steering Joystick + Quick Map / Camera / Pause */}
      <div className="flex flex-col items-start gap-2 pointer-events-auto">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMap}
            aria-label="Ouvrir la carte maritime"
            className="h-10 sm:h-11 px-2.5 rounded-xl border border-teal-400/50 bg-[#061b2c]/92 text-teal-200 inline-flex items-center gap-1 text-[11px] font-semibold active:bg-teal-700/50 cursor-pointer"
          >
            <MapIcon className="w-4 h-4" />
            <span>Carte</span>
          </button>
          <button
            type="button"
            onClick={onCycleCamera}
            aria-label="Changer la caméra"
            className="h-10 sm:h-11 px-2.5 rounded-xl border border-sky-400/45 bg-[#061b2c]/92 text-sky-100 inline-flex items-center gap-1 text-[11px] font-semibold active:bg-sky-700/60 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-sky-300" />
            <span>Cam</span>
          </button>
          <button
            type="button"
            onClick={onOpenPause}
            aria-label="Mettre le jeu en pause"
            className="h-10 sm:h-11 px-2.5 rounded-xl border border-slate-500/50 bg-[#061b2c]/92 text-slate-100 inline-flex items-center gap-1 text-[11px] font-semibold active:bg-slate-700/60 cursor-pointer"
          >
            <Pause className="w-4 h-4 text-amber-300" />
          </button>
        </div>

        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            activePointer.current = e.pointerId;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activePointer.current === e.pointerId) {
              updateStick(e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => {
            if (activePointer.current === e.pointerId) resetStick();
          }}
          onPointerCancel={resetStick}
          className="relative w-28 h-28 rounded-full border-2 border-sky-300/55 bg-[#061b2c]/82 touch-none flex items-center justify-center shadow-lg"
          aria-label="Joystick virtuel de direction"
        >
          {/* Crosshair directional cues */}
          <div className="absolute inset-3 rounded-full border border-sky-400/20 pointer-events-none" />
          <div
            className="w-12 h-12 rounded-full border-2 border-amber-300/85 bg-amber-400/35 pointer-events-none transition-transform duration-75"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
          <span className="absolute bottom-1 text-[9px] font-medium text-sky-200/80 pointer-events-none">
            Cap
          </span>
        </div>
      </div>

      {/* Right Well-Spaced Thumb Pedals */}
      <div className="flex items-end gap-2 pointer-events-auto">
        {(propulsion === 'sail' || propulsion === 'hybrid') && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onPointerDown={() => {
                sailRef.current = 1;
                emit();
              }}
              onPointerUp={() => {
                sailRef.current = 0;
                emit();
              }}
              onPointerLeave={() => {
                sailRef.current = 0;
                emit();
              }}
              className="w-12 h-12 rounded-xl border border-teal-400/50 bg-[#072638]/92 text-teal-200 flex flex-col items-center justify-center active:bg-teal-600/40 cursor-pointer"
              aria-label="Augmenter la voilure"
            >
              <Wind className="w-3.5 h-3.5" />
              <span className="text-[9px] font-semibold">Voile +</span>
            </button>
            <button
              type="button"
              onPointerDown={() => {
                sheetRef.current = 1;
                emit();
              }}
              onPointerUp={() => {
                sheetRef.current = 0;
                emit();
              }}
              onPointerLeave={() => {
                sheetRef.current = 0;
                emit();
              }}
              className="w-12 h-12 rounded-xl border border-sky-400/45 bg-[#072638]/92 text-sky-200 flex flex-col items-center justify-center active:bg-sky-600/40 cursor-pointer"
              aria-label="Border la voile"
            >
              <span className="text-[10px] font-semibold">Border</span>
            </button>
            <button
              type="button"
              onPointerDown={() => {
                sailRef.current = -1;
                emit();
              }}
              onPointerUp={() => {
                sailRef.current = 0;
                emit();
              }}
              onPointerLeave={() => {
                sailRef.current = 0;
                emit();
              }}
              className="w-12 h-12 rounded-xl border border-slate-500/50 bg-[#072033]/92 text-slate-200 flex flex-col items-center justify-center active:bg-slate-600/40 cursor-pointer"
              aria-label="Réduire la voilure"
            >
              <span className="text-[9px] font-semibold">Voile -</span>
            </button>
            <button
              type="button"
              onPointerDown={() => {
                sheetRef.current = -1;
                emit();
              }}
              onPointerUp={() => {
                sheetRef.current = 0;
                emit();
              }}
              onPointerLeave={() => {
                sheetRef.current = 0;
                emit();
              }}
              className="w-12 h-12 rounded-xl border border-slate-500/50 bg-[#072033]/92 text-slate-200 flex flex-col items-center justify-center active:bg-slate-600/40 cursor-pointer"
              aria-label="Choquer la voile"
            >
              <span className="text-[10px] font-semibold">Choquer</span>
            </button>
          </div>
        )}

        <div className="flex flex-col items-end gap-2">
          <button
            type="button"
            onPointerDown={() => {
              thrustRef.current = 1;
              emit();
            }}
            onPointerUp={() => {
              thrustRef.current = 0;
              emit();
            }}
            onPointerLeave={() => {
              thrustRef.current = 0;
              emit();
            }}
            className="w-24 h-14 rounded-2xl border-2 border-amber-400/70 bg-[#082236]/92 text-amber-300 flex flex-col items-center justify-center active:bg-amber-500/35 shadow-lg cursor-pointer"
            aria-label="Accélérer"
          >
            <ChevronUp className="w-5 h-5" />
            <span className="text-[11px] font-bold tracking-tight">Accélérer</span>
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onPointerDown={() => {
                thrustRef.current = -1;
                emit();
              }}
              onPointerUp={() => {
                thrustRef.current = 0;
                emit();
              }}
              onPointerLeave={() => {
                thrustRef.current = 0;
                emit();
              }}
              className="w-16 h-12 rounded-xl border border-slate-400/55 bg-[#082236]/92 text-slate-200 flex flex-col items-center justify-center active:bg-slate-600/40 cursor-pointer"
              aria-label="Ralentir et marche arrière"
            >
              <ChevronDown className="w-4 h-4" />
              <span className="text-[10px] font-semibold">Arrière</span>
            </button>
            <button
              type="button"
              onPointerDown={() => {
                brakeRef.current = true;
                emit();
              }}
              onPointerUp={() => {
                brakeRef.current = false;
                emit();
              }}
              onPointerLeave={() => {
                brakeRef.current = false;
                emit();
              }}
              className="w-16 h-12 rounded-xl border border-rose-400/60 bg-rose-950/88 text-rose-200 flex flex-col items-center justify-center active:bg-rose-600/40 cursor-pointer"
              aria-label="Freinage progressif"
            >
              <OctagonAlert className="w-4 h-4" />
              <span className="text-[10px] font-bold">Frein</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
