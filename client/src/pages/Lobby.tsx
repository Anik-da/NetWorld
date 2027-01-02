import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Shirt, LogOut, MessageSquareText, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { firebaseSignOut } from '@/lib/firebase';
import { resolveExclusiveGroup } from '@/lib/characters';
import LoginStage3D from '@/components/3d/LoginStage3D';
import FeedbackDashboardModal from '@/components/ui/FeedbackDashboardModal';
import RotatePhonePrompt from '@/components/ui/RotatePhonePrompt';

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
    <div className="min-h-screen w-full relative overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_#1e3a5f_0%,_#0b1526_48%,_#070b14_100%)] text-white">
      {/* Subtle warm golden & emerald ambient aurora glows (exact match to Login page) */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#d4a373]/18 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/3 w-80 h-80 rounded-full bg-emerald-500/12 blur-3xl" />

      <div className="relative z-10 min-h-screen grid grid-cols-1 lg:grid-cols-12 items-center">
        {/* Left: Live 3D Animated Brick-Minifigure Stage (exact match to Login page!) */}
        <div className="lg:col-span-7 relative flex flex-col h-[420px] lg:h-screen">
          <div className="px-8 pt-8 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-[#d4a373] to-[#9b6b3e] rounded-2xl shadow-lg flex items-center justify-center text-slate-950 font-black text-lg">
                S
              </div>
              <div>
                <div className="text-xl font-bold tracking-tight leading-none">NetWorld</div>
                <div className="text-[11px] text-[#e6be82]/85 font-medium tracking-wider uppercase">The Solarium · 3D Campus</div>
              </div>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[11px] text-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              13 Islands · Live Audio
            </span>
          </div>

          <div className="px-8 pt-4 max-w-md pointer-events-none">
            <h1 className="text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight bg-gradient-to-r from-[#f8f5ef] via-[#f0cfa0] to-[#9de8d4] bg-clip-text text-transparent">
              Step into your living 3D world.
            </h1>
            <p className="mt-1.5 text-xs lg:text-sm text-slate-300/80">
              Pick your character, hang out across 13 connected ocean islands, talk live &amp; party at Solaris Arena.
            </p>
          </div>

          <div className="flex-1 min-h-0">
            <LoginStage3D />
          </div>
        </div>

        {/* Right: Clean Return-to-World Card (stays signed in — zero Google login popup!) */}
        <div className="lg:col-span-5 flex items-center justify-center px-6 py-10 lg:px-12">
          <div className="w-full max-w-md">
            <div className="space-y-5 p-8 rounded-3xl border border-white/15 bg-slate-950/70 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.55)]">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold text-white">Welcome back to NetWorld</h2>
                <p className="text-xs text-slate-400">
                  You&apos;re still signed in — jump right back into The Solarium without logging in again.
                </p>
              </div>

              {/* Signed-in Google Account Card */}
              <div className="px-4 py-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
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

              {/* Primary Enter World Button */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => enterWorld(false)}
                  className="w-full h-12 rounded-2xl bg-[#d4a373] hover:bg-[#e2b486] text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  Enter World
                </button>

                <div className={`grid gap-2 ${canViewFeedback ? 'grid-cols-2' : 'grid-cols-1'}`}>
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
          </div>
        </div>
      </div>

      {showFeedback && canViewFeedback && (
        <FeedbackDashboardModal onClose={() => setShowFeedback(false)} />
      )}

      <RotatePhonePrompt />
    </div>
  );
}
