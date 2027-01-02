import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { useEffect, useRef } from 'react';
import { WorldManager, type WorldPosition } from '@/world/WorldManager';
import { preloadAllModels, disposeGroup } from '@/world/assetLoader';
import {
  buildConnectedCampus,
  createSlideCanvasTexture,
  detectCurrentIsland,
  getGroundHeight,
  getIslandHalf,
  CAMPUS_ISLANDS,
  isPointOnAnyIsland,
  isPointOnAnyBridge,
  type ColliderBox,
  type SeatSpot,
  type AnimatedHeroProp,
} from './chunks/RegionChunk';
import { PARTY_STAGE_Y } from './chunks/PartyMegaIsland';
import { findCharacterPower } from '@/lib/characterPowers';
import { resolveExclusiveGroup } from '@/lib/characters';
import { PowerVFXManager, type ActiveDomainInfo } from './PowerVFX';
import {
  buildCelebrationTheme,
  buildTreasureHuntBeacon,
  buildIslandFireworks,
  createCelebrationStageTexture,
} from './CelebrationAndEventFX';
import { createCoastalOcean, createGPUParticles, createVolumetricMistLayer } from '@/world/shaders';
import { updateGardenLife, type AnimatedCritter } from './GardenLife';
import { createAvatar, updateAvatar, getSongDanceProfile, getSongSyncedDanceMove } from './Avatar';
import { ProximityVoiceManager } from '@/lib/proximityVoice';
import { useStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';

export type CameraMode = 'follow' | 'aerial' | 'stage';

const MOVE_SPEED = 6.2;
const RUN_SPEED = 11.5;
const TURN_SPEED = 2.45;
const AVATAR_RADIUS = 0.42;
const AVATAR_MIN_SEP = 0.96; // Solid shoulder-to-shoulder avatar separation so players never merge!
const HUDDLE_RADIUS = 8.5;

type PowerImpactKind = 'knockback' | 'freeze' | 'stun' | 'pull' | 'bounce' | 'domain_slam';

interface PowerImpactSpec {
  kind: PowerImpactKind;
  radius: number;
  force: number;
  upForce: number;
  durationMs: number;
  shake: number;
  verb: string;
}

function classifyPowerImpact(power: { id: string; sfx: string; vfx: string; label: string }): PowerImpactSpec {
  const id = power.id.toLowerCase();
  // 1) Persistent Domain Expansions (dimension trap + opening shockwave slam)
  if (power.vfx === 'domain' || power.vfx === 'shrine') {
    return { kind: 'domain_slam', radius: 16, force: 7.5, upForce: 3.8, durationMs: 1100, shake: 0.45, verb: 'trapped inside' };
  }
  // 2) Freeze / Ice crystal encase (Elsa & ice powers)
  if (power.sfx === 'ice' || id.includes('elsa') || id.includes('frost') || id.includes('freeze') || id.includes('blizzard')) {
    return { kind: 'freeze', radius: 12.5, force: 0, upForce: 0, durationMs: 2800, shake: 0.24, verb: 'frozen solid by' };
  }
  // 3) Pull / Gravity / Tide vortex (Gojo Blue, Moana ocean tide, shadow pull)
  if (id.includes('blue') || id.includes('vortex') || id.includes('pull') || id.includes('gravity') || id.includes('moana_ocean') || id.includes('tide')) {
    return { kind: 'pull', radius: 14.0, force: 12.5, upForce: 2.6, durationMs: 850, shake: 0.26, verb: 'pulled in by' };
  }
  // 4) Stun / Bind / Curse / Roast (Spider-Man web, Maleficent thorns, Jinwoo shadows, Wednesday curse, Samay roast, Shinchan prank)
  if (
    power.sfx === 'web' ||
    id.includes('bind') ||
    id.includes('thorn') ||
    id.includes('curse') ||
    id.includes('trap') ||
    id.includes('hold') ||
    id.includes('jinwoo_arise') ||
    id.includes('jinwoo_army') ||
    id.includes('wednesday') ||
    id.includes('samay_roast') ||
    id.includes('samay_chess') ||
    id.includes('spidey') ||
    id.includes('maleficent_thorn') ||
    id.includes('shin_butt') ||
    id.includes('shin_buri')
  ) {
    return { kind: 'stun', radius: 12.0, force: 0, upForce: 0, durationMs: 2300, shake: 0.2, verb: 'locked down by' };
  }
  // 5) High-impact launch / knockback (all attack, blast, beam, lightning, kick, punch, roar, cash wave & shockwave powers!)
  if (
    power.sfx === 'kick' ||
    power.sfx === 'katana' ||
    power.sfx === 'thunder' ||
    power.sfx === 'repulsor' ||
    power.sfx === 'railgun' ||
    power.sfx === 'haki' ||
    power.sfx === 'dragonfire' ||
    power.sfx === 'bass_drop' ||
    power.sfx === 'mic_drop' ||
    power.sfx === 'ocean' ||
    power.sfx === 'shloka' ||
    power.sfx === 'crowd_goal' ||
    power.sfx === 'money' ||
    power.vfx === 'shockwave' ||
    power.vfx === 'slash' ||
    power.vfx === 'beam' ||
    power.vfx === 'lightning' ||
    power.vfx === 'fire_pillar' ||
    id.includes('gojo') ||
    id.includes('sukuna') ||
    id.includes('mikey') ||
    id.includes('draken') ||
    id.includes('thor') ||
    id.includes('iron') ||
    id.includes('luffy') ||
    id.includes('zoro') ||
    id.includes('toji') ||
    id.includes('hajime') ||
    id.includes('putin') ||
    id.includes('modi') ||
    id.includes('messi') ||
    id.includes('mrbeast') ||
    id.includes('shin_beam')
  ) {
    const big =
      power.vfx === 'shockwave' ||
      power.vfx === 'lightning' ||
      power.sfx === 'dragonfire' ||
      power.sfx === 'railgun' ||
      power.sfx === 'haki' ||
      id.includes('purple') ||
      id.includes('superman') ||
      id.includes('gear5');
    return {
      kind: 'knockback',
      radius: big ? 14.0 : 11.5,
      force: big ? 15.8 : 12.6,
      upForce: big ? 6.5 : 4.8,
      durationMs: 1000,
      shake: big ? 0.46 : 0.32,
      verb: 'blasted by',
    };
  }
  // 6) Playful celebration / music bounce (Jethalal Garba, Red Street Style vibe, MrBeast party, etc.)
  return { kind: 'bounce', radius: 12.5, force: 6.5, upForce: 5.8, durationMs: 950, shake: 0.18, verb: 'launched by' };
}

function createGoldenSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(320, 36, 22);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#1a3a5e') },
      midColor: { value: new THREE.Color('#4f7fa3') },
      horizonColor: { value: new THREE.Color('#f0c89c') },
      sunDir: { value: new THREE.Vector3(-0.48, 0.22, -0.84).normalize() },
      sunColor: { value: new THREE.Color('#ffe8c2') },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldDir;
      void main() {
        float h = vWorldDir.y;
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.22, h));
        col = mix(col, topColor, smoothstep(0.18, 0.72, h));
        // Soft golden setting sun halo + crisp disc
        float sDot = max(dot(normalize(vWorldDir), sunDir), 0.0);
        col += sunColor * pow(sDot, 16.0) * 0.48;
        col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9965, 0.9990, sDot) * 1.4;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Distant misty coastal mountain silhouettes & neighbor Solarium island hints on the horizon.
 */
function createDistantHorizon(): THREE.Group {
  const g = new THREE.Group();
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: 0x5c7185,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.55,
  });
  // Keep distant horizon ridges well past all 13 islands (100m+ open ocean buffer around Solaris Party Arena & outer hubs!)
  const peaks: Array<[number, number, number, number, number]> = [
    [-340, -340, 82, 52, 60],
    [-130, -390, 96, 60, 65],
    [195, -365, 92, 54, 62],
    [395, -135, 84, 48, 66],
    [-395, 115, 88, 50, 64],
    [270, 355, 94, 56, 60],
  ];
  peaks.forEach(([x, z, r, h, s]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), ridgeMat);
    m.position.set(x, h * 0.32 - 3.5, z);
    m.scale.set(1.3, 0.75, s / r);
    g.add(m);
  });

  return g;
}

function collides(x: number, z: number, boxes: ColliderBox[], isHost = false) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.hostOnly && isHost) continue;
    if (x + AVATAR_RADIUS > b.minX && x - AVATAR_RADIUS < b.maxX && z + AVATAR_RADIUS > b.minZ && z - AVATAR_RADIUS < b.maxZ) {
      return true;
    }
  }
  return false;
}

function safeParseColors(raw?: string): string[] {
  if (!raw) return ['#283645', '#d4a373'];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : ['#283645', '#d4a373'];
  } catch {
    return ['#283645', '#d4a373'];
  }
}

interface HuddleMember {
  socketId: string;
  userId: string;
  display_name: string;
  speaking?: boolean;
  muted?: boolean;
}

interface World3DProps {
  token: string;
  user: any;
  cameraMode?: CameraMode;
  onManagerReady?: (wm: WorldManager, voice: ProximityVoiceManager | null) => void;
  onHuddleChange?: (members: HuddleMember[]) => void;
  stageStream?: MediaStream | null;
  stageVideoBoxRef?: React.RefObject<HTMLDivElement | null>;
  celebrationTheme?: boolean;
}

