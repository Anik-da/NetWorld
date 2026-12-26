const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { Region, RegionManager, DEFAULT_CAPACITY } = require('../src/world/Region');
const InterestManager = require('../src/multiplayer/InterestManager');
const { createWorldState } = require('../src/persistence/WorldState');

describe('Region & RegionManager scaling', () => {
  it('seeds all 5 distinct campus districts', () => {
    const mgr = new RegionManager();
    const types = new Set(mgr.getAllRegions().map((r) => r.type));
    assert.deepEqual(
      ['plaza', 'lounge', 'conference', 'hub', 'outdoor'].every((t) => types.has(t)),
      true
    );
    assert.equal(DEFAULT_CAPACITY, 50);
  });

  it('auto-expands when region hits expansion threshold (80%)', () => {
    const mgr = new RegionManager({ defaultCapacity: 5, expansionThreshold: 0.8 });
    const plaza = mgr.getRegion('region-plaza-1');
    for (let i = 0; i < 3; i++) plaza.addUser(`s${i}`, { userId: `u${i}`, position: { x: 0, y: 0, z: 0 } });
    assert.equal(mgr.ensureExpansionFor('region-plaza-1'), null);

    plaza.addUser('s3', { userId: 'u3', position: { x: 0, y: 0, z: 0 } }); // 4/5 = 80%
    const expanded = mgr.ensureExpansionFor('region-plaza-1');
    assert.ok(expanded);
    assert.equal(expanded.type, 'plaza');
    assert.ok(expanded.hasCapacity);
    // Calling again should not duplicate because a spare already exists
    assert.equal(mgr.ensureExpansionFor('region-plaza-1'), null);
  });

  it('expands into non-overlapping world coordinates', () => {
    const mgr = new RegionManager({ defaultCapacity: 2 });
    const coords = new Set(mgr.getAllRegions().map((r) => `${r.worldX},${r.worldZ}`));
    for (let i = 0; i < 12; i++) {
      const r = mgr.expandRegion(i % 2 === 0 ? 'lounge' : 'hub');
      const key = `${r.worldX},${r.worldZ}`;
      assert.equal(coords.has(key), false, `Duplicate coordinate detected: ${key}`);
      coords.add(key);
    }
  });

  it('redirects overflow arrivals to spare capacity', () => {
    const mgr = new RegionManager({ defaultCapacity: 2, expansionThreshold: 0.8 });
    const r1 = mgr.getRegion('region-plaza-1');
    r1.addUser('s1', { userId: 'u1', position: { x: 0, y: 0, z: 0 } });
    r1.addUser('s2', { userId: 'u2', position: { x: 0, y: 0, z: 0 } });
    const spare = mgr.expandRegion('plaza');
    const chosen = mgr.allocateRegion({ preferredRegionId: 'region-plaza-1', preferredType: 'plaza' });
    assert.equal(chosen.id, spare.id);
  });

  it('locates online users across regions', () => {
    const mgr = new RegionManager();
    const hub = mgr.getRegion('region-hub-1');
    hub.addUser('sock-9', { userId: 'user-9', display_name: 'Maya', position: { x: 3, y: 0, z: -2 } });
    const found = mgr.locateUser('user-9');
    assert.equal(found.regionId, 'region-hub-1');
    assert.equal(found.display_name, 'Maya');
    assert.equal(mgr.locateUser('missing'), null);
  });
});

describe('InterestManager proximity sync', () => {
  it('filters movement subscribers by radius and excludes mover', () => {
    const im = new InterestManager({ syncRadius: 15 });
    const r = new Region({ id: 'r-im', name: 'Test', type: 'plaza' });
    r.addUser('mover', { userId: 'm', position: { x: 0, y: 0, z: 0 } });
    r.addUser('near', { userId: 'n', position: { x: 6, y: 0, z: 8 } }); // dist = 10
    r.addUser('far', { userId: 'f', position: { x: 40, y: 0, z: 0 } });
    assert.deepEqual(im.getSubscribers(r, 'mover'), ['near']);
    assert.equal(im.getInterestList(r, 'mover').length, 1);
  });
});

