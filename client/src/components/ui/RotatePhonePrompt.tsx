import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

const DISMISS_KEY = 'nw_rotate_prompt_dismissed';

function isMobilePortrait(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isPhoneUA = /Android|iPhone|iPod|Mobile/i.test(ua);
  const isCoarseSmall =
    window.matchMedia('(hover: none) and (pointer: coarse)').matches &&
    Math.min(window.innerWidth, window.innerHeight) < 768;
  if (!isPhoneUA && !isCoarseSmall) return false;
  return window.innerHeight > window.innerWidth;
}

export default function RotatePhonePrompt() {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [portrait, setPortrait] = useState<boolean>(isMobilePortrait);

  useEffect(() => {
    const update = () => setPortrait(isMobilePortrait());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  if (dismissed || !portrait) return null;

  function handleDismiss() {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setDismissed(true);
  }

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/88 backdrop-blur-lg flex items-center justify-center p-5 pointer-events-auto">
      <style>{`
        @keyframes nwRotatePhone {
          0%, 18% { transform: rotate(0deg); }
          48%, 72% { transform: rotate(-90deg); }
          92%, 100% { transform: rotate(0deg); }
        }
        .nw-rotate-phone-icon {
          animation: nwRotatePhone 2.4s ease-in-out infinite;
        }
      `}</style>
      <div className="w-full max-w-xs rounded-3xl border border-[#d4a373]/40 bg-[#0c1220]/95 shadow-2xl p-6 text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#d4a373]/15 border border-[#d4a373]/35 flex items-center justify-center">
          <Smartphone className="w-8 h-8 text-[#e6be82] nw-rotate-phone-icon" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-[#f8f5ef]">Rotate your phone</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Turn your phone sideways into <span className="text-[#e6be82] font-semibold">landscape mode</span> for the best 3D view, bigger screen, and smoother controls.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="w-full py-2.5 px-4 rounded-xl bg-[#d4a373] hover:bg-[#e2b486] text-slate-950 text-xs font-bold transition active:scale-[0.98]"
        >
          Continue anyway
        </button>
      </div>
    </div>
  );
}
