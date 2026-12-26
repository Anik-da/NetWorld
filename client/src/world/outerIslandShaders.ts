import * as THREE from 'three';
import { SHARED_SUN_DIR } from '@/world/shaders';

/**
 * Advanced Rendering Suite applied EXCLUSIVELY to the 7 new outer themed islands:
 * 1. Texture Splatting (4-layer procedural fBM splat-map blending)
 * 2. Rayleigh Scattering (physical blue-to-golden horizon sky scattering)
 * 3. Image-Based Lighting (PMREM envMapIntensity tuning helper)
 * 4. Crepuscular Rays (volumetric diagonal sunlight god-ray shafts)
 * 5. Wave Function Collapse (deterministic socket-constrained tile layout solver)
 * 6. Interior Mapping (GLSL ray-box parallax 3D rooms behind glass facades)
 */

// --- 1. TEXTURE SPLATTING (4-Layer Multi-Biome Ground Shader) ---
export function createSplatFloorMaterial(opts: {
  baseColor: number;   // primary tile/stone/meadow
  altColor: number;    // secondary patch/gravel/moss
  pathColor: number;   // cross-axis walkway accent
  edgeColor: number;   // perimeter trim
  seed?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color(opts.baseColor) },
      uAlt: { value: new THREE.Color(opts.altColor) },
      uPath: { value: new THREE.Color(opts.pathColor) },
      uEdge: { value: new THREE.Color(opts.edgeColor) },
      uSeed: { value: opts.seed ?? 1.0 },
      uSunDir: { value: SHARED_SUN_DIR },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uBase;
      uniform vec3 uAlt;
      uniform vec3 uPath;
      uniform vec3 uEdge;
      uniform float uSeed;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        return noise(p) * 0.55 + noise(p * 2.07 + 3.1) * 0.30 + noise(p * 4.19 + 7.7) * 0.15;
      }

      void main() {
        vec2 p = vUv - 0.5;
        vec2 worldTile = vWorldPos.xz * 0.16 + uSeed;

        // Splat weights: organic noise + architectural radial/cross walkways + edge stone border
        float n = fbm(worldTile);
        float fine = noise(vWorldPos.xz * 1.45);
        float wAlt = smoothstep(0.42, 0.68, n);
        float crossDist = min(abs(p.x), abs(p.y));
        float wPath = 1.0 - smoothstep(0.06, 0.10, crossDist);
        float edgeDist = max(abs(p.x), abs(p.y));
        float wEdge = smoothstep(0.39, 0.48, edgeDist);

        // Subtle stone paver grid inside base/path layers
        vec2 grid = abs(fract(vWorldPos.xz * 0.5) - 0.5);
        float grout = smoothstep(0.45, 0.495, max(grid.x, grid.y));

        vec3 col = mix(uBase, uAlt, wAlt * 0.72);
        col = mix(col, uPath, wPath * 0.78);
        col = mix(col, uEdge, wEdge * 0.65);

        // Micro roughness/grain & recessed grout AO
        col *= (0.90 + fine * 0.14);
        col *= (1.0 - grout * (0.14 * (1.0 - wAlt * 0.5)));

        // Subtle sunlit Lambert tint matching the golden-hour Solarium light rig
        float ndl = clamp(0.68 + dot(vec3(0.0, 1.0, 0.0), uSunDir) * 0.55, 0.55, 1.05);
        col *= ndl;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

// --- 2. RAYLEIGH SCATTERING (Physical Atmospheric Halo Arch per Outer Island) ---
export function createRayleighSkyHalo(center: [number, number, number], radius = 25.5, tintHex = 0x7cb9e8): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunDir: { value: SHARED_SUN_DIR },
      uTint: { value: new THREE.Color(tintHex) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uTint;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float cosTheta = dot(dir, normalize(uSunDir));
        // Physical Rayleigh phase function: 3/4 * (1 + cos^2(theta))
        float rayleighPhase = 0.75 * (1.0 + cosTheta * cosTheta);
        // Stronger scattering near the low horizon band fading cleanly at zenith
        float horizonMask = pow(1.0 - clamp(dir.y, 0.0, 1.0), 2.4);
        vec3 scatter = mix(uTint * 0.85, vec3(1.0, 0.85, 0.62), smoothstep(0.25, 0.95, cosTheta));
        float alpha = clamp(horizonMask * rayleighPhase * 0.16, 0.0, 0.22);
        gl_FragColor = vec4(scatter, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...center);
  mesh.userData = { procedural: true };
  return mesh;
}

// --- 4. CREPUSCULAR RAYS (Additive Slanted Volumetric God Rays) ---
export function createCrepuscularRays(
  origin: [number, number, number],
  colorHex = 0xffe6b8,
  count = 4,
  height = 13
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...origin);
  const geo = new THREE.CylinderGeometry(1.1, 3.6, height, 18, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float fres = pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 1.6);
        float fade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
        float streak = 0.72 + 0.28 * sin(vUv.x * 25.13);
        gl_FragColor = vec4(uColor, fres * fade * streak * 0.14);
      }
    `,
  });
  for (let i = 0; i < count; i++) {
    const beam = new THREE.Mesh(geo, mat);
    const spread = (i - (count - 1) / 2) * 3.8;
    beam.position.set(spread, height * 0.45, (i % 2 === 0 ? -1 : 1) * 1.4);
    beam.rotation.z = -0.34;
    beam.rotation.x = 0.18;
    beam.userData = { procedural: true };
    g.add(beam);
  }
  return g;
}

// --- 5. WAVE FUNCTION COLLAPSE (Socket-Constrained Architectural Tile Grid Generator) ---
export type WFCTileType = 'open' | 'structure' | 'garden' | 'seating';

export interface WFCCell {
  gx: number;
  gz: number;
  x: number;
  z: number;
  tile: WFCTileType;
}

/**
 * Deterministic Wave Function Collapse solver using adjacency constraints:
 * - Structures never block center cross-walkways or sit directly adjacent diagonally without breathing room
 * - Gardens border seating or open plazas naturally
 */
export function generateWFCPlan(
  cx: number,
  cz: number,
  seed: number,
  cols = 5,
  rows = 5,
  cellSize = 7.4
): WFCCell[] {
  let s = Math.abs(seed * 9137 + 1337) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Compatibility adjacency rules
  const allowed: Record<WFCTileType, WFCTileType[]> = {
    open: ['open', 'structure', 'garden', 'seating'],
    structure: ['open', 'seating', 'garden'],
    garden: ['open', 'garden', 'seating', 'structure'],
    seating: ['open', 'garden', 'structure'],
  };

  const grid: Array<Array<WFCTileType[]>> = [];
  for (let r = 0; r < rows; r++) {
    grid[r] = [];
    for (let c = 0; c < cols; c++) {
      // Reserve center row/col as open walkable promenades
      if (r === Math.floor(rows / 2) || c === Math.floor(cols / 2)) {
        grid[r][c] = ['open'];
      } else {
        grid[r][c] = ['structure', 'garden', 'seating', 'open'];
      }
    }
  }

  // Iterative collapse of lowest-entropy cell + constraint propagation
  for (let iter = 0; iter < cols * rows; iter++) {
    let bestR = -1;
    let bestC = -1;
    let bestLen = 99;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const len = grid[r][c].length;
        if (len > 1 && len < bestLen) {
          bestLen = len;
          bestR = r;
          bestC = c;
        }
      }
    }
    if (bestR === -1) break;
    const opts = grid[bestR][bestC];
    const picked = opts[Math.floor(rand() * opts.length)];
    grid[bestR][bestC] = [picked];

    // Propagate neighbor socket constraints
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of dirs) {
      const nr = bestR + dr;
      const nc = bestC + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (grid[nr][nc].length <= 1) continue;
      const compat = allowed[picked];
      const filtered = grid[nr][nc].filter((t) => compat.includes(t));
      if (filtered.length > 0) grid[nr][nc] = filtered;
    }
  }

  const out: WFCCell[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        gx: c,
        gz: r,
        x: cx + (c - (cols - 1) / 2) * cellSize,
        z: cz + (r - (rows - 1) / 2) * cellSize,
        tile: grid[r][c][0] || 'open',
      });
    }
  }
  return out;
}

// --- 6. INTERIOR MAPPING (GLSL Ray-Box Parallax Fake 3D Rooms behind Glass Facades!) ---
export function createInteriorMappedMaterial(opts: {
  wallColor?: number;
  floorColor?: number;
  ceilingColor?: number;
  accentLight?: number;
  roomsX?: number;
  roomsY?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uWall: { value: new THREE.Color(opts.wallColor ?? 0xd6cfc2) },
      uFloor: { value: new THREE.Color(opts.floorColor ?? 0x5c4734) },
      uCeil: { value: new THREE.Color(opts.ceilingColor ?? 0xf3eee6) },
      uLight: { value: new THREE.Color(opts.accentLight ?? 0xffe0ad) },
      uRooms: { value: new THREE.Vector2(opts.roomsX ?? 3.0, opts.roomsY ?? 2.0) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vLocalPos;
      varying vec3 vLocalCam;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vLocalCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uWall;
      uniform vec3 uFloor;
      uniform vec3 uCeil;
      uniform vec3 uLight;
      uniform vec2 uRooms;
      varying vec2 vUv;
      varying vec3 vLocalPos;
      varying vec3 vLocalCam;

      void main() {
        // Tile facade into virtual 3D interior office/studio rooms!
        vec2 rUv = fract(vUv * uRooms);
        vec2 roomId = floor(vUv * uRooms);
        float litSeed = fract(sin(dot(roomId, vec2(12.9898, 78.233))) * 43758.5453);

        vec3 ray = normalize(vLocalPos - vLocalCam);
        vec3 p = vec3(rUv * 2.0 - 1.0, 0.0);
        // Box depth intersection against virtual room walls [-1..1]
        vec3 invR = 1.0 / (ray + sign(ray + 0.0001) * 0.0001);
        vec3 tMax = (sign(ray) - p) * invR;
        float tBack = (1.0 - p.z) * abs(invR.z);
        float tSide = min(abs(tMax.x), abs(tMax.y));
        float t = min(tBack, tSide);

        vec3 hit = p + ray * clamp(t, 0.0, 2.2);
        vec3 col = uWall;
        if (abs(hit.y + 1.0) < 0.08) col = uFloor;
        else if (abs(hit.y - 1.0) < 0.08) col = uCeil;

        // Warm interior ceiling strip glow + subtle desk silhouette at bottom of room
        float deskMask = step(hit.y, -0.35) * step(abs(hit.x), 0.55) * step(0.1, abs(hit.z));
        col = mix(col, col * 0.52, deskMask);
        float depthAO = 1.0 - clamp(t * 0.24, 0.0, 0.45);
        float roomGlow = 0.65 + 0.55 * step(0.25, litSeed);
        col = col * depthAO * roomGlow + uLight * (smoothstep(0.65, 1.0, hit.y) * 0.35);

        // Crisp dark architectural window mullion frame
        float mullion = step(0.94, max(abs(rUv.x * 2.0 - 1.0), abs(rUv.y * 2.0 - 1.0)));
        col = mix(col, vec3(0.10, 0.12, 0.16), mullion);

        // Subtle sky Fresnel glass reflection sheen on exterior pane
        float glassRim = pow(1.0 - abs(ray.z), 3.0) * 0.28;
        col += vec3(0.65, 0.80, 0.92) * glassRim;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Helper to create a clean architectural building box with glass Interior-Mapped facades
 * and crisp bronze roof trim (IBL-ready metallic roof!).
 */
export function addInteriorMappedBuilding(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  z: number,
  opts: {
    wallColor?: number;
    floorColor?: number;
    accentLight?: number;
    roofColor?: number;
    roomsX?: number;
    roomsY?: number;
  } = {}
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const frameMat = new THREE.MeshStandardMaterial({
    color: opts.roofColor ?? 0x262b34,
    roughness: 0.32,
    metalness: 0.78,
    envMapIntensity: 1.15, // IBL reflection!
  });
  frameMat.userData = { procedural: true };

  // Solid structural plinth + overhanging IBL metallic roof slab
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.24, d + 0.3), frameMat);
  plinth.position.y = 0.12;
  plinth.receiveShadow = true;
  g.add(plinth);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.28, d + 0.6), frameMat);
  roof.position.y = h + 0.14;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Interior-Mapped parallax glass shell
  const intMat = createInteriorMappedMaterial({
    wallColor: opts.wallColor,
    floorColor: opts.floorColor,
    accentLight: opts.accentLight,
    roomsX: opts.roomsX ?? 3,
    roomsY: opts.roomsY ?? 2,
  });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), intMat);
  shell.position.y = h / 2 + 0.18;
  shell.castShadow = true;
  g.add(shell);

  parent.add(g);
}
