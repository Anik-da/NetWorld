import { Room, RoomEvent, Track, type AudioCaptureOptions, type RemoteTrack, type RemoteParticipant } from 'livekit-client';

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

const isSafariOrWebKit = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/i.test(ua);
};

export interface LiveKitTokenResponse {
  token: string;
  url: string;
  room: string;
}

export async function fetchLiveKitToken(opts: {
  room: string;
  identity: string;
  name: string;
  canPublish?: boolean;
}): Promise<LiveKitTokenResponse | null> {
  if (!API_BASE) return null; // Not wired to Vercel token server yet — graceful fallback!
  try {
    const res = await fetch(`${API_BASE}/api/livekit-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    return (await res.json()) as LiveKitTokenResponse;
  } catch {
    return null;
  }
}

export function isLiveKitConfigured(): boolean {
  return Boolean(API_BASE);
}

/**
 * Commercial-grade LiveKit SFU room manager for soundproof Open Voice Circles!
 * - Works on 100% of networks (college Wi-Fi, 4G/5G carrier NAT, corporate firewalls)
 * - Handles dozens–hundreds of simultaneous listeners & speakers in one circle
 * - Strict isolation: each circle maps to its own LiveKit room `circle:<circleId>`
 */
export function isLiveKitQuotaError(errOrMsg: unknown): boolean {
  const s = String((errOrMsg as any)?.message || errOrMsg || '').toLowerCase();
  return s.includes('429') || s.includes('limit exceeded') || s.includes('quota') || s.includes('minutes limit');
}

async function precheckLiveKitQuota(url: string, token: string): Promise<string | null> {
  try {
    const httpUrl = `${url.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://')}/rtc/validate?access_token=${encodeURIComponent(token)}`;
    const r = await fetch(httpUrl);
    if (r.status === 429) {
      const body = await r.text().catch(() => '');
      return `429: ${body || 'LiveKit connection minutes limit exceeded'}`;
    }
    return null;
  } catch {
    return null;
  }
}

export class LiveKitCircleClient {
  private room: Room | null = null;
  private currentRoomName: string | null = null;
  private isOpenWorldRoom = false;
  private destroyed = false;
  private joinSeq = 0;
  private pendingJoin: Promise<boolean> | null = null;
  private lastError: string | null = null;
  private quotaExceeded = false;
  private audioHost: HTMLDivElement;
  private attachedEls = new Map<string, HTMLMediaElement>();
  private screenAudioEls = new Map<string, HTMLMediaElement>();
  private screenPresenterIdentity: string | null = null;
  private screenAudioMuted = false;
  private onStatus?: (st: { connected: boolean; participantCount: number; speaking: boolean }) => void;
  private onCircleScreen?: (stream: MediaStream | null, presenterName: string | null) => void;

  constructor(
    onStatus?: (st: { connected: boolean; participantCount: number; speaking: boolean }) => void,
    onCircleScreen?: (stream: MediaStream | null, presenterName: string | null) => void
  ) {
    this.onStatus = onStatus;
    this.onCircleScreen = onCircleScreen;
    this.audioHost = document.createElement('div');
    this.audioHost.id = 'nw-livekit-audio-host';
    this.audioHost.style.position = 'fixed';
    this.audioHost.style.left = '-9999px';
    this.audioHost.style.width = '1px';
    this.audioHost.style.height = '1px';
    this.audioHost.style.pointerEvents = 'none';
    document.body.appendChild(this.audioHost);
  }

  isConnected(): boolean {
    return Boolean(this.room && this.room.state === 'connected');
  }

  getLastError(): string | null {
    return this.lastError;
  }

  isQuotaExceeded(): boolean {
    return this.quotaExceeded;
  }

  async joinCircle(circleId: string, identity: string, name: string, publishMic: boolean): Promise<boolean> {
    return this._joinRoom(`circle:${circleId}`, false, identity, name, publishMic);
  }

  async joinOpenWorld(identity: string, name: string, publishMic: boolean): Promise<boolean> {
    return this._joinRoom('solarium-open', true, identity, name, publishMic);
  }

  private async _joinRoom(
    roomName: string,
    isOpen: boolean,
    identity: string,
    name: string,
    publishMic: boolean
  ): Promise<boolean> {
    if (this.destroyed) return false;
    if (this.currentRoomName === roomName && this.room?.state === 'connected') {
      if (publishMic) await this.setMicEnabled(true);
      return true;
    }
    // If already joining this exact room, reuse the in-flight connection promise instead of aborting it!
    if (this.currentRoomName === roomName && this.pendingJoin) {
      return this.pendingJoin;
    }

    const seq = ++this.joinSeq;
    this.currentRoomName = roomName;
    this.lastError = null;

    const task = (async (): Promise<boolean> => {
      await this._disconnectCurrentOnly();
      if (this.destroyed || seq !== this.joinSeq) return false;

      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (this.destroyed || seq !== this.joinSeq) return false;
        try {
          const creds = await fetchLiveKitToken({ room: roomName, identity, name, canPublish: true });
          if (this.destroyed || seq !== this.joinSeq) return false;
          if (!creds?.url || !creds?.token) {
            throw new Error('Could not reach voice token server');
          }

          // Fast-fail on HTTP 429 (free monthly minutes limit reached) so we fall back to free WebRTC P2P immediately!
          const quotaErr = await precheckLiveKitQuota(creds.url, creds.token);
          if (quotaErr) {
            this.quotaExceeded = true;
            throw new Error(quotaErr);
          }

          const room = new Room({
            // Disable adaptiveStream/dynacast so detached MediaStream screen-share tracks ALWAYS receive full frames!
            adaptiveStream: false,
            dynacast: false,
            audioCaptureDefaults: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });

          const emit = () => {
            if (this.destroyed || this.room !== room) return;
            this.onStatus?.({
              connected: room.state === 'connected',
              participantCount: room.remoteParticipants.size + 1,
              speaking: room.localParticipant.isSpeaking,
            });
          };

          const attachTrack = (track: RemoteTrack, pub: any, participant: RemoteParticipant) => {
            if (track.kind === Track.Kind.Video && pub.source === Track.Source.ScreenShare && track.mediaStreamTrack) {
              // Strictly isolate screen share to private/named circle rooms (never open-world!)
              if (!isOpen) {
                this.screenPresenterIdentity = participant.identity;
                const ms = new MediaStream([track.mediaStreamTrack]);
                this.onCircleScreen?.(ms, participant.name || participant.identity);
              }
              return;
            }
            if (track.kind === Track.Kind.Audio && pub.source === Track.Source.ScreenShareAudio) {
              if (!isOpen) {
                const el = track.attach();
                el.autoplay = true;
                el.setAttribute('playsinline', 'true');
                el.muted = this.screenAudioMuted;
                (el as HTMLMediaElement).volume = 1.0;
                const key = `${participant.identity}-cscr-audio`;
                this.screenAudioEls.get(key)?.remove();
                this.screenAudioEls.set(key, el);
                this.audioHost.appendChild(el);
                if (!this.screenAudioMuted) void el.play().catch(() => {});
              }
              return;
            }
            if (track.kind === Track.Kind.Audio) {
              const key = `${participant.identity}:${pub.trackSid}`;
              // Remove any previous element for this track key so orphaned audio can NEVER keep playing at vol 1.0!
              const prev = this.attachedEls.get(key);
              if (prev) {
                prev.muted = true;
                prev.volume = 0;
                prev.pause();
                prev.remove();
                this.attachedEls.delete(key);
              }
              const el = track.attach();
              el.autoplay = true;
              el.setAttribute('playsinline', 'true');
              // Strictly mute initially in open-world (required on iOS/iPadOS Safari where volume=0 is ignored!)
              el.muted = isOpen;
              el.volume = isOpen ? 0 : 1.0;
              this.audioHost.appendChild(el);
              this.attachedEls.set(key, el);
              el.play().catch(() => {});
            }
          };

          room.on(RoomEvent.TrackPublished, (pub) => {
            if (!isOpen && (pub.source === Track.Source.ScreenShare || pub.source === Track.Source.ScreenShareAudio)) {
              try { (pub as any).setSubscribed?.(true); } catch {}
            }
          });

          room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, pub, participant: RemoteParticipant) => {
            attachTrack(track, pub, participant);
            emit();
          });

          room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, pub, participant: RemoteParticipant) => {
            if (pub.source === Track.Source.ScreenShare && !isOpen) {
              if (this.screenPresenterIdentity === participant.identity) {
                this.screenPresenterIdentity = null;
                this.onCircleScreen?.(null, null);
              }
            } else if (pub.source === Track.Source.ScreenShareAudio && !isOpen) {
              const key = `${participant.identity}-cscr-audio`;
              const el = this.screenAudioEls.get(key);
              if (el) {
                track.detach(el);
                el.remove();
                this.screenAudioEls.delete(key);
              }
            } else {
              const key = `${participant.identity}:${pub.trackSid}`;
              const stored = this.attachedEls.get(key);
              if (stored) {
                stored.muted = true;
                stored.volume = 0;
                stored.pause();
                track.detach(stored);
                stored.remove();
                this.attachedEls.delete(key);
              }
              track.detach().forEach((el) => {
                el.muted = true;
                el.pause();
                el.remove();
              });
            }
            emit();
          });

          room.on(RoomEvent.ParticipantConnected, emit);
          room.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
            const key = `${participant.identity}-cscr-audio`;
            this.screenAudioEls.get(key)?.remove();
            this.screenAudioEls.delete(key);
            const prefix = `${participant.identity}:`;
            this.attachedEls.forEach((el, k) => {
              if (k.startsWith(prefix)) {
                el.muted = true;
                el.volume = 0;
                el.pause();
                el.remove();
                this.attachedEls.delete(k);
              }
            });
            if (!isOpen && this.screenPresenterIdentity === participant.identity) {
              this.screenPresenterIdentity = null;
              this.onCircleScreen?.(null, null);
            }
            emit();
          });
          room.on(RoomEvent.ActiveSpeakersChanged, emit);
          room.on(RoomEvent.Reconnected, emit);
          room.on(RoomEvent.Disconnected, () => {
            if (this.room === room) {
              this.screenPresenterIdentity = null;
              this.onCircleScreen?.(null, null);
              this.onStatus?.({ connected: false, participantCount: 0, speaking: false });
            }
          });

          await room.connect(creds.url, creds.token);
          if (this.destroyed || seq !== this.joinSeq) {
            await room.disconnect().catch(() => {});
            return false;
          }

          this.room = room;
          this.isOpenWorldRoom = isOpen;
          this.lastError = null;

          // Attach any already-published tracks (including active circle screen shares!) for late joiners
          if (!isOpen) {
            room.remoteParticipants.forEach((p) => {
              p.trackPublications.forEach((pub) => {
                if (pub.track) attachTrack(pub.track as RemoteTrack, pub, p);
              });
            });
          }

          if (publishMic) {
            await room.localParticipant.setMicrophoneEnabled(true).catch(() => {});
          }
          emit();
          return true;
        } catch (err: any) {
          this.lastError = err?.message || 'Voice connection failed';
          if (isLiveKitQuotaError(err) || this.quotaExceeded) {
            this.quotaExceeded = true;
            console.warn('[LiveKit] quota reached — switching to free WebRTC P2P voice:', this.lastError);
            break;
          }
          console.warn(`[LiveKit] join attempt ${attempt}/${maxAttempts} failed:`, this.lastError);
          if (attempt < maxAttempts && !this.destroyed && seq === this.joinSeq) {
            await new Promise((r) => setTimeout(r, attempt * 1000));
          }
        }
      }
      if (seq === this.joinSeq) {
        this.currentRoomName = null;
      }
      return false;
    })();

    this.pendingJoin = task;
    try {
      return await task;
    } finally {
      if (this.pendingJoin === task) this.pendingJoin = null;
    }
  }

  private async _disconnectCurrentOnly() {
    this.screenPresenterIdentity = null;
    this.onCircleScreen?.(null, null);
    this.screenAudioEls.forEach((el) => el.remove());
    this.screenAudioEls.clear();
    if (this.room) {
      const old = this.room;
      this.room = null;
      await old.disconnect().catch(() => {});
    }
    this.attachedEls.forEach((el) => {
      el.muted = true;
      el.volume = 0;
      el.pause();
      el.remove();
    });
    this.attachedEls.clear();
    this.audioHost.innerHTML = '';
  }

  setCircleScreenAudioMuted(muted: boolean) {
    this.screenAudioMuted = muted;
    this.screenAudioEls.forEach((el) => {
      el.muted = muted;
      if (!muted) void el.play().catch(() => {});
    });
  }

  async setScreenShareEnabled(enabled: boolean): Promise<{
    stream: MediaStream | null;
    hasAudio: boolean;
    cancelled?: boolean;
    error?: string;
  }> {
    if (!this.room || this.room.state !== 'connected' || this.isOpenWorldRoom) {
      return { stream: null, hasAudio: false, error: 'Join a private circle first.' };
    }
    if (!enabled) {
      await this.room.localParticipant.setScreenShareEnabled(false).catch(() => {});
      return { stream: null, hasAudio: false };
    }
    await this.room.startAudio().catch(() => {});
    const publishOpts: Record<string, any> = {
      simulcast: false,
      degradationPreference: 'maintain-resolution',
      // VP8 + high bitrate (4.5 Mbps) + maintain-resolution: 100% visible in Edge/Chrome/Safari/WebGL AND crisp 1080p!
      screenShareEncoding: { maxBitrate: 4_500_000, maxFramerate: 30 },
    };
    const safari = isSafariOrWebKit();
    const audioAttempts: Array<boolean | AudioCaptureOptions> = safari
      ? [true, false]
      : [{ autoGainControl: false, echoCancellation: false, noiseSuppression: false }, true, false];
    let lastErr: any = null;
    for (const audioOpt of audioAttempts) {
      try {
        await this.room.localParticipant.setScreenShareEnabled(
          true,
          { resolution: { width: 1920, height: 1080, frameRate: 30 }, contentHint: 'motion', audio: audioOpt },
          publishOpts
        );
        const pub = this.room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
        const audioPub = this.room.localParticipant.getTrackPublication(Track.Source.ScreenShareAudio);
        const mst = pub?.track?.mediaStreamTrack;
        if (mst && 'contentHint' in mst) mst.contentHint = 'motion';
        return { stream: mst ? new MediaStream([mst]) : null, hasAudio: Boolean(audioPub?.track) };
      } catch (err: any) {
        lastErr = err;
        if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
          return { stream: null, hasAudio: false, cancelled: true, error: err?.name };
        }
      }
    }
    return { stream: null, hasAudio: false, error: lastErr?.name || lastErr?.message || 'Circle screen share failed' };
  }

  /**
   * Adjusts remote speaker volumes in real time based on 3D walking distance!
   * - Broadcasting Founders / Co-Founders are ALWAYS heard at full volume (1.0) globally!
   * - Inside a private Voice Circle: everyone is crisp full volume (1.0).
   * - Roaming outside: hear anyone nearby within 16m with natural distance fade.
   */
  updateProximityVolumes(
    myPos: { x: number; y: number; z: number },
    others: Array<{ userId: string; position: { x: number; y: number; z: number } }>,
    broadcastUserIds?: Set<string>
  ): number {
    if (!this.room || this.room.state !== 'connected') return 0;
    if (!this.isOpenWorldRoom) {
      this.attachedEls.forEach((el) => {
        el.muted = false;
        el.volume = 1.0;
      });
      return this.room.remoteParticipants.size;
    }
    const posByUser = new Map<string, { x: number; y: number; z: number }>();
    for (const o of others) {
      if (o.userId && o.position) posByUser.set(o.userId, o.position);
    }
    const HEAR_RADIUS = 16;
    const FULL_RADIUS = 3;
    let audible = 0;
    this.attachedEls.forEach((el, key) => {
      const uid = key.slice(0, key.lastIndexOf(':'));
      // Host megaphone broadcast bypasses proximity fade completely!
      if (broadcastUserIds && broadcastUserIds.has(uid)) {
        el.muted = false;
        el.volume = 1.0;
        audible++;
        return;
      }
      const p = posByUser.get(uid);
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) {
        el.muted = true;
        el.volume = 0;
        return;
      }
      const dist = Math.hypot(p.x - myPos.x, p.z - myPos.z);
      if (dist <= FULL_RADIUS) {
        el.muted = false;
        el.volume = 1.0;
        audible++;
      } else if (dist <= HEAR_RADIUS) {
        const t = Math.max(0, Math.min(1, 1 - (dist - FULL_RADIUS) / (HEAR_RADIUS - FULL_RADIUS)));
        const vol = t * t;
        if (vol < 0.01) {
          el.muted = true;
          el.volume = 0;
        } else {
          el.muted = false;
          el.volume = vol;
          audible++;
        }
      } else {
        // Set BOTH muted=true and volume=0 (iOS/iPadOS Safari ignores volume=0!)
        el.muted = true;
        el.volume = 0;
      }
    });
    return audible;
  }

  async unlockAudio(): Promise<void> {
    if (!this.room) return;
    try {
      await this.room.startAudio();
    } catch {}
    this.attachedEls.forEach((el) => {
      void el.play().catch(() => {});
    });
    this.screenAudioEls.forEach((el) => {
      if (!this.screenAudioMuted) void el.play().catch(() => {});
    });
  }

  async setMicEnabled(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    if (!this.room || this.room.state !== 'connected') {
      return { ok: false, error: 'Voice room is still connecting.' };
    }
    try {
      await this.room.startAudio().catch(() => {});
      await this.room.localParticipant.setMicrophoneEnabled(enabled);
      this.onStatus?.({
        connected: true,
        participantCount: this.room.remoteParticipants.size + 1,
        speaking: this.room.localParticipant.isSpeaking,
      });
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.name || err?.message || 'Microphone access denied.' };
    }
  }

  async leave() {
    this.joinSeq++;
    this.currentRoomName = null;
    this.pendingJoin = null;
    await this._disconnectCurrentOnly();
    this.onStatus?.({ connected: false, participantCount: 0, speaking: false });
  }

  destroy() {
    this.destroyed = true;
    void this.leave();
    this.audioHost.remove();
  }
}

