import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CharacterPower } from '@/lib/characterPowers';

export interface ActiveDomainInfo {
  casterId: string;
  casterName: string;
  styleId: string;
  powerId: string;
  x: number;
  y: number;
  z: number;
  yaw?: number;
  radius: number;
  color: string;
  secondaryColor: string;
  startedAt: number;
}

export interface DomainAtmosphere {
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  center: THREE.Vector3;
  radius: number;
}

interface ActiveVFX {
  group: THREE.Group;
  startedAt: number;
  durationMs: number;
  ownerSocketId?: string;
  update: (elapsed: number, t: number, dt: number, ownerPos: THREE.Vector3 | null) => void;
}

interface PersistentDomain {
  info: ActiveDomainInfo;
  group: THREE.Group;
  startedAt: number;
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  update: (elapsed: number) => void;
}

let _softDotTex: THREE.CanvasTexture | null = null;
function getSoftDotTexture(): THREE.CanvasTexture {
  if (_softDotTex) return _softDotTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.60, 'rgba(255,255,255,0.16)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _softDotTex = new THREE.CanvasTexture(c);
  return _softDotTex;
}

function disposeTemp(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.userData?.sharedGLB) return;
    if (m.geometry && !m.geometry.userData?.sharedGLB) m.geometry.dispose();
    const mat = m.material;
    if (Array.isArray(mat)) {
      mat.forEach((x) => {
        if (!x.userData?.sharedGLB) x.dispose();
      });
    } else if (mat && !mat.userData?.sharedGLB) {
      mat.dispose();
    }
  });
}

// ─── Real Blender 5.3 Sculpted GLB Asset Loader & Cache ─────────────────────
const gltfLoader = new GLTFLoader();
const modelCache = new Map<string, THREE.Group>();
const loadingModels = new Map<string, Promise<THREE.Group | null>>();

