import * as THREE from 'three';
import { getCharacterPreset, type CharacterPreset } from '@/lib/characters';
import { injectSSSAndFresnelRim } from '@/world/shaders';

export interface AvatarData {
  socketId: string;
  userId: string;
  displayName: string;
  profession?: string;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  animation: string;
  colors: string[];
  style: string;
  speaking?: boolean;
  muted?: boolean;
}

/** Satin-gloss ABS toy-brick plastic material (balanced sheen, zero glare washout). */
function absPlastic(color: string | number, rimStrength = 0.10): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.26,
    clearcoatRoughness: 0.34,
  });
  injectSSSAndFresnelRim(mat as unknown as THREE.MeshStandardMaterial, {
    sssColor: 0xffe8c2,
    sssStrength: 0.02,
    rimColor: 0xffe0b0,
    rimStrength,
    rimPower: 3.4,
    cacheKey: `lego-abs-rim-${rimStrength}`,
  });
  return mat;
}

/** Draws crisp classic brick-minifigure facial print onto the front of the head cylinder. */
function makeFaceTexture(preset: CharacterPreset): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = preset.skin;
  ctx.fillRect(0, 0, 512, 256);

  // Cylinder wrap centers front face around u = 0.5 (x = 256)
  const cx = 256;
  const eyeY = 112;
  const eyeGap = 34;

  // --- Founder Exclusive Anime Brick Faces ---
  if (preset.accessory === 'gojo_blindfold') {
    // Full wrap-around sleek matte black blindfold across the head cylinder
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, eyeY - 40, 512, 72);
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 72, eyeY - 28, 48, 8);
    ctx.fillRect(cx + 26, eyeY - 28, 42, 6);
    // Confident smirk below blindfold
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, eyeY + 38, 24, 0.14 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  if (preset.accessory === 'spidey_suit') {
    // Classic red web-grid mask with crisp black-rimmed white angled eyes
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 4;
    for (let x = 32; x < 512; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
    }
    for (let y = 32; y < 256; y += 44) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
    // Iconic left & right angled white eyes with thick black rims
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx - 64, eyeY - 14);
    ctx.quadraticCurveTo(cx - 32, eyeY - 28, cx - 10, eyeY + 8);
    ctx.quadraticCurveTo(cx - 42, eyeY + 32, cx - 64, eyeY - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 64, eyeY - 14);
    ctx.quadraticCurveTo(cx + 32, eyeY - 28, cx + 10, eyeY + 8);
    ctx.quadraticCurveTo(cx + 42, eyeY + 32, cx + 64, eyeY - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  if (preset.accessory === 'ironman_armor') {
    // Metallic crimson helmet with gold faceplate & glowing cyan eye slits!
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 512, 256);
    // Gold faceplate on front
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(cx - 62, 42);
    ctx.lineTo(cx + 62, 42);
    ctx.lineTo(cx + 66, 178);
    ctx.lineTo(cx + 40, 214);
    ctx.lineTo(cx - 40, 214);
    ctx.lineTo(cx - 66, 178);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Glowing cyan visor eye slits
    ctx.fillStyle = '#e0f2fe';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 12;
    ctx.fillRect(cx - 48, eyeY - 10, 34, 14);
    ctx.fillRect(cx + 14, eyeY - 10, 34, 14);
    ctx.shadowBlur = 0;
    // Chin vent line
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx - 26, 182); ctx.lineTo(cx + 26, 182); ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  if (preset.accessory === 'sukuna_marks') {
    // Iconic King of Curses forehead twin-bars, nose/cheek tattoos, crimson eyes & closed second eyes!
    ctx.strokeStyle = '#111114';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    // Forehead marks
    ctx.beginPath(); ctx.moveTo(cx - 48, 46); ctx.lineTo(cx + 48, 46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 32, 66); ctx.lineTo(cx + 32, 66); ctx.stroke();
    // Side cheek & temple lines
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(cx - 88, 128); ctx.lineTo(cx - 60, 140); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 88, 128); ctx.lineTo(cx + 60, 140); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 102, 92); ctx.lineTo(cx - 74, 100); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 102, 92); ctx.lineTo(cx + 74, 100); ctx.stroke();
    // Fierce eyebrows
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 18, eyeY - 22); ctx.lineTo(cx - eyeGap + 16, eyeY - 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 18, eyeY - 22); ctx.lineTo(cx + eyeGap - 16, eyeY - 12); ctx.stroke();
    // Crimson eyes
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.ellipse(cx - eyeGap, eyeY, 15, 9, 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + eyeGap, eyeY, 15, 9, -0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111114';
    ctx.beginPath(); ctx.arc(cx - eyeGap, eyeY, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + eyeGap, eyeY, 4.5, 0, Math.PI * 2); ctx.fill();
    // Closed second cursed eyes underneath
    ctx.strokeStyle = '#111114';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 14, eyeY + 20); ctx.lineTo(cx - eyeGap + 12, eyeY + 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 14, eyeY + 20); ctx.lineTo(cx + eyeGap - 12, eyeY + 24); ctx.stroke();
    // Fierce grin
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, eyeY + 42, 30, 0.06 * Math.PI, 0.90 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Iconic exact Shinchan face: ultra-thick angled caterpillar eyebrows, big round eyes, rosy cheeks & goofy grin!
  if (preset.accessory === 'shinchan_outfit') {
    // Huge signature thick black eyebrows (Shinchan's #1 iconic feature!)
    ctx.fillStyle = '#090a0d';
    ctx.beginPath(); ctx.roundRect(cx - eyeGap - 28, eyeY - 56, 56, 26, 12); ctx.fill();
    ctx.beginPath(); ctx.roundRect(cx + eyeGap - 28, eyeY - 56, 56, 26, 12); ctx.fill();
    // Big round expressive cartoon eyes with bold upper lash & white shine
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#090a0d';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(ex, eyeY - 8, 17, 19, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#090a0d';
      ctx.beginPath(); ctx.arc(ex, eyeY - 7, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + 3, eyeY - 12, 4.2, 0, Math.PI * 2); ctx.fill();
    });
    // Cute soft pink rosy ovals on puffy cheeks
    ctx.fillStyle = 'rgba(248, 113, 113, 0.34)';
    ctx.beginPath(); ctx.ellipse(cx - 54, eyeY + 26, 18, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 54, eyeY + 26, 18, 11, 0, 0, Math.PI * 2); ctx.fill();
    // Iconic cheeky oval laughing mouth
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#090a0d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx + 6, eyeY + 46, 26, 16, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#991b1b';
    ctx.beginPath(); ctx.ellipse(cx + 6, eyeY + 40, 18, 6, 0, 0, Math.PI); ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Dedicated ultra-realistic face print for Samay Raina (natural non-cartoon proportions, shading & combed beard!)
  if (preset.accessory === 'samay_flannel') {
    // Soft natural forehead & cheek warmth shading
    const cheekGrad = ctx.createRadialGradient(cx, eyeY + 8, 22, cx, eyeY + 8, 128);
    cheekGrad.addColorStop(0, 'rgba(255, 224, 198, 0.22)');
    cheekGrad.addColorStop(1, 'rgba(130, 82, 54, 0.16)');
    ctx.fillStyle = cheekGrad;
    ctx.fillRect(0, 0, 512, 256);
    // Natural tapered thick dark eyebrows
    ctx.fillStyle = '#1b1410';
    ctx.beginPath();
    ctx.moveTo(cx - eyeGap - 22, eyeY - 22);
    ctx.quadraticCurveTo(cx - eyeGap - 2, eyeY - 34, cx - eyeGap + 18, eyeY - 26);
    ctx.quadraticCurveTo(cx - eyeGap - 2, eyeY - 22, cx - eyeGap - 22, eyeY - 17);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + eyeGap + 22, eyeY - 22);
    ctx.quadraticCurveTo(cx + eyeGap + 2, eyeY - 34, cx + eyeGap - 18, eyeY - 26);
    ctx.quadraticCurveTo(cx + eyeGap + 2, eyeY - 22, cx + eyeGap + 22, eyeY - 17);
    ctx.closePath();
    ctx.fill();
    // Subtle realistic almond eyes with dark brown irises & soft under-eye crease
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f5f0';
      ctx.beginPath(); ctx.ellipse(ex, eyeY - 2, 13, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2d1c12';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 6.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0e0a08';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(ex + 2.2, eyeY - 4.2, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1c1512';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(ex - 13, eyeY - 3); ctx.quadraticCurveTo(ex, eyeY - 12, ex + 13, eyeY - 3); ctx.stroke();
      ctx.strokeStyle = 'rgba(130, 82, 54, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(ex, eyeY + 5, 11, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    });
    // Subtle nose bridge & nostril shadows
    ctx.strokeStyle = 'rgba(128, 82, 52, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(cx - 2, eyeY - 6); ctx.lineTo(cx - 3, eyeY + 13); ctx.quadraticCurveTo(cx, eyeY + 17, cx + 5, eyeY + 13); ctx.stroke();
    // Realistic combed short dark beard & mustache blending into cheeks
    const bGrad = ctx.createLinearGradient(cx, eyeY + 16, cx, eyeY + 94);
    bGrad.addColorStop(0, 'rgba(30, 22, 18, 0.72)');
    bGrad.addColorStop(0.45, '#1d1512');
    bGrad.addColorStop(1, '#120d0b');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 60, eyeY + 14);
    ctx.quadraticCurveTo(cx - 56, eyeY + 88, cx, eyeY + 94);
    ctx.quadraticCurveTo(cx + 56, eyeY + 88, cx + 60, eyeY + 14);
    ctx.lineTo(cx + 43, eyeY + 29);
    ctx.quadraticCurveTo(cx + 22, eyeY + 46, cx, eyeY + 48);
    ctx.quadraticCurveTo(cx - 22, eyeY + 46, cx - 43, eyeY + 29);
    ctx.closePath();
    ctx.fill();
    // Fine combed facial hair texture strokes
    ctx.strokeStyle = 'rgba(14, 10, 8, 0.55)';
    ctx.lineWidth = 1.6;
    for (let bx = -46; bx <= 46; bx += 5) {
      ctx.beginPath(); ctx.moveTo(cx + bx, eyeY + 38); ctx.lineTo(cx + bx * 0.9, eyeY + 74); ctx.stroke();
    }
    ctx.fillStyle = '#1b1411';
    ctx.beginPath(); ctx.ellipse(cx - 14, eyeY + 26, 17, 6.2, -0.10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 14, eyeY + 26, 17, 6.2, 0.10, 0, Math.PI * 2); ctx.fill();
    // Natural understated charismatic smile
    ctx.strokeStyle = '#6d3f34';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(cx - 19, eyeY + 36); ctx.quadraticCurveTo(cx + 2, eyeY + 44, cx + 21, eyeY + 34); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Realistic Jethalal face print matching the uploaded photo (iconic mustache, arched brows, warm skin!)
  if (preset.accessory === 'jethalal_shirt') {
    const faceGrad = ctx.createRadialGradient(cx, eyeY + 12, 24, cx, eyeY + 12, 128);
    faceGrad.addColorStop(0, 'rgba(255, 224, 194, 0.25)');
    faceGrad.addColorStop(1, 'rgba(138, 86, 52, 0.20)');
    ctx.fillStyle = faceGrad;
    ctx.fillRect(0, 0, 512, 256);
    // Expressive slightly raised dark eyebrows (classic Jethalal worried-funny look!)
    ctx.fillStyle = '#181412';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 22, eyeY - 22); ctx.quadraticCurveTo(cx - eyeGap, eyeY - 36, cx - eyeGap + 18, eyeY - 28); ctx.quadraticCurveTo(cx - eyeGap, eyeY - 24, cx - eyeGap - 22, eyeY - 17); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 22, eyeY - 22); ctx.quadraticCurveTo(cx + eyeGap, eyeY - 36, cx + eyeGap - 18, eyeY - 28); ctx.quadraticCurveTo(cx + eyeGap, eyeY - 24, cx + eyeGap + 22, eyeY - 17); ctx.closePath(); ctx.fill();
    // Subtle forehead creases
    ctx.strokeStyle = 'rgba(128, 78, 48, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 28, eyeY - 40); ctx.quadraticCurveTo(cx, eyeY - 44, cx + 28, eyeY - 40); ctx.stroke();
    // Realistic warm dark almond eyes
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f5f0';
      ctx.beginPath(); ctx.ellipse(ex, eyeY - 2, 12.5, 8.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2d1c12';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0d0907';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 3.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(ex + 2, eyeY - 4, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1d1612';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(ex - 12.5, eyeY - 3); ctx.quadraticCurveTo(ex, eyeY - 11, ex + 12.5, eyeY - 3); ctx.stroke();
    });
    // Natural nose bridge & subtle cheek smile lines
    ctx.strokeStyle = 'rgba(120, 72, 46, 0.36)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cx, eyeY - 8); ctx.lineTo(cx - 2, eyeY + 13); ctx.quadraticCurveTo(cx, eyeY + 18, cx + 8, eyeY + 12); ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 72, 46, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 22, eyeY + 18); ctx.quadraticCurveTo(cx - 38, eyeY + 34, cx - 34, eyeY + 48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 22, eyeY + 18); ctx.quadraticCurveTo(cx + 38, eyeY + 34, cx + 34, eyeY + 48); ctx.stroke();
    // Iconic neat thick rectangular black MUSTACHE (Jethalal's signature!)
    ctx.fillStyle = '#141210';
    ctx.beginPath();
    ctx.roundRect(cx - 32, eyeY + 21, 64, 12.5, 4);
    ctx.fill();
    // Classic slight downturn pouted expression matching uploaded photo!
    ctx.strokeStyle = '#7c4538';
    ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(cx, eyeY + 52, 18, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Realistic MrBeast face print (friendly wide signature smile, sandy brows & neat light stubble!)
  if (preset.accessory === 'mrbeast_hoodie') {
    const faceGrad = ctx.createRadialGradient(cx, eyeY + 10, 22, cx, eyeY + 10, 128);
    faceGrad.addColorStop(0, 'rgba(255, 232, 214, 0.22)');
    faceGrad.addColorStop(1, 'rgba(148, 98, 66, 0.14)');
    ctx.fillStyle = faceGrad;
    ctx.fillRect(0, 0, 512, 256);
    // Natural sandy-brown eyebrows
    ctx.fillStyle = '#5c432b';
    ctx.beginPath(); ctx.roundRect(cx - eyeGap - 19, eyeY - 29, 38, 8.5, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(cx + eyeGap - 19, eyeY - 29, 38, 8.5, 4); ctx.fill();
    // Bright blue-hazel realistic almond eyes
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#faf8f5';
      ctx.beginPath(); ctx.ellipse(ex, eyeY - 2, 12.5, 8.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3b82b6';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath(); ctx.arc(ex + 2, eyeY - 4, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2b1d';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(ex - 12.5, eyeY - 3); ctx.quadraticCurveTo(ex, eyeY - 11, ex + 12.5, eyeY - 3); ctx.stroke();
    });
    // Light trimmed sandy-brown beard & mustache
    const bGrad = ctx.createLinearGradient(cx, eyeY + 18, cx, eyeY + 90);
    bGrad.addColorStop(0, 'rgba(92, 67, 43, 0.50)');
    bGrad.addColorStop(0.55, 'rgba(92, 67, 43, 0.72)');
    bGrad.addColorStop(1, 'rgba(72, 52, 32, 0.80)');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 56, eyeY + 18);
    ctx.quadraticCurveTo(cx - 52, eyeY + 86, cx, eyeY + 92);
    ctx.quadraticCurveTo(cx + 52, eyeY + 86, cx + 56, eyeY + 18);
    ctx.lineTo(cx + 42, eyeY + 32);
    ctx.quadraticCurveTo(cx, eyeY + 46, cx - 42, eyeY + 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(92, 67, 43, 0.72)';
    ctx.beginPath(); ctx.ellipse(cx, eyeY + 23, 24, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    // Friendly wide signature smile
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#5c3a2e';
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(cx, eyeY + 32, 26, 0.08 * Math.PI, 0.92 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Hajime Nagumo face print: sharp crimson left eye + iconic black eyepatch strap over right eye!
  if (preset.accessory === 'hajime_coat') {
    // Eyepatch strap diagonally across forehead/cheek
    ctx.strokeStyle = '#111216';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(cx - 120, eyeY - 38); ctx.lineTo(cx + 120, eyeY + 14); ctx.stroke();
    // Fierce crimson left eye (viewer's right)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(cx + eyeGap, eyeY, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.arc(cx + eyeGap, eyeY, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#450a0a';
    ctx.beginPath(); ctx.arc(cx + eyeGap, eyeY, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fca5a5';
    ctx.beginPath(); ctx.arc(cx + eyeGap + 2.5, eyeY - 3, 2, 0, Math.PI * 2); ctx.fill();
    // Sharp white eyebrow
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx + eyeGap - 18, eyeY - 22); ctx.lineTo(cx + eyeGap + 18, eyeY - 26); ctx.stroke();
    // Solid black medical/tactical eyepatch over right eye (viewer's left)
    ctx.fillStyle = '#0e0f14';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(cx - eyeGap - 22, eyeY - 18, 44, 34, 9); ctx.fill(); ctx.stroke();
    // Stoic confident smirk
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(cx - 18, eyeY + 34); ctx.quadraticCurveTo(cx + 4, eyeY + 40, cx + 22, eyeY + 29); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Sung Jinwoo face print: intense glowing violet-blue Shadow Monarch eyes & sharp gaze!
  if (preset.accessory === 'jinwoo_cloak') {
    ctx.fillStyle = '#11131b';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 20, eyeY - 20); ctx.lineTo(cx - eyeGap + 18, eyeY - 28); ctx.lineTo(cx - eyeGap + 16, eyeY - 22); ctx.lineTo(cx - eyeGap - 20, eyeY - 14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 20, eyeY - 20); ctx.lineTo(cx + eyeGap - 18, eyeY - 28); ctx.lineTo(cx + eyeGap - 16, eyeY - 22); ctx.lineTo(cx + eyeGap + 20, eyeY - 14); ctx.closePath(); ctx.fill();
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      // Soft glowing Shadow Monarch aura behind eyes
      const glow = ctx.createRadialGradient(ex, eyeY, 2, ex, eyeY, 22);
      glow.addColorStop(0, 'rgba(99, 102, 241, 0.85)');
      glow.addColorStop(0.55, 'rgba(34, 211, 238, 0.35)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(ex, eyeY, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, 13, 6.5, s * -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(ex, eyeY, 5, 0, Math.PI * 2); ctx.fill();
    });
    // Calm stoic sharp expression
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - 18, eyeY + 34); ctx.quadraticCurveTo(cx, eyeY + 38, cx + 18, eyeY + 32); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Realistic Vladimir Putin face print: calm steel-blue eyes, light ash brows, subtle lines & composed expression
  if (preset.accessory === 'putin_suit') {
    const faceGrad = ctx.createRadialGradient(cx, eyeY + 10, 22, cx, eyeY + 10, 128);
    faceGrad.addColorStop(0, 'rgba(255, 232, 218, 0.22)');
    faceGrad.addColorStop(1, 'rgba(138, 98, 76, 0.16)');
    ctx.fillStyle = faceGrad;
    ctx.fillRect(0, 0, 512, 256);
    // Light ash-blonde straight eyebrows
    ctx.fillStyle = '#9c8f7a';
    ctx.beginPath(); ctx.roundRect(cx - eyeGap - 18, eyeY - 24, 34, 6.5, 3); ctx.fill();
    ctx.beginPath(); ctx.roundRect(cx + eyeGap - 16, eyeY - 24, 34, 6.5, 3); ctx.fill();
    // Calm narrow steel-blue almond eyes
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f5f0';
      ctx.beginPath(); ctx.ellipse(ex, eyeY - 2, 11.5, 6.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5b7f9c';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 5.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.beginPath(); ctx.arc(ex + 1.8, eyeY - 3.6, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6b5c4d';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(ex - 11.5, eyeY - 3); ctx.quadraticCurveTo(ex, eyeY - 9, ex + 11.5, eyeY - 3); ctx.stroke();
    });
    // Subtle nose bridge & forehead lines
    ctx.strokeStyle = 'rgba(130, 88, 66, 0.30)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(cx, eyeY - 8); ctx.lineTo(cx, eyeY + 14); ctx.quadraticCurveTo(cx + 3, eyeY + 18, cx + 6, eyeY + 13); ctx.stroke();
    ctx.strokeStyle = 'rgba(130, 88, 66, 0.18)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - 28, eyeY - 38); ctx.quadraticCurveTo(cx, eyeY - 40, cx + 28, eyeY - 38); ctx.stroke();
    // Composed calm neutral mouth
    ctx.strokeStyle = '#8b5e50';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(cx - 19, eyeY + 36); ctx.quadraticCurveTo(cx, eyeY + 38, cx + 19, eyeY + 35); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Realistic Monkey D. Luffy face: small stitched scar under left eye, warm brown eyes & fearless grin!
  if (preset.accessory === 'luffy_outfit') {
    const fg = ctx.createRadialGradient(cx, eyeY + 10, 22, cx, eyeY + 10, 128);
    fg.addColorStop(0, 'rgba(255,226,198,0.22)'); fg.addColorStop(1, 'rgba(138,88,56,0.16)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#181412'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 18, eyeY - 24); ctx.quadraticCurveTo(cx - eyeGap, eyeY - 32, cx - eyeGap + 16, eyeY - 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap - 16, eyeY - 26); ctx.quadraticCurveTo(cx + eyeGap, eyeY - 32, cx + eyeGap + 18, eyeY - 24); ctx.stroke();
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f5f0'; ctx.beginPath(); ctx.ellipse(ex, eyeY, 13.5, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a120d'; ctx.beginPath(); ctx.arc(ex, eyeY, 7.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex + 2.5, eyeY - 3.5, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#181412'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(ex - 13, eyeY - 2); ctx.quadraticCurveTo(ex, eyeY - 12, ex + 13, eyeY - 2); ctx.stroke();
    });
    // Signature tiny stitched scar beneath his left eye (viewer's right)
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cx + eyeGap - 12, eyeY + 19); ctx.quadraticCurveTo(cx + eyeGap + 2, eyeY + 23, cx + eyeGap + 14, eyeY + 19); ctx.stroke();
    [-6, 2, 9].forEach((ox) => { ctx.beginPath(); ctx.moveTo(cx + eyeGap + ox, eyeY + 16); ctx.lineTo(cx + eyeGap + ox, eyeY + 25); ctx.stroke(); });
    // Confident wide captain grin
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#2c1810'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(cx, eyeY + 30, 28, 0.08 * Math.PI, 0.92 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Realistic Roronoa Zoro face: vertical scar over closed left eye, fierce right eye & sharp smirk!
  if (preset.accessory === 'zoro_coat') {
    const fg = ctx.createRadialGradient(cx, eyeY + 10, 22, cx, eyeY + 10, 128);
    fg.addColorStop(0, 'rgba(255,228,204,0.20)'); fg.addColorStop(1, 'rgba(130,86,58,0.18)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#245c32';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 20, eyeY - 22); ctx.lineTo(cx - eyeGap + 16, eyeY - 28); ctx.lineTo(cx - eyeGap + 15, eyeY - 22); ctx.lineTo(cx - eyeGap - 20, eyeY - 16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 20, eyeY - 22); ctx.lineTo(cx + eyeGap - 16, eyeY - 28); ctx.lineTo(cx + eyeGap - 15, eyeY - 22); ctx.lineTo(cx + eyeGap + 20, eyeY - 16); ctx.closePath(); ctx.fill();
    // Fierce sharp right eye (viewer's left)
    const rx = cx - eyeGap;
    ctx.fillStyle = '#f8f5f0'; ctx.beginPath(); ctx.ellipse(rx, eyeY, 13, 7.5, 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#18181b'; ctx.beginPath(); ctx.arc(rx, eyeY, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(rx + 2, eyeY - 2.2, 1.8, 0, Math.PI * 2); ctx.fill();
    // Closed left eye (viewer's right) with iconic VERTICAL scar cutting straight across!
    const lx = cx + eyeGap;
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(lx - 14, eyeY + 1); ctx.lineTo(lx + 14, eyeY - 2); ctx.stroke();
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(lx + 1, eyeY - 28); ctx.lineTo(lx - 2, eyeY + 32); ctx.stroke();
    // Stoic slight smirk
    ctx.strokeStyle = '#3b241c'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(cx - 18, eyeY + 36); ctx.quadraticCurveTo(cx + 4, eyeY + 39, cx + 22, eyeY + 31); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Realistic Toji Fushiguro face: cold dark-emerald eyes, signature mouth-corner scar & calm menacing smirk!
  if (preset.accessory === 'toji_fit') {
    const fg = ctx.createRadialGradient(cx, eyeY + 10, 22, cx, eyeY + 10, 128);
    fg.addColorStop(0, 'rgba(255,228,208,0.20)'); fg.addColorStop(1, 'rgba(124,84,60,0.18)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#14151c';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 20, eyeY - 22); ctx.lineTo(cx - eyeGap + 18, eyeY - 27); ctx.lineTo(cx - eyeGap + 17, eyeY - 21); ctx.lineTo(cx - eyeGap - 20, eyeY - 16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 20, eyeY - 22); ctx.lineTo(cx + eyeGap - 18, eyeY - 27); ctx.lineTo(cx + eyeGap - 17, eyeY - 21); ctx.lineTo(cx + eyeGap + 20, eyeY - 16); ctx.closePath(); ctx.fill();
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f5f0'; ctx.beginPath(); ctx.ellipse(ex, eyeY, 13, 6.8, s * -0.06, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#065f46'; ctx.beginPath(); ctx.arc(ex, eyeY, 5.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090a0d'; ctx.beginPath(); ctx.arc(ex, eyeY, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(ex + 1.8, eyeY - 2, 1.5, 0, Math.PI * 2); ctx.fill();
    });
    // Signature vertical scar right at the corner of his mouth (viewer's right)
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cx + 22, eyeY + 26); ctx.lineTo(cx + 21, eyeY + 52); ctx.stroke();
    // Calm fearless smirk
    ctx.strokeStyle = '#2d1c16'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(cx - 18, eyeY + 36); ctx.quadraticCurveTo(cx + 4, eyeY + 42, cx + 22, eyeY + 32); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Realistic Moana face: sun-kissed warm skin, natural sculpted brows, warm dark brown almond eyes & confident smile!
  if (preset.accessory === 'moana_outfit') {
    const fg = ctx.createRadialGradient(cx, eyeY + 12, 20, cx, eyeY + 12, 132);
    fg.addColorStop(0, 'rgba(255,212,175,0.22)'); fg.addColorStop(0.65, 'rgba(182,118,74,0.08)'); fg.addColorStop(1, 'rgba(104,58,32,0.22)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    // Soft cheek warmth & subtle nose bridge shadow
    [-1, 1].forEach((s) => {
      const cg = ctx.createRadialGradient(cx + s * 62, eyeY + 28, 4, cx + s * 62, eyeY + 28, 30);
      cg.addColorStop(0, 'rgba(196,94,72,0.18)'); cg.addColorStop(1, 'rgba(196,94,72,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx + s * 62, eyeY + 28, 30, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(116,68,42,0.24)';
    ctx.beginPath(); ctx.ellipse(cx, eyeY + 18, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,228,204,0.24)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, eyeY - 4); ctx.lineTo(cx, eyeY + 14); ctx.stroke();
    // Natural feathered dark brows
    ctx.strokeStyle = '#2c1810'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 18, eyeY - 22); ctx.quadraticCurveTo(cx - eyeGap - 2, eyeY - 31, cx - eyeGap + 16, eyeY - 25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 18, eyeY - 22); ctx.quadraticCurveTo(cx + eyeGap + 2, eyeY - 31, cx + eyeGap - 16, eyeY - 25); ctx.stroke();
    // Realistic warm espresso almond eyes with soft lashes
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f3ee'; ctx.beginPath(); ctx.ellipse(ex, eyeY, 13.5, 9.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3b2114'; ctx.beginPath(); ctx.arc(ex, eyeY, 6.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#120a06'; ctx.beginPath(); ctx.arc(ex, eyeY, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.beginPath(); ctx.arc(ex + 2.2, eyeY - 2.6, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1f120c'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(ex - 13.5, eyeY - 1); ctx.quadraticCurveTo(ex, eyeY - 11, ex + 13.5, eyeY - 1); ctx.stroke();
    });
    // Natural warm rose-terracotta lips in gentle confident smile
    ctx.fillStyle = '#a05248';
    ctx.beginPath(); ctx.moveTo(cx - 21, eyeY + 38); ctx.quadraticCurveTo(cx, eyeY + 50, cx + 21, eyeY + 38); ctx.quadraticCurveTo(cx, eyeY + 41, cx - 21, eyeY + 38); ctx.fill();
    ctx.strokeStyle = '#6f322a'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - 21, eyeY + 38); ctx.quadraticCurveTo(cx, eyeY + 44, cx + 21, eyeY + 38); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Realistic Elsa (Frozen) face: cool fair Nordic skin, icy steel-blue eyes, sculpted rose lips & regal serenity!
  if (preset.accessory === 'elsa_gown') {
    const fg = ctx.createRadialGradient(cx, eyeY + 12, 20, cx, eyeY + 12, 132);
    fg.addColorStop(0, 'rgba(255,248,244,0.28)'); fg.addColorStop(1, 'rgba(176,144,136,0.20)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    [-1, 1].forEach((s) => {
      const cg = ctx.createRadialGradient(cx + s * 60, eyeY + 26, 4, cx + s * 60, eyeY + 26, 28);
      cg.addColorStop(0, 'rgba(225,134,152,0.20)'); cg.addColorStop(1, 'rgba(225,134,152,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx + s * 60, eyeY + 26, 28, 0, Math.PI * 2); ctx.fill();
      // Subtle cool lavender-frost eyeshadow
      const es = ctx.createRadialGradient(cx + s * eyeGap, eyeY - 7, 3, cx + s * eyeGap, eyeY - 7, 19);
      es.addColorStop(0, 'rgba(147,120,175,0.26)'); es.addColorStop(1, 'rgba(147,120,175,0)');
      ctx.fillStyle = es; ctx.beginPath(); ctx.arc(cx + s * eyeGap, eyeY - 7, 19, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(154,116,104,0.18)';
    ctx.beginPath(); ctx.ellipse(cx, eyeY + 17, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9c8662'; ctx.lineWidth = 3.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 17, eyeY - 22); ctx.quadraticCurveTo(cx - eyeGap - 2, eyeY - 31, cx - eyeGap + 15, eyeY - 25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 17, eyeY - 22); ctx.quadraticCurveTo(cx + eyeGap + 2, eyeY - 31, cx + eyeGap - 15, eyeY - 25); ctx.stroke();
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8fbff'; ctx.beginPath(); ctx.ellipse(ex, eyeY, 13.5, 9.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(ex, eyeY, 6.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0c4a6e'; ctx.beginPath(); ctx.arc(ex, eyeY, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#082f49'; ctx.beginPath(); ctx.arc(ex, eyeY, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.arc(ex + 2.2, eyeY - 2.6, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3f2e28'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(ex - 13.5, eyeY - 1); ctx.quadraticCurveTo(ex, eyeY - 11, ex + 13.5, eyeY - 1); ctx.stroke();
    });
    ctx.fillStyle = '#c06c84';
    ctx.beginPath(); ctx.moveTo(cx - 19, eyeY + 38); ctx.quadraticCurveTo(cx, eyeY + 48, cx + 19, eyeY + 38); ctx.quadraticCurveTo(cx, eyeY + 40, cx - 19, eyeY + 38); ctx.fill();
    ctx.strokeStyle = '#8b4258'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx - 18, eyeY + 38); ctx.quadraticCurveTo(cx, eyeY + 42, cx + 18, eyeY + 38); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Realistic Wednesday Addams face: alabaster porcelain skin, dark gothic shadow, piercing espresso eyes & deadpan poise!
  if (preset.accessory === 'wednesday_dress') {
    const fg = ctx.createRadialGradient(cx, eyeY + 12, 18, cx, eyeY + 12, 132);
    fg.addColorStop(0, 'rgba(255,250,248,0.28)'); fg.addColorStop(1, 'rgba(136,120,124,0.20)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    // Subtle sculpted smoky grey-plum eyeshadow & cheek contour
    [-1, 1].forEach((s) => {
      const es = ctx.createRadialGradient(cx + s * eyeGap, eyeY - 3, 4, cx + s * eyeGap, eyeY - 3, 21);
      es.addColorStop(0, 'rgba(42,34,42,0.34)'); es.addColorStop(1, 'rgba(42,34,42,0)');
      ctx.fillStyle = es; ctx.beginPath(); ctx.arc(cx + s * eyeGap, eyeY - 3, 21, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(124,104,106,0.18)';
    ctx.beginPath(); ctx.ellipse(cx, eyeY + 17, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#141316'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 18, eyeY - 22); ctx.lineTo(cx - eyeGap + 15, eyeY - 21); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 18, eyeY - 22); ctx.lineTo(cx + eyeGap - 15, eyeY - 21); ctx.stroke();
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f5f2f0'; ctx.beginPath(); ctx.ellipse(ex, eyeY, 13, 8.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1c1512'; ctx.beginPath(); ctx.arc(ex, eyeY, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090707'; ctx.beginPath(); ctx.arc(ex, eyeY, 3.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.beginPath(); ctx.arc(ex + 1.8, eyeY - 2.2, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0e0c0d'; ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.moveTo(ex - 13.5, eyeY - 2); ctx.quadraticCurveTo(ex, eyeY - 10.5, ex + 13.5, eyeY - 2); ctx.stroke();
    });
    // Calm poised deadpan matte plum-berry lips
    ctx.fillStyle = '#6d454c';
    ctx.beginPath(); ctx.ellipse(cx, eyeY + 38, 17, 4.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#382024'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - 18, eyeY + 38); ctx.lineTo(cx + 18, eyeY + 38); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Realistic Maleficent face: sharp contoured cheekbones, fierce emerald-green eyes & deep matte crimson lips!
  if (preset.accessory === 'maleficent_gown') {
    const fg = ctx.createRadialGradient(cx, eyeY + 12, 18, cx, eyeY + 12, 134);
    fg.addColorStop(0, 'rgba(255,248,244,0.28)'); fg.addColorStop(1, 'rgba(116,96,104,0.26)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    // Razor-sharp sculpted cheekbone hollows
    [-1, 1].forEach((s) => {
      ctx.fillStyle = 'rgba(84,64,72,0.26)';
      ctx.beginPath(); ctx.moveTo(cx + s * 42, eyeY + 34); ctx.quadraticCurveTo(cx + s * 76, eyeY + 28, cx + s * 102, eyeY + 8); ctx.lineTo(cx + s * 102, eyeY + 28); ctx.quadraticCurveTo(cx + s * 72, eyeY + 42, cx + s * 42, eyeY + 34); ctx.fill();
      const es = ctx.createRadialGradient(cx + s * eyeGap, eyeY - 6, 3, cx + s * eyeGap, eyeY - 6, 20);
      es.addColorStop(0, 'rgba(32,20,44,0.40)'); es.addColorStop(1, 'rgba(32,20,44,0)');
      ctx.fillStyle = es; ctx.beginPath(); ctx.arc(cx + s * eyeGap, eyeY - 6, 20, 0, Math.PI * 2); ctx.fill();
    });
    // High dramatic dark arched brows
    ctx.strokeStyle = '#111014'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 18, eyeY - 21); ctx.quadraticCurveTo(cx - eyeGap - 2, eyeY - 36, cx - eyeGap + 15, eyeY - 25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 18, eyeY - 21); ctx.quadraticCurveTo(cx + eyeGap + 2, eyeY - 36, cx + eyeGap - 15, eyeY - 25); ctx.stroke();
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f8f5'; ctx.beginPath(); ctx.ellipse(ex, eyeY, 13.5, 7.6, s * -0.10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#10b981'; ctx.beginPath(); ctx.arc(ex, eyeY, 5.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#064e3b'; ctx.beginPath(); ctx.arc(ex, eyeY, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#09090b'; ctx.beginPath(); ctx.arc(ex, eyeY, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.beginPath(); ctx.arc(ex + 1.8, eyeY - 2.1, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#09080b'; ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.moveTo(ex - 14, eyeY - 1); ctx.quadraticCurveTo(ex, eyeY - 10, ex + 14, eyeY - 2); ctx.stroke();
    });
    // Iconic deep velvet crimson lips
    ctx.fillStyle = '#881337';
    ctx.beginPath(); ctx.moveTo(cx - 21, eyeY + 38); ctx.quadraticCurveTo(cx - 6, eyeY + 31, cx, eyeY + 35); ctx.quadraticCurveTo(cx + 6, eyeY + 31, cx + 21, eyeY + 38); ctx.quadraticCurveTo(cx, eyeY + 49, cx - 21, eyeY + 38); ctx.fill();
    ctx.strokeStyle = '#4c0519'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx - 20, eyeY + 38); ctx.quadraticCurveTo(cx, eyeY + 41, cx + 20, eyeY + 38); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Realistic Custom Red Street Style face: warm natural skin, expressive dark eyes, soft brows & confident smirk!
  if (preset.accessory === 'red_street_fit') {
    const fg = ctx.createRadialGradient(cx, eyeY + 12, 20, cx, eyeY + 12, 130);
    fg.addColorStop(0, 'rgba(255,222,196,0.22)'); fg.addColorStop(1, 'rgba(116,74,48,0.20)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    [-1, 1].forEach((s) => {
      const cg = ctx.createRadialGradient(cx + s * 60, eyeY + 27, 4, cx + s * 60, eyeY + 27, 26);
      cg.addColorStop(0, 'rgba(202,102,86,0.18)'); cg.addColorStop(1, 'rgba(202,102,86,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx + s * 60, eyeY + 27, 26, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(116,74,48,0.22)';
    ctx.beginPath(); ctx.ellipse(cx, eyeY + 17, 8, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1f1612'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 18, eyeY - 22); ctx.quadraticCurveTo(cx - eyeGap - 2, eyeY - 30, cx - eyeGap + 15, eyeY - 25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 18, eyeY - 22); ctx.quadraticCurveTo(cx + eyeGap + 2, eyeY - 30, cx + eyeGap - 15, eyeY - 25); ctx.stroke();
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f5f2'; ctx.beginPath(); ctx.ellipse(ex, eyeY, 13.5, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2d1c14'; ctx.beginPath(); ctx.arc(ex, eyeY, 6.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#110a07'; ctx.beginPath(); ctx.arc(ex, eyeY, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.beginPath(); ctx.arc(ex + 2, eyeY - 2.4, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#17110e'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(ex - 13.5, eyeY - 1); ctx.quadraticCurveTo(ex, eyeY - 11, ex + 13.5, eyeY - 1); ctx.stroke();
    });
    // Relaxed cool rose-brown smirk where lollipop stick sits naturally at viewer's right corner
    ctx.fillStyle = '#9e504a';
    ctx.beginPath(); ctx.moveTo(cx - 19, eyeY + 38); ctx.quadraticCurveTo(cx + 2, eyeY + 46, cx + 21, eyeY + 34); ctx.quadraticCurveTo(cx, eyeY + 39, cx - 19, eyeY + 38); ctx.fill();
    ctx.strokeStyle = '#682c28'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - 19, eyeY + 38); ctx.quadraticCurveTo(cx + 2, eyeY + 42, cx + 21, eyeY + 34); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Realistic Draken (Ken Ryuguji - Tokyo Revengers): sharp calm gaze, shaved-side buzz & iconic coiled black DRAGON TATTOO on left temple!
  if (preset.accessory === 'draken_coat') {
    const fg = ctx.createRadialGradient(cx, eyeY + 12, 20, cx, eyeY + 12, 132);
    fg.addColorStop(0, 'rgba(255,228,204,0.20)'); fg.addColorStop(1, 'rgba(116,78,52,0.22)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, 512, 256);
    // Subtle shaved-buzz fade on both temples
    ctx.fillStyle = 'rgba(24,22,20,0.18)';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillRect(384, 0, 128, 128);
    // Iconic coiled BLACK DRAGON TATTOO on left temple (viewer's right, cx + 98..156)!
    ctx.strokeStyle = '#111318'; ctx.lineWidth = 5.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 102, eyeY - 22);
    ctx.bezierCurveTo(cx + 132, eyeY - 40, cx + 150, eyeY - 8, cx + 122, eyeY + 4);
    ctx.bezierCurveTo(cx + 96, eyeY + 14, cx + 142, eyeY + 36, cx + 114, eyeY + 54);
    ctx.stroke();
    ctx.fillStyle = '#111318';
    ctx.beginPath(); ctx.moveTo(cx + 102, eyeY - 22); ctx.lineTo(cx + 92, eyeY - 32); ctx.lineTo(cx + 112, eyeY - 29); ctx.closePath(); ctx.fill();
    [-10, 8, 28].forEach((oy) => {
      ctx.beginPath(); ctx.moveTo(cx + 126, eyeY + oy); ctx.lineTo(cx + 140, eyeY + oy - 8); ctx.stroke();
    });
    // Sharp determined golden-blonde/dark brows
    ctx.strokeStyle = '#785e2a'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 18, eyeY - 22); ctx.lineTo(cx - eyeGap + 15, eyeY - 27); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 18, eyeY - 22); ctx.lineTo(cx + eyeGap - 15, eyeY - 27); ctx.stroke();
    // Fierce narrow dark eyes
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeGap;
      ctx.fillStyle = '#f8f5f0'; ctx.beginPath(); ctx.ellipse(ex, eyeY, 13.5, 7.6, s * -0.08, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#18181b'; ctx.beginPath(); ctx.arc(ex, eyeY, 5.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.beginPath(); ctx.arc(ex + 2, eyeY - 2.1, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#141210'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(ex - 13.5, eyeY - 1); ctx.quadraticCurveTo(ex, eyeY - 9.5, ex + 13.5, eyeY - 1); ctx.stroke();
    });
    // Calm stoic badass smirk
    ctx.strokeStyle = '#38221a'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(cx - 18, eyeY + 37); ctx.quadraticCurveTo(cx + 4, eyeY + 41, cx + 22, eyeY + 32); ctx.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  // Expressive eyebrows
  ctx.strokeStyle =
    preset.accessory === 'thor_armor'
      ? '#9e7630'
      : preset.accessory === 'modi_jacket'
      ? '#cbd5e1'
      : '#1b1613';
  ctx.lineWidth = (preset.accessory as string) === 'samay_flannel' ? 9 : 7;
  ctx.lineCap = 'round';
  if (preset.expression === 'cool' || preset.expression === 'calm') {
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 16, eyeY - 26); ctx.lineTo(cx - eyeGap + 14, eyeY - 28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap - 14, eyeY - 28); ctx.lineTo(cx + eyeGap + 16, eyeY - 26); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 15, eyeY - 26); ctx.quadraticCurveTo(cx - eyeGap, eyeY - 38, cx - eyeGap + 15, eyeY - 28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap - 15, eyeY - 28); ctx.quadraticCurveTo(cx + eyeGap, eyeY - 38, cx + eyeGap + 15, eyeY - 26); ctx.stroke();
  }

  // Eyes (electric sky-blue lightning eyes for Thor!)
  ctx.fillStyle = preset.accessory === 'thor_armor' ? '#38bdf8' : '#141414';
  ctx.beginPath(); ctx.arc(cx - eyeGap, eyeY, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = preset.accessory === 'thor_armor' ? '#e0f2fe' : '#ffffff';
  ctx.beginPath(); ctx.arc(cx - eyeGap + 3, eyeY - 4, 3.8, 0, Math.PI * 2); ctx.fill();

  if (preset.expression === 'wink') {
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx + eyeGap, eyeY + 2, 12, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else {
    ctx.fillStyle = preset.accessory === 'thor_armor' ? '#38bdf8' : '#141414';
    ctx.beginPath(); ctx.arc(cx + eyeGap, eyeY, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = preset.accessory === 'thor_armor' ? '#e0f2fe' : '#ffffff';
    ctx.beginPath(); ctx.arc(cx + eyeGap + 3, eyeY - 4, 3.8, 0, Math.PI * 2); ctx.fill();
  }

  // Signature beard & mustache for Thor (golden Norse) and Samay Raina (neat dark beard matching photo!)
  if (preset.accessory === 'thor_armor') {
    ctx.fillStyle = '#a37b36';
    ctx.beginPath();
    ctx.moveTo(cx - 58, eyeY + 18);
    ctx.quadraticCurveTo(cx - 52, eyeY + 86, cx, eyeY + 90);
    ctx.quadraticCurveTo(cx + 52, eyeY + 86, cx + 58, eyeY + 18);
    ctx.lineTo(cx + 42, eyeY + 34);
    ctx.quadraticCurveTo(cx, eyeY + 52, cx - 42, eyeY + 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - 26, eyeY + 24, 52, 10);
  } else if ((preset.accessory as string) === 'samay_flannel') {
    ctx.fillStyle = '#1b1411';
    ctx.beginPath();
    ctx.moveTo(cx - 54, eyeY + 22);
    ctx.quadraticCurveTo(cx - 48, eyeY + 80, cx, eyeY + 82);
    ctx.quadraticCurveTo(cx + 48, eyeY + 80, cx + 54, eyeY + 22);
    ctx.lineTo(cx + 40, eyeY + 34);
    ctx.quadraticCurveTo(cx, eyeY + 46, cx - 40, eyeY + 34);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, eyeY + 27, 26, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset.accessory === 'modi_jacket') {
    // Realistic layered silver-white trimmed beard, mustache, laugh lines & temple shading!
    const beardGrad = ctx.createLinearGradient(cx, eyeY + 18, cx, eyeY + 96);
    beardGrad.addColorStop(0, '#f8fafc');
    beardGrad.addColorStop(0.55, '#e2e8f0');
    beardGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = beardGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 64, eyeY + 10);
    ctx.quadraticCurveTo(cx - 60, eyeY + 90, cx, eyeY + 98);
    ctx.quadraticCurveTo(cx + 60, eyeY + 90, cx + 64, eyeY + 10);
    ctx.lineTo(cx + 46, eyeY + 26);
    ctx.quadraticCurveTo(cx + 28, eyeY + 46, cx, eyeY + 48);
    ctx.quadraticCurveTo(cx - 28, eyeY + 46, cx - 46, eyeY + 26);
    ctx.closePath();
    ctx.fill();
    // Fine vertical combed hair strokes for realistic beard texture!
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
    ctx.lineWidth = 2;
    for (let bx = -46; bx <= 46; bx += 7) {
      const len = 34 + Math.cos((bx / 46) * 1.4) * 24;
      ctx.beginPath();
      ctx.moveTo(cx + bx, eyeY + 38);
      ctx.lineTo(cx + bx * 0.85, eyeY + 38 + len);
      ctx.stroke();
    }
    // Sculpted layered silver-white mustache
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(cx - 14, eyeY + 25, 19, 8, -0.14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 14, eyeY + 25, 19, 8, 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - 28, eyeY + 26); ctx.quadraticCurveTo(cx, eyeY + 19, cx + 28, eyeY + 26); ctx.stroke();
    // Subtle warm nose bridge & gentle laugh creases beside eyes
    ctx.strokeStyle = 'rgba(138, 86, 52, 0.30)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cx, eyeY - 4); ctx.lineTo(cx, eyeY + 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 16, eyeY + 2); ctx.lineTo(cx - eyeGap - 22, eyeY + 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap + 16, eyeY + 2); ctx.lineTo(cx + eyeGap + 22, eyeY + 6); ctx.stroke();
    // Soft forehead maturity crease
    ctx.strokeStyle = 'rgba(138, 86, 52, 0.20)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 34, eyeY - 38); ctx.quadraticCurveTo(cx, eyeY - 42, cx + 34, eyeY - 38); ctx.stroke();
  } else if (preset.accessory === 'messi_kit') {
    // Realistic Leo Messi neat trimmed chestnut-brown full beard, mustache & sharp brow line!
    const bGrad = ctx.createLinearGradient(cx, eyeY + 18, cx, eyeY + 90);
    bGrad.addColorStop(0, '#5a3d2b');
    bGrad.addColorStop(0.6, '#432d1f');
    bGrad.addColorStop(1, '#2f1e14');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 58, eyeY + 16);
    ctx.quadraticCurveTo(cx - 54, eyeY + 86, cx, eyeY + 92);
    ctx.quadraticCurveTo(cx + 54, eyeY + 86, cx + 58, eyeY + 16);
    ctx.lineTo(cx + 42, eyeY + 30);
    ctx.quadraticCurveTo(cx + 22, eyeY + 46, cx, eyeY + 48);
    ctx.quadraticCurveTo(cx - 22, eyeY + 46, cx - 42, eyeY + 30);
    ctx.closePath();
    ctx.fill();
    // Fine trimmed beard hair strokes
    ctx.strokeStyle = 'rgba(30, 18, 12, 0.42)';
    ctx.lineWidth = 2;
    for (let bx = -42; bx <= 42; bx += 7) {
      ctx.beginPath();
      ctx.moveTo(cx + bx, eyeY + 42);
      ctx.lineTo(cx + bx * 0.88, eyeY + 72);
      ctx.stroke();
    }
    // Trim mustache
    ctx.fillStyle = '#4a3222';
    ctx.beginPath(); ctx.ellipse(cx - 12, eyeY + 25, 16, 6.8, -0.10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 12, eyeY + 25, 16, 6.8, 0.10, 0, Math.PI * 2); ctx.fill();
    // Subtle nose bridge shading
    ctx.strokeStyle = 'rgba(138, 86, 52, 0.28)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(cx, eyeY - 4); ctx.lineTo(cx, eyeY + 13); ctx.stroke();
  }

  // Soft cheek blush dots
  ctx.fillStyle = 'rgba(225, 95, 85, 0.25)';
  ctx.beginPath(); ctx.ellipse(cx - 56, eyeY + 24, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 56, eyeY + 24, 10, 6, 0, 0, Math.PI * 2); ctx.fill();

  // Mouth
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 7;
  if (preset.expression === 'grin') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, eyeY + 34, 28, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (preset.expression === 'calm') {
    ctx.beginPath();
    ctx.arc(cx, eyeY + 28, 22, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx, eyeY + 26, 26, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
  }

  // Face-printed eyewear
  if (preset.accessory === 'glasses') {
    ctx.strokeStyle = '#3b2416';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx - eyeGap, eyeY, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + eyeGap, eyeY, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - eyeGap + 22, eyeY); ctx.lineTo(cx + eyeGap - 22, eyeY); ctx.stroke();
  } else if (preset.accessory === 'sunglasses') {
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.roundRect(cx - eyeGap - 25, eyeY - 17, 50, 34, 10); ctx.fill();
    ctx.beginPath(); ctx.roundRect(cx + eyeGap - 25, eyeY - 17, 50, 34, 10); ctx.fill();
    ctx.fillRect(cx - eyeGap + 24, eyeY - 8, (eyeGap - 24) * 2, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(cx - eyeGap - 14, eyeY - 11, 10, 6);
    ctx.fillRect(cx + eyeGap - 14, eyeY - 11, 10, 6);
  } else if (preset.accessory === 'modi_jacket') {
    // Tailored gold-rimmed rimless spectacles with subtle glass highlight reflection
    ctx.fillStyle = 'rgba(224, 242, 254, 0.18)';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.roundRect(cx - eyeGap - 24, eyeY - 14, 48, 26, 4); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(cx + eyeGap - 24, eyeY - 14, 48, 26, 4); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#b8925a';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - eyeGap + 24, eyeY - 3); ctx.lineTo(cx + eyeGap - 24, eyeY - 3); ctx.stroke();
    // Tiny specular diagonal lens glint
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx - eyeGap - 16, eyeY - 9); ctx.lineTo(cx - eyeGap - 8, eyeY + 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + eyeGap - 16, eyeY - 9); ctx.lineTo(cx + eyeGap - 8, eyeY + 4); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Draws crisp printed minifigure torso graphics unique to each character type. */
function makeTorsoTexture(preset: CharacterPreset): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = preset.torso;
  ctx.fillRect(0, 0, 256, 256);

  if (preset.accessory === 'tie') {
    // Executive white V-shirt & gold tie + pocket square
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(78, 0); ctx.lineTo(178, 0); ctx.lineTo(128, 128); ctx.closePath(); ctx.fill();
    ctx.fillStyle = preset.torsoAccent;
    ctx.beginPath(); ctx.moveTo(116, 12); ctx.lineTo(140, 12); ctx.lineTo(136, 118); ctx.lineTo(128, 138); ctx.lineTo(120, 118); ctx.closePath(); ctx.fill();
    ctx.fillRect(172, 76, 36, 10);
  } else if (preset.accessory === 'glasses') {
    // Architect blazer lapels + blueprint pocket
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(170, 0); ctx.lineTo(128, 148); ctx.closePath(); ctx.fill();
    ctx.fillStyle = preset.torsoAccent;
    ctx.fillRect(166, 70, 42, 46);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(174, 78, 26, 6);
    ctx.fillRect(174, 90, 20, 6);
  } else if (preset.accessory === 'sunglasses') {
    // Founder open bomber over cream tee + rocket zip
    ctx.fillStyle = preset.torsoAccent;
    ctx.fillRect(92, 0, 72, 256);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(86, 0, 8, 256);
    ctx.fillRect(162, 0, 8, 256);
  } else if (preset.accessory === 'headphones') {
    // Developer hoodie pocket + subtle code brackets
    ctx.fillStyle = preset.torsoAccent;
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('</>', 128, 108);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.roundRect(54, 152, 148, 66, 16); ctx.fill();
  } else if (preset.accessory === 'scarf') {
    // Designer knit horizontal stripe + ochre scarf tail
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 128, 256, 22);
    ctx.fillRect(0, 178, 256, 18);
    ctx.fillStyle = preset.torsoAccent;
    ctx.fillRect(102, 0, 52, 140);
    ctx.fillRect(88, 0, 80, 38);
  } else if (preset.accessory === 'strap') {
    // Explorer crossbody leather strap + brass buckle + pockets
    ctx.strokeStyle = '#4a321f';
    ctx.lineWidth = 26;
    ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(226, 256); ctx.stroke();
    ctx.fillStyle = preset.torsoAccent;
    ctx.fillRect(98, 96, 40, 28);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(28, 148, 64, 58);
    ctx.fillRect(164, 148, 64, 58);
  } else if (preset.accessory === 'emblem') {
    // Cosmonaut space mission suit stripes + chest control box
    ctx.fillStyle = preset.torsoAccent;
    ctx.fillRect(0, 26, 256, 20);
    ctx.fillRect(0, 196, 256, 16);
    ctx.fillStyle = '#334155';
    ctx.beginPath(); ctx.roundRect(78, 72, 100, 74, 10); ctx.fill();
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(102, 102, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10b981'; ctx.beginPath(); ctx.arc(128, 102, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(154, 102, 9, 0, Math.PI * 2); ctx.fill();
  } else if (preset.accessory === 'sukuna_marks') {
    // White kimono wrap with bold black V-collar lapels + dark crimson obi sash
    ctx.fillStyle = preset.skin;
    ctx.beginPath(); ctx.moveTo(76, 0); ctx.lineTo(180, 0); ctx.lineTo(128, 134); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(74, 0); ctx.lineTo(136, 152); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(182, 0); ctx.lineTo(122, 138); ctx.stroke();
    // Obi waist belt + crimson inner tie
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 186, 256, 48);
    ctx.fillStyle = preset.torsoAccent;
    ctx.fillRect(0, 200, 256, 14);
    // Subtle cursed chest mark
    ctx.strokeStyle = '#111114';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(128, 46, 12, 0.2, Math.PI - 0.2); ctx.stroke();
  } else if (preset.accessory === 'gojo_blindfold') {
    // Navy-black high-collar Jujutsu uniform + brass button + cyan Limitless seam
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, 256, 42);
    ctx.strokeStyle = preset.torsoAccent;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(128, 42); ctx.lineTo(128, 232); ctx.stroke();
    ctx.fillStyle = '#d4a373';
    ctx.beginPath(); ctx.arc(128, 66, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(128, 124, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 212, 256, 22);
  } else if (preset.accessory === 'spidey_suit') {
    // Iconic red/blue web-suit torso with bold black spider emblem
    ctx.fillStyle = preset.torsoAccent;
    ctx.fillRect(0, 140, 58, 116);
    ctx.fillRect(198, 140, 58, 116);
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 4;
    for (let x = 28; x < 256; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
    }
    for (let y = 32; y < 224; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    // Black Spider chest logo
    ctx.fillStyle = '#090b10';
    ctx.beginPath(); ctx.ellipse(128, 108, 22, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    [[-24, -22, -52, -48], [-26, -6, -62, -14], [-24, 10, -56, 32], [-18, 24, -44, 58],
     [24, -22, 52, -48], [26, -6, 62, -14], [24, 10, 56, 32], [18, 24, 44, 58]].forEach(([x1, y1, x2, y2]) => {
      ctx.beginPath(); ctx.moveTo(128 + x1, 108 + y1); ctx.lineTo(128 + x2, 108 + y2); ctx.stroke();
    });
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 220, 256, 36);
  } else if (preset.accessory === 'ironman_armor') {
    // Sleek metallic crimson & gold Mark-series armor with glowing cyan Arc Reactor!
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(28, 18, 200, 148);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 186, 256, 32);
    ctx.fillRect(0, 14, 42, 46);
    ctx.fillRect(214, 14, 42, 46);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 7;
    ctx.strokeRect(42, 24, 172, 134);
    // Glowing cyan triangular Arc Reactor chest core
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(166, 60); ctx.lineTo(90, 60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(128, 114); ctx.lineTo(154, 68); ctx.lineTo(102, 68); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (preset.accessory === 'mikey_toman') {
    // Reference-accurate Mikey torso: bare sculpted chest + white wrapped stomach bandage + white belt & buckle!
    // Subtle chest / collarbone / ab line shading on skin base
    ctx.strokeStyle = 'rgba(138, 86, 52, 0.36)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(128, 30); ctx.lineTo(128, 126); ctx.stroke(); // sternum
    ctx.beginPath(); ctx.moveTo(46, 80); ctx.quadraticCurveTo(88, 108, 126, 84); ctx.stroke(); // left pec
    ctx.beginPath(); ctx.moveTo(210, 80); ctx.quadraticCurveTo(168, 108, 130, 84); ctx.stroke(); // right pec
    ctx.beginPath(); ctx.moveTo(128, 118); ctx.lineTo(128, 152); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(96, 126); ctx.quadraticCurveTo(128, 136, 160, 126); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(56, 20); ctx.lineTo(106, 46); ctx.stroke(); // left collarbone
    ctx.beginPath(); ctx.moveTo(200, 20); ctx.lineTo(150, 46); ctx.stroke(); // right collarbone

    // White wrapped stomach bandage (sarashi)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(10, 152, 236, 66);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    [168, 184, 200].forEach((by) => {
      ctx.beginPath(); ctx.moveTo(10, by); ctx.lineTo(246, by + (by === 184 ? -3 : 3)); ctx.stroke();
    });
    // Subtle shadow edges on bandage
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(10, 152, 20, 66);
    ctx.fillRect(226, 152, 20, 66);

    // Dark charcoal Toman pants waistband + crisp WHITE belt + metallic silver buckle!
    ctx.fillStyle = '#1c2029';
    ctx.fillRect(0, 214, 256, 42);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 224, 256, 20);
    // Belt loops
    ctx.fillStyle = '#1c2029';
    [42, 92, 164, 214].forEach((lx) => ctx.fillRect(lx, 222, 8, 24));
    // Silver buckle
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(108, 220, 40, 28);
    ctx.fillStyle = '#475569';
    ctx.fillRect(116, 226, 24, 16);
  } else if (preset.accessory === 'thor_armor') {
    // Classic Asgardian steel armor with 6 iconic silver chest discs & crimson cape clasps!
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#334155';
    ctx.fillRect(28, 12, 200, 178);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 5;
    ctx.strokeRect(32, 18, 192, 166);
    ctx.beginPath(); ctx.moveTo(128, 18); ctx.lineTo(128, 184); ctx.stroke();
    [[72, 56], [184, 56], [76, 112], [180, 112], [82, 164], [174, 164]].forEach(([dx, dy]) => {
      const grad = ctx.createRadialGradient(dx - 5, dy - 5, 2, dx, dy, 22);
      grad.addColorStop(0, '#f8fafc');
      grad.addColorStop(0.55, '#94a3b8');
      grad.addColorStop(1, '#334155');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(dx, dy, 20, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(dx, dy, 13, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(8, 0, 36, 48);
    ctx.fillRect(212, 0, 36, 48);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 206, 256, 28);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(108, 202, 40, 36);
  } else if ((preset.accessory as string) === 'samay_flannel') {
    // Authentic woven red-and-charcoal buffalo plaid cotton flannel matching Samay Raina's photo!
    ctx.fillStyle = '#a81c22';
    ctx.fillRect(0, 0, 256, 256);
    const sw = 32;
    ctx.fillStyle = 'rgba(20, 21, 27, 0.78)';
    for (let x = 0; x < 256; x += sw * 2) ctx.fillRect(x, 0, sw, 256);
    for (let y = 0; y < 256; y += sw * 2) ctx.fillRect(0, y, 256, sw);
    // Subtle brushed cotton diagonal twill weave grain
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    for (let x = 0; x < 256; x += 6) ctx.fillRect(x, 0, 1, 256);
    // Open collar V-neck revealing warm skin
    ctx.fillStyle = preset.skin;
    ctx.beginPath(); ctx.moveTo(96, 0); ctx.lineTo(160, 0); ctx.lineTo(128, 52); ctx.closePath(); ctx.fill();
    // Tailored pointed collar flaps
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(122, 48); ctx.lineTo(74, 38); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(170, 0); ctx.lineTo(134, 48); ctx.lineTo(182, 38); ctx.closePath(); ctx.fill();
    // Button placket & realistic dark-pearl buttons
    ctx.fillStyle = 'rgba(15, 17, 22, 0.85)';
    ctx.fillRect(121, 48, 14, 208);
    [72, 108, 144, 180, 216].forEach((by) => {
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath(); ctx.arc(128, by, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#44403c';
      ctx.beginPath(); ctx.arc(128, by, 1.3, 0, Math.PI * 2); ctx.fill();
    });
    // Left chest pocket flap
    ctx.strokeStyle = 'rgba(20, 21, 27, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(160, 74, 52, 44);
    ctx.beginPath(); ctx.moveTo(160, 88); ctx.lineTo(186, 98); ctx.lineTo(212, 88); ctx.stroke();
  } else if (preset.accessory === 'shinchan_outfit') {
    // Clean iconic bright RED short-sleeve tee with simple round neckline & yellow shorts waistband!
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, 0, 256, 214);
    // Soft collar curve revealing peach neck
    ctx.fillStyle = preset.skin;
    ctx.beginPath(); ctx.arc(128, 0, 44, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(128, 0, 44, 0, Math.PI); ctx.stroke();
    // Bright YELLOW shorts hem across bottom of torso
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 206, 256, 50);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 208); ctx.lineTo(256, 208); ctx.stroke();
  } else if (preset.accessory === 'modi_jacket') {
    // Rich hand-woven saffron silk/khadi sleeveless Nehru waistcoat (Modi jacket) over crisp white kurta!
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    const jGrad = ctx.createLinearGradient(0, 0, 256, 256);
    jGrad.addColorStop(0, '#f97316');
    jGrad.addColorStop(0.5, '#ea580c');
    jGrad.addColorStop(1, '#d9480f');
    ctx.fillStyle = jGrad;
    ctx.fillRect(10, 0, 236, 244);
    // Subtle woven khadi linen grain texture lines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let x = 14; x < 246; x += 6) ctx.fillRect(x, 0, 2, 244);
    ctx.fillStyle = 'rgba(124, 45, 18, 0.06)';
    for (let y = 0; y < 244; y += 8) ctx.fillRect(10, y, 236, 2);
    // Crisp tailored side seams
    ctx.strokeStyle = 'rgba(124, 45, 18, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(46, 20); ctx.lineTo(40, 244); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(210, 20); ctx.lineTo(216, 244); ctx.stroke();
    // Band collar + crisp white kurta neck peek
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(108, 0, 40, 32);
    ctx.fillStyle = '#c2410c';
    ctx.fillRect(92, 0, 18, 30);
    ctx.fillRect(146, 0, 18, 30);
    // Center front button placket + tailored shadow
    ctx.fillStyle = 'rgba(124, 45, 18, 0.16)';
    ctx.fillRect(118, 32, 26, 212);
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(128, 32); ctx.lineTo(128, 244); ctx.stroke();
    // Polished cream-gold horn buttons with subtle stitch dots
    [54, 92, 130, 168, 206].forEach((by) => {
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath(); ctx.arc(128, by + 2, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(128, by, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#92400e';
      ctx.beginPath(); ctx.arc(126, by, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(130, by, 1.3, 0, Math.PI * 2); ctx.fill();
    });
    // Tailored chest welt pocket + crisp tri-fold white pocket square!
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(160, 72, 54, 9);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(168, 72); ctx.lineTo(182, 52); ctx.lineTo(194, 72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(180, 72); ctx.lineTo(194, 48); ctx.lineTo(208, 72); ctx.closePath(); ctx.fill();
    // Lower waist flap pockets
    ctx.fillStyle = '#c2410c';
    ctx.fillRect(28, 178, 60, 10);
    ctx.fillRect(168, 178, 60, 10);
    ctx.strokeStyle = 'rgba(124, 45, 18, 0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 188, 60, 34);
    ctx.strokeRect(168, 188, 60, 34);
  } else if (preset.accessory === 'messi_kit') {
    // Iconic Argentina #10 World Cup Champion Home Jersey (sky-blue & white stripes, 3 stars, gold badge & front #10!)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#38bdf8';
    [0, 102, 204].forEach((sx) => ctx.fillRect(sx, 0, 52, 256));
    // Subtle fabric athletic weave
    ctx.fillStyle = 'rgba(15, 23, 42, 0.03)';
    for (let y = 0; y < 256; y += 8) ctx.fillRect(0, y, 256, 2);
    // Crisp dark-navy/black crew neck collar with gold inner rim
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(128, 0, 44, 0, Math.PI); ctx.fill();
    ctx.fillStyle = preset.skin;
    ctx.beginPath(); ctx.arc(128, 0, 34, 0, Math.PI); ctx.fill();
    // Gold World Champions shield patch (center chest!)
    ctx.fillStyle = '#eab308';
    ctx.beginPath(); ctx.roundRect(114, 52, 28, 34, 5); ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath(); ctx.arc(128, 69, 7, 0, Math.PI * 2); ctx.fill();
    // 3 Gold Stars + AFA Shield (right chest / viewer's right!)
    ctx.fillStyle = '#eab308';
    [176, 192, 208].forEach((sx, i) => {
      ctx.beginPath(); ctx.arc(sx, i === 1 ? 42 : 48, 4.5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(178, 56, 28, 30);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3;
    ctx.strokeRect(178, 56, 28, 30);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(188, 58, 8, 26);
    // Minimal dark brand stripes on viewer's left chest
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(50, 70, 26, 5);
    ctx.fillRect(50, 80, 26, 5);
    // Iconic small chest #10
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '900 42px Inter, sans-serif';
    ctx.fillText('10', 128, 148);
    // White shorts waistband & subtle sky-blue trim
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 224, 256, 32);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 222, 256, 5);
  } else if (preset.accessory === 'jethalal_shirt') {
    // EXACT match to uploaded photo: bright blue cotton shirt with turquoise/aqua horizontal diamond-lattice bands!
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle cotton weave grain
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < 256; y += 5) ctx.fillRect(0, y, 256, 1);
    // Horizontal turquoise & white beaded diamond-lattice pattern bands across chest (EXACT photo look!)
    const drawBand = (by: number, bh: number, bg: string) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, by, 256, bh);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = 1.6;
      for (let x = -20; x < 276; x += 18) {
        ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x + bh, by + bh); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + bh, by); ctx.lineTo(x, by + bh); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(15, 118, 110, 0.42)';
      for (let x = 4; x < 256; x += 9) {
        for (let y = by + 4; y < by + bh - 2; y += 8) ctx.fillRect(x, y, 3, 3);
      }
    };
    drawBand(36, 26, '#0d9488');
    drawBand(66, 22, '#0ea5e9');
    drawBand(92, 26, '#14b8a6');
    drawBand(122, 18, '#0284c7');
    // Sharp collar V-neck revealing warm skin
    ctx.fillStyle = preset.skin;
    ctx.beginPath(); ctx.moveTo(98, 0); ctx.lineTo(158, 0); ctx.lineTo(128, 36); ctx.closePath(); ctx.fill();
    // Folded shirt collar flaps
    ctx.fillStyle = '#0369a1';
    ctx.beginPath(); ctx.moveTo(76, 0); ctx.lineTo(122, 42); ctx.lineTo(66, 36); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(180, 0); ctx.lineTo(134, 42); ctx.lineTo(190, 36); ctx.closePath(); ctx.fill();
    // Crisp white edge-stitched center button placket + pearly white buttons!
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(114, 34, 28, 222);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(116, 34); ctx.lineTo(116, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(140, 34); ctx.lineTo(140, 256); ctx.stroke();
    [48, 86, 130, 178, 226].forEach((by) => {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(128, by, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    // Left chest pocket seam outline
    ctx.strokeStyle = 'rgba(3, 105, 161, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(164, 144, 58, 52);
  } else if (preset.accessory === 'mrbeast_hoodie') {
    // Rich matte black MrBeast Merch Hoodie with cyan & hot-pink panther lightning emblem!
    ctx.fillStyle = '#14161c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    for (let y = 0; y < 256; y += 6) ctx.fillRect(0, y, 256, 1);
    // Drawstrings
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(108, 12); ctx.lineTo(108, 76); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(148, 12); ctx.lineTo(148, 76); ctx.stroke();
    // Iconic cyan-blue + hot-pink stylized panther emblem on center chest!
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(80, 96); ctx.lineTo(102, 74); ctx.lineTo(128, 82); ctx.lineTo(154, 74); ctx.lineTo(176, 96);
    ctx.lineTo(166, 134); ctx.lineTo(128, 154); ctx.lineTo(90, 134); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(156, 68); ctx.lineTo(126, 114); ctx.lineTo(146, 114); ctx.lineTo(116, 158); ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.moveTo(104, 102); ctx.lineTo(122, 108); ctx.lineTo(104, 114); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(152, 102); ctx.lineTo(134, 108); ctx.lineTo(152, 114); ctx.closePath(); ctx.fill();
    // Front kangaroo pocket
    ctx.strokeStyle = '#272b36';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(64, 182); ctx.lineTo(192, 182); ctx.lineTo(208, 244); ctx.lineTo(48, 244); ctx.closePath(); ctx.stroke();
  } else if (preset.accessory === 'hajime_coat') {
    // Charcoal-black tactical duster vest with crimson inner lapel lining & silver buckle straps!
    ctx.fillStyle = '#171820';
    ctx.fillRect(0, 0, 256, 256);
    // Deep crimson inner vest / V-neck peek
    ctx.fillStyle = '#991b1b';
    ctx.beginPath(); ctx.moveTo(90, 0); ctx.lineTo(166, 0); ctx.lineTo(128, 128); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0f1015';
    ctx.beginPath(); ctx.moveTo(104, 0); ctx.lineTo(152, 0); ctx.lineTo(128, 96); ctx.closePath(); ctx.fill();
    // Crisp crimson edge piping along coat lapels
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(118, 244); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(170, 0); ctx.lineTo(138, 244); ctx.stroke();
    // Diagonal tactical holster strap + silver buckles
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(32, 0); ctx.lineTo(212, 224); ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(108, 108, 28, 20);
    ctx.fillRect(36, 188, 184, 18);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(114, 184, 28, 26);
  } else if (preset.accessory === 'jinwoo_cloak') {
    // Midnight-black Shadow Monarch trench coat with glowing violet/cyan mana seams!
    ctx.fillStyle = '#0b0e17';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#151929';
    ctx.fillRect(88, 0, 80, 256);
    // Subtle glowing Shadow Monarch mana piping along lapels
    const pGrad = ctx.createLinearGradient(0, 0, 0, 256);
    pGrad.addColorStop(0, '#6366f1');
    pGrad.addColorStop(0.5, '#22d3ee');
    pGrad.addColorStop(1, '#7c3aed');
    ctx.strokeStyle = pGrad;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(86, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(170, 0); ctx.lineTo(170, 256); ctx.stroke();
    // Tactical fitted collar + sleek belt
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 198, 256, 22);
    ctx.fillStyle = '#6366f1';
    ctx.fillRect(112, 194, 32, 30);
    ctx.fillStyle = '#0b0e17';
    ctx.fillRect(120, 200, 16, 18);
  } else if (preset.accessory === 'putin_suit') {
    // Tailored deep navy diplomatic suit jacket, crisp white shirt, burgundy silk tie & pocket square!
    ctx.fillStyle = '#162032';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    for (let x = 0; x < 256; x += 6) ctx.fillRect(x, 0, 1, 256);
    // White dress shirt V-front
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(170, 0); ctx.lineTo(128, 128); ctx.closePath(); ctx.fill();
    // Classic deep burgundy silk tie
    ctx.fillStyle = '#991b1b';
    ctx.beginPath(); ctx.moveTo(118, 8); ctx.lineTo(138, 8); ctx.lineTo(132, 28); ctx.lineTo(142, 114); ctx.lineTo(128, 134); ctx.lineTo(114, 114); ctx.lineTo(124, 28); ctx.closePath(); ctx.fill();
    // Crisp suit lapels
    ctx.strokeStyle = '#0c1320';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(82, 0); ctx.lineTo(124, 132); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(174, 0); ctx.lineTo(132, 132); ctx.stroke();
    // White shirt collar folds
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(96, 0); ctx.lineTo(124, 26); ctx.lineTo(112, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(160, 0); ctx.lineTo(132, 26); ctx.lineTo(144, 0); ctx.closePath(); ctx.fill();
    // Jacket buttons
    [152, 192].forEach((by) => {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(128, by, 5, 0, Math.PI * 2); ctx.fill();
    });
    // Left chest pocket & crisp white pocket square
    ctx.fillStyle = '#0c1320';
    ctx.fillRect(164, 76, 48, 6);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(172, 68, 30, 8);
    // Small gold lapel pin dot
    ctx.fillStyle = '#eab308';
    ctx.beginPath(); ctx.arc(160, 48, 3.8, 0, Math.PI * 2); ctx.fill();
  } else if (preset.accessory === 'luffy_outfit') {
    // Open crimson cardigan over bare chest with iconic X-SCAR + yellow waist sash!
    ctx.fillStyle = preset.skin;
    ctx.fillRect(0, 0, 256, 256);
    // Subtle chest & ab definition
    ctx.strokeStyle = 'rgba(138, 86, 52, 0.35)'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(72, 84); ctx.quadraticCurveTo(100, 102, 126, 86); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(184, 84); ctx.quadraticCurveTo(156, 102, 130, 86); ctx.stroke();
    // Iconic big X-shaped scar across chest!
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(96, 56); ctx.lineTo(160, 130); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(160, 56); ctx.lineTo(96, 130); ctx.stroke();
    // Open red cardigan front panels + gold buttons
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 74, 214);
    ctx.fillRect(182, 0, 74, 214);
    [68, 124, 176].forEach((by) => {
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(62, by, 7, 0, Math.PI * 2); ctx.fill();
    });
    // Iconic golden-yellow cloth waist sash + blue denim shorts band
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 200, 256, 28);
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, 214); ctx.lineTo(256, 214); ctx.stroke();
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 228, 256, 28);
  } else if (preset.accessory === 'zoro_coat') {
    // Deep emerald-green samurai coat open over sculpted chest with iconic crimson sash & green haramaki!
    ctx.fillStyle = '#165a38';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = preset.skin;
    ctx.beginPath(); ctx.moveTo(76, 0); ctx.lineTo(180, 0); ctx.lineTo(148, 124); ctx.lineTo(108, 124); ctx.closePath(); ctx.fill();
    // Diagonal chest scar!
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(92, 22); ctx.lineTo(154, 118); ctx.stroke();
    // Crimson waist sash wrapped tightly over green haramaki belly band
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 184, 256, 46);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 204, 256, 36);
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 222); ctx.lineTo(256, 222); ctx.stroke();
    // Coat lapels & edge shading
    ctx.strokeStyle = '#0d3b24'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(74, 0); ctx.lineTo(106, 184); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(182, 0); ctx.lineTo(150, 184); ctx.stroke();
  } else if (preset.accessory === 'toji_fit') {
    // Ultra-fitted matte obsidian compression tee showing subtle athletic physique + white baggy pants waistband!
    ctx.fillStyle = '#121318';
    ctx.fillRect(0, 0, 256, 220);
    // Subtle sculpted muscle contour shading on black compression fabric
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(42, 82); ctx.quadraticCurveTo(86, 108, 126, 86); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(214, 82); ctx.quadraticCurveTo(170, 108, 130, 86); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(128, 86); ctx.lineTo(128, 198); ctx.stroke();
    [130, 158, 184].forEach((ay) => {
      ctx.beginPath(); ctx.moveTo(92, ay); ctx.quadraticCurveTo(128, ay + 8, 164, ay); ctx.stroke();
    });
    // Crisp white belt & baggy samurai-style ivory combat trousers
    ctx.fillStyle = '#1e2028';
    ctx.fillRect(0, 214, 256, 18);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 228, 256, 28);
  } else if (preset.accessory === 'moana_outfit') {
    // Realistic sun-kissed shoulders + woven crimson pandanus crop top + Heart of Te Fiti necklace + tapa skirt waist!
    ctx.fillStyle = preset.skin;
    ctx.fillRect(0, 0, 256, 256);
    // Braided cord & glowing Heart of Te Fiti stone pendant
    ctx.strokeStyle = '#3b2416'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.quadraticCurveTo(128, 52, 170, 0); ctx.stroke();
    ctx.fillStyle = '#14b8a6';
    ctx.beginPath(); ctx.ellipse(128, 34, 10, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#99f6e4'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(128, 34, 5, 0, Math.PI * 1.6); ctx.stroke();
    // Woven crimson-coral tube top with cream Polynesian geometric band
    ctx.fillStyle = '#b9382c';
    ctx.fillRect(0, 62, 256, 86);
    ctx.fillStyle = '#e7d5b5';
    ctx.fillRect(0, 82, 256, 18);
    ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 3;
    for (let x = 0; x < 256; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 82); ctx.lineTo(x + 12, 100); ctx.lineTo(x + 24, 82); ctx.stroke();
    }
    // Exposed sculpted midriff + layered crimson waist sash + cream woven tapa skirt top
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 194, 256, 24);
    ctx.fillStyle = '#d8c3a2';
    ctx.fillRect(0, 218, 256, 38);
    ctx.strokeStyle = '#5c4028'; ctx.lineWidth = 2;
    for (let x = 0; x < 256; x += 18) { ctx.beginPath(); ctx.moveTo(x, 218); ctx.lineTo(x, 256); ctx.stroke(); }
  } else if (preset.accessory === 'elsa_gown') {
    // Shimmering realistic frost-blue silk gown bodice with sweetheart neckline & crystal-snowflake embroidery!
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#bae6fd'); bg.addColorStop(0.5, '#7cc6e8'); bg.addColorStop(1, '#38bdf8');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 256);
    // Translucent frost mesh illusion yoke & delicate skin hint
    ctx.fillStyle = preset.skin;
    ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(192, 0); ctx.lineTo(168, 52); ctx.quadraticCurveTo(128, 72, 88, 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(224,242,254,0.46)';
    ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(192, 0); ctx.lineTo(168, 52); ctx.quadraticCurveTo(128, 72, 88, 52); ctx.closePath(); ctx.fill();
    // Crisp crystalline sweetheart bodice edge + faceted frost shimmer lines
    ctx.strokeStyle = '#f0f9ff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(42, 68); ctx.quadraticCurveTo(92, 46, 128, 76); ctx.quadraticCurveTo(164, 46, 214, 68); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
    [[128, 126], [84, 168], [172, 168], [128, 212]].forEach(([sx, sy]) => {
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(ang) * 14, sy + Math.sin(ang) * 14); ctx.stroke();
      }
    });
  } else if (preset.accessory === 'wednesday_dress') {
    // Matte tailored charcoal-black Nevermore dress/blazer over crisp white pointed collar & black ribbon tie!
    ctx.fillStyle = '#15161a';
    ctx.fillRect(0, 0, 256, 256);
    // Crisp subtle pinstripe wool texture
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = 8; x < 256; x += 22) ctx.fillRect(x, 0, 2, 256);
    // Crisp white pointed academy shirt collar + black ribbon tie
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(74, 0); ctx.lineTo(128, 42); ctx.lineTo(86, 56); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(182, 0); ctx.lineTo(128, 42); ctx.lineTo(170, 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.beginPath(); ctx.moveTo(118, 34); ctx.lineTo(138, 34); ctx.lineTo(134, 108); ctx.lineTo(128, 120); ctx.lineTo(122, 108); ctx.closePath(); ctx.fill();
    // Subtle matte black buttons & tailored waist seam
    ctx.fillStyle = '#3f3f46';
    [142, 174].forEach((by) => { ctx.beginPath(); ctx.arc(128, by, 5, 0, Math.PI * 2); ctx.fill(); });
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 204); ctx.lineTo(256, 204); ctx.stroke();
  } else if (preset.accessory === 'maleficent_gown') {
    // High-collared obsidian velvet gown with deep plum sheen, leather cross-straps & silver brooch clasp!
    ctx.fillStyle = '#141118';
    ctx.fillRect(0, 0, 256, 256);
    const vg = ctx.createLinearGradient(88, 0, 168, 256);
    vg.addColorStop(0, '#3b0764'); vg.addColorStop(0.6, '#581c87'); vg.addColorStop(1, '#141118');
    ctx.fillStyle = vg;
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(170, 0); ctx.lineTo(148, 256); ctx.lineTo(108, 256); ctx.closePath(); ctx.fill();
    // Crisp dark feather/leather overlapping chevron texture
    ctx.strokeStyle = 'rgba(192,132,252,0.18)'; ctx.lineWidth = 2.5;
    for (let y = 48; y < 240; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y - 16); ctx.lineTo(128, y + 18); ctx.lineTo(256, y - 16); ctx.stroke();
    }
    // Antique silver brooch clasp at throat
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.arc(128, 36, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10b981';
    ctx.beginPath(); ctx.arc(128, 36, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (preset.accessory === 'red_street_fit') {
    // Matte crimson relaxed oversized button-up shirt with realistic creases, collar, pocket & dark cargo waistband!
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 256, 224);
    // Subtle cotton weave & soft fabric fold shadows
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 0; y < 224; y += 4) ctx.fillRect(0, y, 256, 1);
    ctx.strokeStyle = 'rgba(69,10,10,0.38)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(48, 72); ctx.quadraticCurveTo(64, 134, 42, 200); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(208, 72); ctx.quadraticCurveTo(192, 134, 214, 200); ctx.stroke();
    // Relaxed open camp collar with tiny skin V-neck
    ctx.fillStyle = preset.skin;
    ctx.beginPath(); ctx.moveTo(92, 0); ctx.lineTo(164, 0); ctx.lineTo(128, 56); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(128, 58); ctx.lineTo(170, 0); ctx.stroke();
    // Front button placket + matte dark-pearl buttons + chest pocket
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(120, 56, 16, 168);
    ctx.fillStyle = '#fef2f2';
    [82, 122, 162, 200].forEach((by) => { ctx.beginPath(); ctx.arc(128, by, 4, 0, Math.PI * 2); ctx.fill(); });
    ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 2.5;
    ctx.strokeRect(160, 82, 52, 48);
    ctx.beginPath(); ctx.moveTo(160, 96); ctx.lineTo(212, 96); ctx.stroke();
    // Baggy slate-charcoal cargo trouser waistband + belt loops
    ctx.fillStyle = '#272b33';
    ctx.fillRect(0, 224, 256, 16);
    ctx.fillStyle = '#3f4552';
    ctx.fillRect(0, 240, 256, 16);
  } else if (preset.accessory === 'draken_coat') {
    // Tokyo Manji Gang (Toman) Vice-President long black jacket with golden embroidery & crisp white inner tee!
    ctx.fillStyle = '#15161b';
    ctx.fillRect(0, 0, 256, 256);
    // Open jacket revealing crisp white crewneck shirt underneath
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(170, 0); ctx.lineTo(148, 200); ctx.lineTo(108, 200); ctx.closePath(); ctx.fill();
    // Subtle gold buttons & iconic vertical Toman gold kanji embroidery on lapels
    ctx.fillStyle = '#eab308';
    [54, 102, 150].forEach((by) => {
      ctx.beginPath(); ctx.arc(68, by, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(188, by, 5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ['東', '京', '卍', '會'].forEach((k, i) => ctx.fillText(k, 40, 48 + i * 32));
    ['副', '隊', '長'].forEach((k, i) => ctx.fillText(k, 216, 56 + i * 34));
    // Crisp white belt & brushed silver buckle over black Toman trousers
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 206, 256, 22);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(104, 202, 48, 30);
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 3;
    ctx.strokeRect(104, 202, 48, 30);
    ctx.fillStyle = '#14151a';
    ctx.fillRect(0, 228, 256, 28);
  } else {
    // Artist cardigan + teal inner tee + pin badge
    ctx.fillStyle = preset.torsoAccent;
    ctx.fillRect(90, 0, 76, 256);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(192, 74, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath(); ctx.arc(192, 74, 9, 0, Math.PI * 2); ctx.fill();
  }

  // Subtle belt / hem detail
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 232, 256, 24);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addHeadgear(headGroup: THREE.Group, preset: CharacterPreset) {
  const hairMat = absPlastic(preset.hair, 0.25);

  if (preset.headgear === 'helmet') {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.285, 24, 18),
      absPlastic('#f1f5f9', 0.30)
    );
    shell.position.y = 0.20;
    shell.castShadow = true;
    headGroup.add(shell);
    // Reflective tinted gold-amber space visor
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.268, 22, 16, -Math.PI * 0.38, Math.PI * 0.76, Math.PI * 0.28, Math.PI * 0.36),
      new THREE.MeshPhysicalMaterial({
        color: 0xd97706,
        metalness: 0.9,
        roughness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.76,
      })
    );
    visor.rotation.y = Math.PI / 2;
    visor.position.set(0, 0.20, 0.028);
    headGroup.add(visor);
    return;
  }

  if (preset.headgear === 'cap') {
    const capMat = absPlastic(preset.torso, 0.24);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.238, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
    dome.position.y = 0.26;
    dome.castShadow = true;
    headGroup.add(dome);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.036, 0.22), capMat);
    brim.position.set(0, 0.295, 0.23);
    brim.rotation.x = 0.08;
    brim.castShadow = true;
    headGroup.add(brim);
    return;
  }

  if (preset.headgear === 'beret') {
    const beretMat = absPlastic('#9f3a38', 0.24);
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.11, 22), beretMat);
    disk.position.set(-0.04, 0.39, -0.01);
    disk.rotation.z = 0.22;
    disk.castShadow = true;
    headGroup.add(disk);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.07, 8), beretMat);
    stem.position.set(-0.06, 0.46, -0.01);
    headGroup.add(stem);
    return;
  }

  if (preset.headgear === 'spidey_mask') {
    // Clean sleek smooth masked dome (no hairpiece sticking out!)
    return;
  }

  if (preset.headgear === 'ironman_helmet') {
    // Sculpted armor brow crest + gold cheek ridge + emissive helmet rim
    const crest = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.055, 0.28),
      absPlastic('#b91c1c', 0.35)
    );
    crest.position.set(0, 0.39, -0.01);
    crest.castShadow = true;
    headGroup.add(crest);
    const crownRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.244, 0.244, 0.05, 22),
      absPlastic('#eab308', 0.32)
    );
    crownRim.position.set(0, 0.36, 0);
    headGroup.add(crownRim);
    // Side ear pods
    [-0.24, 0.24].forEach((sx) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 14), absPlastic('#eab308', 0.35));
      pod.rotation.z = Math.PI / 2;
      pod.position.set(sx, 0.22, 0);
      headGroup.add(pod);
    });
    return;
  }

  if (preset.headgear === 'sukuna_hair') {
    // Spiked swept-back pink-salmon anime crown + dark undercut back
    const under = new THREE.Mesh(
      new THREE.CylinderGeometry(0.232, 0.226, 0.14, 20, 1, false, Math.PI * 0.55, Math.PI * 0.90),
      absPlastic('#18181b', 0.15)
    );
    under.position.set(0, 0.21, -0.015);
    headGroup.add(under);
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(0.252, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    base.position.set(0, 0.29, -0.02);
    base.scale.set(1.04, 0.88, 1.06);
    base.castShadow = true;
    headGroup.add(base);
    const spikes: Array<[number, number, number, number, number, number]> = [
      [0, 0.45, -0.02, -0.55, 0, 0],
      [-0.12, 0.43, -0.04, -0.5, 0, 0.48],
      [0.12, 0.43, -0.04, -0.5, 0, -0.48],
      [-0.18, 0.37, -0.10, -0.7, 0, 0.72],
      [0.18, 0.37, -0.10, -0.7, 0, -0.72],
      [0, 0.39, -0.18, -0.95, 0, 0],
      [-0.08, 0.41, 0.10, -0.18, 0, 0.24],
      [0.08, 0.41, 0.10, -0.18, 0, -0.24],
    ];
    spikes.forEach(([x, y, z, rx, ry, rz]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.24, 7), hairMat);
      sp.position.set(x, y, z);
      sp.rotation.set(rx, ry, rz);
      sp.castShadow = true;
      headGroup.add(sp);
    });
    return;
  }

  if (preset.headgear === 'gojo_hair') {
    // Tall gravity-defying silver-white spiky hair + raised dark cloth neck collar ring
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.245, 0.258, 0.12, 22),
      absPlastic('#0b0d12', 0.15)
    );
    collar.position.set(0, 0.04, 0);
    headGroup.add(collar);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.244, 0.236, 0.15, 22), hairMat);
    base.position.set(0, 0.35, -0.005);
    base.castShadow = true;
    headGroup.add(base);
    const spikes: Array<[number, number, number, number, number]> = [
      [0, 0.56, 0.02, -0.12, 0],
      [-0.11, 0.53, 0.05, 0.08, 0.34],
      [0.11, 0.53, 0.05, 0.08, -0.34],
      [-0.19, 0.47, -0.02, -0.1, 0.65],
      [0.19, 0.47, -0.02, -0.1, -0.65],
      [0, 0.50, -0.14, -0.45, 0],
      [-0.12, 0.48, -0.13, -0.42, 0.42],
      [0.12, 0.48, -0.13, -0.42, -0.42],
      [-0.07, 0.49, 0.14, 0.32, 0.18],
      [0.07, 0.49, 0.14, 0.32, -0.18],
    ];
    spikes.forEach(([x, y, z, rx, rz]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.32, 7), hairMat);
      sp.position.set(x, y, z);
      sp.rotation.set(rx, 0, rz);
      sp.castShadow = true;
      headGroup.add(sp);
    });
    return;
  }

  if (preset.headgear === 'mikey_hair') {
    // Reference-accurate golden-blonde swept shoulder-length layered locks (NO ponytail!)
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(0.258, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    base.position.set(0, 0.29, -0.01);
    base.scale.set(1.08, 0.90, 1.08);
    base.castShadow = true;
    headGroup.add(base);

    // Swept center-parted front blonde bangs framing the forehead
    [-1, 1].forEach((s) => {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.13, 6, 8), hairMat);
      bang.position.set(s * 0.12, 0.30, 0.165);
      bang.rotation.z = s * -0.58;
      bang.rotation.x = 0.26;
      bang.castShadow = true;
      headGroup.add(bang);

      // Feathered mid-length cheek locks flaring outward
      const mid = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.20, 6, 8), hairMat);
      mid.position.set(s * 0.235, 0.19, 0.03);
      mid.rotation.z = s * 0.28;
      mid.rotation.x = -0.10;
      mid.castShadow = true;
      headGroup.add(mid);

      // Lower feathered wing tips curving cleanly into the popped black coat collar!
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 7), hairMat);
      tip.position.set(s * 0.265, 0.10, -0.02);
      tip.rotation.z = s * -0.95;
      tip.castShadow = true;
      headGroup.add(tip);
    });

    // Layered full shoulder-length back hair sweeping softly behind neck
    const backUpper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.15), hairMat);
    backUpper.position.set(0, 0.20, -0.19);
    backUpper.castShadow = true;
    headGroup.add(backUpper);
    [-0.14, 0, 0.14].forEach((ox, i) => {
      const flare = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.22, 7), hairMat);
      flare.position.set(ox, 0.05, -0.22);
      flare.rotation.x = Math.PI - 0.38;
      flare.rotation.z = (i - 1) * 0.22;
      flare.castShadow = true;
      headGroup.add(flare);
    });
    return;
  }

  if (preset.headgear === 'thor_hair') {
    // Flowing golden-blonde Asgardian hair + silver winged Norse temple accents!
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(0.258, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    base.position.set(0, 0.29, -0.01);
    base.scale.set(1.06, 0.90, 1.08);
    base.castShadow = true;
    headGroup.add(base);
    [-0.22, 0.22].forEach((sx) => {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.28, 6, 8), hairMat);
      lock.position.set(sx, 0.16, -0.01);
      lock.rotation.z = sx < 0 ? 0.12 : -0.12;
      lock.castShadow = true;
      headGroup.add(lock);
    });
    const backMane = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.16), hairMat);
    backMane.position.set(0, 0.14, -0.19);
    backMane.castShadow = true;
    headGroup.add(backMane);
    const silverMat = absPlastic('#cbd5e1', 0.18);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.018, 8, 28), silverMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.29;
    headGroup.add(band);
    [-1, 1].forEach((s) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.03), silverMat);
      wing.position.set(s * 0.27, 0.34, -0.02);
      wing.rotation.z = s * 0.38;
      wing.rotation.y = s * -0.22;
      headGroup.add(wing);
    });
    return;
  }

  if (preset.headgear === 'luffy_hat') {
    // Messy matte black hair + iconic woven golden STRAW HAT with crimson ribbon band!
    const lHair = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.85 });
    const hairBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.232, 0.222, 0.20, 22, 1, false, Math.PI * 0.54, Math.PI * 0.92),
      lHair
    );
    hairBase.position.set(0, 0.22, -0.012);
    headGroup.add(hairBase);
    [-0.14, 0, 0.14].forEach((ox) => {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 6), lHair);
      tuft.position.set(ox, 0.31, 0.175);
      tuft.rotation.x = 0.65;
      headGroup.add(tuft);
    });
    // Wide curved woven golden straw hat brim + rounded dome + crimson red band!
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.82 });
    const redBand = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.62 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.036, 32), strawMat);
    brim.position.set(0, 0.34, 0);
    brim.rotation.x = -0.08;
    brim.castShadow = true;
    headGroup.add(brim);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.255, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), strawMat);
    dome.position.set(0, 0.345, -0.01);
    dome.rotation.x = -0.08;
    dome.scale.set(1.04, 0.86, 1.04);
    dome.castShadow = true;
    headGroup.add(dome);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.262, 0.264, 0.062, 26), redBand);
    band.position.set(0, 0.378, -0.008);
    band.rotation.x = -0.08;
    headGroup.add(band);
    return;
  }

  if (preset.headgear === 'zoro_hair') {
    // Iconic matte moss-green cropped spiky hair + 3 tiny gold hoop earrings!
    const zHair = new THREE.MeshStandardMaterial({ color: 0x2f7a43, roughness: 0.84 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.254, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      zHair
    );
    crown.position.set(0, 0.285, -0.01);
    crown.scale.set(1.04, 0.88, 1.06);
    crown.castShadow = true;
    headGroup.add(crown);
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.232, 0.222, 0.20, 22, 1, false, Math.PI * 0.55, Math.PI * 0.90),
      zHair
    );
    back.position.set(0, 0.23, -0.014);
    headGroup.add(back);
    [[-0.12, 0.41, 0.08, 0.28, 0.3], [0, 0.43, 0.06, 0.22, 0], [0.12, 0.41, 0.08, 0.28, -0.3]].forEach(([x, y, z, rx, rz]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 6), zHair);
      sp.position.set(x, y, z); sp.rotation.set(rx, 0, rz); headGroup.add(sp);
    });
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.62 }));
    ear.position.set(0.222, 0.18, -0.018); ear.scale.set(0.55, 1.0, 0.80); headGroup.add(ear);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.92, roughness: 0.22 });
    [0.145, 0.168, 0.19].forEach((ey) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 12), goldMat);
      ring.position.set(0.238, ey, 0.008); ring.rotation.y = Math.PI / 2; headGroup.add(ring);
    });
    return;
  }

  if (preset.headgear === 'toji_hair') {
    // Sleek matte jet-black straight parted/messy hair framing forehead + natural ears!
    const tHair = new THREE.MeshStandardMaterial({ color: 0x14151c, roughness: 0.78 });
    const tSkin = new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.62 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.256, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      tHair
    );
    crown.position.set(0, 0.285, -0.01);
    crown.scale.set(1.05, 0.90, 1.08);
    crown.castShadow = true;
    headGroup.add(crown);
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.234, 0.222, 0.22, 22, 1, false, Math.PI * 0.54, Math.PI * 0.92),
      tHair
    );
    back.position.set(0, 0.225, -0.014);
    headGroup.add(back);
    [[-0.10, 0.31, 0.19, 0.42, 0.24], [0.02, 0.30, 0.20, 0.38, -0.08], [0.14, 0.32, 0.18, 0.40, -0.26]].forEach(([x, y, z, rx, rz]) => {
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.22, 6), tHair);
      b.position.set(x, y, z); b.rotation.set(rx, 0, rz); headGroup.add(b);
    });
    [-0.218, 0.218].forEach((sx) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), tSkin);
      ear.position.set(sx, 0.18, -0.018); ear.scale.set(0.55, 1.0, 0.80); headGroup.add(ear);
    });
    return;
  }

  if (preset.headgear === 'moana_hair') {
    // Voluminous realistic dark chestnut wavy hair flowing behind shoulders + coral hibiscus flower!
    const mHair = new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.78 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.258, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), mHair);
    crown.position.set(0, 0.285, -0.012); crown.scale.set(1.06, 0.90, 1.08); crown.castShadow = true; headGroup.add(crown);
    const backMass = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.30, 0.48, 20, 1, false, Math.PI * 0.42, Math.PI * 1.16), mHair);
    backMass.position.set(0, 0.08, -0.055); backMass.castShadow = true; headGroup.add(backMass);
    // Natural loose wavy side curls framing cheeks
    [-0.22, 0.22].forEach((sx, i) => {
      const w = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.30, 6, 12), mHair);
      w.position.set(sx, 0.09, -0.02); w.rotation.z = i === 0 ? 0.10 : -0.10; headGroup.add(w);
    });
    // Coral-pink hibiscus flower tucked above left ear (viewer's right)
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.58 });
    const fl = new THREE.Group(); fl.position.set(0.225, 0.26, 0.09); fl.rotation.y = 0.85;
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), petalMat);
      const a = (i / 5) * Math.PI * 2; p.position.set(Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0); p.scale.set(1.1, 0.85, 0.4); fl.add(p);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));
    core.position.z = 0.012; fl.add(core);
    headGroup.add(fl);
    return;
  }

  if (preset.headgear === 'elsa_braid') {
    // Realistic platinum-blonde sculpted swept crown + thick iconic side-braid draping over left shoulder!
    const eHair = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.68 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.256, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), eHair);
    crown.position.set(0, 0.285, -0.01); crown.scale.set(1.06, 0.90, 1.09); crown.castShadow = true; headGroup.add(crown);
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), eHair);
    sweep.position.set(-0.08, 0.365, 0.12); sweep.scale.set(1.35, 0.60, 0.88); sweep.rotation.z = -0.22; headGroup.add(sweep);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.238, 0.222, 0.24, 22, 1, false, Math.PI * 0.52, Math.PI * 0.96), eHair);
    back.position.set(0, 0.22, -0.02); headGroup.add(back);
    // Thick woven platinum braid flowing down over left shoulder (viewer's right)
    const icePinMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.45, roughness: 0.22 });
    [[0.21, 0.12, 0.04], [0.225, 0.02, 0.11], [0.20, -0.09, 0.17], [0.18, -0.20, 0.21], [0.17, -0.31, 0.23], [0.165, -0.41, 0.24]].forEach(([bx, by, bz], i) => {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(0.068 - i * 0.006, 12, 10), eHair);
      seg.position.set(bx, by, bz); seg.scale.set(0.95, 1.15, 0.90); seg.castShadow = true; headGroup.add(seg);
      if (i === 1 || i === 3) {
        const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.018), icePinMat);
        pin.position.set(bx + 0.035, by, bz + 0.045); headGroup.add(pin);
      }
    });
    return;
  }

  if (preset.headgear === 'wednesday_braids') {
    // Sleek matte jet-black center-parted hair with soft parted bangs + twin thick braids down front!
    const wHair = new THREE.MeshStandardMaterial({ color: 0x0f1014, roughness: 0.72 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.254, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), wHair);
    crown.position.set(0, 0.285, -0.01); crown.scale.set(1.04, 0.88, 1.06); crown.castShadow = true; headGroup.add(crown);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.234, 0.224, 0.22, 22, 1, false, Math.PI * 0.52, Math.PI * 0.96), wHair);
    back.position.set(0, 0.225, -0.016); headGroup.add(back);
    // Wispy parted forehead bangs
    [-0.10, 0.10].forEach((bx, i) => {
      const bang = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.085, 0.04), wHair);
      bang.position.set(bx, 0.30, 0.195); bang.rotation.set(0.18, 0, i === 0 ? 0.14 : -0.14); headGroup.add(bang);
    });
    // Twin sleek braided pigtails hanging straight forward over both shoulders with neat tie bands
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.65 });
    [-0.225, 0.225].forEach((sx) => {
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.052 - i * 0.003, 10, 8), wHair);
        seg.position.set(sx * (1 - i * 0.03), 0.14 - i * 0.088, 0.08 + i * 0.018);
        seg.scale.set(0.95, 1.15, 0.90); seg.castShadow = true; headGroup.add(seg);
      }
      const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.025, 12), bandMat);
      tie.position.set(sx * 0.85, -0.34, 0.17); headGroup.add(tie);
    });
    return;
  }

  if (preset.headgear === 'maleficent_horns') {
    // Iconic sculpted obsidian leather cowl + tall sweeping graceful curved Maleficent HORNS!
    const cowlMat = new THREE.MeshStandardMaterial({ color: 0x0c0b0f, roughness: 0.62, metalness: 0.08 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x16141b, roughness: 0.38, metalness: 0.18 });
    const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.256, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), cowlMat);
    cowl.position.set(0, 0.28, -0.012); cowl.scale.set(1.06, 0.90, 1.09); cowl.castShadow = true; headGroup.add(cowl);
    const backCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.242, 0.250, 0.30, 22, 1, false, Math.PI * 0.48, Math.PI * 1.04), cowlMat);
    backCowl.position.set(0, 0.17, -0.018); headGroup.add(backCowl);
    // Tall sweeping sculpted curving horns on both sides using TubeGeometry!
    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.16, 0.34, 0.02),
        new THREE.Vector3(side * 0.31, 0.46, 0.03),
        new THREE.Vector3(side * 0.36, 0.62, 0.06),
        new THREE.Vector3(side * 0.28, 0.78, 0.12),
        new THREE.Vector3(side * 0.21, 0.87, 0.15),
      ]);
      const horn = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.062, 10, false), hornMat);
      // Taper horn smoothly toward tip
      const posAttr = horn.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const py = posAttr.getY(i);
        const t = Math.max(0, Math.min(1, (py - 0.34) / 0.53));
        const cPt = curve.getPoint(t);
        const scale = 1 - t * 0.78;
        posAttr.setXYZ(
          i,
          cPt.x + (posAttr.getX(i) - cPt.x) * scale,
          cPt.y + (posAttr.getY(i) - cPt.y) * scale,
          cPt.z + (posAttr.getZ(i) - cPt.z) * scale
        );
      }
      horn.geometry.computeVertexNormals();
      horn.castShadow = true;
      headGroup.add(horn);
    });
    return;
  }

  if (preset.headgear === 'mrudula_hair') {
    // Natural wavy dark espresso shoulder-length hair + exposed ears + WHITE WIRED EARBUDS + red/white SWIRL LOLLIPOP!
    const hMat = new THREE.MeshStandardMaterial({ color: 0x221713, roughness: 0.78 });
    const sMat = new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.68 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.254, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hMat);
    crown.position.set(0, 0.285, -0.01); crown.scale.set(1.05, 0.89, 1.07); crown.castShadow = true; headGroup.add(crown);
    const backMass = new THREE.Mesh(new THREE.CylinderGeometry(0.244, 0.278, 0.42, 20, 1, false, Math.PI * 0.48, Math.PI * 1.04), hMat);
    backMass.position.set(0, 0.11, -0.048); backMass.castShadow = true; headGroup.add(backMass);
    [-0.12, 0.12].forEach((bx, i) => {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.16, 6, 10), hMat);
      f.position.set(bx, 0.29, 0.185); f.rotation.set(0.32, 0, i === 0 ? 0.35 : -0.35); headGroup.add(f);
    });
    // Natural exposed ears + crisp white wired EARBUDS tucked directly in both ears!
    const wireMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), sMat);
      ear.position.set(side * 0.218, 0.18, -0.012); ear.scale.set(0.55, 1.0, 0.80); headGroup.add(ear);
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), wireMat);
      bud.position.set(side * 0.228, 0.175, 0.018); headGroup.add(bud);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.068, 8), wireMat);
      stem.position.set(side * 0.232, 0.14, 0.022); stem.rotation.z = side * -0.14; headGroup.add(stem);
    });
    // Iconic red-and-white swirl LOLLIPOP angled out naturally from EXACT right mouth corner (y ≈ 0.186)!
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.21, 8), wireMat);
    stick.position.set(0.145, 0.171, 0.238);
    stick.rotation.set(0.24, -0.28, -1.38);
    headGroup.add(stick);
    const lolliC = document.createElement('canvas'); lolliC.width = 128; lolliC.height = 128;
    const lctx = lolliC.getContext('2d')!;
    lctx.fillStyle = '#e11d48'; lctx.fillRect(0, 0, 128, 128);
    lctx.strokeStyle = '#ffffff'; lctx.lineWidth = 10; lctx.beginPath();
    for (let t = 0; t < Math.PI * 5; t += 0.12) {
      const r = t * 4.0; const lx = 64 + Math.cos(t) * r; const ly = 64 + Math.sin(t) * r;
      if (t === 0) lctx.moveTo(lx, ly); else lctx.lineTo(lx, ly);
    }
    lctx.stroke();
    const lolliTex = new THREE.CanvasTexture(lolliC); lolliTex.colorSpace = THREE.SRGBColorSpace;
    const lolliMat = new THREE.MeshPhysicalMaterial({ map: lolliTex, roughness: 0.14, clearcoat: 0.85, clearcoatRoughness: 0.1 });
    const lolli = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.022, 24), lolliMat);
    lolli.position.set(0.252, 0.150, 0.268);
    lolli.rotation.set(Math.PI / 2, 0, -0.22);
    headGroup.add(lolli);
    return;
  }

  if (preset.headgear === 'draken_braid') {
    // Iconic Draken hairstyle: shaved dark-buzz sides + swept golden-blonde top braid flowing down back!
    const dGold = new THREE.MeshStandardMaterial({ color: 0xe6c15c, roughness: 0.62 });
    const dSkin = new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.68 });
    const topStrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.24, 8, 14), dGold);
    topStrip.position.set(0, 0.365, 0.01);
    topStrip.rotation.x = Math.PI / 2;
    topStrip.scale.set(1.06, 0.84, 0.88);
    topStrip.castShadow = true;
    headGroup.add(topStrip);
    // Textured flowing golden braid hanging down back of neck/shoulders
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(0.064 - i * 0.006, 10, 8), dGold);
      seg.position.set(0, 0.27 - i * 0.092, -0.225 - i * 0.016);
      seg.scale.set(1.0, 1.15, 0.86);
      seg.castShadow = true;
      headGroup.add(seg);
    }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 12), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 }));
    band.position.set(0, -0.24, -0.31);
    headGroup.add(band);
    // Exposed sculpted ears + subtle gold stud on left ear
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), dSkin);
      ear.position.set(side * 0.218, 0.18, -0.015); ear.scale.set(0.55, 1.0, 0.80); headGroup.add(ear);
    });
    const stud = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.92, roughness: 0.2 }));
    stud.position.set(0.232, 0.155, 0.01);
    headGroup.add(stud);
    return;
  }

  if (preset.headgear === 'putin_hair') {
    // Short receding sandy-ash hair with neat trimmed back & rounded ears
    const pHair = new THREE.MeshStandardMaterial({ color: 0xb8aa92, roughness: 0.72, metalness: 0.0 });
    const pSkin = new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.62 });
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.232, 0.224, 0.22, 22, 1, false, Math.PI * 0.56, Math.PI * 0.88),
      pHair
    );
    back.position.set(0, 0.24, -0.016);
    back.castShadow = true;
    headGroup.add(back);
    // Receding thin cropped crown slightly back from forehead
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.240, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.44),
      pHair
    );
    crown.position.set(0, 0.295, -0.055);
    crown.scale.set(1.02, 0.74, 0.96);
    headGroup.add(crown);
    [-0.214, 0.214].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.14, 0.085), pHair);
      side.position.set(sx, 0.21, -0.02);
      headGroup.add(side);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), pSkin);
      ear.position.set(sx * 1.04, 0.18, -0.018);
      ear.scale.set(0.55, 1.0, 0.80);
      headGroup.add(ear);
    });
    return;
  }

  if (preset.headgear === 'hajime_hair') {
    // Sharp spiky silver-white swept hair (Arifureta signature!)
    const hSilver = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.56, metalness: 0.05 });
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(0.256, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hSilver
    );
    base.position.set(0, 0.285, -0.01);
    base.scale.set(1.06, 0.90, 1.08);
    base.castShadow = true;
    headGroup.add(base);
    const spikes: Array<[number, number, number, number, number]> = [
      [0, 0.44, 0.14, 0.45, 0], [-0.14, 0.42, 0.11, 0.40, 0.35], [0.14, 0.42, 0.11, 0.40, -0.35],
      [-0.22, 0.32, 0.02, 0.12, 0.65], [0.22, 0.32, 0.02, 0.12, -0.65],
      [0, 0.42, -0.16, -0.55, 0], [-0.14, 0.38, -0.14, -0.45, 0.42], [0.14, 0.38, -0.14, -0.45, -0.42],
    ];
    spikes.forEach(([x, y, z, rx, rz]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.26, 7), hSilver);
      sp.position.set(x, y, z);
      sp.rotation.set(rx, 0, rz);
      sp.castShadow = true;
      headGroup.add(sp);
    });
    return;
  }

  if (preset.headgear === 'jinwoo_hair') {
    // Sleek layered jet-black Shadow Monarch swept bangs & jagged back tips
    const jBlack = new THREE.MeshStandardMaterial({ color: 0x0f121a, roughness: 0.62, metalness: 0.08 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.256, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      jBlack
    );
    crown.position.set(0, 0.285, -0.01);
    crown.scale.set(1.06, 0.92, 1.09);
    crown.castShadow = true;
    headGroup.add(crown);
    const bangs: Array<[number, number, number, number, number]> = [
      [-0.12, 0.33, 0.19, 0.42, 0.22], [0.0, 0.31, 0.20, 0.38, -0.05], [0.13, 0.34, 0.18, 0.42, -0.24],
      [-0.22, 0.25, 0.04, 0.08, 0.32], [0.22, 0.25, 0.04, 0.08, -0.32],
      [0, 0.35, -0.19, -0.52, 0], [-0.14, 0.30, -0.17, -0.45, 0.3], [0.14, 0.30, -0.17, -0.45, -0.3],
    ];
    bangs.forEach(([x, y, z, rx, rz]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.24, 7), jBlack);
      sp.position.set(x, y, z);
      sp.rotation.set(rx, 0, rz);
      sp.castShadow = true;
      headGroup.add(sp);
    });
    return;
  }

  if (preset.headgear === 'jethalal_hair') {
    // Realistic matte black neatly side-parted swept hair matching Jethalal photo!
    const jHair = new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.80, metalness: 0.0 });
    const jSkin = new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.62 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.256, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      jHair
    );
    crown.position.set(0, 0.285, -0.008);
    crown.scale.set(1.04, 0.88, 1.07);
    crown.castShadow = true;
    headGroup.add(crown);
    // Slight swept left-parted front hair wave
    const wave = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.25, 6, 10), jHair);
    wave.rotation.z = Math.PI / 2 - 0.14;
    wave.position.set(-0.02, 0.36, 0.15);
    wave.castShadow = true;
    headGroup.add(wave);
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.236, 0.226, 0.22, 22, 1, false, Math.PI * 0.54, Math.PI * 0.92),
      jHair
    );
    back.position.set(0, 0.225, -0.014);
    headGroup.add(back);
    [-0.214, 0.214].forEach((sx) => {
      const burn = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.17, 0.072), jHair);
      burn.position.set(sx, 0.17, 0.016);
      headGroup.add(burn);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), jSkin);
      ear.position.set(sx * 1.04, 0.18, -0.018);
      ear.scale.set(0.55, 1.0, 0.80);
      headGroup.add(ear);
    });
    return;
  }

  if (preset.headgear === 'mrbeast_hair') {
    // Realistic matte sandy-brown side-swept hair + subtle trimmed 3D beard + ears!
    const bHair = new THREE.MeshStandardMaterial({ color: 0x6e5236, roughness: 0.84, metalness: 0.0 });
    const bFade = new THREE.MeshStandardMaterial({ color: 0x7d6042, roughness: 0.86, metalness: 0.0 });
    const bSkin = new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.62 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.256, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      bHair
    );
    crown.position.set(0, 0.285, -0.01);
    crown.scale.set(1.04, 0.90, 1.07);
    crown.castShadow = true;
    headGroup.add(crown);
    const quiff = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 6, 10), bHair);
    quiff.rotation.z = Math.PI / 2 + 0.18;
    quiff.position.set(-0.02, 0.37, 0.145);
    quiff.castShadow = true;
    headGroup.add(quiff);
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.234, 0.222, 0.21, 22, 1, false, Math.PI * 0.55, Math.PI * 0.90),
      bFade
    );
    back.position.set(0, 0.23, -0.014);
    headGroup.add(back);
    [-0.214, 0.214].forEach((sx) => {
      const burn = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.17, 0.072), bFade);
      burn.position.set(sx, 0.16, 0.018);
      headGroup.add(burn);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), bSkin);
      ear.position.set(sx * 1.04, 0.18, -0.018);
      ear.scale.set(0.55, 1.0, 0.80);
      headGroup.add(ear);
    });
    const beardJaw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.222, 0.204, 0.115, 22, 1, false, -Math.PI * 0.40, Math.PI * 0.80),
      bFade
    );
    beardJaw.position.set(0, 0.090, 0.012);
    headGroup.add(beardJaw);
    return;
  }

  if (preset.headgear === 'messi_hair') {
    // Realistic chestnut-brown textured Leo Messi crop + faded sideburns + 3D trimmed beard!
    const mHair = absPlastic('#4a3222', 0.56);
    const mFade = absPlastic('#5e412e', 0.62);
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.254, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.54),
      mHair
    );
    crown.position.set(0, 0.285, -0.01);
    crown.scale.set(1.03, 0.88, 1.05);
    crown.castShadow = true;
    headGroup.add(crown);
    // Subtle textured front swept quiff
    const quiff = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.20, 6, 10), mHair);
    quiff.rotation.z = Math.PI / 2 - 0.22;
    quiff.position.set(0.03, 0.37, 0.145);
    quiff.castShadow = true;
    headGroup.add(quiff);
    // Clean faded back & sideburns tapering smoothly into his 3D beard!
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.232, 0.222, 0.21, 22, 1, false, Math.PI * 0.55, Math.PI * 0.90),
      mFade
    );
    back.position.set(0, 0.23, -0.014);
    headGroup.add(back);
    [-0.214, 0.214].forEach((sx) => {
      const burn = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.18, 0.080), mFade);
      burn.position.set(sx, 0.16, 0.02);
      headGroup.add(burn);
    });
    // 3D sculpted neat brown beard wrapping jaw & chin!
    const beardJaw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.224, 0.205, 0.125, 22, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      mHair
    );
    beardJaw.position.set(0, 0.092, 0.012);
    beardJaw.castShadow = true;
    headGroup.add(beardJaw);
    const chinBeard = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), mHair);
    chinBeard.position.set(0, 0.068, 0.142);
    chinBeard.scale.set(1.30, 0.68, 0.72);
    chinBeard.castShadow = true;
    headGroup.add(chinBeard);
    return;
  }

  if (preset.headgear === 'modi_hair') {
    // Realistic multi-layered sculpted silver-white swept hair + sideburns + 3D trimmed beard + thin gold specs!
    const wHair = absPlastic('#e5e9f0', 0.42);
    const wSilver = absPlastic('#cbd5e1', 0.46);
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.256, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
      wHair
    );
    crown.position.set(0, 0.285, -0.01);
    crown.scale.set(1.04, 0.88, 1.07);
    crown.castShadow = true;
    headGroup.add(crown);
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.238, 0.228, 0.24, 22, 1, false, Math.PI * 0.53, Math.PI * 0.94),
      wSilver
    );
    back.position.set(0, 0.22, -0.014);
    back.castShadow = true;
    headGroup.add(back);
    // Natural feathered side-swept top wave + parted temples
    const waveMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.26, 6, 12), wHair);
    waveMain.rotation.z = Math.PI / 2 - 0.16;
    waveMain.position.set(0.015, 0.365, 0.15);
    waveMain.castShadow = true;
    headGroup.add(waveMain);
    [-0.215, 0.215].forEach((sx) => {
      // Sideburn tapering neatly into the sculpted 3D white beard!
      const burn = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.20, 0.085), wSilver);
      burn.position.set(sx, 0.16, 0.02);
      headGroup.add(burn);
    });
    // 3D sculpted full white trimmed beard wrapping jaw & chin (looks realistic in 360°!)
    const beardJaw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.226, 0.205, 0.135, 22, 1, false, -Math.PI * 0.44, Math.PI * 0.88),
      wHair
    );
    beardJaw.position.set(0, 0.095, 0.012);
    beardJaw.castShadow = true;
    headGroup.add(beardJaw);
    const chinBeard = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), wHair);
    chinBeard.position.set(0, 0.068, 0.145);
    chinBeard.scale.set(1.38, 0.72, 0.78);
    chinBeard.castShadow = true;
    headGroup.add(chinBeard);
    // 3D subtle rimless gold-bridge glasses hovering cleanly in front of eyes
    const goldWire = new THREE.MeshStandardMaterial({ color: 0xb8925a, metalness: 0.9, roughness: 0.22 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.014), goldWire);
    bridge.position.set(0, 0.215, 0.226);
    headGroup.add(bridge);
    [-0.088, 0.088].forEach((gx) => {
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.010, 0.012), goldWire);
      topBar.position.set(gx, 0.242, 0.222);
      topBar.rotation.y = gx < 0 ? 0.28 : -0.28;
      headGroup.add(topBar);
    });
    return;
  }

  if (preset.headgear === 'shinchan_buzz') {
    // Signature tight short black buzz-cut hair cap + cute round puffy Shinchan side cheeks!
    const buzzMat = absPlastic('#0c0d10', 0.45);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.244, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.50),
      buzzMat
    );
    cap.position.set(0, 0.295, -0.008);
    cap.scale.set(1.03, 0.78, 1.04);
    cap.castShadow = true;
    headGroup.add(cap);
    // Crisp flat back hair down to nape
    const nape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.228, 0.220, 0.20, 20, 1, false, Math.PI * 0.56, Math.PI * 0.88),
      buzzMat
    );
    nape.position.set(0, 0.22, -0.015);
    headGroup.add(nape);
    // Signature chubby puffy lower cheeks on BOTH sides (classic Shinchan silhouette!)
    const cheekMat = absPlastic(preset.skin, 0.24);
    [-0.195, 0.195].forEach((sx) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), cheekMat);
      cheek.position.set(sx, 0.125, 0.085);
      cheek.scale.set(1.18, 0.90, 0.95);
      cheek.castShadow = true;
      headGroup.add(cheek);
    });
    // Cute rounded side ears
    [-0.225, 0.225].forEach((sx) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), cheekMat);
      ear.position.set(sx, 0.175, -0.02);
      ear.scale.set(0.65, 1.0, 0.85);
      headGroup.add(ear);
    });
    return;
  }

  if (preset.headgear === 'samay_curly') {
    // Realistic matte dark-espresso organic curly volume + faded sideburns + 3D trimmed beard + ears!
    const hairMatDark = new THREE.MeshStandardMaterial({ color: 0x1b1411, roughness: 0.88, metalness: 0.0 });
    const hairMatSoft = new THREE.MeshStandardMaterial({ color: 0x261c17, roughness: 0.90, metalness: 0.0 });
    const skinEar = new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.62, metalness: 0.0 });

    // Natural matte base cap (no shiny plastic look!)
    const baseCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.244, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMatDark
    );
    baseCap.position.set(0, 0.295, -0.01);
    baseCap.scale.set(1.03, 0.92, 1.04);
    baseCap.castShadow = true;
    headGroup.add(baseCap);
    // Tapered back fade
    const nape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.228, 0.218, 0.21, 22, 1, false, Math.PI * 0.54, Math.PI * 0.92),
      hairMatSoft
    );
    nape.position.set(0, 0.23, -0.012);
    headGroup.add(nape);
    // Organic tight textured curl tufts (irregular low-gloss icosahedra — realistic, NOT cartoon balls!)
    const tuftGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const tufts: Array<[number, number, number, number]> = [
      [0.00, 0.425, 0.01, 0.092], [-0.09, 0.42, 0.07, 0.078], [0.09, 0.42, 0.07, 0.078],
      [-0.16, 0.39, 0.02, 0.072], [0.16, 0.39, 0.02, 0.072], [-0.05, 0.43, 0.13, 0.068],
      [0.05, 0.43, 0.13, 0.068], [-0.12, 0.39, 0.12, 0.065], [0.12, 0.39, 0.12, 0.065],
      [0.00, 0.41, -0.09, 0.088], [-0.11, 0.40, -0.09, 0.076], [0.11, 0.40, -0.09, 0.076],
      [-0.18, 0.33, -0.07, 0.066], [0.18, 0.33, -0.07, 0.066], [0.00, 0.36, -0.17, 0.080],
      [-0.10, 0.34, -0.16, 0.068], [0.10, 0.34, -0.16, 0.068], [0.00, 0.45, -0.03, 0.072],
      [-0.20, 0.27, 0.00, 0.052], [0.20, 0.27, 0.00, 0.052],
    ];
    tufts.forEach(([x, y, z, r], i) => {
      const t = new THREE.Mesh(tuftGeo, i % 3 === 0 ? hairMatSoft : hairMatDark);
      t.position.set(x, y, z);
      t.scale.set(r * (0.95 + (i % 2) * 0.16), r * 0.86, r * (1.0 + ((i + 1) % 2) * 0.12));
      t.rotation.set(i * 0.6, i * 1.1, i * 0.4);
      t.castShadow = true;
      headGroup.add(t);
    });
    // Tapered sideburns + natural rounded ears + 3D sculpted neat dark beard wrapping jawline & chin!
    [-0.215, 0.215].forEach((sx) => {
      const burn = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.17, 0.072), hairMatSoft);
      burn.position.set(sx, 0.16, 0.018);
      headGroup.add(burn);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), skinEar);
      ear.position.set(sx * 1.04, 0.18, -0.018);
      ear.scale.set(0.55, 1.0, 0.80);
      headGroup.add(ear);
    });
    const beardJaw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.223, 0.205, 0.125, 22, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      hairMatDark
    );
    beardJaw.position.set(0, 0.090, 0.012);
    beardJaw.castShadow = true;
    headGroup.add(beardJaw);
    const chinBeard = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), hairMatDark);
    chinBeard.position.set(0, 0.068, 0.142);
    chinBeard.scale.set(1.30, 0.68, 0.72);
    headGroup.add(chinBeard);
    return;
  }

  if (preset.headgear === 'curly') {
    const puffPos: Array<[number, number, number, number]> = [
      [0, 0.40, 0, 0.18],
      [-0.14, 0.36, 0.05, 0.12],
      [0.14, 0.36, 0.05, 0.12],
      [-0.12, 0.35, -0.11, 0.12],
      [0.12, 0.35, -0.11, 0.12],
      [0, 0.34, -0.15, 0.13],
      [-0.06, 0.42, 0.12, 0.10],
      [0.06, 0.42, 0.12, 0.10],
    ];
    puffPos.forEach(([x, y, z, r]) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), hairMat);
      p.position.set(x, y, z);
      p.castShadow = true;
      headGroup.add(p);
    });
    return;
  }

  // Female standard hairstyles: Long Wavy, High Ponytail, Sleek Bob with Headband
  if (preset.headgear === 'long_wave' || preset.headgear === 'ponytail' || preset.headgear === 'bob_band') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.256, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.57),
      hairMat
    );
    cap.position.set(0, 0.285, -0.01);
    cap.scale.set(1.03, 0.92, 1.05);
    cap.castShadow = true;
    headGroup.add(cap);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.234, 0.232, 0.09, 24), hairMat);
    band.position.set(0, 0.34, -0.006);
    headGroup.add(band);

    // Soft face-framing side bangs keeping the face (+Z) completely open
    [-0.145, 0.145].forEach((sx, idx) => {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.16, 6, 10), hairMat);
      bang.position.set(sx, 0.30, 0.16);
      bang.rotation.set(0.12, 0, idx === 0 ? 0.24 : -0.24);
      bang.castShadow = true;
      headGroup.add(bang);
    });

    if (preset.headgear === 'long_wave') {
      // Flowing wavy shoulder-length back hair + golden side clip
      [-0.17, 0.17].forEach((sx) => {
        const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.36, 8, 12), hairMat);
        strand.position.set(sx, 0.09, -0.04);
        strand.castShadow = true;
        headGroup.add(strand);
      });
      const backDrop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.18), hairMat);
      backDrop.position.set(0, 0.08, -0.14);
      backDrop.castShadow = true;
      headGroup.add(backDrop);
      const waveLow = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.30, 8, 12), hairMat);
      waveLow.rotation.z = Math.PI / 2;
      waveLow.position.set(0, -0.12, -0.15);
      headGroup.add(waveLow);
      const clipMat = absPlastic('#f5c66b', 0.18);
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.028, 0.028), clipMat);
      clip.position.set(0.16, 0.35, 0.185);
      clip.rotation.z = -0.35;
      headGroup.add(clip);
    } else if (preset.headgear === 'ponytail') {
      // High bouncy ponytail with pastel scrunchie
      const tieMat = absPlastic('#e9d5ff', 0.28);
      const scrunchie = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.026, 8, 16), tieMat);
      scrunchie.position.set(0, 0.36, -0.23);
      scrunchie.rotation.x = 0.55;
      headGroup.add(scrunchie);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.30, 8, 12), hairMat);
      tail.position.set(0, 0.22, -0.30);
      tail.rotation.x = 0.32;
      tail.castShadow = true;
      headGroup.add(tail);
      const backWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.242, 0.236, 0.22, 20, 1, false, Math.PI * 0.55, Math.PI * 0.9), hairMat);
      backWrap.position.set(0, 0.22, -0.01);
      headGroup.add(backWrap);
    } else {
      // Chic sleek chin-length bob + warm gold headband
      const backBob = new THREE.Mesh(new THREE.CylinderGeometry(0.256, 0.270, 0.34, 22, 1, false, Math.PI * 0.48, Math.PI * 1.04), hairMat);
      backBob.position.set(0, 0.17, -0.02);
      backBob.castShadow = true;
      headGroup.add(backBob);
      [-0.21, 0.21].forEach((sx) => {
        const sideBob = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.28, 0.19), hairMat);
        sideBob.position.set(sx, 0.14, 0.02);
        sideBob.castShadow = true;
        headGroup.add(sideBob);
      });
      const hbMat = absPlastic('#f5d08a', 0.20);
      const headband = new THREE.Mesh(new THREE.TorusGeometry(0.246, 0.024, 8, 28, Math.PI * 1.15), hbMat);
      headband.position.set(0, 0.34, 0.01);
      headband.rotation.x = -0.38;
      headband.rotation.z = -Math.PI * 0.075;
      headGroup.add(headband);
    }
    return;
  }

  // Swept / Wavy / Spiky / Slick classic molded brick-hairpieces (covers top stud & bevel cleanly!)
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.254, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  crown.position.set(0, 0.285, -0.01);
  crown.scale.set(1.02, preset.headgear === 'slick' ? 0.78 : 0.90, 1.05);
  crown.castShadow = true;
  headGroup.add(crown);

  // Solid brim band capping the hairline cleanly so yellow head never clips through!
  const hairline = new THREE.Mesh(new THREE.CylinderGeometry(0.232, 0.230, 0.09, 24), hairMat);
  hairline.position.set(0, 0.34, -0.006);
  headGroup.add(hairline);

  // Back hair shell strictly wrapping -Z (theta 0.55π..1.45π keeps +Z face 100% open!)
  const back = new THREE.Mesh(
    new THREE.CylinderGeometry(0.236, 0.228, 0.22, 20, 1, false, Math.PI * 0.55, Math.PI * 0.90),
    hairMat
  );
  back.position.set(0, 0.23, -0.015);
  headGroup.add(back);

  if (preset.headgear === 'swept' || preset.headgear === 'wavy') {
    const wave = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.24, 6, 10), hairMat);
    wave.rotation.z = Math.PI / 2 - 0.16;
    wave.position.set(0.02, 0.37, 0.165);
    wave.castShadow = true;
    headGroup.add(wave);
  } else if (preset.headgear === 'spiky') {
    [[-0.08, 0.43, 0.10, -0.25], [0, 0.46, 0.08, 0], [0.08, 0.43, 0.10, 0.25]].forEach(([x, y, z, rz]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 8), hairMat);
      sp.position.set(x, y, z);
      sp.rotation.set(0.35, 0, rz);
      sp.castShadow = true;
      headGroup.add(sp);
    });
  } else if (preset.headgear === 'slick') {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.06, 0.18), hairMat);
    ridge.position.set(0, 0.39, 0.04);
    ridge.rotation.x = -0.18;
    headGroup.add(ridge);
  }
}

