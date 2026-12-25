import * as THREE from 'three';
import type { LightingMood } from '../types.ts';
import {
  createBeveledBox,
  createBeveledExtrude,
  createSubdividedCone,
  createSubdividedCylinder,
  createSubdividedSphere,
  getParticleGlowTexture,
  makeEmissiveMaterial,
  makeGlassMaterial,
  makePBRMaterial,
} from './graphicsPipeline.ts';

/**
 * Hero Centerpiece: 2027 Winter Cabin Snow Globe
 * ---------------------------------------------
 * Built natively to Mingle's 3D Graphics Standard:
 *   1. Bevel + subdivision geometry (RoundedBox, beveled ExtrudeGeometry "2027", Lathe pedestal)
 *   2. Procedural modeling (log cabin, snow blanket, icicles, porch, stone chimney, pines, snowman, fence, yard lamp)
 *   3. Calibrated PBR materials with procedural normal + roughness maps
 *   4. Optical glass transmission dome + crystal icicles (with SW-GL transparent fallback)
 *   5. Mood-reactive night emissive lighting (windows, porch lantern, yard lamp, brass uplights, "2027" gold edge glow)
 *   6. Soft shadows (structural parts cast/receive; glass, particles, and emissives skip castShadow)
 *   7. Internal swirling bokeh snow particle system + rising chimney smoke wisps (zero-GC updates)
 *   8. Color-grading-safe albedo calibration so snow holds crisp sculptural shadows in daylight & warm glow at night
 *
 * Node.js v22 strip-only TS safe.
 */

