const { RegionManager, Region, DEFAULT_CAPACITY } = require('../src/world/Region');

describe('Region', () => {
  it('tracks population and occupancy', () => {
    const r = new Region({ id: 'r1', name: 'Test', type: 'plaza', capacity: 10 });
    expect(r.population).toBe(0);
    expect(r.occupancy).toBe(0);
    expect(r.hasCapacity).toBe(true);
    r.addUser('s1', { userId: 'u1', position: { x: 0, y: 0, z: 0 } });
    expect(r.population).toBe(1);
    expect(r.occupancy).toBe(0.1);
    expect(r.getUser('s1').userId).toBe('u1');
    r.removeUser('s1');
    expect(r.population).toBe(0);
  });

  it('getUsersNear filters by radius', () => {
    const r = new Region({ id: 'r2', name: 'Test', type: 'plaza' });
    r.addUser('s1', { userId: 'u1', position: { x: 0, y: 0, z: 0 } });
    r.addUser('s2', { userId: 'u2', position: { x: 5, y: 0, z: 0 } });
    r.addUser('s3', { userId: 'u3', position: { x: 100, y: 0, z: 0 } });
    const near = r.getUsersNear({ x: 0, y: 0, z: 0 }, 10);
    expect(near.map((u) => u.userId).sort()).toEqual(['u1', 'u2']);
  });
});

describe('RegionManager', () => {
  let mgr;
  beforeEach(() => {
    mgr = new RegionManager({ defaultCapacity: 2, expansionThreshold: 0.8 });
  });

  it('seeds default regions', () => {
    expect(mgr.getAllRegions().length).toBeGreaterThan(0);
    expect(mgr.getRegion('region-plaza-1')).toBeDefined();
  });

  it('allocates least-populated region with capacity', () => {
    const r1 = mgr.getRegion('region-plaza-1');
    r1.addUser('s1', { userId: 'u1', position: { x: 0, y: 0, z: 0 } });
    r1.addUser('s2', { userId: 'u2', position: { x: 0, y: 0, z: 0 } }); // at capacity (2)
    // Add a second plaza region with capacity
    const r2 = new Region({ id: 'region-plaza-2', name: 'Plaza 2', type: 'plaza', capacity: 2 });
    mgr.regions.set('region-plaza-2', r2);
    const allocated = mgr.allocateRegion({ preferredType: 'plaza' });
    expect(allocated.id).toBe('region-plaza-2');
    expect(allocated.hasCapacity).toBe(true);
  });

  it('expands when no region has capacity', () => {
    const before = mgr.getAllRegions().length;
    // Fill all plaza regions
    for (const r of mgr.getAllRegions().filter((x) => x.type === 'plaza')) {
      for (let i = 0; i < r.capacity; i++) r.addUser(`s-${r.id}-${i}`, { userId: `u-${r.id}-${i}`, position: { x: 0, y: 0, z: 0 } });
    }
    const expanded = mgr.expandRegion('plaza');
    expect(expanded).toBeDefined();
    expect(mgr.getAllRegions().length).toBe(before + 1);
    expect(expanded.hasCapacity).toBe(true);
  });

  it('returns user to last region if it has capacity', () => {
    const r = mgr.getRegion('region-plaza-1');
    const allocated = mgr.allocateRegion({ preferredRegionId: 'region-plaza-1' });
    expect(allocated.id).toBe('region-plaza-1');
  });

  it('stats aggregates population and capacity', () => {
    const stats = mgr.getStats();
    expect(stats.totalRegions).toBe(mgr.getAllRegions().length);
    expect(typeof stats.totalPopulation).toBe('number');
    expect(typeof stats.totalCapacity).toBe('number');
    expect(Array.isArray(stats.regions)).toBe(true);
  });

  it('DEFAULT_CAPACITY is 50', () => {
    expect(DEFAULT_CAPACITY).toBe(50);
  });
});
