import * as THREE from 'three';
import type { CinemaState, LightingMood } from '../types.ts';
import type { CityCollider, CityFountainDrop } from './cityBuilder.ts';
import { createOceanMesh, createSkyDome } from './oceanShader.ts';
import { createInstancedFoliageSystem } from './graphicsPipeline.ts';

export interface WorldTeleportSpot {
  id: 'plaza' | 'cinema' | 'fairground' | 'boardwalk' | 'park';
  label: string;
  hint: string;
  x: number;
  z: number;
  yaw: number;
  icon: string;
}

export const WORLD_TELEPORT_SPOTS: WorldTeleportSpot[] = [
  { id: 'plaza', label: 'Central Plaza', hint: 'Spawn hub & fountain', x: 0, z: 18.5, yaw: 0, icon: '⛲' },
  { id: 'cinema', label: 'Grand Cinema', hint: 'Big screen & red carpet', x: 0, z: -53.5, yaw: 0, icon: '🎬' },
  { id: 'fairground', label: 'Amusement Park', hint: 'Ferris wheel & carousel', x: 70, z: -10, yaw: -Math.PI / 2, icon: '🎡' },
  { id: 'boardwalk', label: 'Boardwalk & Pier', hint: 'Ocean waves & beach', x: 0, z: 118, yaw: Math.PI, icon: '🌊' },
  { id: 'park', label: 'Hillside Park', hint: 'Lantern lookout & gazebo', x: -104, z: -12, yaw: Math.PI / 2, icon: '🏮' },
];

export const WORLD_CINEMA_PORTAL = { x: 0, z: -87.5, radius: 7.5 };
export const WORLD_CINEMA_SCREEN_POS = { x: 0, y: 11.2, z: -91.4 };

export const WORLD_INTERACT_SPOTS = [
  { id: 'ferris', x: 120, z: -20, radius: 11, label: 'Admire Giant Ferris Wheel' },
  { id: 'carousel', x: 104, z: 10, radius: 12, label: 'Watch Spinning Carousel' },
] as const;

export interface WorldMoodTarget {
  mat: THREE.MeshStandardMaterial;
  day: number;
  sunset: number;
  twilight: number;
  night: number;
}

export interface WorldBuildResult {
  group: THREE.Group;
  oceanMaterials: THREE.ShaderMaterial[];
  skyMaterial: THREE.ShaderMaterial;
  starsMaterial: THREE.PointsMaterial;
  emissiveTargets: WorldMoodTarget[];
  poolMaterials: THREE.MeshBasicMaterial[];
  flickerLights: THREE.PointLight[];
  cityColliders: CityCollider[];
  fountainDrops: CityFountainDrop[];
  cinemaDoorMesh: THREE.Object3D;
  cinemaScreenMesh: THREE.Mesh;
  cinemaScreenCanvas: HTMLCanvasElement;
  cinemaScreenTexture: THREE.CanvasTexture;
  groundHeightAt: (x: number, z: number) => number;
  onTick: (t: number) => void;
  updateMood: (mood: LightingMood) => void;
  updateCinemaBanner: (state: CinemaState | null) => void;
}

// Reusable scratch objects to guarantee zero GC allocations inside onTick
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

// Deterministic PRNG for repeatable scenic placement
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shared coastline curve matching oceanShader.ts shoreMode == 3
export function getWorldShoreZ(x: number): number {
  return 132 + Math.sin(x * 0.018) * 3.8 + Math.cos(x * 0.041) * 1.6;
}

// Smooth ground height shared by terrain vertices, props, instanced assets, player movement & camera clamping
export function getWorldGroundHeight(x: number, z: number): number {
  // 1. Ocean Viewing Pier & end overlook gazebo (flat elevated timber deck)
  if (z >= 112 && z <= 186 && Math.abs(x) <= 5.2) {
    if (z <= 118) {
      return THREE.MathUtils.lerp(0.24, 0.48, THREE.MathUtils.clamp((z - 112) / 6, 0, 1));
    }
    return 0.48;
  }
  if (Math.hypot(x, z - 186) <= 8.2) {
    return 0.48;
  }

  // 2. Wide East-West Coastline Wooden Boardwalk (z: 112..124, x: -120..120)
  if (z >= 112 && z <= 124 && Math.abs(x) <= 122) {
    return 0.24;
  }

  // 3. Sandy beach descending gracefully south toward the shimmering GLSL ocean
  const shoreZ = getWorldShoreZ(x);
  if (z > 106) {
    const t = THREE.MathUtils.clamp((z - 106) / (shoreZ + 18 - 106), 0, 1);
    return THREE.MathUtils.lerp(0, -2.5, t * t);
  }

  let y = 0;

  // 4. West Peaceful Hillside Park plateau at (-118, -12) rising smoothly to 10.8m
  const hdx = x - -118;
  const hdz = z - -12;
  const hDist = Math.hypot(hdx, hdz);
  if (hDist < 60) {
    const plateau = 1 - THREE.MathUtils.smoothstep(hDist, 10.5, 58);
    y = Math.max(y, plateau * plateau * (3 - 2 * plateau) * 10.8);
  }

  // 5. Secondary gentle scenic knoll north-west at (-108, -74)
  const kDist = Math.hypot(x - -108, z - -74);
  if (kDist < 42) {
    const k = 1 - THREE.MathUtils.smoothstep(kDist, 8, 42);
    y = Math.max(y, k * k * 7.6);
  }

  // 6. Gentle rolling scenic meadow hills in far north & outer west/east perimeter (> 165m from center)
  // Keep central corridor, cinema, fairground, and boulevards completely flat & crisp!
  const edgeX = Math.max(0, Math.abs(x) - 178);
  const edgeN = Math.max(0, -148 - z);
  const edgeFactor = THREE.MathUtils.clamp(Math.hypot(edgeX, edgeN) / 92, 0, 1.8);
  if (edgeFactor > 0) {
    const ridge =
      Math.sin(x * 0.022 + z * 0.017) * 5.5 +
      Math.cos(x * 0.036 - z * 0.029) * 3.2 +
      9.0;
    y = Math.max(y, edgeFactor * edgeFactor * ridge * 0.85);
  }

  return y;
}

// Check if (x, z) lies on a paved road, plaza, district pad, or ocean so trees/rocks never block walkways
function isWalkwayOrDistrict(x: number, z: number): boolean {
  // Central Town Square
  if (Math.hypot(x, z) < 30.5) return true;
  // North Boulevard + Cinema District
  if (Math.abs(x) < 11.5 && z <= 0 && z >= -130) return true;
  if (Math.abs(x) < 42 && z <= -48 && z >= -130) return true;
  // East Boulevard + Amusement Park Fairground
  if (Math.abs(z + (x > 26 ? Math.min(10, ((x - 26) / 52) * 10) : 0)) < 11 && x >= 0 && x <= 82) return true;
  if (x >= 72 && x <= 168 && z >= -58 && z <= 40) return true;
  // South Boulevard + Boardwalk + Coastline beach clear strip
  if (Math.abs(x) < 11.5 && z >= 0 && z <= 145) return true;
  if (z >= 104 && Math.abs(x) < 134) return true;
  // West Boulevard + Hillside Park gazebo plateau
  if (Math.abs(z + (x < -26 ? Math.min(6, ((-x - 26) / 48) * 6) : 0)) < 10.5 && x <= 0 && x >= -78) return true;
  if (Math.hypot(x - -118, z - -12) < 16) return true;
  if (Math.hypot(x - -110, z - -4) < 8.5) return true;
  // Stone walking trail climbing Hillside Park (-68,-6) -> (-118,-12)
  if (x <= -64 && x >= -118 && Math.abs(z - (-6 - ((-x - 64) / 54) * 6)) < 7.5) return true;
  // Scenic outer Ring Promenade loop (radius ~94m, keep clear of trees)
  const r = Math.hypot(x, z);
  if (z < 104 && r > 86 && r < 102) return true;
  // Keep ocean clear
  if (z > getWorldShoreZ(x) - 6) return true;
  return false;
}

// ── Procedural Canvas Textures (zero external downloads) ──────────────────────

function createMeadowGrassTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#477a4d';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i++) {
    const gx = (i * 89) % 512;
    const gy = (i * 157) % 512;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(118, 178, 96, 0.24)'
        : i % 3 === 1
          ? 'rgba(42, 82, 46, 0.24)'
          : 'rgba(148, 192, 108, 0.14)';
    ctx.fillRect(gx, gy, 5 + (i % 6), 9 + (i % 7));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createCobbleTexture(baseHex: string, lightHex: string, repeatX: number, repeatY: number, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  const cols = 8;
  const rows = 8;
  const bw = 512 / cols;
  const bh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = ((r * 23 + col * 19) & 15) - 7;
      ctx.fillStyle = lightHex;
      ctx.globalAlpha = 0.08 + Math.max(0, shade) * 0.012;
      ctx.fillRect(col * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#1b1a18';
      ctx.lineWidth = 2;
      ctx.strokeRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createBoardwalkWoodTexture(repeatX: number, repeatY: number, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#926a47';
  ctx.fillRect(0, 0, 256, 256);
  const planks = 10;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const tone = ((i * 29) % 19) - 9;
    ctx.fillStyle = `rgb(${150 + tone},${108 + tone * 0.8},${72 + tone * 0.6})`;
    ctx.fillRect(0, i * ph + 1, 256, ph - 2);
    ctx.fillStyle = 'rgba(42,24,12,0.42)';
    ctx.fillRect(0, i * ph + ph - 2, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createAwningStripeTexture(c1: string, c2: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(i * sw, 0, sw, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createMarqueeSignTexture(title: string, subtitle: string, bg: string, border: string, accent: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = border;
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 996, 228);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(30, 30, 964, 196);
  ctx.fillStyle = '#fff5df';
  ctx.font = '800 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, subtitle ? 104 : 130);
  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = '600 34px sans-serif';
    ctx.fillText(subtitle, 512, 180);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createDirectionalSignTexture(label: string, arrow: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2c221b';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#fff3d6';
  ctx.font = '700 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${arrow} ${label}`, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLightPoolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255, 214, 140, 0.58)');
  grad.addColorStop(0.5, 'rgba(255, 194, 110, 0.18)');
  grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function drawCinemaScreenIdle(canvas: HTMLCanvasElement, state: CinemaState | null): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#111626');
  grad.addColorStop(0.5, '#1d223d');
  grad.addColorStop(1, '#2b192c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Decorative curtain-border frame
  ctx.strokeStyle = '#e8b84b';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Subtle diagonal spotlights
  ctx.fillStyle = 'rgba(232,184,75,0.08)';
  ctx.beginPath();
  ctx.moveTo(w * 0.25, 0);
  ctx.lineTo(w * 0.08, h);
  ctx.lineTo(w * 0.42, h);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w * 0.75, 0);
  ctx.lineTo(w * 0.58, h);
  ctx.lineTo(w * 0.92, h);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8b84b';
  ctx.font = '700 42px sans-serif';
  ctx.fillText('MINGLE GRAND CINEMA', w / 2, h * 0.3);

  ctx.fillStyle = '#f8f3e6';
  ctx.font = '800 56px sans-serif';
  const title = state?.title?.trim() || 'Ready for Movie Night';
  ctx.fillText(title.length > 34 ? `${title.slice(0, 32)}…` : title, w / 2, h * 0.52);

  ctx.fillStyle = state?.isPlaying ? '#5eead4' : '#cbd5e1';
  ctx.font = '600 30px sans-serif';
  const status = state?.src
    ? state.isPlaying
      ? 'NOW PLAYING LIVE · Press E or click doors to watch with audio'
      : 'PAUSED · Press E or click doors to enter Cinema Room'
    : 'Synced Watch Parties hosted by @djhac · Press E to enter';
  ctx.fillText(status, w / 2, h * 0.71);
}

// ── Main World Builder ────────────────────────────────────────────────────────

export function buildMingleWorld(mood: LightingMood, maxAniso: number): WorldBuildResult {
  const group = new THREE.Group();
  const cityColliders: CityCollider[] = [];
  const emissiveTargets: WorldMoodTarget[] = [];
  const poolMaterials: THREE.MeshBasicMaterial[] = [];
  const flickerLights: THREE.PointLight[] = [];
  const oceanMaterials: THREE.ShaderMaterial[] = [];
  const fountainDrops: CityFountainDrop[] = [];

  const registerEmissive = (mat: THREE.MeshStandardMaterial, day: number, sunset: number, twilight: number, night: number) => {
    emissiveTargets.push({ mat, day, sunset, twilight, night });
  };

  // ── 1. Sky Dome + Starfield ─────────────────────────────────────────────────
  const sky = createSkyDome(mood, 620);
  group.add(sky.mesh);
  const skyMaterial = sky.material;

  const starCount = 720;
  const starPositions = new Float32Array(starCount * 3);
  const starRand = mulberry32(4049);
  for (let i = 0; i < starCount; i++) {
    const theta = starRand() * Math.PI * 2;
    const phi = Math.acos(0.14 + starRand() * 0.86);
    const r = 520 + starRand() * 40;
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPositions[i * 3 + 1] = Math.cos(phi) * r;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starsGeo = new THREE.BufferGeometry();
  starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starsMaterial = new THREE.PointsMaterial({
    color: '#fff4d6',
    size: 2.2,
    sizeAttenuation: true,
    transparent: true,
    opacity: mood === 'night' ? 0.95 : mood === 'twilight' ? 0.55 : 0.0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starsGeo, starsMaterial);
  group.add(stars);

  // ── 2. Massive 640m × 640m Sculpted Terrain (with vertex color tinting for sand/hills) ─
  const terrainW = 680;
  const terrainD = 540;
  const terrainGeo = new THREE.PlaneGeometry(terrainW, terrainD, 112, 92);
  terrainGeo.rotateX(-Math.PI / 2);
  // Shift north so terrain covers z = -340..+200 (ocean extends south to +480)
  terrainGeo.translate(0, 0, -70);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cGrass = new THREE.Color('#6fa36c');
  const cHill = new THREE.Color('#4d8052');
  const cSand = new THREE.Color('#e6c993');
  const cWetSand = new THREE.Color('#bfa173');
  const cTemp = new THREE.Color();
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    // Keep pier footprint slightly below timber deck
    const h =
      z >= 112 && z <= 186 && Math.abs(x) <= 6.2
        ? -0.9
        : getWorldGroundHeight(x, z);
    posAttr.setY(i, h);

    const shoreZ = getWorldShoreZ(x);
    if (z > 106) {
      const sandT = THREE.MathUtils.clamp((z - 106) / 14, 0, 1);
      const wetT = THREE.MathUtils.clamp((z - (shoreZ - 8)) / 10, 0, 1);
      cTemp.copy(cGrass).lerp(cSand, sandT).lerp(cWetSand, wetT);
    } else if (h > 3.5) {
      cTemp.copy(cGrass).lerp(cHill, THREE.MathUtils.clamp((h - 3.5) / 12, 0, 1));
    } else {
      cTemp.copy(cGrass);
    }
    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const grassTex = createMeadowGrassTexture(maxAniso);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // ── 3. Custom GLSL Ocean Coastline (south edge to horizon) ──────────────────
  const ocean = createOceanMesh({
    width: 960,
    depth: 380,
    segmentsX: 96,
    segmentsZ: 64,
    mood,
    shoreMode: 3,
    shoreZ: 132,
    waveAmp: 0.65,
    opacity: 0.94,
  });
  ocean.mesh.position.set(0, -0.78, 310);
  group.add(ocean.mesh);
  oceanMaterials.push(ocean.material);

  // ── 4. Shared Paving Materials & Central Town Square (Spawn Hub) ────────────
  const plazaStoneTex = createCobbleTexture('#cfc1ac', '#fff3de', 9, 9, maxAniso);
  const roadStoneTex = createCobbleTexture('#b7aa98', '#f5e7d0', 2, 14, maxAniso);
  const fairStoneTex = createCobbleTexture('#c99a7e', '#ffe4c4', 12, 11, maxAniso);
  const plazaMat = new THREE.MeshStandardMaterial({ map: plazaStoneTex, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const roadMat = new THREE.MeshStandardMaterial({ map: roadStoneTex, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const curbMat = new THREE.MeshStandardMaterial({ color: '#ddd1be', roughness: 0.8 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#262b36', roughness: 0.36, metalness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#e8b84b', roughness: 0.28, metalness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.78 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#4d321f', roughness: 0.82 });

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff0c4',
    emissive: '#ffbe66',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  registerEmissive(lampBulbMat, 0.22, 1.35, 1.9, 2.3);

  const stringBulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe7aa',
    emissive: '#ffb85c',
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });
  registerEmissive(stringBulbMat, 0.18, 1.4, 2.0, 2.5);

  const groundPoolMat = new THREE.MeshBasicMaterial({
    map: createLightPoolTexture(),
    transparent: true,
    opacity: mood === 'day' ? 0.02 : mood === 'sunset' ? 0.09 : mood === 'twilight' ? 0.12 : 0.15,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  poolMaterials.push(groundPoolMat);

  // Central Plaza disc + decorative inner compass ring
  const centralDisc = new THREE.Mesh(new THREE.CylinderGeometry(26, 26.8, 0.16, 48), plazaMat);
  centralDisc.position.set(0, 0.02, 0);
  centralDisc.receiveShadow = true;
  group.add(centralDisc);

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(15.4, 16.3, 48), new THREE.MeshStandardMaterial({ color: '#e8b84b', roughness: 0.55, metalness: 0.35 }));
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.set(0, 0.115, 0);
  group.add(innerRing);

  // Grand multi-tier Fountain at (0, 0)
  const fStone = new THREE.MeshStandardMaterial({ color: '#ded6c9', roughness: 0.72 });
  const fWater = new THREE.MeshPhysicalMaterial({ color: '#39b6d4', roughness: 0.12, metalness: 0.08, transparent: true, opacity: 0.88, clearcoat: 1 });
  const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 7.1, 0.85, 32), fStone);
  fBasin.position.y = 0.42;
  fBasin.castShadow = true;
  fBasin.receiveShadow = true;
  const fPool = new THREE.Mesh(new THREE.CylinderGeometry(6.1, 6.1, 0.12, 32), fWater);
  fPool.position.y = 0.82;
  const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 3.8, 18), fStone);
  fPillar.position.y = 1.9;
  const fBowl = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.15, 0.58, 24), fStone);
  fBowl.position.y = 3.55;
  const fTopJet = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.2, 16), fWater);
  fTopJet.position.y = 4.9;
  const fountainGroup = new THREE.Group();
  fountainGroup.name = 'Central Fountain';
  fountainGroup.userData.studioBuiltinId = 'env_central_fountain';
  fountainGroup.add(fBasin, fPool, fPillar, fBowl, fTopJet);
  group.add(fountainGroup);
  cityColliders.push({ x: 0, z: 0, halfW: 6.4, halfD: 6.4 });

  // Animated fountain droplets
  const dropGeo = new THREE.SphereGeometry(0.22, 8, 6);
  const dropMat = new THREE.MeshBasicMaterial({ color: '#b8f3ff', transparent: true, opacity: 0.82 });
  for (let i = 0; i < 16; i++) {
    const drop = new THREE.Mesh(dropGeo, dropMat);
    group.add(drop);
    fountainDrops.push({
      mesh: drop,
      phase: i / 16,
      angle: (i / 16) * Math.PI * 2,
      speed: 0.65 + (i % 3) * 0.12,
    });
  }

  // Plaza glowing string-light festoon poles
  const poleRingR = 23.5;
  const polePositions: THREE.Vector3[] = [];
  const wireMat = new THREE.LineBasicMaterial({ color: '#2b2d36' });
  const bulbSmallGeo = new THREE.SphereGeometry(0.22, 8, 6);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(ang) * poleRingR;
    const pz = Math.sin(ang) * poleRingR;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 7.6, 10), ironMat);
    pole.position.set(px, 3.8, pz);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), goldMat);
    finial.position.set(px, 7.7, pz);
    group.add(pole, finial);
    polePositions.push(new THREE.Vector3(px, 7.35, pz));
  }
  // Connect perimeter & radial festoons over Town Square
  const festoonPairs: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 0; i < 8; i++) {
    festoonPairs.push([polePositions[i], polePositions[(i + 1) % 8]]);
    if (i < 4) festoonPairs.push([polePositions[i], polePositions[i + 4]]);
  }
  for (const [a, b] of festoonPairs) {
    const pts: THREE.Vector3[] = [];
    const segs = 12;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const p = new THREE.Vector3().lerpVectors(a, b, u);
      p.y -= Math.sin(u * Math.PI) * 1.45;
      pts.push(p);
      if (s > 0 && s < segs && s % 2 === 0) {
        const bulb = new THREE.Mesh(bulbSmallGeo, stringBulbMat);
        bulb.position.copy(p);
        bulb.position.y -= 0.14;
        group.add(bulb);
      }
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }

  const plazaLight = new THREE.PointLight('#ffdca0', 18, 55, 1.5);
  plazaLight.position.set(0, 10, 0);
  group.add(plazaLight);

  // Directional Signposts at Central Town Square hub
  const addSignpost = (x: number, z: number, rotY: number, label: string, arrow: string, accent: string) => {
    const sg = new THREE.Group();
    const gy = getWorldGroundHeight(x, z);
    sg.position.set(x, gy, z);
    sg.rotation.y = rotY;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 8), darkWoodMat);
    post.position.y = 1.8;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 1.15, 0.22),
      new THREE.MeshStandardMaterial({ map: createDirectionalSignTexture(label, arrow, accent), roughness: 0.45 })
    );
    board.position.y = 3.1;
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    sg.name = `Sign: ${label}`;
    sg.userData.studioBuiltinId = `env_sign_${slug}`;
    sg.add(post, board);
    group.add(sg);
    cityColliders.push({ x, z, halfW: 0.45, halfD: 0.45 });
  };
  addSignpost(-8.8, -14.2, 0, 'GRAND CINEMA', '↑', '#f5c451');
  addSignpost(14.5, -6.5, -Math.PI / 2, 'FAIRGROUND', '→', '#ff7b9c');
  addSignpost(8.8, 14.2, Math.PI, 'BOARDWALK', '↓', '#45d4d8');
  addSignpost(-14.5, 6.5, Math.PI / 2, 'HILLSIDE PARK', '←', '#7ce08c');

  // ── 5. Wide Glowing Boulevards & Ring Promenade ─────────────────────────────
  const addRoadSegment = (x1: number, z1: number, x2: number, z2: number, width: number, mat = roadMat) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const ang = Math.atan2(dx, dz);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, len), mat);
    slab.position.set(midX, 0.03, midZ);
    slab.rotation.y = ang;
    slab.receiveShadow = true;
    const curbL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, len), curbMat);
    curbL.position.set(midX - Math.cos(ang) * (width * 0.5 + 0.15), 0.06, midZ + Math.sin(ang) * (width * 0.5 + 0.15));
    curbL.rotation.y = ang;
    const curbR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, len), curbMat);
    curbR.position.set(midX + Math.cos(ang) * (width * 0.5 + 0.15), 0.06, midZ - Math.sin(ang) * (width * 0.5 + 0.15));
    curbR.rotation.y = ang;
    group.add(slab, curbL, curbR);
  };

  addRoadSegment(0, -24, 0, -68, 13.5); // North -> Cinema
  addRoadSegment(24, 0, 76, -10, 13.0); // East -> Fairground
  addRoadSegment(0, 24, 0, 114, 13.5); // South -> Boardwalk
  addRoadSegment(-24, 0, -72, -6, 12.5); // West -> Hillside Park foot

  // Scenic ring promenade segments connecting outer districts (upper half & sides)
  const ringSegs = 20;
  for (let i = 0; i < ringSegs; i++) {
    const a1 = (i / ringSegs) * Math.PI * 2;
    const a2 = ((i + 1) / ringSegs) * Math.PI * 2;
    const x1 = Math.cos(a1) * 94;
    const z1 = Math.sin(a1) * 94;
    const x2 = Math.cos(a2) * 94;
    const z2 = Math.sin(a2) * 94;
    // Skip southern ocean stretch & steep western hill top
    if (z1 > 102 && z2 > 102) continue;
    if (x1 < -70 && Math.abs(z1 + 12) < 42) continue;
    if (x2 < -70 && Math.abs(z2 + 12) < 42) continue;
    addRoadSegment(x1, z1, x2, z2, 6.2);
  }

  // ── 6. Grand Cinema District (North, (0, -104)) ─────────────────────────────
  const cinemaPlaza = new THREE.Mesh(new THREE.BoxGeometry(72, 0.16, 60), plazaMat);
  cinemaPlaza.position.set(0, 0.03, -76);
  cinemaPlaza.receiveShadow = true;
  group.add(cinemaPlaza);

  const cinemaBodyMat = new THREE.MeshStandardMaterial({ color: '#f0e2cc', roughness: 0.72 });
  const cinemaTrimMat = new THREE.MeshStandardMaterial({ color: '#8f2536', roughness: 0.55 });
  const cinemaSlateMat = new THREE.MeshStandardMaterial({ color: '#24293a', roughness: 0.62 });
  const neonPinkMat = new THREE.MeshStandardMaterial({ color: '#ff7ea8', emissive: '#ff4280', emissiveIntensity: 1.4, roughness: 0.2 });
  const neonGoldMat = new THREE.MeshStandardMaterial({ color: '#ffe078', emissive: '#f5b82e', emissiveIntensity: 1.5, roughness: 0.2 });
  registerEmissive(neonPinkMat, 0.35, 1.45, 2.0, 2.4);
  registerEmissive(neonGoldMat, 0.35, 1.45, 2.0, 2.4);

  // Main Art-Deco Cinema Hall grouped at (0, 0, -104) so rotating orbits its center cleanly
  const cinemaGroup = new THREE.Group();
  cinemaGroup.name = 'Grand Cinema';
  cinemaGroup.userData.studioBuiltinId = 'env_grand_cinema';
  cinemaGroup.position.set(0, 0, -104);
  group.add(cinemaGroup);

  const cinemaMain = new THREE.Mesh(new THREE.BoxGeometry(48, 19.5, 24), cinemaBodyMat);
  cinemaMain.position.set(0, 9.75, 0);
  cinemaMain.castShadow = true;
  cinemaMain.receiveShadow = true;
  const cinemaCrown = new THREE.Mesh(new THREE.BoxGeometry(50, 2.2, 25.5), cinemaSlateMat);
  cinemaCrown.position.set(0, 20.4, 0);
  const cinemaTower = new THREE.Mesh(new THREE.BoxGeometry(24, 5.4, 14), cinemaTrimMat);
  cinemaTower.position.set(0, 23.6, 0.5);
  const cinemaGoldCap = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.7, 15), goldMat);
  cinemaGoldCap.position.set(0, 26.4, 0.5);
  cinemaGroup.add(cinemaMain, cinemaCrown, cinemaTower, cinemaGoldCap);

  // Pilaster columns flanking front facade
  for (const px of [-21, -13, 13, 21]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.8, 19.5, 1.4), cinemaTrimMat);
    pil.position.set(px, 9.75, 12.2);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 17.5, 0.25), neonGoldMat);
    strip.position.set(px, 9.75, 13.0);
    cinemaGroup.add(pil, strip);
  }

  // Grand projecting Neon Marquee canopy
  const marqueeRoof = new THREE.Mesh(new THREE.BoxGeometry(24, 2.6, 7.6), cinemaSlateMat);
  marqueeRoof.position.set(0, 4.9, 15.0);
  const marqueeTrim = new THREE.Mesh(new THREE.BoxGeometry(24.5, 0.38, 8.0), neonGoldMat);
  marqueeTrim.position.set(0, 6.25, 15.0);
  const marqueeSignTex = createMarqueeSignTexture('MINGLE CINEMA', 'LIVE SYNCED SCREENINGS', '#261422', '#e8b84b', '#ff6d9a', maxAniso);
  const marqueeFront = new THREE.Mesh(
    new THREE.PlaneGeometry(22.5, 2.3),
    new THREE.MeshBasicMaterial({ map: marqueeSignTex })
  );
  marqueeFront.position.set(0, 4.9, 18.86);
  cinemaGroup.add(marqueeRoof, marqueeTrim, marqueeFront);

  // Chasing marquee bulbs along canopy underside edge
  const cinemaBulbs: THREE.Mesh[] = [];
  for (let i = -10; i <= 10; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), neonGoldMat);
    b.position.set(i * 1.1, 3.55, 18.6);
    cinemaGroup.add(b);
    cinemaBulbs.push(b);
  }

  // Monumental Outdoor Big-Screen mounted prominently above the marquee (wired to synced CinemaState!)
  const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(20.8, 11.8, 0.9), cinemaSlateMat);
  screenFrame.position.set(0, 12.6, 12.1);
  const screenGlowTrim = new THREE.Mesh(new THREE.BoxGeometry(21.2, 12.2, 0.2), neonPinkMat);
  screenGlowTrim.position.set(0, 12.6, 11.85);
  const cinemaScreenCanvas = document.createElement('canvas');
  cinemaScreenCanvas.width = 1024;
  cinemaScreenCanvas.height = 576;
  drawCinemaScreenIdle(cinemaScreenCanvas, null);
  const cinemaScreenTexture = new THREE.CanvasTexture(cinemaScreenCanvas);
  cinemaScreenTexture.colorSpace = THREE.SRGBColorSpace;
  cinemaScreenTexture.anisotropy = Math.min(8, maxAniso);
  const cinemaScreenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(19.6, 11.0),
    new THREE.MeshBasicMaterial({ map: cinemaScreenTexture })
  );
  cinemaScreenMesh.position.set(0, 12.6, 12.62);
  cinemaGroup.add(screenFrame, screenGlowTrim, cinemaScreenMesh);

  // Lobby Double Glass Doors (clickable & press E to open synced Cinema Room)
  const doorGroup = new THREE.Group();
  const doorGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffe5a3',
    emissive: '#ffbc5e',
    emissiveIntensity: 1.0,
    roughness: 0.2,
    metalness: 0.3,
  });
  registerEmissive(doorGlowMat, 0.35, 1.0, 1.3, 1.6);
  const doorBacking = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.8, 0.5), doorGlowMat);
  doorBacking.position.set(0, 1.9, 12.05);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(9.4, 4.2, 0.4), goldMat);
  doorFrame.position.set(0, 2.1, 11.9);
  doorGroup.add(doorFrame, doorBacking);
  cinemaGroup.add(doorGroup);

  // Ticket booth & sweeping red carpet
  const carpetGroup = new THREE.Group();
  carpetGroup.name = 'Cinema Red Carpet';
  carpetGroup.userData.studioBuiltinId = 'env_cinema_carpet';
  carpetGroup.position.set(0, 0, -77.5);
  const carpet = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 0.08, 28),
    new THREE.MeshStandardMaterial({ color: '#9c1f35', roughness: 0.88 })
  );
  carpet.position.set(0, 0.13, 0);
  carpet.receiveShadow = true;
  carpetGroup.add(carpet);
  for (const sx of [-4.9, 4.9]) {
    for (let z = -66; z >= -86; z -= 5) {
      const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.15, 8), goldMat);
      stanchion.position.set(sx, 0.65, z + 77.5);
      carpetGroup.add(stanchion);
    }
  }
  group.add(carpetGroup);

  const ticketGroup = new THREE.Group();
  ticketGroup.name = 'Cinema Ticket Booth';
  ticketGroup.userData.studioBuiltinId = 'env_ticket_booth';
  ticketGroup.position.set(-14.5, 0, -83);
  const ticketBooth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 2.8), cinemaTrimMat);
  ticketBooth.position.set(0, 1.5, 0);
  const ticketRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.6, 4), goldMat);
  ticketRoof.rotation.y = Math.PI / 4;
  ticketRoof.position.set(0, 3.8, 0);
  ticketGroup.add(ticketBooth, ticketRoof);
  group.add(ticketGroup);
  cityColliders.push({ x: -14.5, z: -83, halfW: 1.9, halfD: 1.7 });
  cityColliders.push({ x: 0, z: -104, halfW: 24.4, halfD: 12.6 });

  const cinemaLight = new THREE.PointLight('#ff9b6b', 16, 48, 1.5);
  cinemaLight.position.set(0, 9, -81);
  group.add(cinemaLight);

  // ── 7. Amusement Park / Fairground District (East, (114, -10)) ──────────────
  const fairGround = new THREE.Mesh(
    new THREE.BoxGeometry(92, 0.16, 86),
    new THREE.MeshStandardMaterial({ map: fairStoneTex, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  );
  fairGround.position.set(118, 0.03, -10);
  fairGround.receiveShadow = true;
  group.add(fairGround);

  // Entry Arch Gate ("FAIRGROUND")
  const fairGateGroup = new THREE.Group();
  fairGateGroup.name = 'Fairground Gate';
  fairGateGroup.userData.studioBuiltinId = 'env_fairground_gate';
  fairGateGroup.position.set(74, 0, -10);
  const gateRed = new THREE.MeshStandardMaterial({ color: '#d9485f', roughness: 0.55 });
  const gateCream = new THREE.MeshStandardMaterial({ color: '#f7ebd4', roughness: 0.65 });
  for (const gz of [-9.5, 9.5]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.5, 2.6), gateRed);
    tower.position.set(0, 5.75, gz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.3, 3.2, 4), gateCream);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(0, 13.0, gz);
    fairGateGroup.add(tower, cap);
    cityColliders.push({ x: 74, z: -10 + gz, halfW: 1.6, halfD: 1.6 });
  }
  const gateBeamTex = createMarqueeSignTexture('FAIRGROUND', 'RIDES · GAMES · LIGHTS', '#3a1630', '#ffd166', '#5eead4', maxAniso);
  const gateBeam = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 3.6, 19.6),
    new THREE.MeshStandardMaterial({ map: gateBeamTex, roughness: 0.35, emissive: '#33122a', emissiveIntensity: 0.5 })
  );
  gateBeam.position.set(0, 9.6, 0);
  fairGateGroup.add(gateBeam);
  group.add(fairGateGroup);

  // ── Giant Slowly Rotating Ferris Wheel (138, -26) ───────────────────────────
  const fwGroup = new THREE.Group();
  fwGroup.name = 'Ferris Wheel';
  fwGroup.userData.studioBuiltinId = 'env_ferris_wheel';
  fwGroup.position.set(138, 0, -26);
  fwGroup.rotation.y = -Math.PI * 0.38; // Face toward Central Plaza & Fairground entrance
  group.add(fwGroup);

  const fwSteel = new THREE.MeshStandardMaterial({ color: '#e6ecf5', roughness: 0.32, metalness: 0.65 });
  const fwBase = new THREE.Mesh(new THREE.BoxGeometry(14, 0.7, 26), curbMat);
  fwBase.position.y = 0.35;
  fwGroup.add(fwBase);

  // Twin A-Frame supporting steel legs
  for (const sx of [-3.4, 3.4]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 29.5, 10), fwSteel);
      leg.position.set(sx, 13.4, sz * 6.5);
      leg.rotation.x = sz * 0.41;
      fwGroup.add(leg);
    }
  }
  cityColliders.push({ x: 138, z: -26, halfW: 6.5, halfD: 6.5 });

  const fwWheel = new THREE.Group();
  fwWheel.position.set(0, 26.5, 0);
  fwGroup.add(fwWheel);

  const wheelRadius = 21.0;
  const fwRimMat = new THREE.MeshStandardMaterial({ color: '#ff5d8f', emissive: '#ff3b7a', emissiveIntensity: 1.0, roughness: 0.3, metalness: 0.4 });
  registerEmissive(fwRimMat, 0.25, 1.05, 1.65, 2.2);
  const fwCyanMat = new THREE.MeshStandardMaterial({ color: '#5ce1e6', emissive: '#26c6da', emissiveIntensity: 1.1, roughness: 0.25 });
  registerEmissive(fwCyanMat, 0.25, 1.1, 1.7, 2.25);

  for (const rx of [-2.0, 2.0]) {
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius, 0.42, 10, 48), fwRimMat);
    outerRim.rotation.y = Math.PI / 2;
    outerRim.position.x = rx;
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius * 0.58, 0.26, 8, 36), fwCyanMat);
    innerRim.rotation.y = Math.PI / 2;
    innerRim.position.x = rx;
    fwWheel.add(outerRim, innerRim);
  }
  const hubAxle = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 8.2, 16), goldMat);
  hubAxle.rotation.z = Math.PI / 2;
  const hubStarL = new THREE.Mesh(new THREE.OctahedronGeometry(2.6), neonGoldMat);
  hubStarL.position.x = -4.2;
  const hubStarR = hubStarL.clone();
  hubStarR.position.x = 4.2;
  fwWheel.add(hubAxle, hubStarL, hubStarR);

  const cabinCount = 12;
  const cabinColors = ['#ff6b8b', '#ffd166', '#4ecdc4', '#7b8cff', '#ff9f68', '#a0e870'];
  const cabinPivots: THREE.Group[] = [];
  for (let i = 0; i < cabinCount; i++) {
    const ang = (i / cabinCount) * Math.PI * 2;
    const cy = Math.sin(ang) * wheelRadius;
    const cz = Math.cos(ang) * wheelRadius;

    // Spokes
    for (const sx of [-2.0, 2.0]) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, wheelRadius, 6), fwSteel);
      spoke.position.set(sx, cy * 0.5, cz * 0.5);
      spoke.rotation.x = Math.atan2(cz, cy);
      fwWheel.add(spoke);
    }

    // Glowing rim bulb
    const rBulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), i % 2 === 0 ? neonGoldMat : fwCyanMat);
    rBulb.position.set(-2.4, cy, cz);
    const rBulb2 = rBulb.clone();
    rBulb2.position.x = 2.4;
    fwWheel.add(rBulb, rBulb2);

    // Gondola / Cabin hanging level from cross-bar
    const pivot = new THREE.Group();
    pivot.position.set(0, cy, cz);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.1, 8), fwSteel);
    bar.rotation.z = Math.PI / 2;
    const cabMat = new THREE.MeshStandardMaterial({ color: cabinColors[i % cabinColors.length], roughness: 0.45, metalness: 0.2 });
    const cabBody = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.35, 2.0, 8), cabMat);
    cabBody.position.y = -2.0;
    const cabWindow = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.48, 0.72, 8), stringBulbMat);
    cabWindow.position.y = -1.75;
    const cabRoof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.9, 8), gateCream);
    cabRoof.position.y = -0.6;
    pivot.add(bar, cabBody, cabWindow, cabRoof);
    fwWheel.add(pivot);
    cabinPivots.push(pivot);
  }

  // ── Spinning Carousel (104, 12) ─────────────────────────────────────────────
  const carouselGroup = new THREE.Group();
  carouselGroup.name = 'Spinning Carousel';
  carouselGroup.userData.studioBuiltinId = 'env_carousel';
  carouselGroup.position.set(104, 0, 12);
  group.add(carouselGroup);

  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.2, 0.65, 24), gateCream);
  cBase.position.y = 0.325;
  cBase.receiveShadow = true;
  carouselGroup.add(cBase);
  cityColliders.push({ x: 104, z: 12, halfW: 9.8, halfD: 9.8 });

  const cSpinner = new THREE.Group();
  carouselGroup.add(cSpinner);

  const cDeck = new THREE.Mesh(new THREE.CylinderGeometry(9.0, 9.0, 0.25, 24), gateRed);
  cDeck.position.y = 0.72;
  const cCenterCol = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 7.6, 16), goldMat);
  cCenterCol.position.y = 4.5;
  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(10.2, 4.4, 16), new THREE.MeshStandardMaterial({ map: createAwningStripeTexture('#e04d66', '#fff2d8'), roughness: 0.65 }));
  cRoof.position.y = 9.8;
  const cTrim = new THREE.Mesh(new THREE.TorusGeometry(9.8, 0.32, 8, 24), neonGoldMat);
  cTrim.rotation.x = Math.PI / 2;
  cTrim.position.y = 7.7;
  const cFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.95), neonGoldMat);
  cFinial.position.y = 12.6;
  cSpinner.add(cDeck, cCenterCol, cRoof, cTrim, cFinial);

  const horsePalette = ['#fff6e8', '#7ac7f5', '#ff99b8', '#ffd166', '#95e1a3', '#c8a8ff', '#ffaa75', '#eef1f6'];
  const carouselHorses: { mesh: THREE.Group; phase: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const hr = 6.6;
    const hx = Math.cos(a) * hr;
    const hz = Math.sin(a) * hr;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 6.8, 8), goldMat);
    pole.position.set(hx, 4.2, hz);
    cSpinner.add(pole);

    const horse = new THREE.Group();
    horse.position.set(hx, 2.6, hz);
    horse.rotation.y = -a + Math.PI / 2;
    const hMat = new THREE.MeshStandardMaterial({ color: horsePalette[i], roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 2.0), hMat);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.15, 0.62), hMat);
    neck.position.set(0, 0.72, 0.72);
    neck.rotation.x = 0.25;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.95), hMat);
    head.position.set(0, 1.24, 1.05);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.22, 0.85), gateRed);
    saddle.position.y = 0.48;
    horse.add(body, neck, head, saddle);
    cSpinner.add(horse);
    carouselHorses.push({ mesh: horse, phase: (i / 8) * Math.PI * 2 });
  }

  // ── 6 Carnival Booths / Stalls with Striped Awnings ─────────────────────────
  const booths: { x: number; z: number; rot: number; c1: string; c2: string; label: string }[] = [
    { x: 92, z: -34, rot: 0, c1: '#e04f5f', c2: '#fff4df', label: 'RING TOSS' },
    { x: 108, z: -34, rot: 0, c1: '#3b82c4', c2: '#fff4df', label: 'BALLOONS' },
    { x: 146, z: 12, rot: -Math.PI / 2, c1: '#2ba89a', c2: '#ffe7b3', label: 'COTTON CANDY' },
    { x: 146, z: 26, rot: -Math.PI / 2, c1: '#e68c3a', c2: '#fff4df', label: 'POPCORN' },
    { x: 118, z: 30, rot: Math.PI, c1: '#8b5cc4', c2: '#fff4df', label: 'PLUSHIES' },
    { x: 100, z: 30, rot: Math.PI, c1: '#d94d78', c2: '#fff4df', label: 'LEMONADE' },
  ];
  for (const b of booths) {
    const bg = new THREE.Group();
    const bSlug = b.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    bg.name = `Booth: ${b.label}`;
    bg.userData.studioBuiltinId = `env_booth_${bSlug}`;
    bg.position.set(b.x, 0, b.z);
    bg.rotation.y = b.rot;
    const body = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.0, 5.2), new THREE.MeshStandardMaterial({ color: '#f2e3ce', roughness: 0.78 }));
    body.position.y = 2.0;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.35, 0.9), woodMat);
    counter.position.set(0, 1.15, 2.7);
    const interiorGlow = new THREE.Mesh(new THREE.BoxGeometry(7.8, 2.1, 0.3), lampBulbMat);
    interiorGlow.position.set(0, 2.7, 2.52);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(10.0, 0.35, 3.6),
      new THREE.MeshStandardMaterial({ map: createAwningStripeTexture(b.c1, b.c2), roughness: 0.65 })
    );
    awning.position.set(0, 4.1, 2.7);
    awning.rotation.x = 0.28;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.9, 5.6), new THREE.MeshStandardMaterial({ color: b.c1, roughness: 0.65 }));
    roof.position.y = 4.45;
    bg.add(body, counter, interiorGlow, awning, roof);
    group.add(bg);
    cityColliders.push({ x: b.x, z: b.z, halfW: b.rot === -Math.PI / 2 ? 3.2 : 5.0, halfD: b.rot === -Math.PI / 2 ? 5.0 : 3.2 });
  }

  // Colorful fairground overhead festival string lights
  const festColors = ['#ff6b8b', '#ffd166', '#4ecdc4', '#8ea8ff', '#ffa654'];
  const festSpanCoords: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(78, 9.5, -24), new THREE.Vector3(128, 9.5, -24)],
    [new THREE.Vector3(78, 9.5, -10), new THREE.Vector3(138, 9.5, -10)],
    [new THREE.Vector3(78, 9.5, 4), new THREE.Vector3(138, 9.5, 4)],
    [new THREE.Vector3(90, 9.5, -30), new THREE.Vector3(90, 9.5, 22)],
    [new THREE.Vector3(124, 9.5, -30), new THREE.Vector3(124, 9.5, 22)],
  ];
  const festBulbMats = festColors.map((hex) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.5, roughness: 0.2 });
    registerEmissive(m, 0.25, 1.35, 1.9, 2.35);
    return m;
  });
  festSpanCoords.forEach(([a, b], sIdx) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const p = new THREE.Vector3().lerpVectors(a, b, u);
      p.y -= Math.sin(u * Math.PI) * 1.6;
      pts.push(p);
      if (i > 0 && i < 16 && i % 2 === 0) {
        const fb = new THREE.Mesh(bulbSmallGeo, festBulbMats[(i + sIdx) % festBulbMats.length]);
        fb.position.set(p.x, p.y - 0.16, p.z);
        group.add(fb);
      }
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  });

  const fairLight = new THREE.PointLight('#ff9ac2', 22, 75, 1.5);
  fairLight.position.set(118, 18, -8);
  group.add(fairLight);

  // ── 8. Scenic Coastline, Wide Wooden Boardwalk & Grand Ocean Pier ───────────
  const boardwalkMat = new THREE.MeshStandardMaterial({ map: createBoardwalkWoodTexture(18, 2, maxAniso), roughness: 0.8 });
  const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(240, 0.55, 12.2), boardwalkMat);
  boardwalk.position.set(0, -0.04, 118);
  boardwalk.receiveShadow = true;
  group.add(boardwalk);

  // Grand Pier extending out over the ocean (0, 124) -> (0, 186)
  const pierDeckMat = new THREE.MeshStandardMaterial({ map: createBoardwalkWoodTexture(2, 10, maxAniso), roughness: 0.8 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.65, 66), pierDeckMat);
  pier.position.set(0, 0.16, 155);
  pier.receiveShadow = true;
  group.add(pier);

  // Support pilings beneath pier
  for (let z = 128; z <= 184; z += 14) {
    for (const sx of [-4.2, 4.2]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 5.2, 8), darkWoodMat);
      piling.position.set(sx, -2.1, z);
      group.add(piling);
    }
  }
  // Pier railings (leaving boardwalk mouth wide open)
  for (const sx of [-4.8, 4.8]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 56), gateCream);
    rail.position.set(sx, 1.55, 154);
    group.add(rail);
  }
  // End-of-pier Gazebo Lookout
  const pierGazeboGroup = new THREE.Group();
  pierGazeboGroup.name = 'Pier Gazebo';
  pierGazeboGroup.userData.studioBuiltinId = 'env_pier_gazebo';
  pierGazeboGroup.position.set(0, 0, 186);
  const pierDeckEnd = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 0.65, 16), pierDeckMat);
  pierDeckEnd.position.set(0, 0.16, 0);
  const pierRoof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 4.0, 8), new THREE.MeshStandardMaterial({ color: '#395566', roughness: 0.72 }));
  pierRoof.position.set(0, 6.2, 0);
  const pierLantern = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), stringBulbMat);
  pierLantern.position.set(0, 4.1, 0);
  pierGazeboGroup.add(pierDeckEnd, pierRoof, pierLantern);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 4.2, 8), gateCream);
    col.position.set(Math.cos(a) * 6.8, 2.5, Math.sin(a) * 6.8);
    pierGazeboGroup.add(col);
  }
  group.add(pierGazeboGroup);

  // Cheerful striped beach umbrellas along the sandy coastline
  const umbCoords: [number, number, string][] = [
    [-68, 128, '#ff758f'],
    [-52, 130, '#4ecdc4'],
    [-36, 129, '#ffd166'],
    [28, 129, '#5b9df9'],
    [46, 130, '#ff8a5b'],
    [64, 128, '#4ecdc4'],
    [82, 129, '#ff758f'],
  ];
  umbCoords.forEach(([ux, uz, uColor], idx) => {
    const ug = new THREE.Group();
    ug.name = `Beach Umbrella ${idx + 1}`;
    ug.userData.studioBuiltinId = `env_umbrella_${idx + 1}`;
    const gy = getWorldGroundHeight(ux, uz);
    ug.position.set(ux, gy, uz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8), gateCream);
    pole.position.y = 1.6;
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 1.05, 10),
      new THREE.MeshStandardMaterial({ map: createAwningStripeTexture(uColor, '#fff8eb'), roughness: 0.72 })
    );
    canopy.position.y = 3.2;
    ug.add(pole, canopy);
    group.add(ug);
  });

  // Shoreline ocean safety colliders (allow walking onto sandy shore & down the entire pier, block deep ocean)
  cityColliders.push({ x: -160, z: 158, halfW: 154.5, halfD: 25 });
  cityColliders.push({ x: 160, z: 158, halfW: 154.5, halfD: 25 });
  cityColliders.push({ x: 0, z: 204, halfW: 32, halfD: 12 });

  // ── 9. West Peaceful Hillside Park & Lantern Overlook (-118, -12) ───────────
  const hillTopY = 10.8;
  const hillGazeboGroup = new THREE.Group();
  hillGazeboGroup.name = 'Hillside Gazebo';
  hillGazeboGroup.userData.studioBuiltinId = 'env_hillside_gazebo';
  hillGazeboGroup.position.set(-118, hillTopY, -12);
  const hDeck = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.8, 0.45, 12), plazaMat);
  hDeck.position.set(0, -0.16, 0);
  hDeck.receiveShadow = true;
  const hGazeboRoof = new THREE.Mesh(new THREE.ConeGeometry(7.8, 3.6, 8), new THREE.MeshStandardMaterial({ color: '#3b4f4a', roughness: 0.78 }));
  hGazeboRoof.position.set(0, 5.6, 0);
  const hGazeboLantern = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), stringBulbMat);
  hGazeboLantern.position.set(0, 3.7, 0);
  hillGazeboGroup.add(hDeck, hGazeboRoof, hGazeboLantern);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.1, 8), darkWoodMat);
    col.position.set(Math.cos(a) * 6.2, 2.05, Math.sin(a) * 6.2);
    hillGazeboGroup.add(col);
  }
  group.add(hillGazeboGroup);
  const hillLight = new THREE.PointLight('#ffdca0', 14, 38, 1.5);
  hillLight.position.set(-118, hillTopY + 4.2, -12);
  group.add(hillLight);

  // Winding stone lanterns climbing up the tranquil hillside trail
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const lx = THREE.MathUtils.lerp(-70, -111, t);
    const lz = THREE.MathUtils.lerp(-5, -12, t) + Math.sin(t * Math.PI * 2) * 3.8;
    const side = i % 2 === 0 ? 1 : -1;
    const px = lx;
    const pz = lz + side * 3.2;
    const py = getWorldGroundHeight(px, pz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.5, 6), curbMat);
    post.position.set(px, py + 0.75, pz);
    const lanternGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 0.45), stringBulbMat);
    lanternGlass.position.set(px, py + 1.65, pz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.4, 4), ironMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(px, py + 2.1, pz);
    group.add(post, lanternGlass, cap);
  }

  // ── 10. InstancedMesh Repeated World Assets (High FPS!) ─────────────────────
  const rng = mulberry32(99173);

  // (a) Stylized Trees (~320 oaks, pines & pink cherry blossoms across the 640m world)
  const treeCoords: { x: number; y: number; z: number; s: number; kind: 'oak' | 'pine' | 'blossom' }[] = [];
  for (let attempt = 0; attempt < 950 && treeCoords.length < 320; attempt++) {
    const x = (rng() - 0.5) * 480;
    const z = -265 + rng() * 380;
    if (isWalkwayOrDistrict(x, z)) continue;
    // Keep a pleasant ring clearance around Cinema building & Fairground
    if (Math.hypot(x, z + 104) < 34) continue;
    const y = getWorldGroundHeight(x, z);
    const kind =
      x < -68 && z < 45
        ? rng() < 0.45
          ? 'blossom'
          : 'pine'
        : z < -120 || Math.abs(x) > 165
          ? 'pine'
          : rng() < 0.22
            ? 'blossom'
            : rng() < 0.55
              ? 'oak'
              : 'pine';
    treeCoords.push({ x, y, z, s: 0.85 + rng() * 0.45, kind });
  }
  const trunksInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.32, 0.52, 4.4, 7),
    new THREE.MeshStandardMaterial({ color: '#5b3f2b', roughness: 0.92 }),
    treeCoords.length
  );
  const pineTrees = treeCoords.filter((t) => t.kind === 'pine');
  const roundTrees = treeCoords.filter((t) => t.kind !== 'pine');

  const pineInst1 = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.9, 6.2, 7),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }),
    Math.max(1, pineTrees.length)
  );
  const pineInst2 = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.1, 4.8, 7),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }),
    Math.max(1, pineTrees.length)
  );
  const roundInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(2.8, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
    Math.max(1, roundTrees.length)
  );

  treeCoords.forEach((tr, i) => {
    _pos.set(tr.x, tr.y + 2.0 * tr.s, tr.z);
    _euler.set(0, rng() * Math.PI * 2, 0);
    _quat.setFromEuler(_euler);
    _scale.setScalar(tr.s);
    _mat4.compose(_pos, _quat, _scale);
    trunksInst.setMatrixAt(i, _mat4);
  });
  trunksInst.instanceMatrix.needsUpdate = true;
  trunksInst.computeBoundingSphere();

  pineTrees.forEach((tr, i) => {
    _euler.set(0, rng() * Math.PI * 2, 0);
    _quat.setFromEuler(_euler);
    _scale.setScalar(tr.s);
    _pos.set(tr.x, tr.y + 5.6 * tr.s, tr.z);
    _mat4.compose(_pos, _quat, _scale);
    pineInst1.setMatrixAt(i, _mat4);
    _pos.set(tr.x, tr.y + 8.6 * tr.s, tr.z);
    _mat4.compose(_pos, _quat, _scale);
    pineInst2.setMatrixAt(i, _mat4);
    _color.setHex(i % 2 === 0 ? 0x2f6343 : 0x245238).offsetHSL(0, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.06);
    pineInst1.setColorAt(i, _color);
    pineInst2.setColorAt(i, _color.clone().multiplyScalar(1.12));
  });
  pineInst1.instanceMatrix.needsUpdate = true;
  pineInst2.instanceMatrix.needsUpdate = true;
  if (pineInst1.instanceColor) pineInst1.instanceColor.needsUpdate = true;
  if (pineInst2.instanceColor) pineInst2.instanceColor.needsUpdate = true;
  pineInst1.computeBoundingSphere();
  pineInst2.computeBoundingSphere();

  roundTrees.forEach((tr, i) => {
    _euler.set(rng() * 0.2, rng() * Math.PI * 2, rng() * 0.2);
    _quat.setFromEuler(_euler);
    _scale.set(tr.s * (0.95 + rng() * 0.2), tr.s * 0.92, tr.s * (0.95 + rng() * 0.2));
    _pos.set(tr.x, tr.y + 5.2 * tr.s, tr.z);
    _mat4.compose(_pos, _quat, _scale);
    roundInst.setMatrixAt(i, _mat4);
    if (tr.kind === 'blossom') {
      _color.setHex(i % 2 === 0 ? 0xf2a7c3 : 0xffbfd5);
    } else {
      _color.setHex(i % 3 === 0 ? 0x45804f : i % 3 === 1 ? 0x5c9452 : 0x3a6e44);
    }
    roundInst.setColorAt(i, _color);
  });
  roundInst.instanceMatrix.needsUpdate = true;
  if (roundInst.instanceColor) roundInst.instanceColor.needsUpdate = true;
  roundInst.computeBoundingSphere();
  group.add(trunksInst, pineInst1, pineInst2, roundInst);

  // (b) Instanced Glowing Streetlamps & Soft Ground Light Pools along boulevards, boardwalk & ring
  const lampCoords: { x: number; z: number }[] = [];
  for (let z = -32; z >= -72; z -= 14) {
    lampCoords.push({ x: -8.2, z }, { x: 8.2, z });
  }
  for (let z = 32; z <= 106; z += 15) {
    lampCoords.push({ x: -8.2, z }, { x: 8.2, z });
  }
  for (let x = 32; x <= 68; x += 14) {
    const zc = -((x - 26) / 52) * 10;
    lampCoords.push({ x, z: zc - 8.2 }, { x, z: zc + 8.2 });
  }
  for (let x = -32; x <= -68; x -= 14) {
    const zc = -((-x - 26) / 48) * 6;
    lampCoords.push({ x, z: zc - 8.0 }, { x, z: zc + 8.0 });
  }
  for (let x = -112; x <= 112; x += 22) {
    if (Math.abs(x) < 12) continue;
    lampCoords.push({ x, z: 113.2 });
  }
  for (let z = 132; z <= 174; z += 18) {
    lampCoords.push({ x: -4.6, z }, { x: 4.6, z });
  }

  const lampPoleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.16, 4.9, 7), ironMat, lampCoords.length);
  const lampBulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6), lampBulbMat, lampCoords.length);
  const lampPoolInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.2, 5.2), groundPoolMat, lampCoords.length);

  lampCoords.forEach((lc, i) => {
    const gy = getWorldGroundHeight(lc.x, lc.z);
    _quat.identity();
    _scale.setScalar(1);
    _pos.set(lc.x, gy + 2.45, lc.z);
    _mat4.compose(_pos, _quat, _scale);
    lampPoleInst.setMatrixAt(i, _mat4);
    _pos.set(lc.x, gy + 5.05, lc.z);
    _mat4.compose(_pos, _quat, _scale);
    lampBulbInst.setMatrixAt(i, _mat4);
    _euler.set(-Math.PI / 2, 0, 0);
    _quat.setFromEuler(_euler);
    _pos.set(lc.x, gy + 0.12, lc.z);
    _mat4.compose(_pos, _quat, _scale);
    lampPoolInst.setMatrixAt(i, _mat4);
  });
  lampPoleInst.instanceMatrix.needsUpdate = true;
  lampBulbInst.instanceMatrix.needsUpdate = true;
  lampPoolInst.instanceMatrix.needsUpdate = true;
  lampPoleInst.computeBoundingSphere();
  lampBulbInst.computeBoundingSphere();
  lampPoolInst.computeBoundingSphere();
  group.add(lampPoleInst, lampBulbInst, lampPoolInst);

  // (c) Instanced Scenic Boulders & Rocks along coastline & hillsides
  const rockCoords: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
  for (let i = 0; i < 85; i++) {
    const onShore = i < 36;
    const x = onShore ? (rng() - 0.5) * 280 : -210 + rng() * 420;
    const z = onShore ? getWorldShoreZ(x) - 4 + rng() * 9 : -240 + rng() * 340;
    if (isWalkwayOrDistrict(x, z) && !onShore) continue;
    if (Math.abs(x) < 12 && z > 110) continue; // Keep pier clear
    const y = getWorldGroundHeight(x, z);
    rockCoords.push({ x, y, z, sx: 1.0 + rng() * 2.4, sy: 0.65 + rng() * 1.3, sz: 1.0 + rng() * 2.1 });
  }
  const rockInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.1, 0),
    new THREE.MeshStandardMaterial({ color: '#7a7c82', roughness: 0.92 }),
    rockCoords.length
  );
  rockCoords.forEach((rk, i) => {
    _euler.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    _quat.setFromEuler(_euler);
    _scale.set(rk.sx, rk.sy, rk.sz);
    _pos.set(rk.x, rk.y + rk.sy * 0.3, rk.z);
    _mat4.compose(_pos, _quat, _scale);
    rockInst.setMatrixAt(i, _mat4);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // (d) Instanced decorative avenue benches
  const benchPositions: { x: number; z: number; rot: number }[] = [];
  for (const x of [-58, -34, 34, 58]) benchPositions.push({ x, z: 114.6, rot: Math.PI });
  for (const z of [-44, -64]) benchPositions.push({ x: -8.6, z, rot: Math.PI / 2 }, { x: 8.6, z, rot: -Math.PI / 2 });
  for (const z of [44, 72, 96]) benchPositions.push({ x: -8.6, z, rot: Math.PI / 2 }, { x: 8.6, z, rot: -Math.PI / 2 });
  const benchInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.52, 0.78), woodMat, benchPositions.length);
  benchPositions.forEach((bp, i) => {
    const gy = getWorldGroundHeight(bp.x, bp.z);
    _euler.set(0, bp.rot, 0);
    _quat.setFromEuler(_euler);
    _scale.setScalar(1);
    _pos.set(bp.x, gy + 0.36, bp.z);
    _mat4.compose(_pos, _quat, _scale);
    benchInst.setMatrixAt(i, _mat4);
  });
  benchInst.instanceMatrix.needsUpdate = true;
  benchInst.computeBoundingSphere();
  group.add(benchInst);

  // (e) GPU Wind-Sway Instanced Foliage (grass tufts, organic shrubs & wildflowers)
  const instancedFoliage = createInstancedFoliageSystem({
    getHeight: getWorldGroundHeight,
    isBlocked: isWalkwayOrDistrict,
    spread: 138,
    grassCount: 950,
    shrubCount: 210,
    flowerCount: 340,
    seed: 9021,
  });
  group.add(instancedFoliage.group);

  // ── 11. Dynamic Mood Updater & Per-Frame Animation Loop ─────────────────────
  const updateMood = (nextMood: LightingMood) => {
    for (const target of emissiveTargets) {
      target.mat.emissiveIntensity =
        nextMood === 'day'
          ? target.day
          : nextMood === 'sunset'
            ? target.sunset
            : nextMood === 'twilight'
              ? target.twilight
              : target.night;
    }
    const poolAlpha = nextMood === 'day' ? 0.02 : nextMood === 'sunset' ? 0.09 : nextMood === 'twilight' ? 0.12 : 0.15;
    for (const pm of poolMaterials) pm.opacity = poolAlpha;
    starsMaterial.opacity = nextMood === 'night' ? 0.96 : nextMood === 'twilight' ? 0.55 : 0.0;
  };
  updateMood(mood);

  const onTick = (t: number) => {
    instancedFoliage.update(t);

    // 1. Giant Ferris Wheel slow majestic rotation + keep all 12 cabins level
    const wheelAngle = t * 0.14;
    fwWheel.rotation.x = wheelAngle;
    for (let i = 0; i < cabinPivots.length; i++) {
      cabinPivots[i].rotation.x = -wheelAngle;
    }

    // 2. Carousel spin + gentle horse bobbing
    cSpinner.rotation.y = t * 0.52;
    for (let i = 0; i < carouselHorses.length; i++) {
      const ch = carouselHorses[i];
      ch.mesh.position.y = 2.6 + Math.sin(t * 2.8 + ch.phase) * 0.46;
    }

    // 3. Cinema neon marquee gentle bulb chase shimmer
    const chase = Math.floor(t * 5) % cinemaBulbs.length;
    for (let i = 0; i < cinemaBulbs.length; i++) {
      const dist = Math.abs(i - chase);
      const s = dist === 0 || dist === 1 ? 1.28 : 0.92;
      cinemaBulbs[i].scale.setScalar(s);
    }
  };

  const updateCinemaBanner = (state: CinemaState | null) => {
    drawCinemaScreenIdle(cinemaScreenCanvas, state);
    cinemaScreenTexture.needsUpdate = true;
  };

  return {
    group,
    oceanMaterials,
    skyMaterial,
    starsMaterial,
    emissiveTargets,
    poolMaterials,
    flickerLights,
    cityColliders,
    fountainDrops,
    cinemaDoorMesh: doorGroup,
    cinemaScreenMesh,
    cinemaScreenCanvas,
    cinemaScreenTexture,
    groundHeightAt: getWorldGroundHeight,
    onTick,
    updateMood,
    updateCinemaBanner,
  };
}