export interface SnowGlobeBuildResult {
  group: THREE.Group;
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

// ── Procedural 3D Beveled Shapes for "2027" Numerals ─────────────────────────
function buildDigitShape(digit: '2' | '0' | '7'): THREE.Shape {
  const s = new THREE.Shape();
  if (digit === '0') {
    // Rounded-rectangle bold athletic "0" with clean inner hole
    const w = 0.56;
    const h = 0.88;
    const r = 0.24;
    s.moveTo(-w + r, -h);
    s.lineTo(w - r, -h);
    s.quadraticCurveTo(w, -h, w, -h + r);
    s.lineTo(w, h - r);
    s.quadraticCurveTo(w, h, w - r, h);
    s.lineTo(-w + r, h);
    s.quadraticCurveTo(-w, h, -w, h - r);
    s.lineTo(-w, -h + r);
    s.quadraticCurveTo(-w, -h, -w + r, -h);

    const hole = new THREE.Path();
    const iw = 0.25;
    const ih = 0.56;
    const ir = 0.14;
    hole.moveTo(-iw + ir, -ih);
    hole.lineTo(iw - ir, -ih);
    hole.quadraticCurveTo(iw, -ih, iw, -ih + ir);
    hole.lineTo(iw, ih - ir);
    hole.quadraticCurveTo(iw, ih, iw - ir, ih);
    hole.lineTo(-iw + ir, ih);
    hole.quadraticCurveTo(-iw, ih, -iw, ih - ir);
    hole.lineTo(-iw, -ih + ir);
    hole.quadraticCurveTo(-iw, -ih, -iw + ir, -ih);
    s.holes.push(hole);
    return s;
  }

  if (digit === '2') {
    // Smooth, chunky modern "2"
    s.moveTo(-0.56, -0.88);
    s.lineTo(0.56, -0.88);
    s.lineTo(0.56, -0.58);
    s.lineTo(-0.1, -0.58);
    s.lineTo(0.42, 0.02);
    s.quadraticCurveTo(0.58, 0.22, 0.58, 0.44);
    s.quadraticCurveTo(0.58, 0.88, 0.02, 0.88);
    s.quadraticCurveTo(-0.52, 0.88, -0.56, 0.34);
    s.lineTo(-0.26, 0.34);
    s.quadraticCurveTo(-0.23, 0.59, 0.02, 0.59);
    s.quadraticCurveTo(0.27, 0.59, 0.27, 0.41);
    s.quadraticCurveTo(0.27, 0.25, 0.14, 0.1);
    s.lineTo(-0.56, -0.62);
    s.closePath();
    return s;
  }

  // Bold sculpted "7"
  s.moveTo(-0.54, 0.88);
  s.lineTo(0.56, 0.88);
  s.lineTo(0.56, 0.6);
  s.lineTo(-0.02, -0.88);
  s.lineTo(-0.36, -0.88);
  s.lineTo(0.22, 0.58);
  s.lineTo(-0.54, 0.58);
  s.closePath();
  return s;
}

export function buildSnowGlobe2027(mood: LightingMood, isSoftwareGl: boolean): SnowGlobeBuildResult {
  const group = new THREE.Group();
  group.name = 'Central 2027 Snow Globe';
  group.userData.studioBuiltinId = 'env_central_fountain';

  const castS = !isSoftwareGl;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // ── 1. Calibrated PBR Materials ───────────────────────────────────────────
  const walnutMat = trackMat(
    makePBRMaterial({ color: '#472a1c', roughness: 0.48, metalness: 0.04, kind: 'wood', clearcoat: 0.32, envMapIntensity: 0.42 })
  );
  const darkWalnutMat = trackMat(
    makePBRMaterial({ color: '#2b1911', roughness: 0.52, metalness: 0.06, kind: 'wood', clearcoat: 0.24, envMapIntensity: 0.35 })
  );
  const brassMat = trackMat(
    makePBRMaterial({ color: '#d9a94e', roughness: 0.26, metalness: 0.88, kind: 'metal', clearcoat: 0.38, envMapIntensity: 0.95 })
  );
  const snowMat = trackMat(
    makePBRMaterial({ color: '#dce6f2', roughness: 0.62, metalness: 0.02, kind: 'plaster', clearcoat: 0.2, envMapIntensity: 0.36, normalStrength: 0.14 })
  );
  const snowShadowMat = trackMat(
    makePBRMaterial({ color: '#c4d4e8', roughness: 0.72, metalness: 0.0, kind: 'plaster', clearcoat: 0.12, envMapIntensity: 0.3, normalStrength: 0.16 })
  );
  const logMat = trackMat(
    makePBRMaterial({ color: '#8a5330', roughness: 0.72, metalness: 0.03, kind: 'wood', envMapIntensity: 0.3, normalStrength: 0.26 })
  );
  const logDarkMat = trackMat(
    makePBRMaterial({ color: '#5c341d', roughness: 0.78, metalness: 0.04, kind: 'wood', envMapIntensity: 0.28, normalStrength: 0.28 })
  );
  const roofSlateMat = trackMat(
    makePBRMaterial({ color: '#3b424f', roughness: 0.76, metalness: 0.12, kind: 'stone', envMapIntensity: 0.32, normalStrength: 0.26 })
  );
  const stoneMat = trackMat(
    makePBRMaterial({ color: '#7b7c82', roughness: 0.86, metalness: 0.04, kind: 'stone', envMapIntensity: 0.28, normalStrength: 0.3 })
  );
  const stoneDarkMat = trackMat(
    makePBRMaterial({ color: '#595a62', roughness: 0.9, metalness: 0.04, kind: 'stone', envMapIntensity: 0.24, normalStrength: 0.32 })
  );
  const pineMat = trackMat(
    makePBRMaterial({ color: '#274d3b', roughness: 0.82, metalness: 0.02, kind: 'foliage', envMapIntensity: 0.24, normalStrength: 0.22 })
  );
  const pineDarkMat = trackMat(
    makePBRMaterial({ color: '#1d3b2e', roughness: 0.84, metalness: 0.02, kind: 'foliage', envMapIntensity: 0.22, normalStrength: 0.22 })
  );
  const ironMat = trackMat(
    makePBRMaterial({ color: '#1f232c', roughness: 0.38, metalness: 0.78, kind: 'metal', envMapIntensity: 0.82 })
  );
  const scarfRedMat = trackMat(
    makePBRMaterial({ color: '#c83b4a', roughness: 0.82, metalness: 0.02, kind: 'fabric', sheen: 0.42, envMapIntensity: 0.28 })
  );
  const carrotMat = trackMat(
    makePBRMaterial({ color: '#e27429', roughness: 0.65, metalness: 0.02, kind: 'plaster', envMapIntensity: 0.28 })
  );

  // Night-reactive emissive materials
  const windowGlowMat = trackMat(
    makeEmissiveMaterial({ color: '#ffdda0', emissive: '#ff9d3b', intensity: 1.1, roughness: 0.16, metalness: 0.06, isSoftwareGl })
  );
  const lanternGlowMat = trackMat(
    makeEmissiveMaterial({ color: '#ffe8b5', emissive: '#ffb14a', intensity: 1.4, roughness: 0.14, metalness: 0.05, isSoftwareGl })
  );
  const rimBulbMat = trackMat(
    makeEmissiveMaterial({ color: '#ffe6ae', emissive: '#ffba52', intensity: 0.85, roughness: 0.18, metalness: 0.1, isSoftwareGl })
  );
  const yearGoldMat = trackMat(
    makePBRMaterial({ color: '#f0c45e', roughness: 0.22, metalness: 0.9, kind: 'metal', clearcoat: 0.55, envMapIntensity: 1.05 })
  );
  yearGoldMat.emissive = new THREE.Color('#ffaa38');
  yearGoldMat.emissiveIntensity = 0.05;

  // Crystal glass materials
  const domeGlassMat = trackMat(
    makeGlassMaterial({
      color: '#eaf6ff',
      tint: '#9ed6ff',
      roughness: 0.035,
      ior: 1.12,
      thickness: 0.16,
      transmission: 0.9,
      isSoftwareGl,
      doubleSide: false,
    })
  );
  if (isSoftwareGl) {
    domeGlassMat.opacity = 0.22;
  }
  const icicleMat = trackMat(
    makeGlassMaterial({
      color: '#e6f6ff',
      tint: '#a7dcff',
      roughness: 0.08,
      ior: 1.31,
      thickness: 0.22,
      transmission: 0.82,
      isSoftwareGl,
      doubleSide: false,
    })
  );

  // ── 2. Ornate Multi-Tier Walnut & Brass Pedestal (LatheGeometry) ──────────
  const baseProfile = [
    new THREE.Vector2(0.01, 0.08),
    new THREE.Vector2(7.15, 0.08),
    new THREE.Vector2(7.15, 0.28),
    new THREE.Vector2(6.95, 0.42),
    new THREE.Vector2(6.72, 0.48),
    new THREE.Vector2(6.62, 0.72),
    new THREE.Vector2(6.3, 0.88),
    new THREE.Vector2(6.24, 1.15),
    new THREE.Vector2(6.48, 1.34),
    new THREE.Vector2(6.36, 1.56),
    new THREE.Vector2(6.14, 1.66),
    new THREE.Vector2(5.54, 1.68),
    new THREE.Vector2(5.48, 1.54),
    new THREE.Vector2(0.01, 1.54),
  ];
  const pedestalGeo = trackGeo(new THREE.LatheGeometry(baseProfile, 64));
  pedestalGeo.userData.mingleUpgraded = true;
  const pedestal = _mark(new THREE.Mesh(pedestalGeo, walnutMat), castS, castS);
  pedestal.name = 'SnowGlobePedestal';
  group.add(pedestal);

  // Plinth stone sub-apron resting seamlessly on Central Plaza disc (top y=0.10)
  const plinthTrim = _mark(
    new THREE.Mesh(trackGeo(createSubdividedCylinder(7.22, 7.36, 0.16, 56, 2)), stoneDarkMat),
    castS,
    castS
  );
  plinthTrim.position.y = 0.08;
  group.add(plinthTrim);

  // Brushed brass retaining collar rings
  const lowerBrassRingGeo = trackGeo(new THREE.TorusGeometry(6.68, 0.11, 16, 64));
  lowerBrassRingGeo.userData.mingleUpgraded = true;
  const lowerBrassRing = _mark(new THREE.Mesh(lowerBrassRingGeo, brassMat), castS, castS);
  lowerBrassRing.rotation.x = Math.PI / 2;
  lowerBrassRing.position.y = 0.48;
  group.add(lowerBrassRing);

  const upperBrassCollarGeo = trackGeo(new THREE.TorusGeometry(6.02, 0.15, 18, 64));
  upperBrassCollarGeo.userData.mingleUpgraded = true;
  const upperBrassCollar = _mark(new THREE.Mesh(upperBrassCollarGeo, brassMat), castS, castS);
  upperBrassCollar.rotation.x = Math.PI / 2;
  upperBrassCollar.position.y = 1.65;
  group.add(upperBrassCollar);

  // Decorative recessed brass rim uplights (12 around upper collar)
  const rimBulbGeo = trackGeo(createSubdividedSphere(0.11, 14, 12));
  const rimCupGeo = trackGeo(createSubdividedCylinder(0.16, 0.13, 0.08, 16, 1));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const rx = Math.cos(a) * 6.32;
    const rz = Math.sin(a) * 6.32;
    const cup = _mark(new THREE.Mesh(rimCupGeo, brassMat), false, castS);
    cup.position.set(rx, 1.56, rz);
    const bulb = _mark(new THREE.Mesh(rimBulbGeo, rimBulbMat), false, false);
    bulb.position.set(rx, 1.61, rz);
    group.add(cup, bulb);
  }

