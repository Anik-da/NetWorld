export interface ChunkCoord {
  cx: number;
  cz: number;
}

export interface ChunkSpec {
  cx: number;
  cz: number;
  regionId: string;
  worldX: number; // chunk CENTER world-space X
  worldZ: number; // chunk CENTER world-space Z
  size: number;
}

const CHUNK_SIZE = 40;
const RENDER_RADIUS_CHUNKS = 2;

/**
 * ChunkLoader: decides which environment chunks are loaded/unloaded based on
 * player position. Chunk (0, 0) is centered at world (0, 0) so district hero
 * architecture aligns seamlessly with spawn coordinates.
 */
export class ChunkLoader {
  private chunkSize: number;
  private renderRadius: number;
  private loaded = new Map<string, ChunkSpec>();

  constructor({ chunkSize = CHUNK_SIZE, renderRadius = RENDER_RADIUS_CHUNKS } = {}) {
    this.chunkSize = chunkSize;
    this.renderRadius = renderRadius;
  }

  private key(cx: number, cz: number) {
    return `${cx},${cz}`;
  }

  private worldToChunk(wx: number, wz: number) {
    return {
      cx: Math.round(wx / this.chunkSize),
      cz: Math.round(wz / this.chunkSize),
    };
  }

  update(playerX: number, playerZ: number, regionId: string) {
    const playerChunk = this.worldToChunk(playerX, playerZ);
    const wanted = new Set<string>();
    const toLoad: ChunkSpec[] = [];

    for (let dx = -this.renderRadius; dx <= this.renderRadius; dx++) {
      for (let dz = -this.renderRadius; dz <= this.renderRadius; dz++) {
        const cx = playerChunk.cx + dx;
        const cz = playerChunk.cz + dz;
        const k = this.key(cx, cz);
        wanted.add(k);
        if (!this.loaded.has(k)) {
          const spec: ChunkSpec = {
            cx,
            cz,
            regionId,
            worldX: cx * this.chunkSize,
            worldZ: cz * this.chunkSize,
            size: this.chunkSize,
          };
          this.loaded.set(k, spec);
          toLoad.push(spec);
        }
      }
    }

    const toUnload: string[] = [];
    this.loaded.forEach((_spec, k) => {
      if (!wanted.has(k)) {
        toUnload.push(k);
        this.loaded.delete(k);
      }
    });

    return { toLoad, toUnload };
  }

  getLoaded() {
    return Array.from(this.loaded.values());
  }

  isLoaded(cx: number, cz: number) {
    return this.loaded.has(this.key(cx, cz));
  }

  clear() {
    this.loaded.clear();
  }
}
