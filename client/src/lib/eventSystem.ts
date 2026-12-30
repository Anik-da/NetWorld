import {
  ref,
  onValue,
  set,
  update,
  push,
  remove,
  onChildAdded,
} from 'firebase/database';
import { rtdb } from './firebase';

export interface EventState {
  celebrationTheme: boolean;
  fireworksAllowed: boolean;
  updatedAt: number;
}

export interface TreasureHuntState {
  active: boolean;
  roundId: string;
  title: string;
  scheduledAt: number | null;
  startedAt: number | null;
  stoppedAt: number | null;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  email?: string;
  role: string;
  foundCount: number;
  totalClues: number;
  completedAt: number | null;
  elapsedMs: number | null;
  updatedAt: number;
}

export interface FireworkBurstEvent {
  id: string;
  byName: string;
  centerX: number;
  centerZ: number;
  half: number;
  ts: number;
}

export interface TreasureClue {
  id: string;
  islandId: string;
  islandName: string;
  title: string;
  riddle: string;
  x: number;
  z: number;
}

/**
 * 8 carefully placed walkable clue locations spanning the branching 1 + 4 + 8 island network
 * so players explore Central Hub, Gardens, Cultural, Relaxation, Lounge, Creator, Party, & Stage!
 */
export const TREASURE_CLUES: TreasureClue[] = [
  {
    id: 'clue-1-plaza',
    islandId: 'region-plaza-1',
    islandName: 'Welcome Plaza',
    title: 'The First Spark',
    riddle: 'Every journey starts beneath the golden ring. Look along the south promenade in front of the central fountain.',
    x: 0,
    z: 15.8,
  },
  {
    id: 'clue-2-outdoor',
    islandId: 'region-outdoor-1',
    islandName: 'Outdoor Gardens',
    title: 'Lotus in the Garden',
    riddle: 'Cross the southern bridge where green meadows bloom and friendly critters roam. Check the southern walkway.',
    x: 0,
    z: 98.5,
  },
  {
    id: 'clue-3-community',
    islandId: 'region-community-1',
    islandName: 'Global Community Island',
    title: 'Unity Emblem',
    riddle: 'Follow the southwest branch from the gardens to where cultures and communities from around the globe gather.',
    x: -46.5,
    z: 168.5,
  },
  {
    id: 'clue-4-relaxation',
    islandId: 'region-relaxation-1',
    islandName: 'Relaxation Island',
    title: 'Calm Waters Relic',
    riddle: 'Walk to the peaceful southeast island of quiet lounges and soothing gardens to uncover the next clue.',
    x: 46.5,
    z: 168.5,
  },
  {
    id: 'clue-5-lounge',
    islandId: 'region-lounge-1',
    islandName: 'Networking Lounge',
    title: 'Glasshouse Secret',
    riddle: 'Head back to the center and take the east bridge toward the Sky Conservatory where founders meet and chat.',
    x: 84,
    z: 15.5,
  },
  {
    id: 'clue-6-creator',
    islandId: 'region-creator-1',
    islandName: 'Creator Island',
    title: 'Spotlight Token',
    riddle: 'From the lounge, venture to the southeast Creator Island of studios, cameras, and storytellers.',
    x: 149.5,
    z: 65.5,
  },
  {
    id: 'clue-7-party',
    islandId: 'region-party-1',
    islandName: 'Solaris Party Arena',
    title: 'Festival Gem',
    riddle: 'Follow the neon skyline to the biggest island in the ocean! Claim the glowing gem on the festival floor.',
    x: 178,
    z: -48.5,
  },
  {
    id: 'clue-8-stage',
    islandId: 'region-conference-1',
    islandName: 'Conference Center',
    title: 'Crown of The Solarium',
    riddle: 'Final clue! Return north to the grand Amphitheater stage promenade to finish your Treasure Hunt!',
    x: 0,
    z: -67.5,
  },
];

export const DEFAULT_EVENT_STATE: EventState = {
  celebrationTheme: false,
  fireworksAllowed: false,
  updatedAt: 0,
};

export const DEFAULT_TREASURE_HUNT: TreasureHuntState = {
  active: false,
  roundId: 'round-1',
  title: 'Pre-Launch Treasure Hunt',
  scheduledAt: null,
  startedAt: null,
  stoppedAt: null,
};

export function subscribeEventState(cb: (state: EventState) => void): () => void {
  const r = ref(rtdb, 'event/state');
  return onValue(r, (snap) => {
    const val = snap.val() || {};
    cb({
      celebrationTheme: Boolean(val.celebrationTheme),
      fireworksAllowed: Boolean(val.fireworksAllowed),
      updatedAt: Number(val.updatedAt) || 0,
    });
  });
}

export async function setEventStatePatch(patch: Partial<EventState>): Promise<void> {
  await update(ref(rtdb, 'event/state'), {
    ...patch,
    updatedAt: Date.now(),
  });
}

