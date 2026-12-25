import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { LightingMood, RoomTheme } from '../types.ts';

/**
 * Mingle Unified 3D Graphics Standard
 * -----------------------------------
 * Every 3D object in this app (built-in rooms, Mingle World, props, World Studio
 * prefabs, avatars, and future objects) passes through this module to ensure:
 *   1. Bevel + subdivision geometry
 *   2. Procedural modeling helpers & micro-detail
 *   3. Calibrated PBR materials (with cached procedural normal/roughness maps)
 *   4. Physical glass transmission (with safe software-WebGL fallback)
 *   5. HDR emissive lighting tuned for bloom
 *   6. Soft PCF shadows (radius + bias + selective cast/receive)
 *   7. Mood-reactive atmospheric particle system
 *   8. Post-processing: UnrealBloomPass + cinematic Color Grading + OutputPass
 *
 * Node.js v22 strip-only TS safe (no enum, namespace, or parameter properties).
 */

export type PBRSurfaceKind = 'stone' | 'wood' | 'metal' | 'fabric' | 'foliage' | 'plaster';

export interface UpgradeOptions {
  isSoftwareGl: boolean;
  maxAniso?: number;
  skipObjects?: Set<THREE.Object3D>;
  upgradeGeometry?: boolean;
  upgradeMaterials?: boolean;
  enableShadows?: boolean;
  isAvatar?: boolean;
}

export interface MoodPostConfig {
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  lift: [number, number, number];
  gamma: [number, number, number];
  gain: [number, number, number];
  saturation: number;
  contrast: number;
  vignette: number;
  particleColorA: string;
  particleColorB: string;
  particleOpacity: number;
  particleSize: number;
  particleRise: number;
}

export interface PostProcessPipeline {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  gradePass: ShaderPass;
  outputPass: OutputPass;
  render: () => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  applyMood: (mood: LightingMood, theme: RoomTheme) => void;
  dispose: () => void;
}

export interface SceneParticleSystem {
  points: THREE.Points;
  update: (timeSec: number, dt: number) => void;
  applyMood: (mood: LightingMood, theme: RoomTheme) => void;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// 1. Software WebGL detection (single shared probe)
// ---------------------------------------------------------------------------

let cachedIsSoftwareGl: boolean | null = null;

export function detectSoftwareGl(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  if (typeof document === 'undefined') {
    cachedIsSoftwareGl = true;
    return true;
  }
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) {
      cachedIsSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedIsSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    cachedIsSoftwareGl = true;
  }
  return cachedIsSoftwareGl;
}

// ---------------------------------------------------------------------------
// 2. Mood presets for Bloom + Color Grading + Particles
// ---------------------------------------------------------------------------

export function getMoodPostConfig(mood: LightingMood, theme: RoomTheme): MoodPostConfig {
  const isArcade = theme === 'arcade';
  const isNightLike = mood === 'night' || mood === 'twilight' || isArcade;

  // Ultra-subtle/zero bloom so scenes stay crisp, deep, and never wash out white.
  // Color grading runs after OutputPass in perceptual sRGB [0, 1] space.
  if (mood === 'day') {
    return {
      bloomStrength: 0.0,
      bloomRadius: 0.18,
      bloomThreshold: 0.99,
      lift: [-0.004, -0.002, 0.0],
      gamma: [0.95, 0.95, 0.95],
      gain: [0.94, 0.94, 0.93],
      saturation: 1.1,
      contrast: 1.08,
      vignette: 0.1,
      particleColorA: '#fff3c4',
      particleColorB: '#d9f2ff',
      particleOpacity: 0.28,
      particleSize: theme === 'world' ? 0.34 : 0.11,
      particleRise: 0.24,
    };
  }
  if (mood === 'sunset') {
    return {
      bloomStrength: 0.02,
      bloomRadius: 0.2,
      bloomThreshold: 0.98,
      lift: [-0.008, -0.008, 0.004],
      gamma: [0.94, 0.93, 0.92],
      gain: [0.95, 0.92, 0.89],
      saturation: 1.12,
      contrast: 1.08,
      vignette: 0.14,
      particleColorA: '#ffd08a',
      particleColorB: '#ff96a8',
      particleOpacity: 0.38,
      particleSize: theme === 'world' ? 0.38 : 0.13,
      particleRise: 0.32,
    };
  }
  if (mood === 'night') {
    return {
      bloomStrength: 0.04,
      bloomRadius: 0.24,
      bloomThreshold: 0.96,
      lift: [-0.012, -0.01, 0.006],
      gamma: [0.92, 0.92, 0.94],
      gain: [0.9, 0.91, 0.96],
      saturation: 1.1,
      contrast: 1.1,
      vignette: 0.18,
      particleColorA: '#ffe599',
      particleColorB: '#7ad7ff',
      particleOpacity: 0.56,
      particleSize: theme === 'world' ? 0.42 : 0.14,
      particleRise: 0.38,
    };
  }
  // twilight (default)
  return {
    bloomStrength: isArcade ? 0.045 : 0.03,
    bloomRadius: 0.22,
    bloomThreshold: isNightLike ? 0.96 : 0.98,
    lift: [-0.01, -0.008, 0.006],
    gamma: [0.93, 0.93, 0.94],
    gain: isArcade ? [0.92, 0.92, 0.96] : [0.93, 0.92, 0.91],
    saturation: isArcade ? 1.12 : 1.09,
    contrast: 1.09,
    vignette: 0.16,
    particleColorA: isArcade ? '#70e0ff' : '#ffd88f',
    particleColorB: isArcade ? '#c792ff' : '#9edbff',
    particleOpacity: 0.44,
    particleSize: theme === 'world' ? 0.38 : 0.13,
    particleRise: 0.3,
  };
}

// ---------------------------------------------------------------------------
// 3. Procedural PBR Normal + Roughness + Particle Texture Cache
// ---------------------------------------------------------------------------

