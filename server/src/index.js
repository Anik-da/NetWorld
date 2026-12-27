require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { randomUUID } = require('crypto');

const {
  insertUser, getUserByEmail, getUserById, updateUser, getAllUsers,
  insertRegion, getRegion, getAllRegions,
  upsertUserLocation, getUserLocation, getLocationsInRegion,
  upsertUserSession, getUserSession, deleteUserSession,
  insertConnection, updateConnectionStatus, getConnectionById, getConnections, getConnection,
  insertMessage, getMessages, getConversationsForUser,
  insertEvent, getEventById, getEvents, updateEventLive, joinEvent, getEventParticipantCount,
  insertEventQuestion, getEventQuestions, upvoteEventQuestion,
  insertNotification, getNotifications, markNotificationsRead,
} = require('./persistence/WorldState');

const { RegionManager, Region } = require('./world/Region');
const InterestManager = require('./multiplayer/InterestManager');
const { createSocketHandler } = require('./multiplayer/socketHandler');

const JWT_SECRET = process.env.JWT_SECRET || 'networld-dev-secret-change-in-production';
const PORT = Number(process.env.PORT) || 4000;
const ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const ALLOWED_ORIGINS = [
  ORIGIN,
  'https://networld-virtual.web.app',
  'https://networld-virtual.firebaseapp.com',
  'http://localhost:5173',
  'http://localhost:4000',
];
const IS_PROD = process.env.NODE_ENV === 'production';
const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: IS_PROD ? 'none' : 'lax',
  secure: IS_PROD,
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};
const REGION_CAPACITY = Number(process.env.REGION_CAPACITY) || 50;
const EXPANSION_THRESHOLD = Number(process.env.EXPANSION_THRESHOLD) || 0.8;

const regionManager = new RegionManager({
  defaultCapacity: REGION_CAPACITY,
  expansionThreshold: EXPANSION_THRESHOLD,
});
const interestManager = new InterestManager({ syncRadius: 240 });

const persistence = {
  getUserByEmail, getUserById, updateUser, getAllUsers,
  insertRegion, getRegion, getAllRegions,
  upsertUserLocation, getUserLocation, getLocationsInRegion,
  upsertUserSession, getUserSession, deleteUserSession,
  insertConnection, getConnections, getConnection,
  insertMessage, getMessages, insertEvent, getEvents, joinEvent,
};

// Seed persistent regions table from in-memory region manager
for (const region of regionManager.getAllRegions()) {
  if (!persistence.getRegion({ id: region.id })) {
    insertRegion({
      id: region.id, name: region.name, type: region.type,
      capacity: region.capacity, world_x: region.worldX, world_z: region.worldZ,
      is_active: 1, created_at: region.createdAt,
    });
  }
}
// Hydrate persisted dynamically-created regions across restarts
for (const r of persistence.getAllRegions()) {
  if (!regionManager.getRegion(r.id)) {
    regionManager.addRegion(new Region({
      id: r.id, name: r.name, type: r.type, capacity: r.capacity,
      worldX: r.world_x, worldZ: r.world_z, isActive: !!r.is_active,
    }));
  }
}

const app = express();
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) cb(null, true);
    else cb(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: ALLOWED_ORIGINS, credentials: true },
  pingTimeout: 60000,
  pingInterval: 25000,
});

const socketHandler = createSocketHandler(io, { regionManager, persistence, interestManager });
io.on('connection', socketHandler);

function safeUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

function generateToken(user) {
  return jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

function verifyToken(req, res, next) {
  const token = req.cookies.token || (req.headers.authorization && req.headers.authorization.split(' ')[1]);
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// --- Health ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, regions: regionManager.getAllRegions().length, uptime: process.uptime() });
});

