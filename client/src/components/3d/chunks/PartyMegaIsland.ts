import * as THREE from 'three';
import { loadModel, loadScanModel } from '@/world/assetLoader';
import type { ColliderBox, SeatSpot, AnimatedHeroProp } from './RegionChunk';

export const PARTY_ISLAND_HALF = 42; // 84m × 84m — 2.6× larger than every other island!
export const PARTY_ISLAND_CX = 178;
export const PARTY_ISLAND_CZ = -68;
export const PARTY_STAGE_Y = 1.4;
export const PARTY_VIP_Y = 2.6;

/** Exact floor elevation helper for the enlarged Party Island (stage + stairs + VIP decks + ramps). */
export function getPartyGroundHeight(lx: number, lz: number): number {
  // 1) Mainstage terrace: x in [-26, 26], z in [-36, -21] -> y = 1.4m
  if (Math.abs(lx) <= 26.0 && lz >= -36.5 && lz <= -20.8) return PARTY_STAGE_Y;
  // Twin grand stage side stairs (z in [-20.8, -15.8], x in [±15, ±22])
  if (lz > -20.8 && lz <= -15.8 && Math.abs(lx) >= 15.0 && Math.abs(lx) <= 22.5) {
    return Math.max(0, Math.min(1, (-15.8 - lz) / 5.0)) * PARTY_STAGE_Y;
  }

  // 2) Twin Elevated VIP Sky Lounge Decks (West x in [-37, -25], East x in [25, 37], z in [-6, 22])
  if (Math.abs(lx) >= 24.8 && Math.abs(lx) <= 37.5 && lz >= -6.5 && lz <= 22.5) return PARTY_VIP_Y;
  // Walkable ramps leading up to the VIP decks from the South (z in [22.5, 32.5])
  if (Math.abs(lx) >= 27.5 && Math.abs(lx) <= 34.5 && lz > 22.5 && lz <= 32.5) {
    return Math.max(0, Math.min(1, (32.5 - lz) / 10.0)) * PARTY_VIP_Y;
  }

  return 0;
}

function makeMat(color: number, opts: THREE.MeshStandardMaterialParameters = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, ...opts });
  mat.userData = { procedural: true };
  return mat;
}

const _partyBoxGeoCache = new Map<string, THREE.BoxGeometry>();
function getCachedBoxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let g = _partyBoxGeoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    _partyBoxGeoCache.set(key, g);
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
  const m = new THREE.Mesh(getCachedBoxGeo(w, h, d), mat);
  m.position.set(x, y, z);
  m.receiveShadow = receive;
  m.castShadow = cast;
  m.userData = { procedural: true, sharedGeo: true };
  parent.add(m);
  return m;
}

/**
 * Live-animated GLSL festival prism LED shader (electric purple, cyan, magenta, deep blue & gold).
 * Zero CPU cost per frame — driven purely by shared uTime!
 */
