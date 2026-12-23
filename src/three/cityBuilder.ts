import * as THREE from 'three';
import type { LightingMood } from '../types.ts';
import { createOceanMesh, createSkyDome } from './oceanShader.ts';

export interface CityCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface CityFountainDrop {
  mesh: THREE.Mesh;
  phase: number;
  angle: number;
  speed: number;
}

export interface CityBuildResult {
  group: THREE.Group;
  oceanMaterials: THREE.ShaderMaterial[];
  skyMaterial: THREE.ShaderMaterial;
  flickerLights: { light: THREE.PointLight; base: number; phase: number }[];
  cityColliders: CityCollider[];
  fountainDrops: CityFountainDrop[];
  cinemaDoorMesh: THREE.Object3D;
  cinemaPortalPos: THREE.Vector3;
  groundHeightAt: (x: number, z: number) => number;
}

export const CITY_CINEMA_PORTAL = { x: 0, z: -21.8, radius: 4.4 };

// Smooth elevation helper shared between geometry placement & avatar walking physics
export function getCityGroundHeight(x: number, z: number): number {
  let y = 0;

  // 1. Arched pedestrian footbridge spanning the east inlet (x: 11.2 -> 23.8, z: 16.0..20.2)
  if (x >= 11.0 && x <= 24.2 && z >= 15.6 && z <= 20.6) {
    const t = THREE.MathUtils.clamp((x - 11.2) / (23.8 - 11.2), 0, 1);
    const deckBase = THREE.MathUtils.lerp(0, 2.6, THREE.MathUtils.smoothstep(t, 0, 1));
    const arch = Math.sin(t * Math.PI) * 1.15;
    y = Math.max(y, deckBase + arch);
  }

  // 2. East Overlook Hill plateau centered at (30.5, 19.5)
  const hdx = x - 30.5;
  const hdz = z - 19.5;
  const hDist = Math.hypot(hdx, hdz);
  if (hDist < 12.2) {
    // Flat walkable plateau radius 6.6m, smooth bevel skirt to 12.2m
    const plateau = 1 - THREE.MathUtils.smoothstep(hDist, 6.6, 12.0);
    y = Math.max(y, plateau * 2.6);
  }

  // 3. NW Amphitheater tiered plaza steps centered around (-11.5, -11.5) facing SE
  const adx = x - -13.5;
  const adz = z - -13.5;
  const adist = Math.hypot(adx, adz);
  if (adist >= 2.2 && adist <= 8.2 && adx > -1.0 && adz > -1.0) {
    const tier = adist < 4.3 ? 1.05 : adist < 6.2 ? 0.68 : 0.32;
    y = Math.max(y, tier);
  }

  // 4. Slight elevated cinema entrance steps (x: -4.8..4.8, z: -24.2..-21.8)
  if (Math.abs(x) <= 5.0 && z <= -21.8 && z >= -24.4) {
    const st = THREE.MathUtils.clamp((-21.8 - z) / 2.2, 0, 1);
    y = Math.max(y, st * 0.48);
  }

  // 5. Gentle wooden viewing pier height (x: -4.2..4.2, z: 27.0..42.0)
  if (Math.abs(x) <= 4.3 && z >= 26.8 && z <= 42.2) {
    y = Math.max(y, 0.22);
  }

  // 6. West sandy beach cove gentle slope down toward shallow turquoise water
  const cdx = (x - -24.0) / 13.0;
  const cdz = (z - 22.8) / 8.8;
  const coveR = Math.hypot(cdx, cdz);
  if (z > 13.5 && x < -10.5 && coveR < 1.25) {
    const slope = THREE.MathUtils.clamp((z - 14.5) / 10.5, 0, 1);
    return Math.min(y, -slope * 0.55);
  }

  return y;
}

// ── Procedural Canvas Textures (zero external downloads) ──────────────────────

function createStonePlazaTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8b6a0';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle warm cobblestone / flagstone blocks
  const rows = 8;
  const cols = 8;
  const bw = 512 / cols;
  const bh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = ((r * 17 + col * 31) & 15) - 7;
      const baseR = 198 + shade * 1.6;
      const baseG = 179 + shade * 1.4;
      const baseB = 158 + shade * 1.2;
      ctx.fillStyle = `rgb(${Math.round(baseR)},${Math.round(baseG)},${Math.round(baseB)})`;
      ctx.fillRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
      // Warm highlight bevel
      ctx.strokeStyle = 'rgba(255,244,230,0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(col * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
    }
  }
  // Fine tactile grain
  for (let i = 0; i < 1600; i++) {
    const gx = (i * 73) % 512;
    const gy = (i * 197) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90,72,56,0.06)' : 'rgba(255,250,240,0.07)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(11, 10);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createWoodPierTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7e593b';
  ctx.fillRect(0, 0, 256, 256);
  const planks = 12;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const tone = ((i * 23) % 19) - 9;
    ctx.fillStyle = `rgb(${132 + tone},${94 + tone * 0.8},${64 + tone * 0.6})`;
    ctx.fillRect(0, i * ph + 1, 256, ph - 2);
    ctx.fillStyle = 'rgba(40,24,14,0.38)';
    ctx.fillRect(0, i * ph + ph - 1.5, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 5);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createBuildingFacadeTexture(
  baseHex: string,
  trimHex: string,
  cols: number,
  rows: number,
  warmLitRatio: number,
  seed: number,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal floor cornices
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, r * rh, 512, 5);
    for (let col = 0; col < cols; col++) {
      const h = Math.sin((r * 13.7 + col * 29.3 + seed * 7.1)) * 0.5 + 0.5;
      const isLit = h < warmLitRatio;
      const wx = col * cw + cw * 0.2;
      const wy = r * rh + rh * 0.24;
      const ww = cw * 0.6;
      const wh = rh * 0.56;

      // Window recess frame
      ctx.fillStyle = '#2d2930';
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      if (isLit) {
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, '#ffe3a3');
        g.addColorStop(1, '#f29e52');
        ctx.fillStyle = g;
      } else {
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, '#5f7696');
        g.addColorStop(1, '#2b384d');
        ctx.fillStyle = g;
      }
      ctx.fillRect(wx, wy, ww, wh);

      // Mullion crossbars
      ctx.fillStyle = 'rgba(42,36,42,0.55)';
      ctx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy + wh * 0.55 - 1.5, ww, 3);

      // Sill highlight
      ctx.fillStyle = trimHex;
      ctx.fillRect(wx - 5, wy + wh + 2, ww + 10, 5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createAwningTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShopSignTexture(title: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e8b84b';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fg;
  ctx.font = 'bold 48px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCinemaMarqueeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#2a1c28');
  g.addColorStop(0.5, '#1b1624');
  g.addColorStop(1, '#261822');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#f2c15c';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);

  // Subtle glowing inner frame
  ctx.strokeStyle = '#ffdf91';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 968, 200);

  // Title glow
  ctx.shadowColor = '#f5a942';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#fff3cf';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MINGLE CINEMA', 512, 106);

  ctx.shadowBlur = 6;
  ctx.fillStyle = '#f2b866';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('NOW SHOWING  •  WALK UP OR CLICK TO ENTER', 512, 182);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createMoviePosterTexture(title: string, c1: string, c2: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 384);

  // Stylized sunset disc + wave horizon
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(128, 175, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(12,24,46,0.75)';
  ctx.fillRect(0, 215, 256, 169);

  ctx.strokeStyle = '#f5d27b';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 364);

  ctx.fillStyle = '#fff5e0';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 305);
  ctx.fillStyle = '#f5c76e';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('FEATURE FILM', 128, 342);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── Main City Builder ─────────────────────────────────────────────────────────

