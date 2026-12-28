import type { CharacterPower, PowerSFXType } from './characterPowers';

let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  startOffset: number,
  duration: number,
  gainPeak: number
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  const now = ctx.currentTime + startOffset;
  osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.06, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.04);
}

function playNoise(ctx: AudioContext, startOffset: number, duration: number, freq: number, gainPeak: number, filterType: BiquadFilterType = 'bandpass') {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * duration));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  const now = ctx.currentTime + startOffset;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.05, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.04);
}

export function playPowerSFX(sfx: PowerSFXType, attenuation = 1) {
  const vol = Math.max(0.08, Math.min(1, attenuation));
  const ctx = getAudioCtx();
  if (!ctx) return;

  switch (sfx) {
    case 'domain_void':
      playTone(ctx, 'sine', 95, 36, 0, 2.2, 0.24 * vol);
      playTone(ctx, 'triangle', 520, 440, 0.08, 1.8, 0.11 * vol);
      playNoise(ctx, 0.0, 1.4, 900, 0.09 * vol, 'lowpass');
      break;
    case 'domain_shrine':
      playTone(ctx, 'sawtooth', 75, 32, 0, 2.2, 0.18 * vol);
      playTone(ctx, 'sine', 196, 185, 0.05, 2.0, 0.15 * vol);
      playNoise(ctx, 0, 1.2, 320, 0.12 * vol, 'lowpass');
      break;
    case 'arise':
      playTone(ctx, 'sawtooth', 62, 28, 0, 2.8, 0.20 * vol);
      playTone(ctx, 'sine', 148, 220, 0.15, 1.6, 0.13 * vol);
      playNoise(ctx, 0.1, 2.2, 420, 0.11 * vol, 'bandpass');
      break;
    case 'hollow_purple':
      playTone(ctx, 'sine', 180, 680, 0, 0.65, 0.12 * vol);
      playTone(ctx, 'sawtooth', 120, 42, 0.62, 1.2, 0.22 * vol);
      break;
    case 'teleport':
      playTone(ctx, 'sine', 280, 1320, 0, 0.22, 0.16 * vol);
      playTone(ctx, 'triangle', 1100, 180, 0.18, 0.28, 0.13 * vol);
      break;
    case 'thunder':
      playNoise(ctx, 0, 0.22, 2800, 0.22 * vol, 'highpass');
      playNoise(ctx, 0.08, 1.6, 220, 0.24 * vol, 'lowpass');
      break;
    case 'katana':
      playTone(ctx, 'sine', 2400, 1650, 0, 0.35, 0.11 * vol);
      playNoise(ctx, 0.02, 0.28, 3200, 0.16 * vol, 'bandpass');
      break;
    case 'repulsor':
      playTone(ctx, 'sine', 420, 1480, 0, 0.28, 0.11 * vol);
      playTone(ctx, 'sawtooth', 920, 180, 0.24, 0.45, 0.16 * vol);
      break;
    case 'railgun':
      playNoise(ctx, 0, 0.32, 1800, 0.20 * vol, 'bandpass');
      playTone(ctx, 'sawtooth', 880, 62, 0, 0.65, 0.22 * vol);
      break;
    case 'web':
      playNoise(ctx, 0, 0.14, 3800, 0.15 * vol, 'highpass');
      playTone(ctx, 'sine', 1600, 520, 0, 0.16, 0.10 * vol);
      break;
    case 'kick':
    case 'bass_drop':
      playTone(ctx, 'sine', 165, 38, 0, 0.52, 0.25 * vol);
      break;
    case 'haki':
      playTone(ctx, 'sawtooth', 110, 42, 0, 1.4, 0.20 * vol);
      playNoise(ctx, 0, 0.85, 900, 0.12 * vol, 'bandpass');
      break;
    case 'shloka':
      playTone(ctx, 'sine', 130.81, 130.81, 0, 4.0, 0.12 * vol);
      playTone(ctx, 'sine', 523.25, 520, 0, 2.4, 0.12 * vol);
      break;
    case 'bell':
      playTone(ctx, 'sine', 587.33, 585, 0, 2.0, 0.14 * vol);
      break;
    case 'crowd_goal':
      playNoise(ctx, 0, 2.0, 1100, 0.18 * vol, 'bandpass');
      playTone(ctx, 'triangle', 523, 784, 0.05, 0.28, 0.12 * vol);
      break;
    case 'money':
      playTone(ctx, 'sine', 1046.5, 1046.5, 0, 0.16, 0.13 * vol);
      playTone(ctx, 'sine', 1567.98, 1567.98, 0.1, 0.42, 0.15 * vol);
      break;
    case 'garba':
      [0, 0.22, 0.44, 0.66].forEach((t, i) => {
        playTone(ctx, 'triangle', i % 2 === 0 ? 180 : 260, 120, t, 0.16, 0.16 * vol);
      });
      break;
    case 'mic_drop':
      playTone(ctx, 'sine', 190, 48, 0.1, 0.38, 0.22 * vol);
      break;
    case 'playful':
      playTone(ctx, 'sine', 480, 960, 0, 0.16, 0.11 * vol);
      break;
    case 'ocean':
      playNoise(ctx, 0, 2.2, 520, 0.16 * vol, 'lowpass');
      break;
    case 'ice':
      [880, 1174, 1318].forEach((f, i) => {
        playTone(ctx, 'sine', f, f * 1.02, i * 0.08, 0.85, 0.08 * vol);
      });
      break;
    case 'cello':
      playTone(ctx, 'sawtooth', 110, 98, 0, 1.8, 0.13 * vol);
      break;
    case 'dragonfire':
      playNoise(ctx, 0, 2.0, 380, 0.22 * vol, 'lowpass');
      playTone(ctx, 'sawtooth', 95, 36, 0, 1.5, 0.16 * vol);
      break;
  }
}

