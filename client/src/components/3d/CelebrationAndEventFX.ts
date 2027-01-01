import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  CAMPUS_ISLANDS,
  COMPUTED_BRIDGES,
  BRIDGE_HALF_WIDTH,
  getGroundHeight,
  getIslandHalf,
} from './chunks/RegionChunk';
import { TREASURE_CLUES, type TreasureClue } from '@/lib/eventSystem';

/**
 * Merges a multi-mesh Blender GLB prototype by material and renders ALL placements
 * using InstancedMesh — collapsing 4,000+–6,000+ draw calls down to ~11 draw calls
 * while keeping 100% identical Blender geometry & PBR materials!
 */
function buildInstancedGLBGroup(
  proto: THREE.Object3D,
  matrices: THREE.Matrix4[],
  disposables: Array<{ dispose: () => void }>,
  opts?: { onMaterials?: (mats: THREE.MeshStandardMaterial[]) => void }
): THREE.Group {
  const out = new THREE.Group();
  if (matrices.length === 0) return out;
  proto.updateMatrixWorld(true);

  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  proto.traverse((node: any) => {
    if (!node.isMesh || !node.geometry) return;
    const mat: THREE.Material = Array.isArray(node.material) ? node.material[0] : node.material;
    if (!mat) return;
    let g: THREE.BufferGeometry = node.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(node.matrixWorld);
    // Keep only position + normal so mergeGeometries never fails on mismatched optional attributes
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    let list = byMat.get(mat);
    if (!list) {
      list = [];
      byMat.set(mat, list);
    }
    list.push(g);
  });

  const usedMats: THREE.MeshStandardMaterial[] = [];
  byMat.forEach((geos, mat) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    disposables.push(merged);
    if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      usedMats.push(mat as THREE.MeshStandardMaterial);
    }
    const inst = new THREE.InstancedMesh(merged, mat, matrices.length);
    inst.castShadow = false;
    inst.receiveShadow = false;
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    out.add(inst);
  });
  opts?.onMaterials?.(usedMats);
  return out;
}

/** Soft glowing circular radial sprite texture for realistic fireworks (zero harsh square pixels!) */
function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,245,210,0.9)');
  g.addColorStop(0.62, 'rgba(255,210,120,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a vibrant Indian Rangoli mandala texture (lotus, saffron, magenta, emerald, gold) */
function createRangoliTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 232);
  bg.addColorStop(0, 'rgba(130, 18, 56, 0.90)');
  bg.addColorStop(0.72, 'rgba(92, 16, 48, 0.65)');
  bg.addColorStop(1, 'rgba(92, 16, 48, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.fill();

  const rings: Array<{ count: number; r: number; len: number; wid: number; color: string; stroke?: string }> = [
    { count: 24, r: 178, len: 56, wid: 18, color: '#ff9933', stroke: '#ffe699' },
    { count: 16, r: 138, len: 48, wid: 22, color: '#e91e63', stroke: '#ffd54f' },
    { count: 16, r: 100, len: 40, wid: 16, color: '#00bfa5', stroke: '#fff59d' },
    { count: 12, r: 66, len: 34, wid: 18, color: '#ffca28', stroke: '#ff6f00' },
    { count: 8, r: 34, len: 24, wid: 14, color: '#ff5722', stroke: '#fff8e1' },
  ];

  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + (ri % 2 === 0 ? 0 : Math.PI / ring.count);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = ring.color;
      ctx.beginPath();
      ctx.moveTo(ring.r - ring.len * 0.45, 0);
      ctx.quadraticCurveTo(ring.r, -ring.wid, ring.r + ring.len * 0.55, 0);
      ctx.quadraticCurveTo(ring.r, ring.wid, ring.r - ring.len * 0.45, 0);
      ctx.closePath();
      ctx.fill();
      if (ring.stroke) {
        ctx.strokeStyle = ring.stroke;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  });

  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? '#fffde7' : '#ffd54f';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 218, cy + Math.sin(a) * 218, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff59d';
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a festive Indian Celebration + Happy New Year 2027 glowing arch banner */
function createNewYearBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#4a0d2e');
  grad.addColorStop(0.5, '#1a1040');
  grad.addColorStop(1, '#5a1a0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 1000, 232);
  ctx.strokeStyle = '#ff9800';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 976, 208);

  const stars = [[88, 72], [140, 190], [886, 70], [935, 190], [210, 56], [810, 56]];
  stars.forEach(([x, y]) => {
    ctx.fillStyle = '#ffe082';
    ctx.font = 'bold 34px serif';
    ctx.textAlign = 'center';
    ctx.fillText('✦', x, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb74d';
  ctx.font = '600 30px "Inter", system-ui, sans-serif';
  ctx.fillText('NETWORLD PRE-LAUNCH CELEBRATION', 512, 82);

  const textGrad = ctx.createLinearGradient(200, 110, 824, 190);
  textGrad.addColorStop(0, '#ffe082');
  textGrad.addColorStop(0.5, '#fffde7');
  textGrad.addColorStop(1, '#ffab40');
  ctx.fillStyle = textGrad;
  ctx.font = '900 72px "Inter", system-ui, sans-serif';
  ctx.fillText('Happy New Year 2027', 512, 168);

  ctx.fillStyle = '#ff80ab';
  ctx.font = '600 22px "Inter", system-ui, sans-serif';
  ctx.fillText('🪔  LIGHTS · MUSIC · TREASURE HUNT · FIREWORKS  🎆', 512, 212);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Gorgeous 16:9 Stage Wall texture shown automatically when Celebration Theme is ON! */
export function createCelebrationStageTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const ctx = c.getContext('2d')!;

  // Rich festive Diwali-meets-New-Year-Eve radial backdrop
  const bg = ctx.createRadialGradient(640, 320, 60, 640, 360, 760);
  bg.addColorStop(0, '#5a1647');
  bg.addColorStop(0.45, '#22114a');
  bg.addColorStop(1, '#0d0720');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 720);

  // Subtle translucent golden mandala halo behind headline
  ctx.save();
  ctx.translate(640, 360);
  ctx.strokeStyle = 'rgba(255, 213, 79, 0.16)';
  ctx.lineWidth = 3;
  for (let r = 130; r <= 310; r += 60) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 120, Math.sin(a) * 120);
    ctx.lineTo(Math.cos(a) * 330, Math.sin(a) * 330);
    ctx.stroke();
  }
  ctx.restore();

  // Golden spark firework bursts painted in corners
  const drawCornerBurst = (bx: number, by: number, col: string) => {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const len = i % 2 === 0 ? 85 : 52;
      const grad = ctx.createLinearGradient(bx, by, bx + Math.cos(a) * len, by + Math.sin(a) * len);
      grad.addColorStop(0, '#fffde7');
      grad.addColorStop(1, col);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * 10, by + Math.sin(a) * 10);
      ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len);
      ctx.stroke();
    }
  };
  drawCornerBurst(180, 165, 'rgba(255,152,0,0.0)');
  drawCornerBurst(1100, 165, 'rgba(233,30,99,0.0)');
  drawCornerBurst(230, 560, 'rgba(0,229,255,0.0)');
  drawCornerBurst(1050, 560, 'rgba(255,213,79,0.0)');

  // Ornate double gold frame
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, 1232, 672);
  ctx.strokeStyle = '#ff9800';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, 1196, 636);

  // Typography
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcc80';
  ctx.font = '700 28px "Inter", system-ui, sans-serif';
  ctx.fillText('✦  NETWORLD · THE SOLARIUM  ·  PRE-LAUNCH NIGHT  ✦', 640, 170);

  const g = ctx.createLinearGradient(250, 220, 1030, 390);
  g.addColorStop(0, '#ffe082');
  g.addColorStop(0.5, '#ffffff');
  g.addColorStop(1, '#ffab40');
  ctx.fillStyle = g;
  ctx.font = '900 94px "Inter", system-ui, sans-serif';
  ctx.fillText('Happy New Year', 640, 305);

  ctx.font = '900 128px "Inter", system-ui, sans-serif';
  ctx.fillStyle = '#ffd54f';
  ctx.fillText('2027', 640, 445);

  ctx.fillStyle = '#f8bbd0';
  ctx.font = '600 32px "Inter", system-ui, sans-serif';
  ctx.fillText('A New Year · A New Virtual World · Celebrated Together', 640, 535);

  ctx.fillStyle = '#ffe082';
  ctx.font = '600 26px "Inter", system-ui, sans-serif';
  ctx.fillText('🪔  LIGHTS   ·   🗺️  TREASURE HUNT   ·   🎆  FIREWORKS   ·   🎧  PARTY ISLAND', 640, 610);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export interface CelebrationRig {
  group: THREE.Group;
  update: (t: number, dt: number) => void;
  setVisible: (v: boolean) => void;
  dispose: () => void;
}

