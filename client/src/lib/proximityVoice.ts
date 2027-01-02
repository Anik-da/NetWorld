import type { Socket } from 'socket.io-client';
import { WEBRTC_ICE_SERVERS } from './iceConfig';

export interface VoiceStatus {
  muted: boolean;
  speaking: boolean;
  nearbyCount: number;
  connectedPeers: number;
  failedPeers: number;
}

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  pendingCandidates: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingRenegotiate: boolean;
  polite: boolean;
  state: RTCPeerConnectionState;
  createdAt: number;
  lastRetryAt: number;
}

/**
 * ProximityVoiceManager — Perfect Negotiation WebRTC Audio Mesh:
 * - Free public TURN relays (UDP/TCP/TLS 80 & 443) + STUN for mobile 4G/5G & strict Wi-Fi
 * - WebRTC Perfect Negotiation (zero glare deadlocks when 2 people click Live simultaneously!)
 * - Real DOM `<audio autoplay playsInline>` elements (avoids Chrome's silent WebAudio bug!)
 * - Auto ICE restart on transient disconnects + live connected/failed peer counts
 * - Strict soundproof isolation: audio only connects between members of the SAME Voice Circle
 */
export class ProximityVoiceManager {
  private socket: Socket;
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private peers = new Map<string, PeerEntry>();
  private muted = true;
  private speaking = false;
  private analyser: AnalyserNode | null = null;
  private levelRaf = 0;
  private onStatusChange?: (status: VoiceStatus) => void;
  private audioHost: HTMLDivElement;
  private lastNearbyCount = 0;
  private unlockBound: () => void;

  constructor(socket: Socket, onStatusChange?: (status: VoiceStatus) => void) {
    this.socket = socket;
    this.onStatusChange = onStatusChange;

    this.audioHost = document.createElement('div');
    this.audioHost.id = 'nw-voice-audio-host';
    this.audioHost.style.position = 'fixed';
    this.audioHost.style.left = '-9999px';
    this.audioHost.style.width = '1px';
    this.audioHost.style.height = '1px';
    this.audioHost.style.pointerEvents = 'none';
    document.body.appendChild(this.audioHost);

    // Unlock all remote <audio> elements cleanly on any click or keypress
    this.unlockBound = () => {
      for (const entry of this.peers.values()) {
        if (entry.audioEl.srcObject && entry.audioEl.paused) {
          entry.audioEl.play().catch(() => {});
        }
      }
      if (this.audioCtx?.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', this.unlockBound);
    window.addEventListener('keydown', this.unlockBound);

    this._bindSignaling();
  }

  private _myId() {
    return this.socket.id || '';
  }

  private _bindSignaling() {
    this.socket.on('prox_offer', async ({ from, sdp }: { from: string; sdp: RTCSessionDescriptionInit }) => {
      if (!from || !sdp?.sdp) return;
      const entry = this._ensurePeer(from);
      try {
        const offerCollision = entry.makingOffer || entry.pc.signalingState !== 'stable';
        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) return;

        await entry.pc.setRemoteDescription(new RTCSessionDescription({ type: sdp.type, sdp: sdp.sdp }));
        entry.remoteDescSet = true;
        for (const c of entry.pendingCandidates.splice(0)) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        if (sdp.type === 'offer') {
          // Ensure our local mic track is attached BEFORE generating the answer!
          if (this.localStream) {
            const track = this.localStream.getAudioTracks()[0];
            if (track) {
              track.enabled = !this.muted;
              const trans = entry.pc.getTransceivers().find((t) => t.receiver.track.kind === 'audio');
              if (trans) {
                trans.direction = 'sendrecv';
                await trans.sender.replaceTrack(track).catch(() => {});
              } else {
                entry.pc.addTrack(track, this.localStream);
              }
            }
          }
          await entry.pc.setLocalDescription();
          const ld = entry.pc.localDescription;
          if (ld) {
            this.socket.emit('prox_answer', { to: from, sdp: { type: ld.type, sdp: ld.sdp } });
          }
        }
        // Flush any queued mic renegotiation offer now that signaling returned to stable!
        if (entry.pendingRenegotiate && entry.pc.signalingState === 'stable') {
          entry.pendingRenegotiate = false;
          void this._sendOffer(from, entry);
        }
      } catch (err) {
        console.warn('[ProximityVoice] offer/answer failed:', err);
      }
    });

    this.socket.on('prox_answer', async ({ from, sdp }: { from: string; sdp: RTCSessionDescriptionInit }) => {
      const entry = this.peers.get(from);
      if (!entry || !sdp?.sdp) return;
      try {
        if (entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription(new RTCSessionDescription({ type: sdp.type, sdp: sdp.sdp }));
          entry.remoteDescSet = true;
          for (const c of entry.pendingCandidates.splice(0)) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
        }
        if (entry.pendingRenegotiate && entry.pc.signalingState === 'stable') {
          entry.pendingRenegotiate = false;
          void this._sendOffer(from, entry);
        }
      } catch (err) {
        console.warn('[ProximityVoice] answer failed:', err);
      }
    });

    this.socket.on('prox_ice', async ({ from, candidate }: { from: string; candidate: RTCIceCandidateInit }) => {
      if (!from || !candidate) return;
      const entry = this._ensurePeer(from);
      if (!entry.remoteDescSet) {
        entry.pendingCandidates.push(candidate);
        return;
      }
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE
      }
    });
  }