// --- Auth ---
app.post('/api/auth/register', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const displayName = String(req.body.displayName || '').trim();
    if (!email || !password || !displayName) {
      return res.status(400).json({ error: 'email, password and displayName are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    if (getUserByEmail({ email })) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    const id = randomUUID();
    const now = Date.now();
    const passwordHash = await bcrypt.hash(password, 10);
    insertUser({
      id, email, password_hash: passwordHash, display_name: displayName.slice(0, 64),
      headline: '', bio: '', location: '', profession: '', skills: '', interests: '',
      avatar_style: 'default', avatar_colors: JSON.stringify(['#4f46e5', '#0ea5e9']),
      profile_picture: '', status: 'online', status_message: '',
      created_at: now, updated_at: now,
    });
    const user = safeUser(getUserById({ id }));
    const token = generateToken(user);
    res.cookie('token', token, COOKIE_OPTS);
    res.json({ user, token });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const user = getUserByEmail({ email });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
    const token = generateToken(user);
    res.cookie('token', token, COOKIE_OPTS);
    res.json({ user: safeUser(user), token });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('token', { path: '/' });
  res.json({ ok: true });
});

app.get('/api/auth/me', verifyToken, (req, res) => {
  const user = getUserById({ id: req.user.userId });
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: safeUser(user) });
});

// --- World & Dynamic Regions ---
app.get('/api/world/regions', verifyToken, (_req, res) => {
  const regions = regionManager.getActiveRegions().map((region) => ({
    ...region.toJSON(regionManager.expansionThreshold),
    users: region.getUsers().slice(0, 8).map((u) => ({
      userId: u.userId,
      display_name: u.display_name,
      profession: u.profession,
    })),
  }));
  res.json({ regions, stats: regionManager.getStats() });
});

app.get('/api/world/regions/:regionId/population', verifyToken, (req, res) => {
  const region = regionManager.getRegion(req.params.regionId);
  if (!region) return res.status(404).json({ error: 'Region not found' });
  res.json({
    regionId: region.id,
    population: region.population,
    capacity: region.capacity,
    occupancy: region.occupancy,
    users: region.getUsers().map((u) => ({
      userId: u.userId,
      socketId: u.socketId,
      display_name: u.display_name,
      position: u.position,
    })),
  });
});

