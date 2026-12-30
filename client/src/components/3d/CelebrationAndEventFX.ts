import * as THREE from 'three';
import { CAMPUS_ISLANDS, getIslandHalf } from './chunks/RegionChunk';
import { TREASURE_CLUES, type TreasureClue } from '@/lib/eventSystem';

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

  // Outer deep maroon halo
  const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, 240);
  bg.addColorStop(0, 'rgba(130, 18, 56, 0.92)');
  bg.addColorStop(0.65, 'rgba(92, 16, 48, 0.78)');
  bg.addColorStop(1, 'rgba(92, 16, 48, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 245, 0, Math.PI * 2);
  ctx.fill();

  const rings: Array<{ count: number; r: number; len: number; wid: number; color: string; stroke?: string }> = [
    { count: 24, r: 178, len: 56, wid: 18, color: '#ff9933', stroke: '#ffe699' }, // saffron outer petals
    { count: 16, r: 138, len: 48, wid: 22, color: '#e91e63', stroke: '#ffd54f' }, // rani magenta
    { count: 16, r: 100, len: 40, wid: 16, color: '#00bfa5', stroke: '#fff59d' }, // emerald peacock
    { count: 12, r: 66, len: 34, wid: 18, color: '#ffca28', stroke: '#ff6f00' },  // marigold gold
    { count: 8, r: 34, len: 24, wid: 14, color: '#ff5722', stroke: '#fff8e1' },   // inner vermilion lotus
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

  // Sparkling white & gold dot border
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

  // Ornamental gold double border
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 1000, 232);
  ctx.strokeStyle = '#ff9800';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 976, 208);

  // Decorative sparkle stars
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

export interface CelebrationRig {
  group: THREE.Group;
  update: (t: number, dt: number) => void;
  setVisible: (v: boolean) => void;
  dispose: () => void;
}

/**
 * Festive Indian Celebration (Diwali/Marigold Torans, Brass Diyas, Rangoli Mandalas,
 * Floating Sky Lanterns) + Happy New Year 2027 Banner Arch!
 * Hidden instantaneously (`visible = false`) when Founder switches back to Normal theme.
 */
