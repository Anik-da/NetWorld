/**
 * Shared WebRTC ICE server configuration:
 * - Multiple fast STUN servers (Google + Cloudflare)
 * - Free public TURN relays (Metered OpenRelay over UDP 80, TCP 80, TCP 443, TLS 443)
 *   so audio & screen-share connect reliably across college Wi-Fi, office firewalls & 4G/5G NATs!
 * - Optional override via VITE_TURN_URL / VITE_TURN_USER / VITE_TURN_PASS env vars.
 */
export const WEBRTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turns:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

if (import.meta.env.VITE_TURN_URL) {
  WEBRTC_ICE_SERVERS.push({
    urls: import.meta.env.VITE_TURN_URL,
    username: import.meta.env.VITE_TURN_USER || '',
    credential: import.meta.env.VITE_TURN_PASS || '',
  });
}
