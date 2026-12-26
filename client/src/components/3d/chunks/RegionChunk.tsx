import * as THREE from 'three';
import { loadModel, loadScanModel, type ModelName, type ScanModelName } from '@/world/assetLoader';
import {
  getTravertinePBR,
  getCedarPBR,
  getMeadowPBR,
  getConcretePBR,
  ensureAOChannel,
} from '@/world/pbrTextures';
import { createPlanarReflectivePool, createVolumetricSunShafts, injectSSSAndFresnelRim } from '@/world/shaders';
import { populateGardenAndPonds, type AnimatedCritter } from '@/components/3d/GardenLife';
import { buildOuterThemedIsland, type OuterThemeType } from './OuterIslands';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface IslandDef {
  id: string;
  name: string;
  type:
    | 'plaza'
    | 'lounge'
    | 'conference'
    | 'hub'
    | 'outdoor'
    | 'observatory'
    | 'arcade'
    | 'lagoon'
    | 'crystal'
    | 'party'
    | 'aurora'
    | OuterThemeType;
  cx: number;
  cz: number;
  openings: { n?: boolean; s?: boolean; e?: boolean; w?: boolean };
}

export interface BridgeDef {
  fromId: string;
  toId: string;
}

export const ISLAND_HALF = 26;
export const ISLAND_SPACING = 84; // 84 - 52 = 32m primary cardinal ocean bridge span
export const BRIDGE_HALF_WIDTH = 3.8; // 7.6m wide walkable promenade bridge

/**
 * Exact 1 + 4 + 8 branching network matching the hand-drawn structural blueprint:
 * - 1 Main Central Hub (Welcome Plaza)
 * - 4 Primary Intermediate Hubs (N, S, E, W)
 * - 8 Outer Secondary Branch Destinations (2 diagonal Y-branches from each intermediate hub)
 */
export const CAMPUS_ISLANDS: IslandDef[] = [
  // 1 Main Central Hub
  { id: 'region-plaza-1', name: 'Welcome Plaza', type: 'plaza', cx: 0, cz: 0, openings: {} },
  // 4 Primary Intermediate Hubs (N, S, E, W)
  { id: 'region-conference-1', name: 'Conference Center', type: 'conference', cx: 0, cz: -84, openings: {} },
  { id: 'region-outdoor-1', name: 'Outdoor Gardens', type: 'outdoor', cx: 0, cz: 84, openings: {} },
  { id: 'region-lounge-1', name: 'Networking Lounge', type: 'lounge', cx: 84, cz: 0, openings: {} },
  { id: 'region-hub-1', name: 'Innovation Hub', type: 'hub', cx: -84, cz: 0, openings: {} },
  // 2 Branches from NORTH Hub (Conference Center)
  { id: 'region-startup-1', name: 'Startup & Founder Island', type: 'startup', cx: -56, cz: -158, openings: {} },
  { id: 'region-career-1', name: 'Career & Opportunity Island', type: 'career', cx: 56, cz: -158, openings: {} },
  // 2 Branches from SOUTH Hub (Outdoor Gardens)
  { id: 'region-community-1', name: 'Global Community Island', type: 'community', cx: -56, cz: 158, openings: {} },
  { id: 'region-relaxation-1', name: 'Relaxation Island', type: 'relaxation', cx: 56, cz: 158, openings: {} },
  // 2 Branches from EAST Hub (Networking Lounge)
  { id: 'region-party-1', name: 'Solaris Party Arena', type: 'party', cx: 158, cz: -56, openings: {} },
  { id: 'region-creator-1', name: 'Creator Island', type: 'creator', cx: 158, cz: 56, openings: {} },
  // 2 Branches from WEST Hub (Innovation Hub)
  { id: 'region-innovation-1', name: 'Innovation Island', type: 'innovation', cx: -158, cz: -56, openings: {} },
  { id: 'region-learning-1', name: 'Learning Island', type: 'learning', cx: -158, cz: 56, openings: {} },
];

export const CAMPUS_BRIDGES: BridgeDef[] = [
  // 4 Primary cardinal connections from Central Hub
  { fromId: 'region-plaza-1', toId: 'region-conference-1' },
  { fromId: 'region-plaza-1', toId: 'region-outdoor-1' },
  { fromId: 'region-plaza-1', toId: 'region-lounge-1' },
  { fromId: 'region-plaza-1', toId: 'region-hub-1' },
  // 2 North Y-branches
  { fromId: 'region-conference-1', toId: 'region-startup-1' },
  { fromId: 'region-conference-1', toId: 'region-career-1' },
  // 2 South Y-branches
  { fromId: 'region-outdoor-1', toId: 'region-community-1' },
  { fromId: 'region-outdoor-1', toId: 'region-relaxation-1' },
  // 2 East Y-branches
  { fromId: 'region-lounge-1', toId: 'region-party-1' },
  { fromId: 'region-lounge-1', toId: 'region-creator-1' },
  // 2 West Y-branches
  { fromId: 'region-hub-1', toId: 'region-innovation-1' },
  { fromId: 'region-hub-1', toId: 'region-learning-1' },
];

export interface BridgeGeometry {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  fromId: string;
  toId: string;
  fromEdge: 'n' | 's' | 'e' | 'w';
  fromOffset: number;
  toEdge: 'n' | 's' | 'e' | 'w';
  toOffset: number;
}

/** Exact ray-square exit point on an island edge facing target point (tx, tz). */
function edgeExit(isl: IslandDef, tx: number, tz: number, inset = 0) {
  const dx = tx - isl.cx;
  const dz = tz - isl.cz;
  const h = ISLAND_HALF - inset;
  const sx = Math.abs(dx) > 1e-4 ? h / Math.abs(dx) : Infinity;
  const sz = Math.abs(dz) > 1e-4 ? h / Math.abs(dz) : Infinity;
  const t = Math.min(sx, sz);
  const px = isl.cx + dx * t;
  const pz = isl.cz + dz * t;
  let edge: 'n' | 's' | 'e' | 'w';
  let offset: number;
  if (sx < sz) {
    edge = dx > 0 ? 'e' : 'w';
    offset = pz - isl.cz;
  } else {
    edge = dz > 0 ? 's' : 'n';
    offset = px - isl.cx;
  }
  return { x: px, z: pz, edge, offset };
}

export const COMPUTED_BRIDGES: BridgeGeometry[] = CAMPUS_BRIDGES.map(({ fromId, toId }) => {
  const a = CAMPUS_ISLANDS.find((i) => i.id === fromId)!;
  const b = CAMPUS_ISLANDS.find((i) => i.id === toId)!;
  const ea = edgeExit(a, b.cx, b.cz, 0.2);
  const eb = edgeExit(b, a.cx, a.cz, 0.2);
  return {
    ax: ea.x,
    az: ea.z,
    bx: eb.x,
    bz: eb.z,
    fromId,
    toId,
    fromEdge: ea.edge,
    fromOffset: ea.offset,
    toEdge: eb.edge,
    toOffset: eb.offset,
  };
});

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const len2 = vx * vx + vz * vz;
  if (len2 < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / len2));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

export function isPointOnAnyIsland(x: number, z: number, margin = 0): boolean {
  const h = ISLAND_HALF - margin;
  for (const isl of CAMPUS_ISLANDS) {
    if (Math.abs(x - isl.cx) <= h && Math.abs(z - isl.cz) <= h) return true;
  }
  return false;
}

export function isPointOnAnyBridge(x: number, z: number, margin = 0): boolean {
  const hw = BRIDGE_HALF_WIDTH - margin;
  for (const br of COMPUTED_BRIDGES) {
    if (distToSegment(x, z, br.ax, br.az, br.bx, br.bz) <= hw) return true;
  }
  return false;
}

export interface SeatSpot {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface AnimatedHeroProp {
  obj: THREE.Object3D;
  kind: 'spin' | 'bob' | 'pulse' | 'sweep' | 'partyTile' | 'spark' | 'concertLight';
  speed: number;
  axis?: 'x' | 'y' | 'z';
  baseY?: number;
  amp?: number;
  phase?: number;
}

export interface CampusBuildResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  stageScreenMesh?: THREE.Mesh;
  animatedWater: THREE.Mesh[];
  swayingTrees: THREE.Object3D[];
  critters: AnimatedCritter[];
  seats: SeatSpot[];
  animatedProps: AnimatedHeroProp[];
}

function makeMat(color: number, opts: THREE.MeshStandardMaterialParameters = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, ...opts });
  mat.userData = { procedural: true };
  return mat;
}

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  receive = true,
  cast = false
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = receive;
  mesh.castShadow = cast;
  mesh.userData = { procedural: true };
  parent.add(mesh);
  return mesh;
}

/**
 * Adds a glass balustrade with real open doorways precisely matching every connected bridge
 * (supports both orthogonal cardinal entrances AND angled diagonal Y-branch entrances!).
 */
function addIslandBalustrade(
  group: THREE.Group,
  colliders: ColliderBox[],
  cx: number,
  cz: number,
  half: number,
  edgeGaps: Record<'n' | 's' | 'e' | 'w', Array<[number, number]>>
) {
  const curbMat = makeMat(0x282c33, { roughness: 0.65, metalness: 0.15 });
  const glassMat = makeMat(0xaad0e0, { roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.24 });
  const railMat = makeMat(0xb8925a, { roughness: 0.3, metalness: 0.9 });
  const skirtMat = makeMat(0x3a3731, { roughness: 0.85 });

  const span = half * 2;
  // Thick stone foundation dropping into the ocean below
  addBox(group, span + 1.2, 3.6, span + 1.2, cx, -1.82, cz, skirtMat, false, false);

  function subtractGaps(gaps: Array<[number, number]>): Array<[number, number]> {
    let segs: Array<[number, number]> = [[-half, half]];
    for (const [ga, gb] of gaps) {
      const next: Array<[number, number]> = [];
      for (const [sa, sb] of segs) {
        if (gb <= sa || ga >= sb) {
          next.push([sa, sb]);
        } else {
          if (ga - sa > 0.6) next.push([sa, ga]);
          if (sb - gb > 0.6) next.push([gb, sb]);
        }
      }
      segs = next;
    }
    return segs;
  }

  function buildEdge(axis: 'x' | 'z', side: -1 | 1, gaps: Array<[number, number]>) {
    const segs = subtractGaps(gaps);
    segs.forEach(([a, b]) => {
      const len = b - a;
      const mid = (a + b) / 2;
      if (axis === 'x') {
        const zPos = cz + side * half;
        addBox(group, len, 0.30, 0.45, cx + mid, 0.15, zPos, curbMat, true, true);
        addBox(group, len, 0.92, 0.06, cx + mid, 0.76, zPos, glassMat, false, false);
        addBox(group, len, 0.06, 0.10, cx + mid, 1.25, zPos, railMat, false, true);
        colliders.push({
          minX: cx + a,
          maxX: cx + b,
          minZ: zPos - 0.55,
          maxZ: zPos + 0.55,
        });
      } else {
        const xPos = cx + side * half;
        addBox(group, 0.45, 0.30, len, xPos, 0.15, cz + mid, curbMat, true, true);
        addBox(group, 0.06, 0.92, len, xPos, 0.76, cz + mid, glassMat, false, false);
        addBox(group, 0.10, 0.06, len, xPos, 1.25, cz + mid, railMat, false, true);
        colliders.push({
          minX: xPos - 0.55,
          maxX: xPos + 0.55,
          minZ: cz + a,
          maxZ: cz + b,
        });
      }
    });
  }

  buildEdge('x', -1, edgeGaps.n);
  buildEdge('x', 1, edgeGaps.s);
  buildEdge('z', -1, edgeGaps.w);
  buildEdge('z', 1, edgeGaps.e);
}

