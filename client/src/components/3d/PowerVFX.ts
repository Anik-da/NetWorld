import * as THREE from 'three';
import type { CharacterPower } from '@/lib/characterPowers';

interface ActiveVFX {
  group: THREE.Group;
  startedAt: number;
  durationMs: number;
  ownerSocketId?: string;
  update: (elapsed: number, t: number, dt: number, ownerPos: THREE.Vector3 | null) => void;
}

function disposeTemp(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else if (mat) mat.dispose();
  });
}

function makeShadowSoldier(primaryHex: string, eyeHex: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x090814,
    emissive: new THREE.Color(primaryHex),
    emissiveIntensity: 0.35,
    roughness: 0.55,
    transparent: true,
    opacity: 0.90,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(eyeHex) });
  // Legs / cloak base
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.35, 8), bodyMat);
  cloak.position.y = 0.68;
  g.add(cloak);
  // Armored torso + pauldrons
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.30), bodyMat);
  torso.position.y = 1.15;
  g.add(torso);
  [-0.32, 0.32].forEach((sx) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), bodyMat);
    p.position.set(sx, 1.38, 0);
    g.add(p);
  });
  // Hooded knight helm + glowing eyes!
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 10), bodyMat);
  helm.position.y = 1.66;
  g.add(helm);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), eyeMat);
  crest.position.set(0, 1.88, -0.02);
  g.add(crest);
  [-0.075, 0.075].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
    eye.position.set(ex, 1.68, 0.19);
    g.add(eye);
  });
  // Shadow blade
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.08, 0.09), eyeMat);
  blade.position.set(0.36, 1.15, 0.26);
  blade.rotation.x = 0.35;
  g.add(blade);
  // Rising dark portal ring at feet
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.56, 20),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(eyeHex), transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);
  return g;
}

