import { ref, onValue, push, remove, set, get, runTransaction } from 'firebase/database';
import { rtdb } from '@/lib/firebase';

export interface DJTrack {
  id: string;
  videoId: string;
  title: string;
  requestedBy: string;
  requestedById: string;
  addedAt: number;
  startedAt?: number;
}

export interface DJState {
  nowPlaying: DJTrack | null;
  queue: DJTrack[];
}

/**
 * Strictly extracts an 11-character YouTube video ID from ONLY YouTube URLs.
 * Rejects non-YouTube domains, arbitrary text, playlists without a video ID, etc.
 */
export function parseYouTubeVideoId(raw: string): string | null {
  const input = (raw || '').trim();
  if (!input) return null;
  let url: URL;
  try {
    url = new URL(input.startsWith('http') ? input : `https://${input}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  let id: string | null = null;

  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] || null;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    if (url.pathname === '/watch') {
      id = url.searchParams.get('v');
    } else if (
      url.pathname.startsWith('/shorts/') ||
      url.pathname.startsWith('/embed/') ||
      url.pathname.startsWith('/live/')
    ) {
      id = url.pathname.split('/')[2] || null;
    }
  } else {
    return null;
  }

  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
  return id;
}

/** Fetches the real song title via YouTube's public oEmbed API (no API key needed). */
export async function fetchYouTubeTitle(videoId: string): Promise<string> {
  try {
    const target = `https://www.youtube.com/watch?v=${videoId}`;
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(target)}&format=json`);
    if (res.ok) {
      const data = await res.json();
      if (data?.title) return String(data.title).slice(0, 90);
    }
  } catch {
    // Graceful fallback if offline or blocked
  }
  return `YouTube Song (${videoId})`;
}

/** Subscribes in real time to the shared Party Island DJ queue & now-playing state. */
export function subscribeDJState(onChange: (state: DJState) => void): () => void {
  const djRef = ref(rtdb, 'partyDJ');
  const unsub = onValue(djRef, (snap) => {
    const val = snap.val() || {};
    const np = val.nowPlaying && val.nowPlaying.videoId ? (val.nowPlaying as DJTrack) : null;
    const rawQ = val.queue || {};
    const queue: DJTrack[] = Object.keys(rawQ)
      .map((k) => ({ ...rawQ[k], id: k }))
      .filter((t) => Boolean(t.videoId))
      .sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
    onChange({ nowPlaying: np, queue });
  });
  return () => unsub();
}

/**
 * Adds a YouTube song request strictly in FIFO queue order:
 * - If NOTHING is currently playing: starts immediately as Now Playing!
 * - If a song IS playing: appends strictly to the END of the queue (waits until current song ends!).
 */
export async function requestYouTubeSong(
  rawUrl: string,
  user: { id: string; display_name: string }
): Promise<{ ok: true; mode: 'playing' | 'queued'; title: string; position: number } | { ok: false; error: string }> {
  const videoId = parseYouTubeVideoId(rawUrl);
  if (!videoId) {
    return {
      ok: false,
      error: 'Only valid YouTube song links are allowed (e.g. youtube.com/watch?v=... or youtu.be/...).',
    };
  }

  const title = await fetchYouTubeTitle(videoId);
  const now = Date.now();
  const baseTrack = {
    videoId,
    title,
    requestedBy: user.display_name || 'Guest',
    requestedById: user.id || 'guest',
    addedAt: now,
  };

  // Atomically check if Now Playing is empty — prevents 2 simultaneous requests from interrupting each other!
  const npRef = ref(rtdb, 'partyDJ/nowPlaying');
  let startedImmediately = false;
  await runTransaction(npRef, (cur) => {
    if (!cur || !cur.videoId) {
      startedImmediately = true;
      return { ...baseTrack, id: `np-${now}`, startedAt: now };
    }
    return undefined; // Abort transaction cleanly — keep current song playing uninterrupted!
  });

  if (startedImmediately) {
    return { ok: true, mode: 'playing', title, position: 0 };
  }

  // Otherwise push strictly to the end of the queue!
  const qRef = push(ref(rtdb, 'partyDJ/queue'));
  await set(qRef, { ...baseTrack, id: qRef.key || `q-${now}` });
  const snap = await get(ref(rtdb, 'partyDJ/queue'));
  const total = snap.exists() ? Object.keys(snap.val() || {}).length : 1;
  return { ok: true, mode: 'queued', title, position: total };
}

/**
 * Advances the queue ONLY when the currently playing song finishes.
 * Safe against multiple clients firing ENDED simultaneously (checks endedVideoId match inside transaction).
 */
export async function advanceDJQueue(endedVideoId: string): Promise<void> {
  const qSnap = await get(ref(rtdb, 'partyDJ/queue'));
  const rawQ = qSnap.val() || {};
  const list: Array<DJTrack & { key: string }> = Object.keys(rawQ)
    .map((k) => ({ ...rawQ[k], id: k, key: k }))
    .filter((t) => Boolean(t.videoId))
    .sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));

  const nextTrack = list[0] || null;
  const npRef = ref(rtdb, 'partyDJ/nowPlaying');
  let claimedNext = false;

  await runTransaction(npRef, (cur) => {
    if (!cur || cur.videoId !== endedVideoId) {
      return undefined; // Someone else already advanced it!
    }
    claimedNext = true;
    if (!nextTrack) return null; // Queue empty — smoothly returns to default Party Playlist
    return {
      id: nextTrack.key,
      videoId: nextTrack.videoId,
      title: nextTrack.title,
      requestedBy: nextTrack.requestedBy,
      requestedById: nextTrack.requestedById,
      addedAt: nextTrack.addedAt,
      startedAt: Date.now(),
    };
  });

  if (claimedNext && nextTrack) {
    await remove(ref(rtdb, `partyDJ/queue/${nextTrack.key}`)).catch(() => {});
  }
}

export async function removeQueuedSong(queueKey: string): Promise<void> {
  await remove(ref(rtdb, `partyDJ/queue/${queueKey}`)).catch(() => {});
}