function createFestivalScreenMaterial(uTime: { value: number }, phaseOffset = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uPhase: { value: phaseOffset },
      uBoost: { value: 1.0 },
    },
    toneMapped: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPhase;
      uniform float uBoost;
      varying vec2 vUv;

      void main() {
        vec2 uv = vUv;
        vec2 p = uv - 0.5;
        float t = uTime * 1.15 + uPhase;

        float r = length(p * vec2(1.4, 1.0));
        float angle = atan(p.y, p.x);

        // Pulsing prism starburst + flowing aurora waves
        float rays = 0.5 + 0.5 * sin(angle * 12.0 - t * 2.2 + r * 8.0);
        float rings = 0.5 + 0.5 * sin(r * 24.0 - t * 4.5);
        float wave = 0.5 + 0.5 * sin(p.x * 11.0 + cos(p.y * 7.0 + t * 1.8) * 2.4 + t * 2.6);

        // Signature electric festival palette: deep blue -> purple -> magenta -> cyan + gold highlights
        vec3 deepBlue = vec3(0.06, 0.09, 0.34);
        vec3 purple   = vec3(0.56, 0.16, 0.96);
        vec3 magenta  = vec3(0.96, 0.22, 0.66);
        vec3 cyan     = vec3(0.08, 0.88, 0.98);
        vec3 gold     = vec3(1.00, 0.80, 0.32);

        vec3 col = mix(deepBlue, purple, smoothstep(0.0, 0.7, wave));
        col = mix(col, magenta, rays * (0.45 + 0.35 * sin(t * 0.9)));
        col = mix(col, cyan, rings * smoothstep(0.08, 0.52, r) * 0.82);

        // Equalizer bars sweeping gently along lower third
        float eqIdx = floor(uv.x * 24.0) / 24.0;
        float eqH = 0.14 + 0.34 * abs(sin(eqIdx * 19.0 + t * 3.8) * cos(eqIdx * 7.0 - t * 2.3));
        float eqBar = step(uv.y, eqH) * smoothstep(0.08, 0.2, fract(uv.x * 24.0)) * (1.0 - smoothstep(0.8, 0.92, fract(uv.x * 24.0)));
        col += mix(cyan, gold, uv.y * 2.1) * eqBar * 0.85;

        // Bright golden core burst
        float core = exp(-r * 5.2);
        col += gold * core * (0.75 + 0.45 * sin(t * 5.0));

        // Subtle scanline crispness
        col *= 0.88 + 0.12 * sin(uv.y * 160.0);

        // Beat flash boost (rich concert colors without washing out to white!)
        float beat = 0.74 + 0.18 * pow(0.5 + 0.5 * sin(t * 4.4), 3.0);
        gl_FragColor = vec4(col * beat * uBoost, 1.0);
      }
    `,
  });
}

function createMarqueeSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#09071a');
  grad.addColorStop(0.5, '#1d0d42');
  grad.addColorStop(1, '#09182e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Neon cyan/magenta border frame
  const bGrad = ctx.createLinearGradient(0, 0, 1024, 0);
  bGrad.addColorStop(0, '#22d3ee');
  bGrad.addColorStop(0.35, '#a855f7');
  bGrad.addColorStop(0.7, '#ec4899');
  bGrad.addColorStop(1, '#fbbf24');
  ctx.strokeStyle = bGrad;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 1004, 236);

  ctx.textAlign = 'center';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 94px Inter, system-ui, sans-serif';
  ctx.fillText(title, 512, 134);

  ctx.shadowColor = '#ec4899';
  ctx.shadowBlur = 7;
  ctx.fillStyle = '#e0e7ff';
  ctx.font = '600 32px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, 512, 200);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-altitude GPU Confetti Cloud floating above the main dance floor.
 */
function createConfettiCloud(cx: number, cz: number, uTime: { value: number }, count = 650): THREE.Points {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 2);
  const palette = [
    new THREE.Color(0x22d3ee),
    new THREE.Color(0xec4899),
    new THREE.Color(0xa855f7),
    new THREE.Color(0xfbbf24),
    new THREE.Color(0x60a5fa),
    new THREE.Color(0xffffff),
  ];
  let s = 88421;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = (rand() - 0.5) * 44;
    positions[i * 3 + 1] = 2.0 + rand() * 20;
    positions[i * 3 + 2] = (rand() - 0.5) * 34 + 2;
    const c = palette[Math.floor(rand() * palette.length)];
    colors[i * 3 + 0] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    seeds[i * 2 + 0] = rand() * 6.283;
    seeds[i * 2 + 1] = 0.6 + rand() * 1.4;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 2));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime,
      uBoost: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute vec2 aSeed;
      uniform float uTime;
      uniform float uBoost;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        float speed = aSeed.y * (0.9 + (uBoost - 1.0) * 1.4);
        vec3 p = position;
        p.y = 1.6 + mod(p.y - uTime * speed * 1.6, 20.5);
        p.x += sin(uTime * 0.9 * speed + aSeed.x) * 1.6;
        p.z += cos(uTime * 0.75 * speed + aSeed.x * 1.3) * 1.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((19.0 * (0.85 + 0.35 * uBoost)) / max(1.0, -mv.z * 0.14), 2.5, 11.0);
        vAlpha = smoothstep(1.6, 4.0, p.y) * smoothstep(22.1, 18.0, p.y) * 0.92;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float shape = smoothstep(0.5, 0.18, length(c));
        gl_FragColor = vec4(vColor * 1.45, shape * vAlpha);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.set(cx, 0, cz);
  pts.frustumCulled = false;
  pts.userData = { procedural: true };
  return pts;
}

/**
 * High-altitude looping aerial firework shells exploding behind the mainstage!
 */
function createFireworksSystem(cx: number, cz: number, uTime: { value: number }): THREE.Points {
  const shells = 6;
  const perShell = 95;
  const count = shells * perShell;
  const geo = new THREE.BufferGeometry();
  const dirs = new Float32Array(count * 3);
  const origins = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  const shellDefs: Array<[number, number, number, number]> = [
    [-26, 30, -34, 0x22d3ee],
    [ 26, 32, -34, 0xec4899],
    [  0, 39, -39, 0xfbbf24],
    [-14, 34, -37, 0xa855f7],
    [ 14, 35, -37, 0x38bdf8],
    [  0, 29, -30, 0xf472b6],
  ];

  let s = 44719;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let sh = 0; sh < shells; sh++) {
    const [ox, oy, oz, hex] = shellDefs[sh];
    const baseCol = new THREE.Color(hex);
    const gold = new THREE.Color(0xffe699);
    for (let k = 0; k < perShell; k++) {
      const i = sh * perShell + k;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const speed = 7.5 + rand() * 8.0;
      dirs[i * 3 + 0] = Math.sin(phi) * Math.cos(theta) * speed;
      dirs[i * 3 + 1] = Math.cos(phi) * speed;
      dirs[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      origins[i * 3 + 0] = cx + ox;
      origins[i * 3 + 1] = oy;
      origins[i * 3 + 2] = cz + oz;

      const mixCol = baseCol.clone().lerp(gold, rand() * 0.35);
      colors[i * 3 + 0] = mixCol.r;
      colors[i * 3 + 1] = mixCol.g;
      colors[i * 3 + 2] = mixCol.b;
      phases[i] = sh * 0.17;
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(origins, 3));
  geo.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime,
      uBoost: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aDir;
      attribute vec3 aColor;
      attribute float aPhase;
      uniform float uTime;
      uniform float uBoost;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        float speed = 0.24 + (uBoost - 1.0) * 0.20;
        float cycle = fract(uTime * speed + aPhase);
        float age = smoothstep(0.0, 0.08, cycle) * cycle;
        vec3 p = position + aDir * pow(age, 0.62);
        p.y -= age * age * 9.5; // realistic gravity arc!
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(240.0 / max(10.0, -mv.z), 3.0, 14.0) * (1.0 - cycle * 0.65);
        vAlpha = smoothstep(0.0, 0.05, cycle) * (1.0 - smoothstep(0.55, 1.0, cycle)) * 0.95;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float glow = exp(-d * d * 14.0);
        gl_FragColor = vec4(vColor * 2.2, glow * vAlpha);
      }
    `,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData = { procedural: true };
  return pts;
}

