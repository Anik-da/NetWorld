const { randomUUID } = require('crypto');

const DEFAULT_CAPACITY = 50;
const REGION_TYPES = ['plaza', 'lounge', 'conference', 'hub', 'outdoor'];
const REGION_SPACING = 140;

/**
 * Represents a single bounded 3D district (region) of the virtual world.
 * Owns its connected user set and population count.
 */
class Region {
  constructor({ id, name, type = 'plaza', capacity = DEFAULT_CAPACITY, worldX = 0, worldZ = 0, isActive = true }) {
    this.id = id || randomUUID();
    this.name = name;
    this.type = type;
    this.capacity = capacity;
    this.worldX = worldX;
    this.worldZ = worldZ;
    this.isActive = isActive;
    this.users = new Map(); // socketId -> { socketId, userId, position, rotation, animation, ... }
    this.createdAt = Date.now();
  }

  get population() {
    return this.users.size;
  }

  get occupancy() {
    return this.capacity > 0 ? this.population / this.capacity : 0;
  }

  get hasCapacity() {
    return this.population < this.capacity;
  }

  addUser(socketId, userState) {
    this.users.set(socketId, { socketId, ...userState, updatedAt: Date.now() });
  }

  removeUser(socketId) {
    return this.users.delete(socketId);
  }

  getUser(socketId) {
    return this.users.get(socketId);
  }

  updateUser(socketId, partial) {
    const user = this.users.get(socketId);
    if (!user) return false;
    Object.assign(user, partial, { updatedAt: Date.now() });
    this.users.set(socketId, user);
    return true;
  }

  getUsers() {
    return Array.from(this.users.values());
  }

  getUsersNear(position, radius) {
    const { x, y, z } = position;
    const r2 = radius * radius;
    return this.getUsers().filter((u) => {
      if (!u.position) return false;
      const dx = u.position.x - x;
      const dz = u.position.z - z;
      const dy = (u.position.y || 0) - (y || 0);
      return dx * dx + dy * dy + dz * dz <= r2;
    });
  }

  toJSON(expansionThreshold = 0.8) {
    return {
      id: this.id,
      name: this.name,
      type: this.type,
      capacity: this.capacity,
      population: this.population,
      occupancy: this.occupancy,
      worldX: this.worldX,
      worldZ: this.worldZ,
      isActive: this.isActive,
      hasCapacity: this.hasCapacity,
      isBusy: this.occupancy >= expansionThreshold,
      createdAt: this.createdAt,
    };
  }
}

/**
 * Computes non-overlapping spiral grid coordinates (gx, gz) for region index n.
 */
function spiralCoord(n) {
  if (n === 0) return [0, 0];
  let x = 0;
  let z = 0;
  let dx = 1;
  let dz = 0;
  let segLen = 1;
  let segPassed = 0;
  let turns = 0;
  for (let i = 0; i < n; i++) {
    x += dx;
    z += dz;
    segPassed++;
    if (segPassed === segLen) {
      segPassed = 0;
      const tmp = dx;
      dx = -dz;
      dz = tmp;
      turns++;
      if (turns % 2 === 0) segLen++;
    }
  }
  return [x, z];
}

/**
 * Manages the lifecycle of all regions: creation, activation, allocation,
 * and capacity monitoring. Decides where new users land and when to expand.
 */
class RegionManager {
  constructor({ defaultCapacity = DEFAULT_CAPACITY, expansionThreshold = 0.8 } = {}) {
    this.regions = new Map(); // regionId -> Region
    this.defaultCapacity = defaultCapacity;
    this.expansionThreshold = expansionThreshold;
    this._seedRegions();
  }

  _seedRegions() {
    const seed = [
      { id: 'region-plaza-1', name: 'Welcome Plaza', type: 'plaza', worldX: 0, worldZ: 0 },
      { id: 'region-lounge-1', name: 'Networking Lounge', type: 'lounge', worldX: REGION_SPACING, worldZ: 0 },
      { id: 'region-conference-1', name: 'Conference Center', type: 'conference', worldX: 0, worldZ: -REGION_SPACING },
      { id: 'region-hub-1', name: 'Innovation Hub', type: 'hub', worldX: -REGION_SPACING, worldZ: 0 },
      { id: 'region-outdoor-1', name: 'Outdoor Gardens', type: 'outdoor', worldX: 0, worldZ: REGION_SPACING },
    ];
    for (const s of seed) {
      const region = new Region({ ...s, capacity: this.defaultCapacity });
      this.regions.set(region.id, region);
    }
  }

