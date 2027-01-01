import { useEffect, useState } from 'react';
import {
  Sparkles,
  Trophy,
  Flame,
  Play,
  Square,
  RotateCcw,
  Trash2,
  Clock,
  Lock,
  Unlock,
  X,
  ChevronDown,
  ChevronUp,
  Compass,
} from 'lucide-react';
import {
  TREASURE_CLUES,
  formatElapsed,
  launchTreasureHuntNow,
  scheduleTreasureHunt,
  stopTreasureHunt,
  resetLeaderboard,
  deleteAllLeaderboards,
  setEventStatePatch,
  type EventState,
  type TreasureHuntState,
  type LeaderboardEntry,
} from '@/lib/eventSystem';

interface PreLaunchEventUIProps {
  isFounder: boolean;
  userId: string;
  eventState: EventState;
  huntState: TreasureHuntState;
  leaderboard: LeaderboardEntry[];
  foundCount: number;
  myCompletedMs: number | null;
  nearClueDist: number;
  onCollectClue: () => void;
  onLaunchFireworks: () => void;
  fireworkCooldownSec: number;
  onToast: (msg: string, variant?: 'success' | 'default' | 'destructive') => void;
}

export default function PreLaunchEventUI({
  isFounder,
  userId,
  eventState,
  huntState,
  leaderboard,
  foundCount,
  myCompletedMs,
  nearClueDist,
  onCollectClue,
  onLaunchFireworks,
  fireworkCooldownSec,
  onToast,
}: PreLaunchEventUIProps) {
  const [showFounderPanel, setShowFounderPanel] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [huntExpanded, setHuntExpanded] = useState(true);
  const [huntTitle, setHuntTitle] = useState(huntState.title || 'Pre-Launch Treasure Hunt');
  const [scheduleInput, setScheduleInput] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  // Tick smoothly every 100ms only when a hunt is active or scheduled!
  useEffect(() => {
    const needsTick = huntState.active || Boolean(huntState.scheduledAt);
    if (!needsTick) return;
    const id = window.setInterval(() => setNowMs(Date.now()), huntState.active && myCompletedMs === null ? 100 : 500);
    return () => window.clearInterval(id);
  }, [huntState.active, huntState.scheduledAt, myCompletedMs]);

  const totalClues = TREASURE_CLUES.length;
  const activeClue = huntState.active && foundCount < totalClues ? TREASURE_CLUES[foundCount] : null;
  const liveElapsedMs =
    myCompletedMs !== null
      ? myCompletedMs
      : huntState.active && huntState.startedAt
      ? Math.max(0, nowMs - huntState.startedAt)
      : 0;
  const countdownMs = !huntState.active && huntState.scheduledAt ? Math.max(0, huntState.scheduledAt - nowMs) : 0;
  const myRank = leaderboard.findIndex((r) => r.userId === userId) + 1;
  const canLaunchFireworks = isFounder || eventState.fireworksAllowed;

  const handleToggleCelebration = async () => {
    const next = !eventState.celebrationTheme;
    await setEventStatePatch({ celebrationTheme: next });
    onToast(next ? 'Celebration Theme ON (Diwali + New Year 2027)!' : 'Restored Normal Solarium Theme', 'success');
  };

  const handleToggleFireworksPerm = async () => {
    const next = !eventState.fireworksAllowed;
    await setEventStatePatch({ fireworksAllowed: next });
    onToast(next ? 'All members can now launch fireworks!' : 'Fireworks locked to Founder only', 'success');
  };

  const handleToggleEventsTab = async () => {
    const next = !eventState.eventsTabVisible;
    await setEventStatePatch({ eventsTabVisible: next });
    onToast(next ? 'Events button is now visible to everyone!' : 'Events button hidden (Founder only)', 'success');
  };

  const handleToggleCoFounderPowers = async () => {
    const next = !eventState.coFounderPowersAllowed;
    await setEventStatePatch({ coFounderPowersAllowed: next });
    onToast(next ? 'Co-Founders can now use their character powers!' : 'Co-Founder powers locked to Founder only', 'success');
  };

  const handleLaunchNow = async () => {
    await launchTreasureHuntNow(huntTitle);
    onToast('Treasure Hunt launched LIVE for everyone!', 'success');
    setShowLeaderboard(true);
  };

  const handleScheduleQuick = async (minutes: number) => {
    const at = Date.now() + minutes * 60 * 1000;
    await scheduleTreasureHunt(at, huntTitle);
    onToast(`Treasure Hunt scheduled in ${minutes} min!`, 'success');
  };

  const handleScheduleExact = async () => {
    if (!scheduleInput) {
      onToast('Pick a date and time first', 'destructive');
      return;
    }
    const at = new Date(scheduleInput).getTime();
    if (!Number.isFinite(at) || at <= Date.now() + 5000) {
      onToast('Choose a time in the future', 'destructive');
      return;
    }
    await scheduleTreasureHunt(at, huntTitle);
    onToast('Treasure Hunt scheduled!', 'success');
  };

  const handleStopHunt = async () => {
    await stopTreasureHunt();
    onToast('Treasure Hunt stopped', 'default');
  };

  const handleResetBoard = async () => {
    await resetLeaderboard(huntState.roundId);
    onToast('Leaderboard cleared for current round', 'default');
  };

  const handleDeleteAllBoards = async () => {
    await deleteAllLeaderboards();
    onToast('All leaderboard data deleted!', 'success');
  };

  return (
    <>
      {/* Top-Left Stacked Pre-Launch Event Chips (Founder Controls + Fireworks + Leaderboard) */}
      <div className="fixed left-3 sm:left-5 top-[72px] sm:top-[76px] z-20 flex flex-col items-start gap-2 pointer-events-none max-w-[calc(100vw-24px)]">
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          {/* STRICTLY FOUNDER ONLY: Event Controls button */}
          {isFounder && (
            <button
              type="button"
              onClick={() => setShowFounderPanel((v) => !v)}
              className={`px-3 py-1.5 rounded-2xl border backdrop-blur-xl shadow-xl text-[11px] font-semibold flex items-center gap-1.5 transition ${
                showFounderPanel
                  ? 'bg-amber-400 border-amber-300 text-slate-950'
                  : 'bg-slate-950/85 border-amber-400/50 text-amber-200 hover:bg-amber-500/20'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Event Control
            </button>
          )}

          {/* ALL MEMBERS Fireworks Button (visible when Founder enables permission OR always for Founder!) */}
          {canLaunchFireworks && (
            <button
              type="button"
              disabled={fireworkCooldownSec > 0}
              onClick={onLaunchFireworks}
              title="Launch fireworks from the sides of the islands!"
              className="px-3 py-1.5 rounded-2xl border border-fuchsia-400/55 bg-gradient-to-r from-amber-500/25 via-rose-500/25 to-purple-500/25 hover:from-amber-500/40 hover:to-purple-500/40 backdrop-blur-xl shadow-xl text-[11px] font-bold text-amber-100 flex items-center gap-1.5 active:scale-95 transition disabled:opacity-60"
            >
              <span>🎆</span>
              {fireworkCooldownSec > 0 ? `Fireworks (${fireworkCooldownSec}s)` : 'Fireworks'}
            </button>
          )}

          {/* Leaderboard toggle (visible whenever a hunt is active, scheduled, or has entries) */}
          {(huntState.active || leaderboard.length > 0) && (
            <button
              type="button"
              onClick={() => setShowLeaderboard((v) => !v)}
              className={`px-3 py-1.5 rounded-2xl border backdrop-blur-xl shadow-xl text-[11px] font-semibold flex items-center gap-1.5 transition ${
                showLeaderboard
                  ? 'bg-[#d4a373] border-[#d4a373] text-slate-950'
                  : 'bg-slate-950/85 border-[#d4a373]/45 text-[#f3d4aa] hover:bg-white/10'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              Leaderboard
              {leaderboard.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-[10px]">{leaderboard.length}</span>
              )}
            </button>
          )}
        </div>

        {/* Scheduled Countdown Chip */}
        {!huntState.active && huntState.scheduledAt && countdownMs > 0 && (
          <div className="px-3.5 py-2 rounded-2xl border border-amber-400/45 bg-slate-950/90 backdrop-blur-xl shadow-2xl pointer-events-auto flex items-center gap-2 text-xs">
            <Clock className="w-4 h-4 text-amber-300 animate-pulse" />
            <div>
              <div className="font-bold text-amber-200 leading-tight">{huntState.title}</div>
              <div className="text-[11px] text-slate-300">
                Starts in <span className="font-mono font-bold text-white">{formatElapsed(countdownMs)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Active Treasure Hunt Clue Tracker */}
        {huntState.active && (
          <div className="w-[min(86vw,300px)] rounded-2xl border border-amber-400/45 bg-slate-950/90 backdrop-blur-xl shadow-2xl overflow-hidden pointer-events-auto">
            <button
              type="button"
              onClick={() => setHuntExpanded((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                  <Compass className="w-3 h-3" />
                  {myCompletedMs !== null
                    ? 'Treasure Hunt Complete!'
                    : `Clue ${foundCount + 1} / ${totalClues}`}
                </div>
                <div className="text-xs font-bold text-white truncate">
                  {myCompletedMs !== null
                    ? `Finished in ${formatElapsed(myCompletedMs)}${myRank > 0 ? ` · #${myRank}` : ''}`
                    : activeClue?.title}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-xs font-bold text-emerald-300">
                  {formatElapsed(liveElapsedMs)}
                </span>
                {huntExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                )}
              </div>
            </button>

            {huntExpanded && (
              <div className="px-3.5 pb-3 pt-1 border-t border-white/10 space-y-2">
                {myCompletedMs !== null ? (
                  <p className="text-[11px] text-emerald-200 leading-relaxed">
                    Amazing exploring! You found all {totalClues} clues. Check the live Leaderboard to see your rank!
                  </p>
                ) : activeClue ? (
                  <>
                    <p className="text-[11px] text-slate-200 leading-relaxed">
                      {activeClue.riddle}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-amber-200/80">
                      <span>Hint: {activeClue.islandName}</span>
                      <span>
                        {nearClueDist < 900 ? `${Math.round(nearClueDist)}m away` : ''}
                      </span>
                    </div>
                  </>
                ) : null}

                {/* Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 transition-all duration-300"
                    style={{ width: `${Math.min(100, (foundCount / totalClues) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Prominent Collect Clue Button when standing near the glowing beacon! */}
      {huntState.active && activeClue && nearClueDist <= 4.2 && (
        <div
          style={{ bottom: 'max(128px, calc(env(safe-area-inset-bottom) + 118px))' }}
          className="fixed left-1/2 -translate-x-1/2 z-30 pointer-events-auto"
        >
          <button
            type="button"
            onClick={onCollectClue}
            className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs shadow-[0_0_30px_rgba(251,191,36,0.65)] animate-bounce flex items-center gap-2 transition"
          >
            <span>✨</span>
            <span>Collect Clue #{foundCount + 1}: {activeClue.title}</span>
          </button>
        </div>
      )}

      {/* FOUNDER-ONLY Pre-Launch Event Control Drawer */}
      {isFounder && showFounderPanel && (
        <div className="fixed left-3 sm:left-5 top-[122px] sm:top-[126px] z-40 w-[min(92vw,330px)] rounded-3xl border border-amber-400/45 bg-[#0c1220]/96 backdrop-blur-2xl shadow-2xl p-4 space-y-4 pointer-events-auto max-h-[75dvh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div>
              <h3 className="text-sm font-bold text-amber-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> Founder Event Controls
              </h3>
              <p className="text-[10px] text-slate-400">Syncs live to everyone in the world</p>
            </div>
            <button
              type="button"
              onClick={() => setShowFounderPanel(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 1. Celebration Theme Toggle */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-400" /> World Theme
            </div>
            <button
              type="button"
              onClick={() => void handleToggleCelebration()}
              className={`w-full py-2.5 px-3 rounded-2xl border text-xs font-bold flex items-center justify-between transition ${
                eventState.celebrationTheme
                  ? 'bg-gradient-to-r from-amber-500/30 via-rose-500/30 to-purple-500/30 border-amber-300/70 text-amber-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <span>{eventState.celebrationTheme ? '🪔 Celebration (Diwali + 2027)' : '☀️ Normal Solarium'}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] ${eventState.celebrationTheme ? 'bg-emerald-400 text-slate-950' : 'bg-white/15 text-slate-300'}`}>
                {eventState.celebrationTheme ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {/* 2. Fireworks Permission Toggle */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-200">
              🎆 Member Fireworks Permission
            </div>
            <button
              type="button"
              onClick={() => void handleToggleFireworksPerm()}
              className={`w-full py-2.5 px-3 rounded-2xl border text-xs font-bold flex items-center justify-between transition ${
                eventState.fireworksAllowed
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {eventState.fireworksAllowed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {eventState.fireworksAllowed ? 'All Members Allowed' : 'Founder Only (Locked)'}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] ${eventState.fireworksAllowed ? 'bg-emerald-400 text-slate-950' : 'bg-rose-500/30 text-rose-200'}`}>
                {eventState.fireworksAllowed ? 'OPEN' : 'LOCKED'}
              </span>
            </button>
          </div>

          {/* 2b. Events Tab Visibility Toggle */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-200">
              📅 Events Button Visibility
            </div>
            <button
              type="button"
              onClick={() => void handleToggleEventsTab()}
              className={`w-full py-2.5 px-3 rounded-2xl border text-xs font-bold flex items-center justify-between transition ${
                eventState.eventsTabVisible
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {eventState.eventsTabVisible ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {eventState.eventsTabVisible ? 'Visible to Everyone' : 'Founder Only (Hidden)'}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] ${eventState.eventsTabVisible ? 'bg-emerald-400 text-slate-950' : 'bg-rose-500/30 text-rose-200'}`}>
                {eventState.eventsTabVisible ? 'SHOWN' : 'HIDDEN'}
              </span>
            </button>
          </div>

          {/* 2c. Co-Founder Unique Character Powers Permission */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-200">
              ⚡ Co-Founder Character Powers
            </div>
            <button
              type="button"
              onClick={() => void handleToggleCoFounderPowers()}
              className={`w-full py-2.5 px-3 rounded-2xl border text-xs font-bold flex items-center justify-between transition ${
                eventState.coFounderPowersAllowed
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {eventState.coFounderPowersAllowed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {eventState.coFounderPowersAllowed ? 'Co-Founders Allowed' : 'Locked (Founder Only)'}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] ${eventState.coFounderPowersAllowed ? 'bg-emerald-400 text-slate-950' : 'bg-rose-500/30 text-rose-200'}`}>
                {eventState.coFounderPowersAllowed ? 'OPEN' : 'LOCKED'}
              </span>
            </button>
          </div>

          {/* 3. Treasure Hunt Launch / Schedule */}
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-300" /> Treasure Hunt ({totalClues} built-in clues)
            </div>
            <p className="text-[10.5px] text-slate-400 leading-snug">
              All {totalClues} island riddles &amp; golden beacons are pre-loaded automatically — just press <b className="text-emerald-300">Launch Now</b> or pick a start time!
            </p>

            <input
              value={huntTitle}
              onChange={(e) => setHuntTitle(e.target.value)}
              placeholder="Event title"
              className="w-full h-9 px-3 rounded-xl bg-slate-900 border border-white/20 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50"
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void handleLaunchNow()}
                className="py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1 transition"
              >
                <Play className="w-3.5 h-3.5 fill-slate-950" /> Launch Now
              </button>
              <button
                type="button"
                onClick={() => void handleStopHunt()}
                className="py-2 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center justify-center gap-1 transition"
              >
                <Square className="w-3.5 h-3.5 fill-rose-200" /> Stop Hunt
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Quick Schedule</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[1, 5, 15].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => void handleScheduleQuick(m)}
                    className="py-1.5 rounded-xl bg-white/8 hover:bg-amber-400/20 border border-white/10 text-[11px] font-medium text-amber-200 transition"
                  >
                    +{m} min
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Exact Start Time</div>
              <div className="flex items-center gap-1.5">
                <input
                  type="datetime-local"
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                  className="flex-1 h-9 px-2 rounded-xl bg-slate-900 border border-white/20 text-[11px] text-white [color-scheme:dark]"
                />
                <button
                  type="button"
                  onClick={() => void handleScheduleExact()}
                  className="h-9 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold shrink-0"
                >
                  Set
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void handleResetBoard()}
                className="py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 flex items-center justify-center gap-1 transition"
              >
                <RotateCcw className="w-3 h-3" /> Reset Round
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteAllBoards()}
                className="py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-[11px] font-semibold text-rose-200 flex items-center justify-center gap-1 transition"
              >
                <Trash2 className="w-3 h-3" /> Delete Board
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-Time Completion-Time Leaderboard Overlay (Top-Right below pill bar) */}
      {showLeaderboard && (
        <div className="fixed right-3 sm:right-5 top-[72px] sm:top-[76px] z-30 w-[min(90vw,300px)] max-h-[60dvh] rounded-3xl border border-[#d4a373]/40 bg-[#0b101b]/94 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#f3d4aa] flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                Live Leaderboard
              </div>
              <div className="text-[10px] text-slate-400 truncate">{huntState.title}</div>
            </div>
            <div className="flex items-center gap-1">
              {isFounder && (
                <button
                  type="button"
                  title="Delete Leaderboard"
                  onClick={() => void handleDeleteAllBoards()}
                  className="p-1.5 rounded-lg text-rose-300 hover:text-rose-100 hover:bg-rose-500/25 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowLeaderboard(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-2.5 overflow-y-auto space-y-1.5">
            {leaderboard.length === 0 ? (
              <div className="text-center py-6 text-[11px] text-slate-400">
                No clues collected yet — be the first!
              </div>
            ) : (
              leaderboard.map((row, idx) => {
                const done = typeof row.elapsedMs === 'number' && row.foundCount >= row.totalClues;
                const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                const isMe = row.userId === userId;
                return (
                  <div
                    key={row.userId}
                    className={`px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 text-xs ${
                      isMe
                        ? 'bg-amber-400/15 border-amber-400/45'
                        : 'bg-white/5 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 text-center font-bold shrink-0">{medal}</span>
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{row.displayName}</div>
                        <div className="text-[10px] text-slate-400">
                          {done ? 'Completed' : `${row.foundCount}/${row.totalClues} clues`}
                        </div>
                      </div>
                    </div>
                    <div className={`font-mono text-xs font-bold shrink-0 ${done ? 'text-emerald-300' : 'text-amber-200'}`}>
                      {done && row.elapsedMs !== null ? formatElapsed(row.elapsedMs) : `${row.foundCount}/${row.totalClues}`}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </>
  );
}