function makeNameplate(displayName: string, profession?: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const r = 18;
  const x = 36;
  const y = 12;
  const w = 248;
  const h = 48;
  ctx.fillStyle = 'rgba(12, 16, 23, 0.78)';
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 118, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayName.slice(0, 18), 160, profession ? 29 : 36);

  if (profession) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '400 13px Inter, system-ui, sans-serif';
    ctx.fillText(profession.slice(0, 24), 160, 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.position.set(0, 2.02, 0);
  sprite.scale.set(1.22, 0.28, 1);
  return sprite;
}

function makeTomanCoatBackTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#151821';
  ctx.fillRect(0, 0, 256, 384);
  // Subtle vertical gold seam piping
  ctx.strokeStyle = 'rgba(212, 163, 115, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 236, 364);
  // Bold golden Toman vertical emblem down the back
  ctx.fillStyle = '#eab308';
  ctx.textAlign = 'center';
  ctx.font = '800 54px serif';
  ctx.fillText('東', 128, 108);
  ctx.fillText('京', 128, 174);
  ctx.font = '800 44px serif';
  ctx.fillText('卍', 128, 236);
  ctx.font = '800 54px serif';
  ctx.fillText('會', 128, 302);
  ctx.font = '700 20px Inter, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('INVINCIBLE MIKEY', 128, 352);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSamayFlannelBackTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a81c22';
  ctx.fillRect(0, 0, 256, 256);
  const sw = 32;
  ctx.fillStyle = 'rgba(20, 21, 27, 0.78)';
  for (let x = 0; x < 256; x += sw * 2) ctx.fillRect(x, 0, sw, 256);
  for (let y = 0; y < 256; y += sw * 2) ctx.fillRect(0, y, 256, sw);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
  // Tailored shoulder yoke seam on back of flannel shirt
  ctx.strokeStyle = 'rgba(15, 17, 22, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 62); ctx.lineTo(256, 62); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMessiBackTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#38bdf8';
  [0, 102, 204].forEach((sx) => ctx.fillRect(sx, 0, 52, 256));
  // Bold MESSI name arched across shoulders + crisp #10!
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.font = '800 38px Inter, sans-serif';
  ctx.fillText('MESSI', 128, 60);
  ctx.font = '900 132px Inter, sans-serif';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeText('10', 128, 194);
  ctx.fillStyle = '#0f172a';
  ctx.fillText('10', 128, 194);
  // Subtle shorts trim
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 224, 256, 5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds the complete glossy ABS brick-minifigure character rig. */
function buildMinifigure(preset: CharacterPreset): THREE.Group {
  const fig = new THREE.Group();
  fig.name = `minifig-${preset.id}`;

  const skinMat = absPlastic(preset.skin, 0.24);
  const legMat = absPlastic(preset.legs, 0.22);
  const shoeMat = absPlastic(preset.shoes, 0.22);
  const armMat =
    preset.accessory === 'mikey_toman' || preset.accessory === 'moana_outfit'
      ? skinMat
      : preset.accessory === 'red_street_fit'
      ? new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.84 })
      : preset.accessory === 'elsa_gown'
      ? new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.42, metalness: 0.08 })
      : preset.accessory === 'wednesday_dress'
      ? new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.82 })
      : preset.accessory === 'maleficent_gown'
      ? new THREE.MeshStandardMaterial({ color: 0x141118, roughness: 0.78 })
      : absPlastic(preset.torso, 0.22);

  // Subtle classic rounded trapezoid torso geometry (wider at waist, tapered shoulders)
  const torsoFrontTex = makeTorsoTexture(preset);
  const torsoSideMat = absPlastic(preset.torso, 0.22);
  const torsoFrontMat = new THREE.MeshPhysicalMaterial({
    map: torsoFrontTex,
    roughness: preset.accessory === 'modi_jacket' ? 0.56 : 0.22,
    metalness: 0.03,
    clearcoat: preset.accessory === 'modi_jacket' ? 0.12 : 0.62,
    clearcoatRoughness: 0.16,
  });
  let torsoMats: THREE.Material[] = [torsoSideMat, torsoSideMat, torsoSideMat, torsoSideMat, torsoFrontMat, torsoSideMat];
  if (preset.accessory === 'modi_jacket') {
    // Give Modi Ji's Nehru jacket a tailored saffron khadi BACK & SIDES so he looks crisp 360°!
    const jBackMat = absPlastic('#ea580c', 0.56);
    const jSideMat = absPlastic('#d9480f', 0.56);
    torsoMats = [jSideMat, jSideMat, jSideMat, jSideMat, torsoFrontMat, jBackMat];
  } else if (preset.accessory === 'messi_kit') {
    // Iconic Argentina #10 MESSI back print + sky-blue sides!
    const mBackMat = new THREE.MeshPhysicalMaterial({
      map: makeMessiBackTex(),
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.28,
    });
    const mSideMat = absPlastic('#38bdf8', 0.34);
    torsoMats = [mSideMat, mSideMat, mSideMat, mSideMat, torsoFrontMat, mBackMat];
  } else if ((preset.accessory as string) === 'samay_flannel') {
    // Matte woven cotton flannel across ALL 360° sides (no glossy plastic sheen!)
    const fBackTex = makeSamayFlannelBackTex();
    const fClothFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.86, metalness: 0.0 });
    const fClothBack = new THREE.MeshStandardMaterial({ map: fBackTex, roughness: 0.86, metalness: 0.0 });
    torsoMats = [fClothBack, fClothBack, fClothBack, fClothBack, fClothFront, fClothBack];
  } else if (preset.accessory === 'jethalal_shirt') {
    // Matte cerulean cotton shirt across ALL 360° sides!
    const jClothFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.80, metalness: 0.0 });
    const jClothSide = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.82, metalness: 0.0 });
    torsoMats = [jClothSide, jClothSide, jClothSide, jClothSide, jClothFront, jClothSide];
  } else if (preset.accessory === 'mrbeast_hoodie') {
    // Matte heavy charcoal-black fleece hoodie across ALL 360° sides!
    const hFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.90, metalness: 0.0 });
    const hBack = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.92, metalness: 0.0 });
    torsoMats = [hBack, hBack, hBack, hBack, hFront, hBack];
  } else if (preset.accessory === 'putin_suit') {
    // Matte tailored deep navy wool suit across ALL 360° sides!
    const sFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.78, metalness: 0.02 });
    const sBack = new THREE.MeshStandardMaterial({ color: 0x162032, roughness: 0.82, metalness: 0.02 });
    torsoMats = [sBack, sBack, sBack, sBack, sFront, sBack];
  } else if (preset.accessory === 'luffy_outfit') {
    const lFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.78 });
    const lBack = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.82 });
    torsoMats = [lBack, lBack, lBack, lBack, lFront, lBack];
  } else if (preset.accessory === 'zoro_coat') {
    const zFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.80 });
    const zBack = new THREE.MeshStandardMaterial({ color: 0x165a38, roughness: 0.84 });
    torsoMats = [zBack, zBack, zBack, zBack, zFront, zBack];
  } else if (preset.accessory === 'toji_fit') {
    const tFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.76 });
    const tBack = new THREE.MeshStandardMaterial({ color: 0x121318, roughness: 0.80 });
    torsoMats = [tBack, tBack, tBack, tBack, tFront, tBack];
  } else if (preset.accessory === 'moana_outfit') {
    const mFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.74 });
    const mSide = new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.70 });
    torsoMats = [mSide, mSide, mSide, mSide, mFront, mFront];
  } else if (preset.accessory === 'elsa_gown') {
    const eFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.36, metalness: 0.14 });
    const eBack = new THREE.MeshStandardMaterial({ color: 0x7cc6e8, roughness: 0.40, metalness: 0.12 });
    torsoMats = [eBack, eBack, eBack, eBack, eFront, eBack];
  } else if (preset.accessory === 'wednesday_dress') {
    const wFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.82 });
    const wBack = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.86 });
    torsoMats = [wBack, wBack, wBack, wBack, wFront, wBack];
  } else if (preset.accessory === 'maleficent_gown') {
    const malFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.76 });
    const malBack = new THREE.MeshStandardMaterial({ color: 0x141118, roughness: 0.80 });
    torsoMats = [malBack, malBack, malBack, malBack, malFront, malBack];
  } else if (preset.accessory === 'red_street_fit') {
    const rFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.86 });
    const rBack = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.88 });
    torsoMats = [rBack, rBack, rBack, rBack, rFront, rBack];
  } else if (preset.accessory === 'draken_coat') {
    const dBackC = document.createElement('canvas'); dBackC.width = 256; dBackC.height = 256;
    const dbctx = dBackC.getContext('2d')!;
    dbctx.fillStyle = '#15161b'; dbctx.fillRect(0, 0, 256, 256);
    dbctx.fillStyle = '#eab308'; dbctx.textAlign = 'center';
    dbctx.font = 'bold 28px sans-serif';
    dbctx.fillText('東京卍會', 128, 82);
    dbctx.font = 'bold 22px sans-serif';
    dbctx.fillText('副隊長', 128, 124);
    dbctx.font = 'bold 16px sans-serif';
    dbctx.fillText('DRAKEN', 128, 168);
    const dBackTex = new THREE.CanvasTexture(dBackC); dBackTex.colorSpace = THREE.SRGBColorSpace;
    const dFront = new THREE.MeshStandardMaterial({ map: torsoFrontTex, roughness: 0.78 });
    const dBack = new THREE.MeshStandardMaterial({ map: dBackTex, roughness: 0.82 });
    const dSide = new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.82 });
    torsoMats = [dSide, dSide, dSide, dSide, dFront, dBack];
  }

  // --- Body Root (hops lightly when walking/running!) ---
  const body = new THREE.Group();
  body.position.y = 0;
  fig.add(body);

  // --- Legs (hinged at hip y = 0.62) ---
  const legGeo = new THREE.BoxGeometry(0.24, 0.50, 0.24);
  const footGeo = new THREE.BoxGeometry(0.24, 0.14, 0.34);

  const lLegPivot = new THREE.Group();
  lLegPivot.position.set(-0.14, 0.62, 0);
  const lLeg = new THREE.Mesh(legGeo, legMat);
  lLeg.position.y = -0.25;
  lLeg.castShadow = true;
  lLeg.receiveShadow = true;
  lLegPivot.add(lLeg);
  const lFoot = new THREE.Mesh(footGeo, shoeMat);
  lFoot.position.set(0, -0.55, 0.05);
  lFoot.castShadow = true;
  lLegPivot.add(lFoot);
  if (preset.accessory === 'shinchan_outfit') {
    const sockMat = absPlastic('#f8fafc', 0.35);
    const lSock = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.12, 0.246), sockMat);
    lSock.position.set(0, -0.45, 0);
    lLegPivot.add(lSock);
  } else if (preset.accessory === 'messi_kit') {
    // Classic sky-blue & white football socks!
    const lSock = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.26, 0.246), absPlastic('#38bdf8', 0.32));
    lSock.position.set(0, -0.37, 0);
    lLegPivot.add(lSock);
  } else if (preset.accessory === 'red_street_fit') {
    // Wide-leg relaxed BAGGY cargo pants + 3D side pocket flap!
    lLeg.scale.set(1.22, 1.0, 1.24);
    const lPkt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.18), new THREE.MeshStandardMaterial({ color: 0x323742, roughness: 0.88 }));
    lPkt.position.set(-0.155, -0.24, 0.01);
    lLegPivot.add(lPkt);
  }
  body.add(lLegPivot);

  const rLegPivot = new THREE.Group();
  rLegPivot.position.set(0.14, 0.62, 0);
  const rLeg = new THREE.Mesh(legGeo, legMat);
  rLeg.position.y = -0.25;
  rLeg.castShadow = true;
  rLeg.receiveShadow = true;
  rLegPivot.add(rLeg);
  const rFoot = new THREE.Mesh(footGeo, shoeMat);
  rFoot.position.set(0, -0.55, 0.05);
  rFoot.castShadow = true;
  rLegPivot.add(rFoot);
  if (preset.accessory === 'shinchan_outfit') {
    const sockMat = absPlastic('#f8fafc', 0.35);
    const rSock = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.12, 0.246), sockMat);
    rSock.position.set(0, -0.45, 0);
    rLegPivot.add(rSock);
  } else if (preset.accessory === 'messi_kit') {
    const rSock = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.26, 0.246), absPlastic('#38bdf8', 0.32));
    rSock.position.set(0, -0.37, 0);
    rLegPivot.add(rSock);
  } else if (preset.accessory === 'red_street_fit') {
    rLeg.scale.set(1.22, 1.0, 1.24);
    const rPkt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.18), new THREE.MeshStandardMaterial({ color: 0x323742, roughness: 0.88 }));
    rPkt.position.set(0.155, -0.24, 0.01);
    rLegPivot.add(rPkt);
  }
  body.add(rLegPivot);

  // Hips / Waist block
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.28), legMat);
  hips.position.y = 0.68;
  hips.castShadow = true;
  hips.receiveShadow = true;
  body.add(hips);

  // --- Torso ---
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.30), torsoMats);
  torso.position.y = 1.04;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Iconic slightly rounded shoulder bevel cylinder across top of torso
  const shoulderBar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.54, 16), torsoSideMat);
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.position.y = 1.29;
  shoulderBar.castShadow = true;
  body.add(shoulderBar);

  // Neck peg
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.12, 16), skinMat);
  neck.position.y = 1.36;
  body.add(neck);

  // Headphones accessory for The Developer!
  if (preset.accessory === 'headphones') {
    const hpMat = absPlastic('#0ea5e9', 0.26);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 20, Math.PI), hpMat);
    band.rotation.x = Math.PI * 0.45;
    band.position.set(0, 1.35, 0.04);
    body.add(band);
  }

  // Iconic FLOATING / DRAPED Black Toman Captain Jacket over Mikey's bare shoulders!
  let mikeyCoatPivot: THREE.Group | null = null;
  let mikeyCoatSleeves: THREE.Group[] = [];
  if (preset.accessory === 'mikey_toman') {
    const coatBlack = absPlastic('#151821', 0.48);
    const goldTrim = absPlastic('#eab308', 0.28);
    const backTex = makeTomanCoatBackTex();
    const backMat = new THREE.MeshPhysicalMaterial({
      map: backTex,
      roughness: 0.48,
      metalness: 0.05,
      clearcoat: 0.25,
    });

    mikeyCoatPivot = new THREE.Group();
    mikeyCoatPivot.position.set(0, 1.34, -0.06); // hinged softly right off the upper shoulders!

    // High popped upturned black collar flaring dramatically behind & around Mikey's jaw!
    const collarBack = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.28, 0.07), coatBlack);
    collarBack.position.set(0, 0.14, -0.14);
    collarBack.rotation.x = -0.26;
    collarBack.castShadow = true;
    mikeyCoatPivot.add(collarBack);
    [-1, 1].forEach((s) => {
      const collarSide = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.27, 0.24), coatBlack);
      collarSide.position.set(s * 0.30, 0.13, -0.03);
      collarSide.rotation.z = s * -0.34;
      collarSide.rotation.y = s * -0.26;
      collarSide.castShadow = true;
      mikeyCoatPivot!.add(collarSide);
      // Gold inner lapel stripe edge
      const collarEdge = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.26, 0.025), goldTrim);
      collarEdge.position.set(s * 0.34, 0.13, 0.08);
      collarEdge.rotation.z = s * -0.34;
      mikeyCoatPivot!.add(collarEdge);
    });

    // Draped top shoulder mantle bridging smoothly across his bare shoulders
    const shoulderCap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.40), coatBlack);
    shoulderCap.position.set(0, 0.02, -0.02);
    shoulderCap.castShadow = true;
    mikeyCoatPivot.add(shoulderCap);

    // Front open chest lapel flaps with gold buttons & Toman gold kanji bars!
    [-1, 1].forEach((s) => {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.065), coatBlack);
      flap.position.set(s * 0.285, -0.28, 0.19);
      flap.rotation.y = s * -0.30;
      flap.rotation.z = s * 0.10;
      flap.castShadow = true;
      mikeyCoatPivot!.add(flap);
      // Gold chest button + tiny gold embroidery badge
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), goldTrim);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(s * 0.26, -0.18, 0.23);
      mikeyCoatPivot!.add(btn);
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.026, 0.02), goldTrim);
      badge.position.set(s * 0.28, -0.08, 0.228);
      badge.rotation.y = s * -0.30;
      mikeyCoatPivot!.add(badge);
    });

    // Wide flowing back cape/coat hem displaying bold golden Toman kanji down the back!
    const backMats = [coatBlack, coatBlack, coatBlack, coatBlack, coatBlack, backMat];
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.96, 0.07), backMats);
    backPanel.position.set(0, -0.46, -0.21);
    backPanel.rotation.x = 0.12;
    backPanel.castShadow = true;
    mikeyCoatPivot.add(backPanel);

    // TWO EMPTY BILLOWING COAT SLEEVES floating off both outer shoulders (clearly separate from his bare arms!)
    [-1, 1].forEach((s) => {
      const sleevePivot = new THREE.Group();
      sleevePivot.position.set(s * 0.48, -0.02, -0.06);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.66, 0.22), coatBlack);
      sleeve.position.set(s * 0.06, -0.30, -0.06);
      sleeve.rotation.z = s * 0.26;
      sleeve.rotation.x = 0.22;
      sleeve.castShadow = true;
      sleevePivot.add(sleeve);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.24), goldTrim);
      cuff.position.set(s * 0.14, -0.58, -0.12);
      cuff.rotation.z = s * 0.26;
      cuff.rotation.x = 0.22;
      sleevePivot.add(cuff);
      mikeyCoatPivot!.add(sleevePivot);
      mikeyCoatSleeves.push(sleevePivot);
    });

    body.add(mikeyCoatPivot);
  }

  // Iconic floating crimson billowing CAPE for Thor!
  if (preset.accessory === 'thor_armor') {
    const capeMat = absPlastic('#b91c1c', 0.42);
    const silverClasp = absPlastic('#cbd5e1', 0.20);
    mikeyCoatPivot = new THREE.Group();
    mikeyCoatPivot.position.set(0, 1.32, -0.08);
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.12, 0.055), capeMat);
    cape.position.set(0, -0.54, -0.14);
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    mikeyCoatPivot.add(cape);
    [-0.26, 0.26].forEach((sx) => {
      const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14), silverClasp);
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(sx, -0.02, 0.23);
      mikeyCoatPivot!.add(clasp);
    });
    body.add(mikeyCoatPivot);
  }

  // Flowing crimson-lined black duster coat tail for Hajime Nagumo!
  if (preset.accessory === 'hajime_coat') {
    const coatBlack = new THREE.MeshStandardMaterial({ color: 0x15171e, roughness: 0.72 });
    const redTrim = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.58 });
    mikeyCoatPivot = new THREE.Group();
    mikeyCoatPivot.position.set(0, 1.32, -0.08);
    const duster = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.08, 0.06), coatBlack);
    duster.position.set(0, -0.54, -0.13);
    duster.rotation.x = 0.14;
    duster.castShadow = true;
    mikeyCoatPivot.add(duster);
    const hem = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.055, 0.068), redTrim);
    hem.position.set(0, -1.06, -0.20);
    mikeyCoatPivot.add(hem);
    body.add(mikeyCoatPivot);
  }

  // Iconic floating Shadow Monarch trench cloak + subtle violet/cyan mana halo for Sung Jinwoo!
  if (preset.accessory === 'jinwoo_cloak') {
    const sBlack = new THREE.MeshStandardMaterial({ color: 0x090b13, roughness: 0.65 });
    const manaGlow = new THREE.MeshBasicMaterial({ color: 0x6366f1 });
    mikeyCoatPivot = new THREE.Group();
    mikeyCoatPivot.position.set(0, 1.34, -0.08);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.07), sBlack);
    collar.position.set(0, 0.10, -0.12);
    collar.rotation.x = -0.22;
    mikeyCoatPivot.add(collar);
    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.80, 1.18, 0.055), sBlack);
    cloak.position.set(0, -0.56, -0.14);
    cloak.rotation.x = 0.16;
    cloak.castShadow = true;
    mikeyCoatPivot.add(cloak);
    const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 0.062), manaGlow);
    edgeGlow.position.set(0, -1.14, -0.23);
    mikeyCoatPivot.add(edgeGlow);
    // Subtle glowing Shadow Monarch aura halo hovering behind shoulders
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.018, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    aura.position.set(0, 0.18, -0.22);
    mikeyCoatPivot.add(aura);
    body.add(mikeyCoatPivot);
  }

  // Flowing emerald samurai coat tail + THREE KATANAS strapped at hip for Roronoa Zoro!
  if (preset.accessory === 'zoro_coat') {
    const zGreen = new THREE.MeshStandardMaterial({ color: 0x165a38, roughness: 0.78 });
    mikeyCoatPivot = new THREE.Group();
    mikeyCoatPivot.position.set(0, 0.86, -0.06);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.62, 0.06), zGreen);
    tail.position.set(0, -0.28, -0.14);
    tail.rotation.x = 0.14;
    tail.castShadow = true;
    mikeyCoatPivot.add(tail);
    body.add(mikeyCoatPivot);

    // 3 iconic sheathed katanas angled cleanly across left hip (Wado Ichimonji white, Sandai crimson, Enma lilac!)
    const scabbards: Array<[number, number, number]> = [
      [0xf8fafc, 0.0, 0.04],
      [0x991b1b, 0.08, -0.04],
      [0x7e22ce, -0.08, 0.12],
    ];
    scabbards.forEach(([hiltCol, oy, ry], i) => {
      const sG = new THREE.Group();
      sG.position.set(-0.34, 0.72 + oy, -0.02 + i * 0.05);
      sG.rotation.set(0.32 + i * 0.08, ry, 0.18);
      const sheath = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.022, 0.96, 8),
        new THREE.MeshStandardMaterial({ color: i === 0 ? 0xf8fafc : i === 1 ? 0x450a0a : 0x111318, roughness: 0.35 })
      );
      sheath.rotation.x = Math.PI / 2;
      sG.add(sheath);
      const hilt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: hiltCol, roughness: 0.55 })
      );
      hilt.rotation.x = Math.PI / 2;
      hilt.position.z = 0.56;
      sG.add(hilt);
      body.add(sG);
    });
  }

  // Moana: layered 3D woven cream tapa & raffia wrap skirt with crimson waist sash!
  if (preset.accessory === 'moana_outfit') {
    const skirtMat = new THREE.MeshStandardMaterial({ color: 0xd8c3a2, roughness: 0.88 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.42, 20), skirtMat);
    skirt.position.set(0, 0.46, 0);
    skirt.scale.set(1.06, 1.0, 0.80);
    skirt.castShadow = true;
    body.add(skirt);
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.292, 0.10, 20), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.78 }));
    sash.position.set(0, 0.65, 0);
    sash.scale.set(1.06, 1.0, 0.80);
    body.add(sash);
  }

  // Elsa: shimmering sheer translucent sweeping crystal ICE CAPE + frosted gown skirt!
  if (preset.accessory === 'elsa_gown') {
    const gownSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.40, 0.56, 22),
      new THREE.MeshStandardMaterial({ color: 0x7cc6e8, roughness: 0.36, metalness: 0.12 })
    );
    gownSkirt.position.set(0, 0.38, 0);
    gownSkirt.scale.set(1.06, 1.0, 0.82);
    gownSkirt.castShadow = true;
    body.add(gownSkirt);
    mikeyCoatPivot = new THREE.Group();
    mikeyCoatPivot.position.set(0, 1.24, -0.14);
    const capeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.16,
      transparent: true,
      opacity: 0.62,
      roughness: 0.18,
      side: THREE.DoubleSide,
    });
    const iceCape = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.48, 8, 8), capeMat);
    iceCape.position.set(0, -0.68, -0.16);
    iceCape.rotation.x = 0.22;
    mikeyCoatPivot.add(iceCape);
    body.add(mikeyCoatPivot);
  }

  // Wednesday Addams: crisp matte pleated dark Nevermore skirt flare!
  if (preset.accessory === 'wednesday_dress') {
    const wSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.275, 0.39, 0.44, 20),
      new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.86 })
    );
    wSkirt.position.set(0, 0.45, 0);
    wSkirt.scale.set(1.05, 1.0, 0.80);
    wSkirt.castShadow = true;
    body.add(wSkirt);
  }

  // Maleficent: dramatic high gothic collar + MASSIVE sculpted articulated obsidian WINGS!
  if (preset.accessory === 'maleficent_gown') {
    const gMat = new THREE.MeshStandardMaterial({ color: 0x141118, roughness: 0.72, side: THREE.DoubleSide });
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.18, 0.28, 18, 1, true, Math.PI * 0.28, Math.PI * 1.44),
      gMat
    );
    collar.position.set(0, 1.38, -0.02);
    collar.rotation.y = Math.PI;
    body.add(collar);
    mikeyCoatPivot = new THREE.Group();
    mikeyCoatPivot.position.set(0, 1.12, -0.16);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x191520, roughness: 0.56, metalness: 0.10, side: THREE.DoubleSide });
    [-1, 1].forEach((side) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.quadraticCurveTo(0.45, 0.65, 1.05, 0.72);
      shape.quadraticCurveTo(0.88, 0.12, 0.96, -0.18);
      shape.quadraticCurveTo(0.60, -0.06, 0.52, -0.46);
      shape.quadraticCurveTo(0.28, -0.22, 0, -0.34);
      shape.closePath();
      const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 }), wingMat);
      wing.scale.x = side;
      wing.position.set(side * 0.10, 0.02, -0.06);
      wing.rotation.y = side * -0.28;
      wing.castShadow = true;
      mikeyCoatPivot!.add(wing);
    });
    body.add(mikeyCoatPivot);
  }

  // Red Street Style: real 3D crisp white WIRED EARPHONE cables draped down red shirt to pants pocket!
  if (preset.accessory === 'red_street_fit') {
    const cableMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.21, 1.38, 0.06),
        new THREE.Vector3(side * 0.16, 1.24, 0.18),
        new THREE.Vector3(side * 0.08, 1.06, 0.205),
        new THREE.Vector3(side * 0.01, 0.94, 0.208),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.0085, 6, false), cableMat);
      body.add(wire);
    });
    // Inline Y-splitter mic + lower main cord dropping into baggy cargo pocket
    const mic = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.056, 0.022), cableMat);
    mic.position.set(0.01, 0.94, 0.21);
    body.add(mic);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.01, 0.92, 0.208),
      new THREE.Vector3(0.07, 0.78, 0.21),
      new THREE.Vector3(0.18, 0.62, 0.17),
    ]);
    body.add(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.0085, 6, false), cableMat));
  }

  // Draken: long flowing black Toman Vice-President coat tail with golden hem trim!
  if (preset.accessory === 'draken_coat') {
    mikeyCoatPivot = new THREE.Group();
    mikeyCoatPivot.position.set(0, 0.84, -0.06);
    const dTail = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.74, 0.055),
      new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.80 })
    );
    dTail.position.set(0, -0.34, -0.15);
    dTail.rotation.x = 0.14;
    dTail.castShadow = true;
    mikeyCoatPivot.add(dTail);
    const gHem = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.036, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 })
    );
    gHem.position.set(0, -0.69, -0.20);
    gHem.rotation.x = 0.14;
    mikeyCoatPivot.add(gHem);
    body.add(mikeyCoatPivot);
  }

  // --- Arms + Iconic C-Clamp Minifigure Hands ---
  function makeArm(side: -1 | 1) {
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    pivot.position.set(side * 0.355, 1.22, 0);
    const isShortSleeve = preset.accessory === 'red_street_fit';
    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, isShortSleeve ? 0.082 : 0.095, 0.42, 14),
      isShortSleeve ? new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.68 }) : armMat
    );
    upper.position.set(side * 0.03, -0.19, 0.02);
    upper.rotation.z = side * 0.14;
    upper.rotation.x = -0.12;
    upper.castShadow = true;
    pivot.add(upper);
    if (isShortSleeve) {
      // Relaxed rolled crimson short sleeve cuff over upper arm
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.108, 0.20, 14), armMat);
      sleeve.position.set(side * 0.018, -0.09, 0.008);
      sleeve.rotation.z = side * 0.14;
      sleeve.rotation.x = -0.12;
      sleeve.castShadow = true;
      pivot.add(sleeve);
    }

    // Classic yellow C-clamp hand (torus arc!)
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.08, 12), skinMat);
    wrist.position.set(side * 0.06, -0.41, 0.055);
    pivot.add(wrist);

    const claw = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.028, 10, 16, Math.PI * 1.48), skinMat);
    claw.position.set(side * 0.06, -0.48, 0.075);
    claw.rotation.y = Math.PI / 2;
    claw.rotation.z = Math.PI * 0.76;
    claw.castShadow = true;
    pivot.add(claw);

    return pivot;
  }

  const lArmPivot = makeArm(-1);
  const rArmPivot = makeArm(1);

  // Iconic MJÖLNIR hammer held in Thor's right hand (with electric lightning glint!)
  if (preset.accessory === 'thor_armor') {
    const mjolnir = new THREE.Group();
    mjolnir.position.set(0.06, -0.49, 0.14);
    mjolnir.rotation.x = Math.PI / 2 - 0.15;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.46, 10), absPlastic('#5c3d28', 0.65));
    handle.position.y = 0.14;
    mjolnir.add(handle);
    const headMat = new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.22, clearcoat: 0.5 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.36), headMat);
    head.position.y = 0.40;
    head.castShadow = true;
    mjolnir.add(head);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.37), absPlastic('#e2e8f0', 0.18));
    band.position.y = 0.40;
    mjolnir.add(band);
    const spark = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.012, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    spark.position.y = 0.40;
    spark.rotation.y = Math.PI / 2;
    mjolnir.add(spark);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 14), absPlastic('#422006', 0.8));
    strap.position.set(0, -0.10, 0);
    mjolnir.add(strap);
    rArmPivot.add(mjolnir);
  }

  // Upgraded realistic stand-up comedy MICROPHONE held in Samay Raina's right hand + rolled plaid sleeve look!
  if (preset.accessory === 'samay_flannel') {
    // Natural skin forearm peeking below rolled red-black flannel cuff!
    [lArmPivot, rArmPivot].forEach((ap, idx) => {
      const s = idx === 0 ? -1 : 1;
      const cuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.102, 0.104, 0.075, 14),
        new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.88 })
      );
      cuff.position.set(s * 0.045, -0.22, 0.03);
      cuff.rotation.z = s * 0.14;
      cuff.rotation.x = -0.12;
      ap.add(cuff);
      const forearm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.089, 0.086, 0.19, 14),
        new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.62 })
      );
      forearm.position.set(s * 0.055, -0.32, 0.045);
      forearm.rotation.z = s * 0.14;
      forearm.rotation.x = -0.12;
      ap.add(forearm);
    });

    const mic = new THREE.Group();
    mic.position.set(0.06, -0.47, 0.13);
    mic.rotation.x = Math.PI / 2 - 0.58;
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.029, 0.020, 0.30, 14),
      new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.45, metalness: 0.55 })
    );
    grip.position.y = 0.10;
    mic.add(grip);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.009, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.92, roughness: 0.22 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.245;
    mic.add(ring);
    const grille = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.92, roughness: 0.32 })
    );
    grille.position.y = 0.295;
    grille.castShadow = true;
    mic.add(grille);
    const meshWire = new THREE.Mesh(
      new THREE.SphereGeometry(0.063, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x1f2937, wireframe: true })
    );
    meshWire.position.y = 0.295;
    mic.add(meshWire);
    rArmPivot.add(mic);
  }

  // Iconic gold-accented SOCCER BALL held tucked under Leo Messi's right hand/side + subtle sleeve tattoo band!
  if (preset.accessory === 'messi_kit') {
    const tatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.098, 0.14, 14), absPlastic('#1e293b', 0.5));
    tatBand.position.set(0.03, -0.26, 0.02);
    tatBand.rotation.z = 0.14;
    tatBand.rotation.x = -0.12;
    rArmPivot.add(tatBand);

    const ball = new THREE.Group();
    ball.position.set(0.14, -0.44, 0.16);
    const ballMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.165, 1),
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.24, metalness: 0.05, clearcoat: 0.65 })
    );
    ballMesh.castShadow = true;
    ball.add(ballMesh);
    const seams = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.167, 1),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, wireframe: true })
    );
    ball.add(seams);
    rArmPivot.add(ball);
  }

  // Signature MrBeast emerald cash stack held in right hand + folded 3D hood collar on back!
  if (preset.accessory === 'mrbeast_hoodie') {
    const hood = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.22, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.92 })
    );
    hood.position.set(0, 1.33, -0.17);
    hood.rotation.x = 0.25;
    hood.castShadow = true;
    body.add(hood);

    const cash = new THREE.Group();
    cash.position.set(0.06, -0.46, 0.14);
    cash.rotation.x = 0.35;
    const bills = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.08, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 })
    );
    bills.castShadow = true;
    cash.add(bills);
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.184, 0.084, 0.065),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 })
    );
    cash.add(band);
    rArmPivot.add(cash);
  }

  // Hajime Nagumo: gleaming silver prosthetic LEFT arm + sleek black revolver (Donner) in right hand!
  if (preset.accessory === 'hajime_coat') {
    const prosMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.94, roughness: 0.24 });
    const prosth = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.092, 0.38, 14), prosMat);
    prosth.position.set(-0.04, -0.22, 0.03);
    prosth.rotation.z = -0.14;
    prosth.rotation.x = -0.12;
    lArmPivot.add(prosth);
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(0.096, 0.012, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    seam.rotation.x = Math.PI / 2;
    seam.position.set(-0.05, -0.34, 0.04);
    lArmPivot.add(seam);

    const gun = new THREE.Group();
    gun.position.set(0.06, -0.47, 0.14);
    const barrel = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.075, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x1e2028, metalness: 0.85, roughness: 0.3 })
    );
    barrel.position.z = 0.12;
    gun.add(barrel);
    const grip = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, 0.16, 0.075),
      new THREE.MeshStandardMaterial({ color: 0x2c1b18, roughness: 0.7 })
    );
    grip.position.set(0, -0.09, -0.02);
    grip.rotation.x = -0.25;
    gun.add(grip);
    rArmPivot.add(gun);
  }

  // Sung Jinwoo: Twin glowing Shadow Monarch Daggers (obsidian blades + neon cyan-violet edges!)
  if (preset.accessory === 'jinwoo_cloak') {
    const obsidian = new THREE.MeshStandardMaterial({ color: 0x11131d, metalness: 0.88, roughness: 0.22 });
    const glowL = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const glowR = new THREE.MeshBasicMaterial({ color: 0x818cf8 });
    [
      [lArmPivot, -0.06, glowL],
      [rArmPivot,  0.06, glowR],
    ].forEach(([ap, ox, edgeMat]) => {
      const dag = new THREE.Group();
      dag.position.set(ox as number, -0.48, 0.14);
      dag.rotation.x = Math.PI / 2 - 0.18;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.20, 8), obsidian);
      dag.add(hilt);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.04), edgeMat as THREE.Material);
      guard.position.y = 0.11;
      dag.add(guard);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.56, 4), obsidian);
      blade.position.y = 0.40;
      blade.scale.set(0.55, 1.0, 1.35);
      blade.castShadow = true;
      dag.add(blade);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.50, 0.088), edgeMat as THREE.Material);
      edge.position.set(0, 0.36, 0.01);
      dag.add(edge);
      (ap as THREE.Group).add(dag);
    });
  }

  // Roronoa Zoro: unsheathed gleaming steel katana held in right hand!
  if (preset.accessory === 'zoro_coat') {
    const katana = new THREE.Group();
    katana.position.set(0.06, -0.48, 0.14);
    katana.rotation.x = Math.PI / 2 - 0.15;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }));
    katana.add(hilt);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.024, 14), new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.9, roughness: 0.25 }));
    guard.position.y = 0.12;
    katana.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.92, 0.056), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.96, roughness: 0.16 }));
    blade.position.y = 0.59;
    blade.castShadow = true;
    katana.add(blade);
    rArmPivot.add(katana);
  }

  // Toji Fushiguro: gleaming Inverted Spear of Heaven held in right hand!
  if (preset.accessory === 'toji_fit') {
    const spear = new THREE.Group();
    spear.position.set(0.06, -0.48, 0.14);
    spear.rotation.x = Math.PI / 2 - 0.16;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.24, 8), new THREE.MeshStandardMaterial({ color: 0x3b2c26, roughness: 0.72 }));
    spear.add(hilt);
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.95, roughness: 0.20 });
    const mainBlade = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.52, 4), steelMat);
    mainBlade.position.y = 0.40;
    mainBlade.scale.set(0.45, 1.0, 1.45);
    mainBlade.castShadow = true;
    spear.add(mainBlade);
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.22, 0.12), steelMat);
    prong.position.set(0, 0.26, -0.08);
    prong.rotation.x = -0.35;
    spear.add(prong);
    rArmPivot.add(spear);
  }

  // Moana: carved wooden Polynesian voyager oar held in right hand!
  if (preset.accessory === 'moana_outfit') {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.72 });
    const oar = new THREE.Group();
    oar.position.set(0.06, -0.46, 0.14);
    oar.rotation.x = Math.PI / 2 - 0.18;
    oar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.32, 8), wood));
    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), wood);
    blade.position.y = 0.72; blade.scale.set(0.95, 2.2, 0.18); oar.add(blade);
    rArmPivot.add(oar);
  }

  // Elsa: shimmering crystalline ice orb glowing softly above right palm!
  if (preset.accessory === 'elsa_gown') {
    const iceOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 1),
      new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.85, transparent: true, opacity: 0.88, roughness: 0.12 })
    );
    iceOrb.position.set(0.06, -0.52, 0.18);
    rArmPivot.add(iceOrb);
  }

  // Wednesday Addams: matte dark leather hardcover book/journal held in right hand!
  if (preset.accessory === 'wednesday_dress') {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.28, 0.20),
      new THREE.MeshStandardMaterial({ color: 0x1e1f24, roughness: 0.82 })
    );
    book.position.set(0.07, -0.44, 0.12);
    book.castShadow = true;
    rArmPivot.add(book);
  }

  // Maleficent: tall dark twisted gnarled staff topped with glowing emerald-green orb!
  if (preset.accessory === 'maleficent_gown') {
    const staff = new THREE.Group();
    staff.position.set(0.07, -0.46, 0.14);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 1.65, 10),
      new THREE.MeshStandardMaterial({ color: 0x1f1b24, roughness: 0.56 })
    );
    pole.position.y = 0.36;
    pole.castShadow = true;
    staff.add(pole);
    const emerald = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.25, roughness: 0.16 })
    );
    emerald.position.y = 1.24;
    staff.add(emerald);
    const claw = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.014, 8, 16, Math.PI * 1.4),
      new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.45 })
    );
    claw.position.y = 1.18; claw.rotation.z = -0.7;
    staff.add(claw);
    rArmPivot.add(staff);
  }

  body.add(lArmPivot);
  body.add(rArmPivot);

  // --- Head (Iconic rounded cylinder + face print + top stud + headgear!) ---
  const headPivot = new THREE.Group();
  headPivot.position.y = 1.38;
  body.add(headPivot);

  const faceTex = makeFaceTexture(preset);
  const isRealisticMatteFace =
    preset.accessory === 'moana_outfit' ||
    preset.accessory === 'elsa_gown' ||
    preset.accessory === 'wednesday_dress' ||
    preset.accessory === 'maleficent_gown' ||
    preset.accessory === 'red_street_fit' ||
    preset.accessory === 'draken_coat' ||
    preset.accessory === 'samay_flannel' ||
    preset.accessory === 'jethalal_shirt' ||
    preset.accessory === 'mrbeast_hoodie' ||
    preset.accessory === 'putin_suit';
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    roughness: isRealisticMatteFace ? 0.64 : 0.20,
    metalness: 0.0,
    clearcoat: isRealisticMatteFace ? 0.04 : 0.65,
    clearcoatRoughness: isRealisticMatteFace ? 0.48 : 0.14,
  });

  // Main head cylinder (u=0.5 faces +Z forward when rotated by Math.PI!)
  const headCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.34, 28), [faceMat, skinMat, skinMat]);
  headCyl.position.y = 0.20;
  headCyl.rotation.y = Math.PI;
  headCyl.castShadow = true;
  headPivot.add(headCyl);

  // Rounded top/bottom bevel rings tucked cleanly inside hair crown
  const topBevel = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.026, 10, 26), skinMat);
  topBevel.rotation.x = Math.PI / 2;
  topBevel.position.y = 0.348;
  headPivot.add(topBevel);
  const botBevel = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.028, 10, 26), skinMat);
  botBevel.rotation.x = Math.PI / 2;
  botBevel.position.y = 0.042;
  headPivot.add(botBevel);

  // Iconic top brick stud (visible beneath translucent helmet or when hairless)
  const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 18), skinMat);
  stud.position.y = 0.405;
  headPivot.add(stud);

  // Unique headgear/hair/hat/helmet
  addHeadgear(headPivot, preset);

  // Iconic short cute kid proportions for Shinchan (5 years old!)
  if (preset.accessory === 'shinchan_outfit') {
    fig.scale.set(0.84, 0.78, 0.84);
  } else if (preset.accessory === 'messi_kit') {
    // Agile striker build
    fig.scale.set(0.95, 0.94, 0.95);
  } else if (preset.accessory === 'jethalal_shirt') {
    // Iconic friendly Jethalal proportions
    fig.scale.set(1.06, 0.96, 1.12);
  } else if (preset.accessory === 'draken_coat') {
    // Tall badass Tokyo Manji Vice-President silhouette!
    fig.scale.set(1.02, 1.07, 1.02);
  }
  // Raised tailored mandarin collar around neck for Modi Ji's saffron Nehru jacket
  if (preset.accessory === 'modi_jacket') {
    const collarMat = absPlastic('#c2410c', 0.52);
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.18, 0.085, 18, 1, true, Math.PI * 0.22, Math.PI * 1.56),
      collarMat
    );
    collar.position.set(0, 1.35, -0.01);
    collar.rotation.y = Math.PI;
    body.add(collar);
  }

  fig.userData = {
    styleId: preset.id,
    parts: { body, headPivot, lArmPivot, rArmPivot, lLegPivot, rLegPivot, mikeyCoatPivot, mikeyCoatSleeves },
  };
  return fig;
}

