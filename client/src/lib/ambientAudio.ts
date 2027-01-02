export type IslandAudioType =
  | 'plaza'
  | 'conference'
  | 'lounge'
  | 'hub'
  | 'outdoor'
  | 'observatory'
  | 'arcade'
  | 'lagoon'
  | 'crystal'
  | 'party'
  | 'aurora'
  | 'startup'
  | 'creator'
  | 'career'
  | 'innovation'
  | 'learning'
  | 'community'
  | 'relaxation';

const ISLAND_TRACK_URLS: Record<IslandAudioType, string> = {
  plaza: '/audio/plaza.mp3',
  conference: '/audio/conference.mp3',
  lounge: '/audio/lounge.mp3',
  hub: '/audio/hub.mp3',
  outdoor: '/audio/outdoor.mp3',
  observatory: '/audio/observatory.mp3',
  arcade: '/audio/arcade.mp3',
  lagoon: '/audio/lagoon.mp3',
  crystal: '/audio/crystal.mp3',
  party: '/audio/party.mp3',
  aurora: '/audio/aurora.mp3',
  startup: '/audio/startup.mp3',
  creator: '/audio/creator.mp3',
  career: '/audio/career.mp3',
  innovation: '/audio/innovation.mp3',
  learning: '/audio/learning.mp3',
  community: '/audio/community.mp3',
  relaxation: '/audio/relaxation.mp3',
};

/**
 * Per-island background YouTube tracks (streamed officially via YouTube IFrame API).
 * All islands have curated music with smooth crossfade & voice-ducking!
 */
export const ISLAND_YOUTUBE_IDS: Partial<Record<IslandAudioType, string>> = {
  plaza: 'cKoTJl4srrM',        // Fredji - Welcome Sunshine (Welcome Plaza)
  conference: '1ZYbU82GVz4',   // Peder B. Helland - Flying (Conference Amphitheater)
  lounge: 'MYPVQccHhAQ',       // Cozy Coffee Shop Smooth Piano Jazz (Sky Conservatory)
  hub: 'lTRiuFIWV54',          // Lofi Girl - 1 A.M Study Session (Innovation Hub)
  outdoor: 'I3OJUwILelU',      // Relaxing Piano & Flowing Water (Outdoor Gardens)
  observatory: '1ZYbU82GVz4',  // Celestial ambient piano (Marina Observatory)
  arcade: 'lTRiuFIWV54',       // Serene lo-fi zen beats (Zen Tea Pavilion)
  lagoon: 'I3OJUwILelU',       // Flowing water sanctuary (Infinity Lagoon)
  crystal: 'MYPVQccHhAQ',      // Warm twilight jazz (Sunset Art Gallery)
  aurora: '1ZYbU82GVz4',       // Serene forest piano (Redwood Overlook)
  startup: 'MYPVQccHhAQ',      // Executive warm lounge jazz (Startup & Founder Island)
  creator: 'lTRiuFIWV54',      // Lo-fi studio beats (Creator Island)
  career: '1ZYbU82GVz4',       // Calm focused piano (Career & Opportunity Island)
  innovation: 'lTRiuFIWV54',   // Crisp study/build lo-fi (Innovation Island)
  learning: '1ZYbU82GVz4',     // Peaceful classroom piano (Learning Island)
  community: 'cKoTJl4srrM',    // Warm upbeat acoustic (Global Community Island)
  relaxation: 'I3OJUwILelU',   // Flowing water & piano (Relaxation Island)
};

/**
 * Dedicated YouTube Playlists for festival/event islands!
 * Everyone standing on the Party island hears the exact same party playlist automatically!
 */
export const ISLAND_PLAYLIST_IDS: Partial<Record<IslandAudioType, string>> = {
  party: 'OLAK5uy_mD1ng7_4ruI7eVLv8uk7iCXiuSX2fmqMs',
};
const PARTY_DEFAULT_VIDEO_ID = '_v3npggNXcw'; // HUSS HUSS FUNK (fallback if OLAK5uy_ playlist container stalls)

const PARTY_BG_VOLUME = 52;     // Energetic festival vibe on Solaris Party Arena
const PARTY_DUCKED_VOLUME = 28; // Audible even on MacBook speakers under CoreAudio voice processing!

export const OCEAN_YOUTUBE_ID = 'bn9F19Hi1Lk'; // 11-hour high-quality stereo rolling ocean waves
const OCEAN_MAX_VOLUME = 3;     // Very soft subtle background surf volume
const OCEAN_DUCKED_VOLUME = 1;  // Barely audible while talking so voices stay crisp