interface PBRMapPair {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const pbrMapCache = new Map<PBRSurfaceKind, PBRMapPair>();
let sharedParticleTex: THREE.CanvasTexture | null = null;

function hash2d(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function buildHeightField(size: number, kind: PBRSurfaceKind): Float32Array {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let val = 0.5;
      if (kind === 'wood') {
        const ring = Math.sin((u * 10 + Math.sin(v * Math.PI * 2) * 0.4) * Math.PI * 2) * 0.5 + 0.5;
        const grain = hash2d(Math.floor(x * 0.5), y, 1) * 0.18;
        val = ring * 0.45 + grain + 0.25;
      } else if (kind === 'metal') {
        const brushed = hash2d(x, Math.floor(y * 0.15), 2) * 0.22;
        const fine = Math.sin(u * Math.PI * 32) * 0.08 + 0.5;
        val = brushed * 0.55 + fine * 0.45;
      } else if (kind === 'fabric') {
        const warp = Math.sin(u * Math.PI * 48) * 0.5 + 0.5;
        const weft = Math.sin(v * Math.PI * 48) * 0.5 + 0.5;
        val = (warp * weft) * 0.55 + hash2d(x, y, 3) * 0.12 + 0.2;
      } else if (kind === 'stone') {
        const n1 = Math.sin(u * Math.PI * 8 + Math.cos(v * Math.PI * 6)) * 0.18;
        const n2 = hash2d(Math.floor(x / 2), Math.floor(y / 2), 4) * 0.35;
        const n3 = hash2d(x, y, 5) * 0.18;
        val = Math.min(1, Math.max(0, 0.38 + n1 + n2 + n3));
      } else if (kind === 'foliage') {
        const cell = Math.sin(u * Math.PI * 12) * Math.cos(v * Math.PI * 12) * 0.25 + 0.5;
        val = cell * 0.6 + hash2d(x, y, 6) * 0.28;
      } else {
        // plaster
        const n1 = hash2d(Math.floor(x / 3), Math.floor(y / 3), 7) * 0.22;
        const n2 = hash2d(x, y, 8) * 0.12;
        val = 0.45 + n1 + n2;
      }
      h[y * size + x] = val;
    }
  }
  return h;
}

export function getProceduralPBRMaps(kind: PBRSurfaceKind): PBRMapPair {
  const existing = pbrMapCache.get(kind);
  if (existing) return existing;

  const size = 128;
  const height = buildHeightField(size, kind);
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const strength =
    kind === 'stone' ? 2.6 : kind === 'wood' ? 1.8 : kind === 'fabric' ? 2.0 : kind === 'metal' ? 0.9 : 1.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;
      const hL = height[y * size + ((x - 1 + size) % size)];
      const hR = height[y * size + ((x + 1) % size)];
      const hD = height[((y - 1 + size) % size) * size + x];
      const hU = height[((y + 1) % size) * size + x];
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      nImg.data[p] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;

      // Subtle roughness variation centered near 0.85–1.0 so multiplying by mat.roughness preserves intended finish
      const rv = Math.round((0.82 + height[idx] * 0.24) * 255);
      rImg.data[p] = rv;
      rImg.data[p + 1] = rv;
      rImg.data[p + 2] = rv;
      rImg.data[p + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 2);
  normalMap.colorSpace = THREE.NoColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const pair = { normalMap, roughnessMap };
  pbrMapCache.set(kind, pair);
  return pair;
}

export function getParticleGlowTexture(): THREE.CanvasTexture {
  if (sharedParticleTex) return sharedParticleTex;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedParticleTex = tex;
  return tex;
}

// ---------------------------------------------------------------------------
// 4. Procedural Modeling: Bevel + Subdivision Geometry Builders
// ---------------------------------------------------------------------------

export function createBeveledBox(
  width: number,
  height: number,
  depth: number,
  segments = 3,
  radiusRatio = 0.085
): RoundedBoxGeometry {
  const minDim = Math.min(width, height, depth);
  const radius = Math.max(0.004, Math.min(minDim * 0.42, minDim * radiusRatio));
  const geo = new RoundedBoxGeometry(width, height, depth, segments, radius);
  geo.userData.mingleUpgraded = true;
  return geo;
}

export function createBeveledExtrude(
  shape: THREE.Shape,
  depth: number,
  bevelSize = 0.03,
  bevelThickness = 0.03,
  bevelSegments = 3,
  curveSegments = 16
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    steps: 2,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments,
  });
  geo.center();
  geo.computeVertexNormals();
  geo.userData.mingleUpgraded = true;
  return geo;
}

export function createSubdividedCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 24,
  heightSegments = 2,
  openEnded = false
): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(
    radiusTop,
    radiusBottom,
    height,
    Math.max(radialSegments, 24),
    Math.max(heightSegments, 2),
    openEnded
  );
  geo.userData.mingleUpgraded = true;
  return geo;
}

export function createSubdividedCone(
  radius: number,
  height: number,
  radialSegments = 24,
  heightSegments = 2
): THREE.ConeGeometry {
  const geo = new THREE.ConeGeometry(radius, height, Math.max(radialSegments, 24), Math.max(heightSegments, 2));
  geo.userData.mingleUpgraded = true;
  return geo;
}

export function createSubdividedSphere(
  radius: number,
  widthSegments = 28,
  heightSegments = 20
): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(radius, Math.max(widthSegments, 24), Math.max(heightSegments, 18));
  geo.userData.mingleUpgraded = true;
  return geo;
}

/**
 * Factory helpers for reusable PBR, Glass Transmission, and HDR Emissive materials.
 * Use these whenever building future 3D objects in Mingle.
 */
export function makePBRMaterial(opts: {
  color: string | number;
  roughness?: number;
  metalness?: number;
  kind?: PBRSurfaceKind;
  clearcoat?: number;
  sheen?: number;
  envMapIntensity?: number;
  normalStrength?: number;
}): THREE.MeshPhysicalMaterial {
  const kind = opts.kind ?? (opts.metalness && opts.metalness > 0.5 ? 'metal' : 'plaster');
  const maps = getProceduralPBRMaps(kind);
  const ns = opts.normalStrength ?? (kind === 'metal' ? 0.14 : kind === 'stone' ? 0.28 : 0.2);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.color),
    roughness: opts.roughness ?? 0.68,
    metalness: opts.metalness ?? 0.08,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(ns, ns),
    roughnessMap: maps.roughnessMap,
    clearcoat: opts.clearcoat ?? (kind === 'metal' ? 0.25 : 0.06),
    clearcoatRoughness: kind === 'metal' ? 0.22 : 0.48,
    sheen: opts.sheen ?? (kind === 'fabric' ? 0.35 : 0),
    sheenRoughness: 0.65,
    anisotropy: kind === 'metal' ? 0.45 : 0,
    envMapIntensity: opts.envMapIntensity ?? (kind === 'metal' ? 1.25 : 0.95),
  });
  mat.userData.minglePbrUpgraded = true;
  return mat;
}