// Exact 2D projective homography mapping (0..w, 0..h) to viewport quad (TL, TR, BR, BL)
function computeQuadMatrix3d(
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number
): string | null {
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const denom = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denom) < 1e-6) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / denom;
  const hh = (dx1 * dy3 - dx3 * dy1) / denom;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + hh * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + hh * y3;
  const f = y0;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${c},${f},0,1)`;
}

function computeCircleRadius(memberCount: number): number {
  return Math.round(Math.max(3.2, 2.2 + 1.35 * Math.sqrt(Math.max(1, memberCount))) * 10) / 10;
}

function drawCircleLabel(name: string, count: number, isPrivate = false): THREE.CanvasTexture {
  const lc = document.createElement('canvas');
  lc.width = 480;
  lc.height = 72;
  const lctx = lc.getContext('2d')!;
  lctx.fillStyle = isPrivate ? 'rgba(120, 53, 15, 0.88)' : 'rgba(6, 78, 59, 0.85)';
  lctx.beginPath();
  lctx.roundRect(12, 10, 456, 52, 26);
  lctx.fill();
  lctx.strokeStyle = isPrivate ? 'rgba(251, 191, 36, 0.85)' : 'rgba(52, 211, 153, 0.7)';
  lctx.lineWidth = 2;
  lctx.stroke();
  lctx.fillStyle = isPrivate ? '#fef3c7' : '#ecfdf5';
  lctx.font = '600 22px Inter, system-ui, sans-serif';
  lctx.textAlign = 'center';
  lctx.textBaseline = 'middle';
  const badge = isPrivate ? '🔒' : '🌐';
  const suffix = isPrivate ? ' · Invite Only' : ` · ${count}/∞`;
  lctx.fillText(`${badge} ${name.slice(0, 15)}${suffix}`, 240, 36);
  const ltex = new THREE.CanvasTexture(lc);
  ltex.colorSpace = THREE.SRGBColorSpace;
  return ltex;
}

interface CircleVisualEntry {
  group: THREE.Group;
  ring: THREE.Mesh;
  disc: THREE.Mesh;
  wall: THREE.Mesh;
  label: THREE.Sprite;
  currentRadius: number;
  builtRingRadius: number;
  labelKey: string;
}

export default function World3D({
  token,
  user,
  cameraMode = 'follow',
  onManagerReady,
  onHuddleChange,
  stageStream,
  stageVideoBoxRef,
  celebrationTheme = false,
}: World3DProps) {
  const stageVideoBoxRefHolder = useRef(stageVideoBoxRef);
  stageVideoBoxRefHolder.current = stageVideoBoxRef;
  const isHostRef = useRef(false);
  const _grp = resolveExclusiveGroup(user?.email, (user as any)?.exclusive_role);
  isHostRef.current = _grp?.badgeLabel === 'Founder' || _grp?.badgeLabel === 'Co-Founder';
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const chunkGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const chunkCollidersRef = useRef<Map<string, ColliderBox[]>>(new Map());
  const allCollidersRef = useRef<ColliderBox[]>([]);
  const avatarMeshesRef = useRef<Map<string, THREE.Group>>(new Map());
  const remoteTargetsRef = useRef<Map<string, { x: number; y: number; z: number; yaw: number; animation: string }>>(new Map());
  const animatedWaterRef = useRef<THREE.Mesh[]>([]);
  const swayingTreesRef = useRef<THREE.Object3D[]>([]);
  const crittersRef = useRef<AnimatedCritter[]>([]);
  const seatsRef = useRef<SeatSpot[]>([]);
  const heroPropsRef = useRef<AnimatedHeroProp[]>([]);
  const activeSeatRef = useRef<SeatSpot | null>(null);
  const heldCritterRef = useRef<AnimatedCritter | null>(null);
  const promptSigRef = useRef('');
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const circleMeshesRef = useRef<Map<string, CircleVisualEntry>>(new Map());
  const stageScreenRef = useRef<THREE.Mesh | null>(null);
  const defaultStageMatRef = useRef<THREE.Material | null>(null);
  const stageVideoElRef = useRef<HTMLVideoElement | null>(null);
  const currentIslandIdRef = useRef('region-plaza-1');
  const lastOceanProxRef = useRef(-1);
  const voiceRef = useRef<ProximityVoiceManager | null>(null);
  const userRef = useRef(user);
  userRef.current = user;
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;
  const eagleLabelsLayerRef = useRef<HTMLDivElement | null>(null);
  const eagleLabelElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const huddleSigRef = useRef('');

  const { add: toast } = useToast();
  const activeEvent = useStore((s) => s.activeEvent);

  const inputRef = useRef({
    keys: {} as Record<string, boolean>,
    yaw: 0,
    targetYaw: 0,
    pitch: 0.28,
    targetPitch: 0.28,
    distance: 6.4,
    targetDistance: 6.4,
    dragging: false,
    downX: 0,
    downY: 0,
    downTime: 0,
    lastX: 0,
    lastY: 0,
    lastOrbitMs: 0,
    pointerLocked: false,
    walkTarget: null as { x: number; z: number } | null,
  });

  // Update 3D conference stage screen — SHARP un-mipmapped un-bloomed VideoTexture for crisp text!
  useEffect(() => {
    const screen = stageScreenRef.current;
    if (!screen) return;
    if (!defaultStageMatRef.current) {
      defaultStageMatRef.current = screen.material as THREE.Material;
    }

    if (stageStream) {
      const video = document.createElement('video');
      video.srcObject = stageStream;
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      // Attach invisibly to DOM so Chromium/Edge/Safari ALWAYS decode frames for WebGL VideoTexture!
      video.style.position = 'fixed';
      video.style.left = '0';
      video.style.bottom = '0';
      video.style.width = '2px';
      video.style.height = '2px';
      video.style.opacity = '0.001';
      video.style.pointerEvents = 'none';
      video.style.zIndex = '-1';
      document.body.appendChild(video);

      stageVideoElRef.current = video;

      const vtex = new THREE.VideoTexture(video);
      // Skip expensive per-frame 1080p mipmap regeneration so video plays smoothly without GPU stalls!
      vtex.generateMipmaps = false;
      vtex.minFilter = THREE.LinearFilter;
      vtex.magFilter = THREE.LinearFilter;
      vtex.colorSpace = THREE.SRGBColorSpace;

      // MeshBasicMaterial with toneMapped:false keeps shared screen text razor-sharp & zero bloom haze!
      const sharpMat = new THREE.MeshBasicMaterial({
        map: vtex,
        toneMapped: false,
      });

      let swapped = false;
      let disposed = false;
      const trySwapToVideo = () => {
        if (disposed || swapped) return;
        if (video.readyState >= 2 && video.videoWidth > 0) {
          swapped = true;
          vtex.needsUpdate = true;
          screen.material = sharpMat;
        }
      };
      video.addEventListener('loadedmetadata', () => {
        void video.play().catch(() => {});
        trySwapToVideo();
      });
      video.addEventListener('loadeddata', trySwapToVideo);
      video.addEventListener('playing', trySwapToVideo);
      video.addEventListener('canplay', trySwapToVideo);
      video.play().catch(() => {});
      trySwapToVideo();

      return () => {
        disposed = true;
        sharpMat.dispose();
        vtex.dispose();
        video.pause();
        video.srcObject = null;
        video.remove();
        if (stageVideoElRef.current === video) stageVideoElRef.current = null;
        if (defaultStageMatRef.current) screen.material = defaultStageMatRef.current;
      };
    }

    const tex = celebrationTheme
      ? createCelebrationStageTexture()
      : createSlideCanvasTexture(
          activeEvent?.slide_title || activeEvent?.title || 'Welcome to The Solarium',
          activeEvent?.slide_body || activeEvent?.description || 'Live Keynotes · Screen Broadcast · Audience Q&A · Walk freely across all 5 islands.',
          Boolean(activeEvent?.is_live)
        );
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    screen.material = mat;
    return () => {
      mat.dispose();
      tex.dispose();
    };
  }, [activeEvent, stageStream, celebrationTheme]);

  useEffect(() => {
    if (!token || !containerRef.current) return;
    const container = containerRef.current;

    preloadAllModels().catch(() => {});

    const uTime = { value: 0 };
    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#c4b49f', 0.0020);
    scene.fog = fog;
    const skyDome = createGoldenSkyDome();
    scene.add(skyDome);
    const skyUniforms = (skyDome.material as THREE.ShaderMaterial).uniforms;
    const oceanMesh = createCoastalOcean(uTime);
    const oceanUniforms = (oceanMesh.material as THREE.ShaderMaterial).uniforms;
    scene.add(oceanMesh);

    // Pre-allocated scratch vectors/state for zero-GC per-frame animation loop
    const _huddleTargetScale = new THREE.Vector3(1, 1, 1);
    const _tgtCamPos = new THREE.Vector3();
    const _tgtLook = new THREE.Vector3();
    const _scrTL = new THREE.Vector3();
    const _scrTR = new THREE.Vector3();
    const _scrBR = new THREE.Vector3();
    const _scrBL = new THREE.Vector3();
    const _scrCenter = new THREE.Vector3();
    const _scrNormal = new THREE.Vector3();
    const _scrToCam = new THREE.Vector3();
    const _scrQuat = new THREE.Quaternion();
    const _seenUserIds = new Set<string>();
    const _remoteMeshes: THREE.Group[] = [];
    const _sharedCircleRingGeo = new THREE.RingGeometry(0.955, 1.0, 64);
    _sharedCircleRingGeo.rotateX(-Math.PI / 2);
    const _sharedCircleDiscGeo = new THREE.CircleGeometry(1, 64);
    _sharedCircleDiscGeo.rotateX(-Math.PI / 2);
    const _sharedCircleWallGeo = new THREE.CylinderGeometry(1, 1, 1.35, 64, 1, true);
    // Shared geometries for real-time game power impact feedback (ice crystal, bind ring, expanding hit ring)
    const _iceShellGeo = new THREE.BoxGeometry(1.15, 2.05, 1.15);
    const _bindRingGeo = new THREE.TorusGeometry(0.68, 0.08, 10, 28);
    _bindRingGeo.rotateX(Math.PI / 2);
    const _impactRingGeo = new THREE.RingGeometry(0.55, 0.85, 32);
    _impactRingGeo.rotateX(-Math.PI / 2);
    const activeHitRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; startedAt: number; maxScale: number }> = [];
    const spawnHitRing = (x: number, y: number, z: number, colorHex: string | number, maxScale = 3.2) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const m = new THREE.Mesh(_impactRingGeo, mat);
      m.position.set(x, y + 0.1, z);
      scene.add(m);
      activeHitRings.push({ mesh: m, mat, startedAt: performance.now(), maxScale });
    };
    const applyVisualStatusToMesh = (mesh: THREE.Group, kind: PowerImpactKind, colorHex: string, durMs: number) => {
      const nowMs = performance.now();
      const ud = mesh.userData;
      ud.hitShakeUntil = Math.max(ud.hitShakeUntil || 0, nowMs + Math.min(850, durMs));
      ud.hitHopStart = nowMs;
      ud.hitHopPeak = kind === 'knockback' || kind === 'domain_slam' ? 1.15 : kind === 'bounce' ? 0.85 : 0.0;
      if (kind === 'freeze') {
        ud.frozenUntil = Math.max(ud.frozenUntil || 0, nowMs + durMs);
        if (!ud.iceShell) {
          const imat = new THREE.MeshStandardMaterial({
            color: 0xbae6fd,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.48,
            roughness: 0.12,
            metalness: 0.25,
          });
          const shell = new THREE.Mesh(_iceShellGeo, imat);
          shell.position.set(0, 1.0, 0);
          mesh.add(shell);
          ud.iceShell = shell;
        }
        ud.iceShell.visible = true;
      } else if (kind === 'stun') {
        ud.stunnedUntil = Math.max(ud.stunnedUntil || 0, nowMs + durMs);
        if (!ud.bindRing) {
          const bmat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
          const ring = new THREE.Mesh(_bindRingGeo, bmat);
          ring.position.set(0, 0.95, 0);
          mesh.add(ring);
          ud.bindRing = ring;
        } else {
          ((ud.bindRing as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(colorHex);
        }
        ud.bindRing.visible = true;
      }
      spawnHitRing(mesh.position.x, mesh.position.y, mesh.position.z, colorHex, kind === 'knockback' ? 3.8 : 2.6);
    };
    // Real-time local player game physics state (knockback velocity, vertical launch hop, freeze/stun, camera shake!)
    const combat = {
      vx: 0,
      vz: 0,
      vy: 0,
      airY: 0,
      frozenUntil: 0,
      stunnedUntil: 0,
      immuneUntil: 0,
      shakeMag: 0,
    };

    // Pre-allocated color pairs for smooth Party-Island-ONLY Night Concert transition!
    const dayFogCol = new THREE.Color('#c4b49f');
    const nightFogCol = new THREE.Color('#0c0b24');
    const dayTopCol = new THREE.Color('#1a3a5e');
    const nightTopCol = new THREE.Color('#030512');
    const dayMidCol = new THREE.Color('#4f7fa3');
    const nightMidCol = new THREE.Color('#0b102d');
    const dayHorCol = new THREE.Color('#f0c89c');
    const nightHorCol = new THREE.Color('#1e1142');
    const dayOceanSky = new THREE.Color('#7ca3bd');
    const nightOceanSky = new THREE.Color('#101738');
    const dayOceanFog = new THREE.Color('#b9afa0');
    const nightOceanFog = new THREE.Color('#0c0b24');
    let partyNightMix = 0;
    let celebrationMix = 0;
    const celebTopCol = new THREE.Color(0x1f0c3a); // royal indigo-violet dusk (Diwali + New Year Eve!)
    const celebMidCol = new THREE.Color(0x521d4e); // festive magenta-plum sky
    const celebHorCol = new THREE.Color(0xf29f4b); // warm marigold-gold horizon glow
    const celebFogCol = new THREE.Color(0xd98a52);
    const celebOceanSky = new THREE.Color(0x2d1845);
    const celebOceanFog = new THREE.Color(0x9a5638);
    const mistLayer = createVolumetricMistLayer(uTime);
    scene.add(mistLayer);
    const horizonGroup = createDistantHorizon();
    scene.add(horizonGroup);
    const gpuParticles = createGPUParticles(uTime, 1800);
    scene.add(gpuParticles);

    // Grounding ring directly beneath the local player's feet (smooth, clear spatial anchor)
    const selfRingGeo = new THREE.RingGeometry(0.56, 0.70, 48);
    selfRingGeo.rotateX(-Math.PI / 2);
    const selfRing = new THREE.Mesh(
      selfRingGeo,
      new THREE.MeshBasicMaterial({ color: 0xf4e7d0, transparent: true, opacity: 0.78, depthWrite: false })
    );
    selfRing.position.y = 0.05;
    scene.add(selfRing);

    // Click-to-walk destination indicator ring on floor
    const destRingGeo = new THREE.RingGeometry(0.32, 0.46, 36);
    destRingGeo.rotateX(-Math.PI / 2);
    const destRingMat = new THREE.MeshBasicMaterial({
      color: 0xe6be82,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const destRing = new THREE.Mesh(destRingGeo, destRingMat);
    destRing.position.y = 0.06;
    scene.add(destRing);

    // Dynamic warm champagne-gold Proximity Huddle Ring on the terrace floor
    const huddleRingGeo = new THREE.RingGeometry(0.95, 1.0, 56);
    huddleRingGeo.rotateX(-Math.PI / 2);
    const huddleRingMat = new THREE.MeshBasicMaterial({
      color: 0xe6be82,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const huddleRing = new THREE.Mesh(huddleRingGeo, huddleRingMat);
    huddleRing.position.y = 0.06;
    scene.add(huddleRing);

    // Only cap DPR on real phones/handheld touch devices — NEVER on laptops (including touchscreen laptops)!
    const isMobileGPU = () => {
      const ua = navigator.userAgent || '';
      if (/Android|iPhone|iPod|Mobile/i.test(ua)) return true;
      return window.matchMedia('(hover: none) and (pointer: coarse)').matches && window.innerWidth < 1024;
    };
    const getOptimalDPR = () => Math.min(window.devicePixelRatio || 1, isMobileGPU() ? 1.5 : 2);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(getOptimalDPR());
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.62;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.45;
    pmrem.dispose();

    // Rich Golden-Hour Coastal Lighting Rig (calibrated for crisp contrast & zero glare)
    const hemi = new THREE.HemisphereLight(0x9ec4e6, 0x5c5042, 0.42);
    scene.add(hemi);

    // Soft Directional Shadows (PCF + blur radius + normal bias)
    const sun = new THREE.DirectionalLight(0xffdcb0, 1.35);
    sun.position.set(-42, 34, -52);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.radius = 3.5;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 160;
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 45;
    sun.shadow.camera.bottom = -45;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.025;
    scene.add(sun);

    const coolFill = new THREE.DirectionalLight(0x7caad6, 0.38);
    coolFill.position.set(36, 26, 40);
    scene.add(coolFill);

    const camera = new THREE.PerspectiveCamera(56, container.clientWidth / container.clientHeight, 0.1, 1200);

    // Post-processing Pipeline: RenderPass -> Half-res Emissive Bloom -> ACES Filmic OutputPass
    const composer = new EffectComposer(renderer);
    composer.setSize(container.clientWidth, container.clientHeight);
    composer.setPixelRatio(getOptimalDPR());
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(container.clientWidth * 0.5)),
        Math.max(1, Math.floor(container.clientHeight * 0.5))
      ),
      0.06, // delicate HDR-only glow (zero milky glare over stone, roofs, or suits)
      0.30, // tight natural scatter radius
      1.85  // high threshold so only bright HDR emissives & sun glint bloom
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // Build ALL 5 physically connected islands + 4 ocean promenade bridges in one unified world!
    const campus = buildConnectedCampus(uTime);
    scene.add(campus.group);
    chunkGroupsRef.current.set('campus', campus.group);
    allCollidersRef.current = campus.colliders;
    stageScreenRef.current = campus.stageScreenMesh || null;
    animatedWaterRef.current = campus.animatedWater;
    swayingTreesRef.current = campus.swayingTrees;
    crittersRef.current = campus.critters;
    seatsRef.current = campus.seats;
    heroPropsRef.current = campus.animatedProps || [];

    // Spawn live animated DJ Solaris behind the monumental DJ booth on Solaris Party Mega-Island!
    const partyIsl = CAMPUS_ISLANDS.find((i) => i.type === 'party');
    const djPos = partyIsl ? { x: partyIsl.cx, y: PARTY_STAGE_Y, z: partyIsl.cz - 24.6 } : null;
    const partyBoostUniforms = campus.partyBoostUniforms || [];
    let partyBurstTimer = 0;
    const onPartyBurst = () => { partyBurstTimer = 6.0; };
    window.addEventListener('nw-party-burst', onPartyBurst);
    const djAvatar = djPos
      ? createAvatar({
          socketId: 'npc-dj-solaris',
          userId: 'npc-dj-solaris',
          displayName: 'DJ Solaris',
          profession: 'Request a Song · [E]',
          position: djPos,
          rotation: { x: 0, y: 0, z: 0 },
          animation: 'dance_disco',
          colors: ['#ec4899', '#22d3ee'],
          style: 'developer',
        })
      : null;
    if (djAvatar && djPos) {
      djAvatar.position.set(djPos.x, djPos.y, djPos.z);
      scene.add(djAvatar);
    }

    const store = useStore.getState();
    const manager = new WorldManager({
      onConnectionChange: (connected) => store.setWorldConnected(connected),
      onRegionJoined: (_regionId, region, redirectedFrom) => {
        store.setCurrentRegion(region);
        store.setRoom(region?.id || null);
        if (redirectedFrom) {
          toast({ title: `Directed to ${region.name}`, description: 'Previous area was at capacity.', variant: 'default' });
        } else {
          toast({ title: 'Welcome to The Solarium', description: 'All 5 islands are connected by ocean bridges — walk anywhere!', variant: 'success' });
        }
      },
      onStateChange: (s) => {
        store.setRemoteUsers(s.others as any);
        store.setOnlineCount(s.onlineCount);
        if (s.region) store.setCurrentRegion(s.region);
      },
      onRegionsUpdated: (stats) => {
        if (stats?.regions) store.setRegions(stats.regions);
      },
      onRegionExpanded: ({ region }) => {
        toast({ title: 'New coastal island opened', description: `${region.name} is ready.`, variant: 'success' });
      },
      onChatMessage: (msg) => store.addChatMessage(msg),
      onNotification: (notif) => {
        store.addNotification(notif);
        toast({ title: notif.title, description: notif.body, variant: 'default' });
      },
      onEventUpdated: (ev) => {
        if (ev?.is_live || store.activeEvent?.id === ev?.id) {
          useStore.getState().setActiveEvent(ev);
        }
      },
      onCallInvite: (data) => useStore.getState().setIncomingCall(data),
      onCirclesUpdated: (circles) => {
        const s = useStore.getState();
        s.setCircles(circles);
        const mySock = manager.getSocket()?.id;
        const mine = mySock ? circles.find((c) => c.members?.includes(mySock)) : null;
        s.setActiveCircleId(mine ? mine.id : null);
      },
      onError: (msg) => console.error('[WorldManager]', msg),
    });

    const isFirebaseOnly = token.startsWith('fb:');
    manager.setToken(token, userRef.current);
    // Connect ALWAYS: Realtime Database multiplayer on Firebase Hosting, Socket.IO on localhost!
    manager.connect();

    const sock = manager.getSocket();
    if (sock) {
      // ALWAYS initialize free Firebase WebRTC P2P ProximityVoiceManager as instant fallback
      // if LiveKit Cloud hits quota (HTTP 429) or fails on a user's network!
      const voice = new ProximityVoiceManager(sock, ({ muted, speaking, nearbyCount, connectedPeers, failedPeers }) => {
        if ((window as any).__nwLkConnected) return;
        const s = useStore.getState();
        if (s.muted !== muted) s.setMuted(muted);
        if (s.speaking !== speaking) s.setSpeaking(speaking);
        if (s.nearbyVoiceCount !== nearbyCount) s.setNearbyVoiceCount(nearbyCount);
        window.dispatchEvent(new CustomEvent('nw-voice-stats', { detail: { connectedPeers, failedPeers, nearbyCount } }));
        manager.setVoiceState(muted, speaking);
      });
      voiceRef.current = voice;
      onManagerReady?.(manager, voice);
    } else {
      onManagerReady?.(manager, null);
    }

    if (!isFirebaseOnly) {
      fetch('/api/world/regions', { credentials: 'include' })
        .then((r) => (r.headers.get('content-type')?.includes('application/json') ? r.json() : null))
        .then((d) => d?.regions && useStore.getState().setRegions(d.regions))
        .catch(() => {});

      fetch('/api/events', { credentials: 'include' })
        .then((r) => (r.headers.get('content-type')?.includes('application/json') ? r.json() : null))
        .then((d) => {
          const live = (d?.events || []).find((e: any) => e.is_live);
          if (live) useStore.getState().setActiveEvent(live);
        })
        .catch(() => {});
    }

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      const dpr = getOptimalDPR();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
      renderer.shadowMap.needsUpdate = true;
    };
    const isTyping = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const standUpFromSeat = (seat: SeatSpot) => {
      const fwdX = Math.sin(seat.rotY);
      const fwdZ = Math.cos(seat.rotY);
      const rightX = Math.cos(seat.rotY);
      const rightZ = -Math.sin(seat.rotY);
      const candidates: Array<[number, number]> = [
        [seat.x + fwdX * 0.92, seat.z + fwdZ * 0.92],
        [seat.x + rightX * 1.78, seat.z + rightZ * 1.78],
        [seat.x - rightX * 1.78, seat.z - rightZ * 1.78],
        [seat.x - fwdX * 1.25, seat.z - fwdZ * 1.25],
        [seat.x + fwdX * 2.2, seat.z + fwdZ * 2.2],
      ];
      let ex = seat.x + rightX * 1.85;
      let ez = seat.z + rightZ * 1.85;
      for (const [cx, cz] of candidates) {
        if (!collides(cx, cz, allCollidersRef.current, isHostRef.current)) {
          ex = cx;
          ez = cz;
          break;
        }
      }
      const gy = getGroundHeight(ex, ez);
      activeSeatRef.current = null;
      manager.updatePosition({ x: ex, y: gy, z: ez }, { x: 0, y: seat.rotY, z: 0 }, 'idle');
      return { x: ex, y: gy, z: ez };
    };

    const getSeatSlots = (s: SeatSpot): SeatSpot[] => {
      const lbl = (s.label || '').toLowerCase();
      const isSofa = lbl.includes('sofa');
      const isBench = lbl.includes('bench');
      if (!isSofa && !isBench) return [s];
      const halfSpan = isSofa ? 0.65 : 0.62;
      const rightX = Math.cos(s.rotY);
      const rightZ = -Math.sin(s.rotY);
      return [
        { ...s, id: `${s.id}-l`, x: s.x - rightX * halfSpan, z: s.z - rightZ * halfSpan },
        { ...s, id: `${s.id}-r`, x: s.x + rightX * halfSpan, z: s.z + rightZ * halfSpan },
      ];
    };
    const isSeatOccupied = (slot: SeatSpot, others: any[], mySockId: string): boolean => {
      for (let i = 0; i < others.length; i++) {
        const o = others[i];
        if (!o?.position || o.socketId === mySockId) continue;
        if (Math.abs((o.position.y ?? 0) - slot.y) > 0.9) continue;
        if (Math.hypot((o.position.x ?? 0) - slot.x, (o.position.z ?? 0) - slot.z) < 0.58) {
          return true;
        }
      }
      return false;
    };
    const findBestFreeSeat = (px: number, pz: number, maxDist: number): { free: SeatSpot | null; sawOccupied: boolean } => {
      const st = manager.getState();
      const others = st.others || [];
      const mySockId = st.me?.socketId || 'local-me';
      let bestFree: SeatSpot | null = null;
      let bestD = maxDist;
      let sawOccupied = false;
      for (const base of seatsRef.current) {
        const slots = getSeatSlots(base);
        for (const sl of slots) {
          const d = Math.hypot(sl.x - px, sl.z - pz);
          if (d >= maxDist) continue;
          if (isSeatOccupied(sl, others, mySockId)) {
            sawOccupied = true;
            continue;
          }
          if (d < bestD) {
            bestD = d;
            bestFree = sl;
          }
        }
      }
      return { free: bestFree, sawOccupied };
    };

    const doInteract = (kind: 'primary' | 'hold') => {
      const curPos = manager.getState().position || { x: 0, y: 0, z: 14 };
      if (kind === 'hold') {
        if (heldCritterRef.current) {
          // Gently set down carried pet right in front of player!
          const pet = heldCritterRef.current;
          pet.held = false;
          pet.x = curPos.x;
          pet.z = curPos.z;
          pet.centerX = curPos.x;
          pet.centerZ = curPos.z;
          pet.targetX = curPos.x;
          pet.targetZ = curPos.z;
          pet.homeMinX = curPos.x - 16;
          pet.homeMaxX = curPos.x + 16;
          pet.homeMinZ = curPos.z - 16;
          pet.homeMaxZ = curPos.z + 16;
          pet.baseY = getGroundHeight(curPos.x, curPos.z);
          pet.fleeUntil = 0;
          pet.pauseUntil = 0;
          pet.happyUntil = performance.now() * 0.001 + 2.4;
          heldCritterRef.current = null;
          toast({ title: `Set down ${pet.label}`, description: 'It loves exploring with you!', variant: 'success' });
          return;
        }
        // Pick up nearest land critter within 3.6m!
        let best: AnimatedCritter | null = null;
        let bestD = 3.6;
        for (const c of crittersRef.current) {
          if (c.kind !== 'bunny' && c.kind !== 'pup' && c.kind !== 'duck') continue;
          const d = Math.hypot(c.group.position.x - curPos.x, c.group.position.z - curPos.z);
          if (d < bestD) { bestD = d; best = c; }
        }
        if (best) {
          best.held = true;
          best.fleeUntil = 0;
          best.pauseUntil = 0;
          heldCritterRef.current = best;
          toast({ title: `Holding ${best.label}!`, description: 'Walk anywhere with your friend · Press F to set down.', variant: 'success' });
        }
        return;
      }

      // Primary action [E]: Stand up cleanly OUTSIDE the seat's collider if seated!
      if (activeSeatRef.current) {
        standUpFromSeat(activeSeatRef.current);
        return;
      }
      let bestPet: AnimatedCritter | null = null;
      let bestPetD = 3.6;
      for (const c of crittersRef.current) {
        if (c.kind !== 'bunny' && c.kind !== 'pup' && c.kind !== 'duck') continue;
        const d = Math.hypot(c.group.position.x - curPos.x, c.group.position.z - curPos.z);
        if (d < bestPetD) { bestPetD = d; bestPet = c; }
      }
      if (bestPet) {
        bestPet.happyUntil = performance.now() * 0.001 + 3.8;
        bestPet.fleeUntil = 0;
        bestPet.pauseUntil = 0;
        manager.triggerGesture('wave');
        setTimeout(() => {
          if (manager.getState().animation === 'wave') manager.triggerGesture('idle');
        }, 1800);
        toast({ title: `You petted the ${bestPet.label}! ❤️`, variant: 'success' });
        return;
      }

      const { free: bestSeat, sawOccupied } = findBestFreeSeat(curPos.x, curPos.z, 3.2);
      if (bestSeat) {
        activeSeatRef.current = bestSeat;
        inputRef.current.walkTarget = null;
        manager.updatePosition({ x: bestSeat.x, y: bestSeat.y, z: bestSeat.z }, { x: 0, y: bestSeat.rotY, z: 0 }, 'sit');
        toast({ title: `Sitting on ${bestSeat.label}`, description: 'Press E or move with WASD to stand up.', variant: 'default' });
        return;
      }
      if (sawOccupied) {
        toast({ title: 'Seat is full', description: 'Try another sofa cushion or chair nearby!', variant: 'default' });
        return;
      }

      // Interact with DJ Solaris on Solaris Party Arena to request a YouTube song!
      if (djPos && Math.hypot(djPos.x - curPos.x, djPos.z - curPos.z) <= 8.2) {
        window.dispatchEvent(new CustomEvent('nw-open-dj'));
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      inputRef.current.keys[e.code] = true;
      if (e.code === 'KeyL') {
        if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
        else renderer.domElement.requestPointerLock();
      } else if (e.code === 'KeyE') {
        doInteract('primary');
      } else if (e.code === 'KeyF') {
        doInteract('hold');
      }
    };
    const onInteractEvent = (e: Event) => {
      const kind = (e as CustomEvent<'primary' | 'hold'>).detail;
      if (kind) doInteract(kind);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      inputRef.current.keys[e.code] = false;
    };
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPt = new THREE.Vector3();

    const isWalkablePoint = (x: number, z: number) =>
      isPointOnAnyIsland(x, z, 0.8) || isPointOnAnyBridge(x, z, 0.25);

    // Interactive free-pan, deep-zoom Eagle Eye camera state (watch ANY spot live while standing in one place!)
    const eagle = {
      panX: 0,
      panZ: 0,
      targetPanX: 0,
      targetPanZ: 0,
      zoom: 128,
      targetZoom: 128,
      yaw: 0.65,
      targetYaw: 0.65,
      pitch: 0.92,
      targetPitch: 0.92,
      rotating: false,
    };
    const panEagle = (dxScreen: number, dyScreen: number, scaleMult = 1.0) => {
      const panSpeed = Math.max(0.05, eagle.zoom * 0.00145) * scaleMult;
      const rightX = Math.cos(eagle.yaw);
      const rightZ = -Math.sin(eagle.yaw);
      const fwdX = -Math.sin(eagle.yaw);
      const fwdZ = -Math.cos(eagle.yaw);
      eagle.targetPanX = Math.max(-235, Math.min(235, eagle.targetPanX - dxScreen * panSpeed * rightX + dyScreen * panSpeed * fwdX));
      eagle.targetPanZ = Math.max(-235, Math.min(235, eagle.targetPanZ - dxScreen * panSpeed * rightZ + dyScreen * panSpeed * fwdZ));
    };
    const onEagleFocusEvent = (e: Event) => {
      const tgt = (e as CustomEvent<{ x: number; z: number }>).detail;
      if (!tgt) return;
      eagle.targetPanX = Math.max(-235, Math.min(235, tgt.x));
      eagle.targetPanZ = Math.max(-235, Math.min(235, tgt.z));
      eagle.targetZoom = 46; // Dive right in to watch that person clearly!
    };
    const onEagleRotateEvent = (e: Event) => {
      const deltaYaw = (e as CustomEvent<number>).detail || 0;
      eagle.targetYaw += deltaYaw;
    };
    const onEagleResetEvent = () => {
      eagle.targetPanX = 0;
      eagle.targetPanZ = 0;
      eagle.targetZoom = 128;
      eagle.targetYaw = 0.65;
      eagle.targetPitch = 0.92;
    };
    const onContextMenu = (e: MouseEvent) => {
      if (cameraModeRef.current === 'aerial') e.preventDefault();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (cameraModeRef.current === 'aerial' && (e.button === 2 || (e.button === 0 && e.shiftKey))) {
        eagle.rotating = true;
        inputRef.current.dragging = true;
        inputRef.current.lastX = e.clientX;
        inputRef.current.lastY = e.clientY;
        return;
      }
      if (e.button !== 0) return;
      eagle.rotating = false;
      inputRef.current.dragging = true;
      inputRef.current.downX = e.clientX;
      inputRef.current.downY = e.clientY;
      inputRef.current.downTime = performance.now();
      inputRef.current.lastX = e.clientX;
      inputRef.current.lastY = e.clientY;
    };
    const onMouseUp = (e: MouseEvent) => {
      const inp = inputRef.current;
      const moved = Math.hypot(e.clientX - inp.downX, e.clientY - inp.downY);
      const held = performance.now() - inp.downTime;
      inp.dragging = false;
      eagle.rotating = false;

      // Short left-click on floor = smooth click-to-walk destination!
      if (!inp.pointerLocked && cameraModeRef.current === 'follow' && e.button === 0 && moved < 5 && held < 300) {
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);
        const curY = manager.getState().position?.y || 0;
        groundPlane.constant = -curY;
        if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
          if (isWalkablePoint(hitPt.x, hitPt.z) && !collides(hitPt.x, hitPt.z, allCollidersRef.current, isHostRef.current)) {
            inp.walkTarget = { x: hitPt.x, z: hitPt.z };
            destRing.position.set(hitPt.x, getGroundHeight(hitPt.x, hitPt.z) + 0.06, hitPt.z);
            destRingMat.opacity = 0.85;
          }
        }
      }
    };
    const onDblClick = () => {
      if (cameraModeRef.current === 'aerial') {
        onEagleResetEvent();
        return;
      }
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      else renderer.domElement.requestPointerLock();
    };
    const onMouseMove = (e: MouseEvent) => {
      const inp = inputRef.current;
      if (inp.pointerLocked) {
        inp.targetYaw -= e.movementX * 0.0028;
        inp.targetPitch = Math.max(-0.04, Math.min(1.08, inp.targetPitch + e.movementY * 0.0022));
        inp.lastOrbitMs = performance.now();
      } else if (inp.dragging) {
        const dx = e.clientX - inp.lastX;
        const dy = e.clientY - inp.lastY;
        inp.lastX = e.clientX;
        inp.lastY = e.clientY;
        if (cameraModeRef.current === 'aerial') {
          if (eagle.rotating) {
            eagle.targetYaw -= dx * 0.0055;
            eagle.targetPitch = Math.max(0.45, Math.min(1.42, eagle.targetPitch + dy * 0.0042));
          } else {
            panEagle(dx, dy, 1.0);
          }
          return;
        }
        if (Math.hypot(dx, dy) > 0.5) {
          inp.targetYaw -= dx * 0.0055;
          inp.targetPitch = Math.max(-0.04, Math.min(1.08, inp.targetPitch + dy * 0.004));
          inp.lastOrbitMs = performance.now();
        }
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (cameraModeRef.current === 'aerial') {
        // Prevent browser back/forward swipe and webpage zoom when manipulating Eagle View on trackpad
        e.preventDefault();
        // Normalize Firefox/Windows line-mode or page-mode wheel deltas to pixels
        const modeScale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1;
        const dx = e.deltaX * modeScale;
        const dy = e.deltaY * modeScale;
        if (e.ctrlKey) {
          // Trackpad pinch-to-zoom
          eagle.targetZoom = Math.max(20, Math.min(230, eagle.targetZoom + dy * 0.55));
          return;
        }
        if (e.shiftKey || e.altKey) {
          // Shift/Alt + two-finger swipe: free rotate & tilt
          const yawDelta = Math.abs(dx) > 0.2 ? dx : dy;
          eagle.targetYaw -= Math.max(-0.24, Math.min(0.24, yawDelta * 0.0085));
          if (Math.abs(dx) > 0.2) {
            eagle.targetPitch = Math.max(0.45, Math.min(1.42, eagle.targetPitch + dy * 0.004));
          }
          return;
        }
        // Forgiving two-finger horizontal swipe detection so diagonal wobbles STILL rotate smoothly!
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        if (absX > 0.25 && absX >= absY * 0.45) {
          eagle.targetYaw -= Math.max(-0.22, Math.min(0.22, dx * 0.0085));
        }
        if (absY > 0.25 && absY > absX * 0.85) {
          eagle.targetZoom = Math.max(20, Math.min(230, eagle.targetZoom + dy * 0.14));
        }
        return;
      }
      // On MacBook trackpads, 2-finger pinch sends wheel events with ctrlKey=true — prevent webpage zoom!
      if (e.ctrlKey) {
        e.preventDefault();
        inputRef.current.targetDistance = Math.max(2.6, Math.min(22, inputRef.current.targetDistance + e.deltaY * 0.045));
        return;
      }
      inputRef.current.targetDistance = Math.max(2.6, Math.min(22, inputRef.current.targetDistance + e.deltaY * 0.008));
    };

    // Full native mobile touch controls: 1-finger drag to orbit, tap to walk, 2-finger pinch to zoom!
    let touchOrbitId: number | null = null;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchLastX = 0;
    let touchLastY = 0;
    let touchStartTime = 0;
    let pinchPrevDist = 0;
    let pinchPrevAngle = 0;
    const joystick = { x: 0, y: 0, active: false };
    const onJoystickEvent = (e: Event) => {
      const d = (e as CustomEvent<{ x: number; y: number; active: boolean }>).detail;
      if (!d) return;
      joystick.x = Math.max(-1, Math.min(1, d.x || 0));
      joystick.y = Math.max(-1, Math.min(1, d.y || 0));
      joystick.active = Boolean(d.active);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        const t = e.touches[0];
        touchOrbitId = t.identifier;
        touchStartX = touchLastX = t.clientX;
        touchStartY = touchLastY = t.clientY;
        touchStartTime = performance.now();
        pinchPrevDist = 0;
      } else if (e.touches.length >= 2) {
        touchOrbitId = null;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchPrevDist = Math.hypot(dx, dy);
        pinchPrevAngle = Math.atan2(dy, dx);
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      const inp = inputRef.current;
      if (e.touches.length >= 2) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        if (pinchPrevDist > 0) {
          if (cameraModeRef.current === 'aerial') {
            const delta = (pinchPrevDist - dist) * 0.5;
            eagle.targetZoom = Math.max(20, Math.min(230, eagle.targetZoom + delta));
            let angleDiff = angle - pinchPrevAngle;
            if (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            if (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            eagle.targetYaw -= angleDiff;
          } else {
            const delta = (pinchPrevDist - dist) * 0.045;
            inp.targetDistance = Math.max(2.6, Math.min(22, inp.targetDistance + delta));
          }
        }
        pinchPrevDist = dist;
        pinchPrevAngle = angle;
        return;
      }
      if (e.touches.length === 1 && touchOrbitId !== null) {
        const t = e.touches[0];
        if (t.identifier !== touchOrbitId) return;
        const dx = t.clientX - touchLastX;
        const dy = t.clientY - touchLastY;
        touchLastX = t.clientX;
        touchLastY = t.clientY;
        if (Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY) > 6) {
          e.preventDefault();
          if (cameraModeRef.current === 'aerial') {
            panEagle(dx, dy, 1.15);
          } else {
            inp.targetYaw -= dx * 0.0072;
            inp.targetPitch = Math.max(-0.04, Math.min(1.08, inp.targetPitch + dy * 0.0052));
            inp.lastOrbitMs = performance.now();
          }
        }
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchPrevDist = 0;
      if (touchOrbitId !== null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        if (t.identifier === touchOrbitId) {
          const moved = Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY);
          const held = performance.now() - touchStartTime;
          touchOrbitId = null;
          if (cameraModeRef.current === 'follow' && moved < 10 && held < 260) {
            const rect = renderer.domElement.getBoundingClientRect();
            ndc.x = ((t.clientX - rect.left) / rect.width) * 2 - 1;
            ndc.y = -((t.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(ndc, camera);
            const curY = manager.getState().position?.y || 0;
            groundPlane.constant = -curY;
            if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
              if (isWalkablePoint(hitPt.x, hitPt.z) && !collides(hitPt.x, hitPt.z, allCollidersRef.current, isHostRef.current)) {
                inputRef.current.walkTarget = { x: hitPt.x, z: hitPt.z };
                destRing.position.set(hitPt.x, getGroundHeight(hitPt.x, hitPt.z) + 0.06, hitPt.z);
                destRingMat.opacity = 0.85;
              }
            }
          }
        }
      }
    };
    const onZoomEvent = (e: Event) => {
      const delta = (e as CustomEvent<number>).detail || 0;
      if (cameraModeRef.current === 'aerial') {
        eagle.targetZoom = Math.max(20, Math.min(230, eagle.targetZoom + delta * 14));
      } else {
        inputRef.current.targetDistance = Math.max(2.6, Math.min(22, inputRef.current.targetDistance + delta));
      }
    };
    const onLockChange = () => {
      inputRef.current.pointerLocked = document.pointerLockElement === renderer.domElement;
      window.dispatchEvent(new CustomEvent('nw-pointerlock', { detail: inputRef.current.pointerLocked }));
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      toast({
        title: 'Graphics context interrupted',
        description: 'Restoring the 3D world automatically…',
        variant: 'default',
      });
    };
    const onContextRestored = () => {
      // Rebuild textures/shaders cleanly after Intel/GPU driver context loss
      renderer.shadowMap.needsUpdate = true;
      window.location.reload();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('nw-zoom', onZoomEvent);
    const onTeleportEvent = (e: Event) => {
      const tgt = (e as CustomEvent<{ x: number; z: number }>).detail;
      if (!tgt) return;
      activeSeatRef.current = null;
      inputRef.current.walkTarget = null;
      const gy = getGroundHeight(tgt.x, tgt.z);
      manager.updatePosition({ x: tgt.x, y: gy, z: tgt.z }, { x: 0, y: Math.PI, z: 0 }, 'idle');
    };
    const powerVFX = new PowerVFXManager(scene);
    const celebrationRig = buildCelebrationTheme();
    const clueBeacon = buildTreasureHuntBeacon();
    const fireworksRig = buildIslandFireworks();
    scene.add(celebrationRig.group);
    scene.add(clueBeacon.group);
    scene.add(fireworksRig.group);
    const onSetActiveClue = (e: Event) => {
      clueBeacon.setActiveClue((e as CustomEvent<any>).detail || null);
    };
    const onLaunchFireworksEv = (e: Event) => {
      const d = (e as CustomEvent<{ centerX: number; centerZ: number; half: number }>).detail;
      if (d) fireworksRig.launchAroundIsland(d.centerX, d.centerZ, d.half);
    };
    const onFireworkSalvoEv = () => {
      fireworksRig.launchCelebrationSalvo();
    };
    window.addEventListener('nw-set-active-clue', onSetActiveClue);
    window.addEventListener('nw-launch-fireworks', onLaunchFireworksEv);
    window.addEventListener('nw-firework-salvo', onFireworkSalvoEv);
    const _ownerPosTmp = new THREE.Vector3();
    const _domSkyCol = new THREE.Color();
    const _domFogCol = new THREE.Color();
    let domainMix = 0.0;
    const onDomainsUpdated = (e: Event) => {
      const list = (e as CustomEvent<ActiveDomainInfo[]>).detail || [];
      powerVFX.syncDomains(Array.isArray(list) ? list : []);
    };
    window.addEventListener('nw-domains-updated', onDomainsUpdated);
    const onPowerActionEvent = (e: Event) => {
      const detail = (e as CustomEvent<{
        powerId: string;
        x?: number;
        y?: number;
        z?: number;
        yaw?: number;
        socketId?: string;
        fromName?: string;
        isLocal?: boolean;
      }>).detail;
      if (!detail?.powerId) return;
      const entry = findCharacterPower(detail.powerId);
      if (!entry) return;
      const { power } = entry;
      const stNow = manager.getState();
      const ox = detail.x ?? stNow.position.x;
      const oy = detail.y ?? stNow.position.y;
      const oz = detail.z ?? stNow.position.z;
      const oyaw = detail.yaw ?? stNow.rotation.y;
      powerVFX.spawn(power, new THREE.Vector3(ox, oy, oz), oyaw, detail.socketId);

      const impact = classifyPowerImpact(power);
      const myPosNow = stNow.position || { x: 0, y: 0, z: 14 };
      const nowMs = performance.now();

      // Instant zero-latency visual hit reactions on nearby OTHER avatars & DJ Solaris!
      const casterSock = detail.socketId || (detail.isLocal ? stNow.me?.socketId || 'local-me' : '');
      avatarMeshesRef.current.forEach((m, sid) => {
        if (sid === casterSock) return;
        const d = Math.hypot(m.position.x - ox, m.position.z - oz);
        if (d <= impact.radius) {
          applyVisualStatusToMesh(m, impact.kind, power.color, impact.durationMs);
        }
      });
      if (djAvatar && djPos) {
        const dDj = Math.hypot(djPos.x - ox, djPos.z - oz);
        if (dDj <= impact.radius) {
          applyVisualStatusToMesh(djAvatar, impact.kind, power.color, impact.durationMs);
        }
      }

      // Real-time physical GAME EFFECT on the local player when struck by another player's power!
      if (!detail.isLocal && !activeSeatRef.current) {
        const dx = myPosNow.x - ox;
        const dz = myPosNow.z - oz;
        const dist = Math.hypot(dx, dz);
        if (dist <= impact.radius) {
          combat.shakeMag = Math.max(combat.shakeMag, impact.shake * Math.max(0.35, 1 - dist / (impact.radius + 4)));
          const myMesh = stNow.me?.socketId ? avatarMeshesRef.current.get(stNow.me.socketId) : avatarMeshesRef.current.get('local-me');
          if (myMesh) applyVisualStatusToMesh(myMesh, impact.kind, power.color, impact.durationMs);

          if (nowMs >= combat.immuneUntil) {
            const nx = dist > 0.05 ? dx / dist : Math.sin(oyaw);
            const nz = dist > 0.05 ? dz / dist : Math.cos(oyaw);
            if (impact.kind === 'knockback' || impact.kind === 'domain_slam') {
              const falloff = Math.max(0.45, 1 - dist / (impact.radius + 2));
              combat.vx += nx * impact.force * falloff;
              combat.vz += nz * impact.force * falloff;
              combat.vy = Math.max(combat.vy, impact.upForce * falloff);
              combat.immuneUntil = nowMs + 850;
            } else if (impact.kind === 'pull') {
              combat.vx += -nx * impact.force;
              combat.vz += -nz * impact.force;
              combat.vy = Math.max(combat.vy, impact.upForce);
              combat.immuneUntil = nowMs + 750;
            } else if (impact.kind === 'freeze') {
              combat.frozenUntil = Math.max(combat.frozenUntil, nowMs + impact.durationMs);
              combat.immuneUntil = nowMs + 1000;
            } else if (impact.kind === 'stun') {
              combat.stunnedUntil = Math.max(combat.stunnedUntil, nowMs + impact.durationMs);
              combat.immuneUntil = nowMs + 950;
            } else if (impact.kind === 'bounce') {
              combat.vx += nx * impact.force * 0.6;
              combat.vz += nz * impact.force * 0.6;
              combat.vy = Math.max(combat.vy, impact.upForce);
              combat.immuneUntil = nowMs + 700;
            }
            const who = detail.fromName || 'A player';
            toast({
              title: `${power.icon} ${who} · ${power.label}!`,
              description: `You were ${impact.verb} their power!`,
              variant: 'default',
            });
          }
        }
      } else if (detail.isLocal) {
        // Punchy self camera recoil when casting big attacks / ultimates!
        combat.shakeMag = Math.max(combat.shakeMag, impact.shake * 0.45);
      }

      // Real forward spatial teleport for warp powers (Gojo Limitless Warp, Jinwoo Shadow Exchange, Spider-Man Web Zip, Toji Dash, Messi Dribble!)
      if (detail.isLocal && power.teleportMeters) {
        const dist = power.teleportMeters;
        let destX = ox + Math.sin(oyaw) * dist;
        let destZ = oz + Math.cos(oyaw) * dist;
        let foundSafe = false;
        for (let step = 1.0; step >= 0.25; step -= 0.15) {
          const tx = ox + Math.sin(oyaw) * dist * step;
          const tz = oz + Math.cos(oyaw) * dist * step;
          if (
            (isPointOnAnyIsland(tx, tz, 0.4) || isPointOnAnyBridge(tx, tz, 0.3)) &&
            !collides(tx, tz, allCollidersRef.current, isHostRef.current)
          ) {
            destX = tx;
            destZ = tz;
            foundSafe = true;
            break;
          }
        }
        if (foundSafe) {
          activeSeatRef.current = null;
          inputRef.current.walkTarget = null;
          const gy = getGroundHeight(destX, destZ);
          manager.updatePosition({ x: destX, y: gy, z: destZ }, { x: 0, y: oyaw, z: 0 }, power.anim);
          powerVFX.spawn(power, new THREE.Vector3(destX, gy, destZ), oyaw, detail.socketId);
        }
      }
    };
    window.addEventListener('nw-interact', onInteractEvent);
    window.addEventListener('nw-teleport', onTeleportEvent);
    window.addEventListener('nw-power-action', onPowerActionEvent);
    window.addEventListener('nw-joystick', onJoystickEvent);
    window.addEventListener('nw-eagle-focus', onEagleFocusEvent);
    window.addEventListener('nw-eagle-rotate', onEagleRotateEvent);
    window.addEventListener('nw-eagle-reset', onEagleResetEvent);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    renderer.domElement.addEventListener('dblclick', onDblClick);
    renderer.domElement.addEventListener('touchstart', onTouchStart, { passive: true });
    renderer.domElement.addEventListener('touchmove', onTouchMove, { passive: false });
    renderer.domElement.addEventListener('touchend', onTouchEnd, { passive: true });
    renderer.domElement.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    renderer.domElement.style.overscrollBehavior = 'none';
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('pointerlockchange', onLockChange);

    let last = performance.now();
    let voiceTick = 0;
    let lastShadowUpdateMs = 0;
    let lastSunGridX = NaN;
    let lastSunGridZ = NaN;
    let lastSentX = NaN;
    let lastSentY = NaN;
    let lastSentZ = NaN;
    let lastSentYaw = NaN;
    let lastSentAnim = '';
    const startMs = last;

    function loop(now: number) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const elapsed = now * 0.001;
      const runAge = (now - startMs) * 0.001;

      // Animate calm Gerstner waves, caustics, GPU particles, breeze, interactive animals & pond koi fish
      uTime.value = elapsed;
      const curForPets = manager.getState();
      const petPos = curForPets.position || { x: 0, y: 0, z: 14 };
      const petRunning = Boolean(inputRef.current.keys['ShiftLeft'] || inputRef.current.keys['ShiftRight']);
      updateGardenLife(crittersRef.current, elapsed, dt, petPos, curForPets.rotation?.y ?? Math.PI, petRunning);
      // Pure GPU shader particles animate automatically via uTime — zero CPU loop!
      // Synced Party Island song clock & musical beat envelope (shared across DJ Solaris, dancers, LEDs & lights!)
      const partySong = (window as any).__nwPartySong as { videoId: string | null; startedAt: number } | undefined;
      const activeSongId = partySong?.videoId || null;
      const songStartedAt = partySong?.startedAt || 0;
      const songElapsed = songStartedAt > 0 ? Math.max(0, (Date.now() - songStartedAt) / 1000) : elapsed;
      const { bpm: songBpm } = getSongDanceProfile(activeSongId);
      const songBeatPhase = songElapsed * (songBpm / 60);
      const beatPulse = Math.pow(Math.abs(Math.sin(songBeatPhase * Math.PI)), 3.2);

      // Distance-gate Party Island dynamic PointLights & CPU prop loops (zero visual loss: 100% active within 125m!)
      const partyDistSq = partyIsl
        ? (petPos.x - partyIsl.cx) * (petPos.x - partyIsl.cx) + (petPos.z - partyIsl.cz) * (petPos.z - partyIsl.cz)
        : Infinity;
      const partyNear = partyDistSq < 125 * 125;
      const partyAnimNear = partyDistSq < 185 * 185;

      // Animate DJ Solaris only when near Party Island (saves CPU rig updates everywhere else!)
      if (djAvatar && djPos && partyNear) {
        updateAvatar(djAvatar, {
          position: djPos,
          rotation: { x: 0, y: Math.sin(songBeatPhase * 0.5) * 0.34, z: 0 },
          animation: getSongSyncedDanceMove(activeSongId, songElapsed, 0),
          style: 'developer',
        });
      }

      // Distance-gate tree breeze sway (beyond 95m sway is < 0.3px)
      const swayRangeSq = 95 * 95;
      for (const tree of swayingTreesRef.current) {
        const tdx = tree.position.x - petPos.x;
        const tdz = tree.position.z - petPos.z;
        if (tdx * tdx + tdz * tdz > swayRangeSq) continue;
        const ph = tree.userData?.phase || 0;
        tree.rotation.z = Math.sin(elapsed * 0.85 + ph) * 0.018;
      }
      // Smoothly boost fireworks, confetti & stage LED intensity during user-triggered Burst FX!
      if (partyBurstTimer > 0) partyBurstTimer = Math.max(0, partyBurstTimer - dt);
      const targetBoost = partyBurstTimer > 0 ? 2.1 : 1.0;
      for (const bu of partyBoostUniforms) {
        bu.value = THREE.MathUtils.lerp(bu.value, targetBoost, 1 - Math.exp(-4.5 * dt));
      }

      // Animate hero sculptures & Party Island festival rigs (skip distant CPU updates when > 185m away)
      for (const hp of heroPropsRef.current) {
        if (hp.kind === 'concertLight') {
          const pl = hp.obj as THREE.PointLight;
          if (pl.visible !== partyNear) pl.visible = partyNear;
          if (partyNear) {
            const ph = hp.phase || 0;
            const wave = Math.sin(songBeatPhase * Math.PI + ph) * 0.5 + 0.5;
            pl.intensity = (14 + (wave * 0.55 + beatPulse * 0.45) * (hp.amp ?? 24)) * (0.35 + 1.45 * partyNightMix);
          }
          continue;
        }
        if ((hp.kind === 'partyTile' || hp.kind === 'spark') && !partyAnimNear) continue;
        const ph = hp.phase || 0;
        if (hp.kind === 'spin') {
          if (hp.axis === 'x') hp.obj.rotation.x += hp.speed * dt;
          else if (hp.axis === 'z') hp.obj.rotation.z += hp.speed * dt;
          else hp.obj.rotation.y += hp.speed * dt;
        } else if (hp.kind === 'bob') {
          hp.obj.position.y = (hp.baseY ?? 0) + Math.sin(elapsed * hp.speed + ph) * (hp.amp ?? 0.25);
        } else if (hp.kind === 'pulse') {
          const s = 1 + Math.sin(elapsed * hp.speed + ph) * (hp.amp ?? 0.08);
          hp.obj.scale.setScalar(s);
        } else if (hp.kind === 'sweep') {
          hp.obj.rotation.z = Math.sin(elapsed * hp.speed + ph) * (hp.amp ?? 0.6);
          hp.obj.rotation.x = Math.cos(elapsed * hp.speed * 0.72 + ph) * (hp.amp ?? 0.45);
        } else if (hp.kind === 'partyTile') {
          const m = (hp.obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (m && m.emissiveIntensity !== undefined) {
            const wave = Math.sin(songBeatPhase * Math.PI + ph) * 0.5 + 0.5;
            m.emissiveIntensity = 0.72 + (wave * 0.5 + beatPulse * 0.5) * 2.55;
          }
        } else if (hp.kind === 'spark') {
          const cycle = (elapsed * hp.speed * 0.4 + ph) % 1;
          hp.obj.position.y = (hp.baseY ?? 1.0) + cycle * (hp.amp ?? 4.8);
          const sc = (1 - cycle) * 1.15;
          hp.obj.scale.setScalar(Math.max(0.05, sc));
        }
      }
      for (const w of animatedWaterRef.current) {
        w.position.y = (w.geometry.type === 'CircleGeometry' ? 0.43 : 0.26) + Math.sin(elapsed * 1.4) * 0.008;
      }

      const inp = inputRef.current;
      const { keys } = inp;
      const running = keys['ShiftLeft'] || keys['ShiftRight'];
      const curState = manager.getState();
      const pos: WorldPosition = { ...(curState.position || { x: 0, y: 0, z: 14 }) };
      let rotY = curState.rotation?.y ?? Math.PI;
      let anim = curState.animation || 'idle';

      // In Eagle View, WASD / Arrow keys pan the eagle camera across the world while your avatar stays still!
      const inEagleMode = cameraModeRef.current === 'aerial';
      const joyMag = !inEagleMode && joystick.active ? Math.hypot(joystick.x, joystick.y) : 0;
      const useJoy = joyMag > 0.14;
      const keyFwd = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
      const keySide = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
      if (inEagleMode && (keyFwd !== 0 || keySide !== 0)) {
        panEagle(keySide * 480 * dt, keyFwd * 480 * dt, 1.0);
      }
      if (inEagleMode) {
        const rotKey = (keys['KeyQ'] ? 1 : 0) - (keys['KeyE'] ? 1 : 0);
        if (rotKey !== 0) eagle.targetYaw += rotKey * 1.55 * dt;
      }
      const forwardIn = inEagleMode ? 0 : keyFwd;
      const turnIn = inEagleMode ? 0 : keySide;
      const manualInput = forwardIn !== 0 || turnIn !== 0 || useJoy;
      if (manualInput) {
        inp.walkTarget = null;
        if (activeSeatRef.current) {
          const out = standUpFromSeat(activeSeatRef.current);
          pos.x = out.x;
          pos.y = out.y;
          pos.z = out.z;
        }
      }

      let movingNow = false;
      const speedMult = now < combat.frozenUntil ? 0.18 : now < combat.stunnedUntil ? 0.14 : 1.0;
      const speed = (running ? RUN_SPEED : MOVE_SPEED) * speedMult * dt;
      const limit = 210;
      const trappedDomain = powerVFX.getAtmosphereForPosition(pos);
      const canStepTo = (x: number, z: number) => {
        // Real anime Domain Expansion barrier: trapped players CANNOT leave until caster releases!
        if (trappedDomain) {
          const dd = Math.hypot(x - trappedDomain.center.x, z - trappedDomain.center.z);
          if (dd > trappedDomain.radius - 1.1) return false;
        }
        return (
          (isPointOnAnyIsland(x, z, 0.35) || isPointOnAnyBridge(x, z, 0.3)) &&
          !collides(x, z, allCollidersRef.current, isHostRef.current)
        );
      };

      // Solid avatar-to-avatar separation helper so characters NEVER walk through or merge into each other!
      const mySock = curState.me?.socketId || 'local-me';
      const applyAvatarSeparation = () => {
        if (activeSeatRef.current) return;
        const others = curState.others || [];
        for (let iter = 0; iter < 2; iter++) {
          for (let i = 0; i < others.length; i++) {
            const o = others[i];
            if (!o?.position || o.socketId === mySock) continue;
            if (Math.abs(o.position.y - pos.y) > 1.8) continue;
            let dx = pos.x - o.position.x;
            let dz = pos.z - o.position.z;
            let d = Math.hypot(dx, dz);
            if (d < AVATAR_MIN_SEP) {
              if (d < 0.001) {
                const ang = (i * 2.3999) % (Math.PI * 2);
                dx = Math.cos(ang);
                dz = Math.sin(ang);
                d = 1;
              }
              const push = (AVATAR_MIN_SEP - d) * 0.65;
              const nx = pos.x + (dx / d) * push;
              const nz = pos.z + (dz / d) * push;
              if (canStepTo(nx, pos.z)) pos.x = nx;
              if (canStepTo(pos.x, nz)) pos.z = nz;
            }
          }
          if (djPos && Math.abs(djPos.y - pos.y) < 1.8) {
            let dx = pos.x - djPos.x;
            let dz = pos.z - djPos.z;
            let d = Math.hypot(dx, dz);
            if (d < AVATAR_MIN_SEP) {
              if (d < 0.001) { dx = 0; dz = 1; d = 1; }
              const push = AVATAR_MIN_SEP - d;
              const nx = pos.x + (dx / d) * push;
              const nz = pos.z + (dz / d) * push;
              if (canStepTo(nx, pos.z)) pos.x = nx;
              if (canStepTo(pos.x, nz)) pos.z = nz;
            }
          }
        }
      };

      // Integrate real-time knockback velocity, pull, and vertical launch arc (clamped safely on islands/bridges!)
      if (!activeSeatRef.current) {
        if (Math.abs(combat.vx) > 0.08 || Math.abs(combat.vz) > 0.08) {
          const kCandX = Math.max(-limit, Math.min(limit, pos.x + combat.vx * dt));
          const kCandZ = Math.max(-limit, Math.min(limit, pos.z + combat.vz * dt));
          if (canStepTo(kCandX, pos.z)) pos.x = kCandX;
          else combat.vx *= -0.2;
          if (canStepTo(pos.x, kCandZ)) pos.z = kCandZ;
          else combat.vz *= -0.2;
          const damp = Math.exp(-5.5 * dt);
          combat.vx *= damp;
          combat.vz *= damp;
          movingNow = true;
        } else {
          combat.vx = 0;
          combat.vz = 0;
        }
        if (combat.airY > 0 || combat.vy > 0) {
          combat.airY += combat.vy * dt;
          combat.vy -= 18.5 * dt;
          if (combat.airY <= 0) {
            combat.airY = 0;
            combat.vy = 0;
          }
        }
      }

      if (useJoy) {
        // Camera-relative mobile thumbstick movement (push far to run smoothly!)
        const joyRun = joyMag > 0.85;
        const jSpeed = (joyRun ? RUN_SPEED : MOVE_SPEED) * Math.min(1, joyMag) * speedMult * dt;
        const camFwdYaw = inp.yaw + Math.PI;
        const fwdX = Math.sin(camFwdYaw);
        const fwdZ = Math.cos(camFwdYaw);
        const rightX = -Math.cos(camFwdYaw);
        const rightZ = Math.sin(camFwdYaw);
        const wx = fwdX * joystick.y + rightX * joystick.x;
        const wz = fwdZ * joystick.y + rightZ * joystick.x;
        const wLen = Math.hypot(wx, wz) || 1;
        const nx = wx / wLen;
        const nz = wz / wLen;
        const candX = Math.max(-limit, Math.min(limit, pos.x + nx * jSpeed));
        const candZ = Math.max(-limit, Math.min(limit, pos.z + nz * jSpeed));
        if (canStepTo(candX, pos.z)) pos.x = candX;
        if (canStepTo(pos.x, candZ)) pos.z = candZ;
        const targetRot = Math.atan2(nx, nz);
        let diff = targetRot - rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rotY += diff * (1 - Math.exp(-12 * dt));
        anim = joyRun ? 'run' : 'walk';
        movingNow = true;
      } else if (manualInput) {
        if (turnIn !== 0) {
          rotY += turnIn * TURN_SPEED * dt;
        }
        if (forwardIn !== 0) {
          const fx = Math.sin(rotY) * forwardIn;
          const fz = Math.cos(rotY) * forwardIn;
          const candX = Math.max(-limit, Math.min(limit, pos.x + fx * speed));
          const candZ = Math.max(-limit, Math.min(limit, pos.z + fz * speed));
          if (canStepTo(candX, pos.z)) pos.x = candX;
          if (canStepTo(pos.x, candZ)) pos.z = candZ;
          anim = running ? 'run' : 'walk';
          movingNow = true;
        } else if (anim === 'walk' || anim === 'run') {
          anim = 'idle';
        }
      } else if (inp.walkTarget) {
        const dx = inp.walkTarget.x - pos.x;
        const dz = inp.walkTarget.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.35) {
          inp.walkTarget = null;
          anim = 'idle';
        } else {
          const autoRun = running || dist > 11.0;
          const step = Math.min(dist, (autoRun ? RUN_SPEED : MOVE_SPEED) * dt);
          const nx = dx / dist;
          const nz = dz / dist;
          const candX = Math.max(-limit, Math.min(limit, pos.x + nx * step));
          const candZ = Math.max(-limit, Math.min(limit, pos.z + nz * step));
          const movedX = canStepTo(candX, pos.z);
          const movedZ = canStepTo(pos.x, candZ);
          if (movedX) pos.x = candX;
          if (movedZ) pos.z = candZ;
          if (!movedX && !movedZ) {
            inp.walkTarget = null;
            anim = 'idle';
          } else {
            const targetRot = Math.atan2(nx, nz);
            let diff = targetRot - rotY;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            rotY += diff * (1 - Math.exp(-12 * dt));
            anim = autoRun ? 'run' : 'walk';
            movingNow = true;
          }
        }
      } else if (anim === 'walk' || anim === 'run') {
        anim = 'idle';
      }

      // Push cleanly apart from other avatars & DJ Solaris + gently resolve any static box overlap (e.g. streamed GLB column!)
      applyAvatarSeparation();
      if (!activeSeatRef.current) {
        const boxes = allCollidersRef.current;
        for (let i = 0; i < boxes.length; i++) {
          const b = boxes[i];
          if (b.hostOnly && isHostRef.current) continue;
          if (
            pos.x + AVATAR_RADIUS > b.minX &&
            pos.x - AVATAR_RADIUS < b.maxX &&
            pos.z + AVATAR_RADIUS > b.minZ &&
            pos.z - AVATAR_RADIUS < b.maxZ
          ) {
            const dL = pos.x + AVATAR_RADIUS - b.minX;
            const dR = b.maxX - (pos.x - AVATAR_RADIUS);
            const dT = pos.z + AVATAR_RADIUS - b.minZ;
            const dB = b.maxZ - (pos.z - AVATAR_RADIUS);
            const m = Math.min(dL, dR, dT, dB);
            if (m === dL) pos.x -= dL + 0.02;
            else if (m === dR) pos.x += dR + 0.02;
            else if (m === dT) pos.z -= dT + 0.02;
            else pos.z += dB + 0.02;
          }
        }
      }

      // Snap cleanly onto active chair/sofa/bench if seated!
      if (activeSeatRef.current) {
        pos.x = activeSeatRef.current.x;
        pos.y = activeSeatRef.current.y;
        pos.z = activeSeatRef.current.z;
        rotY = activeSeatRef.current.rotY;
        anim = 'sit';
      } else {
        // Unified elevation sampling across all 13 islands & elevated plinths + vertical knockback/bounce hop!
        const groundY = getGroundHeight(pos.x, pos.z) + combat.airY;
        pos.y = combat.airY > 0.01 ? groundY : THREE.MathUtils.lerp(pos.y, groundY, 1 - Math.exp(-14 * dt));
      }

      // Emit crisp floating interaction prompt for nearby Chair/Sofa/Bench or cute Animal (zero render spam!)
      if (voiceTick % 8 === 0) {
        let prompt: { kind: 'seat' | 'pet' | 'holding' | 'seated'; label: string } | null = null;
        if (activeSeatRef.current) {
          prompt = { kind: 'seated', label: `Stand up from ${activeSeatRef.current.label}` };
        } else if (heldCritterRef.current) {
          prompt = { kind: 'holding', label: `Set down ${heldCritterRef.current.label}` };
        } else {
          let nearPet: AnimatedCritter | null = null;
          let nearPetD = 3.5;
          for (const c of crittersRef.current) {
            if (c.kind !== 'bunny' && c.kind !== 'pup' && c.kind !== 'duck') continue;
            const d = Math.hypot(c.group.position.x - pos.x, c.group.position.z - pos.z);
            if (d < nearPetD) { nearPetD = d; nearPet = c; }
          }
          if (nearPet) {
            prompt = { kind: 'pet', label: nearPet.label };
          } else {
            const { free: nearSeat } = findBestFreeSeat(pos.x, pos.z, 3.0);
            if (nearSeat) prompt = { kind: 'seat', label: nearSeat.label };
            else if (djPos && Math.hypot(djPos.x - pos.x, djPos.z - pos.z) <= 8.2) {
              prompt = { kind: 'dj' as any, label: 'Request Song · DJ Solaris' };
            }
          }
        }
        const sig = prompt ? `${prompt.kind}:${prompt.label}` : '';
        if (sig !== promptSigRef.current) {
          promptSigRef.current = sig;
          window.dispatchEvent(new CustomEvent('nw-prompt', { detail: prompt }));
        }
      }

      // Keep crisp self ground ring beneath player & animate click-to-walk target ring
      selfRing.position.set(pos.x, pos.y + 0.05, pos.z);
      if (inp.walkTarget) {
        const pulse = 1.0 + Math.sin(elapsed * 5.0) * 0.14;
        destRing.scale.set(pulse, 1, pulse);
        destRingMat.opacity = THREE.MathUtils.lerp(destRingMat.opacity, 0.8, 1 - Math.exp(-8 * dt));
      } else {
        destRingMat.opacity = THREE.MathUtils.lerp(destRingMat.opacity, 0.0, 1 - Math.exp(-10 * dt));
      }

      // Snap sun shadows to a 2m grid (eliminates crawling shimmer) and refresh shadows cleanly instead of 60Hz full-world rebuilds!
      const sunGridX = Math.round(pos.x * 0.5) * 2;
      const sunGridZ = Math.round(pos.z * 0.5) * 2;
      let shadowDirty = false;
      if (sunGridX !== lastSunGridX || sunGridZ !== lastSunGridZ) {
        lastSunGridX = sunGridX;
        lastSunGridZ = sunGridZ;
        sun.position.set(sunGridX - 42, 36, sunGridZ - 52);
        sun.target.position.set(sunGridX, 0, sunGridZ);
        sun.target.updateMatrixWorld();
        shadowDirty = true;
      }
      const othersActive = (curState.others?.length || 0) > 0;
      const mobileGPU = isMobileGPU();
      const shadowIntervalMs =
        runAge < 6.0
          ? 240
          : movingNow || othersActive
          ? mobileGPU
            ? 120
            : 50
          : cameraModeRef.current === 'stage'
          ? 600
          : mobileGPU
          ? 450
          : 250;
      if (shadowDirty || now - lastShadowUpdateMs >= shadowIntervalMs) {
        renderer.shadowMap.needsUpdate = true;
        lastShadowUpdateMs = now;
      }

      // Auto-update top-left HUD pill & crossfade 5-island music smoothly when crossing bridges
      const activeIsl = detectCurrentIsland(pos.x, pos.z);

      // Smooth Night Concert atmosphere ONLY on Solaris Party Arena (all other 12 islands stay golden-hour day!)
      const activeDomAtmo = powerVFX.getAtmosphereForPosition(pos);
      const targetDomain = activeDomAtmo ? 1.0 : 0.0;
      domainMix = THREE.MathUtils.lerp(domainMix, targetDomain, 1 - Math.exp(-3.6 * dt));
      const targetNight = activeIsl.type === 'party' ? 1.0 : 0.0;
      partyNightMix = THREE.MathUtils.lerp(partyNightMix, targetNight, 1 - Math.exp(-2.4 * dt));
      const celebOn = Boolean((window as any).__nwCelebrationTheme);
      celebrationMix = THREE.MathUtils.lerp(celebrationMix, celebOn ? 1.0 : 0.0, 1 - Math.exp(-2.2 * dt));
      celebrationRig.setVisible(celebOn && !Boolean(activeDomAtmo));
      // REAL anime other-dimension transport: hide outside world chunks, ocean, pavilion & plants while inside a Domain!
      const inDomainNow = Boolean(activeDomAtmo);
      if (skyDome.visible === inDomainNow) {
        skyDome.visible = !inDomainNow;
        oceanMesh.visible = !inDomainNow;
        mistLayer.visible = !inDomainNow;
        horizonGroup.visible = !inDomainNow;
        gpuParticles.visible = !inDomainNow;
        chunkGroupsRef.current.forEach((g) => { g.visible = !inDomainNow; });
      }
      if (domainMix > 0.005 && activeDomAtmo) {
        _domSkyCol.setHex(activeDomAtmo.skyHex);
        _domFogCol.setHex(activeDomAtmo.fogHex);
        fog.color.copy(dayFogCol).lerp(_domFogCol, domainMix);
        fog.density = THREE.MathUtils.lerp(0.0020, activeDomAtmo.fogDensity, domainMix);
        skyUniforms.topColor.value.copy(dayTopCol).lerp(_domSkyCol, domainMix);
        skyUniforms.midColor.value.copy(dayMidCol).lerp(_domSkyCol, domainMix);
        skyUniforms.horizonColor.value.copy(dayHorCol).lerp(_domFogCol, domainMix);
        hemi.intensity = THREE.MathUtils.lerp(0.42, 0.34, domainMix);
        sun.intensity = THREE.MathUtils.lerp(1.35, 0.35, domainMix);
        coolFill.intensity = THREE.MathUtils.lerp(0.38, 0.25, domainMix);
        // Keep bloom crisp & subtle inside Domains so ZERO blinding white blobs appear!
        bloomPass.strength = THREE.MathUtils.lerp(0.06, 0.12, domainMix);
        bloomPass.threshold = THREE.MathUtils.lerp(1.85, 1.38, domainMix);
      } else if (partyNightMix > 0.002 || targetNight === 1.0) {
        fog.color.copy(dayFogCol).lerp(nightFogCol, partyNightMix);
        fog.density = THREE.MathUtils.lerp(0.0020, 0.0046, partyNightMix);
        skyUniforms.topColor.value.copy(dayTopCol).lerp(nightTopCol, partyNightMix);
        skyUniforms.midColor.value.copy(dayMidCol).lerp(nightMidCol, partyNightMix);
        skyUniforms.horizonColor.value.copy(dayHorCol).lerp(nightHorCol, partyNightMix);
        oceanUniforms.uSky.value.copy(dayOceanSky).lerp(nightOceanSky, partyNightMix);
        oceanUniforms.uHorizonFog.value.copy(dayOceanFog).lerp(nightOceanFog, partyNightMix);
        hemi.intensity = THREE.MathUtils.lerp(0.42, 0.14, partyNightMix);
        sun.intensity = THREE.MathUtils.lerp(1.35, 0.16, partyNightMix);
        coolFill.intensity = THREE.MathUtils.lerp(0.38, 0.22, partyNightMix);
        scene.environmentIntensity = THREE.MathUtils.lerp(0.45, 0.14, partyNightMix);
        bloomPass.strength = THREE.MathUtils.lerp(0.06, 0.20, partyNightMix);
        bloomPass.threshold = THREE.MathUtils.lerp(1.85, 1.28, partyNightMix);
      } else if (celebrationMix > 0.002) {
        // Festive Indian Celebration (Diwali dusk) + New Year 2027 Eve lighting!
        fog.color.copy(dayFogCol).lerp(celebFogCol, celebrationMix);
        fog.density = cameraModeRef.current === 'aerial' ? 0.00075 : THREE.MathUtils.lerp(0.0020, 0.0024, celebrationMix);
        skyUniforms.topColor.value.copy(dayTopCol).lerp(celebTopCol, celebrationMix);
        skyUniforms.midColor.value.copy(dayMidCol).lerp(celebMidCol, celebrationMix);
        skyUniforms.horizonColor.value.copy(dayHorCol).lerp(celebHorCol, celebrationMix);
        oceanUniforms.uSky.value.copy(dayOceanSky).lerp(celebOceanSky, celebrationMix);
        oceanUniforms.uHorizonFog.value.copy(dayOceanFog).lerp(celebOceanFog, celebrationMix);
        hemi.intensity = THREE.MathUtils.lerp(0.42, 0.30, celebrationMix);
        sun.intensity = THREE.MathUtils.lerp(1.35, 0.72, celebrationMix);
        coolFill.intensity = THREE.MathUtils.lerp(0.38, 0.28, celebrationMix);
        scene.environmentIntensity = THREE.MathUtils.lerp(0.45, 0.32, celebrationMix);
        bloomPass.strength = cameraModeRef.current === 'stage' ? 0.0 : THREE.MathUtils.lerp(0.06, 0.16, celebrationMix);
        bloomPass.threshold = cameraModeRef.current === 'stage' ? 4.0 : THREE.MathUtils.lerp(1.85, 1.32, celebrationMix);
      } else {
        fog.color.copy(dayFogCol);
        fog.density = cameraModeRef.current === 'aerial' ? 0.00075 : 0.0020;
        skyUniforms.topColor.value.copy(dayTopCol);
        skyUniforms.midColor.value.copy(dayMidCol);
        skyUniforms.horizonColor.value.copy(dayHorCol);
        oceanUniforms.uSky.value.copy(dayOceanSky);
        oceanUniforms.uHorizonFog.value.copy(dayOceanFog);
        hemi.intensity = 0.42;
        sun.intensity = 1.35;
        coolFill.intensity = 0.38;
        scene.environmentIntensity = 0.45;
        // Disable bloom bleed & skip full 5-pass Gaussian blur entirely in Stage view!
        if (cameraModeRef.current === 'stage') {
          bloomPass.strength = 0.0;
          bloomPass.threshold = 4.0;
        } else {
          bloomPass.strength = 0.06;
          bloomPass.threshold = 1.85;
        }
      }
      bloomPass.enabled = bloomPass.strength > 0.005;

      // Compute proximity to the ocean waves (0 deep inside an island, 1 by shoreline railings or on bridges!)
      if (voiceTick % 10 === 0) {
        const onBridge = isPointOnAnyBridge(pos.x, pos.z, -1.0) && !isPointOnAnyIsland(pos.x, pos.z, 2.0);
        let prox = 0;
        if (onBridge) {
          prox = 1.0;
        } else {
          const edgeDist = Math.max(
            0,
            getIslandHalf(activeIsl) - Math.max(Math.abs(pos.x - activeIsl.cx), Math.abs(pos.z - activeIsl.cz))
          );
          // Smoothly audible within ~15m of any shoreline edge, fullest right at the glass balustrade
          prox = Math.max(0, Math.min(1, 1.0 - edgeDist / 15.0));
        }
        if (Math.abs(prox - lastOceanProxRef.current) > 0.04) {
          lastOceanProxRef.current = prox;
          window.dispatchEvent(new CustomEvent('nw-ocean', { detail: prox }));
        }
      }

      if (activeIsl.id !== currentIslandIdRef.current) {
        currentIslandIdRef.current = activeIsl.id;
        window.dispatchEvent(new CustomEvent('nw-island', { detail: activeIsl.type }));
        const s = useStore.getState();
        const matched = s.regions.find((r) => r.id === activeIsl.id);
        s.setCurrentRegion(
          matched || {
            id: activeIsl.id,
            name: activeIsl.name,
            type: activeIsl.type,
            capacity: 50,
            population: s.onlineCount,
            occupancy: s.onlineCount / 50,
            worldX: activeIsl.cx,
            worldZ: activeIsl.cz,
            hasCapacity: true,
          }
        );
      }

      if (
        Math.abs(pos.x - lastSentX) > 0.002 ||
        Math.abs(pos.y - lastSentY) > 0.002 ||
        Math.abs(pos.z - lastSentZ) > 0.002 ||
        Math.abs(rotY - lastSentYaw) > 0.002 ||
        anim !== lastSentAnim
      ) {
        lastSentX = pos.x;
        lastSentY = pos.y;
        lastSentZ = pos.z;
        lastSentYaw = rotY;
        lastSentAnim = anim;
        manager.updatePosition(pos, { x: 0, y: rotY, z: 0 }, anim);
      }

      // Smooth auto-follow chase camera: swing gently behind the character's back when walking/turning!
      const idleFromOrbit = performance.now() - inp.lastOrbitMs > 750;
      if (cameraModeRef.current === 'follow' && !inp.dragging && !inp.pointerLocked && idleFromOrbit && (movingNow || turnIn !== 0)) {
        const behindYaw = rotY + Math.PI;
        let yDiff = behindYaw - inp.targetYaw;
        while (yDiff > Math.PI) yDiff -= Math.PI * 2;
        while (yDiff < -Math.PI) yDiff += Math.PI * 2;
        inp.targetYaw += yDiff * (1 - Math.exp(-4.6 * dt));
      }

      // Framerate-independent exponential damping on yaw, pitch & zoom distance
      let dYawSmooth = inp.targetYaw - inp.yaw;
      while (dYawSmooth > Math.PI) dYawSmooth -= Math.PI * 2;
      while (dYawSmooth < -Math.PI) dYawSmooth += Math.PI * 2;
      inp.yaw += dYawSmooth * (1 - Math.exp(-10 * dt));
      inp.pitch = THREE.MathUtils.lerp(inp.pitch, inp.targetPitch, 1 - Math.exp(-10 * dt));
      inp.distance = THREE.MathUtils.lerp(inp.distance, inp.targetDistance, 1 - Math.exp(-9 * dt));

      const { yaw, pitch, distance } = inp;

      // Camera modes: Explore (over-the-shoulder chase) / Eagle (free-pan, deep-zoom, zero z-fighting!) / Stage
      const mode = cameraModeRef.current;
      // Dynamically sharpen Z-buffer precision in Eagle View (eliminates ALL high-altitude blinking/z-fighting!)
      const wantNear = mode === 'aerial' ? 2.0 : 0.1;
      const wantFar = mode === 'aerial' ? 950 : 1200;
      if (camera.near !== wantNear || camera.far !== wantFar) {
        camera.near = wantNear;
        camera.far = wantFar;
        camera.updateProjectionMatrix();
      }
      if (mode === 'aerial') {
        const k = 1 - Math.exp(-9 * dt);
        eagle.panX = THREE.MathUtils.lerp(eagle.panX, eagle.targetPanX, k);
        eagle.panZ = THREE.MathUtils.lerp(eagle.panZ, eagle.targetPanZ, k);
        eagle.zoom = THREE.MathUtils.lerp(eagle.zoom, eagle.targetZoom, k);
        let eYawDiff = eagle.targetYaw - eagle.yaw;
        while (eYawDiff > Math.PI) eYawDiff -= Math.PI * 2;
        while (eYawDiff < -Math.PI) eYawDiff += Math.PI * 2;
        eagle.yaw += eYawDiff * k;
        eagle.pitch = THREE.MathUtils.lerp(eagle.pitch, eagle.targetPitch, k);
        const horiz = Math.cos(eagle.pitch) * eagle.zoom;
        const elev = Math.max(12, Math.sin(eagle.pitch) * eagle.zoom);
        _tgtCamPos.set(
          eagle.panX + Math.sin(eagle.yaw) * horiz,
          elev,
          eagle.panZ + Math.cos(eagle.yaw) * horiz
        );
        _tgtLook.set(eagle.panX, 0.5, eagle.panZ);
      } else if (mode === 'stage') {
        // Frame the enlarged 13.1m × 7.0m 3D Stage screen dead-center inside the gold bezel across any aspect ratio!
        const scr = stageScreenRef.current;
        const vFovTan = Math.tan(THREE.MathUtils.degToRad((camera.fov || 56) * 0.5));
        const fitH = (7.25 / (2 * vFovTan)) * 1.22;
        const fitW = (13.4 / (2 * vFovTan * Math.max(0.65, camera.aspect))) * 1.08;
        const dist = Math.max(fitH, fitW);
        if (scr) {
          scr.getWorldPosition(_scrCenter);
          _tgtCamPos.set(_scrCenter.x, _scrCenter.y, _scrCenter.z + dist);
          _tgtLook.set(_scrCenter.x, _scrCenter.y, _scrCenter.z);
        } else {
          const conf = CAMPUS_ISLANDS.find((i) => i.type === 'conference')!;
          _tgtCamPos.set(conf.cx, 4.42, conf.cz - 15.68 + dist);
          _tgtLook.set(conf.cx, 4.42, conf.cz - 15.68);
        }
      } else {
        // Place look target slightly ahead of character so avatar sits cleanly in lower-third
        const aheadX = Math.sin(rotY) * 1.4;
        const aheadZ = Math.cos(rotY) * 1.4;
        _tgtCamPos.set(
          pos.x + Math.sin(yaw) * Math.cos(pitch) * distance,
          Math.max(1.2, pos.y + 1.85 + Math.sin(pitch) * distance),
          pos.z + Math.cos(yaw) * Math.cos(pitch) * distance
        );
        // Prevent the Conference Keynote Stage BackWall (z ≈ -99.68 .. -100.4) from ever blocking the camera
        // when Founder/Co-Founder stands on stage facing the audience!
        const onKeynoteStage = Math.abs(pos.x) <= 10.5 && pos.z >= -100.2 && pos.z <= -92.0;
        if (onKeynoteStage && Math.abs(_tgtCamPos.x) <= 11.2 && _tgtCamPos.z < -99.05) {
          _tgtCamPos.z = -99.05;
          _tgtCamPos.y = Math.max(_tgtCamPos.y, pos.y + 3.1);
        }
        _tgtLook.set(pos.x + aheadX * 0.35, pos.y + 1.65, pos.z + aheadZ * 0.35);
      }
      camera.position.lerp(_tgtCamPos, 1 - Math.exp(-8 * dt));
      if (
        cameraModeRef.current === 'follow' &&
        Math.abs(pos.x) <= 10.5 &&
        pos.z >= -100.2 &&
        pos.z <= -92.0 &&
        Math.abs(camera.position.x) <= 11.2 &&
        camera.position.z < -99.05
      ) {
        camera.position.z = -99.05;
      }
      // Punchy decaying game-style screen shake on power hits & Domain slams!
      if (combat.shakeMag > 0.004 && cameraModeRef.current !== 'stage') {
        camera.position.x += (Math.random() - 0.5) * combat.shakeMag;
        camera.position.y += (Math.random() - 0.5) * combat.shakeMag * 0.7;
        combat.shakeMag *= Math.exp(-7.5 * dt);
      } else {
        combat.shakeMag = 0;
      }
      camera.lookAt(_tgtLook);
      (window as any).__nwCamForwardYaw = Math.atan2(_tgtLook.x - camera.position.x, _tgtLook.z - camera.position.z);

      // Sync & smoothly interpolate avatars (with seamless local player fallback on Firebase-only hosting)
      const localFallback =
        !curState.me && userRef.current
          ? {
              socketId: 'local-me',
              userId: userRef.current.id,
              display_name: userRef.current.display_name || 'Explorer',
              profession: userRef.current.profession,
              position: pos,
              rotation: { x: 0, y: rotY, z: 0 },
              animation: anim,
              avatar_colors: userRef.current.avatar_colors,
              avatar_style: userRef.current.avatar_style || 'architect',
              speaking: useStore.getState().speaking,
              muted: useStore.getState().muted,
            }
          : null;
      const storeState = useStore.getState();
      const mySpeaking = storeState.speaking;
      const myMuted = storeState.muted;
      const myStyleFallback = userRef.current?.avatar_style || 'architect';
      const allUsers = [...(curState.others || []), curState.me || localFallback].filter(Boolean) as any[];
      _seenUserIds.clear();
      for (const u of allUsers) {
        _seenUserIds.add(u.socketId);
        let mesh = avatarMeshesRef.current.get(u.socketId);
        if (!mesh) {
          mesh = createAvatar({
            socketId: u.socketId,
            userId: u.userId,
            displayName: u.display_name || 'Guest',
            profession: u.profession,
            position: u.position || { x: 0, y: 0, z: 14 },
            rotation: u.rotation || { x: 0, y: 0, z: 0 },
            animation: u.animation || 'idle',
            colors: safeParseColors(u.avatar_colors),
            style: u.avatar_style || 'default',
            speaking: u.speaking,
            muted: u.muted,
          });
          const key = u.userId || u.socketId || 'a';
          let seedAcc = 0;
          for (let ci = 0; ci < key.length; ci++) seedAcc += key.charCodeAt(ci);
          mesh.userData.avatarSeed = seedAcc;
          mesh.position.set(u.position?.x || 0, u.position?.y || 0, u.position?.z || 14);
          scene.add(mesh);
          avatarMeshesRef.current.set(u.socketId, mesh);
        }

        const isMe = (curState.me && u.socketId === curState.me.socketId) || u.socketId === 'local-me';
        const avatarSeed = (mesh.userData.avatarSeed as number) || 0;
        if (isMe) {
          const onPartyDance = activeIsl.type === 'party' && anim === 'idle' && !activeSeatRef.current;
          const visualAnim = onPartyDance ? getSongSyncedDanceMove(activeSongId, songElapsed, avatarSeed) : anim;
          updateAvatar(mesh, {
            position: pos,
            rotation: { x: 0, y: rotY, z: 0 },
            animation: visualAnim,
            style: u.avatar_style || myStyleFallback,
            speaking: mySpeaking,
            muted: myMuted,
          });
        } else {
          let tgt = remoteTargetsRef.current.get(u.socketId);
          if (!tgt) {
            tgt = {
              x: u.position?.x || 0,
              y: u.position?.y || 0,
              z: u.position?.z || 0,
              yaw: u.rotation?.y || 0,
              animation: u.animation || 'idle',
            };
            remoteTargetsRef.current.set(u.socketId, tgt);
          } else {
            tgt.x = u.position?.x ?? tgt.x;
            tgt.y = u.position?.y ?? tgt.y;
            tgt.z = u.position?.z ?? tgt.z;
            tgt.yaw = u.rotation?.y ?? tgt.yaw;
            tgt.animation = u.animation || 'idle';
          }

          const interpX = THREE.MathUtils.lerp(mesh.position.x, tgt.x, Math.min(1, dt * 10));
          const interpZ = THREE.MathUtils.lerp(mesh.position.z, tgt.z, Math.min(1, dt * 10));
          let dYaw = tgt.yaw - mesh.rotation.y;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          // Cache remote island type per avatar, refreshing only when they move > 1m!
          const ud = mesh.userData;
          if (ud.lastIslX === undefined || Math.abs(interpX - ud.lastIslX) > 1.0 || Math.abs(interpZ - ud.lastIslZ) > 1.0) {
            ud.lastIslX = interpX;
            ud.lastIslZ = interpZ;
            ud.onParty = detectCurrentIsland(interpX, interpZ).type === 'party';
          }
          const remoteAnim = ud.onParty && tgt.animation === 'idle'
            ? getSongSyncedDanceMove(activeSongId, songElapsed, avatarSeed)
            : tgt.animation;
          updateAvatar(mesh, {
            position: { x: interpX, y: tgt.y, z: interpZ },
            rotation: { x: 0, y: mesh.rotation.y + dYaw * Math.min(1, dt * 10), z: 0 },
            animation: remoteAnim,
            style: u.avatar_style || 'architect',
            speaking: u.speaking,
            muted: u.muted,
          });
        }
      }

      avatarMeshesRef.current.forEach((mesh, socketId) => {
        if (!_seenUserIds.has(socketId)) {
          disposeGroup(mesh);
          scene.remove(mesh);
          avatarMeshesRef.current.delete(socketId);
          remoteTargetsRef.current.delete(socketId);
          return;
        }
        // Animate active power status shells (freeze crystal, bind ring, recoil shake & vertical bounce hop!)
        const ud = mesh.userData;
        if (ud.iceShell) {
          const frozen = now < (ud.frozenUntil || 0);
          ud.iceShell.visible = frozen;
          if (frozen) ud.iceShell.rotation.y += dt * 0.65;
        }
        if (ud.bindRing) {
          const bound = now < (ud.stunnedUntil || 0);
          ud.bindRing.visible = bound;
          if (bound) {
            ud.bindRing.rotation.z = Math.sin(elapsed * 8) * 0.25;
            ud.bindRing.position.y = 0.92 + Math.sin(elapsed * 6) * 0.12;
          }
        }
        if (now < (ud.hitShakeUntil || 0)) {
          mesh.rotation.z = Math.sin(elapsed * 42) * 0.14;
        } else if (Math.abs(mesh.rotation.z) > 0.002) {
          mesh.rotation.z = THREE.MathUtils.lerp(mesh.rotation.z, 0, Math.min(1, dt * 14));
        }
        // Only apply visual hop on remote avatars (local player uses real physics combat.airY!)
        if (socketId !== mySock && ud.hitHopPeak && ud.hitHopStart) {
          const hopAge = (now - ud.hitHopStart) / 1000;
          if (hopAge < 0.52) {
            mesh.position.y += Math.sin((hopAge / 0.52) * Math.PI) * ud.hitHopPeak;
          } else {
            ud.hitHopPeak = 0;
          }
        }
      });

      // Keep DJ Solaris status shells (freeze / web / recoil / hop) updating cleanly too!
      if (djAvatar) {
        const dud = djAvatar.userData;
        if (dud.iceShell) {
          const frozen = now < (dud.frozenUntil || 0);
          dud.iceShell.visible = frozen;
          if (frozen) dud.iceShell.rotation.y += dt * 0.65;
        }
        if (dud.bindRing) {
          const bound = now < (dud.stunnedUntil || 0);
          dud.bindRing.visible = bound;
          if (bound) {
            dud.bindRing.rotation.z = Math.sin(elapsed * 8) * 0.25;
            dud.bindRing.position.y = 0.92 + Math.sin(elapsed * 6) * 0.12;
          }
        }
        if (now < (dud.hitShakeUntil || 0)) {
          djAvatar.rotation.z = Math.sin(elapsed * 42) * 0.14;
        } else if (Math.abs(djAvatar.rotation.z) > 0.002) {
          djAvatar.rotation.z = THREE.MathUtils.lerp(djAvatar.rotation.z, 0, Math.min(1, dt * 14));
        }
        if (dud.hitHopPeak && dud.hitHopStart) {
          const hopAge = (now - dud.hitHopStart) / 1000;
          if (hopAge < 0.52) {
            djAvatar.position.y = (djPos?.y ?? PARTY_STAGE_Y) + Math.sin((hopAge / 0.52) * Math.PI) * dud.hitHopPeak;
          } else {
            dud.hitHopPeak = 0;
            if (djPos) djAvatar.position.y = djPos.y;
          }
        }
      }

      // Soft visual separation between remote avatars so two friends never visually stack into one blob
      _remoteMeshes.length = 0;
      avatarMeshesRef.current.forEach((m, sid) => {
        if (sid !== mySock) _remoteMeshes.push(m);
      });
      for (let i = 0; i < _remoteMeshes.length; i++) {
        for (let j = i + 1; j < _remoteMeshes.length; j++) {
          const a = _remoteMeshes[i];
          const b = _remoteMeshes[j];
          if (Math.abs(a.position.y - b.position.y) > 1.8) continue;
          const dx = b.position.x - a.position.x;
          const dz = b.position.z - a.position.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.001 && d < AVATAR_MIN_SEP) {
            const halfPush = (AVATAR_MIN_SEP - d) * 0.5;
            const nx = dx / d;
            const nz = dz / d;
            a.position.x -= nx * halfPush;
            a.position.z -= nz * halfPush;
            b.position.x += nx * halfPush;
            b.position.z += nz * halfPush;
          }
        }
      }

      // Animate expanding game-impact shockwave rings on struck characters
      for (let i = activeHitRings.length - 1; i >= 0; i--) {
        const hr = activeHitRings[i];
        const age = (now - hr.startedAt) / 480;
        if (age >= 1) {
          scene.remove(hr.mesh);
          hr.mat.dispose();
          activeHitRings.splice(i, 1);
        } else {
          const sc = 0.5 + age * hr.maxScale;
          hr.mesh.scale.set(sc, sc, sc);
          hr.mat.opacity = (1 - age) * 0.85;
        }
      }

      // Dynamic Proximity Huddle Circle around local player + nearby group
      const nearbyMembers = (curState.others || []).filter((o) => {
        const dx = (o.position?.x || 0) - pos.x;
        const dz = (o.position?.z || 0) - pos.z;
        return Math.hypot(dx, dz) <= HUDDLE_RADIUS;
      });
      if (nearbyMembers.length > 0 && curState.me) {
        let cx = pos.x;
        let cz = pos.z;
        nearbyMembers.forEach((o) => { cx += o.position.x; cz += o.position.z; });
        cx /= nearbyMembers.length + 1;
        cz /= nearbyMembers.length + 1;
        let maxR = Math.hypot(pos.x - cx, pos.z - cz);
        nearbyMembers.forEach((o) => {
          maxR = Math.max(maxR, Math.hypot(o.position.x - cx, o.position.z - cz));
        });
        const ringR = Math.max(2.6, maxR + 1.5);
        huddleRing.position.set(cx, 0.06, cz);
        _huddleTargetScale.set(ringR, 1, ringR);
        huddleRing.scale.lerp(_huddleTargetScale, Math.min(1, dt * 8));
        huddleRingMat.opacity = THREE.MathUtils.lerp(huddleRingMat.opacity, 0.55, Math.min(1, dt * 6));
      } else {
        huddleRingMat.opacity = THREE.MathUtils.lerp(huddleRingMat.opacity, 0.0, Math.min(1, dt * 6));
      }

      // Report huddle group changes without spamming React renders
      const sig = nearbyMembers.map((m) => `${m.socketId}:${m.speaking ? 1 : 0}:${m.muted ? 1 : 0}`).sort().join(',');
      if (sig !== huddleSigRef.current) {
        huddleSigRef.current = sig;
        onHuddleChange?.(
          nearbyMembers.length > 0 && curState.me
            ? [
                { socketId: curState.me.socketId, userId: curState.me.userId, display_name: curState.me.display_name, speaking: useStore.getState().speaking, muted: useStore.getState().muted },
                ...nearbyMembers.map((m) => ({ socketId: m.socketId, userId: m.userId, display_name: m.display_name, speaking: m.speaking, muted: m.muted })),
              ]
            : []
        );
      }

      // Render physical glowing soundproof Voice Circle rings & labels (auto-scaling with ∞ member count!)
      const activeCircles = useStore.getState().circles;
      const seenCircleIds = new Set<string>();
      for (const c of activeCircles) {
        seenCircleIds.add(c.id);
        const memberCount = c.members?.length || 1;
        const targetRadius = computeCircleRadius(memberCount);
        const labelKey = `${c.name}:${memberCount}:${c.isPrivate ? 1 : 0}`;
        let entry = circleMeshesRef.current.get(c.id);
        if (!entry) {
          const cg = new THREE.Group();
          const yGround = getGroundHeight(c.x, c.z);
          cg.position.set(c.x, yGround + 0.08, c.z);

          const isPriv = Boolean(c.isPrivate);
          const ringHex = isPriv ? 0xf59e0b : 0x34d399;
          const discHex = isPriv ? 0xd97706 : 0x10b981;

          // Glowing floor perimeter ring (shared unit geometry scaled smoothly — zero GPU realloc!)
          const ringMat = new THREE.MeshBasicMaterial({
            color: ringHex,
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const ring = new THREE.Mesh(_sharedCircleRingGeo, ringMat);
          ring.scale.set(targetRadius, 1, targetRadius);
          cg.add(ring);

          // Subtle translucent tinted soundproof floor disc (shared unit radius, scaled smoothly!)
          const discMat = new THREE.MeshBasicMaterial({
            color: discHex,
            transparent: true,
            opacity: isPriv ? 0.14 : 0.12,
            depthWrite: false,
          });
          const disc = new THREE.Mesh(_sharedCircleDiscGeo, discMat);
          disc.scale.set(Math.max(0.2, targetRadius - 0.16), 1, Math.max(0.2, targetRadius - 0.16));
          cg.add(disc);

          // Translucent glass acoustic boundary wall rim (shared unit radius, scaled smoothly!)
          const wallMat = new THREE.MeshBasicMaterial({
            color: ringHex,
            transparent: true,
            opacity: isPriv ? 0.13 : 0.09,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const wall = new THREE.Mesh(_sharedCircleWallGeo, wallMat);
          wall.position.y = 0.675;
          wall.scale.set(targetRadius, 1, targetRadius);
          cg.add(wall);

          // Floating circle label with live member count / Private Invite-Only badge
          const ltex = drawCircleLabel(c.name, memberCount, isPriv);
          const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: ltex, transparent: true, depthTest: false }));
          label.position.set(0, 2.75, 0);
          label.scale.set(3.4, 0.52, 1);
          cg.add(label);

          scene.add(cg);
          entry = {
            group: cg,
            ring,
            disc,
            wall,
            label,
            currentRadius: targetRadius,
            builtRingRadius: targetRadius,
            labelKey,
          };
          circleMeshesRef.current.set(c.id, entry);
        } else {
          // Smoothly grow/shrink circle by scaling shared unit geometries (zero GPU rebuild/GC!)
          entry.currentRadius = THREE.MathUtils.lerp(entry.currentRadius, targetRadius, 1 - Math.exp(-6 * dt));
          const r = entry.currentRadius;
          const innerR = Math.max(0.2, r - 0.16);
          entry.ring.scale.set(r, 1, r);
          entry.disc.scale.set(innerR, 1, innerR);
          entry.wall.scale.set(r, 1, r);
          entry.builtRingRadius = r;
          if (entry.labelKey !== labelKey) {
            const mat = entry.label.material as THREE.SpriteMaterial;
            mat.map?.dispose();
            mat.map = drawCircleLabel(c.name, memberCount, Boolean(c.isPrivate));
            mat.needsUpdate = true;
            entry.labelKey = labelKey;
          }
        }
      }
      circleMeshesRef.current.forEach((entry, cid) => {
        if (!seenCircleIds.has(cid)) {
          (entry.label.material as THREE.SpriteMaterial).map?.dispose();
          (entry.label.material as THREE.SpriteMaterial).dispose();
          (entry.ring.material as THREE.Material).dispose();
          (entry.disc.material as THREE.Material).dispose();
          (entry.wall.material as THREE.Material).dispose();
          scene.remove(entry.group);
          circleMeshesRef.current.delete(cid);
        }
      });

      // Auto-join / auto-leave soundproof circle when walking inside/outside the live auto-sized ring
      if (voiceTick % 12 === 0 && manager.getSocket()?.id) {
        const myCurCircleId = useStore.getState().activeCircleId;
        const myUid = useStore.getState().user?.id || manager.getSocket()?.id || '';
        const standingIn = activeCircles.find(
          (c) => Math.hypot(pos.x - c.x, pos.z - c.z) <= computeCircleRadius(c.members?.length || 1)
        );
        const canEnterStanding =
          standingIn &&
          (!standingIn.isPrivate ||
            standingIn.ownerId === myUid ||
            (Array.isArray(standingIn.invited) && standingIn.invited.includes(myUid)));
        if (standingIn && canEnterStanding && standingIn.id !== myCurCircleId) {
          manager.getRegionClient().joinCircle(standingIn.id);
        } else if (!standingIn && myCurCircleId) {
          const cur = activeCircles.find((c) => c.id === myCurCircleId);
          const curRadius = cur ? computeCircleRadius(cur.members?.length || 1) : 0;
          // Grace margin (+0.5m) so players don't flicker right on the edge
          if (!cur || Math.hypot(pos.x - cur.x, pos.z - cur.z) > curRadius + 0.5) {
            manager.getRegionClient().leaveCircle();
          }
        }
      }

      // Update spatial audio: inside a circle = isolated to that circle; outside = nearby roaming people!
      // Broadcasting Founders / Co-Founders bypass distance & circle isolation automatically.
      voiceTick++;
      if (voiceTick % 6 === 0) {
        const st = useStore.getState();
        const myCircle = st.activeCircleId ? st.circles.find((c) => c.id === st.activeCircleId) : null;
        const inAnyCircleIds = new Set<string>();
        for (const c of st.circles) {
          for (const sid of c.members || []) inAnyCircleIds.add(sid);
        }
        const broadcastUids: Set<string> = (window as any).__nwBroadcastUserIds || new Set<string>();
        const broadcastSocketIds = new Set<string>();
        if (broadcastUids.size > 0) {
          const mySockId = manager.getSocket()?.id;
          if (st.user?.id && broadcastUids.has(st.user.id) && mySockId) {
            broadcastSocketIds.add(mySockId);
          }
          for (const o of curState.others || []) {
            if (o.userId && broadcastUids.has(o.userId)) broadcastSocketIds.add(o.socketId);
          }
        }
        if (voiceRef.current) {
          voiceRef.current.updateSpatialPositions(
            pos,
            yaw,
            curState.others || [],
            myCircle ? myCircle.id : null,
            myCircle ? myCircle.members : [],
            inAnyCircleIds,
            broadcastSocketIds
          );
        }
        window.dispatchEvent(new CustomEvent('nw-prox-update', { detail: { pos: { ...pos }, others: curState.others || [] } }));
      }

      // Update Celebration theme lanterns/diyas, Treasure Hunt clue beacon, & island-edge fireworks!
      celebrationRig.update(elapsed, dt);
      clueBeacon.update(elapsed);
      fireworksRig.update(dt);
      if (voiceTick % 8 === 0) {
        const clueDist = clueBeacon.getDistanceToActive(pos.x, pos.z);
        window.dispatchEvent(new CustomEvent('nw-clue-dist', { detail: clueDist }));
      }

      // Update active character signature power 3D VFX (Shadow Army, Domains, Lightning, Spires, Rain, etc.)
      powerVFX.update(dt, (sid) => {
        if (!sid) return null;
        if (sid === 'local-me' || (curState.me && sid === curState.me.socketId)) {
          _ownerPosTmp.set(pos.x, pos.y, pos.z);
          return _ownerPosTmp;
        }
        const m = avatarMeshesRef.current.get(sid);
        if (!m) return null;
        _ownerPosTmp.set(m.position.x, m.position.y, m.position.z);
        return _ownerPosTmp;
      });

      composer.render();

      // Update live 3D-projected place name labels in Eagle View (zero React re-renders!)
      const lblLayer = eagleLabelsLayerRef.current;
      if (lblLayer) {
        if (cameraModeRef.current === 'aerial') {
          lblLayer.style.display = 'block';
          const vw = renderer.domElement.clientWidth || window.innerWidth;
          const vh = renderer.domElement.clientHeight || window.innerHeight;
          const curIslId = currentIslandIdRef.current;
          for (let i = 0; i < CAMPUS_ISLANDS.length; i++) {
            const isl = CAMPUS_ISLANDS[i];
            const el = eagleLabelElsRef.current[isl.id];
            if (!el) continue;
            _ownerPosTmp.set(isl.cx, isl.type === 'party' ? 14 : 7.5, isl.cz);
            _ownerPosTmp.project(camera);
            if (_ownerPosTmp.z < -1 || _ownerPosTmp.z > 1) {
              el.style.opacity = '0';
              continue;
            }
            const sx = (_ownerPosTmp.x * 0.5 + 0.5) * vw;
            const sy = (-_ownerPosTmp.y * 0.5 + 0.5) * vh;
            if (sx < -80 || sx > vw + 80 || sy < -30 || sy > vh + 30) {
              el.style.opacity = '0';
              continue;
            }
            el.style.opacity = '1';
            el.style.transform = `translate(-50%, -50%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
            const dot = el.firstElementChild as HTMLSpanElement | null;
            if (dot) dot.style.display = isl.id === curIslId ? 'inline-block' : 'none';
          }
        } else if (lblLayer.style.display !== 'none') {
          lblLayer.style.display = 'none';
        }
      }

      // Sync native crisp HTML <video> element pixel-for-pixel INSIDE the 3D Stage wall bezel in BOTH Stage & Explore views!
      const stageBoxEl = stageVideoBoxRefHolder.current?.current;
      const scrMesh = stageScreenRef.current;
      let nativeShowing = false;
      if (stageBoxEl) {
        const allowOverlay = cameraModeRef.current === 'stage' || cameraModeRef.current === 'follow';
        if (allowOverlay && scrMesh) {
          scrMesh.updateMatrixWorld();
          const geoParams = (scrMesh.geometry as THREE.PlaneGeometry).parameters;
          const inset = 0.035;
          const halfW = (geoParams?.width ?? 13.1) * 0.5 - inset;
          const halfH = (geoParams?.height ?? 7.0) * 0.5 - inset;

          scrMesh.getWorldPosition(_scrCenter);
          scrMesh.getWorldQuaternion(_scrQuat);
          _scrNormal.set(0, 0, 1).applyQuaternion(_scrQuat);
          _scrToCam.copy(camera.position).sub(_scrCenter);
          const distToScr = _scrToCam.length();
          const isStageMode = cameraModeRef.current === 'stage';
          const minOverlayDist = isStageMode ? 1.0 : 8.5;
          const maxOverlayDist = isStageMode ? 120 : 58;
          const facingFront = _scrNormal.dot(_scrToCam) > (isStageMode ? 0.05 : 0.35);

          _scrTL.set(-halfW, halfH, 0).applyMatrix4(scrMesh.matrixWorld).project(camera);
          _scrTR.set(halfW, halfH, 0).applyMatrix4(scrMesh.matrixWorld).project(camera);
          _scrBR.set(halfW, -halfH, 0).applyMatrix4(scrMesh.matrixWorld).project(camera);
          _scrBL.set(-halfW, -halfH, 0).applyMatrix4(scrMesh.matrixWorld).project(camera);

          const inFront =
            facingFront &&
            distToScr >= minOverlayDist &&
            distToScr <= maxOverlayDist &&
            _scrTL.z >= -1 && _scrTL.z <= 0.999 &&
            _scrTR.z >= -1 && _scrTR.z <= 0.999 &&
            _scrBR.z >= -1 && _scrBR.z <= 0.999 &&
            _scrBL.z >= -1 && _scrBL.z <= 0.999;

          if (inFront) {
            const crect = container.getBoundingClientRect();
            const vw = crect.width;
            const vh = crect.height;
            const x0 = crect.left + (_scrTL.x * 0.5 + 0.5) * vw;
            const y0 = crect.top + (-_scrTL.y * 0.5 + 0.5) * vh;
            const x1 = crect.left + (_scrTR.x * 0.5 + 0.5) * vw;
            const y1 = crect.top + (-_scrTR.y * 0.5 + 0.5) * vh;
            const x2 = crect.left + (_scrBR.x * 0.5 + 0.5) * vw;
            const y2 = crect.top + (-_scrBR.y * 0.5 + 0.5) * vh;
            const x3 = crect.left + (_scrBL.x * 0.5 + 0.5) * vw;
            const y3 = crect.top + (-_scrBL.y * 0.5 + 0.5) * vh;

            // Keep homography accurate & avoid overhang clipping when standing very close at an angle
            const minX = Math.min(x0, x1, x2, x3);
            const maxX = Math.max(x0, x1, x2, x3);
            const minY = Math.min(y0, y1, y2, y3);
            const maxY = Math.max(y0, y1, y2, y3);
            const onScreen =
              maxX > 0 &&
              minX < vw &&
              maxY > 0 &&
              minY < vh &&
              minX > -vw * 0.6 &&
              maxX < vw * 1.6 &&
              minY > -vh * 0.6 &&
              maxY < vh * 1.6 &&
              (maxX - minX) > 40 &&
              (maxY - minY) > 24;

            if (onScreen) {
              const isAxisAligned =
                Math.abs(y0 - y1) < 0.75 &&
                Math.abs(y3 - y2) < 0.75 &&
                Math.abs(x0 - x3) < 0.75 &&
                Math.abs(x1 - x2) < 0.75;

              if (isAxisAligned) {
                const left = Math.min(x0, x3);
                const top = Math.min(y0, y1);
                const right = Math.max(x1, x2);
                const bottom = Math.max(y3, y2);
                stageBoxEl.style.left = `${left}px`;
                stageBoxEl.style.top = `${top}px`;
                stageBoxEl.style.width = `${Math.max(1, right - left)}px`;
                stageBoxEl.style.height = `${Math.max(1, bottom - top)}px`;
                stageBoxEl.style.transform = 'none';
              } else {
                // Exact 13.1:7.0 projective homography (100px/m) glued pixel-for-pixel inside the 3D wall bezel!
                const baseW = 1310;
                const baseH = 700;
                const mat3d = computeQuadMatrix3d(baseW, baseH, x0, y0, x1, y1, x2, y2, x3, y3);
                if (mat3d) {
                  stageBoxEl.style.left = '0px';
                  stageBoxEl.style.top = '0px';
                  stageBoxEl.style.width = `${baseW}px`;
                  stageBoxEl.style.height = `${baseH}px`;
                  stageBoxEl.style.transformOrigin = '0 0';
                  stageBoxEl.style.transform = mat3d;
                }
              }
              stageBoxEl.style.opacity = '1';
              stageBoxEl.style.visibility = 'visible';
              nativeShowing = true;
            } else {
              stageBoxEl.style.opacity = '0';
              stageBoxEl.style.visibility = 'hidden';
            }
          } else {
            stageBoxEl.style.opacity = '0';
            stageBoxEl.style.visibility = 'hidden';
          }
        } else {
          stageBoxEl.style.opacity = '0';
          stageBoxEl.style.visibility = 'hidden';
        }
      }
      // Pause duplicate WebGL VideoTexture decoding while the native crisp HTML <video> is covering the wall!
      const dupVid = stageVideoElRef.current;
      if (dupVid) {
        if (nativeShowing && !dupVid.paused) {
          dupVid.pause();
        } else if (!nativeShowing && dupVid.paused) {
          void dupVid.play().catch(() => {});
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    }

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafRef.current);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('nw-zoom', onZoomEvent);
      window.removeEventListener('nw-interact', onInteractEvent);
      window.removeEventListener('nw-teleport', onTeleportEvent);
      window.removeEventListener('nw-power-action', onPowerActionEvent);
      window.removeEventListener('nw-joystick', onJoystickEvent);
      window.removeEventListener('nw-eagle-focus', onEagleFocusEvent);
      window.removeEventListener('nw-eagle-rotate', onEagleRotateEvent);
      window.removeEventListener('nw-eagle-reset', onEagleResetEvent);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('nw-domains-updated', onDomainsUpdated);
      window.removeEventListener('nw-set-active-clue', onSetActiveClue);
      window.removeEventListener('nw-launch-fireworks', onLaunchFireworksEv);
      window.removeEventListener('nw-firework-salvo', onFireworkSalvoEv);
      celebrationRig.dispose();
      clueBeacon.dispose();
      fireworksRig.dispose();
      powerVFX.dispose();
      window.removeEventListener('nw-party-burst', onPartyBurst);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      renderer.domElement.removeEventListener('touchstart', onTouchStart);
      renderer.domElement.removeEventListener('touchmove', onTouchMove);
      renderer.domElement.removeEventListener('touchend', onTouchEnd);
      renderer.domElement.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onLockChange);
      voiceRef.current?.destroy();
      voiceRef.current = null;
      manager.disconnect();
      composer.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      chunkGroupsRef.current.forEach((g) => disposeGroup(g));
      chunkGroupsRef.current.clear();
      chunkCollidersRef.current.clear();
      avatarMeshesRef.current.forEach((m) => disposeGroup(m));
      avatarMeshesRef.current.clear();
      _sharedCircleRingGeo.dispose();
      _sharedCircleDiscGeo.dispose();
      _sharedCircleWallGeo.dispose();
      _iceShellGeo.dispose();
      _bindRingGeo.dispose();
      _impactRingGeo.dispose();
      activeHitRings.forEach((hr) => {
        scene.remove(hr.mesh);
        hr.mat.dispose();
      });
      activeHitRings.length = 0;
    };
  }, [token]);

  return (
    <div
      ref={containerRef}
      style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
      className="fixed inset-0 bg-[#4f7fa3] overflow-hidden cursor-grab active:cursor-grabbing select-none"
      title={cameraMode === 'stage' ? undefined : 'Drag to orbit · Scroll to zoom · WASD / Arrows to walk · Shift to run'}
    >
      <div
        ref={eagleLabelsLayerRef}
        style={{ display: 'none' }}
        className="fixed inset-0 pointer-events-none z-10 overflow-hidden"
        aria-hidden="true"
      >
        {CAMPUS_ISLANDS.map((isl) => {
          const isParty = isl.type === 'party';
          const isPlaza = isl.type === 'plaza';
          return (
            <div
              key={isl.id}
              ref={(el) => {
                eagleLabelElsRef.current[isl.id] = el;
              }}
              style={{ opacity: 0, willChange: 'transform, opacity' }}
              className={`absolute left-0 top-0 px-2.5 py-0.5 rounded-full backdrop-blur-md shadow-lg border text-[10px] sm:text-[11px] font-semibold tracking-wide whitespace-nowrap flex items-center gap-1.5 ${
                isParty
                  ? 'bg-fuchsia-950/80 border-fuchsia-400/50 text-fuchsia-100'
                  : isPlaza
                  ? 'bg-slate-950/85 border-[#d4a373]/60 text-[#f3dfb8]'
                  : 'bg-slate-950/78 border-white/20 text-[#f8f5ef]'
              }`}
            >
              <span
                style={{ display: 'none' }}
                className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
              />
              <span>{isl.name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