function loadPowerGLB(name: string): Promise<THREE.Group | null> {
  if (modelCache.has(name)) return Promise.resolve(modelCache.get(name)!);
  if (loadingModels.has(name)) return loadingModels.get(name)!;
  const p = new Promise<THREE.Group | null>((resolve) => {
    gltfLoader.load(
      `/models/powers/${name}.glb?v=5`,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((o) => {
          o.userData.sharedGLB = true;
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.userData.sharedGLB = true;
          if (m.material) {
            if (Array.isArray(m.material)) m.material.forEach((x) => { x.userData.sharedGLB = true; });
            else m.material.userData.sharedGLB = true;
          }
          if (m.isMesh) {
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        modelCache.set(name, root);
        resolve(root);
      },
      undefined,
      () => resolve(null)
    );
  });
  loadingModels.set(name, p);
  return p;
}

export function preloadAllPowerModels() {
  ['malevolent_shrine', 'shadow_soldier', 'ice_spire', 'dark_thorn', 'infinity_core', 'world_cup_trophy', 'toman_crest'].forEach((n) => {
    void loadPowerGLB(n);
  });
}

function getDomainTheme(powerId: string, colorHex: string): { skyHex: number; fogHex: number; fogDensity: number } {
  if (powerId === 'gojo_void') return { skyHex: 0x010208, fogHex: 0x020612, fogDensity: 0.005 };
  if (powerId === 'sukuna_shrine') return { skyHex: 0x160204, fogHex: 0x260306, fogDensity: 0.009 };
  if (powerId === 'jinwoo_domain') return { skyHex: 0x03020f, fogHex: 0x06051c, fogDensity: 0.009 };
  if (powerId === 'elsa_aurora') return { skyHex: 0x031424, fogHex: 0x06263c, fogDensity: 0.008 };
  if (powerId === 'mal_curse') return { skyHex: 0x06040d, fogHex: 0x051a12, fogDensity: 0.009 };
  if (powerId === 'beast_circle') return { skyHex: 0x070516, fogHex: 0x140a2a, fogDensity: 0.008 };
  const c = new THREE.Color(colorHex);
  const dark = c.clone().multiplyScalar(0.08);
  return { skyHex: dark.getHex(), fogHex: dark.getHex(), fogDensity: 0.008 };
}

/** Seamless custom GLSL anime dimension sky dome — ZERO black seam, ZERO blinding hotspot! */
function createDimensionSkyShader(powerId: string, primaryHex: string, secondaryHex: string): THREE.ShaderMaterial {
  const mode =
    powerId === 'gojo_void'
      ? 1.0
      : powerId === 'sukuna_shrine'
      ? 2.0
      : powerId === 'elsa_aurora'
      ? 3.0
      : powerId === 'mal_curse'
      ? 4.0
      : powerId === 'jinwoo_domain'
      ? 5.0
      : 0.0;

  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uMode: { value: mode },
      uColA: { value: new THREE.Color(primaryHex) },
      uColB: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uMode;
      uniform vec3 uColA;
      uniform vec3 uColB;
      varying vec3 vDir;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float ang = atan(d.x, d.z);
        float elev = max(0.0, d.y);

        if (uMode > 0.5 && uMode < 1.5) {
          // GOJO — UNLIMITED VOID: deep cosmic black-blue abyss + swirling white/indigo galaxy streaks
          float streak = pow(sin(ang * 36.0 + uTime * 0.8) * 0.5 + 0.5, 8.0);
          float neb = noise(vec2(ang * 3.0 + uTime * 0.04, d.y * 4.5));
          vec3 hor = vec3(0.05, 0.14, 0.34);
          vec3 top = vec3(0.002, 0.004, 0.014);
          vec3 col = mix(hor, top, smoothstep(0.0, 0.58, elev));
          col += vec3(0.10, 0.24, 0.62) * neb * 0.45 * (1.0 - elev * 0.5);
          col += vec3(0.42, 0.72, 0.95) * streak * smoothstep(0.05, 0.45, elev) * 0.24;
          gl_FragColor = vec4(col, 1.0);
        } else if (uMode > 1.5 && uMode < 2.5) {
          // SUKUNA — MALEVOLENT SHRINE: brooding dark stormy blood-red sky melting cleanly into dark crimson horizon!
          float n1 = noise(vec2(ang * 4.0 + uTime * 0.05, d.y * 4.5));
          float n2 = noise(vec2(ang * 9.0 - uTime * 0.07, d.y * 8.5));
          float cloud = n1 * 0.65 + n2 * 0.35;
          vec3 hor = vec3(0.24, 0.018, 0.016);
          vec3 top = vec3(0.018, 0.002, 0.004);
          vec3 col = mix(hor, top, smoothstep(0.0, 0.55, elev));
          col += vec3(0.20, 0.012, 0.010) * pow(cloud, 2.2) * (1.0 - elev * 0.4);
          gl_FragColor = vec4(col, 1.0);
        } else if (uMode > 2.5 && uMode < 3.5) {
          // ELSA — ARCTIC AURORA NIGHT SKY
          float aur = sin(ang * 4.0 + sin(d.y * 5.0 + uTime * 0.35) * 1.4) * 0.5 + 0.5;
          vec3 hor = vec3(0.02, 0.14, 0.24);
          vec3 top = vec3(0.004, 0.014, 0.045);
          vec3 col = mix(hor, top, smoothstep(0.0, 0.65, elev));
          col += mix(vec3(0.08, 0.65, 0.58), vec3(0.28, 0.38, 0.85), aur) * pow(aur, 3.0) * smoothstep(0.06, 0.50, elev) * 0.45;
          gl_FragColor = vec4(col, 1.0);
        } else if (uMode > 3.5 && uMode < 4.5) {
          // MALEFICENT — CURSED EMERALD-VIOLET FOREST SKY
          float n = noise(vec2(ang * 5.0 + uTime * 0.04, d.y * 6.0));
          vec3 hor = vec3(0.02, 0.11, 0.065);
          vec3 top = vec3(0.025, 0.006, 0.045);
          vec3 col = mix(hor, top, smoothstep(0.0, 0.6, elev));
          col += vec3(0.03, 0.32, 0.16) * pow(n, 2.6) * (1.0 - elev * 0.5) * 0.45;
          gl_FragColor = vec4(col, 1.0);
        } else if (uMode > 4.5 && uMode < 5.5) {
          // SUNG JINWOO — SHADOW MONARCH REALM
          float n = noise(vec2(ang * 4.5 - uTime * 0.05, d.y * 5.5));
          vec3 hor = vec3(0.04, 0.03, 0.15);
          vec3 top = vec3(0.005, 0.005, 0.022);
          vec3 col = mix(hor, top, smoothstep(0.0, 0.58, elev));
          col += vec3(0.08, 0.24, 0.68) * pow(n, 2.4) * (1.0 - elev * 0.45) * 0.42;
          gl_FragColor = vec4(col, 1.0);
        } else {
          vec3 hor = uColA * 0.18;
          vec3 top = vec3(0.008, 0.008, 0.022);
          vec3 col = mix(hor, top, smoothstep(0.0, 0.65, elev));
          gl_FragColor = vec4(col, 1.0);
        }
      }
    `,
  });
}

/** Custom GLSL dark rippling floor that melts seamlessly into the sky horizon — ZERO blinding specular bloom blobs! */
function createDimensionFloorShader(powerId: string, primaryHex: string): THREE.ShaderMaterial {
  const baseCol =
    powerId === 'sukuna_shrine'
      ? new THREE.Color(0x160204)
      : powerId === 'gojo_void'
      ? new THREE.Color(0x020612)
      : powerId === 'elsa_aurora'
      ? new THREE.Color(0x08283e)
      : powerId === 'mal_curse'
      ? new THREE.Color(0x05140d)
      : powerId === 'jinwoo_domain'
      ? new THREE.Color(0x040316)
      : new THREE.Color(0x080a16);

  const horCol =
    powerId === 'sukuna_shrine'
      ? new THREE.Color(0x3a0406)
      : powerId === 'gojo_void'
      ? new THREE.Color(0x0c2458)
      : powerId === 'elsa_aurora'
      ? new THREE.Color(0x06304c)
      : powerId === 'mal_curse'
      ? new THREE.Color(0x082d1c)
      : powerId === 'jinwoo_domain'
      ? new THREE.Color(0x0f0c3a)
      : new THREE.Color(primaryHex).multiplyScalar(0.18);

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBase: { value: baseCol },
      uHor: { value: horCol },
      uAccent: { value: new THREE.Color(primaryHex) },
      uRadius: { value: 16.0 },
    },
    vertexShader: `
      varying vec2 vXZ;
      void main() {
        vec4 wp = vec4(position, 1.0);
        vXZ = wp.xy;
        gl_Position = projectionMatrix * modelViewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uBase;
      uniform vec3 uHor;
      uniform vec3 uAccent;
      uniform float uRadius;
      varying vec2 vXZ;

      void main() {
        float d = length(vXZ);
        // Subtle calm concentric water ripples across the endless dark blood-water / cosmic floor
        float rip = sin(d * 1.45 - uTime * 1.6) * 0.5 + 0.5;
        float rip2 = sin(vXZ.x * 0.55 + uTime * 0.4) * sin(vXZ.y * 0.55 - uTime * 0.35) * 0.5 + 0.5;
        vec3 col = mix(uBase, uHor, smoothstep(6.0, 96.0, d));
        col += uHor * (rip * 0.22 + rip2 * 0.14) * (1.0 - smoothstep(25.0, 105.0, d));
        // Clean razor-thin glowing boundary ring at exact containment radius (uRadius)
        float edge = exp(-abs(d - uRadius) * 4.2);
        col += uAccent * edge * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function makeSoftStarfield(count: number, radius: number, colorHex: number, size = 0.65): THREE.Points {
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.46;
    const r = radius * (0.55 + Math.random() * 0.42);
    arr[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
    arr[i * 3 + 1] = Math.max(2.0, Math.cos(phi) * r);
    arr[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color: colorHex,
      size,
      map: getSoftDotTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
}

/** Iconic anime Gojo Unlimited Void black-hole singularity + subtle razor accretion halo (NO bloom blowout!) */
function createGojoBlackHole(): THREE.Group {
  const bh = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(4.2, 36, 36),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  bh.add(core);
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 4.7, 64),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  bh.add(innerRing);
  const corona = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 7.6, 64),
    new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide, transparent: true, opacity: 0.22, depthWrite: false })
  );
  bh.add(corona);
  const disc = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 12.2, 72),
    new THREE.MeshBasicMaterial({ color: 0x60a5fa, side: THREE.DoubleSide, transparent: true, opacity: 0.30, depthWrite: false })
  );
  disc.rotation.set(1.28, 0.22, 0.16);
  bh.add(disc);
  return bh;
}

