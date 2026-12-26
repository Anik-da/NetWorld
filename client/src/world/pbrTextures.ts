import * as THREE from 'three';

/**
 * Tileable 2D value noise & multi-octave fBM (fractional Brownian motion)
 * used to synthesize seamless PBR Albedo, tangent-space Normal, Roughness,
 * and crevice Ambient Occlusion maps entirely on-device.
 */
function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(u: number, v: number, period: number, seed = 0): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(ix, iy, period, seed);
  const n10 = hash2(ix + 1, iy, period, seed);
  const n01 = hash2(ix, iy + 1, period, seed);
  const n11 = hash2(ix + 1, iy + 1, period, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

export function fbm2D(u: number, v: number, basePeriod = 4, octaves = 4, seed = 0): number {
  let value = 0;
  let amp = 0.5;
  let freq = basePeriod;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += tileableNoise(u, v, freq, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / norm;
}

/**
 * Converts a scalar heightfield [0..1] into a real tangent-space RGB Normal Map
 * using Sobel gradient filtering.
 */
function heightToNormalData(height: Float32Array, size: number, strength = 2.4): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const idx = (x: number, y: number) =>
    (((y + size) % size) * size) + ((x + size) % size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = height[idx(x - 1, y - 1)];
      const t = height[idx(x, y - 1)];
      const tr = height[idx(x + 1, y - 1)];
      const l = height[idx(x - 1, y)];
      const r = height[idx(x + 1, y)];
      const bl = height[idx(x - 1, y + 1)];
      const b = height[idx(x, y + 1)];
      const br = height[idx(x + 1, y + 1)];

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const dz = 1.0 / strength;

      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = dz * invLen;

      const o = (y * size + x) * 4;
      out[o + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  return out;
}

function makeCanvasTex(
  size: number,
  data: Uint8ClampedArray,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  img.data.set(data);
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface PBRMapSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
}

export type ScanTextureFolder = 'travertine' | 'cedar' | 'concrete' | 'meadow';

const scanTexLoader = new THREE.TextureLoader();
const scanTexCache = new Map<string, Promise<PBRMapSet>>();

function loadScanTex(url: string, repeatX: number, repeatY: number, isColor: boolean): Promise<THREE.Texture> {
  return scanTexLoader.loadAsync(url).then((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * Loads a real CC0 photoscanned 1K PBR set (Poly Haven) from /textures/scan/<folder>/
 * and upgrades the given MeshStandardMaterial cleanly once loaded (zero flash!).
 */
export function applyPhotoscannedPBR(
  mat: THREE.MeshStandardMaterial,
  folder: ScanTextureFolder,
  repeatX: number,
  repeatY = repeatX
): void {
  const key = `${folder}:${repeatX}x${repeatY}`;
  if (!scanTexCache.has(key)) {
    const base = `/textures/scan/${folder}`;
    const p = Promise.all([
      loadScanTex(`${base}/albedo.jpg`, repeatX, repeatY, true),
      loadScanTex(`${base}/normal.jpg`, repeatX, repeatY, false),
      loadScanTex(`${base}/roughness.jpg`, repeatX, repeatY, false),
      loadScanTex(`${base}/ao.jpg`, repeatX, repeatY, false),
    ]).then(([map, normalMap, roughnessMap, aoMap]) => ({ map, normalMap, roughnessMap, aoMap }));
    scanTexCache.set(key, p);
  }
  scanTexCache
    .get(key)!
    .then((set) => {
      mat.map = set.map;
      mat.normalMap = set.normalMap;
      mat.roughnessMap = set.roughnessMap;
      mat.aoMap = set.aoMap;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    })
    .catch(() => {
      // Keep procedural PBR fallback silently if offline
    });
}

/** Ensures a BufferGeometry has uv1/uv2 so Three.js aoMap samples properly. */
export function ensureAOChannel(geo: THREE.BufferGeometry) {
  const uv = geo.getAttribute('uv');
  if (uv && !geo.getAttribute('uv1')) {
    geo.setAttribute('uv1', uv.clone());
  }
  return geo;
}

let travertineSet: PBRMapSet | null = null;
let cedarSet: PBRMapSet | null = null;
let grassSet: PBRMapSet | null = null;
let concreteSet: PBRMapSet | null = null;
let fabricSet: Omit<PBRMapSet, 'map'> | null = null;

/** Honed Italian Travertine with fBM veins, recessed grout AO, real Normal & Roughness. */
export function getTravertinePBR(repeat = 6): PBRMapSet {
  if (!travertineSet) {
    const N = 256;
    const col = new Uint8ClampedArray(N * N * 4);
    const rough = new Uint8ClampedArray(N * N * 4);
    const ao = new Uint8ClampedArray(N * N * 4);
    const height = new Float32Array(N * N);

    for (let y = 0; y < N; y++) {
      const v = y / N;
      const row = Math.floor(v * 4);
      const lv = (v * 4) % 1;
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const shifted = (u + (row % 2 === 0 ? 0 : 0.25)) % 1;
        const colIdx = Math.floor(shifted * 2);
        const lu = (shifted * 2) % 1;

        const i = y * N + x;
        const o = i * 4;

        // Grout distance for bevel, crevice AO & height
        const edgeDist = Math.min(lu, 1 - lu, (lv * 0.5), (1 - lv) * 0.5);
        const inGrout = edgeDist < 0.014;
        const bevel = Math.min(1, edgeDist / 0.028);

        const tileTone = hash2(colIdx, row, 8, 3);
        const fbm = fbm2D(u, v, 4, 4, 11);
        const vein = Math.sin((u * 3 + fbm * 2.8) * Math.PI * 2) * 0.5 + 0.5;
        const micro = fbm2D(u, v, 16, 2, 43);

        const h = inGrout ? 0.12 : 0.45 + bevel * 0.35 + fbm * 0.14 + micro * 0.06;
        height[i] = h;

        if (inGrout) {
          col[o] = 104; col[o + 1] = 97; col[o + 2] = 88; col[o + 3] = 255;
          rough[o] = rough[o + 1] = rough[o + 2] = 242; rough[o + 3] = 255;
          ao[o] = ao[o + 1] = ao[o + 2] = 115; ao[o + 3] = 255;
        } else {
          const base = 152 + tileTone * 18 + (fbm - 0.5) * 18 + (vein - 0.5) * 12;
          col[o] = Math.min(255, Math.max(0, Math.round(base)));
          col[o + 1] = Math.min(255, Math.max(0, Math.round(base - 8)));
          col[o + 2] = Math.min(255, Math.max(0, Math.round(base - 18)));
          col[o + 3] = 255;

          const rv = Math.round(196 + fbm * 40 + micro * 16);
          rough[o] = rough[o + 1] = rough[o + 2] = Math.min(255, rv); rough[o + 3] = 255;

          const av = Math.round(190 + bevel * 60 + (micro - 0.5) * 14);
          ao[o] = ao[o + 1] = ao[o + 2] = Math.min(255, av); ao[o + 3] = 255;
        }
      }
    }

    travertineSet = {
      map: makeCanvasTex(N, col, repeat, repeat, true),
      normalMap: makeCanvasTex(N, heightToNormalData(height, N, 2.2), repeat, repeat, false),
      roughnessMap: makeCanvasTex(N, rough, repeat, repeat, false),
      aoMap: makeCanvasTex(N, ao, repeat, repeat, false),
    };
  }
  return travertineSet;
}

/** Smoked architectural cedar deck planks with fBM woodgrain, seam AO, Normal & Roughness. */
export function getCedarPBR(repeat = 5): PBRMapSet {
  if (!cedarSet) {
    const N = 256;
    const col = new Uint8ClampedArray(N * N * 4);
    const rough = new Uint8ClampedArray(N * N * 4);
    const ao = new Uint8ClampedArray(N * N * 4);
    const height = new Float32Array(N * N);

    const planks = 8;
    for (let y = 0; y < N; y++) {
      const v = y / N;
      const pIdx = Math.floor(v * planks);
      const pv = (v * planks) % 1;
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const i = y * N + x;
        const o = i * 4;
        const seamDist = Math.min(pv, 1 - pv);
        const inSeam = seamDist < 0.032;
        const bevel = Math.min(1, seamDist / 0.075);

        const pTone = hash2(pIdx, 0, 16, 21);
        const warp = fbm2D(u, v, 3, 3, 7 + pIdx);
        const grain = Math.sin((pv * 7 + warp * 4.5 + u * 1.0) * Math.PI * 2) * 0.5 + 0.5;
        const fine = fbm2D(u * 2, v, 12, 2, 31);

        height[i] = inSeam ? 0.08 : 0.48 + bevel * 0.32 + grain * 0.12 + fine * 0.08;

        if (inSeam) {
          col[o] = 36; col[o + 1] = 22; col[o + 2] = 14; col[o + 3] = 255;
          rough[o] = rough[o + 1] = rough[o + 2] = 248; rough[o + 3] = 255;
          ao[o] = ao[o + 1] = ao[o + 2] = 85; ao[o + 3] = 255;
        } else {
          const r = 104 + pTone * 30 + (grain - 0.5) * 26 + (fine - 0.5) * 14;
          const g = 67 + pTone * 20 + (grain - 0.5) * 18 + (fine - 0.5) * 10;
          const b = 42 + pTone * 12 + (grain - 0.5) * 12;
          col[o] = Math.round(r); col[o + 1] = Math.round(g); col[o + 2] = Math.round(b); col[o + 3] = 255;

          const rv = Math.round(178 + grain * 42 + fine * 24);
          rough[o] = rough[o + 1] = rough[o + 2] = Math.min(255, rv); rough[o + 3] = 255;

          const av = Math.round(165 + bevel * 88);
          ao[o] = ao[o + 1] = ao[o + 2] = Math.min(255, av); ao[o + 3] = 255;
        }
      }
    }

    cedarSet = {
      map: makeCanvasTex(N, col, repeat, repeat, true),
      normalMap: makeCanvasTex(N, heightToNormalData(height, N, 2.8), repeat, repeat, false),
      roughnessMap: makeCanvasTex(N, rough, repeat, repeat, false),
      aoMap: makeCanvasTex(N, ao, repeat, repeat, false),
    };
  }
  return cedarSet;
}

/** Organic coastal meadow turf built from layered fBM noise (zero stripes, rich Normal & AO). */
export function getMeadowPBR(repeat = 6): PBRMapSet {
  if (!grassSet) {
    const N = 256;
    const col = new Uint8ClampedArray(N * N * 4);
    const rough = new Uint8ClampedArray(N * N * 4);
    const ao = new Uint8ClampedArray(N * N * 4);
    const height = new Float32Array(N * N);

    for (let y = 0; y < N; y++) {
      const v = y / N;
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const i = y * N + x;
        const o = i * 4;
        const macro = fbm2D(u, v, 3, 4, 55);
        const blade = fbm2D(u, v, 24, 3, 91);
        height[i] = macro * 0.4 + blade * 0.6;

        const r = 54 + macro * 34 + (blade - 0.5) * 20;
        const g = 88 + macro * 42 + (blade - 0.5) * 26;
        const b = 44 + macro * 22 + (blade - 0.5) * 12;
        col[o] = Math.round(r); col[o + 1] = Math.round(g); col[o + 2] = Math.round(b); col[o + 3] = 255;

        const rv = Math.round(205 + blade * 42);
        rough[o] = rough[o + 1] = rough[o + 2] = rv; rough[o + 3] = 255;

        const av = Math.round(170 + blade * 82);
        ao[o] = ao[o + 1] = ao[o + 2] = Math.min(255, av); ao[o + 3] = 255;
      }
    }

    grassSet = {
      map: makeCanvasTex(N, col, repeat, repeat, true),
      normalMap: makeCanvasTex(N, heightToNormalData(height, N, 3.0), repeat, repeat, false),
      roughnessMap: makeCanvasTex(N, rough, repeat, repeat, false),
      aoMap: makeCanvasTex(N, ao, repeat, repeat, false),
    };
  }
  return grassSet;
}

/** Board-formed warm architectural concrete with tie joints, Normal, Roughness & AO. */
export function getConcretePBR(repeat = 5): PBRMapSet {
  if (!concreteSet) {
    const N = 256;
    const col = new Uint8ClampedArray(N * N * 4);
    const rough = new Uint8ClampedArray(N * N * 4);
    const ao = new Uint8ClampedArray(N * N * 4);
    const height = new Float32Array(N * N);

    for (let y = 0; y < N; y++) {
      const v = y / N;
      const lv = (v * 2) % 1;
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const lu = (u * 2) % 1;
        const i = y * N + x;
        const o = i * 4;
        const joint = Math.min(lu, 1 - lu, lv, 1 - lv);
        const inJoint = joint < 0.012;
        const fbm = fbm2D(u, v, 5, 4, 13);
        const grit = fbm2D(u, v, 20, 2, 77);
        height[i] = inJoint ? 0.15 : 0.55 + fbm * 0.25 + grit * 0.15;

        const base = inJoint ? 82 : 124 + (fbm - 0.5) * 24 + (grit - 0.5) * 14;
        col[o] = Math.round(base); col[o + 1] = Math.round(base - 3); col[o + 2] = Math.round(base - 8); col[o + 3] = 255;

        const rv = Math.round(inJoint ? 248 : 205 + fbm * 42);
        rough[o] = rough[o + 1] = rough[o + 2] = Math.min(255, rv); rough[o + 3] = 255;

        const av = Math.round(inJoint ? 120 : 210 + Math.min(1, joint / 0.04) * 40);
        ao[o] = ao[o + 1] = ao[o + 2] = Math.min(255, av); ao[o + 3] = 255;
      }
    }

    concreteSet = {
      map: makeCanvasTex(N, col, repeat, repeat, true),
      normalMap: makeCanvasTex(N, heightToNormalData(height, N, 2.0), repeat, repeat, false),
      roughnessMap: makeCanvasTex(N, rough, repeat, repeat, false),
      aoMap: makeCanvasTex(N, ao, repeat, repeat, false),
    };
  }
  return concreteSet;
}

/** Tailored woven wool twill Normal, Roughness & AO maps for human clothing. */
export function getFabricPBR(repeat = 10): Omit<PBRMapSet, 'map'> {
  if (!fabricSet) {
    const N = 128;
    const height = new Float32Array(N * N);
    const rough = new Uint8ClampedArray(N * N * 4);
    const ao = new Uint8ClampedArray(N * N * 4);

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = y * N + x;
        const o = i * 4;
        const twill = Math.sin(((x + y) / N) * 32 * Math.PI * 2) * 0.5 + 0.5;
        const warp = Math.sin(((x - y) / N) * 16 * Math.PI * 2) * 0.5 + 0.5;
        const fuzz = fbm2D(x / N, y / N, 10, 2, 19);
        const h = twill * 0.5 + warp * 0.25 + fuzz * 0.25;
        height[i] = h;
        const rv = Math.round(188 + (1 - h) * 52);
        rough[o] = rough[o + 1] = rough[o + 2] = rv; rough[o + 3] = 255;
        const av = Math.round(198 + h * 55);
        ao[o] = ao[o + 1] = ao[o + 2] = av; ao[o + 3] = 255;
      }
    }

    fabricSet = {
      normalMap: makeCanvasTex(N, heightToNormalData(height, N, 1.8), repeat, repeat, false),
      roughnessMap: makeCanvasTex(N, rough, repeat, repeat, false),
      aoMap: makeCanvasTex(N, ao, repeat, repeat, false),
    };
  }
  return fabricSet;
}
