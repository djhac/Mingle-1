import * as THREE from 'three';
import type { LightingMood } from '../types.ts';
import type { CityCollider } from './cityBuilder.ts';
import { createOceanMesh, createSkyDome } from './oceanShader.ts';

export const DEFAULT_VALLEY_MIST_DENSITY = 1.35;

export interface MountainMoodTarget {
  emissiveMats: { mat: THREE.MeshStandardMaterial; day: number; sunset: number; twilight: number; night: number }[];
  mistMaterials: THREE.ShaderMaterial[];
  starsMaterial: THREE.PointsMaterial;
  sunPosition: (mood: LightingMood) => [number, number, number];
}

export interface MountainBuildResult {
  group: THREE.Group;
  oceanMaterials: THREE.ShaderMaterial[];
  skyMaterial: THREE.ShaderMaterial;
  mistMaterials: THREE.ShaderMaterial[];
  emissiveTargets: { mat: THREE.MeshStandardMaterial; day: number; sunset: number; twilight: number; night: number }[];
  starsMaterial: THREE.PointsMaterial;
  flickerLights: THREE.PointLight[];
  cityColliders: CityCollider[];
  groundHeightAt: (x: number, z: number) => number;
  smokePuffs: { mesh: THREE.Mesh; phase: number; speed: number; driftX: number; driftZ: number }[];
  steamPuffs: { mesh: THREE.Mesh; phase: number; speed: number; angle: number }[];
  flameMesh: THREE.Mesh;
}

// Smooth height function shared by terrain vertices, forest instancing, avatar walking, and camera clearance clamping
export function getMountainGroundHeight(x: number, z: number): number {
  // 1. Flat elevated stone terrace & chalet porch pad
  if (Math.abs(x) <= 10.6 && z >= -10.5 && z <= 7.8) {
    // Gentle wide wooden steps rising to chalet porch (z: -8.2 -> -10.4)
    if (z < -8.2 && Math.abs(x) <= 4.8) {
      const t = THREE.MathUtils.clamp((-8.2 - z) / 2.2, 0, 1);
      return t * 0.65;
    }
    return 0;
  }

  // 2. Chalet shelf directly behind the terrace (north, -Z)
  if (z < -9.5 && z >= -24 && Math.abs(x) <= 16) {
    return 0.65;
  }

  // 3. Surrounding sweeping mountain terrain & plunging gorge (south, +Z)
  const ridgeWave =
    Math.sin(x * 0.042 + z * 0.031) * 5.2 +
    Math.cos(x * 0.075 - z * 0.055) * 3.1 +
    Math.sin(x * 0.14 + z * 0.12) * 1.1;

  // Gorge plunges steeply south of z = 8 toward the distant valley floor (-48m)
  if (z > 7.8) {
    const dropT = THREE.MathUtils.smoothstep(z, 7.8, 56.0);
    const valleyFloor = -46.0 * dropT;
    // Dramatic flanking mountain walls framing the vista on west and east
    const sideDist = Math.max(0, Math.abs(x) - 18.0);
    const flankRise = Math.pow(Math.min(sideDist / 52.0, 1.4), 1.35) * 36.0;
    // Distant low coastal ridge before the ocean horizon
    const farRidge = z > 105 && z < 165 ? Math.sin(((z - 105) / 60) * Math.PI) * 11.0 * (0.45 + 0.55 * Math.min(Math.abs(x) / 55, 1)) : 0;
    return Math.min(28, valleyFloor + flankRise + farRidge + ridgeWave * (0.4 + dropT * 0.7));
  }

  // Rising alpine forested hillsides behind & beside the chalet
  const backDist = Math.max(0, -14.0 - z);
  const sideDist = Math.max(0, Math.abs(x) - 12.0);
  const hillRise = backDist * 0.42 + sideDist * 0.28 + Math.sin(x * 0.06) * 2.5;
  return THREE.MathUtils.clamp(hillRise + ridgeWave * 0.45 - 0.8, -12, 42);
}

// ── Procedural Canvas Textures ────────────────────────────────────────────────

function createTerraceStoneTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8b8378';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 6;
  const cols = 6;
  const bw = 512 / cols;
  const bh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const n = ((r * 23 + col * 19) & 15) - 7;
      ctx.fillStyle = `rgb(${156 + n * 2},${146 + n * 1.8},${134 + n * 1.5})`;
      ctx.fillRect(col * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
      ctx.strokeStyle = 'rgba(255,248,236,0.16)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(col * bw + off + 4, r * bh + 4, bw - 8, bh - 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createTimberLogTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const planks = 10;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const tone = ((i * 29) % 19) - 9;
    ctx.fillStyle = `rgb(${122 + tone},${78 + tone * 0.7},${48 + tone * 0.5})`;
    ctx.fillRect(0, i * ph, 512, ph - 2);
    ctx.fillStyle = 'rgba(32,18,10,0.45)';
    ctx.fillRect(0, i * ph + ph - 2, 512, 2);
    // Fine wood grain lines
    ctx.strokeStyle = 'rgba(64,34,18,0.18)';
    for (let g = 0; g < 3; g++) {
      ctx.beginPath();
      ctx.moveTo(0, i * ph + 5 + g * 6);
      ctx.bezierCurveTo(170, i * ph + 2 + g * 6, 340, i * ph + 8 + g * 6, 512, i * ph + 5 + g * 6);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createRoofShingleTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#313742';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 6;
  const rw = 256 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (rw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = ((r * 11 + col * 17) & 15) - 7;
      ctx.fillStyle = `rgb(${54 + shade},${59 + shade},${70 + shade})`;
      ctx.fillRect(col * rw + off + 1, r * rh + 1, rw - 2, rh - 2);
      ctx.fillStyle = 'rgba(20,24,30,0.45)';
      ctx.fillRect(col * rw + off + 1, r * rh + rh - 2, rw - 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createStoneWallTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5e5a56';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 20;
    for (let col = -1; col < 7; col++) {
      const tone = ((r * 31 + col * 13) % 21) - 10;
      ctx.fillStyle = `rgb(${112 + tone},${108 + tone},${104 + tone})`;
      ctx.fillRect(col * 44 + off + 2, r * 32 + 2, 40, 28);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

// ── Custom Drifting Valley Mist GLSL Shader (Density default = 1.35) ─────────

const MIST_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MIST_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uMistDensity;
  uniform float uLayerAlpha;
  uniform vec3 uMistColor;
  uniform vec3 uGlowColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(17.1, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p1 = vUv * 5.2 + vec2(uTime * 0.022, uTime * 0.014);
    vec2 p2 = vUv * 9.0 - vec2(uTime * 0.016, -uTime * 0.021);
    float n = mix(fbm(p1), fbm(p2), 0.45);
    float cloud = smoothstep(0.28, 0.78, n);

    // Smooth radial fade so mist drifts softly inside the gorge with zero hard edges
    vec2 centered = vUv - vec2(0.5);
    float edgeFade = 1.0 - smoothstep(0.28, 0.5, length(centered));

    float alpha = clamp(cloud * edgeFade * uLayerAlpha * uMistDensity, 0.0, 0.72);
    vec3 col = mix(uMistColor, uGlowColor, smoothstep(0.45, 0.9, n) * 0.42);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function getMistColors(mood: LightingMood): { base: THREE.Color; glow: THREE.Color } {
  if (mood === 'day') {
    return { base: new THREE.Color('#dce9f5'), glow: new THREE.Color('#ffffff') };
  }
  if (mood === 'night') {
    return { base: new THREE.Color('#273554'), glow: new THREE.Color('#5a75ab') };
  }
  if (mood === 'twilight') {
    return { base: new THREE.Color('#5f6387'), glow: new THREE.Color('#b89bb5') };
  }
  // Golden Sunset mist glow
  return { base: new THREE.Color('#d99b7e'), glow: new THREE.Color('#ffd3a1') };
}

export function updateMountainMood(
  mood: LightingMood,
  mistMaterials: THREE.ShaderMaterial[],
  emissiveTargets: { mat: THREE.MeshStandardMaterial; day: number; sunset: number; twilight: number; night: number }[],
  starsMaterial?: THREE.PointsMaterial
): void {
  const mc = getMistColors(mood);
  for (const mm of mistMaterials) {
    mm.uniforms.uMistColor.value.copy(mc.base);
    mm.uniforms.uGlowColor.value.copy(mc.glow);
    mm.uniforms.uMistDensity.value = DEFAULT_VALLEY_MIST_DENSITY;
  }
  for (const t of emissiveTargets) {
    t.mat.emissiveIntensity =
      mood === 'day' ? t.day : mood === 'night' ? t.night : mood === 'twilight' ? t.twilight : t.sunset;
  }
  if (starsMaterial) {
    starsMaterial.opacity = mood === 'night' ? 0.92 : mood === 'twilight' ? 0.48 : 0.0;
    starsMaterial.visible = starsMaterial.opacity > 0.02;
  }
}

// ── Main Builder ──────────────────────────────────────────────────────────────

export function buildMountainOverlook(
  mood: LightingMood = 'sunset',
  maxAniso = 4
): MountainBuildResult {
  const group = new THREE.Group();
  const oceanMaterials: THREE.ShaderMaterial[] = [];
  const mistMaterials: THREE.ShaderMaterial[] = [];
  const emissiveTargets: { mat: THREE.MeshStandardMaterial; day: number; sunset: number; twilight: number; night: number }[] = [];
  const flickerLights: THREE.PointLight[] = [];
  const cityColliders: CityCollider[] = [];
  const smokePuffs: MountainBuildResult['smokePuffs'] = [];
  const steamPuffs: MountainBuildResult['steamPuffs'] = [];

  const pushBox = (x: number, z: number, halfW: number, halfD: number) => {
    cityColliders.push({ x, z, halfW, halfD });
  };

  // ── 1. Sky Dome + Crisp Starry Night Starfield ────────────────────────────
  const sky = createSkyDome(mood, 380);
  group.add(sky.mesh);

  const starCount = 650;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.14 + Math.random() * 0.86); // strictly above horizon
    const r = 340;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starsMaterial = new THREE.PointsMaterial({
    color: '#fff6e0',
    size: 1.55,
    sizeAttenuation: false,
    transparent: true,
    opacity: mood === 'night' ? 0.92 : mood === 'twilight' ? 0.48 : 0,
    depthWrite: false,
    fog: false,
  });
  starsMaterial.visible = starsMaterial.opacity > 0.02;
  group.add(new THREE.Points(starGeo, starsMaterial));

  // ── 2. Sweeping Mountain Terrain & Deep Gorge ─────────────────────────────
  const terrainGeo = new THREE.PlaneGeometry(240, 220, 72, 68);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const tColors = new Float32Array(tPos.count * 3);
  const cRock = new THREE.Color('#66625c');
  const cGrass = new THREE.Color('#3f6640');
  const cDeep = new THREE.Color('#284534');
  const cTmp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i) + 52; // spans z: -58..162
    const vy = getMountainGroundHeight(vx, vz) - (Math.abs(vx) <= 10.6 && vz >= -10.5 && vz <= 7.8 ? 0.32 : 0);
    tPos.setXYZ(i, vx, vy, vz);

    if (vy < -18) cTmp.copy(cDeep);
    else if (vy < -2) cTmp.lerpColors(cGrass, cRock, THREE.MathUtils.clamp(((-2 - vy) / 16) * 0.6, 0, 0.7));
    else cTmp.lerpColors(cGrass, cRock, THREE.MathUtils.clamp((vy - 8) / 28, 0, 0.78));
    tColors[i * 3] = cTmp.r;
    tColors[i * 3 + 1] = cTmp.g;
    tColors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 })
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // ── 3. Very Distant Sparkling Ocean Horizon beyond the Mountain Ridges ───
  const distantOcean = createOceanMesh({
    width: 480,
    depth: 180,
    segmentsX: 48,
    segmentsZ: 32,
    mood,
    shoreMode: 0,
    shoreZ: 138,
    waveAmp: 0.6,
    opacity: 0.96,
  });
  distantOcean.mesh.position.set(0, -45.5, 226);
  group.add(distantOcean.mesh);
  oceanMaterials.push(distantOcean.material);

  // ── 4. Layered Drifting Valley Mist (Density STRICTLY 1.35!) ──────────────
  const mistColors = getMistColors(mood);
  const mistLayers = [
    { y: -11.5, z: 54, w: 230, d: 115, alpha: 0.36 },
    { y: -18.0, z: 68, w: 250, d: 140, alpha: 0.42 },
    { y: -25.5, z: 82, w: 270, d: 165, alpha: 0.46 },
    { y: -33.5, z: 96, w: 290, d: 185, alpha: 0.5 },
  ];
  mistLayers.forEach((l, idx) => {
    const mm = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: idx * 7.3 },
        uMistDensity: { value: DEFAULT_VALLEY_MIST_DENSITY },
        uLayerAlpha: { value: l.alpha },
        uMistColor: { value: mistColors.base.clone() },
        uGlowColor: { value: mistColors.glow.clone() },
      },
      vertexShader: MIST_VERT,
      fragmentShader: MIST_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(l.w, l.d), mm);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(0, l.y, l.z);
    plane.renderOrder = 2 + idx;
    group.add(plane);
    mistMaterials.push(mm);
  });

  // ── 5. Elevated Stone Cliffside Terrace & Cantilever Supports ─────────────
  const terraceTex = createTerraceStoneTexture(maxAniso);
  const stoneDeck = new THREE.Mesh(
    new THREE.BoxGeometry(22.0, 1.4, 16.4),
    new THREE.MeshStandardMaterial({ map: terraceTex, roughness: 0.85, metalness: 0.04 })
  );
  stoneDeck.position.set(0, -0.7, 0); // top surface exactly y=0, south edge z=8.2
  stoneDeck.receiveShadow = true;
  stoneDeck.castShadow = true;
  group.add(stoneDeck);

  // Heavy cliffside stone foundation & angled support buttresses dropping into the gorge
  const cliffStoneMat = new THREE.MeshStandardMaterial({ color: '#5c5852', roughness: 0.92 });
  for (const bx of [-9.4, -4.6, 0, 4.6, 9.4]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 16.0, 1.6), cliffStoneMat);
    pier.position.set(bx, -8.5, 7.3);
    pier.castShadow = true;
    group.add(pier);
  }

  // Dark matte metal perimeter railings along cliff edges + colorful flower boxes
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1d222b', roughness: 0.42, metalness: 0.78 });
  const addRailingRun = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const run = new THREE.Group();
    run.position.set(cx, 0, cz);
    run.rotation.y = angle;

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, len), ironMat);
    topBar.position.y = 1.05;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, len), ironMat);
    botBar.position.y = 0.22;
    run.add(topBar, botBar);

    const posts = Math.max(2, Math.floor(len / 1.4));
    for (let i = 0; i <= posts; i++) {
      const pz = -len * 0.5 + (i / posts) * len;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.08, 0.09), ironMat);
      post.position.set(0, 0.54, pz);
      post.castShadow = true;
      run.add(post);
    }
    group.add(run);
  };
  addRailingRun(-10.8, 7.9, 10.8, 7.9);   // South cliff edge
  addRailingRun(-10.8, -7.9, -10.8, 7.9); // West cliff edge
  addRailingRun(10.8, -7.9, 10.8, 7.9);   // East cliff edge

  // Rail collision walls (prevent walking off the cliff!)
  pushBox(0, 8.0, 11.2, 0.45);
  pushBox(-11.0, 0, 0.45, 8.4);
  pushBox(11.0, 0, 0.45, 8.4);

  // Colorful flower planter boxes & InstancedMesh blooms along the cliff railings
  const boxWoodMat = new THREE.MeshStandardMaterial({ color: '#5c3d26', roughness: 0.86 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#33261d', roughness: 0.96 });
  const flowerColors = [
    new THREE.Color('#f05d6e'),
    new THREE.Color('#f5b841'),
    new THREE.Color('#f082b4'),
    new THREE.Color('#9c7cf0'),
    new THREE.Color('#ff8f5c'),
  ];
  const flowerSpots: [number, number][] = [
    [-8.6, 7.52], [-6.0, 7.52], [-3.4, 7.52], [3.4, 7.52], [6.0, 7.52], [8.6, 7.52],
    [-10.42, 4.4], [-10.42, 1.2], [10.42, 4.4], [10.42, 1.2],
  ];
  const bloomGeo = new THREE.DodecahedronGeometry(0.14, 0);
  const bloomMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72 });
  const bloomInst = new THREE.InstancedMesh(bloomGeo, bloomMat, flowerSpots.length * 6);
  const dummy = new THREE.Object3D();
  let bIdx = 0;
  flowerSpots.forEach(([fx, fz], i) => {
    const isSide = Math.abs(fx) > 10;
    const pot = new THREE.Mesh(
      new THREE.BoxGeometry(isSide ? 0.5 : 1.55, 0.42, isSide ? 1.55 : 0.5),
      boxWoodMat
    );
    pot.position.set(fx, 0.21, fz);
    pot.castShadow = true;
    const dirt = new THREE.Mesh(
      new THREE.BoxGeometry(isSide ? 0.42 : 1.44, 0.08, isSide ? 1.44 : 0.42),
      soilMat
    );
    dirt.position.set(fx, 0.42, fz);
    group.add(pot, dirt);

    for (let k = 0; k < 6; k++) {
      const off = -0.52 + (k / 5) * 1.04;
      dummy.position.set(
        fx + (isSide ? (k % 2 - 0.5) * 0.14 : off),
        0.54 + (k % 2) * 0.05,
        fz + (isSide ? off : (k % 2 - 0.5) * 0.14)
      );
      dummy.scale.setScalar(0.85 + (k % 3) * 0.16);
      dummy.updateMatrix();
      bloomInst.setMatrixAt(bIdx, dummy.matrix);
      bloomInst.setColorAt(bIdx, flowerColors[(i + k) % flowerColors.length]);
      bIdx++;
    }
  });
  bloomInst.instanceMatrix.needsUpdate = true;
  if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
  group.add(bloomInst);

  // ── 6. HERO: Cozy Mountain Chalet with PROPER INVERTED-V (^) GABLE ROOF ───
  const chalet = new THREE.Group();
  chalet.name = 'Mountain Chalet';
  chalet.userData.studioBuiltinId = 'env_mountain_chalet';
  chalet.position.set(0, 0.65, -14.8); // centered directly behind the terrace porch steps

  const logTex = createTimberLogTexture(maxAniso);
  const stoneTex = createStoneWallTexture(maxAniso);
  const shingleTex = createRoofShingleTexture(maxAniso);

  const timberMat = new THREE.MeshStandardMaterial({ map: logTex, roughness: 0.78, metalness: 0.03 });
  const stoneBaseMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.88, metalness: 0.04 });
  const roofMat = new THREE.MeshStandardMaterial({ map: shingleTex, roughness: 0.68, metalness: 0.12 });
  const darkBeamMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.82 });

  const cw = 14.0;
  const cd = 9.0;
  const eaveY = 4.6;
  const rise = 4.1;
  const peakY = eaveY + rise; // 8.7m apex

  // Stone lower plinth + cedar upper cabin walls
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.3, 1.55, cd + 0.3), stoneBaseMat);
  plinth.position.y = 0.775;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  chalet.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(cw, eaveY - 1.5, cd), timberMat);
  body.position.y = 1.5 + (eaveY - 1.5) * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  chalet.add(body);

  // Solid triangular gable end walls strictly filling the ^ peak underneath the roof slopes
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-cw * 0.5, 0);
  gableShape.lineTo(cw * 0.5, 0);
  gableShape.lineTo(0, rise - 0.1);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: cd, bevelEnabled: false });
  const gableMesh = new THREE.Mesh(gableGeo, timberMat);
  gableMesh.position.set(0, eaveY, -cd * 0.5);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  chalet.add(gableMesh);

  // FIXED PITCHED GABLE ROOF — PROPER INVERTED-V (^) PEAK POINTING UPWARD
  // Ridge runs along the Z axis at x = 0. Left slope tilts +theta (lifts +X center UP to apex),
  // right slope tilts -theta (lifts -X center UP to apex).
  const overhangX = 1.2;
  const overhangZ = 1.25;
  const halfRun = cw * 0.5 + overhangX; // 8.2m horizontal run from ridge to eave tip
  const roofDepth = cd + overhangZ * 2; // 11.5m front-to-back
  const theta = Math.atan2(rise, halfRun); // ~0.464 rad (~26.6 deg)
  const slopeLen = Math.hypot(halfRun, rise) + 0.35;
  const slabThick = 0.36;

  // Left roof slope (-X side rising UP toward x=0 apex)
  const leftRoof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, slabThick, roofDepth), roofMat);
  leftRoof.position.set(-halfRun * 0.5, eaveY + rise * 0.5 + slabThick * 0.35, 0);
  leftRoof.rotation.z = theta;
  leftRoof.castShadow = true;
  leftRoof.receiveShadow = true;
  chalet.add(leftRoof);

  // Right roof slope (+X side descending DOWN from x=0 apex)
  const rightRoof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, slabThick, roofDepth), roofMat);
  rightRoof.position.set(halfRun * 0.5, eaveY + rise * 0.5 + slabThick * 0.35, 0);
  rightRoof.rotation.z = -theta;
  rightRoof.castShadow = true;
  rightRoof.receiveShadow = true;
  chalet.add(rightRoof);

  // Ridge beam sitting cleanly UNDERNEATH the apex + dark ridge cap along the very top peak
  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, roofDepth + 0.16), darkBeamMat);
  ridgeBeam.position.set(0, peakY - 0.18, 0);
  ridgeBeam.castShadow = true;
  chalet.add(ridgeBeam);

  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, roofDepth + 0.2), ironMat);
  ridgeCap.position.set(0, peakY + slabThick * 0.68, 0);
  chalet.add(ridgeCap);

  // Glowing Panoramic Glass Doors (front facade +Z) & Triangular Loft Window inside ^ gable
  const chaletGlassMat = new THREE.MeshStandardMaterial({
    color: '#ffe2a8',
    emissive: '#f5a542',
    emissiveIntensity: mood === 'day' ? 0.15 : mood === 'night' ? 1.55 : 0.95,
    roughness: 0.1,
    metalness: 0.25,
  });
  emissiveTargets.push({ mat: chaletGlassMat, day: 0.15, sunset: 0.98, twilight: 1.25, night: 1.6 });

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.35, 0.26), darkBeamMat);
  doorFrame.position.set(0, 1.75, cd * 0.5 + 0.08);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(6.3, 2.95, 0.3), chaletGlassMat);
  doorGlass.position.set(0, 1.75, cd * 0.5 + 0.1);
  chalet.add(doorFrame, doorGlass);
  // Crisp window mullions
  for (const mx of [-2.1, 0, 2.1]) {
    const mul = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.05, 0.34), darkBeamMat);
    mul.position.set(mx, 1.75, cd * 0.5 + 0.11);
    chalet.add(mul);
  }

  // Loft triangular glowing window nestled inside the ^ gable
  const loftShape = new THREE.Shape();
  loftShape.moveTo(-2.8, 0);
  loftShape.lineTo(2.8, 0);
  loftShape.lineTo(0, 2.15);
  loftShape.closePath();
  const loftWin = new THREE.Mesh(new THREE.ShapeGeometry(loftShape), chaletGlassMat);
  loftWin.position.set(0, eaveY + 0.55, cd * 0.5 + 0.08);
  chalet.add(loftWin);

  // Exterior wall sconces flanking the panoramic doors
  const sconceMat = new THREE.MeshStandardMaterial({
    color: '#fff2c9',
    emissive: '#ffbc4f',
    emissiveIntensity: mood === 'day' ? 0.2 : mood === 'night' ? 2.6 : 1.7,
  });
  emissiveTargets.push({ mat: sconceMat, day: 0.2, sunset: 1.7, twilight: 2.1, night: 2.6 });
  for (const sx of [-4.2, 4.2]) {
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.52, 0.16), ironMat);
    backplate.position.set(sx, 2.6, cd * 0.5 + 0.14);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), sconceMat);
    bulb.position.set(sx, 2.6, cd * 0.5 + 0.28);
    chalet.add(backplate, bulb);
  }
  const porchGlow = new THREE.PointLight('#ffbd61', 5.2, 16, 1.5);
  porchGlow.position.set(0, 3.0, cd * 0.5 + 2.2);
  chalet.add(porchGlow);
  flickerLights.push(porchGlow);

  // Stone Chimney rising cleanly along the east wall through the roof slope
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.7, 9.6, 1.7), stoneBaseMat);
  chimney.position.set(5.9, 4.8, -1.0);
  chimney.castShadow = true;
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.32, 2.05), cliffStoneMat);
  chimCap.position.set(5.9, 9.75, -1.0);
  chalet.add(chimney, chimCap);

  // Subtle drifting chimney smoke puffs
  const smokeMat = new THREE.MeshBasicMaterial({ color: '#dde2eb', transparent: true, opacity: 0.36, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32 + (i % 3) * 0.14, 8, 7), smokeMat);
    puff.position.set(5.9, 10.1, -1.0);
    chalet.add(puff);
    smokePuffs.push({ mesh: puff, phase: i / 6, speed: 0.22 + (i % 2) * 0.05, driftX: 0.8 + (i % 3) * 0.22, driftZ: 0.5 });
  }

  // Wide wooden porch deck & steps descending smoothly onto the stone terrace
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.65, 2.2), darkBeamMat);
  porchDeck.position.set(0, -0.325, cd * 0.5 + 1.0);
  porchDeck.receiveShadow = true;
  chalet.add(porchDeck);
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.22, 0.78), darkBeamMat);
    step.position.set(0, -0.11 - s * 0.22, cd * 0.5 + 2.3 + s * 0.66);
    step.receiveShadow = true;
    chalet.add(step);
  }

  group.add(chalet);
  pushBox(0, -14.8, 7.3, 4.7);

  // Winding stone garden path from chalet steps curving across terrace with warm bollard lights
  const pathPts = [
    [0, -7.8], [-0.4, -6.2], [-1.3, -4.6], [-2.6, -3.2], [-3.2, -1.5],
    [1.2, -6.0], [2.8, -4.6], [4.4, -3.2],
  ];
  const stepStoneMat = new THREE.MeshStandardMaterial({ color: '#c4b8a6', roughness: 0.82 });
  for (const [px, pz] of pathPts) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.07, 7), stepStoneMat);
    stone.position.set(px, 0.025, pz);
    stone.receiveShadow = true;
    group.add(stone);
  }
  const bollardSpots: [number, number][] = [[-2.4, -6.6], [2.4, -6.6], [-3.4, -3.6], [3.6, -3.8]];
  for (const [bx, bz] of bollardSpots) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.82, 8), ironMat);
    post.position.set(bx, 0.41, bz);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.18, 8), sconceMat);
    lens.position.set(bx, 0.74, bz);
    group.add(post, lens);
    pushBox(bx, bz, 0.24, 0.24);
  }

  // ── 7. Dark Metal Pergola + Warm String Lights + Cozy Fire Pit Table ──────
  const pergola = new THREE.Group();
  pergola.name = 'Pergola & Fire Pit';
  pergola.userData.studioBuiltinId = 'env_mountain_pergola';
  pergola.position.set(-5.6, 0, -1.4);
  const pw = 6.6;
  const pd = 6.2;
  const ph = 3.25;
  for (const px of [-pw * 0.5, pw * 0.5]) {
    for (const pz of [-pd * 0.5, pd * 0.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, ph, 0.22), ironMat);
      col.position.set(px, ph * 0.5, pz);
      col.castShadow = true;
      pergola.add(col);
      pushBox(-5.6 + px, -1.4 + pz, 0.26, 0.26);
    }
  }
  // Overhead frame beams & rafters
  for (const pz of [-pd * 0.5, pd * 0.5]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.45, 0.22, 0.18), ironMat);
    beam.position.set(0, ph + 0.06, pz);
    beam.castShadow = true;
    pergola.add(beam);
  }
  for (let i = 0; i <= 7; i++) {
    const rx = -pw * 0.5 + (i / 7) * pw;
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, pd + 0.5), ironMat);
    rafter.position.set(rx, ph + 0.2, 0);
    rafter.castShadow = true;
    pergola.add(rafter);
  }
  // Warm catenary string lights draped across pergola underside
  const strBulbPositions: THREE.Vector3[] = [];
  const wireMat = new THREE.LineBasicMaterial({ color: '#1b1d22' });
  const spans: [number, number, number, number][] = [
    [-pw * 0.5, -pd * 0.5, pw * 0.5, pd * 0.5],
    [pw * 0.5, -pd * 0.5, -pw * 0.5, pd * 0.5],
    [-pw * 0.5, 0, pw * 0.5, 0],
  ];
  for (const [ax, az, bx, bz] of spans) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const pt = new THREE.Vector3(THREE.MathUtils.lerp(ax, bx, t), ph - 0.1 - Math.sin(t * Math.PI) * 0.42, THREE.MathUtils.lerp(az, bz, t));
      pts.push(pt);
      if (i > 0 && i < 10 && i % 2 === 0) strBulbPositions.push(pt);
    }
    pergola.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }
  const strInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 8, 6), sconceMat, strBulbPositions.length);
  strBulbPositions.forEach((p, idx) => {
    dummy.position.copy(p);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    strInst.setMatrixAt(idx, dummy.matrix);
  });
  strInst.instanceMatrix.needsUpdate = true;
  pergola.add(strInst);

  // Cozy Fire Pit Table centered under the pergola
  const tableBase = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.56, 1.45), stoneBaseMat);
  tableBase.position.y = 0.28;
  tableBase.castShadow = true;
  tableBase.receiveShadow = true;
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.12, 1.75), cliffStoneMat);
  tableTop.position.y = 0.6;
  const fireBed = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.65), new THREE.MeshStandardMaterial({ color: '#1f1c1a', roughness: 0.96 }));
  fireBed.position.y = 0.66;
  const flameMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.62, 7),
    new THREE.MeshBasicMaterial({ color: '#ff9d3b', transparent: true, opacity: 0.92 })
  );
  flameMesh.position.y = 0.96;
  const fireLight = new THREE.PointLight('#ff9a3c', 6.8, 15, 1.5);
  fireLight.position.y = 1.45;
  pergola.add(tableBase, tableTop, fireBed, flameMesh, fireLight);
  flickerLights.push(fireLight);

  group.add(pergola);
  pushBox(-5.6, -1.4, 1.38, 0.95);

  // ── 8. Wooden Cedar Jacuzzi / Hot Tub (East Terrace) ──────────────────────
  const jacuzzi = new THREE.Group();
  jacuzzi.name = 'Wooden Jacuzzi';
  jacuzzi.userData.studioBuiltinId = 'env_mountain_jacuzzi';
  jacuzzi.position.set(6.4, 0, -1.8);
  const cedarMat = new THREE.MeshStandardMaterial({ color: '#8f5d38', roughness: 0.72 });
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.88, 1.05, 22), cedarMat);
  tub.position.y = 0.525;
  tub.castShadow = true;
  tub.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.12, 10, 26), darkBeamMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.05;
  for (const hy of [0.28, 0.76]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.94, 0.035, 6, 26), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    jacuzzi.add(hoop);
  }
  const tubWaterMat = new THREE.MeshStandardMaterial({
    color: '#3ed6db',
    emissive: '#177c8f',
    emissiveIntensity: mood === 'day' ? 0.25 : 0.75,
    roughness: 0.08,
    metalness: 0.18,
  });
  emissiveTargets.push({ mat: tubWaterMat, day: 0.25, sunset: 0.75, twilight: 0.9, night: 1.1 });
  const tubWater = new THREE.Mesh(new THREE.CircleGeometry(1.76, 24), tubWaterMat);
  tubWater.rotation.x = -Math.PI / 2;
  tubWater.position.y = 0.92;
  // Wooden entry step
  const tubStep = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.42, 0.65), cedarMat);
  tubStep.position.set(0, 0.21, 2.2);
  tubStep.castShadow = true;
  jacuzzi.add(tub, rim, tubWater, tubStep);

  // Soft rising steam wisps above hot tub
  const steamMat = new THREE.MeshBasicMaterial({ color: '#eef7ff', transparent: true, opacity: 0.24, depthWrite: false });
  for (let i = 0; i < 8; i++) {
    const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 7, 6), steamMat);
    wisp.position.set(0, 1.1, 0);
    jacuzzi.add(wisp);
    steamPuffs.push({ mesh: wisp, phase: i / 8, speed: 0.34 + (i % 3) * 0.08, angle: (i / 8) * Math.PI * 2 });
  }
  group.add(jacuzzi);
  pushBox(6.4, -1.8, 2.08, 2.08);

  // ── 9. Scenic Viewpoint Binoculars aiming out at the Distant Ocean ────────
  const bino = new THREE.Group();
  bino.position.set(0, 0, 6.75);
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.3, metalness: 0.78 });
  const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 14), ironMat);
  bBase.position.y = 0.07;
  const bStem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.38, 12), ironMat);
  bStem.position.y = 0.75;
  const bHead = new THREE.Group();
  bHead.position.y = 1.48;
  bHead.rotation.x = 0.14; // tilted slightly downward across the misty gorge toward the distant sea!
  for (const ox of [-0.11, 0.11]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.56, 12), brassMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(ox, 0, 0.12);
    bHead.add(tube);
  }
  const bBridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.18), ironMat);
  bHead.add(bBridge);
  bino.add(bBase, bStem, bHead);
  group.add(bino);
  pushBox(0, 6.75, 0.45, 0.45);

  // ── 10. Dense Instanced Pine & Broadleaf Forest on Surrounding Slopes ─────
  const pinePositions: { x: number; z: number; sc: number; ci: number }[] = [];
  const leafPositions: { x: number; z: number; sc: number; ci: number }[] = [];

  // Deterministic pseudo-random generator for clean stable tree placement
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const tx = (rand() - 0.5) * 185;
    const tz = -42 + rand() * 155;
    // Keep terrace, chalet footprint & immediate cliff vista window unobstructed
    if (Math.abs(tx) < 13.8 && tz > -24 && tz < 11) continue;
    if (Math.abs(tx) < 8.5 && tz >= 10 && tz < 24) continue; // clear view from binoculars straight into gorge!
    const ty = getMountainGroundHeight(tx, tz);
    if (ty < -42) continue;

    if (rand() < 0.72 && pinePositions.length < 240) {
      pinePositions.push({ x: tx, z: tz, sc: 0.9 + rand() * 0.95, ci: i % 3 });
    } else if (leafPositions.length < 95) {
      leafPositions.push({ x: tx, z: tz, sc: 0.85 + rand() * 0.75, ci: i % 3 });
    }
  }

  // Pine trees (1 trunk + 2 stacked conifer cones via InstancedMesh = 2 draw calls!)
  const pTrunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 3.0, 6);
  const pTrunkMat = new THREE.MeshStandardMaterial({ color: '#4d3623', roughness: 0.94 });
  const pConeGeo = new THREE.ConeGeometry(2.15, 4.8, 7);
  const pConeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 });
  const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, pinePositions.length);
  const pCones = new THREE.InstancedMesh(pConeGeo, pConeMat, pinePositions.length * 2);
  const pinePalette = [new THREE.Color('#244f38'), new THREE.Color('#2f6140'), new THREE.Color('#1f4230')];

  pinePositions.forEach((p, idx) => {
    const gy = getMountainGroundHeight(p.x, p.z);
    dummy.position.set(p.x, gy + 1.3 * p.sc, p.z);
    dummy.rotation.set(0, idx * 0.5, 0);
    dummy.scale.setScalar(p.sc);
    dummy.updateMatrix();
    pTrunks.setMatrixAt(idx, dummy.matrix);

    const col = pinePalette[p.ci];
    dummy.position.set(p.x, gy + 4.1 * p.sc, p.z);
    dummy.scale.setScalar(p.sc);
    dummy.updateMatrix();
    pCones.setMatrixAt(idx * 2, dummy.matrix);
    pCones.setColorAt(idx * 2, col);

    dummy.position.set(p.x, gy + 6.4 * p.sc, p.z);
    dummy.scale.setScalar(p.sc * 0.72);
    dummy.updateMatrix();
    pCones.setMatrixAt(idx * 2 + 1, dummy.matrix);
    pCones.setColorAt(idx * 2 + 1, col);
  });
  pTrunks.instanceMatrix.needsUpdate = true;
  pCones.instanceMatrix.needsUpdate = true;
  if (pCones.instanceColor) pCones.instanceColor.needsUpdate = true;
  group.add(pTrunks, pCones);

  // Broadleaf hillside trees (1 trunk + 2 lobe canopy via InstancedMesh = 2 draw calls!)
  const bTrunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.8, 6);
  const bLeafGeo = new THREE.DodecahedronGeometry(1.75, 1);
  const bLeafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
  const bTrunks = new THREE.InstancedMesh(bTrunkGeo, pTrunkMat, leafPositions.length);
  const bLeaves = new THREE.InstancedMesh(bLeafGeo, bLeafMat, leafPositions.length);
  const broadPalette = [new THREE.Color('#4a7a42'), new THREE.Color('#6b8f47'), new THREE.Color('#bd783e')];

  leafPositions.forEach((p, idx) => {
    const gy = getMountainGroundHeight(p.x, p.z);
    dummy.position.set(p.x, gy + 1.25 * p.sc, p.z);
    dummy.rotation.set(0, idx * 0.9, 0);
    dummy.scale.setScalar(p.sc);
    dummy.updateMatrix();
    bTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, gy + 3.4 * p.sc, p.z);
    dummy.scale.set(p.sc * 1.15, p.sc * 0.95, p.sc * 1.05);
    dummy.updateMatrix();
    bLeaves.setMatrixAt(idx, dummy.matrix);
    bLeaves.setColorAt(idx, broadPalette[p.ci]);
  });
  bTrunks.instanceMatrix.needsUpdate = true;
  bLeaves.instanceMatrix.needsUpdate = true;
  if (bLeaves.instanceColor) bLeaves.instanceColor.needsUpdate = true;
  group.add(bTrunks, bLeaves);

  return {
    group,
    oceanMaterials,
    skyMaterial: sky.material,
    mistMaterials,
    emissiveTargets,
    starsMaterial,
    flickerLights,
    cityColliders,
    groundHeightAt: getMountainGroundHeight,
    smokePuffs,
    steamPuffs,
    flameMesh,
  };
}