export function buildCityEnvironment(
  mood: LightingMood = 'sunset',
  maxAniso = 4
): CityBuildResult {
  const group = new THREE.Group();
  const cityColliders: CityCollider[] = [];
  const flickerLights: { light: THREE.PointLight; base: number; phase: number }[] = [];
  const oceanMaterials: THREE.ShaderMaterial[] = [];
  const fountainDrops: CityFountainDrop[] = [];

  const pushBox = (x: number, z: number, halfW: number, halfD: number) => {
    cityColliders.push({ x, z, halfW, halfD });
  };

  // ── 1. Custom GLSL Sky Dome & Harbor Ocean ────────────────────────────────
  const sky = createSkyDome(mood, 290);
  group.add(sky.mesh);

  // Ocean spans wide south/east/west around the harbor seawall at z = 27.5
  const ocean = createOceanMesh({
    width: 360,
    depth: 260,
    segmentsX: 96,
    segmentsZ: 96,
    mood,
    shoreMode: 0,
    shoreZ: 27.5,
    waveAmp: 0.72,
    opacity: 0.94,
  });
  ocean.mesh.position.set(0, -0.56, 118);
  group.add(ocean.mesh);
  oceanMaterials.push(ocean.material);

  // Sandy sea floor beneath the shallow water so transparent edges glow crystal turquoise
  const seaBedMat = new THREE.MeshStandardMaterial({ color: '#c4ab82', roughness: 0.96, metalness: 0 });
  const seaBed = new THREE.Mesh(new THREE.PlaneGeometry(340, 220), seaBedMat);
  seaBed.rotation.x = -Math.PI / 2;
  seaBed.position.set(0, -1.65, 116);
  seaBed.receiveShadow = true;
  group.add(seaBed);

  // ── 2. Ground Plane, Stone Plaza & Pedestrian Promenade ───────────────────
  const plazaTex = createStonePlazaTexture(maxAniso);
  const plazaMat = new THREE.MeshStandardMaterial({
    map: plazaTex,
    roughness: 0.84,
    metalness: 0.04,
  });

  // Main city stone platform with smooth cutouts for the west sandy beach cove & east inlet under the bridge
  // Shape coordinates map (shape.x = world X, shape.y = -world Z) after rotateX(-PI/2)
  const groundShape = new THREE.Shape();
  groundShape.moveTo(-54, 46.5); // NW corner (x=-54, z=-46.5)
  groundShape.lineTo(54, 46.5);  // NE corner (x=54, z=-46.5)
  groundShape.lineTo(54, -27.5); // SE corner (x=54, z=27.5)
  // East inlet cutout under the arched footbridge (around x=17.5, z=12..27.5)
  groundShape.lineTo(23.8, -27.5);
  groundShape.quadraticCurveTo(23.2, -11.5, 17.5, -11.5);
  groundShape.quadraticCurveTo(11.8, -11.5, 11.2, -27.5);
  // Central waterfront seawall straight edge (x=11.2 -> x=-12.2 at z=27.5)
  groundShape.lineTo(-12.2, -27.5);
  // West sandy beach cove cutout curving smoothly inland (around x=-24.2, z=15..27.5)
  groundShape.quadraticCurveTo(-15.0, -15.2, -24.2, -15.2);
  groundShape.quadraticCurveTo(-33.5, -15.2, -36.0, -27.5);
  groundShape.lineTo(-54, -27.5);
  groundShape.closePath();

  const cityGroundGeo = new THREE.ExtrudeGeometry(groundShape, { depth: 2.2, bevelEnabled: false, curveSegments: 20 });
  cityGroundGeo.rotateX(-Math.PI / 2);
  // Normalize UVs into clean tiled world meters so cobblestones stay uniform and crisp
  const gPos = cityGroundGeo.attributes.position as THREE.BufferAttribute;
  const gUv = cityGroundGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < gPos.count; i++) {
    gUv.setXY(i, gPos.getX(i) * 0.012, gPos.getZ(i) * 0.012);
  }
  const cityGround = new THREE.Mesh(cityGroundGeo, plazaMat);
  cityGround.position.set(0, -2.2, 0); // top surface exactly y=0
  cityGround.receiveShadow = true;
  group.add(cityGround);

  // Decorative central plaza circular mosaic compass around the fountain
  const compassOuter = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 9.6, 48),
    new THREE.MeshStandardMaterial({ color: '#d7c3aa', roughness: 0.82 })
  );
  compassOuter.rotation.x = -Math.PI / 2;
  compassOuter.position.set(0, 0.02, -2);
  compassOuter.receiveShadow = true;
  group.add(compassOuter);

  const compassBand = new THREE.Mesh(
    new THREE.RingGeometry(9.4, 10.1, 48),
    new THREE.MeshStandardMaterial({ color: '#9c7356', roughness: 0.8 })
  );
  compassBand.rotation.x = -Math.PI / 2;
  compassBand.position.set(0, 0.025, -2);
  compassBand.receiveShadow = true;
  group.add(compassBand);

  // Promenade stone walkway leading from Cinema straight to Pier
  const axisWalk = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 49.5),
    new THREE.MeshStandardMaterial({ color: '#d9c8b4', roughness: 0.78 })
  );
  axisWalk.rotation.x = -Math.PI / 2;
  axisWalk.position.set(0, 0.015, 2.5);
  axisWalk.receiveShadow = true;
  group.add(axisWalk);

  // Lush grass park strips on edges + framing behind cinema
  const grassMat = new THREE.MeshStandardMaterial({ color: '#4d7c4f', roughness: 0.92 });
  const westParkLawn = new THREE.Mesh(new THREE.PlaneGeometry(16, 46), grassMat);
  westParkLawn.rotation.x = -Math.PI / 2;
  westParkLawn.position.set(-46, 0.02, -12);
  westParkLawn.receiveShadow = true;
  group.add(westParkLawn);

  // ── 3. West Sandy Beach Cove (smooth shoreline dipping into GLSL water) ───
  const sandMat = new THREE.MeshStandardMaterial({ color: '#dec396', roughness: 0.94 });
  const beachGeo = new THREE.CylinderGeometry(12.8, 15.2, 1.35, 36);
  const beachCove = new THREE.Mesh(beachGeo, sandMat);
  beachCove.position.set(-24.2, -0.58, 22.8);
  beachCove.scale.set(1.06, 1, 0.76);
  beachCove.receiveShadow = true;
  group.add(beachCove);

  // Coastal inlet cutaway visual (dark sandy cove bed under bridge)
  const inletBed = new THREE.Mesh(
    new THREE.CircleGeometry(6.8, 28),
    new THREE.MeshStandardMaterial({ color: '#8f7d64', roughness: 0.95 })
  );
  inletBed.rotation.x = -Math.PI / 2;
  inletBed.position.set(17.5, -0.95, 20.5);
  group.add(inletBed);

  // Waterfront stone seawall coping & parapet bollards (leaving pier gap x: -4.2..4.2 & beach cove)
  const stoneTrimMat = new THREE.MeshStandardMaterial({ color: '#9c9082', roughness: 0.8 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.45, metalness: 0.7 });

  const addSeawallSegment = (xCenter: number, zCenter: number, w: number, d: number) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.88, d), stoneTrimMat);
    wall.position.set(xCenter, 0.44, zCenter);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    // Warm coping cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.14, d + 0.18), new THREE.MeshStandardMaterial({ color: '#c4b8a8', roughness: 0.75 }));
    cap.position.set(xCenter, 0.92, zCenter);
    group.add(cap);
    pushBox(xCenter, zCenter, w * 0.5 + 0.15, d * 0.5 + 0.25);
  };

  // Seawall east of pier toward inlet
  addSeawallSegment(7.8, 27.2, 7.2, 0.75);
  // Seawall west of pier toward beach cove
  addSeawallSegment(-8.4, 27.2, 8.2, 0.75);
  // Outer west harbor edge near ocean
  addSeawallSegment(-41.0, 27.2, 13.0, 0.75);
  // East waterfront edge beyond overlook hill
  addSeawallSegment(39.5, 27.2, 14.0, 0.75);

  // Invisible safety collider along the sandy cove water edge so players stay on shore
  pushBox(-24.2, 26.8, 12.6, 1.4);
  // Safety collider blocking walking straight into the east inlet water (under the bridge!)
  pushBox(17.5, 22.8, 5.2, 4.2);

  // ── 4. Wooden Viewing Pier extending into the animated GLSL ocean ─────────
  const pierTex = createWoodPierTexture(maxAniso);
  const pierMat = new THREE.MeshStandardMaterial({ map: pierTex, roughness: 0.8 });
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.42, 15.6), pierMat);
  pierDeck.position.set(0, 0.01, 34.8); // extends z=27..42.6
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  group.add(pierDeck);

  // Pier timber pilings down into the ocean
  const pileGeo = new THREE.CylinderGeometry(0.28, 0.32, 3.6, 10);
  const pileMat = new THREE.MeshStandardMaterial({ color: '#4f3a2a', roughness: 0.92 });
  for (const px of [-3.9, 3.9]) {
    for (const pz of [28.2, 31.8, 35.4, 39.0, 42.2]) {
      const pile = new THREE.Mesh(pileGeo, pileMat);
      pile.position.set(px, -0.45, pz);
      pile.castShadow = true;
      group.add(pile);
      // Bollard top cap lamp at outer ends
      if (pz === 42.2 || pz === 35.4) {
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.24, 10),
          new THREE.MeshStandardMaterial({ color: '#ffe3a3', emissive: '#ffbe55', emissiveIntensity: 1.9 })
        );
        cap.position.set(px, 1.42, pz);
        group.add(cap);
      }
    }
    // Rail beams
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 14.4), pileMat);
    rail.position.set(px, 1.02, 34.9);
    group.add(rail);
  }
  const endRail = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.1, 0.14), pileMat);
  endRail.position.set(0, 1.02, 42.2);
  group.add(endRail);

  // Pier safety colliders
  pushBox(-4.2, 34.8, 0.35, 7.9);
  pushBox(4.2, 34.8, 0.35, 7.9);
  pushBox(0, 42.4, 4.4, 0.4);

  // ── 5. HERO LANDMARK: Mingle Cinema Building (linked to ch-cinema!) ───────
  const cinemaGroup = new THREE.Group();
  cinemaGroup.name = 'Harbor Cinema';
  cinemaGroup.userData.studioBuiltinId = 'env_harbor_cinema';
  cinemaGroup.position.set(0, 0, -30);

  const cinemaWallMat = new THREE.MeshStandardMaterial({ color: '#3b2e3d', roughness: 0.72, metalness: 0.08 });
  const cinemaTrimMat = new THREE.MeshStandardMaterial({ color: '#e3b254', roughness: 0.35, metalness: 0.68 });
  const cinemaAccentMat = new THREE.MeshStandardMaterial({ color: '#9c3445', roughness: 0.65 });

  // Main Art-Deco auditorium volume
  const mainHall = new THREE.Mesh(new THREE.BoxGeometry(22.4, 10.6, 12.2), cinemaWallMat);
  mainHall.position.set(0, 5.3, 0);
  mainHall.castShadow = true;
  mainHall.receiveShadow = true;
  cinemaGroup.add(mainHall);

  // Stepped golden Art-Deco crown parapet
  const crown1 = new THREE.Mesh(new THREE.BoxGeometry(16.0, 2.2, 11.4), cinemaAccentMat);
  crown1.position.set(0, 11.4, 0.2);
  crown1.castShadow = true;
  cinemaGroup.add(crown1);

  const crown2 = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.0, 10.6), cinemaWallMat);
  crown2.position.set(0, 13.2, 0.3);
  crown2.castShadow = true;
  cinemaGroup.add(crown2);

  // Vertical glowing brass fins on front facade
  for (const fx of [-8.8, -6.2, 6.2, 8.8]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 10.2, 0.65), cinemaTrimMat);
    fin.position.set(fx, 5.3, 6.25);
    cinemaGroup.add(fin);
    const finGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 9.4, 0.14),
      new THREE.MeshStandardMaterial({ color: '#fff0c4', emissive: '#f5b342', emissiveIntensity: 1.4 })
    );
    finGlow.position.set(fx, 5.2, 6.62);
    cinemaGroup.add(finGlow);
  }

  // Grand projecting marquee canopy
  const marqueeCanopy = new THREE.Mesh(new THREE.BoxGeometry(14.6, 1.85, 3.6), cinemaAccentMat);
  marqueeCanopy.position.set(0, 4.95, 7.6);
  marqueeCanopy.castShadow = true;
  cinemaGroup.add(marqueeCanopy);

  const marqueeTex = createCinemaMarqueeTexture(maxAniso);
  const marqueeFace = new THREE.Mesh(
    new THREE.PlaneGeometry(13.8, 1.72),
    new THREE.MeshStandardMaterial({
      map: marqueeTex,
      emissiveMap: marqueeTex,
      emissive: new THREE.Color('#ffd078'),
      emissiveIntensity: 0.95,
      roughness: 0.3,
    })
  );
  marqueeFace.position.set(0, 4.95, 9.44);
  cinemaGroup.add(marqueeFace);

  // Instanced golden chase bulbs framing the marquee canopy
  const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff6d6', emissive: '#ffc457', emissiveIntensity: 2.2 });
  const marqueeBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, 28);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 14; i++) {
    const bx = -6.8 + i * (13.6 / 13);
    dummy.position.set(bx, 4.02, 9.46);
    dummy.updateMatrix();
    marqueeBulbs.setMatrixAt(i, dummy.matrix);
    dummy.position.set(bx, 5.88, 9.46);
    dummy.updateMatrix();
    marqueeBulbs.setMatrixAt(i + 14, dummy.matrix);
  }
  marqueeBulbs.instanceMatrix.needsUpdate = true;
  cinemaGroup.add(marqueeBulbs);

  // Glowing Cinema Lobby Doors (clickable portal!)
  const cinemaDoorGroup = new THREE.Group();
  cinemaDoorGroup.position.set(0, 2.0, 6.28);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.6, 0.32), cinemaTrimMat);
  cinemaDoorGroup.add(doorFrame);
  const doorGlassMat = new THREE.MeshStandardMaterial({
    color: '#ffe5ad',
    emissive: '#f09f3e',
    emissiveIntensity: 0.92,
    roughness: 0.12,
    metalness: 0.3,
  });
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.1, 0.38), doorGlassMat);
  cinemaDoorGroup.add(doorGlass);
  // Central brass divider bar
  const doorSplit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 0.44), darkMetalMat);
  cinemaDoorGroup.add(doorSplit);
  cinemaDoorGroup.userData.cinemaPortal = true;
  doorGlass.userData.cinemaPortal = true;
  cinemaGroup.add(cinemaDoorGroup);

  // Entrance steps (red carpet center!)
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(9.6 - s * 0.4, 0.16, 1.1),
      stoneTrimMat
    );
    step.position.set(0, 0.08 + s * 0.16, 8.2 - s * 0.72);
    step.receiveShadow = true;
    cinemaGroup.add(step);
  }
  const redCarpet = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.04, 5.4),
    new THREE.MeshStandardMaterial({ color: '#a82a38', roughness: 0.92 })
  );
  redCarpet.position.set(0, 0.03, 9.8);
  redCarpet.receiveShadow = true;
  cinemaGroup.add(redCarpet);

  // Movie posters flanking the doors
  const posters = [
    { x: -4.8, title: 'SUNSET BAY', c1: '#e06b4f', c2: '#332854', accent: '#ffd37d' },
    { x: 4.8, title: 'STARLIGHT', c1: '#2d4b7d', c2: '#1a1830', accent: '#ffba82' },
  ];
  for (const p of posters) {
    const pFrame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.95, 0.2), cinemaTrimMat);
    pFrame.position.set(p.x, 2.2, 6.22);
    cinemaGroup.add(pFrame);
    const pTex = createMoviePosterTexture(p.title, p.c1, p.c2, p.accent);
    const pFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.78, 2.66),
      new THREE.MeshStandardMaterial({ map: pTex, emissiveMap: pTex, emissive: '#ffdfaa', emissiveIntensity: 0.38 })
    );
    pFace.position.set(p.x, 2.2, 6.34);
    cinemaGroup.add(pFace);
  }

  // Warm cinema entrance glow light
  const cinemaLight = new THREE.PointLight('#ffbf69', 6.5, 18, 1.5);
  cinemaLight.position.set(0, 3.8, 9.2);
  cinemaGroup.add(cinemaLight);
  flickerLights.push({ light: cinemaLight, base: 6.5, phase: 0.6 });

  group.add(cinemaGroup);
  pushBox(0, -30, 11.4, 6.3);

  // ── 6. Central Grand Plaza Fountain & Animated Water Droplets ────────────
  const fountainGroup = new THREE.Group();
  fountainGroup.name = 'Plaza Fountain';
  fountainGroup.userData.studioBuiltinId = 'env_plaza_fountain';
  fountainGroup.position.set(0, 0, -2);
  const marbleMat = new THREE.MeshStandardMaterial({ color: '#ddd4c8', roughness: 0.55 });
  const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.65, 0.68, 24), marbleMat);
  basinOuter.position.y = 0.34;
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  fountainGroup.add(basinOuter);

  const basinRim = new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.22, 10, 28), marbleMat);
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 0.72;
  fountainGroup.add(basinRim);

  const fWaterMat = new THREE.MeshStandardMaterial({
    color: '#34d2d9',
    emissive: '#11586b',
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.86,
  });
  const basinWater = new THREE.Mesh(new THREE.CircleGeometry(3.15, 24), fWaterMat);
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.y = 0.62;
  fountainGroup.add(basinWater);

  // Stepped central spire bowls
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 2.2, 14), marbleMat);
  pillar.position.y = 1.45;
  pillar.castShadow = true;
  fountainGroup.add(pillar);
  const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.85, 0.38, 18), marbleMat);
  bowl1.position.y = 1.75;
  fountainGroup.add(bowl1);
  const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.42, 0.3, 16), marbleMat);
  bowl2.position.y = 2.65;
  fountainGroup.add(bowl2);

  // Animated water arcs
  const dropGeo = new THREE.SphereGeometry(0.085, 7, 6);
  const dropMat = new THREE.MeshStandardMaterial({
    color: '#d8faff',
    emissive: '#7ce7ff',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.78,
  });
  for (let i = 0; i < 24; i++) {
    const drop = new THREE.Mesh(dropGeo, dropMat);
    const angle = (i / 24) * Math.PI * 2;
    const phase = (i % 6) / 6;
    drop.position.set(0, 2.75, 0);
    fountainGroup.add(drop);
    fountainDrops.push({ mesh: drop, phase, angle, speed: 0.85 + (i % 3) * 0.14 });
  }
  const fLight = new THREE.PointLight('#74e8ff', 2.4, 9, 1.8);
  fLight.position.set(0, 1.4, 0);
  fountainGroup.add(fLight);
  group.add(fountainGroup);
  pushBox(0, -2, 3.65, 3.65);

  // ── 7. Curved Tiered Amphitheater Seating (NW Plaza Corner) ───────────────
  const amphMat = new THREE.MeshStandardMaterial({ color: '#d4c3af', roughness: 0.8 });
  const amphSteps = [
    { rInner: 6.2, rOuter: 8.2, h: 0.32 },
    { rInner: 4.3, rOuter: 6.2, h: 0.68 },
    { rInner: 2.2, rOuter: 4.3, h: 1.05 },
  ];
  for (const st of amphSteps) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, st.rOuter, 0, Math.PI * 0.5, false);
    shape.lineTo(Math.cos(Math.PI * 0.5) * st.rInner, Math.sin(Math.PI * 0.5) * st.rInner);
    shape.absarc(0, 0, st.rInner, Math.PI * 0.5, 0, true);
    shape.closePath();
    const ext = new THREE.ExtrudeGeometry(shape, { depth: st.h, bevelEnabled: false, curveSegments: 16 });
    ext.rotateX(Math.PI / 2);
    const stepMesh = new THREE.Mesh(ext, amphMat);
    stepMesh.position.set(-13.5, st.h, -13.5);
    stepMesh.receiveShadow = true;
    stepMesh.castShadow = true;
    group.add(stepMesh);
  }

  // ── 8. Stylized Shops, Cafes, Mid-Rise Apartments & Skyline Towers ────────
  const addBuilding = (opts: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    color: string;
    trim: string;
    cols: number;
    rows: number;
    lit: number;
    seed: number;
    rooftopTerrace?: boolean;
    awning?: { side: '+x' | '-x' | '+z'; c1: string; c2: string; sign: string; signBg: string };
  }) => {
    const bGroup = new THREE.Group();
    const bLabel = opts.awning?.sign ? opts.awning.sign.trim() : `Building ${opts.seed}`;
    const bSlug = `${bLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Math.round(opts.x)}_${Math.round(opts.z)}`.replace(/-/g, 'm');
    bGroup.name = bLabel;
    bGroup.userData.studioBuiltinId = `env_bldg_${bSlug}`;
    bGroup.position.set(opts.x, 0, opts.z);

    const facTex = createBuildingFacadeTexture(opts.color, opts.trim, opts.cols, opts.rows, opts.lit, opts.seed, maxAniso);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: facTex,
      roughness: 0.72,
      metalness: 0.06,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(opts.w, opts.h, opts.d), bodyMat);
    body.position.y = opts.h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    // Cornice roof cap
    const roofTrim = new THREE.Mesh(
      new THREE.BoxGeometry(opts.w + 0.5, 0.45, opts.d + 0.5),
      new THREE.MeshStandardMaterial({ color: opts.trim, roughness: 0.65 })
    );
    roofTrim.position.y = opts.h + 0.12;
    bGroup.add(roofTrim);

    // Cozy rooftop terrace pergola & warm glow for mid-rises
    if (opts.rooftopTerrace) {
      const pergMat = new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.85 });
      const pergola = new THREE.Mesh(new THREE.BoxGeometry(opts.w * 0.65, 0.18, opts.d * 0.62), pergMat);
      pergola.position.y = opts.h + 2.3;
      bGroup.add(pergola);
      for (const px of [-opts.w * 0.28, opts.w * 0.28]) {
        for (const pz of [-opts.d * 0.26, opts.d * 0.26]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 0.2), pergMat);
          post.position.set(px, opts.h + 1.2, pz);
          bGroup.add(post);
        }
      }
      // Rooftop planters
      const bushMat = new THREE.MeshStandardMaterial({ color: '#4d8753', roughness: 0.9 });
      const bush = new THREE.Mesh(new THREE.BoxGeometry(opts.w * 0.75, 0.65, 0.8), bushMat);
      bush.position.set(0, opts.h + 0.55, opts.d * 0.36);
      bGroup.add(bush);
    }

    // Cozy ground-floor storefront awning + sign
    if (opts.awning) {
      const awnTex = createAwningTexture(opts.awning.c1, opts.awning.c2);
      const awnMat = new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.75 });
      const signTex = createShopSignTexture(opts.awning.sign, opts.awning.signBg, '#fff4d9');
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: '#ffcf7d',
        emissiveIntensity: 0.42,
      });

      const aW = opts.awning.side === '+z' ? opts.w * 0.82 : opts.d * 0.82;
      const awn = new THREE.Mesh(new THREE.BoxGeometry(aW, 0.14, 1.9), awnMat);
      const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(5.8, aW * 0.76), 1.08), signMat);
      const glassStrip = new THREE.Mesh(
        new THREE.BoxGeometry(aW * 0.92, 2.5, 0.16),
        new THREE.MeshStandardMaterial({ color: '#ffe3a8', emissive: '#e89d42', emissiveIntensity: 0.65, roughness: 0.15 })
      );

      if (opts.awning.side === '+x') {
        awn.rotation.set(0.32, Math.PI / 2, 0);
        awn.position.set(opts.w * 0.5 + 0.85, 3.3, 0);
        signMesh.rotation.y = Math.PI / 2;
        signMesh.position.set(opts.w * 0.5 + 0.16, 4.35, 0);
        glassStrip.rotation.y = Math.PI / 2;
        glassStrip.position.set(opts.w * 0.5 + 0.04, 1.45, 0);
      } else if (opts.awning.side === '-x') {
        awn.rotation.set(0.32, -Math.PI / 2, 0);
        awn.position.set(-opts.w * 0.5 - 0.85, 3.3, 0);
        signMesh.rotation.y = -Math.PI / 2;
        signMesh.position.set(-opts.w * 0.5 - 0.16, 4.35, 0);
        glassStrip.rotation.y = -Math.PI / 2;
        glassStrip.position.set(-opts.w * 0.5 - 0.04, 1.45, 0);
      } else {
        awn.rotation.x = 0.32;
        awn.position.set(0, 3.3, opts.d * 0.5 + 0.85);
        signMesh.position.set(0, 4.35, opts.d * 0.5 + 0.16);
        glassStrip.position.set(0, 1.45, opts.d * 0.5 + 0.04);
      }
      bGroup.add(awn, signMesh, glassStrip);
    }

    group.add(bGroup);
    pushBox(opts.x, opts.z, opts.w * 0.5 + 0.25, opts.d * 0.5 + 0.25);
  };

  // West District: Cozy Cafes & Shops lining the pedestrian plaza
  addBuilding({
    x: -24.5, z: -11.5, w: 10.6, h: 11.2, d: 10.2,
    color: '#d99e7d', trim: '#f2e0c9', cols: 4, rows: 3, lit: 0.65, seed: 1,
    rooftopTerrace: true,
    awning: { side: '+x', c1: '#b8423a', c2: '#f7ece1', sign: 'HARBOR CAFÉ', signBg: '#36231d' },
  });
  addBuilding({
    x: -24.5, z: 2.2, w: 10.6, h: 9.8, d: 9.4,
    color: '#7da19c', trim: '#ece3d5', cols: 3, rows: 3, lit: 0.62, seed: 2,
    rooftopTerrace: true,
    awning: { side: '+x', c1: '#2d6e66', c2: '#f2ebe1', sign: 'BAKERY & BOOKS', signBg: '#1c2b2c' },
  });

  // East District: Gelato, Vinyl & Harbor Bistro
  addBuilding({
    x: 24.5, z: -11.5, w: 10.6, h: 11.8, d: 10.2,
    color: '#cfa87a', trim: '#f5ebd8', cols: 4, rows: 3, lit: 0.66, seed: 3,
    rooftopTerrace: true,
    awning: { side: '-x', c1: '#3a668a', c2: '#f2eee6', sign: 'VINYL & GELATO', signBg: '#1d2638' },
  });
  addBuilding({
    x: 24.5, z: 1.5, w: 10.6, h: 9.2, d: 9.2,
    color: '#c97e69', trim: '#f2e3d5', cols: 3, rows: 2, lit: 0.68, seed: 4,
    rooftopTerrace: true,
    awning: { side: '-x', c1: '#c45b39', c2: '#fff2e3', sign: 'SUNSET BISTRO', signBg: '#38221e' },
  });

  // Flanking Modern Skyline Mid-Rises & Towers behind Cinema + outer edges
  addBuilding({
    x: -23.5, z: -30.0, w: 12.0, h: 24.0, d: 11.5,
    color: '#5a6e8a', trim: '#d9c5a3', cols: 5, rows: 7, lit: 0.58, seed: 5,
    rooftopTerrace: true,
  });
  addBuilding({
    x: 23.5, z: -30.0, w: 12.0, h: 28.0, d: 11.5,
    color: '#4e6178', trim: '#e0c69a', cols: 5, rows: 8, lit: 0.55, seed: 6,
    rooftopTerrace: true,
  });
  addBuilding({
    x: -38.5, z: -22.5, w: 11.0, h: 19.5, d: 12.5,
    color: '#b8856c', trim: '#eddac5', cols: 4, rows: 6, lit: 0.56, seed: 7,
    rooftopTerrace: true,
  });
  addBuilding({
    x: -38.5, z: -4.0, w: 11.0, h: 15.0, d: 12.0,
    color: '#889485', trim: '#ebe1d1', cols: 4, rows: 4, lit: 0.52, seed: 8,
    rooftopTerrace: true,
  });
  addBuilding({
    x: 38.5, z: -18.5, w: 11.5, h: 22.5, d: 12.5,
    color: '#6e7c94', trim: '#e6d6bd', cols: 4, rows: 6, lit: 0.58, seed: 9,
    rooftopTerrace: true,
  });
  addBuilding({
    x: 38.5, z: 0.5, w: 11.0, h: 14.2, d: 11.0,
    color: '#c4a482', trim: '#f2e8da', cols: 4, rows: 4, lit: 0.6, seed: 10,
    rooftopTerrace: true,
  });

  // Distant low-poly skyline ring via InstancedMesh for impressive city scale at ~1 draw call
  const distTowerGeo = new THREE.BoxGeometry(1, 1, 1);
  const distTowerMat = new THREE.MeshStandardMaterial({ color: '#3b425c', roughness: 0.85, metalness: 0.1 });
  const distantTowers = new THREE.InstancedMesh(distTowerGeo, distTowerMat, 18);
  const towerPositions: [number, number, number, number, number][] = [
    [-64, -46, 13, 34, 12], [-48, -52, 12, 46, 12], [-32, -55, 14, 38, 12],
    [-16, -54, 12, 52, 14], [2, -56, 16, 42, 12], [20, -54, 13, 56, 14],
    [38, -52, 14, 39, 12], [56, -48, 12, 44, 12], [68, -32, 12, 32, 12],
    [66, -12, 13, 28, 12], [-66, -24, 13, 30, 12], [-66, -6, 12, 24, 12],
    [-55, -66, 16, 48, 14], [-24, -68, 18, 60, 14], [10, -68, 18, 54, 14],
    [42, -66, 16, 46, 14], [-42, -40, 11, 26, 11], [46, -38, 11, 30, 11],
  ];
  towerPositions.forEach(([tx, tz, tw, th, td], idx) => {
    dummy.position.set(tx, th * 0.5 - 1, tz);
    dummy.scale.set(tw, th, td);
    dummy.updateMatrix();
    distantTowers.setMatrixAt(idx, dummy.matrix);
  });
  distantTowers.instanceMatrix.needsUpdate = true;
  group.add(distantTowers);

  // ── 9. Arched Pedestrian Footbridge → East Overlook Hill & Octagonal Gazebo ──
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'Harbor Bridge';
  bridgeGroup.userData.studioBuiltinId = 'env_harbor_bridge';
  const bridgeSegments = 16;
  const bridgeWoodMat = new THREE.MeshStandardMaterial({ color: '#8f623c', roughness: 0.78 });
  const bridgeRailMat = new THREE.MeshStandardMaterial({ color: '#d8cfc2', roughness: 0.65 });
  for (let i = 0; i < bridgeSegments; i++) {
    const t0 = i / bridgeSegments;
    const t1 = (i + 1) / bridgeSegments;
    const tm = (t0 + t1) * 0.5;
    const xm = THREE.MathUtils.lerp(11.2, 23.8, tm);
    const ym0 = THREE.MathUtils.lerp(0, 2.6, THREE.MathUtils.smoothstep(t0, 0, 1)) + Math.sin(t0 * Math.PI) * 1.15;
    const ym1 = THREE.MathUtils.lerp(0, 2.6, THREE.MathUtils.smoothstep(t1, 0, 1)) + Math.sin(t1 * Math.PI) * 1.15;
    const ym = (ym0 + ym1) * 0.5;
    const segLen = Math.hypot((23.8 - 11.2) / bridgeSegments, ym1 - ym0) + 0.14;
    const slope = Math.atan2(ym1 - ym0, (23.8 - 11.2) / bridgeSegments);

    const plank = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.24, 4.4), bridgeWoodMat);
    plank.position.set(xm, ym - 0.1, 18.1);
    plank.rotation.z = slope;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);

    // Side railings
    for (const rz of [16.05, 20.15]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.16), bridgeRailMat);
      post.position.set(xm, ym + 0.48, rz);
      bridgeGroup.add(post);
    }
  }
  group.add(bridgeGroup);
  // Bridge side railing colliders so player stays centered safely crossing over the water
  pushBox(17.5, 15.8, 6.4, 0.35);
  pushBox(17.5, 20.4, 6.4, 0.35);

  // Overlook Grassy Hill mound centered at (30.5, 19.5)
  const hillGeo = new THREE.CylinderGeometry(7.2, 12.6, 2.8, 28);
  const hillMesh = new THREE.Mesh(hillGeo, grassMat);
  hillMesh.position.set(30.5, 1.2, 19.5); // top plateau cleanly at y=2.6
  hillMesh.receiveShadow = true;
  hillMesh.castShadow = true;
  group.add(hillMesh);

  // Stone terrace rim on top of the overlook hill
  const terraceRim = new THREE.Mesh(
    new THREE.CylinderGeometry(6.6, 6.8, 0.22, 24),
    new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.8 })
  );
  terraceRim.position.set(30.5, 2.52, 19.5);
  terraceRim.receiveShadow = true;
  group.add(terraceRim);

  // Octagonal Gazebo atop Overlook Hill
  const gazeboGroup = new THREE.Group();
  gazeboGroup.name = 'Hillside Gazebo';
  gazeboGroup.userData.studioBuiltinId = 'env_harbor_gazebo';
  gazeboGroup.position.set(30.5, 2.6, 19.5);
  const whiteTimber = new THREE.MeshStandardMaterial({ color: '#f0e9df', roughness: 0.6 });
  const copperRoof = new THREE.MeshStandardMaterial({ color: '#3b6e68', roughness: 0.48, metalness: 0.32 });

  const gazFloor = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.0, 0.18, 8), new THREE.MeshStandardMaterial({ color: '#9c714e', roughness: 0.82 }));
  gazFloor.position.y = 0.09;
  gazFloor.receiveShadow = true;
  gazeboGroup.add(gazFloor);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * 3.25;
    const pz = Math.sin(a) * 3.25;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.2, 10), whiteTimber);
    col.position.set(px, 1.7, pz);
    col.castShadow = true;
    gazeboGroup.add(col);
  }
  const gazRoof = new THREE.Mesh(new THREE.ConeGeometry(4.45, 2.1, 8), copperRoof);
  gazRoof.position.y = 4.25;
  gazRoof.castShadow = true;
  gazeboGroup.add(gazRoof);

  // Warm hanging lantern inside gazebo
  const gazLantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffbc4a', emissiveIntensity: 2.2 })
  );
  gazLantern.position.y = 2.95;
  gazeboGroup.add(gazLantern);
  const gazLight = new THREE.PointLight('#ffbf5e', 4.2, 14, 1.6);
  gazLight.position.y = 2.85;
  gazeboGroup.add(gazLight);
  flickerLights.push({ light: gazLight, base: 4.2, phase: 2.1 });

  group.add(gazeboGroup);
  // Hill cliff edge colliders (east, north, south) leaving west bridge entrance open
  pushBox(30.5, 11.4, 8.0, 0.8);
  pushBox(30.5, 26.8, 8.0, 0.8);
  pushBox(39.4, 19.5, 1.0, 8.0);

  // ── 10. Warm Streetlamps & Overhead Plaza String Lights ──────────────────
  const lampPositions: [number, number][] = [
    [-5.8, -19.5], [5.8, -19.5],
    [-6.2, -9.0], [6.2, -9.0],
    [-6.2, 5.5], [6.2, 5.5],
    [-6.0, 17.5], [6.0, 17.5],
    [-11.8, 25.0], [11.0, 25.0],
  ];

  const poleGeo = new THREE.CylinderGeometry(0.08, 0.14, 4.4, 8);
  const lampGlobeGeo = new THREE.SphereGeometry(0.28, 12, 10);
  const lampGlobeMat = new THREE.MeshStandardMaterial({
    color: '#fff4d4',
    emissive: '#ffbe55',
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  lampPositions.forEach(([lx, lz], idx) => {
    const pole = new THREE.Mesh(poleGeo, darkMetalMat);
    pole.position.set(lx, 2.2, lz);
    pole.castShadow = true;
    group.add(pole);

    const globe = new THREE.Mesh(lampGlobeGeo, lampGlobeMat);
    globe.position.set(lx, 4.55, lz);
    group.add(globe);

    if (idx % 2 === 0 || idx >= 8) {
      const pt = new THREE.PointLight('#ffbd61', 3.4, 14, 1.7);
      pt.position.set(lx, 4.2, lz);
      group.add(pt);
      flickerLights.push({ light: pt, base: 3.4, phase: idx * 0.9 });
    }
    pushBox(lx, lz, 0.28, 0.28);
  });

  // Catenary warm string lights crisscrossing the central plaza
  const stringSpans: [[number, number], [number, number]][] = [
    [[-5.8, -19.5], [5.8, -19.5]],
    [[-6.2, -9.0], [6.2, -9.0]],
    [[-6.2, 5.5], [6.2, 5.5]],
    [[-6.2, -9.0], [6.2, 5.5]],
    [[6.2, -9.0], [-6.2, 5.5]],
    [[-6.2, 5.5], [6.0, 17.5]],
    [[6.2, 5.5], [-6.0, 17.5]],
  ];
  const wireMat = new THREE.LineBasicMaterial({ color: '#2b2421' });
  const strBulbPositions: THREE.Vector3[] = [];
  for (const [[ax, az], [bx, bz]] of stringSpans) {
    const pts: THREE.Vector3[] = [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sag = Math.sin(t * Math.PI) * 0.85;
      const pt = new THREE.Vector3(
        THREE.MathUtils.lerp(ax, bx, t),
        4.45 - sag,
        THREE.MathUtils.lerp(az, bz, t)
      );
      pts.push(pt);
      if (i > 0 && i < steps && i % 2 === 0) strBulbPositions.push(pt);
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat);
    group.add(line);
  }
  const strBulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const strBulbMat = new THREE.MeshStandardMaterial({ color: '#fff3c8', emissive: '#ffbc47', emissiveIntensity: 2.3 });
  const strInst = new THREE.InstancedMesh(strBulbGeo, strBulbMat, strBulbPositions.length);
  strBulbPositions.forEach((p, i) => {
    dummy.position.copy(p);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    strInst.setMatrixAt(i, dummy.matrix);
  });
  strInst.instanceMatrix.needsUpdate = true;
  group.add(strInst);

  // ── 11. Stylized Trees via InstancedMesh (composite trunk + multi-lobe foliage) ──
  const treeSpots: [number, number, number, number][] = [
    [-12.2, -19.2, 1.05, 0], [12.2, -19.2, 1.1, 1],
    [-13.5, 4.5, 1.0, 2], [-14.2, 12.2, 0.92, 0],
    [13.2, -2.5, 1.05, 1], [13.2, 11.2, 0.95, 2],
    [-9.5, 22.8, 0.88, 0], [9.2, 22.8, 0.9, 1],
    [-33.2, 16.5, 1.05, 2], [-34.5, 6.2, 1.15, 0],
    [35.2, 14.5, 0.86, 1], [27.2, 24.4, 0.82, 2],
    [-17.2, -21.5, 0.92, 0], [17.2, -21.5, 0.96, 1],
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.8, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4931', roughness: 0.92 });
  const leafGeo = new THREE.DodecahedronGeometry(1.42, 1);
  const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, treeSpots.length * 3);
  trunkInst.castShadow = true;
  leafInst.castShadow = true;

  const paletteLeaf = [
    new THREE.Color('#4f8f54'),
    new THREE.Color('#6ba353'),
    new THREE.Color('#c97a49'), // cozy sunset amber accent tree
  ];
  treeSpots.forEach(([tx, tz, sc, ci], i) => {
    const baseY = getCityGroundHeight(tx, tz);
    dummy.position.set(tx, baseY + 1.35 * sc, tz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    const col = paletteLeaf[ci % paletteLeaf.length];
    const offsets: [number, number, number, number][] = [
      [0, 3.25 * sc, 0, 1.05 * sc],
      [-0.78 * sc, 2.8 * sc, 0.52 * sc, 0.76 * sc],
      [0.72 * sc, 2.9 * sc, -0.45 * sc, 0.72 * sc],
    ];
    offsets.forEach(([ox, oy, oz, os], k) => {
      dummy.position.set(tx + ox, baseY + oy, tz + oz);
      dummy.scale.setScalar(os);
      dummy.updateMatrix();
      leafInst.setMatrixAt(i * 3 + k, dummy.matrix);
      leafInst.setColorAt(i * 3 + k, col);
    });
    pushBox(tx, tz, 0.48 * sc, 0.48 * sc);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  leafInst.instanceMatrix.needsUpdate = true;
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  group.add(trunkInst, leafInst);

  // Cozy patio bistro umbrellas outside Harbor Café & Sunset Bistro (pedestrian charm!)
  const addUmbrella = (ux: number, uz: number, color: string) => {
    const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.35, 8), darkMetalMat);
    uPole.position.set(ux, 1.18, uz);
    const uTop = new THREE.Mesh(
      new THREE.ConeGeometry(1.45, 0.65, 8),
      new THREE.MeshStandardMaterial({ color, roughness: 0.78 })
    );
    uTop.position.set(ux, 2.45, uz);
    uTop.castShadow = true;
    const uTable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: '#efe5d6', roughness: 0.5 })
    );
    uTable.position.set(ux, 0.85, uz);
    group.add(uPole, uTop, uTable);
    pushBox(ux, uz, 0.7, 0.7);
  };
  addUmbrella(-16.2, -9.2, '#b8423a');
  addUmbrella(-16.2, 1.5, '#2d6e66');
  addUmbrella(16.2, -9.2, '#3a668a');
  addUmbrella(16.2, 1.5, '#c45b39');

  return {
    group,
    oceanMaterials,
    skyMaterial: sky.material,
    flickerLights,
    cityColliders,
    fountainDrops,
    cinemaDoorMesh: cinemaDoorGroup,
    cinemaPortalPos: new THREE.Vector3(CITY_CINEMA_PORTAL.x, 0, CITY_CINEMA_PORTAL.z),
    groundHeightAt: getCityGroundHeight,
  };
}
