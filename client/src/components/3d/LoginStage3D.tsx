import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createAvatar, updateAvatar } from './Avatar';

const CAST = [
  { id: 'architect', name: 'The Architect', x: -2.05, z: 0.35, rot: 0.32, defaultAnim: 'wave' },
  { id: 'astronaut', name: 'The Cosmonaut', x: 0, z: -0.25, rot: 0.0, defaultAnim: 'dance' },
  { id: 'developer', name: 'The Developer', x: 2.05, z: 0.35, rot: -0.32, defaultAnim: 'cheer' },
];

const ACTIONS = [
  { id: 'party', label: '🎉 Party' },
  { id: 'wave', label: '👋 Wave' },
  { id: 'dance', label: '💃 Dance' },
  { id: 'cheer', label: '🙌 Cheer' },
  { id: 'spin', label: '🌀 Spin' },
  { id: 'clap', label: '👏 Clap' },
];

/**
 * Live interactive 3D Brick-Minifigure Welcome Stage for the Login & Register screens!
 * Features our real glossy ABS characters dancing, waving, cheering & spinning on a
 * sunlit glowing turntable with floating brick particles and smooth mouse parallax.
 */
export default function LoginStage3D() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [activeAction, setActiveAction] = useState<string>('party');
  const actionRef = useRef('party');

  useEffect(() => {
    actionRef.current = activeAction;
  }, [activeAction]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 2.35, 7.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    // Rich cinematic studio lighting
    scene.add(new THREE.HemisphereLight(0xaad5ff, 0x3b2f4a, 0.9));
    const key = new THREE.DirectionalLight(0xffe4b8, 2.0);
    key.position.set(-4, 7, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x48d9b8, 1.4);
    rim.position.set(5, 3, -5);
    scene.add(rim);
    const fill = new THREE.PointLight(0xd4a373, 1.8, 16);
    fill.position.set(0, 2.8, 4.2);
    scene.add(fill);

    // Glowing architectural turntable plinth with brick-stud rim
    const stageGroup = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(3.45, 3.75, 0.34, 48),
      new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.35, metalness: 0.55 })
    );
    base.position.y = -0.17;
    stageGroup.add(base);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.44, 0.045, 16, 64),
      new THREE.MeshBasicMaterial({ color: 0xe6be82 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.01;
    stageGroup.add(glowRing);

    const outerGlow = new THREE.Mesh(
      new THREE.TorusGeometry(3.95, 0.03, 16, 64),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.65 })
    );
    outerGlow.rotation.x = Math.PI / 2;
    outerGlow.position.y = -0.25;
    stageGroup.add(outerGlow);

    // Decorative giant glowing brick studs around platform perimeter
    const studGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 16);
    const studColors = [0xd4a373, 0x34d399, 0x60a5fa, 0xf472b6, 0xfbbf24];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sm = new THREE.Mesh(
        studGeo,
        new THREE.MeshStandardMaterial({
          color: studColors[i % studColors.length],
          roughness: 0.3,
          metalness: 0.2,
          emissive: studColors[i % studColors.length],
          emissiveIntensity: 0.25,
        })
      );
      sm.position.set(Math.cos(a) * 3.12, 0.05, Math.sin(a) * 3.12);
      stageGroup.add(sm);
    }

    // Floating colorful 3D mini-bricks orbiting happily in the background!
    const bricks: Array<{ mesh: THREE.Mesh; ang: number; rad: number; y: number; spd: number; spin: number }> = [];
    const brickGeo = new THREE.BoxGeometry(0.32, 0.20, 0.32);
    for (let i = 0; i < 18; i++) {
      const col = studColors[i % studColors.length];
      const bm = new THREE.Mesh(
        brickGeo,
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.32,
          roughness: 0.25,
          metalness: 0.15,
        })
      );
      const ang = (i / 18) * Math.PI * 2;
      const rad = 3.8 + (i % 4) * 0.65;
      const y = 0.6 + (i % 5) * 0.72;
      scene.add(bm);
      bricks.push({ mesh: bm, ang, rad, y, spd: 0.18 + (i % 3) * 0.08, spin: 0.9 + (i % 4) * 0.4 });
    }

    // Spawn the live animated trio of real glossy ABS Brick Minifigures!
    const actors = CAST.map((c) => {
      const av = createAvatar({
        socketId: `login-${c.id}`,
        userId: `login-${c.id}`,
        displayName: c.name,
        position: { x: c.x, y: 0, z: c.z },
        rotation: { x: 0, y: c.rot, z: 0 },
        animation: c.defaultAnim,
        colors: ['#d4a373', '#283645'],
        style: c.id,
      });
      av.position.set(c.x, 0, c.z);
      av.rotation.y = c.rot;
      stageGroup.add(av);
      return { av, def: c };
    });

    scene.add(stageGroup);

    let mx = 0;
    let my = 0;
    const onMove = (e: MouseEvent) => {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    const onResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('resize', onResize);

    let raf = 0;
    const t0 = performance.now();
    const animate = (now: number) => {
      const t = (now - t0) * 0.001;
      const mode = actionRef.current;

      // Gentle joyful turntable sway + mouse parallax
      stageGroup.rotation.y = Math.sin(t * 0.35) * 0.24 + mx * 0.18;
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, mx * 0.7, 0.06);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 2.25 - my * 0.35, 0.06);
      camera.lookAt(0, 1.05, 0);

      actors.forEach(({ av, def }, i) => {
        const anim = mode === 'party' ? def.defaultAnim : mode;
        const bounce = anim === 'dance' || anim === 'cheer' ? Math.abs(Math.sin(t * 4.5 + i)) * 0.05 : 0;
        updateAvatar(av, {
          position: { x: def.x, y: bounce, z: def.z },
          rotation: { x: 0, y: def.rot + Math.sin(t * 1.1 + i) * 0.12, z: 0 },
          animation: anim,
          style: def.id,
        });
      });

      bricks.forEach((b, i) => {
        const a = b.ang + t * b.spd;
        b.mesh.position.set(Math.cos(a) * b.rad, b.y + Math.sin(t * 1.6 + i) * 0.28, Math.sin(a) * b.rad * 0.75);
        b.mesh.rotation.x = t * b.spin;
        b.mesh.rotation.y = t * b.spin * 0.8;
      });

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="relative w-full h-full flex flex-col justify-between">
      <div ref={hostRef} className="w-full h-full min-h-[340px]" />
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-nowrap items-center justify-center gap-1 px-2 py-1.5 rounded-2xl border border-white/15 bg-slate-950/65 backdrop-blur-xl shadow-2xl">
        {ACTIONS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setActiveAction(a.id)}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-medium whitespace-nowrap transition ${
              activeAction === a.id
                ? 'bg-[#d4a373] text-slate-950 shadow'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