app.post('/api/world/regions/expand', verifyToken, (req, res) => {
  try {
    const region = regionManager.expandRegion(req.body.type);
    insertRegion({
      id: region.id, name: region.name, type: region.type,
      capacity: region.capacity, world_x: region.worldX, world_z: region.worldZ,
      is_active: 1, created_at: region.createdAt,
    });
    const json = region.toJSON(regionManager.expansionThreshold);
    io.to('presence').emit('region_expanded', { region: json, triggerRegionId: null });
    socketHandler.broadcastRegionsUpdate();
    res.json({ region: json });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/world/stats', verifyToken, (_req, res) => {
  res.json(regionManager.getStats());
});

app.get('/api/world/locate/:userId', verifyToken, (req, res) => {
  const live = regionManager.locateUser(req.params.userId);
  if (live) return res.json({ online: true, ...live });
  const loc = getUserLocation({ id: req.params.userId });
  if (!loc) return res.status(404).json({ error: 'No location on record' });
  res.json({ online: false, location: loc });
});

app.get('/api/world/location/:userId', verifyToken, (req, res) => {
  const loc = getUserLocation({ id: req.params.userId });
  if (!loc) return res.status(404).json({ error: 'No location on record' });
  res.json({ location: loc });
});

// --- Profiles & Discovery ---
app.patch('/api/users/me', verifyToken, (req, res) => {
  try {
    const current = getUserById({ id: req.user.userId });
    if (!current) return res.status(404).json({ error: 'User not found' });
    const b = req.body || {};
    const EXCLUSIVE_OWNERS = {
      sukuna: 'anikda9945@gmail.com',
      gojo: 'anikda9945@gmail.com',
      mikey: 'anikda9945@gmail.com',
      spiderman: 'meghna6111@gmail.com',
      ironman: 'meghna6111@gmail.com',
      thor: 'witkoushik@gmail.com',
      draken: 'witkoushik@gmail.com',
      samay: '1ax25cs148@amceducation.in',
      shinchan: 'yashlashkare47@gmail.com',
      modiji: '26f3001262@ds.study.iitm.ac.in',
      messi: 'tanmaypawartp45@gmail.com',
      jethalal: 'kaushalpriyanshu.10@gmail.com',
      mrbeast: 'kaushalpriyanshu.10@gmail.com',
      hajime: 'siddhantconnect7721@gmail.com',
      jinwoo: 'siddhantconnect7721@gmail.com',
      putin: 'siddhantconnect7721@gmail.com',
      luffy: '2007rohanrajesh@gmail.com',
      zoro: '2007rohanrajesh@gmail.com',
      toji: '2007rohanrajesh@gmail.com',
      moana: 'mrudulams.1176@gmail.com',
      elsa: 'mrudulams.1176@gmail.com',
      wednesday: 'mrudulams.1176@gmail.com',
      maleficent: 'mrudulams.1176@gmail.com',
      mrudula_custom: 'mrudulams.1176@gmail.com',
    };
    const requestedStyle = b.avatar_style ?? current.avatar_style ?? 'default';
    const requiredOwner = EXCLUSIVE_OWNERS[requestedStyle];
    const userEmail = (current.email || '').trim().toLowerCase();
    const allowed = Array.isArray(requiredOwner)
      ? requiredOwner.includes(userEmail)
      : !requiredOwner || userEmail === requiredOwner;
    if (requiredOwner && !allowed) {
      return res.status(403).json({ error: 'This character is reserved for its assigned founder / co-founder only.' });
    }
    updateUser({
      id: req.user.userId,
      headline: b.headline ?? current.headline ?? '',
      bio: b.bio ?? current.bio ?? '',
      location: b.location ?? current.location ?? '',
      profession: b.profession ?? current.profession ?? '',
      skills: b.skills ?? current.skills ?? '',
      interests: b.interests ?? current.interests ?? '',
      avatar_style: requestedStyle,
      avatar_colors: typeof b.avatar_colors === 'string' ? b.avatar_colors : (b.avatar_colors ? JSON.stringify(b.avatar_colors) : current.avatar_colors),
      profile_picture: b.profile_picture ?? current.profile_picture ?? '',
      status: b.status ?? current.status ?? 'online',
      status_message: b.status_message ?? current.status_message ?? '',
      updated_at: Date.now(),
    });
    const updated = safeUser(getUserById({ id: req.user.userId }));
    res.json({ user: updated });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/users', verifyToken, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const profession = String(req.query.profession || '').trim().toLowerCase();
  const skill = String(req.query.skill || '').trim().toLowerCase();
  const interest = String(req.query.interest || '').trim().toLowerCase();

  let users = getAllUsers().map((raw) => {
    const u = safeUser(raw);
    const loc = regionManager.locateUser(u.id);
    return {
      ...u,
      online: Boolean(loc),
      current_region_id: loc ? loc.regionId : null,
      current_region_name: loc ? loc.regionName : null,
      current_socket_id: loc ? loc.socketId : null,
    };
  });

  if (q) {
    users = users.filter((u) =>
      `${u.display_name} ${u.headline} ${u.profession} ${u.skills} ${u.interests} ${u.bio}`.toLowerCase().includes(q)
    );
  }
  if (profession) users = users.filter((u) => (u.profession || '').toLowerCase().includes(profession));
  if (skill) users = users.filter((u) => (u.skills || '').toLowerCase().includes(skill));
  if (interest) users = users.filter((u) => (u.interests || '').toLowerCase().includes(interest));

  users.sort((a, b) => Number(b.online) - Number(a.online) || a.display_name.localeCompare(b.display_name));
  res.json({ users });
});

app.get('/api/users/:id', verifyToken, (req, res) => {
  const user = getUserById({ id: req.params.id });
  if (!user) return res.status(404).json({ error: 'User not found' });
  const loc = regionManager.locateUser(user.id);
  res.json({
    user: {
      ...safeUser(user),
      online: Boolean(loc),
      current_region_id: loc ? loc.regionId : null,
      current_region_name: loc ? loc.regionName : null,
    },
  });
});

// --- Connections ---
app.post('/api/connections', verifyToken, (req, res) => {
  try {
    const friendId = String(req.body.friendId || '');
    if (!friendId) return res.status(400).json({ error: 'friendId required' });
    if (friendId === req.user.userId) return res.status(400).json({ error: 'Cannot connect with yourself' });
    if (!getUserById({ id: friendId })) return res.status(404).json({ error: 'User not found' });
    if (getConnection({ user_id: req.user.userId, friend_id: friendId })) {
      return res.status(409).json({ error: 'Connection already exists' });
    }
    const id = randomUUID();
    const now = Date.now();
    insertConnection({ id, user_id: req.user.userId, friend_id: friendId, status: 'pending', created_at: now });

    const sender = getUserById({ id: req.user.userId });
    const notif = {
      id: randomUUID(),
      user_id: friendId,
      type: 'connection_request',
      title: `${sender ? sender.display_name : 'Someone'} sent a connection request`,
      body: sender?.headline || sender?.profession || '',
      data_json: JSON.stringify({ connectionId: id, fromUserId: req.user.userId }),
      created_at: now,
    };
    insertNotification(notif);
    socketHandler.sendToUser(friendId, 'notification', notif);

    res.json({ connection: { id, user_id: req.user.userId, friend_id: friendId, status: 'pending', created_at: now } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/connections/:id', verifyToken, (req, res) => {
  try {
    const conn = getConnectionById({ id: req.params.id });
    if (!conn) return res.status(404).json({ error: 'Connection not found' });
    if (conn.friend_id !== req.user.userId && conn.user_id !== req.user.userId) {
      return res.status(403).json({ error: 'Not authorized' });
    }
    const status = req.body.status === 'accepted' ? 'accepted' : 'declined';
    updateConnectionStatus({ id: conn.id, status });
    if (status === 'accepted') {
      const me = getUserById({ id: req.user.userId });
      const notif = {
        id: randomUUID(),
        user_id: conn.user_id,
        type: 'connection_accepted',
        title: `${me ? me.display_name : 'Someone'} accepted your connection`,
        body: '',
        data_json: JSON.stringify({ connectionId: conn.id, userId: req.user.userId }),
        created_at: Date.now(),
      };
      insertNotification(notif);
      socketHandler.sendToUser(conn.user_id, 'notification', notif);
    }
    res.json({ connection: { ...conn, status } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/connections', verifyToken, (req, res) => {
  res.json({ connections: getConnections({ user_id: req.user.userId }) });
});

// --- Chat & Conversations ---
app.get('/api/conversations', verifyToken, (req, res) => {
  const rows = getConversationsForUser({ user_id: req.user.userId });
  const enriched = rows.map((m) => {
    const sender = getUserById({ id: m.sender_id });
    return { ...m, sender_name: sender ? sender.display_name : 'Unknown' };
  });
  res.json({ conversations: enriched });
});

app.post('/api/messages', verifyToken, (req, res) => {
  try {
    const { conversationId, recipientId, body, type = 'dm' } = req.body || {};
    const cleanBody = String(body || '').trim().slice(0, 1000);
    if (!conversationId || !cleanBody) return res.status(400).json({ error: 'conversationId and body required' });
    const id = randomUUID();
    const now = Date.now();
    const sender = getUserById({ id: req.user.userId });
    const msg = {
      id,
      conversation_id: conversationId,
      sender_id: req.user.userId,
      sender_name: sender ? sender.display_name : 'Unknown',
      recipient_id: recipientId || null,
      body: cleanBody,
      type: type === 'group' ? 'group' : 'dm',
      read_at: null,
      created_at: now,
    };
    insertMessage({
      id: msg.id, conversation_id: msg.conversation_id, sender_id: msg.sender_id,
      recipient_id: msg.recipient_id, body: msg.body, type: msg.type, read_at: null, created_at: now,
    });
    if (msg.type === 'dm' && msg.recipient_id) {
      socketHandler.sendToUser(msg.recipient_id, 'chat_message', msg);
      socketHandler.sendToUser(req.user.userId, 'chat_message', msg);
    } else {
      io.to(conversationId).emit('chat_message', msg);
    }
    res.json({ message: msg });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/messages/:conversationId', verifyToken, (req, res) => {
  const rows = getMessages({ conversation_id: req.params.conversationId });
  const enriched = rows.map((m) => {
    const sender = getUserById({ id: m.sender_id });
    return { ...m, sender_name: sender ? sender.display_name : 'Unknown' };
  });
  res.json({ messages: enriched });
});

// --- Notifications ---
app.get('/api/notifications', verifyToken, (req, res) => {
  res.json({ notifications: getNotifications({ user_id: req.user.userId }) });
});

app.post('/api/notifications/read', verifyToken, (req, res) => {
  markNotificationsRead({ user_id: req.user.userId, read_at: Date.now() });
  res.json({ ok: true });
});

// --- Events & Live Stage ---
app.post('/api/events', verifyToken, (req, res) => {
  try {
    const { title, description, room_id, start_time, end_time, slide_title, slide_body } = req.body || {};
    if (!title || !room_id || !start_time) return res.status(400).json({ error: 'title, room_id and start_time required' });
    const id = randomUUID();
    const now = Date.now();
    const ev = {
      id,
      title: String(title).slice(0, 120),
      description: String(description || '').slice(0, 600),
      host_id: req.user.userId,
      room_id: String(room_id),
      start_time: Number(start_time),
      end_time: end_time ? Number(end_time) : null,
      is_live: 0,
      slide_title: String(slide_title || title).slice(0, 120),
      slide_body: String(slide_body || description || '').slice(0, 1000),
      audience_mic_enabled: 1,
      created_at: now,
    };
    insertEvent(ev);
    io.to('presence').emit('event_updated', ev);
    res.json({ event: ev });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/events', verifyToken, (_req, res) => {
  const events = getEvents().map((ev) => {
    const host = getUserById({ id: ev.host_id });
    return {
      ...ev,
      host_name: host ? host.display_name : 'Host',
      participant_count: getEventParticipantCount({ event_id: ev.id }),
    };
  });
  res.json({ events });
});

app.patch('/api/events/:eventId', verifyToken, (req, res) => {
  const ev = getEventById({ id: req.params.eventId });
  if (!ev) return res.status(404).json({ error: 'Event not found' });
  if (ev.host_id !== req.user.userId) return res.status(403).json({ error: 'Only host can update event' });
  const next = {
    id: ev.id,
    is_live: req.body.is_live !== undefined ? (req.body.is_live ? 1 : 0) : ev.is_live,
    slide_title: req.body.slide_title !== undefined ? String(req.body.slide_title).slice(0, 120) : ev.slide_title,
    slide_body: req.body.slide_body !== undefined ? String(req.body.slide_body).slice(0, 1000) : ev.slide_body,
    audience_mic_enabled: req.body.audience_mic_enabled !== undefined ? (req.body.audience_mic_enabled ? 1 : 0) : ev.audience_mic_enabled,
  };
  updateEventLive(next);
  const full = { ...ev, ...next };
  io.to('presence').emit('event_updated', full);
  res.json({ event: full });
});

app.post('/api/events/:eventId/join', verifyToken, (req, res) => {
  try {
    const id = randomUUID();
    joinEvent({ id, event_id: req.params.eventId, user_id: req.user.userId, joined_at: Date.now() });
    res.json({ ok: true, participant_count: getEventParticipantCount({ event_id: req.params.eventId }) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/events/:eventId/questions', verifyToken, (req, res) => {
  res.json({ questions: getEventQuestions({ event_id: req.params.eventId }) });
});

app.post('/api/events/:eventId/questions', verifyToken, (req, res) => {
  const body = String(req.body?.body || '').trim().slice(0, 400);
  if (!body) return res.status(400).json({ error: 'Question text required' });
  const user = getUserById({ id: req.user.userId });
  const q = {
    id: randomUUID(),
    event_id: req.params.eventId,
    user_id: req.user.userId,
    author_name: user ? user.display_name : 'Guest',
    body,
    created_at: Date.now(),
  };
  insertEventQuestion(q);
  io.to('presence').emit('event_question_added', { ...q, upvotes: 0 });
  res.json({ question: { ...q, upvotes: 0 } });
});

app.post('/api/events/:eventId/questions/:qId/upvote', verifyToken, (req, res) => {
  upvoteEventQuestion({ id: req.params.qId });
  res.json({ ok: true });
});

function shutdown() {
  console.log('Flushing user locations before shutdown...');
  socketHandler.flushAllLocations();
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  console.log(`NetWorld server running on http://localhost:${PORT}`);
  console.log(`Regions: ${regionManager.getAllRegions().length} active (capacity ${REGION_CAPACITY}, auto-expand @ ${Math.round(EXPANSION_THRESHOLD * 100)}%)`);
});