export function makeGlassMaterial(opts: {
  color?: string | number;
  tint?: string | number;
  roughness?: number;
  ior?: number;
  thickness?: number;
  transmission?: number;
  isSoftwareGl?: boolean;
  doubleSide?: boolean;
}): THREE.MeshPhysicalMaterial {
  const sw = opts.isSoftwareGl ?? detectSoftwareGl();
  const trans = opts.transmission ?? 0.88;
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.color ?? '#e8f6ff'),
    roughness: opts.roughness ?? 0.06,
    metalness: 0.0,
    transmission: sw ? 0 : trans,
    transparent: true,
    opacity: sw ? 0.38 : 1.0,
    ior: opts.ior ?? 1.52,
    thickness: opts.thickness ?? 0.45,
    attenuationColor: new THREE.Color(opts.tint ?? '#9ad8ff'),
    attenuationDistance: 2.8,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.35,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: false,
  });
  mat.userData.minglePbrUpgraded = true;
  mat.userData.mingleGlass = true;
  return mat;
}

export function makeEmissiveMaterial(opts: {
  color: string | number;
  emissive?: string | number;
  intensity?: number;
  roughness?: number;
  metalness?: number;
  transmission?: number;
  isSoftwareGl?: boolean;
}): THREE.MeshPhysicalMaterial {
  const sw = opts.isSoftwareGl ?? detectSoftwareGl();
  const base = new THREE.Color(opts.color);
  const em = new THREE.Color(opts.emissive ?? opts.color);
  const mat = new THREE.MeshPhysicalMaterial({
    color: base,
    emissive: em,
    emissiveIntensity: opts.intensity ?? 1.55,
    roughness: opts.roughness ?? 0.22,
    metalness: opts.metalness ?? 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
    transmission: sw ? 0 : opts.transmission ?? 0,
    transparent: (opts.transmission ?? 0) > 0 && sw,
    opacity: (opts.transmission ?? 0) > 0 && sw ? 0.85 : 1,
    envMapIntensity: 1.1,
  });
  mat.userData.minglePbrUpgraded = true;
  return mat;
}

// ---------------------------------------------------------------------------
// 5. Automatic Scene / Object3D Upgrade Pass (All 8 Techniques!)
// ---------------------------------------------------------------------------

const GLASS_HINT_RE = /glass|window|pane|visor|lens|crystal|diamond|gem|dome|globe|jar|aquarium|bubble|glassware/i;
const EMISSIVE_HINT_RE = /bulb|lamp|lantern|neon|flame|fire|glow|beacon|star|marque|bulb|fairy|spark|ember|light/i;
const SKIP_GEOM_RE = /ground|terrain|floor|slab|carpet|rug|sign|screen|banner|label|shadow|decal|water|ocean|sky|mist|cheek|mouth|ring/i;

function isFlatOrTexturedPlate(mesh: THREE.Mesh, geo: THREE.BufferGeometry): boolean {
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (mat && 'map' in mat && (mat as THREE.MeshStandardMaterial).map) {
    // Keep readable signs/screens/rugs un-warped if thin
    const name = `${mesh.name} ${mesh.parent?.name ?? ''}`;
    if (SKIP_GEOM_RE.test(name)) return true;
  }
  const p = (geo as unknown as { parameters?: Record<string, number> }).parameters;
  if (geo.type === 'BoxGeometry' && p) {
    const w = p.width ?? 1;
    const h = p.height ?? 1;
    const d = p.depth ?? 1;
    const maxDim = Math.max(w, h, d);
    const minDim = Math.min(w, h, d);
    // Skip giant flat ground/floor slabs & ultra-thin decals/signs
    if (maxDim > 70 && minDim < 2.2) return true;
    if (minDim < 0.025) return true;
  }
  return false;
}

