import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Wind } from 'lucide-react';
import { PropulsionType } from '../types/game';

interface MobileControlsProps {
  propulsion: PropulsionType;
  onControlChange: (throttle: number, rudder: number, sailTrimDelta: number) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({ propulsion, onControlChange }) => {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointer = useRef<number | null>(null);
  const thrustRef = useRef(0);
  const sailRef = useRef(0);

  const emit = (rudderX: number, joyY: number) => {
    const combinedThrottle = Math.max(-1, Math.min(1, thrustRef.current - joyY));
    onControlChange(combinedThrottle, rudderX, sailRef.current);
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
    emit(dx / maxR, dy / maxR);
  };

  return (
    <div className="fixed inset-x-0 bottom-20 sm:bottom-24 z-20 flex items-end justify-between px-3.5 sm:px-6 pointer-events-none">
      {/* Left Virtual Steering & Throttle Joystick */}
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
            emit(0, 0);
          }
        }}
        onPointerCancel={() => {
          activePointer.current = null;
          setKnob({ x: 0, y: 0 });
          emit(0, 0);
        }}
        className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border border-sky-300/40 bg-[#061b2c]/80 pointer-events-auto touch-none flex items-center justify-center"
        aria-label="Joystick virtuel de direction"
      >
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-amber-300/70 bg-amber-400/25 pointer-events-none" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
        <span className="absolute -bottom-4 text-[10px] text-slate-300 hud-text-shadow">Barre / Gaz</span>
      </div>

      {/* Right Touch Pedals (Accel, Brake/Reverse, Sail Trim) */}
      <div className="flex items-center gap-2 pointer-events-auto">
        {(propulsion === 'sail' || propulsion === 'hybrid') && (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onPointerDown={() => {
                sailRef.current = 1;
                emit(0, 0);
              }}
              onPointerUp={() => {
                sailRef.current = 0;
                emit(0, 0);
              }}
              onPointerLeave={() => {
                sailRef.current = 0;
                emit(0, 0);
              }}
              className="w-12 h-12 rounded-xl border border-teal-400/45 bg-[#072638]/90 text-teal-200 flex flex-col items-center justify-center active:bg-teal-600/40"
              aria-label="Hisser la voile"
            >
              <Wind className="w-4 h-4" />
              <span className="text-[9px]">Voile +</span>
            </button>
            <button
              type="button"
              onPointerDown={() => {
                sailRef.current = -1;
                emit(0, 0);
              }}
              onPointerUp={() => {
                sailRef.current = 0;
                emit(0, 0);
              }}
              onPointerLeave={() => {
                sailRef.current = 0;
                emit(0, 0);
              }}
              className="w-12 h-11 rounded-xl border border-slate-500/45 bg-[#072033]/90 text-slate-200 flex flex-col items-center justify-center active:bg-slate-600/40"
              aria-label="Border moins de voile"
            >
              <span className="text-[10px]">Voile -</span>
            </button>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onPointerDown={() => {
              thrustRef.current = 1;
              emit(0, 0);
            }}
            onPointerUp={() => {
              thrustRef.current = 0;
              emit(0, 0);
            }}
            onPointerLeave={() => {
              thrustRef.current = 0;
              emit(0, 0);
            }}
            className="w-14 h-14 rounded-xl border border-amber-400/50 bg-[#082236]/90 text-amber-300 flex flex-col items-center justify-center active:bg-amber-500/30"
            aria-label="Accélérer"
          >
            <ChevronUp className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Avancer</span>
          </button>
          <button
            type="button"
            onPointerDown={() => {
              thrustRef.current = -1;
              emit(0, 0);
            }}
            onPointerUp={() => {
              thrustRef.current = 0;
              emit(0, 0);
            }}
            onPointerLeave={() => {
              thrustRef.current = 0;
              emit(0, 0);
            }}
            className="w-14 h-12 rounded-xl border border-slate-500/50 bg-[#082236]/90 text-slate-200 flex flex-col items-center justify-center active:bg-slate-600/40"
            aria-label="Freiner ou marche arrière"
          >
            <ChevronDown className="w-5 h-5" />
            <span className="text-[10px]">Frein</span>
          </button>
        </div>
      </div>
    </div>
  );
};