function makeFallbackSoldier(primaryHex: string, eyeHex: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x090814, emissive: new THREE.Color(primaryHex), emissiveIntensity: 0.28, roughness: 0.6 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(eyeHex) });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 8), bodyMat);
  body.position.y = 0.78;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), bodyMat);
  head.position.y = 1.66;
  g.add(head);
  [-0.07, 0.07].forEach((ex) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
    e.position.set(ex, 1.68, 0.19);
    g.add(e);
  });
  return g;
}

export class PowerVFXManager {
  private scene: THREE.Scene;
  private active: ActiveVFX[] = [];
  private domains = new Map<string, PersistentDomain>();
  private readonly maxConcurrent = 10;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    preloadAllPowerModels();
  }

  /** Syncs persistent anime Domain Expansion dimensions from Firebase RTDB! */
  syncDomains(list: ActiveDomainInfo[]) {
    const seen = new Set<string>();
    for (const info of list) {
      seen.add(info.casterId);
      const existing = this.domains.get(info.casterId);
      if (existing && existing.info.startedAt === info.startedAt && existing.info.powerId === info.powerId) {
        continue;
      }
      if (existing) {
        this.scene.remove(existing.group);
        disposeTemp(existing.group);
        this.domains.delete(info.casterId);
      }
      this.createDomain(info);
    }
    for (const [cid, dom] of this.domains.entries()) {
      if (!seen.has(cid)) {
        this.scene.remove(dom.group);
        disposeTemp(dom.group);
        this.domains.delete(cid);
      }
    }
  }

  private createDomain(info: ActiveDomainInfo) {
    const theme = getDomainTheme(info.powerId, info.color);
    const group = new THREE.Group();
    group.position.set(info.x, info.y, info.z);
    // Orient Domain straight along the caster's facing yaw so the centerpiece ALWAYS frames dramatically BEHIND the character!
    group.rotation.y = info.yaw ?? Math.PI;
    const primary = new THREE.Color(info.color);
    const r = info.radius || 16;

    // MASSIVE 120m sky dome + 118m custom GLSL rippling floor = ZERO black horizon seam, ZERO blinding specular reflection!
    const skyMat = createDimensionSkyShader(info.powerId, info.color, info.secondaryColor || info.color);
    const skySphere = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 32), skyMat);
    group.add(skySphere);

    const floorMat = createDimensionFloorShader(info.powerId, info.color);
    floorMat.uniforms.uRadius.value = r;
    const endlessFloor = new THREE.Mesh(new THREE.CircleGeometry(118, 72), floorMat);
    endlessFloor.rotation.x = -Math.PI / 2;
    endlessFloor.position.y = 0.02;
    group.add(endlessFloor);

    // Subtle soft circular particles (ZERO additive bloom blowup!)
    const stars = makeSoftStarfield(
      info.powerId === 'gojo_void' ? 650 : 200,
      90,
      info.powerId === 'gojo_void' ? 0xdbeafe : info.powerId === 'sukuna_shrine' ? 0xdc2626 : primary.getHex(),
      info.powerId === 'gojo_void' ? 0.95 : 0.72
    );
    group.add(stars);

    // Balanced directional rim lighting inside the Domain so Blender models look razor-sharp & sculpted!
    const keyLight = new THREE.DirectionalLight(info.powerId === 'sukuna_shrine' ? 0xff7b6b : 0xdbeafe, 1.35);
    keyLight.position.set(12, 18, 14);
    group.add(keyLight);
    const rimLight = new THREE.DirectionalLight(primary.getHex(), 0.75);
    rimLight.position.set(-10, 12, -16);
    group.add(rimLight);

    // Iconic centerpiece framed along local +Z so the player camera behind the caster looks straight AT it!
    let centerpiece: THREE.Object3D | null = null;
    if (info.powerId === 'sukuna_shrine') {
      void loadPowerGLB('malevolent_shrine').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const shrine = src.clone(true);
        // Anime-verified scale: colossal open-air shrine framing tiny dominant Sukuna (~1/5 doorway height!)
        shrine.scale.setScalar(2.15);
        shrine.position.set(0, -2.55, 2.2);
        shrine.rotation.y = 0; // Blender -Y back wall -> glTF +Z directly behind Sukuna!
        group.add(shrine);
        centerpiece = shrine;
      });
      // Subtle warm orange-red backlit sanctuary glow framing Sukuna's dark silhouette
      const shrineBackGlow = new THREE.PointLight(0xff4a2b, 5.5, 26);
      shrineBackGlow.position.set(0, 4.2, 4.5);
      group.add(shrineBackGlow);
    } else if (info.powerId === 'gojo_void') {
      // Anime-verified Unlimited Void: colossal pitch-black void sphere looming directly behind Gojo's head/upper body!
      const bh = createGojoBlackHole();
      bh.scale.setScalar(1.32);
      bh.position.set(0, 6.2, 22);
      group.add(bh);
      centerpiece = bh;
    } else if (info.powerId === 'jinwoo_domain') {
      void loadPowerGLB('shadow_soldier').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const army = new THREE.Group();
        // Anime-verified V-formation right behind & flanking Jinwoo's shoulders!
        for (let i = 0; i < 7; i++) {
          const offset = i - 3;
          const k = src.clone(true);
          const isIgris = offset === 0;
          k.scale.setScalar(isIgris ? 1.55 : 1.28);
          k.position.set(offset * 2.15, 0, 3.6 + Math.abs(offset) * 1.15);
          k.rotation.y = Math.PI + offset * -0.10;
          army.add(k);
        }
        group.add(army);
        centerpiece = army;
      });
    } else if (info.powerId === 'elsa_aurora') {
      void loadPowerGLB('ice_spire').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const ring = new THREE.Group();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const sp = src.clone(true);
          sp.scale.setScalar(1.35 + (i % 2) * 0.45);
          sp.position.set(Math.cos(a) * 16.5, 0, Math.sin(a) * 16.5);
          ring.add(sp);
        }
        group.add(ring);
        centerpiece = ring;
      });
    } else if (info.powerId === 'mal_curse') {
      void loadPowerGLB('dark_thorn').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const ring = new THREE.Group();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const th = src.clone(true);
          th.scale.setScalar(1.45 + (i % 3) * 0.35);
          th.position.set(Math.cos(a) * 16.0, 0, Math.sin(a) * 16.0);
          th.rotation.y = a;
          ring.add(th);
        }
        group.add(ring);
        centerpiece = ring;
      });
    }

    this.scene.add(group);
    this.domains.set(info.casterId, {
      info,
      group,
      startedAt: performance.now(),
      skyHex: theme.skyHex,
      fogHex: theme.fogHex,
      fogDensity: theme.fogDensity,
      update: (elapsed) => {
        skyMat.uniforms.uTime.value = elapsed;
        floorMat.uniforms.uTime.value = elapsed;
        stars.rotation.y = elapsed * (info.powerId === 'gojo_void' ? 0.04 : 0.02);
        if (centerpiece && info.powerId === 'gojo_void') {
          centerpiece.rotation.z = elapsed * 0.12;
        }
      },
    });
  }

  /** Returns the Domain dimension atmosphere if the local player is currently trapped inside one! */
  getAtmosphereForPosition(pos: THREE.Vector3 | { x: number; z: number }): DomainAtmosphere | null {
    for (const dom of this.domains.values()) {
      const dx = pos.x - dom.info.x;
      const dz = pos.z - dom.info.z;
      if (Math.hypot(dx, dz) <= dom.info.radius) {
        return {
          skyHex: dom.skyHex,
          fogHex: dom.fogHex,
          fogDensity: dom.fogDensity,
          center: new THREE.Vector3(dom.info.x, dom.info.y, dom.info.z),
          radius: dom.info.radius,
        };
      }
    }
    return null;
  }

  spawn(
    power: CharacterPower,
    origin: THREE.Vector3,
    yaw: number,
    ownerSocketId?: string
  ) {
    if (this.active.length >= this.maxConcurrent) {
      const oldest = this.active.shift();
      if (oldest) {
        this.scene.remove(oldest.group);
        disposeTemp(oldest.group);
      }
    }

    const group = new THREE.Group();
    group.position.set(origin.x, origin.y, origin.z);
    const primary = new THREE.Color(power.color);
    const secondary = new THREE.Color(power.secondaryColor || power.color);
    const startedAt = performance.now();
    let update: ActiveVFX['update'] = () => {};

    switch (power.vfx) {
      case 'shadow_army': {
        // Anime-verified Solo Leveling Ep 12: tight V-formation rising from billowing black/cyan shadow pool BEHIND Jinwoo!
        group.rotation.y = yaw;
        const count = power.count || 7;
        const soldiers: Array<{ mesh: THREE.Group; tx: number; tz: number; baseScale: number }> = [];
        const portalRing = new THREE.Mesh(
          new THREE.CircleGeometry(4.8, 48),
          new THREE.MeshBasicMaterial({ color: 0x04030e, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        portalRing.rotation.x = -Math.PI / 2;
        portalRing.position.set(0, 0.04, -2.8);
        group.add(portalRing);
        const cyanEdge = new THREE.Mesh(
          new THREE.RingGeometry(4.5, 4.95, 48),
          new THREE.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
        );
        cyanEdge.rotation.x = -Math.PI / 2;
        cyanEdge.position.set(0, 0.06, -2.8);
        group.add(cyanEdge);

        const cached = modelCache.get('shadow_soldier');
        for (let i = 0; i < count; i++) {
          const offset = i - Math.floor(count / 2);
          const isIgris = offset === 0;
          const tx = offset * 1.65;
          const tz = -2.2 - Math.abs(offset) * 0.85;
          const baseScale = isIgris ? 1.38 : 1.12;
          const s = cached ? cached.clone(true) : makeFallbackSoldier('#00d4ff', isIgris ? '#ef4444' : '#38bdf8');
          s.scale.setScalar(baseScale);
          s.position.set(tx, -1.9, tz);
          group.add(s);
          soldiers.push({ mesh: s, tx, tz, baseScale });
        }

        if (!cached) {
          void loadPowerGLB('shadow_soldier').then((src) => {
            if (!src) return;
            soldiers.forEach((slot) => {
              const p = slot.mesh.position.clone();
              group.remove(slot.mesh);
              disposeTemp(slot.mesh);
              const upgraded = src.clone(true);
              upgraded.scale.setScalar(slot.baseScale);
              upgraded.position.copy(p);
              group.add(upgraded);
              slot.mesh = upgraded;
            });
          });
        }

        update = (elapsed, t, dt, ownerPos) => {
          if (ownerPos) {
            group.position.x = THREE.MathUtils.lerp(group.position.x, ownerPos.x, Math.min(1, dt * 5.0));
            group.position.z = THREE.MathUtils.lerp(group.position.z, ownerPos.z, Math.min(1, dt * 5.0));
          }
          const rise = Math.min(1, elapsed / 0.9);
          const sink = t > 0.86 ? (t - 0.86) / 0.14 : 0;
          (portalRing.material as THREE.MeshBasicMaterial).opacity = 0.78 * (1 - sink);
          (cyanEdge.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - sink);
          soldiers.forEach((s, idx) => {
            s.mesh.position.y = -1.9 * (1 - rise) - 2.1 * sink + Math.sin(elapsed * 2.2 + idx) * 0.05;
          });
        };
        break;
      }

      case 'shrine':
      case 'domain': {
        // Subtle crisp ground ripple ring ONLY — zero blinding white flash!
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.8, 1.35, 64),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        group.add(ring);
        update = (_elapsed, t) => {
          ring.scale.setScalar(1 + t * 11.0);
          (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.65 * (1 - t));
        };
        break;
      }

      case 'teleport': {
        const r1 = new THREE.Mesh(
          new THREE.TorusGeometry(1.1, 0.08, 10, 32),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.78 })
        );
        r1.position.y = 1.1;
        const r2 = new THREE.Mesh(
          new THREE.RingGeometry(0.2, 2.2, 32),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.58, side: THREE.DoubleSide })
        );
        r2.rotation.x = -Math.PI / 2;
        r2.position.y = 0.08;
        group.add(r1, r2);
        update = (elapsed, t) => {
          r1.scale.setScalar(1 + t * 2.0);
          r1.rotation.y = elapsed * 5.5;
          r2.scale.setScalar(1 + t * 2.4);
          (r1.material as THREE.MeshBasicMaterial).opacity = 0.78 * (1 - t);
          (r2.material as THREE.MeshBasicMaterial).opacity = 0.58 * (1 - t);
        };
        break;
      }

      case 'lightning': {
        const count = power.count || 2;
        const bolts: THREE.Mesh[] = [];
        for (let b = 0; b < count; b++) {
          const ox = b === 0 ? 0 : (Math.random() - 0.5) * 6;
          const oz = b === 0 ? 0 : (Math.random() - 0.5) * 6;
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 8; i++) {
            pts.push(new THREE.Vector3(ox + (i === 0 ? 0 : (Math.random() - 0.5) * 2.2), i * 5.2, oz + (i === 0 ? 0 : (Math.random() - 0.5) * 2.2)));
          }
          const bolt = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.16, 6, false),
            new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.9 })
          );
          group.add(bolt);
          bolts.push(bolt);
        }
        const shock = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 1.2, 32),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.68, side: THREE.DoubleSide })
        );
        shock.rotation.x = -Math.PI / 2;
        shock.position.y = 0.08;
        group.add(shock);
        update = (_elapsed, t) => {
          const f = Math.max(0, 1 - t * 2.0);
          bolts.forEach((b) => { (b.material as THREE.MeshBasicMaterial).opacity = f * (0.7 + 0.3 * Math.random()); });
          shock.scale.setScalar(1 + t * 8.0);
          (shock.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.68 * (1 - t));
        };
        break;
      }

      case 'beam': {
        group.rotation.y = yaw;
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.48, 16, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.68, side: THREE.DoubleSide })
        );
        beam.rotation.x = Math.PI / 2;
        beam.position.set(0, 1.25, 8.5);
        const cachedCore = power.id === 'gojo_purple' ? modelCache.get('infinity_core') : null;
        const orb: THREE.Object3D = cachedCore
          ? cachedCore.clone(true)
          : new THREE.Mesh(
              new THREE.SphereGeometry(0.68, 18, 16),
              new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.85 })
            );
        orb.position.set(0, 1.25, 1.4);
        group.add(beam, orb);
        update = (elapsed, t) => {
          const pulse = Math.sin(t * Math.PI);
          beam.scale.set(0.6 + pulse * 0.7, 1, 0.6 + pulse * 0.7);
          orb.position.z = 1.4 + t * 14;
          orb.rotation.y = elapsed * 5.0;
          orb.scale.setScalar(0.8 + t * 1.15);
          (beam.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.72 * (1 - t));
          if ((orb as THREE.Mesh).material && !(orb as THREE.Mesh).userData?.sharedGLB) {
            ((orb as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - t));
          }
        };
        break;
      }

      case 'spires': {
        const count = power.count || 8;
        const useModel = power.id === 'elsa_letitgo' ? 'ice_spire' : 'dark_thorn';
        const cached = modelCache.get(useModel);
        const spires: THREE.Object3D[] = [];
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const r = 4.6 + (i % 2) * 2.0;
          const s: THREE.Object3D = cached
            ? cached.clone(true)
            : new THREE.Mesh(
                new THREE.ConeGeometry(0.55, 4.2, 5),
                new THREE.MeshStandardMaterial({ color: primary, emissive: secondary, emissiveIntensity: 0.25 })
              );
          s.position.set(Math.cos(a) * r, -4.5, Math.sin(a) * r);
          s.rotation.y = a;
          s.scale.setScalar(0.9 + (i % 3) * 0.22);
          group.add(s);
          spires.push(s);
        }
        update = (elapsed, t) => {
          const rise = Math.min(1, elapsed * 2.5);
          const sink = t > 0.82 ? (t - 0.82) / 0.18 : 0;
          spires.forEach((s) => { s.position.y = -4.5 + rise * 4.5 - sink * 4.8; });
        };
        break;
      }

      case 'slash': {
        group.rotation.y = yaw;
        const count = power.count || 5;
        const arcs: THREE.Mesh[] = [];
        for (let i = 0; i < count; i++) {
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(2.6 + i * 0.55, 0.06, 6, 28, Math.PI * 0.9),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? primary : secondary, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
          );
          arc.position.y = 1.2 + (i - 2) * 0.35;
          arc.rotation.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2.0);
          group.add(arc);
          arcs.push(arc);
        }
        update = (_elapsed, t) => {
          arcs.forEach((a, idx) => {
            a.scale.setScalar(0.5 + t * 2.0);
            a.rotation.z += (idx % 2 === 0 ? 1 : -1) * 0.12;
            (a.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - t * 1.15));
          });
        };
        break;
      }

      case 'fire_pillar': {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(2.0, 3.0, 10, 18, 1, true),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
        );
        col.position.y = 5;
        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(0.9, 1.8, 11, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
        );
        core.position.y = 5.5;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.2, 4.4, 32),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        group.add(col, core, ring);
        update = (elapsed, t) => {
          const fade = t > 0.72 ? (1 - t) / 0.28 : 1;
          col.rotation.y = elapsed * 4.5;
          core.rotation.y = -elapsed * 6.5;
          const pulse = 1 + Math.sin(elapsed * 12) * 0.06;
          col.scale.set(pulse, fade, pulse);
          core.scale.set(pulse, fade, pulse);
          ring.scale.setScalar(1 + t * 1.6);
          (col.material as THREE.MeshBasicMaterial).opacity = 0.38 * fade;
          (core.material as THREE.MeshBasicMaterial).opacity = 0.45 * fade;
          (ring.material as THREE.MeshBasicMaterial).opacity = 0.52 * fade;
        };
        break;
      }

      case 'orbit': {
        // Real Blender 5.3 sculpted centerpiece GLBs for Messi (World Cup Trophy) & Mikey/Draken (Golden Toman Crest)!
        const specialGLB =
          power.id === 'messi_cup' || power.id === 'messi_goal'
            ? 'world_cup_trophy'
            : power.id === 'mikey_toman' || power.id === 'draken_dragon'
            ? 'toman_crest'
            : null;
        const cachedSpecial = specialGLB ? modelCache.get(specialGLB) : null;
        let heroMesh: THREE.Object3D | null = null;
        if (cachedSpecial) {
          heroMesh = cachedSpecial.clone(true);
          heroMesh.scale.setScalar(specialGLB === 'world_cup_trophy' ? 1.15 : 1.05);
          heroMesh.position.set(0, specialGLB === 'world_cup_trophy' ? 2.15 : 0.25, 0);
          group.add(heroMesh);
        }
        const orbs: THREE.Mesh[] = [];
        const orbCount = cachedSpecial ? 4 : 6;
        for (let i = 0; i < orbCount; i++) {
          const m = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.22, 0),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? primary : secondary, transparent: true, opacity: 0.85 })
          );
          group.add(m);
          orbs.push(m);
        }
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.8, 2.15, 36),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        group.add(ring);
        update = (elapsed, t, dt, ownerPos) => {
          if (ownerPos) {
            group.position.x = THREE.MathUtils.lerp(group.position.x, ownerPos.x, Math.min(1, dt * 8));
            group.position.z = THREE.MathUtils.lerp(group.position.z, ownerPos.z, Math.min(1, dt * 8));
          }
          const fade = t > 0.8 ? (1 - t) / 0.2 : 1;
          if (heroMesh) {
            heroMesh.rotation.y = elapsed * (specialGLB === 'world_cup_trophy' ? 1.4 : 0.85);
            heroMesh.scale.setScalar((specialGLB === 'world_cup_trophy' ? 1.15 : 1.05) * fade);
          }
          orbs.forEach((o, i) => {
            const a = elapsed * 2.6 + (i / orbs.length) * Math.PI * 2;
            o.position.set(Math.cos(a) * 2.1, 1.4 + Math.sin(elapsed * 3.5 + i) * 0.45, Math.sin(a) * 2.1);
            o.rotation.y = elapsed * 4;
            (o.material as THREE.MeshBasicMaterial).opacity = 0.85 * fade;
          });
          ring.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.12);
          (ring.material as THREE.MeshBasicMaterial).opacity = 0.52 * fade;
        };
        break;
      }

      case 'rain': {
        const kind = power.rainKind || 'star';
        const aura = new THREE.Mesh(
          new THREE.RingGeometry(0.6, 5.2, 36),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
        );
        aura.rotation.x = -Math.PI / 2;
        aura.position.y = 0.06;
        group.add(aura);

        if (kind === 'cash' || kind === 'petal' || kind === 'feather' || kind === 'confetti') {
          const count = 56;
          const pieces: Array<{ mesh: THREE.Mesh; speed: number; spinX: number; spinY: number; phase: number }> = [];
          const pGeo =
            kind === 'cash'
              ? new THREE.BoxGeometry(0.46, 0.015, 0.22)
              : kind === 'feather'
              ? new THREE.BoxGeometry(0.14, 0.015, 0.46)
              : new THREE.BoxGeometry(0.24, 0.018, 0.18);
          const palette =
            kind === 'cash'
              ? [0x22c55e, 0x16a34a, 0x4ade80]
              : kind === 'petal'
              ? [0xf97316, 0xfacc15, 0xfb923c]
              : kind === 'feather'
              ? [0x18181b, 0x27272a, 0x581c87]
              : [primary.getHex(), secondary.getHex(), 0xfacc15, 0xf472b6, 0x38bdf8];
          const mats = palette.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
          for (let i = 0; i < count; i++) {
            const m = new THREE.Mesh(pGeo, mats[i % mats.length]);
            m.position.set((Math.random() - 0.5) * 10, 2 + Math.random() * 9.5, (Math.random() - 0.5) * 10);
            group.add(m);
            pieces.push({ mesh: m, speed: 1.5 + Math.random() * 1.9, spinX: (Math.random() - 0.5) * 5.0, spinY: (Math.random() - 0.5) * 5.0, phase: Math.random() * Math.PI * 2 });
          }
          update = (elapsed, t, dt, ownerPos) => {
            if (ownerPos) {
              group.position.x = THREE.MathUtils.lerp(group.position.x, ownerPos.x, Math.min(1, dt * 6));
              group.position.z = THREE.MathUtils.lerp(group.position.z, ownerPos.z, Math.min(1, dt * 6));
            }
            const fade = t > 0.8 ? (1 - t) / 0.2 : 1;
            mats.forEach((mt) => { mt.opacity = 0.92 * fade; });
            pieces.forEach((p) => {
              p.mesh.position.y -= p.speed * dt;
              p.mesh.position.x += Math.sin(elapsed * 2.2 + p.phase) * dt * 0.75;
              p.mesh.rotation.x += p.spinX * dt;
              p.mesh.rotation.y += p.spinY * dt;
              if (p.mesh.position.y < 0.12) p.mesh.position.y = 9.8 + Math.random() * 2;
            });
            (aura.material as THREE.MeshBasicMaterial).opacity = 0.28 * fade;
          };
          break;
        }

        const count = 95;
        const pGeo = new THREE.BufferGeometry();
        const posArr = new Float32Array(count * 3);
        const velArr = new Float32Array(count);
        for (let i = 0; i < count; i++) {
          posArr[i * 3] = (Math.random() - 0.5) * 11;
          posArr[i * 3 + 1] = 2 + Math.random() * 10;
          posArr[i * 3 + 2] = (Math.random() - 0.5) * 11;
          velArr[i] = 1.6 + Math.random() * 2.2;
        }
        pGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        const pMat = new THREE.PointsMaterial({
          color: kind === 'drop' ? 0x2dd4bf : kind === 'heart' ? 0xfb7185 : kind === 'snow' ? 0xe0f2fe : primary,
          size: kind === 'snow' ? 0.45 : 0.52,
          map: getSoftDotTexture(),
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        group.add(new THREE.Points(pGeo, pMat));
        update = (elapsed, t, dt, ownerPos) => {
          if (ownerPos) {
            group.position.x = THREE.MathUtils.lerp(group.position.x, ownerPos.x, Math.min(1, dt * 6));
            group.position.z = THREE.MathUtils.lerp(group.position.z, ownerPos.z, Math.min(1, dt * 6));
          }
          const attr = pGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < count; i++) {
            let py = attr.getY(i) - velArr[i] * dt;
            const px = attr.getX(i) + Math.sin(elapsed * 2.2 + i) * dt * 0.6;
            if (py < 0.1) py = 9.5 + Math.random() * 2;
            attr.setXYZ(i, px, py, attr.getZ(i));
          }
          attr.needsUpdate = true;
          const fade = t > 0.8 ? (1 - t) / 0.2 : 1;
          pMat.opacity = 0.85 * fade;
          (aura.material as THREE.MeshBasicMaterial).opacity = 0.28 * fade;
        };
        break;
      }

      case 'shockwave':
      default: {
        // Anime-verified Mikey Nuclear Kick adds a crisp white crescent wind-slash arc & temple flash burst!
        if (power.id === 'mikey_kick') {
          group.rotation.y = yaw;
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(1.75, 0.14, 8, 32, Math.PI * 0.95),
            new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
          );
          arc.position.set(0.2, 1.35, 0.65);
          arc.rotation.set(0.25, 0.4, -0.8);
          const flash = new THREE.Mesh(
            new THREE.RingGeometry(0.1, 0.95, 24),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
          );
          flash.position.set(0.55, 1.75, 0.95);
          const ringG = new THREE.Mesh(
            new THREE.RingGeometry(0.5, 1.15, 40),
            new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
          );
          ringG.rotation.x = -Math.PI / 2;
          ringG.position.y = 0.08;
          group.add(arc, flash, ringG);
          update = (_elapsed, t) => {
            arc.scale.setScalar(0.85 + t * 0.85);
            (arc.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.92 * (1 - t));
            flash.scale.setScalar(0.4 + Math.min(1, t * 4) * 2.1);
            (flash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t * 2.6);
            ringG.scale.setScalar(1 + t * 7.0);
            (ringG.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.65 * (1 - t));
          };
          break;
        }
        const ring1 = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 0.95, 40),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
        );
        ring1.rotation.x = -Math.PI / 2;
        ring1.position.y = 0.12;
        const ring2 = new THREE.Mesh(
          new THREE.TorusGeometry(1.1, 0.08, 8, 36),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.62 })
        );
        ring2.rotation.x = Math.PI / 2;
        ring2.position.y = 0.9;
        group.add(ring1, ring2);
        update = (_elapsed, t) => {
          ring1.scale.setScalar(1 + t * 9.0);
          ring2.scale.setScalar(1 + t * 6.0);
          ring2.position.y = 0.9 + t * 1.4;
          (ring1.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.72 * (1 - t));
          (ring2.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.62 * (1 - t));
        };
        break;
      }
    }

    this.scene.add(group);
    this.active.push({ group, startedAt, durationMs: power.durationMs, ownerSocketId, update });
  }

  update(dt: number, getOwnerPos: (socketId?: string) => THREE.Vector3 | null) {
    const now = performance.now();
    this.domains.forEach((dom) => {
      dom.update((now - dom.startedAt) / 1000);
    });
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i];
      const elapsed = (now - fx.startedAt) / 1000;
      const t = Math.min(1, (now - fx.startedAt) / fx.durationMs);
      if (t >= 1) {
        this.scene.remove(fx.group);
        disposeTemp(fx.group);
        this.active.splice(i, 1);
        continue;
      }
      fx.update(elapsed, t, dt, getOwnerPos(fx.ownerSocketId));
    }
  }

  dispose() {
    this.active.forEach((fx) => {
      this.scene.remove(fx.group);
      disposeTemp(fx.group);
    });
    this.active = [];
    this.domains.forEach((dom) => {
      this.scene.remove(dom.group);
      disposeTemp(dom.group);
    });
    this.domains.clear();
  }
}
