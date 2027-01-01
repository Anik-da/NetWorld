import { useEffect, useState } from 'react';
import { Lock, LogOut, Clock, Sparkles } from 'lucide-react';
import { firebaseSignOut } from '@/lib/firebase';
import { useStore } from '@/lib/store';

// Strictly locks NetWorld for normal Explorers until 8:25 PM IST on Jan 1, 2027.
// Founders & Co-Founders bypass this automatically for final testing!
export const PRELAUNCH_UNLOCK_AT_MS = new Date('2027-01-01T20:25:00+05:30').getTime();

export function isPreLaunchLockedForRole(roleLabel: string | undefined): boolean {
  if (roleLabel === 'Founder' || roleLabel === 'Co-Founder') return false;
  return Date.now() < PRELAUNCH_UNLOCK_AT_MS;
}

function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function PreLaunchLockScreen({ onUnlocked }: { onUnlocked?: () => void }) {
  const { user, clearAuth } = useStore();
  const [now, setNow] = useState(Date.now());
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= PRELAUNCH_UNLOCK_AT_MS) {
        window.clearInterval(id);
        onUnlocked?.();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [onUnlocked]);

  const remaining = Math.max(0, PRELAUNCH_UNLOCK_AT_MS - now);

  async function handleSwitchAccount() {
    setSigningOut(true);
    try {
      await firebaseSignOut();
    } catch {
      // ignore
    }
    clearAuth();
    window.location.href = '/login';
  }

  return (
    <div className="min-h-[100dvh] w-full relative overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_#1e3a5f_0%,_#0b1526_50%,_#070b14_100%)] text-white flex items-center justify-center p-4">
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#d4a373]/16 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 w-80 h-80 rounded-full bg-purple-500/14 blur-3xl" />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#d4a373]/35 bg-slate-950/85 backdrop-blur-2xl shadow-2xl p-8 text-center space-y-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-[#d4a373]/18 border border-[#d4a373]/45 flex items-center justify-center">
            <Lock className="w-7 h-7 text-[#f3d4aa]" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/35 text-[11px] font-semibold text-amber-200">
            <Sparkles className="w-3 h-3" /> NetWorld Pre-Launch 2027
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f8f5ef]">
            Doors Open at 8:25 PM Today
          </h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            Our team is doing final checks before tonight&apos;s <b className="text-white">8:30 PM</b> launch!
            This page unlocks automatically when doors open.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
          <div className="text-[10px] uppercase tracking-widest text-slate-400 flex items-center justify-center gap-1.5">
            <Clock className="w-3 h-3 text-[#d4a373]" /> Opening In
          </div>
          <div className="text-4xl font-mono font-extrabold text-[#f3d4aa] tracking-wider">
            {formatCountdown(remaining)}
          </div>
          <div className="text-[11px] text-slate-400">
            Doors: 8:25 PM IST · Event Starts: 8:30 PM IST
          </div>
        </div>

        {user?.email && (
          <div className="text-[11px] text-slate-400">
            Signed in as <span className="text-slate-200 font-medium">{user.email}</span>
          </div>
        )}

        <button
          type="button"
          disabled={signingOut}
          onClick={() => void handleSwitchAccount()}
          className="w-full h-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
        >
          <LogOut className="w-3.5 h-3.5" />
          {signingOut ? 'Signing out…' : 'Switch Google Account (Founder / Co-Founder)'}
        </button>
      </div>
    </div>
  );
}
