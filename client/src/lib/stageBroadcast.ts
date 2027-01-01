import type { Socket } from 'socket.io-client';
import { WEBRTC_ICE_SERVERS } from './iceConfig';

export interface StagePresenterInfo {
  socketId: string;
  userId: string;
  name: string;
  active: boolean;
  mode?: 'livekit' | 'p2p';
  isHost?: boolean;
}

/**
 * Real one-to-many WebRTC Screen Share Broadcaster for the 3D Conference Center Stage!
 * Uses STUN + free public TURN relays so EVERY friend sees the live shared screen on
 * the giant 3D Stage display (both on localhost Socket.IO and public Firebase RTDB!).
 */
export class StageBroadcastManager {
  private socket: Socket;
  private localStream: MediaStream | null = null;
  private presenterPeers = new Map<string, RTCPeerConnection>(); // presenter -> viewer sockets
  private viewerPc: RTCPeerConnection | null = null;
  private viewerPresenterId: string | null = null;
  private pendingViewerIce: RTCIceCandidateInit[] = [];
  private onRemoteStream: (stream: MediaStream | null, presenter: StagePresenterInfo | null) => void;
  private onPresenterChange: (presenter: StagePresenterInfo | null) => void;
  private currentPresenter: StagePresenterInfo | null = null;

  constructor(
    socket: Socket,
    opts: {
      onRemoteStream: (stream: MediaStream | null, presenter: StagePresenterInfo | null) => void;
      onPresenterChange: (presenter: StagePresenterInfo | null) => void;
    }
  ) {
    this.socket = socket;
    this.onRemoteStream = opts.onRemoteStream;
    this.onPresenterChange = opts.onPresenterChange;
    this._bind();
  }

  private _bind() {
    this.socket.on('stage_presenter', (info: StagePresenterInfo | null) => {
      if (!info || !info.active) {
        this.currentPresenter = null;
        this.onPresenterChange(null);
        this._cleanupViewer();
        this.onRemoteStream(null, null);
        return;
      }
      this.currentPresenter = info;
      this.onPresenterChange(info);
      // Only request a P2P WebRTC video stream if the presenter is using P2P fallback (not LiveKit SFU!)
      if (info.socketId !== this.socket.id && info.mode !== 'livekit') {
        this.socket.emit('stage_request', { to: info.socketId });
      }
    });

    // Presenter receives viewer request -> opens WebRTC video offer to that viewer!
    this.socket.on('stage_request', async ({ from }: { from: string }) => {
      if (!this.localStream || !from || from === this.socket.id) return;
      await this._offerToViewer(from);
    });

    // Viewer receives offer from presenter -> answers & mounts incoming MediaStream on the 3D Stage!
    this.socket.on('stage_offer', async ({ from, sdp }: { from: string; sdp: RTCSessionDescriptionInit }) => {
      if (!from || !sdp?.sdp) return;
      try {
        this._cleanupViewer();
        const pc = new RTCPeerConnection({ iceServers: WEBRTC_ICE_SERVERS });
        this.viewerPc = pc;
        this.viewerPresenterId = from;
        this.pendingViewerIce = [];

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            this.socket.emit('stage_ice', { to: from, candidate: e.candidate.toJSON() });
          }
        };

        pc.ontrack = (e) => {
          const stream = e.streams[0] || new MediaStream([e.track]);
          this.onRemoteStream(stream, this.currentPresenter);
        };

        await pc.setRemoteDescription(new RTCSessionDescription({ type: sdp.type, sdp: sdp.sdp }));
        for (const c of this.pendingViewerIce.splice(0)) {
          await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.socket.emit('stage_answer', { to: from, sdp: { type: answer.type, sdp: answer.sdp } });
      } catch (err) {
        console.warn('[StageBroadcast] viewer answer failed:', err);
      }
    });

    // Presenter receives viewer answer
    this.socket.on('stage_answer', async ({ from, sdp }: { from: string; sdp: RTCSessionDescriptionInit }) => {
      const pc = this.presenterPeers.get(from);
      if (!pc || !sdp?.sdp) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: sdp.type, sdp: sdp.sdp }));
      } catch (err) {
        console.warn('[StageBroadcast] presenter setRemoteDesc failed:', err);
      }
    });

    // Both sides exchange ICE candidates
    this.socket.on('stage_ice', async ({ from, candidate }: { from: string; candidate: RTCIceCandidateInit }) => {
      if (!from || !candidate) return;
      const pPc = this.presenterPeers.get(from);
      if (pPc) {
        await pPc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        return;
      }
      if (this.viewerPc && this.viewerPresenterId === from) {
        if (!this.viewerPc.remoteDescription) {
          this.pendingViewerIce.push(candidate);
          return;
        }
        await this.viewerPc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      }
    });
  }

  private async _offerToViewer(viewerSocketId: string) {
    if (!this.localStream) return;
    const old = this.presenterPeers.get(viewerSocketId);
    if (old) old.close();

    const pc = new RTCPeerConnection({ iceServers: WEBRTC_ICE_SERVERS });
    this.presenterPeers.set(viewerSocketId, pc);

    this.localStream.getTracks().forEach((t) => {
      if (t.kind === 'video' && 'contentHint' in t) t.contentHint = 'motion';
      const sender = pc.addTrack(t, this.localStream!);
      if (t.kind === 'video') {
        // Balance crisp 1080p clarity with smooth 30fps video playback!
        try {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
          params.encodings[0].maxBitrate = 5_000_000;
          params.encodings[0].maxFramerate = 30;
          params.degradationPreference = 'balanced';
          void sender.setParameters(params).catch(() => {});
        } catch {}
      }
    });

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.socket.emit('stage_ice', { to: viewerSocketId, candidate: e.candidate.toJSON() });
      }
    };

    try {
      const offer = await pc.createOffer({ offerToReceiveVideo: false, offerToReceiveAudio: false });
      await pc.setLocalDescription(offer);
      this.socket.emit('stage_offer', { to: viewerSocketId, sdp: { type: offer.type, sdp: offer.sdp } });
    } catch (err) {
      console.warn('[StageBroadcast] offer failed:', err);
    }
  }

  async startPresenting(stream: MediaStream, viewerSocketIds: string[], isHost = false) {
    this.localStream = stream;
    this.socket.emit('screen_share_state', { sharing: true, mode: 'p2p', isHost });
    for (const sid of viewerSocketIds) {
      if (sid !== this.socket.id) {
        void this._offerToViewer(sid);
      }
    }
  }

  stopPresenting() {
    this.localStream = null;
    for (const pc of this.presenterPeers.values()) pc.close();
    this.presenterPeers.clear();
    this.socket.emit('screen_share_state', { sharing: false });
  }

  private _cleanupViewer() {
    if (this.viewerPc) {
      this.viewerPc.close();
      this.viewerPc = null;
    }
    this.viewerPresenterId = null;
    this.pendingViewerIce = [];
  }

  destroy() {
    this.stopPresenting();
    this._cleanupViewer();
    this.socket.off('stage_presenter');
    this.socket.off('stage_request');
    this.socket.off('stage_offer');
    this.socket.off('stage_answer');
    this.socket.off('stage_ice');
  }
}
