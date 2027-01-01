import * as THREE from 'three';
import {
  createSplatFloorMaterial,
  createRayleighSkyHalo,
  createCrepuscularRays,
  generateWFCPlan,
  addInteriorMappedBuilding,
} from '@/world/outerIslandShaders';
import { createPlanarReflectivePool } from '@/world/shaders';
import { loadModel, loadScanModel, type ModelName, type ScanModelName } from '@/world/assetLoader';
import type { ColliderBox, SeatSpot, AnimatedHeroProp } from './RegionChunk';

export type OuterThemeType =
  | 'startup'
  | 'creator'
  | 'career'
  | 'innovation'
  | 'learning'
  | 'community'
  | 'relaxation';

interface BuildCtx {
  group: THREE.Group;
  colliders: ColliderBox[];
  seats: SeatSpot[];
  swayingTrees: THREE.Object3D[];
  animatedProps: AnimatedHeroProp[];
  uTime: { value: number };
  cx: number;
  cz: number;
}

function makeMat(color: number, opts: THREE.MeshStandardMaterialParameters = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    envMapIntensity: 1.05, // Crisp Image-Based Lighting on all outer islands!
    ...opts,
  });
  mat.userData = { procedural: true };
  return mat;
}

const _outerBoxGeoCache = new Map<string, THREE.BoxGeometry>();
function getCachedOuterBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let g = _outerBoxGeoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    _outerBoxGeoCache.set(key, g);
  }
  return g;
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
  const m = new THREE.Mesh(getCachedOuterBox(w, h, d), mat);
  m.position.set(x, y, z);
  m.receiveShadow = receive;
  m.castShadow = cast;
  m.userData = { procedural: true, sharedGeo: true };
  parent.add(m);
  return m;
}

function addSignBoard(parent: THREE.Group, title: string, subtitle: string, x: number, y: number, z: number, rotY = 0, accent = '#d4a373') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121721';
  ctx.fillRect(0, 0, 512, 176);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillStyle = '#f8f5ef';
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 78);
  ctx.fillStyle = '#aeb8c6';
  ctx.font = '400 20px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 124);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const postMat = makeMat(0x22262e, { roughness: 0.4, metalness: 0.85 });
  [-1.08, 1.08].forEach((sx) => addBox(g, 0.08, 1.5, 0.08, sx, 0.75, 0, postMat, false, true));
  addBox(g, 2.5, 0.96, 0.14, 0, 1.65, 0, makeMat(0xffffff, { map: tex, roughness: 0.35 }), false, true);
  parent.add(g);
}

function placeGLB(
  ctx: BuildCtx,
  name: ModelName,
  x: number,
  z: number,
  rotY = 0,
  scale = 1,
  colliderHalf?: [number, number],
  posY = 0
) {
  if (colliderHalf) {
    ctx.colliders.push({
      minX: x - colliderHalf[0],
      maxX: x + colliderHalf[0],
      minZ: z - colliderHalf[1],
      maxZ: z + colliderHalf[1],
    });
  } else if (name === 'lantern') {
    ctx.colliders.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3 });
  } else if (name === 'planter') {
    const rotated = Math.abs(Math.sin(rotY)) > 0.7;
    const hx = (rotated ? 0.65 : 1.35) * scale;
    const hz = (rotated ? 1.35 : 0.65) * scale;
    ctx.colliders.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });
  }
  loadModel(name)
    .then((obj) => {
      obj.position.set(x, posY, z);
      obj.rotation.y = rotY;
      obj.scale.setScalar(scale);
      ctx.group.add(obj);
    })
    .catch(() => {});
}

function placeScan(ctx: BuildCtx, name: ScanModelName, x: number, z: number, rotY = 0, scale = 1, posY = 0) {
  if (name === 'potted_plant_02') {
    const r = Math.max(0.32, 0.24 * scale);
    ctx.colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
  } else if (name === 'rock_07') {
    const r = Math.max(0.45, 0.72 * scale);
    ctx.colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
  }
  loadScanModel(name)
    .then((obj) => {
      obj.position.set(x, posY, z);
      obj.rotation.y = rotY;
      obj.scale.setScalar(scale);
      ctx.group.add(obj);
    })
    .catch(() => {});
}

/** Shared reusable architectural corner trees, stone planter curbs, warm path bollards & floor trim for ALL 7 new islands! */
function addOuterLandscaping(
  ctx: BuildCtx,
  accentHex: number,
  leafHex = 0x5c7c4f,
  corners: Array<[number, number]> = [[-20, -19], [20, -19], [-20, 19], [20, 19]]
) {
  const { group, colliders, cx, cz } = ctx;
  const curbMat = makeMat(0xcac2b4, { roughness: 0.72 });
  const soilMat = makeMat(0x4b3b2c, { roughness: 0.95 });
  const barkMat = makeMat(0x5b4634, { roughness: 0.88 });
  const leafMat = makeMat(leafHex, { roughness: 0.76 });
  const bollardMat = makeMat(0x1f2632, { roughness: 0.38, metalness: 0.85 });
  const glowMat = makeMat(accentHex, { emissive: accentHex, emissiveIntensity: 1.15 });

  // Sculpted Mediterranean / modern canopy trees at the 4 corners
  corners.forEach(([dx, dz]) => {
    const tx = cx + dx;
    const tz = cz + dz;
    const tg = new THREE.Group();
    tg.position.set(tx, 0, tz);
    const curb = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.58, 0.28, 12), curbMat);
    curb.position.y = 0.14;
    curb.receiveShadow = true;
    tg.add(curb);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.30, 12), soilMat);
    soil.position.y = 0.15;
    tg.add(soil);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.30, 3.0, 8), barkMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    tg.add(trunk);
    // Layered asymmetric sculpted crown
    [[0, 3.85, 0, 1.65, 1.05], [-0.95, 3.45, 0.45, 1.12, 0.82], [0.92, 3.55, -0.42, 1.18, 0.88], [0.25, 4.55, 0.22, 1.05, 0.75]].forEach(
      ([ox, oy, oz, rx, ry]) => {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), leafMat);
        crown.position.set(ox, oy, oz);
        crown.scale.set(rx, ry, rx);
        crown.castShadow = true;
        tg.add(crown);
      }
    );
    group.add(tg);
    colliders.push({ minX: tx - 1.45, maxX: tx + 1.45, minZ: tz - 1.45, maxZ: tz + 1.45 });
  });

  // 8 sleek modern pathway bollard lamps framing the island promenade
  const bollardSpots: Array<[number, number]> = [
    [-6.5, -20], [6.5, -20], [-6.5, 20], [6.5, 20],
    [-20, -6.5], [-20, 6.5], [20, -6.5], [20, 6.5],
  ];
  bollardSpots.forEach(([dx, dz]) => {
    const bx = cx + dx;
    const bz = cz + dz;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.05, 8), bollardMat);
    post.position.set(bx, 0.525, bz);
    group.add(post);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.18, 8), glowMat);
    cap.position.set(bx, 1.10, bz);
    group.add(cap);
  });

  // Subtle architectural glowing edge inlay strip around the island interior
  const rim = new THREE.Mesh(new THREE.RingGeometry(21.2, 21.42, 4), glowMat);
  rim.rotation.x = -Math.PI / 2;
  rim.rotation.z = Math.PI / 4;
  rim.position.set(cx, 0.032, cz);
  rim.scale.set(1.42, 1.42, 1);
  group.add(rim);
}

