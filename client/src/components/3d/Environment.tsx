import * as THREE from 'three';

export function createMaterial(color: number, opts: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number; transparent?: boolean; opacity?: number } = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.6,
    metalness: opts.metalness ?? 0.1,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

export function createGlass() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.1,
    transmission: 0.92,
    thickness: 0.5,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
}

export function groupBox(
  scene: THREE.Scene,
  { x = 0, y = 0, z = 0, w = 4, h = 4, d = 4, material, castShadow = true, receiveShadow = true }: {
    x?: number; y?: number; z?: number; w?: number; h?: number; d?: number;
    material?: THREE.Material; castShadow?: boolean; receiveShadow?: boolean;
  }
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  scene.add(mesh);
  return mesh;
}

export function groupCylinder(
  scene: THREE.Scene,
  { x = 0, y = 0, z = 0, rTop = 1, rBottom = 1, h = 4, material, castShadow = true }: {
    x?: number; y?: number; z?: number; rTop?: number; rBottom?: number; h?: number;
    material?: THREE.Material; castShadow?: boolean;
  }
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, 16), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  scene.add(mesh);
  return mesh;
}

const PLATE = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7, metalness: 0.2 });
const WALL = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.8, metalness: 0 });
const WALL_DARK = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.8, metalness: 0 });
const FLOOR_STONE = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9, metalness: 0.1 });
const GLASS = createGlass();
const ACCENT = new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.3, metalness: 0.6 });
const WOOD = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8, metalness: 0 });
const FABRIC = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 1, metalness: 0 });
const PLANT = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 1, metalness: 0 });

export function buildWorld(scene: THREE.Scene) {
  // ---- Ground / plaza base ----
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), FLOOR_STONE);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Ambient grid of subtle walkway lines
  const grid = new THREE.GridHelper(200, 40, 0x1f2937, 0x111827);
  grid.position.y = 0.01;
  scene.add(grid);

  // Lighting
  const ambient = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(50, 80, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.left = -100;
  sun.shadow.camera.right = 100;
  sun.shadow.camera.top = 100;
  sun.shadow.camera.bottom = -100;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x6366f1, 0.35);
  fill.position.set(-50, 40, -30);
  scene.add(fill);

  // ---- Welcome Plaza (center) ----
  const plazaR = 28;
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(plazaR, 64), new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85, metalness: 0.1 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.02;
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Welcome monument
  const mon = groupBox(scene, { x: 0, y: 6, z: 0, w: 3, h: 12, d: 3, material: WALL_DARK });
  const sign = groupBox(scene, { x: 0, y: 13, z: 1.6, w: 10, h: 2.5, d: 0.4, material: ACCENT });
  const text = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 0.2), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 }));
  text.position.set(0, 13, 1.81);
  scene.add(text);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2, 4, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.8 }));
  cap.position.set(0, 16, 0);
  cap.castShadow = true;
  scene.add(cap);

  // ---- Areas positioned around plaza ----
  const areas = [
    { name: 'Lounge', x: 42, z: 0, rot: 0, color: 0x0ea5e9 },
    { name: 'Conference', x: 0, z: -42, rot: 0, color: 0xa855f7 },
    { name: 'Hub', x: -42, z: 0, rot: 0, color: 0x10b981 },
    { name: 'Outdoor', x: 0, z: 42, rot: 0, color: 0x84cc16 },
  ];

  areas.forEach((a) => {
    const r = 22;
    const platform = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9, metalness: 0.1 }));
    platform.rotation.x = -Math.PI / 2;
    platform.position.set(a.x, 0.04, a.z);
    platform.receiveShadow = true;
    scene.add(platform);

    // connector path
    const path = new THREE.Mesh(new THREE.PlaneGeometry(2, Math.hypot(a.x, a.z)), new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.9 }));
    path.rotation.x = -Math.PI / 2;
    path.position.set(a.x / 2, 0.03, a.z / 2);
    path.lookAt(new THREE.Vector3(0, 0, 0));
    path.receiveShadow = true;
    scene.add(path);

    // area marker / signpost
    const post = groupBox(scene, { x: a.x, y: 5, z: a.z, w: 0.6, h: 10, d: 0.6, material: WALL_DARK });
    const board = groupBox(scene, { x: a.x, y: 11, z: a.z, w: 7, h: 2, d: 0.4, material: new THREE.MeshStandardMaterial({ color: a.color, emissive: a.color, emissiveIntensity: 1 }) });

    // label text (simple box proxy)
    const lbl = new THREE.Mesh(new THREE.BoxGeometry(4, 0.8, 0.2), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 }));
    lbl.position.set(a.x, 11, a.z + 0.21);
    scene.add(lbl);
  });

  // ---- Professional Networking Lounge (furniture) ----
  // tables + seating
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const tx = 42 + Math.cos(angle) * 14;
    const tz = Math.sin(angle) * 14;
    const table = groupBox(scene, { x: tx, y: 1.1, z: tz, w: 3, h: 0.5, d: 2, material: WOOD });
    for (let j = 0; j < 4; j++) {
      const a2 = angle + (j / 4) * Math.PI * 2;
      const chair = groupBox(scene, { x: tx + Math.cos(a2) * 1.7, y: 0.55, z: tz + Math.sin(a2) * 1.7, w: 0.8, h: 1.1, d: 0.8, material: FABRIC });
      chair.rotation.y = a2;
    }
  }

  // ---- Conference Center (stage + screen + seats) ----
  const cx = 0, cz = -42;
  const stage = groupBox(scene, { x: cx, y: 1.5, z: cz - 16, w: 34, h: 3, d: 14, material: WALL_DARK });
  const screen = groupBox(scene, { x: cx, y: 7, z: cz - 22, w: 24, h: 14, d: 0.6, material: GLASS });
  const screenFrame = groupBox(scene, { x: cx, y: 7, z: cz - 22.4, w: 25, h: 15, d: 0.4, material: WALL_DARK });
  const podium = groupBox(scene, { x: cx - 8, y: 1.5, z: cz - 16, w: 2, h: 1.2, d: 1.5, material: WOOD });
  // audience seats
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      const seat = groupBox(scene, { x: cx - 10 + c * 4, y: 0.25, z: cz - 8 + r * 2.5, w: 1.2, h: 0.9, d: 1.2, material: FABRIC });
    }
  }

  // ---- Innovation Hub (whiteboards + tables) ----
  const hx = -42, hz = 0;
  const wb = groupBox(scene, { x: hx - 22, y: 4, z: hz, w: 0.6, h: 8, d: 14, material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0 }) });
  const hubTable = groupBox(scene, { x: hx, y: 1.1, z: hz, w: 8, h: 0.6, d: 6, material: WOOD });

  // ---- Outdoor Social Environment (plants + benches) ----
  const ox = 0, oz = 42;
  for (let i = 0; i < 12; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 10 + Math.random() * 10;
    const px = ox + Math.cos(angle) * dist;
    const pz = oz + Math.sin(angle) * dist;
    const trunk = groupCylinder(scene, { x: px, y: 2, z: pz, rTop: 0.2, rBottom: 0.3, h: 4, material: WOOD });
    const top = new THREE.Mesh(new THREE.ConeGeometry(2, 4, 8), PLANT);
    top.position.set(px, 5, pz);
    top.castShadow = true;
    scene.add(top);
  }
  const bench = groupBox(scene, { x: ox, y: 0.5, z: oz + 10, w: 5, h: 0.4, d: 1.2, material: WOOD });
  const back = groupBox(scene, { x: ox, y: 1.4, z: oz + 10.7, w: 5, h: 1, d: 0.3, material: WOOD });

  return { areas, sun };
}
