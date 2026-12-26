import * as THREE from 'three';
import { loadModel, loadScanModel, type ModelName, type ScanModelName } from '@/world/assetLoader';
import {
  getTravertinePBR,
  getCedarPBR,
  getMeadowPBR,
  getConcretePBR,
  applyPhotoscannedPBR,
  ensureAOChannel,
} from '@/world/pbrTextures';
import { createPlanarReflectivePool, createVolumetricSunShafts, injectSSSAndFresnelRim } from '@/world/shaders';
import { populateGardenAndPonds, type AnimatedCritter } from '@/components/3d/GardenLife';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface IslandDef {
  id: string;
  name: string;
  type: 'plaza' | 'lounge' | 'conference' | 'hub' | 'outdoor' | 'observatory' | 'arcade' | 'lagoon' | 'crystal' | 'party' | 'aurora';
  cx: number;
  cz: number;
  openings: { n?: boolean; s?: boolean; e?: boolean; w?: boolean };
}

export const ISLAND_HALF = 26;
export const ISLAND_SPACING = 84; // 84 - 52 = 32m ocean bridge span
export const BRIDGE_HALF_WIDTH = 3.8; // 7.6m wide walkable promenade bridge

export const CAMPUS_ISLANDS: IslandDef[] = [
  // Original 5 core islands (with ALL bridge doorways seamlessly open!)
  { id: 'region-plaza-1', name: 'Welcome Plaza', type: 'plaza', cx: 0, cz: 0, openings: { n: true, s: true, e: true, w: true } },
  { id: 'region-conference-1', name: 'Conference Center', type: 'conference', cx: 0, cz: -ISLAND_SPACING, openings: { s: true, e: true, w: true } },
  { id: 'region-lounge-1', name: 'Networking Lounge', type: 'lounge', cx: ISLAND_SPACING, cz: 0, openings: { w: true, n: true, s: true, e: true } },
  { id: 'region-hub-1', name: 'Innovation Hub', type: 'hub', cx: -ISLAND_SPACING, cz: 0, openings: { e: true, n: true, s: true, w: true } },
  { id: 'region-outdoor-1', name: 'Outdoor Gardens', type: 'outdoor', cx: 0, cz: ISLAND_SPACING, openings: { n: true, e: true, w: true } },
  // 4 corner islands
  { id: 'region-observatory-1', name: 'Sky Observatory', type: 'observatory', cx: ISLAND_SPACING, cz: -ISLAND_SPACING, openings: { s: true, w: true } },
  { id: 'region-arcade-1', name: 'Neon Cyber Arcade', type: 'arcade', cx: -ISLAND_SPACING, cz: -ISLAND_SPACING, openings: { s: true, e: true } },
  { id: 'region-lagoon-1', name: 'Infinity Lagoon', type: 'lagoon', cx: ISLAND_SPACING, cz: ISLAND_SPACING, openings: { n: true, w: true } },
  { id: 'region-crystal-1', name: 'Crystal Sunset Deck', type: 'crystal', cx: -ISLAND_SPACING, cz: ISLAND_SPACING, openings: { n: true, e: true } },
  // 2 NEW extended outer wing islands! (11 total islands, 14 ocean bridges!)
  { id: 'region-party-1', name: 'Solaris Party Arena', type: 'party', cx: ISLAND_SPACING * 2, cz: 0, openings: { w: true } },
  { id: 'region-aurora-1', name: 'Aurora Sky Garden', type: 'aurora', cx: -ISLAND_SPACING * 2, cz: 0, openings: { e: true } },
];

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
  kind: 'spin' | 'bob' | 'pulse' | 'sweep' | 'partyTile';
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
 * Adds a glass balustrade with real open doorways where ocean bridges connect.
 */