function tryUpgradeGeometry(mesh: THREE.Mesh, geo: THREE.BufferGeometry, isAvatar: boolean): THREE.BufferGeometry | null {
  if (geo.userData?.mingleUpgraded) return null;
  if (geo.morphAttributes?.position && geo.morphAttributes.position.length > 0) return null;
  if (isFlatOrTexturedPlate(mesh, geo)) return null;

  const p = (geo as unknown as { parameters?: Record<string, number | boolean> }).parameters;
  if (!p) return null;

  if (geo.type === 'BoxGeometry') {
    const w = Number(p.width ?? 1);
    const h = Number(p.height ?? 1);
    const d = Number(p.depth ?? 1);
    const minDim = Math.min(w, h, d);
    const segs = isAvatar ? 3 : 2;
    const rad = Math.max(0.004, Math.min(minDim * 0.24, minDim * 0.095));
    const upgraded = new RoundedBoxGeometry(w, h, d, segs, rad);
    upgraded.userData.mingleUpgraded = true;
    return upgraded;
  }

  if (geo.type === 'CylinderGeometry') {
    const rSegs = Number(p.radialSegments ?? 8);
    if (rSegs >= 22) return null;
    const upgraded = new THREE.CylinderGeometry(
      Number(p.radiusTop ?? 1),
      Number(p.radiusBottom ?? 1),
      Number(p.height ?? 1),
      Math.max(20, rSegs * 2),
      Math.max(2, Number(p.heightSegments ?? 1)),
      Boolean(p.openEnded ?? false),
      Number(p.thetaStart ?? 0),
      Number(p.thetaLength ?? Math.PI * 2)
    );
    upgraded.userData.mingleUpgraded = true;
    return upgraded;
  }

  if (geo.type === 'ConeGeometry') {
    const rSegs = Number(p.radialSegments ?? 8);
    if (rSegs >= 20) return null;
    const upgraded = new THREE.ConeGeometry(
      Number(p.radius ?? 1),
      Number(p.height ?? 1),
      Math.max(18, rSegs * 2),
      Math.max(2, Number(p.heightSegments ?? 1)),
      Boolean(p.openEnded ?? false),
      Number(p.thetaStart ?? 0),
      Number(p.thetaLength ?? Math.PI * 2)
    );
    upgraded.userData.mingleUpgraded = true;
    return upgraded;
  }

  if (geo.type === 'TorusGeometry') {
    const rSegs = Number(p.radialSegments ?? 8);
    const tSegs = Number(p.tubularSegments ?? 16);
    if (rSegs >= 14 && tSegs >= 32) return null;
    const upgraded = new THREE.TorusGeometry(
      Number(p.radius ?? 1),
      Number(p.tube ?? 0.2),
      Math.max(14, rSegs),
      Math.max(32, tSegs),
      Number(p.arc ?? Math.PI * 2)
    );
    upgraded.userData.mingleUpgraded = true;
    return upgraded;
  }

  if (geo.type === 'SphereGeometry') {
    const wSegs = Number(p.widthSegments ?? 12);
    const hSegs = Number(p.heightSegments ?? 10);
    if (wSegs >= 24 && hSegs >= 16) return null;
    const upgraded = new THREE.SphereGeometry(
      Number(p.radius ?? 1),
      Math.max(24, wSegs),
      Math.max(18, hSegs),
      Number(p.phiStart ?? 0),
      Number(p.phiLength ?? Math.PI * 2),
      Number(p.thetaStart ?? 0),
      Number(p.thetaLength ?? Math.PI)
    );
    upgraded.userData.mingleUpgraded = true;
    return upgraded;
  }

  if (geo.type === 'CapsuleGeometry') {
    const cSegs = Number(p.capSegments ?? 4);
    const rSegs = Number(p.radialSegments ?? 8);
    if (cSegs >= 8 && rSegs >= 16) return null;
    const upgraded = new THREE.CapsuleGeometry(
      Number(p.radius ?? 0.5),
      Number(p.height ?? p.length ?? 1),
      Math.max(8, cSegs),
      Math.max(16, rSegs),
      Math.max(1, Number(p.heightSegments ?? 1))
    );
    upgraded.userData.mingleUpgraded = true;
    return upgraded;
  }

  if (geo.type === 'DodecahedronGeometry') {
    const detail = Number(p.detail ?? 0);
    if (detail >= 1) return null;
    const upgraded = new THREE.DodecahedronGeometry(Number(p.radius ?? 1), 1);
    upgraded.userData.mingleUpgraded = true;
    return upgraded;
  }

  return null;
}

function classifySurfaceKind(mat: THREE.MeshStandardMaterial, label: string): PBRSurfaceKind {
  if (mat.metalness >= 0.45) return 'metal';
  if (/wood|log|plank|bench|table|trunk|dock|pier|gate|guitar|door|bark|chalet|pergola/i.test(label)) return 'wood';
  if (/tree|pine|leaf|foliage|blossom|hedge|bush|grass|moss|crown/i.test(label)) return 'foliage';
  if (/rug|carpet|fabric|cloth|shirt|cape|beanie|scarf|cushion|velvet|sofa|umbrella|awning|canopy/i.test(label)) {
    return 'fabric';
  }
  if (/stone|rock|pillar|arch|fountain|brick|concrete|plaza|marble|cobble|wall|base/i.test(label)) return 'stone';
  if (mat.roughness >= 0.85) return 'stone';
  return 'plaster';
}