describe('WorldState persistence', () => {
  it('persists users, regions, locations, connections, messages, events, Q&A & notifications', () => {
    const ws = createWorldState(':memory:');
    const now = Date.now();

    ws.insertUser({
      id: 'u1', email: 'a@test.world', password_hash: 'h1', display_name: 'Alice',
      headline: 'Architect', bio: '', location: '', profession: 'Architect',
      skills: '3D, WebGL', interests: 'Design', avatar_style: 'default',
      avatar_colors: '["#111","#222"]', profile_picture: '', status: 'online',
      status_message: '', created_at: now, updated_at: now,
    });
    ws.insertUser({
      id: 'u2', email: 'b@test.world', password_hash: 'h2', display_name: 'Bob',
      headline: 'Engineer', bio: '', location: '', profession: 'Engineer',
      skills: 'Node, Socket.IO', interests: 'Multiplayer', avatar_style: 'sierra',
      avatar_colors: '["#333","#444"]', profile_picture: '', status: 'online',
      status_message: '', created_at: now, updated_at: now,
    });
    assert.equal(ws.getUserByEmail({ email: 'A@TEST.WORLD' }).id, 'u1');

    ws.insertRegion({ id: 'reg-1', name: 'Plaza', type: 'plaza', capacity: 50, world_x: 0, world_z: 0, is_active: 1, created_at: now });
    ws.upsertUserLocation({ user_id: 'u1', region_id: 'reg-1', x: 12.5, y: 0, z: -4.2, rotation_y: 1.5, animation: 'walk', updated_at: now });
    assert.equal(ws.getUserLocation({ id: 'u1' }).x, 12.5);

    ws.insertConnection({ id: 'c1', user_id: 'u1', friend_id: 'u2', status: 'pending', created_at: now });
    ws.updateConnectionStatus({ id: 'c1', status: 'accepted' });
    assert.equal(ws.getConnectionById({ id: 'c1' }).status, 'accepted');

    ws.insertMessage({ id: 'm1', conversation_id: 'dm:u1:u2', sender_id: 'u1', recipient_id: 'u2', body: 'Hello!', type: 'dm', read_at: null, created_at: now });
    assert.equal(ws.getMessages({ conversation_id: 'dm:u1:u2' }).length, 1);
    assert.equal(ws.getConversationsForUser({ user_id: 'u2' }).length, 1);

    ws.insertEvent({ id: 'e1', title: 'Keynote', description: 'Opening', host_id: 'u1', room_id: 'reg-1', start_time: now, end_time: null, is_live: 1, created_at: now });
    ws.updateEventLive({ id: 'e1', is_live: 1, slide_title: 'Slide 2', slide_body: 'Scaling', audience_mic_enabled: 0 });
    assert.equal(ws.getEventById({ id: 'e1' }).slide_title, 'Slide 2');
    assert.equal(ws.getEventById({ id: 'e1' }).audience_mic_enabled, 0);

    ws.insertEventQuestion({ id: 'q1', event_id: 'e1', user_id: 'u2', author_name: 'Bob', body: 'How many regions?', created_at: now });
    ws.upvoteEventQuestion({ id: 'q1' });
    assert.equal(ws.getEventQuestions({ event_id: 'e1' })[0].upvotes, 1);

    ws.insertNotification({ id: 'n1', user_id: 'u2', type: 'connection_request', title: 'New request', created_at: now });
    assert.equal(ws.getNotifications({ user_id: 'u2' }).length, 1);
    ws.markNotificationsRead({ user_id: 'u2', read_at: now + 10 });
    assert.ok(ws.getNotifications({ user_id: 'u2' })[0].read_at);

    ws.db.close();
  });
});
