import * as THREE from 'three';

export interface AnimatedCritter {
  id: string;
  label: string;
  group: THREE.Group;
  kind: 'bunny' | 'pup' | 'duck' | 'butterfly' | 'koi';
  centerX: number;
  centerZ: number;
  baseY: number;
  // Real-world free-roaming AI territory & state (no robotic circles!)
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  homeMinX: number;
  homeMaxX: number;
  homeMinZ: number;
  homeMaxZ: number;
  isCircularPond?: boolean;
  pondRadius?: number;
  moveSpeed: number;
  pauseUntil: number;
  lookPhase: number;
  fleeUntil: number;
  phase: number;
  tail?: THREE.Object3D;
  wings?: [THREE.Object3D, THREE.Object3D];
  happyUntil: number;
  held: boolean;
  heartSprite?: THREE.Sprite;
}

function makeHeartSprite(): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.font = '44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('❤️', 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(0.55, 0.55, 1);
  sp.visible = false;
  return sp;
}

function mat(hex: number, rough = 0.72) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0.02 });
}

function buildBunny(coatHex = 0xf4eee6): THREE.Group {
  const g = new THREE.Group();
  const coat = mat(coatHex, 0.85);
  const innerEar = mat(0xf3b8c0, 0.8);
  const noseMat = mat(0xe88a96, 0.5);
  const eyeMat = mat(0x1b1918, 0.2);

  // Plump oval body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.42), coat);
  body.position.set(0, 0.16, 0);
  body.castShadow = true;
  g.add(body);

  // Cute round head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), coat);
  head.position.set(0, 0.29, 0.22);
  head.castShadow = true;
  g.add(head);

  // Twin long bunny ears
  [-0.065, 0.065].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.045), coat);
    ear.position.set(ex, 0.49, 0.18);
    ear.rotation.x = -0.18;
    ear.castShadow = true;
    g.add(ear);
    const inE = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.015), innerEar);
    inE.position.set(ex, 0.48, 0.205);
    inE.rotation.x = -0.18;
    g.add(inE);
  });

  // Eyes & pink nose
  [-0.06, 0.06].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    eye.position.set(ex, 0.31, 0.34);
    g.add(eye);
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), noseMat);
  nose.position.set(0, 0.26, 0.345);
  g.add(nose);

  // Fluffy pom tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), mat(0xffffff, 0.92));
  tail.position.set(0, 0.16, -0.24);
  g.add(tail);

  // Tiny paws
  [[-0.10, 0.11], [0.10, 0.11], [-0.11, -0.12], [0.11, -0.12]].forEach(([px, pz]) => {
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.10), coat);
    paw.position.set(px, 0.035, pz);
    g.add(paw);
  });

  return g;
}

function buildGardenPup(): { group: THREE.Group; tail: THREE.Object3D } {
  const g = new THREE.Group();
  const fur = mat(0xd88e48, 0.78);
  const cream = mat(0xf6ecd8, 0.85);
  const dark = mat(0x1f1a16, 0.25);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.30, 0.62), fur);
  body.position.set(0, 0.34, 0);
  body.castShadow = true;
  g.add(body);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.18), cream);
  chest.position.set(0, 0.29, 0.26);
  g.add(chest);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.32), fur);
  head.position.set(0, 0.52, 0.34);
  head.castShadow = true;
  g.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.14), cream);
  snout.position.set(0, 0.46, 0.53);
  g.add(snout);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.05), dark);
  nose.position.set(0, 0.50, 0.60);
  g.add(nose);

  [-0.085, 0.085].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), dark);
    eye.position.set(ex, 0.55, 0.505);
    g.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.15, 4), fur);
    ear.position.set(ex * 1.3, 0.72, 0.30);
    ear.rotation.y = Math.PI / 4;
    ear.castShadow = true;
    g.add(ear);
  });

  // Collar accent
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.34), mat(0xd14b4b, 0.45));
  collar.position.set(0, 0.40, 0.28);
  g.add(collar);

  [[-0.12, 0.20], [0.12, 0.20], [-0.12, -0.20], [0.12, -0.20]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.22, 0.095), fur);
    leg.position.set(lx, 0.11, lz);
    leg.castShadow = true;
    g.add(leg);
  });

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.42, -0.31);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.24), cream);
  tail.position.set(0, 0.08, -0.09);
  tail.rotation.x = 0.75;
  tailPivot.add(tail);
  g.add(tailPivot);

  return { group: g, tail: tailPivot };
}