  // ── 3. Sculpted Winter Snow Mound Inside Dome ─────────────────────────────
  // Globe sphere center: (0, 4.35, 0), radius: 6.18
  const DOME_CENTER_Y = 4.35;
  const DOME_RADIUS = 6.18;

  const snowFloorGeo = trackGeo(new THREE.SphereGeometry(5.58, 48, 22, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const sfPos = snowFloorGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sfPos.count; i++) {
    const vx = sfPos.getX(i);
    const vy = sfPos.getY(i);
    const vz = sfPos.getZ(i);
    const r = Math.hypot(vx, vz);
    const edgeFade = Math.max(0, 1 - r / 5.58);
    // Gentle organic rolling drifts, taller behind cabin
    const drift =
      Math.sin(vx * 0.65) * Math.cos(vz * 0.6) * 0.14 +
      Math.max(0, -vz * 0.16) * edgeFade +
      Math.sin(r * 1.1) * 0.05;
    // Keep front-center yard flat for cabin & stepping path
    const flatten = THREE.MathUtils.smoothstep(Math.hypot(vx, vz - 0.8), 1.4, 3.8);
    sfPos.setY(i, Math.max(0.02, vy * 0.13 + drift * flatten));
  }
  snowFloorGeo.computeVertexNormals();
  snowFloorGeo.userData.mingleUpgraded = true;
  const snowFloor = _mark(new THREE.Mesh(snowFloorGeo, snowMat), false, castS);
  snowFloor.position.y = 1.66;
  group.add(snowFloor);

  // Soft snow collar drift tucking tightly into the inner brass rim
  const innerDriftGeo = trackGeo(new THREE.TorusGeometry(5.26, 0.36, 14, 52));
  innerDriftGeo.userData.mingleUpgraded = true;
  const innerDrift = _mark(new THREE.Mesh(innerDriftGeo, snowShadowMat), false, castS);
  innerDrift.rotation.x = Math.PI / 2;
  innerDrift.scale.set(1, 1, 0.36);
  innerDrift.position.y = 1.72;
  group.add(innerDrift);

  const diorama = new THREE.Group();
  diorama.name = 'SnowGlobeDiorama';
  diorama.position.y = 2.02;
  group.add(diorama);

  // ── 4. Detailed Procedural Wooden Log Cabin (facing +Z) ───────────────────
  const cabin = new THREE.Group();
  cabin.name = 'WoodenCabin';
  cabin.position.set(0, 0.05, -0.75);
  diorama.add(cabin);

  // Stone foundation plinth
  const foundation = _mark(new THREE.Mesh(trackGeo(createBeveledBox(4.05, 0.42, 3.15, 3, 0.08)), stoneMat), castS, castS);
  foundation.position.y = 0.16;
  cabin.add(foundation);

  // Stacked horizontal notched cedar logs (front/back + left/right walls)
  const logRadius = 0.135;
  const wallBaseY = 0.46;
  const logRows = 7;
  const logXGeo = trackGeo(createSubdividedCylinder(logRadius, logRadius, 4.25, 16, 1));
  const logZGeo = trackGeo(createSubdividedCylinder(logRadius, logRadius, 3.35, 16, 1));
  const logCapGeo = trackGeo(createSubdividedCylinder(logRadius * 0.88, logRadius * 0.88, 0.04, 14, 1));

  for (let row = 0; row < logRows; row++) {
    const ly = wallBaseY + row * (logRadius * 1.74);
    const mat = row % 2 === 0 ? logMat : logDarkMat;

    // Front & back logs running along X
    for (const zSide of [-1.42, 1.42]) {
      const log = _mark(new THREE.Mesh(logXGeo, mat), castS, castS);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, ly, zSide);
      cabin.add(log);
      for (const xEnd of [-2.13, 2.13]) {
        const cap = _mark(new THREE.Mesh(logCapGeo, logDarkMat), false, castS);
        cap.rotation.z = Math.PI / 2;
        cap.position.set(xEnd, ly, zSide);
        cabin.add(cap);
      }
    }

    // Left & right logs running along Z (staggered half-log height for true interlocking notch feel)
    const lySide = ly + logRadius * 0.86;
    if (row < logRows - 1) {
      for (const xSide of [-1.86, 1.86]) {
        const log = _mark(new THREE.Mesh(logZGeo, mat), castS, castS);
        log.rotation.x = Math.PI / 2;
        log.position.set(xSide, lySide, 0);
        cabin.add(log);
        for (const zEnd of [-1.68, 1.68]) {
          const cap = _mark(new THREE.Mesh(logCapGeo, logDarkMat), false, castS);
          cap.rotation.x = Math.PI / 2;
          cap.position.set(xSide, lySide, zEnd);
          cabin.add(cap);
        }
      }
    }
  }