export interface BridgeRailHit {
  s: -1 | 1;
  lA: number;
  lB: number;
  hAx: number;
  hAz: number;
  hBx: number;
  hBz: number;
  offA: number;
  offB: number;
}

/**
 * Exact intersection of both left/right bridge side rails (local x = ±BRIDGE_HALF_WIDTH)
 * with each island's exact perimeter balustrade line (supports straight & angled bridges).
 */
function computeBridgeRailHits(br: BridgeGeometry): [BridgeRailHit, BridgeRailHit] {
  const a = CAMPUS_ISLANDS.find((i) => i.id === br.fromId)!;
  const b = CAMPUS_ISLANDS.find((i) => i.id === br.toId)!;
  const dx = br.bx - br.ax;
  const dz = br.bz - br.az;
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const midX = (br.ax + br.bx) / 2;
  const midZ = (br.az + br.bz) / 2;
  const hw = BRIDGE_HALF_WIDTH;

  const hitEdge = (isl: IslandDef, edge: 'n' | 's' | 'e' | 'w', rx: number, rz: number) => {
    let l: number;
    if (edge === 'n' || edge === 's') {
      const edgeZ = isl.cz + (edge === 's' ? ISLAND_HALF : -ISLAND_HALF);
      l = (edgeZ - rz) / uz;
    } else {
      const edgeX = isl.cx + (edge === 'e' ? ISLAND_HALF : -ISLAND_HALF);
      l = (edgeX - rx) / ux;
    }
    const hx = rx + l * ux;
    const hz = rz + l * uz;
    const off = edge === 'n' || edge === 's' ? hx - isl.cx : hz - isl.cz;
    return { l, hx, hz, off };
  };

  const makeHit = (s: -1 | 1): BridgeRailHit => {
    // Matches local +X rotation by angleY = atan2(dx, dz): (cos, 0, -sin) = (uz, 0, -ux)
    const rx = midX + s * hw * uz;
    const rz = midZ - s * hw * ux;
    const hA = hitEdge(a, br.fromEdge, rx, rz);
    const hB = hitEdge(b, br.toEdge, rx, rz);
    return { s, lA: hA.l, lB: hB.l, hAx: hA.hx, hAz: hA.hz, hBx: hB.hx, hBz: hB.hz, offA: hA.off, offB: hB.off };
  };

  return [makeHit(-1), makeHit(1)];
}

/**
 * Builds a sleek ocean promenade bridge linking ANY two island edges at ANY angle
 * (orthogonal OR diagonal Y-branch!) with seamless balustrade-to-bridge rail junctions.
 */
function addOceanBridge(
  group: THREE.Group,
  colliders: ColliderBox[],
  swayingTrees: THREE.Object3D[],
  br: BridgeGeometry,
  railHits: [BridgeRailHit, BridgeRailHit],
  deckMat: THREE.Material
) {
  const { ax: fromX, az: fromZ, bx: toX, bz: toZ } = br;
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const length = Math.hypot(dx, dz);
  const midX = (fromX + toX) / 2;
  const midZ = (fromZ + toZ) / 2;
  const angleY = Math.atan2(dx, dz); // local +Z points along bridge direction!
  const width = BRIDGE_HALF_WIDTH * 2;

  const steelMat = makeMat(0x23272e, { roughness: 0.4, metalness: 0.85 });
  const curbMat = makeMat(0x282c33, { roughness: 0.65, metalness: 0.15 });
  const glassMat = makeMat(0xaad0e0, { roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.24 });
  const railMat = makeMat(0xb8925a, { roughness: 0.3, metalness: 0.9 });

  const bg = new THREE.Group();
  bg.position.set(midX, 0, midZ);
  bg.rotation.y = angleY;

  // Deck & structural steel underside beam (extended slightly inward at both ends for seamless docking!)
  addBox(bg, width, 0.16, length + 3.2, 0, -0.05, 0, deckMat, true, false);
  addBox(bg, width + 0.4, 0.34, length + 2.8, 0, -0.28, 0, steelMat, false, true);

  // Per-side continuous curb + glass panel + bronze handrail matching island balustrade height EXACTLY!
  for (const hit of railHits) {
    const rx = hit.s * BRIDGE_HALF_WIDTH;
    const zMin = Math.min(hit.lA, hit.lB);
    const zMax = Math.max(hit.lA, hit.lB);
    const rLen = zMax - zMin;
    const rMid = (zMin + zMax) / 2;
    addBox(bg, 0.45, 0.30, rLen, rx, 0.15, rMid, curbMat, true, true);
    addBox(bg, 0.06, 0.92, rLen, rx, 0.76, rMid, glassMat, false, false);
    addBox(bg, 0.10, 0.06, rLen, rx, 1.25, rMid, railMat, false, true);

    // Matching architectural junction posts sealing both ends of every rail against the island border
    for (const [hx, hz] of [[hit.hAx, hit.hAz], [hit.hBx, hit.hBz]]) {
      addBox(group, 0.48, 0.31, 0.48, hx, 0.155, hz, curbMat, true, true);
      addBox(group, 0.18, 1.26, 0.18, hx, 0.63, hz, steelMat, true, true);
      addBox(group, 0.24, 0.07, 0.24, hx, 1.26, hz, railMat, false, true);
    }
  }

  // Support piers dipping into ocean + warm bridge bollards along the span
  [-0.32, 0, 0.32].forEach((t) => {
    const lz = t * length;
    [-1, 1].forEach((s) => {
      const lx = s * (BRIDGE_HALF_WIDTH - 0.4);
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 3.6, 14), steelMat);
      pier.position.set(lx, -2.0, lz);
      pier.userData = { procedural: true };
      bg.add(pier);

      // Compute world position for lantern placement
      const wx = midX + Math.cos(angleY) * (s * (BRIDGE_HALF_WIDTH - 0.45)) + Math.sin(angleY) * lz;
      const wz = midZ - Math.sin(angleY) * (s * (BRIDGE_HALF_WIDTH - 0.45)) + Math.cos(angleY) * lz;
      placeGLB(group, colliders, swayingTrees, 'lantern', wx, wz, angleY, 0.92);
    });
  });

  group.add(bg);
}

function addWayfindingMonolith(parent: THREE.Group, title: string, subtitle: string, pos: [number, number, number], rotY = 0) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.y = rotY;
  const baseMat = makeMat(0x22262c, { roughness: 0.4, metalness: 0.85 });
  addBox(g, 2.6, 0.18, 0.55, 0, 0.09, 0, baseMat, true, true);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 0, 512, 176);
  ctx.fillStyle = '#c89f68';
  ctx.fillRect(0, 0, 512, 6);
  ctx.fillStyle = '#f8f5ef';
  ctx.font = '600 34px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 76);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '400 20px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 122);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  addBox(g, 2.4, 0.92, 0.14, 0, 1.65, 0, makeMat(0xffffff, { map: tex, roughness: 0.35, metalness: 0.12 }), false, true);
  [-1.08, 1.08].forEach((sx) => addBox(g, 0.08, 1.5, 0.08, sx, 0.85, 0, baseMat, false, true));
  parent.add(g);
}

export function createSlideCanvasTexture(title: string, body: string, isLive = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1280, 720);
  grad.addColorStop(0, '#0d131c');
  grad.addColorStop(1, '#1a2433');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);

  ctx.fillStyle = isLive ? '#34d399' : '#d4a373';
  ctx.fillRect(0, 0, 1280, 8);

  const glow = ctx.createRadialGradient(1120, 140, 20, 1120, 140, 480);
  glow.addColorStop(0, isLive ? 'rgba(52,211,153,0.18)' : 'rgba(212,163,115,0.18)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1280, 720);

  ctx.fillStyle = isLive ? '#34d399' : '#d4a373';
  ctx.font = '600 22px Inter, system-ui, sans-serif';
  ctx.fillText(isLive ? '●  LIVE KEYNOTE' : 'THE SOLARIUM  ·  KEYNOTE AMPHITHEATER', 86, 118);

  ctx.fillStyle = '#f8f5ef';
  ctx.font = '600 68px Inter, system-ui, sans-serif';
  ctx.fillText((title || 'Solarium Keynote Stage').slice(0, 30), 86, 260);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '400 30px Inter, system-ui, sans-serif';
  const words = (body || 'Host live sessions, push presentation slides, or broadcast your screen directly over the ocean.').split(' ');
  let line = '';
  let y = 345;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (test.length > 52) {
      ctx.fillText(line, 86, y);
      line = w;
      y += 46;
      if (y > 600) break;
    } else {
      line = test;
    }
  }
  if (line && y <= 620) ctx.fillText(line, 86, y);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function placeGLB(
  group: THREE.Group,
  colliders: ColliderBox[],
  swayingTrees: THREE.Object3D[],
  name: ModelName,
  x: number,
  z: number,
  rotY = 0,
  scale = 1,
  colliderHalf?: [number, number],
  posY = 0
) {
  if (colliderHalf) {
    colliders.push({
      minX: x - colliderHalf[0],
      maxX: x + colliderHalf[0],
      minZ: z - colliderHalf[1],
      maxZ: z + colliderHalf[1],
    });
  }
  loadModel(name)
    .then((obj) => {
      obj.position.set(x, posY, z);
      obj.rotation.y = rotY;
      obj.scale.setScalar(scale);
      if (name === 'tree') {
        obj.userData = { baseRotZ: 0, phase: x * 0.37 + z * 0.51 };
        swayingTrees.push(obj);
      }
      group.add(obj);
    })
    .catch(() => {});
}

/**
 * Returns the exact architectural floor elevation Y at any world coordinate (x, z).
 */
export function getGroundHeight(x: number, z: number): number {
  for (const isl of CAMPUS_ISLANDS) {
    const lx = x - isl.cx;
    const lz = z - isl.cz;
    if (Math.abs(lx) > 28 || Math.abs(lz) > 28) continue;

    if (isl.type === 'plaza') {
      const dRot = Math.hypot(lx, lz + 2);
      if (dRot <= 10.7) return 0.50;
      if (dRot <= 11.35) return 0.28;
      return 0;
    }
    if (isl.type === 'lounge') {
      if (Math.abs(lx) <= 9.8 && lz >= -11.0 && lz <= 3.0) return 0.42;
      return 0;
    }
    if (isl.type === 'conference') {
      if (Math.abs(lx) <= 11.0) {
        for (let row = 1; row < 4; row++) {
          if (Math.abs(lz - row * 3.0) <= 1.45) return row * 0.12;
        }
      }
      return 0;
    }
    if (isl.type === 'outdoor') {
      if (Math.abs(lx) <= 2.2 || Math.abs(lz) <= 2.2) return 0.08;
      return 0;
    }
    if (isl.type === 'observatory') {
      if (Math.hypot(lx, lz) <= 13.0) return 0.36;
      return 0;
    }
    if (isl.type === 'crystal') {
      if (Math.abs(lx) <= 9.5 && lz >= 11.0 && lz <= 21.0) return 2.4;
      if (lx > 9.5 && lx <= 17.5 && lz >= 12.2 && lz <= 17.8) {
        return Math.max(0, Math.min(1, (17.5 - lx) / 8.0)) * 2.4;
      }
      return 0;
    }
    if (isl.type === 'aurora') {
      if (lx >= -20.0 && lx <= -10.0 && Math.abs(lz) <= 7.5) return 2.0;
      if (lx > -10.0 && lx <= -2.0 && Math.abs(lz) <= 3.0) {
        return Math.max(0, Math.min(1, (-2.0 - lx) / 8.0)) * 2.0;
      }
      return 0;
    }
    return 0;
  }
  return 0;
}