/**
 * Commercial-grade LiveKit SFU Stage Screen-Share Client!
 * Broadcasts crisp 1080p screen share to dozens–hundreds of viewers simultaneously
 * without overloading the presenter's laptop upload bandwidth!
 */
export class LiveKitStageClient {
  private room: Room | null = null;
  private onRemoteScreen: (stream: MediaStream | null, presenterName: string | null) => void;
  private remoteAudioEls = new Map<string, HTMLMediaElement>();
  private audioHost: HTMLDivElement;
  private remoteAudioMuted = false;
  private presenterIdentity: string | null = null;
  private connectPromise: Promise<boolean> | null = null;

  constructor(onRemoteScreen: (stream: MediaStream | null, presenterName: string | null) => void) {
    this.onRemoteScreen = onRemoteScreen;
    this.audioHost = document.createElement('div');
    this.audioHost.id = 'nw-livekit-stage-audio';
    this.audioHost.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;';
    document.body.appendChild(this.audioHost);
  }

  async unlockAudio(): Promise<void> {
    if (!this.room) return;
    try {
      await this.room.startAudio();
    } catch {}
    this.remoteAudioEls.forEach((el) => {
      if (!this.remoteAudioMuted) void el.play().catch(() => {});
    });
  }

  setRemoteAudioMuted(muted: boolean) {
    this.remoteAudioMuted = muted;
    this.remoteAudioEls.forEach((el) => {
      el.muted = muted;
      if (!muted) void el.play().catch(() => {});
    });
  }

