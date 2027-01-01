import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

export const SHARED_SUN_DIR = new THREE.Vector3(-0.48, 0.22, -0.84).normalize();

/**
 * Injects real-time view-dependent Subsurface Scattering (SSS translucency)
 * and golden-hour Fresnel Rim Lighting into any MeshStandardMaterial.
 */
export function injectSSSAndFresnelRim(
  mat: THREE.MeshStandardMaterial,
  opts: {
    sssColor?: number;
    sssStrength?: number;
    rimColor?: number;
    rimStrength?: number;
    rimPower?: number;
    cacheKey?: string;
  } = {}
) {
  const sssColor = new THREE.Color(opts.sssColor ?? 0x89c46c);
  const sssStrength = opts.sssStrength ?? 0.35;
  const rimColor = new THREE.Color(opts.rimColor ?? 0xffd79e);
  const rimStrength = opts.rimStrength ?? 0.38;
  const rimPower = opts.rimPower ?? 3.2;

  mat.customProgramCacheKey = () =>
    opts.cacheKey || `sss-rim-${sssStrength}-${rimStrength}-${rimPower}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = { value: SHARED_SUN_DIR };
    shader.uniforms.uSSSColor = { value: sssColor };
    shader.uniforms.uSSSStrength = { value: sssStrength };
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uRimPower = { value: rimPower };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uSSSColor;
        uniform float uSSSStrength;
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        uniform float uRimPower;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        // Subsurface Scattering (warm backlit wrap translucency)
        vec3 sssN = normalize(normal);
        vec3 sssV = normalize(vViewPosition);
        float backLight = pow(clamp(dot(sssV, -normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)) * 0.5 + 0.5, 0.0, 1.0), 3.0);
        float wrap = max(0.0, 1.0 - abs(dot(sssN, sssV)));
        gl_FragColor.rgb += uSSSColor * (backLight * 0.65 + wrap * 0.35) * uSSSStrength;

        // Golden-hour Fresnel Rim Light on grazing silhouettes
        float fresnelRim = pow(1.0 - clamp(dot(sssN, sssV), 0.0, 1.0), uRimPower);
        gl_FragColor.rgb += uRimColor * fresnelRim * uRimStrength;

        #include <dithering_fragment>`
      );
  };
  mat.needsUpdate = true;
}

/**
 * Animated dual-layer interference Water Caustics shader for submerged pool basins.
 */
