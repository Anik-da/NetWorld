/**
 * InterestManager: proximity-based synchronization filter.
 *
 * Instead of broadcasting every user's movement to every connected client
 * (O(n^2) bandwidth), the server only sends `user_moved` updates to clients
 * whose avatars are within the sync radius of the mover.
 *
 * This is the key to scaling a shared 3D world beyond a single crowded room.
 */

class InterestManager {
  constructor({ syncRadius = 60 } = {}) {
    this.syncRadius = syncRadius;
  }

  setSyncRadius(radius) {
    this.syncRadius = radius;
  }

  /**
   * Given a region and the socketId of a mover, return the list of other
   * socketIds that should receive the mover's update.
   */
  getSubscribers(region, moverSocketId) {
    const mover = region.getUser(moverSocketId);
    if (!mover || !mover.position) return [];

    const nearby = region.getUsersNear(mover.position, this.syncRadius);
    return nearby
      .filter((u) => u.socketId !== moverSocketId)
      .map((u) => u.socketId);
  }

  /**
   * Given a region and a socketId, return all users that this socket should
   * be interested in (used when joining a region to send initial state).
   */
  getInterestList(region, socketId) {
    const user = region.getUser(socketId);
    if (!user || !user.position) return region.getUsers().filter((u) => u.socketId !== socketId);
    return region.getUsersNear(user.position, this.syncRadius).filter((u) => u.socketId !== socketId);
  }
}

module.exports = InterestManager;
