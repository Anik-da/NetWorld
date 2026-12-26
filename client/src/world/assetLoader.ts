import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { injectSSSAndFresnelRim } from '@/world/shaders';

export type ModelName =
  | 'plaza_pavilion'
  | 'conservatory'
  | 'planter'
  | 'lantern'
  | 'lounge_sofa'
  | 'coffee_table'
  | 'conference_stage'
  | 'chair'
  | 'whiteboard'
  | 'pergola'
  | 'tree'
  | 'bench'
  | 'collab_table'
  | 'human_avatar';

export type ScanModelName = 'potted_plant_02' | 'fern_02' | 'rock_07';

const loader = new GLTFLoader();
const cache = new Map<ModelName, Promise<GLTF>>();
const scanCache = new Map<ScanModelName, Promise<THREE.Group>>();

function prepareShadows(root: THREE.Object3D, name: ModelName) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const sm = m as THREE.MeshStandardMaterial;
          const n = (sm.name || '').toLowerCase();
          if (n.includes('glass')) {
            sm.transparent = true;
            sm.opacity = 0.28;
            sm.roughness = 0.06;
            sm.metalness = 0.2;
            mesh.castShadow = false;
          } else if (n.includes('ember')) {
            mesh.castShadow = false;
            sm.emissive.setHex(0xff7a24);
            sm.emissiveIntensity = 3.2;
            sm.toneMapped = false;
          } else if (n.includes('led') || n.includes('warm')) {
            mesh.castShadow = false;
            sm.emissive.setHex(0xffd28c);
            sm.emissiveIntensity = 2.0;
            sm.toneMapped = false;
          } else if (n.includes('olive') || n.includes('leaf') || name === 'tree' && n.includes('leaf')) {
            // Subsurface Scattering + Fresnel rim light on sunlit botanical foliage!
            injectSSSAndFresnelRim(sm, {
              sssColor: 0x8ad169,
              sssStrength: 0.26,
              rimColor: 0xffe4b3,
              rimStrength: 0.22,
              rimPower: 3.0,
              cacheKey: 'foliage-sss-rim',
            });
          } else if (n.includes('travertine')) {
            injectSSSAndFresnelRim(sm, {
              sssColor: 0xf0d6b3,
              sssStrength: 0.06,
              rimColor: 0xffdfb0,
              rimStrength: 0.10,
              rimPower: 3.8,
              cacheKey: 'travertine-sss-rim',
            });
          }
          sm.envMapIntensity = 0.72;
        }
      });
    }
  });
}

export function loadModel(name: ModelName): Promise<THREE.Group> {
  if (!cache.has(name)) {
    const p = loader.loadAsync(`/models/${name}.glb?v=solarium4`).then((gltf) => {
      if (name !== 'human_avatar') prepareShadows(gltf.scene, name);
      return gltf;
    });
    cache.set(name, p);
  }
  return cache.get(name)!.then((gltf) => gltf.scene.clone(true));
}

/**
 * Loads a real CC0 photoscanned 3D GLTF asset from /models/scan/<name>/<name>.gltf,
 * auto-grounds its bounding-box base to y = 0, and enables crisp shadows & foliage SSS.
 */
export function loadScanModel(name: ScanModelName): Promise<THREE.Group> {
  if (!scanCache.has(name)) {
    const p = loader.loadAsync(`/models/scan/${name}/${name}.gltf`).then((gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
              const sm = m as THREE.MeshStandardMaterial;
              sm.envMapIntensity = 0.65;
              if (name === 'fern_02' || (sm.name || '').toLowerCase().includes('leaf')) {
                sm.side = THREE.DoubleSide;
                sm.alphaTest = 0.35;
                injectSSSAndFresnelRim(sm, {
                  sssColor: 0x7ec963,
                  sssStrength: 0.25,
                  rimColor: 0xffe4b3,
                  rimStrength: 0.16,
                  rimPower: 3.2,
                  cacheKey: `scan-foliage-${name}`,
                });
              }
            }
          });
        }
      });
      // Normalize base cleanly to y = 0 so photoscanned props never float or sink
      const box = new THREE.Box3().setFromObject(root);
      if (isFinite(box.min.y)) {
        root.position.y -= box.min.y;
      }
      const wrapper = new THREE.Group();
      wrapper.add(root);
      return wrapper;
    });
    scanCache.set(name, p);
  }
  return scanCache.get(name)!.then((g) => g.clone(true));
}

export function preloadAllModels(): Promise<void> {
  const names: ModelName[] = [
    'plaza_pavilion',
    'conservatory',
    'planter',
    'lantern',
    'lounge_sofa',
    'coffee_table',
    'conference_stage',
    'chair',
    'whiteboard',
    'pergola',
    'tree',
    'bench',
    'collab_table',
    'human_avatar',
  ];
  return Promise.allSettled(names.map((n) => loadModel(n))).then(() => undefined);
}

export function disposeGroup(group: THREE.Object3D) {
  group.traverse((obj) => {
    const sprite = obj as THREE.Sprite;
    if (sprite.isSprite && sprite.material) {
      const sm = sprite.material as THREE.SpriteMaterial;
      sm.map?.dispose();
      sm.dispose();
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.userData?.procedural) {
      if (!mesh.userData?.sharedGeo) mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (m && m.userData?.procedural && !mesh.userData?.sharedMat) m.dispose();
      });
    }
  });
}
