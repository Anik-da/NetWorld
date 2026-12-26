# NetWorld

A next-generation, browser-based **3D social networking platform** featuring an original, architecturally cohesive campus built with **Blender 5.3 GLB assets**, sunlit PBR rendering, region-based self-expanding multiplayer, real-time spatial proximity voice, video calls, screen sharing, people discovery, chat, and live conference events.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Three.js (WebGL, `PMREMGenerator` IBL, ACES Filmic tone mapping, `GLTFLoader`), Zustand, React Router
- **3D Assets:** Original modular GLB models exported headlessly from **Blender 5.3.1** (`blender/generate_assets.py` → `client/public/models/*.glb`)
- **Backend:** Node.js, Express, Socket.IO (region-isolated rooms, interest management, debounced persistence)
- **Database:** SQLite (`better-sqlite3`, WAL mode, foreign keys enabled)
- **Real-time Media:** WebRTC (STUN) for HRTF spatial proximity audio, 1-to-1 video calls, and live screen sharing
- **Auth:** JWT (`httpOnly` cookie + Bearer token) + `bcryptjs` password hashing

## Districts (Original Architecture)

- **Welcome Plaza** — Double-arched limestone & oak pavilion, reflecting pool, planters, benches, street lanterns, trees, and campus signage
- **Networking Lounge** — Oak terrace with modern sofa conversation clusters, glass coffee tables, rugs, and warm lighting
- **Conference Center** — Raised walnut stage with acoustic timber baffles, podium, auditorium seating, and live 3D presentation display (slides + screen share)
- **Innovation Hub** — Collaboration table pods with seating and whiteboards
- **Outdoor Gardens** — Landscaped lawn, stone cross-pathways, timber pergolas, benches, lanterns, and broadleaf trees

## Quick Start

### 1. Start Backend (`http://localhost:4000`)

```bash
cd server
npm install
npm run dev
```

### 2. Start Frontend (`http://localhost:5173`)

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`, register or sign in, and enter **Welcome Plaza**.

### Optional Environment Variables

`server/.env`:
```env
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
JWT_SECRET=change-me-in-production
REGION_CAPACITY=50
EXPANSION_THRESHOLD=0.8
```

`client/.env`:
```env
VITE_SOCKET_URL=http://localhost:4000
```

## Regenerating Blender 3D Assets

All 12 modular GLB assets live in `client/public/models/` (~740 KB total). To regenerate them with Blender:

```bash
blender --background --python blender/generate_assets.py
```

Assets generated: `plaza_pavilion`, `planter`, `lantern`, `lounge_sofa`, `coffee_table`, `conference_stage`, `chair`, `whiteboard`, `pergola`, `tree`, `bench`, `collab_table`.

## Controls

- **Move:** `WASD` or Arrow keys (`Shift` to run)
- **Camera:** Click & drag to orbit · Scroll wheel to zoom · `L` to toggle cursor lock
- **Emotes:** Bottom dock smile button (`Wave`, `Clap`, `Nod`)
- **Proximity Voice:** Click **Mic** on the bottom dock to grant mic access and talk spatially (14 m attenuation)
- **Privacy Stop:** Red shield button immediately mutes mic, stops screen sharing, and ends active calls

## Self-Expanding Region Architecture

- World state is partitioned into independent regions managed by `RegionManager` (`server/src/world/Region.js`).
- When a region reaches `EXPANSION_THRESHOLD` (default **80%** of `REGION_CAPACITY`), `ensureExpansionFor()` automatically provisions a new non-overlapping region on a spiral grid, persists it to SQLite, and broadcasts `region_expanded`.
- Movement broadcasts use `InterestManager` proximity filtering (75 m sync radius, excluding sender via `socket.to(regionId)`).
- Location writes are debounced (`2s` per user) and flushed on region transitions and graceful shutdown (`SIGINT`/`SIGTERM`).
- **Path to 10k+ scale:** Swap SQLite for PostgreSQL, attach `@socket.io/redis-adapter` across stateless Node instances, extract high-load regions to dedicated processes, and add a TURN server / SFU (e.g., LiveKit or mediasoup) for large conference media fan-out.

## Automated Tests & Checks

```bash
# Server unit & persistence tests (Node built-in test runner)
cd server && npm test

# Client lint & production build
cd client && npx oxlint src && npm run build
```

## Known Limitations

- Video calls and proximity audio use public STUN only (no TURN server configured yet); symmetric NAT environments may require adding TURN credentials.
- Proximity audio uses peer-to-peer WebRTC mesh (ideal for small-to-medium conversation clusters; large audiences should transition to an SFU).
- Database defaults to local SQLite (`server/src/database.sqlite`).