export function playDomainShatterSFX() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playNoise(ctx, 0, 0.55, 2800, 0.22, 'highpass');
  playTone(ctx, 'triangle', 1680, 120, 0, 0.72, 0.16);
  playTone(ctx, 'sine', 220, 52, 0.05, 0.85, 0.18);
}

// ─── Reusable Official YouTube IFrame API Player (FRAME-SYNCED VFX!) ───────
let ytApiLoaded = false;
let ytApiReadyCallbacks: Array<() => void> = [];
let ytPlayer: any = null;
let ytPlayerReady = false;
let ytStopTimer: number | null = null;
let ytFadeTimer: number | null = null;
let ytFadeInterval: number | null = null;
let ytActiveVolPct = 88;
let ytActiveDurMs = 4000;
let ytSyncFired = false;
let pendingOnStart: (() => void) | null = null;
let pendingSyncFallbackTimer: number | null = null;
let activePlayerDiv: HTMLDivElement | null = null;

function ensureYTApi(cb: () => void) {
  if (typeof window === 'undefined') return;
  if ((window as any).YT?.Player) {
    cb();
    return;
  }
  ytApiReadyCallbacks.push(cb);
  if (ytApiLoaded) return;
  ytApiLoaded = true;
  const prev = (window as any).onYouTubeIframeAPIReady;
  (window as any).onYouTubeIframeAPIReady = () => {
    prev?.();
    const list = ytApiReadyCallbacks;
    ytApiReadyCallbacks = [];
    list.forEach((fn) => fn());
  };
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.async = true;
  document.head.appendChild(s);
}

function scheduleSyncedStop(durMs: number, baseVol: number) {
  if (ytStopTimer !== null) {
    window.clearTimeout(ytStopTimer);
    ytStopTimer = null;
  }
  if (ytFadeTimer !== null) {
    window.clearTimeout(ytFadeTimer);
    ytFadeTimer = null;
  }
  if (ytFadeInterval !== null) {
    window.clearInterval(ytFadeInterval);
    ytFadeInterval = null;
  }
  const fadeMs = Math.min(380, Math.max(180, durMs * 0.14));
  const fadeStart = Math.max(200, durMs - fadeMs);
  ytFadeTimer = window.setTimeout(() => {
    const startVol = baseVol;
    const steps = 6;
    let step = 0;
    ytFadeInterval = window.setInterval(() => {
      step++;
      const frac = Math.max(0, 1 - step / steps);
      try {
        ytPlayer?.setVolume?.(Math.round(startVol * frac));
      } catch {}
      if (step >= steps && ytFadeInterval !== null) {
        window.clearInterval(ytFadeInterval);
        ytFadeInterval = null;
      }
    }, fadeMs / steps);
  }, fadeStart);

  // Hard-stop right when the character action ends — ZERO lingering audio!
  ytStopTimer = window.setTimeout(() => {
    stopPowerYouTubeAudio();
  }, durMs);
}

function firePendingSyncOnce(didStartPlaying = false) {
  if (ytSyncFired) return;
  ytSyncFired = true;
  if (pendingSyncFallbackTimer !== null) {
    window.clearTimeout(pendingSyncFallbackTimer);
    pendingSyncFallbackTimer = null;
  }
  const fn = pendingOnStart;
  pendingOnStart = null;
  // Start the action-synced stop timer THE EXACT MILLISECOND real audio starts playing!
  if (didStartPlaying) {
    scheduleSyncedStop(ytActiveDurMs, ytActiveVolPct);
  }
  fn?.();
}