export function createAvatar(data: AvatarData): THREE.Group {
  const { displayName, profession, style } = data;
  const preset = getCharacterPreset(style);
  const group = new THREE.Group();
  group.name = `avatar-${data.socketId}`;

  const accentHex = 0xd4a373;

  // Ground speaking halo
  const ringMat = new THREE.MeshBasicMaterial({
    color: data.speaking && !data.muted ? 0x34d399 : accentHex,
    transparent: true,
    opacity: data.speaking && !data.muted ? 0.85 : 0.28,
  });
  const statusRing = new THREE.Mesh(new THREE.RingGeometry(0.40, 0.45, 36), ringMat);
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.y = 0.025;
  group.add(statusRing);

  // Grounded contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  const fig = buildMinifigure(preset);
  group.add(fig);
  group.add(makeNameplate(displayName, profession));

  group.userData = {
    styleId: preset.id,
    fig,
    statusRing,
    accentHex,
    phaseOffset: Math.random() * Math.PI * 2,
  };
  return group;
}

export const CRAZY_DANCE_MOVES = [
  'dance_disco',
  'dance_wave',
  'dance_spin',
  'dance_bounce',
  'dance_hype',
] as const;

/** Picks a unique cycling crazy dance move for each character on Solaris Party Arena! */
export function getCrazyDanceMove(seed: number, elapsed: number): string {
  const slot = Math.floor((elapsed + seed * 1.37) / 3.4);
  const idx = Math.abs(slot + seed) % CRAZY_DANCE_MOVES.length;
  return CRAZY_DANCE_MOVES[idx];
}

