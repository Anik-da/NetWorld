const path = require('path');
const os = require('os');
const fs = require('fs');
const { createWorldState } = require('../src/persistence/WorldState');

describe('WorldState persistence', () => {
  let dbFile, state;
  beforeEach(() => {
    dbFile = path.join(os.tmpdir(), `nw_test_${Date.now()}_${Math.random().toString(36).slice(2)}.sqlite`);
    state = createWorldState(dbFile);
    state.insertRegion({ id: 'region-plaza-1', name: 'Plaza', type: 'plaza', capacity: 50, world_x: 0, world_z: 0, is_active: 1, created_at: Date.now() });
    state.insertRegion({ id: 'region-lounge-1', name: 'Lounge', type: 'lounge', capacity: 50, world_x: 0, world_z: 0, is_active: 1, created_at: Date.now() });
  });
  afterEach(() => {
    try { state.db.close(); } catch (e) {}
    try { fs.unlinkSync(dbFile); } catch (e) {}
  });

  it('inserts and retrieves a user', () => {
    const id = 'u1';
    state.insertUser({
      id, email: 'a@test.com', password_hash: 'hash', display_name: 'Alice',
      headline: '', bio: '', location: '', profession: '', skills: '', interests: '',
      avatar_style: 'default', avatar_colors: '[]', profile_picture: '',
      status: 'online', status_message: '', created_at: Date.now(), updated_at: Date.now(),
    });
    const u = state.getUserById({ id });
    expect(u.display_name).toBe('Alice');
    expect(u.email).toBe('a@test.com');
  });

  it('getUserByEmail returns null for missing', () => {
    expect(state.getUserByEmail({ email: 'nope@test.com' })).toBeUndefined();
  });

  it('upserts and retrieves user location', () => {
    state.insertUser({
      id: 'u2', email: 'b@test.com', password_hash: 'h', display_name: 'Bob',
      headline: '', bio: '', location: '', profession: '', skills: '', interests: '',
      avatar_style: 'default', avatar_colors: '[]', profile_picture: '',
      status: 'online', status_message: '', created_at: Date.now(), updated_at: Date.now(),
    });
    state.upsertUserLocation({
      user_id: 'u2', region_id: 'region-plaza-1', x: 10, y: 0, z: 20,
      rotation_y: 1.5, animation: 'walk', updated_at: Date.now(),
    });
    const loc = state.getUserLocation({ id: 'u2' });
    expect(loc.region_id).toBe('region-plaza-1');
    expect(loc.x).toBe(10);
    expect(loc.z).toBe(20);
    expect(loc.animation).toBe('walk');
  });

  it('upserting location updates existing record', () => {
    state.insertUser({
      id: 'u3', email: 'c@test.com', password_hash: 'h', display_name: 'Carol',
      headline: '', bio: '', location: '', profession: '', skills: '', interests: '',
      avatar_style: 'default', avatar_colors: '[]', profile_picture: '',
      status: 'online', status_message: '', created_at: Date.now(), updated_at: Date.now(),
    });
    state.upsertUserLocation({ user_id: 'u3', region_id: 'region-plaza-1', x: 1, y: 0, z: 1, rotation_y: 0, animation: 'idle', updated_at: Date.now() });
    state.upsertUserLocation({ user_id: 'u3', region_id: 'region-lounge-1', x: 9, y: 0, z: 9, rotation_y: 0, animation: 'run', updated_at: Date.now() });
    const loc = state.getUserLocation({ id: 'u3' });
    expect(loc.region_id).toBe('region-lounge-1');
    expect(loc.x).toBe(9);
    expect(loc.animation).toBe('run');
  });

  it('inserts and retrieves a region', () => {
    state.insertRegion({ id: 'reg1', name: 'Test Plaza', type: 'plaza', capacity: 50, world_x: 0, world_z: 0, is_active: 1, created_at: Date.now() });
    const r = state.getRegion({ id: 'reg1' });
    expect(r.name).toBe('Test Plaza');
    expect(r.capacity).toBe(50);
  });

  it('getAllRegions returns only active regions', () => {
    state.insertRegion({ id: 'reg1', name: 'A', type: 'plaza', capacity: 10, world_x: 0, world_z: 0, is_active: 1, created_at: Date.now() });
    state.insertRegion({ id: 'reg2', name: 'B', type: 'lounge', capacity: 10, world_x: 0, world_z: 0, is_active: 0, created_at: Date.now() });
    const regions = state.getAllRegions();
    const ids = regions.map((r) => r.id);
    expect(ids).toContain('reg1');
    expect(ids).not.toContain('reg2');
  });

  it('getLocationsInRegion returns locations in that region', () => {
    state.insertUser({ id: 'u4', email: 'd@test.com', password_hash: 'h', display_name: 'D', headline: '', bio: '', location: '', profession: '', skills: '', interests: '', avatar_style: 'default', avatar_colors: '[]', profile_picture: '', status: 'online', status_message: '', created_at: Date.now(), updated_at: Date.now() });
    state.insertUser({ id: 'u5', email: 'e@test.com', password_hash: 'h', display_name: 'E', headline: '', bio: '', location: '', profession: '', skills: '', interests: '', avatar_style: 'default', avatar_colors: '[]', profile_picture: '', status: 'online', status_message: '', created_at: Date.now(), updated_at: Date.now() });
    state.upsertUserLocation({ user_id: 'u4', region_id: 'region-plaza-1', x: 0, y: 0, z: 0, rotation_y: 0, animation: 'idle', updated_at: Date.now() });
    state.upsertUserLocation({ user_id: 'u5', region_id: 'region-lounge-1', x: 0, y: 0, z: 0, rotation_y: 0, animation: 'idle', updated_at: Date.now() });
    const locs = state.getLocationsInRegion({ region_id: 'region-plaza-1' });
    expect(locs.length).toBe(1);
    expect(locs[0].user_id).toBe('u4');
  });
});