export function buildCelebrationTheme(): CelebrationRig {
  const group = new THREE.Group();
  group.name = 'nw-celebration-theme';
  group.visible = false;

  const disposables: Array<{ dispose: () => void }> = [];

  // 1) Vibrant Rangoli Mandalas at Welcome Plaza & 4 Primary Hub entrances
  const rangoliTex = createRangoliTexture();
  disposables.push(rangoliTex);
  const rangoliMat = new THREE.MeshBasicMaterial({
    map: rangoliTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  disposables.push(rangoliMat);
  const rangoliGeo = new THREE.PlaneGeometry(5.8, 5.8);
  rangoliGeo.rotateX(-Math.PI / 2);
  disposables.push(rangoliGeo);

  const rangoliSpots: Array<[number, number, number, number]> = [
    [0, 0.04, 15.8, 1.05],
    [0, 0.04, -15.8, 0.92],
    [15.8, 0.04, 0, 0.92],
    [-15.8, 0.04, 0, 0.92],
    [0, 0.04, 84, 1.0],
    [84, 0.04, 15.5, 0.85],
    [-84, 0.04, 15.5, 0.85],
    [0, 0.04, -67.5, 0.95],
  ];
  rangoliSpots.forEach(([x, y, z, s]) => {
    const m = new THREE.Mesh(rangoliGeo, rangoliMat);
    m.position.set(x, y, z);
    m.scale.setScalar(s);
    group.add(m);
  });

  // 2) Happy New Year 2027 Festive Arch on the north promenade facing Welcome Plaza spawn!
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, -18.5);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.72,
    roughness: 0.28,
    emissive: 0x5c3600,
    emissiveIntensity: 0.45,
  });
  const pillarGeo = new THREE.CylinderGeometry(0.24, 0.34, 6.2, 12);
  const bannerGeo = new THREE.PlaneGeometry(9.2, 2.3);
  const bannerTex = createNewYearBannerTexture();
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    emissive: 0xffffff,
    emissiveMap: bannerTex,
    emissiveIntensity: 0.92,
    roughness: 0.25,
    side: THREE.DoubleSide,
  });
  disposables.push(pillarMat, pillarGeo, bannerGeo, bannerTex, bannerMat);

  [-4.9, 4.9].forEach((px) => {
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(px, 3.1, 0);
    archGroup.add(p);
  });
  const banner = new THREE.Mesh(bannerGeo, bannerMat);
  banner.position.set(0, 5.55, 0);
  archGroup.add(banner);
  group.add(archGroup);

  // 3) Glowing Brass Diyas circling Welcome Plaza & primary bridge entrances (Instanced for 0 lag!)
  const diyaPositions: Array<[number, number, number]> = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    diyaPositions.push([Math.cos(a) * 11.8, 0.08, -2 + Math.sin(a) * 11.8]);
  }
  // Along the 4 main bridges from Welcome Plaza
  for (let d = 28; d <= 56; d += 7) {
    diyaPositions.push([-3.3, 0.14, d], [3.3, 0.14, d]);
    diyaPositions.push([-3.3, 0.14, -d], [3.3, 0.14, -d]);
    diyaPositions.push([d, 0.14, -3.3], [d, 0.14, 3.3]);
    diyaPositions.push([-d, 0.14, -3.3], [-d, 0.14, 3.3]);
  }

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
  diyaPositions.forEach(([x, y, z], i) => {
    _m.compose(new THREE.Vector3(x, y, z), _q, _s);
    bowls.setMatrixAt(i, _m);
    _m.compose(new THREE.Vector3(x, y + 0.19, z), _q, _s);
    flames.setMatrixAt(i, _m);
  });
  bowls.instanceMatrix.needsUpdate = true;
  flames.instanceMatrix.needsUpdate = true;
  group.add(bowls, flames);

  // 4) Marigold & Saffron/Gold Fairy-Light Toran Garlands draped across Welcome Plaza + bridges (Instanced!)
  const garlandPts: Array<{ x: number; y: number; z: number; col: number }> = [];
  const marigoldPalette = [0xff9800, 0xffc107, 0xff5722, 0xffe082, 0xe91e63];
  // Rotunda circle garland
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const droop = Math.sin((i % 8) / 8 * Math.PI) * 0.55;
    garlandPts.push({
      x: Math.cos(a) * 10.6,
      y: 4.9 - droop,
      z: -2 + Math.sin(a) * 10.6,
      col: marigoldPalette[i % marigoldPalette.length],
    });
  }
  // Overhead fairy light arcs on the 4 main bridges
  const addBridgeArc = (axis: 'x' | 'z', sign: number) => {
    for (let s = 26; s <= 58; s += 4) {
      const t = (s - 26) / 32;
      const arch = 3.9 + Math.sin(t * Math.PI) * 1.1;
      for (const side of [-3.3, 3.3]) {
        const px = axis === 'x' ? s * sign : side;
        const pz = axis === 'z' ? s * sign : side;
        garlandPts.push({ x: px, y: arch, z: pz, col: s % 8 === 0 ? 0xffe082 : 0xff9800 });
      }
    }
  };
  addBridgeArc('z', 1);
  addBridgeArc('z', -1);
  addBridgeArc('x', 1);
  addBridgeArc('x', -1);

  const orbGeo = new THREE.SphereGeometry(0.18, 8, 8);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(orbGeo, orbMat);
  const garlands = new THREE.InstancedMesh(orbGeo, orbMat, garlandPts.length);
  const _c = new THREE.Color();
  garlandPts.forEach((p, i) => {
    _m.compose(new THREE.Vector3(p.x, p.y, p.z), _q, _s);
    garlands.setMatrixAt(i, _m);
    _c.setHex(p.col);
    garlands.setColorAt(i, _c);
  });
  garlands.instanceMatrix.needsUpdate = true;
  if (garlands.instanceColor) garlands.instanceColor.needsUpdate = true;
  group.add(garlands);

  // 5) Floating Diwali Sky Lanterns drifting magically over the ocean around the hubs!
  const lanternCount = 60;
  const lanternGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.62, 8);
  const lanternMat = new THREE.MeshBasicMaterial({
    color: 0xffc66d,
    transparent: true,
    opacity: 0.9,
  });
  disposables.push(lanternGeo, lanternMat);
  const lanterns = new THREE.InstancedMesh(lanternGeo, lanternMat, lanternCount);
  const lanternData = Array.from({ length: lanternCount }, (_, i) => {
    const a = (i / lanternCount) * Math.PI * 2 + Math.random() * 0.5;
    const rad = 22 + Math.random() * 145;
    return {
      x: Math.cos(a) * rad,
      z: Math.sin(a) * rad,
      baseY: 5 + Math.random() * 34,
      speed: 0.6 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      scale: 0.75 + Math.random() * 0.85,
    };
  });
  group.add(lanterns);

  // Warm ambient celebration point light above Welcome Plaza
  const plazaGlow = new THREE.PointLight(0xffb347, 2.2, 42, 1.4);
  plazaGlow.position.set(0, 8, 2);
  group.add(plazaGlow);

  return {
    group,
    setVisible(v: boolean) {
      group.visible = v;
    },
    update(t: number, dt: number) {
      if (!group.visible) return;
      // Gentle living flicker on brass diya flames
      const flick = 0.88 + Math.sin(t * 9.5) * 0.1 + Math.sin(t * 17.3) * 0.06;
      flames.scale.setScalar(1);
      for (let i = 0; i < diyaPositions.length; i++) {
        const [x, y, z] = diyaPositions[i];
        const f = flick + Math.sin(t * 6.5 + i * 1.7) * 0.08;
        _s.set(f, f * 1.05, f);
        _m.compose(new THREE.Vector3(x, y + 0.19, z), _q, _s);
        flames.setMatrixAt(i, _m);
      }
      flames.instanceMatrix.needsUpdate = true;

      // Sky lanterns gently rising & resetting
      for (let i = 0; i < lanternCount; i++) {
        const l = lanternData[i];
        l.baseY += l.speed * dt;
        if (l.baseY > 44) l.baseY = 4 + Math.random() * 4;
        const swayX = l.x + Math.sin(t * 0.45 + l.phase) * 1.8;
        const swayZ = l.z + Math.cos(t * 0.35 + l.phase) * 1.8;
        _s.setScalar(l.scale);
        _m.compose(new THREE.Vector3(swayX, l.baseY, swayZ), _q, _s);
        lanterns.setMatrixAt(i, _m);
      }
      lanterns.instanceMatrix.needsUpdate = true;
      plazaGlow.intensity = 2.0 + Math.sin(t * 3.1) * 0.25;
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

/** Single glowing golden relic beacon shown at the player's current active Treasure Hunt clue! */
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

  // Tall soft golden skybeam so players spot their clue across islands!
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
      const rs = 1.0 + Math.sin(t * 4.0) * 0.14;
      ring.scale.setScalar(rs);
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
  color: THREE.Color;
}

export interface IslandFireworksRig {
  group: THREE.Group;
  launchAroundIsland: (centerX: number, centerZ: number, half: number) => void;
  launchCelebrationSalvo: () => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const MAX_FW_SPARKS = 1400;
const FW_COLORS = [0xffc107, 0xff5722, 0xe91e63, 0x00e5ff, 0x76ff03, 0xaa00ff, 0xfff59d, 0xff4081];

/**
 * Pooled GPU Points fireworks launched strictly from the SIDES / EDGES of the islands!
 * Zero lag even when many members launch celebratory salvos simultaneously.
 */
export function buildIslandFireworks(): IslandFireworksRig {
  const group = new THREE.Group();
  group.name = 'nw-island-fireworks';

  const positions = new Float32Array(MAX_FW_SPARKS * 3);
  const colors = new Float32Array(MAX_FW_SPARKS * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.95,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  group.add(pts);

  const rockets: ActiveRocket[] = [];
  const sparks: ActiveSpark[] = [];

  const spawnRocketFromEdge = (cx: number, cz: number, half: number, sideIndex: number) => {
    const offset = (Math.random() - 0.5) * half * 1.4;
    const margin = half + 2.2;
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
      y: 0.5,
      z: rz,
      vx: (Math.random() - 0.5) * 3.0,
      vy: 23 + Math.random() * 9,
      vz: (Math.random() - 0.5) * 3.0,
      targetY: 22 + Math.random() * 14,
      color: new THREE.Color(colHex),
    });
  };

  const explode = (r: ActiveRocket) => {
    const count = 78;
    const secondary = new THREE.Color(FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)]);
    for (let i = 0; i < count; i++) {
      if (sparks.length >= MAX_FW_SPARKS) sparks.shift();
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 7 + Math.random() * 13;
      const col = i % 3 === 0 ? secondary : r.color;
      sparks.push({
        x: r.x,
        y: r.y,
        z: r.z,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed + 2.5,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        life: 0,
        maxLife: 1.4 + Math.random() * 0.9,
        color: col,
      });
    }
  };

  return {
    group,
    launchAroundIsland(cx: number, cz: number, half: number) {
      // Launch 4 rockets simultaneously from all 4 outer sides of the island!
      for (let i = 0; i < 4; i++) {
        spawnRocketFromEdge(cx, cz, half, i);
      }
    },
    launchCelebrationSalvo() {
      // Grand multi-island side salvo (Welcome Plaza + 4 hubs)
      CAMPUS_ISLANDS.slice(0, 5).forEach((isl, idx) => {
        spawnRocketFromEdge(isl.cx, isl.cz, getIslandHalf(isl), idx);
        spawnRocketFromEdge(isl.cx, isl.cz, getIslandHalf(isl), idx + 2);
      });
    },
    update(dt: number) {
      // Advance rockets & leave shimmering launch tails
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.z += r.vz * dt;
        r.vy -= 4.5 * dt;
        if (sparks.length < MAX_FW_SPARKS) {
          sparks.push({
            x: r.x,
            y: r.y,
            z: r.z,
            vx: (Math.random() - 0.5) * 1.4,
            vy: -2.0,
            vz: (Math.random() - 0.5) * 1.4,
            life: 0,
            maxLife: 0.35,
            color: r.color,
          });
        }
        if (r.y >= r.targetY || r.vy <= 1.5) {
          explode(r);
          rockets.splice(i, 1);
        }
      }

      // Advance explosion sparks with gravity & smooth fade-out
      let activeCount = 0;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.vy -= 7.8 * dt;
        s.vx *= 0.985;
        s.vz *= 0.985;
      }

      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        const fade = Math.max(0, 1 - s.life / s.maxLife);
        positions[i * 3] = s.x;
        positions[i * 3 + 1] = s.y;
        positions[i * 3 + 2] = s.z;
        colors[i * 3] = s.color.r * fade;
        colors[i * 3 + 1] = s.color.g * fade;
        colors[i * 3 + 2] = s.color.b * fade;
        activeCount++;
      }
      geo.setDrawRange(0, activeCount);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

export { TREASURE_CLUES };
