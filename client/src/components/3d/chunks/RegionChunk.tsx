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
  type: 'plaza' | 'lounge' | 'conference' | 'hub' | 'outdoor';
  cx: number;
  cz: number;
  openings: { n?: boolean; s?: boolean; e?: boolean; w?: boolean };
}

export const ISLAND_HALF = 26;
export const ISLAND_SPACING = 84; // 84 - 52 = 32m ocean bridge span
export const BRIDGE_HALF_WIDTH = 3.8; // 7.6m wide walkable promenade bridge

export const CAMPUS_ISLANDS: IslandDef[] = [
  { id: 'region-plaza-1', name: 'Welcome Plaza', type: 'plaza', cx: 0, cz: 0, openings: { n: true, s: true, e: true, w: true } },
  { id: 'region-conference-1', name: 'Conference Center', type: 'conference', cx: 0, cz: -ISLAND_SPACING, openings: { s: true } },
  { id: 'region-lounge-1', name: 'Networking Lounge', type: 'lounge', cx: ISLAND_SPACING, cz: 0, openings: { w: true } },
  { id: 'region-hub-1', name: 'Innovation Hub', type: 'hub', cx: -ISLAND_SPACING, cz: 0, openings: { e: true } },
  { id: 'region-outdoor-1', name: 'Outdoor Gardens', type: 'outdoor', cx: 0, cz: ISLAND_SPACING, openings: { n: true } },
];

export interface SeatSpot {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface CampusBuildResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  stageScreenMesh?: THREE.Mesh;
  animatedWater: THREE.Mesh[];
  swayingTrees: THREE.Object3D[];
  critters: AnimatedCritter[];
  seats: SeatSpot[];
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
      type === 'outdoor'
        ? makeMat(0xffffff, { ...meadowPBR, normalScale: new THREE.Vector2(0.95, 0.95), roughness: 1.0, aoMapIntensity: 0.72 })
        : type === 'lounge'
        ? makeMat(0xffffff, { ...cedarPBR, normalScale: new THREE.Vector2(0.90, 0.90), roughness: 1.0, aoMapIntensity: 0.75 })
        : type === 'hub'
        ? makeMat(0xffffff, { ...concPBR, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 1.0, aoMapIntensity: 0.72 })
        : makeMat(0xffffff, { ...travPBR, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 1.0, aoMapIntensity: 0.74 });
    // Upgrade island floor seamlessly to real CC0 photoscanned 1K PBR texture maps
    if (type === 'outdoor') applyPhotoscannedPBR(groundMat, 'meadow', 10);
    else if (type === 'lounge') applyPhotoscannedPBR(groundMat, 'cedar', 8);
    else if (type === 'hub') applyPhotoscannedPBR(groundMat, 'concrete', 7);
    else applyPhotoscannedPBR(groundMat, 'travertine', 8);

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
    }
  }

  // --- Living Garden Animals (bunnies, pups, ducks, butterflies) & Swimming Koi Fish ---
  const critters = populateGardenAndPonds(group, 0, ISLAND_SPACING);

  // --- GPU Instancing: ~760 coastal flora, shrubs, river stones & glowing pond lilies in just 5 draw calls! ---
  addInstancedCoastalFlora(group, meadowPBR, concPBR);

  // --- 4 Sweeping Ocean Promenade Bridges physically connecting ALL 5 islands! ---
  // North Bridge: Plaza <-> Conference Center
  addOceanBridge(group, colliders, swayingTrees, 0, -ISLAND_HALF, 0, -ISLAND_SPACING + ISLAND_HALF, bridgeCedarMat);
  // South Bridge: Plaza <-> Outdoor Gardens
  addOceanBridge(group, colliders, swayingTrees, 0, ISLAND_HALF, 0, ISLAND_SPACING - ISLAND_HALF, bridgeCedarMat);
  // East Bridge: Plaza <-> Networking Lounge
  addOceanBridge(group, colliders, swayingTrees, ISLAND_HALF, 0, ISLAND_SPACING - ISLAND_HALF, 0, bridgeCedarMat);
  // West Bridge: Plaza <-> Innovation Hub
  addOceanBridge(group, colliders, swayingTrees, -ISLAND_HALF, 0, -ISLAND_SPACING + ISLAND_HALF, 0, bridgeCedarMat);

  return { group, colliders, stageScreenMesh, animatedWater, swayingTrees, critters, seats };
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
