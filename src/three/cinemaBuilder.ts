import * as THREE from 'three';
import type { LightingMood } from '../types.ts';
import {
  createBeveledBox,
  createBeveledExtrude,
  createSubdividedCone,
  createSubdividedCylinder,
  createSubdividedSphere,
  makeEmissiveMaterial,
  makeGlassMaterial,
  makePBRMaterial,
} from './graphicsPipeline.ts';

/**
 * Architectural Hero Landmark: Mingle Grand Palace Cinema
 * -------------------------------------------------------
 * Multi-tier Art-Deco movie palace replacing the simple box facade:
 *   - Bevel + subdivision geometry throughout (RoundedBox, ExtrudeGeometry sunburst & crests,
 *     LatheGeometry stanchions & urns, TubeGeometry draped velvet ropes, stepped ziggurat tower)
 *   - Procedural CanvasTextures (limestone ashlar facade, marquee reader-board fascia,
 *     Art-Deco vertical blade signs, 6 movie poster lightboxes, woven gold-trim red carpet)
 *   - Calibrated PBR materials with procedural normal + roughness maps
 *   - Optical glass transmission (lobby double doors, poster cases, octagonal ticket booth windows)
 *   - Soft shadows (structural masonry/brass cast & receive; glass/lights skip castShadow)
 *   - Mood-reactive warm tungsten sconces, cove lighting, marquee bulb chase & gentle night searchlights
 *   - Color-grading-safe albedo calibration (rich travertine, oxblood marble, antique brass, charcoal bronze)
 *
 * Node.js v22 strip-only TS safe.
 */

export interface GrandCinemaBuildResult {
  cinemaGroup: THREE.Group;
  carpetGroup: THREE.Group;
  ticketGroup: THREE.Group;
  doorGroup: THREE.Group;
  cinemaScreenMesh: THREE.Mesh;
  cinemaScreenCanvas: HTMLCanvasElement;
  cinemaScreenTexture: THREE.CanvasTexture;
  update: (timeSec: number) => void;
  updateMood: (mood: LightingMood) => void;
  dispose: () => void;
}

const _mark = <T extends THREE.Object3D>(obj: T, cast = true, receive = true): T => {
  if (obj instanceof THREE.Mesh) {
    obj.castShadow = cast;
    obj.receiveShadow = receive;
    obj.userData.mingleSkipUpgrade = true;
  }
  return obj;
};

// ── Procedural High-Res Architectural Textures ───────────────────────────────

function createAshlarStoneTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8bca6';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const hash = ((r * 37 + col * 73) & 31) - 15;
      const lumR = Math.min(220, Math.max(170, 200 + hash));
      const lumG = Math.min(208, Math.max(158, 188 + Math.round(hash * 0.9)));
      const lumB = Math.min(188, Math.max(138, 166 + Math.round(hash * 0.8)));
      ctx.fillStyle = `rgb(${lumR},${lumG},${lumB})`;
      ctx.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      // Fine travertine horizontal veining
      ctx.fillStyle = 'rgba(115,100,82,0.08)';
      for (let v = 0; v < 4; v++) {
        const vy = r * rh + 6 + ((v * 17 + col * 9 + r * 5) % Math.max(8, Math.floor(rh - 10)));
        ctx.fillRect(col * cw + off + 4, vy, cw - 8, 2);
      }
      // Subtle recessed mortar joint
      ctx.strokeStyle = 'rgba(72,62,50,0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createMarqueeFasciaTexture(title: string, sub1: string, sub2: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Backlit warm ivory cinema reader-board panel
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#f4ebd4');
  grad.addColorStop(0.5, '#fbf4e2');
  grad.addColorStop(1, '#e8dcc0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Classic letter-track horizontal rails
  ctx.strokeStyle = 'rgba(92,74,52,0.28)';
  ctx.lineWidth = 2;
  for (const ry of [62, 134, 198]) {
    ctx.beginPath();
    ctx.moveTo(24, ry);
    ctx.lineTo(1000, ry);
    ctx.stroke();
  }

  // Deep oxblood & bronze inner border
  ctx.strokeStyle = '#3b151e';
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, 1008, 240);
  ctx.strokeStyle = '#c89a45';
  ctx.lineWidth = 5;
  ctx.strokeRect(22, 22, 980, 212);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#241418';
  ctx.font = '800 64px Georgia, serif';
  ctx.fillText(title, 512, 82);

  ctx.fillStyle = '#8b1e32';
  ctx.font = '700 34px sans-serif';
  ctx.fillText(sub1, 512, 152);

  ctx.fillStyle = '#3d342d';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(sub2, 512, 204);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createVerticalBladeTexture(word: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 1024);
  grad.addColorStop(0, '#2e1018');
  grad.addColorStop(0.5, '#4b1623');
  grad.addColorStop(1, '#260d14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 1024);

  ctx.strokeStyle = '#d4a64c';
  ctx.lineWidth = 12;
  ctx.strokeRect(12, 12, 232, 1000);
  ctx.strokeStyle = 'rgba(255,226,162,0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 200, 968);

  const letters = word.split('');
  const top = 118;
  const step = (1024 - top * 2) / Math.max(1, letters.length - 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 96px Georgia, serif';
  letters.forEach((ch, idx) => {
    const y = top + idx * step;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(ch, 132, y + 5);
    ctx.fillStyle = '#ffebba';
    ctx.fillText(ch, 128, y);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createMoviePosterTexture(
  title: string,
  subtitle: string,
  cTop: string,
  cBot: string,
  accent: string,
  motif: 'moon' | 'arch' | 'waves' | 'compass' | 'spotlight' | 'planet',
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, cTop);
  grad.addColorStop(1, cBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  // Art-Deco geometric illustration
  ctx.save();
  if (motif === 'moon') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(128, 165, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cTop;
    ctx.beginPath();
    ctx.arc(148, 152, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f131f';
    ctx.fillRect(0, 238, 256, 146);
  } else if (motif === 'arch') {
    for (let i = 3; i >= 1; i--) {
      ctx.strokeStyle = i === 1 ? accent : 'rgba(255,220,150,0.35)';
      ctx.lineWidth = i === 1 ? 8 : 4;
      ctx.beginPath();
      ctx.arc(128, 230, i * 32, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = '#18131c';
    ctx.fillRect(0, 230, 256, 154);
  } else if (motif === 'waves') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(128, 150, 44, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(20,52,78,0.8)' : 'rgba(255,214,140,0.22)';
      ctx.fillRect(0, 198 + i * 24, 256, 26);
    }
  } else if (motif === 'compass') {
    ctx.translate(128, 168);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = i % 2 === 0 ? accent : '#f5ead2';
      ctx.beginPath();
      ctx.moveTo(0, -68);
      ctx.lineTo(10, -10);
      ctx.lineTo(-10, -10);
      ctx.closePath();
      ctx.fill();
    }
  } else if (motif === 'spotlight') {
    ctx.fillStyle = 'rgba(255,228,162,0.28)';
    ctx.beginPath();
    ctx.moveTo(64, 280);
    ctx.lineTo(18, 0);
    ctx.lineTo(118, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(192, 280);
    ctx.lineTo(138, 0);
    ctx.lineTo(238, 0);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(128, 164, 78, 22, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f2d08f';
    ctx.beginPath();
    ctx.arc(128, 164, 38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Inner poster frame & title typography
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 228, 356);
  ctx.fillStyle = 'rgba(12,10,14,0.68)';
  ctx.fillRect(16, 268, 224, 100);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f7ebd1';
  ctx.font = '800 28px Georgia, serif';
  ctx.fillText(title, 128, 304);
  ctx.fillStyle = accent;
  ctx.font = '600 15px sans-serif';
  ctx.fillText(subtitle, 128, 340);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createRedCarpetTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f1423';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle woven velvet nap variation
  for (let y = 0; y < 512; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,190,190,0.03)' : 'rgba(20,0,6,0.05)';
    ctx.fillRect(0, y, 256, 1);
  }
  // Antique-gold woven edge runner borders
  ctx.fillStyle = '#c89b44';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(232, 0, 10, 512);
  ctx.fillStyle = '#a37a2e';
  ctx.fillRect(30, 0, 3, 512);
  ctx.fillRect(223, 0, 3, 512);

  // Faint classic diamond damask center motif
  ctx.strokeStyle = 'rgba(205,158,68,0.14)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(128, y - 18);
    ctx.lineTo(152, y);
    ctx.lineTo(128, y + 18);
    ctx.lineTo(104, y);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createMarbleCheckTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const n = 4;
  const s = 256 / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#d8cfbe' : '#242329';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function buildSunburstCrestShape(): THREE.Shape {
  // Architectural Art-Deco half-sunburst fan crest
  const s = new THREE.Shape();
  const baseW = 9.2;
  s.moveTo(-baseW, 0);
  s.lineTo(baseW, 0);
  s.lineTo(baseW * 0.88, 1.35);
  s.lineTo(baseW * 0.62, 1.85);
  s.lineTo(baseW * 0.45, 2.85);
  s.lineTo(baseW * 0.22, 3.35);
  s.lineTo(0, 4.4);
  s.lineTo(-baseW * 0.22, 3.35);
  s.lineTo(-baseW * 0.45, 2.85);
  s.lineTo(-baseW * 0.62, 1.85);
  s.lineTo(-baseW * 0.88, 1.35);
  s.closePath();
  return s;
}

function buildMarqueeCanopyShape(): THREE.Shape {
  // Tapered Art-Deco trapezoid footprint (in XY before rotating flat)
  const s = new THREE.Shape();
  s.moveTo(-11.4, -4.1);
  s.lineTo(11.4, -4.1);
  s.lineTo(13.6, 3.1);
  s.lineTo(9.8, 4.45);
  s.lineTo(-9.8, 4.45);
  s.lineTo(-13.6, 3.1);
  s.closePath();
  return s;
}

export function buildGrandCinema(opts: {
  mood: LightingMood;
  maxAniso: number;
  isSoftwareGl: boolean;
  drawScreenIdle: (canvas: HTMLCanvasElement, state: null) => void;
}): GrandCinemaBuildResult {
  const { mood, maxAniso, isSoftwareGl, drawScreenIdle } = opts;
  const castS = !isSoftwareGl;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // ── 1. Refined Architectural PBR Materials ─────────────────────────────────
  const ashlarTex = trackTex(createAshlarStoneTexture(maxAniso));
  const travertineMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#ddd2be',
      map: ashlarTex,
      roughness: 0.78,
      metalness: 0.02,
      clearcoat: 0.04,
      envMapIntensity: 0.28,
    })
  );
  travertineMat.userData.minglePbrUpgraded = true;

  const limestoneTrimMat = trackMat(
    makePBRMaterial({ color: '#c8bba4', roughness: 0.74, metalness: 0.03, kind: 'stone', envMapIntensity: 0.3, normalStrength: 0.22 })
  );
  const darkGraniteMat = trackMat(
    makePBRMaterial({ color: '#27262d', roughness: 0.48, metalness: 0.1, kind: 'stone', clearcoat: 0.18, envMapIntensity: 0.42, normalStrength: 0.2 })
  );
  const oxbloodMat = trackMat(
    makePBRMaterial({ color: '#581a25', roughness: 0.44, metalness: 0.08, kind: 'stone', clearcoat: 0.28, envMapIntensity: 0.38, normalStrength: 0.18 })
  );
  const bronzeMat = trackMat(
    makePBRMaterial({ color: '#1e212a', roughness: 0.36, metalness: 0.78, kind: 'metal', clearcoat: 0.26, envMapIntensity: 0.85, normalStrength: 0.12 })
  );
  const antiqueBrassMat = trackMat(
    makePBRMaterial({ color: '#cfa049', roughness: 0.24, metalness: 0.9, kind: 'metal', clearcoat: 0.42, envMapIntensity: 1.0, normalStrength: 0.1 })
  );
  const copperRoofMat = trackMat(
    makePBRMaterial({ color: '#2e4944', roughness: 0.46, metalness: 0.62, kind: 'metal', clearcoat: 0.2, envMapIntensity: 0.68, normalStrength: 0.16 })
  );
  const velvetRopeMat = trackMat(
    makePBRMaterial({ color: '#7b1628', roughness: 0.88, metalness: 0.02, kind: 'fabric', sheen: 0.6, envMapIntensity: 0.25 })
  );
  const shrubMat = trackMat(
    makePBRMaterial({ color: '#244530', roughness: 0.84, metalness: 0.02, kind: 'foliage', envMapIntensity: 0.24 })
  );
  const carpetTex = trackTex(createRedCarpetTexture(maxAniso));
  const carpetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: carpetTex,
      roughness: 0.9,
      metalness: 0.02,
      sheen: 0.55,
      sheenRoughness: 0.75,
      envMapIntensity: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  carpetMat.userData.minglePbrUpgraded = true;

  const marbleCheckTex = trackTex(createMarbleCheckTexture(maxAniso));
  const lobbyFloorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#ece6da',
      map: marbleCheckTex,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: 0.65,
      envMapIntensity: 0.5,
    })
  );
  lobbyFloorMat.userData.minglePbrUpgraded = true;

  // Optical glass materials (doors, poster frames, octagonal ticket booth windows)
  const doorGlassMat = trackMat(
    makeGlassMaterial({
      color: '#d8e8f5',
      tint: '#ffdcb0',
      roughness: 0.05,
      ior: 1.48,
      thickness: 0.14,
      transmission: 0.84,
      isSoftwareGl,
    })
  );
  const posterGlassMat = trackMat(
    makeGlassMaterial({
      color: '#f0f5fa',
      tint: '#d9ecff',
      roughness: 0.04,
      ior: 1.25,
      thickness: 0.06,
      transmission: 0.82,
      isSoftwareGl,
    })
  );
  if (isSoftwareGl) {
    doorGlassMat.opacity = 0.34;
    posterGlassMat.opacity = 0.2;
  }

  // Night-reactive warm tungsten emissives (tasteful cinema gold, zero cheap neon blowout)
  const warmBulbMat = trackMat(
    makeEmissiveMaterial({ color: '#ffebd0', emissive: '#ffbd5d', intensity: 1.0, roughness: 0.16, metalness: 0.06, isSoftwareGl })
  );
  const coveGoldMat = trackMat(
    makeEmissiveMaterial({ color: '#ffd98a', emissive: '#e9a23c', intensity: 0.9, roughness: 0.22, metalness: 0.18, isSoftwareGl })
  );
  const roseAccentMat = trackMat(
    makeEmissiveMaterial({ color: '#f6a8b2', emissive: '#c94c62', intensity: 0.75, roughness: 0.24, metalness: 0.12, isSoftwareGl })
  );
  const lobbyGlowMat = trackMat(
    makeEmissiveMaterial({ color: '#ffe4b8', emissive: '#f2a84b', intensity: 0.85, roughness: 0.45, metalness: 0.02, isSoftwareGl })
  );
  const windowWarmMat = trackMat(
    makeEmissiveMaterial({ color: '#ffdfa8', emissive: '#e89d3e', intensity: 0.75, roughness: 0.22, metalness: 0.1, isSoftwareGl })
  );

  // ── 2. Root Cinema Group (centered at (0, 0, -104) facing +Z) ─────────────
  const cinemaGroup = new THREE.Group();
  cinemaGroup.name = 'Grand Cinema';
  cinemaGroup.userData.studioBuiltinId = 'env_grand_cinema';
  cinemaGroup.position.set(0, 0, -104);

  // Stepped dark granite podium & grand front marble entrance stairs
  const podium = _mark(new THREE.Mesh(trackGeo(createBeveledBox(51.4, 0.52, 26.8, 3, 0.08)), darkGraniteMat), castS, castS);
  podium.position.set(0, 0.26, 0.2);
  cinemaGroup.add(podium);

  const stepLower = _mark(new THREE.Mesh(trackGeo(createBeveledBox(20.6, 0.22, 2.2, 2, 0.12)), darkGraniteMat), castS, castS);
  stepLower.position.set(0, 0.16, 14.3);
  const stepUpper = _mark(new THREE.Mesh(trackGeo(createBeveledBox(17.8, 0.2, 1.4, 2, 0.12)), limestoneTrimMat), castS, castS);
  stepUpper.position.set(0, 0.36, 13.7);
  const lobbyMarble = _mark(new THREE.Mesh(trackGeo(createBeveledBox(14.8, 0.12, 3.8, 2, 0.06)), lobbyFloorMat), false, castS);
  lobbyMarble.position.set(0, 0.52, 11.4);
  cinemaGroup.add(stepLower, stepUpper, lobbyMarble);

  // ── 3. Monumental Setback Massing (Central Hall + Twin Flank Wings) ────────
  const centralHall = _mark(new THREE.Mesh(trackGeo(createBeveledBox(34.8, 19.6, 23.6, 3, 0.03)), travertineMat), castS, castS);
  centralHall.position.set(0, 10.3, -0.2);
  cinemaGroup.add(centralHall);

  // Lower carved granite & oxblood dado wainscoting wrapped around the base
  const dadoBand = _mark(new THREE.Mesh(trackGeo(createBeveledBox(35.3, 4.4, 24.1, 2, 0.04)), darkGraniteMat), castS, castS);
  dadoBand.position.set(0, 2.7, -0.2);
  const dadoCap = _mark(new THREE.Mesh(trackGeo(createBeveledBox(35.8, 0.42, 24.6, 2, 0.14)), antiqueBrassMat), castS, castS);
  dadoCap.position.set(0, 4.95, -0.2);
  cinemaGroup.add(dadoBand, dadoCap);

  // Stepped main cornice crown & bronze parapet rim
  const crownStep1 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(36.2, 1.05, 25.0, 3, 0.08)), limestoneTrimMat), castS, castS);
  crownStep1.position.set(0, 20.15, -0.2);
  const crownStep2 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(37.4, 1.25, 26.0, 3, 0.09)), bronzeMat), castS, castS);
  crownStep2.position.set(0, 21.15, -0.2);
  const crownGoldTrim = _mark(new THREE.Mesh(trackGeo(createBeveledBox(37.8, 0.28, 26.4, 2, 0.18)), antiqueBrassMat), castS, castS);
  crownGoldTrim.position.set(0, 21.85, -0.2);
  cinemaGroup.add(crownStep1, crownStep2, crownGoldTrim);

  // Twin flanking Art-Deco setback wings (x = ±20.6)
  for (const side of [-1, 1] as const) {
    const wx = side * 20.6;
    const wing = _mark(new THREE.Mesh(trackGeo(createBeveledBox(8.6, 15.8, 20.4, 3, 0.04)), travertineMat), castS, castS);
    wing.position.set(wx, 8.4, -0.4);
    const wingDado = _mark(new THREE.Mesh(trackGeo(createBeveledBox(9.05, 4.4, 20.9, 2, 0.04)), darkGraniteMat), castS, castS);
    wingDado.position.set(wx, 2.7, -0.4);
    const wingCap1 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(9.4, 0.9, 21.2, 2, 0.08)), limestoneTrimMat), castS, castS);
    wingCap1.position.set(wx, 16.5, -0.4);
    const wingCap2 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(7.2, 2.1, 17.6, 2, 0.06)), oxbloodMat), castS, castS);
    wingCap2.position.set(wx, 17.95, -0.6);
    const wingCapGold = _mark(new THREE.Mesh(trackGeo(createBeveledBox(7.55, 0.26, 18.0, 2, 0.18)), antiqueBrassMat), castS, castS);
    wingCapGold.position.set(wx, 19.05, -0.6);
    cinemaGroup.add(wing, wingDado, wingCap1, wingCap2, wingCapGold);

    // Tall recessed vertical bronze-framed lancet window on wing front facade
    const winFrame = _mark(new THREE.Mesh(trackGeo(createBeveledBox(3.1, 8.8, 0.52, 2, 0.08)), bronzeMat), castS, castS);
    winFrame.position.set(wx, 10.6, 9.85);
    const winGlow = _mark(new THREE.Mesh(trackGeo(createBeveledBox(2.25, 8.0, 0.24, 2, 0.08)), windowWarmMat), false, false);
    winGlow.position.set(wx, 10.6, 10.02);
    // Decorative brass vertical mullions & chevrons
    for (const mx of [-0.52, 0, 0.52]) {
      const m = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.11, 8.0, 0.16, 1, 0.12)), antiqueBrassMat), false, false);
      m.position.set(wx + mx, 10.6, 10.16);
      cinemaGroup.add(m);
    }
    for (const my of [8.2, 10.6, 13.0]) {
      const hBar = _mark(new THREE.Mesh(trackGeo(createBeveledBox(2.4, 0.14, 0.18, 1, 0.12)), antiqueBrassMat), false, false);
      hBar.position.set(wx, my, 10.16);
      cinemaGroup.add(hBar);
    }
    cinemaGroup.add(winFrame, winGlow);

    // Fluted corner pilasters framing each wing
    for (const pxOff of [-3.9, 3.9]) {
      const pil = _mark(new THREE.Mesh(trackGeo(createBeveledBox(1.15, 16.0, 1.15, 2, 0.1)), oxbloodMat), castS, castS);
      pil.position.set(wx + pxOff, 8.5, 9.95);
      const pilCap = _mark(new THREE.Mesh(trackGeo(createBeveledBox(1.42, 0.52, 1.42, 2, 0.12)), antiqueBrassMat), castS, castS);
      pilCap.position.set(wx + pxOff, 16.25, 9.95);
      cinemaGroup.add(pil, pilCap);
    }

    // Art-Deco side wall pilasters & acoustic panels (so 360-degree view stays rich!)
    for (let sz = -7.5; sz <= 6.5; sz += 4.6) {
      const sPil = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.85, 15.6, 1.05, 2, 0.1)), limestoneTrimMat), castS, castS);
      sPil.position.set(side * 25.0, 8.3, sz);
      cinemaGroup.add(sPil);
      if (sz < 6) {
        const sWin = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.28, 7.2, 1.7, 2, 0.08)), windowWarmMat), false, false);
        sWin.position.set(side * 24.95, 10.6, sz + 2.3);
        const sWinFrame = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.42, 7.6, 2.05, 2, 0.08)), bronzeMat), castS, castS);
        sWinFrame.position.set(side * 24.82, 10.6, sz + 2.3);
        cinemaGroup.add(sWinFrame, sWin);
      }
    }
  }

  // Rear facade pilasters & projection penthouse box on roof
  for (let rx = -14; rx <= 14; rx += 7) {
    const rPil = _mark(new THREE.Mesh(trackGeo(createBeveledBox(1.25, 19.2, 1.05, 2, 0.1)), limestoneTrimMat), castS, castS);
    rPil.position.set(rx, 10.1, -12.15);
    cinemaGroup.add(rPil);
  }
  const penthouse = _mark(new THREE.Mesh(trackGeo(createBeveledBox(14.5, 3.8, 9.2, 2, 0.06)), bronzeMat), castS, castS);
  penthouse.position.set(0, 23.6, -5.8);
  cinemaGroup.add(penthouse);

  // ── 4. Grand Central Stepped Art-Deco Ziggurat Tower & Sunburst Crest ──────
  const towerTier1 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(24.0, 3.6, 11.2, 3, 0.05)), oxbloodMat), castS, castS);
  towerTier1.position.set(0, 23.6, 3.6);
  const towerTrim1 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(24.8, 0.42, 11.8, 2, 0.14)), antiqueBrassMat), castS, castS);
  towerTrim1.position.set(0, 25.5, 3.6);

  const towerTier2 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(15.2, 3.4, 8.6, 3, 0.06)), travertineMat), castS, castS);
  towerTier2.position.set(0, 27.2, 3.6);
  const towerTrim2 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(15.9, 0.36, 9.2, 2, 0.14)), antiqueBrassMat), castS, castS);
  towerTrim2.position.set(0, 28.95, 3.6);

  const towerTier3 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(7.2, 2.6, 6.2, 2, 0.08)), bronzeMat), castS, castS);
  towerTier3.position.set(0, 30.35, 3.6);
  cinemaGroup.add(towerTier1, towerTrim1, towerTier2, towerTrim2, towerTier3);

  // Beveled extruded Art-Deco Sunburst crest mounted proudly on upper front tower
  const crestShape = buildSunburstCrestShape();
  const crestGeo = trackGeo(createBeveledExtrude(crestShape, 0.55, 0.1, 0.1, 2, 10));
  const crest = _mark(new THREE.Mesh(crestGeo, antiqueBrassMat), castS, castS);
  crest.position.set(0, 24.4, 9.45);
  const crestInlay = _mark(new THREE.Mesh(crestGeo, oxbloodMat), castS, castS);
  crestInlay.scale.set(0.84, 0.84, 1.15);
  crestInlay.position.set(0, 24.2, 9.52);
  cinemaGroup.add(crest, crestInlay);

  // Fanning warm illuminated brass rays inside the sunburst crest
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.24;
    const ray = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.24, 3.1, 0.24, 1, 0.15)), coveGoldMat), false, false);
    ray.position.set(Math.sin(a) * 2.2, 23.8 + Math.cos(a) * 0.9, 9.9);
    ray.rotation.z = -a;
    cinemaGroup.add(ray);
  }

  // Tapered fluted bronze & gold spire finial atop tower
  const spireBase = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(1.2, 1.9, 1.4, 16, 1)), antiqueBrassMat), castS, castS);
  spireBase.position.set(0, 32.3, 3.6);
  const spireMast = _mark(new THREE.Mesh(trackGeo(createSubdividedCone(0.46, 7.2, 16, 2)), antiqueBrassMat), castS, castS);
  spireMast.position.set(0, 36.2, 3.6);
  const spireBeacon = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.36, 16, 14)), roseAccentMat), false, false);
  spireBeacon.position.set(0, 40.0, 3.6);
  cinemaGroup.add(spireBase, spireMast, spireBeacon);

  // ── 5. Twin Vertical Art-Deco "CINEMA" Blade Pylons (flanking big screen!) ─
  const bladeTex = trackTex(createVerticalBladeTexture('CINEMA', maxAniso));
  const bladeFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: bladeTex,
      roughness: 0.28,
      metalness: 0.15,
      emissive: '#ffcf86',
      emissiveMap: bladeTex,
      emissiveIntensity: 0.45,
    })
  );
  bladeFaceMat.userData.minglePbrUpgraded = true;

  for (const side of [-1, 1] as const) {
    const bx = side * 13.4;
    const pylon = _mark(new THREE.Mesh(trackGeo(createBeveledBox(2.8, 18.8, 2.2, 3, 0.08)), oxbloodMat), castS, castS);
    pylon.position.set(bx, 10.6, 12.1);
    const pylonBase = _mark(new THREE.Mesh(trackGeo(createBeveledBox(3.4, 1.2, 2.7, 2, 0.1)), darkGraniteMat), castS, castS);
    pylonBase.position.set(bx, 1.0, 12.1);
    const pylonCap = _mark(new THREE.Mesh(trackGeo(createBeveledBox(3.2, 0.7, 2.6, 2, 0.12)), antiqueBrassMat), castS, castS);
    pylonCap.position.set(bx, 20.1, 12.1);

    // Front glowing vertical Art-Deco "CINEMA" panel inset above marquee crown
    const facePlane = _mark(new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.9, 11.4)), bladeFaceMat), false, false);
    facePlane.position.set(bx, 13.7, 13.26);
    const faceTrimL = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.22, 11.8, 0.36, 1, 0.14)), antiqueBrassMat), false, false);
    faceTrimL.position.set(bx - 1.05, 13.7, 13.22);
    const faceTrimR = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.22, 11.8, 0.36, 1, 0.14)), antiqueBrassMat), false, false);
    faceTrimR.position.set(bx + 1.05, 13.7, 13.22);
    const stripAccent = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.18, 12.2, 0.24, 1, 0.16)), coveGoldMat), false, false);
    stripAccent.position.set(bx + side * 1.38, 13.7, 13.15);

    // Classic brass sconce uplights mounted near base of each pylon
    const sconce = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.24, 0.12, 0.65, 14, 1)), antiqueBrassMat), castS, false);
    sconce.position.set(bx, 3.6, 13.38);
    const sconceBulb = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.18, 12, 10)), warmBulbMat), false, false);
    sconceBulb.position.set(bx, 4.0, 13.38);

    cinemaGroup.add(pylon, pylonBase, pylonCap, facePlane, faceTrimL, faceTrimR, stripAccent, sconce, sconceBulb);
  }

  // ── 6. Monumental Recessed Proscenium Big Screen (Synced Live Video!) ──────
  const screenOuter = _mark(new THREE.Mesh(trackGeo(createBeveledBox(22.4, 13.0, 1.35, 3, 0.06)), bronzeMat), castS, castS);
  screenOuter.position.set(0, 13.7, 11.95);
  const screenBrassLip = _mark(new THREE.Mesh(trackGeo(createBeveledBox(21.1, 11.95, 1.05, 2, 0.08)), antiqueBrassMat), castS, castS);
  screenBrassLip.position.set(0, 13.7, 12.16);
  const screenRecess = _mark(new THREE.Mesh(trackGeo(createBeveledBox(20.1, 11.3, 0.35, 2, 0.08)), darkGraniteMat), false, castS);
  screenRecess.position.set(0, 13.7, 12.52);

  // Subtle recessed rose-gold perimeter cove light accents
  for (const sy of [7.18, 20.22]) {
    const cove = _mark(new THREE.Mesh(trackGeo(createBeveledBox(21.8, 0.22, 0.28, 1, 0.16)), coveGoldMat), false, false);
    cove.position.set(0, sy, 12.66);
    cinemaGroup.add(cove);
  }

  const cinemaScreenCanvas = document.createElement('canvas');
  cinemaScreenCanvas.width = 1024;
  cinemaScreenCanvas.height = 576;
  drawScreenIdle(cinemaScreenCanvas, null);
  const cinemaScreenTexture = trackTex(new THREE.CanvasTexture(cinemaScreenCanvas));
  cinemaScreenTexture.colorSpace = THREE.SRGBColorSpace;
  cinemaScreenTexture.anisotropy = Math.min(8, maxAniso);
  const cinemaScreenMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(19.6, 11.0)),
    trackMat(new THREE.MeshBasicMaterial({ map: cinemaScreenTexture }))
  );
  cinemaScreenMesh.position.set(0, 13.7, 12.74);
  cinemaScreenMesh.userData.mingleSkipUpgrade = true;
  cinemaGroup.add(screenOuter, screenBrassLip, screenRecess, cinemaScreenMesh);

  // ── 7. Grand Projecting Trapezoid Art-Deco Marquee Canopy ──────────────────
  const canopyShape = buildMarqueeCanopyShape();
  const canopyGeo = trackGeo(createBeveledExtrude(canopyShape, 2.15, 0.14, 0.14, 3, 12));
  const canopy = _mark(new THREE.Mesh(canopyGeo, bronzeMat), castS, castS);
  canopy.rotation.x = Math.PI / 2;
  canopy.position.set(0, 5.75, 16.0);

  const canopyCrownGeo = trackGeo(createBeveledExtrude(canopyShape, 0.42, 0.16, 0.12, 2, 12));
  const canopyCrown = _mark(new THREE.Mesh(canopyCrownGeo, antiqueBrassMat), castS, castS);
  canopyCrown.rotation.x = Math.PI / 2;
  canopyCrown.scale.set(1.025, 1.025, 1);
  canopyCrown.position.set(0, 6.95, 16.0);

  const canopySoffitTrim = _mark(new THREE.Mesh(canopyCrownGeo, oxbloodMat), false, castS);
  canopySoffitTrim.rotation.x = Math.PI / 2;
  canopySoffitTrim.scale.set(1.02, 1.02, 0.72);
  canopySoffitTrim.position.set(0, 4.62, 16.0);
  cinemaGroup.add(canopy, canopyCrown, canopySoffitTrim);

  // Crisp backlit vintage reader-board marquee sign facing +Z & angled side wings
  const marqueeMainTex = trackTex(
    createMarqueeFasciaTexture('MINGLE GRAND PALACE', 'LIVE SYNCED SCREENINGS', 'TONIGHT · PRESS E AT DOORS TO ENTER', maxAniso)
  );
  const marqueeSideTex = trackTex(
    createMarqueeFasciaTexture('NOW SHOWING', 'WATCH PARTY', 'DOORS OPEN', maxAniso)
  );
  const marqueeMainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: marqueeMainTex,
      emissive: '#ffdca0',
      emissiveMap: marqueeMainTex,
      emissiveIntensity: 0.42,
      roughness: 0.3,
      metalness: 0.04,
    })
  );
  marqueeMainMat.userData.minglePbrUpgraded = true;
  const marqueeSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: marqueeSideTex,
      emissive: '#ffdca0',
      emissiveMap: marqueeSideTex,
      emissiveIntensity: 0.38,
      roughness: 0.3,
      metalness: 0.04,
    })
  );
  marqueeSideMat.userData.minglePbrUpgraded = true;

  const marqueeFront = _mark(new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(18.6, 1.9)), marqueeMainMat), false, false);
  marqueeFront.position.set(0, 5.75, 20.62);
  const marqueeLeftWing = _mark(new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.2, 1.85)), marqueeSideMat), false, false);
  marqueeLeftWing.position.set(-11.82, 5.75, 19.86);
  marqueeLeftWing.rotation.y = -0.34;
  const marqueeRightWing = _mark(new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.2, 1.85)), marqueeSideMat), false, false);
  marqueeRightWing.position.set(11.82, 5.75, 19.86);
  marqueeRightWing.rotation.y = 0.34;
  cinemaGroup.add(marqueeFront, marqueeLeftWing, marqueeRightWing);

  // Diagonal brushed-brass tension suspension rods anchoring canopy to upper facade
  const rodGeo = trackGeo(createSubdividedCylinder(0.11, 0.11, 8.05, 12, 1));
  for (const sx of [-10.4, 10.4]) {
    const rod = _mark(new THREE.Mesh(rodGeo, antiqueBrassMat), castS, false);
    rod.position.set(sx, 9.175, 15.5);
    rod.rotation.x = -0.984;
    const anchor = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.28, 14, 12)), antiqueBrassMat), castS, false);
    anchor.position.set(sx, 11.4, 12.15);
    const turnbuckle = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.24, 14, 12)), bronzeMat), castS, false);
    turnbuckle.position.set(sx, 6.95, 18.85);
    cinemaGroup.add(rod, anchor, turnbuckle);
  }

  // Coffered underside warm soffit downlights (InstancedMesh, fast & crisp!)
  const soffitBulbCoords: [number, number][] = [];
  for (let row = 0; row < 3; row++) {
    const rz = 14.0 + row * 2.55;
    const halfSpan = 8.4 + row * 1.1;
    const count = 8;
    for (let i = 0; i < count; i++) {
      soffitBulbCoords.push([-halfSpan + (i / (count - 1)) * halfSpan * 2, rz]);
    }
  }
  const soffitBulbs = _mark(
    new THREE.InstancedMesh(trackGeo(createSubdividedSphere(0.16, 12, 10)), warmBulbMat, soffitBulbCoords.length),
    false,
    false
  );
  const dummy = new THREE.Object3D();
  soffitBulbCoords.forEach(([bx, bz], idx) => {
    dummy.position.set(bx, 4.46, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    soffitBulbs.setMatrixAt(idx, dummy.matrix);
  });
  soffitBulbs.instanceMatrix.needsUpdate = true;
  soffitBulbs.computeBoundingSphere();
  cinemaGroup.add(soffitBulbs);

  // Subtle chasing brass trim marquee edge bulbs along front canopy lip
  const chaseBulbs: THREE.Mesh[] = [];
  const chaseGeo = trackGeo(createSubdividedSphere(0.15, 10, 8));
  for (let i = -9; i <= 9; i++) {
    const b = _mark(new THREE.Mesh(chaseGeo, warmBulbMat), false, false);
    b.position.set(i * 1.0, 4.65, 20.52);
    cinemaGroup.add(b);
    chaseBulbs.push(b);
  }

  // ── 8. Deep Recessed Lobby Vestibule & 3 Brass-Framed Optical Glass Doors ──
  const doorGroup = new THREE.Group();
  doorGroup.name = 'CinemaLobbyDoors';

  // Warm illuminated interior lobby backdrop visible behind transmissive glass doors
  const lobbyBack = _mark(new THREE.Mesh(trackGeo(createBeveledBox(11.4, 4.1, 0.35, 2, 0.04)), lobbyGlowMat), false, false);
  lobbyBack.position.set(0, 2.55, 10.65);
  doorGroup.add(lobbyBack);

  // Outer carved brass portal frame
  const portalL = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.95, 4.45, 1.35, 2, 0.08)), antiqueBrassMat), castS, castS);
  portalL.position.set(-5.7, 2.65, 12.1);
  const portalR = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.95, 4.45, 1.35, 2, 0.08)), antiqueBrassMat), castS, castS);
  portalR.position.set(5.7, 2.65, 12.1);
  const portalTop = _mark(new THREE.Mesh(trackGeo(createBeveledBox(12.35, 0.72, 1.48, 2, 0.08)), bronzeMat), castS, castS);
  portalTop.position.set(0, 4.55, 12.15);
  doorGroup.add(portalL, portalR, portalTop);

  // 3 pairs of brass-mullioned optical glass doors with push-bars
  for (const dx of [-3.4, 0, 3.4]) {
    const mullion = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.32, 3.8, 0.55, 2, 0.12)), antiqueBrassMat), castS, castS);
    mullion.position.set(dx - 1.65, 2.38, 12.1);
    const pane = _mark(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.92, 3.55, 0.08)), doorGlassMat), false, false);
    pane.position.set(dx, 2.38, 12.06);
    const centerBar = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.14, 3.65, 0.18, 1, 0.14)), antiqueBrassMat), false, false);
    centerBar.position.set(dx, 2.38, 12.12);
    const pushBar = _mark(new THREE.Mesh(trackGeo(createBeveledBox(2.75, 0.12, 0.22, 1, 0.18)), antiqueBrassMat), false, false);
    pushBar.position.set(dx, 1.95, 12.22);
    doorGroup.add(mullion, pane, centerBar, pushBar);
  }
  const endMullion = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.32, 3.8, 0.55, 2, 0.12)), antiqueBrassMat), castS, castS);
  endMullion.position.set(5.05, 2.38, 12.1);
  doorGroup.add(endMullion);
  cinemaGroup.add(doorGroup);

  // ── 9. Six Backlit Art-Deco Movie Poster Lightboxes (3 left, 3 right!) ─────
  const posterSpecs: {
    x: number;
    title: string;
    sub: string;
    c1: string;
    c2: string;
    acc: string;
    motif: 'moon' | 'arch' | 'waves' | 'compass' | 'spotlight' | 'planet';
  }[] = [
    { x: -18.0, title: 'NOCTURNE', sub: 'PREMIERE', c1: '#18233c', c2: '#0f1320', acc: '#f0c45e', motif: 'moon' },
    { x: -20.6, title: 'METROPOLIS', sub: 'RESTORED 4K', c1: '#3d1c28', c2: '#1b1118', acc: '#f2b86e', motif: 'arch' },
    { x: -23.2, title: 'HIGH TIDE', sub: 'MATINEE', c1: '#1a4254', c2: '#0e222e', acc: '#ffcf7a', motif: 'waves' },
    { x: 18.0, title: 'THE ATLAS', sub: 'ADVENTURE', c1: '#2d3524', c2: '#141a14', acc: '#e8c066', motif: 'compass' },
    { x: 20.6, title: 'GALA NIGHT', sub: 'LIVE EVENT', c1: '#2e1624', c2: '#150d14', acc: '#ffd98a', motif: 'spotlight' },
    { x: 23.2, title: 'STARWARD', sub: 'IN CINEMAS', c1: '#1a1f42', c2: '#0e1022', acc: '#a8d6ff', motif: 'planet' },
  ];
  for (const ps of posterSpecs) {
    const pTex = trackTex(createMoviePosterTexture(ps.title, ps.sub, ps.c1, ps.c2, ps.acc, ps.motif, maxAniso));
    const pFrame = _mark(new THREE.Mesh(trackGeo(createBeveledBox(2.05, 2.95, 0.24, 2, 0.08)), antiqueBrassMat), castS, castS);
    pFrame.position.set(ps.x, 2.65, 10.2);
    const pArtMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: pTex,
        emissive: '#ffe6c4',
        emissiveMap: pTex,
        emissiveIntensity: 0.35,
        roughness: 0.35,
      })
    );
    pArtMat.userData.minglePbrUpgraded = true;
    const pArt = _mark(new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.76, 2.64)), pArtMat), false, false);
    pArt.position.set(ps.x, 2.65, 10.34);
    const pGlass = _mark(new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.78, 2.66)), posterGlassMat), false, false);
    pGlass.position.set(ps.x, 2.65, 10.4);
    cinemaGroup.add(pFrame, pArt, pGlass);
  }

  // ── 10. Flanking Carved Stone Planter Urns & Classic Twin-Globe Lamps ───────
  const urnProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.85, 0),
    new THREE.Vector2(0.82, 0.32),
    new THREE.Vector2(0.55, 0.48),
    new THREE.Vector2(0.45, 0.95),
    new THREE.Vector2(0.92, 1.35),
    new THREE.Vector2(1.05, 1.72),
    new THREE.Vector2(0.88, 1.8),
    new THREE.Vector2(0.01, 1.65),
  ];
  const urnGeo = trackGeo(new THREE.LatheGeometry(urnProfile, 28));
  urnGeo.userData.mingleUpgraded = true;
  for (const sx of [-9.4, 9.4]) {
    const pedestalBox = _mark(new THREE.Mesh(trackGeo(createBeveledBox(2.2, 1.15, 2.2, 2, 0.08)), limestoneTrimMat), castS, castS);
    pedestalBox.position.set(sx, 0.72, 14.5);
    const urn = _mark(new THREE.Mesh(urnGeo, oxbloodMat), castS, castS);
    urn.position.set(sx, 1.28, 14.5);
    // Layered manicured shrub crown
    const bushMain = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.95, 20, 16)), shrubMat), castS, castS);
    bushMain.position.set(sx, 3.2, 14.5);
    bushMain.scale.set(1.0, 1.18, 1.0);
    const bushTop = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.62, 18, 14)), shrubMat), castS, castS);
    bushTop.position.set(sx, 4.15, 14.5);
    cinemaGroup.add(pedestalBox, urn, bushMain, bushTop);
  }

  // Subtle architectural premiere searchlight beams behind side wings (night only!)
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffe5a6',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const beamGeo = trackGeo(new THREE.ConeGeometry(4.2, 54, 24, 1, true));
  beamGeo.translate(0, 27, 0);
  const searchlights: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const slPivot = new THREE.Group();
    slPivot.position.set(side * 19.5, 19.4, 2.2);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.userData.mingleSkipUpgrade = true;
    slPivot.add(beam);
    cinemaGroup.add(slPivot);
    searchlights.push(slPivot);
  }

  // Warm localized architectural bounce lights (tight decay so facade never blows out)
  const facadeWashL = new THREE.PointLight('#ffc880', 10, 26, 1.8);
  facadeWashL.position.set(-13.4, 7.5, 16.5);
  const facadeWashR = new THREE.PointLight('#ffc880', 10, 26, 1.8);
  facadeWashR.position.set(13.4, 7.5, 16.5);
  const marqueeWash = new THREE.PointLight('#ffdca0', 8, 18, 1.8);
  marqueeWash.position.set(0, 4.1, 16.2);
  cinemaGroup.add(facadeWashL, facadeWashR, marqueeWash);

  // ── 11. Plush Velvet Red Carpet & Turned Brass Stanchions w/ Draped Ropes ──
  const carpetGroup = new THREE.Group();
  carpetGroup.name = 'Cinema Red Carpet';
  carpetGroup.userData.studioBuiltinId = 'env_cinema_carpet';
  carpetGroup.position.set(0, 0, -77.5);

  const carpetMesh = _mark(new THREE.Mesh(trackGeo(createBeveledBox(9.2, 0.08, 28, 2, 0.25)), carpetMat), false, castS);
  carpetMesh.position.set(0, 0.125, 0);
  const endBar = _mark(new THREE.Mesh(trackGeo(createBeveledBox(9.35, 0.09, 0.26, 2, 0.25)), antiqueBrassMat), false, castS);
  endBar.position.set(0, 0.13, 14.0);
  carpetGroup.add(carpetMesh, endBar);

  // Lathe-turned brass stanchions connected with sagging CatmullRom velvet ropes
  const stanchionProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.28, 0.07),
    new THREE.Vector2(0.14, 0.14),
    new THREE.Vector2(0.065, 0.22),
    new THREE.Vector2(0.065, 1.02),
    new THREE.Vector2(0.12, 1.08),
    new THREE.Vector2(0.11, 1.2),
    new THREE.Vector2(0.01, 1.26),
  ];
  const stanchionGeo = trackGeo(new THREE.LatheGeometry(stanchionProfile, 18));
  stanchionGeo.userData.mingleUpgraded = true;

  for (const sx of [-4.95, 4.95]) {
    const zStops: number[] = [];
    for (let z = -66; z >= -86; z -= 5) {
      const lz = z + 77.5;
      zStops.push(lz);
      const st = _mark(new THREE.Mesh(stanchionGeo, antiqueBrassMat), castS, castS);
      st.position.set(sx, 0.11, lz);
      carpetGroup.add(st);
    }
    for (let i = 0; i < zStops.length - 1; i++) {
      const z0 = zStops[i];
      const z1 = zStops[i + 1];
      const midZ = (z0 + z1) * 0.5;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 1.12, z0),
        new THREE.Vector3(sx, 0.78, midZ),
        new THREE.Vector3(sx, 1.12, z1),
      ]);
      const ropeGeo = trackGeo(new THREE.TubeGeometry(curve, 16, 0.048, 10, false));
      ropeGeo.userData.mingleUpgraded = true;
      const rope = _mark(new THREE.Mesh(ropeGeo, velvetRopeMat), castS, false);
      carpetGroup.add(rope);
    }
  }

  // Classic twin-globe Art-Deco boulevard lamp posts framing the red carpet entrance
  for (const sx of [-7.4, 7.4]) {
    const lp = new THREE.Group();
    lp.position.set(sx, 0.11, 13.8);
    const lBase = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.28, 0.42, 0.85, 16, 1)), bronzeMat), castS, castS);
    lBase.position.y = 0.425;
    const lShaft = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.11, 0.16, 4.4, 16, 1)), bronzeMat), castS, castS);
    lShaft.position.y = 2.9;
    const lArm = _mark(new THREE.Mesh(trackGeo(createBeveledBox(1.5, 0.14, 0.14, 2, 0.2)), antiqueBrassMat), castS, false);
    lArm.position.y = 4.95;
    lp.add(lBase, lShaft, lArm);
    for (const gx of [-0.68, 0.68]) {
      const globe = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.32, 18, 14)), warmBulbMat), false, false);
      globe.position.set(gx, 5.25, 0);
      lp.add(globe);
    }
    carpetGroup.add(lp);
  }

  // ── 12. Ornate Octagonal Vintage Box Office / Ticket Booth ─────────────────
  const ticketGroup = new THREE.Group();
  ticketGroup.name = 'Cinema Ticket Booth';
  ticketGroup.userData.studioBuiltinId = 'env_ticket_booth';
  ticketGroup.position.set(-14.5, 0, -83);

  const tbBase = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(1.78, 1.92, 0.26, 8, 1)), darkGraniteMat), castS, castS);
  tbBase.position.y = 0.18;
  tbBase.rotation.y = Math.PI / 8;
  const tbWainscot = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(1.56, 1.62, 1.25, 8, 1)), oxbloodMat), castS, castS);
  tbWainscot.position.y = 0.92;
  tbWainscot.rotation.y = Math.PI / 8;
  const tbCounter = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(1.72, 1.66, 0.14, 8, 1)), antiqueBrassMat), castS, castS);
  tbCounter.position.y = 1.56;
  tbCounter.rotation.y = Math.PI / 8;

  // Optical glass octagon cabin + 8 slender brushed-brass mullions
  const tbGlass = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(1.42, 1.42, 1.55, 8, 1)), doorGlassMat), false, false);
  tbGlass.position.y = 2.38;
  tbGlass.rotation.y = Math.PI / 8;
  const tbCoreLight = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.28, 16, 12)), warmBulbMat), false, false);
  tbCoreLight.position.y = 2.68;
  const tbDesk = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.85, 0.85, 0.95, 16, 1)), bronzeMat), false, castS);
  tbDesk.position.y = 1.45;
  ticketGroup.add(tbBase, tbWainscot, tbCounter, tbGlass, tbCoreLight, tbDesk);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const mullion = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.075, 0.085, 1.68, 12, 1)), antiqueBrassMat), castS, false);
    mullion.position.set(Math.cos(a) * 1.46, 2.38, Math.sin(a) * 1.46);
    ticketGroup.add(mullion);
  }

  // Multi-tiered Art-Deco patinated copper dome roof & brass finial
  const tbCornice = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(1.82, 1.62, 0.28, 8, 1)), bronzeMat), castS, castS);
  tbCornice.position.y = 3.24;
  tbCornice.rotation.y = Math.PI / 8;
  const tbDomeProfile = [
    new THREE.Vector2(1.74, 0),
    new THREE.Vector2(1.52, 0.34),
    new THREE.Vector2(1.18, 0.72),
    new THREE.Vector2(0.75, 1.04),
    new THREE.Vector2(0.32, 1.24),
    new THREE.Vector2(0.01, 1.32),
  ];
  const tbDomeGeo = trackGeo(new THREE.LatheGeometry(tbDomeProfile, 8));
  tbDomeGeo.userData.mingleUpgraded = true;
  const tbDome = _mark(new THREE.Mesh(tbDomeGeo, copperRoofMat), castS, castS);
  tbDome.position.y = 3.36;
  tbDome.rotation.y = Math.PI / 8;
  const tbFinial = _mark(new THREE.Mesh(trackGeo(createSubdividedCone(0.16, 0.72, 14, 1)), antiqueBrassMat), castS, false);
  tbFinial.position.y = 4.95;
  ticketGroup.add(tbCornice, tbDome, tbFinial);

  // ── 13. Mood Reactivity & Subtle Animation Loop ────────────────────────────
  const updateMood = (nextMood: LightingMood) => {
    if (nextMood === 'day') {
      warmBulbMat.emissiveIntensity = 0.2;
      coveGoldMat.emissiveIntensity = 0.16;
      roseAccentMat.emissiveIntensity = 0.22;
      lobbyGlowMat.emissiveIntensity = 0.35;
      windowWarmMat.emissiveIntensity = 0.18;
      bladeFaceMat.emissiveIntensity = 0.14;
      marqueeMainMat.emissiveIntensity = 0.12;
      marqueeSideMat.emissiveIntensity = 0.1;
      facadeWashL.intensity = 0.8;
      facadeWashR.intensity = 0.8;
      marqueeWash.intensity = 0.5;
      beamMat.opacity = 0;
    } else if (nextMood === 'sunset') {
      warmBulbMat.emissiveIntensity = 0.85;
      coveGoldMat.emissiveIntensity = 0.72;
      roseAccentMat.emissiveIntensity = 0.65;
      lobbyGlowMat.emissiveIntensity = 0.78;
      windowWarmMat.emissiveIntensity = 0.62;
      bladeFaceMat.emissiveIntensity = 0.42;
      marqueeMainMat.emissiveIntensity = 0.36;
      marqueeSideMat.emissiveIntensity = 0.32;
      facadeWashL.intensity = 4.5;
      facadeWashR.intensity = 4.5;
      marqueeWash.intensity = 3.5;
      beamMat.opacity = 0.0;
    } else if (nextMood === 'twilight') {
      warmBulbMat.emissiveIntensity = 1.35;
      coveGoldMat.emissiveIntensity = 1.15;
      roseAccentMat.emissiveIntensity = 1.05;
      lobbyGlowMat.emissiveIntensity = 1.1;
      windowWarmMat.emissiveIntensity = 1.05;
      bladeFaceMat.emissiveIntensity = 0.7;
      marqueeMainMat.emissiveIntensity = 0.58;
      marqueeSideMat.emissiveIntensity = 0.5;
      facadeWashL.intensity = 8.5;
      facadeWashR.intensity = 8.5;
      marqueeWash.intensity = 6.0;
      beamMat.opacity = 0.032;
    } else {
      // Starry Night — iconic warm golden palace premiere glow
      warmBulbMat.emissiveIntensity = 1.65;
      coveGoldMat.emissiveIntensity = 1.4;
      roseAccentMat.emissiveIntensity = 1.35;
      lobbyGlowMat.emissiveIntensity = 1.35;
      windowWarmMat.emissiveIntensity = 1.35;
      bladeFaceMat.emissiveIntensity = 0.92;
      marqueeMainMat.emissiveIntensity = 0.75;
      marqueeSideMat.emissiveIntensity = 0.66;
      facadeWashL.intensity = 12.0;
      facadeWashR.intensity = 12.0;
      marqueeWash.intensity = 8.5;
      beamMat.opacity = 0.068;
    }
  };
  updateMood(mood);

  const update = (timeSec: number) => {
    // Graceful slow chase shimmer along marquee rim bulbs
    const chase = Math.floor(timeSec * 4.5) % chaseBulbs.length;
    for (let i = 0; i < chaseBulbs.length; i++) {
      const d = Math.abs(i - chase);
      chaseBulbs[i].scale.setScalar(d === 0 ? 1.32 : d === 1 ? 1.1 : 0.92);
    }
    // Gentle Hollywood premiere searchlight sweep (visible in twilight/night)
    if (beamMat.opacity > 0.001) {
      searchlights[0].rotation.z = 0.24 + Math.sin(timeSec * 0.42) * 0.28;
      searchlights[0].rotation.x = 0.14 + Math.cos(timeSec * 0.31) * 0.1;
      searchlights[1].rotation.z = -0.24 - Math.sin(timeSec * 0.46 + 1.1) * 0.28;
      searchlights[1].rotation.x = 0.14 + Math.sin(timeSec * 0.29 + 0.7) * 0.1;
    }
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    cinemaGroup,
    carpetGroup,
    ticketGroup,
    doorGroup,
    cinemaScreenMesh,
    cinemaScreenCanvas,
    cinemaScreenTexture,
    update,
    updateMood,
    dispose,
  };
}