/**
 * Adds the 4-layer Texture-Splatted floor plane (y = 0.015 so zero Z-fighting)
 * plus the subtle Rayleigh Scattering sky halo EXCLUSIVE to the 7 new outer islands!
 */
function addOuterAtmosphere(
  ctx: BuildCtx,
  splat: { baseColor: number; altColor: number; pathColor: number; edgeColor: number; seed: number },
  rayleighTint: number
) {
  const floorGeo = new THREE.PlaneGeometry(51.4, 51.4, 1, 1);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, createSplatFloorMaterial(splat));
  floor.position.set(ctx.cx, 0.02, ctx.cz);
  floor.receiveShadow = true;
  floor.userData = { procedural: true };
  ctx.group.add(floor);

  // Subtle physical Rayleigh atmospheric scattering halo arch framing this destination
  ctx.group.add(createRayleighSkyHalo([ctx.cx, 0, ctx.cz], 26.2, rayleighTint));
}

function makeScreenTex(eyebrow: string, heading: string, sub: string, accent: string, bg1 = '#121826', bg2 = '#1e2a3d') {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 420;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 768, 420);
  grad.addColorStop(0, bg1);
  grad.addColorStop(1, bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 420);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 768, 10);
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.fillText(eyebrow, 48, 78);
  ctx.fillStyle = '#f8f5ef';
  ctx.font = '700 54px Inter, system-ui, sans-serif';
  ctx.fillText(heading, 48, 178);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '400 26px Inter, system-ui, sans-serif';
  ctx.fillText(sub, 48, 252);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildOuterThemedIsland(type: OuterThemeType, ctx: BuildCtx): void {
  const { group, colliders, seats, animatedProps, cx, cz, uTime } = ctx;
  const bronze = makeMat(0xb8925a, { roughness: 0.26, metalness: 0.90 });
  const steel = makeMat(0x28303c, { roughness: 0.36, metalness: 0.85 });
  const walnut = makeMat(0x5b412d, { roughness: 0.68 });
  const stone = makeMat(0xdcd4c6, { roughness: 0.64 });

  if (type === 'startup') {
    // === 1. STARTUP & FOUNDER ISLAND (Pitch Stage + Investor Lounge + WFC Interior-Mapped Startup Booths!) ===
    addOuterAtmosphere(ctx, { baseColor: 0xc9c0b2, altColor: 0x9b8f7e, pathColor: 0x5c5347, edgeColor: 0x3b4048, seed: 1.1 }, 0x89bce6);
    addOuterLandscaping(ctx, 0xf59e0b, 0x627c4e);
    group.add(createCrepuscularRays([cx, 0.2, cz - 11], 0xffe4b5, 3, 13));

    // Curved Executive Pitch Stage with warm cedar deck, grand canopy arch & LED Pitch Backdrop
    addBox(group, 14.5, 0.62, 5.4, cx, 0.31, cz - 13.5, steel, true, true);
    addBox(group, 14.0, 0.14, 5.0, cx, 0.66, cz - 13.5, walnut, true, false);
    addBox(group, 14.2, 0.08, 0.18, cx, 0.72, cz - 10.98, makeMat(0xf59e0b, { emissive: 0xf59e0b, emissiveIntensity: 1.1 }), false, false);
    // Warm amber stage runner carpet leading toward the pitch stage
    addBox(group, 3.6, 0.03, 9.2, cx, 0.032, cz - 6.0, makeMat(0x8a4b1f, { roughness: 0.85 }), true, false);
    // Sleek steel stage canopy arch framing the pitch backdrop
    [-7.1, 7.1].forEach((px) => addBox(group, 0.38, 6.2, 0.38, cx + px, 3.4, cz - 15.6, steel, false, true));
    addBox(group, 14.8, 0.52, 2.4, cx, 6.45, cz - 14.6, steel, true, true);
    addBox(group, 14.4, 0.12, 0.16, cx, 6.20, cz - 13.45, makeMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 1.2 }), false, false);

    // Sculptural Golden "Launch" Venture Rocket Monument on a marble plinth!
    addBox(group, 2.8, 0.55, 2.8, cx + 13.2, 0.275, cz - 13.2, stone, true, true);
    const rocketG = new THREE.Group();
    rocketG.position.set(cx + 13.2, 1.3, cz - 13.2);
    const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 3.4, 16), makeMat(0xf8fafc, { metalness: 0.6, roughness: 0.25 }));
    rBody.position.y = 1.7;
    rocketG.add(rBody);
    const rNose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.15, 16), bronze);
    rNose.position.y = 3.95;
    rocketG.add(rNose);
    for (let f = 0; f < 3; f++) {
      const fin = addBox(rocketG, 0.12, 1.15, 0.85, 0, 0.65, 0, bronze, false, true);
      fin.rotation.y = (f / 3) * Math.PI * 2;
      fin.position.set(Math.sin(fin.rotation.y) * 0.62, 0.65, Math.cos(fin.rotation.y) * 0.62);
    }
    const rRing = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.06, 10, 32), makeMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 1.15 }));
    rRing.rotation.x = Math.PI / 2;
    rRing.position.y = 0.2;
    rocketG.add(rRing);
    group.add(rocketG);
    animatedProps.push({ obj: rocketG, kind: 'spin', speed: 0.35, axis: 'y' });
    colliders.push({ minX: cx + 11.7, maxX: cx + 14.7, minZ: cz - 14.7, maxZ: cz - 11.7 });
    const pTex = makeScreenTex('VENTURE DISTRICT', 'STARTUP PITCH', 'Founders · Demos · Live Seed Q&A', '#f59e0b');
    addBox(group, 9.8, 4.4, 0.22, cx, 3.0, cz - 15.8, makeMat(0xffffff, { map: pTex, emissive: 0xffffff, emissiveMap: pTex, emissiveIntensity: 0.38 }), false, true);
    colliders.push({ minX: cx - 7.4, maxX: cx + 7.4, minZ: cz - 16.3, maxZ: cz - 10.7 });

    // Audience chairs facing stage (-Z)
    for (let c = -3; c <= 3; c++) {
      if (c === 0) continue;
      placeGLB(ctx, 'chair', cx + c * 1.85, cz - 7.6, 0, 1.0);
      seats.push({ id: `su-chair-${c}`, label: 'Pitch Seat', x: cx + c * 1.85, y: 0.32, z: cz - 7.6, rotY: Math.PI });
    }

    // WFC-placed Interior-Mapped Founder Offices & Exhibition Booths!
    const wfc = generateWFCPlan(cx, cz + 6.0, 11, 5, 3, 7.8);
    let boothCount = 0;
    for (const cell of wfc) {
      if (cell.tile === 'structure' && boothCount < 4) {
        addInteriorMappedBuilding(group, 5.4, 3.6, 4.2, cell.x, cell.z, {
          wallColor: 0xe6dfd3, floorColor: 0x5c4734, accentLight: 0xffd584, roomsX: 2, roomsY: 2,
        });
        colliders.push({ minX: cell.x - 2.9, maxX: cell.x + 2.9, minZ: cell.z - 2.3, maxZ: cell.z + 2.3 });
        boothCount++;
      } else if (cell.tile === 'garden') {
        placeScan(ctx, 'potted_plant_02', cell.x, cell.z, cell.gx, 1.8);
      }
    }

    // Investor Fireside Lounge
    [[-11.5, 14.5], [11.5, 14.5]].forEach(([dx, dz], i) => {
      placeGLB(ctx, 'coffee_table', cx + dx, cz + dz, 0, 1.0, [0.95, 0.95]);
      placeGLB(ctx, 'lounge_sofa', cx + dx, cz + dz - 2.35, Math.PI, 1.0, [1.3, 0.5]);
      placeGLB(ctx, 'lounge_sofa', cx + dx, cz + dz + 2.35, 0, 1.0, [1.3, 0.5]);
      seats.push({ id: `su-inv-n-${i}`, label: 'Investor Sofa', x: cx + dx, y: 0.30, z: cz + dz - 2.25, rotY: 0 });
      seats.push({ id: `su-inv-s-${i}`, label: 'Investor Sofa', x: cx + dx, y: 0.30, z: cz + dz + 2.25, rotY: Math.PI });
    });
    addSignBoard(group, 'STARTUP & FOUNDER', 'Pitch Stage · Investor Lounge · Booths', cx - 12.5, 0, cz + 19.5, 0.35, '#f59e0b');
  } else if (type === 'creator') {
    // === 2. CREATOR ISLAND (Glass Podcast Studio + Photography Cyclorama + Music/Collab Deck!) ===
    addOuterAtmosphere(ctx, { baseColor: 0xbcb6ad, altColor: 0x8a7d6c, pathColor: 0x4b4742, edgeColor: 0x2d323a, seed: 2.3 }, 0xc8a4d4);
    addOuterLandscaping(ctx, 0xfb7185, 0x8e5c78);
    group.add(createCrepuscularRays([cx + 4, 0.2, cz - 8], 0xffd7b0, 3, 12));

    // Sculptural Giant Cinema Aperture Ring Monument in the center courtyard!
    addBox(group, 3.8, 0.42, 3.8, cx + 0.5, 0.21, cz - 1.5, steel, true, true);
    const reelG = new THREE.Group();
    reelG.position.set(cx + 0.5, 3.4, cz - 1.5);
    const outerReel = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.24, 12, 36), bronze);
    reelG.add(outerReel);
    const innerGlowReel = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.08, 10, 32), makeMat(0xfb7185, { emissive: 0xf43f5e, emissiveIntensity: 1.25 }));
    reelG.add(innerGlowReel);
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      const spoke = addBox(reelG, 0.14, 1.55, 0.14, Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0, steel, false, true);
      spoke.rotation.z = a - Math.PI / 2;
    }
    group.add(reelG);
    animatedProps.push({ obj: reelG, kind: 'spin', speed: 0.42, axis: 'z' });
    colliders.push({ minX: cx - 1.5, maxX: cx + 2.5, minZ: cz - 3.5, maxZ: cz + 0.5 });

    // Overhead studio lighting truss spanning the cyclorama cove
    addBox(group, 9.8, 0.34, 1.2, cx + 9.2, 4.9, cz - 12.2, steel, false, true);
    addBox(group, 9.4, 0.10, 0.16, cx + 9.2, 4.72, cz - 11.6, makeMat(0xfff1d6, { emissive: 0xffe4b5, emissiveIntensity: 1.1 }), false, false);

    // Glowing vertical acoustic sound-bar columns flanking the Podcast Studio
    [-14.3, -2.7].forEach((sx, idx) => {
      for (let b = 0; b < 3; b++) {
        const barH = 1.6 + (b % 2) * 1.4;
        addBox(group, 0.24, barH, 0.24, cx + sx, barH / 2 + 0.1, cz - 6.8 - b * 0.65, makeMat(idx === 0 ? 0xfb7185 : 0xa855f7, { emissive: idx === 0 ? 0xf43f5e : 0x9333ea, emissiveIntensity: 1.05 }), false, false);
      }
    });

    // Glass Interior-Mapped Podcast Recording Studio + Glowing "ON AIR" Sign!
    addInteriorMappedBuilding(group, 10.6, 4.2, 6.8, cx - 8.5, cz - 10.5, {
      wallColor: 0x2c2e3b, floorColor: 0x4e3929, accentLight: 0xffa67a, roomsX: 3, roomsY: 1,
    });
    colliders.push({ minX: cx - 14.0, maxX: cx - 3.0, minZ: cz - 14.1, maxZ: cz - 6.9 });
    const onAirMat = makeMat(0xff4757, { emissive: 0xef4444, emissiveIntensity: 2.4, toneMapped: false });
    addBox(group, 2.4, 0.52, 0.16, cx - 8.5, 4.85, cz - 7.1, onAirMat, false, false);

    // Photography Cyclorama Cove + Twin Studio Softboxes on Tripods!
    addBox(group, 9.5, 0.12, 8.2, cx + 9.2, 0.06, cz - 10.0, makeMat(0xf4f3ef, { roughness: 0.78 }), true, false);
    addBox(group, 9.5, 4.6, 0.28, cx + 9.2, 2.36, cz - 14.0, makeMat(0xf8f7f4, { roughness: 0.85 }), true, true);
    colliders.push({ minX: cx + 4.4, maxX: cx + 14.0, minZ: cz - 14.3, maxZ: cz - 13.7 });
    [[cx + 5.8, cz - 8.2, 0.45], [cx + 12.6, cz - 8.2, -0.45]].forEach(([sx, sz, ry]) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.6, 8), steel);
      stand.position.set(sx, 1.3, sz);
      group.add(stand);
      const box = addBox(group, 1.1, 1.3, 0.26, sx, 2.65, sz, makeMat(0xffffff, { emissive: 0xfff5e0, emissiveIntensity: 1.5, toneMapped: false }));
      box.rotation.y = ry;
    });

    // Creator Collaboration Lounge & Editing Table
    placeGLB(ctx, 'collab_table', cx - 6.5, cz + 8.5, 0, 1.0, [1.75, 0.72]);
    [-0.95, 0.95].forEach((ox, i) => {
      placeGLB(ctx, 'chair', cx - 6.5 + ox, cz + 9.75, 0, 1.0);
      placeGLB(ctx, 'chair', cx - 6.5 + ox, cz + 7.25, Math.PI, 1.0);
      seats.push({ id: `cr-ch-s-${i}`, label: 'Studio Chair', x: cx - 6.5 + ox, y: 0.30, z: cz + 9.75, rotY: Math.PI });
      seats.push({ id: `cr-ch-n-${i}`, label: 'Studio Chair', x: cx - 6.5 + ox, y: 0.30, z: cz + 7.25, rotY: 0 });
    });
    placeGLB(ctx, 'whiteboard', cx - 6.5, cz + 5.0, 0, 1.0, [2.0, 0.4]);

    placeGLB(ctx, 'coffee_table', cx + 9.5, cz + 9.5, 0, 1.0, [0.95, 0.95]);
    placeGLB(ctx, 'lounge_sofa', cx + 9.5, cz + 7.15, Math.PI, 1.0, [1.3, 0.5]);
    placeGLB(ctx, 'lounge_sofa', cx + 9.5, cz + 11.85, 0, 1.0, [1.3, 0.5]);
    seats.push({ id: 'cr-sofa-n', label: 'Creator Sofa', x: cx + 9.5, y: 0.30, z: cz + 7.25, rotY: 0 });
    seats.push({ id: 'cr-sofa-s', label: 'Creator Sofa', x: cx + 9.5, y: 0.30, z: cz + 11.75, rotY: Math.PI });

    [[-17, 14], [17, 14], [0, -17]].forEach(([dx, dz], i) => placeScan(ctx, 'potted_plant_02', cx + dx, cz + dz, i, 1.9));
    addSignBoard(group, 'CREATOR ISLAND', 'Podcast Studio · Photo Cove · Collab', cx - 12, 0, cz + 19, -0.35, '#fb7185');
  } else if (type === 'career') {
    // === 3. CAREER & OPPORTUNITY ISLAND (Company Booths + Private Interview Pods + Mentorship Plaza!) ===
    addOuterAtmosphere(ctx, { baseColor: 0xd0c9bc, altColor: 0xaab0b8, pathColor: 0x3b4859, edgeColor: 0x263140, seed: 3.7 }, 0x82b2e0);
    addOuterLandscaping(ctx, 0x38bdf8, 0x4f7865);

    // Central Mentorship Reflection Fountain Plaza + Sculptural Rotating Brass Compass Arch!
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.34, 36), stone);
    rim.position.set(cx, 0.17, cz);
    rim.receiveShadow = true;
    group.add(rim);
    group.add(createPlanarReflectivePool(new THREE.CircleGeometry(4.2, 36), [cx, 0.35, cz], uTime, 0x457f9e));
    const fountainCol = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 1.4, 16), stone);
    fountainCol.position.set(cx, 0.9, cz);
    group.add(fountainCol);
    const compassG = new THREE.Group();
    compassG.position.set(cx, 3.3, cz);
    compassG.add(new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.10, 10, 36), bronze));
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.06, 8, 28), makeMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.15 }));
    innerRing.rotation.y = Math.PI / 2;
    compassG.add(innerRing);
    group.add(compassG);
    animatedProps.push({ obj: compassG, kind: 'spin', speed: 0.45, axis: 'y' });
    colliders.push({ minX: cx - 4.8, maxX: cx + 4.8, minZ: cz - 4.8, maxZ: cz + 4.8 });

    // 4 WFC-arranged Company Recruitment Booths (Interior-Mapped!)
    const booths: Array<[number, number, string, string]> = [
      [-13.0, -13.0, 'TECH CORPS', '#38bdf8'],
      [ 13.0, -13.0, 'DESIGN LABS', '#a78bfa'],
      [-13.0,  13.0, 'AI VENTURES', '#34d399'],
      [ 13.0,  13.0, 'GREEN TECH', '#fbbf24'],
    ];
    booths.forEach(([dx, dz, label, acc]) => {
      addInteriorMappedBuilding(group, 6.2, 3.8, 4.4, cx + dx, cz + dz, {
        wallColor: 0xe3e7ed, floorColor: 0x3e4756, accentLight: 0xfff0d4, roomsX: 2, roomsY: 2,
      });
      // Sleek cantilevered boutique pavilion canopy with themed glowing trim
      addBox(group, 6.8, 0.24, 5.2, cx + dx, 4.02, cz + dz, steel, true, true);
      addBox(group, 6.8, 0.10, 0.16, cx + dx, 3.92, cz + dz + (dz < 0 ? 2.55 : -2.55), makeMat(new THREE.Color(acc).getHex(), { emissive: new THREE.Color(acc).getHex(), emissiveIntensity: 1.0 }), false, false);
      colliders.push({ minX: cx + dx - 3.3, maxX: cx + dx + 3.3, minZ: cz + dz - 2.4, maxZ: cz + dz + 2.4 });
      addSignBoard(group, label, 'Hiring · Interviews · Internships', cx + dx, 0, cz + dz + (dz < 0 ? 3.2 : -3.2), dz < 0 ? 0 : Math.PI, acc);
    });

    // 2 Semi-private 1-on-1 Interview Pods (tables + facing chairs!)
    [[-12.5, 0], [12.5, 0]].forEach(([dx, dz], i) => {
      placeGLB(ctx, 'collab_table', cx + dx, cz + dz, Math.PI / 2, 0.9, [0.7, 1.5]);
      placeGLB(ctx, 'chair', cx + dx - 1.35, cz + dz, -Math.PI / 2, 1.0);
      placeGLB(ctx, 'chair', cx + dx + 1.35, cz + dz, Math.PI / 2, 1.0);
      seats.push({ id: `int-pod-a-${i}`, label: 'Interview Seat', x: cx + dx - 1.35, y: 0.30, z: cz + dz, rotY: Math.PI / 2 });
      seats.push({ id: `int-pod-b-${i}`, label: 'Interview Seat', x: cx + dx + 1.35, y: 0.30, z: cz + dz, rotY: -Math.PI / 2 });
    });

    [[-7.5, -14], [7.5, -14], [-7.5, 14], [7.5, 14]].forEach(([dx, dz], i) => placeScan(ctx, 'potted_plant_02', cx + dx, cz + dz, i, 1.8));
    addSignBoard(group, 'CAREER ISLAND', 'Company Booths · Interview Pods', cx - 10, 0, cz + 20, 0.3, '#38bdf8');
  } else if (type === 'innovation') {
    // === 4. INNOVATION ISLAND (Daylight AI & Robotics Showroom + Kinetic Exhibits + Interior-Mapped Labs!) ===
    addOuterAtmosphere(ctx, { baseColor: 0xc2ccd6, altColor: 0x9aa9b8, pathColor: 0x3b4d63, edgeColor: 0x202b3a, seed: 4.9 }, 0x7dd3fc);
    addOuterLandscaping(ctx, 0x0ea5e9, 0x456b72);
    group.add(createCrepuscularRays([cx, 0.2, cz], 0xe0f2fe, 4, 14));

    // Futuristic curved titanium canopy arch spanning over all 3 Robotics & AI exhibits!
    const labArch = new THREE.Mesh(new THREE.TorusGeometry(13.8, 0.34, 10, 48, Math.PI), steel);
    labArch.position.set(cx, 0.0, cz - 1.5);
    group.add(labArch);
    const labArchGlow = new THREE.Mesh(new THREE.TorusGeometry(13.35, 0.10, 8, 48, Math.PI), makeMat(0x0ea5e9, { emissive: 0x0ea5e9, emissiveIntensity: 1.25 }));
    labArchGlow.position.set(cx, 0.0, cz - 1.5);
    group.add(labArchGlow);
    // Sleek glowing vertical glass fins flanking the AI Research Lab Pavilion
    [-7.8, 7.8].forEach((fx) => {
      addBox(group, 0.22, 5.2, 6.8, cx + fx, 2.6, cz - 14.2, makeMat(0x7dd3fc, { transparent: true, opacity: 0.35, emissive: 0x0ea5e9, emissiveIntensity: 0.35 }), false, false);
    });

    // Curved glass-and-brushed-steel AI Research Lab Pavilion (Interior-Mapped!)
    addInteriorMappedBuilding(group, 14.0, 4.8, 6.2, cx, cz - 14.2, {
      wallColor: 0xdbe5ef, floorColor: 0x334155, accentLight: 0xbae6fd, roomsX: 4, roomsY: 2,
    });
    colliders.push({ minX: cx - 7.2, maxX: cx + 7.2, minZ: cz - 17.5, maxZ: cz - 11.0 });

    // 3 Animated Robotics & AI Exhibition Pedestals (clean daylight brushed metal + cyan glass!)
    const displayColors = [0x0ea5e9, 0x10b981, 0xf59e0b];
    [-9.5, 0, 9.5].forEach((ox, idx) => {
      const px = cx + ox;
      const pz = cz - 1.5;
      addBox(group, 3.2, 0.92, 3.2, px, 0.46, pz, steel, true, true);
      addBox(group, 2.8, 0.08, 2.8, px, 0.95, pz, makeMat(displayColors[idx], { emissive: displayColors[idx], emissiveIntensity: 0.9 }), false, false);
      colliders.push({ minX: px - 1.7, maxX: px + 1.7, minZ: pz - 1.7, maxZ: pz + 1.7 });

      const exhibit = new THREE.Group();
      exhibit.position.set(px, idx === 0 ? 0.99 : 2.4, pz);
      if (idx === 0) {
        // Grounded multi-jointed futuristic Robotic Arm on turntable base
        const accentMat = makeMat(0x0ea5e9, { emissive: 0x0ea5e9, emissiveIntensity: 0.9 });
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.24, 18), steel);
        base.position.y = 0.12;
        exhibit.add(base);
        const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.42, 16), bronze);
        shoulder.position.y = 0.42;
        exhibit.add(shoulder);
        const lowerArm = new THREE.Group();
        lowerArm.position.set(0, 0.56, 0);
        lowerArm.rotation.z = -0.35;
        addBox(lowerArm, 0.28, 1.25, 0.28, 0, 0.62, 0, stone, false, true);
        const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.36, 14), steel);
        elbow.rotation.x = Math.PI / 2;
        elbow.position.set(0, 1.26, 0);
        lowerArm.add(elbow);
        const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.03, 8, 16), accentMat);
        ledRing.position.set(0, 1.26, 0.19);
        lowerArm.add(ledRing);
        const forearm = new THREE.Group();
        forearm.position.set(0, 1.26, 0);
        forearm.rotation.z = 1.15;
        addBox(forearm, 0.22, 1.05, 0.22, 0, 0.52, 0, stone, false, true);
        const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 12), bronze);
        wrist.position.set(0, 1.06, 0);
        forearm.add(wrist);
        // Twin gripper claw fingers
        addBox(forearm, 0.06, 0.30, 0.10, -0.10, 1.26, 0, steel, false, true);
        addBox(forearm, 0.06, 0.30, 0.10, 0.10, 1.26, 0, steel, false, true);
        lowerArm.add(forearm);
        exhibit.add(lowerArm);
      } else if (idx === 1) {
        // Kinetic AI Neural Globe with twin counter-orbiting satin-brass data rings
        exhibit.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), makeMat(0x38bdf8, { wireframe: true, emissive: 0x0ea5e9, emissiveIntensity: 0.9 })));
        exhibit.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), makeMat(0xe0f2fe, { metalness: 0.85, roughness: 0.15 })));
        const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.055, 8, 36), bronze);
        r1.rotation.x = Math.PI / 3;
        exhibit.add(r1);
        const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.04, 8, 36), makeMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.0 }));
        r2.rotation.y = Math.PI / 3;
        exhibit.add(r2);
      } else {
        // Prototype Autonomous Drone Quad
        addBox(exhibit, 1.4, 0.25, 0.8, 0, 0, 0, steel, false, true);
        [[-0.9, -0.7], [0.9, -0.7], [-0.9, 0.7], [0.9, 0.7]].forEach(([rx, rz]) => {
          const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.05, 8, 18), bronze);
          rotor.rotation.x = Math.PI / 2;
          rotor.position.set(rx, 0.16, rz);
          exhibit.add(rotor);
        });
      }
      group.add(exhibit);
      animatedProps.push({ obj: exhibit, kind: 'spin', speed: idx === 1 ? 0.55 : 0.35, axis: 'y' });
      if (idx !== 0) {
        animatedProps.push({ obj: exhibit, kind: 'bob', speed: 1.4, baseY: 2.4, amp: 0.18, phase: idx });
      }
    });

    // Prototype Collaboration Pods below
    [[-10.5, 12.0], [10.5, 12.0]].forEach(([dx, dz], i) => {
      placeGLB(ctx, 'collab_table', cx + dx, cz + dz, 0, 1.0, [1.75, 0.72]);
      placeGLB(ctx, 'whiteboard', cx + dx, cz + dz - 3.3, 0, 1.0, [2.0, 0.4]);
      placeGLB(ctx, 'chair', cx + dx - 0.9, cz + dz + 1.25, 0, 1.0);
      placeGLB(ctx, 'chair', cx + dx + 0.9, cz + dz + 1.25, 0, 1.0);
      seats.push({ id: `inv-ch-${i}-a`, label: 'Lab Chair', x: cx + dx - 0.9, y: 0.30, z: cz + dz + 1.25, rotY: Math.PI });
      seats.push({ id: `inv-ch-${i}-b`, label: 'Lab Chair', x: cx + dx + 0.9, y: 0.30, z: cz + dz + 1.25, rotY: Math.PI });
    });
    addSignBoard(group, 'INNOVATION ISLAND', 'AI Demos · Robotics · Prototypes', cx + 11, 0, cz + 19, -0.35, '#0ea5e9');
  } else if (type === 'learning') {
    // === 5. LEARNING ISLAND (Open-Air Workshop Classroom + Library Pavilion + Mentorship Circles!) ===
    addOuterAtmosphere(ctx, { baseColor: 0xd8cbb6, altColor: 0x8ea378, pathColor: 0x6b533b, edgeColor: 0x453b31, seed: 5.5 }, 0xf5d6a4);
    addOuterLandscaping(ctx, 0xd97706, 0x6d8452);
    group.add(createCrepuscularRays([cx - 3, 0.2, cz - 8], 0xffe8bf, 3, 12));

    // Grand Limestone Colonnade Pergola framing the Library entrance!
    for (let c = -3; c <= 3; c++) {
      addBox(group, 0.42, 4.4, 0.42, cx + c * 2.2, 2.2, cz - 10.6, stone, true, true);
    }
    addBox(group, 14.8, 0.40, 1.8, cx, 4.55, cz - 10.6, walnut, true, true);

    // Sculptural Rotating Brass Armillary Knowledge Sphere in the east reading court!
    addBox(group, 2.6, 0.42, 2.6, cx + 10.2, 0.21, cz - 3.5, stone, true, true);
    const armillaryG = new THREE.Group();
    armillaryG.position.set(cx + 10.2, 2.45, cz - 3.5);
    [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((ang) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.065, 10, 36), bronze);
      ring.rotation.y = ang;
      ring.rotation.x = Math.PI / 6;
      armillaryG.add(ring);
    });
    armillaryG.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), makeMat(0xf59e0b, { emissive: 0xd97706, emissiveIntensity: 0.95 })));
    group.add(armillaryG);
    animatedProps.push({ obj: armillaryG, kind: 'spin', speed: 0.36, axis: 'y' });
    colliders.push({ minX: cx + 8.7, maxX: cx + 11.7, minZ: cz - 5.0, maxZ: cz - 2.0 });

    // Warm Limestone Library Pavilion (Interior-Mapped reading rooms!)
    addInteriorMappedBuilding(group, 13.0, 4.4, 5.8, cx, cz - 14.5, {
      wallColor: 0xe8dcc8, floorColor: 0x63452d, accentLight: 0xffd594, roomsX: 4, roomsY: 2,
    });
    colliders.push({ minX: cx - 6.7, maxX: cx + 6.7, minZ: cz - 17.6, maxZ: cz - 11.4 });

    // Open-Air Workshop Classroom with Whiteboard & Facing Student Rows
    placeGLB(ctx, 'whiteboard', cx - 11.5, cz - 3.5, Math.PI / 2, 1.25, [0.5, 2.2]);
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const bx = cx - 7.5 + row * 3.0;
        const bz = cz - 3.5 + col * 3.2;
        placeGLB(ctx, 'bench', bx, bz, Math.PI / 2, 0.92, [0.5, 1.0]);
        seats.push({ id: `learn-b-${row}-${col}`, label: 'Classroom Bench', x: bx, y: 0.34, z: bz, rotY: -Math.PI / 2 });
      }
    }

    // 2 Shaded Mentorship Study Circles
    [[9.5, -2.5], [0, 12.5]].forEach(([dx, dz], i) => {
      placeGLB(ctx, 'pergola', cx + dx, cz + dz, 0, 1.0);
      placeGLB(ctx, 'collab_table', cx + dx, cz + dz, 0, 1.0, [1.75, 0.72]);
      [-0.95, 0.95].forEach((ox, k) => {
        placeGLB(ctx, 'chair', cx + dx + ox, cz + dz + 1.25, 0, 1.0);
        placeGLB(ctx, 'chair', cx + dx + ox, cz + dz - 1.25, Math.PI, 1.0);
        seats.push({ id: `lrn-s-${i}-${k}`, label: 'Study Chair', x: cx + dx + ox, y: 0.30, z: cz + dz + 1.25, rotY: Math.PI });
        seats.push({ id: `lrn-n-${i}-${k}`, label: 'Study Chair', x: cx + dx + ox, y: 0.30, z: cz + dz - 1.25, rotY: 0 });
      });
    });

    [[-17, 12], [17, 12], [-17, -14], [17, -14]].forEach(([dx, dz], i) => placeScan(ctx, 'potted_plant_02', cx + dx, cz + dz, i, 1.8));
    addSignBoard(group, 'LEARNING ISLAND', 'Workshops · Classrooms · Mentorship', cx + 11.5, 0, cz + 19, -0.35, '#d97706');
  } else if (type === 'community') {
    // === 6. GLOBAL COMMUNITY ISLAND (Rotating World Compass Globe + 6 Cultural Kiosks + Gathering Ring!) ===
    addOuterAtmosphere(ctx, { baseColor: 0xd9cdb8, altColor: 0x93a884, pathColor: 0xc29563, edgeColor: 0x4c4a46, seed: 6.8 }, 0x95c8e8);
    addOuterLandscaping(ctx, 0x10b981, 0x568259);

    // Central Elevated Circular Amphitheater Step Ring + Sculptural Rotating World Globe with glowing latitude rings!
    const stepBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.9, 0.30, 32), stone);
    stepBase.position.set(cx, 0.15, cz);
    stepBase.receiveShadow = true;
    group.add(stepBase);
    addBox(group, 4.4, 0.52, 4.4, cx, 0.26, cz, stone, true, true);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(2.05, 28, 22),
      makeMat(0x2b7cb3, { roughness: 0.28, metalness: 0.28, envMapIntensity: 1.25 })
    );
    globe.position.set(cx, 3.25, cz);
    globe.castShadow = true;
    group.add(globe);
    const equator = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.08, 10, 48), bronze);
    equator.position.set(cx, 3.25, cz);
    equator.rotation.x = Math.PI / 2 - 0.35;
    group.add(equator);
    const orbitGlow = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.055, 8, 48), makeMat(0x34d399, { emissive: 0x10b981, emissiveIntensity: 1.1 }));
    orbitGlow.position.set(cx, 3.25, cz);
    orbitGlow.rotation.y = Math.PI / 4;
    orbitGlow.rotation.x = 0.55;
    group.add(orbitGlow);
    animatedProps.push({ obj: globe, kind: 'spin', speed: 0.35, axis: 'y' });
    animatedProps.push({ obj: equator, kind: 'spin', speed: -0.22, axis: 'z' });
    animatedProps.push({ obj: orbitGlow, kind: 'spin', speed: 0.28, axis: 'x' });
    colliders.push({ minX: cx - 2.6, maxX: cx + 2.6, minZ: cz - 2.6, maxZ: cz + 2.6 });

    // 6 Cultural Exhibition Kiosks arranged harmoniously around the globe
    const regions: Array<[string, number]> = [
      ['ASIA', 0xef4444], ['EUROPE', 0x3b82f6], ['AMERICAS', 0x10b981],
      ['AFRICA', 0xf59e0b], ['OCEANIA', 0x06b6d4], ['MIDDLE EAST', 0xa855f7],
    ];
    regions.forEach(([title, flagHex], i) => {
      const ang = (i / 6) * Math.PI * 2 + 0.25;
      const kx = cx + Math.cos(ang) * 13.8;
      const kz = cz + Math.sin(ang) * 13.8;
      addBox(group, 3.6, 0.24, 2.4, kx, 0.12, kz, walnut, true, true);
      addBox(group, 3.4, 2.6, 0.18, kx, 1.54, kz, makeMat(flagHex, { roughness: 0.55 }), true, true);
      addBox(group, 3.8, 0.18, 2.8, kx, 2.95, kz, stone, true, true);
      // Sloped pavilion roof accent + warm glowing fascia strip
      const capRoof = new THREE.Mesh(new THREE.ConeGeometry(2.65, 1.05, 4), steel);
      capRoof.position.set(kx, 3.55, kz);
      capRoof.rotation.y = Math.PI / 4;
      group.add(capRoof);
      addBox(group, 3.85, 0.08, 0.12, kx, 2.88, kz + 1.38, makeMat(flagHex, { emissive: flagHex, emissiveIntensity: 0.85 }), false, false);
      // Radial stepping walkway strip connecting center globe to each cultural kiosk
      const ray = addBox(group, 1.25, 0.025, 9.2, (cx + kx) / 2, 0.032, (cz + kz) / 2, makeMat(0xcabca5, { roughness: 0.72 }), true, false);
      ray.rotation.y = Math.atan2(kx - cx, kz - cz);
      colliders.push({ minX: kx - 1.9, maxX: kx + 1.9, minZ: kz - 1.4, maxZ: kz + 1.4 });
      if (i % 2 === 0) {
        const bx = cx + Math.cos(ang) * 7.6;
        const bz = cz + Math.sin(ang) * 7.6;
        placeGLB(ctx, 'bench', bx, bz, Math.PI / 2 - ang, 1.0, [0.9, 0.9]);
        seats.push({ id: `comm-b-${i}`, label: `${title} Bench`, x: bx, y: 0.34, z: bz, rotY: -ang - Math.PI / 2 });
      }
    });

    [[-18, -14], [18, -14], [-18, 14], [18, 14]].forEach(([dx, dz], i) => placeScan(ctx, 'potted_plant_02', cx + dx, cz + dz, i, 1.9));
    addSignBoard(group, 'GLOBAL COMMUNITY', 'Cultures · Meetups · Shared Interests', cx - 10, 0, cz + 20, 0.35, '#10b981');
  } else if (type === 'relaxation') {
    // === 7. RELAXATION ISLAND (Landscaped Sanctuary + Mirror Pool + Linen Cabanas + Ferns & Boulders!) ===
    addOuterAtmosphere(ctx, { baseColor: 0x6f9458, altColor: 0x527541, pathColor: 0xd8cbb6, edgeColor: 0x9b8c78, seed: 7.4 }, 0xa8d8cb);
    addOuterLandscaping(ctx, 0x34d399, 0x5f8f66, [[-20, -19], [20, -19], [-20, 19], [20, 19]]);
    group.add(createCrepuscularRays([cx + 2, 0.2, cz - 2], 0xffe8c2, 3, 12));

    // Serene Central Planar Reflection Mirror Pool with Water Caustics + Floating Lotus Lanterns!
    addBox(group, 15.6, 0.28, 15.6, cx, 0.14, cz - 4.5, stone, true, true);
    group.add(createPlanarReflectivePool(new THREE.PlaneGeometry(14.6, 14.6), [cx, 0.30, cz - 4.5], uTime, 0x3b8f9c));
    colliders.push({ minX: cx - 7.9, maxX: cx + 7.9, minZ: cz - 12.4, maxZ: cz + 3.4 });
    // Sculptural Sanctuary Wooden Torii Arch framing the south edge of the calm mirror pool
    const toriiMat = makeMat(0x7c482c, { roughness: 0.62 });
    [-4.2, 4.2].forEach((tx) => addBox(group, 0.36, 4.2, 0.36, cx + tx, 2.1, cz + 4.3, toriiMat, true, true));
    addBox(group, 10.6, 0.34, 0.65, cx, 4.15, cz + 4.3, toriiMat, true, true);
    addBox(group, 9.2, 0.20, 0.42, cx, 3.45, cz + 4.3, bronze, true, true);
    // Softly bobbing glowing lotus lanterns floating gently on the reflection pool
    [[-3.8, -7.2], [3.6, -2.1], [-1.2, -1.8], [4.2, -8.5], [-4.8, -2.8], [0.6, -8.8]].forEach(([lx, lz], i) => {
      const lotus = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10),
        makeMat(0xfde68a, { emissive: 0xfbbf24, emissiveIntensity: 1.0 })
      );
      lotus.scale.set(1.2, 0.48, 1.2);
      lotus.position.set(cx + lx, 0.36, cz + lz);
      group.add(lotus);
      animatedProps.push({ obj: lotus, kind: 'bob', speed: 0.9 + (i % 3) * 0.2, baseY: 0.36, amp: 0.04, phase: i });
    });

    // 2 Shaded White-Linen Garden Lounge Cabanas
    const linen = makeMat(0xf4efe6, { roughness: 0.9 });
    [-12.5, 12.5].forEach((dx, i) => {
      placeGLB(ctx, 'pergola', cx + dx, cz + 12.0, 0, 1.0);
      addBox(group, 6.2, 0.08, 6.2, cx + dx, 3.65, cz + 12.0, linen, true, true);
      placeGLB(ctx, 'coffee_table', cx + dx, cz + 12.0, 0, 1.0, [0.95, 0.95]);
      placeGLB(ctx, 'lounge_sofa', cx + dx, cz + 9.65, Math.PI, 1.0, [1.3, 0.5]);
      placeGLB(ctx, 'lounge_sofa', cx + dx, cz + 14.35, 0, 1.0, [1.3, 0.5]);
      seats.push({ id: `rel-s-n-${i}`, label: 'Garden Sofa', x: cx + dx, y: 0.30, z: cz + 9.75, rotY: 0 });
      seats.push({ id: `rel-s-s-${i}`, label: 'Garden Sofa', x: cx + dx, y: 0.30, z: cz + 14.25, rotY: Math.PI });
    });

    // Peaceful garden benches facing the calm mirror pool
    [[-12.5, -4.5, -Math.PI / 2, Math.PI / 2], [12.5, -4.5, Math.PI / 2, -Math.PI / 2]].forEach(([dx, dz, glbR, avR], i) => {
      placeGLB(ctx, 'bench', cx + dx, cz + dz, glbR, 1.0, [0.5, 1.2]);
      seats.push({ id: `rel-pool-b-${i}`, label: 'Pool Bench', x: cx + dx, y: 0.34, z: cz + dz, rotY: avR });
    });

    // Lush photoscanned coastal ferns & natural stone boulders framing the sanctuary
    [[-17, -14], [17, -14], [-10, -16], [10, -16], [-18, 4], [18, 4]].forEach(([dx, dz], i) => placeScan(ctx, 'fern_02', cx + dx, cz + dz, i * 0.9, 2.0));
    [[-16, -10], [16, -10], [-4, -17], [4, -17]].forEach(([dx, dz], i) => placeScan(ctx, 'rock_07', cx + dx, cz + dz, i * 1.4, 1.15));
    addSignBoard(group, 'RELAXATION ISLAND', 'Garden Sanctuary · Quiet Lounges', cx - 10, 0, cz - 20, 0.35, '#34d399');
  }
}