function addIslandBalustrade(
  group: THREE.Group,
  colliders: ColliderBox[],
  cx: number,
  cz: number,
  half: number,
  openings: IslandDef['openings']
) {
  const curbMat = makeMat(0x282c33, { roughness: 0.65, metalness: 0.15 });
  const glassMat = makeMat(0xaad0e0, { roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.24 });
  const railMat = makeMat(0xb8925a, { roughness: 0.3, metalness: 0.9 });
  const skirtMat = makeMat(0x3a3731, { roughness: 0.85 });

  const span = half * 2;
  // Thick stone foundation dropping into the ocean below
  addBox(group, span + 1.2, 3.6, span + 1.2, cx, -1.82, cz, skirtMat, false, false);

  const gap = BRIDGE_HALF_WIDTH + 0.15;

  function buildEdge(axis: 'x' | 'z', side: -1 | 1, isOpen: boolean) {
    const segs: Array<[number, number]> = isOpen
      ? [[-half, -gap], [gap, half]]
      : [[-half, half]];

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

  buildEdge('x', -1, !!openings.n);
  buildEdge('x', 1, !!openings.s);
  buildEdge('z', -1, !!openings.w);
  buildEdge('z', 1, !!openings.e);
}

/**
 * Builds a sleek ocean promenade bridge linking two adjacent islands with
 * smoked cedar decking, glass balustrades, bronze rails, support piers, and warm bollards.
 */
function addOceanBridge(
  group: THREE.Group,
  colliders: ColliderBox[],
  swayingTrees: THREE.Object3D[],
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  deckMat: THREE.Material
) {
  const isNS = Math.abs(toZ - fromZ) > Math.abs(toX - fromX);
  const midX = (fromX + toX) / 2;
  const midZ = (fromZ + toZ) / 2;
  const length = isNS ? Math.abs(toZ - fromZ) : Math.abs(toX - fromX);
  const width = BRIDGE_HALF_WIDTH * 2;

  const steelMat = makeMat(0x23272e, { roughness: 0.4, metalness: 0.85 });
  const glassMat = makeMat(0xaad0e0, { roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.25 });
  const railMat = makeMat(0xb8925a, { roughness: 0.3, metalness: 0.9 });

  if (isNS) {
    // Deck & structural steel underside beam
    addBox(group, width, 0.16, length + 0.8, midX, -0.05, midZ, deckMat, true, false);
    addBox(group, width + 0.4, 0.34, length + 0.6, midX, -0.28, midZ, steelMat, false, true);
    // Side glass rails + bronze handrails
    [-1, 1].forEach((s) => {
      const rx = midX + s * BRIDGE_HALF_WIDTH;
      addBox(group, 0.06, 0.95, length, rx, 0.56, midZ, glassMat, false, false);
      addBox(group, 0.11, 0.06, length, rx, 1.06, midZ, railMat, false, true);
      colliders.push({
        minX: rx - 0.35,
        maxX: rx + 0.35,
        minZ: midZ - length / 2,
        maxZ: midZ + length / 2,
      });
    });
    // Support piers dipping into ocean + warm bridge bollards
    [-0.3, 0, 0.3].forEach((t) => {
      const pz = midZ + t * length;
      [-1, 1].forEach((s) => {
        const px = midX + s * (BRIDGE_HALF_WIDTH - 0.4);
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 3.6, 14), steelMat);
        pier.position.set(px, -2.0, pz);
        pier.userData = { procedural: true };
        group.add(pier);
        placeGLB(group, colliders, swayingTrees, 'lantern', midX + s * (BRIDGE_HALF_WIDTH - 0.45), pz, 0, 0.92);
      });
    });
  } else {
    addBox(group, length + 0.8, 0.16, width, midX, -0.05, midZ, deckMat, true, false);
    addBox(group, length + 0.6, 0.34, width + 0.4, midX, -0.28, midZ, steelMat, false, true);
    [-1, 1].forEach((s) => {
      const rz = midZ + s * BRIDGE_HALF_WIDTH;
      addBox(group, length, 0.95, 0.06, midX, 0.56, rz, glassMat, false, false);
      addBox(group, length, 0.06, 0.11, midX, 1.06, rz, railMat, false, true);
      colliders.push({
        minX: midX - length / 2,
        maxX: midX + length / 2,
        minZ: rz - 0.35,
        maxZ: rz + 0.35,
      });
    });
    [-0.3, 0, 0.3].forEach((t) => {
      const px = midX + t * length;
      [-1, 1].forEach((s) => {
        const pz = midZ + s * (BRIDGE_HALF_WIDTH - 0.4);
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 3.6, 14), steelMat);
        pier.position.set(px, -2.0, pz);
        pier.userData = { procedural: true };
        group.add(pier);
        placeGLB(group, colliders, swayingTrees, 'lantern', px, midZ + s * (BRIDGE_HALF_WIDTH - 0.45), 0, 0.92);
      });
    });
  }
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
  // Welcome Plaza Rotunda (0, 0)
  if (Math.hypot(x, z) <= 30) {
    const dRot = Math.hypot(x, z + 2);
    if (dRot <= 10.7) return 0.50;
    if (dRot <= 11.35) return 0.28;
    return 0;
  }
  // Sky Conservatory (+84, 0)
  const lx = x - ISLAND_SPACING;
  if (Math.abs(lx) <= 28 && Math.abs(z) <= 28) {
    if (Math.abs(lx) <= 9.8 && z >= -11.0 && z <= 3.0) return 0.42;
    return 0;
  }
  // Conference Amphitheater (0, -84)
  const cz = z + ISLAND_SPACING;
  if (Math.abs(x) <= 28 && Math.abs(cz) <= 28) {
    if (Math.abs(x) <= 11.0) {
      for (let row = 1; row < 4; row++) {
        if (Math.abs(cz - row * 3.0) <= 1.45) return row * 0.12;
      }
    }
    return 0;
  }
  // Outdoor Gardens (0, +84)
  const oz = z - ISLAND_SPACING;
  if (Math.abs(x) <= 28 && Math.abs(oz) <= 28) {
    if (Math.abs(x) <= 2.2 || Math.abs(oz) <= 2.2) return 0.08;
    return 0;
  }
  // Sky Observatory (+84, -84) — elevated central celestial ring plinth
  const obx = x - ISLAND_SPACING;
  const obz = z + ISLAND_SPACING;
  if (Math.abs(obx) <= 28 && Math.abs(obz) <= 28) {
    if (Math.hypot(obx, obz) <= 13.0) return 0.36;
    return 0;
  }
  // Crystal Sunset Deck (-84, +84) — climbable ramp & elevated panoramic lookout deck (y = 2.4m!)
  const crx = x + ISLAND_SPACING;
  const crz = z - ISLAND_SPACING;
  if (Math.abs(crx) <= 28 && Math.abs(crz) <= 28) {
    // South lookout deck platform: x in [-10..10], z in [11..21]
    if (Math.abs(crx) <= 9.5 && crz >= 11.0 && crz <= 21.0) return 2.4;
    // Smooth walkable east ramp climbing from x=16.5 (y=0) up to x=9.5 (y=2.4)
    if (crx > 9.5 && crx <= 17.5 && crz >= 12.2 && crz <= 17.8) {
      const t = Math.max(0, Math.min(1, (17.5 - crx) / 8.0));
      return t * 2.4;
    }
    return 0;
  }
  // Aurora Sky Garden (-168, 0) — elevated panoramic viewing balcony (y = 2.0m!) & walkable ramp
  const aux = x + ISLAND_SPACING * 2;
  if (Math.abs(aux) <= 28 && Math.abs(z) <= 28) {
    if (aux >= -20.0 && aux <= -10.0 && Math.abs(z) <= 7.5) return 2.0;
    if (aux > -10.0 && aux <= -2.0 && Math.abs(z) <= 3.0) {
      return Math.max(0, Math.min(1, (-2.0 - aux) / 8.0)) * 2.0;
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
  // Upgrade ocean bridge decks to real photoscanned weathered cedar planking
  applyPhotoscannedPBR(bridgeCedarMat, 'cedar', 2, 8);

  const span = ISLAND_HALF * 2;

  for (const isl of CAMPUS_ISLANDS) {
    const { cx, cz, type, openings } = isl;
    const groundMat =
      type === 'outdoor' || type === 'lagoon' || type === 'aurora'
        ? makeMat(0xffffff, { ...meadowPBR, normalScale: new THREE.Vector2(0.95, 0.95), roughness: 1.0, aoMapIntensity: 0.72 })
        : type === 'lounge' || type === 'crystal'
        ? makeMat(0xffffff, { ...cedarPBR, normalScale: new THREE.Vector2(0.90, 0.90), roughness: 1.0, aoMapIntensity: 0.75 })
        : type === 'hub' || type === 'arcade' || type === 'party'
        ? makeMat(0xffffff, { ...concPBR, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 1.0, aoMapIntensity: 0.72 })
        : makeMat(0xffffff, { ...travPBR, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 1.0, aoMapIntensity: 0.74 });
    // Upgrade island floor seamlessly to real CC0 photoscanned 1K PBR texture maps
    if (type === 'outdoor' || type === 'lagoon' || type === 'aurora') applyPhotoscannedPBR(groundMat, 'meadow', 10);
    else if (type === 'lounge' || type === 'crystal') applyPhotoscannedPBR(groundMat, 'cedar', 8);
    else if (type === 'hub' || type === 'arcade' || type === 'party') applyPhotoscannedPBR(groundMat, 'concrete', 7);
    else applyPhotoscannedPBR(groundMat, 'travertine', 8);
    if (type === 'arcade') groundMat.color.setHex(0x6c7a8e);
    if (type === 'party') groundMat.color.setHex(0x3a4256);

    const floorGeo = ensureAOChannel(new THREE.PlaneGeometry(span, span));
    const floor = new THREE.Mesh(floorGeo, groundMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    floor.userData = { procedural: true };
    group.add(floor);

    addIslandBalustrade(group, colliders, cx, cz, ISLAND_HALF, openings);

    // Corner sculpted Mediterranean olive trees (in neat stone tree wells) on every island
    [[-21, -21, 0.2, 1.08], [21, -21, 1.4, 1.02], [-21, 21, 2.5, 0.98], [21, 21, 3.8, 1.06]].forEach(([dx, dz, rot, sc]) => {
      const treeObj = buildArchitecturalTree(cx + dx, cz + dz, rot, sc);
      group.add(treeObj);
      swayingTrees.push(treeObj);
      colliders.push({ minX: cx + dx - 1.1, maxX: cx + dx + 1.1, minZ: cz + dz - 1.1, maxZ: cz + dz + 1.1 });
    });

    if (type === 'plaza') {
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
      const pathMat = makeMat(0xffffff, { ...cedarPBR, roughness: 0.72 });
      applyPhotoscannedPBR(pathMat, 'cedar', 2, 10);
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
      // === NE ISLAND: SKY OBSERVATORY (Colossal Spinning Celestial Orrery + Mirror Star Pool!) ===
      const brassMat = makeMat(0xcfa15c, { roughness: 0.24, metalness: 0.92 });
      const darkObsMat = makeMat(0x161d2b, { roughness: 0.55, metalness: 0.35 });
      const starGlowMat = makeMat(0xfff1c9, { emissive: 0xffd27a, emissiveIntensity: 2.6, toneMapped: false });

      // Elevated circular stone observation terrace
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.8, 0.36, 48), darkObsMat);
      plinth.position.set(cx, 0.18, cz);
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      group.add(plinth);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(13.1, 0.12, 10, 64), brassMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(cx, 0.38, cz);
      group.add(rim);

      // Planar Reflection + animated Water Caustics Mirror Star Pool beneath the Orrery!
      const starPool = createPlanarReflectivePool(new THREE.CircleGeometry(8.2, 56), [cx, 0.39, cz], uTime, 0x1e4d6b);
      group.add(starPool);
      group.add(createVolumetricSunShafts([cx + 1.5, 6.2, cz - 1.2], 12.5, 4.0, 7.6));
      colliders.push({ minX: cx - 7.8, maxX: cx + 7.8, minZ: cz - 7.8, maxZ: cz + 7.8 });

      // Giant 3-axis spinning Brass Celestial Astrolabe / Orrery suspended above the mirror pool
      const orreryRoot = new THREE.Group();
      orreryRoot.position.set(cx, 6.2, cz);
      const sunCore = new THREE.Mesh(new THREE.SphereGeometry(1.15, 28, 20), starGlowMat);
      orreryRoot.add(sunCore);
      animatedProps.push({ obj: sunCore, kind: 'pulse', speed: 1.8, amp: 0.08 });

      const ringRadii = [3.1, 4.3, 5.6];
      ringRadii.forEach((r, idx) => {
        const ringG = new THREE.Group();
        const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.11, 12, 64), idx === 1 ? makeMat(0x7dd3fc, { emissive: 0x38bdf8, emissiveIntensity: 1.8, toneMapped: false }) : brassMat);
        ringG.add(torus);
        // Orbiting glowing planet spheres on each gyro ring
        const pCol = [0x38bdf8, 0xfbbf24, 0xf472b6][idx];
        const planet = new THREE.Mesh(new THREE.SphereGeometry(0.28 + idx * 0.06, 16, 12), makeMat(pCol, { emissive: pCol, emissiveIntensity: 1.6, toneMapped: false }));
        planet.position.set(r, 0, 0);
        ringG.add(planet);
        ringG.rotation.x = 0.55 + idx * 0.65;
        ringG.rotation.z = idx * 0.9;
        orreryRoot.add(ringG);
        animatedProps.push({ obj: ringG, kind: 'spin', speed: (idx % 2 === 0 ? 1 : -1) * (0.35 + idx * 0.16), axis: idx === 1 ? 'x' : 'y' });
      });
      group.add(orreryRoot);
      animatedProps.push({ obj: orreryRoot, kind: 'bob', speed: 0.7, baseY: 6.2, amp: 0.35 });

      // 4 Bronze Star Telescopes + 4 inward-facing observation benches
      for (let i = 0; i < 4; i++) {
        const ang = i * (Math.PI / 2) + Math.PI / 4;
        const tx = cx + Math.cos(ang) * 10.6;
        const tz = cz + Math.sin(ang) * 10.6;
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.35, 14), darkObsMat);
        ped.position.set(tx, 1.03, tz);
        ped.castShadow = true;
        group.add(ped);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.6, 12), brassMat);
        tube.position.set(tx, 1.85, tz);
        tube.rotation.set(-0.65, -ang + Math.PI / 2, 0);
        tube.castShadow = true;
        group.add(tube);

        const bx = cx + Math.cos(ang) * 16.5;
        const bz = cz + Math.sin(ang) * 16.5;
        placeGLB(group, colliders, swayingTrees, 'bench', bx, bz, -ang + Math.PI / 2, 1.0, [1.0, 0.6]);
        seats.push({ id: `obs-bench-${i}`, label: 'Star Bench', x: bx, y: 0.34, z: bz, rotY: -ang - Math.PI / 2 });
        placeScanProp(group, 'potted_plant_02', cx + Math.cos(ang) * 19.6, cz + Math.sin(ang) * 19.6, ang, 1.8);
      }
      addWayfindingMonolith(group, 'SKY OBSERVATORY', 'Spinning Orrery · Star Mirror Pool', [cx - 12, 0, cz + 18.5], 0.45);
    } else if (type === 'arcade') {
      // === NW ISLAND: NEON CYBER ARCADE (Holographic Dome + Spinning Dodecahedron + Floating Crystals!) ===
      const darkSteel = makeMat(0x141923, { roughness: 0.4, metalness: 0.85 });
      const cyanGlow = makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 2.5, toneMapped: false });
      const pinkGlow = makeMat(0xf472b6, { emissive: 0xec4899, emissiveIntensity: 2.3, toneMapped: false });
      const goldGlow = makeMat(0xfde047, { emissive: 0xeab308, emissiveIntensity: 2.0, toneMapped: false });

      // Glowing neon grid circuit strips across the dark concrete plaza
      [-10, -5, 5, 10].forEach((offset, idx) => {
        const m = idx % 2 === 0 ? cyanGlow : pinkGlow;
        addBox(group, 36, 0.04, 0.14, cx, 0.02, cz + offset, m, false, false);
        addBox(group, 0.14, 0.04, 36, cx + offset, 0.02, cz, m, false, false);
      });

      // Open twin futuristic steel arch ribs framing the holographic centerpiece
      [0, Math.PI / 2].forEach((ry) => {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.34, 12, 48, Math.PI), darkSteel);
        arch.position.set(cx, 0.1, cz);
        arch.rotation.y = ry;
        arch.castShadow = true;
        group.add(arch);
        const strip = new THREE.Mesh(new THREE.TorusGeometry(10.22, 0.07, 8, 48, Math.PI), ry === 0 ? cyanGlow : pinkGlow);
        strip.position.set(cx, 0.1, cz);
        strip.rotation.y = ry;
        group.add(strip);
      });

      // Giant spinning Holographic Dodecahedron Energy Core hovering center stage!
      const holoCore = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.4, 0),
        makeMat(0x22d3ee, { emissive: 0x0ea5e9, emissiveIntensity: 1.9, wireframe: true, toneMapped: false })
      );
      holoCore.position.set(cx, 4.6, cz);
      group.add(holoCore);
      animatedProps.push({ obj: holoCore, kind: 'spin', speed: 0.55, axis: 'y' });
      animatedProps.push({ obj: holoCore, kind: 'bob', speed: 1.2, baseY: 4.6, amp: 0.45 });

      const innerCrystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.15, 0),
        makeMat(0xf472b6, { emissive: 0xec4899, emissiveIntensity: 2.6, toneMapped: false })
      );
      innerCrystal.position.set(cx, 4.6, cz);
      group.add(innerCrystal);
      animatedProps.push({ obj: innerCrystal, kind: 'spin', speed: -1.1, axis: 'x' });
      animatedProps.push({ obj: innerCrystal, kind: 'bob', speed: 1.2, baseY: 4.6, amp: 0.45 });

      // Animated DJ / Creator Holodeck Booth with pulsing equalizer bars
      addBox(group, 6.4, 1.05, 1.8, cx, 0.525, cz - 14.5, darkSteel, true, true);
      addBox(group, 6.4, 0.08, 0.08, cx, 1.08, cz - 13.6, cyanGlow, false, false);
      colliders.push({ minX: cx - 3.4, maxX: cx + 3.4, minZ: cz - 15.6, maxZ: cz - 13.4 });
      for (let b = -5; b <= 5; b++) {
        const barH = 1.6 + (Math.abs(b) % 3) * 0.7;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, barH, 0.14), b % 2 === 0 ? cyanGlow : b % 3 === 0 ? goldGlow : pinkGlow);
        bar.position.set(cx + b * 0.58, 1.2 + barH / 2, cz - 16.5);
        group.add(bar);
        animatedProps.push({ obj: bar, kind: 'pulse', speed: 2.6 + Math.abs(b) * 0.4, amp: 0.35, phase: b * 0.6 });
      }

      // 8 GPU-instanced glowing bobbing energy crystal shards floating around the arena ring!
      const shardGeo = new THREE.OctahedronGeometry(0.55, 0);
      const shardMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 1.3, roughness: 0.12, metalness: 0.3 });
      injectSSSAndFresnelRim(shardMat, { sssColor: 0x67e8f9, sssStrength: 0.55, rimColor: 0xf472b6, rimStrength: 0.65, rimPower: 2.4, cacheKey: 'arcade-shard-sss' });
      const shards = new THREE.InstancedMesh(shardGeo, shardMat, 12);
      const dummyS = new THREE.Object3D();
      const sCol = new THREE.Color();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        dummyS.position.set(Math.cos(a) * 14.5, 2.2 + (i % 3) * 0.9, Math.sin(a) * 14.5);
        dummyS.rotation.set(i * 0.4, a, i * 0.3);
        dummyS.scale.set(0.65, 1.9, 0.65);
        dummyS.updateMatrix();
        shards.setMatrixAt(i, dummyS.matrix);
        sCol.setHex(i % 2 === 0 ? 0x22d3ee : 0xf472b6);
        shards.setColorAt(i, sCol);
      }
      shards.position.set(cx, 0, cz);
      shards.instanceMatrix.needsUpdate = true;
      if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
      group.add(shards);
      animatedProps.push({ obj: shards, kind: 'spin', speed: 0.18, axis: 'y' });

      // 4 perimeter hangout benches (facing INWARD toward the holodeck center!)
      [[-14, 10], [14, 10], [-14, -6], [14, -6]].forEach(([dx, dz], i) => {
        const glbRot = dx < 0 ? -Math.PI / 2 : Math.PI / 2;
        const avatarRot = dx < 0 ? Math.PI / 2 : -Math.PI / 2;
        placeGLB(group, colliders, swayingTrees, 'bench', cx + dx, cz + dz, glbRot, 1.0, [0.6, 1.2]);
        seats.push({ id: `arcade-bench-${i}`, label: 'Cyber Bench', x: cx + dx, y: 0.34, z: cz + dz, rotY: avatarRot });
      });
      addWayfindingMonolith(group, 'NEON ARCADE', 'Holodeck Core · DJ Stage · Shards', [cx + 12, 0, cz + 18.5], -0.4);
    } else if (type === 'lagoon') {
      // === SE ISLAND: INFINITY LAGOON & WATERFALL SANCTUARY ===
      const teakMat = makeMat(0xffffff, { ...cedarPBR, roughness: 0.68 });
      applyPhotoscannedPBR(teakMat, 'cedar', 3, 8);
      const stoneRim = makeMat(0xc8bfb2, { roughness: 0.72 });
      const pearlGlow = makeMat(0xfff0cc, { emissive: 0xffd584, emissiveIntensity: 2.0, toneMapped: false });

      // Central boardwalk running straight between TWO massive Planar Reflection Infinity Pools!
      addBox(group, 6.2, 0.28, 44, cx, 0.14, cz, teakMat, true, false);
      addBox(group, 44, 0.28, 5.2, cx, 0.14, cz, teakMat, true, false);

      [-12.2, 12.2].forEach((sideX) => {
        addBox(group, 17.6, 0.32, 15.6, cx + sideX, 0.16, cz - 10.5, stoneRim, true, true);
        const poolA = createPlanarReflectivePool(new THREE.PlaneGeometry(16.6, 14.6), [cx + sideX, 0.34, cz - 10.5], uTime, 0x2a9bb5);
        group.add(poolA);
        colliders.push({ minX: cx + sideX - 8.4, maxX: cx + sideX + 8.4, minZ: cz - 18.0, maxZ: cz - 3.0 });

        // Floating glowing pearl spheres on the infinity water
        for (let k = -1; k <= 1; k++) {
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), pearlGlow);
          orb.position.set(cx + sideX + k * 4.5, 0.45, cz - 10.5 + (k % 2) * 2.2);
          group.add(orb);
          animatedProps.push({ obj: orb, kind: 'bob', speed: 1.5, baseY: 0.45, amp: 0.12, phase: k + sideX });
        }
      });

      // Dramatic glowing Waterfall Curtain Arch across the southern boardwalk!
      const archStone = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.65, 14, 48, Math.PI), stoneRim);
      archStone.position.set(cx, 0.1, cz + 12);
      archStone.castShadow = true;
      group.add(archStone);
      const curtainMat = new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.42,
        roughness: 0.08,
        side: THREE.DoubleSide,
      });
      [-5.2, 5.2].forEach((sx) => {
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 6.2), curtainMat);
        sheet.position.set(cx + sx, 3.1, cz + 12);
        group.add(sheet);
      });

      // 2 Fireside cabana sofa lounges on south decks (properly facing INWARD toward coffee tables!)
      [-12.2, 12.2].forEach((dx, i) => {
        placeGLB(group, colliders, swayingTrees, 'pergola', cx + dx, cz + 11.5, 0, 1.0);
        placeGLB(group, colliders, swayingTrees, 'coffee_table', cx + dx, cz + 11.5, 0, 1.0, [0.95, 0.95]);
        placeGLB(group, colliders, swayingTrees, 'lounge_sofa', cx + dx, cz + 9.15, Math.PI, 1.0, [1.3, 0.5]);
        placeGLB(group, colliders, swayingTrees, 'lounge_sofa', cx + dx, cz + 13.85, 0, 1.0, [1.3, 0.5]);
        seats.push({ id: `lagoon-sofa-n-${i}`, label: 'Cabana Sofa', x: cx + dx, y: 0.30, z: cz + 9.25, rotY: 0 });
        seats.push({ id: `lagoon-sofa-s-${i}`, label: 'Cabana Sofa', x: cx + dx, y: 0.30, z: cz + 13.75, rotY: Math.PI });
      });

      // Lush real photoscanned coastal ferns & natural boulders
      [[-20.5, -2.5, 0.5, 2.0], [20.5, -2.5, 2.2, 2.0], [-20.5, 19.5, 1.4, 1.9], [20.5, 19.5, 3.8, 1.9],
       [-4.2, 18.8, 0.9, 1.7], [4.2, 18.8, 2.8, 1.7]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'fern_02', cx + dx, cz + dz, r, sc);
      });
      [[-19.5, -19.5, 0.4, 1.35], [19.5, -19.5, 2.1, 1.35], [-4.5, -19.2, 3.1, 0.9], [4.5, -19.2, 0.7, 0.9]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, r, sc);
      });
      addWayfindingMonolith(group, 'INFINITY LAGOON', 'Reflective Pools · Waterfall Arch', [cx - 10, 0, cz - 20.5], 0.35);
    } else if (type === 'crystal') {
      // === SW ISLAND: CRYSTAL SUNSET DECK (Geodesic Crystal Spires + Climbable Panoramic Sky Lookout!) ===
      const basaltMat = makeMat(0x23262e, { roughness: 0.78 });
      const amberEmber = makeMat(0xff8c2b, { emissive: 0xff6b1a, emissiveIntensity: 3.0, toneMapped: false });

      // Central campfire social plaza
      const pitBase = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.45, 24), basaltMat);
      pitBase.position.set(cx, 0.22, cz - 2);
      pitBase.castShadow = true;
      group.add(pitBase);
      const fireCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), amberEmber);
      fireCore.position.set(cx, 0.95, cz - 2);
      group.add(fireCore);
      animatedProps.push({ obj: fireCore, kind: 'pulse', speed: 3.4, amp: 0.14 });
      colliders.push({ minX: cx - 2.3, maxX: cx + 2.3, minZ: cz - 4.3, maxZ: cz + 0.3 });

      // 6 Towering translucent Geodesic Crystal Spires with Subsurface Scattering & Fresnel Rim!
      const crystalCols = [0xc084fc, 0xfbbf24, 0x38bdf8, 0xf472b6, 0x34d399, 0xfb923c];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.25;
        const rad = 11.5;
        const px = cx + Math.cos(ang) * rad;
        const pz = cz - 2 + Math.sin(ang) * rad;
        const h = 5.5 + (i % 3) * 2.1;
        const cHex = crystalCols[i];
        const cMat = new THREE.MeshPhysicalMaterial({
          color: cHex,
          emissive: cHex,
          emissiveIntensity: 0.55,
          roughness: 0.12,
          metalness: 0.08,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.84,
        });
        injectSSSAndFresnelRim(cMat as unknown as THREE.MeshStandardMaterial, {
          sssColor: cHex,
          sssStrength: 0.55,
          rimColor: 0xffe8c2,
          rimStrength: 0.72,
          rimPower: 2.2,
          cacheKey: `crystal-spire-${i}`,
        });
        const spire = new THREE.Mesh(new THREE.ConeGeometry(1.15, h, 6), cMat);
        spire.position.set(px, h * 0.48, pz);
        spire.rotation.set((Math.random() - 0.5) * 0.22, ang, (Math.random() - 0.5) * 0.22);
        spire.castShadow = true;
        group.add(spire);
        animatedProps.push({ obj: spire, kind: 'pulse', speed: 1.1 + i * 0.15, amp: 0.03, phase: i });
        colliders.push({ minX: px - 1.2, maxX: px + 1.2, minZ: pz - 1.2, maxZ: pz + 1.2 });
      }

      // Climbable Elevated Panoramic Sunset Lookout Deck (y = 2.4m!) + Walkable Ramp!
      const deckMat = makeMat(0xffffff, { ...cedarPBR, roughness: 0.65 });
      applyPhotoscannedPBR(deckMat, 'cedar', 4, 3);
      const railGlass = makeMat(0xaad0e0, { roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.28 });
      const bronze = makeMat(0xb8925a, { roughness: 0.3, metalness: 0.9 });

      addBox(group, 19.0, 2.4, 10.0, cx, 1.2, cz + 16.0, basaltMat, true, true);
      addBox(group, 19.4, 0.14, 10.4, cx, 2.4, cz + 16.0, deckMat, true, false);
      // Glass safety railings around top deck
      addBox(group, 19.2, 0.95, 0.08, cx, 2.95, cz + 21.0, railGlass, false, false);
      addBox(group, 19.2, 0.08, 0.14, cx, 3.45, cz + 21.0, bronze, false, true);
      addBox(group, 0.08, 0.95, 10.2, cx - 9.5, 2.95, cz + 16.0, railGlass, false, false);
      addBox(group, 0.14, 0.08, 10.2, cx - 9.5, 3.45, cz + 16.0, bronze, false, true);
      // Smooth walkable east ramp climbing from ground y=0 up to y=2.4m
      const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.24, 5.4), deckMat);
      rampMesh.position.set(cx + 13.5, 1.15, cz + 15.0);
      rampMesh.rotation.z = Math.atan2(2.4, 8.0);
      rampMesh.receiveShadow = true;
      rampMesh.castShadow = true;
      group.add(rampMesh);

      // Lookout benches on the high Sunset Deck!
      [-4.5, 4.5].forEach((dx, i) => {
        placeGLB(group, colliders, swayingTrees, 'bench', cx + dx, cz + 18.2, Math.PI, 1.0, [1.2, 0.5], 2.44);
        seats.push({ id: `sunset-bench-${i}`, label: 'Sunset Bench', x: cx + dx, y: 2.78, z: cz + 18.2, rotY: 0 });
      });

      // Cozy firepit benches below (facing INWARD toward the firepit!)
      [[-5.5, -2], [5.5, -2]].forEach(([dx, dz], i) => {
        const glbRot = dx < 0 ? -Math.PI / 2 : Math.PI / 2;
        const avatarRot = dx < 0 ? Math.PI / 2 : -Math.PI / 2;
        placeGLB(group, colliders, swayingTrees, 'bench', cx + dx, cz + dz, glbRot, 1.0, [0.5, 1.2]);
        seats.push({ id: `crystal-pit-${i}`, label: 'Firepit Bench', x: cx + dx, y: 0.34, z: cz + dz, rotY: avatarRot });
      });

      [[-18.5, -14.5, 0.8, 1.3], [18.5, -14.5, 2.3, 1.3]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, r, sc);
      });
      [[-19.5, 4.5, 1.2, 1.8], [19.5, 4.5, 3.1, 1.8]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'fern_02', cx + dx, cz + dz, r, sc);
      });
      addWayfindingMonolith(group, 'CRYSTAL DECK', 'Crystal Spires · Sunset Lookout Ramp', [cx + 12, 0, cz - 19], -0.4);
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

      // 3) Giant Spinning Faceted Disco / Crystal Mirror Ball suspended center-air!
      const discoBall = new THREE.Mesh(
        new THREE.IcosahedronGeometry(2.1, 1),
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          metalness: 0.96,
          roughness: 0.06,
          clearcoat: 1.0,
          emissive: 0xa855f7,
          emissiveIntensity: 0.35,
        })
      );
      discoBall.position.set(cx, 9.8, cz + 2.0);
      group.add(discoBall);
      animatedProps.push({ obj: discoBall, kind: 'spin', speed: 0.85, axis: 'y' });
      animatedProps.push({ obj: discoBall, kind: 'bob', speed: 1.6, baseY: 9.8, amp: 0.35 });

      // 4) 6 Volumetric Sweeping Concert Laser Cones (Additive Blending!)
      const laserGeo = new THREE.ConeGeometry(3.2, 16.5, 20, 1, true);
      laserGeo.translate(0, -8.25, 0);
      for (let i = 0; i < 6; i++) {
        const lCol = ledColors[i % ledColors.length];
        const lMat = new THREE.MeshBasicMaterial({
          color: lCol,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const beam = new THREE.Mesh(laserGeo, lMat);
        beam.position.set(cx + (i - 2.5) * 3.8, 12.6, cz - 7.5 + (i % 2) * 5.0);
        group.add(beam);
        animatedProps.push({ obj: beam, kind: 'sweep', speed: 1.3 + i * 0.22, amp: 0.65, phase: i * 1.05 });
      }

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
      // === WEST OUTER WING (-168, 0): AURORA SKY GARDEN (Floating Glowing Aurora Ribbons + Mirror Lagoon!) ===
      const deckMat = makeMat(0xffffff, { ...cedarPBR, roughness: 0.65 });
      applyPhotoscannedPBR(deckMat, 'cedar', 4, 3);
      const stoneMat = makeMat(0x283241, { roughness: 0.72 });
      const railGlass = makeMat(0xaad0e0, { roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.26 });
      const bronze = makeMat(0xb8925a, { roughness: 0.3, metalness: 0.9 });

      // 1) Circular Planar Reflection Mirror Lagoon + animated Water Caustics
      const lagoonRim = new THREE.Mesh(new THREE.CylinderGeometry(10.0, 10.4, 0.28, 48), stoneMat);
      lagoonRim.position.set(cx + 4.0, 0.14, cz);
      lagoonRim.receiveShadow = true;
      group.add(lagoonRim);
      const mirrorLagoon = createPlanarReflectivePool(new THREE.CircleGeometry(9.2, 48), [cx + 4.0, 0.30, cz], uTime, 0x389ea8);
      group.add(mirrorLagoon);
      colliders.push({ minX: cx - 5.2, maxX: cx + 13.2, minZ: cz - 9.2, maxZ: cz + 9.2 });

      // 2) 3 Sweeping Translucent Bioluminescent Aurora Ribbons arching high overhead!
      const ribbonDefs: Array<[number, number, number, number, number]> = [
        [0x2dd4bf, 11.2, 0.2, -3.5, 0.0],
        [0x818cf8, 12.8, -0.35, 1.5, 1.4],
        [0x34d399, 14.2, 0.15, 5.2, 2.8],
      ];
      ribbonDefs.forEach(([hex, height, rotY, zOff, ph]) => {
        const ribMat = new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.38,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const rib = new THREE.Mesh(new THREE.TorusGeometry(18.5, 1.35, 8, 64, Math.PI * 0.92), ribMat);
        rib.position.set(cx, height - 12.0, cz + zOff);
        rib.rotation.set(0.22, rotY, 0.04 * Math.PI);
        rib.scale.set(1.0, 1.0, 0.18);
        group.add(rib);
        animatedProps.push({ obj: rib, kind: 'bob', speed: 0.65, baseY: height - 12.0, amp: 0.55, phase: ph });
      });

      // 3) Elevated Aurora Sky Balcony (y = 2.0m!) with smooth walkable east ramp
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

      [-4.0, 4.0].forEach((dz, i) => {
        placeGLB(group, colliders, swayingTrees, 'bench', cx - 16.5, cz + dz, Math.PI / 2, 1.0, [0.5, 1.2], 2.04);
        seats.push({ id: `aurora-bench-${i}`, label: 'Aurora Bench', x: cx - 16.5, y: 2.38, z: cz + dz, rotY: -Math.PI / 2 });
      });

      // Floating glowing aqua water orbs over the mirror lagoon
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 12, 10),
          makeMat(i % 2 === 0 ? 0x5eead4 : 0xc4b5fd, { emissive: i % 2 === 0 ? 0x2dd4bf : 0xa78bfa, emissiveIntensity: 2.4, toneMapped: false })
        );
        orb.position.set(cx + 4.0 + Math.cos(a) * 5.8, 0.65, cz + Math.sin(a) * 5.8);
        group.add(orb);
        animatedProps.push({ obj: orb, kind: 'bob', speed: 1.4, baseY: 0.65, amp: 0.16, phase: i });
      }

      // Lush photoscanned coastal ferns & natural boulders
      [[15.5, -13.5, 0.4, 2.0], [15.5, 13.5, 2.3, 2.0], [-4.5, -16.5, 1.1, 1.8], [-4.5, 16.5, 3.6, 1.8]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'fern_02', cx + dx, cz + dz, r, sc);
      });
      [[18.2, -16.8, 0.6, 1.35], [18.2, 16.8, 2.8, 1.35]].forEach(([dx, dz, r, sc]) => {
        placeScanProp(group, 'rock_07', cx + dx, cz + dz, r, sc);
      });
      addWayfindingMonolith(group, 'AURORA GARDEN', 'Aurora Ribbons · Mirror Lagoon', [cx + 15.5, 0, cz - 19], -0.4);
    }
  }

  // --- Living Garden Animals (bunnies, pups, ducks, butterflies) & Swimming Koi Fish ---
  const critters = populateGardenAndPonds(group, 0, ISLAND_SPACING);

  // --- GPU Instancing: ~760 coastal flora, shrubs, river stones & glowing pond lilies in just 5 draw calls! ---
  addInstancedCoastalFlora(group, meadowPBR, concPBR);

  // --- 4 Inner Ocean Promenade Bridges (Original 5 Islands) ---
  // North Bridge: Plaza <-> Conference Center
  addOceanBridge(group, colliders, swayingTrees, 0, -ISLAND_HALF, 0, -ISLAND_SPACING + ISLAND_HALF, bridgeCedarMat);
  // South Bridge: Plaza <-> Outdoor Gardens
  addOceanBridge(group, colliders, swayingTrees, 0, ISLAND_HALF, 0, ISLAND_SPACING - ISLAND_HALF, bridgeCedarMat);
  // East Bridge: Plaza <-> Networking Lounge
  addOceanBridge(group, colliders, swayingTrees, ISLAND_HALF, 0, ISLAND_SPACING - ISLAND_HALF, 0, bridgeCedarMat);
  // West Bridge: Plaza <-> Innovation Hub
  addOceanBridge(group, colliders, swayingTrees, -ISLAND_HALF, 0, -ISLAND_SPACING + ISLAND_HALF, 0, bridgeCedarMat);

  // --- 8 Outer Ocean Ring Bridges connecting all 4 NEW corner islands seamlessly! ---
  // North Ring: Arcade <-> Conference <-> Observatory
  addOceanBridge(group, colliders, swayingTrees, ISLAND_HALF, -ISLAND_SPACING, ISLAND_SPACING - ISLAND_HALF, -ISLAND_SPACING, bridgeCedarMat);
  addOceanBridge(group, colliders, swayingTrees, -ISLAND_HALF, -ISLAND_SPACING, -ISLAND_SPACING + ISLAND_HALF, -ISLAND_SPACING, bridgeCedarMat);
  // South Ring: Crystal <-> Outdoor <-> Lagoon
  addOceanBridge(group, colliders, swayingTrees, ISLAND_HALF, ISLAND_SPACING, ISLAND_SPACING - ISLAND_HALF, ISLAND_SPACING, bridgeCedarMat);
  addOceanBridge(group, colliders, swayingTrees, -ISLAND_HALF, ISLAND_SPACING, -ISLAND_SPACING + ISLAND_HALF, ISLAND_SPACING, bridgeCedarMat);
  // East Ring: Observatory <-> Lounge <-> Lagoon
  addOceanBridge(group, colliders, swayingTrees, ISLAND_SPACING, -ISLAND_HALF, ISLAND_SPACING, -ISLAND_SPACING + ISLAND_HALF, bridgeCedarMat);
  addOceanBridge(group, colliders, swayingTrees, ISLAND_SPACING, ISLAND_HALF, ISLAND_SPACING, ISLAND_SPACING - ISLAND_HALF, bridgeCedarMat);
  // West Ring: Arcade <-> Hub <-> Crystal
  addOceanBridge(group, colliders, swayingTrees, -ISLAND_SPACING, -ISLAND_HALF, -ISLAND_SPACING, -ISLAND_SPACING + ISLAND_HALF, bridgeCedarMat);
  addOceanBridge(group, colliders, swayingTrees, -ISLAND_SPACING, ISLAND_HALF, -ISLAND_SPACING, ISLAND_SPACING - ISLAND_HALF, bridgeCedarMat);

  // --- 2 NEW Outer Wing Ocean Bridges (11 Islands, 14 Bridges!) ---
  // Far East Wing: Networking Lounge (+84,0) <-> Solaris Party Arena (+168,0)
  addOceanBridge(group, colliders, swayingTrees, ISLAND_SPACING + ISLAND_HALF, 0, ISLAND_SPACING * 2 - ISLAND_HALF, 0, bridgeCedarMat);
  // Far West Wing: Innovation Hub (-84,0) <-> Aurora Sky Garden (-168,0)
  addOceanBridge(group, colliders, swayingTrees, -ISLAND_SPACING - ISLAND_HALF, 0, -ISLAND_SPACING * 2 + ISLAND_HALF, 0, bridgeCedarMat);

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
  const gardenIsl = CAMPUS_ISLANDS[4];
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
  const outIsl = CAMPUS_ISLANDS[4];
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
