# NetWorld Architecture

## 1. Overview

NetWorld is a region-based, horizontally-scalable 3D social networking platform. The virtual world is partitioned into **regions** (bounded 3D districts). As population grows, new regions are dynamically allocated and users are distributed across them. Multiplayer synchronization uses **interest management** — a client only receives updates for avatars within its proximity threshold — so bandwidth is O(n × nearby) rather than O(n²).

## 2. Core Abstractions

### Region
A bounded 3D district with:
- `regionId` — unique identifier
- `name`, `type` — e.g. "Welcome Plaza", "Conference District"
- `capacity` — max concurrent users (default 50)
- `worldX`, `worldZ` — position on the world map grid
- `population` — current connected user count
- `isActive` — whether the region is accepting users

Regions are the unit of multiplayer isolation. Each region is a Socket.IO room. Regions can be extracted to independent Node processes for horizontal scaling.

### Chunk
A sub-division of a region (e.g., 40×40 units) used for client-side environment streaming. Chunks are loaded when a player approaches and unloaded when distant.

### InterestManager
Per-region proximity filter. When a user moves, the server computes which other users are within the sync radius and only emits `user_moved` to those subscribers. This is the key to scaling beyond a single crowded room.

### RegionClient (frontend)
Maintains a single Socket.IO connection to the user's current region. On region transition, it cleanly disconnects from the old region and joins the new one without losing authentication or user identity.

## 3. Data Flow

```
Client movement
    │
    ▼
RegionClient (emit 'move' → Socket.IO room: regionId)
    │
    ▼
Region (Socket.IO handler)
    │
    ▼
InterestManager.filter(nearby users within radius)
    │
    ├──────────────────────────────────────┐
    │                                      │
    ▼                                      ▼
emit 'user_moved' to each nearby client   persist user location (debounced)
```

## 4. Dynamic Region Allocation

The `RegionManager` monitors population per region. When a region reaches its configured threshold (e.g., 80% of capacity), a new region of the same type is provisioned. New users are directed to the least-populated active region that matches their intent. Users in crowded regions see a "busy area" indicator and can travel to less-crowded regions.

## 5. Persistence

- `user_locations` — last known position, region, rotation (survives reconnect/refresh)
- `regions` — region registry with capacity & population
- `user_sessions` — active session tracking for reconnection
- `chunks` — procedural chunk definitions (region-relative coordinates)

## 6. Scalability Model

| Concern | Current | Path to scale |
|---|---|---|
| Physical 3D space | Procedural regions | More regions, procedural variety |
| Multiplayer capacity | One Socket.IO server, rooms per region | Extract regions to independent processes |
| Backend capacity | Single Express + Socket.IO process | Horizontal: stateless API + Socket.IO adapters (Redis) |
| DB capacity | Single SQLite | PostgreSQL + read replicas |
| Communication | WebRTC mesh (STUN) | TURN servers, SFU for large groups |

Regions are designed to be extractable to dedicated processes: each region owns its Socket.IO room and state, so moving a region to its own process requires only re-pointing the Socket.IO adapter.

## 7. Files

- `server/src/index.js` — entry (Express + Socket.IO)
- `server/src/world/RegionManager.js` — region lifecycle & allocation
- `server/src/world/Region.js` — per-region user state
- `server/src/multiplayer/InterestManager.js` — proximity filtering
- `server/src/multiplayer/socketHandler.js` — region socket handlers
- `server/src/persistence/WorldState.js` — DB persistence layer
- `server/src/auth.js`, `server/src/social.js` — REST routes
- `client/src/world/WorldManager.js` — region transitions & chunk streaming
- `client/src/world/RegionClient.js` — per-region socket
- `client/src/world/ChunkLoader.js` — load/unload 3D chunks
- `client/src/3d/World3D.tsx` — chunk-aware rendering