function buildDuck(): THREE.Group {
  const g = new THREE.Group();
  const white = mat(0xfbf9f4, 0.65);
  const bill = mat(0xf3a83b, 0.45);
  const dark = mat(0x181818, 0.2);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.40), white);
  body.position.set(0, 0.15, 0);
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.20), white);
  head.position.set(0, 0.30, 0.17);
  head.castShadow = true;
  g.add(head);

  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.12), bill);
  beak.position.set(0, 0.27, 0.31);
  g.add(beak);

  [-0.06, 0.06].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), dark);
    eye.position.set(ex, 0.33, 0.275);
    g.add(eye);
  });

  [-0.075, 0.075].forEach((fx) => {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.10), bill);
    foot.position.set(fx, 0.015, 0.02);
    g.add(foot);
  });

  return g;
}

function buildButterfly(colorHex: number): { group: THREE.Group; wings: [THREE.Object3D, THREE.Object3D] } {
  const g = new THREE.Group();
  const wingMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.4,
  });
  const wGeo = new THREE.CircleGeometry(0.10, 6);
  wGeo.translate(0.08, 0, 0);

  const lPivot = new THREE.Group();
  const lw = new THREE.Mesh(wGeo, wingMat);
  lw.rotation.x = -Math.PI / 2;
  lPivot.add(lw);
  g.add(lPivot);

  const rPivot = new THREE.Group();
  const rw = new THREE.Mesh(wGeo, wingMat);
  rw.rotation.x = -Math.PI / 2;
  rw.rotation.z = Math.PI;
  rPivot.add(rw);
  g.add(rPivot);

  return { group: g, wings: [lPivot, rPivot] };
}

function buildKoiFish(bodyHex: number, spotHex: number): { group: THREE.Group; tail: THREE.Object3D } {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    emissive: bodyHex,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.05,
  });
  const spotMat = new THREE.MeshStandardMaterial({
    color: spotHex,
    emissive: spotHex,
    emissiveIntensity: 0.15,
    roughness: 0.3,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.075, 0.44), bodyMat);
  body.position.set(0, 0, 0.02);
  g.add(body);

  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.082, 0.16), spotMat);
  patch.position.set(0, 0.005, 0.08);
  g.add(patch);

  // Side pectoral fins
  [-0.12, 0.12].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.015, 0.10), spotMat);
    fin.position.set(fx, -0.01, 0.08);
    fin.rotation.y = fx < 0 ? 0.5 : -0.5;
    g.add(fin);
  });

  // Articulated swishing tail fin
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -0.20);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.24), spotMat);
  tailFin.position.set(0, 0, -0.11);
  tailPivot.add(tailFin);
  g.add(tailPivot);

  return { group: g, tail: tailPivot };
}

/**
 * Adds a charming living garden & pond ecosystem:
 * - Hopping bunnies, trotting pups, cozy ducks & fluttering butterflies in Outdoor Gardens (0, +84)
 * - Graceful tail-wagging Koi fish swimming in both Outdoor Garden lily ponds AND the Welcome Plaza fountain!
 */