function ensurePersistentPlayer(onReady: (player: any) => void) {
  if (ytPlayer && ytPlayerReady) {
    onReady(ytPlayer);
    return;
  }
  ensureYTApi(() => {
    if (ytPlayer && ytPlayerReady) {
      onReady(ytPlayer);
      return;
    }
    if (!activePlayerDiv) {
      activePlayerDiv = document.createElement('div');
      activePlayerDiv.id = 'nw-power-yt-host';
      activePlayerDiv.setAttribute('aria-hidden', 'true');
      activePlayerDiv.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:200px;height:120px;opacity:0.001;pointer-events:none;';
      document.body.appendChild(activePlayerDiv);
    }
    const inner = document.createElement('div');
    inner.id = `nw-power-yt-${Date.now()}`;
    activePlayerDiv.innerHTML = '';
    activePlayerDiv.appendChild(inner);
    ytPlayer = new (window as any).YT.Player(inner.id, {
      height: '120',
      width: '200',
      playerVars: {
        autoplay: 0,
        controls: 0,
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: () => {
          ytPlayerReady = true;
          onReady(ytPlayer);
        },
        onStateChange: (ev: any) => {
          // 1 === YT.PlayerState.PLAYING -> FIRE VFX, ANIMATION & EXACT STOP TIMER TOGETHER!
          if (ev?.data === 1) {
            firePendingSyncOnce(true);
          } else if (ev?.data === 0) {
            stopPowerYouTubeAudio();
          }
        },
        onError: () => {
          stopPowerYouTubeAudio();
          firePendingSyncOnce(false);
        },
      },
    });
  });
}

/** Pre-warms the reusable YouTube player right on mount so first power click is lightning fast! */
export function prewarmPowerAudio() {
  ensurePersistentPlayer(() => {});
}

export function stopPowerYouTubeAudio() {
  if (ytStopTimer !== null) {
    window.clearTimeout(ytStopTimer);
    ytStopTimer = null;
  }
  if (ytFadeTimer !== null) {
    window.clearTimeout(ytFadeTimer);
    ytFadeTimer = null;
  }
  if (ytFadeInterval !== null) {
    window.clearInterval(ytFadeInterval);
    ytFadeInterval = null;
  }
  if (pendingSyncFallbackTimer !== null) {
    window.clearTimeout(pendingSyncFallbackTimer);
    pendingSyncFallbackTimer = null;
  }
  pendingOnStart = null;
  try {
    if (ytPlayer && ytPlayerReady) {
      if (typeof ytPlayer.pauseVideo === 'function') ytPlayer.pauseVideo();
      if (typeof ytPlayer.stopVideo === 'function') ytPlayer.stopVideo();
    }
  } catch {}
}

/**
 * Plays the REAL YouTube voice/sound clip via persistent YT.Player and invokes `onVisualStart`
 * THE EXACT MILLISECOND the real audio begins playing, then hard-stops RIGHT when the action ends!
 */
export function triggerPowerAudio(
  power: CharacterPower,
  distanceMeters = 0,
  onVisualStart?: () => void
) {
  const attenuation = distanceMeters <= 8 ? 1 : Math.max(0.18, 1 - distanceMeters / 85);
  try { window.speechSynthesis?.cancel(); } catch {}

  if (attenuation <= 0.18 && distanceMeters > 65) {
    onVisualStart?.();
    return;
  }

  if (!power.youtubeId) {
    stopPowerYouTubeAudio();
    playPowerSFX(power.sfx, attenuation);
    onVisualStart?.();
    return;
  }

  // Stop previous clip and register exact playback-synced visual trigger!
  stopPowerYouTubeAudio();
  ytSyncFired = false;
  pendingOnStart = onVisualStart || null;

  const volPct = Math.round(Math.max(15, Math.min(100, attenuation * 92)));
  // Strictly tie audio length to the character's actual action duration (zero trailing sound after pose ends!)
  const maxDurMs = Math.max(1800, power.durationMs + 250);
  ytActiveVolPct = volPct;
  ytActiveDurMs = maxDurMs;

  // Hard fallback after 1.6s so visuals never hang if YouTube blocks autoplay or fails
  pendingSyncFallbackTimer = window.setTimeout(() => {
    stopPowerYouTubeAudio();
    firePendingSyncOnce(false);
  }, 1600);

  ensurePersistentPlayer((player) => {
    try {
      player.unMute?.();
      player.setVolume?.(volPct);
      player.loadVideoById({
        videoId: power.youtubeId,
        startSeconds: 0,
        endSeconds: Math.ceil(maxDurMs / 1000) + 1,
      });
    } catch {
      stopPowerYouTubeAudio();
      firePendingSyncOnce(false);
    }
  });
}