function upgradeSingleMaterial(
  mat: THREE.Material,
  mesh: THREE.Mesh,
  isSoftwareGl: boolean,
  maxAniso: number
): THREE.Material {
  if (mat.userData?.minglePbrUpgraded) return mat;
  if (
    mat instanceof THREE.ShaderMaterial ||
    mat instanceof THREE.RawShaderMaterial ||
    mat instanceof THREE.MeshBasicMaterial ||
    mat instanceof THREE.PointsMaterial ||
    mat instanceof THREE.LineBasicMaterial
  ) {
    return mat;
  }

  const label = `${mesh.name} ${mesh.parent?.name ?? ''} ${mesh.userData?.studioPrefab ?? ''} ${mat.name}`;

  // Convert legacy Lambert / Phong materials to PBR Standard first
  let std: THREE.MeshStandardMaterial | null = null;
  if (mat instanceof THREE.MeshStandardMaterial) {
    std = mat;
  } else if (mat instanceof THREE.MeshLambertMaterial || mat instanceof THREE.MeshPhongMaterial) {
    std = new THREE.MeshStandardMaterial({
      color: mat.color.clone(),
      map: mat.map ?? null,
      emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
      emissiveIntensity: mat.emissiveIntensity ?? 1,
      transparent: mat.transparent,
      opacity: mat.opacity,
      side: mat.side,
      depthWrite: mat.depthWrite,
      vertexColors: mat.vertexColors,
      roughness: mat instanceof THREE.MeshPhongMaterial ? Math.max(0.12, 1 - Math.min(1, mat.shininess / 140)) : 0.78,
      metalness: 0.08,
    });
    std.name = mat.name;
    mat.dispose();
  }

  if (!std) return mat;

  // Ensure crisp texture anisotropy & SRGB color maps
  if (std.map) {
    std.map.anisotropy = Math.max(std.map.anisotropy, maxAniso);
    if (std.map.colorSpace === THREE.NoColorSpace) {
      std.map.colorSpace = THREE.SRGBColorSpace;
    }
  }

  const isGlassCandidate =
    GLASS_HINT_RE.test(label) ||
    (std instanceof THREE.MeshPhysicalMaterial && std.transmission > 0.1) ||
    (std.transparent && std.opacity > 0.18 && std.opacity <= 0.84 && !/smoke|steam|mist|cloud|shadow|foam|spray|dust/i.test(label));

  // Glass Transmission upgrade
  if (isGlassCandidate && !std.map) {
    const phys = std instanceof THREE.MeshPhysicalMaterial ? std : new THREE.MeshPhysicalMaterial();
    if (!(std instanceof THREE.MeshPhysicalMaterial)) {
      phys.color.copy(std.color);
      phys.emissive.copy(std.emissive);
      phys.emissiveIntensity = std.emissiveIntensity;
      phys.side = std.side;
      phys.vertexColors = std.vertexColors;
      phys.name = std.name;
    }
    phys.roughness = Math.min(phys.roughness, 0.12);
    phys.metalness = Math.min(phys.metalness, 0.1);
    phys.ior = phys.ior > 1.05 ? phys.ior : 1.52;
    phys.thickness = phys.thickness > 0.05 ? phys.thickness : 0.42;
    phys.clearcoat = 1.0;
    phys.clearcoatRoughness = 0.06;
    phys.envMapIntensity = 1.35;
    if (!isSoftwareGl) {
      phys.transmission = Math.max(phys.transmission || 0, std.opacity <= 0.65 ? 0.86 : 0.68);
      phys.transparent = true;
      phys.opacity = 1.0;
      phys.attenuationColor.copy(std.color).lerp(new THREE.Color('#c8ecff'), 0.35);
      phys.attenuationDistance = 2.6;
    } else {
      phys.transmission = 0;
      phys.transparent = true;
      phys.opacity = Math.min(std.opacity || 0.42, 0.52);
    }
    phys.userData.minglePbrUpgraded = true;
    phys.userData.mingleGlass = true;
    return phys;
  }

  // Preserve authored emissive intensity so sunlit scenes stay balanced
  if (EMISSIVE_HINT_RE.test(label) && std.emissive && (std.emissive.r > 0.04 || std.emissive.g > 0.04 || std.emissive.b > 0.04)) {
    std.emissiveIntensity = Math.min(std.emissiveIntensity, 2.0);
  }

  // Add subtle procedural normal & roughness micro-maps on untextured solid PBR surfaces
  const kind = classifySurfaceKind(std, label);
  const maps = getProceduralPBRMaps(kind);
  const canAddNormal = !std.normalMap && !std.bumpMap && !std.map && !std.transparent;
  if (canAddNormal) {
    std.normalMap = maps.normalMap;
    const ns = kind === 'metal' ? 0.1 : kind === 'stone' ? 0.22 : kind === 'wood' ? 0.18 : 0.14;
    std.normalScale.set(ns, ns);
    if (!std.roughnessMap) {
      std.roughnessMap = maps.roughnessMap;
    }
    std.needsUpdate = true;
  }

  // Keep studio IBL balanced so matte stone/foliage stay grounded while metals stay crisp
  std.envMapIntensity = kind === 'metal' ? 0.85 : 0.35;

  if (std instanceof THREE.MeshPhysicalMaterial) {
    if (kind === 'metal') {
      std.clearcoat = Math.max(std.clearcoat, 0.28);
      std.anisotropy = Math.max(std.anisotropy || 0, 0.42);
    } else if (kind === 'fabric') {
      std.sheen = Math.max(std.sheen || 0, 0.28);
    }
  }

  std.userData.minglePbrUpgraded = true;
  return std;
}

/**
 * Automatically upgrades every mesh inside `root` (recursively) to Mingle's
 * Bevel + Subdivision + PBR + Glass Transmission + HDR Emissive + Soft Shadow standard.
 */
export function upgradeObject3DToStandard(root: THREE.Object3D, opts: UpgradeOptions): void {
  const {
    isSoftwareGl,
    maxAniso = 4,
    skipObjects,
    upgradeGeometry = true,
    upgradeMaterials = true,
    enableShadows = true,
    isAvatar = false,
  } = opts;

  // Cache upgraded geometries per source UUID so shared geometries stay shared!
  const geomCache = new Map<string, THREE.BufferGeometry>();
  const matCache = new Map<string, THREE.Material>();

  root.traverse((obj) => {
    if (skipObjects?.has(obj)) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.userData?.mingleSkipUpgrade) return;

    const isInstanced = Boolean((mesh as THREE.InstancedMesh).isInstancedMesh);

    // 1. Bevel + subdivision geometry upgrade
    if (upgradeGeometry && mesh.geometry) {
      const oldGeo = mesh.geometry;
      if (!oldGeo.userData?.mingleUpgraded) {
        if (geomCache.has(oldGeo.uuid)) {
          mesh.geometry = geomCache.get(oldGeo.uuid)!;
        } else {
          // Keep instanced foliage/rocks fast by skipping heavy RoundedBox subdivision only for huge counts
          const instCount = isInstanced ? (mesh as THREE.InstancedMesh).count : 1;
          if (instCount <= 120) {
            const nextGeo = tryUpgradeGeometry(mesh, oldGeo, isAvatar);
            if (nextGeo) {
              geomCache.set(oldGeo.uuid, nextGeo);
              mesh.geometry = nextGeo;
            }
          }
        }
      }
    }

    // 2. PBR / Glass Transmission / Emissive material upgrade
    if (upgradeMaterials && mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => {
          if (matCache.has(m.uuid)) return matCache.get(m.uuid)!;
          const up = upgradeSingleMaterial(m, mesh, isSoftwareGl, maxAniso);
          matCache.set(m.uuid, up);
          return up;
        });
      } else {
        const m = mesh.material;
        if (matCache.has(m.uuid)) {
          mesh.material = matCache.get(m.uuid)!;
        } else {
          const up = upgradeSingleMaterial(m, mesh, isSoftwareGl, maxAniso);
          matCache.set(m.uuid, up);
          mesh.material = up;
        }
      }
    }

    // 3. Soft shadow discipline
    if (enableShadows) {
      const mat0 = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const isTransparentOrBasic =
        mat0 instanceof THREE.MeshBasicMaterial ||
        (mat0 && 'transparent' in mat0 && (mat0 as THREE.MeshStandardMaterial).transparent && (mat0 as THREE.MeshStandardMaterial).opacity < 0.75);
      const isEmissiveLight =
        mat0 instanceof THREE.MeshStandardMaterial && mat0.emissiveIntensity >= 1.1;
      const name = `${mesh.name} ${mesh.parent?.name ?? ''}`;
      const isGround = /ground|terrain|floor|ocean|water|sky|shadow|ring|carpet|rug/i.test(name);

      if (!isTransparentOrBasic && !isEmissiveLight && !isGround) {
        mesh.castShadow = !isSoftwareGl;
      }
      if (!isEmissiveLight && !isTransparentOrBasic) {
        mesh.receiveShadow = !isSoftwareGl;
      }
    }
  });
}