/**
 * Identifies which island or bridge a world coordinate (x, z) belongs to.
 */
export function detectCurrentIsland(x: number, z: number): IslandDef {
  let best = CAMPUS_ISLANDS[0];
  let bestD = Infinity;
  for (const isl of CAMPUS_ISLANDS) {
    const d = Math.hypot(x - isl.cx, z - isl.cz);
    if (d < bestD) {
      bestD = d;
      best = isl;
    }
  }
  return best;
}

/**
 * Builds ALL 5 Solarium islands physically connected by 4 ocean promenade bridges
 * in a single continuous walkable coastal campus!
 */
/**
 * Sculpted multi-branch Mediterranean olive tree (replaces blobby cartoon GLB trees):
 * tapered curved bark trunk, forked limbs, asymmetric layered sunlit leaf canopies
 * with Subsurface Scattering & Fresnel rim translucency, planted in a neat stone curb bed.
 */
function buildArchitecturalTree(x: number, z: number, rotY = 0, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);

  const barkMat = makeMat(0x5c4632, { roughness: 0.92, metalness: 0.0 });
  const soilMat = makeMat(0x3a2e22, { roughness: 0.95 });
  const curbMat = makeMat(0x9e958a, { roughness: 0.8 });

  // Grounded stone tree-well curb + dark mulch soil
  const curb = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.24, 0.16, 12), curbMat);
  curb.position.y = 0.08;
  curb.receiveShadow = true;
  curb.castShadow = true;
  g.add(curb);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.18, 12), soilMat);
  soil.position.y = 0.085;
  soil.receiveShadow = true;
  g.add(soil);

  // Curved natural trunk
  const lowerTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.9, 9), barkMat);
  lowerTrunk.position.set(0, 0.95, 0);
  lowerTrunk.rotation.z = 0.05;
  lowerTrunk.castShadow = true;
  lowerTrunk.receiveShadow = true;
  g.add(lowerTrunk);

  const upperTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.23, 1.6, 8), barkMat);
  upperTrunk.position.set(-0.08, 2.45, 0.04);
  upperTrunk.rotation.z = -0.10;
  upperTrunk.rotation.x = 0.06;
  upperTrunk.castShadow = true;
  g.add(upperTrunk);

  // Three spreading structural boughs
  const boughs: Array<[number, number, number, number, number, number]> = [
    [0.52, 3.15, 0.28, -0.58, 0.35, 1.75],
    [-0.58, 3.25, -0.18, 0.62, -0.25, 1.85],
    [0.08, 3.45, -0.46, 0.12, -0.55, 1.65],
  ];
  boughs.forEach(([bx, by, bz, rz, rx, len]) => {
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.125, len, 7), barkMat);
    branch.position.set(bx, by, bz);
    branch.rotation.z = rz;
    branch.rotation.x = rx;
    branch.castShadow = true;
    g.add(branch);
  });

  // Layered olive-green canopy clusters with warm backlit SSS & Fresnel rim
  const leafPalette = [0x4c7442, 0x5c8549, 0x6b9454, 0x3f6438, 0x769c5d];
  const leafMats = leafPalette.map((hex, i) => {
    const lm = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.80, metalness: 0.0 });
    injectSSSAndFresnelRim(lm, {
      sssColor: 0xaad97a,
      sssStrength: 0.32,
      rimColor: 0xffe4ad,
      rimStrength: 0.22,
      rimPower: 3.0,
      cacheKey: `olive-leaf-${i}`,
    });
    return lm;
  });

  const crowns: Array<[number, number, number, number, number, number, number]> = [
    [ 0.00, 4.45,  0.00, 1.55, 0.92, 1.45, 0],
    [ 1.05, 3.92,  0.55, 1.18, 0.72, 1.12, 1],
    [-1.12, 4.02, -0.35, 1.25, 0.76, 1.16, 2],
    [ 0.25, 4.18, -0.95, 1.08, 0.68, 1.02, 3],
    [-0.45, 4.55,  0.72, 0.95, 0.65, 0.92, 4],
    [ 0.62, 4.78, -0.22, 0.88, 0.62, 0.86, 2],
    [-0.18, 5.05,  0.15, 0.78, 0.56, 0.74, 4],
  ];
  crowns.forEach(([cx, cy, cz, sx, sy, sz, mIdx]) => {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 2), leafMats[mIdx]);
    puff.position.set(cx, cy, cz);
    puff.scale.set(sx, sy, sz);
    puff.rotation.set(cx * 0.4, cz * 0.5, cy * 0.2);
    puff.castShadow = true;
    puff.receiveShadow = true;
    g.add(puff);
  });

  g.userData = { baseRotZ: 0, phase: x * 0.37 + z * 0.51 };
  return g;
}

function placeScanProp(
  group: THREE.Group,
  name: ScanModelName,
  x: number,
  z: number,
  rotY = 0,
  scale = 1,
  posY = 0
) {
  loadScanModel(name)
    .then((obj) => {
      obj.position.set(x, posY, z);
      obj.rotation.y = rotY;
      obj.scale.setScalar(scale);
      group.add(obj);
    })
    .catch(() => {});
}