export class PowerVFXManager {
  private scene: THREE.Scene;
  private active: ActiveVFX[] = [];
  private readonly maxConcurrent = 10;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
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
          new THREE.RingGeometry(1.2, 5.2, 40),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
        );
        portalRing.rotation.x = -Math.PI / 2;
        portalRing.position.y = 0.05;
        group.add(portalRing);

        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          const radius = 2.6 + (i % 2) * 1.1;
          const s = makeShadowSoldier(power.color, power.secondaryColor || '#38bdf8');
          s.position.set(Math.cos(angle) * radius, -1.6, Math.sin(angle) * radius);
          s.rotation.y = yaw;
          group.add(s);
          soldiers.push({ mesh: s, angle, radius });
        }

        update = (elapsed, t, dt, ownerPos) => {
          if (ownerPos) {
            group.position.x = THREE.MathUtils.lerp(group.position.x, ownerPos.x, Math.min(1, dt * 4.5));
            group.position.z = THREE.MathUtils.lerp(group.position.z, ownerPos.z, Math.min(1, dt * 4.5));
          }
          portalRing.rotation.z = elapsed * 0.8;
          (portalRing.material as THREE.MeshBasicMaterial).opacity = t > 0.82 ? (1 - t) * 3.6 : 0.62;
          soldiers.forEach((s, idx) => {
            const rise = Math.min(1, elapsed / 1.2);
            const sink = t > 0.85 ? (t - 0.85) / 0.15 : 0;
            const orbit = s.angle + elapsed * 0.25;
            s.mesh.position.x = Math.cos(orbit) * s.radius;
            s.mesh.position.z = Math.sin(orbit) * s.radius;
            s.mesh.position.y = -1.6 * (1 - rise) - 1.8 * sink + Math.sin(elapsed * 2.5 + idx) * 0.10;
            s.mesh.rotation.y = orbit + Math.PI / 2;
          });
        };
        break;
      }

      case 'domain': {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(12.5, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.6),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.24, side: THREE.BackSide, depthWrite: false })
        );
        const wire = new THREE.Mesh(
          new THREE.SphereGeometry(12.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
          new THREE.MeshBasicMaterial({ color: secondary, wireframe: true, transparent: true, opacity: 0.28 })
        );
        const floor = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 12.2, 48),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = 0.06;
        group.add(dome, wire, floor);
        update = (elapsed, t) => {
          const grow = Math.min(1, elapsed * 2.4);
          const fade = t > 0.82 ? (1 - t) / 0.18 : 1;
          dome.scale.setScalar(0.15 + grow * 0.85);
          wire.scale.setScalar(0.15 + grow * 0.85);
          wire.rotation.y = elapsed * 0.25;
          (dome.material as THREE.MeshBasicMaterial).opacity = 0.26 * fade;
          (wire.material as THREE.MeshBasicMaterial).opacity = 0.30 * fade;
          (floor.material as THREE.MeshBasicMaterial).opacity = 0.44 * fade;
        };
        break;
      }

      case 'shrine': {
        const floor = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 11.5, 48),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = 0.06;
        group.add(floor);
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: primary, emissiveIntensity: 0.55, roughness: 0.5 });
        const pillars: THREE.Mesh[] = [];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.5, 0.85), pillarMat);
          p.position.set(Math.cos(a) * 6.5, -3.5, Math.sin(a) * 6.5);
          group.add(p);
          pillars.push(p);
        }
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 6.6, 1.4, 6), pillarMat);
        roof.position.y = 8.4;
        group.add(roof);
        update = (elapsed, t) => {
          const rise = Math.min(1, elapsed * 1.8);
          const fade = t > 0.84 ? (1 - t) / 0.16 : 1;
          pillars.forEach((p) => { p.position.y = -3.5 + rise * 7.2; });
          roof.position.y = 2.0 + rise * 6.4;
          group.scale.y = fade;
          (floor.material as THREE.MeshBasicMaterial).opacity = 0.55 * fade;
        };
        break;
      }

      case 'teleport': {
        const r1 = new THREE.Mesh(
          new THREE.TorusGeometry(1.1, 0.12, 10, 28),
          new THREE.MeshBasicMaterial({ color: primary, transparent: true, opacity: 0.9 })
        );
        r1.position.y = 1.1;
        const r2 = new THREE.Mesh(
          new THREE.RingGeometry(0.2, 2.2, 28),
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
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.85, 18, 16),
          new THREE.MeshBasicMaterial({ color: secondary, transparent: true, opacity: 0.92 })
        );
        orb.position.set(0, 1.25, 1.2);
        group.add(beam, orb);
        update = (_elapsed, t) => {
          const pulse = Math.sin(t * Math.PI);
          beam.scale.set(0.6 + pulse * 0.9, 1, 0.6 + pulse * 0.9);
          orb.position.z = 1.2 + t * 14;
          orb.scale.setScalar(0.8 + t * 1.4);
          (beam.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.88 * (1 - t));
          (orb.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 * (1 - t));
        };
        break;
      }

      case 'spires': {
        const count = power.count || 8;
        const spires: THREE.Mesh[] = [];
        const mat = new THREE.MeshPhysicalMaterial({
          color: primary,
          emissive: secondary,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.88,
          roughness: 0.18,
        });
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const r = 3.2 + (i % 2) * 1.8;
          const h = 3.8 + (i % 3) * 1.6;
          const s = new THREE.Mesh(new THREE.ConeGeometry(0.55, h, 5), mat);
          s.position.set(Math.cos(a) * r, -h, Math.sin(a) * r);
          s.rotation.z = Math.cos(a) * -0.18;
          s.rotation.x = Math.sin(a) * 0.18;
          group.add(s);
          spires.push(s);
        }
        update = (elapsed, t) => {
          const rise = Math.min(1, elapsed * 2.5);
          const sink = t > 0.8 ? (t - 0.8) / 0.2 : 0;
          spires.forEach((s, idx) => {
            const h = 3.8 + (idx % 3) * 1.6;
            s.position.y = -h * 0.5 + rise * h * 0.92 - sink * h;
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
        update = (elapsed, t) => {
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
          // Real tumbling 3D flat bills / petals / feathers / confetti pieces!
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
            pieces.push({
              mesh: m,
              speed: 1.5 + Math.random() * 1.9,
              spinX: (Math.random() - 0.5) * 5.0,
              spinY: (Math.random() - 0.5) * 5.0,
              phase: Math.random() * Math.PI * 2,
            });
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
        const pts = new THREE.Points(pGeo, pMat);
        group.add(pts);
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
  }
}