// Distinct harmonic ambient chord per island (fallback when neither .mp3 nor YouTube track is set)
const ISLAND_CHORDS: Record<IslandAudioType, number[]> = {
  plaza: [130.81, 196.0, 261.63, 329.63],        // Warm sunlit C major
  conference: [110.0, 164.81, 220.0],            // Calm focused A fifth
  lounge: [146.83, 174.61, 220.0, 261.63],       // Cozy velvet D minor 7
  hub: [164.81, 246.94, 329.63, 392.0],          // Crisp airy E minor 7
  outdoor: [174.61, 220.0, 261.63, 349.23],      // Serene botanical F major
  observatory: [196.0, 246.94, 293.66, 392.0],   // Celestial shimmering G major
  arcade: [123.47, 185.0, 246.94, 311.13],       // Futuristic cyber B major/fifth
  lagoon: [138.59, 207.65, 277.18, 329.63],      // Ethereal water C# minor 7
  crystal: [155.56, 196.0, 233.08, 311.13],      // Glowing sunset Eb major
  party: [130.81, 164.81, 196.0, 246.94],        // Bright festival C maj7
  aurora: [146.83, 185.0, 220.0, 277.18],        // Dreamy aurora D maj7
  startup: [146.83, 174.61, 220.0, 261.63],      // Executive warm D min 7
  creator: [164.81, 196.0, 246.94, 293.66],      // Studio warm E min 7
  career: [110.0, 164.81, 220.0, 261.63],        // Focused A min
  innovation: [196.0, 246.94, 293.66, 392.0],    // Bright crisp G maj
  learning: [174.61, 220.0, 261.63, 329.63],     // Calm F maj 7
  community: [130.81, 196.0, 261.63, 329.63],    // Welcoming C maj
  relaxation: [138.59, 207.65, 277.18, 329.63],  // Serene C# min 7
};

const BG_VOLUME = 26;     // Gentle background level (0–100): neither too loud nor too quiet
const DUCKED_VOLUME = 16; // Gentle ducking so songs stay audible on MacBook speakers too!

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

/**
 * Zone-aware 5-island music crossfader with smart voice-ducking:
 * 1. Plays local `/audio/<island>.mp3` if present
 * 2. Otherwise streams official YouTube IFrame background track if mapped in ISLAND_YOUTUBE_IDS
 * 3. Otherwise plays a gentle island-specific Web Audio ambient chord
 *
 * Smoothly ducks volume whenever anyone is speaking or in a Voice Circle/huddle.
 * Controlled strictly by the top-right Speaker toggle button.
 */
