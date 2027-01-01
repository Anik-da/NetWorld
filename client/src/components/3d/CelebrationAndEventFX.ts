import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CAMPUS_ISLANDS, getIslandHalf } from './chunks/RegionChunk';
import { TREASURE_CLUES, type TreasureClue } from '@/lib/eventSystem';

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
  const swayingLanterns: Array<{ obj: THREE.Object3D; phase: number; baseRotZ: number }> = [];
  const loader = new GLTFLoader();
  // Decorate EVERY island EXCEPT Solaris Party Arena (keeps Party Island's neon festival untouched!)
  const FESTIVE_ISLANDS = CAMPUS_ISLANDS.filter((isl) => isl.type !== 'party');

  // 1) Vibrant Rangoli Mandalas at ALL 12 non-party islands!
  const rangoliTex = createRangoliTexture();
  const rangoliMat = new THREE.MeshBasicMaterial({
    map: rangoliTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const rangoliGeo = new THREE.PlaneGeometry(5.6, 5.6);
  rangoliGeo.rotateX(-Math.PI / 2);
  disposables.push(rangoliTex, rangoliMat, rangoliGeo);

  const rangoliSpots: Array<[number, number, number, number]> = [
    [0, 0.04, 15.8, 1.05],
    [0, 0.04, -15.8, 0.90],
    [15.8, 0.04, 0, 0.90],
    [-15.8, 0.04, 0, 0.90],
    [0, 0.04, 98.5, 0.95],
    [84, 0.04, 15.5, 0.88],
    [-84, 0.04, 16.5, 0.88],
    [0, 0.04, -67.5, 0.95],
    [-56, 0.04, -162.5, 0.92],
    [56, 0.04, -145.5, 0.92],
    [-45.5, 0.04, 168.5, 0.90],
    [45.5, 0.04, 168.5, 0.90],
    [148.5, 0.04, 68.0, 0.90],
    [-158, 0.04, -43.5, 0.92],
    [-158, 0.04, 68.5, 0.92],
  ];
  rangoliSpots.forEach(([x, y, z, s]) => {
    const m = new THREE.Mesh(rangoliGeo, rangoliMat);
    m.position.set(x, y, z);
    m.scale.setScalar(s);
    group.add(m);
  });

  // 2) Happy New Year 2027 Festive Arch on the north promenade facing Welcome Plaza spawn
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

  // 3) Glowing Brass Diyas lining ALL 12 non-party islands + primary bridge entrances (Instanced!)
  const diyaPositions: Array<[number, number, number]> = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    diyaPositions.push([Math.cos(a) * 11.8, 0.08, -2 + Math.sin(a) * 11.8]);
  }
  FESTIVE_ISLANDS.forEach((isl) => {
    if (isl.type === 'plaza') return;
    const h = getIslandHalf(isl) - 1.6;
    // 12 warm glowing diyas framing every single island's 4 corners & edges!
    const offs = [-16, 0, 16];
    offs.forEach((o) => {
      diyaPositions.push(
        [isl.cx + o, 0.09, isl.cz + h],
        [isl.cx + o, 0.09, isl.cz - h],
        [isl.cx + h, 0.09, isl.cz + o],
        [isl.cx - h, 0.09, isl.cz + o]
      );
    });
  });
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

  // 4) Marigold & Saffron/Gold Fairy-Light Toran Garlands on ALL 12 non-party islands + main bridges (Instanced!)
  const garlandPts: Array<{ x: number; y: number; z: number; col: number }> = [];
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
  // Festive perimeter fairy-light string garlands bordering EVERY non-party island!
  FESTIVE_ISLANDS.forEach((isl, idx) => {
    const h = getIslandHalf(isl) - 0.8;
    const step = 6.0;
    for (let o = -h + 4; o <= h - 4; o += step) {
      const droop = Math.abs(Math.sin((o / h) * Math.PI * 2)) * 0.35;
      const col = marigoldPalette[(idx + Math.round(Math.abs(o))) % marigoldPalette.length];
      garlandPts.push(
        { x: isl.cx + o, y: 2.35 - droop, z: isl.cz + h, col },
        { x: isl.cx + o, y: 2.35 - droop, z: isl.cz - h, col },
        { x: isl.cx + h, y: 2.35 - droop, z: isl.cz + o, col },
        { x: isl.cx - h, y: 2.35 - droop, z: isl.cz + o, col }
      );
    }
  });
  const addBridgeArc = (axis: 'x' | 'z', sign: number) => {
    for (let s = 26; s <= 58; s += 3.2) {
      const t = (s - 26) / 32;
      const arch = 3.9 + Math.sin(t * Math.PI) * 1.15;
      for (const side of [-3.3, 3.3]) {
        const px = axis === 'x' ? s * sign : side;
        const pz = axis === 'z' ? s * sign : side;
        garlandPts.push({ x: px, y: arch, z: pz, col: marigoldPalette[Math.round(s) % marigoldPalette.length] });
      }
    }
  };
  addBridgeArc('z', 1);
  addBridgeArc('z', -1);
  addBridgeArc('x', 1);
  addBridgeArc('x', -1);

  const orbGeo = new THREE.SphereGeometry(0.17, 8, 8);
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

  // 5) REAL Blender-modeled Firecracker Mortar Crates (`firecracker_box.glb`) lining island outer sides!
  loader.load(
    '/models/firecracker_box.glb',
    (gltf) => {
      const proto = gltf.scene;
      proto.traverse((c: any) => {
        if (c.isMesh) {
          // Disable dynamic shadow casting on 96 decorative crates to keep frame rate silky smooth!
          c.castShadow = false;
          c.receiveShadow = false;
        }
      });
      // Place firecracker crates along the outer edges of ALL 12 non-party islands!
      const placements: Array<[number, number, number]> = [];
      FESTIVE_ISLANDS.forEach((isl) => {
        const edge = getIslandHalf(isl) - 1.3;
        placements.push(
          [isl.cx + edge, isl.cz + 10, -Math.PI / 2],
          [isl.cx + edge, isl.cz - 10, -Math.PI / 2],
          [isl.cx - edge, isl.cz + 10, Math.PI / 2],
          [isl.cx - edge, isl.cz - 10, Math.PI / 2],
          [isl.cx + 10, isl.cz + edge, Math.PI],
          [isl.cx - 10, isl.cz + edge, Math.PI],
          [isl.cx + 10, isl.cz - edge, 0],
          [isl.cx - 10, isl.cz - edge, 0]
        );
      });
      placements.forEach(([x, z, rotY]) => {
        const inst = proto.clone(true);
        inst.position.set(x, 0.02, z);
        inst.rotation.y = rotY;
        inst.scale.setScalar(1.35);
        group.add(inst);
      });
    },
    undefined,
    () => {}
  );

  // 6) REAL Blender-modeled Hanging Brass Filigree Lanterns (`festive_lantern.glb`) around Rotunda & bridges!
  loader.load(
    '/models/festive_lantern.glb',
    (gltf) => {
      const proto = gltf.scene;
      const hangingSpots: Array<[number, number, number, number]> = [];
      // 8 ornate brass lanterns circling Welcome Plaza Rotunda
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        hangingSpots.push([Math.cos(a) * 10.6, 4.1, -2 + Math.sin(a) * 10.6, 1.35]);
      }
      // Hanging along the 4 main bridges from Welcome Plaza
      const bridgePairs = [
        [0, 34], [0, 50], [0, -34], [0, -50],
        [34, 0], [50, 0], [-34, 0], [-50, 0],
      ];
      bridgePairs.forEach(([bx, bz]) => {
        if (bx === 0) {
          hangingSpots.push([-3.3, 4.2, bz, 1.15], [3.3, 4.2, bz, 1.15]);
        } else {
          hangingSpots.push([bx, 4.2, -3.3, 1.15], [bx, 4.2, 3.3, 1.15]);
        }
      });
      // Ornate golden corner lamp posts + hanging brass lanterns on ALL 11 other non-party islands!
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.6, 8);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xc9932e, metalness: 0.8, roughness: 0.3 });
      disposables.push(poleGeo, poleMat);
      const cornerCoords: Array<[number, number]> = [];
      FESTIVE_ISLANDS.forEach((isl) => {
        if (isl.type === 'plaza') return;
        const c = getIslandHalf(isl) - 2.2;
        cornerCoords.push(
          [isl.cx + c, isl.cz + c],
          [isl.cx - c, isl.cz + c],
          [isl.cx + c, isl.cz - c],
          [isl.cx - c, isl.cz - c]
        );
        hangingSpots.push(
          [isl.cx + c, 3.85, isl.cz + c, 1.2],
          [isl.cx - c, 3.85, isl.cz + c, 1.2],
          [isl.cx + c, 3.85, isl.cz - c, 1.2],
          [isl.cx - c, 3.85, isl.cz - c, 1.2]
        );
      });
      const polesMesh = new THREE.InstancedMesh(poleGeo, poleMat, cornerCoords.length);
      const _pm = new THREE.Matrix4();
      const _pq = new THREE.Quaternion();
      const _ps = new THREE.Vector3(1, 1, 1);
      cornerCoords.forEach(([px, pz], i) => {
        _pm.compose(new THREE.Vector3(px, 2.3, pz), _pq, _ps);
        polesMesh.setMatrixAt(i, _pm);
      });
      polesMesh.instanceMatrix.needsUpdate = true;
      group.add(polesMesh);
      // Flanking the Happy New Year 2027 Arch!
      hangingSpots.push([-4.9, 4.6, -17.6, 1.5], [4.9, 4.6, -17.6, 1.5]);

      hangingSpots.forEach(([x, y, z, sc], idx) => {
        const inst = proto.clone(true);
        inst.position.set(x, y, z);
        inst.scale.setScalar(sc);
        group.add(inst);
        swayingLanterns.push({ obj: inst, phase: idx * 0.8, baseRotZ: 0 });
      });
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
      // Update diya flames every other frame & reuse scratch Vector3 (zero GC pauses!)
      if ((flameTick++ & 1) === 0) {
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

      for (let i = 0; i < swayingLanterns.length; i++) {
        const sl = swayingLanterns[i];
        sl.obj.rotation.z = sl.baseRotZ + Math.sin(t * 1.6 + sl.phase) * 0.055;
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

const MAX_FW_SPARKS = 4500;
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
    size: 2.45,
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

  // Brief bright explosion flash light illuminating the sky & ocean
  const flashLight = new THREE.PointLight(0xffd54f, 0, 85, 1.2);
  group.add(flashLight);

  const rockets: ActiveRocket[] = [];
  const sparks: ActiveSpark[] = [];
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
    flashLight.position.set(r.x, r.y, r.z);
    flashLight.color.copy(r.color);
    flashLight.intensity = 15;

    const secondary = new THREE.Color(FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)]);
    if (r.style === 'willow') {
      // Massive shimmering golden drooping waterfall willow!
      const gold = new THREE.Color(0xffd268);
      for (let i = 0; i < 240; i++) {
        if (sparks.length >= MAX_FW_SPARKS) sparks.shift();
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 7 + Math.random() * 17;
        sparks.push({
          x: r.x, y: r.y, z: r.z,
          vx: Math.sin(phi) * Math.cos(theta) * speed,
          vy: Math.cos(phi) * speed * 0.85 + 4.8,
          vz: Math.sin(phi) * Math.sin(theta) * speed,
          life: 0, maxLife: 2.6 + Math.random() * 1.2,
          gravity: 5.4,
          color: i % 4 === 0 ? new THREE.Color(0xfffde7) : gold,
        });
      }
      return;
    }

    if (r.style === 'ring') {
      // Crisp triple-layer peony ring explosion!
      const ringTilt = (Math.random() - 0.5) * 0.65;
      for (let ring = 0; ring < 3; ring++) {
        const count = ring === 0 ? 84 : ring === 1 ? 60 : 36;
        const spd = ring === 0 ? 18 : ring === 1 ? 11.5 : 5.5;
        const col = ring === 0 ? r.color : ring === 1 ? secondary : new THREE.Color(0xfffde7);
        for (let i = 0; i < count; i++) {
          if (sparks.length >= MAX_FW_SPARKS) sparks.shift();
          const a = (i / count) * Math.PI * 2;
          const vx = Math.cos(a) * spd;
          const vy = Math.sin(a) * spd * Math.sin(ringTilt);
          const vz = Math.sin(a) * spd * Math.cos(ringTilt);
          sparks.push({
            x: r.x, y: r.y, z: r.z,
            vx, vy: vy + 1.8, vz,
            life: 0, maxLife: 1.9 + Math.random() * 0.6,
            gravity: 6.0,
            color: col,
          });
        }
      }
      return;
    }

    // Grand Chrysanthemum sphere with bright inner core & crackle tips
    for (let i = 0; i < 220; i++) {
      if (sparks.length >= MAX_FW_SPARKS) sparks.shift();
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const inner = i < 65;
      const speed = inner ? 4 + Math.random() * 7 : 12 + Math.random() * 15;
      sparks.push({
        x: r.x, y: r.y, z: r.z,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed + 2.8,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        life: 0, maxLife: 1.85 + Math.random() * 1.0,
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
          ambientTimer = 2.6 + Math.random() * 2.2;
          const isl = CAMPUS_ISLANDS[Math.floor(Math.random() * 5)];
          for (let k = 0; k < 3; k++) {
            spawnRocketFromEdge(isl.cx, isl.cz, getIslandHalf(isl), Math.floor(Math.random() * 4), k * 0.22);
          }
        }
      }

      flashLight.intensity *= Math.exp(-8.5 * dt);
      if (flashLight.intensity < 0.05) flashLight.intensity = 0;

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
        // Dense glowing launch trail
        for (let tr = 0; tr < 3; tr++) {
          if (sparks.length < MAX_FW_SPARKS) {
            sparks.push({
              x: r.x + (Math.random() - 0.5) * 0.22,
              y: r.y - tr * 0.30,
              z: r.z + (Math.random() - 0.5) * 0.22,
              vx: (Math.random() - 0.5) * 1.6,
              vy: -3.2,
              vz: (Math.random() - 0.5) * 1.6,
              life: 0, maxLife: 0.48,
              gravity: 2.0,
              color: r.color,
            });
          }
        }
        if (r.y >= r.targetY || r.vy <= 1.2) {
          explode(r);
          rockets.splice(i, 1);
        }
      }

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
        s.vy -= s.gravity * dt;
        s.vx *= 0.982;
        s.vz *= 0.982;
      }

      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        const fade = Math.pow(Math.max(0, 1 - s.life / s.maxLife), 1.35);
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
      glowTex.dispose();
    },
  };
}

export { TREASURE_CLUES };
