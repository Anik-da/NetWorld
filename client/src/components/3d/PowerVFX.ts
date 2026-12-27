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
      `/models/powers/${name}.glb`,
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
  ['malevolent_shrine', 'shadow_soldier', 'ice_spire', 'dark_thorn', 'infinity_core'].forEach((n) => {
    void loadPowerGLB(n);
  });
}

function getDomainTheme(powerId: string, colorHex: string): { skyHex: number; fogHex: number; fogDensity: number } {
  if (powerId === 'gojo_void') return { skyHex: 0x020617, fogHex: 0x081330, fogDensity: 0.016 };
  if (powerId === 'sukuna_shrine') return { skyHex: 0x240307, fogHex: 0x3b070e, fogDensity: 0.019 };
  if (powerId === 'jinwoo_domain') return { skyHex: 0x040314, fogHex: 0x0c0a28, fogDensity: 0.018 };
  if (powerId === 'elsa_aurora') return { skyHex: 0x041e32, fogHex: 0x0b3a54, fogDensity: 0.016 };
  if (powerId === 'mal_curse') return { skyHex: 0x0b0714, fogHex: 0x092418, fogDensity: 0.018 };
  if (powerId === 'beast_circle') return { skyHex: 0x09061a, fogHex: 0x160a2a, fogDensity: 0.012 };
  const c = new THREE.Color(colorHex);
  const dark = c.clone().multiplyScalar(0.14);
  return { skyHex: dark.getHex(), fogHex: dark.getHex(), fogDensity: 0.014 };
}

function makeStarfield(count: number, radius: number, colorHex: number, size = 0.32): THREE.Points {
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.52;
    const r = radius * (0.45 + Math.random() * 0.52);
    arr[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
    arr[i * 3 + 1] = Math.max(0.8, Math.cos(phi) * r);
    arr[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: colorHex, size, transparent: true, opacity: 0.92 })
  );
}