  private _ensureAudioCtx() {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private _ensurePeer(peerSocketId: string): PeerEntry {
    const existing = this.peers.get(peerSocketId);
    if (existing) return existing;

    const myId = this._myId();
    const pc = new RTCPeerConnection({ iceServers: WEBRTC_ICE_SERVERS, iceCandidatePoolSize: 6 });

    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.volume = 1.0;
    this.audioHost.appendChild(audioEl);

    const entry: PeerEntry = {
      pc,
      audioEl,
      pendingCandidates: [],
      remoteDescSet: false,
      makingOffer: false,
      ignoreOffer: false,
      pendingRenegotiate: false,
      polite: myId > peerSocketId, // Perfect Negotiation tie-breaker
      state: pc.connectionState,
      createdAt: Date.now(),
      lastRetryAt: Date.now(),
    };

    if (this.localStream) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        track.enabled = !this.muted;
        pc.addTrack(track, this.localStream);
      }
    } else {
      // Allow listening immediately even if mic hasn't been enabled yet!
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.socket.emit('prox_ice', { to: peerSocketId, candidate: e.candidate.toJSON() });
      }
    };

    pc.onnegotiationneeded = async () => {
      if (!this.peers.has(peerSocketId)) return;
      await this._sendOffer(peerSocketId, entry);
    };

    pc.onconnectionstatechange = () => {
      entry.state = pc.connectionState;
      if (pc.connectionState === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // ignore
        }
      }
      this._emitStatus();
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // ignore
        }
      }
      this._emitStatus();
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      if (audioEl.srcObject !== stream) audioEl.srcObject = stream;
      audioEl.muted = false;
      audioEl.volume = 1.0;
      void audioEl.play().catch(() => {});
      // Re-trigger play the instant a previously inactive/recvonly track goes live!
      e.track.onunmute = () => {
        audioEl.muted = false;
        void audioEl.play().catch(() => {});
      };
    };

    this.peers.set(peerSocketId, entry);
    return entry;
  }

  private async _sendOffer(peerId: string, entry: PeerEntry) {
    if (entry.makingOffer || entry.pc.signalingState !== 'stable') {
      entry.pendingRenegotiate = true;
      return;
    }
    entry.makingOffer = true;
    try {
      await entry.pc.setLocalDescription();
      const ld = entry.pc.localDescription;
      if (ld) {
        this.socket.emit('prox_offer', { to: peerId, sdp: { type: ld.type, sdp: ld.sdp } });
      }
    } catch (err) {
      console.warn('[ProximityVoice] offer failed:', err);
    } finally {
      entry.makingOffer = false;
      if (entry.pendingRenegotiate && entry.pc.signalingState === 'stable') {
        entry.pendingRenegotiate = false;
        void this._sendOffer(peerId, entry);
      }
    }
  }

  async enableMicrophone(): Promise<boolean> {
    try {
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        const ctx = this._ensureAudioCtx();
        if (ctx) {
          const src = ctx.createMediaStreamSource(this.localStream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          this.analyser = analyser;
          this._startLevelLoop();
        }
      }

      this.muted = false;
      const track = this.localStream.getAudioTracks()[0];
      if (track) track.enabled = true;

      // Unlock all remote <audio> tags & upgrade every peer connection to sendrecv cleanly!
      for (const [peerId, entry] of this.peers.entries()) {
        if (entry.audioEl.srcObject) {
          entry.audioEl.muted = false;
          void entry.audioEl.play().catch(() => {});
        }
        if (!track) continue;
        const trans = entry.pc.getTransceivers().find((t) => t.receiver.track.kind === 'audio');
        if (trans) {
          // CRITICAL: handle BOTH 'recvonly' AND 'inactive' so the peer actually starts receiving audio!
          const needsOffer = trans.direction !== 'sendrecv' || trans.currentDirection !== 'sendrecv';
          trans.direction = 'sendrecv';
          await trans.sender.replaceTrack(track).catch(() => {});
          if (needsOffer) {
            await this._sendOffer(peerId, entry);
          }
        } else {
          entry.pc.addTrack(track, this.localStream!);
          await this._sendOffer(peerId, entry);
        }
      }

      this._emitStatus();
      return true;
    } catch (err) {
      console.warn('[ProximityVoice] mic denied:', err);
      this.muted = true;
      this._emitStatus();
      return false;
    }
  }

  mute() {
    this.muted = true;
    this.speaking = false;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => (t.enabled = false));
    }
    this._emitStatus();
  }

  async toggleMute(): Promise<boolean> {
    if (this.muted) return this.enableMicrophone();
    this.mute();
    return false;
  }

  private _startLevelLoop() {
    if (!this.analyser) return;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    const tick = () => {
      if (!this.analyser) return;
      if (!this.muted) {
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const nowSpeaking = sum / data.length > 15;
        if (nowSpeaking !== this.speaking) {
          this.speaking = nowSpeaking;
          this._emitStatus();
        }
      } else if (this.speaking) {
        this.speaking = false;
        this._emitStatus();
      }
      this.levelRaf = requestAnimationFrame(tick);
    };
    this.levelRaf = requestAnimationFrame(tick);
  }

  updateSpatialPositions(
    myPos: { x: number; y: number; z: number },
    _myYaw: number,
    others: Array<{ socketId: string; position: { x: number; y: number; z: number } }>,
    activeCircleId: string | null = null,
    circleMemberIds: string[] = [],
    inAnyCircleIds: Set<string> = new Set(),
    broadcastSocketIds: Set<string> = new Set()
  ) {
    const myId = this._myId();
    // Generous conversational range so everyone chatting in a group hears each other clearly!
    const OPEN_HEAR_RADIUS = 28;
    const OPEN_DISCONNECT_RADIUS = 32;
    const OPEN_FULL_VOL_RADIUS = 10;
    const activeSet = new Set<string>();
    const nowMs = Date.now();

    const maybeHealOrCreate = (peerId: string, volume: number) => {
      activeSet.add(peerId);
      const existing = this.peers.get(peerId);
      if (existing) {
        existing.audioEl.volume = volume;
        if (existing.audioEl.srcObject && existing.audioEl.paused && volume > 0.01) {
          existing.audioEl.muted = false;
          void existing.audioEl.play().catch(() => {});
        }
        // Self-heal stuck or failed peer connections automatically (zero silent permanently-broken pairs!)
        const failed =
          existing.pc.connectionState === 'failed' ||
          existing.pc.connectionState === 'closed' ||
          existing.pc.iceConnectionState === 'failed';
        const stuckNew =
          !existing.remoteDescSet &&
          nowMs - existing.createdAt > 5500 &&
          nowMs - existing.lastRetryAt > 5500;
        const staleDisconnected =
          existing.pc.iceConnectionState === 'disconnected' &&
          nowMs - existing.lastRetryAt > 6000;
        if (failed || staleDisconnected) {
          existing.pc.close();
          existing.audioEl.srcObject = null;
          existing.audioEl.remove();
          this.peers.delete(peerId);
          if (myId && myId < peerId) {
            const fresh = this._ensurePeer(peerId);
            fresh.audioEl.volume = volume;
            void this._sendOffer(peerId, fresh);
          }
        } else if (stuckNew && myId && myId < peerId) {
          existing.lastRetryAt = nowMs;
          void this._sendOffer(peerId, existing);
        }
        return;
      }
      if (myId && myId < peerId) {
        const entry = this._ensurePeer(peerId);
        entry.audioEl.volume = volume;
        void this._sendOffer(peerId, entry);
      }
    };

    // Host megaphone broadcasters bypass BOTH distance fade and circle isolation!
    const isMeBroadcasting = Boolean(myId && broadcastSocketIds.has(myId));
    if (isMeBroadcasting) {
      for (const o of others) {
        maybeHealOrCreate(o.socketId, 1.0);
      }
    } else if (activeCircleId) {
      // Soundproof private Voice Circle: connect strictly to circle members + any broadcasting host at full volume
      const allowed = new Set(circleMemberIds);
      for (const o of others) {
        if (!allowed.has(o.socketId) && !broadcastSocketIds.has(o.socketId)) continue;
        maybeHealOrCreate(o.socketId, 1.0);
      }
    } else {
      // Open-world roaming: talk naturally with nearby people outside circles + any broadcasting host!
      for (const o of others) {
        if (broadcastSocketIds.has(o.socketId)) {
          maybeHealOrCreate(o.socketId, 1.0);
          continue;
        }
        if (inAnyCircleIds.has(o.socketId)) continue;
        const dx = (o.position?.x ?? 0) - myPos.x;
        const dz = (o.position?.z ?? 0) - myPos.z;
        const dist = Math.hypot(dx, dz);
        const alreadyConnected = this.peers.has(o.socketId);
        const limit = alreadyConnected ? OPEN_DISCONNECT_RADIUS : OPEN_HEAR_RADIUS;
        if (dist > limit) continue;
        let vol = 1.0;
        if (dist > OPEN_FULL_VOL_RADIUS) {
          const t = Math.max(0, Math.min(1, 1 - (dist - OPEN_FULL_VOL_RADIUS) / (OPEN_HEAR_RADIUS - OPEN_FULL_VOL_RADIUS)));
          // Smooth natural curve (no crushing mid-distance voices to near-zero!)
          vol = Math.max(0.08, Math.pow(t, 1.25));
        }
        maybeHealOrCreate(o.socketId, vol);
      }
    }

    for (const [peerId, entry] of this.peers.entries()) {
      if (!activeSet.has(peerId)) {
        entry.pc.close();
        entry.audioEl.muted = true;
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
        this.peers.delete(peerId);
      }
    }

    this.lastNearbyCount = activeSet.size;
    this._emitStatus(false);
  }

  private _emitStatus(notifyServer = true) {
    if (notifyServer) {
      this.socket.emit('voice_state', { muted: this.muted, speaking: this.speaking });
    }
    let connectedPeers = 0;
    let failedPeers = 0;
    for (const e of this.peers.values()) {
      if (e.pc.iceConnectionState === 'connected' || e.pc.iceConnectionState === 'completed') connectedPeers++;
      else if (e.pc.iceConnectionState === 'failed') failedPeers++;
    }
    this.onStatusChange?.({
      muted: this.muted,
      speaking: this.speaking,
      nearbyCount: this.lastNearbyCount,
      connectedPeers,
      failedPeers,
    });
  }

  destroy() {
    cancelAnimationFrame(this.levelRaf);
    window.removeEventListener('pointerdown', this.unlockBound);
    window.removeEventListener('keydown', this.unlockBound);
    this.socket.off('prox_offer');
    this.socket.off('prox_answer');
    this.socket.off('prox_ice');
    for (const entry of this.peers.values()) {
      entry.pc.close();
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    }
    this.peers.clear();
    this.audioHost.remove();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
  }
}