// ---------------------------------------------------------------------------
// 6. Soft Shadow Configuration Helper
// ---------------------------------------------------------------------------

export function configureSoftShadows(
  renderer: THREE.WebGLRenderer,
  keyLight: THREE.DirectionalLight,
  isSoftwareGl: boolean,
  opts?: { mapSize?: number; radius?: number; frustum?: number }
): void {
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (isSoftwareGl) {
    keyLight.castShadow = false;
    return;
  }
  const mapSize = opts?.mapSize ?? 2048;
  const f = opts?.frustum ?? 62;
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(mapSize, mapSize);
  keyLight.shadow.radius = opts?.radius ?? 3.6;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.camera.left = -f;
  keyLight.shadow.camera.right = f;
  keyLight.shadow.camera.top = f;
  keyLight.shadow.camera.bottom = -f;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = Math.max(160, f * 3.5);
  keyLight.shadow.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------
// 7. Ambient Mood-Reactive Particle System (Zero-GC per-frame update)
// ---------------------------------------------------------------------------

export function createSceneParticleSystem(opts: {
  count?: number;
  spreadX: number;
  spreadZ: number;
  minY: number;
  maxY: number;
  mood: LightingMood;
  theme: RoomTheme;
}): SceneParticleSystem {
  const count = opts.count ?? (opts.theme === 'world' ? 280 : 110);
  const positions = new Float32Array(count * 3);
  const basePos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const mixes = new Float32Array(count);

  const cfg = getMoodPostConfig(opts.mood, opts.theme);
  const colA = new THREE.Color(cfg.particleColorA);
  const colB = new THREE.Color(cfg.particleColorB);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * opts.spreadX;
    const y = opts.minY + Math.random() * (opts.maxY - opts.minY);
    const z = (Math.random() - 0.5) * opts.spreadZ;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    basePos[i * 3] = x;
    basePos[i * 3 + 1] = y;
    basePos[i * 3 + 2] = z;

    phases[i] = Math.random() * Math.PI * 2;
    speeds[i] = 0.45 + Math.random() * 0.9;
    const m = Math.random();
    mixes[i] = m;
    tmpCol.copy(colA).lerp(colB, m);
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('color', colAttr);

  const material = new THREE.PointsMaterial({
    map: getParticleGlowTexture(),
    size: cfg.particleSize,
    sizeAttenuation: true,
    transparent: true,
    opacity: cfg.particleOpacity,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'mingle_ambient_particles';
  points.frustumCulled = false;
  points.renderOrder = 2;

  let riseSpeed = cfg.particleRise;
  const spanY = Math.max(0.5, opts.maxY - opts.minY);

  const applyMood = (mood: LightingMood, theme: RoomTheme) => {
    const next = getMoodPostConfig(mood, theme);
    colA.set(next.particleColorA);
    colB.set(next.particleColorB);
    for (let i = 0; i < count; i++) {
      tmpCol.copy(colA).lerp(colB, mixes[i]);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    colAttr.needsUpdate = true;
    material.opacity = next.particleOpacity;
    material.size = next.particleSize;
    riseSpeed = next.particleRise;
  };

  const update = (timeSec: number, dt: number) => {
    const step = dt * riseSpeed;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const ph = phases[i];
      const sp = speeds[i];
      basePos[i3 + 1] += step * sp;
      if (basePos[i3 + 1] > opts.maxY) {
        basePos[i3 + 1] -= spanY;
      }
      positions[i3] = basePos[i3] + Math.sin(timeSec * 0.65 * sp + ph) * (opts.theme === 'world' ? 1.15 : 0.35);
      positions[i3 + 1] = basePos[i3 + 1] + Math.cos(timeSec * 0.9 * sp + ph) * 0.18;
      positions[i3 + 2] = basePos[i3 + 2] + Math.cos(timeSec * 0.55 * sp + ph * 1.3) * (opts.theme === 'world' ? 1.15 : 0.35);
    }
    posAttr.needsUpdate = true;
  };

  const dispose = () => {
    geometry.dispose();
    material.dispose();
  };

  return { points, update, applyMood, dispose };
}

// ---------------------------------------------------------------------------
// 8. Post-Processing Pipeline: UnrealBloomPass + Cinematic Color Grading
// ---------------------------------------------------------------------------

const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGamma: { value: new THREE.Vector3(1, 1, 1) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uSaturation: { value: 1.06 },
    uContrast: { value: 1.05 },
    uVignette: { value: 0.12 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uLift;
    uniform vec3 uGamma;
    uniform vec3 uGain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = clamp(texel.rgb, 0.0, 1.0);

      // 3-way lift / gamma / gain color grading in sRGB [0, 1] space
      col = clamp(col * uGain + uLift * (1.0 - col), 0.0, 1.0);
      col = pow(col, 1.0 / max(uGamma, vec3(0.2)));

      // Perceptual contrast around mid-grey 0.5
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      // Luminance-preserving saturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = clamp(mix(vec3(luma), col, uSaturation), 0.0, 1.0);

      // Subtle cinematic vignette
      vec2 centered = vUv - 0.5;
      float vig = smoothstep(0.38, 0.92, length(centered));
      col *= mix(1.0, 1.0 - uVignette, vig);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

export function createPostProcessPipeline(opts: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  width: number;
  height: number;
  mood: LightingMood;
  theme: RoomTheme;
  isSoftwareGl: boolean;
  bloomScale?: number;
}): PostProcessPipeline {
  const { renderer, scene, camera, isSoftwareGl, bloomScale = 1 } = opts;
  const w = Math.max(opts.width, 1);
  const h = Math.max(opts.height, 1);

  const gl = renderer.getContext();
  const supportsFloat =
    renderer.capabilities.isWebGL2 && Boolean(gl.getExtension('EXT_color_buffer_float'));

  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: supportsFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
    colorSpace: THREE.LinearSRGBColorSpace,
    samples: 0,
  });

  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const cfg = getMoodPostConfig(opts.mood, opts.theme);

  // Tone-map HDR linear -> ACES Filmic -> sRGB [0, 1] FIRST so neither bloom nor grading
  // can explode bright plaza floors, skies, or shadows into milky whiteout.
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
    cfg.bloomStrength * bloomScale,
    cfg.bloomRadius,
    cfg.bloomThreshold
  );
  bloomPass.enabled = cfg.bloomStrength * bloomScale > 0.001;
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(ColorGradingShader);
  gradePass.uniforms.uLift.value.set(cfg.lift[0], cfg.lift[1], cfg.lift[2]);
  gradePass.uniforms.uGamma.value.set(cfg.gamma[0], cfg.gamma[1], cfg.gamma[2]);
  gradePass.uniforms.uGain.value.set(cfg.gain[0], cfg.gain[1], cfg.gain[2]);
  gradePass.uniforms.uSaturation.value = cfg.saturation;
  gradePass.uniforms.uContrast.value = cfg.contrast;
  gradePass.uniforms.uVignette.value = cfg.vignette;
  composer.addPass(gradePass);

  const applyMood = (mood: LightingMood, theme: RoomTheme) => {
    const next = getMoodPostConfig(mood, theme);
    bloomPass.strength = next.bloomStrength * bloomScale;
    bloomPass.radius = next.bloomRadius;
    bloomPass.threshold = next.bloomThreshold;
    bloomPass.enabled = bloomPass.strength > 0.001;
    gradePass.uniforms.uLift.value.set(next.lift[0], next.lift[1], next.lift[2]);
    gradePass.uniforms.uGamma.value.set(next.gamma[0], next.gamma[1], next.gamma[2]);
    gradePass.uniforms.uGain.value.set(next.gain[0], next.gain[1], next.gain[2]);
    gradePass.uniforms.uSaturation.value = next.saturation;
    gradePass.uniforms.uContrast.value = next.contrast;
    gradePass.uniforms.uVignette.value = next.vignette;
  };

  const resize = (nw: number, nh: number, pixelRatio: number) => {
    const rw = Math.max(nw, 1);
    const rh = Math.max(nh, 1);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(rw, rh);
    bloomPass.resolution.set(Math.max(1, Math.floor(rw * 0.5)), Math.max(1, Math.floor(rh * 0.5)));
  };

  const render = () => {
    if (isSoftwareGl) {
      renderer.render(scene, camera);
    } else {
      composer.render();
    }
  };

  const dispose = () => {
    bloomPass.dispose();
    rt.dispose();
    composer.dispose();
  };

  return { composer, bloomPass, gradePass, outputPass, render, resize, applyMood, dispose };
}

// ---------------------------------------------------------------------------
// 9. Reusable GPU Wind-Sway Instanced Foliage System (Grass, Shrubs, Wildflowers)
// ---------------------------------------------------------------------------

export interface InstancedFoliageSystem {
  group: THREE.Group;
  update: (timeSec: number) => void;
  dispose: () => void;
}

function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const bladeCount = 5;
  for (let b = 0; b < bladeCount; b++) {
    const angle = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.28;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rOff = 0.08 + (b % 2) * 0.1;
    const h = 0.58 + ((b * 37) % 10) * 0.04;
    const w = 0.095;
    const lean = 0.18 + (b % 3) * 0.05;

    const bx = cos * rOff;
    const bz = sin * rOff;
    const px = -sin * w;
    const pz = cos * w;

    // Tapered 2-segment curved blade (4 tris -> 2 quads with pointed tip)
    const p0x = bx - px, p0y = 0, p0z = bz - pz;
    const p1x = bx + px, p1y = 0, p1z = bz + pz;
    const m0x = bx - px * 0.55 + cos * lean * 0.35, m0y = h * 0.55, m0z = bz - pz * 0.55 + sin * lean * 0.35;
    const m1x = bx + px * 0.55 + cos * lean * 0.35, m1y = h * 0.55, m1z = bz + pz * 0.55 + sin * lean * 0.35;
    const tipX = bx + cos * lean, tipY = h, tipZ = bz + sin * lean;

    // Lower quad
    positions.push(p0x, p0y, p0z, p1x, p1y, p1z, m1x, m1y, m1z);
    positions.push(p0x, p0y, p0z, m1x, m1y, m1z, m0x, m0y, m0z);
    // Upper tip
    positions.push(m0x, m0y, m0z, m1x, m1y, m1z, tipX, tipY, tipZ);

    for (let k = 0; k < 9; k++) normals.push(0, 1, 0);
    uvs.push(0, 0, 1, 0, 1, 0.55, 0, 0, 1, 0.55, 0, 0.55, 0, 0.55, 1, 0.55, 0.5, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.userData.mingleUpgraded = true;
  return geo;
}

function buildWildflowerGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const petals = 5;
  const r = 0.14;
  const y = 0.62;
  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const a1 = ((i + 0.72) / petals) * Math.PI * 2;
    positions.push(0, y, 0, Math.cos(a0) * r, y + 0.05, Math.sin(a0) * r, Math.cos(a1) * r, y + 0.05, Math.sin(a1) * r);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(0.5, 0.5, 1, 0, 0, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.userData.mingleUpgraded = true;
  return geo;
}

function injectWindSway(mat: THREE.MeshStandardMaterial, uTime: { value: number }, amplitude: number): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uTime;
    shader.vertexShader = `uniform float uWindTime;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float swayMask = clamp(position.y, 0.0, 1.0);
      vec4 instOrigin = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        instOrigin = instanceMatrix * instOrigin;
      #endif
      float windPhase = uWindTime * 1.6 + instOrigin.x * 0.19 + instOrigin.z * 0.17;
      transformed.x += sin(windPhase) * ${amplitude.toFixed(3)} * swayMask * swayMask;
      transformed.z += cos(windPhase * 0.85) * ${(amplitude * 0.65).toFixed(3)} * swayMask * swayMask;`
    );
  };
  mat.customProgramCacheKey = () => `mingle-wind-${amplitude.toFixed(3)}`;
}

