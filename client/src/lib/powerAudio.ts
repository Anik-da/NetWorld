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
      playTone(ctx, 'sine', 95, 36, 0, 2.2, 0.26 * vol);
      playTone(ctx, 'triangle', 520, 440, 0.08, 1.8, 0.12 * vol);
      playTone(ctx, 'sine', 1040, 880, 0.12, 1.4, 0.07 * vol);
      playNoise(ctx, 0.0, 1.4, 900, 0.09 * vol, 'lowpass');
      break;
    case 'domain_shrine':
      playTone(ctx, 'sawtooth', 75, 32, 0, 2.2, 0.20 * vol);
      playTone(ctx, 'sine', 196, 185, 0.05, 2.0, 0.16 * vol);
      playNoise(ctx, 0, 1.2, 320, 0.14 * vol, 'lowpass');
      break;
    case 'arise':
      playTone(ctx, 'sawtooth', 62, 28, 0, 2.8, 0.22 * vol);
      playTone(ctx, 'sine', 148, 220, 0.15, 1.6, 0.14 * vol);
      playTone(ctx, 'triangle', 296, 180, 0.4, 1.8, 0.09 * vol);
      playNoise(ctx, 0.1, 2.2, 420, 0.12 * vol, 'bandpass');
      break;
    case 'hollow_purple':
      playTone(ctx, 'sine', 180, 680, 0, 0.65, 0.14 * vol);
      playTone(ctx, 'sawtooth', 120, 42, 0.62, 1.2, 0.24 * vol);
      playNoise(ctx, 0.6, 1.0, 650, 0.18 * vol, 'lowpass');
      break;
    case 'teleport':
      playTone(ctx, 'sine', 280, 1320, 0, 0.22, 0.18 * vol);
      playTone(ctx, 'triangle', 1100, 180, 0.18, 0.28, 0.14 * vol);
      playNoise(ctx, 0.04, 0.25, 2400, 0.10 * vol, 'highpass');
      break;
    case 'thunder':
      playNoise(ctx, 0, 0.22, 2800, 0.24 * vol, 'highpass');
      playNoise(ctx, 0.08, 1.6, 220, 0.28 * vol, 'lowpass');
      playTone(ctx, 'sawtooth', 90, 28, 0.04, 1.4, 0.22 * vol);
      break;
    case 'katana':
      playTone(ctx, 'sine', 2400, 1650, 0, 0.35, 0.12 * vol);
      playNoise(ctx, 0.02, 0.28, 3200, 0.18 * vol, 'bandpass');
      playTone(ctx, 'triangle', 640, 140, 0.08, 0.32, 0.16 * vol);
      break;
    case 'repulsor':
      playTone(ctx, 'sine', 420, 1480, 0, 0.28, 0.12 * vol);
      playTone(ctx, 'sawtooth', 920, 180, 0.24, 0.45, 0.18 * vol);
      playNoise(ctx, 0.22, 0.35, 1600, 0.12 * vol, 'bandpass');
      break;
    case 'railgun':
      playNoise(ctx, 0, 0.32, 1800, 0.22 * vol, 'bandpass');
      playTone(ctx, 'sawtooth', 880, 62, 0, 0.65, 0.24 * vol);
      break;
    case 'web':
      playNoise(ctx, 0, 0.14, 3800, 0.16 * vol, 'highpass');
      playTone(ctx, 'sine', 1600, 520, 0, 0.16, 0.10 * vol);
      break;
    case 'kick':
    case 'bass_drop':
      playTone(ctx, 'sine', 165, 38, 0, 0.52, 0.28 * vol);
      playNoise(ctx, 0, 0.18, 460, 0.16 * vol, 'lowpass');
      break;
    case 'haki':
      playTone(ctx, 'sawtooth', 110, 42, 0, 1.4, 0.22 * vol);
      playTone(ctx, 'sine', 220, 198, 0.05, 1.4, 0.14 * vol);
      playNoise(ctx, 0, 0.85, 900, 0.14 * vol, 'bandpass');
      break;
    case 'shloka':
      // Resonant sacred temple bell & warm tanpura/Om drone!
      playTone(ctx, 'sine', 130.81, 130.81, 0, 4.2, 0.14 * vol);
      playTone(ctx, 'sine', 196.0, 196.0, 0, 4.0, 0.09 * vol);
      playTone(ctx, 'sine', 523.25, 520, 0, 2.6, 0.14 * vol);
      playTone(ctx, 'triangle', 1046.5, 1030, 0, 1.6, 0.06 * vol);
      break;
    case 'bell':
      playTone(ctx, 'sine', 587.33, 585, 0, 2.2, 0.16 * vol);
      playTone(ctx, 'triangle', 1174.66, 1170, 0, 1.4, 0.07 * vol);
      break;
    case 'crowd_goal':
      playNoise(ctx, 0, 2.4, 1100, 0.20 * vol, 'bandpass');
      playTone(ctx, 'triangle', 523, 784, 0.05, 0.28, 0.12 * vol);
      playTone(ctx, 'triangle', 659, 987, 0.28, 0.36, 0.14 * vol);
      break;
    case 'money':
      playTone(ctx, 'sine', 1046.5, 1046.5, 0, 0.16, 0.14 * vol);
      playTone(ctx, 'sine', 1567.98, 1567.98, 0.1, 0.42, 0.16 * vol);
      break;
    case 'garba':
      [0, 0.22, 0.44, 0.66].forEach((t, i) => {
        playTone(ctx, 'triangle', i % 2 === 0 ? 180 : 260, 120, t, 0.16, 0.18 * vol);
        playNoise(ctx, t, 0.08, 1600, 0.08 * vol, 'bandpass');
      });
      break;
    case 'mic_drop':
      playTone(ctx, 'sine', 190, 48, 0.1, 0.38, 0.24 * vol);
      playTone(ctx, 'triangle', 2200, 880, 0, 0.08, 0.09 * vol);
      break;
    case 'playful':
      playTone(ctx, 'sine', 480, 960, 0, 0.16, 0.12 * vol);
      playTone(ctx, 'sine', 640, 1280, 0.12, 0.18, 0.12 * vol);
      break;
    case 'ocean':
      playNoise(ctx, 0, 2.4, 520, 0.18 * vol, 'lowpass');
      playTone(ctx, 'sine', 330, 440, 0.15, 1.4, 0.08 * vol);
      break;
    case 'ice':
      [880, 1174, 1318, 1760].forEach((f, i) => {
        playTone(ctx, 'sine', f, f * 1.02, i * 0.08, 0.9, 0.09 * vol);
      });
      playNoise(ctx, 0, 1.8, 2200, 0.10 * vol, 'highpass');
      break;
    case 'cello':
      playTone(ctx, 'sawtooth', 110, 98, 0, 1.8, 0.14 * vol);
      playTone(ctx, 'sawtooth', 164.81, 146.83, 0.12, 1.8, 0.10 * vol);
      break;
    case 'dragonfire':
      playNoise(ctx, 0, 2.0, 380, 0.24 * vol, 'lowpass');
      playTone(ctx, 'sawtooth', 95, 36, 0, 1.5, 0.18 * vol);
      break;
  }
}

