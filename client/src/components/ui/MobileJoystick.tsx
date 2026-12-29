import { useEffect, useRef, useState } from 'react';

/**
 * Translucent glassmorphic thumb joystick for mobile/touch users.
 * Dispatches `nw-joystick` ({ x, y, active }) with zero React overhead in World3D!
 */
export default function MobileJoystick() {
  const padRef = useRef<HTMLDivElement | null>(null);
  const touchIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const MAX_RADIUS = 38;

  const emit = (x: number, y: number, isActive: boolean) => {
    window.dispatchEvent(new CustomEvent('nw-joystick', { detail: { x, y, active: isActive } }));
  };

  useEffect(() => {
    return () => {
      emit(0, 0, false);
    };
  }, []);

  const updateFromClient = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setKnob({ x: kx, y: ky });
    // Normalized (-1..1): x right+, y forward+ (up on screen is negative dy)
    emit(kx / MAX_RADIUS, -ky / MAX_RADIUS, true);
  };

  const reset = () => {
    touchIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    emit(0, 0, false);
  };

  return (
    <div
      ref={padRef}
      aria-label="Move joystick"
      style={{
        touchAction: 'none',
        bottom: 'max(78px, calc(env(safe-area-inset-bottom) + 68px))',
        left: 'max(16px, env(safe-area-inset-left))',
      }}
      onTouchStart={(e) => {
        if (touchIdRef.current !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        e.stopPropagation();
        touchIdRef.current = t.identifier;
        setActive(true);
        updateFromClient(t.clientX, t.clientY);
      }}
      onTouchMove={(e) => {
        if (touchIdRef.current === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === touchIdRef.current) {
            e.stopPropagation();
            updateFromClient(t.clientX, t.clientY);
            break;
          }
        }
      }}
      onTouchEnd={(e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === touchIdRef.current) {
            e.stopPropagation();
            reset();
            break;
          }
        }
      }}
      onTouchCancel={reset}
      className={`fixed z-20 w-[108px] h-[108px] rounded-full border backdrop-blur-md flex items-center justify-center select-none pointer-events-auto transition-opacity ${
        active
          ? 'border-[#d4a373]/70 bg-slate-950/45 opacity-95'
          : 'border-white/25 bg-slate-950/28 opacity-75'
      }`}
    >
      <div className="absolute inset-2 rounded-full border border-white/10 pointer-events-none" />
      <div
        className={`w-11 h-11 rounded-full shadow-lg border transition-colors pointer-events-none ${
          active
            ? 'bg-[#d4a373]/90 border-[#fef3c7]/80'
            : 'bg-white/30 border-white/50'
        }`}
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px)`,
        }}
      />
    </div>
  );
}