  async connect(identity: string, name: string): Promise<boolean> {
    if (this.room?.state === 'connected') return true;
    if (this.connectPromise) return this.connectPromise;
    const task = (async () => {
      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const creds = await fetchLiveKitToken({ room: 'solarium-stage', identity, name, canPublish: true });
        if (!creds?.url || !creds?.token) {
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, attempt * 800));
            continue;
          }
          return false;
        }
        const quotaErr = await precheckLiveKitQuota(creds.url, creds.token);
        if (quotaErr) {
          console.warn('[LiveKitStage] quota reached — using free P2P stage fallback:', quotaErr);
          return false;
        }

        // Disable adaptiveStream & dynacast so raw MediaStream tracks rendered onto the 3D Stage
        // wall and <video> elements NEVER get paused/blacked out by LiveKit!
        const room = new Room({ adaptiveStream: false, dynacast: false });

        const attachTrack = (track: RemoteTrack, pub: any, participant: RemoteParticipant) => {
          if (track.kind === Track.Kind.Video && pub.source === Track.Source.ScreenShare && track.mediaStreamTrack) {
            this.presenterIdentity = participant.identity;
            const ms = new MediaStream([track.mediaStreamTrack]);
            this.onRemoteScreen(ms, participant.name || participant.identity);
          } else if (track.kind === Track.Kind.Audio && pub.source === Track.Source.ScreenShareAudio) {
            const el = track.attach();
            el.autoplay = true;
            el.muted = this.remoteAudioMuted;
            (el as HTMLMediaElement).volume = 1.0;
            const key = `${participant.identity}-stage-audio`;
            this.remoteAudioEls.get(key)?.remove();
            this.remoteAudioEls.set(key, el);
            this.audioHost.appendChild(el);
            void el.play().catch(() => {});
          }
        };

