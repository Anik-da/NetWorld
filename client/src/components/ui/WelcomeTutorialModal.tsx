import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface TourStep {
  selector: string;
  title: string;
  body: string;
  placement?: 'top' | 'bottom';
}

interface WelcomeTutorialModalProps {
  userName?: string;
  hasPowers?: boolean;
  isMobile?: boolean;
  onClose: () => void;
}

const ALL_STEPS: TourStep[] = [
  {
    selector: '[data-tour="camera"]',
    title: 'Camera Views',
    body: 'Switch between Explore view, Eagle View (drag to pan, 2-finger swipe ↔ to rotate, pinch/scroll to zoom, dbl-click reset), and Stage view.',
    placement: 'bottom',
  },
  {
    selector: '[data-tour="mic"]',
    title: 'Voice Mic',
    body: 'Turn your spatial microphone on or off. You automatically hear people standing near you.',
    placement: 'top',
  },
  {
    selector: '[data-tour="share"]',
    title: 'Share Screen',
    body: 'Broadcast your screen (with sound) straight onto the Amphitheater Stage wall in HD.',
    placement: 'top',
  },
  {
    selector: '[data-tour="emotes"]',
    title: 'Actions & Emotes',
    body: 'Make your character wave, clap, cheer, dance, sit, bow, spin, or nod.',
    placement: 'top',
  },
  {
    selector: '[data-tour="powers"]',
    title: 'Signature Powers',
    body: 'Exclusive Founder & Co-Founder actions! Click here or press keys 1–4.',
    placement: 'top',
  },
  {
    selector: '[data-tour="character"]',
    title: 'Change Character',
    body: 'Switch your avatar outfit or character anytime.',
    placement: 'top',
  },
  {
    selector: '[data-tour="people"]',
    title: 'People',
    body: 'See everyone online, which island they are on, teleport to Meet them, or watch them in Eagle View.',
    placement: 'top',
  },
  {
    selector: '[data-tour="chat"]',
    title: 'Chat & DMs',
    body: 'Send world messages or private DMs. A red badge counts messages you have not read yet.',
    placement: 'top',
  },
  {
    selector: '[data-tour="circle"]',
    title: 'Voice Circle',
    body: 'Start a soundproof private voice ring with unlimited friends.',
    placement: 'top',
  },
  {
    selector: '[data-tour="feedback"]',
    title: 'Live Feedback',
    body: 'Read user feedback streaming in real time from Supabase (Founder & Co-Founder only).',
    placement: 'bottom',
  },
  {
    selector: '[data-tour="leave"]',
    title: 'Leave World',
    body: 'Tap the red button when you are done — you can share quick feedback on what to improve next!',
    placement: 'top',
  },
  {
    selector: '[data-tour="help"]',
    title: 'Replay Guide Anytime',
    body: 'You are all set! Click this ? button whenever you want to see these button pointers again.',
    placement: 'bottom',
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;
const CARD_MAX_W = 310;
const EDGE_MARGIN = 12;

export default function WelcomeTutorialModal({
  onClose,
}: WelcomeTutorialModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<RectBox | null>(null);
  const [vp, setVp] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [cardHeight, setCardHeight] = useState(148);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Only include buttons currently visible in the DOM (e.g., skips Powers for Explorers, Share on unsupported phones)
  const steps = useMemo(() => {
    if (typeof document === 'undefined') return ALL_STEPS;
    const found = ALL_STEPS.filter((s) => {
      const el = document.querySelector(s.selector) as HTMLElement | null;
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    return found.length > 0 ? found : ALL_STEPS;
  }, []);

  const safeIdx = Math.min(stepIdx, Math.max(0, steps.length - 1));
  const current = steps[safeIdx];
  const isLast = safeIdx >= steps.length - 1;

  // Measure and follow the highlighted button (including auto-scrolling mobile dock!)
  useEffect(() => {
    if (!current) return;
    let rafId = 0;
    let settleTimer = 0;

    const measure = () => {
      const el = document.querySelector(current.selector) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({
        top: Math.max(0, r.top - PAD),
        left: Math.max(0, r.left - PAD),
        width: r.width + PAD * 2,
        height: r.height + PAD * 2,
      });
      setVp({ w: window.innerWidth, h: window.innerHeight });
    };

    const el = document.querySelector(current.selector) as HTMLElement | null;
    if (el) {
      // Smoothly bring off-screen dock buttons into view on mobile
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    measure();

    // Track smoothly while any horizontal dock scroll finishes (~320ms)
    const start = performance.now();
    const tick = () => {
      measure();
      if (performance.now() - start < 380) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    settleTimer = window.setTimeout(measure, 420);

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [current]);

  useLayoutEffect(() => {
    if (cardRef.current) {
      setCardHeight(cardRef.current.offsetHeight || 148);
    }
  }, [safeIdx, rect?.width, vp.w]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (isLast) onClose();
        else setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLast, onClose, steps.length]);

  if (!current) return null;

  // Smart tooltip positioning + arrow pointing straight at the button center
  const cardWidth = Math.min(CARD_MAX_W, vp.w - EDGE_MARGIN * 2);
  let cardLeft = vp.w / 2 - cardWidth / 2;
  let cardTop = vp.h / 2 - cardHeight / 2;
  let arrowDir: 'up' | 'down' = 'down';
  let arrowLeft = cardWidth / 2;

  if (rect) {
    const cx = rect.left + rect.width / 2;
    const spaceAbove = rect.top;
    const spaceBelow = vp.h - (rect.top + rect.height);
    const preferTop = current.placement === 'top';
    const placeAbove = preferTop ? spaceAbove > cardHeight + 18 : spaceBelow < cardHeight + 18 && spaceAbove > spaceBelow;

    cardLeft = Math.max(EDGE_MARGIN, Math.min(vp.w - cardWidth - EDGE_MARGIN, cx - cardWidth / 2));
    arrowLeft = Math.max(22, Math.min(cardWidth - 22, cx - cardLeft));

    if (placeAbove) {
      arrowDir = 'down';
      cardTop = Math.max(EDGE_MARGIN, rect.top - cardHeight - 14);
    } else {
      arrowDir = 'up';
      cardTop = Math.min(vp.h - cardHeight - EDGE_MARGIN, rect.top + rect.height + 14);
    }
  }

  return (
    <div className="fixed inset-0 z-50 pointer-events-auto" role="dialog" aria-modal="true" aria-label="Interactive controls tour">
      {/* Dark backdrop with real cutout spotlight around the active button */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        width={vp.w}
        height={vp.h}
        onClick={onClose}
      >
        <defs>
          <mask id="nw-tour-spotlight-mask">
            <rect x={0} y={0} width={vp.w} height={vp.h} fill="white" />
            {rect && (
              <rect
                x={rect.left}
                y={rect.top}
                width={rect.width}
                height={rect.height}
                rx={14}
                ry={14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x={0}
          y={0}
          width={vp.w}
          height={vp.h}
          fill="rgba(5, 9, 18, 0.70)"
          mask="url(#nw-tour-spotlight-mask)"
        />
      </svg>

      {/* Glowing pulsing golden ring framing the exact button */}
      {rect && (
        <div
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            transition: 'top 180ms ease-out, left 180ms ease-out, width 180ms ease-out, height 180ms ease-out',
          }}
          className="fixed rounded-[14px] border-2 border-[#f3c68f] shadow-[0_0_0_4px_rgba(212,163,115,0.22),0_0_24px_rgba(212,163,115,0.65)] pointer-events-none"
        />
      )}

      {/* Floating Callout Card with real arrow pointing straight at the button */}
      <div
        ref={cardRef}
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
          transition: 'top 180ms ease-out, left 180ms ease-out',
        }}
        className="fixed rounded-2xl border border-[#d4a373]/55 bg-[#0c1322]/96 backdrop-blur-2xl shadow-2xl p-4 text-white"
      >
        {/* Directional Pointer Arrow */}
        {rect && (
          <div
            style={{ left: arrowLeft - 7 }}
            className={`absolute w-3.5 h-3.5 bg-[#0c1322] border-[#d4a373]/55 rotate-45 ${
              arrowDir === 'down'
                ? '-bottom-[8px] border-r border-b'
                : '-top-[8px] border-l border-t'
            }`}
          />
        )}

        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#d4a373]">
              Step {safeIdx + 1} of {steps.length}
            </div>
            <h3 className="text-sm font-bold text-white leading-tight mt-0.5">
              {current.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip tutorial"
            className="p-1 -m-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-200 leading-relaxed mt-2">
          {current.body}
        </p>

        <div className="flex items-center justify-between gap-2 mt-3.5 pt-2.5 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-medium text-slate-400 hover:text-white transition px-1"
          >
            Skip
          </button>

          <div className="flex items-center gap-1.5">
            {safeIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-medium text-slate-100 flex items-center gap-0.5 transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? onClose() : setStepIdx((i) => Math.min(steps.length - 1, i + 1)))}
              className="px-3.5 py-1.5 rounded-xl bg-[#d4a373] hover:bg-[#e2b486] text-slate-950 text-[11px] font-bold flex items-center gap-0.5 transition"
            >
              {isLast ? 'Done' : 'Next'}
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