  getRegion(regionId) {
    return this.regions.get(regionId);
  }

  addRegion(region) {
    this.regions.set(region.id, region);
    return region;
  }

  getAllRegions() {
    return Array.from(this.regions.values());
  }

  getActiveRegions() {
    return this.getAllRegions().filter((r) => r.isActive);
  }

  /**
   * Checks whether a given region is approaching capacity and ensures a spare
   * region of the same type exists so overflow users always have room.
   * Returns the newly created region if expanded, or null.
   */
  ensureExpansionFor(regionId) {
    const region = this.regions.get(regionId);
    if (!region || !region.isActive) return null;
    if (region.occupancy < this.expansionThreshold) return null;
    const hasSpare = this.getActiveRegions().some(
      (r) => r.id !== regionId && r.type === region.type && r.occupancy < this.expansionThreshold
    );
    if (hasSpare) return null;
    return this.expandRegion(region.type);
  }

  /**
   * Find the best region for a user to join. Prefers their last known region
   * if it has capacity; otherwise keeps users grouped in an active region of
   * the preferred type with capacity (favoring the fullest non-crowded one so
   * small groups aren't scattered across empty rooms).
   */
  allocateRegion({ preferredRegionId, preferredType } = {}) {
    if (preferredRegionId) {
      const region = this.regions.get(preferredRegionId);
      if (region && region.isActive && region.hasCapacity) {
        return region;
      }
    }

    let candidates = this.getActiveRegions().filter((r) => r.hasCapacity);
    if (preferredType) {
      const typed = candidates.filter((r) => r.type === preferredType);
      if (typed.length) candidates = typed;
    }
    if (candidates.length) {
      // Sort by lowest population so overflow spreads evenly when capacity is tight
      candidates.sort((a, b) => a.population - b.population);
      return candidates[0];
    }

    return this.expandRegion(preferredType);
  }

  /**
   * Find the world coordinates of an online user across all regions.
   */
  locateUser(userId) {
    for (const region of this.regions.values()) {
      for (const u of region.getUsers()) {
        if (u.userId === userId) {
          return {
            userId,
            socketId: u.socketId,
            regionId: region.id,
            regionName: region.name,
            regionType: region.type,
            position: u.position,
            display_name: u.display_name,
          };
        }
      }
    }
    return null;
  }

  /**
   * Provision a new region at the next unoccupied spiral grid slot.
   */
  expandRegion(preferredType) {
    const type = preferredType && REGION_TYPES.includes(preferredType) ? preferredType : 'plaza';
    const existing = this.getAllRegions();
    const occupied = new Set(existing.map((r) => `${r.worldX},${r.worldZ}`));
    let worldX = 0;
    let worldZ = 0;
    for (let n = 0; n < existing.length + 500; n++) {
      const [gx, gz] = spiralCoord(n);
      const cx = gx * REGION_SPACING;
      const cz = gz * REGION_SPACING;
      if (!occupied.has(`${cx},${cz}`)) {
        worldX = cx;
        worldZ = cz;
        break;
      }
    }

    const sameTypeCount = existing.filter((r) => r.type === type).length;
    let idx = sameTypeCount + 1;
    let id = `region-${type}-${idx}`;
    while (this.regions.has(id)) {
      idx++;
      id = `region-${type}-${idx}`;
    }

    const region = new Region({
      id,
      name: `${this._prettyType(type)} District ${idx}`,
      type,
      capacity: this.defaultCapacity,
      worldX,
      worldZ,
    });
    this.regions.set(id, region);
    return region;
  }

  _prettyType(t) {
    const map = { plaza: 'Welcome', lounge: 'Networking', conference: 'Conference', hub: 'Innovation', outdoor: 'Outdoor' };
    return map[t] || t;
  }

  /**
   * Regions at or above capacity threshold.
   */
  getCrowdedRegions() {
    return this.getActiveRegions().filter((r) => r.occupancy >= this.expansionThreshold);
  }

  getStats() {
    const all = this.getAllRegions();
    return {
      totalRegions: all.length,
      activeRegions: all.filter((r) => r.isActive).length,
      totalPopulation: all.reduce((sum, r) => sum + r.population, 0),
      totalCapacity: all.reduce((sum, r) => sum + r.capacity, 0),
      expansionThreshold: this.expansionThreshold,
      regions: all.map((r) => r.toJSON(this.expansionThreshold)),
    };
  }
}

module.exports = { Region, RegionManager, DEFAULT_CAPACITY, REGION_TYPES, REGION_SPACING };