export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private padGain: GainNode | null = null;
  private audioEls: Partial<Record<IslandAudioType, HTMLAudioElement>> = {};
  private availableTracks: Partial<Record<IslandAudioType, boolean>> = {};
  private ytPlayers: Partial<Record<IslandAudioType, any>> = {};
  private ytReady: Partial<Record<IslandAudioType, boolean>> = {};
  private ytVolumes: Record<IslandAudioType, number> = {
    plaza: 0,
    conference: 0,
    lounge: 0,
    hub: 0,
    outdoor: 0,
    observatory: 0,
    arcade: 0,
    lagoon: 0,
    crystal: 0,
    party: 0,
    aurora: 0,
    startup: 0,
    creator: 0,
    career: 0,
    innovation: 0,
    learning: 0,
    community: 0,
    relaxation: 0,
  };
  private partyPlayer: any = null;
  private partyReady = false;
  private partyVol = 0;
  private partyTimer: number | null = null;
  private partyQueuePlayer: any = null;
  private partyQueueReady = false;
  private partyQueueLoadedId: string | null = null;
  private partyQueueVol = 0;
  private partyQueueTrack: { videoId: string; startedAt?: number } | null = null;
  private partyLastSyncSeek = 0;
  private partyAudioBlocked: boolean | null = null;
  private onPartyTrackEnded?: (videoId: string) => void;
  private oceanPlayer: any = null;
  private oceanReady = false;
  private oceanProximity = 0;
  private oceanVol = 0;
  private oceanUnlocked = false;
  private oceanTimer: number | null = null;
  private ytContainer: HTMLDivElement | null = null;
  private surfGain: GainNode | null = null;
  private currentIsland: IslandAudioType = 'plaza';
  private running = false;
  private hardMuted = false;
  private voiceDucking = false;
  private fadeTimer: number | null = null;
  private targetVolumes: Record<IslandAudioType, number> = {
    plaza: 0,
    conference: 0,
    lounge: 0,
    hub: 0,
    outdoor: 0,
    observatory: 0,
    arcade: 0,
    lagoon: 0,
    crystal: 0,
    party: 0,
    aurora: 0,
    startup: 0,
    creator: 0,
    career: 0,
    innovation: 0,
    learning: 0,
    community: 0,
    relaxation: 0,
  };

  isHardMuted(): boolean {
    return this.hardMuted;
  }

  private isAutoAudioActive(): boolean {
    if (this.hardMuted) return false;
    if (this.currentIsland === 'party') return true;
    if (this.oceanPlayer && this.oceanProximity > 0.04) return true;
    return false;
  }

  private silencePlayer(p: any) {
    try {
      p?.setVolume?.(0);
      p?.mute?.();
      p?.pauseVideo?.();
    } catch {
      // ignore player transition states
    }
  }

  toggle(): boolean {
    if (this.running || this.isAutoAudioActive()) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  setIsland(island: IslandAudioType) {
    if (island === this.currentIsland) return;
    this.currentIsland = island;
    // Automatically fire up the shared DJ Queue or default YouTube PARTY PLAYLIST on Solaris Party Arena!
    if (island === 'party' && this.oceanUnlocked && !this.hardMuted) {
      if (this.partyQueueTrack) this.ensurePartyQueuePlayer(this.partyQueueTrack.videoId);
      else this.ensurePartyPlaylistPlayer();
    }
    if (!this.running || this.hardMuted) return;
    this.applyIslandAudio(island);
  }

  /**
   * Unlocks & immediately starts/unmutes Party DJ audio inside a direct user click gesture!
   * When explicitUnmute is false (e.g. mic toggle or Burst FX), respects an explicit user mute.
   */
  forcePlayPartyAudio(explicitUnmute = false) {
    if (this.hardMuted && !explicitUnmute) return;
    if (explicitUnmute && this.hardMuted) {
      this.hardMuted = false;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nw-audio-mute-change', { detail: { muted: false } }));
      }
    }
    this.unlockOceanAmbience();
    if (this.partyQueueTrack?.videoId) {
      this.ensurePartyQueuePlayer(this.partyQueueTrack.videoId);
      try {
        if (this.partyQueuePlayer && this.partyQueueReady) {
          this.partyQueuePlayer.unMute?.();
          const maxVol = this.voiceDucking ? PARTY_DUCKED_VOLUME : PARTY_BG_VOLUME;
          this.partyQueueVol = maxVol;
          this.partyQueuePlayer.setVolume?.(maxVol);
          this.partyQueuePlayer.playVideo?.();
        }
      } catch {
        // ignore transition states
      }
    } else {
      this.ensurePartyPlaylistPlayer();
      try {
        if (this.partyPlayer && this.partyReady) {
          this.partyPlayer.unMute?.();
          const maxVol = this.voiceDucking ? PARTY_DUCKED_VOLUME : PARTY_BG_VOLUME;
          this.partyVol = maxVol;
          this.partyPlayer.setVolume?.(maxVol);
          this.partyPlayer.playVideo?.();
        }
      } catch {
        // ignore transition states
      }
    }
    this.emitPartyAudioState(false);
  }

  /**
   * Re-unmutes & resumes active YouTube players after mic activation!
   * Fixes macOS / MacBook CoreAudio & Safari VoiceProcessingIO pausing background iframes when the mic turns on.
   * Respects explicit user mute — NEVER restarts audio the user stopped!
   */
  resumeAfterMicToggle() {
    if (this.hardMuted) return;
    if (this.currentIsland === 'party') {
      this.forcePlayPartyAudio(false);
    }
    if (this.running) {
      const p = this.ytPlayers[this.currentIsland];
      if (p && this.ytReady[this.currentIsland]) {
        try {
          p.unMute?.();
          p.playVideo?.();
        } catch {
          // ignore
        }
      }
    }
    if (this.oceanPlayer && this.oceanReady && this.oceanProximity > 0.04) {
      try {
        this.oceanPlayer.unMute?.();
        this.oceanPlayer.playVideo?.();
      } catch {
        // ignore
      }
    }
  }

  private emitPartyAudioState(blocked: boolean) {
    if (this.partyAudioBlocked === blocked) return;
    this.partyAudioBlocked = blocked;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nw-party-audio-state', { detail: { blocked } }));
    }
  }

  setPartyQueueTrack(
    track: { videoId: string; startedAt?: number } | null,
    onEnded?: (videoId: string) => void
  ) {
    this.partyQueueTrack = track;
    this.onPartyTrackEnded = onEnded;
    this.partyLastSyncSeek = 0;
    if (!track) {
      this.partyQueueLoadedId = null;
      if (this.currentIsland === 'party' && this.oceanUnlocked) {
        this.ensurePartyPlaylistPlayer();
      }
      return;
    }
    if (this.oceanUnlocked && !this.hardMuted && this.currentIsland === 'party') {
      this.ensurePartyQueuePlayer(track.videoId);
    }
  }

  /** Smoothly lowers background music while people are talking so conversations are never interrupted. */
  setVoiceActive(active: boolean) {
    this.voiceDucking = active;
    if (this.ctx && this.master && this.running && !this.hardMuted) {
      this.master.gain.setTargetAtTime(active ? 0.38 : 0.65, this.ctx.currentTime, 0.25);
    }
  }

  /** Updates realistic ocean wave proximity: 0 deep inside an island, 1 right by ocean edge or on bridges. */
  setOceanProximity(prox: number) {
    this.oceanProximity = Math.max(0, Math.min(1, prox));
    if (this.oceanUnlocked && !this.hardMuted && this.oceanProximity > 0.04 && !this.oceanPlayer) {
      this.ensureOceanPlayer();
    }
  }

  /**
   * Unlocks natural environmental ocean wave sounds on the user's first click/key gesture.
   * Respects explicit user mute via the top-right Speaker toggle button.
   */
  unlockOceanAmbience() {
    if (this.hardMuted) return;
    if (this.oceanUnlocked) return;
    this.oceanUnlocked = true;
    this.ensureOceanPlayer();
    if (this.currentIsland === 'party') {
      this.ensurePartyPlaylistPlayer();
    }
    if (this.partyTimer === null) {
      this.partyTimer = window.setInterval(() => {
        if (this.hardMuted) {
          this.partyVol = 0;
          this.partyQueueVol = 0;
          if (this.partyQueuePlayer && this.partyQueueReady) this.silencePlayer(this.partyQueuePlayer);
          if (this.partyPlayer && this.partyReady) this.silencePlayer(this.partyPlayer);
          return;
        }
        const onParty = this.currentIsland === 'party';
        const maxVol = this.voiceDucking ? PARTY_DUCKED_VOLUME : PARTY_BG_VOLUME;
        const hasQueueTrack = Boolean(this.partyQueueTrack?.videoId);

        // 1) DJ Requested Queue Song (highest priority on Party Island!)
        if (onParty && hasQueueTrack && this.partyQueueTrack) {
          this.ensurePartyQueuePlayer(this.partyQueueTrack.videoId);
        }
        if (this.partyQueuePlayer && this.partyQueueReady) {
          const tgtQ = onParty && hasQueueTrack ? maxVol : 0;
          this.partyQueueVol += (tgtQ - this.partyQueueVol) * 0.22;
          try {
            if (onParty && hasQueueTrack) {
              this.partyQueuePlayer.unMute?.();
            }
            this.partyQueuePlayer.setVolume(Math.round(Math.max(0, Math.min(100, this.partyQueueVol))));
            const st = this.partyQueuePlayer.getPlayerState?.();
            if (onParty && hasQueueTrack) {
              const targetSec = this.partyQueueTrack!.startedAt
                ? Math.max(0, Math.floor((Date.now() - this.partyQueueTrack!.startedAt) / 1000))
                : 0;
              const durSec = Number(this.partyQueuePlayer.getDuration?.() || 0);
              if (durSec > 5 && targetSec >= durSec - 1 && this.partyQueueLoadedId === this.partyQueueTrack!.videoId) {
                this.onPartyTrackEnded?.(this.partyQueueTrack!.videoId);
              } else if (this.partyQueueLoadedId !== this.partyQueueTrack!.videoId) {
                this.partyQueueLoadedId = this.partyQueueTrack!.videoId;
                this.partyLastSyncSeek = Date.now();
                this.partyQueuePlayer.loadVideoById({ videoId: this.partyQueueTrack!.videoId, startSeconds: targetSec });
              } else if (st !== 1 && st !== 3 && st !== 0) {
                this.partyQueuePlayer.playVideo();
                if (st === -1 || st === 5 || st === 2) this.emitPartyAudioState(true);
              } else if (st === 1) {
                this.emitPartyAudioState(false);
                // Keep every visitor synced to the same timestamp of the live DJ song!
                const curSec = Number(this.partyQueuePlayer.getCurrentTime?.() || 0);
                if (Date.now() - this.partyLastSyncSeek > 5000 && Math.abs(curSec - targetSec) > 4.5 && targetSec > 1) {
                  this.partyLastSyncSeek = Date.now();
                  this.partyQueuePlayer.seekTo?.(targetSec, true);
                }
              }
            } else if (this.partyQueueVol < 0.5 && st === 1) {
              this.partyQueuePlayer.pauseVideo();
            }
          } catch {
            // ignore player transition states
          }
        }

        // 2) Fallback Party Playlist (plays seamlessly whenever queue is empty!)
        if (this.partyPlayer && this.partyReady) {
          const tgt = onParty && !hasQueueTrack ? maxVol : 0;
          const nextP = this.partyVol + (tgt - this.partyVol) * 0.18;
          this.partyVol = nextP;
          try {
            if (onParty && !hasQueueTrack) this.partyPlayer.unMute?.();
            this.partyPlayer.setVolume(Math.round(Math.max(0, Math.min(100, nextP))));
            const st = this.partyPlayer.getPlayerState?.();
            if (onParty && !hasQueueTrack && st !== 1 && st !== 3) {
              this.partyPlayer.playVideo();
              if (st === -1 || st === 5 || st === 2) this.emitPartyAudioState(true);
            } else if (onParty && !hasQueueTrack && st === 1) {
              this.emitPartyAudioState(false);
            } else if ((!onParty || hasQueueTrack) && nextP < 0.5 && st === 1) {
              this.partyPlayer.pauseVideo();
            }
          } catch {
            // ignore player transition states
          }
        }
      }, 90);
    }
    if (this.oceanTimer === null) {
      this.oceanTimer = window.setInterval(() => {
        if (!this.oceanPlayer || !this.oceanReady) return;
        if (this.hardMuted) {
          this.oceanVol = 0;
          this.silencePlayer(this.oceanPlayer);
          return;
        }
        const activeOcean = this.oceanProximity > 0.04;
        const maxVol = this.voiceDucking ? OCEAN_DUCKED_VOLUME : OCEAN_MAX_VOLUME;
        const oceanTgt = activeOcean ? maxVol * this.oceanProximity : 0;
        const nextO = this.oceanVol + (oceanTgt - this.oceanVol) * 0.14;
        this.oceanVol = nextO;
        try {
          if (activeOcean) this.oceanPlayer.unMute?.();
          this.oceanPlayer.setVolume(Math.round(Math.max(0, Math.min(100, nextO))));
          const st = this.oceanPlayer.getPlayerState?.();
          if (activeOcean && st !== 1 && st !== 3) {
            this.oceanPlayer.playVideo();
          } else if (!activeOcean && nextO < 0.5 && st === 1) {
            this.oceanPlayer.pauseVideo();
          }
        } catch {
          // ignore player transition states
        }
      }, 90);
    }
  }

  dispose() {
    this.stop();
    if (this.partyTimer !== null) {
      window.clearInterval(this.partyTimer);
      this.partyTimer = null;
    }
    this.partyVol = 0;
    this.partyQueueVol = 0;
    try {
      this.partyPlayer?.setVolume?.(0);
      this.partyPlayer?.pauseVideo?.();
      this.partyQueuePlayer?.setVolume?.(0);
      this.partyQueuePlayer?.pauseVideo?.();
    } catch {
      // ignore
    }
    if (this.oceanTimer !== null) {
      window.clearInterval(this.oceanTimer);
      this.oceanTimer = null;
    }
    this.oceanVol = 0;
    try {
      this.oceanPlayer?.setVolume?.(0);
      this.oceanPlayer?.pauseVideo?.();
    } catch {
      // ignore
    }
  }

  getIsland(): IslandAudioType {
    return this.currentIsland;
  }

  private async ensureTrackProbe(island: IslandAudioType): Promise<boolean> {
    if (this.availableTracks[island] !== undefined) return Boolean(this.availableTracks[island]);
    try {
      const res = await fetch(ISLAND_TRACK_URLS[island], { method: 'HEAD' });
      const ct = res.headers.get('content-type') || '';
      const ok = res.ok && ct.startsWith('audio/');
      this.availableTracks[island] = ok;
      return ok;
    } catch {
      this.availableTracks[island] = false;
      return false;
    }
  }

  private async ensureYouTubePlayer(island: IslandAudioType, videoId: string) {
    if (this.ytPlayers[island]) return;
    await loadYouTubeIframeAPI();
    if (!window.YT?.Player || this.ytPlayers[island]) return;

    if (!this.ytContainer) {
      const c = document.createElement('div');
      c.id = 'nw-ambient-yt-host';
      c.style.position = 'fixed';
      c.style.left = '-9999px';
      c.style.bottom = '0';
      c.style.width = '1px';
      c.style.height = '1px';
      c.style.opacity = '0';
      c.style.pointerEvents = 'none';
      document.body.appendChild(c);
      this.ytContainer = c;
    }

    const slot = document.createElement('div');
    slot.id = `nw-yt-${island}`;
    this.ytContainer.appendChild(slot);

    this.ytPlayers[island] = new window.YT.Player(slot.id, {
      width: '1',
      height: '1',
      videoId,
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        loop: 1,
        playlist: videoId,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
      },
      events: {
        onReady: (e: any) => {
          this.ytReady[island] = true;
          e.target.setVolume(0);
          if (this.running && !this.hardMuted && this.currentIsland === island) {
            e.target.unMute?.();
            e.target.playVideo();
          } else {
            this.silencePlayer(e.target);
          }
        },
        onStateChange: (e: any) => {
          // Ensure seamless repeat if track finishes
          if (e.data === 0 && this.running && !this.hardMuted && this.currentIsland === island) {
            e.target.seekTo(0);
            e.target.playVideo();
          }
        },
      },
    });
  }

  private async ensurePartyQueuePlayer(videoId: string) {
    if (this.partyQueuePlayer) return;
    await loadYouTubeIframeAPI();
    if (!window.YT?.Player || this.partyQueuePlayer) return;

    if (!this.ytContainer) {
      const c = document.createElement('div');
      c.id = 'nw-ambient-yt-host';
      c.style.position = 'fixed';
      c.style.left = '-9999px';
      c.style.bottom = '0';
      c.style.width = '1px';
      c.style.height = '1px';
      c.style.opacity = '0';
      c.style.pointerEvents = 'none';
      document.body.appendChild(c);
      this.ytContainer = c;
    }

    const slot = document.createElement('div');
    slot.id = 'nw-yt-party-queue';
    this.ytContainer.appendChild(slot);
    this.partyQueueLoadedId = videoId;

    const startSec = this.partyQueueTrack?.startedAt
      ? Math.max(0, Math.floor((Date.now() - this.partyQueueTrack.startedAt) / 1000))
      : 0;

    this.partyQueuePlayer = new window.YT.Player(slot.id, {
      width: '1',
      height: '1',
      videoId,
      playerVars: {
        autoplay: 1,
        start: startSec,
        controls: 0,
        disablekb: 1,
        modestbranding: 1,
        playsinline: 1,
        origin: window.location.origin,
        rel: 0,
      },
      events: {
        onReady: (e: any) => {
          this.partyQueueReady = true;
          try {
            e.target.getIframe?.()?.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
            e.target.unMute?.();
          } catch {
            // ignore
          }
          e.target.setVolume(0);
          if (!this.hardMuted && this.currentIsland === 'party' && this.partyQueueTrack) {
            e.target.playVideo();
          } else {
            this.silencePlayer(e.target);
          }
        },
        onStateChange: (e: any) => {
          // ONLY advance to the next queued song when the current one ENDS (state 0)!
          if (e.data === 0 && this.partyQueueTrack) {
            const endedId = this.partyQueueTrack.videoId;
            this.onPartyTrackEnded?.(endedId);
          } else if (e.data === 1 && !this.hardMuted && this.currentIsland === 'party') {
            this.emitPartyAudioState(false);
          }
        },
        onError: () => {
          // If a requested YouTube video blocks embedding (101/150) or is deleted, notify & advance queue cleanly!
          if (this.partyQueueTrack) {
            const badId = this.partyQueueTrack.videoId;
            window.dispatchEvent(new CustomEvent('nw-dj-error', { detail: 'That YouTube track cannot be embedded — skipping to next song in queue.' }));
            this.onPartyTrackEnded?.(badId);
          }
        },
      },
    });
  }

  private async ensurePartyPlaylistPlayer() {
    const playlistId = ISLAND_PLAYLIST_IDS.party;
    if (!playlistId || this.partyPlayer) return;
    await loadYouTubeIframeAPI();
    if (!window.YT?.Player || this.partyPlayer) return;

    if (!this.ytContainer) {
      const c = document.createElement('div');
      c.id = 'nw-ambient-yt-host';
      c.style.position = 'fixed';
      c.style.left = '-9999px';
      c.style.bottom = '0';
      c.style.width = '1px';
      c.style.height = '1px';
      c.style.opacity = '0';
      c.style.pointerEvents = 'none';
      document.body.appendChild(c);
      this.ytContainer = c;
    }

    const slot = document.createElement('div');
    slot.id = 'nw-yt-party-playlist';
    this.ytContainer.appendChild(slot);

    this.partyPlayer = new window.YT.Player(slot.id, {
      width: '1',
      height: '1',
      videoId: PARTY_DEFAULT_VIDEO_ID,
      playerVars: {
        listType: 'playlist',
        list: playlistId,
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        loop: 1,
        modestbranding: 1,
        playsinline: 1,
        origin: window.location.origin,
        rel: 0,
      },
      events: {
        onReady: (e: any) => {
          this.partyReady = true;
          try {
            e.target.getIframe?.()?.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
            e.target.unMute?.();
          } catch {
            // ignore
          }
          e.target.setVolume(0);
          e.target.setLoop?.(true);
          if (!this.hardMuted && this.currentIsland === 'party' && !this.partyQueueTrack?.videoId) {
            e.target.playVideo();
          } else {
            this.silencePlayer(e.target);
          }
        },
        onStateChange: (e: any) => {
          if (e.data === 0 && !this.hardMuted && this.currentIsland === 'party' && !this.partyQueueTrack?.videoId) {
            e.target.playVideoAt?.(0);
          } else if (e.data === 1 && !this.hardMuted && this.currentIsland === 'party' && !this.partyQueueTrack?.videoId) {
            this.emitPartyAudioState(false);
          }
        },
        onError: () => {
          // If the OLAK5uy_ album container fails in an iframe, play its confirmed embeddable lead track directly!
          try {
            this.partyPlayer?.loadVideoById?.(PARTY_DEFAULT_VIDEO_ID);
          } catch {
            // ignore
          }
        },
      },
    });
  }

  private async ensureOceanPlayer() {
    if (this.oceanPlayer) return;
    await loadYouTubeIframeAPI();
    if (!window.YT?.Player || this.oceanPlayer) return;

    if (!this.ytContainer) {
      const c = document.createElement('div');
      c.id = 'nw-ambient-yt-host';
      c.style.position = 'fixed';
      c.style.left = '-9999px';
      c.style.bottom = '0';
      c.style.width = '1px';
      c.style.height = '1px';
      c.style.opacity = '0';
      c.style.pointerEvents = 'none';
      document.body.appendChild(c);
      this.ytContainer = c;
    }

    const slot = document.createElement('div');
    slot.id = 'nw-yt-ocean';
    this.ytContainer.appendChild(slot);

    this.oceanPlayer = new window.YT.Player(slot.id, {
      width: '1',
      height: '1',
      videoId: OCEAN_YOUTUBE_ID,
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        loop: 1,
        playlist: OCEAN_YOUTUBE_ID,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
      },
      events: {
        onReady: (e: any) => {
          this.oceanReady = true;
          e.target.setVolume(0);
          // Fade down synthetic surf hiss once real stereo waves are ready
          if (this.ctx && this.surfGain) {
            this.surfGain.gain.linearRampToValueAtTime(0.0, this.ctx.currentTime + 1.0);
          }
          if (!this.hardMuted && this.oceanProximity > 0.04) {
            e.target.playVideo();
          } else {
            this.silencePlayer(e.target);
          }
        },
        onStateChange: (e: any) => {
          if (e.data === 0 && !this.hardMuted && this.oceanProximity > 0.04) {
            e.target.seekTo(0);
            e.target.playVideo();
          }
        },
      },
    });
  }

  private async applyIslandAudio(island: IslandAudioType) {
    // Update fallback synth chord smoothly
    if (this.ctx && this.padOscs.length) {
      const chord = ISLAND_CHORDS[island];
      const now = this.ctx.currentTime;
      this.padOscs.forEach((osc, i) => {
        const freq = chord[i % chord.length];
        osc.frequency.exponentialRampToValueAtTime(freq, now + 1.4);
      });
    }

    // Priority 1: uploaded local .mp3 for this island
    const hasFile = await this.ensureTrackProbe(island);
    if (!this.running || this.currentIsland !== island) return;

    const ytId = !hasFile ? ISLAND_YOUTUBE_IDS[island] : undefined;

    (Object.keys(this.targetVolumes) as IslandAudioType[]).forEach((k) => {
      this.targetVolumes[k] = k === island && hasFile ? 0.28 : 0;
    });

    if (hasFile) {
      if (!this.audioEls[island]) {
        const el = new Audio(ISLAND_TRACK_URLS[island]);
        el.loop = true;
        el.volume = 0;
        this.audioEls[island] = el;
      }
      this.audioEls[island]?.play().catch(() => {});
      if (this.ctx && this.padGain) {
        this.padGain.gain.linearRampToValueAtTime(0.0, this.ctx.currentTime + 1.0);
      }
    } else if (ytId) {
      // Priority 2: official YouTube IFrame background stream (soft volume + ducking!)
      await this.ensureYouTubePlayer(island, ytId);
      if (this.running && this.currentIsland === island && this.ytReady[island]) {
        this.ytPlayers[island]?.playVideo?.();
      }
      if (this.ctx && this.padGain) {
        this.padGain.gain.linearRampToValueAtTime(0.0, this.ctx.currentTime + 1.0);
      }
    } else if (this.ctx && this.padGain) {
      // Priority 3: gentle synthesized ambient soundscape
      this.padGain.gain.linearRampToValueAtTime(0.022, this.ctx.currentTime + 1.2);
    }
  }

  start() {
    this.hardMuted = false;
    if (this.running) return;
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    // Filtered pink-ish coastal surf noise modulated gently by a slow LFO
    const bufSize = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 0.5;
    }
    const surf = ctx.createBufferSource();
    surf.buffer = buf;
    surf.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;

    const surfGain = ctx.createGain();
    surfGain.gain.value = 0.006;
    this.surfGain = surfGain;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    surf.connect(filter);
    filter.connect(surfGain);
    surfGain.connect(master);

    // Island-specific harmonic ambient pad
    const padGain = ctx.createGain();
    padGain.gain.value = 0.022;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 360;
    padGain.connect(padFilter);
    padFilter.connect(master);

    const chord = ISLAND_CHORDS[this.currentIsland];
    this.padOscs = [0, 1, 2, 3].map((i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = chord[i % chord.length];
      osc.connect(padGain);
      osc.start();
      return osc;
    });

    surf.start();
    lfo.start();
    master.gain.linearRampToValueAtTime(this.voiceDucking ? 0.25 : 0.65, ctx.currentTime + 1.2);

    this.ctx = ctx;
    this.master = master;
    this.padGain = padGain;
    this.running = true;

    // Smooth crossfade & voice-ducking loop for BOTH MP3 tracks and YouTube IFrame tracks
    this.fadeTimer = window.setInterval(() => {
      const duckScale = this.voiceDucking ? 0.35 : 1.0;

      (Object.keys(this.audioEls) as IslandAudioType[]).forEach((k) => {
        const el = this.audioEls[k];
        if (!el) return;
        const tgt = this.running && !this.hardMuted ? this.targetVolumes[k] * duckScale : 0;
        const next = el.volume + (tgt - el.volume) * 0.14;
        el.volume = Math.max(0, Math.min(1, next));
        if (tgt === 0 && el.volume < 0.008 && !el.paused) el.pause();
      });

      (Object.keys(this.ytPlayers) as IslandAudioType[]).forEach((k) => {
        const p = this.ytPlayers[k];
        if (!p || !this.ytReady[k]) return;
        const active = this.running && !this.hardMuted && this.currentIsland === k && !this.availableTracks[k];
        const tgt = active ? (this.voiceDucking ? DUCKED_VOLUME : BG_VOLUME) : 0;
        const cur = this.ytVolumes[k];
        const next = cur + (tgt - cur) * 0.14;
        this.ytVolumes[k] = next;
        try {
          if (active) p.unMute?.();
          p.setVolume(Math.round(Math.max(0, Math.min(100, next))));
          if (active && p.getPlayerState?.() !== 1 && p.getPlayerState?.() !== 3) {
            p.playVideo();
          } else if (!active && next < 0.5 && p.getPlayerState?.() === 1) {
            p.pauseVideo();
          }
        } catch {
          // ignore player transition states
        }
      });
    }, 90);

    this.applyIslandAudio(this.currentIsland);
    this.unlockOceanAmbience();
  }

  stop() {
    this.hardMuted = true;
    this.running = false;
    this.emitPartyAudioState(false);
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    (Object.keys(this.audioEls) as IslandAudioType[]).forEach((k) => {
      const el = this.audioEls[k];
      if (el) {
        el.pause();
        el.volume = 0;
      }
      this.targetVolumes[k] = 0;
    });
    (Object.keys(this.ytPlayers) as IslandAudioType[]).forEach((k) => {
      this.ytVolumes[k] = 0;
      this.silencePlayer(this.ytPlayers[k]);
    });
    // IMMEDIATELY stop & mute ALL background audio including Party DJ, Party Playlist & Ocean waves!
    this.partyVol = 0;
    this.partyQueueVol = 0;
    this.oceanVol = 0;
    this.silencePlayer(this.partyPlayer);
    this.silencePlayer(this.partyQueuePlayer);
    this.silencePlayer(this.oceanPlayer);
    if (!this.ctx || !this.master) return;
    try {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setValueAtTime(0.0, this.ctx.currentTime);
      const ctx = this.ctx;
      setTimeout(() => ctx.close().catch(() => {}), 80);
    } catch {
      // ignore
    }
    this.ctx = null;
    this.master = null;
    this.padOscs = [];
    this.padGain = null;
  }

  isPlaying() {
    return this.running;
  }
}