        room.on(RoomEvent.TrackPublished, (pub) => {
          if (pub.source === Track.Source.ScreenShare || pub.source === Track.Source.ScreenShareAudio) {
            try { (pub as any).setSubscribed?.(true); } catch {}
          }
        });

        room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, pub, participant: RemoteParticipant) => {
          attachTrack(track, pub, participant);
        });

        room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, pub, participant: RemoteParticipant) => {
          if (pub.source === Track.Source.ScreenShare) {
            if (this.presenterIdentity === participant.identity) this.presenterIdentity = null;
            this.onRemoteScreen(null, null);
          } else if (pub.source === Track.Source.ScreenShareAudio) {
            const key = `${participant.identity}-stage-audio`;
            const el = this.remoteAudioEls.get(key);
            if (el) {
              track.detach(el);
              el.remove();
              this.remoteAudioEls.delete(key);
            }
          }
        });

        room.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
          const key = `${participant.identity}-stage-audio`;
          this.remoteAudioEls.get(key)?.remove();
          this.remoteAudioEls.delete(key);
          if (this.presenterIdentity === participant.identity) {
            this.presenterIdentity = null;
            this.onRemoteScreen(null, null);
          }
        });

        try {
          await room.connect(creds.url, creds.token);
          this.room = room;
          // Attach any ScreenShare video/audio tracks that were ALREADY published before this viewer joined!
          const scanExisting = () => {
            if (this.room !== room) return;
            room.remoteParticipants.forEach((p) => {
              p.trackPublications.forEach((pub) => {
                if (pub.source !== Track.Source.ScreenShare && pub.source !== Track.Source.ScreenShareAudio) return;
                if (pub.track) {
                  attachTrack(pub.track as RemoteTrack, pub, p);
                } else {
                  try { (pub as any).setSubscribed?.(true); } catch {}
                }
              });
            });
          };
          scanExisting();
          window.setTimeout(scanExisting, 600);
          return true;
        } catch (err: any) {
          console.warn(`[LiveKitStage] connect attempt ${attempt}/${maxAttempts} failed:`, err?.message || err);
          await room.disconnect().catch(() => {});
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, attempt * 800));
          }
        }
      }
      return false;
    })();
    this.connectPromise = task;
    try {
      return await task;
    } finally {
      if (this.connectPromise === task) this.connectPromise = null;
    }
  }

  async disconnect(): Promise<void> {
    this.presenterIdentity = null;
    this.remoteAudioEls.forEach((el) => el.remove());
    this.remoteAudioEls.clear();
    if (this.room) {
      const old = this.room;
      this.room = null;
      await old.disconnect().catch(() => {});
    }
  }

  async setScreenShareEnabled(enabled: boolean): Promise<{
    stream: MediaStream | null;
    hasAudio: boolean;
    cancelled?: boolean;
    error?: string;
  }> {
    if (!this.room || this.room.state !== 'connected') {
      return { stream: null, hasAudio: false, error: 'Stage room not connected yet.' };
    }
    if (!enabled) {
      await this.room.localParticipant.setScreenShareEnabled(false).catch(() => {});
      return { stream: null, hasAudio: false };
    }

    await this.room.startAudio().catch(() => {});
    // VP8 + 5.5 Mbps + maintain-resolution: razor-sharp 1080p AND zero black frames on Edge/WebGL VideoTexture!
    const publishOpts: Record<string, any> = {
      simulcast: false,
      degradationPreference: 'maintain-resolution',
      screenShareEncoding: {
        maxBitrate: 5_500_000,
        maxFramerate: 30,
      },
    };

    // Progressive audio constraint attempts so macOS Safari / Chrome never fail hard!
    const safari = isSafariOrWebKit();
    const audioAttempts: Array<boolean | AudioCaptureOptions> = safari
      ? [true, false]
      : [
          {
            autoGainControl: false,
            echoCancellation: false,
            noiseSuppression: false,
          },
          true,
          false,
        ];

    let lastErr: any = null;
    for (const audioOpt of audioAttempts) {
      try {
        await this.room.localParticipant.setScreenShareEnabled(
          true,
          {
            resolution: { width: 1920, height: 1080, frameRate: 30 },
            contentHint: 'motion',
            audio: audioOpt,
          },
          publishOpts
        );
        const pub = this.room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
        const audioPub = this.room.localParticipant.getTrackPublication(Track.Source.ScreenShareAudio);
        const mst = pub?.track?.mediaStreamTrack;
        if (mst && 'contentHint' in mst) mst.contentHint = 'motion';
        return {
          stream: mst ? new MediaStream([mst]) : null,
          hasAudio: Boolean(audioPub?.track),
        };
      } catch (err: any) {
        lastErr = err;
        // User intentionally cancelled picker — do NOT re-prompt!
        if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
          return { stream: null, hasAudio: false, cancelled: true, error: err?.name };
        }
      }
    }
    return { stream: null, hasAudio: false, error: lastErr?.name || lastErr?.message || 'Screen share failed' };
  }

  async destroy() {
    await this.disconnect();
    this.audioHost.remove();
  }
}