export function buildConnectedCampus(uTime: { value: number }): CampusBuildResult {
  const group = new THREE.Group();
  group.name = 'solarium-archipelago';
  const colliders: ColliderBox[] = [];
  const animatedWater: THREE.Mesh[] = [];
  const swayingTrees: THREE.Object3D[] = [];
  const seats: SeatSpot[] = [];
  const animatedProps: AnimatedHeroProp[] = [];
  let stageScreenMesh: THREE.Mesh | undefined;

  const travPBR = getTravertinePBR(7);
  const cedarPBR = getCedarPBR(6);
  const meadowPBR = getMeadowPBR(6);
  const concPBR = getConcretePBR(5);
  const bridgeCedarMat = makeMat(0xffffff, {
    ...getCedarPBR(3),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 1.0,
    aoMapIntensity: 0.72,
  });

  const span = ISLAND_HALF * 2;

  // Precompute exact rail-to-perimeter intersection hits for every bridge so gaps are 0.00m wide!
  const bridgeHits = COMPUTED_BRIDGES.map((br) => ({ br, hits: computeBridgeRailHits(br) }));

  // Precompute exact doorway gaps along every island's 4 edges from COMPUTED_BRIDGES
  const gapMap = new Map<string, Record<'n' | 's' | 'e' | 'w', Array<[number, number]>>>();
  const ensureGap = (id: string) => {
    if (!gapMap.has(id)) gapMap.set(id, { n: [], s: [], e: [], w: [] });
    return gapMap.get(id)!;
  };
  for (const { br, hits } of bridgeHits) {
    const aMin = Math.min(hits[0].offA, hits[1].offA);
    const aMax = Math.max(hits[0].offA, hits[1].offA);
    const bMin = Math.min(hits[0].offB, hits[1].offB);
    const bMax = Math.max(hits[0].offB, hits[1].offB);
    ensureGap(br.fromId)[br.fromEdge].push([aMin, aMax]);
    ensureGap(br.toId)[br.toEdge].push([bMin, bMax]);
  }

  for (const isl of CAMPUS_ISLANDS) {
    const { cx, cz, type } = isl;
    const groundMat =
      type === 'outdoor' || type === 'lagoon' || type === 'aurora'
        ? makeMat(0xffffff, { ...meadowPBR, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 1.0, aoMapIntensity: 0.65 })
        : type === 'lounge' || type === 'crystal'
        ? makeMat(0xffffff, { ...cedarPBR, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 1.0, aoMapIntensity: 0.72 })
        : type === 'hub' || type === 'party'
        ? makeMat(0xffffff, { ...concPBR, normalScale: new THREE.Vector2(0.65, 0.65), roughness: 1.0, aoMapIntensity: 0.70 })
        : makeMat(0xffffff, { ...travPBR, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 1.0, aoMapIntensity: 0.72 });
    if (type === 'party') groundMat.color.setHex(0x3a4256);

    const floorGeo = ensureAOChannel(new THREE.PlaneGeometry(span, span));
    const floor = new THREE.Mesh(floorGeo, groundMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    floor.userData = { procedural: true };
    group.add(floor);

    addIslandBalustrade(group, colliders, cx, cz, ISLAND_HALF, ensureGap(isl.id));

    // Corner sculpted Mediterranean olive trees (in neat stone tree wells) on every island
    [[-21, -21, 0.2, 1.08], [21, -21, 1.4, 1.02], [-21, 21, 2.5, 0.98], [21, 21, 3.8, 1.06]].forEach(([dx, dz, rot, sc]) => {
      const treeObj = buildArchitecturalTree(cx + dx, cz + dz, rot, sc);
      group.add(treeObj);
      swayingTrees.push(treeObj);
      colliders.push({ minX: cx + dx - 1.1, maxX: cx + dx + 1.1, minZ: cz + dz - 1.1, maxZ: cz + dz + 1.1 });
    });

    if (
      type === 'startup' ||
      type === 'creator' ||
      type === 'career' ||
      type === 'innovation' ||
      type === 'learning' ||
      type === 'community' ||
      type === 'relaxation'
    ) {
      buildOuterThemedIsland(type, {
        group,
        colliders,
        seats,
        swayingTrees,
        animatedProps,
        uTime,
        cx,
        cz,
      });
    } else if (type === 'plaza') {
      placeGLB(group, colliders, swayingTrees, 'plaza_pavilion', cx, cz - 2, 0, 1.0);
      // Real-time Planar Reflection + animated Water Caustics fountain pool!
      const fountainPool = createPlanarReflectivePool(
        new THREE.CircleGeometry(4.72, 48),
        [cx, 0.43, cz - 2],
        uTime,
        0x528da0
      );
      group.add(fountainPool);
      // Soft golden Volumetric Sun Shaft slanting through the Rotunda oculus!
      group.add(createVolumetricSunShafts([cx + 1.1, 4.9, cz - 1.2], 9.2, 3.6, 5.8));
      colliders.push({ minX: cx - 4.4, maxX: cx + 4.4, minZ: cz - 6.4, maxZ: cz + 2.4 });

      // Cross-axis travertine promenade runners leading seamlessly onto all 4 ocean bridges
      const runnerMat = makeMat(0x413d37, { roughness: 0.7 });
      addBox(group, 4.4, 0.03, 14.5, cx, 0.015, cz + 18.8, runnerMat);
      addBox(group, 4.4, 0.03, 13.0, cx, 0.015, cz - 19.5, runnerMat);
      addBox(group, 14.5, 0.03, 4.4, cx + 18.8, 0.015, cz, runnerMat);
      addBox(group, 14.5, 0.03, 4.4, cx - 18.8, 0.015, cz, runnerMat);

      [[-3.6, 13], [3.6, 13], [-3.6, 21], [3.6, 21], [-3.6, -15], [3.6, -15], [-3.6, -21], [3.6, -21],
       [14, -3.6], [14, 3.6], [-14, -3.6], [-14, 3.6]].forEach(([dx, dz]) => {
        placeGLB(group, colliders, swayingTrees, 'lantern', cx + dx, cz + dz, 0, 1.0);
      });
      [[-12.5, 10], [12.5, 10], [-12.5, -13], [12.5, -13]].forEach(([dx, dz]) => {
        placeGLB(group, colliders, swayingTrees, 'planter', cx + dx, cz + dz, dx < 0 ? 0.4 : -0.4, 1.05, [1.4, 0.7]);
      });
      [[-9.5, 14], [9.5, 14]].forEach(([dx, dz], i) => {
        // GLB front faces -Z at rotY=0 (toward the Rotunda fountain); avatar faces -Z at rotY=Math.PI
        placeGLB(group, colliders, swayingTrees, 'bench', cx + dx, cz + dz, 0, 1.0, [1.2, 0.5]);
        seats.push({ id: `plaza-bench-${i}`, label: 'Bench', x: cx + dx, y: 0.34, z: cz + dz - 0.05, rotY: Math.PI });
      });
      // Real photoscanned ceramic potted plants framing the Rotunda promenade & coastal stone accents
      [[-6.2, 10.6, 0.3], [6.2, 10.6, 2.2], [-6.2, -13.6, 1.1], [6.2, -13.6, 4.0]].forEach(([dx, dz, rot]) => {
        placeScanProp(group, 'potted_plant_02', cx + dx, cz + dz, rot, 1.85);
      });
      [[-19.2, -19.2, 0.4], [19.2, -19.2, 1.8], [-19.2, 19.2, 3.1], [19.2, 19.2, 5.2]].forEach(([dx, dz, rot]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, rot, 0.95);
      });
      addWayfindingMonolith(group, 'THE SOLARIUM', 'N: Stage · E: Lounge · W: Studio · S: Gardens', [cx - 10.5, 0, cz + 19.5], 0.32);
    } else if (type === 'lounge') {
      placeGLB(group, colliders, swayingTrees, 'conservatory', cx, cz - 4, 0, 1.0);
      [[0, -4], [-6.2, -4], [6.2, -4], [-8.5, 10.5], [8.5, 10.5]].forEach(([dx, dz], i) => {
        const sy = i < 3 ? 0.42 : 0.0;
        placeGLB(group, colliders, swayingTrees, 'coffee_table', cx + dx, cz + dz, 0, 1.0, [0.95, 0.95], sy);
        // GLB front faces -Z at rotY=0; so north sofa needs Math.PI (+Z toward table) & south sofa needs 0 (-Z toward table)!
        placeGLB(group, colliders, swayingTrees, 'lounge_sofa', cx + dx, cz + dz - 2.35, Math.PI, 1.0, [1.3, 0.5], sy);
        placeGLB(group, colliders, swayingTrees, 'lounge_sofa', cx + dx, cz + dz + 2.35, 0, 1.0, [1.3, 0.5], sy);
        seats.push({ id: `sofa-n-${i}`, label: 'Sofa', x: cx + dx, y: sy + 0.30, z: cz + dz - 2.25, rotY: 0 });
        seats.push({ id: `sofa-s-${i}`, label: 'Sofa', x: cx + dx, y: sy + 0.30, z: cz + dz + 2.25, rotY: Math.PI });
      });
      [[-14, 5], [14, 5], [-14, -12], [14, -12]].forEach(([dx, dz]) => {
        placeGLB(group, colliders, swayingTrees, 'lantern', cx + dx, cz + dz, 0, 1.0);
      });
      [[-14, 12], [14, 12]].forEach(([dx, dz]) => {
        placeGLB(group, colliders, swayingTrees, 'planter', cx + dx, cz + dz, Math.PI / 2, 1.0, [1.4, 0.7]);
      });
      // Real photoscanned potted plants & ferns accenting the Sky Conservatory deck
      [[-8.9, -9.8, 0.2], [8.9, -9.8, 2.4], [-8.9, 1.8, 4.1], [8.9, 1.8, 1.1]].forEach(([dx, dz, rot]) => {
        placeScanProp(group, 'potted_plant_02', cx + dx, cz + dz, rot, 1.75, 0.42);
      });
      [[-12.2, 12.6, 0.5], [12.2, 12.6, 2.7]].forEach(([dx, dz, rot]) => {
        placeScanProp(group, 'fern_02', cx + dx, cz + dz, rot, 1.45);
      });
      addWayfindingMonolith(group, 'SKY CONSERVATORY', 'Fireside Lounge & Group Huddles', [cx - 15, 0, cz - 7], Math.PI / 2);
    } else if (type === 'conference') {
      placeGLB(group, colliders, swayingTrees, 'conference_stage', cx, cz - 13, Math.PI, 1.0, [9.5, 3.8]);
      const tex = createSlideCanvasTexture(
        'Welcome to The Solarium',
        'Live Keynotes · Screen Broadcast · Audience Q&A · Walk freely across all 5 islands.'
      );
      stageScreenMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(10.2, 5.65),
        makeMat(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.65, roughness: 0.18 })
      );
      stageScreenMesh.position.set(cx, 4.35, cz - 15.68);
      stageScreenMesh.userData = { procedural: true };
      group.add(stageScreenMesh);

      const stepMat = makeMat(0x2e3239, { roughness: 0.75 });
      for (let row = 0; row < 4; row++) {
        const rz = cz + row * 3.0;
        const ry = row * 0.12;
        if (row > 0) addBox(group, 22, ry, 2.8, cx, ry / 2, rz, stepMat, true, true);
        for (let col = -4; col <= 4; col++) {
          if (col === 0) continue;
          placeGLB(group, colliders, swayingTrees, 'chair', cx + col * 1.9, rz, 0, 1.0, undefined, ry);
          seats.push({ id: `conf-chair-${row}-${col}`, label: 'Stage Seat', x: cx + col * 1.9, y: ry + 0.32, z: rz, rotY: Math.PI });
        }
      }
      [[-12.5, -6], [12.5, -6], [-13, 4], [13, 4]].forEach(([dx, dz]) => {
        placeGLB(group, colliders, swayingTrees, 'lantern', cx + dx, cz + dz, 0, 1.0);
        placeGLB(group, colliders, swayingTrees, 'planter', cx + dx * 1.15, cz + dz, Math.PI / 2, 0.95);
      });
      [[-10.4, -10.8, 0.6], [10.4, -10.8, 2.9]].forEach(([dx, dz, rot]) => {
        placeScanProp(group, 'potted_plant_02', cx + dx, cz + dz, rot, 1.9);
      });
      addWayfindingMonolith(group, 'AMPHITHEATER', 'Keynotes · Live Stage View · Q&A', [cx - 11.5, 0, cz + 18.5], 0.3);
    } else if (type === 'hub') {
      [[-10, -7], [10, -7], [-10, 7], [10, 7]].forEach(([dx, dz], pIdx) => {
        const rugMat = makeMat(0x2d343e, { roughness: 0.92 });
        addBox(group, 8.2, 0.03, 7.6, cx + dx, 0.015, cz + dz, rugMat, true, false);
        placeGLB(group, colliders, swayingTrees, 'collab_table', cx + dx, cz + dz, 0, 1.0, [1.75, 0.72]);
        // GLB front faces -Z at rotY=0; so south chairs (+1.25) use 0 (face -Z table) & north chairs (-1.25) use Math.PI (face +Z table)!
        placeGLB(group, colliders, swayingTrees, 'chair', cx + dx - 0.95, cz + dz + 1.25, 0, 1.0);
        placeGLB(group, colliders, swayingTrees, 'chair', cx + dx + 0.95, cz + dz + 1.25, 0, 1.0);
        placeGLB(group, colliders, swayingTrees, 'chair', cx + dx - 0.95, cz + dz - 1.25, Math.PI, 1.0);
        placeGLB(group, colliders, swayingTrees, 'chair', cx + dx + 0.95, cz + dz - 1.25, Math.PI, 1.0);
        seats.push({ id: `hub-${pIdx}-a`, label: 'Chair', x: cx + dx - 0.95, y: 0.30, z: cz + dz + 1.25, rotY: Math.PI });
        seats.push({ id: `hub-${pIdx}-b`, label: 'Chair', x: cx + dx + 0.95, y: 0.30, z: cz + dz + 1.25, rotY: Math.PI });
        seats.push({ id: `hub-${pIdx}-c`, label: 'Chair', x: cx + dx - 0.95, y: 0.30, z: cz + dz - 1.25, rotY: 0 });
        seats.push({ id: `hub-${pIdx}-d`, label: 'Chair', x: cx + dx + 0.95, y: 0.30, z: cz + dz - 1.25, rotY: 0 });
        placeGLB(group, colliders, swayingTrees, 'whiteboard', cx + dx, cz + dz - 3.3, 0, 1.0, [2.0, 0.4]);
      });
      placeGLB(group, colliders, swayingTrees, 'coffee_table', cx, cz, 0, 1.1, [1.1, 1.1]);
      [[0, -14], [0, 14]].forEach(([dx, dz]) => {
        placeGLB(group, colliders, swayingTrees, 'lantern', cx + dx, cz + dz, 0, 1.0);
        placeGLB(group, colliders, swayingTrees, 'planter', cx + dx, cz + dz + (dz < 0 ? -2 : 2), 0, 1.0);
      });
      [[-14.8, -11.5, 0.4], [14.8, -11.5, 2.2], [-14.8, 11.5, 3.8], [14.8, 11.5, 1.0]].forEach(([dx, dz, rot]) => {
        placeScanProp(group, 'potted_plant_02', cx + dx, cz + dz, rot, 1.7);
      });
      addWayfindingMonolith(group, 'INNOVATION STUDIO', 'Team Pods · Whiteboards · Builds', [cx + 15, 0, cz - 7], -Math.PI / 2);
    } else if (type === 'outdoor') {
      const pathMat = makeMat(0xffffff, { ...cedarPBR, roughness: 0.65 });
      addBox(group, 4.4, 0.08, span, cx, 0.04, cz, pathMat, true, false);
      addBox(group, span, 0.08, 4.4, cx, 0.04, cz, pathMat, true, false);

      // Real-time Planar Reflective Lily Pools with animated Water Caustics!
      const pondRim = makeMat(0xc4bbb0, { roughness: 0.75 });
      [[-11.5, -11.5], [11.5, 11.5]].forEach(([dx, dz]) => {
        addBox(group, 13.6, 0.24, 13.6, cx + dx, 0.12, cz + dz, pondRim, true, true);
        const pond = createPlanarReflectivePool(
          new THREE.PlaneGeometry(12.6, 12.6),
          [cx + dx, 0.26, cz + dz],
          uTime,
          0x487f91
        );
        group.add(pond);
        colliders.push({ minX: cx + dx - 6.6, maxX: cx + dx + 6.6, minZ: cz + dz - 6.6, maxZ: cz + dz + 6.6 });
      });

      placeGLB(group, colliders, swayingTrees, 'pergola', cx + 11.5, cz - 11.5, 0, 1.0);
      placeGLB(group, colliders, swayingTrees, 'bench', cx + 11.5, cz - 11.5, 0, 1.0, [1.2, 0.5]);
      // GLB front faces -Z at rotY=0; avatar faces -Z at rotY=Math.PI
      seats.push({ id: 'garden-bench', label: 'Garden Bench', x: cx + 11.5, y: 0.34, z: cz - 11.5 - 0.05, rotY: Math.PI });
      placeGLB(group, colliders, swayingTrees, 'pergola', cx - 11.5, cz + 11.5, Math.PI / 2, 1.0);
      placeGLB(group, colliders, swayingTrees, 'coffee_table', cx - 11.5, cz + 11.5, 0, 1.0, [0.95, 0.95]);
      [[-3.2, 7], [3.2, -7], [7, -3.2], [-7, 3.2]].forEach(([dx, dz]) => {
        placeGLB(group, colliders, swayingTrees, 'lantern', cx + dx, cz + dz, 0, 1.0);
      });
      // Lush real photoscanned coastal ferns & natural stone boulders framing both koi ponds!
      [[-18.8, -12.0, 0.5, 1.85], [-18.2, -5.0, 1.9, 1.55], [-4.2, -18.2, 3.4, 1.65],
       [18.8, 12.0, 0.9, 1.85], [18.2, 5.0, 2.5, 1.6], [4.2, 18.2, 4.1, 1.7],
       [15.8, -14.8, 1.2, 1.75], [-15.8, 14.8, 3.7, 1.75]].forEach(([dx, dz, rot, sc]) => {
        placeScanProp(group, 'fern_02', cx + dx, cz + dz, rot, sc);
      });
      [[-19.2, -16.8, 0.3, 1.25], [-17.4, -3.8, 2.1, 0.85], [19.2, 16.8, 4.2, 1.3],
       [17.4, 3.8, 1.4, 0.88], [16.8, -16.2, 3.1, 1.0], [-16.8, 16.2, 0.8, 1.05]].forEach(([dx, dz, rot, sc]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, rot, sc);
      });
      addWayfindingMonolith(group, 'BOTANICAL WALK', 'Boardwalk Gardens · Quiet Talks', [cx - 8.5, 0, cz - 20], 0.3);
    } else if (type === 'observatory') {
      // === NE ISLAND: MARINA OBSERVATORY (Classical Mediterranean Stone & Antique Brass Astronomy Terrace) ===
      const brassMat = makeMat(0xb8925a, { roughness: 0.28, metalness: 0.88 });
      const marbleMat = makeMat(0xe5ddd0, { roughness: 0.58, metalness: 0.04 });
      const stoneTrim = makeMat(0x524c44, { roughness: 0.72 });

      // Elevated circular warm travertine & marble astronomy terrace
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.8, 0.36, 48), marbleMat);
      plinth.position.set(cx, 0.18, cz);
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      group.add(plinth);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(13.1, 0.14, 10, 64), brassMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(cx, 0.38, cz);
      group.add(rim);

      // Calm sunlit Planar Reflection Mirror Pool beneath the classical brass Armillary Sphere
      const mirrorPool = createPlanarReflectivePool(new THREE.CircleGeometry(8.0, 56), [cx, 0.39, cz], uTime, 0x4b879e);
      group.add(mirrorPool);
      group.add(createVolumetricSunShafts([cx + 1.2, 6.2, cz - 1.0], 11.5, 3.8, 7.2));
      colliders.push({ minX: cx - 7.8, maxX: cx + 7.8, minZ: cz - 7.8, maxZ: cz + 7.8 });

      // Classical Brushed-Brass & Walnut Armillary Sphere / Sundial (warm golden — NO neon!)
      const orreryRoot = new THREE.Group();
      orreryRoot.position.set(cx, 5.4, cz);
      const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 18), brassMat);
      orreryRoot.add(coreSphere);
      [2.8, 3.8, 4.9].forEach((r, idx) => {
        const ringG = new THREE.Group();
        const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.11, 12, 64), idx === 1 ? marbleMat : brassMat);
        ringG.add(torus);
        ringG.rotation.x = 0.55 + idx * 0.6;
        ringG.rotation.z = idx * 0.85;
        orreryRoot.add(ringG);
        animatedProps.push({ obj: ringG, kind: 'spin', speed: (idx % 2 === 0 ? 1 : -1) * (0.14 + idx * 0.06), axis: idx === 1 ? 'x' : 'y' });
      });
      group.add(orreryRoot);

      // 8 Classical white marble perimeter columns framing the observatory circle
      for (let c = 0; c < 8; c++) {
        const ca = (c / 8) * Math.PI * 2;
        const colX = cx + Math.cos(ca) * 12.1;
        const colZ = cz + Math.sin(ca) * 12.1;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.6, 16), marbleMat);
        col.position.set(colX, 2.66, colZ);
        col.castShadow = true;
        col.receiveShadow = true;
        group.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.76), brassMat);
        cap.position.set(colX, 4.98, colZ);
        group.add(cap);
      }

      // 4 Maritime brass telescopes + inward-facing stone benches + real photoscanned potted plants
      for (let i = 0; i < 4; i++) {
        const ang = i * (Math.PI / 2) + Math.PI / 4;
        const tx = cx + Math.cos(ang) * 10.2;
        const tz = cz + Math.sin(ang) * 10.2;
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.30, 1.32, 14), stoneTrim);
        ped.position.set(tx, 1.02, tz);
        ped.castShadow = true;
        group.add(ped);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.17, 1.55, 12), brassMat);
        tube.position.set(tx, 1.82, tz);
        tube.rotation.set(-0.62, -ang + Math.PI / 2, 0);
        tube.castShadow = true;
        group.add(tube);

        const bx = cx + Math.cos(ang) * 16.5;
        const bz = cz + Math.sin(ang) * 16.5;
        placeGLB(group, colliders, swayingTrees, 'bench', bx, bz, Math.PI / 2 - ang, 1.0, [1.0, 0.6]);
        seats.push({ id: `obs-bench-${i}`, label: 'Observatory Bench', x: bx, y: 0.34, z: bz, rotY: -ang - Math.PI / 2 });
        placeScanProp(group, 'potted_plant_02', cx + Math.cos(ang) * 19.6, cz + Math.sin(ang) * 19.6, ang, 1.85);
      }
      addWayfindingMonolith(group, 'OBSERVATORY', 'Brass Armillary · Coastal Telescopes', [cx - 12, 0, cz + 18.5], 0.45);
    } else if (type === 'arcade') {
      // === NW ISLAND: ZEN BAMBOO TEA PAVILION (Serene Japanese Raked Sand, Bamboo Grove & Cedar Tea House!) ===
      const cedarMat = makeMat(0x6e4f34, { roughness: 0.72 });
      const darkSlate = makeMat(0x2b3038, { roughness: 0.78 });
      const sandMat = makeMat(0xdcd4c6, { roughness: 0.92 });
      const paperGlow = makeMat(0xffe9c2, { emissive: 0xffc97a, emissiveIntensity: 0.9 });
      const bambooMat = makeMat(0x527a44, { roughness: 0.56 });
      injectSSSAndFresnelRim(bambooMat, { sssColor: 0x99d96f, sssStrength: 0.32, rimColor: 0xffe4b3, rimStrength: 0.22, rimPower: 3.0, cacheKey: 'bamboo-sss' });

      // Raked Zen white gravel courtyard framing the center pavilion
      addBox(group, 28, 0.08, 28, cx, 0.04, cz, sandMat, true, false);
      const stoneBorder = makeMat(0x6a6760, { roughness: 0.85 });
      addBox(group, 28.6, 0.16, 0.4, cx, 0.08, cz - 14.1, stoneBorder, true, true);
      addBox(group, 28.6, 0.16, 0.4, cx, 0.08, cz + 14.1, stoneBorder, true, true);
      addBox(group, 0.4, 0.16, 28.6, cx - 14.1, 0.08, cz, stoneBorder, true, true);
      addBox(group, 0.4, 0.16, 28.6, cx + 14.1, 0.08, cz, stoneBorder, true, true);

      // Stepped cedar tea deck + tiered dark-slate pagoda canopy
      addBox(group, 11.4, 0.36, 11.4, cx, 0.18, cz, cedarMat, true, true);
      [[-4.8, -4.8], [4.8, -4.8], [-4.8, 4.8], [4.8, 4.8]].forEach(([px, pz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 4.0, 12), cedarMat);
        post.position.set(cx + px, 2.36, cz + pz);
        post.castShadow = true;
        group.add(post);
      });
      // Two-tiered sculptural hip roof (authentic Japanese tea house silhouette!)
      const roofLow = new THREE.Mesh(new THREE.ConeGeometry(9.2, 2.2, 4), darkSlate);
      roofLow.rotation.y = Math.PI / 4;
      roofLow.position.set(cx, 5.2, cz);
      roofLow.castShadow = true;
      group.add(roofLow);
      const roofTop = new THREE.Mesh(new THREE.ConeGeometry(4.8, 1.5, 4), darkSlate);
      roofTop.rotation.y = Math.PI / 4;
      roofTop.position.set(cx, 6.9, cz);
      roofTop.castShadow = true;
      group.add(roofTop);

      // Soft warm hanging paper lanterns under the eaves
      [[-4.2, 0], [4.2, 0], [0, -4.2], [0, 4.2]].forEach(([lx, lz]) => {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), paperGlow);
        lan.scale.set(0.85, 1.2, 0.85);
        lan.position.set(cx + lx, 3.65, cz + lz);
        group.add(lan);
      });

      // Center low wooden tea table + 2 facing garden benches
      placeGLB(group, colliders, swayingTrees, 'coffee_table', cx, cz, 0, 1.0, [0.95, 0.95], 0.36);
      placeGLB(group, colliders, swayingTrees, 'bench', cx, cz - 2.4, Math.PI, 1.0, [1.2, 0.5], 0.36);
      placeGLB(group, colliders, swayingTrees, 'bench', cx, cz + 2.4, 0, 1.0, [1.2, 0.5], 0.36);
      seats.push({ id: 'zen-bench-n', label: 'Tea Bench', x: cx, y: 0.70, z: cz - 2.35, rotY: 0 });
      seats.push({ id: 'zen-bench-s', label: 'Tea Bench', x: cx, y: 0.70, z: cz + 2.35, rotY: Math.PI });

      // Swaying Zen Bamboo Groves framing the 4 courtyard corners
      const bambooClusters = [[-16, -15], [16, -15], [-16, 15], [16, 15], [-18, -2], [-18, 4], [18, -10]];
      bambooClusters.forEach(([gx, gz], cIdx) => {
        const grove = new THREE.Group();
        grove.position.set(cx + gx, 0, cz + gz);
        for (let s = 0; s < 7; s++) {
          const h = 4.6 + ((s * 3 + cIdx) % 4) * 1.1;
          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, h, 8), bambooMat);
          stalk.position.set(Math.cos(s * 1.1) * 0.95, h / 2, Math.sin(s * 1.7) * 0.95);
          stalk.rotation.z = (Math.sin(s * 2.1) * 0.04);
          stalk.castShadow = true;
          grove.add(stalk);
        }
        grove.userData = { baseRotZ: 0, phase: cIdx * 0.9 };
        group.add(grove);
        swayingTrees.push(grove);
      });

      // Photoscanned Zen rock garden boulders & coastal ferns
      [[-8.2, -9.5, 0.4, 1.25], [8.5, 9.2, 2.2, 1.15], [-8.8, 9.4, 1.5, 0.95], [8.2, -9.2, 3.8, 1.0]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, r, sc);
      });
      [[-11.5, -10.5, 0.8, 1.75], [11.5, 10.5, 2.6, 1.75], [-11.5, 10.5, 1.9, 1.65], [11.5, -10.5, 3.9, 1.65]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'fern_02', cx + dx, cz + dz, r, sc);
      });
      addWayfindingMonolith(group, 'ZEN PAVILION', 'Bamboo Grove · Cedar Tea House', [cx + 12, 0, cz + 18.5], -0.4);
    } else if (type === 'lagoon') {
      // === SE ISLAND: MEDITERRANEAN INFINITY LAGOON (Resort Pools, White Linen Cabanas & Stone Arch!) ===
      const teakMat = makeMat(0xffffff, { ...cedarPBR, roughness: 0.65 });
      const stoneRim = makeMat(0xd5ccc0, { roughness: 0.72 });
      const linenMat = makeMat(0xf4efe6, { roughness: 0.88 });

      // Central teak boardwalk running between TWO serene turquoise resort infinity pools!
      addBox(group, 6.2, 0.28, 44, cx, 0.14, cz, teakMat, true, false);
      addBox(group, 44, 0.28, 5.2, cx, 0.14, cz, teakMat, true, false);

      [-12.2, 12.2].forEach((sideX) => {
        addBox(group, 17.6, 0.32, 15.6, cx + sideX, 0.16, cz - 10.5, stoneRim, true, true);
        const poolA = createPlanarReflectivePool(new THREE.PlaneGeometry(16.6, 14.6), [cx + sideX, 0.34, cz - 10.5], uTime, 0x3b8ea5);
        group.add(poolA);
        colliders.push({ minX: cx + sideX - 8.4, maxX: cx + sideX + 8.4, minZ: cz - 18.0, maxZ: cz - 3.0 });
      });

      // Warm limestone & linen coastal resort walkway arch framing the lagoon entrance
      const archStone = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.65, 14, 48, Math.PI), stoneRim);
      archStone.position.set(cx, 0.1, cz + 12);
      archStone.castShadow = true;
      group.add(archStone);
      const drapeMat = makeMat(0xf4efe6, { roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.82 });
      [-5.2, 5.2].forEach((sx) => {
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 5.4), drapeMat);
        sheet.position.set(cx + sx, 2.7, cz + 12);
        group.add(sheet);
      });

      // 2 Resort pergola sofa lounges with crisp white linen canopies (facing INWARD properly!)
      [-12.2, 12.2].forEach((dx, i) => {
        placeGLB(group, colliders, swayingTrees, 'pergola', cx + dx, cz + 11.5, 0, 1.0);
        addBox(group, 6.2, 0.08, 6.2, cx + dx, 3.65, cz + 11.5, linenMat, true, true);
        placeGLB(group, colliders, swayingTrees, 'coffee_table', cx + dx, cz + 11.5, 0, 1.0, [0.95, 0.95]);
        placeGLB(group, colliders, swayingTrees, 'lounge_sofa', cx + dx, cz + 9.15, Math.PI, 1.0, [1.3, 0.5]);
        placeGLB(group, colliders, swayingTrees, 'lounge_sofa', cx + dx, cz + 13.85, 0, 1.0, [1.3, 0.5]);
        seats.push({ id: `lagoon-sofa-n-${i}`, label: 'Cabana Sofa', x: cx + dx, y: 0.30, z: cz + 9.25, rotY: 0 });
        seats.push({ id: `lagoon-sofa-s-${i}`, label: 'Cabana Sofa', x: cx + dx, y: 0.30, z: cz + 13.75, rotY: Math.PI });
      });

      // Lush real photoscanned coastal ferns & natural stone boulders
      [[-20.5, -2.5, 0.5, 2.0], [20.5, -2.5, 2.2, 2.0], [-20.5, 19.5, 1.4, 1.9], [20.5, 19.5, 3.8, 1.9],
       [-4.2, 18.8, 0.9, 1.7], [4.2, 18.8, 2.8, 1.7]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'fern_02', cx + dx, cz + dz, r, sc);
      });
      [[-19.5, -19.5, 0.4, 1.35], [19.5, -19.5, 2.1, 1.35], [-4.5, -19.2, 3.1, 0.9], [4.5, -19.2, 0.7, 0.9]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, r, sc);
      });
      addWayfindingMonolith(group, 'INFINITY LAGOON', 'Resort Pools · Linen Cabanas', [cx - 10, 0, cz - 20.5], 0.35);
    } else if (type === 'crystal') {
      // === SW ISLAND: SUNSET ART GALLERY & SCULPTURE COURT (Modern Warm-Concrete Museum + Elevated Sunset Deck!) ===
      const concreteMat = makeMat(0x5d626a, { roughness: 0.78 });
      const travMat = makeMat(0xe2d8c8, { roughness: 0.58 });
      const bronzeMat = makeMat(0xb88b52, { roughness: 0.28, metalness: 0.88 });
      const hearthMat = makeMat(0x282b32, { roughness: 0.80 });
      const amberEmber = makeMat(0xff9b40, { emissive: 0xff7b29, emissiveIntensity: 1.8 });

      // Central warm stone courtyard fire hearth
      const pitBase = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.3, 0.44, 24), hearthMat);
      pitBase.position.set(cx, 0.22, cz - 2);
      pitBase.castShadow = true;
      group.add(pitBase);
      const embers = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.14, 20), amberEmber);
      embers.position.set(cx, 0.44, cz - 2);
      group.add(embers);
      colliders.push({ minX: cx - 2.2, maxX: cx + 2.2, minZ: cz - 4.2, maxZ: cz + 0.2 });

      // 6 Curated Modern Museum Sculptures (travertine plinths + brushed bronze/marble forms — ZERO neon!)
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.25;
        const rad = 11.2;
        const px = cx + Math.cos(ang) * rad;
        const pz = cz - 2 + Math.sin(ang) * rad;
        addBox(group, 1.8, 1.35, 1.8, px, 0.675, pz, travMat, true, true);
        let art: THREE.Mesh;
        if (i % 3 === 0) {
          art = new THREE.Mesh(new THREE.TorusKnotGeometry(0.62, 0.18, 48, 12), bronzeMat);
        } else if (i % 3 === 1) {
          art = new THREE.Mesh(new THREE.OctahedronGeometry(0.82, 0), travMat);
        } else {
          art = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.20, 14, 32), bronzeMat);
        }
        art.position.set(px, 2.35, pz);
        art.castShadow = true;
        group.add(art);
        animatedProps.push({ obj: art, kind: 'spin', speed: 0.22, axis: 'y' });
        colliders.push({ minX: px - 1.1, maxX: px + 1.1, minZ: pz - 1.1, maxZ: pz + 1.1 });
      }

      // Climbable Elevated Panoramic Sunset Lookout Deck (y = 2.4m!) + Walkable Ramp!
      const deckMat = makeMat(0xffffff, { ...cedarPBR, roughness: 0.65 });
      const railGlass = makeMat(0xaad0e0, { roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.28 });

      addBox(group, 19.0, 2.4, 10.0, cx, 1.2, cz + 16.0, concreteMat, true, true);
      addBox(group, 19.4, 0.14, 10.4, cx, 2.4, cz + 16.0, deckMat, true, false);
      addBox(group, 19.2, 0.95, 0.08, cx, 2.95, cz + 21.0, railGlass, false, false);
      addBox(group, 19.2, 0.08, 0.14, cx, 3.45, cz + 21.0, bronzeMat, false, true);
      addBox(group, 0.08, 0.95, 10.2, cx - 9.5, 2.95, cz + 16.0, railGlass, false, false);
      addBox(group, 0.14, 0.08, 10.2, cx - 9.5, 3.45, cz + 16.0, bronzeMat, false, true);
      const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.24, 5.4), deckMat);
      rampMesh.position.set(cx + 13.5, 1.15, cz + 15.0);
      rampMesh.rotation.z = Math.atan2(2.4, 8.0);
      rampMesh.receiveShadow = true;
      rampMesh.castShadow = true;
      group.add(rampMesh);

      [-4.5, 4.5].forEach((dx, i) => {
        placeGLB(group, colliders, swayingTrees, 'bench', cx + dx, cz + 18.2, Math.PI, 1.0, [1.2, 0.5], 2.44);
        seats.push({ id: `sunset-bench-${i}`, label: 'Sunset Bench', x: cx + dx, y: 2.78, z: cz + 18.2, rotY: 0 });
      });

      [[-5.5, -2], [5.5, -2]].forEach(([dx, dz], i) => {
        const glbRot = dx < 0 ? -Math.PI / 2 : Math.PI / 2;
        const avatarRot = dx < 0 ? Math.PI / 2 : -Math.PI / 2;
        placeGLB(group, colliders, swayingTrees, 'bench', cx + dx, cz + dz, glbRot, 1.0, [0.5, 1.2]);
        seats.push({ id: `crystal-pit-${i}`, label: 'Gallery Bench', x: cx + dx, y: 0.34, z: cz + dz, rotY: avatarRot });
      });

      [[-18.5, -14.5, 0.8, 1.3], [18.5, -14.5, 2.3, 1.3]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, r, sc);
      });
      [[-19.5, 4.5, 1.2, 1.8], [19.5, 4.5, 3.1, 1.8]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'potted_plant_02', cx + dx, cz + dz, r, sc);
      });
      addWayfindingMonolith(group, 'ART GALLERY', 'Sculpture Court · Sunset Deck', [cx + 12, 0, cz - 19], -0.4);
    } else if (type === 'party') {
      // === EAST OUTER WING (+168, 0): SOLARIS PARTY ARENA — CRAZY FESTIVAL GRAPHICS + SYNCED YOUTUBE PLAYLIST! ===
      const clubSteel = makeMat(0x111520, { roughness: 0.36, metalness: 0.88 });
      const ledColors = [0x22d3ee, 0xf472b6, 0xa855f7, 0xfbbf24, 0x34d399, 0xfb7185];

      // 1) Giant Pulsing 8×6 RGB LED Dance Floor Grid (48 animated glowing tiles!)
      const tileGeo = new THREE.BoxGeometry(2.1, 0.08, 2.1);
      for (let gx = 0; gx < 8; gx++) {
        for (let gz = 0; gz < 6; gz++) {
          const hex = ledColors[(gx + gz) % ledColors.length];
          const tMat = new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: 1.4,
            roughness: 0.14,
            metalness: 0.25,
            toneMapped: false,
          });
          tMat.userData = { procedural: true };
          const tile = new THREE.Mesh(tileGeo, tMat);
          tile.position.set(cx + (gx - 3.5) * 2.25, 0.05, cz + (gz - 2.5) * 2.25 + 2.0);
          tile.userData = { procedural: true };
          group.add(tile);
          animatedProps.push({ obj: tile, kind: 'partyTile', speed: 2.2 + ((gx * 3 + gz) % 4) * 0.45, phase: gx * 0.55 + gz * 0.72 });
        }
      }

      // 2) Colossal Dual Curved Festival Truss Archways overhead + Neon Ribs
      [-6.5, 6.5].forEach((off, idx) => {
        const truss = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.38, 10, 48, Math.PI), clubSteel);
        truss.position.set(cx, 0.2, cz + off);
        truss.castShadow = true;
        group.add(truss);
        const ribCol = idx === 0 ? 0xf472b6 : 0x22d3ee;
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(13.08, 0.10, 8, 48, Math.PI),
          makeMat(ribCol, { emissive: ribCol, emissiveIntensity: 2.8, toneMapped: false })
        );
        rib.position.set(cx, 0.2, cz + off);
        group.add(rib);
      });

      // 3) Giant Spinning Faceted Disco / Crystal Mirror Ball + Orbiting Neon Halo Ring!
      const discoBall = new THREE.Mesh(
        new THREE.IcosahedronGeometry(2.1, 1),
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          metalness: 0.96,
          roughness: 0.06,
          clearcoat: 1.0,
          emissive: 0xa855f7,
          emissiveIntensity: 0.55,
        })
      );
      discoBall.position.set(cx, 9.8, cz + 2.0);
      group.add(discoBall);
      animatedProps.push({ obj: discoBall, kind: 'spin', speed: 0.85, axis: 'y' });
      animatedProps.push({ obj: discoBall, kind: 'bob', speed: 1.6, baseY: 9.8, amp: 0.35 });

      const discoHalo = new THREE.Mesh(
        new THREE.TorusGeometry(3.4, 0.10, 10, 48),
        makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 3.0, toneMapped: false })
      );
      discoHalo.position.set(cx, 9.8, cz + 2.0);
      discoHalo.rotation.x = Math.PI / 2 - 0.25;
      group.add(discoHalo);
      animatedProps.push({ obj: discoHalo, kind: 'spin', speed: -1.1, axis: 'z' });

      // 4) 12 Volumetric Sweeping Concert Laser Cones (6 down-stage + 6 sky-sweeping stadium beams!)
      const laserDownGeo = new THREE.ConeGeometry(3.2, 16.5, 20, 1, true);
      laserDownGeo.translate(0, -8.25, 0);
      for (let i = 0; i < 6; i++) {
        const lCol = ledColors[i % ledColors.length];
        const lMat = new THREE.MeshBasicMaterial({
          color: lCol,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const beam = new THREE.Mesh(laserDownGeo, lMat);
        beam.position.set(cx + (i - 2.5) * 3.8, 12.6, cz - 7.5 + (i % 2) * 5.0);
        group.add(beam);
        animatedProps.push({ obj: beam, kind: 'sweep', speed: 1.3 + i * 0.22, amp: 0.68, phase: i * 1.05 });
      }

      const laserSkyGeo = new THREE.ConeGeometry(1.8, 28.0, 14, 1, true);
      laserSkyGeo.translate(0, 14.0, 0);
      [[-10.5, -13.5], [10.5, -13.5], [-13.5, 2.0], [13.5, 2.0], [-10.5, 11.5], [10.5, 11.5]].forEach(([tx, tz], i) => {
        const lCol = ledColors[(i + 1) % ledColors.length];
        const beam = new THREE.Mesh(
          laserSkyGeo,
          new THREE.MeshBasicMaterial({
            color: lCol,
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        beam.position.set(cx + tx, 9.2, cz + tz);
        group.add(beam);
        animatedProps.push({ obj: beam, kind: 'sweep', speed: 1.0 + i * 0.18, amp: 0.52, phase: i * 1.25 });
      });

      // 4B) 4 Towering Stadium Truss Lighting Towers + RGB Par-Can Light Rigs!
      [[-11.0, -13.5], [11.0, -13.5], [-11.0, 12.0], [11.0, 12.0]].forEach(([tx, tz], idx) => {
        addBox(group, 0.85, 10.0, 0.85, cx + tx, 5.0, cz + tz, clubSteel, true, true);
        addBox(group, 2.2, 0.35, 2.2, cx + tx, 10.1, cz + tz, clubSteel, false, true);
        const capCol = ledColors[idx % ledColors.length];
        addBox(group, 1.9, 0.25, 1.9, cx + tx, 10.35, cz + tz, makeMat(capCol, { emissive: capCol, emissiveIntensity: 3.2, toneMapped: false }));
        colliders.push({ minX: cx + tx - 0.65, maxX: cx + tx + 0.65, minZ: cz + tz - 0.65, maxZ: cz + tz + 0.65 });
      });

      // 4C) 4 Real Dynamic Flashing Concert PointLights illuminating dancers & DJ booth!
      const concertLightColors = [0x22d3ee, 0xf472b6, 0xa855f7, 0xfbbf24];
      concertLightColors.forEach((hex, idx) => {
        const pl = new THREE.PointLight(hex, 28, 36, 1.4);
        const a = (idx / 4) * Math.PI * 2;
        pl.position.set(cx + Math.cos(a) * 8.5, 6.8, cz + Math.sin(a) * 7.5);
        group.add(pl);
        animatedProps.push({ obj: pl, kind: 'concertLight', speed: 2.8 + idx * 0.9, amp: 24, phase: idx * 1.6 });
      });

      // 4D) 24 Rising Pyrotechnic Cold-Spark Fountains lining the mainstage front edge!
      const sparkGeo = new THREE.SphereGeometry(0.14, 6, 6);
      for (let i = 0; i < 24; i++) {
        const isGold = i % 2 === 0;
        const spark = new THREE.Mesh(
          sparkGeo,
          makeMat(isGold ? 0xffe49a : 0x7dd3fc, {
            emissive: isGold ? 0xffb347 : 0x22d3ee,
            emissiveIntensity: 3.4,
            toneMapped: false,
          })
        );
        const sx = cx + (i - 11.5) * 0.64;
        spark.position.set(sx, 1.0, cz - 11.4);
        group.add(spark);
        animatedProps.push({ obj: spark, kind: 'spark', speed: 3.2 + (i % 5) * 0.4, baseY: 1.0, amp: 4.8, phase: i * 0.45 });
      }

      // 4E) Glowing Neon Crowd Barrier Rail framing the dance floor sides
      [-10.2, 10.2].forEach((bx, idx) => {
        const cHex = idx === 0 ? 0x22d3ee : 0xf472b6;
        addBox(group, 0.14, 0.12, 14.2, cx + bx, 0.95, cz + 2.0, makeMat(cHex, { emissive: cHex, emissiveIntensity: 2.6, toneMapped: false }));
      });

      // 5) Elevated Festival DJ Stage + 15-Bar Animated LED Equalizer Wall + Subwoofer Towers!
      addBox(group, 15.0, 0.9, 5.2, cx, 0.45, cz - 14.5, clubSteel, true, true);
      addBox(group, 15.2, 0.10, 0.10, cx, 0.92, cz - 11.9, makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 3.0, toneMapped: false }));
      // Glowing DJ Booth Deck
      addBox(group, 4.6, 1.15, 1.4, cx, 1.47, cz - 13.6, clubSteel, true, true);
      addBox(group, 4.6, 0.12, 0.10, cx, 2.02, cz - 12.9, makeMat(0xf472b6, { emissive: 0xec4899, emissiveIntensity: 3.0, toneMapped: false }));
      colliders.push({ minX: cx - 7.7, maxX: cx + 7.7, minZ: cz - 17.2, maxZ: cz - 11.8 });

      // Twin subwoofer speaker stacks flanking the DJ booth
      [-6.2, 6.2].forEach((sx) => {
        addBox(group, 2.2, 4.6, 1.8, cx + sx, 3.2, cz - 14.8, clubSteel, true, true);
        [2.0, 3.8].forEach((sy) => {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.68, 0.09, 10, 24),
            makeMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 2.2, toneMapped: false })
          );
          ring.position.set(cx + sx, sy, cz - 13.86);
          group.add(ring);
          animatedProps.push({ obj: ring, kind: 'pulse', speed: 4.2, amp: 0.08, phase: sx });
        });
      });

      // Massive 15-bar live pulsing LED Equalizer Backdrop Wall
      for (let b = -7; b <= 7; b++) {
        const bh = 2.6 + ((Math.abs(b) * 7) % 4) * 0.9;
        const bc = ledColors[Math.abs(b) % ledColors.length];
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, bh, 0.22),
          makeMat(bc, { emissive: bc, emissiveIntensity: 2.5, toneMapped: false })
        );
        bar.position.set(cx + b * 0.95, 1.6 + bh / 2, cz - 17.0);
        group.add(bar);
        animatedProps.push({ obj: bar, kind: 'pulse', speed: 3.5 + (Math.abs(b) % 5) * 0.7, amp: 0.42, phase: b * 0.55 });
      }

      // 6) VIP Lounge Sofa Cabanas overlooking the dance floor (properly facing INWARD!)
      [[-15.5, 2.0], [15.5, 2.0]].forEach(([dx, dz], i) => {
        placeGLB(group, colliders, swayingTrees, 'coffee_table', cx + dx, cz + dz, 0, 1.0, [0.95, 0.95]);
        placeGLB(group, colliders, swayingTrees, 'lounge_sofa', cx + dx, cz + dz - 2.35, Math.PI, 1.0, [1.3, 0.5]);
        placeGLB(group, colliders, swayingTrees, 'lounge_sofa', cx + dx, cz + dz + 2.35, 0, 1.0, [1.3, 0.5]);
        seats.push({ id: `party-sofa-n-${i}`, label: 'VIP Sofa', x: cx + dx, y: 0.30, z: cz + dz - 2.25, rotY: 0 });
        seats.push({ id: `party-sofa-s-${i}`, label: 'VIP Sofa', x: cx + dx, y: 0.30, z: cz + dz + 2.25, rotY: Math.PI });
      });

      [[-19, -18], [19, -18], [-19, 18], [19, 18]].forEach(([dx, dz]) => {
        placeScanProp(group, 'potted_plant_02', cx + dx, cz + dz, dx * 0.2, 1.85);
      });
      addWayfindingMonolith(group, 'SOLARIS PARTY', 'Live Playlist · LED Dance Floor · VIP', [cx - 13, 0, cz + 17.5], 0.45);
    } else if (type === 'aurora') {
      // === WEST OUTER WING (-168, 0): REDWOOD OVERLOOK (Natural Forest Sanctuary & Timber Sky Deck!) ===
      const deckMat = makeMat(0xffffff, { ...cedarPBR, roughness: 0.65 });
      const stoneMat = makeMat(0x4b4a46, { roughness: 0.84 });
      const barkMat = makeMat(0x523724, { roughness: 0.92 });
      const pineA = makeMat(0x2d5034, { roughness: 0.82 });
      const pineB = makeMat(0x3a643d, { roughness: 0.80 });
      injectSSSAndFresnelRim(pineA, { sssColor: 0x76b86a, sssStrength: 0.25, rimColor: 0xffe0b0, rimStrength: 0.20, rimPower: 3.0, cacheKey: 'redwood-a' });
      injectSSSAndFresnelRim(pineB, { sssColor: 0x8ad169, sssStrength: 0.28, rimColor: 0xffe0b0, rimStrength: 0.22, rimPower: 3.0, cacheKey: 'redwood-b' });
      const railGlass = makeMat(0xaad0e0, { roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.26 });
      const bronze = makeMat(0xb8925a, { roughness: 0.3, metalness: 0.9 });

      // Natural forest spring mirror pool with stone rim
      const lagoonRim = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.2, 0.28, 48), stoneMat);
      lagoonRim.position.set(cx + 4.0, 0.14, cz);
      lagoonRim.receiveShadow = true;
      group.add(lagoonRim);
      const springPool = createPlanarReflectivePool(new THREE.CircleGeometry(8.9, 48), [cx + 4.0, 0.30, cz], uTime, 0x3b766c);
      group.add(springPool);
      colliders.push({ minX: cx - 4.9, maxX: cx + 12.9, minZ: cz - 8.9, maxZ: cz + 8.9 });

      // Towering coastal Redwood / Cedar pines around the forest perimeter (zero neon!)
      const redwoodSpots: Array<[number, number, number]> = [
        [15.5, -13.5, 1.15], [16.5, 13.0, 1.25], [-1.0, -16.8, 1.05], [-1.5, 16.8, 1.10],
        [18.5, -2.5, 0.98], [-12.5, -16.0, 1.20], [-12.5, 16.0, 1.18],
      ];
      redwoodSpots.forEach(([rx, rz, sc], idx) => {
        const tree = new THREE.Group();
        tree.position.set(cx + rx, 0, cz + rz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * sc, 0.52 * sc, 6.2 * sc, 10), barkMat);
        trunk.position.y = 3.1 * sc;
        trunk.castShadow = true;
        tree.add(trunk);
        [0, 1, 2].forEach((tier) => {
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry((2.8 - tier * 0.65) * sc, (3.8 - tier * 0.4) * sc, 9),
            tier % 2 === 0 ? pineA : pineB
          );
          cone.position.y = (5.2 + tier * 2.1) * sc;
          cone.castShadow = true;
          tree.add(cone);
        });
        tree.userData = { baseRotZ: 0, phase: idx * 0.8 };
        group.add(tree);
        swayingTrees.push(tree);
        colliders.push({ minX: cx + rx - 0.8, maxX: cx + rx + 0.8, minZ: cz + rz - 0.8, maxZ: cz + rz + 0.8 });
      });

      // Elevated Rustic Timber Forest Overlook Balcony (y = 2.0m!) with walkable ramp & benches
      addBox(group, 10.0, 2.0, 15.0, cx - 15.0, 1.0, cz, stoneMat, true, true);
      addBox(group, 10.4, 0.12, 15.4, cx - 15.0, 2.0, cz, deckMat, true, false);
      addBox(group, 0.08, 0.95, 15.0, cx - 20.0, 2.55, cz, railGlass, false, false);
      addBox(group, 0.14, 0.08, 15.0, cx - 20.0, 3.05, cz, bronze, false, true);
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.22, 6.0), deckMat);
      ramp.position.set(cx - 6.0, 0.95, cz);
      ramp.rotation.z = -Math.atan2(2.0, 8.0);
      ramp.receiveShadow = true;
      ramp.castShadow = true;
      group.add(ramp);
      placeGLB(group, colliders, swayingTrees, 'pergola', cx - 15.0, cz, Math.PI / 2, 1.0, undefined, 2.04);

      [-4.0, 4.0].forEach((dz, i) => {
        placeGLB(group, colliders, swayingTrees, 'bench', cx - 16.5, cz + dz, Math.PI / 2, 1.0, [0.5, 1.2], 2.04);
        seats.push({ id: `aurora-bench-${i}`, label: 'Overlook Bench', x: cx - 16.5, y: 2.38, z: cz + dz, rotY: -Math.PI / 2 });
      });

      // Natural forest floor: photoscanned coastal ferns & mossy rock outcrops
      [[14.2, -10.5, 0.4, 2.0], [14.2, 10.5, 2.3, 2.0], [-4.5, -13.5, 1.1, 1.9], [-4.5, 13.5, 3.6, 1.9],
       [4.0, -13.2, 0.8, 1.7], [4.0, 13.2, 2.9, 1.7]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'fern_02', cx + dx, cz + dz, r, sc);
      });
      [[13.5, -16.8, 0.6, 1.35], [13.5, 16.8, 2.8, 1.35], [-8.5, -15.5, 1.5, 1.1], [-8.5, 15.5, 3.2, 1.1]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, r, sc);
      });
      addWayfindingMonolith(group, 'REDWOOD DECK', 'Pine Sanctuary · Forest Spring', [cx + 15.5, 0, cz - 19], -0.4);
    }
  }

  // --- Living Garden Animals (bunnies, pups, ducks, butterflies) & Swimming Koi Fish ---
  const critters = populateGardenAndPonds(group, 0, ISLAND_SPACING);

  // --- GPU Instancing: ~760 coastal flora, shrubs, river stones & glowing pond lilies in just 5 draw calls! ---
  addInstancedCoastalFlora(group, meadowPBR, concPBR);

  // --- All 12 Walkable Ocean Bridges matching the 1 + 4 + 8 branching blueprint! ---
  for (const { br, hits } of bridgeHits) {
    addOceanBridge(group, colliders, swayingTrees, br, hits, bridgeCedarMat);
  }

  return { group, colliders, stageScreenMesh, animatedWater, swayingTrees, critters, seats, animatedProps };
}

