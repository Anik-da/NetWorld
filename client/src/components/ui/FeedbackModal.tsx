import { useState } from 'react';
import { Star, Send, X, CheckCircle2, Sparkles } from 'lucide-react';
import { submitFeedback } from '@/lib/supabase';

const FAVORITE_OPTIONS = [
  '3D World',
  'Voice & Circles',
  'Screen Share',
  'Party Island',
  'Character Powers',
  'Eagle View',
  'Chat & People',
  'Mobile Controls',
];

const RATING_LABELS: Record<number, string> = {
  1: 'Needs work',
  2: 'Okay',
  3: 'Good',
  4: 'Great!',
  5: 'Loved it!',
};

interface FeedbackModalProps {
  user: {
    id?: string;
    display_name?: string;
    email?: string;
    exclusive_role?: string | null;
  } | null;
  userRole: 'Founder' | 'Co-Founder' | 'Explorer';
  onFinishLeave: () => void;
  onCancel: () => void;
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPod/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  return 'Web';
}

export default function FeedbackModal({ user, userRole, onFinishLeave, onCancel }: FeedbackModalProps) {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [improvements, setImprovements] = useState('');
  const [bugReport, setBugReport] = useState('');
  const [wouldReturn, setWouldReturn] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const toggleFavorite = (label: string) => {
    setFavorites((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) {
      setErrorMsg('Tap a star rating (1–5) first.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    const res = await submitFeedback({
      user_id: user?.id || null,
      user_name: user?.display_name || 'Guest',
      user_email: user?.email || null,
      user_role: userRole,
      rating,
      favorite_parts: favorites,
      improvements,
      bug_report: bugReport || null,
      would_return: wouldReturn,
      device_type: detectDeviceLabel(),
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not save feedback right now. You can still skip & leave.');
      return;
    }
    setSubmitted(true);
    window.setTimeout(() => {
      onFinishLeave();
    }, 900);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 pointer-events-auto">
      <div className="w-full max-w-md rounded-3xl border border-[#d4a373]/35 bg-[#0c1220]/96 backdrop-blur-2xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        {submitted ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-300" />
            </div>
            <h3 className="text-lg font-bold text-white">Thanks for your feedback!</h3>
            <p className="text-xs text-slate-300">Leaving The Solarium now…</p>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-white/10">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#f8f5ef]">
                  <Sparkles className="w-4 h-4 text-[#d4a373]" />
                  Quick 20-sec feedback before you go?
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Helps us make NetWorld better for everyone.
                </p>
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Stay in world"
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
              {/* 1. Star Rating */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-200">
                    1. How was your experience? *
                  </label>
                  {(hoverRating || rating) > 0 && (
                    <span className="text-[11px] font-medium text-amber-300">
                      {RATING_LABELS[hoverRating || rating]}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = (hoverRating || rating) >= n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onMouseEnter={() => setHoverRating(n)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => {
                          setRating(n);
                          setErrorMsg('');
                        }}
                        className="p-1.5 rounded-xl hover:bg-white/10 active:scale-95 transition"
                        aria-label={`Rate ${n} stars`}
                      >
                        <Star
                          className={`w-7 h-7 transition ${
                            active ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Quick Tap Chips */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-200 block">
                  2. What did you enjoy most?
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {FAVORITE_OPTIONS.map((opt) => {
                    const picked = favorites.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleFavorite(opt)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                          picked
                            ? 'bg-[#d4a373] border-[#d4a373] text-slate-950 font-semibold'
                            : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Open-ended feelings & improvement suggestions */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fb-improve" className="text-xs font-semibold text-slate-200 block">
                    3. How do you feel about the world &amp; what should we improve?
                  </label>
                  <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                    {improvements.length}/1200
                  </span>
                </div>
                <textarea
                  id="fb-improve"
                  rows={4}
                  maxLength={1200}
                  value={improvements}
                  onChange={(e) => setImprovements(e.target.value)}
                  placeholder="Tell us what you loved, what felt confusing, new features or islands you'd like, or anything that would help us improve NetWorld…"
                  className="w-full px-3 py-2.5 rounded-xl bg-white/8 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#d4a373]/50 resize-y min-h-[84px] leading-relaxed"
                />
              </div>

              {/* 4. Optional Bug */}
              <div className="space-y-1.5">
                <label htmlFor="fb-bug" className="text-xs font-semibold text-slate-200 block">
                  4. Any bug or lag? <span className="text-slate-500 font-normal">(optional)</span>
                </label>
                <input
                  id="fb-bug"
                  value={bugReport}
                  onChange={(e) => setBugReport(e.target.value)}
                  placeholder="e.g. mic issue, lag on Party Island…"
                  className="w-full h-9 px-3 rounded-xl bg-white/8 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#d4a373]/50"
                />
              </div>

              {/* 5. Would Return */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-xs font-semibold text-slate-200">5. Would you come back?</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWouldReturn(true)}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium border transition ${
                      wouldReturn === true
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-semibold'
                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Yes!
                  </button>
                  <button
                    type="button"
                    onClick={() => setWouldReturn(false)}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium border transition ${
                      wouldReturn === false
                        ? 'bg-rose-500/80 border-rose-400 text-white font-semibold'
                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Maybe
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/40 text-[11px] text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onFinishLeave}
                  className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-300 transition whitespace-nowrap"
                >
                  Skip & Leave
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#d4a373] hover:bg-[#e2b486] disabled:opacity-60 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? 'Sending…' : 'Send Feedback & Leave'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