/** Derives a consistent musical BPM & choreography sequence from any YouTube song ID so every visitor dances together on the same beat! */
export function getSongDanceProfile(videoId: string | null | undefined): { bpm: number; seed: number } {
  if (!videoId) return { bpm: 124, seed: 7 };
  let hash = 0;
  for (let i = 0; i < videoId.length; i++) {
    hash = (hash * 31 + videoId.charCodeAt(i)) >>> 0;
  }
  const bpm = 108 + (hash % 31); // Musical 108–138 BPM unique to each song!
  return { bpm, seed: hash % 997 };
}

/**
 * Synchronized song-reactive dance selector:
 * - Every character switches choreography sections together every 8 beats of the PLAYING song!
 * - Slight per-avatar offset adds realistic crowd variety while keeping everyone locked to the beat!
 */
export function getSongSyncedDanceMove(
  songVideoId: string | null | undefined,
  songElapsedSec: number,
  avatarSeed: number
): string {
  const { bpm, seed } = getSongDanceProfile(songVideoId);
  const beats = songElapsedSec * (bpm / 60);
  const phrase = Math.floor(beats / 8); // Switch move every 8 musical beats
  // Rotate choreography pattern per song; 80% stay locked to the exact song phrase, slight offset for variety
  const idx = Math.abs(phrase * 2 + seed + (avatarSeed % 2)) % CRAZY_DANCE_MOVES.length;
  return CRAZY_DANCE_MOVES[idx];
}