export function subscribeTreasureHunt(cb: (state: TreasureHuntState) => void): () => void {
  const r = ref(rtdb, 'event/treasureHunt');
  return onValue(r, (snap) => {
    const val = snap.val() || {};
    cb({
      active: Boolean(val.active),
      roundId: String(val.roundId || 'round-1'),
      title: String(val.title || 'Pre-Launch Treasure Hunt'),
      scheduledAt: typeof val.scheduledAt === 'number' ? val.scheduledAt : null,
      startedAt: typeof val.startedAt === 'number' ? val.startedAt : null,
      stoppedAt: typeof val.stoppedAt === 'number' ? val.stoppedAt : null,
    });
  });
}

export async function launchTreasureHuntNow(title = 'Pre-Launch Treasure Hunt'): Promise<string> {
  const roundId = `round-${Date.now()}`;
  const now = Date.now();
  await set(ref(rtdb, 'event/treasureHunt'), {
    active: true,
    roundId,
    title: title.trim() || 'Pre-Launch Treasure Hunt',
    scheduledAt: null,
    startedAt: now,
    stoppedAt: null,
  });
  return roundId;
}

export async function scheduleTreasureHunt(
  scheduledAtMs: number,
  title = 'Pre-Launch Treasure Hunt'
): Promise<string> {
  const roundId = `round-${scheduledAtMs}`;
  await set(ref(rtdb, 'event/treasureHunt'), {
    active: false,
    roundId,
    title: title.trim() || 'Pre-Launch Treasure Hunt',
    scheduledAt: scheduledAtMs,
    startedAt: null,
    stoppedAt: null,
  });
  return roundId;
}

export async function activateScheduledHuntIfDue(hunt: TreasureHuntState): Promise<void> {
  if (hunt.active || !hunt.scheduledAt) return;
  if (Date.now() < hunt.scheduledAt) return;
  await update(ref(rtdb, 'event/treasureHunt'), {
    active: true,
    startedAt: hunt.scheduledAt,
    scheduledAt: null,
    stoppedAt: null,
  });
}

export async function stopTreasureHunt(): Promise<void> {
  await update(ref(rtdb, 'event/treasureHunt'), {
    active: false,
    scheduledAt: null,
    stoppedAt: Date.now(),
  });
}

export function subscribeLeaderboard(
  roundId: string,
  cb: (entries: LeaderboardEntry[]) => void
): () => void {
  if (!roundId) {
    cb([]);
    return () => {};
  }
  const r = ref(rtdb, `event/leaderboard/${roundId}`);
  return onValue(r, (snap) => {
    const val = snap.val() || {};
    const rows: LeaderboardEntry[] = Object.values(val).filter(Boolean) as LeaderboardEntry[];
    rows.sort((a, b) => {
      const aDone = typeof a.elapsedMs === 'number' && a.foundCount >= a.totalClues;
      const bDone = typeof b.elapsedMs === 'number' && b.foundCount >= b.totalClues;
      if (aDone && bDone) return (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity);
      if (aDone !== bDone) return aDone ? -1 : 1;
      if (b.foundCount !== a.foundCount) return b.foundCount - a.foundCount;
      return (a.updatedAt || 0) - (b.updatedAt || 0);
    });
    cb(rows);
  });
}

export async function updatePlayerProgress(
  roundId: string,
  entry: Omit<LeaderboardEntry, 'updatedAt'>
): Promise<void> {
  if (!roundId || !entry.userId) return;
  await set(ref(rtdb, `event/leaderboard/${roundId}/${entry.userId}`), {
    ...entry,
    updatedAt: Date.now(),
  });
}

export async function resetLeaderboard(roundId: string): Promise<void> {
  if (!roundId) return;
  await remove(ref(rtdb, `event/leaderboard/${roundId}`));
}

export async function triggerFireworkBurst(
  byName: string,
  centerX: number,
  centerZ: number,
  half: number
): Promise<void> {
  const bRef = push(ref(rtdb, 'event/fireworks'));
  await set(bRef, {
    id: bRef.key || `fw-${Date.now()}`,
    byName: byName || 'Guest',
    centerX,
    centerZ,
    half,
    ts: Date.now(),
  });
  // Self-prune after 12s so RTDB stays ultra-lightweight!
  window.setTimeout(() => {
    void remove(bRef).catch(() => {});
  }, 12000);
}

export function subscribeFireworkBursts(cb: (ev: FireworkBurstEvent) => void): () => void {
  const startedAt = Date.now();
  const r = ref(rtdb, 'event/fireworks');
  return onChildAdded(r, (snap) => {
    const val = snap.val();
    if (!val || !val.ts || val.ts < startedAt - 2000) return;
    cb(val as FireworkBurstEvent);
  });
}

export function formatElapsed(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const mins = Math.floor(clamped / 60000);
  const secs = Math.floor((clamped % 60000) / 1000);
  const tenths = Math.floor((clamped % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function playEventSFX(kind: 'clue' | 'victory' | 'firework'): void {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    if (kind === 'clue') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.001, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.07 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.38);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.4);
      });
    } else if (kind === 'victory') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        gain.gain.setValueAtTime(0.001, now + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.13, now + i * 0.09 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.7);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.75);
      });
    } else {
      // Soft sparkling firework pop
      const bufSize = Math.floor(ctx.sampleRate * 0.22);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 2.2);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100 + Math.random() * 700;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // ignore autoplay blocks silently
  }
}