  // Interior dark core so gaps between logs never leak light
  const wallCore = _mark(new THREE.Mesh(trackGeo(createBeveledBox(3.72, 1.82, 2.86, 2, 0.04)), logDarkMat), castS, castS);
  wallCore.position.y = 1.24;
  cabin.add(wallCore);

  // Triangular gable walls (front & back) under A-frame roof
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.95, 0);
  gableShape.lineTo(1.95, 0);
  gableShape.lineTo(0, 1.68);
  gableShape.closePath();
  const gableGeo = trackGeo(createBeveledExtrude(gableShape, 0.24, 0.04, 0.04, 2, 8));
  for (const gz of [-1.42, 1.42]) {
    const gable = _mark(new THREE.Mesh(gableGeo, logMat), castS, castS);
    gable.position.set(0, 2.66, gz);
    cabin.add(gable);
  }

  // Pitched A-frame roof panels + heavy sculpted snow blanket on top
  const roofSlopeAngle = 0.72;
  const roofSlabGeo = trackGeo(createBeveledBox(2.96, 0.18, 4.18, 3, 0.12));
  const snowRoofGeo = trackGeo(createBeveledBox(3.04, 0.34, 4.3, 4, 0.36));

  for (const side of [-1, 1] as const) {
    const panel = _mark(new THREE.Mesh(roofSlabGeo, roofSlateMat), castS, castS);
    panel.position.set(side * 1.12, 2.82, 0.1);
    panel.rotation.z = -side * roofSlopeAngle;
    cabin.add(panel);

    const snowCap = _mark(new THREE.Mesh(snowRoofGeo, snowMat), castS, castS);
    snowCap.position.set(side * 1.16, 3.04, 0.1);
    snowCap.rotation.z = -side * roofSlopeAngle;
    cabin.add(snowCap);
  }

  // Rounded ridge beam snow cap
  const ridgeSnow = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.28, 0.28, 4.34, 20, 2)), snowMat), castS, castS);
  ridgeSnow.rotation.x = Math.PI / 2;
  ridgeSnow.scale.set(1.25, 1, 0.65);
  ridgeSnow.position.set(0, 3.82, 0.1);
  cabin.add(ridgeSnow);

  // Hanging crystal glass icicles along both lower roof eaves
  const icicleGeo = trackGeo(createSubdividedCone(0.055, 0.38, 12, 1));
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 6; i++) {
      const iz = -1.65 + i * 0.68 + (i % 2) * 0.08;
      const ic = _mark(new THREE.Mesh(icicleGeo, icicleMat), false, false);
      const sc = 0.65 + ((i * 31 + (side > 0 ? 7 : 3)) % 10) * 0.06;
      ic.scale.set(0.85, sc, 0.85);
      ic.rotation.x = Math.PI;
      ic.position.set(side * 2.18, 2.1 - sc * 0.18, iz);
      cabin.add(ic);
    }
  }

  // Front covered porch deck, steps, chamfered posts & wooden railing
  const porchDeck = _mark(new THREE.Mesh(trackGeo(createBeveledBox(3.75, 0.22, 1.05, 3, 0.1)), logDarkMat), castS, castS);
  porchDeck.position.set(0, 0.28, 1.88);
  cabin.add(porchDeck);

  const step1 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(1.36, 0.16, 0.42, 2, 0.1)), logMat), castS, castS);
  step1.position.set(0, 0.11, 2.52);
  cabin.add(step1);

  const porchRoof = _mark(new THREE.Mesh(trackGeo(createBeveledBox(3.85, 0.14, 1.18, 3, 0.12)), roofSlateMat), castS, castS);
  porchRoof.position.set(0, 1.98, 1.92);
  porchRoof.rotation.x = 0.18;
  const porchSnow = _mark(new THREE.Mesh(trackGeo(createBeveledBox(3.94, 0.22, 1.24, 3, 0.28)), snowMat), castS, castS);
  porchSnow.position.set(0, 2.12, 1.92);
  porchSnow.rotation.x = 0.18;
  cabin.add(porchRoof, porchSnow);

  const postGeo = trackGeo(createBeveledBox(0.16, 1.66, 0.16, 2, 0.12));
  for (const px of [-1.62, -0.78, 0.78, 1.62]) {
    const post = _mark(new THREE.Mesh(postGeo, logDarkMat), castS, castS);
    post.position.set(px, 1.15, 2.28);
    cabin.add(post);
  }
  for (const side of [-1, 1] as const) {
    const railTop = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.92, 0.1, 0.12, 2, 0.14)), logMat), castS, castS);
    railTop.position.set(side * 1.2, 0.88, 2.28);
    const railMid = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.84, 0.08, 0.08, 2, 0.14)), logDarkMat), castS, castS);
    railMid.position.set(side * 1.2, 0.6, 2.28);
    cabin.add(railTop, railMid);
  }

  // Hanging glowing porch lantern right by the door
  const lanternChain = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.02, 0.02, 0.26, 8, 1)), ironMat), false, false);
  lanternChain.position.set(-0.56, 1.82, 2.1);
  const lanternCap = _mark(new THREE.Mesh(trackGeo(createSubdividedCone(0.14, 0.1, 12, 1)), ironMat), castS, false);
  lanternCap.position.set(-0.56, 1.68, 2.1);
  const lanternCore = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.09, 0.08, 0.18, 12, 1)), lanternGlowMat), false, false);
  lanternCore.position.set(-0.56, 1.56, 2.1);
  const lanternBase = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.1, 0.07, 0.06, 12, 1)), ironMat), castS, false);
  lanternBase.position.set(-0.56, 1.44, 2.1);
  cabin.add(lanternChain, lanternCap, lanternCore, lanternBase);

  // Cozy front plank door with brass knob & tiny wreath
  const doorFrame = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.96, 1.42, 0.16, 2, 0.08)), logDarkMat), castS, castS);
  doorFrame.position.set(0, 1.08, 1.56);
  const doorPanel = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.76, 1.26, 0.12, 2, 0.1)), walnutMat), castS, castS);
  doorPanel.position.set(0, 1.06, 1.6);
  const doorKnob = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.052, 14, 12)), brassMat), false, false);
  doorKnob.position.set(0.24, 1.04, 1.68);
  const wreathGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.055, 10, 22));
  wreathGeo.userData.mingleUpgraded = true;
  const wreath = _mark(new THREE.Mesh(wreathGeo, pineMat), castS, castS);
  wreath.position.set(0, 1.38, 1.68);
  const wreathBow = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.13, 0.08, 0.06, 2, 0.18)), scarfRedMat), false, false);
  wreathBow.position.set(0, 1.55, 1.71);
  cabin.add(doorFrame, doorPanel, doorKnob, wreath, wreathBow);

  // Glowing mullioned windows (front left/right, upper gable attic, left & right walls)
  const addWindow = (x: number, y: number, z: number, rotY: number, w = 0.68, h = 0.68) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = _mark(new THREE.Mesh(trackGeo(createBeveledBox(w + 0.14, h + 0.14, 0.12, 2, 0.08)), logDarkMat), castS, castS);
    const pane = _mark(new THREE.Mesh(trackGeo(createBeveledBox(w, h, 0.06, 2, 0.08)), windowGlowMat), false, false);
    pane.position.z = 0.04;
    const mullionV = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.055, h, 0.08, 1, 0.1)), logDarkMat), false, false);
    mullionV.position.z = 0.055;
    const mullionH = _mark(new THREE.Mesh(trackGeo(createBeveledBox(w, 0.055, 0.08, 1, 0.1)), logDarkMat), false, false);
    mullionH.position.z = 0.055;
    const sill = _mark(new THREE.Mesh(trackGeo(createBeveledBox(w + 0.24, 0.08, 0.18, 2, 0.12)), snowMat), castS, castS);
    sill.position.set(0, -h * 0.5 - 0.08, 0.07);
    wg.add(frame, pane, mullionV, mullionH, sill);
    cabin.add(wg);
  };
  addWindow(-1.12, 1.24, 1.56, 0);
  addWindow(1.12, 1.24, 1.56, 0);
  addWindow(0, 2.75, 1.58, 0, 0.58, 0.52);
  addWindow(-2.0, 1.26, 0.0, -Math.PI / 2, 0.78, 0.68);
  addWindow(2.0, 1.26, 0.0, Math.PI / 2, 0.78, 0.68);
  addWindow(0, 1.26, -1.56, Math.PI, 0.9, 0.72);

  // Stone chimney rising through right-rear slope with snow cap
  const chimney = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.76, 3.65, 0.76, 3, 0.08)), stoneMat), castS, castS);
  chimney.position.set(1.26, 2.28, -0.78);
  const chimneyCrown = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.92, 0.22, 0.92, 2, 0.12)), stoneDarkMat), castS, castS);
  chimneyCrown.position.set(1.26, 4.1, -0.78);
  const chimneySnow = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.96, 0.14, 0.96, 3, 0.28)), snowMat), castS, castS);
  chimneySnow.position.set(1.26, 4.24, -0.78);
  cabin.add(chimney, chimneyCrown, chimneySnow);

  // ── 5. Stepping Stone Path, Snowman, Picket Fence, Yard Lamp & Pine Trees ──
  const pathGeo = trackGeo(createSubdividedCylinder(0.38, 0.42, 0.1, 16, 1));
  const pathCoords: [number, number, number][] = [
    [0.0, 2.15, 1.0],
    [-0.18, 2.8, 0.9],
    [0.12, 3.45, 0.95],
    [-0.08, 4.05, 0.85],
    [0.06, 4.6, 0.78],
  ];
  for (const [px, pz, sc] of pathCoords) {
    const step = _mark(new THREE.Mesh(pathGeo, stoneMat), false, castS);
    step.position.set(px, -0.02, pz);
    step.scale.set(sc * 1.15, 1, sc * 0.85);
    diorama.add(step);
  }

  // Cheerful waving snowman next to the cabin path
  const snowman = new THREE.Group();
  snowman.position.set(2.15, -0.05, 1.95);
  snowman.rotation.y = -0.35;
  const smBot = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.54, 24, 18)), snowMat), castS, castS);
  smBot.position.y = 0.44;
  smBot.scale.set(1, 0.92, 1);
  const smMid = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.39, 22, 16)), snowMat), castS, castS);
  smMid.position.y = 1.08;
  const smHead = _mark(new THREE.Mesh(trackGeo(createSubdividedSphere(0.28, 22, 16)), snowMat), castS, castS);
  smHead.position.y = 1.62;
  // Scarf
  const smScarfGeo = trackGeo(new THREE.TorusGeometry(0.26, 0.068, 12, 24));
  smScarfGeo.userData.mingleUpgraded = true;
  const smScarf = _mark(new THREE.Mesh(smScarfGeo, scarfRedMat), castS, castS);
  smScarf.rotation.x = Math.PI / 2;
  smScarf.position.y = 1.38;
  const smTail = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.11, 0.34, 0.05, 2, 0.16)), scarfRedMat), castS, castS);
  smTail.position.set(0.17, 1.2, 0.23);
  smTail.rotation.z = -0.2;
  // Carrot nose, coal eyes & buttons
  const nose = _mark(new THREE.Mesh(trackGeo(createSubdividedCone(0.05, 0.24, 12, 1)), carrotMat), castS, false);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.62, 0.31);
  const coalGeo = trackGeo(createSubdividedSphere(0.036, 10, 8));
  for (const sx of [-0.095, 0.095]) {
    const eye = _mark(new THREE.Mesh(coalGeo, ironMat), false, false);
    eye.position.set(sx, 1.7, 0.245);
    snowman.add(eye);
  }
  for (const by of [0.98, 1.15, 0.72]) {
    const btn = _mark(new THREE.Mesh(coalGeo, ironMat), false, false);
    btn.position.set(0, by, by === 0.72 ? 0.5 : 0.37);
    snowman.add(btn);
  }
  // Mini top hat
  const brim = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.32, 0.32, 0.045, 20, 1)), ironMat), castS, castS);
  brim.position.y = 1.86;
  const crown = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.2, 0.18, 0.34, 20, 1)), ironMat), castS, castS);
  crown.position.y = 2.04;
  const hatBand = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.195, 0.195, 0.06, 20, 1)), scarfRedMat), false, false);
  hatBand.position.y = 1.91;
  // Twig arms
  const armGeo = trackGeo(createSubdividedCylinder(0.025, 0.032, 0.58, 8, 1));
  const lArm = _mark(new THREE.Mesh(armGeo, logDarkMat), castS, false);
  lArm.position.set(-0.48, 1.16, 0);
  lArm.rotation.z = 0.9;
  const rArm = _mark(new THREE.Mesh(armGeo, logDarkMat), castS, false);
  rArm.position.set(0.46, 1.24, 0.06);
  rArm.rotation.z = -1.25;
  snowman.add(smBot, smMid, smHead, smScarf, smTail, nose, brim, crown, hatBand, lArm, rArm);
  diorama.add(snowman);

  // Vintage glowing yard lamp post on left side of path
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-2.05, 0, 2.0);
  const lampBase = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.12, 0.18, 0.28, 14, 1)), ironMat), castS, castS);
  lampBase.position.y = 0.12;
  const lampPole = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.055, 0.085, 2.05, 14, 1)), ironMat), castS, castS);
  lampPole.position.y = 1.2;
  const lampCageCap = _mark(new THREE.Mesh(trackGeo(createSubdividedCone(0.24, 0.16, 12, 1)), ironMat), castS, false);
  lampCageCap.position.y = 2.54;
  const lampGlass = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.15, 0.11, 0.3, 12, 1)), lanternGlowMat), false, false);
  lampGlass.position.y = 2.34;
  const lampSnowCap = _mark(new THREE.Mesh(trackGeo(createSubdividedCone(0.22, 0.1, 12, 1)), snowMat), false, castS);
  lampSnowCap.position.y = 2.63;
  lampGroup.add(lampBase, lampPole, lampCageCap, lampGlass, lampSnowCap);
  diorama.add(lampGroup);

  // Low wooden picket fence segments flanking the cabin yard
  const addFence = (x: number, z: number, rotY: number) => {
    const fg = new THREE.Group();
    fg.position.set(x, 0, z);
    fg.rotation.y = rotY;
    const rail1 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(1.5, 0.06, 0.06, 1, 0.14)), logDarkMat), castS, castS);
    rail1.position.y = 0.26;
    const rail2 = _mark(new THREE.Mesh(trackGeo(createBeveledBox(1.5, 0.06, 0.06, 1, 0.14)), logDarkMat), castS, castS);
    rail2.position.y = 0.52;
    fg.add(rail1, rail2);
    for (let i = -2; i <= 2; i++) {
      const p = _mark(new THREE.Mesh(trackGeo(createBeveledBox(0.1, 0.66, 0.08, 2, 0.14)), logMat), castS, castS);
      p.position.set(i * 0.32, 0.33, 0);
      fg.add(p);
    }
    diorama.add(fg);
  };
  addFence(-1.85, 3.05, 0.22);
  addFence(1.85, 3.1, -0.24);

  // Snow-dusted multi-tier pine trees encircling back & sides of cabin
  const addSnowPine = (x: number, z: number, scale: number, rotY: number, dark: boolean) => {
    const tg = new THREE.Group();
    tg.position.set(x, 0, z);
    tg.rotation.y = rotY;
    tg.scale.setScalar(scale);
    const trunk = _mark(new THREE.Mesh(trackGeo(createSubdividedCylinder(0.14, 0.19, 0.72, 12, 1)), logDarkMat), castS, castS);
    trunk.position.y = 0.36;
    tg.add(trunk);
    const mat = dark ? pineDarkMat : pineMat;
    const tiers = [
      { y: 1.05, r: 0.96, h: 1.28 },
      { y: 1.82, r: 0.74, h: 1.15 },
      { y: 2.5, r: 0.5, h: 0.96 },
    ];
    for (const tr of tiers) {
      const cone = _mark(new THREE.Mesh(trackGeo(createSubdividedCone(tr.r, tr.h, 18, 2)), mat), castS, castS);
      cone.position.y = tr.y;
      const cap = _mark(
        new THREE.Mesh(trackGeo(createSubdividedCone(tr.r * 0.68, tr.h * 0.48, 18, 1)), snowMat),
        castS,
        castS
      );
      cap.position.y = tr.y + tr.h * 0.29;
      tg.add(cone, cap);
    }
    diorama.add(tg);
  };
  addSnowPine(-3.35, -1.25, 1.08, 0.4, false);
  addSnowPine(-2.65, -2.95, 1.24, 1.7, true);
  addSnowPine(-0.9, -3.55, 1.15, 2.5, false);
  addSnowPine(1.55, -3.45, 1.2, 0.9, true);
  addSnowPine(3.25, -1.85, 1.06, 2.1, false);
  addSnowPine(3.45, 0.35, 0.88, 1.2, true);

  // ── 6. Warm Interior Night PointLight (localized cozy cabin yard glow) ────
  const cabinNightLight = new THREE.PointLight('#ffb868', 0, 14, 1.8);
  cabinNightLight.position.set(-0.4, 3.8, 1.6);
  group.add(cabinNightLight);

  // ── 7. Front "2027" Beveled Monument Display (facing +Z!) ─────────────────
  const plaqueGroup = new THREE.Group();
  plaqueGroup.name = 'SnowGlobe2027Plaque';
  plaqueGroup.position.set(0, 0.1, 7.15);
  group.add(plaqueGroup);

  // Beveled dark walnut + stone tiered plaque base sitting flush on plaza floor
  const pStoneBase = _mark(new THREE.Mesh(trackGeo(createBeveledBox(6.8, 0.34, 1.48, 3, 0.14)), stoneDarkMat), castS, castS);
  pStoneBase.position.y = 0.17;
  const pWoodBody = _mark(new THREE.Mesh(trackGeo(createBeveledBox(6.3, 0.62, 1.02, 3, 0.12)), darkWalnutMat), castS, castS);
  pWoodBody.position.y = 0.6;
  const pBrassFrame = _mark(new THREE.Mesh(trackGeo(createBeveledBox(6.02, 0.12, 1.1, 2, 0.14)), brassMat), castS, castS);
  pBrassFrame.position.y = 0.92;
  plaqueGroup.add(pStoneBase, pWoodBody, pBrassFrame);

  // Backlit walnut backing crest slightly angled backward so numerals pop crisply
  const pBack = _mark(new THREE.Mesh(trackGeo(createBeveledBox(5.85, 2.02, 0.28, 3, 0.1)), walnutMat), castS, castS);
  pBack.position.set(0, 1.86, -0.22);
  pBack.rotation.x = -0.06;
  const pBackTrim = _mark(new THREE.Mesh(trackGeo(createBeveledBox(6.06, 2.22, 0.16, 3, 0.08)), brassMat), castS, castS);
  pBackTrim.position.set(0, 1.86, -0.34);
  pBackTrim.rotation.x = -0.06;
  plaqueGroup.add(pBack, pBackTrim);

  // True 3D Beveled Extruded "2027" gold numerals (read left-to-right from +Z!)
  const digits: ('2' | '0' | '7')[] = ['2', '0', '2', '7'];
  const digitX = [-2.05, -0.68, 0.68, 2.05];
  digits.forEach((d, idx) => {
    const shape = buildDigitShape(d);
    const geo = trackGeo(createBeveledExtrude(shape, 0.36, 0.055, 0.065, 3, 14));
    const mesh = _mark(new THREE.Mesh(geo, yearGoldMat), castS, castS);
    mesh.position.set(digitX[idx], 1.86, 0.06);
    mesh.rotation.x = -0.06;
    plaqueGroup.add(mesh);
  });

  // ── 8. Swirling Snow Particle System Inside Globe (Zero-GC) ───────────────
  const snowCount = 260;
  const snowPos = new Float32Array(snowCount * 3);
  const snowBaseR = new Float32Array(snowCount);
  const snowBaseA = new Float32Array(snowCount);
  const snowPhase = new Float32Array(snowCount);
  const snowSpeed = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    const y = 2.0 + Math.random() * 7.6;
    const dy = y - DOME_CENTER_Y;
    const maxR = Math.max(0.4, Math.sqrt(Math.max(0.01, (DOME_RADIUS - 0.48) ** 2 - dy * dy)));
    const r = Math.sqrt(Math.random()) * maxR;
    const a = Math.random() * Math.PI * 2;
    snowBaseR[i] = r;
    snowBaseA[i] = a;
    snowPhase[i] = Math.random() * Math.PI * 2;
    snowSpeed[i] = 0.55 + Math.random() * 0.85;
    snowPos[i * 3] = Math.cos(a) * r;
    snowPos[i * 3 + 1] = y;
    snowPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  const snowAttr = new THREE.BufferAttribute(snowPos, 3);
  snowGeo.setAttribute('position', snowAttr);
  const snowPMat = trackMat(
    new THREE.PointsMaterial({
      color: '#f2f7ff',
      map: getParticleGlowTexture(),
      size: 0.24,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.NormalBlending,
    })
  );
  const snowPoints = new THREE.Points(snowGeo, snowPMat);
  snowPoints.name = 'SnowGlobeFlakes';
  snowPoints.userData.mingleSkipUpgrade = true;
  snowPoints.renderOrder = 4;
  group.add(snowPoints);

  // ── 9. Rising Soft Chimney Smoke Wisps Inside Dome ────────────────────────
  const smokeCount = 24;
  const smokePos = new Float32Array(smokeCount * 3);
  const smokeSeed = new Float32Array(smokeCount);
  for (let i = 0; i < smokeCount; i++) {
    smokeSeed[i] = i / smokeCount;
    smokePos[i * 3] = 1.26;
    smokePos[i * 3 + 1] = 6.38 + smokeSeed[i] * 2.2;
    smokePos[i * 3 + 2] = -1.53;
  }
  const smokeGeo = trackGeo(new THREE.BufferGeometry());
  const smokeAttr = new THREE.BufferAttribute(smokePos, 3);
  smokeGeo.setAttribute('position', smokeAttr);
  const smokeMat = trackMat(
    new THREE.PointsMaterial({
      color: '#dbe2ec',
      map: getParticleGlowTexture(),
      size: 0.56,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  smokePoints.name = 'SnowGlobeChimneySmoke';
  smokePoints.userData.mingleSkipUpgrade = true;
  smokePoints.renderOrder = 3;
  group.add(smokePoints);

  // ── 10. Optical Glass Dome Shell (Seated Flush in Brass Collar) ───────────
  const domeThetaLength = Math.PI - Math.acos((DOME_CENTER_Y - 1.62) / DOME_RADIUS);
  const domeGeo = trackGeo(new THREE.SphereGeometry(DOME_RADIUS, 56, 40, 0, Math.PI * 2, 0, domeThetaLength));
  domeGeo.userData.mingleUpgraded = true;
  const dome = _mark(new THREE.Mesh(domeGeo, domeGlassMat), false, false);
  dome.name = 'SnowGlobeGlassDome';
  dome.position.set(0, DOME_CENTER_Y, 0);
  dome.renderOrder = 3;
  group.add(dome);

  // ── 11. Mood-Reactive Emissive Lighting (Glows Richly at Night!) ──────────
  const updateMood = (nextMood: LightingMood) => {
    if (nextMood === 'day') {
      windowGlowMat.emissiveIntensity = 0.25;
      lanternGlowMat.emissiveIntensity = 0.35;
      rimBulbMat.emissiveIntensity = 0.15;
      yearGoldMat.emissiveIntensity = 0.04;
      cabinNightLight.intensity = 0.5;
      snowPMat.opacity = 0.78;
    } else if (nextMood === 'sunset') {
      windowGlowMat.emissiveIntensity = 1.05;
      lanternGlowMat.emissiveIntensity = 1.35;
      rimBulbMat.emissiveIntensity = 0.85;
      yearGoldMat.emissiveIntensity = 0.22;
      cabinNightLight.intensity = 3.2;
      snowPMat.opacity = 0.85;
    } else if (nextMood === 'twilight') {
      windowGlowMat.emissiveIntensity = 1.55;
      lanternGlowMat.emissiveIntensity = 1.85;
      rimBulbMat.emissiveIntensity = 1.25;
      yearGoldMat.emissiveIntensity = 0.42;
      cabinNightLight.intensity = 6.2;
      snowPMat.opacity = 0.9;
    } else {
      // Starry Night — warm cozy glowing cabin & golden "2027"
      windowGlowMat.emissiveIntensity = 2.05;
      lanternGlowMat.emissiveIntensity = 2.35;
      rimBulbMat.emissiveIntensity = 1.75;
      yearGoldMat.emissiveIntensity = 0.65;
      cabinNightLight.intensity = 9.5;
      snowPMat.opacity = 0.95;
    }
  };
  updateMood(mood);

  // ── 12. Zero-GC Per-Frame Animation Update ────────────────────────────────
  const update = (timeSec: number) => {
    // Gentle swirling snowfall bounded inside sphere dome
    const minY = 2.02;
    const maxY = 9.65;
    const spanY = maxY - minY;
    for (let i = 0; i < snowCount; i++) {
      const i3 = i * 3;
      const sp = snowSpeed[i];
      const ph = snowPhase[i];
      const fall = ((timeSec * 0.48 * sp + ph * 1.4) % spanY + spanY) % spanY;
      const y = maxY - fall;
      const dy = y - DOME_CENTER_Y;
      const maxR = Math.max(0.35, Math.sqrt(Math.max(0.01, (DOME_RADIUS - 0.5) ** 2 - dy * dy)));
      const r = Math.min(maxR, snowBaseR[i]) * (0.94 + Math.sin(timeSec * 0.7 + ph) * 0.06);
      const ang = snowBaseA[i] + timeSec * (0.14 + sp * 0.08) + Math.sin(timeSec * 0.5 + ph) * 0.2;
      snowPos[i3] = Math.cos(ang) * r;
      snowPos[i3 + 1] = y;
      snowPos[i3 + 2] = Math.sin(ang) * r;
    }
    snowAttr.needsUpdate = true;

    // Gentle rising chimney smoke staying well inside glass dome
    for (let i = 0; i < smokeCount; i++) {
      const i3 = i * 3;
      const cycle = (smokeSeed[i] + timeSec * 0.22) % 1;
      const y = 6.36 + cycle * 2.45;
      smokePos[i3] = 1.26 - cycle * 0.72 + Math.sin(timeSec * 1.2 + i * 0.9) * 0.12 * cycle;
      smokePos[i3 + 1] = y;
      smokePos[i3 + 2] = -1.53 + Math.cos(timeSec * 0.95 + i * 0.7) * 0.1 * cycle;
    }
    smokeAttr.needsUpdate = true;

    // Subtle cozy lantern warmth breathing
    const flicker = 1 + Math.sin(timeSec * 3.1) * 0.04 + Math.sin(timeSec * 7.3) * 0.025;
    lanternCore.scale.setScalar(0.98 + flicker * 0.02);
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
  };

  return { group, update, updateMood, dispose };
}
