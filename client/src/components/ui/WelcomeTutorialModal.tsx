import { useEffect, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Mic,
  MonitorUp,
  Smile,
  Shirt,
  Users,
  MessageSquare,
  CircleDot,
  PhoneOff,
  Zap,
  Sparkles,
  RotateCcw,
  Presentation,
  Footprints,
  Headphones,
} from 'lucide-react';

interface WelcomeTutorialModalProps {
  userName?: string;
  hasPowers?: boolean;
  isMobile?: boolean;
  onClose: () => void;
}

const TOTAL_STEPS = 4;

export default function WelcomeTutorialModal({
  userName,
  hasPowers = false,
  isMobile = false,
  onClose,
}: WelcomeTutorialModalProps) {
  const [step, setStep] = useState(0);
  const firstName = userName?.trim().split(/\s+/)[0] || 'Explorer';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
      else if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const dockItems = [
    {
      icon: Mic,
      label: 'Mic Off / Live',
      desc: 'Turn on proximity voice chat to talk with people nearby.',
      color: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    },
    {
      icon: MonitorUp,
      label: 'Share',
      desc: 'Broadcast your screen (with sound) onto the Amphitheater Stage.',
      color: 'text-[#f3d4aa] bg-[#d4a373]/15 border-[#d4a373]/30',
    },
    {
      icon: Smile,
      label: 'Emotes',
      desc: 'Wave, clap, cheer, dance, sit, bow, or spin.',
      color: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
    },
    ...(hasPowers
      ? [
          {
            icon: Zap,
            label: 'Powers (1–4)',
            desc: 'Your exclusive Founder / Co-Founder signature actions.',
            color: 'text-amber-300 bg-amber-400/15 border-amber-400/35',
          },
        ]
      : []),
    {
      icon: Shirt,
      label: 'Character',
      desc: 'Change your avatar look anytime.',
      color: 'text-violet-300 bg-violet-500/15 border-violet-400/30',
    },
    {
      icon: Users,
      label: 'People',
      desc: 'See who is online, which island they are on, Meet them, or watch in Eagle View.',
      color: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/30',
    },
    {
      icon: MessageSquare,
      label: 'Chat',
      desc: 'World chat & private DMs. Shows a red badge for unread messages.',
      color: 'text-pink-300 bg-pink-500/15 border-pink-400/30',
    },
    {
      icon: CircleDot,
      label: 'Circle',
      desc: 'Start a soundproof private voice ring with unlimited friends.',
      color: 'text-teal-300 bg-teal-500/15 border-teal-400/30',
    },
    {
      icon: PhoneOff,
      label: 'Leave',
      desc: 'Red button to exit the world and share quick feedback.',
      color: 'text-rose-300 bg-rose-500/15 border-rose-400/30',
    },
  ];

  const isLast = step === TOTAL_STEPS - 1;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 pointer-events-auto">
      <div className="w-full max-w-lg rounded-3xl border border-[#d4a373]/40 bg-[#0b1120]/96 backdrop-blur-2xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-white/10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#d4a373]">
              <Sparkles className="w-3.5 h-3.5" /> Quick Guide · Step {step + 1} of {TOTAL_STEPS}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
              {step === 0 && `Welcome to NetWorld, ${firstName}!`}
              {step === 1 && 'Camera Views & Eagle View'}
              {step === 2 && 'What Each Bottom Button Does'}
              {step === 3 && 'Explore Islands & Party Stage'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tutorial"
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-3">
          {step === 0 && (
            <>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Here is a quick 20-second tour of how to walk around, talk, and use the main buttons.
                You can reopen this anytime from the <span className="font-semibold text-white">?</span> button at the top-right.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#f3d4aa]">
                    <Footprints className="w-4 h-4" /> Moving Around
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {isMobile ? (
                      <>Use the <b className="text-white">thumb joystick</b> on the bottom-left to walk, or tap any floor spot.</>
                    ) : (
                      <>Use <b className="text-white">WASD / Arrow keys</b> to move, hold <b className="text-white">Shift</b> to run, or click the floor to walk there.</>
                    )}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#f3d4aa]">
                    <Compass className="w-4 h-4" /> Looking & Zooming
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {isMobile ? (
                      <>Drag anywhere to look around and <b className="text-white">pinch</b> with two fingers to zoom.</>
                    ) : (
                      <><b className="text-white">Drag</b> (or double-click) to look around, and <b className="text-white">scroll</b> or press <b className="text-white">+ / −</b> to zoom.</>
                    )}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 text-[11px] text-emerald-100 leading-relaxed">
                <b className="text-emerald-300">Interact tip:</b> Walk up to benches, sofas, pets, or DJ Solaris on Party Island and press <b className="text-white">E</b> (or tap the pop-up button) to sit, pet/hold, or queue songs!
              </div>
            </>
          )}

          {step === 1 && (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-300">
                Use the view switcher at the <b className="text-white">top-left</b> to change how you see the world:
              </p>

              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-[#d4a373]/20 text-[#f3d4aa] shrink-0">
                  <Compass className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Explore</div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                    Normal third-person view following your character across islands and bridges.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-sky-500/20 text-sky-300 shrink-0">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    Aerial (Eagle View)
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-medium text-sky-200">
                      <RotateCcw className="w-2.5 h-2.5" /> Q / E
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                    Free-pan overhead map to inspect any island live. Drag to pan, <b className="text-white">2-finger swipe ↔</b> (or <b className="text-white">Q / E</b>) to rotate, pinch or scroll to zoom, and <b className="text-white">double-click</b> to reset.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-violet-500/20 text-violet-300 shrink-0">
                  <Presentation className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Stage</div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                    Snaps directly to the Amphitheater screen wall in crisp Full-HD whenever someone shares their screen.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {dockItems.map(({ icon: Icon, label, desc, color }) => (
                <div
                  key={label}
                  className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-2.5"
                >
                  <div className={`p-2 rounded-xl border shrink-0 ${color}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white leading-tight">{label}</div>
                    <p className="text-[10.5px] text-slate-300 leading-snug mt-0.5">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-2.5">
              <div className="p-3.5 rounded-2xl bg-fuchsia-500/10 border border-fuchsia-400/30 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-fuchsia-500/20 text-fuchsia-200 shrink-0">
                  <Headphones className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-fuchsia-200">Party Island · DJ Solaris</div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                    Visit the giant night-theme festival island to paste YouTube song links into the shared queue — everyone hears the music and dances together!
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-xs font-bold text-[#f3d4aa]">13 Connected Islands</div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Walk across the bridges from the central <b className="text-white">Welcome Plaza</b> to explore Startup, Creator, Career, Innovation, Learning, Global Community, Relaxation, and Party islands.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#d4a373]/10 border border-[#d4a373]/30 space-y-1">
                <div className="text-xs font-bold text-[#f3d4aa]">Share your thoughts when leaving</div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  When you click the red <b className="text-white">Leave</b> button, you can tell us what you loved and what to improve next — we read every note!
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to step ${i + 1}`}
                onClick={() => setStep(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? 'w-6 bg-[#d4a373]' : 'w-1.5 bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step === 0 ? (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-medium text-slate-300 transition"
              >
                Skip
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="px-3 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-medium text-slate-200 flex items-center gap-1 transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}

            <button
              type="button"
              onClick={() => (isLast ? onClose() : setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1)))}
              className="px-4 py-2 rounded-xl bg-[#d4a373] hover:bg-[#e2b486] text-slate-950 text-xs font-bold flex items-center gap-1 transition"
            >
              {isLast ? "Let's Explore!" : 'Next'}
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
