import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Shirt, LogOut, MessageSquareText, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { firebaseSignOut } from '@/lib/firebase';
import { resolveExclusiveGroup } from '@/lib/characters';
import FeedbackDashboardModal from '@/components/ui/FeedbackDashboardModal';

export default function Lobby() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  const exclusiveGroup = resolveExclusiveGroup(user?.email, user?.exclusive_role);
  const roleLabel =
    exclusiveGroup?.badgeLabel === 'Founder'
      ? 'Founder'
      : exclusiveGroup?.badgeLabel === 'Co-Founder'
      ? 'Co-Founder'
      : 'Explorer';
  const canViewFeedback = roleLabel === 'Founder' || roleLabel === 'Co-Founder';

  function enterWorld(pickCharacter = false) {
    if (pickCharacter) sessionStorage.setItem('nw_pick_character', '1');
    else sessionStorage.removeItem('nw_pick_character');
    navigate('/world');
  }

  async function handleFullSignOut() {
    setSigningOut(true);
    try {
      await firebaseSignOut();
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      } catch {
        // ignore on Firebase-only hosting
      }
      logout();
      navigate('/login');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-[100dvh] w-full relative overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_#1e3a5f_0%,_#0b1526_50%,_#070b14_100%)] text-white flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#d4a373]/16 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 w-80 h-80 rounded-full bg-emerald-500/12 blur-3xl" />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#d4a373]/30 bg-slate-950/78 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.55)] p-7 sm:p-8 space-y-6 text-center">
        {/* Brand mark */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 bg-gradient-to-br from-[#d4a373] to-[#9b6b3e] rounded-2xl shadow-lg flex items-center justify-center text-slate-950 font-black text-2xl">
            S
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-[#f8f5ef]">
              You left The Solarium
            </h1>
            <p className="text-xs text-slate-400">
              You&apos;re still signed in — jump right back in anytime without logging in again.
            </p>
          </div>
        </div>

        {/* Signed-in Google Account Card */}
        <div className="px-4 py-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3 text-left">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-white truncate">
                {user?.display_name || 'Explorer'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  roleLabel === 'Founder'
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-400/35'
                    : roleLabel === 'Co-Founder'
                    ? 'bg-sky-400/20 text-sky-200 border border-sky-400/35'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                {roleLabel}
              </span>
            </div>
            {user?.email && (
              <div className="text-[11px] text-slate-400 truncate mt-0.5">{user.email}</div>
            )}
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-medium text-emerald-200 shrink-0">
            <Sparkles className="w-2.5 h-2.5" /> Ready
          </span>
        </div>

        {/* Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => enterWorld(false)}
            className="w-full h-12 rounded-2xl bg-[#d4a373] hover:bg-[#e2b486] active:scale-[0.98] text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            Enter World
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => enterWorld(true)}
              className="h-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition"
            >
              <Shirt className="w-3.5 h-3.5" />
              Change Character
            </button>

            {canViewFeedback && (
              <button
                type="button"
                onClick={() => setShowFeedback(true)}
                className="h-10 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-xs font-medium text-amber-200 flex items-center justify-center gap-1.5 transition"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                View Feedback
              </button>
            )}
          </div>
        </div>

        {/* Optional full sign-out (only when switching Google accounts) */}
        <div className="pt-2 border-t border-white/10 flex items-center justify-center">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleFullSignOut()}
            className="text-xs text-slate-400 hover:text-rose-300 inline-flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            {signingOut ? 'Signing out…' : 'Sign out of Google account'}
          </button>
        </div>
      </div>

      {showFeedback && canViewFeedback && (
        <FeedbackDashboardModal onClose={() => setShowFeedback(false)} />
      )}
    </div>
  );
}