export function populateGardenAndPonds(parent: THREE.Group, gardenCx = 0, gardenCz = 84): AnimatedCritter[] {
  const critters: AnimatedCritter[] = [];

  // Helper: pick a valid organic roam target inside each animal's real home area
  const makeLand = (
    id: string,
    label: string,
    kind: 'bunny' | 'pup' | 'duck',
    group: THREE.Group,
    x: number,
    z: number,
    moveSpeed: number,
    phase: number,
    tail?: THREE.Object3D
  ): AnimatedCritter => {
    const heart = makeHeartSprite();
    group.add(heart);
    parent.add(group);
    return {
      id, label, group, kind, centerX: x, centerZ: z, baseY: 0,
      x, z, yaw: Math.random() * Math.PI * 2, targetX: x, targetZ: z,
      homeMinX: gardenCx - 22.5, homeMaxX: gardenCx + 22.5,
      homeMinZ: gardenCz - 22.5, homeMaxZ: gardenCz + 22.5,
      moveSpeed, pauseUntil: 0.4 + Math.random() * 1.5, lookPhase: Math.random() * 6.28, fleeUntil: 0,
      phase, tail, happyUntil: 0, held: false, heartSprite: heart,
    };
  };

  // 1) Free-roaming Bunnies across all 4 sunny Outdoor Garden lawns
  const bunnySpots: Array<[number, number, number]> = [
    [gardenCx + 11.5, gardenCz - 10.0, 0xf7f2eb],
    [gardenCx - 11.5, gardenCz + 10.0, 0xd8c3aa],
    [gardenCx + 16.5, gardenCz - 17.0, 0xf2ece4],
    [gardenCx - 17.0, gardenCz + 17.0, 0xceb8a4],
  ];
  bunnySpots.forEach(([x, z, col], i) => {
    critters.push(makeLand(`bunny-${i}`, 'Bunny', 'bunny', buildBunny(col), x, z, 2.0 + i * 0.15, i * 1.7));
  });

  // 2) Free-roaming Shiba/Fox Pups trotting freely around the entire Outdoor Gardens island
  const pupSpots: Array<[number, number]> = [
    [gardenCx - 11.0, gardenCz + 14.5],
    [gardenCx + 13.5, gardenCz - 6.0],
  ];
  pupSpots.forEach(([x, z], i) => {
    const { group: p, tail } = buildGardenPup();
    critters.push(makeLand(`pup-${i}`, 'Puppy', 'pup', p, x, z, 2.45 + i * 0.2, i * 2.8, tail));
  });

  // 3) Free-roaming Ducks waddling casually around ponds & grassy banks
  const duckSpots: Array<[number, number]> = [
    [gardenCx - 4.0, gardenCz - 11.5],
    [gardenCx + 4.0, gardenCz + 11.5],
    [gardenCx - 11.5, gardenCz - 4.0],
  ];
  duckSpots.forEach(([x, z], i) => {
    critters.push(makeLand(`duck-${i}`, 'Duck', 'duck', buildDuck(), x, z, 1.35 + i * 0.1, i * 2.1));
  });

  // 4) Free-roaming Butterflies fluttering across lawns, pergolas & lotus flowers
  const bflyCols = [0xffa6c9, 0xffe07a, 0x8ee3ff, 0xffba7a, 0xcab8ff, 0xffe8a3, 0xff8ea6, 0x9cf0c8];
  bflyCols.forEach((col, i) => {
    const { group: bf, wings } = buildButterfly(col);
    const ox = gardenCx + (Math.random() - 0.5) * 34;
    const oz = gardenCz + (Math.random() - 0.5) * 34;
    parent.add(bf);
    critters.push({
      id: `bfly-${i}`, label: 'Butterfly', group: bf, kind: 'butterfly',
      centerX: ox, centerZ: oz, baseY: 1.55 + (i % 3) * 0.35,
      x: ox, z: oz, yaw: Math.random() * Math.PI * 2, targetX: ox, targetZ: oz,
      homeMinX: gardenCx - 21, homeMaxX: gardenCx + 21,
      homeMinZ: gardenCz - 21, homeMaxZ: gardenCz + 21,
      moveSpeed: 1.9 + (i % 3) * 0.35, pauseUntil: 0, lookPhase: i, fleeUntil: 0,
      phase: i * 0.95, wings, happyUntil: 0, held: false,
    });
  });

  // 5) Free-roaming Koi Fish gliding organically across BOTH Outdoor Garden Lily Ponds!
  const koiPalettes: Array<[number, number]> = [
    [0xff7838, 0xffffff],
    [0xffffff, 0xe84838],
    [0xfab73a, 0xffffff],
    [0xf05232, 0xfce6c8],
    [0xffa850, 0x2a2624],
  ];
  [[-11.5, -11.5], [11.5, 11.5]].forEach(([dx, dz], pIdx) => {
    const px = gardenCx + dx;
    const pz = gardenCz + dz;
    for (let k = 0; k < 5; k++) {
      const [c1, c2] = koiPalettes[(k + pIdx) % koiPalettes.length];
      const { group: fish, tail } = buildKoiFish(c1, c2);
      const sx = px + (Math.random() - 0.5) * 9.0;
      const sz = pz + (Math.random() - 0.5) * 9.0;
      parent.add(fish);
      critters.push({
        id: `koi-${pIdx}-${k}`, label: 'Koi Fish', group: fish, kind: 'koi',
        centerX: px, centerZ: pz, baseY: 0.282,
        x: sx, z: sz, yaw: Math.random() * Math.PI * 2, targetX: sx, targetZ: sz,
        homeMinX: px - 5.2, homeMaxX: px + 5.2,
        homeMinZ: pz - 5.2, homeMaxZ: pz + 5.2,
        moveSpeed: 1.15 + (k % 3) * 0.25, pauseUntil: Math.random() * 1.2, lookPhase: k, fleeUntil: 0,
        phase: k * 1.3 + pIdx * 2.1, tail, happyUntil: 0, held: false,
      });
    }
  });

  // 6) Free-roaming Golden Koi Fish gliding smoothly around the Welcome Plaza Rotunda fountain!
  for (let k = 0; k < 5; k++) {
    const [c1, c2] = koiPalettes[k % koiPalettes.length];
    const { group: fish, tail } = buildKoiFish(c1, c2);
    fish.scale.setScalar(0.92);
    const ang = (k / 5) * Math.PI * 2;
    const sx = Math.cos(ang) * 2.4;
    const sz = -2 + Math.sin(ang) * 2.4;
    parent.add(fish);
    critters.push({
      id: `plaza-koi-${k}`, label: 'Koi Fish', group: fish, kind: 'koi',
      centerX: 0, centerZ: -2, baseY: 0.448,
      x: sx, z: sz, yaw: ang + Math.PI / 2, targetX: sx, targetZ: sz,
      homeMinX: -3.8, homeMaxX: 3.8, homeMinZ: -5.8, homeMaxZ: 1.8,
      isCircularPond: true, pondRadius: 3.85,
      moveSpeed: 1.05 + k * 0.12, pauseUntil: Math.random() * 0.8, lookPhase: k, fleeUntil: 0,
      phase: k * 1.25, tail, happyUntil: 0, held: false,
    });
  }

  return critters;
}

