import React, { useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronUp, OctagonAlert, Pause, Wind } from 'lucide-react';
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
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  propulsion,
  onControlChange,
  onCycleCamera,
  onOpenPause,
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

  return (
    <div
      data-testid="mobile-touch-controls"
      className="fixed inset-x-0 bottom-16 sm:bottom-20 z-20 flex items-end justify-between px-3 sm:px-6 pointer-events-none"
    >
      {/* Left Virtual Steering Joystick + Quick Camera/Pause */}
      <div className="flex flex-col items-start gap-2 pointer-events-auto">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCycleCamera}
            aria-label="Changer la caméra"
            className="h-11 px-2.5 rounded-xl border border-sky-400/45 bg-[#061b2c]/90 text-sky-100 inline-flex items-center gap-1.5 text-[11px] font-semibold active:bg-sky-700/60 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-sky-300" />
            <span>Caméra</span>
          </button>
          <button
            type="button"
            onClick={onOpenPause}
            aria-label="Mettre le jeu en pause"
            className="h-11 px-2.5 rounded-xl border border-slate-500/50 bg-[#061b2c]/90 text-slate-100 inline-flex items-center gap-1.5 text-[11px] font-semibold active:bg-slate-700/60 cursor-pointer"
          >
            <Pause className="w-4 h-4 text-amber-300" />
            <span>Pause</span>
          </button>
        </div>

        <div
          ref={padRef}
          onPointerDown={(e) => {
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
            if (activePointer.current === e.pointerId) {
              activePointer.current = null;
              setKnob({ x: 0, y: 0 });
              rudderRef.current = 0;
              joyYRef.current = 0;
              emit();
            }
          }}
          onPointerCancel={() => {
            activePointer.current = null;
            setKnob({ x: 0, y: 0 });
            rudderRef.current = 0;
            joyYRef.current = 0;
            emit();
          }}
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-sky-300/45 bg-[#061b2c]/80 touch-none flex items-center justify-center"
          aria-label="Joystick virtuel de direction"
        >
          <div
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-amber-300/80 bg-amber-400/30 pointer-events-none"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
          <span className="absolute -bottom-4 text-[10px] text-slate-200 hud-text-shadow">Direction</span>
        </div>
      </div>

      {/* Right Touch Pedals (Sail Controls when sailboat/hybrid + Accelerate, Reverse, Brake) */}
      <div className="flex items-end gap-1.5 sm:gap-2 pointer-events-auto">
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

        <div className="flex flex-col gap-1.5">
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
            className="w-16 h-13 rounded-xl border border-amber-400/60 bg-[#082236]/92 text-amber-300 flex flex-col items-center justify-center active:bg-amber-500/35 cursor-pointer"
            aria-label="Accélérer"
          >
            <ChevronUp className="w-5 h-5" />
            <span className="text-[10px] font-bold tracking-tight">Accélérer</span>
          </button>
          <div className="flex gap-1.5">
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
              className="w-14 h-12 rounded-xl border border-slate-400/50 bg-[#082236]/92 text-slate-200 flex flex-col items-center justify-center active:bg-slate-600/40 cursor-pointer"
              aria-label="Ralentir et marche arrière"
            >
              <ChevronDown className="w-4 h-4" />
              <span className="text-[9px] font-semibold">Arrière</span>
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
              className="w-14 h-12 rounded-xl border border-rose-400/55 bg-rose-950/85 text-rose-200 flex flex-col items-center justify-center active:bg-rose-600/40 cursor-pointer"
              aria-label="Freinage progressif"
            >
              <OctagonAlert className="w-4 h-4" />
              <span className="text-[9px] font-bold">Frein</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