export function updateAvatar(
  group: THREE.Group,
  data: Partial<AvatarData> & { animation?: string; style?: string }
) {
  if (data.position) group.position.set(data.position.x, data.position.y, data.position.z);
  if (data.rotation) group.rotation.y = data.rotation.y;

  const ud = group.userData;
  if (!ud) return;

  // Instant hot-swap if user picks a different brick-minifigure type!
  if (data.style && data.style !== ud.styleId) {
    const preset = getCharacterPreset(data.style);
    if (ud.fig) group.remove(ud.fig);
    const nextFig = buildMinifigure(preset);
    group.add(nextFig);
    ud.fig = nextFig;
    ud.styleId = preset.id;
  }

  const parts = ud.fig?.userData?.parts;
  const t = performance.now() * 0.001 + (ud.phaseOffset || 0);

  if (parts) {
    const { body, headPivot, lArmPivot, rArmPivot, lLegPivot, rLegPivot, mikeyCoatPivot, mikeyCoatSleeves } = parts;
    const anim = data.animation || 'idle';
    // Reset secondary axes every frame so no signature pose rotation ever bleeds into walk/idle/next emote!
    lArmPivot.rotation.y = 0;
    rArmPivot.rotation.y = 0;
    lLegPivot.rotation.y = 0;
    rLegPivot.rotation.y = 0;
    lLegPivot.rotation.z = 0;
    rLegPivot.rotation.z = 0;
    headPivot.rotation.z = 0;

    if (anim === 'walk' || anim === 'run') {
      const isRun = anim === 'run';
      const freq = isRun ? 12.0 : 7.8;
      const s = Math.sin(t * freq);
      const swing = isRun ? 0.72 : 0.48;
      // Jaunty classic brick-figure walk hop!
      body.position.y = Math.abs(Math.cos(t * freq)) * (isRun ? 0.075 : 0.042);
      body.rotation.x = 0;
      body.rotation.y = 0;
      body.rotation.z = s * (isRun ? 0.065 : 0.04);
      lLegPivot.rotation.x = -s * swing;
      rLegPivot.rotation.x = s * swing;
      lArmPivot.rotation.x = s * swing * 0.85;
      rArmPivot.rotation.x = -s * swing * 0.85;
      lArmPivot.rotation.z = 0;
      rArmPivot.rotation.z = 0;
      headPivot.rotation.y = s * 0.06;
      headPivot.rotation.x = 0;
      if (mikeyCoatPivot) {
        mikeyCoatPivot.rotation.x = (isRun ? 0.46 : 0.22) + Math.abs(s) * (isRun ? 0.12 : 0.06);
        mikeyCoatPivot.rotation.z = s * (isRun ? 0.09 : 0.05);
      }
    } else if (anim === 'wave') {
      body.position.y = 0;
      body.rotation.x = 0;
      body.rotation.y = 0;
      body.rotation.z = Math.sin(t * 3.5) * 0.04;
      lLegPivot.rotation.x = 0;
      rLegPivot.rotation.x = 0;
      lArmPivot.rotation.x = 0;
      lArmPivot.rotation.z = 0;
      rArmPivot.rotation.x = -0.2;
      rArmPivot.rotation.z = -2.35 + Math.sin(t * 9.5) * 0.38;
      headPivot.rotation.y = 0.12;
      headPivot.rotation.x = 0;
    } else if (anim === 'clap') {
      body.position.y = Math.abs(Math.sin(t * 6)) * 0.035;
      body.rotation.x = 0;
      body.rotation.y = 0;
      body.rotation.z = 0;
      lLegPivot.rotation.x = 0;
      rLegPivot.rotation.x = 0;
      lArmPivot.rotation.x = -1.25;
      rArmPivot.rotation.x = -1.25;
      lArmPivot.rotation.z = -0.26 + Math.sin(t * 14) * 0.20;
      rArmPivot.rotation.z = 0.26 - Math.sin(t * 14) * 0.20;
      headPivot.rotation.y = 0;
      headPivot.rotation.x = Math.sin(t * 7) * 0.06;
    } else if (anim === 'cheer') {
      const hop = Math.abs(Math.sin(t * 8.2));
      body.position.y = hop * 0.28;
      body.rotation.x = 0;
      body.rotation.y = 0;
      body.rotation.z = Math.sin(t * 4.1) * 0.07;
      lLegPivot.rotation.x = -hop * 0.22;
      rLegPivot.rotation.x = -hop * 0.22;
      lArmPivot.rotation.x = -0.15;
      rArmPivot.rotation.x = -0.15;
      lArmPivot.rotation.z = 2.65 + Math.sin(t * 10) * 0.22;
      rArmPivot.rotation.z = -2.65 - Math.sin(t * 10) * 0.22;
      headPivot.rotation.x = -0.14;
      headPivot.rotation.y = 0;
    } else if (anim === 'dance') {
      const beat = t * 7.6;
      body.position.y = Math.abs(Math.sin(beat)) * 0.11;
      body.rotation.x = 0;
      body.rotation.y = Math.sin(beat * 0.5) * 0.26;
      body.rotation.z = Math.sin(beat) * 0.11;
      lLegPivot.rotation.x = Math.sin(beat) * 0.36;
      rLegPivot.rotation.x = -Math.sin(beat) * 0.36;
      lArmPivot.rotation.x = Math.cos(beat) * 0.9 - 0.6;
      rArmPivot.rotation.x = -Math.cos(beat) * 0.9 - 0.6;
      lArmPivot.rotation.z = 0.55 + Math.sin(beat) * 0.45;
      rArmPivot.rotation.z = -0.55 - Math.sin(beat) * 0.45;
      headPivot.rotation.y = -Math.sin(beat * 0.5) * 0.22;
      headPivot.rotation.x = Math.sin(beat * 2) * 0.09;
    } else if (anim === 'dance_disco') {
      // Iconic sky-point disco groove + hip sway + knee bounce!
      const b = t * 8.4;
      body.position.y = Math.abs(Math.sin(b)) * 0.16;
      body.rotation.x = 0.05;
      body.rotation.y = Math.sin(b * 0.5) * 0.42;
      body.rotation.z = Math.sin(b * 0.5) * 0.18;
      lLegPivot.rotation.x = Math.sin(b) * 0.48;
      rLegPivot.rotation.x = -Math.sin(b) * 0.48;
      lArmPivot.rotation.x = Math.sin(b * 0.5) > 0 ? -2.75 : 0.45;
      rArmPivot.rotation.x = Math.sin(b * 0.5) > 0 ? 0.45 : -2.75;
      lArmPivot.rotation.z = 0.42;
      rArmPivot.rotation.z = -0.42;
      headPivot.rotation.y = Math.sin(b * 0.5) * 0.32;
      headPivot.rotation.x = Math.sin(b) * 0.14;
    } else if (anim === 'dance_wave') {
      // Flowing double-arm rave body wave + wild lean!
      const b = t * 6.8;
      body.position.y = Math.abs(Math.sin(b * 1.2)) * 0.14;
      body.rotation.x = Math.sin(b) * 0.20;
      body.rotation.y = Math.cos(b * 0.5) * 0.35;
      body.rotation.z = Math.sin(b * 0.7) * 0.24;
      lLegPivot.rotation.x = Math.sin(b) * 0.32;
      rLegPivot.rotation.x = Math.sin(b + Math.PI) * 0.32;
      lArmPivot.rotation.x = -1.7 + Math.sin(b) * 0.95;
      rArmPivot.rotation.x = -1.7 + Math.sin(b + 0.8) * 0.95;
      lArmPivot.rotation.z = 0.65 + Math.cos(b) * 0.55;
      rArmPivot.rotation.z = -0.65 - Math.cos(b + 0.8) * 0.55;
      headPivot.rotation.y = Math.sin(b * 0.7) * 0.35;
      headPivot.rotation.x = Math.cos(b) * 0.18;
    } else if (anim === 'dance_spin') {
      // Crazy 360 breakdance spin hops with outstretched arms!
      const b = t * 9.0;
      body.position.y = Math.abs(Math.sin(b * 0.8)) * 0.22;
      body.rotation.x = Math.sin(b) * 0.12;
      body.rotation.y = (t * 4.8) % (Math.PI * 2);
      body.rotation.z = Math.cos(b) * 0.14;
      lLegPivot.rotation.x = Math.sin(b * 1.4) * 0.55;
      rLegPivot.rotation.x = -Math.sin(b * 1.4) * 0.55;
      lArmPivot.rotation.x = -1.45;
      rArmPivot.rotation.x = -1.45;
      lArmPivot.rotation.z = 1.15;
      rArmPivot.rotation.z = -1.15;
      headPivot.rotation.y = Math.sin(b) * 0.22;
      headPivot.rotation.x = 0.08;
    } else if (anim === 'dance_bounce') {
      // High-energy double fist-pump jump rave!
      const b = t * 10.2;
      body.position.y = Math.pow(Math.abs(Math.sin(b * 0.5)), 1.4) * 0.30;
      body.rotation.x = Math.sin(b) * 0.10;
      body.rotation.y = Math.sin(b * 0.25) * 0.22;
      body.rotation.z = 0;
      lLegPivot.rotation.x = Math.abs(Math.sin(b * 0.5)) * 0.55;
      rLegPivot.rotation.x = Math.abs(Math.sin(b * 0.5)) * 0.55;
      lArmPivot.rotation.x = -2.45 + Math.sin(b) * 0.65;
      rArmPivot.rotation.x = -2.45 + Math.sin(b) * 0.65;
      lArmPivot.rotation.z = 0.28;
      rArmPivot.rotation.z = -0.28;
      headPivot.rotation.x = Math.sin(b) * 0.20;
      headPivot.rotation.y = 0;
    } else if (anim === 'dance_hype') {
      // Wild windmill arms + rapid shuffle footwork + headbang!
      const b = t * 11.0;
      body.position.y = Math.abs(Math.sin(b * 0.7)) * 0.18;
      body.rotation.x = Math.sin(b * 0.5) * 0.16;
      body.rotation.y = Math.sin(b * 0.5) * 0.52;
      body.rotation.z = Math.cos(b * 0.7) * 0.18;
      lLegPivot.rotation.x = Math.sin(b) * 0.68;
      rLegPivot.rotation.x = -Math.sin(b) * 0.68;
      lArmPivot.rotation.x = (t * 8.2) % (Math.PI * 2);
      rArmPivot.rotation.x = -((t * 8.2) % (Math.PI * 2));
      lArmPivot.rotation.z = 0.35;
      rArmPivot.rotation.z = -0.35;
      headPivot.rotation.x = Math.sin(b) * 0.24;
      headPivot.rotation.y = Math.cos(b * 0.5) * 0.26;
    } else if (anim === 'sit') {
      body.position.y = -0.26;
      body.rotation.x = 0;
      body.rotation.y = 0;
      body.rotation.z = 0;
      lLegPivot.rotation.x = -1.45;
      rLegPivot.rotation.x = -1.45;
      lArmPivot.rotation.x = -0.35;
      rArmPivot.rotation.x = -0.35;
      lArmPivot.rotation.z = 0.08;
      rArmPivot.rotation.z = -0.08;
      headPivot.rotation.y = Math.sin(t * 0.6) * 0.18;
      headPivot.rotation.x = 0;
    } else if (anim === 'bow') {
      const bow = 0.42 + Math.sin(t * 2.5) * 0.08;
      body.position.y = -0.04;
      body.rotation.x = bow;
      body.rotation.y = 0;
      body.rotation.z = 0;
      lLegPivot.rotation.x = -bow * 0.35;
      rLegPivot.rotation.x = -bow * 0.35;
      lArmPivot.rotation.x = 0.2;
      rArmPivot.rotation.x = 0.2;
      lArmPivot.rotation.z = 0.35;
      rArmPivot.rotation.z = -0.95;
      headPivot.rotation.x = 0.22;
      headPivot.rotation.y = 0;
    } else if (anim === 'spin') {
      body.position.y = Math.abs(Math.sin(t * 6)) * 0.12;
      body.rotation.x = 0;
      body.rotation.y = (t * 6.8) % (Math.PI * 2);
      body.rotation.z = 0;
      lLegPivot.rotation.x = 0;
      rLegPivot.rotation.x = 0;
      lArmPivot.rotation.x = 0;
      rArmPivot.rotation.x = 0;
      lArmPivot.rotation.z = 1.65;
      rArmPivot.rotation.z = -1.65;
      headPivot.rotation.x = 0;
      headPivot.rotation.y = 0;
    } else if (anim === 'nod') {
      body.position.y = 0;
      body.rotation.x = 0;
      body.rotation.y = 0;
      body.rotation.z = 0;
      lLegPivot.rotation.x = 0;
      rLegPivot.rotation.x = 0;
      headPivot.rotation.x = Math.sin(t * 7.5) * 0.24;
      headPivot.rotation.y = 0;
      lArmPivot.rotation.x = 0;
      rArmPivot.rotation.x = 0;
      lArmPivot.rotation.z = 0;
      rArmPivot.rotation.z = 0;
    } else if (anim === 'pose_gojo_void') {
      // Anime-verified Gojo Satoru (Unlimited Void):
      // Upright calm lean posture, RIGHT hand ONLY raised beside cheek/nose in crossed-finger Taishakuten sign,
      // LEFT hand relaxed slightly downward at collar/blindfold!
      body.position.y = Math.sin(t * 1.8) * 0.015;
      body.rotation.set(0, 0.08, 0);
      lLegPivot.rotation.set(0, 0, 0);
      rLegPivot.rotation.set(0, 0, 0);
      rArmPivot.rotation.set(-2.02, -0.46, 0);
      lArmPivot.rotation.set(-0.34, 0.24, 0);
      headPivot.rotation.set(-0.04, -0.08, 0.04);
    } else if (anim === 'pose_shrine') {
      // Anime-verified Sukuna (Malevolent Shrine Enmaten mudra):
      // Elbows flared slightly out forming inverted-V diamond, BOTH hands symmetrically dead-center at CHIN/MOUTH level!
      body.position.y = Math.sin(t * 1.6) * 0.012;
      body.rotation.set(0.06, 0, 0);
      lLegPivot.rotation.set(0, 0, -0.04);
      rLegPivot.rotation.set(0, 0, 0.04);
      lArmPivot.rotation.set(-1.74, 0.86, 0);
      rArmPivot.rotation.set(-1.74, -0.86, 0);
      headPivot.rotation.set(0.12, 0, 0);
    } else if (anim === 'pose_purple') {
      // Sharp forward blast / aim pose (Hollow Purple, Repulsor, Donner Railgun, Gum-Gum Pistol!)
      body.position.y = 0.02;
      body.rotation.set(0.04, -0.22, 0);
      lLegPivot.rotation.set(-0.18, 0, 0);
      rLegPivot.rotation.set(0.18, 0, 0);
      rArmPivot.rotation.set(-1.58, 0.12, 0);
      lArmPivot.rotation.set(0.32, -0.25, -0.12);
      headPivot.rotation.set(-0.03, 0.22, 0);
    } else if (anim === 'pose_arise') {
      // Anime-verified Sung Jinwoo ("Arise"):
      // Composed grounded stance, RIGHT arm extended forward-and-downward (~35°) commanding shadows, LEFT arm relaxed at side, chin down!
      body.position.y = Math.sin(t * 1.6) * 0.012;
      body.rotation.set(0.04, 0.10, 0);
      lLegPivot.rotation.set(-0.08, 0, 0);
      rLegPivot.rotation.set(0.08, 0, 0);
      rArmPivot.rotation.set(-1.02 + Math.sin(t * 2.2) * 0.04, 0.08, 0);
      lArmPivot.rotation.set(0.08, 0, -0.08);
      headPivot.rotation.set(0.14, -0.08, 0);
    } else if (anim === 'pose_slash') {
      // Dynamic sword cleave lunge (Zoro Oni Giri, Sukuna Cleave, Toji Inverted Spear!)
      const sw = Math.min(1, (t % 1.35) / 0.30);
      body.position.y = 0.0;
      body.rotation.set(0.16, -0.45 + sw * 0.95, 0);
      lLegPivot.rotation.set(-0.30, 0, 0);
      rLegPivot.rotation.set(0.30, 0, 0);
      rArmPivot.rotation.set(-1.45, -0.95 + sw * 1.95, 0);
      lArmPivot.rotation.set(-1.15, 0.65 - sw * 1.15, 0);
      headPivot.rotation.set(-0.08, 0.24 - sw * 0.48, 0);
    } else if (anim === 'pose_namaste') {
      // Authentic Namaste — palms pressed tightly dead-center in front of chest + serene bow!
      body.position.y = 0;
      body.rotation.set(0.10 + Math.sin(t * 1.4) * 0.02, 0, 0);
      lLegPivot.rotation.set(0, 0, 0);
      rLegPivot.rotation.set(0, 0, 0);
      lArmPivot.rotation.set(-1.32, 0.78, 0);
      rArmPivot.rotation.set(-1.32, -0.78, 0);
      headPivot.rotation.set(0.14, 0, 0);
    } else if (anim === 'pose_thunder') {
      // Skyward weapon raise calling lightning / storm / fire (Thor, Maleficent, Elsa, Moana!)
      body.position.y = 0.06 + Math.abs(Math.sin(t * 3.0)) * 0.04;
      body.rotation.set(-0.10, 0.12, 0);
      lLegPivot.rotation.set(-0.14, 0, 0);
      rLegPivot.rotation.set(0.14, 0, 0);
      rArmPivot.rotation.set(-2.90, 0.08, -0.10);
      lArmPivot.rotation.set(-0.55, 0.35, -0.22);
      headPivot.rotation.set(-0.22, -0.06, 0);
    } else if (anim === 'pose_kick') {
      // Anime-verified Mikey Nuclear Kick (wide X / diagonal V-split!):
      // Extreme ~58° sideways/backward torso lean, right leg whipped straight skyward (~135° hip split),
      // free-swinging counterbalance arms (left flung back/down, right pulled across torso for whip torque)!
      const kickWhip = Math.sin(Math.min(1, (t % 1.45) / 0.24) * Math.PI * 0.5);
      body.position.y = 0.22 * kickWhip;
      body.rotation.set(-0.22 * kickWhip, -0.32 * kickWhip, 0.58 * kickWhip);
      lLegPivot.rotation.set(0.14 * kickWhip, 0, -0.22 * kickWhip);
      rLegPivot.rotation.set(-2.22 * kickWhip, 0, 0.28 * kickWhip);
      lArmPivot.rotation.set(0.55 * kickWhip, 0, -0.68 * kickWhip);
      rArmPivot.rotation.set(-0.92 * kickWhip, -0.58 * kickWhip, 0);
      headPivot.rotation.set(0.06, 0.30 * kickWhip, -0.32 * kickWhip);
    } else if (anim === 'pose_hover') {
      // Heroic mid-air Superman / Iron Man / Gear 5 flight hover!
      body.position.y = 0.65 + Math.sin(t * 2.6) * 0.10;
      body.rotation.set(0.32, 0, 0);
      lLegPivot.rotation.set(0.34, 0, 0);
      rLegPivot.rotation.set(0.18, 0, 0);
      rArmPivot.rotation.set(-2.72, 0.18, 0);
      lArmPivot.rotation.set(0.30, -0.15, 0);
      headPivot.rotation.set(-0.26, 0, 0);
    } else if (anim === 'pose_web') {
      // Dual-arm forward cast / web-shoot stance (Spider-Man, Maleficent Mist, Iron Man Shield!)
      body.position.y = 0;
      body.rotation.set(0.14, 0, 0);
      lLegPivot.rotation.set(-0.20, 0, 0);
      rLegPivot.rotation.set(0.20, 0, 0);
      lArmPivot.rotation.set(-1.52, -0.12, 0);
      rArmPivot.rotation.set(-1.52, 0.12, 0);
      headPivot.rotation.set(-0.10, 0, 0);
    } else if (anim === 'pose_snap') {
      // Cool deadpan stoic folded crossed-arms boss stance (Mikey Toman, Draken, Wednesday, Putin, Toji!)
      body.position.y = 0;
      body.rotation.set(0, 0, 0);
      lLegPivot.rotation.set(0, 0, 0);
      rLegPivot.rotation.set(0, 0, 0);
      lArmPivot.rotation.set(-1.12, 0.85, 0);
      rArmPivot.rotation.set(-1.12, -0.85, 0);
      headPivot.rotation.set(0.05, Math.sin(t * 0.9) * 0.12, 0.05);
    } else if (anim === 'pose_money') {
      // Triumphant wide-arms celebration (MrBeast, Messi World Cup, Funding Rain!)
      body.position.y = Math.abs(Math.sin(t * 4.5)) * 0.06;
      body.rotation.set(-0.08, 0, 0);
      lLegPivot.rotation.set(0, 0, 0);
      rLegPivot.rotation.set(0, 0, 0);
      lArmPivot.rotation.set(-2.22, -0.36, -0.32 - Math.sin(t * 5) * 0.10);
      rArmPivot.rotation.set(-2.22, 0.36, 0.32 + Math.sin(t * 5) * 0.10);
      headPivot.rotation.set(-0.18, 0, 0);
    } else if (anim === 'pose_mic') {
      // Iconic stand-up mic drop / keynote stance (Samay Raina, Speaker, Red Street Style!)
      body.position.y = 0;
      body.rotation.set(0.04, 0.08, 0);
      lLegPivot.rotation.set(0, 0, 0);
      rLegPivot.rotation.set(0, 0, 0);
      lArmPivot.rotation.set(-1.38, 0.56, 0);
      rArmPivot.rotation.set(0.16 + Math.sin(t * 2.5) * 0.08, 0, 0.10);
      headPivot.rotation.set(-0.04, -0.08, 0.04);
    } else if (anim === 'pose_hammer_slam') {
      // Thor Mjölnir Slam: raises hammer high skyward then crashes straight down!
      const p = (t % 1.4) / 1.4;
      const slam = p < 0.45 ? -p / 0.45 : Math.min(1, (p - 0.45) / 0.22);
      body.position.y = p < 0.45 ? (p / 0.45) * 0.22 : Math.max(0, 0.22 * (1 - slam));
      body.rotation.set(p < 0.45 ? -0.18 : 0.34 * slam, 0, 0);
      rArmPivot.rotation.set(p < 0.45 ? -2.95 : -0.75 * slam, 0, 0);
      lArmPivot.rotation.set(-0.65, 0.25, 0);
      lLegPivot.rotation.set(-0.22 * (p < 0.45 ? 0 : slam), 0, 0);
      rLegPivot.rotation.set(0.22 * (p < 0.45 ? 0 : slam), 0, 0);
      headPivot.rotation.set(p < 0.45 ? -0.22 : 0.20, 0, 0);
    } else if (anim === 'pose_dark_impulse') {
      // Mikey Dark Impulse: hunched menacing low head stance, chilling stillness!
      body.position.y = -0.04 + Math.sin(t * 2.2) * 0.015;
      body.rotation.set(0.26, 0, 0);
      lLegPivot.rotation.set(-0.18, 0, 0);
      rLegPivot.rotation.set(0.18, 0, 0);
      lArmPivot.rotation.set(-0.15, 0, -0.22);
      rArmPivot.rotation.set(-0.15, 0, 0.22);
      headPivot.rotation.set(0.32, Math.sin(t * 0.8) * 0.12, 0.08);
    } else if (anim === 'pose_sprint') {
      // Agile athletic forward sprint / Messi Ankara Dribble!
      const s = Math.sin(t * 14.0);
      body.position.y = Math.abs(s) * 0.09;
      body.rotation.set(0.28, 0, 0);
      lLegPivot.rotation.set(s * 0.85, 0, 0);
      rLegPivot.rotation.set(-s * 0.85, 0, 0);
      lArmPivot.rotation.set(-s * 0.72, 0, -0.14);
      rArmPivot.rotation.set(s * 0.72, 0, 0.14);
      headPivot.rotation.set(-0.18, 0, 0);
    } else if (anim === 'pose_brawl') {
      // Draken heavy street-fighter hook punch + tight guard!
      const punch = Math.sin(Math.min(1, (t % 0.9) / 0.25) * Math.PI);
      body.position.y = 0;
      body.rotation.set(0.14, -0.35 + punch * 0.72, 0);
      lLegPivot.rotation.set(-0.24, 0, 0);
      rLegPivot.rotation.set(0.24, 0, 0);
      rArmPivot.rotation.set(-1.52, -0.25 + punch * 0.55, 0);
      lArmPivot.rotation.set(-1.35, 0.65, 0);
      headPivot.rotation.set(0.06, -punch * 0.22, 0);
    } else if (anim === 'pose_bow_draw') {
      // Sukuna Fuga Divine Flame Arrow — classic archer draw across chest!
      body.position.y = 0.06;
      body.rotation.set(0.04, -0.45, 0);
      lLegPivot.rotation.set(-0.16, 0, 0);
      rLegPivot.rotation.set(0.16, 0, 0);
      lArmPivot.rotation.set(-1.58, 0.10, 0);
      rArmPivot.rotation.set(-1.55, -0.95, 0);
      headPivot.rotation.set(-0.04, 0.42, 0);
    } else if (anim === 'pose_unibeam') {
      // Iron Man Arc Unibeam: chest thrust forward, BOTH arms swept back blazing!
      body.position.y = 0.22 + Math.sin(t * 3.0) * 0.04;
      body.rotation.set(-0.18, 0, 0);
      lLegPivot.rotation.set(0.12, 0, 0);
      rLegPivot.rotation.set(-0.08, 0, 0);
      lArmPivot.rotation.set(0.45, -0.35, -0.58);
      rArmPivot.rotation.set(0.45, 0.35, 0.58);
      headPivot.rotation.set(0.12, 0, 0);
    } else if (anim === 'pose_kneel_cast') {
      // Hajime Alchemy Transmute: crouches low slamming right palm straight onto earth!
      body.position.y = -0.22;
      body.rotation.set(0.42, 0.10, 0);
      lLegPivot.rotation.set(-0.75, 0, 0);
      rLegPivot.rotation.set(0.45, 0, 0);
      rArmPivot.rotation.set(-0.92, 0, 0.12);
      lArmPivot.rotation.set(-0.45, 0, -0.28);
      headPivot.rotation.set(-0.22, 0, 0);
    } else if (anim === 'pose_speech_wave') {
      // Modi Ji warm iconic crowd-greeting raised hand wave!
      body.position.y = 0;
      body.rotation.set(0, Math.sin(t * 0.9) * 0.12, 0);
      lLegPivot.rotation.set(0, 0, 0);
      rLegPivot.rotation.set(0, 0, 0);
      rArmPivot.rotation.set(-2.25, -0.18, 0.18 + Math.sin(t * 5.2) * 0.22);
      lArmPivot.rotation.set(-0.12, 0, -0.12);
      headPivot.rotation.set(-0.04, Math.sin(t * 1.1) * 0.14, 0);
    } else if (anim === 'pose_yoga_tree') {
      // Serene Surya Namaskar tall hands raised straight overhead joined!
      body.position.y = 0;
      body.rotation.set(-0.06, 0, 0);
      lLegPivot.rotation.set(0, 0, 0);
      rLegPivot.rotation.set(0, 0, 0);
      lArmPivot.rotation.set(-2.95, 0.35, 0);
      rArmPivot.rotation.set(-2.95, -0.35, 0);
      headPivot.rotation.set(-0.18, 0, 0);
    } else if (anim === 'pose_head_shock') {
      // Jethalal "Hey Maa Mataji!" — both hands slapped up to cheeks/head in shock!
      body.position.y = Math.abs(Math.sin(t * 7.5)) * 0.04;
      body.rotation.set(-0.08, 0, Math.sin(t * 10) * 0.05);
      lArmPivot.rotation.set(-2.35, 0.58, 0);
      rArmPivot.rotation.set(-2.35, -0.58, 0);
      headPivot.rotation.set(-0.08, Math.sin(t * 11) * 0.12, 0);
    } else if (anim === 'pose_letitgo') {
      // Elsa "Let It Go!" — sweeping arms wide upward in regal crystalline swirl!
      body.position.y = 0.08 + Math.sin(t * 2.8) * 0.04;
      body.rotation.set(-0.12, Math.sin(t * 1.4) * 0.28, 0);
      lArmPivot.rotation.set(-1.95, -0.45, -0.35);
      rArmPivot.rotation.set(-1.95, 0.45, 0.35);
      headPivot.rotation.set(-0.18, 0, 0);
    } else if (anim === 'pose_cello') {
      // Wednesday Addams Cello Storm: left hand holding neck, right arm bowing rhythmically!
      body.position.y = 0;
      body.rotation.set(0.08, 0.14, 0.04);
      lArmPivot.rotation.set(-1.45, 0.42, 0);
      rArmPivot.rotation.set(-1.12, -0.45 + Math.sin(t * 4.5) * 0.42, 0);
      headPivot.rotation.set(0.14, -0.14, 0.10);
    } else if (anim === 'pose_asura') {
      // Zoro Asura: wide fierce low warrior stance flaring demonic energy!
      body.position.y = -0.06;
      body.rotation.set(0.14, 0, 0);
      lLegPivot.rotation.set(-0.26, 0, -0.18);
      rLegPivot.rotation.set(0.26, 0, 0.18);
      lArmPivot.rotation.set(-0.85, -0.42, -0.58);
      rArmPivot.rotation.set(-0.85, 0.42, 0.58);
      headPivot.rotation.set(0.08, 0, 0);
    } else if (anim === 'pose_point_down') {
      // MrBeast Last-To-Leave Circle: pointing right arm sharply down at the ring!
      body.position.y = Math.abs(Math.sin(t * 4)) * 0.04;
      body.rotation.set(0.14, 0.10, 0);
      rArmPivot.rotation.set(-0.82, -0.12, 0.22);
      lArmPivot.rotation.set(-0.35, 0, -0.45);
      headPivot.rotation.set(0.16, 0, 0);
    } else if (anim === 'pose_wide_walk') {
      // Putin iconic deadpan broad-shoulder swagger walk!
      const s = Math.sin(t * 5.2);
      body.position.y = Math.abs(s) * 0.035;
      body.rotation.set(0.02, s * 0.06, s * 0.03);
      lLegPivot.rotation.set(s * 0.34, 0, 0);
      rLegPivot.rotation.set(-s * 0.34, 0, 0);
      lArmPivot.rotation.set(-s * 0.18, 0, -0.26);
      rArmPivot.rotation.set(s * 0.04, 0, 0.24);
      headPivot.rotation.set(0.02, 0, 0);
    } else if (anim === 'pose_oar_part') {
      // Moana Ocean's Call: holding carved wooden oar forward parting the waves!
      body.position.y = 0;
      body.rotation.set(0.10, 0.18, 0);
      lLegPivot.rotation.set(-0.18, 0, 0);
      rLegPivot.rotation.set(0.18, 0, 0);
      rArmPivot.rotation.set(-1.62, -0.22, 0);
      lArmPivot.rotation.set(-1.25, 0.42, 0);
      headPivot.rotation.set(-0.10, -0.16, 0);
    } else {
      body.position.y = Math.sin(t * 1.8) * 0.012;
      body.rotation.x = 0;
      body.rotation.y = 0;
      body.rotation.z = 0;
      lLegPivot.rotation.x = 0;
      rLegPivot.rotation.x = 0;
      lArmPivot.rotation.x = Math.sin(t * 1.5) * 0.03;
      rArmPivot.rotation.x = -Math.sin(t * 1.5) * 0.03;
      lArmPivot.rotation.z = 0;
      rArmPivot.rotation.z = 0;
      headPivot.rotation.y = Math.sin(t * 0.45) * 0.14;
      headPivot.rotation.x = 0;
    }

    // Dynamic floating & billowing Toman Captain Jacket animation for Mikey!
    if (mikeyCoatPivot && anim !== 'walk' && anim !== 'run') {
      const isDance = anim.startsWith('dance') || anim === 'spin' || anim === 'cheer' || anim.startsWith('pose_');
      if (isDance) {
        mikeyCoatPivot.rotation.x = 0.28 + Math.abs(Math.sin(t * 7.8)) * 0.24;
        mikeyCoatPivot.rotation.z = Math.sin(t * 3.9) * 0.14;
      } else {
        mikeyCoatPivot.rotation.x = 0.10 + Math.sin(t * 2.1) * 0.045;
        mikeyCoatPivot.rotation.z = Math.sin(t * 1.4) * 0.03;
      }
    }
    if (mikeyCoatSleeves?.length === 2) {
      const isMoving = anim === 'walk' || anim === 'run';
      const isDance = anim.startsWith('dance') || anim === 'spin';
      const amp = isMoving ? 0.24 : isDance ? 0.28 : 0.07;
      const spd = isMoving ? 8.5 : isDance ? 7.6 : 2.2;
      mikeyCoatSleeves[0].rotation.z = -Math.abs(Math.sin(t * spd)) * amp - (isDance ? 0.12 : 0.04);
      mikeyCoatSleeves[1].rotation.z = Math.abs(Math.sin(t * spd + 0.6)) * amp + (isDance ? 0.12 : 0.04);
      mikeyCoatSleeves[0].rotation.x = isMoving ? 0.26 : Math.sin(t * spd) * amp * 0.6;
      mikeyCoatSleeves[1].rotation.x = isMoving ? 0.26 : -Math.sin(t * spd) * amp * 0.6;
    }
  }

  if (ud.statusRing) {
    const mat = ud.statusRing.material as THREE.MeshBasicMaterial;
    if (data.speaking && !data.muted) {
      mat.color.setHex(0x34d399);
      mat.opacity = 0.65 + Math.sin(t * 8) * 0.25;
    } else if (!data.muted) {
      mat.color.setHex(0xfbbf24);
      mat.opacity = 0.38;
    } else {
      mat.color.setHex(ud.accentHex);
      mat.opacity = 0.28;
    }
  }
}