function insidePondFootprint(x: number, z: number, gardenCx = 0, gardenCz = 84): boolean {
  const p1 = Math.abs(x - (gardenCx - 11.5)) < 7.4 && Math.abs(z - (gardenCz - 11.5)) < 7.4;
  const p2 = Math.abs(x - (gardenCx + 11.5)) < 7.4 && Math.abs(z - (gardenCz + 11.5)) < 7.4;
  return p1 || p2;
}

function pickNewRoamTarget(c: AnimatedCritter) {
  if (c.isCircularPond && c.pondRadius) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * c.pondRadius;
    c.targetX = c.centerX + Math.cos(a) * r;
    c.targetZ = c.centerZ + Math.sin(a) * r;
    return;
  }
  const isLandPet = c.kind === 'bunny' || c.kind === 'pup' || c.kind === 'duck';
  for (let tries = 0; tries < 10; tries++) {
    const tx = c.homeMinX + Math.random() * (c.homeMaxX - c.homeMinX);
    const tz = c.homeMinZ + Math.random() * (c.homeMaxZ - c.homeMinZ);
    if (!isLandPet || !insidePondFootprint(tx, tz)) {
      c.targetX = tx;
      c.targetZ = tz;
      return;
    }
  }
  c.targetX = c.centerX;
  c.targetZ = c.centerZ;
}