/**
 * Festive Indian Celebration + Happy New Year 2027 World Decorations:
 * - REAL Blender-modeled Firecracker Mortar Crates (`firecracker_box.glb`) lining island edges!
 * - REAL Blender-modeled Hanging Brass Filigree Lanterns (`festive_lantern.glb`) around Rotunda & bridges!
 * - Glowing Brass Diyas, Rangoli Mandalas, Marigold Garlands, Sky Lanterns & New Year 2027 Arch!
 */
export function buildCelebrationTheme(): CelebrationRig {
  const group = new THREE.Group();
  group.name = 'nw-celebration-theme';
  group.visible = false;

  const disposables: Array<{ dispose: () => void }> = [];
  const lanternEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; base: number }> = [];
  const loader = new GLTFLoader();
  // Decorate EVERY island EXCEPT Solaris Party Arena (keeps Party Island's neon festival untouched!)
  const FESTIVE_ISLANDS = CAMPUS_ISLANDS.filter((isl) => isl.type !== 'party');
  const festiveIds = new Set(FESTIVE_ISLANDS.map((i) => i.id));
  const OUTER_FESTIVE_TYPES = new Set([
    'startup',
    'career',
    'community',
    'relaxation',
    'creator',
    'innovation',
    'learning',
  ]);

  // Helper: check if an island perimeter point lies inside any bridge doorway opening
  const isNearDoorway = (islId: string, edge: 'n' | 's' | 'e' | 'w', offset: number, pad = 5.4) => {
    for (const br of COMPUTED_BRIDGES) {
      if (br.fromId === islId && br.fromEdge === edge && Math.abs(offset - br.fromOffset) < pad) return true;
      if (br.toId === islId && br.toEdge === edge && Math.abs(offset - br.toOffset) < pad) return true;
    }
    return false;
  };

  // 1) Vibrant Rangoli Mandalas at ALL 12 non-party islands — placed strictly at getGroundHeight(x,z) + 0.06
  //    so they NEVER sink below raised cedar paths (e.g. Outdoor Gardens y=0.08) or disappear up close!
  const rangoliTex = createRangoliTexture();
  const rangoliMat = new THREE.MeshBasicMaterial({
    map: rangoliTex,
    transparent: true,
    alphaTest: 0.02,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const rangoliGeo = new THREE.PlaneGeometry(5.6, 5.6);
  rangoliGeo.rotateX(-Math.PI / 2);
  disposables.push(rangoliTex, rangoliMat, rangoliGeo);

  const rangoliSpots: Array<[number, number, number]> = [
    // Welcome Plaza (all 4 cardinal approaches)
    [0, 15.8, 1.05],
    [0, -15.8, 0.90],
    [15.8, 0, 0.90],
    [-15.8, 0, 0.90],
    // Outdoor Gardens (north + south + east + west paths — elevated cleanly above cedar path!)
    [0, 98.5, 0.95],
    [0, 69.5, 0.88],
    [14.5, 84, 0.82],
    [-14.5, 84, 0.82],
    // Other 3 Primary Hubs
    [84, 15.5, 0.88],
    [-84, 16.5, 0.88],
    [0, -67.5, 0.95],
    // All 7 New Outer Islands (clue location + welcoming plaza entrance!)
    [-56, -162.5, 0.92],
    [-56, -141.5, 0.88],
    [56, -145.5, 0.92],
    [56, -171.5, 0.85],
    [-45.5, 168.5, 0.90],
    [-56, 141.5, 0.88],
    [45.5, 168.5, 0.90],
    [56, 171.0, 0.86],
    [148.5, 68.0, 0.90],
    [158, 41.5, 0.88],
    [-158, -43.5, 0.92],
    [-158, -69.5, 0.85],
    [-158, 68.5, 0.92],
    [-158, 43.5, 0.88],
  ];
  rangoliSpots.forEach(([x, z, s]) => {
    const gy = getGroundHeight(x, z);
    const m = new THREE.Mesh(rangoliGeo, rangoliMat);
    m.position.set(x, gy + 0.06, z);
    m.scale.setScalar(s);
    m.renderOrder = 3;
    m.frustumCulled = false;
    group.add(m);
  });

  // 2) Happy New Year 2027 Festive Arches (main Welcome Plaza + every new outer island entry gate!)
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.72,
    roughness: 0.28,
    emissive: 0x5c3600,
    emissiveIntensity: 0.45,
  });
  const pillarGeo = new THREE.CylinderGeometry(0.24, 0.34, 6.2, 12);
  const bannerGeo = new THREE.PlaneGeometry(9.2, 2.3);
  const gatePillarGeo = new THREE.CylinderGeometry(0.16, 0.22, 5.1, 10);
  const gateBannerGeo = new THREE.PlaneGeometry(7.2, 1.75);
  const bannerTex = createNewYearBannerTexture();
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    emissive: 0xffffff,
    emissiveMap: bannerTex,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    side: THREE.FrontSide,
  });
  const bannerBackMat = new THREE.MeshStandardMaterial({
    color: 0x3b2410,
    metalness: 0.65,
    roughness: 0.35,
  });
  const mainBackGeo = new THREE.BoxGeometry(9.2, 2.3, 0.12);
  const gateBackGeo = new THREE.BoxGeometry(7.2, 1.75, 0.10);
  disposables.push(
    pillarMat, pillarGeo, bannerGeo, gatePillarGeo, gateBannerGeo,
    bannerTex, bannerMat, bannerBackMat, mainBackGeo, gateBackGeo
  );

  // Build a crisp double-sided arch banner so text reads correctly left-to-right from BOTH sides!
  const addTwoSidedBanner = (
    parent: THREE.Group,
    faceGeo: THREE.PlaneGeometry,
    backGeo: THREE.BoxGeometry,
    yPos: number,
    zOff: number
  ) => {
    const core = new THREE.Mesh(backGeo, bannerBackMat);
    core.position.set(0, yPos, 0);
    parent.add(core);
    const front = new THREE.Mesh(faceGeo, bannerMat);
    front.position.set(0, yPos, zOff);
    parent.add(front);
    const back = new THREE.Mesh(faceGeo, bannerMat);
    back.position.set(0, yPos, -zOff);
    back.rotation.y = Math.PI;
    parent.add(back);
  };

  // Grand central arch on Welcome Plaza north promenade
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, -18.5);
  [-4.9, 4.9].forEach((px) => {
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(px, 3.1, 0);
    archGroup.add(p);
  });
  addTwoSidedBanner(archGroup, bannerGeo, mainBackGeo, 5.55, 0.068);
  group.add(archGroup);

  // Matching festive Welcome Gates facing the incoming bridge on ALL 7 new outer islands!
  const outerGateLanterns: Array<[number, number, number, number]> = [];
  COMPUTED_BRIDGES.forEach((br) => {
    const toIsl = CAMPUS_ISLANDS.find((i) => i.id === br.toId);
    if (!toIsl || !OUTER_FESTIVE_TYPES.has(toIsl.type)) return;
    const dx = br.ax - br.bx;
    const dz = br.az - br.bz;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    // Place gate cleanly 2.6m inside the outer island facing the arriving bridge!
    const gx = br.bx - dirX * 2.6;
    const gz = br.bz - dirZ * 2.6;
    const rotY = Math.atan2(dirX, dirZ);
    const gate = new THREE.Group();
    gate.position.set(gx, getGroundHeight(gx, gz), gz);
    gate.rotation.y = rotY;
    [-3.75, 3.75].forEach((px) => {
      const p = new THREE.Mesh(gatePillarGeo, pillarMat);
      p.position.set(px, 2.55, 0);
      gate.add(p);
      // Track flanking Blender brass lantern coordinates in world space
      const wx = gx + Math.cos(rotY) * px + Math.sin(rotY) * 0.45;
      const wz = gz - Math.sin(rotY) * px + Math.cos(rotY) * 0.45;
      outerGateLanterns.push([wx, 4.15, wz, 1.15]);
    });
    addTwoSidedBanner(gate, gateBannerGeo, gateBackGeo, 4.6, 0.058);
    group.add(gate);
  });

  // 3) Glowing Brass Diyas lining ALL 12 non-party islands, ALL Rangolis, AND ALL festive bridges (Instanced!)
  const diyaPositions: Array<[number, number, number]> = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const dx = Math.cos(a) * 11.8;
    const dz = -2 + Math.sin(a) * 11.8;
    diyaPositions.push([dx, getGroundHeight(dx, dz) + 0.08, dz]);
  }
  // Ring of 8 glowing brass diyas framing EVERY primary Rangoli (including all 7 new outer islands!)
  rangoliSpots.forEach(([rx, rz, rs], idx) => {
    // Frame plaza south/north, gardens south, and the 1st rangoli of each hub & new island (keeps count crisp!)
    if (idx > 0 && idx < 4) return;
    const ringR = 2.95 * rs;
    const gy = getGroundHeight(rx, rz);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      const px = rx + Math.cos(a) * ringR;
      const pz = rz + Math.sin(a) * ringR;
      diyaPositions.push([px, Math.max(gy, getGroundHeight(px, pz)) + 0.08, pz]);
    }
  });
  // Perimeter edge diyas on ALL 11 non-plaza festive islands (skipping bridge doorway gaps!)
  FESTIVE_ISLANDS.forEach((isl) => {
    if (isl.type === 'plaza') return;
    const h = getIslandHalf(isl) - 1.6;
    const offs = [-16, -8, 0, 8, 16];
    offs.forEach((o) => {
      if (!isNearDoorway(isl.id, 's', o, 4.4)) diyaPositions.push([isl.cx + o, getGroundHeight(isl.cx + o, isl.cz + h) + 0.08, isl.cz + h]);
      if (!isNearDoorway(isl.id, 'n', o, 4.4)) diyaPositions.push([isl.cx + o, getGroundHeight(isl.cx + o, isl.cz - h) + 0.08, isl.cz - h]);
      if (!isNearDoorway(isl.id, 'e', o, 4.4)) diyaPositions.push([isl.cx + h, getGroundHeight(isl.cx + h, isl.cz + o) + 0.08, isl.cz + o]);
      if (!isNearDoorway(isl.id, 'w', o, 4.4)) diyaPositions.push([isl.cx - h, getGroundHeight(isl.cx - h, isl.cz + o) + 0.08, isl.cz + o]);
    });
  });

  // 4) Marigold & Saffron/Gold Fairy-Light Toran Garlands + grounded brass poles on ALL 12 islands + ALL festive bridges!
  const garlandPts: Array<{ x: number; y: number; z: number; col: number }> = [];
  const poleCoords: Array<[number, number]> = [];
  const marigoldPalette = [0xff9800, 0xffc107, 0xff5722, 0xffe082, 0xe91e63];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const droop = Math.sin(((i % 8) / 8) * Math.PI) * 0.55;
    garlandPts.push({
      x: Math.cos(a) * 10.6,
      y: 4.9 - droop,
      z: -2 + Math.sin(a) * 10.6,
      col: marigoldPalette[i % marigoldPalette.length],
    });
  }

  // Grounded corner + mid-edge poles with arched fairy-light garlands around EVERY non-party island!
  const bridgeLanternSpots: Array<[number, number, number, number]> = [];
  FESTIVE_ISLANDS.forEach((isl, idx) => {
    const h = getIslandHalf(isl) - 1.5;
    const edges: Array<'n' | 's' | 'e' | 'w'> = ['n', 's', 'e', 'w'];
    edges.forEach((edge, eIdx) => {
      const toWorld = (o: number): [number, number] => {
        if (edge === 'n') return [isl.cx + o, isl.cz - h];
        if (edge === 's') return [isl.cx + o, isl.cz + h];
        if (edge === 'e') return [isl.cx + h, isl.cz + o];
        return [isl.cx - h, isl.cz + o];
      };
      // Grounded brass support poles spaced along each edge (skipping bridge openings!)
      const stops = isl.type === 'plaza' ? [-h, -12, 12, h] : [-h, -12, 0, 12, h];
      const validStops = stops.filter((o) => !isNearDoorway(isl.id, edge, o, 4.6));
      validStops.forEach((o) => {
        const [px, pz] = toWorld(o);
        poleCoords.push([px, pz]);
      });
      // Draped fairy-light string garlands spanning between consecutive poles (never crossing a doorway!)
      for (let s = 0; s < validStops.length - 1; s++) {
        const a = validStops[s];
        const b = validStops[s + 1];
        if (Math.abs(b - a) > 15) continue; // Do NOT string wire across an open bridge doorway!
        const beads = 6;
        for (let k = 0; k <= beads; k++) {
          const f = k / beads;
          const o = a + (b - a) * f;
          const droop = Math.sin(f * Math.PI) * 0.62;
          const [wx, wz] = toWorld(o);
          const col = marigoldPalette[(idx + eIdx + k) % marigoldPalette.length];
          garlandPts.push({ x: wx, y: 4.35 - droop, z: wz, col });
        }
      }
      // Mid-edge hanging brass lantern on every new outer island for rich festive silhouettes!
      if (OUTER_FESTIVE_TYPES.has(isl.type) && !isNearDoorway(isl.id, edge, 0, 5.2)) {
        const [lx, lz] = toWorld(0);
        bridgeLanternSpots.push([lx, 3.85, lz, 1.15]);
      }
    });
  });

  // Decorate ALL 11 bridges linking the 12 festive islands (4 cardinal + ALL 7 diagonal Y-branch bridges!)
  COMPUTED_BRIDGES.forEach((br, bIdx) => {
    if (!festiveIds.has(br.fromId) || !festiveIds.has(br.toId)) return;
    const dx = br.bx - br.ax;
    const dz = br.bz - br.az;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    // Perpendicular vector pointing to bridge left/right rails
    const px = -uz;
    const pz = ux;
    const railOff = BRIDGE_HALF_WIDTH - 0.45;
    const steps = Math.max(6, Math.floor(len / 3.4));
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const dist = f * len;
      const cx = br.ax + ux * dist;
      const cz = br.az + uz * dist;
      const arch = 3.9 + Math.sin(f * Math.PI) * 1.1;
      for (const side of [-1, 1]) {
        const lx = cx + px * side * railOff;
        const lz = cz + pz * side * railOff;
        garlandPts.push({
          x: lx,
          y: arch,
          z: lz,
          col: marigoldPalette[(bIdx + i) % marigoldPalette.length],
        });
        if (i % 2 === 1) {
          diyaPositions.push([lx, 0.14, lz]);
        }
      }
    }
    // Hang 2 pairs of swaying Blender brass lanterns along EVERY bridge (including all Y-branches!)
    [0.32, 0.68].forEach((f) => {
      const dist = f * len;
      for (const side of [-1, 1]) {
        bridgeLanternSpots.push([
          br.ax + ux * dist + px * side * railOff,
          4.15,
          br.az + uz * dist + pz * side * railOff,
          1.12,
        ]);
      }
    });
  });

  // Build instanced brass diyas (1 draw call for bowls + 1 for flames!)
  const bowlGeo = new THREE.CylinderGeometry(0.24, 0.14, 0.16, 10);
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0xcd8c27, metalness: 0.8, roughness: 0.25 });
  const flameGeo = new THREE.SphereGeometry(0.11, 8, 8);
  flameGeo.scale(1, 1.55, 1);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd268 });
  disposables.push(bowlGeo, bowlMat, flameGeo, flameMat);

  const bowls = new THREE.InstancedMesh(bowlGeo, bowlMat, diyaPositions.length);
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, diyaPositions.length);
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3(1, 1, 1);
  const _tmpV = new THREE.Vector3();
  diyaPositions.forEach(([x, y, z], i) => {
    _tmpV.set(x, y, z);
    _m.compose(_tmpV, _q, _s);
    bowls.setMatrixAt(i, _m);
    _tmpV.set(x, y + 0.19, z);
    _m.compose(_tmpV, _q, _s);
    flames.setMatrixAt(i, _m);
  });
  bowls.instanceMatrix.needsUpdate = true;
  flames.instanceMatrix.needsUpdate = true;
  group.add(bowls, flames);

  // Build instanced golden lamp poles supporting ALL perimeter fairy-light strings (1 draw call!)
  const poleGeo = new THREE.CylinderGeometry(0.075, 0.105, 4.5, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xc9932e, metalness: 0.8, roughness: 0.3 });
  disposables.push(poleGeo, poleMat);
  const polesMesh = new THREE.InstancedMesh(poleGeo, poleMat, poleCoords.length);
  poleCoords.forEach(([px, pz], i) => {
    _tmpV.set(px, 2.25, pz);
    _m.compose(_tmpV, _q, _s);
    polesMesh.setMatrixAt(i, _m);
  });
  polesMesh.instanceMatrix.needsUpdate = true;
  group.add(polesMesh);

  // Build instanced marigold / fairy-light garlands (1 draw call!)
  const orbGeo = new THREE.SphereGeometry(0.17, 8, 8);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(orbGeo, orbMat);
  const garlands = new THREE.InstancedMesh(orbGeo, orbMat, garlandPts.length);
  const _c = new THREE.Color();
  garlandPts.forEach((p, i) => {
    _tmpV.set(p.x, p.y, p.z);
    _m.compose(_tmpV, _q, _s);
    garlands.setMatrixAt(i, _m);
    _c.setHex(p.col);
    garlands.setColorAt(i, _c);
  });
  garlands.instanceMatrix.needsUpdate = true;
  if (garlands.instanceColor) garlands.instanceColor.needsUpdate = true;
  group.add(garlands);

  // 5) REAL Blender-modeled Firecracker Mortar Crates (`firecracker_box.glb`) — INSTANCED (8 draw calls total instead of 4,128!)
  loader.load(
    '/models/firecracker_box.glb',
    (gltf) => {
      const matrices: THREE.Matrix4[] = [];
      const _p = new THREE.Vector3();
      const _quat = new THREE.Quaternion();
      const _eul = new THREE.Euler();
      const _sc = new THREE.Vector3(1.35, 1.35, 1.35);
      // 4 crisp crates framing every festive island (48 total across all 12 islands)
      FESTIVE_ISLANDS.forEach((isl) => {
        const edge = getIslandHalf(isl) - 1.35;
        const spots: Array<[number, number, number]> = [
          [isl.cx + edge, isl.cz + 10, -Math.PI / 2],
          [isl.cx - edge, isl.cz - 10, Math.PI / 2],
          [isl.cx + 10, isl.cz + edge, Math.PI],
          [isl.cx - 10, isl.cz - edge, 0],
        ];
        for (const [x, z, rotY] of spots) {
          _p.set(x, getGroundHeight(x, z) + 0.02, z);
          _eul.set(0, rotY, 0);
          _quat.setFromEuler(_eul);
          const mat4 = new THREE.Matrix4().compose(_p, _quat, _sc);
          matrices.push(mat4);
        }
      });
      group.add(buildInstancedGLBGroup(gltf.scene, matrices, disposables));
    },
    undefined,
    () => {}
  );

  // 6) REAL Blender-modeled Hanging Brass Filigree Lanterns (`festive_lantern.glb`) — INSTANCED (3 draw calls total instead of 2,023!)
  loader.load(
    '/models/festive_lantern.glb',
    (gltf) => {
      const hangingSpots: Array<[number, number, number, number]> = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        hangingSpots.push([Math.cos(a) * 10.6, 4.1, -2 + Math.sin(a) * 10.6, 1.35]);
      }
      FESTIVE_ISLANDS.forEach((isl) => {
        if (isl.type === 'plaza') return;
        const c = getIslandHalf(isl) - 1.5;
        hangingSpots.push(
          [isl.cx + c, 3.9, isl.cz + c, 1.2],
          [isl.cx - c, 3.9, isl.cz + c, 1.2],
          [isl.cx + c, 3.9, isl.cz - c, 1.2],
          [isl.cx - c, 3.9, isl.cz - c, 1.2]
        );
      });
      hangingSpots.push([-4.9, 4.6, -17.6, 1.5], [4.9, 4.6, -17.6, 1.5]);
      hangingSpots.push(...outerGateLanterns);
      hangingSpots.push(...bridgeLanternSpots);

      const _p = new THREE.Vector3();
      const _quat = new THREE.Quaternion();
      const _sc = new THREE.Vector3();
      const matrices = hangingSpots.map(([x, y, z, sc]) => {
        _p.set(x, y, z);
        _sc.setScalar(sc);
        return new THREE.Matrix4().compose(_p, _quat, _sc);
      });
      group.add(
        buildInstancedGLBGroup(gltf.scene, matrices, disposables, {
          onMaterials: (mats) => {
            for (const m of mats) {
              if (m.emissiveIntensity > 0.05) {
                lanternEmissiveMats.push({ mat: m, base: m.emissiveIntensity });
              }
            }
          },
        })
      );
    },
    undefined,
    () => {}
  );

  // 7) Floating Diwali Sky Lanterns drifting over the ocean
  const lanternCount = 48;
  const lanternGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.62, 8);
  const lanternMat = new THREE.MeshBasicMaterial({
    color: 0xffc66d,
    transparent: true,
    opacity: 0.92,
  });
  disposables.push(lanternGeo, lanternMat);
  const lanterns = new THREE.InstancedMesh(lanternGeo, lanternMat, lanternCount);
  const lanternData = Array.from({ length: lanternCount }, (_, i) => {
    const a = (i / lanternCount) * Math.PI * 2 + Math.random() * 0.5;
    const rad = 22 + Math.random() * 155;
    return {
      x: Math.cos(a) * rad,
      z: Math.sin(a) * rad,
      baseY: 5 + Math.random() * 36,
      speed: 0.6 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      scale: 0.78 + Math.random() * 0.85,
    };
  });
  group.add(lanterns);

  const plazaGlow = new THREE.PointLight(0xffb347, 2.8, 48, 1.3);
  plazaGlow.position.set(0, 8, 2);
  group.add(plazaGlow);

  const _pos = new THREE.Vector3();
  let flameTick = 0;

  return {
    group,
    setVisible(v: boolean) {
      group.visible = v;
    },
    update(t: number, dt: number) {
      if (!group.visible) return;
      // Update diya flames every 3rd frame & reuse scratch Vector3 (zero GC pauses!)
      if ((flameTick++ % 3) === 0) {
        const flick = 0.88 + Math.sin(t * 9.5) * 0.1 + Math.sin(t * 17.3) * 0.06;
        for (let i = 0; i < diyaPositions.length; i++) {
          const [x, y, z] = diyaPositions[i];
          const f = flick + Math.sin(t * 6.5 + i * 1.7) * 0.08;
          _s.set(f, f * 1.08, f);
          _pos.set(x, y + 0.19, z);
          _m.compose(_pos, _q, _s);
          flames.setMatrixAt(i, _m);
        }
        flames.instanceMatrix.needsUpdate = true;
      }

      for (let i = 0; i < lanternCount; i++) {
        const l = lanternData[i];
        l.baseY += l.speed * dt;
        if (l.baseY > 46) l.baseY = 4 + Math.random() * 4;
        const swayX = l.x + Math.sin(t * 0.45 + l.phase) * 1.9;
        const swayZ = l.z + Math.cos(t * 0.35 + l.phase) * 1.9;
        _s.setScalar(l.scale);
        _pos.set(swayX, l.baseY, swayZ);
        _m.compose(_pos, _q, _s);
        lanterns.setMatrixAt(i, _m);
      }
      lanterns.instanceMatrix.needsUpdate = true;

      // Subtle breathing glow on instanced brass lanterns (0 matrix updates!)
      const lPulse = 0.92 + Math.sin(t * 2.2) * 0.14;
      for (let i = 0; i < lanternEmissiveMats.length; i++) {
        lanternEmissiveMats[i].mat.emissiveIntensity = lanternEmissiveMats[i].base * lPulse;
      }
      plazaGlow.intensity = 2.6 + Math.sin(t * 3.1) * 0.35;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export interface TreasureHuntBeaconRig {
  group: THREE.Group;
  setActiveClue: (clue: TreasureClue | null) => void;
  getDistanceToActive: (px: number, pz: number) => number;
  update: (t: number) => void;
  dispose: () => void;
}

export function buildTreasureHuntBeacon(): TreasureHuntBeaconRig {
  const group = new THREE.Group();
  group.name = 'nw-treasure-clue-beacon';
  group.visible = false;

  const gemGeo = new THREE.OctahedronGeometry(0.68, 0);
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xffd54f,
    emissive: 0xff9800,
    emissiveIntensity: 1.5,
    metalness: 0.85,
    roughness: 0.15,
  });
  const gem = new THREE.Mesh(gemGeo, gemMat);
  gem.position.y = 1.9;
  group.add(gem);

  const ringGeo = new THREE.RingGeometry(1.15, 1.55, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffca28,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.08;
  group.add(ring);

  const beamGeo = new THREE.CylinderGeometry(0.22, 0.75, 28, 16, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffca28,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 14;
  group.add(beam);

  const glow = new THREE.PointLight(0xffb300, 3.0, 14, 1.5);
  glow.position.y = 2.0;
  group.add(glow);

  let activeClue: TreasureClue | null = null;

  return {
    group,
    setActiveClue(clue) {
      activeClue = clue;
      if (!clue) {
        group.visible = false;
        return;
      }
      group.position.set(clue.x, 0, clue.z);
      group.visible = true;
    },
    getDistanceToActive(px, pz) {
      if (!activeClue) return Infinity;
      return Math.hypot(px - activeClue.x, pz - activeClue.z);
    },
    update(t) {
      if (!group.visible) return;
      gem.rotation.y = t * 2.2;
      gem.rotation.x = Math.sin(t * 1.6) * 0.22;
      gem.position.y = 1.9 + Math.sin(t * 3.0) * 0.28;
      ring.scale.setScalar(1.0 + Math.sin(t * 4.0) * 0.14);
      beamMat.opacity = 0.18 + Math.sin(t * 2.6) * 0.07;
    },
    dispose() {
      gemGeo.dispose();
      gemMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      beamGeo.dispose();
      beamMat.dispose();
    },
  };
}

interface ActiveRocket {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetY: number;
  delay: number;
  style: 'chrysanthemum' | 'willow' | 'ring';
  color: THREE.Color;
}

interface ActiveSpark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: THREE.Color;
}

export interface IslandFireworksRig {
  group: THREE.Group;
  launchAroundIsland: (centerX: number, centerZ: number, half: number) => void;
  launchCelebrationSalvo: () => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const MAX_FW_SPARKS = 2400;
const FW_COLORS = [0xffc107, 0xff5722, 0xe91e63, 0x00e5ff, 0x76ff03, 0xc51162, 0xfff59d, 0xd500f9];

/**
 * Grand realistic multi-wave fireworks launched from the SIDES/EDGES of the islands!
 * Soft radial-glow sprites, Chrysanthemum + Golden Willow + Double-Ring bursts, and sky flash!
 */
export function buildIslandFireworks(): IslandFireworksRig {
  const group = new THREE.Group();
  group.name = 'nw-island-fireworks';

  const glowTex = createGlowSpriteTexture();
  const positions = new Float32Array(MAX_FW_SPARKS * 3);
  const colors = new Float32Array(MAX_FW_SPARKS * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 2.85,
    map: glowTex,
    alphaTest: 0.01,
    vertexColors: true,
    transparent: true,
    opacity: 0.99,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  group.add(pts);

  const rockets: ActiveRocket[] = [];
  const sparks: ActiveSpark[] = [];
  let prevActiveCount = 0;
  const styles: Array<'chrysanthemum' | 'willow' | 'ring'> = ['chrysanthemum', 'willow', 'ring'];

  const spawnRocketFromEdge = (cx: number, cz: number, half: number, sideIndex: number, delay = 0) => {
    const offset = (Math.random() - 0.5) * half * 1.45;
    const margin = half + 1.8;
    let rx = cx;
    let rz = cz;
    const s = sideIndex % 4;
    if (s === 0) { rx = cx + margin; rz = cz + offset; }
    else if (s === 1) { rx = cx - margin; rz = cz + offset; }
    else if (s === 2) { rx = cx + offset; rz = cz + margin; }
    else { rx = cx + offset; rz = cz - margin; }

    const colHex = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
    rockets.push({
      x: rx,
      y: 0.8,
      z: rz,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 25 + Math.random() * 11,
      vz: (Math.random() - 0.5) * 3.5,
      targetY: 22 + Math.random() * 18,
      delay,
      style: styles[Math.floor(Math.random() * styles.length)],
      color: new THREE.Color(colHex),
    });
  };

  const explode = (r: ActiveRocket) => {
    const secondary = new THREE.Color(FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)]);
    if (r.style === 'willow') {
      // Shimmering golden drooping waterfall willow (110 crisp radial-glow sparks)
      const gold = new THREE.Color(0xffd268);
      for (let i = 0; i < 110; i++) {
        if (sparks.length >= MAX_FW_SPARKS) break;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 7 + Math.random() * 17;
        sparks.push({
          x: r.x, y: r.y, z: r.z,
          vx: Math.sin(phi) * Math.cos(theta) * speed,
          vy: Math.cos(phi) * speed * 0.85 + 4.8,
          vz: Math.sin(phi) * Math.sin(theta) * speed,
          life: 0, maxLife: 2.2 + Math.random() * 0.9,
          gravity: 5.4,
          color: i % 4 === 0 ? new THREE.Color(0xfffde7) : gold,
        });
      }
      return;
    }

    if (r.style === 'ring') {
      const ringTilt = (Math.random() - 0.5) * 0.65;
      for (let ring = 0; ring < 3; ring++) {
        const count = ring === 0 ? 44 : ring === 1 ? 30 : 20;
        const spd = ring === 0 ? 18 : ring === 1 ? 11.5 : 5.5;
        const col = ring === 0 ? r.color : ring === 1 ? secondary : new THREE.Color(0xfffde7);
        for (let i = 0; i < count; i++) {
          if (sparks.length >= MAX_FW_SPARKS) break;
          const a = (i / count) * Math.PI * 2;
          const vx = Math.cos(a) * spd;
          const vy = Math.sin(a) * spd * Math.sin(ringTilt);
          const vz = Math.sin(a) * spd * Math.cos(ringTilt);
          sparks.push({
            x: r.x, y: r.y, z: r.z,
            vx, vy: vy + 1.8, vz,
            life: 0, maxLife: 1.7 + Math.random() * 0.5,
            gravity: 6.0,
            color: col,
          });
        }
      }
      return;
    }

    // Crisp Chrysanthemum sphere (110 sparks)
    for (let i = 0; i < 110; i++) {
      if (sparks.length >= MAX_FW_SPARKS) break;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const inner = i < 34;
      const speed = inner ? 4 + Math.random() * 7 : 12 + Math.random() * 15;
      sparks.push({
        x: r.x, y: r.y, z: r.z,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed + 2.8,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        life: 0, maxLife: 1.65 + Math.random() * 0.8,
        gravity: 7.0,
        color: inner ? secondary : r.color,
      });
    }
  };

  let ambientTimer = 1.5;

  return {
    group,
    launchAroundIsland(cx: number, cz: number, half: number) {
      // Balanced 16-rocket sky show from ALL sides of the current island + nearby horizon hubs!
      for (let wave = 0; wave < 2; wave++) {
        for (let side = 0; side < 4; side++) {
          spawnRocketFromEdge(cx, cz, half, side, wave * 0.38 + side * 0.07);
        }
      }
      // Bonus outer skyline bursts across surrounding hubs so the entire 360° sky lights up smoothly!
      CAMPUS_ISLANDS.slice(0, 5).forEach((isl, idx) => {
        if (Math.hypot(isl.cx - cx, isl.cz - cz) < 12) return;
        for (let k = 0; k < 2; k++) {
          spawnRocketFromEdge(isl.cx, isl.cz, getIslandHalf(isl), idx + k, 0.25 + k * 0.42);
        }
      });
    },
    launchCelebrationSalvo() {
      // Smooth 24-rocket New Year's Eve finale across Welcome Plaza, 4 hubs & Party Island!
      const showIslands = CAMPUS_ISLANDS.filter((i) =>
        ['plaza', 'conference', 'outdoor', 'lounge', 'hub', 'party'].includes(i.type)
      );
      showIslands.forEach((isl, idx) => {
        for (let k = 0; k < 4; k++) {
          spawnRocketFromEdge(isl.cx, isl.cz, getIslandHalf(isl), idx + k, k * 0.32 + idx * 0.12);
        }
      });
    },
    update(dt: number) {
      // Gentle ongoing background sky show whenever Celebration Theme is ON!
      if ((window as any).__nwCelebrationTheme) {
        ambientTimer -= dt;
        if (ambientTimer <= 0) {
          ambientTimer = 4.4 + Math.random() * 2.6;
          const isl = CAMPUS_ISLANDS[Math.floor(Math.random() * 5)];
          for (let k = 0; k < 2; k++) {
            spawnRocketFromEdge(isl.cx, isl.cz, getIslandHalf(isl), Math.floor(Math.random() * 4), k * 0.28);
          }
        }
      }

      if (rockets.length === 0 && sparks.length === 0 && prevActiveCount === 0) return;

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        if (r.delay > 0) {
          r.delay -= dt;
          continue;
        }
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.z += r.vz * dt;
        r.vy -= 4.2 * dt;
        // Crisp glowing launch trail
        for (let tr = 0; tr < 2; tr++) {
          if (sparks.length < MAX_FW_SPARKS) {
            sparks.push({
              x: r.x + (Math.random() - 0.5) * 0.22,
              y: r.y - tr * 0.30,
              z: r.z + (Math.random() - 0.5) * 0.22,
              vx: (Math.random() - 0.5) * 1.6,
              vy: -3.2,
              vz: (Math.random() - 0.5) * 1.6,
              life: 0, maxLife: 0.42,
              gravity: 2.0,
              color: r.color,
            });
          }
        }
        if (r.y >= r.targetY || r.vy <= 1.2) {
          explode(r);
          rockets[i] = rockets[rockets.length - 1];
          rockets.pop();
        }
      }

      // O(1) swap-and-pop removal (zero array shifting pauses!)
      let i = sparks.length - 1;
      while (i >= 0) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks[i] = sparks[sparks.length - 1];
          sparks.pop();
          i--;
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.vy -= s.gravity * dt;
        s.vx *= 0.982;
        s.vz *= 0.982;
        i--;
      }

      const activeCount = sparks.length;
      for (let j = 0; j < activeCount; j++) {
        const s = sparks[j];
        const fade = Math.pow(Math.max(0, 1 - s.life / s.maxLife), 1.35);
        positions[j * 3] = s.x;
        positions[j * 3 + 1] = s.y;
        positions[j * 3 + 2] = s.z;
        colors[j * 3] = s.color.r * fade;
        colors[j * 3 + 1] = s.color.g * fade;
        colors[j * 3 + 2] = s.color.b * fade;
      }
      geo.setDrawRange(0, activeCount);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      prevActiveCount = activeCount;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      glowTex.dispose();
    },
  };
}

export { TREASURE_CLUES };