export interface PartyMegaContext {
  group: THREE.Group;
  colliders: ColliderBox[];
  seats: SeatSpot[];
  animatedProps: AnimatedHeroProp[];
  uTime: { value: number };
  cx: number;
  cz: number;
}

export interface PartyMegaRefs {
  confettiBoostUniforms: Array<{ value: number }>;
}

/**
 * Builds the ONE enormous, jaw-dropping Solaris Party Mega-Festival Island (84m × 84m).
 * Inspired directly by monumental prism-cathedral EDM mainstages — electric purple, cyan,
 * magenta, deep blue & gold — visible from across the entire archipelago & aerial camera!
 */
export function buildPartyMegaIsland(ctx: PartyMegaContext): PartyMegaRefs {
  const { group, colliders, seats, animatedProps, uTime, cx, cz } = ctx;
  const confettiBoostUniforms: Array<{ value: number }> = [];

  const obsidian = makeMat(0x0b0e18, { roughness: 0.28, metalness: 0.88 });
  const gunmetal = makeMat(0x161c2c, { roughness: 0.34, metalness: 0.84 });
  const goldMat = makeMat(0xe5b75a, { roughness: 0.22, metalness: 0.92, emissive: 0x5c3c08, emissiveIntensity: 0.3 });
  const darkFloor = makeMat(0x121524, { roughness: 0.42, metalness: 0.35 });
  const railGlass = makeMat(0x8ae8ff, { roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.22 });

  const neonCyan = makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 1.65, toneMapped: false });
  const neonMagenta = makeMat(0xec4899, { emissive: 0xdb2777, emissiveIntensity: 1.65, toneMapped: false });
  const neonPurple = makeMat(0xa855f7, { emissive: 0x9333ea, emissiveIntensity: 1.65, toneMapped: false });
  const neonGold = makeMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 1.55, toneMapped: false });
  const neonBlue = makeMat(0x3b82f6, { emissive: 0x2563eb, emissiveIntensity: 1.65, toneMapped: false });
  const ledColors = [0x22d3ee, 0xec4899, 0xa855f7, 0xfbbf24, 0x3b82f6, 0x34d399];

  // Sleek reflective obsidian main deck overlay (`y = 0.015` prevents any Z-fighting)
  const deckGeo = new THREE.PlaneGeometry(PARTY_ISLAND_HALF * 2 - 0.5, PARTY_ISLAND_HALF * 2 - 0.5);
  deckGeo.rotateX(-Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, darkFloor);
  deckMesh.position.set(cx, 0.015, cz);
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Subtle glowing neon rim strip around the perimeter deck edge
  [
    [82.8, 0.14, 0.22, 0, 0.08, -41.4, neonCyan],
    [82.8, 0.14, 0.22, 0, 0.08,  41.4, neonMagenta],
    [0.22, 0.14, 82.8,  41.4, 0.08, 0, neonPurple],
  ].forEach(([w, h, d, ox, oy, oz, mat]) => {
    addBox(group, w as number, h as number, d as number, cx + (ox as number), oy as number, cz + (oz as number), mat as THREE.Material, false, false);
  });

  // Glowing Neon Promenade Path leading from West Bridge Entry (`x = cx - 42, z = cz + 30.4`) directly into the dance arena!
  addBox(group, 22, 0.05, 6.2, cx - 30.5, 0.03, cz + 30.4, obsidian, true, false);
  addBox(group, 22, 0.08, 0.18, cx - 30.5, 0.06, cz + 27.2, neonCyan, false, false);
  addBox(group, 22, 0.08, 0.18, cx - 30.5, 0.06, cz + 33.6, neonMagenta, false, false);

  // =========================================================================
  // 1) MONUMENTAL MULTI-LEVEL MAINSTAGE (56m wide × 28m tall — ICONIC!)
  // =========================================================================
  const stageZ = cz - 28.0;

  // Walkable elevated stage terrace (`y = 1.4m`) + twin grand staircases (`z = -20.8 .. -15.8`)
  addBox(group, 52.0, PARTY_STAGE_Y, 15.6, cx, PARTY_STAGE_Y / 2, stageZ - 0.5, obsidian, true, true);
  addBox(group, 52.4, 0.14, 0.20, cx, PARTY_STAGE_Y + 0.02, stageZ + 7.2, neonCyan, false, false);
  addBox(group, 52.4, 0.10, 0.16, cx, 0.14, stageZ + 7.3, neonMagenta, false, false);

  // Twin grand illuminated side staircases onto the mainstage apron
  [-18.8, 18.8].forEach((sx) => {
    for (let st = 0; st < 6; st++) {
      const sh = ((st + 1) / 6) * PARTY_STAGE_Y;
      addBox(group, 7.2, sh, 0.85, cx + sx, sh / 2, cz - 16.2 - st * 0.85, gunmetal, true, true);
      addBox(group, 7.2, 0.06, 0.10, cx + sx, sh + 0.02, cz - 16.2 - st * 0.85 + 0.40, st % 2 === 0 ? neonCyan : neonMagenta);
    }
  });

  // Back wall structural stage apron + collider keeping players behind the LED wall
  colliders.push({ minX: cx - 26.5, maxX: cx + 26.5, minZ: cz - 36.8, maxZ: cz - 27.6 });

  // Live GLSL Prism LED Shader Materials (shared boost uniform for fireworks/confetti burst!)
  const mainScreenMat = createFestivalScreenMaterial(uTime, 0.0);
  const leftScreenMat = createFestivalScreenMaterial(uTime, 1.9);
  const rightScreenMat = createFestivalScreenMaterial(uTime, 3.8);
  confettiBoostUniforms.push(mainScreenMat.uniforms.uBoost, leftScreenMat.uniforms.uBoost, rightScreenMat.uniforms.uBoost);

  // Center Monumental LED Prism Cathedral Portal (`22m` wide × `16m` tall!)
  addBox(group, 22.8, 16.8, 1.8, cx, 9.8, cz - 32.0, obsidian, true, true);
  const centerLED = new THREE.Mesh(new THREE.PlaneGeometry(20.6, 14.8), mainScreenMat);
  centerLED.position.set(cx, 9.8, cz - 31.02);
  group.add(centerLED);

  // Towering Gothic-Futuristic Cathedral Arch Ribs & Central 28m Spire Crown (visible from miles away!)
  const outerArch = new THREE.Mesh(new THREE.TorusGeometry(13.8, 0.68, 12, 48, Math.PI), gunmetal);
  outerArch.position.set(cx, 6.2, cz - 30.8);
  group.add(outerArch);
  const outerGlow = new THREE.Mesh(new THREE.TorusGeometry(13.15, 0.22, 10, 48, Math.PI), neonCyan);
  outerGlow.position.set(cx, 6.2, cz - 30.55);
  group.add(outerGlow);
  const innerArch = new THREE.Mesh(new THREE.TorusGeometry(10.8, 0.44, 10, 48, Math.PI), goldMat);
  innerArch.position.set(cx, 5.4, cz - 30.3);
  group.add(innerArch);

  // Sleek steel roof truss crown beam supporting the marquee sign cleanly above the arch!
  addBox(group, 23.6, 0.72, 1.8, cx, 17.6, cz - 30.2, gunmetal, true, true);
  addBox(group, 23.8, 0.14, 0.18, cx, 17.98, cz - 29.25, neonCyan, false, false);
  // Central Monumental Crown Spire seated strictly ABOVE the SOLARIS marquee (y = 22.8 .. 32.5 — ZERO overlap!)
  addBox(group, 7.6, 0.52, 1.6, cx, 22.9, cz - 30.4, gunmetal, true, true);
  const spireBase = new THREE.Mesh(new THREE.ConeGeometry(3.2, 9.2, 4), obsidian);
  spireBase.position.set(cx, 27.6, cz - 30.4);
  spireBase.rotation.y = Math.PI / 4;
  group.add(spireBase);
  const spireEdge = new THREE.Mesh(new THREE.ConeGeometry(3.32, 9.4, 4), makeMat(0x22d3ee, { wireframe: true, emissive: 0x06b6d4, emissiveIntensity: 1.25, toneMapped: false }));
  spireEdge.position.set(cx, 27.6, cz - 30.4);
  spireEdge.rotation.y = Math.PI / 4;
  group.add(spireEdge);
  const crownOrb = new THREE.Mesh(new THREE.OctahedronGeometry(1.45, 0), neonGold);
  crownOrb.position.set(cx, 33.1, cz - 30.4);
  group.add(crownOrb);
  animatedProps.push({ obj: crownOrb, kind: 'spin', speed: 1.4, axis: 'y' });
  animatedProps.push({ obj: crownOrb, kind: 'pulse', speed: 3.4, amp: 0.12 });

  // Twin Angled Flanking Wing LED Screens with sleek architectural truss canopies (no blocking dark triangles!)
  [-1, 1].forEach((side) => {
    const wx = cx + side * 18.8;
    const wz = cz - 29.4;
    const wingG = new THREE.Group();
    wingG.position.set(wx, 0, wz);
    wingG.rotation.y = -side * 0.30;

    addBox(wingG, 14.8, 12.2, 1.4, 0, 7.5, 0, obsidian, true, true);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 10.6), side < 0 ? leftScreenMat : rightScreenMat);
    screen.position.set(0, 7.5, 0.78);
    wingG.add(screen);

    // Sleek concert canopy truss & horizontal neon equalizer light bar above each wing
    addBox(wingG, 15.2, 0.78, 2.2, 0, 14.0, 0.35, gunmetal, true, true);
    addBox(wingG, 14.6, 0.16, 0.22, 0, 14.42, 1.38, side < 0 ? neonCyan : neonMagenta, false, false);
    [-6.2, -2.1, 2.1, 6.2].forEach((lx) => {
      // Compact stage moving-head wash light fixtures along the canopy truss
      addBox(wingG, 0.65, 0.55, 0.65, lx, 13.45, 1.05, obsidian, false, false);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10), side < 0 ? neonCyan : neonMagenta);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(lx, 13.45, 1.40);
      wingG.add(lens);
    });

    // Subtle lower architectural side rib framing the outer wing edge
    addBox(wingG, 0.48, 12.6, 1.7, side * 7.55, 7.5, 0.15, gunmetal, true, true);
    addBox(wingG, 0.16, 12.2, 0.2, side * 7.55, 7.5, 1.05, side < 0 ? neonPurple : neonMagenta, false, false);

    group.add(wingG);
  });

  // Twin Outer 22m Festival Citadel Towers & Subwoofer Line-Array Stacks!
  [-26.5, 26.5].forEach((tx, idx) => {
    addBox(group, 3.8, 21.0, 3.8, cx + tx, 10.5, cz - 29.0, obsidian, true, true);
    addBox(group, 4.1, 0.25, 4.1, cx + tx, 21.1, cz - 29.0, idx === 0 ? neonCyan : neonMagenta);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 6.2, 4), goldMat);
    spire.position.set(cx + tx, 24.4, cz - 29.0);
    spire.rotation.y = Math.PI / 4;
    group.add(spire);
    colliders.push({ minX: cx + tx - 2.1, maxX: cx + tx + 2.1, minZ: cz - 31.1, maxZ: cz - 26.9 });

    // 4 giant glowing subwoofer rings on each tower facade
    [5.2, 9.2, 13.2, 17.2].forEach((sy, ri) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.14, 10, 24), ri % 2 === 0 ? neonGold : idx === 0 ? neonCyan : neonMagenta);
      ring.position.set(cx + tx, sy, cz - 27.0);
      group.add(ring);
      animatedProps.push({ obj: ring, kind: 'pulse', speed: 4.4, amp: 0.12, phase: idx + ri * 0.6 });
    });
  });

  // Giant Crisp Two-Sided "SOLARIS" Festival Crown Marquee Sign (`y = 20.4m` — readable clearly front & back!)
  const signTex = createMarqueeSignTexture('SOLARIS', 'MEGA FESTIVAL ARENA  ·  LIVE DJ STAGE');
  const signMat = makeMat(0xffffff, {
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.72,
    roughness: 0.25,
    side: THREE.FrontSide,
    toneMapped: false,
  });
  addBox(group, 19.6, 4.9, 0.62, cx, 20.4, cz - 29.5, obsidian, false, false);
  const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 4.9), signMat);
  frontSign.position.set(cx, 20.4, cz - 29.16);
  group.add(frontSign);
  const backSign = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 4.9), signMat);
  backSign.position.set(cx, 20.4, cz - 29.84);
  backSign.rotation.y = Math.PI;
  group.add(backSign);

  // Futuristic Central DJ Booth perched proudly on the stage front (`y = 1.4m`)!
  addBox(group, 7.2, 1.35, 2.0, cx, PARTY_STAGE_Y + 0.675, cz - 23.0, obsidian, true, true);
  addBox(group, 7.4, 0.14, 0.16, cx, PARTY_STAGE_Y + 1.34, cz - 21.95, neonMagenta, false, false);
  addBox(group, 7.4, 0.12, 0.14, cx, PARTY_STAGE_Y + 0.12, cz - 21.95, neonCyan, false, false);
  [-1.9, 1.9].forEach((dx) => {
    const platter = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 10, 24), neonCyan);
    platter.rotation.x = Math.PI / 2;
    platter.position.set(cx + dx, PARTY_STAGE_Y + 1.39, cz - 23.0);
    group.add(platter);
    animatedProps.push({ obj: platter, kind: 'spin', speed: 2.2, axis: 'z' });
  });
  colliders.push({ minX: cx - 3.8, maxX: cx + 3.8, minZ: cz - 24.2, maxZ: cz - 21.8 });

  // =========================================================================
  // 2) ENORMOUS CENTRAL INTERACTIVE DANCE ARENA (12 × 8 = 96 LED TILES, 12 SHARED MATERIALS!)
  // =========================================================================
  const tileGeo = getCachedBoxGeo(2.35, 0.08, 2.35);
  // Share 12 radial-wave materials (6 colors × 2 wave phases) instead of 96 duplicate materials!
  const tileMats: THREE.MeshStandardMaterial[] = [];
  for (let mi = 0; mi < 12; mi++) {
    const hex = ledColors[mi % ledColors.length];
    const tMat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.85,
      roughness: 0.16,
      metalness: 0.30,
      toneMapped: false,
    });
    tMat.userData = { procedural: true };
    tileMats.push(tMat);
    // Animate ONLY the 12 shared materials instead of 96 individual tile meshes!
    const proxy = new THREE.Mesh(tileGeo, tMat);
    animatedProps.push({ obj: proxy, kind: 'partyTile', speed: 2.6 + (mi % 3) * 0.5, phase: mi * 0.65 });
  }
  for (let gx = 0; gx < 12; gx++) {
    for (let gz = 0; gz < 8; gz++) {
      const distCenter = Math.hypot(gx - 5.5, gz - 3.5);
      const matIdx = (Math.floor(distCenter) + (gx % 2) * 6) % tileMats.length;
      const tile = new THREE.Mesh(tileGeo, tileMats[matIdx]);
      tile.position.set(cx + (gx - 5.5) * 2.55, 0.06, cz + (gz - 3.5) * 2.55 + 4.5);
      tile.userData = { procedural: true, sharedGeo: true, sharedMat: true };
      group.add(tile);
    }
  }

  // Concentric Futuristic Glowing Rings framing the massive circular center arena
  [[14.5, neonCyan], [16.4, neonPurple], [18.3, neonMagenta]].forEach(([rad, mat]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad as number, 0.14, 10, 64), mat as THREE.Material);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(cx, 0.09, cz + 4.5);
    group.add(ring);
  });

  // 4 Giant Illuminated Festival Archways spanning gracefully over the dance floor!
  [-8.0, 2.0, 12.0, 22.0].forEach((zOff, i) => {
    const archMat = i % 2 === 0 ? gunmetal : obsidian;
    const ribMat = i === 0 ? neonCyan : i === 1 ? neonPurple : i === 2 ? neonMagenta : neonGold;
    const truss = new THREE.Mesh(new THREE.TorusGeometry(20.6, 0.42, 10, 56, Math.PI), archMat);
    truss.position.set(cx, 0.0, cz + zOff);
    group.add(truss);
    const rib = new THREE.Mesh(new THREE.TorusGeometry(20.0, 0.14, 8, 56, Math.PI), ribMat);
    rib.position.set(cx, 0.0, cz + zOff);
    group.add(rib);
  });

  // Giant Floating Faceted Mirror Disco Core + 2 Orbiting Halo Rings (positioned cleanly forward of SOLARIS!)
  const discoCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.4, 1),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.98,
      roughness: 0.06,
      clearcoat: 1.0,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.42,
    })
  );
  discoCore.position.set(cx, 15.6, cz + 9.5);
  group.add(discoCore);
  animatedProps.push({ obj: discoCore, kind: 'spin', speed: 0.72, axis: 'y' });
  animatedProps.push({ obj: discoCore, kind: 'bob', speed: 1.5, baseY: 15.6, amp: 0.38 });

  [
    [3.8, 0.11, neonCyan, 0.35, -0.9],
    [4.9, 0.10, neonMagenta, -0.45, 0.75],
  ].forEach(([r, tube, mat, tilt, spd]) => {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(r as number, tube as number, 10, 56), mat as THREE.Material);
    halo.position.set(cx, 15.6, cz + 9.5);
    halo.rotation.x = Math.PI / 2 + (tilt as number);
    group.add(halo);
    animatedProps.push({ obj: halo, kind: 'spin', speed: spd as number, axis: 'z' });
  });

  // =========================================================================
  // 3) 16 VOLUMETRIC LASERS + SKY BEACONS + SPARK FOUNTAINS + FIREWORKS + CONFETTI!
  // =========================================================================
  const downLaserGeo = new THREE.ConeGeometry(4.2, 23.0, 20, 1, true);
  downLaserGeo.translate(0, -11.5, 0);
  for (let i = 0; i < 8; i++) {
    const lCol = ledColors[i % ledColors.length];
    const beam = new THREE.Mesh(
      downLaserGeo,
      new THREE.MeshBasicMaterial({
        color: lCol,
        transparent: true,
        opacity: 0.11,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.set(cx + (i - 3.5) * 6.2, 18.5, cz - 26.5 + (i % 2) * 8.0);
    group.add(beam);
    animatedProps.push({ obj: beam, kind: 'sweep', speed: 1.25 + i * 0.16, amp: 0.68, phase: i * 0.85 });
  }

  // 8 Colossal Sky-Piercing Stadium Searchlight Beams (52m tall — visible from every island!)
  const skyBeamGeo = new THREE.ConeGeometry(2.6, 52.0, 14, 1, true);
  skyBeamGeo.translate(0, 26.0, 0);
  [
    [-26.5, -29.0], [26.5, -29.0], [-18.5, -29.0], [18.5, -29.0],
    [-22.0, 22.0], [22.0, 22.0], [-36.0, 4.0], [36.0, 4.0],
  ].forEach(([tx, tz], i) => {
    const beam = new THREE.Mesh(
      skyBeamGeo,
      new THREE.MeshBasicMaterial({
        color: ledColors[(i + 1) % ledColors.length],
        transparent: true,
        opacity: 0.09,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.set(cx + tx, 10.5, cz + tz);
    group.add(beam);
    animatedProps.push({ obj: beam, kind: 'sweep', speed: 0.82 + i * 0.14, amp: 0.48, phase: i * 1.1 });
  });

  // 32 Rising Pyrotechnic Cold-Spark Fountains lining the mainstage edge!
  const sparkGeo = new THREE.SphereGeometry(0.18, 6, 6);
  for (let i = 0; i < 32; i++) {
    const isGold = i % 3 === 0;
    const isCyan = i % 3 === 1;
    const spark = new THREE.Mesh(
      sparkGeo,
      makeMat(isGold ? 0xffe49a : isCyan ? 0x7dd3fc : 0xf9a8d4, {
        emissive: isGold ? 0xf59e0b : isCyan ? 0x22d3ee : 0xec4899,
        emissiveIntensity: 1.9,
        toneMapped: false,
      })
    );
    spark.position.set(cx + (i - 15.5) * 1.55, 1.5, cz - 20.6);
    group.add(spark);
    animatedProps.push({ obj: spark, kind: 'spark', speed: 3.2 + (i % 5) * 0.42, baseY: 1.5, amp: 7.4, phase: i * 0.34 });
  }

  // 6 High-Altitude Animated Fireworks Burst Shells + 650 Confetti Flakes!
  const fireworks = createFireworksSystem(cx, cz, uTime);
  group.add(fireworks);
  confettiBoostUniforms.push((fireworks.material as THREE.ShaderMaterial).uniforms.uBoost);

  const confetti = createConfettiCloud(cx, cz, uTime, 650);
  group.add(confetti);
  confettiBoostUniforms.push((confetti.material as THREE.ShaderMaterial).uniforms.uBoost);

  // 8 Subtle Floating Festival Crowd Spheres flanking the outer sides (leaves center sightline to SOLARIS wide open!)
  [
    [-19, -4, 0.95, 0x22d3ee], [20, -2, 0.90, 0xec4899],
    [-21, 14, 1.05, 0xa855f7], [22, 16, 0.95, 0xfbbf24],
    [-17, 22, 0.85, 0x60a5fa], [18, 21, 0.95, 0xf472b6],
    [-25, 5, 0.95, 0xc084fc],  [25, 6, 0.90, 0x38bdf8],
  ].forEach(([ox, oz, rad, hex], i) => {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(rad as number, 16, 14),
      makeMat(hex as number, {
        emissive: hex as number,
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.62,
        roughness: 0.18,
        toneMapped: false,
      })
    );
    orb.position.set(cx + (ox as number), 7.8 + (i % 3) * 1.6, cz + (oz as number));
    group.add(orb);
    animatedProps.push({ obj: orb, kind: 'bob', speed: 0.8 + (i % 4) * 0.25, baseY: orb.position.y, amp: 1.1, phase: i * 0.9 });
  });

  // Low-lying Purple/Cyan Atmospheric Fog Ribbons hugging the dance arena floor
  const fogMat = new THREE.MeshBasicMaterial({
    color: 0x6d28d9,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  [-13.5, 13.5].forEach((ox, idx) => {
    const fogPlane = new THREE.Mesh(new THREE.CircleGeometry(10.5, 24), fogMat.clone());
    (fogPlane.material as THREE.MeshBasicMaterial).color.setHex(idx === 0 ? 0x06b6d4 : 0xa855f7);
    fogPlane.rotation.x = -Math.PI / 2;
    fogPlane.position.set(cx + ox, 0.26, cz + 4.5);
    group.add(fogPlane);
  });

  // 6 Real Dynamic Pulsing Concert PointLights illuminating avatars, stage & VIP lounges!
  [
    [-14, 9.5, -14, 0x22d3ee],
    [ 14, 9.5, -14, 0xec4899],
    [  0, 12.0,  0, 0xa855f7],
    [-16, 8.5,  14, 0x3b82f6],
    [ 16, 8.5,  14, 0xfbbf24],
    [  0, 6.5, -24, 0xf472b6],
  ].forEach(([ox, oy, oz, hex], idx) => {
    const pl = new THREE.PointLight(hex as number, 34, 48, 1.3);
    pl.position.set(cx + (ox as number), oy as number, cz + (oz as number));
    pl.userData = { isPartyLight: true };
    group.add(pl);
    animatedProps.push({ obj: pl, kind: 'concertLight', speed: 2.6 + idx * 0.7, amp: 28, phase: idx * 1.15 });
  });

  // =========================================================================
  // 4) TWIN ELEVATED VIP SKY LOUNGE DECKS (y = 2.6m — WEST & EAST BALCONIES!)
  // =========================================================================
  [-1, 1].forEach((side, wingIdx) => {
    const vx = cx + side * 31.0;
    const vCol = side < 0 ? neonCyan : neonMagenta;

    // Structural deck slab (`x ∈ [±25, ±37], z ∈ [-6, +22]`)
    addBox(group, 12.4, PARTY_VIP_Y, 28.4, vx, PARTY_VIP_Y / 2, cz + 8.0, obsidian, true, true);
    addBox(group, 12.6, 0.14, 28.6, vx, PARTY_VIP_Y + 0.02, cz + 8.0, gunmetal, true, false);

    // Glowing deck trim strips framing the VIP sky decks
    addBox(group, 0.18, 0.16, 28.6, vx - side * 6.2, PARTY_VIP_Y + 0.05, cz + 8.0, vCol, false, false);
    addBox(group, 12.6, 0.16, 0.18, vx, PARTY_VIP_Y + 0.05, cz - 6.2, neonGold, false, false);

    // Glass viewing balustrade + glowing top rail along the inner & north deck edges
    addBox(group, 0.08, 1.0, 28.0, vx - side * 6.1, PARTY_VIP_Y + 0.56, cz + 8.0, railGlass, false, false);
    addBox(group, 0.14, 0.08, 28.0, vx - side * 6.1, PARTY_VIP_Y + 1.1, cz + 8.0, vCol, false, true);
    addBox(group, 12.2, 1.0, 0.08, vx, PARTY_VIP_Y + 0.56, cz - 6.1, railGlass, false, false);
    addBox(group, 12.2, 0.08, 0.14, vx, PARTY_VIP_Y + 1.1, cz - 6.1, neonGold, false, true);

    // Walkable neon-trimmed ramp rising from z = cz + 32.5 -> cz + 22.5
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.24, 10.6), gunmetal);
    ramp.position.set(vx, PARTY_VIP_Y / 2 - 0.05, cz + 27.5);
    ramp.rotation.x = Math.atan2(PARTY_VIP_Y, 10.0);
    ramp.receiveShadow = true;
    ramp.castShadow = true;
    group.add(ramp);
    [-3.45, 3.45].forEach((rx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 10.6), vCol);
      strip.position.set(vx + rx, PARTY_VIP_Y / 2 + 0.12, cz + 27.5);
      strip.rotation.x = Math.atan2(PARTY_VIP_Y, 10.0);
      group.add(strip);
    });

    // Two luxurious glowing VIP lounge seating suites on each balcony (facing INWARD properly!)
    [0.0, 13.5].forEach((lz, suiteIdx) => {
      const sz = cz + lz;
      // Glowing LED rug under each VIP table
      addBox(group, 6.2, 0.05, 6.4, vx, PARTY_VIP_Y + 0.08, sz, side < 0 ? neonBlue : neonPurple, false, false);
      loadModel('coffee_table')
        .then((obj) => { obj.position.set(vx, PARTY_VIP_Y + 0.08, sz); obj.scale.setScalar(1.05); group.add(obj); })
        .catch(() => {});
      loadModel('lounge_sofa')
        .then((obj) => { obj.position.set(vx, PARTY_VIP_Y + 0.08, sz - 2.35); obj.rotation.y = Math.PI; group.add(obj); })
        .catch(() => {});
      loadModel('lounge_sofa')
        .then((obj) => { obj.position.set(vx, PARTY_VIP_Y + 0.08, sz + 2.35); obj.rotation.y = 0; group.add(obj); })
        .catch(() => {});
      seats.push({ id: `vip-${wingIdx}-${suiteIdx}-n`, label: 'VIP Sky Sofa', x: vx, y: PARTY_VIP_Y + 0.38, z: sz - 2.25, rotY: 0 });
      seats.push({ id: `vip-${wingIdx}-${suiteIdx}-s`, label: 'VIP Sky Sofa', x: vx, y: PARTY_VIP_Y + 0.38, z: sz + 2.25, rotY: Math.PI });
    });

    // Corner glowing glass planter accents on VIP decks
    [cz - 4.8, cz + 20.8].forEach((pz, i) => {
      loadScanModel('potted_plant_02')
        .then((obj) => { obj.position.set(vx + side * 4.4, PARTY_VIP_Y + 0.08, pz); obj.rotation.y = i; obj.scale.setScalar(1.85); group.add(obj); })
        .catch(() => {});
    });
  });

  // Dramatic perimeter crystalline light pylons framing the South & East edges
  [[-18, 36], [-6, 36], [6, 36], [18, 36], [38, -22], [38, -12], [-38, -22], [-38, -12]].forEach(([ox, oz], i) => {
    const pCol = ledColors[i % ledColors.length];
    addBox(group, 1.2, 4.4, 1.2, cx + ox, 2.2, cz + oz, obsidian, true, true);
    const tip = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      makeMat(pCol, { emissive: pCol, emissiveIntensity: 2.6, toneMapped: false })
    );
    tip.position.set(cx + ox, 5.2, cz + oz);
    group.add(tip);
    animatedProps.push({ obj: tip, kind: 'spin', speed: 1.1, axis: 'y' });
    animatedProps.push({ obj: tip, kind: 'bob', speed: 1.9, baseY: 5.2, amp: 0.25, phase: i });
  });

  // Welcome Festival Portal Arch framing the West bridge entry into Solaris Party Arena!
  addBox(group, 0.8, 7.6, 0.8, cx - 38.0, 3.8, cz + 25.5, obsidian, true, true);
  addBox(group, 0.8, 7.6, 0.8, cx - 38.0, 3.8, cz + 35.3, obsidian, true, true);
  addBox(group, 0.9, 1.2, 10.6, cx - 38.0, 7.8, cz + 30.4, neonCyan, false, false);
  const entryTex = createMarqueeSignTexture('SOLARIS', 'ENTER THE FESTIVAL');
  addBox(group, 0.35, 2.2, 7.8, cx - 37.9, 9.4, cz + 30.4, makeMat(0xffffff, {
    map: entryTex,
    emissive: 0xffffff,
    emissiveMap: entryTex,
    emissiveIntensity: 0.95,
    toneMapped: false,
  }), false, false);

  return { confettiBoostUniforms };
}
