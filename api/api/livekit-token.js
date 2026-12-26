import { AccessToken } from 'livekit-server-sdk';

const ALLOWED_ORIGINS = new Set([
  'https://networld-virtual.web.app',
  'https://networld-virtual.firebaseapp.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

function setCors(req, res) {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.has(origin) || origin.endsWith('.vercel.app')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://networld-virtual.web.app');
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export default async function handler(req, res) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const url = (process.env.LIVEKIT_URL || '').trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();

  if (!url || !apiKey || !apiSecret) {
    return res.status(503).json({
      error: 'LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET must be set in Vercel Environment Variables.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const room = String(body.room || '').trim().slice(0, 80);
    const identity = String(body.identity || '').trim().slice(0, 80);
    const name = String(body.name || 'Guest').trim().slice(0, 60);
    const canPublish = body.canPublish !== false;

    if (!room || !identity) {
      return res.status(400).json({ error: 'Missing required fields: room, identity' });
    }

    // Only allow valid Solarium rooms (soundproof circles, open proximity roaming & stage broadcast)
    if (
      !room.startsWith('circle:') &&
      room !== 'solarium-open' &&
      room !== 'solarium-stage' &&
      !room.startsWith('call:')
    ) {
      return res.status(400).json({ error: 'Invalid room namespace' });
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      name,
      ttl: '2h',
    });
    at.addGrant({
      roomJoin: true,
      room,
      canPublish,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();
    return res.status(200).json({ token, url, room });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to mint LiveKit token' });
  }
}