/**
 * Populates all 5 islands with GPU-instanced coastal ornamental shrubs, sea-reed tufts,
 * rounded architectural river stones, lotus pads, and HDR-tipped lily blossoms.
 * Uses THREE.InstancedMesh (1 draw call per mesh type) + PBR maps + SSS & Fresnel Rim!
 */
function addInstancedCoastalFlora(
  group: THREE.Group,
  meadowPBR: ReturnType<typeof getMeadowPBR>,
  concPBR: ReturnType<typeof getConcretePBR>
) {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Deterministic pseudo-random helper so every visitor sees identical landscaping
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 1) Coastal Shrubs with backlit Subsurface Scattering & Fresnel Rim (90 instances, 1 draw call)
  const shrubGeo = ensureAOChannel(new THREE.IcosahedronGeometry(0.68, 2));
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
    normalMap: meadowPBR.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    aoMap: meadowPBR.aoMap,
    aoMapIntensity: 0.55,
  });
  injectSSSAndFresnelRim(shrubMat, {
    sssColor: 0x99d96f,
    sssStrength: 0.42,
    rimColor: 0xffe0a6,
    rimStrength: 0.44,
    rimPower: 2.8,
    cacheKey: 'instanced-shrub-sss',
  });
  const shrubPositions: Array<[number, number, number]> = [];
  for (const isl of CAMPUS_ISLANDS) {
    const countPerIsl = isl.type === 'outdoor' ? 28 : 14;
    for (let i = 0; i < countPerIsl; i++) {
      const side = Math.floor(rand() * 4);
      const t = (rand() - 0.5) * 44;
      const edge = 23.0 + rand() * 1.4;
      let px = isl.cx;
      let pz = isl.cz;
      if (side === 0) { px += t; pz -= edge; }
      else if (side === 1) { px += t; pz += edge; }
      else if (side === 2) { px -= edge; pz += t; }
      else { px += edge; pz += t; }
      // Keep bridge doorways completely clear
      if (Math.abs(px - isl.cx) < 5.6 || Math.abs(pz - isl.cz) < 5.6) continue;
      shrubPositions.push([px, 0.34, pz]);
    }
  }
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubPositions.length);
  shrubs.castShadow = true;
  shrubs.receiveShadow = true;
  const greens = [0x4c7c49, 0x5c8c50, 0x6c9956, 0x3e6b40, 0x769f5c];
  shrubPositions.forEach(([x, y, z], i) => {
    const sx = 0.72 + rand() * 0.65;
    const sy = 0.52 + rand() * 0.38;
    dummy.position.set(x, y * sy, z);
    dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
    dummy.scale.set(sx, sy, sx * (0.85 + rand() * 0.3));
    dummy.updateMatrix();
    shrubs.setMatrixAt(i, dummy.matrix);
    color.setHex(greens[Math.floor(rand() * greens.length)]);
    shrubs.setColorAt(i, color);
  });
  shrubs.instanceMatrix.needsUpdate = true;
  if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
  group.add(shrubs);

  // 2) Soft flowering coastal herb/wildflower mounds ONLY in the green Outdoor Gardens meadow (ZERO spikes on stone!)
  const flowerGeo = new THREE.DodecahedronGeometry(0.19, 1);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
  });
  injectSSSAndFresnelRim(flowerMat, {
    sssColor: 0xffd2e0,
    sssStrength: 0.25,
    rimColor: 0xffe8c2,
    rimStrength: 0.20,
    rimPower: 3.0,
    cacheKey: 'instanced-garden-flower',
  });
  const gardenIsl = CAMPUS_ISLANDS.find((i) => i.type === 'outdoor')!;
  const flowerCount = 150;
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const bloomCols = [0xf7a8b8, 0xffe08a, 0xcab8ff, 0x90d8a8, 0xffd2a8, 0xf4f0e8];
  let fi = 0;
  for (let i = 0; i < flowerCount; i++) {
    const px = gardenIsl.cx + (rand() - 0.5) * 44;
    const pz = gardenIsl.cz + (rand() - 0.5) * 44;
    if (Math.abs(px - gardenIsl.cx) < 3.0 || Math.abs(pz - gardenIsl.cz) < 3.0) continue;
    const inP1 = Math.abs(px - (gardenIsl.cx - 11.5)) < 7.6 && Math.abs(pz - (gardenIsl.cz - 11.5)) < 7.6;
    const inP2 = Math.abs(px - (gardenIsl.cx + 11.5)) < 7.6 && Math.abs(pz - (gardenIsl.cz + 11.5)) < 7.6;
    if (inP1 || inP2) continue;
    dummy.position.set(px, 0.09, pz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    const sc = 0.65 + rand() * 0.68;
    dummy.scale.set(sc * 1.1, sc * 0.65, sc);
    dummy.updateMatrix();
    flowers.setMatrixAt(fi, dummy.matrix);
    color.setHex(bloomCols[Math.floor(rand() * bloomCols.length)]);
    flowers.setColorAt(fi, color);
    fi++;
  }
  flowers.count = fi;
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  group.add(flowers);

  // 3) Smooth PBR River Stones / Decorative Border Pebbles (220 instances, 1 draw call)
  const stoneGeo = ensureAOChannel(new THREE.DodecahedronGeometry(0.26, 1));
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.04,
    normalMap: concPBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    aoMap: concPBR.aoMap,
  });
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, 220);
  stones.receiveShadow = true;
  stones.castShadow = true;
  let si = 0;
  for (let i = 0; i < 220; i++) {
    const isl = CAMPUS_ISLANDS[i % CAMPUS_ISLANDS.length];
    const side = i % 4;
    const t = (rand() - 0.5) * 44;
    const edge = 23.6 + rand() * 1.1;
    let px = isl.cx;
    let pz = isl.cz;
    if (side === 0) { px += t; pz -= edge; }
    else if (side === 1) { px += t; pz += edge; }
    else if (side === 2) { px -= edge; pz += t; }
    else { px += edge; pz += t; }
    if (Math.abs(px - isl.cx) < 4.5 || Math.abs(pz - isl.cz) < 4.5) continue;
    dummy.position.set(px, 0.07, pz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
    dummy.scale.set(0.8 + rand() * 0.9, 0.35 + rand() * 0.25, 0.7 + rand() * 0.9);
    dummy.updateMatrix();
    stones.setMatrixAt(si, dummy.matrix);
    const tone = 0.62 + rand() * 0.3;
    color.setRGB(tone, tone * 0.97, tone * 0.92);
    stones.setColorAt(si, color);
    si++;
  }
  stones.count = si;
  stones.instanceMatrix.needsUpdate = true;
  if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
  group.add(stones);

  // 4 & 5) Outdoor Gardens Planar-Reflection Pond Lotus Pads & Softly Glowing Lily Blossoms (2 draw calls)
  const outIsl = CAMPUS_ISLANDS.find((i) => i.type === 'outdoor')!;
  const padGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.03, 14, 1, false, 0.25, Math.PI * 1.88);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3b7d4c, roughness: 0.48, metalness: 0.02 });
  injectSSSAndFresnelRim(padMat, {
    sssColor: 0x7bd47a,
    sssStrength: 0.36,
    rimColor: 0xdff7d4,
    rimStrength: 0.28,
    rimPower: 3.0,
    cacheKey: 'instanced-lotus-pad',
  });
  const bloomGeo = new THREE.DodecahedronGeometry(0.14, 0);
  const bloomMat = new THREE.MeshStandardMaterial({
    color: 0xffd2dc,
    emissive: 0xffa8bf,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });

  const padTotal = 44;
  const pads = new THREE.InstancedMesh(padGeo, padMat, padTotal);
  const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, 18);
  let pi = 0;
  let bi = 0;
  [[-11.5, -11.5], [11.5, 11.5]].forEach(([dx, dz]) => {
    for (let k = 0; k < 22; k++) {
      const lx = outIsl.cx + dx + (rand() - 0.5) * 9.8;
      const lz = outIsl.cz + dz + (rand() - 0.5) * 9.8;
      const sc = 0.72 + rand() * 0.78;
      dummy.position.set(lx, 0.285, lz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(sc, 1, sc);
      dummy.updateMatrix();
      pads.setMatrixAt(pi++, dummy.matrix);
      if (bi < 18 && k % 2 === 0) {
        dummy.position.set(lx, 0.34, lz);
        dummy.scale.set(1, 0.75, 1);
        dummy.updateMatrix();
        blooms.setMatrixAt(bi++, dummy.matrix);
      }
    }
  });
  pads.count = pi;
  blooms.count = bi;
  pads.instanceMatrix.needsUpdate = true;
  blooms.instanceMatrix.needsUpdate = true;
  group.add(pads);
  group.add(blooms);
}