export function speakPowerDialogue(power: CharacterPower, volume = 0.9) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(power.dialogue);
    utter.lang = power.lang || 'en-US';
    utter.pitch = power.pitch ?? 1.0;
    utter.rate = power.rate ?? 1.0;
    utter.volume = Math.max(0.1, Math.min(1, volume));
    const voices = synth.getVoices();
    if (voices.length > 0) {
      const targetLang = (power.lang || 'en').toLowerCase().slice(0, 2);
      const match =
        voices.find((v) => v.lang.toLowerCase() === (power.lang || '').toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(targetLang)) ||
        voices[0];
      if (match) utter.voice = match;
    }
    synth.speak(utter);
  } catch {
    // speechSynthesis blocked or unavailable
  }
}

let ytPowerHost: HTMLDivElement | null = null;
let ytPowerTimer: number | null = null;

export function stopPowerYouTubeAudio() {
  if (ytPowerTimer !== null) {
    window.clearTimeout(ytPowerTimer);
    ytPowerTimer = null;
  }
  if (ytPowerHost && ytPowerHost.parentNode) {
    ytPowerHost.parentNode.removeChild(ytPowerHost);
  }
  ytPowerHost = null;
}

function playPowerYouTubeAudio(videoId: string, durationMs = 26000) {
  if (typeof document === 'undefined' || !videoId) return;
  stopPowerYouTubeAudio();
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-9999px';
  host.style.top = '-9999px';
  host.style.width = '200px';
  host.style.height = '120px';
  host.style.opacity = '0.001';
  host.style.pointerEvents = 'none';
  const origin = encodeURIComponent(window.location.origin);
  const iframe = document.createElement('iframe');
  iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&controls=0&playsinline=1&rel=0&enablejsapi=1&origin=${origin}`;
  iframe.width = '200';
  iframe.height = '120';
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
  iframe.style.border = '0';
  host.appendChild(iframe);
  document.body.appendChild(host);
  ytPowerHost = host;
  ytPowerTimer = window.setTimeout(() => {
    stopPowerYouTubeAudio();
  }, durationMs);
}

export function triggerPowerAudio(power: CharacterPower, distanceMeters = 0) {
  const attenuation = distanceMeters <= 8 ? 1 : Math.max(0.18, 1 - distanceMeters / 85);
  if (attenuation <= 0.18 && distanceMeters > 65) return;
  if (power.youtubeId) {
    // Play the REAL YouTube Short/video audio via official YouTube embed (cancel any synth speech so audio stays crystal clean!)
    try { window.speechSynthesis?.cancel(); } catch {}
    playPowerSFX('haki', attenuation * 0.45);
    playPowerYouTubeAudio(power.youtubeId, power.youtubeDurationMs || Math.max(18000, power.durationMs));
    return;
  }
  stopPowerYouTubeAudio();
  playPowerSFX(power.sfx, attenuation);
  if (distanceMeters < 48) {
    speakPowerDialogue(power, 0.9 * attenuation);
  }
}
