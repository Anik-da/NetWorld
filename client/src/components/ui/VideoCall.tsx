import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Video, VideoOff, MonitorUp, PhoneOff } from 'lucide-react';
import type { Socket } from 'socket.io-client';

interface VideoCallProps {
  target: { socketId: string; userId: string; displayName: string };
  socket: Socket | null;
  isInitiator?: boolean;
  onEnd: () => void;
}

export default function VideoCall({ target, socket, isInitiator = true, onEnd }: VideoCallProps) {
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const [remoteReady, setRemoteReady] = useState(false);
  const [status, setStatus] = useState(isInitiator ? 'Calling…' : 'Connecting…');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!socket) {
      setError('Not connected to multiplayer server');
      return;
    }
    let mounted = true;
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    pcRef.current = pc;

    pc.onicecandidate = (e) => {
      if (e.candidate) socket.emit('call_ice', { to: target.socketId, candidate: e.candidate });
    };
    pc.ontrack = (e) => {
      if (remoteRef.current && e.streams[0]) {
        remoteRef.current.srcObject = e.streams[0];
        setRemoteReady(true);
        setStatus('Connected');
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setStatus('Connected');
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') setStatus('Reconnecting…');
    };

    const onOffer = async ({ from, sdp }: any) => {
      if (from !== target.socketId) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('call_answer', { to: target.socketId, sdp: answer });
      } catch (err: any) {
        setError(err.message || 'Offer handling failed');
      }
    };
    const onAnswer = async ({ from, sdp }: any) => {
      if (from !== target.socketId) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      } catch (err: any) {
        setError(err.message || 'Answer handling failed');
      }
    };
    const onIce = async ({ from, candidate }: any) => {
      if (from !== target.socketId || !candidate) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE
      }
    };
    const onCallEnd = ({ from }: any) => {
      if (from === target.socketId) {
        cleanup();
        onEnd();
      }
    };
    const onDecline = ({ from }: any) => {
      if (from === target.socketId) {
        setStatus('Call declined');
        setTimeout(() => { cleanup(); onEnd(); }, 1000);
      }
    };

    socket.on('call_offer', onOffer);
    socket.on('call_answer', onAnswer);
    socket.on('call_ice', onIce);
    socket.on('call_end', onCallEnd);
    socket.on('call_decline', onDecline);

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localRef.current) {
          localRef.current.srcObject = stream;
          localRef.current.muted = true;
        }
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        if (isInitiator) {
          socket!.emit('call_invite', { to: target.socketId });
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket!.emit('call_offer', { to: target.socketId, sdp: offer });
        }
      } catch (err: any) {
        setError(err.message || 'Camera/microphone permission denied');
      }
    }

    start();

    return () => {
      mounted = false;
      socket.off('call_offer', onOffer);
      socket.off('call_answer', onAnswer);
      socket.off('call_ice', onIce);
      socket.off('call_end', onCallEnd);
      socket.off('call_decline', onDecline);
      cleanup();
    };
  }, [socket, target.socketId, isInitiator]);

  function cleanup() {
    if (screenTrackRef.current) {
      screenTrackRef.current.stop();
      screenTrackRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  }

  function toggleMic() {
    const next = !micOn;
    setMicOn(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = next));
  }

  function toggleCam() {
    const next = !camOn;
    setCamOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = next));
  }

  async function toggleScreenShare() {
    const pc = pcRef.current;
    if (!pc) return;
    if (sharing && screenTrackRef.current) {
      screenTrackRef.current.stop();
      screenTrackRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && camTrack) await sender.replaceTrack(camTrack);
      setSharing(false);
      socket?.emit('screen_share_state', { sharing: false });
      return;
    }
    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = ds.getVideoTracks()[0];
      screenTrackRef.current = track;
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(track);
      track.onended = () => {
        setSharing(false);
        const camTrack = localStreamRef.current?.getVideoTracks()[0];
        if (sender && camTrack) sender.replaceTrack(camTrack);
        socket?.emit('screen_share_state', { sharing: false });
      };
      setSharing(true);
      socket?.emit('screen_share_state', { sharing: true });
    } catch {
      // user cancelled share picker
    }
  }

  function hangup() {
    cleanup();
    socket?.emit('call_end', { to: target.socketId });
    onEnd();
  }

  return (
    <div className="fixed bottom-24 left-6 z-40 w-[380px] max-w-[calc(100vw-3rem)] rounded-2xl border border-white/15 bg-slate-950/90 backdrop-blur-xl shadow-2xl overflow-hidden pointer-events-auto">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
        <div>
          <div className="text-xs font-semibold text-white">{target.displayName}</div>
          <div className="text-[11px] text-slate-400">{error || status}</div>
        </div>
        <span className={`w-2 h-2 rounded-full ${remoteReady ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
      </div>
      <div className="relative aspect-video bg-slate-900 flex items-center justify-center">
        <video ref={remoteRef} className="absolute inset-0 w-full h-full object-cover" autoPlay playsInline />
        {!remoteReady && (
          <div className="text-xs text-slate-400 px-4 text-center">
            {error ? error : `Waiting for ${target.displayName} to join…`}
          </div>
        )}
        <video
          ref={localRef}
          className="absolute right-2.5 bottom-2.5 w-24 h-16 rounded-lg border border-white/20 bg-slate-800 object-cover shadow-lg"
          autoPlay
          playsInline
        />
      </div>
      <div className="flex items-center justify-center gap-2 p-3 bg-slate-950/70">
        <button
          onClick={toggleMic}
          title={micOn ? 'Mute mic' : 'Unmute mic'}
          className={`p-2.5 rounded-xl border transition ${micOn ? 'border-white/15 bg-white/10 text-white hover:bg-white/20' : 'border-red-500/40 bg-red-500/20 text-red-300'}`}
        >
          {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
        </button>
        <button
          onClick={toggleCam}
          title={camOn ? 'Turn camera off' : 'Turn camera on'}
          className={`p-2.5 rounded-xl border transition ${camOn ? 'border-white/15 bg-white/10 text-white hover:bg-white/20' : 'border-red-500/40 bg-red-500/20 text-red-300'}`}
        >
          {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
        </button>
        <button
          onClick={toggleScreenShare}
          title="Share screen"
          className={`p-2.5 rounded-xl border transition ${sharing ? 'border-sky-400/50 bg-sky-500/25 text-sky-200' : 'border-white/15 bg-white/10 text-white hover:bg-white/20'}`}
        >
          <MonitorUp className="w-4 h-4" />
        </button>
        <button
          onClick={hangup}
          title="End call"
          className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-medium flex items-center gap-1.5 transition"
        >
          <PhoneOff className="w-4 h-4" /> End
        </button>
      </div>
    </div>
  );
}