function makeFallbackSoldier(primaryHex: string, eyeHex: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x090814, emissive: new THREE.Color(primaryHex), emissiveIntensity: 0.38, roughness: 0.5 });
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
    const primary = new THREE.Color(info.color);
    const secondary = new THREE.Color(info.secondaryColor || info.color);
    const r = info.radius || 16;

    // Tall enclosing other-dimension sky hemisphere (dark cosmos / crimson storm / emerald forest / aurora!)
    const outerDome = new THREE.Mesh(
      new THREE.SphereGeometry(r, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshBasicMaterial({ color: theme.skyHex, transparent: true, opacity: 0.90, side: THREE.BackSide, depthWrite: false })
    );
    const barrierRing = new THREE.Mesh(
      new THREE.CylinderGeometry(r - 0.15, r - 0.15, 3.8, 48, 1, true),
      new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
    );
    barrierRing.position.y = 1.9;
    const wire = new THREE.Mesh(
      new THREE.SphereGeometry(r - 0.25, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshBasicMaterial({ color: secondary, wireframe: true, transparent: true, opacity: 0.24 })
    );
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(r, 48),
      new THREE.MeshBasicMaterial({ color: theme.fogHex, transparent: true, opacity: 0.62, side: THREE.DoubleSide })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.05;
    const floorEdge = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.45, r + 0.1, 48),
      new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
    );
    floorEdge.rotation.x = -Math.PI / 2;
    floorEdge.position.y = 0.08;
    const stars = makeStarfield(info.powerId === 'gojo_void' ? 950 : 420, r - 0.8, primary.getHex(), info.powerId === 'gojo_void' ? 0.36 : 0.28);
    group.add(outerDome, barrierRing, wire, floor, floorEdge, stars);

    // Dynamic ambient dramatic light inside the Domain!
    const dLight = new THREE.PointLight(primary.getHex(), 14, r * 2.2);
    dLight.position.set(0, 8, 0);
    group.add(dLight);

    // Real Blender 5.3 sculpted centerpiece inside each Domain Expansion!
    let centerpiece: THREE.Object3D | null = null;
    if (info.powerId === 'sukuna_shrine') {
      void loadPowerGLB('malevolent_shrine').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const shrine = src.clone(true);
        shrine.scale.setScalar(1.35);
        shrine.position.set(0, 0, -5.5);
        group.add(shrine);
        centerpiece = shrine;
      });
    } else if (info.powerId === 'gojo_void') {
      void loadPowerGLB('infinity_core').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const core = src.clone(true);
        core.scale.setScalar(2.4);
        core.position.set(0, 7.6, -2.5);
        group.add(core);
        centerpiece = core;
      });
      // Giant glowing cosmic infinity galaxy rings around the sky!
      const g1 = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.62, 0.22, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.78 })
      );
      g1.position.y = 7.2;
      g1.rotation.x = 1.15;
      group.add(g1);
    } else if (info.powerId === 'jinwoo_domain') {
      void loadPowerGLB('shadow_soldier').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const army = new THREE.Group();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const k = src.clone(true);
          k.scale.setScalar(1.25);
          k.position.set(Math.cos(a) * 6.8, 0, Math.sin(a) * 6.8);
          k.rotation.y = -a + Math.PI / 2;
          army.add(k);
        }
        group.add(army);
        centerpiece = army;
      });
    } else if (info.powerId === 'elsa_aurora') {
      void loadPowerGLB('ice_spire').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const ring = new THREE.Group();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const sp = src.clone(true);
          sp.scale.setScalar(1.25 + (i % 2) * 0.35);
          sp.position.set(Math.cos(a) * 9.5, 0, Math.sin(a) * 9.5);
          ring.add(sp);
        }
        group.add(ring);
        centerpiece = ring;
      });
    } else if (info.powerId === 'mal_curse') {
      void loadPowerGLB('dark_thorn').then((src) => {
        if (!src || !this.domains.has(info.casterId)) return;
        const ring = new THREE.Group();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const th = src.clone(true);
          th.scale.setScalar(1.3 + (i % 3) * 0.25);
          th.position.set(Math.cos(a) * 9.2, 0, Math.sin(a) * 9.2);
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
        const expand = Math.min(1, elapsed * 2.2);
        outerDome.scale.setScalar(0.15 + expand * 0.85);
        wire.scale.setScalar(0.15 + expand * 0.85);
        wire.rotation.y = elapsed * 0.16;
        stars.rotation.y = elapsed * 0.08;
        floorEdge.rotation.z = elapsed * 0.25;
        if (centerpiece && info.powerId === 'gojo_void') {
          centerpiece.rotation.y = elapsed * 0.7;
          centerpiece.rotation.x = Math.sin(elapsed * 0.9) * 0.2;
        } else if (centerpiece && info.powerId === 'jinwoo_domain') {
          centerpiece.rotation.y = elapsed * 0.14;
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
        const count = power.count || 7;
        const soldiers: Array<{ mesh: THREE.Group; angle: number; radius: number }> = [];
        const portalRing = new THREE.Mesh(
          new THREE.RingGeometry(1.2, 5.4, 40),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.70, side: THREE.DoubleSide })
        );
        portalRing.rotation.x = -Math.PI / 2;
        portalRing.position.y = 0.05;
        group.add(portalRing);

        const cached = modelCache.get('shadow_soldier');
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          const radius = 2.8 + (i % 2) * 1.25;
          const s = cached ? cached.clone(true) : makeFallbackSoldier(power.color, power.secondaryColor || '#38bdf8');
          s.scale.setScalar(cached ? 1.05 : 1.0);
          s.position.set(Math.cos(angle) * radius, -1.8, Math.sin(angle) * radius);
          s.rotation.y = yaw;
          group.add(s);
          soldiers.push({ mesh: s, angle, radius });
        }

        // If Blender GLB finishes loading right after spawn, seamlessly upgrade any fallback soldier!
        if (!cached) {
          void loadPowerGLB('shadow_soldier').then((src) => {
            if (!src) return;
            soldiers.forEach((slot) => {
              const pos = slot.mesh.position.clone();
              group.remove(slot.mesh);
              disposeTemp(slot.mesh);
              const upgraded = src.clone(true);
              upgraded.scale.setScalar(1.05);
              upgraded.position.copy(pos);
              group.add(upgraded);
              slot.mesh = upgraded;
            });
          });
        }

        update = (elapsed, t, dt, ownerPos) => {
          if (ownerPos) {
            group.position.x = THREE.MathUtils.lerp(group.position.x, ownerPos.x, Math.min(1, dt * 4.5));
            group.position.z = THREE.MathUtils.lerp(group.position.z, ownerPos.z, Math.min(1, dt * 4.5));
          }
          portalRing.rotation.z = elapsed * 0.85;
          (portalRing.material as THREE.MeshBasicMaterial).opacity = t > 0.84 ? (1 - t) * 4.0 : 0.68;
          soldiers.forEach((s, idx) => {
            const rise = Math.min(1, elapsed / 1.1);
            const sink = t > 0.86 ? (t - 0.86) / 0.14 : 0;
            const orbit = s.angle + elapsed * 0.25;
            s.mesh.position.x = Math.cos(orbit) * s.radius;
            s.mesh.position.z = Math.sin(orbit) * s.radius;
            s.mesh.position.y = -1.8 * (1 - rise) - 2.0 * sink + Math.sin(elapsed * 2.5 + idx) * 0.08;
            s.mesh.rotation.y = orbit + Math.PI / 2;
          });
        };
        break;
      }

      case 'shrine': {
        // Real Blender 5.3 Malevolent Shrine summon burst (persistent shrine lives inside Domain!)
        const floor = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 11.5, 48),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.62, side: THREE.DoubleSide })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = 0.06;
        group.add(floor);
        update = (_elapsed, t) => {
          const fade = t > 0.72 ? (1 - t) / 0.28 : 1;
          (floor.material as THREE.MeshBasicMaterial).opacity = 0.62 * fade;
        };
        break;
      }

      case 'domain': {
        // Opening shockwave ring only — persistent dimension sky/containment runs via syncDomains!
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.5, 2.2, 48),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.12;
        group.add(ring);
        update = (_elapsed, t) => {
          ring.scale.setScalar(1 + t * 9.5);
          (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
        };
        break;
      }

      case 'teleport': {
        const r1 = new THREE.Mesh(
          new THREE.TorusGeometry(1.1, 0.12, 10, 28),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.92 })
        );
        r1.position.y = 1.1;
        const r2 = new THREE.Mesh(
          new THREE.RingGeometry(0.2, 2.4, 28),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        r2.rotation.x = -Math.PI / 2;
        r2.position.y = 0.08;
        group.add(r1, r2);
        update = (elapsed, t) => {
          r1.scale.setScalar(1 + t * 2.2);
          r1.rotation.y = elapsed * 6;
          r2.scale.setScalar(1 + t * 2.6);
          (r1.material as THREE.MeshBasicMaterial).opacity = 1 - t;
          (r2.material as THREE.MeshBasicMaterial).opacity = 1 - t;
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
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.22, 6, false),
            new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.95 })
          );
          group.add(bolt);
          bolts.push(bolt);
        }
        const shock = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 1.4, 32),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
        );
        shock.rotation.x = -Math.PI / 2;
        shock.position.y = 0.08;
        group.add(shock);
        const flash = new THREE.PointLight(primary.getHex(), 18, 36);
        flash.position.y = 4;
        group.add(flash);
        update = (_elapsed, t) => {
          const f = Math.max(0, 1 - t * 2.2);
          bolts.forEach((b) => { (b.material as THREE.MeshBasicMaterial).opacity = f * (0.7 + 0.3 * Math.random()); });
          shock.scale.setScalar(1 + t * 8.5);
          (shock.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
          flash.intensity = 18 * f;
        };
        break;
      }

      case 'beam': {
        group.rotation.y = yaw;
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.65, 18, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
        );
        beam.rotation.x = Math.PI / 2;
        beam.position.set(0, 1.25, 9.2);
        const cachedCore = power.id === 'gojo_purple' ? modelCache.get('infinity_core') : null;
        const orb: THREE.Object3D = cachedCore
          ? cachedCore.clone(true)
          : new THREE.Mesh(
              new THREE.SphereGeometry(0.85, 18, 16),
              new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.92 })
            );
        orb.position.set(0, 1.25, 1.2);
        group.add(beam, orb);
        update = (elapsed, t) => {
          const pulse = Math.sin(t * Math.PI);
          beam.scale.set(0.6 + pulse * 0.9, 1, 0.6 + pulse * 0.9);
          orb.position.z = 1.2 + t * 14;
          orb.rotation.y = elapsed * 5.0;
          orb.scale.setScalar(0.8 + t * 1.35);
          (beam.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.88 * (1 - t));
          if ((orb as THREE.Mesh).material && !(orb as THREE.Mesh).userData?.sharedGLB) {
            ((orb as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 * (1 - t));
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
          const r = 3.2 + (i % 2) * 1.9;
          const s: THREE.Object3D = cached
            ? cached.clone(true)
            : new THREE.Mesh(
                new THREE.ConeGeometry(0.55, 4.2, 5),
                new THREE.MeshStandardMaterial({ color: primary, emissive: secondary, emissiveIntensity: 0.35 })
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
          spires.forEach((s) => {
            s.position.y = -4.5 + rise * 4.5 - sink * 4.8;
          });
        };
        break;
      }

      case 'slash': {
        group.rotation.y = yaw;
        const count = power.count || 5;
        const arcs: THREE.Mesh[] = [];
        for (let i = 0; i < count; i++) {
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(2.6 + i * 0.55, 0.08, 6, 28, Math.PI * 0.9),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? primary : secondary, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
          );
          arc.position.y = 1.2 + (i - 2) * 0.35;
          arc.rotation.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2.0);
          group.add(arc);
          arcs.push(arc);
        }
        update = (_elapsed, t) => {
          arcs.forEach((a, idx) => {
            a.scale.setScalar(0.5 + t * 2.2);
            a.rotation.z += (idx % 2 === 0 ? 1 : -1) * 0.12;
            (a.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t * 1.15);
          });
        };
        break;
      }

      case 'fire_pillar': {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(2.4, 3.6, 12, 18, 1, true),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
        );
        col.position.y = 6;
        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 2.2, 14, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        core.position.y = 7;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.2, 5.2, 32),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        group.add(col, core, ring);
        update = (elapsed, t) => {
          const fade = t > 0.72 ? (1 - t) / 0.28 : 1;
          col.rotation.y = elapsed * 4.5;
          core.rotation.y = -elapsed * 6.5;
          const pulse = 1 + Math.sin(elapsed * 14) * 0.08;
          col.scale.set(pulse, fade, pulse);
          core.scale.set(pulse, fade, pulse);
          ring.scale.setScalar(1 + t * 1.8);
          (col.material as THREE.MeshBasicMaterial).opacity = 0.62 * fade;
          (core.material as THREE.MeshBasicMaterial).opacity = 0.78 * fade;
          (ring.material as THREE.MeshBasicMaterial).opacity = 0.75 * fade;
        };
        break;
      }

      case 'orbit': {
        const orbs: THREE.Mesh[] = [];
        for (let i = 0; i < 6; i++) {
          const m = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.28, 0),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? primary : secondary, transparent: true, opacity: 0.9 })
          );
          group.add(m);
          orbs.push(m);
        }
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.8, 2.25, 36),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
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
          orbs.forEach((o, i) => {
            const a = elapsed * 2.6 + (i / orbs.length) * Math.PI * 2;
            o.position.set(Math.cos(a) * 2.1, 1.4 + Math.sin(elapsed * 3.5 + i) * 0.45, Math.sin(a) * 2.1);
            o.rotation.y = elapsed * 4;
            (o.material as THREE.MeshBasicMaterial).opacity = 0.92 * fade;
          });
          ring.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.14);
          (ring.material as THREE.MeshBasicMaterial).opacity = 0.65 * fade;
        };
        break;
      }

      case 'rain': {
        const kind = power.rainKind || 'star';
        const aura = new THREE.Mesh(
          new THREE.RingGeometry(0.6, 5.2, 36),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.4, side: THREE.DoubleSide })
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
          const mats = palette.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.94, side: THREE.DoubleSide }));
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
            mats.forEach((mt) => { mt.opacity = 0.94 * fade; });
            pieces.forEach((p) => {
              p.mesh.position.y -= p.speed * dt;
              p.mesh.position.x += Math.sin(elapsed * 2.2 + p.phase) * dt * 0.75;
              p.mesh.rotation.x += p.spinX * dt;
              p.mesh.rotation.y += p.spinY * dt;
              if (p.mesh.position.y < 0.12) p.mesh.position.y = 9.8 + Math.random() * 2;
            });
            (aura.material as THREE.MeshBasicMaterial).opacity = 0.38 * fade;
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
          size: kind === 'snow' ? 0.38 : 0.42,
          transparent: true,
          opacity: 0.92,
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
          pMat.opacity = 0.92 * fade;
          (aura.material as THREE.MeshBasicMaterial).opacity = 0.38 * fade;
        };
        break;
      }

      case 'shockwave':
      default: {
        const ring1 = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 1.0, 40),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
        );
        ring1.rotation.x = -Math.PI / 2;
        ring1.position.y = 0.12;
        const ring2 = new THREE.Mesh(
          new THREE.TorusGeometry(1.1, 0.12, 8, 36),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.82 })
        );
        ring2.rotation.x = Math.PI / 2;
        ring2.position.y = 0.9;
        group.add(ring1, ring2);
        update = (_elapsed, t) => {
          ring1.scale.setScalar(1 + t * 9.5);
          ring2.scale.setScalar(1 + t * 6.5);
          ring2.position.y = 0.9 + t * 1.4;
          (ring1.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
          (ring2.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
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
