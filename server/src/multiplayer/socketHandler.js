const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'networld-dev-secret-change-in-production';
const LOCATION_PERSIST_INTERVAL_MS = 2000;

function isFiniteVec3(v) {
  return v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

function clampCoord(n, limit = 10000) {
  return Math.max(-limit, Math.min(limit, n));
}

function sanitizeUserProfile(user) {
  if (!user) return null;
  const { password_hash, ...rest } = user;
  return rest;
}

/**
 * Wires Socket.IO into region-based multiplayer with:
 * - Authoritative region assignment & automatic overflow expansion
 * - Interest-managed movement sync (excludes sender via socket.to)
 * - Debounced location persistence (avoids per-frame SQLite writes)
 * - Real-time WebRTC proximity voice & video/screen-share signaling
 * - Live chat, voice state, gestures/emotes, and event stage updates
 */
function createSocketHandler(io, { regionManager, persistence, interestManager }) {
  const socketUserId = new Map(); // socketId -> userId
  const socketRegion = new Map(); // socketId -> regionId
  const socketCircle = new Map(); // socketId -> circleId
  const regionCircles = new Map(); // regionId -> Map<circleId, { id, name, ownerId, ownerName, x, z, radius, members: Set<socketId> }>
  const userSockets = new Map();  // userId -> Set<socketId>
  const lastPersistAt = new Map(); // userId -> timestamp

  function computeCircleRadius(memberCount) {
    return Math.round(Math.max(3.2, 2.2 + 1.35 * Math.sqrt(Math.max(1, memberCount))) * 10) / 10;
  }

  function serializeCircles(regionId) {
    const map = regionCircles.get(regionId);
    if (!map) return [];
    return Array.from(map.values()).map((c) => ({
      id: c.id,
      name: c.name,
      ownerId: c.ownerId,
      ownerName: c.ownerName,
      x: c.x,
      z: c.z,
      radius: computeCircleRadius(c.members.size),
      members: Array.from(c.members),
    }));
  }

  function broadcastCircles(regionId) {
    io.to(regionId).emit('circles_updated', { circles: serializeCircles(regionId) });
  }

  function removeSocketFromCircle(socketId) {
    const cid = socketCircle.get(socketId);
    const regionId = socketRegion.get(socketId);
    if (!cid || !regionId) return;
    socketCircle.delete(socketId);
    const map = regionCircles.get(regionId);
    if (!map) return;
    const c = map.get(cid);
    if (c) {
      c.members.delete(socketId);
      if (c.members.size === 0) map.delete(cid);
    }
    const region = regionManager.getRegion(regionId);
    if (region) region.updateUser(socketId, { circleId: null });
    broadcastCircles(regionId);
  }

  function sendToSocket(socketId, event, payload) {
    const s = io.sockets.sockets.get(socketId);
    if (s) s.emit(event, payload);
  }

  function sendToUser(userId, event, payload) {
    const set = userSockets.get(userId);
    if (!set) return;
    for (const sid of set) sendToSocket(sid, event, payload);
  }

  function persistLocationNow(userId, regionId, position, rotation, animation) {
    try {
      persistence.upsertUserLocation({
        user_id: userId,
        region_id: regionId,
        x: position.x,
        y: position.y,
        z: position.z,
        rotation_y: rotation ? rotation.y : 0,
        animation: animation || 'idle',
        updated_at: Date.now(),
      });
      lastPersistAt.set(userId, Date.now());
    } catch (err) {
      console.error('[persistLocation] failed:', err.message);
    }
  }

  function persistRegionIfNeeded(region) {
    if (!region || !persistence.insertRegion) return;
    try {
      persistence.insertRegion({
        id: region.id,
        name: region.name,
        type: region.type,
        capacity: region.capacity,
        world_x: region.worldX,
        world_z: region.worldZ,
        is_active: region.isActive ? 1 : 0,
        created_at: region.createdAt,
      });
    } catch (err) {
      console.error('[persistRegion] failed:', err.message);
    }
  }

  function broadcastRegionsUpdate() {
    io.to('presence').emit('regions_updated', regionManager.getStats());
  }

  async function authenticate(socket, token) {
    if (!token || typeof token !== 'string') throw new Error('Missing token');
    const payload = jwt.verify(token, JWT_SECRET);
    const user = persistence.getUserById({ id: payload.userId });
    if (!user) throw new Error('User not found');

    socketUserId.set(socket.id, user.id);
    if (!userSockets.has(user.id)) userSockets.set(user.id, new Set());
    userSockets.get(user.id).add(socket.id);
    socket.join('presence');

    const safe = sanitizeUserProfile(user);
    socket.to('presence').emit('presence_update', { userId: user.id, status: 'online', display_name: user.display_name });
    return safe;
  }

  async function joinRegion(socket, { regionId, position, rotation, animation, forceFreshPosition } = {}) {
    const userId = socketUserId.get(socket.id);
    if (!userId) throw new Error('Not authenticated');

    const dbUser = persistence.getUserById({ id: userId });
    if (!dbUser) throw new Error('User not found');
    const safeUser = sanitizeUserProfile(dbUser);

    // Leave previous region cleanly
    const prevRegionId = socketRegion.get(socket.id);
    if (prevRegionId) {
      const prev = regionManager.getRegion(prevRegionId);
      const prevState = prev ? prev.getUser(socket.id) : null;
      if (prevState && prevState.position) {
        persistLocationNow(userId, prevRegionId, prevState.position, prevState.rotation, prevState.animation);
      }
      socket.leave(prevRegionId);
      if (prev) prev.removeUser(socket.id);
      socket.to(prevRegionId).emit('user_left', { socketId: socket.id, userId });
      socketRegion.delete(socket.id);
    }

    // Resolve target region (allocate / auto-expand on overflow)
    let requested = regionId ? regionManager.getRegion(regionId) : null;
    let targetRegion = requested;
    if (!targetRegion || !targetRegion.isActive || !targetRegion.hasCapacity) {
      targetRegion = regionManager.allocateRegion({
        preferredRegionId: requested && requested.hasCapacity ? requested.id : undefined,
        preferredType: requested ? requested.type : 'plaza',
      });
      persistRegionIfNeeded(targetRegion);
    }

    const finalRegionId = targetRegion.id;
    const redirectedFrom = regionId && regionId !== finalRegionId ? regionId : null;

    // Restore persisted position only when returning to same region
    const existing = !forceFreshPosition ? persistence.getUserLocation({ id: userId }) : null;
    let finalPosition;
    let finalRotation;
    let finalAnimation;
    if (existing && existing.region_id === finalRegionId && Number.isFinite(existing.x) && Number.isFinite(existing.z)) {
      finalPosition = { x: existing.x, y: existing.y || 0, z: existing.z };
      finalRotation = { x: 0, y: existing.rotation_y || 0, z: 0 };
      finalAnimation = existing.animation || 'idle';
    } else if (isFiniteVec3(position)) {
      finalPosition = { x: clampCoord(position.x), y: clampCoord(position.y, 200), z: clampCoord(position.z) };
      finalRotation = isFiniteVec3(rotation) ? rotation : { x: 0, y: 0, z: 0 };
      finalAnimation = typeof animation === 'string' ? animation.slice(0, 32) : 'idle';
    } else {
      // Spread initial spawns gently around the welcome courtyard
      const angle = Math.random() * Math.PI * 2;
      const dist = 4 + Math.random() * 4;
      finalPosition = { x: Math.cos(angle) * dist, y: 0, z: 12 + Math.sin(angle) * dist };
      finalRotation = { x: 0, y: Math.PI, z: 0 };
      finalAnimation = 'idle';
    }

    const now = Date.now();
    socketRegion.set(socket.id, finalRegionId);
    socket.join(finalRegionId);

    const userState = {
      socketId: socket.id,
      userId,
      display_name: safeUser.display_name,
      headline: safeUser.headline,
      profession: safeUser.profession,
      avatar_style: safeUser.avatar_style,
      avatar_colors: safeUser.avatar_colors,
      profile_picture: safeUser.profile_picture,
      status: safeUser.status || 'online',
      status_message: safeUser.status_message || '',
      position: finalPosition,
      rotation: finalRotation,
      animation: finalAnimation,
      muted: false,
      speaking: false,
      updatedAt: now,
    };

    targetRegion.addUser(socket.id, userState);
    persistLocationNow(userId, finalRegionId, finalPosition, finalRotation, finalAnimation);
    persistence.upsertUserSession({
      id: socket.id,
      user_id: userId,
      region_id: finalRegionId,
      connected_at: now,
      last_heartbeat: now,
      socket_id: socket.id,
    });

    // Trigger dynamic world expansion when approaching capacity
    const expanded = regionManager.ensureExpansionFor(finalRegionId);
    if (expanded) {
      persistRegionIfNeeded(expanded);
      io.to('presence').emit('region_expanded', {
        region: expanded.toJSON(regionManager.expansionThreshold),
        triggerRegionId: finalRegionId,
      });
    }

    const others = targetRegion.getUsers().filter((u) => u.socketId !== socket.id);
    const interestList = interestManager.getInterestList(targetRegion, socket.id);

    socket.emit('region_joined', {
      regionId: finalRegionId,
      redirectedFrom,
      region: targetRegion.toJSON(regionManager.expansionThreshold),
      me: userState,
      others,
      interestList,
      circles: serializeCircles(finalRegionId),
    });

    // Notify ONLY other users in the region (not sender)
    socket.to(finalRegionId).emit('user_joined', userState);
    broadcastRegionsUpdate();

    return { regionId: finalRegionId, userState, expanded: expanded ? expanded.id : null };
  }

  function handleMove(socket, data = {}) {
    const userId = socketUserId.get(socket.id);
    const regionId = socketRegion.get(socket.id);
    if (!userId || !regionId) return;
    if (!isFiniteVec3(data.position)) return;

    const region = regionManager.getRegion(regionId);
    if (!region) return;

    const position = {
      x: clampCoord(data.position.x),
      y: clampCoord(data.position.y, 200),
      z: clampCoord(data.position.z),
    };
    const rotation = isFiniteVec3(data.rotation)
      ? { x: clampCoord(data.rotation.x, 10), y: clampCoord(data.rotation.y, 100), z: clampCoord(data.rotation.z, 10) }
      : { x: 0, y: 0, z: 0 };
    const animation = typeof data.animation === 'string' ? data.animation.slice(0, 32) : 'idle';

    const now = Date.now();
    region.updateUser(socket.id, { position, rotation, animation, updatedAt: now });

    // Debounced SQLite write (at most every 2s per user)
    if (now - (lastPersistAt.get(userId) || 0) >= LOCATION_PERSIST_INTERVAL_MS) {
      persistLocationNow(userId, regionId, position, rotation, animation);
    }

    const subscribers = interestManager.getSubscribers(region, socket.id);
    for (const subId of subscribers) {
      sendToSocket(subId, 'user_moved', {
        socketId: socket.id,
        userId,
        position,
        rotation,
        animation,
      });
    }
  }

  function handleGesture(socket, data = {}) {
    const userId = socketUserId.get(socket.id);
    const regionId = socketRegion.get(socket.id);
    if (!userId || !regionId) return;
    const region = regionManager.getRegion(regionId);
    if (!region) return;
    const animation = typeof data.animation === 'string' ? data.animation.slice(0, 32) : 'idle';
    region.updateUser(socket.id, { animation, updatedAt: Date.now() });
    const subscribers = interestManager.getSubscribers(region, socket.id);
    for (const subId of subscribers) {
      sendToSocket(subId, 'user_gesture', { socketId: socket.id, userId, animation });
    }
  }

  function handleVoiceState(socket, data = {}) {
    const userId = socketUserId.get(socket.id);
    const regionId = socketRegion.get(socket.id);
    if (!userId || !regionId) return;
    const region = regionManager.getRegion(regionId);
    if (!region) return;
    const muted = Boolean(data.muted);
    const speaking = Boolean(data.speaking) && !muted;
    region.updateUser(socket.id, { muted, speaking });
    socket.to(regionId).emit('user_voice_state', { socketId: socket.id, userId, muted, speaking });
  }

  function handleChatMessage(socket, data = {}) {
    const userId = socketUserId.get(socket.id);
    if (!userId) return;
    const body = typeof data.body === 'string' ? data.body.trim().slice(0, 1000) : '';
    if (!body) return;
    const regionId = socketRegion.get(socket.id);
    const conversationId = typeof data.conversationId === 'string' ? data.conversationId : regionId || 'global';
    const user = persistence.getUserById({ id: userId });
    if (!user) return;
    const now = Date.now();
    const { randomUUID } = require('crypto');
    const msg = {
      id: randomUUID(),
      conversation_id: conversationId,
      sender_id: userId,
      sender_name: user.display_name,
      recipient_id: data.recipientId || null,
      body,
      type: data.type === 'dm' ? 'dm' : 'group',
      read_at: null,
      created_at: now,
    };
    try {
      persistence.insertMessage({
        id: msg.id,
        conversation_id: msg.conversation_id,
        sender_id: msg.sender_id,
        recipient_id: msg.recipient_id,
        body: msg.body,
        type: msg.type,
        read_at: null,
        created_at: msg.created_at,
      });
    } catch (err) {
      console.error('[chat] persist failed:', err.message);
    }

    if (msg.type === 'dm' && msg.recipient_id) {
      sendToUser(msg.recipient_id, 'chat_message', msg);
      sendToUser(userId, 'chat_message', msg);
    } else if (regionId) {
      io.to(regionId).emit('chat_message', msg);
    } else {
      io.to('presence').emit('chat_message', msg);
    }
  }

  function handleLeave(socket) {
    removeSocketFromCircle(socket.id);
    const userId = socketUserId.get(socket.id);
    const regionId = socketRegion.get(socket.id);
    if (regionId) {
      const region = regionManager.getRegion(regionId);
      const state = region ? region.getUser(socket.id) : null;
      if (userId && state && state.position) {
        persistLocationNow(userId, regionId, state.position, state.rotation, state.animation);
      }
      socket.leave(regionId);
      if (region) region.removeUser(socket.id);
      socket.to(regionId).emit('user_left', { socketId: socket.id, userId });
      socketRegion.delete(socket.id);
      broadcastRegionsUpdate();
    }
  }

  function handleDisconnect(socket) {
    removeSocketFromCircle(socket.id);
    const userId = socketUserId.get(socket.id);
    const regionId = socketRegion.get(socket.id);
    if (regionId) {
      const region = regionManager.getRegion(regionId);
      const state = region ? region.getUser(socket.id) : null;
      if (userId && state && state.position) {
        persistLocationNow(userId, regionId, state.position, state.rotation, state.animation);
      }
      if (region) region.removeUser(socket.id);
      socket.to(regionId).emit('user_left', { socketId: socket.id, userId });
      socketRegion.delete(socket.id);
    }
    if (userId) {
      persistence.deleteUserSession({ id: socket.id });
      const set = userSockets.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          userSockets.delete(userId);
          io.to('presence').emit('presence_update', { userId, status: 'offline' });
        }
      }
      socketUserId.delete(socket.id);
      lastPersistAt.delete(userId);
    }
    broadcastRegionsUpdate();
  }

  function forwardSignal(event) {
    return (socket, data = {}) => {
      if (!data.to) return;
      const userId = socketUserId.get(socket.id);
      const sender = userId ? persistence.getUserById({ id: userId }) : null;
      sendToSocket(data.to, event, {
        ...data,
        from: socket.id,
        fromUserId: userId,
        fromName: sender ? sender.display_name : 'Unknown',
      });
    };
  }

  function flushAllLocations() {
    for (const region of regionManager.getAllRegions()) {
      for (const u of region.getUsers()) {
        if (u.userId && u.position) {
          persistLocationNow(u.userId, region.id, u.position, u.rotation, u.animation);
        }
      }
    }
  }

  const handler = function onConnection(socket) {
    socket.on('auth', async (data = {}, cb) => {
      try {
        const user = await authenticate(socket, data.token);
        socket.emit('auth_ok', { user });
        if (cb) cb({ ok: true, user });
      } catch (e) {
        socket.emit('auth_error', { error: e.message });
        if (cb) cb({ ok: false, error: e.message });
      }
    });

    socket.on('join_region', async (data = {}, cb) => {
      try {
        const result = await joinRegion(socket, data);
        if (cb) cb({ ok: true, ...result });
      } catch (e) {
        if (cb) cb({ ok: false, error: e.message });
      }
    });

    socket.on('move', (data) => handleMove(socket, data));
    socket.on('gesture', (data) => handleGesture(socket, data));
    socket.on('update_avatar', (data = {}) => {
      const userId = socketUserId.get(socket.id);
      const regionId = socketRegion.get(socket.id);
      if (!userId || !regionId) return;
      const region = regionManager.getRegion(regionId);
      if (!region) return;
      const avatar_style = typeof data.avatar_style === 'string' ? data.avatar_style.slice(0, 32) : 'architect';
      const avatar_colors = typeof data.avatar_colors === 'string' ? data.avatar_colors.slice(0, 128) : '[]';
      region.updateUser(socket.id, { avatar_style, avatar_colors, updatedAt: Date.now() });
      socket.to(regionId).emit('user_avatar_updated', { socketId: socket.id, userId, avatar_style, avatar_colors });
    });
    socket.on('voice_state', (data) => handleVoiceState(socket, data));
    socket.on('chat_message', (data) => handleChatMessage(socket, data));
    socket.on('leave_region', () => handleLeave(socket));
    socket.on('disconnect', () => handleDisconnect(socket));

    // Soundproof Private Voice Circles
    socket.on('circle_create', (data = {}, cb) => {
      const userId = socketUserId.get(socket.id);
      const regionId = socketRegion.get(socket.id);
      if (!userId || !regionId) return cb?.({ ok: false, error: 'Not in region' });
      const region = regionManager.getRegion(regionId);
      const me = region ? region.getUser(socket.id) : null;
      if (!me) return cb?.({ ok: false, error: 'User state missing' });

      removeSocketFromCircle(socket.id);
      const { randomUUID } = require('crypto');
      const id = `circle-${randomUUID().slice(0, 8)}`;
      const name = String(data.name || `${me.display_name}'s Circle`).trim().slice(0, 40) || 'Private Circle';
      const radius = computeCircleRadius(1);
      const x = Number.isFinite(data.x) ? data.x : me.position.x;
      const z = Number.isFinite(data.z) ? data.z : me.position.z;

      if (!regionCircles.has(regionId)) regionCircles.set(regionId, new Map());
      regionCircles.get(regionId).set(id, {
        id, name, ownerId: userId, ownerName: me.display_name, x, z, radius, members: new Set([socket.id]),
      });
      socketCircle.set(socket.id, id);
      region.updateUser(socket.id, { circleId: id });
      broadcastCircles(regionId);
      cb?.({ ok: true, circleId: id });
    });

    socket.on('circle_join', (data = {}, cb) => {
      const regionId = socketRegion.get(socket.id);
      const cid = data.circleId;
      if (!regionId || !cid) return cb?.({ ok: false });
      const map = regionCircles.get(regionId);
      const c = map ? map.get(cid) : null;
      if (!c) return cb?.({ ok: false, error: 'Circle not found' });
      removeSocketFromCircle(socket.id);
      c.members.add(socket.id);
      socketCircle.set(socket.id, cid);
      const region = regionManager.getRegion(regionId);
      if (region) region.updateUser(socket.id, { circleId: cid });
      broadcastCircles(regionId);
      cb?.({ ok: true, circleId: cid });
    });

    socket.on('circle_leave', () => {
      removeSocketFromCircle(socket.id);
    });

    // Open-access circle invite: anyone can invite any member; NO member limit!
    socket.on('circle_invite', (data = {}) => {
      const userId = socketUserId.get(socket.id);
      const regionId = socketRegion.get(socket.id);
      if (!userId || !regionId || !data.toSocketId || !data.circleId) return;
      const map = regionCircles.get(regionId);
      const c = map ? map.get(data.circleId) : null;
      const region = regionManager.getRegion(regionId);
      const me = region ? region.getUser(socket.id) : null;
      if (!c || !me) return;
      sendToSocket(data.toSocketId, 'circle_invite', {
        circleId: c.id,
        circleName: c.name,
        fromName: me.display_name,
        x: c.x,
        z: c.z,
      });
    });

    socket.on('circle_close', (data = {}) => {
      const userId = socketUserId.get(socket.id);
      const regionId = socketRegion.get(socket.id);
      if (!regionId || !data.circleId) return;
      const map = regionCircles.get(regionId);
      const c = map ? map.get(data.circleId) : null;
      if (!c || c.ownerId !== userId) return;
      const region = regionManager.getRegion(regionId);
      for (const sid of c.members) {
        socketCircle.delete(sid);
        if (region) region.updateUser(sid, { circleId: null });
      }
      map.delete(data.circleId);
      broadcastCircles(regionId);
    });

    // Proximity voice WebRTC signaling: isolated to matching circle, OR roaming outside all circles!
    const forwardProx = (event) => (socket, data = {}) => {
      if (!data.to) return;
      const myCircle = socketCircle.get(socket.id) || null;
      const peerCircle = socketCircle.get(data.to) || null;
      if (myCircle !== peerCircle) return; // Never leak between inside-circle and outside-circle!
      forwardSignal(event)(socket, data);
    };
    socket.on('prox_offer', forwardProx('prox_offer'));
    socket.on('prox_answer', forwardProx('prox_answer'));
    socket.on('prox_ice', forwardProx('prox_ice'));

    // Video call + screen share WebRTC signaling
    socket.on('call_invite', forwardSignal('call_invite'));
    socket.on('call_accept', forwardSignal('call_accept'));
    socket.on('call_decline', forwardSignal('call_decline'));
    socket.on('call_offer', forwardSignal('call_offer'));
    socket.on('call_answer', forwardSignal('call_answer'));
    socket.on('call_ice', forwardSignal('call_ice'));
    socket.on('call_end', forwardSignal('call_end'));
    socket.on('stage_request', forwardSignal('stage_request'));
    socket.on('stage_offer', forwardSignal('stage_offer'));
    socket.on('stage_answer', forwardSignal('stage_answer'));
    socket.on('stage_ice', forwardSignal('stage_ice'));
    socket.on('screen_share_state', (data = {}) => {
      const regionId = socketRegion.get(socket.id);
      const region = regionId ? regionManager.getRegion(regionId) : null;
      const me = region ? region.getUser(socket.id) : null;
      io.to('presence').emit('stage_presenter', data.sharing ? {
        socketId: socket.id,
        userId: socketUserId.get(socket.id),
        name: me?.display_name || 'Presenter',
        active: true,
      } : null);
      if (regionId) {
        socket.to(regionId).emit('screen_share_state', {
          socketId: socket.id,
          userId: socketUserId.get(socket.id),
          sharing: Boolean(data.sharing),
        });
      }
    });

    // Live event stage synchronization
    socket.on('event_update', (data = {}) => {
      if (!data.eventId) return;
      io.to('presence').emit('event_updated', data);
    });
  };

  handler.sendToUser = sendToUser;
  handler.flushAllLocations = flushAllLocations;
  handler.broadcastRegionsUpdate = broadcastRegionsUpdate;
  return handler;
}

module.exports = { createSocketHandler, JWT_SECRET };