function shortestAngleDiff(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * True organic free-roaming AI steering (ZERO robotic circles!):
 * - Randomly picks a destination, turns smoothly toward it, walks/hops/trots/swims naturally
 * - Pauses upon arrival to rest, sniff, peck, or look around before wandering somewhere new
 * - Shy flee reaction overrides roaming whenever a player sprints near them
 * - Happy bounce + floating ❤️ when petted; rides smoothly in player's arms when held
 */
export function updateGardenLife(
  critters: AnimatedCritter[],
  elapsed: number,
  dt: number,
  playerPos?: { x: number; y: number; z: number },
  playerYaw = 0,
  playerRunning = false
) {
  for (let i = 0; i < critters.length; i++) {
    const c = critters[i];
    if (!c.held && playerPos) {
      const cdx = c.centerX - playerPos.x;
      const cdz = c.centerZ - playerPos.z;
      if (cdx * cdx + cdz * cdz > 90 * 90) continue;
    }
    const isLandPet = c.kind === 'bunny' || c.kind === 'pup' || c.kind === 'duck';
    const isHappy = elapsed < c.happyUntil;
    const isFleeing = elapsed < c.fleeUntil;

    if (c.heartSprite) {
      c.heartSprite.visible = isHappy || c.held;
      if (c.heartSprite.visible) {
        c.heartSprite.position.set(0, 0.85 + Math.sin(elapsed * 5 + c.phase) * 0.14, 0);
      }
    }

    // Held gently in player's arms — and updates its home territory to wherever you set it down!
    if (c.held && playerPos) {
      const carryX = playerPos.x + Math.sin(playerYaw) * 0.62;
      const carryZ = playerPos.z + Math.cos(playerYaw) * 0.62;
      c.x = carryX;
      c.z = carryZ;
      c.homeMinX = playerPos.x - 16;
      c.homeMaxX = playerPos.x + 16;
      c.homeMinZ = playerPos.z - 16;
      c.homeMaxZ = playerPos.z + 16;
      c.centerX = playerPos.x;
      c.centerZ = playerPos.z;
      c.group.position.set(carryX, playerPos.y + 0.92 + Math.sin(elapsed * 4) * 0.03, carryZ);
      c.group.rotation.set(0, playerYaw + Math.PI / 2, 0);
      if (c.tail) c.tail.rotation.y = Math.sin(elapsed * 14) * 0.6;
      continue;
    }

    // Shy escape AI when player sprints too close to a bunny, pup, or duck
    if (isLandPet && playerPos && !isHappy) {
      const distP = Math.hypot(c.x - playerPos.x, c.z - playerPos.z);
      const scareR = playerRunning ? 4.8 : 2.3;
      if (distP < scareR && distP > 0.05 && !isFleeing) {
        const awayX = (c.x - playerPos.x) / distP;
        const awayZ = (c.z - playerPos.z) / distP;
        const escDist = playerRunning ? 7.5 : 4.2;
        c.targetX = Math.max(c.homeMinX, Math.min(c.homeMaxX, c.x + awayX * escDist));
        c.targetZ = Math.max(c.homeMinZ, Math.min(c.homeMaxZ, c.z + awayZ * escDist));
        c.fleeUntil = elapsed + 1.8;
        c.pauseUntil = 0;
      }
    }

    let moving = false;

    if (isHappy) {
      // Stop playfully & face the player who petted them!
      if (playerPos) {
        const faceP = Math.atan2(playerPos.x - c.x, playerPos.z - c.z);
        c.yaw += shortestAngleDiff(faceP, c.yaw) * Math.min(1, dt * 8);
      }
    } else if (elapsed < c.pauseUntil && !isFleeing) {
      // Natural idle look-around while resting/grazing/sniffing!
      c.yaw += Math.sin(elapsed * 1.15 + c.lookPhase) * 0.28 * dt;
    } else {
      const dx = c.targetX - c.x;
      const dz = c.targetZ - c.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.35) {
        // Reached destination — rest/graze for a realistic varied interval before choosing a new spot!
        if (c.kind === 'butterfly' || c.kind === 'koi') {
          c.pauseUntil = elapsed + Math.random() * (c.kind === 'koi' ? 1.8 : 0.4);
        } else {
          c.pauseUntil = elapsed + 1.4 + Math.random() * 3.4;
          c.lookPhase = Math.random() * 6.28;
        }
        pickNewRoamTarget(c);
      } else {
        const tgtYaw = Math.atan2(dx, dz);
        c.yaw += shortestAngleDiff(tgtYaw, c.yaw) * Math.min(1, dt * (isFleeing ? 10 : 4.2));
        const spd = c.moveSpeed * (isFleeing ? 2.25 : 1.0);
        const step = Math.min(dist, spd * dt);
        const nx = c.x + (dx / dist) * step;
        const nz = c.z + (dz / dist) * step;
        if (isLandPet && insidePondFootprint(nx, nz) && c.centerZ > 40) {
          pickNewRoamTarget(c);
        } else {
          c.x = nx;
          c.z = nz;
          moving = true;
        }
      }
    }

    c.group.rotation.y = c.yaw;

    if (c.kind === 'bunny') {
      if (isHappy) {
        const h = Math.abs(Math.sin(elapsed * 10.5 + c.phase));
        c.group.position.set(c.x, c.baseY + h * 0.34, c.z);
        c.group.rotation.x = Math.cos(elapsed * 10.5 + c.phase) * 0.14;
      } else if (moving) {
        const freq = isFleeing ? 11.5 : 6.2;
        const h = Math.abs(Math.sin(elapsed * freq + c.phase));
        c.group.position.set(c.x, c.baseY + h * (isFleeing ? 0.28 : 0.18), c.z);
        c.group.rotation.x = Math.cos(elapsed * freq + c.phase) * 0.16;
      } else {
        c.group.position.set(c.x, c.baseY, c.z);
        c.group.rotation.x = Math.sin(elapsed * 2.2 + c.phase) * 0.06; // subtle grazing nod
      }
    } else if (c.kind === 'pup') {
      if (isHappy) {
        c.group.position.set(c.x, c.baseY + Math.abs(Math.sin(elapsed * 10.5)) * 0.14, c.z);
        if (c.tail) c.tail.rotation.y = Math.sin(elapsed * 22) * 0.7;
      } else if (moving) {
        const freq = isFleeing ? 13.0 : 8.2;
        c.group.position.set(c.x, c.baseY + Math.abs(Math.sin(elapsed * freq + c.phase)) * 0.045, c.z);
        if (c.tail) c.tail.rotation.y = Math.sin(elapsed * 14 + c.phase) * 0.55;
      } else {
        c.group.position.set(c.x, c.baseY, c.z);
        if (c.tail) c.tail.rotation.y = Math.sin(elapsed * 6 + c.phase) * 0.25;
      }
    } else if (c.kind === 'duck') {
      if (isHappy) {
        c.group.position.set(c.x, c.baseY + Math.abs(Math.sin(elapsed * 8)) * 0.12, c.z);
        c.group.rotation.z = Math.sin(elapsed * 10) * 0.16;
      } else if (moving) {
        c.group.position.set(c.x, c.baseY, c.z);
        c.group.rotation.z = Math.sin(elapsed * (isFleeing ? 11 : 6.2) + c.phase) * 0.10;
      } else {
        c.group.position.set(c.x, c.baseY, c.z);
        c.group.rotation.z = 0;
        c.group.rotation.x = Math.sin(elapsed * 1.8 + c.phase) * 0.05; // tiny peck idle
      }
    } else if (c.kind === 'butterfly') {
      c.group.position.set(c.x, c.baseY + Math.sin(elapsed * 2.8 + c.phase) * 0.38, c.z);
      if (c.wings) {
        const flap = Math.sin(elapsed * 17 + c.phase) * 0.92;
        c.wings[0].rotation.z = flap;
        c.wings[1].rotation.z = -flap;
      }
    } else if (c.kind === 'koi') {
      c.group.position.set(c.x, c.baseY + Math.sin(elapsed * 1.4 + c.phase) * 0.004, c.z);
      if (c.tail) c.tail.rotation.y = Math.sin(elapsed * (moving ? 8.8 : 3.2) + c.phase) * (moving ? 0.42 : 0.16);
    }
  }
}