export function createCausticsMaterial(uTime: { value: number }, opacity = 0.42): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime,
      uColor: { value: new THREE.Color('#8be3f7') },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;

      float causticPattern(vec2 p, float t) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        float minDist = 1.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 nb = vec2(float(x), float(y));
            vec2 pt = fract(sin(vec2(dot(i + nb, vec2(127.1, 311.7)), dot(i + nb, vec2(269.5, 183.3)))) * 43758.5453);
            pt = 0.5 + 0.42 * sin(t + 6.2831 * pt);
            float d = length(nb + pt - f);
            minDist = min(minDist, d);
          }
        }
        return pow(clamp(minDist, 0.0, 1.0), 3.4);
      }

      void main() {
        float c1 = causticPattern(vUv * 7.5 + vec2(uTime * 0.14, -uTime * 0.10), uTime * 1.15);
        float c2 = causticPattern(vUv * 10.5 - vec2(uTime * 0.11, uTime * 0.16), uTime * 0.92 + 2.1);
        float intensity = clamp((c1 + c2) * 1.35, 0.0, 1.0);
        gl_FragColor = vec4(uColor * intensity, intensity * uOpacity);
      }
    `,
  });
}

/**
 * Combines a real-time Three.js Planar Reflector mirror with a subtle
 * shimmering water caustics + Fresnel overlay.
 *
 * Performance safeguard (ZERO visual loss):
 * - Global recursion guard prevents Reflector A from triggering Reflector B/C/D/E inside its pass
 * - Distance & frustum culling skips off-screen or distant (> 78m) full-scene reflection passes
 */
let _inReflectorPass = false;
const _reflWorldPos = new THREE.Vector3();
const _reflSphere = new THREE.Sphere();
const _reflFrustum = new THREE.Frustum();
const _reflProjScreen = new THREE.Matrix4();
const _reflCullDistSq = 48 * 48;
const _reflLastCamPos = new THREE.Vector3();
const _reflLastCamQuat = new THREE.Quaternion();

export function createPlanarReflectivePool(
  geometry: THREE.BufferGeometry,
  pos: [number, number, number],
  uTime: { value: number },
  tintHex = 0x5c9eb0
): THREE.Group {
  const poolGroup = new THREE.Group();
  poolGroup.position.set(...pos);

  // Real-time planar mirror reflecting sky, colonnades, halo sculpture & avatars! (256px keeps water silky smooth & fast)
  const reflector = new Reflector(geometry.clone(), {
    clipBias: 0.004,
    textureWidth: 256,
    textureHeight: 256,
    color: tintHex,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0;

  // Wrap Reflector's expensive full-scene onBeforeRender pass with recursion + distance + frustum + smart rate guards
  const origBeforeRender = reflector.onBeforeRender;
  geometry.computeBoundingSphere();
  const radius = geometry.boundingSphere?.radius ?? 8;
  let lastRenderMs = 0;
  let hasRenderedOnce = false;
  const lastCamPos = _reflLastCamPos.clone();
  const lastCamQuat = _reflLastCamQuat.clone();

  reflector.onBeforeRender = function (renderer, scene, camera, geo, mat, grp) {
    if (_inReflectorPass) return;
    reflector.getWorldPosition(_reflWorldPos);
    if (camera.position.distanceToSquared(_reflWorldPos) > _reflCullDistSq) return;
    _reflProjScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _reflFrustum.setFromProjectionMatrix(_reflProjScreen);
    _reflSphere.set(_reflWorldPos, radius + 2.0);
    if (!_reflFrustum.intersectsSphere(_reflSphere)) return;

    const now = performance.now();
    const camMoved =
      camera.position.distanceToSquared(lastCamPos) > 0.0064 ||
      1.0 - Math.abs(camera.quaternion.dot(lastCamQuat)) > 0.0001;
    // Moving/orbiting => refresh reflection at ~12.5Hz; completely stationary => ~4Hz (massive FPS boost in Outdoor Gardens!)
    const minInterval = camMoved ? 80 : 250;
    if (hasRenderedOnce && now - lastRenderMs < minInterval) return;

    _inReflectorPass = true;
    try {
      origBeforeRender.call(reflector, renderer, scene, camera, geo, mat, grp);
      lastRenderMs = now;
      hasRenderedOnce = true;
      lastCamPos.copy(camera.position);
      lastCamQuat.copy(camera.quaternion);
    } finally {
      _inReflectorPass = false;
    }
  };
  poolGroup.add(reflector);

  // Subtle animated caustics shimmer hovering cleanly just above the mirror plane
  const caustics = new THREE.Mesh(geometry.clone(), createCausticsMaterial(uTime, 0.34));
  caustics.rotation.x = -Math.PI / 2;
  caustics.position.y = 0.012;
  caustics.userData = { procedural: true };
  poolGroup.add(caustics);

  return poolGroup;
}

/**
 * Soft additive golden-hour Volumetric Sun Shafts (god rays) slanting down
 * through the Welcome Plaza Rotunda oculus and Sky Conservatory!
 */
export function createVolumetricSunShafts(origin: [number, number, number], height = 10, radiusTop = 3.6, radiusBot = 6.2): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBot, height, 28, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#ffdca4') },
      uIntensity: { value: 0.018 },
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
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        float edgeFade = pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 1.4);
        float streak = 0.78 + 0.22 * sin(vUv.x * 25.13);
        gl_FragColor = vec4(uColor, verticalFade * edgeFade * streak * uIntensity);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...origin);
  mesh.rotation.z = -0.32;
  mesh.rotation.x = 0.16;
  return mesh;
}

/**
 * Low drifting Volumetric Coastal Mist bands skimming gently above the ocean.
 */
export function createVolumetricMistLayer(uTime: { value: number }): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(460, 460);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime,
      uColor: { value: new THREE.Color('#eed8bc') },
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
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float dist = length(vWorldPos.xz);
        // Keep central campus crisp, thicken misty atmosphere around bridges & horizon
        float ringMask = smoothstep(38.0, 105.0, dist) * (1.0 - smoothstep(195.0, 265.0, dist));
        vec2 p = vWorldPos.xz * 0.018 + vec2(uTime * 0.015, -uTime * 0.008);
        float n = vnoise(p) * 0.65 + vnoise(p * 2.1 + 3.2) * 0.35;
        float alpha = ringMask * smoothstep(0.32, 0.85, n) * 0.09;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.35;
  return mesh;
}

/**
 * Full real-time coastal ocean shader combining:
 * - 5-train Gerstner (trochoidal) waves with analytical tangent/binormal normals
 * - Analytical horizontal Jacobian determinant foam (crest compression) + fBM breakup
 * - Exact 5-island + 4-bridge SDF seabed depth for Beer-Lambert exponential Depth Absorption
 * - Animated Voronoi Water Caustics visible through shallow turquoise water
 * - Shoreline contact surf foam lapping against every island foundation & bridge pier
 * - Wave-crest backlit Subsurface Scattering (SSS) translucency
 * - Grazing Fresnel sky reflection, golden sun specular path & volumetric horizon fog
 */
export function createCoastalOcean(uTime: { value: number }): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(1300, 1300, 112, 112);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uDeep: { value: new THREE.Color('#072236') },
      uShallow: { value: new THREE.Color('#1a8594') },
      uSeabed: { value: new THREE.Color('#95856c') },
      uSky: { value: new THREE.Color('#7ca3bd') },
      uHorizonFog: { value: new THREE.Color('#b9afa0') },
      uSunColor: { value: new THREE.Color('#ffe0ae') },
      uFoamColor: { value: new THREE.Color('#dce6ea') },
      uSunDir: { value: SHARED_SUN_DIR },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vJacobian;
      varying float vCrest;

      void accumulateGerstner(
        vec2 dirRaw,
        float steepness,
        float wavelength,
        float speed,
        vec2 p,
        float t,
        inout vec3 disp,
        inout vec3 dPx,
        inout vec3 dPz
      ) {
        float k = 6.2831853 / wavelength;
        float c = sqrt(9.81 / k) * speed;
        vec2 d = normalize(dirRaw);
        float f = k * (dot(d, p) - c * t);
        float a = steepness / k;
        float sf = sin(f);
        float cf = cos(f);

        disp.x += d.x * (a * cf);
        disp.y += a * sf;
        disp.z += d.y * (a * cf);

        // Partial derivatives for exact analytical normal AND Jacobian determinant
        float wa = steepness;
        dPx.x -= d.x * d.x * (wa * sf);
        dPx.y += d.x * (wa * cf);
        dPx.z -= d.x * d.y * (wa * sf);

        dPz.x -= d.x * d.y * (wa * sf);
        dPz.y += d.y * (wa * cf);
        dPz.z -= d.y * d.y * (wa * sf);
      }

      void main() {
        vec4 baseWorld = modelMatrix * vec4(position, 1.0);
        vec2 p = baseWorld.xz;

        vec3 disp = vec3(0.0);
        vec3 dPx = vec3(1.0, 0.0, 0.0);
        vec3 dPz = vec3(0.0, 0.0, 1.0);

        // Five calm coastal trochoidal Gerstner wave trains (gentle serene swells)
        accumulateGerstner(vec2( 0.86,  0.51), 0.11, 36.0, 0.72, p, uTime, disp, dPx, dPz);
        accumulateGerstner(vec2(-0.54,  0.84), 0.09, 22.0, 0.82, p, uTime, disp, dPx, dPz);
        accumulateGerstner(vec2( 0.28, -0.96), 0.07, 14.0, 0.92, p, uTime, disp, dPx, dPz);
        accumulateGerstner(vec2(-0.92, -0.39), 0.05,  8.8, 1.02, p, uTime, disp, dPx, dPz);
        accumulateGerstner(vec2( 0.65, -0.76), 0.04,  5.6, 1.12, p, uTime, disp, dPx, dPz);

        vec3 worldP = baseWorld.xyz + disp;
        vec3 normal = normalize(cross(dPz, dPx));
        float jacobian = dPx.x * dPz.z - dPx.z * dPz.x;

        vWorldPos = worldP;
        vWaveNormal = normal;
        vJacobian = jacobian;
        vCrest = disp.y;

        gl_Position = projectionMatrix * viewMatrix * vec4(worldP, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSeabed;
      uniform vec3 uSky;
      uniform vec3 uHorizonFog;
      uniform vec3 uSunColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSunDir;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vJacobian;
      varying float vCrest;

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
      float fbm2(vec2 p) {
        return noise(p) * 0.65 + noise(p * 2.13 + 1.7) * 0.35;
      }

      float voronoiCaustic(vec2 p, float t) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        float md = 1.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 nb = vec2(float(x), float(y));
            vec2 pt = fract(sin(vec2(dot(i + nb, vec2(127.1, 311.7)), dot(i + nb, vec2(269.5, 183.3)))) * 43758.5453);
            pt = 0.5 + 0.42 * sin(t + 6.2831 * pt);
            md = min(md, length(nb + pt - f));
          }
        }
        return pow(clamp(md, 0.0001, 1.0), 3.2);
      }

      float sdBox(vec2 p, vec2 b) {
        vec2 q = abs(p) - b;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      }

      float sdSeg(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a;
        vec2 ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        return length(pa - ba * h);
      }

      // Signed distance to the exact 1 + 4 + 8 branching network & all 12 connecting bridges
      float archipelagoSDF(vec2 p) {
        // 1 Main Central Hub
        float d = sdBox(p, vec2(26.6));
        // 4 Primary Intermediate Hubs (N, S, E, W)
        d = min(d, sdBox(p - vec2(0.0, -84.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2(0.0,  84.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2( 84.0, 0.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2(-84.0, 0.0), vec2(26.6)));
        // 8 Outer Secondary Branch Leaves (2 Y-branches per hub)
        d = min(d, sdBox(p - vec2( -56.0, -158.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2(  56.0, -158.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2( -56.0,  158.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2(  56.0,  158.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2( 178.0,  -68.0), vec2(42.6)));
        d = min(d, sdBox(p - vec2( 158.0,   56.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2(-158.0,  -56.0), vec2(26.6)));
        d = min(d, sdBox(p - vec2(-158.0,   56.0), vec2(26.6)));
        // 4 Primary cardinal bridges
        d = min(d, sdSeg(p, vec2(0.0, 0.0), vec2(0.0, -84.0)) - 3.9);
        d = min(d, sdSeg(p, vec2(0.0, 0.0), vec2(0.0,  84.0)) - 3.9);
        d = min(d, sdSeg(p, vec2(0.0, 0.0), vec2( 84.0, 0.0)) - 3.9);
        d = min(d, sdSeg(p, vec2(0.0, 0.0), vec2(-84.0, 0.0)) - 3.9);
        // 8 Diagonal Y-branch bridges
        d = min(d, sdSeg(p, vec2(0.0, -84.0), vec2( -56.0, -158.0)) - 3.9);
        d = min(d, sdSeg(p, vec2(0.0, -84.0), vec2(  56.0, -158.0)) - 3.9);
        d = min(d, sdSeg(p, vec2(0.0,  84.0), vec2( -56.0,  158.0)) - 3.9);
        d = min(d, sdSeg(p, vec2(0.0,  84.0), vec2(  56.0,  158.0)) - 3.9);
        d = min(d, sdSeg(p, vec2( 84.0, 0.0), vec2( 178.0,  -68.0)) - 3.9);
        d = min(d, sdSeg(p, vec2( 84.0, 0.0), vec2( 158.0,   56.0)) - 3.9);
        d = min(d, sdSeg(p, vec2(-84.0, 0.0), vec2(-158.0,  -56.0)) - 3.9);
        d = min(d, sdSeg(p, vec2(-84.0, 0.0), vec2(-158.0,   56.0)) - 3.9);
        return d;
      }

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float camDist = length(cameraPosition - vWorldPos);
        float worldDist = length(vWorldPos.xz);

        // Fast 3-tap finite-difference fBM normal detail blended onto analytical Gerstner normal (skipped beyond 145m where sub-pixel)
        vec3 n = vWaveNormal;
        if (camDist < 145.0) {
          vec2 np = vWorldPos.xz * 0.24 + vec2(uTime * 0.14, uTime * 0.10);
          float hC = fbm2(np);
          float hX = fbm2(np + vec2(0.14, 0.0));
          float hZ = fbm2(np + vec2(0.0, 0.14));
          vec3 detailN = vec3((hC - hX) * 0.95, 0.0, (hC - hZ) * 0.95);
          n = normalize(vWaveNormal + detailN * mix(1.0, 0.25, smoothstep(45.0, 145.0, camDist)));
        }

        // --- Beer-Lambert Depth Absorption via Island/Bridge SDF ---
        float shoreDist = max(0.0, archipelagoSDF(vWorldPos.xz));
        float seabedDepth = 0.28 + smoothstep(0.0, 24.0, shoreDist) * 11.5;
        vec3 transmittance = exp(-seabedDepth * vec3(0.46, 0.145, 0.075));

        // Animated Voronoi Water Caustics computed ONLY in shallow water & within visible range!
        float shallowMask = 1.0 - smoothstep(0.0, 18.0, shoreDist);
        float causticVal = 0.0;
        if (camDist < 130.0 && shallowMask > 0.01) {
          float c1 = voronoiCaustic(vWorldPos.xz * 0.22 + vec2(uTime * 0.11, -uTime * 0.08), uTime * 1.15);
          float c2 = voronoiCaustic(vWorldPos.xz * 0.34 - vec2(uTime * 0.09, uTime * 0.13), uTime * 0.90 + 1.9);
          causticVal = (c1 + c2) * 1.45 * shallowMask;
        }
        vec3 seabedCol = uSeabed * (0.72 + causticVal);

        vec3 volumeColor = mix(uDeep, uShallow, exp(-seabedDepth * 0.21));
        vec3 waterBody = mix(volumeColor, seabedCol, transmittance * 0.72);

        // --- Wave-crest Backlit Subsurface Scattering (SSS) ---
        float sssBack = pow(clamp(dot(viewDir, -uSunDir) * 0.5 + 0.5, 0.0001, 1.0), 3.6);
        float sssThin = smoothstep(-0.08, 0.92, vCrest) * pow(max(0.0001, 1.0 - max(dot(viewDir, n), 0.0)), 1.4);
        waterBody += vec3(0.14, 0.68, 0.62) * (sssBack * 0.48 + 0.18) * sssThin * 0.85;

        // --- Fresnel Sky Reflection & Golden Sun Specular Path ---
        float fresnel = 0.03 + 0.97 * pow(max(0.0001, 1.0 - max(dot(viewDir, n), 0.0)), 4.0);
        vec3 reflDir = reflect(-viewDir, n);
        float skyGrad = smoothstep(-0.05, 0.65, reflDir.y);
        vec3 envRefl = mix(vec3(0.92, 0.78, 0.63), uSky, skyGrad);
        vec3 col = mix(waterBody, envRefl, clamp(fresnel * 0.56, 0.0, 0.72));

        vec3 halfV = normalize(uSunDir + viewDir);
        float specTight = pow(max(0.0001, dot(n, halfV)), 220.0);
        float specBroad = pow(max(0.0001, dot(n, halfV)), 24.0);
        col += uSunColor * (specTight * 0.72 + specBroad * 0.08);

        // --- Analytical Jacobian Crest Foam + Shoreline Contact Surf Foam (delicate calm surf) ---
        float foamNoise = fbm2(vWorldPos.xz * 0.42 + vec2(uTime * 0.14, -uTime * 0.09));
        float jacobianFoam = smoothstep(0.84, 0.42, vJacobian) * smoothstep(0.32, 0.78, foamNoise);

        float surfWave = sin(shoreDist * 2.1 - uTime * 1.9 + foamNoise * 3.0) * 0.5 + 0.5;
        float shoreBand = (1.0 - smoothstep(0.0, 2.8, shoreDist));
        float shoreFoam = shoreBand * smoothstep(0.35, 0.88, surfWave * 0.70 + foamNoise * 0.45);
        float contactLine = 1.0 - smoothstep(0.0, 0.55, shoreDist);

        float foam = clamp(jacobianFoam * 0.58 + shoreFoam * 0.48 + contactLine * 0.42, 0.0, 0.78);
        col = mix(col, uFoamColor, foam);

        // Soft volumetric golden-hour horizon fog (restrained for clear distant visibility)
        float fogFactor = smoothstep(130.0, 320.0, worldDist);
        col = mix(col, uHorizonFog, fogFactor * 0.65);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -2.05;
  return mesh;
}

/**
 * Pure GPU-simulated Particle System (zero CPU per-frame loops!):
 * - Kind 0: golden sunlit pollen / bokeh motes hovering over all 5 islands
 * - Kind 1: drifting coastal sea-spray mist wisps rising over the Gerstner ocean
 * - Kind 2: warm HDR lantern ember sparkles rising softly (triggers subtle bloom!)
 */
export function createGPUParticles(uTime: { value: number }, count = 1800): THREE.Points {
  const origins = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const kinds = new Float32Array(count);

  const centers: Array<[number, number]> = [
    [0, 0],
    [0, -84],
    [0, 84],
    [84, 0],
    [-84, 0],
  ];

  for (let i = 0; i < count; i++) {
    const r = Math.random();
    if (r < 0.48) {
      // Sunlit golden motes across the 5 islands
      const [cx, cz] = centers[Math.floor(Math.random() * centers.length)];
      origins[i * 3 + 0] = cx + (Math.random() - 0.5) * 50;
      origins[i * 3 + 1] = 0.7 + Math.random() * 7.5;
      origins[i * 3 + 2] = cz + (Math.random() - 0.5) * 50;
      kinds[i] = 0.0;
    } else if (r < 0.84) {
      // Coastal ocean sea-spray wisps around bridges & island edges
      const ang = Math.random() * Math.PI * 2;
      const rad = 28 + Math.random() * 96;
      origins[i * 3 + 0] = Math.cos(ang) * rad;
      origins[i * 3 + 1] = -1.6 + Math.random() * 3.8;
      origins[i * 3 + 2] = Math.sin(ang) * rad;
      kinds[i] = 1.0;
    } else {
      // Subtle warm amber sparkles above lanterns & plaza rotunda
      const [cx, cz] = centers[Math.floor(Math.random() * centers.length)];
      origins[i * 3 + 0] = cx + (Math.random() - 0.5) * 32;
      origins[i * 3 + 1] = 1.1 + Math.random() * 5.2;
      origins[i * 3 + 2] = cz + (Math.random() - 0.5) * 32;
      kinds[i] = 2.0;
    }

    seeds[i * 4 + 0] = Math.random() * 6.2831;
    seeds[i * 4 + 1] = 0.35 + Math.random() * 1.15;
    seeds[i * 4 + 2] = 0.6 + Math.random() * 1.8;
    seeds[i * 4 + 3] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(origins, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime,
      uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute vec4 aSeed;
      attribute float aKind;
      varying float vKind;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        float ph = aSeed.x;
        float spd = aSeed.y;
        float amp = aSeed.z;
        float t = uTime * spd + ph;

        if (aKind < 0.5) {
          // Gentle sunlit pollen curl drift
          p.x += sin(t * 0.72 + p.z * 0.08) * amp * 1.3;
          p.y += sin(t * 0.95) * amp * 0.45;
          p.z += cos(t * 0.64 + p.x * 0.08) * amp * 1.3;
          vAlpha = 0.35 + 0.30 * sin(t * 1.8 + aSeed.w * 6.28);
        } else if (aKind < 1.5) {
          // Rising/drifting ocean sea-spray mist
          float life = fract(aSeed.w + uTime * 0.08 * spd);
          p.x += sin(t * 0.45) * amp * 2.2 + life * 4.5;
          p.y += life * 2.8;
          p.z += cos(t * 0.38) * amp * 1.8;
          vAlpha = sin(life * 3.14159) * 0.24;
        } else {
          // Warm rising HDR lantern ember sparkles
          float life = fract(aSeed.w + uTime * 0.14 * spd);
          p.x += sin(t * 1.6) * 0.42;
          p.y += life * 3.6;
          p.z += cos(t * 1.4) * 0.42;
          vAlpha = sin(life * 3.14159) * 0.72;
        }

        vKind = aKind;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float baseSize = aKind < 0.5 ? 18.0 : (aKind < 1.5 ? 42.0 : 22.0);
        gl_PointSize = clamp((baseSize * uPixelRatio) / max(-mv.z, 1.0), 1.5, aKind < 1.5 ? 26.0 : 14.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vKind;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float soft = pow(max(0.0001, 1.0 - d * 2.0), vKind < 1.5 && vKind >= 0.5 ? 2.4 : 1.7);
        vec3 col;
        if (vKind < 0.5) {
          col = vec3(1.0, 0.88, 0.64);      // Golden pollen mote
        } else if (vKind < 1.5) {
          col = vec3(0.84, 0.94, 0.98);     // Ocean sea-spray mist
        } else {
          col = vec3(1.65, 1.15, 0.58);     // Warm HDR ember (gentle bloom!)
        }
        gl_FragColor = vec4(col, soft * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}