export function createInstancedFoliageSystem(opts: {
  getHeight: (x: number, z: number) => number;
  isBlocked: (x: number, z: number) => boolean;
  spread?: number;
  grassCount?: number;
  shrubCount?: number;
  flowerCount?: number;
  seed?: number;
}): InstancedFoliageSystem {
  const spread = opts.spread ?? 138;
  const grassCount = opts.grassCount ?? 950;
  const shrubCount = opts.shrubCount ?? 210;
  const flowerCount = opts.flowerCount ?? 340;
  let s = (opts.seed ?? 4219) >>> 0;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const group = new THREE.Group();
  group.name = 'mingle_instanced_foliage';

  const uTime = { value: 0 };
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const pickSpot = (maxTries = 12): { x: number; y: number; z: number } | null => {
    for (let t = 0; t < maxTries; t++) {
      const x = (rng() - 0.5) * spread * 2;
      const z = (rng() - 0.5) * spread * 2;
      if (opts.isBlocked(x, z)) continue;
      const y = opts.getHeight(x, z);
      if (y < -0.25) continue;
      return { x, y, z };
    }
    return null;
  };

  // 1. Instanced Grass Tufts
  const grassGeo = buildGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.3,
  });
  injectWindSway(grassMat, uTime, 0.14);
  grassMat.userData.minglePbrUpgraded = true;

  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassInst.name = 'instanced_grass_tufts';
  grassInst.receiveShadow = true;
  grassInst.userData.mingleSkipUpgrade = true;
  const grassPalette = [0x2f6b3d, 0x3b7d42, 0x4b8744, 0x2a5c38, 0x52823f];
  let gPlaced = 0;
  for (let i = 0; i < grassCount; i++) {
    const pt = pickSpot();
    if (!pt) continue;
    dummy.position.set(pt.x, pt.y - 0.03, pt.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 0.78 + rng() * 0.72;
    dummy.scale.set(sc, sc * (0.85 + rng() * 0.4), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(gPlaced, dummy.matrix);
    color.setHex(grassPalette[Math.floor(rng() * grassPalette.length)]);
    color.offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.06);
    grassInst.setColorAt(gPlaced, color);
    gPlaced++;
  }
  grassInst.count = gPlaced;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // 2. Instanced Organic Shrubs / Bushes
  const shrubGeo = new THREE.IcosahedronGeometry(0.88, 1);
  const shrubPos = shrubGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < shrubPos.count; i++) {
    const vx = shrubPos.getX(i);
    const vy = shrubPos.getY(i);
    const vz = shrubPos.getZ(i);
    const jitter = 0.88 + Math.sin(vx * 3.1 + vz * 2.7 + vy * 1.9) * 0.14;
    shrubPos.setXYZ(i, vx * jitter, Math.max(0, (vy + 0.55) * 0.68 * jitter), vz * jitter);
  }
  shrubGeo.computeVertexNormals();
  shrubGeo.userData.mingleUpgraded = true;

  const shrubMaps = getProceduralPBRMaps('foliage');
  const shrubMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.86,
    metalness: 0.0,
    normalMap: shrubMaps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    envMapIntensity: 0.3,
  });
  shrubMat.userData.minglePbrUpgraded = true;

  const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
  shrubInst.name = 'instanced_shrubs';
  shrubInst.castShadow = true;
  shrubInst.receiveShadow = true;
  shrubInst.userData.mingleSkipUpgrade = true;
  const shrubPalette = [0x245434, 0x2f693e, 0x3f7842, 0x2b5f42, 0x4b7f3e];
  let sPlaced = 0;
  for (let i = 0; i < shrubCount; i++) {
    const pt = pickSpot();
    if (!pt) continue;
    dummy.position.set(pt.x, pt.y - 0.06, pt.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sx = 0.75 + rng() * 0.9;
    const sy = 0.65 + rng() * 0.65;
    dummy.scale.set(sx, sy, sx * (0.85 + rng() * 0.3));
    dummy.updateMatrix();
    shrubInst.setMatrixAt(sPlaced, dummy.matrix);
    color.setHex(shrubPalette[Math.floor(rng() * shrubPalette.length)]);
    color.offsetHSL((rng() - 0.5) * 0.04, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.05);
    shrubInst.setColorAt(sPlaced, color);
    sPlaced++;
  }
  shrubInst.count = sPlaced;
  shrubInst.instanceMatrix.needsUpdate = true;
  if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
  shrubInst.computeBoundingSphere();
  group.add(shrubInst);

  // 3. Instanced Meadow Wildflowers
  const flowerGeo = buildWildflowerGeometry();
  const flowerMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.3,
  });
  injectWindSway(flowerMat, uTime, 0.12);
  flowerMat.userData.minglePbrUpgraded = true;

  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  flowerInst.name = 'instanced_wildflowers';
  flowerInst.receiveShadow = true;
  flowerInst.userData.mingleSkipUpgrade = true;
  const flowerPalette = [0xf2c14e, 0xf28ba8, 0xd8b4fe, 0xfff1a8, 0x8ad8f0];
  let fPlaced = 0;
  for (let i = 0; i < flowerCount; i++) {
    const pt = pickSpot();
    if (!pt) continue;
    dummy.position.set(pt.x, pt.y - 0.02, pt.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 0.75 + rng() * 0.65;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(fPlaced, dummy.matrix);
    color.setHex(flowerPalette[Math.floor(rng() * flowerPalette.length)]);
    flowerInst.setColorAt(fPlaced, color);
    fPlaced++;
  }
  flowerInst.count = fPlaced;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.computeBoundingSphere();
  group.add(flowerInst);

  const update = (timeSec: number) => {
    uTime.value = timeSec;
  };

  const dispose = () => {
    grassGeo.dispose();
    grassMat.dispose();
    shrubGeo.dispose();
    shrubMat.dispose();
    flowerGeo.dispose();
    flowerMat.dispose();
  };

  return { group, update, dispose };
}
